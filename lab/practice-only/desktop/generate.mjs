// Read source bytes only. No package hooks, running pilot, terminals or VM tools.
import {readFileSync,realpathSync,lstatSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {gzipSync,brotliCompressSync} from 'node:zlib'
import {tasks,groups} from './tasks.mjs'
import {adapt,practiceTarget,practiceLinks} from './adapt.mjs'

const target=practiceTarget(process.argv.slice(2))
const {config}=target
const {agent}=config
const hash=(text,format='hex')=>createHash('sha256').update(text).digest(format)
const root=new URL('../../../',import.meta.url),pilot='lab/pilot/'
const contents=Object.create(null)
function read(name,base=root){
  const filename=fileURLToPath(new URL(name,base))
  if(realpathSync(filename)!==filename||!lstatSync(filename).isFile())throw Error('Нужен обычный файл '+name)
  return readFileSync(filename)
}
const own=name=>read(name,import.meta.url).toString('utf8')
function add(path,body){
  if(contents[path]||!body.length)throw Error('Проверь '+path)
  contents[path]=Buffer.from(body).toString('base64')
}
const modules='agent-health company desk grading host-memory images lifecycle machines media platform prepare server vbox voice web'
const desk='assets.mjs persona.js persona.css common.js console.html console.js console.css cabinet.html cabinet.js cabinet.css project.js art.js topology.css'
for(const file of [...modules.split(' ').map(m=>m+'.mjs'),...desk.split(' ').map(m=>'desk/'+m)]){
  add(pilot+file,adapt(file,read(pilot+file).toString('utf8'),config))
}
for(const file of ['assets/ascent/aslan.webp','assets/ascent/golos-text-cyrillic.woff2','assets/ascent/golos-text-latin.woff2',
  'assets/ascent/golos-text-LICENSE','assets/trail/geologica-cyr.woff2','assets/trail/geologica-lat.woff2',
  'assets/trail/geologica-OFL.txt','school/ascent/icons.svg',
  ...['host.webp','client.webp','storage.webp','vendor/xterm.js','vendor/xterm.css','vendor/addon-fit.js',
    'vendor/xterm-xterm-6.0.0.LICENSE','vendor/xterm-addon-fit-0.11.0.LICENSE'].map(f=>pilot+'desk/'+f)]){
  add(file,read(file))
}
const scripts=[...tasks.flatMap(t=>t.scripts.map(s=>s+'.sh')),
  'common.sh','backup_rows.py','prepare37.sh','prepare38.sh','prepare45.sh','zrepo.sh','zserver.sh','voice.py']
if(scripts.length!==63||new Set(scripts).size!==63)throw Error('Проверь список служебных файлов')
const reviewed=[]
for(const file of scripts.sort()){
  const path=pilot+'scripts/'+file
  const body=read(path).toString('utf8')
  // Only previously reviewed, whole-line prose comments in the checkers.
  // Non-comment bytes, shebangs and the other eight runtime files stay intact.
  const source=file.startsWith('check')?body.split('\n').filter((line,index)=>{
    if(!/^[ \t]*# .*?[А-Яа-яЁё]/.test(line))return true
    reviewed.push([file.slice(0,-3),index+1,line])
    return false
  }).join('\n'):body
  add(path,source)
}
// A new line inside a here-document may be data, even when it starts with '#'.
// Approve the exact set above only after checking file, line number and content.
if(reviewed.length!==181||hash(JSON.stringify(reviewed))!=='6543d02da6d2964d23866ce38c0a8bfeae518b59371a744d63f5feed7a14ce58'){
  throw Error('Проверь список комментариев в файлах проверок до упаковки.')
}
add(pilot+'lessons.mjs','export const lessons='+JSON.stringify(tasks)+'\n')
const bridge=own('receipts.mjs').replace(/^export /gm,'')
for(const [file,out] of [['panel.js','app.js'],['panel.css','styles.css'],['panel.html','view.html']]){
  add(pilot+out,(out==='app.js'?bridge+'\n':'')+own(file))
}

// Only the host's route checks and criterion keys leave the agent. No script names.
const map=tasks.map(({n,no,id,ids,projectIds,checks,restartCheck})=>({n,no,id,ids,projectIds,keys:Object.keys(checks),restartCheck}))
// Only numeric release labels belong in the local support summary.
const {version,build}=JSON.parse(read(pilot+'version.json'))
if(typeof version!=='string'||!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version)||typeof build!=='string'||!/^\d{1,8}$/.test(build)){
  throw Error('Проверь версию и номер сборки Lab.')
}
const payload=JSON.stringify({...config,version,build,tasks:map}).replaceAll('<','\\u003c')
const script=bridge+'\n'+own('client.js')+'\nopenPractice('+payload+')\n'
const style=own('client.css')
const csp=`default-src 'none'; img-src data:; script-src 'sha256-${hash(script,'base64')}'; style-src 'sha256-${hash(style,'base64')}'; frame-src http://127.0.0.1:${agent}; connect-src 'self'; base-uri 'none'; form-action 'none'`
const html=practiceLinks(own('client.html'),groups,tasks,target).replace('@@CSP@@',()=>csp)
  .replace('@@STYLE@@',()=>style).replace('@@SCRIPT@@',()=>script)
const page=Buffer.from(html.replace('@@EDITION@@',hash(html).slice(0,10)))
if(/@@[A-Z]+@@/.test(page.toString()))throw Error('Не заполнена страница практики')
add('web/index.html',page)
add('web/index.html.gz',gzipSync(page))
add('web/index.html.br',brotliCompressSync(page))
process.stdout.write(JSON.stringify(contents))
