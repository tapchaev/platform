// The archive is data only. No app, real process of Lab, VM or socket is started.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join,relative} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {Writable} from 'node:stream'
import {brotliDecompressSync,gunzipSync} from 'node:zlib'
import {chapters,works} from '../school/path.mjs'
import {courseTitles} from '../school/lesson-titles.mjs'

const builder=fileURLToPath(new URL('../lab/practice-only/package.py',import.meta.url))
const entries=['web/index.html','web/index.html.br','web/index.html.gz']
const fields=['-I','-B','-S']
function sandbox(t){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'cyberobarg-practice-')))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const options={cwd:root,env:{PATH:process.env.PATH,TMPDIR:root,TEMP:root,TMP:root},encoding:'utf8'}
  const build=(port,script=builder)=>{
    const file=execFileSync('python3',[...fields,script,'--port',String(port)],options).trim()
    assert.match(relative(root,file),/^cyberobarg-practice-preview-[\w-]+\/practice-preview\.zip$/)
    assert.deepEqual(readdirSync(dirname(file)),['practice-preview.zip'])
    return file
  }
  return {root,options,build}
}
function verifyArchive(file,options){
  // Read by name, never extract arbitrary paths from the archive.
  const source=`import base64, json, stat, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as archive:
    assert archive.testzip() is None
    assert len(archive.infolist()) == 3
    for member in archive.infolist():
        mode = member.external_attr >> 16
        assert stat.S_ISREG(mode) and mode & 0o111 == 0
        assert not member.comment and not member.extra
    assert not archive.comment
    print(json.dumps({entry.filename:base64.b64encode(archive.read(entry)).decode() for entry in archive.infolist()}))`
  const parts=JSON.parse(execFileSync('python3',[...fields,'-c',source,file],options))
  assert.deepEqual(Object.keys(parts).sort(),entries)
  const files=Object.fromEntries(entries.map(name=>[name,Buffer.from(parts[name],'base64')]))
  assert.deepEqual(brotliDecompressSync(files[entries[1]]),files[entries[0]])
  assert.deepEqual(gunzipSync(files[entries[2]]),files[entries[0]])
  return files
}

test('4.3 · отдельный архив с 47 заголовками, без учебных материалов и программы',t=>{
  const {options,build}=sandbox(t)
  const first=build(4173),second=build(4173)
  assert.deepEqual(readFileSync(first),readFileSync(second))
  const files=verifyArchive(first,options),html=files[entries[0]].toString('utf8')
  assert.match(html,/<meta name="course-edition" content="[a-f0-9]{10}">/)
  assert.match(html,/default-src 'none'/)
  assert.doesNotMatch(html,/<(?:script|iframe|form|base|img|object|embed|code|pre)\b|\bon\w+=|url\(|@import|\/api\/|\/full\/|\/install\b|daymayr-lab:|course-\w+\.js|data:|base64/i)
  const links=[...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1])
  const publicIDs=chapters.flatMap(c=>c.ids).slice(2)
  assert.equal(publicIDs.length,47)
  assert.deepEqual(links,['/courses',...publicIDs.map(id=>'/lesson/'+id)].map(path=>'http://127.0.0.1:4173/#'+path))
  const labels=[...html.matchAll(/<li id="\/lesson\/(\d+)" data-work="(\d+)">[\s\S]*?<span class="number">(\d+)<\/span><span class="name">([^<]+)<\/span>/g)]
  assert.deepEqual(labels.map(m=>[+m[1],+m[2],+m[3],m[4]]),publicIDs.map((id,i)=>[id,works.indexOf(id)+1,i+3,courseTitles[id]]))
  for(const chapter of chapters)for(const text of [chapter.request,chapter.result])assert.ok(!html.includes(text))
  assert.equal(html.split('Бесплатно').length-1,2)
  assert.equal(html.split('По заказу').length-1,45)
})

test('4.3 · для сборки достаточно двух справочников без материалов, проверок и программы Lab',t=>{
  const {root,build,options}=sandbox(t)
  const code=join(root,'isolated')
  const stage=(name,body)=>{
    const path=join(code,name)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,body)
  }
  for(const name of ['lab/practice-only/catalog.mjs','lab/practice-only/package.py','school/lesson-titles.mjs'])
    stage(name,readFileSync(new URL('../'+name,import.meta.url)))
  // Deliberately drop the stories, requests and answers from the path model.
  const publicChapters=chapters.map(({title,ids})=>({title,ids}))
  stage('school/path.mjs','export const chapters='+JSON.stringify(publicChapters)+',works='+JSON.stringify(works))
  const script=join(code,'lab/practice-only/package.py')
  assert.deepEqual(readFileSync(build(4173)),readFileSync(build(4173,script)))
  const titles={...courseTitles,3:'Файлы <пробный заголовок> & папки'}
  stage('school/lesson-titles.mjs','export const courseTitles='+JSON.stringify(titles))
  const html=verifyArchive(build(4173,script),options)[entries[0]].toString('utf8')
  assert.match(html,/Файлы &lt;пробный заголовок&gt; &amp; папки/)
  assert.ok(!html.includes(titles[3]))
})

test('4.3 · стенд принимает только порт локального курса и не использует адреса агента Lab',t=>{
  const {root,options}=sandbox(t)
  for(const port of ['','0','65536','58618','58715','http://example.test','4173/path','-1']){
    const child=spawnSync('python3',[...fields,builder,'--port',port],options)
    assert.notEqual(child.status,0,port)
    assert.match(child.stderr,/port/)
    assert.equal(child.stdout,'')
  }
  assert.deepEqual(readdirSync(root),[])
})

test('4.3 · штатный статический обработчик читает страницу во всех кодировках, прежних уроков в архиве нет',async t=>{
  const {root,options,build}=sandbox(t)
  const files=verifyArchive(build(5177),options)
  for(const [name,bytes] of Object.entries(files)){
    mkdirSync(dirname(join(root,name)),{recursive:true})
    writeFileSync(join(root,name),bytes)
  }
  // The unmodified static function depends on its location relative to web/.
  // Do not import course.mjs or server.mjs, which would start the agent.
  const module=join(root,'lab/pilot/web.mjs')
  mkdirSync(dirname(module),{recursive:true})
  copyFileSync(new URL('../lab/pilot/web.mjs',import.meta.url),module)
  const {serveCourse}=await import(pathToFileURL(module))
  async function get(url,method,coding){
    const chunks=[]
    const res=new Writable({write(chunk,encoding,next){chunks.push(chunk);next()}})
    res.writeHead=(status,headers)=>Object.assign(res,{status,headers})
    await serveCourse({method,url,headers:{host:'127.0.0.1:58618','accept-encoding':coding},socket:{localPort:58618}},res)
    return {status:res.status,headers:res.headers,bytes:Buffer.concat(chunks)}
  }
  for(const [coding,name] of [['identity',entries[0]],['br',entries[1]],['gzip',entries[2]]]){
    for(const url of ['/','/index.html'])for(const method of ['GET','HEAD']){
      const r=await get(url,method,coding)
      assert.equal(r.status,200)
      assert.equal(r.headers['Content-Length'],files[name].length)
      assert.equal(r.headers['Content-Encoding']||'identity',coding)
      assert.deepEqual(r.bytes,method==='HEAD'?Buffer.alloc(0):files[name])
    }
  }
  for(const url of ['/install','/lab/latest.json','/assets/lesson-49-'+'c'.repeat(20)+'.json']){
    assert.equal((await get(url,'GET','identity')).status,404)
  }
})
