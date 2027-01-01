// The full course has its own check-course.mjs run. This exercises the
// account integration and the two local editions, with synthetic fixtures.
import {spawnSync} from 'node:child_process'
import {appendFileSync,mkdirSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {homedir,tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {buildTrial} from './mvp-preview.mjs'
import {completion,supplement} from './mvp-supplement.mjs'

const all=process.argv[2]==='--all'
if(process.argv.length!==(all?3:2))throw Error('node tools/check-mvp.mjs [--all]')
const cwd=fileURLToPath(new URL('../',import.meta.url))
const report=mkdtempSync(join(tmpdir(),'cyberobarg-mvp-'))
const log=join(report,'check.log')
const env={...process.env,PYTHONDONTWRITEBYTECODE:'1',CHAT_BROWSER:'chromium',ENGINE:'chromium',MOBILE:'0'}
for(const key of ['ONLY','SHOW_BROWSER','TRIAL','MVP_SHOTS','MVP_CSP_BROWSER','LAB_UI_PREVIEW','CONTROL_REPORT'])delete env[key]
const extraJobs=supplement(env)
const results=[]
function record(text){
  appendFileSync(log,text+'\n')
  console.log(text)
}
function save(result){
  results.push(result)
  writeFileSync(join(report,'steps.json'),JSON.stringify(results,null,2))
}
function run(args,extra={},program=process.execPath){
  const files=args.filter(arg=>arg.endsWith('.test.mjs')).length
  const label=files>1?'node --test · '+files:args.join(' ')
  const start=Date.now(),engine=extra.CHAT_BROWSER
  record('→ '+(engine?engine+' · ':'')+label)
  const job=spawnSync(program,args,{cwd,env:{...env,...extra},encoding:'utf8',timeout:600000,
    maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']})
  const text=(job.stdout||'')+(job.stderr||'')
  appendFileSync(log,text+'\n')
  const ok=job.status===0&&!job.error&&!/^request failed$/m.test(text)
  save({label,engine,ok,ms:Date.now()-start})
  if(!ok){
    console.error(text.trim().split('\n').slice(-18).join('\n'))
    throw job.error||Error('Не прошла проверка '+label+' · '+log)
  }
  console.log(text.trim().split('\n').slice(-2).join('\n'))
}
const browser=(name,settings)=>run(['tests/'+name+'-browser.mjs'],settings)
function check(engine){
  const settings={ENGINE:engine,CHAT_BROWSER:engine}
  let local
  if(engine==='firefox'&&process.platform==='darwin'){
    local=mkdtempSync(join(tmpdir(),'cyberobarg-firefox-'))
    // Create these first so macOS doesn't protect a temporary profile as a real home.
    for(const dir of ['Documents','Downloads','Library/Application Support'])mkdirSync(join(local,dir),{recursive:true})
    Object.assign(settings,{HOME:local,CFFIXED_USER_HOME:local,TMPDIR:local,
      PLAYWRIGHT_BROWSERS_PATH:env.PLAYWRIGHT_BROWSERS_PATH||join(homedir(),'Library/Caches/ms-playwright')})
  }
  try{
    for(const spec of ['account-auth','account-email','account-sync','account-order','account-preview',
      'mvp-profile','mvp-shared','mvp-paid','mvp-reorder','mvp-pricing','mvp-separate-payment','mvp-network-module',
      'mvp-entry-modules','mvp-views','mvp-early','mvp-year','mvp-past','mvp-lab-progress'])browser(spec,settings)
    if(engine!=='chromium'){
      browser('mvp-edition',settings)
      browser('mvp-checkout-a11y',{...settings,MVP_SHOTS:join(report,'account-'+engine)})
      browser('mvp-lab-desktop',settings)
      browser('mvp-lab-desktop-links',settings)
    }
    run(['--test','--test-concurrency=1','tests/mvp-identity-review.test.mjs','tests/mvp-privacy-csp.test.mjs','tests/mvp-allowed-editions.test.mjs'],
      {...settings,MVP_CSP_BROWSER:'1',MVP_IDENTITY_BROWSER:'1',MVP_ACCESS_BROWSER:'1'})
  }finally{
    // macOS may still write Firefox preferences after the process has exited.
    if(local)rmSync(local,{recursive:true,force:true,maxRetries:8,retryDelay:125})
  }
}

record(new Date().toISOString()+' · '+process.version+' · '+report)
run(['build.mjs'])
const tests=readdirSync(join(cwd,'tests')).filter(name=>/^(?:accounts?(?:-|\.)|mvp-|legacy-)/.test(name)&&name.endsWith('.test.mjs'))
run(['--test','--test-concurrency=1',...tests.sort().map(file=>'tests/'+file)])
const built=buildTrial()
try{
  Object.assign(env,{MVP_FREE_WEB:built.free,MVP_FULL_WEB:built.full})
  run(['tests/mvp-edition-content.mjs'])
  run(['tools/mvp-readiness.mjs','--local',dirname(dirname(built.free))])
  for(const item of extraJobs){
    if(item.args)run(item.args,{},item.program)
    else {
      save({...item,ok:null,skipped:true,ms:0})
      record('Пропуск · '+item.reason)
    }
  }
  browser('mvp-lab-desktop')
  browser('mvp-lab-desktop-links')
  browser('mvp-edition',{MVP_SHOTS:join(report,'guest')})
  browser('mvp-contents',{MVP_CONTENTS_SHOTS:join(report,'contents')})
  browser('mvp-checkout-a11y',{MVP_SHOTS:join(report,'account')})
  const separate=buildTrial({rehearsal:true})
  try{
    Object.assign(env,{MVP_SEPARATE_FREE_WEB:separate.free,MVP_SEPARATE_FULL_WEB:separate.full})
    run(['--test','--test-concurrency=1','tests/mvp-course-stand.test.mjs'])
    for(const engine of all?['chromium','webkit','firefox']:['chromium'])check(engine)
  }finally{separate.clean()}
  if(all){
    for(const mobile of ['0','1'])browser('mvp-controls',{MOBILE:mobile,CONTROL_REPORT:join(report,'controls-'+mobile+'.json')})
    browser('mvp-performance',{MVP_PERF_OUTPUT:join(report,'performance.json')})
  }
  const {passed,skipped,code}=completion(results,all)
  record((skipped?'Частично':'OK')+' · '+passed+' пройдено · '+skipped+' пропущено · '+new Date().toISOString()+' · '+report)
  if(code)process.exitCode=code
}finally{built.clean()}
