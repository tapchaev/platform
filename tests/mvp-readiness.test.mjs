import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,renameSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {brotliCompressSync,gzipSync} from 'node:zlib'
import {trialTag} from '../school/trial-offer.mjs'
import {hash,recordPair} from '../tools/mvp-edition.mjs'
import {assess,example} from '../tools/mvp-readiness.mjs'

// Real manifest format, tiny synthetic lessons. Never point mutation tests at
// a working copy or an operator-provided release.
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'cyberobarg-release-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const pair={}
  for(const kind of ['free','full']){
    const web=pair[kind]=join(root,kind,'web')
    mkdirSync(join(web,'assets'),{recursive:true})
    const write=(name,body)=>{
      writeFileSync(join(web,name),body)
      writeFileSync(join(web,name+'.br'),brotliCompressSync(body))
      writeFileSync(join(web,name+'.gz'),gzipSync(body))
    }
    const names=[]
    function asset(name,ext,body){
      const file=name+'-'+hash(body).slice(0,20)+'.'+ext
      names.push(file)
      write('assets/'+file,body)
      return 'assets/'+file
    }
    for(let id=1;id<=(kind==='free'?4:49);id++){
      asset('lesson-'+id,'json',JSON.stringify({brief:'Локальный урок '+id,dialogue:[],project:'пример'}))
    }
    if(kind==='full')asset('lesson-11','js','export default 11')
    const module=asset('course','js',JSON.stringify(names))
    const school=asset('school','js','fixture')
    writeFileSync(join(web,'.generated.json'),JSON.stringify(names))
    const label=hash(kind).slice(0,10)
    write('index.html','<meta name="course-edition" content="'+label+'"><meta name="course-access" content="'+kind+'">'+
      '<meta name="course-offer" content="'+trialTag+'">'+module+school)
  }
  recordPair(pair)
  return {root,pair}
}

const check=(report,code)=>{
  assert.equal(report.paidReady,false)
  assert.equal(report.localReady,false)
  assert.ok(report.issues.some(entry=>entry.code===code),JSON.stringify(report.issues))
}

test('Приватная пара годится только для локального показа, включая временную сборку',t=>{
  const {root}=fixture(t)
  const report=assess(root)
  assert.equal(report.localReady,true)
  assert.equal(report.paidReady,false)
  assert.deepEqual(report.issues,[])
  assert.match(JSON.stringify(report.blockers),/имитатор/)
  assert.equal(report.evidence.protectedPaths,54)
  assert.ok(report.evidence.responses>=54*8)
  for(const kind of ['free','full'])writeFileSync(join(root,kind,'index.html'),'private offline')
  assert.deepEqual(assess(root),report)
})

test('Открытая статика, общий корень и установка Lab отклоняются до запуска',t=>{
  const {root,pair}=fixture(t)
  for(const source of ['.','web/','free/web','full/web','index.html','/install','/latest.json','/lab/0.4.0/Lab.dmg'])
    check(assess(root,{...example(),publicRoots:[source]}),'publicRoots')
  for(const path of [pair.free,pair.full])check(assess(path),'web')
  check(assess(join(pair.free,'index.html')),'offline')
  for(const path of ['index.html','install','latest.json','DAYMAYR-Lab.tar.gz','free/web/install','full/web/assets/extra.zip']){
    const file=join(root,path)
    writeFileSync(file,'fake archive')
    check(assess(root),path==='index.html'?'offline':'lab')
    unlinkSync(file)
  }
  check(assess(root,{...example(),labDownloads:true}),'labDownloads')
})

test('Нет подмены стенда, конфигурации, почты, магазина или постоянной базы',t=>{
  const {root}=fixture(t)
  const bad={host:'0.0.0.0',entry:'server/main.mjs',course:'web/',yandex:'external',
    mail:'external',payment:'test-shop',database:'stored.sqlite',publicRoots:null,labDownloads:'false'}
  for(const [key,value] of Object.entries(bad)){
    check(assess(root,{...example(),[key]:value}),key)
    const missing=example()
    delete missing[key]
    check(assess(root,missing),key)
  }
  for(const input of [null,false,[],{...example(),paidReady:true}])check(assess(root,input),'schema')
})

test('Сверяются все файлы, ссылки и сжатые копии даже с новым местным PAIR.json',t=>{
  const {root,pair}=fixture(t)
  const manifest=join(root,'PAIR.json')
  const refresh=()=>{unlinkSync(manifest);recordPair(pair)}
  const extra=join(pair.full,'assets','unlisted.js')
  writeFileSync(extra,'unlisted')
  refresh()
  check(assess(root),'layout')
  unlinkSync(extra)
  check(assess(root),'pair')
  refresh()
  const elsewhere=mkdtempSync(join(tmpdir(),'cyberobarg-release-link-'))
  t.after(()=>rmSync(elsewhere,{recursive:true,force:true}))
  const real=join(elsewhere,'original')
  renameSync(pair.free,real)
  symlinkSync(real,pair.free,'dir')
  check(assess(root),'layout')
  unlinkSync(pair.free)
  renameSync(real,pair.free)
  assert.equal(assess(root).localReady,true)
  writeFileSync(join(pair.free,'index.html.gz'),gzipSync('different'))
  refresh()
  check(assess(root),'content')
})

test('Код выхода не разрешает платный запуск и не выдаёт присланные значения',t=>{
  const {root}=fixture(t)
  const script=fileURLToPath(new URL('../tools/mvp-readiness.mjs',import.meta.url))
  const run=(args,input='')=>spawnSync(process.execPath,[script,...args],{encoding:'utf8',input,timeout:10000})
  const template=run(['--example'])
  assert.equal(template.status,0)
  assert.deepEqual(JSON.parse(template.stdout),example())
  const local=run(['--local',root,'--stdin'],template.stdout)
  assert.equal(local.status,0)
  assert.equal(JSON.parse(local.stdout).paidReady,false)
  const paid=run(['--paid',root,'--stdin'],template.stdout)
  assert.equal(paid.status,1)
  assert.deepEqual(JSON.parse(paid.stdout),JSON.parse(local.stdout))
  const unexpected=run(['--local',root,'--stdin'],JSON.stringify({...example(),test:'private-marker'}))
  assert.equal(unexpected.status,1)
  assert.doesNotMatch(unexpected.stdout+unexpected.stderr,/private-marker|cyberobarg-release-/)
  for(const args of [[],['--paid'],['--local',root,'extra'],['--example','extra'],['--local',root,'--stdin']]){
    const invalid=run(args,'broken-private-marker')
    assert.equal(invalid.status,2)
    assert.doesNotMatch(invalid.stderr+invalid.stdout,/private-marker|cyberobarg-release-/)
  }
})
