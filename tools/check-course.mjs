// Local acceptance run. Sequential by design. No VM, installation or deployment.
import {spawnSync} from 'node:child_process'
import {appendFileSync,mkdtempSync,readdirSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
const repeat=process.argv[2]==='--repeat=3'?3:1
if(process.argv.length>2&&(repeat!==3||process.argv.length!==3))throw Error('node tools/check-course.mjs [--repeat=3]')
const cwd=fileURLToPath(new URL('../',import.meta.url))
const dir=mkdtempSync(join(tmpdir(),'cyberobarg-check-'))
const log=join(dir,'check.log')
const env={...process.env,COURSE_REPORT:dir,PYTHONDONTWRITEBYTECODE:'1',CHAT_BROWSER:'chromium',ENGINE:'chromium',MOBILE:'0',NAMED:'0'}
const write=s=>{console.log(s);appendFileSync(log,s+'\n')}
write(new Date().toISOString()+' · Node '+process.version+' · '+dir)
function run(program,args){
  const files=args.filter(s=>s.endsWith('.test.mjs')).length
  write('→ '+(files?'node --test --test-concurrency=1 · '+files:args.join(' ')))
  const result=spawnSync(program,args,{cwd,env,encoding:'utf8',maxBuffer:16*1024*1024})
  const out=(result.stdout||'')+(result.stderr||'')
  appendFileSync(log,out)
  if(result.error||result.status!==0){
    console.error(out.slice(-2500),result.error?.message||result.signal||'',log)
    process.exit(1)
  }
  console.log(out.trim().split('\n').slice(files?-8:-2).join('\n'))
}
const node=(...args)=>run(process.execPath,args)
const browser=name=>node('tests/'+name+'-browser.mjs')
node('build.mjs')
const editions=['index.html','web/index.html'].map(file=>
  readFileSync(join(cwd,file),'utf8').match(/name="course-edition" content="([a-f0-9]{10})"/)?.[1])
if(!editions[0]||editions[0]!==editions[1])throw Error('Разные редакции курса в двух сборках')
write('Обе сборки · '+editions[0])
node('--test','--test-concurrency=1',...readdirSync(join(cwd,'tests')).filter(x=>x.endsWith('.test.mjs')).sort().map(x=>'tests/'+x))
run('python3',['tools/test_setup_skills.py'])
node('--input-type=module','-e',"import {createRequire} from 'node:module'; const b=await createRequire(import.meta.url)('playwright').chromium.launch({channel:'chrome'}); console.log('Chrome',b.version()); await b.close()")
for(let i=1;i<=repeat;i++){
  write('QA-03 · '+i+'/'+repeat)
  for(const task of ['experience','recall','second-audit','homework-hints','chat','local-memory'])browser(task)
}
for(const task of ['web','chat-steps','profile-route','course-tree','course-navigation','mvp-contents','practice-plan','strict','student-name','carry','accessibility','recovery','review','tickets','first-practice','lab-preview',
  'mvp-layout','mvp-recovery','mvp-jump','mvp-work','mvp-lesson-load','mvp-business','mvp-tabs','mvp-tickets-entry','mvp-network-layout','mvp-practice-entry','mvp-blank','mvp-feedback','app-zahod'])browser(task)
env.NET_PREVIEW_HTML=join(cwd,'index.html')
browser('net')
write('OK · '+new Date().toISOString())
