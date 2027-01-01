// One guest check against a trusted tester-package bundle. Never open the
// archived application, follow a redirect, start a sign-in or send credentials.
import {createHash} from 'node:crypto'
import {lstatSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {studentConsent,testerConsent} from '../school/owner.mjs'
import {changes} from './check-changes.mjs'

const usage='node tools/pilot-observe.mjs BUNDLE --registration off|email|yandex|both [--local-port PORT] [--previous REPORT.json]'
const help=[usage,
  'BUNDLE — каталог от tools/tester-package.mjs. Укажи ожидаемые способы обычной регистрации.',
  'off оставляет только приглашения. Режим both ожидает почту и Яндекс ID.',
  'Один гостевой проход по https://cyberobarg.ru. Для локального теста --local-port задаёт порт на 127.0.0.1.',
  'С --previous сравниваем с предыдущим проходом того же выпуска и режима. Отчёт и события выводятся только в stdout.',
  'Лимит на запрос 5 секунд. Код 0 означает успех, 1 — расхождение или сбой, 2 — неверные параметры или сборку.',
  'Ревизия в отчёте взята из манифеста. Метки контейнеров сверяются отдельно.'
].join('\n')
const legacy='c14dbad0a872d6960ec1d0c7be01a96090560a4a'
const hash=(bytes,encoding='hex')=>createHash('sha256').update(bytes).digest(encoding)
const modes=['off','email','yandex','both']
function requireBundle(ok){
  if(!ok)throw Error('Проверь манифест и оба списка файлов сборки пилота.')
}

// Take the sample URLs only from the two pinned inventories. No lesson text,
// paths supplied by the site or executable code are needed for this check.
function samples(bundle,local){
  function read(name){
    const path=join(bundle,name),stat=lstatSync(path)
    requireBundle(stat.isFile()&&stat.size>0&&stat.size<=2*1024*1024)
    return readFileSync(path)
  }
  const {revision,editions,trees}=JSON.parse(read('manifest.json'))
  requireBundle(typeof revision==='string'&&(/^[a-f0-9]{40}$/.test(revision)||local&&revision==='local'))
  const {free,full}=editions
  for(const entry of [free,full]){
    requireBundle(typeof entry.edition==='string'&&/^[a-f0-9]{10}$/.test(entry.edition))
    requireBundle(typeof entry.sha256==='string'&&/^[a-f0-9]{64}$/.test(entry.sha256))
  }
  requireBundle(free.edition!==full.edition&&free.sha256!==full.sha256)
  function inventory(name,digest){
    const bytes=read(name+'/files.sha256'),files=new Map()
    requireBundle(hash(bytes)===digest)
    for(const line of bytes.toString().trimEnd().split('\n')){
      const row=/^([a-f0-9]{64})  ([a-zA-Z0-9._/-]+)$/.exec(line)
      requireBundle(row&&!files.has(row[2]))
      files.set(row[2],row[1])
    }
    requireBundle(files.get('.revision')===hash(revision+'\n'))
    return files
  }
  const site=inventory('public',trees.site),app=inventory('app',trees.accounts)
  requireBundle(site.get('web/index.html')===free.sha256&&app.get('free/web/index.html')===free.sha256&&
    app.get('full/web/index.html')===full.sha256)
  function lessons(prefix){
    const found=new Map()
    for(const [path,digest] of app){
      if(!path.startsWith(prefix))continue
      const file=path.slice(prefix.length),match=/^lesson-([1-9]\d*)-([a-f0-9]{20})\.json$/.exec(file)
      if(!match)continue
      requireBundle(digest.startsWith(match[2])&&!found.has(match[1]))
      found.set(match[1],{path:'/assets/'+file,digest})
    }
    return found
  }
  const guest=lessons('free/web/assets/'),privateFiles=lessons('full/web/assets/')
  const open=guest.values().next().value
  const closed=[...privateFiles].find(([id])=>!guest.has(id))?.[1]
  requireBundle(open&&closed&&site.get('web'+open.path)===open.digest&&!site.has('web'+closed.path))
  return {revision,index:free.sha256,open,closed,trees}
}

async function inspect(response,path,{type,verify}){
  if(response.headers.has('set-cookie'))return 'cookie'
  if(!verify)return 'ok'
  if(response.headers.get('content-type')?.split(';')[0]!==type)return 'mime'
  const chunks=[],limit=path.startsWith('/api/')?65536:8*1024*1024
  let size=0
  for await(const chunk of response.body){
    size+=chunk.length
    if(size>limit)return 'too-large'
    chunks.push(chunk)
  }
  return verify(Buffer.concat(chunks))?'ok':'invalid'
}

function priorChecks(file,{revision,registration,local,timeoutMs,startedAt,target},plan){
  if(file===undefined)return []
  const stat=lstatSync(file)
  if(!stat.isFile()||stat.size>65536)throw Error(usage)
  const r=JSON.parse(readFileSync(file,'utf8'))
  const valid=/^(?:ok|invalid|cookie|mime|too-large|network|timeout|http-[1-5]\d\d)$/
  if(r.target!==target||r.revision!==revision||r.registration!==registration||r.local!==local||r.timeoutMs!==timeoutMs||
     !(Date.parse(r.startedAt)<=Date.parse(r.finishedAt)&&Date.parse(r.finishedAt)<=Date.parse(startedAt))||
     !Array.isArray(r.checks)||r.checks.length!==plan.length||r.ok!==r.checks.every(c=>c.ok)||
     r.checks.some((c,i)=>c.name!==plan[i].name||c.expectedStatus!==plan[i].status||
       typeof c.result!=='string'||!valid.test(c.result)||c.result==='http-'+c.expectedStatus||c.ok!==(c.result==='ok')||
       !c.headersReceived&&c.result!=='timeout'&&c.result!=='network'||
       typeof c.headersReceived!=='boolean'||!Number.isSafeInteger(c.ms)||c.ms<0))throw Error(usage)
  return r.checks
}

export async function observePilot(bundle,registration,{port,timeout=5000,previous}={}){
  const local=port!==undefined
  if(!modes.includes(registration)||!Number.isInteger(timeout)||timeout<1||timeout>30000||
     local&&(!Number.isInteger(port)||port<1024||port>65535))throw Error(usage)
  const origin=local?'http://127.0.0.1:'+port:'https://cyberobarg.ru'
  const {revision,index,open,closed,trees}=samples(bundle,local)
  requireBundle(revision!==legacy||registration==='off')
  // Two local bundles can have the same revision, even on different ports.
  const target=hash(JSON.stringify([origin,trees.site,trees.accounts]))
  const meta={revision,registration,local,target,timeoutMs:timeout,startedAt:new Date().toISOString()}
  const enabled=registration!=='off',email=['email','both'].includes(registration),yandex=['yandex','both'].includes(registration)
  const me=enabled?{in:false,registration:{email,yandex},tester:false}:{in:false}
  const checks=[],plan=[]
  const check=(name,path,status,options={})=>plan.push({name,path,status,options})
  async function run({name,path,status,options}){
    const start=performance.now(),signal=AbortSignal.timeout(timeout)
    let response,result
    try{
      response=await fetch(origin+path,{method:options.method??'GET',signal,redirect:'manual',credentials:'omit',cache:'no-store',
        headers:{'Accept-Encoding':'identity'}})
      result=response.status===status?await inspect(response,path,options):'http-'+response.status
    }catch(error){
      result=signal.aborted?'timeout':error instanceof SyntaxError?'invalid':'network'
    }finally{
      if(response?.body&&!response.bodyUsed)await response.body.cancel().catch(()=>{})
    }
    checks.push({name,ok:result==='ok',expectedStatus:status,result,headersReceived:!!response,ms:Math.round(performance.now()-start)})
  }
  const json=(name,path,verify,status=200)=>check(name,path,status,{type:'application/json',verify:bytes=>verify(JSON.parse(bytes))})
  const head=(name,path,status)=>check(name,path,status,{method:'HEAD'})
  function policy(value,{version,text}){
    return isDeepStrictEqual(value,{version,text,digest:hash(JSON.stringify({version,text}),'base64url')})
  }

  check('site','/',200,{type:'text/html',verify:bytes=>hash(bytes)===index})
  check('open',open.path,200,{type:'application/json',verify:bytes=>hash(bytes)===open.digest})
  head('full','/full/',401)
  head('protected','/full'+closed.path,401)
  head('public-copy',closed.path,404)
  check('health','/healthz',200,{type:'text/plain',verify:bytes=>bytes.toString().trim()==='ok'})
  json('ready','/api/readyz',value=>value?.ok===true)
  json('profile','/api/me',value=>isDeepStrictEqual(value,me))
  let pilot
  json('pilot-consent','/api/consent',value=>{
    pilot=value
    return policy(value,testerConsent)
  })
  const student='/api/consent?student=1'
  if(enabled)json('student-consent',student,value=>policy(value,studentConsent))
  else if(revision===legacy)json('student-consent',student,value=>isDeepStrictEqual(value,pilot))
  else check('student-consent',student,404)
  if(yandex)json('login','/api/login',value=>value?.error==='consent',403)
  else check('login','/api/login',404)
  check('order','/api/order',404)
  head('install','/install',404)
  const prior=priorChecks(previous,meta,plan)
  for(const item of plan)await run(item)
  return {ok:checks.every(item=>item.ok),...meta,finishedAt:new Date().toISOString(),checks,alerts:changes(prior,checks)}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const args=process.argv.slice(2)
  if(args.length===1&&args[0]==='--help')console.log(help)
  else try{
    const previous=args.at(-2)==='--previous'?args.splice(-2)[1]:undefined
    const [bundle,flag,mode,local,value,...extra]=args
    if(!bundle||flag!=='--registration'||!modes.includes(mode)||extra.length||
       local!==undefined&&(local!=='--local-port'||!/^\d{4,5}$/.test(value)))throw Error(usage)
    const report=await observePilot(bundle,mode,{port:local?Number(value):undefined,previous})
    console.log(JSON.stringify(report))
    if(!report.ok)process.exitCode=1
  }catch{
    console.error('Проверь режим регистрации, каталог сборки и предыдущий отчёт пилота.\n'+usage)
    process.exitCode=2
  }
}
