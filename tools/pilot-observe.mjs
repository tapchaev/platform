// One guest check against a trusted tester-package bundle. Never open the
// archived application, follow a redirect, start a sign-in or send credentials.
import {createHash} from 'node:crypto'
import {lstatSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {studentConsent,testerConsent} from '../school/owner.mjs'

const usage='node tools/pilot-observe.mjs BUNDLE --registration off|email|yandex|both [--local-port PORT]'
const help=[usage,
  'BUNDLE — каталог от tools/tester-package.mjs. Укажи ожидаемые способы обычной регистрации.',
  'off оставляет только приглашения. Режим both ожидает почту и Яндекс ID.',
  'Один гостевой проход по https://cyberobarg.ru. Для локального теста --local-port задаёт порт на 127.0.0.1.',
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
  return {revision,index:free.sha256,open,closed}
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

export async function observePilot(bundle,registration,{port,timeout=5000}={}){
  const local=port!==undefined
  if(!modes.includes(registration)||!Number.isInteger(timeout)||timeout<1||timeout>30000||
     local&&(!Number.isInteger(port)||port<1024||port>65535))throw Error(usage)
  const origin=local?'http://127.0.0.1:'+port:'https://cyberobarg.ru'
  const {revision,index,open,closed}=samples(bundle,local)
  requireBundle(revision!==legacy||registration==='off')
  const enabled=registration!=='off',email=['email','both'].includes(registration),yandex=['yandex','both'].includes(registration)
  const me=enabled?{in:false,registration:{email,yandex},tester:false}:{in:false}
  const checks=[]
  async function check(name,path,status,options={}){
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
    checks.push({name,ok:result==='ok',expectedStatus:status,result,ms:Math.round(performance.now()-start)})
  }
  const json=(name,path,verify,status=200)=>check(name,path,status,{type:'application/json',verify:bytes=>verify(JSON.parse(bytes))})
  const head=(name,path,status)=>check(name,path,status,{method:'HEAD'})
  function policy(value,{version,text}){
    return isDeepStrictEqual(value,{version,text,digest:hash(JSON.stringify({version,text}),'base64url')})
  }

  await check('site','/',200,{type:'text/html',verify:bytes=>hash(bytes)===index})
  await check('open',open.path,200,{type:'application/json',verify:bytes=>hash(bytes)===open.digest})
  await head('full','/full/',401)
  await head('protected','/full'+closed.path,401)
  await head('public-copy',closed.path,404)
  await check('health','/healthz',200,{type:'text/plain',verify:bytes=>bytes.toString().trim()==='ok'})
  await json('ready','/api/readyz',value=>value?.ok===true)
  await json('profile','/api/me',value=>isDeepStrictEqual(value,me))
  let pilot
  await json('pilot-consent','/api/consent',value=>{
    pilot=value
    return policy(value,testerConsent)
  })
  const student='/api/consent?student=1'
  if(enabled)await json('student-consent',student,value=>policy(value,studentConsent))
  else if(revision===legacy)await json('student-consent',student,value=>isDeepStrictEqual(value,pilot))
  else await check('student-consent',student,404)
  if(yandex)await json('login','/api/login',value=>value?.error==='consent',403)
  else await check('login','/api/login',404)
  await check('order','/api/order',404)
  await head('install','/install',404)
  return {ok:checks.every(item=>item.ok),revision,registration,local,timeoutMs:timeout,checks}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [bundle,flag,mode,local,value,...extra]=process.argv.slice(2)
  if(bundle==='--help'&&!flag)console.log(help)
  else try{
    if(!bundle||flag!=='--registration'||!modes.includes(mode)||extra.length||
       local!==undefined&&(local!=='--local-port'||!/^\d{4,5}$/.test(value)))throw Error(usage)
    const report=await observePilot(bundle,mode,{port:local?Number(value):undefined})
    console.log(JSON.stringify(report))
    if(!report.ok)process.exitCode=1
  }catch{
    console.error('Проверь режим регистрации и каталог сборки пилота.\n'+usage)
    process.exitCode=2
  }
}
