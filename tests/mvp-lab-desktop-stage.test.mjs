// Static inspection only. The agent, SSH, the fixtures' shell files and VirtualBox never run.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {copyFileSync,mkdtempSync,writeFileSync,readFileSync,readdirSync,lstatSync,rmSync,mkdirSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {Writable} from 'node:stream'
import {join,dirname,relative,resolve} from 'node:path'
import {gunzipSync,brotliDecompressSync} from 'node:zlib'
import {Script} from 'node:vm'
import {lessons} from '../lab/pilot/lessons.mjs' // Only the source reference data.
import {chapters,works} from '../school/path.mjs'
import {courseTitles} from '../school/lesson-titles.mjs'
import {createLabCards} from '../school/review/lab-cards.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const builder=join(root,'lab/practice-only/desktop/stage.py')
const sha=(body,as='hex')=>createHash('sha256').update(body).digest(as)
function fixture(t){
  const home=mkdtempSync(join(tmpdir(),'cyberobarg-lab-static-'))
  t.after(()=>rmSync(home,{force:true,recursive:true}))
  const stage=(name,port='4173',extra=[],entry=builder)=>spawnSync('python3',['-I','-B','-S',entry,join(home,name),'--site-port',port,...extra],
    {env:{PATH:process.env.PATH,HOME:home,TMPDIR:home},cwd:home,encoding:'utf8'})
  return {home,stage}
}
const pilot='lab/pilot/'
const targets=[
  'web/index.html','web/index.html.br','web/index.html.gz',
  ...'agent-health company desk grading host-memory images lessons lifecycle machines media platform prepare server vbox voice web'.split(' ').map(m=>pilot+m+'.mjs'),
  ...['app.js','styles.css','view.html'].map(m=>pilot+m),
  ...'assets.mjs persona.js persona.css common.js console.html console.js console.css cabinet.html cabinet.js cabinet.css project.js art.js topology.css client.webp host.webp storage.webp'.split(' ').map(m=>pilot+'desk/'+m),
  ...'xterm.js xterm.css addon-fit.js xterm-xterm-6.0.0.LICENSE xterm-addon-fit-0.11.0.LICENSE'.split(' ').map(m=>pilot+'desk/vendor/'+m),
  'school/ascent/icons.svg','assets/ascent/aslan.webp','assets/ascent/golos-text-cyrillic.woff2','assets/ascent/golos-text-latin.woff2',
  'assets/ascent/golos-text-LICENSE','assets/trail/geologica-cyr.woff2','assets/trail/geologica-lat.woff2','assets/trail/geologica-OFL.txt',
  ...lessons.flatMap(t=>t.scripts.map(s=>pilot+'scripts/'+s+'.sh')),
  ...'common.sh backup_rows.py prepare37.sh prepare38.sh prepare45.sh zrepo.sh zserver.sh voice.py'.split(' ').map(s=>pilot+'scripts/'+s),
].sort()
function output(t,extra=[]){
  const {home,stage}=fixture(t),dest=join(home,'bundle')
  const result=stage('bundle','4173',extra)
  assert.equal(result.status,0,result.stderr)
  const manifest=JSON.parse(result.stdout)
  const bytes=name=>readFileSync(join(dest,name))
  const read=name=>bytes(name).toString('utf8')
  return {dest,stage,manifest,bytes,read}
}

test('standalone practice files are an exact, repeatable list with no course payloads',t=>{
  const {stage,dest,manifest,bytes,read}=output(t)
  assert.deepEqual(Object.keys(manifest).sort(),targets)
  const list=readdirSync(dest,{recursive:true}).filter(name=>!lstatSync(join(dest,name)).isDirectory()).sort()
  assert.deepEqual(list,targets)
  assert.equal(targets.filter(x=>x.startsWith(pilot+'scripts/')).length,63)
  for(const file of targets){
    assert(lstatSync(join(dest,file)).isFile())
    assert.equal(manifest[file],sha(bytes(file)),file)
    if(/\.(m?js|html|css|sh|py)$/.test(file)){
      const text=read(file)
      assert.doesNotMatch(text,/daymayr\.webp|lesson-49\.webp|\.cyborg-obarg\/pilot|lesson-index\.mjs|\/school\/path\.mjs|example\d+|zsetup|zdb\.sh|workspaces\.mjs|const solutions|(?:готов(?:ый|ое) (?:пример|решение))|cyborg\.linux\.vbox/i,file)
      if(file.endsWith('.mjs')){
        const syntax=spawnSync(process.execPath,['--check',join(dest,file)],{env:{PATH:process.env.PATH},encoding:'utf8'})
        assert.equal(syntax.status,0,syntax.stderr)
        for(const [,dep] of text.matchAll(/(?:from\s*|import\()['"](\.[^'"]+)['"]/g)){
          assert(targets.includes(relative(dest,resolve(dest,dirname(file),dep))),file+' → '+dep)
        }
      }
      if(file.endsWith('.js')&&!file.includes('/vendor/'))new Script(text,{filename:file})
      if(file.endsWith('.sh')||file.endsWith('.py')){
        const normalized=text=>text.split('\n').filter(l=>!/^\s*#/.test(l))
        assert.deepEqual(normalized(text),normalized(readFileSync(join(root,file),'utf8')),file)
      }
    }
  }
  assert.deepEqual(JSON.parse(stage('again').stdout),manifest)
  const page=read('web/index.html')
  for(const [suffix,open] of [['.gz',gunzipSync],['.br',brotliDecompressSync]]){
    assert.deepEqual(open(bytes('web/index.html'+suffix)),Buffer.from(page))
  }
  assert.match(page,/<meta name="course-edition" content="[a-f0-9]{10}">/)
  for(const tag of ['style','script']){
    const blocks=[...page.matchAll(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>','g'))]
    assert.equal(blocks.length,1)
    assert(page.includes(tag+"-src 'sha256-"+sha(blocks[0][1],'base64')+"'"))
    if(tag==='script')new Script(blocks[0][1])
  }
  assert.doesNotMatch(page,/unsafe-inline|unsafe-eval|<iframe\b|<script\s+src/)
  assert.match(page,/img-src data:;/)
  assert.match(page,/<link rel="icon" href="data:image\/svg\+xml,/)
  assert.match(page,/frame-src http:\/\/127\.0\.0\.1:58715/)
  assert.match(page,/Локальное приложение/)
  const text=targets.filter(f=>/\.(html|m?js|py|sh|css)$/.test(f)).map(read).join('\n')
  for(const lesson of lessons){
    for(const sentence of [lesson.goal,...lesson.steps,...Object.values(lesson.checks)]){
      assert(!text.includes(sentence),'lesson '+lesson.id+' contains a repeated criterion or exercise')
    }
  }
  for(const card of createLabCards(lessons))for(const item of card.topics){
    for(const sentence of [item.answer,item.question])assert(!text.includes(sentence),'repeated feedback '+card.lesson)
  }
  assert.match(read(pilot+'vbox.mjs'),/\.cyborg-obarg\/practice\/vbox/)
  assert.doesNotMatch(read(pilot+'platform.mjs'),/'CyborgObarg','Linux'/)
  const service=read(pilot+'server.mjs')
  assert.doesNotMatch(service,/workspaces|switchWorkspace|['"]example['"]|\bexample:|учебный пример/)
  const listOf=name=>service.match(new RegExp("const "+name+"=\\[([^\\]]+)\\]"))[1].slice(1,-1).split("','")
  const actions=listOf('actions'),messages=listOf('messages')
  assert.equal(actions.length,messages.length)
  assert.deepEqual(actions.filter(x=>['own','resume','example'].includes(x)),[])
  assert.equal(messages[actions.indexOf('check')],'Проверяю задание')
  assert.match(service,/lessons:publicTasks/)
  assert.match(service,/lessons\.map\(\(\{scripts,\.\.\.task\}\)=>task\)/)
  assert.doesNotMatch(read(pilot+'machines.mjs'),/\bguide:/)
  assert.doesNotMatch(read(pilot+'desk/project.js'),/host-commands|dig \+tcp|smbclient|demo\.length/)
  assert.match(read(pilot+'desk/console.js'),/\.cyborg-obarg\/practice\/vbox\/seed\//)
  assert.doesNotMatch(read(pilot+'grading.mjs'),/details\.length|saad_store_db|export async function example\(/)
})

test('all 47 operations use stable work numbers, ordered machine-script pairs and technical keys',t=>{
  const {dest,read}=output(t)
  // The generated work map is pure data. Do not import any executable service modules.
  const source=read(pilot+'lessons.mjs')
  assert.match(source,/^export const lessons=\[[\s\S]*\]\s*$/)
  const rows=JSON.parse(source.slice(source.indexOf('=')+1))
  assert.equal(rows.length,47)
  assert.equal(rows.reduce((a,t)=>a+Object.keys(t.checks).length,0),250)
  assert.deepEqual(rows.map(t=>t.id),chapters.flatMap(c=>c.ids).slice(2))
  assert.deepEqual(rows.filter(r=>r.no!==r.n).map(r=>[r.no,r.id,r.n]),
    [[21,45,22],[22,6,21],[30,44,33],[31,18,30],[32,19,31],[33,40,32]])
  for(const [i,row] of rows.entries()){
    const src=lessons[i]
    assert.equal(row.no,i+3)
    assert.equal(row.n,works.indexOf(row.id)+1)
    assert.equal(row.title,courseTitles[row.id])
    for(const key of ['id','n','no','ids','scripts','projectIds','url'])assert.deepEqual(row[key],src[key],row.id+' '+key)
    for(const key of ['prepare','manual','restartCheck','temporary'])assert.equal(!!row[key],!!src[key],row.id+' '+key)
    assert.deepEqual(Object.keys(row.checks),Object.keys(src.checks))
    assert.deepEqual(Object.values(row.checks),Object.keys(src.checks).map((_,i)=>'Пункт '+(i+1)))
    assert(Object.keys(row).every(k=>['id','n','no','ids','scripts','projectIds','url','title','checks','prepare','manual','restartCheck','temporary'].includes(k)))
    const html=read('web/index.html')
    assert(html.includes('data-work="'+row.n+'" data-lesson="'+row.id+'"'))
    assert(html.includes('href="http://127.0.0.1:4173/#/lesson/'+row.id+'"'))
    for(const script of row.scripts)assert(existsSync(join(dest,pilot+'scripts/'+script+'.sh')))
  }
})

test('rejects invalid ports and existing output, custom ports are isolated',t=>{
  const {home,stage}=fixture(t)
  for(const p of ['0','80','65536','58618','58715','http://example.test',' 4173','+4173','4173/path']){
    assert.notEqual(stage('invalid',p).status,0,p)
    assert(!existsSync(join(home,'invalid')))
  }
  for(const extra of [['--web-port','4173'],['--agent-port','4173'],['--web-port','58715']])
    assert.notEqual(stage('invalid','4173',extra).status,0)
  mkdirSync(join(home,'existing'))
  writeFileSync(join(home,'existing','mine'),'untouched')
  assert.notEqual(stage('existing').status,0)
  assert.deepEqual(readdirSync(join(home,'existing')),['mine'])
  assert.equal(readFileSync(join(home,'existing','mine'),'utf8'),'untouched')
  const {read}=output(t,['--web-port','59010','--agent-port','59011'])
  assert.match(read('web/index.html'),/frame-src http:\/\/127\.0\.0\.1:59011/)
  assert.match(read(pilot+'server.mjs'),/port=59011\b/)
  assert.match(read(pilot+'server.mjs'),/127\.0\.0\.1:59010/)
  assert.match(read(pilot+'platform.mjs'),/127\.0\.0\.1:59010/)
  assert.match(read(pilot+'agent-health.mjs'),/daymayr-practice-47-v1-59010-59011/)
})

test('the static handler exposes just the host page, with no socket or agent import',async t=>{
  const {dest,bytes}=output(t)
  const {serveCourse}=await import(pathToFileURL(join(dest,pilot+'web.mjs')).href)
  async function get(url,method='GET',accept='',host='127.0.0.1:58618'){
    const req={url,method,headers:{host,'accept-encoding':accept},socket:{localPort:58618}}
    const written=[]
    const res=new Writable({write(chunk,_,done){written.push(chunk);done()}})
    res.writeHead=(status,headers)=>Object.assign(res,{status,headers})
    await serveCourse(req,res)
    return {body:Buffer.concat(written),headers:res.headers,status:res.status}
  }
  for(const path of ['/','/index.html'])for(const [accept,suffix] of [['',''],['br, gzip','.br'],['gzip','.gz']]){
    const result=await get(path,'GET',accept),head=await get(path,'HEAD',accept)
    assert.equal(result.status,200)
    assert.deepEqual(result.body,bytes('web/index.html'+suffix))
    assert.equal(result.headers['Content-Length'],result.body.length)
    assert.deepEqual(head.headers,result.headers)
    assert.equal(head.body.length,0)
  }
  for(const path of ['/assets/lesson-49-'+'a'.repeat(20)+'.json','/course','/index.html.gz','/lab-status','/api/state','/embed/22','/installer']){
    assert.equal((await get(path)).status,404,path)
  }
  assert.equal((await get('/','POST')).status,404)
  assert.equal((await get('/','GET','','localhost:58618')).status,404)
})

test('a tree with only public labels and the technical inputs produces the same files',t=>{
  const {home,stage}=fixture(t),src=join(home,'minimal-source'),here='lab/practice-only/desktop/'
  const minimal=join(src,here,'stage.py')
  const inputs=targets.filter(f=>!f.startsWith('web/')&&!['lessons.mjs','app.js','styles.css','view.html'].some(n=>f===pilot+n))
  const files=['stage.py','tasks.mjs','adapt.mjs','generate.mjs','receipts.mjs','client.js','client.html','client.css','panel.js','panel.html','panel.css']
  for(const name of [...inputs,...files.map(f=>here+f)]){
    mkdirSync(dirname(join(src,name)),{recursive:true})
    copyFileSync(join(root,name),join(src,name))
  }
  writeFileSync(join(src,'school/path.mjs'),'export const chapters='+JSON.stringify(chapters.map(({title,ids})=>({title,ids})))+
    ',works='+JSON.stringify(works))
  writeFileSync(join(src,'school/lesson-titles.mjs'),'export const courseTitles='+JSON.stringify(courseTitles))
  const {version,build}=JSON.parse(readFileSync(join(root,pilot+'version.json')))
  const release=join(src,pilot+'version.json')
  writeFileSync(release,JSON.stringify({version,build,notes:['private note must not enter the page']}))
  const reduced=stage('minimal','4173',[],minimal)
  assert.equal(reduced.status,0,reduced.stderr)
  assert.deepEqual(JSON.parse(reduced.stdout),JSON.parse(stage('reference').stdout))
  for(const invalid of [{version:'1.2.3 /home/test',build},{version,build:'20\nprivate'}]){
    writeFileSync(release,JSON.stringify(invalid))
    assert.notEqual(stage('invalid-version','4173',[],minimal).status,0)
    assert(!existsSync(join(home,'invalid-version')))
  }
  writeFileSync(release,JSON.stringify({version,build}))
  const changed=join(src,pilot+'scripts/check4.sh')
  writeFileSync(changed,'# Новая непроверенная строка\n'+readFileSync(changed,'utf8'))
  assert.notEqual(stage('unreviewed','4173',[],minimal).status,0)
  assert(!existsSync(join(home,'unreviewed')))
})
