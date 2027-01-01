// No server, port, installer or Lab process is started. Exercise the exact
// static handler used by the local preview, including its access callback.
import test from 'node:test'
import assert from 'node:assert/strict'
import {lstatSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {brotliCompressSync,brotliDecompressSync,gzipSync,gunzipSync} from 'node:zlib'
import {coursePreview} from '../server/course-preview.mjs'

const release=JSON.parse(readFileSync(new URL('../lab/release.json',import.meta.url)))
assert.match(release.version,/^\d+\.\d+\.\d+$/)
for(const {name} of Object.values(release.files))assert.match(name,/^[\w-]+\.(?:zip|tar\.gz|dmg)$/)
const versions=new Set(['0.1.1','0.2.0','0.2.1',...Array.from({length:15},(_,i)=>'0.3.'+i),'0.4.0',release.version])
const archives=new Set(['DAYMAYR-Lab-mac-arm64.zip','DAYMAYR-Lab-linux-x64.tar.gz',...Object.values(release.files).map(f=>f.name)])
const oldPaths=[
  'install','install.sh','lab/install.sh','latest.json','lab/latest.json','lab/release.json',
  'web/index.html','web/install','web/latest.json','school/platform.html','course','settings',
  'files/daymayr-site.zip','lab/daymayr-mail.zip','assets/install','assets/latest.json',
  'DAYMAYR-Lab-Mac-Apple-Silicon.dmg','DAYMAYR-Windows-x64.zip','DAYMAYR-Linux-x64.tar.gz',
  'DAYMAYR-Mac-Apple-Silicon.zip','lab/pilot/course.mjs','lab/pilot/version.json',
  ...[...archives].flatMap(name=>['assets/'+name,...[...versions].map(v=>'lab/'+v+'/'+name)])
]
const stray='retired package is still on disk'

function request(handler,route,access,method='GET'){
  const headers=new Map()
  let body
  const res={
    setHeader:(key,value)=>headers.set(key.toLowerCase(),value),
    hasHeader:key=>headers.has(key.toLowerCase()),
    end:value=>{body=Buffer.from(value??'')}
  }
  handler.serve({method,headers:{}},res,new URL(route,'http://127.0.0.1/'),product=>{
    assert.equal(product,handler.offer.product)
    return access
  })
  const where=method+' '+route+' ('+access+')'
  assert.ok(body,where)
  assert.match(headers.get('cache-control'),/no-store/,where)
  assert.ok(!headers.has('location'),where)
  if(method==='HEAD')assert.equal(body.length,0,where)
  return {status:res.statusCode,body,where}
}

function checkOldPaths(handler){
  // The same server keeps serving the free pages after a refund. Old
  // binaries are absent even for a customer whose course is open.
  for(const access of ['guest','waiting','open','closed']){
    for(const prefix of ['/','/full/']){
      const expected=prefix==='/'||access==='open'?404:access==='guest'?401:403
      for(const path of oldPaths)for(const method of ['GET','HEAD']){
        const {status,body,where}=request(handler,prefix+path,access,method)
        assert.equal(status,expected,where)
        assert.equal(body.includes(stray),false,where)
      }
    }
  }
}

test('4.3 и 4.4 · даже при наличии старых архивов обе версии стенда отклоняют установщики и обновления',t=>{
  const parent=mkdtempSync(join(tmpdir(),'cyberobarg-lab-edition-'))
  t.after(()=>rmSync(parent,{recursive:true,force:true}))
  const lesson='lesson-49-'+'f'.repeat(20)+'.json'
  function edition(side){
    const root=join(parent,side)
    for(const path of oldPaths.concat(side==='free'?['assets/'+lesson]:[])){
      const file=join(root,path)
      mkdirSync(dirname(file),{recursive:true})
      writeFileSync(file,stray)
    }
    writeFileSync(join(root,'index.html'),side)
    writeFileSync(join(root,'.generated.json'),JSON.stringify(side==='full'?[lesson]:[]))
    if(side==='full')writeFileSync(join(root,'assets',lesson),'lesson from paid edition')
    return root
  }
  const handler=coursePreview({free:edition('free'),full:edition('full')})
  assert.equal(request(handler,'/','guest').body.toString(),'free')
  assert.equal(request(handler,'/full/','open').body.toString(),'full')
  assert.equal(request(handler,'/assets/'+lesson,'open').status,404)
  assert.equal(request(handler,'/full/assets/'+lesson,'open').body.toString(),'lesson from paid edition')
  assert.equal(request(handler,'/full/assets/'+lesson,'closed').status,403)
  checkOldPaths(handler)
})

// For release rehearsal set both paths explicitly. Check uncompressed and
// compressed files against each other, even though .gz and .br have no URL.
function checkTree(root,count){
  const file=path=>{
    const full=join(root,path)
    assert.ok(lstatSync(full).isFile(),path)
    return readFileSync(full)
  }
  assert.deepEqual(readdirSync(root).sort(),['.generated.json','assets','index.html','index.html.br','index.html.gz'])
  assert.ok(lstatSync(join(root,'assets')).isDirectory())
  const assets=JSON.parse(file('.generated.json'))
  assert.equal(new Set(assets).size,assets.length)
  const expected=[],ids=[]
  for(const entry of ['school','course'])assert.equal(assets.filter(name=>name.startsWith(entry+'-')).length,1,entry)
  if(count===4)assert.ok(!assets.some(name=>name.startsWith('network-')),'network model in free edition')
  if(count===4)assert.ok(!assets.some(name=>/^lesson-.*\.js$/.test(name)),'a paid chapter factory is in the free package')
  function checkText(path){
    const bytes=file(path)
    assert.ok(brotliDecompressSync(file(path+'.br')).equals(bytes),path+'.br')
    assert.ok(gunzipSync(file(path+'.gz')).equals(bytes),path+'.gz')
    const text=bytes.toString().replaceAll('\\/','/')
    if(path==='index.html'){
      const modes=[...text.matchAll(/<meta name="course-access" content="([^"]+)">/g)]
      assert.deepEqual(modes.map(m=>m[1]),[count===4?'free':'full'],'wrong course-access marker')
    }
    const forbidden=text.match(/daymayr-lab:\/\/|cyberobarg\.ru\/(?:install\b|lab\/)|DAYMAYR-Lab-[\w.-]+\.(?:zip|tar\.gz|dmg)|https?:\/\/(?:127\.0\.0\.1|localhost):(?:58618|58715)\b|(?:href|src|action)\s*[:=]\s*['"](?:\/install\b|\/lab\/)/i)
    assert.equal(forbidden?.[0],undefined,path+' contains a Lab link '+forbidden?.[0])
  }
  checkText('index.html')
  for(const name of assets){
    assert.match(name,/^(?:(?:tree(?:-mobile)?|art)-[a-f0-9]{20}\.(?:webp|png)|font-[a-f0-9]{20}\.woff2|(?:course|school|network|landing|assessment|views)-[a-f0-9]{20}\.js|lesson-[1-9]\d?-[a-f0-9]{20}\.(?:js|json))$/)
    const lesson=name.match(/^lesson-(\d+)-[a-f0-9]{20}\.json$/)
    if(lesson)ids.push(Number(lesson[1]))
    expected.push(name)
    if(/\.js(?:on)?$/.test(name)){
      checkText('assets/'+name)
      expected.push(name+'.gz',name+'.br')
    }else assert.ok(lstatSync(join(root,'assets',name)).isFile())
  }
  assert.deepEqual(ids.sort((a,b)=>a-b),Array.from({length:count},(_,i)=>i+1))
  assert.deepEqual(readdirSync(join(root,'assets')).sort(),expected.sort())
}

test('4.3 · контроль упаковки обнаруживает старую ссылку, лишний файл и рассинхронизацию сжатых версий',t=>{
  const root=mkdtempSync(join(tmpdir(),'cyberobarg-lab-compression-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  mkdirSync(join(root,'assets'))
  const writeCopies=(file,text)=>{
    writeFileSync(file,text)
    writeFileSync(file+'.br',brotliCompressSync(text))
    writeFileSync(file+'.gz',gzipSync(text))
  }
  const names=['school','course',...Array.from({length:4},(_,i)=>'lesson-'+(i+1))]
    .map(stem=>stem+'-'+'e'.repeat(20)+(stem.startsWith('lesson-')?'.json':'.js'))
  writeFileSync(join(root,'.generated.json'),JSON.stringify(names))
  for(const name of names)writeCopies(join(root,'assets',name),'{}')
  const index=join(root,'index.html')
  const marker='<meta name="course-access" content="free">'
  writeCopies(index,marker)
  checkTree(root,4)
  writeCopies(index,marker.replace('free','full'))
  assert.throws(()=>checkTree(root,4),/wrong course-access marker/)
  for(const link of ['https://cyberobarg.ru/install','daymayr-lab://update','http://127.0.0.1:58618/','http://localhost:58715']){
    writeCopies(index,marker+'<p>'+link+'</p>')
    assert.throws(()=>checkTree(root,4),/contains a Lab link/)
  }
  writeCopies(index,marker)
  writeFileSync(index+'.br',brotliCompressSync('previous release'))
  assert.throws(()=>checkTree(root,4),/index.html.br/)
  writeCopies(index,marker)
  writeFileSync(join(root,'install'),stray)
  assert.throws(()=>checkTree(root,4),/install/)
})

const {MVP_FREE_WEB:free,MVP_FULL_WEB:full}=process.env
if(free||full)test('4.3 и 4.4 · два фактических дерева без установщиков, ссылок обновления и лишних файлов',()=>{
  assert.ok(free&&full,'Set both MVP_FREE_WEB and MVP_FULL_WEB')
  assert.notEqual(realpathSync(free),realpathSync(full))
  checkTree(free,4)
  checkTree(full,49)
  const handler=coursePreview({free,full})
  assert.equal(request(handler,'/','guest').status,200)
  assert.equal(request(handler,'/full/','open').status,200)
  checkOldPaths(handler)
})
