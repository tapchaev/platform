import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read,readdirSync as ls,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {brotliDecompressSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {serveCourse} from '../lab/pilot/web.mjs'
const folder=new URL('../web/',import.meta.url),file=name=>read(new URL(name,folder))
const source=file('../index.html').toString()
test('обе сборки указывают одну и ту же редакцию уроков',()=>{
 const mark=/<meta name="course-edition" content="([a-f0-9]{10})">/
 const edition=source.match(mark)?.[1]
 assert.ok(edition)
 assert.equal(file('index.html').toString().match(mark)?.[1],edition)
})
const content=JSON.parse(source.slice(source.indexOf('ox={"1":{"brief":')+3,source.indexOf(',Wn={name:')))
test('one offline file and a small web entry with 49 complete, content-addressed lessons',()=>{
 const html=file('index.html').toString()
 assert.doesNotMatch(html,/data:image\/(?:png|webp);base64|data:font\/|ox=\{"1":\{"brief":/)
 assert.ok(file('index.html.br').length<100000)
 const files=ls(new URL('assets/',folder))
 const parts=files.filter(f=>f.endsWith('.json'))
 assert.equal(parts.length,49)
 for(const lesson of parts){
  const n=Number(lesson.split('-')[1])
  const data=file('assets/'+lesson)
  assert.deepEqual(JSON.parse(data),content[n],lesson)
  assert.ok(lesson.includes(createHash('sha256').update(data).digest('hex').slice(0,20)))
 }
 const school=files.filter(f=>f.startsWith('school-')&&f.endsWith('.js'))
 assert.equal(school.length,1)
 assert.ok(html.includes('<script src="assets/'+school[0]+'"'))
 assert.ok(file('assets/'+school[0]).includes('window.cyberObarg='))
 const js=files.filter(f=>f.startsWith('course-')&&f.endsWith('.js'))
 assert.equal(js.length,1)
 const code=file('assets/'+js[0]).toString()
 for(const {brief} of Object.values(content).slice(2))assert.ok(!code.includes(JSON.stringify(brief)))
 for(const name of files.filter(x=>/\.(?:json|js|css)$/.test(x)).map(x=>'assets/'+x).concat('index.html')){
   assert.deepEqual(brotliDecompressSync(file(name+'.br')),file(name))
   assert.deepEqual(gunzipSync(file(name+'.gz')),file(name))
 }
})
test('the checked source export reproduces both current builds without writing to the project',t=>{
 const digest=data=>createHash('sha256').update(data).digest('hex')
 assert.equal(digest(file('../school/platform.html')),'42a8c0db2f8171cd08237d6fdab5ad3ab4b908700c093361201c42037c7160b7','Проверь происхождение нового исходного экспорта')
 const out=mkdtempSync(join(tmpdir(),'cyberobarg-rebuild-'))
 t.after(()=>rmSync(out,{recursive:true,force:true}))
 execFileSync(process.execPath,['build.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,TRIAL:JSON.stringify({out})}})
 const assets=ls(join(out,'web/assets')).sort()
 assert.deepEqual(assets,ls(new URL('assets/',folder)).sort(),'Список файлов сборки разошёлся с исходниками')
 // Deflate differs between Node versions. The preceding test decodes every
 // gzip and Brotli copy and compares it with its uncompressed counterpart.
 for(const path of ['index.html','web/index.html','web/.generated.json','web/install','web/latest.json',...assets.filter(f=>!/[.](?:gz|br)$/.test(f)).map(f=>'web/assets/'+f)])
   assert.equal(digest(read(join(out,path))),digest(file('../'+path)),path+' · запусти node build.mjs')
})
test('web assets are immutable, the entry is fresh and private paths stay inaccessible',async()=>{
 const server=createServer(serveCourse)
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 try{
   const url='http://127.0.0.1:'+server.address().port
   // Every script and style the page asks for is really served.
   for(const [,src] of file('index.html').toString().matchAll(/<script src="([^"]+)"/g)){
     const got=await fetch(url+'/'+src);assert.equal(got.status,200,src);await got.arrayBuffer()
   }
   const asset=ls(new URL('assets/',folder)).find(x=>x.startsWith('lesson-49-')&&x.endsWith('.json'))
   const get=(path,enc,method='GET')=>fetch(url+path,{method,headers:{'accept-encoding':enc}})
   const chapter=ls(new URL('assets/',folder)).find(x=>x.startsWith('lesson-28-')&&x.endsWith('.js'))
   assert.ok(chapter)
   const script='/assets/'+chapter
   for(const method of ['GET','HEAD']){
     const retry=await get(script+'?retry=1','br',method)
     assert.equal(retry.status,200)
     assert.equal(retry.headers.get('content-type'),'text/javascript; charset=utf-8')
     assert.equal(await retry.text(),method==='HEAD'?'':file('assets/'+chapter).toString())
   }
   for(const path of [script+'?retry=0',script+'?retry=1&x=2',script+'?retry=1000000',script+'?other=1','/assets/'+asset+'?retry=1','/?retry=1'])
     assert.equal((await get(path,'gzip')).status,404,path)
   for(const [enc,code] of [['br, gzip','br'],['gzip','gzip'],['br;q=0, gzip','gzip'],['identity',null]]){
    const res=await get('/',enc)
    assert.equal(res.headers.get('content-encoding'),code)
    assert.match(res.headers.get('cache-control'),/no-store|no-cache/)
    assert.equal(await res.text(),file('index.html').toString())
    const part=await get('/assets/'+asset,enc)
    assert.equal(part.headers.get('content-encoding'),code)
    assert.match(part.headers.get('cache-control'),/immutable/)
    assert.deepEqual(await part.json(),content[49])
   }
   for(const path of ['/build.mjs','/web/index.html','/assets','/lab/pilot/server.mjs','/assets/bad.json','/assets/..%2flab%2fpilot%2fserver.mjs','/assets/'+asset+'.br'])
    assert.equal((await get(path,'gzip')).status,404,path)
   const head=await get('/index.html','br','HEAD')
   assert.equal(Number(head.headers.get('content-length')),file('index.html.br').length)
   assert.equal(await head.text(),'')
   assert.equal((await get('/','identity','POST')).status,404)
 }finally{server.closeAllConnections();server.close()}
})
