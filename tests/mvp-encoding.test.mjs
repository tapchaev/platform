import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {brotliCompressSync,brotliDecompressSync,gzipSync,gunzipSync} from 'node:zlib'
import {coursePreview} from '../server/course-preview.mjs'

function pair(t){
  const root=mkdtempSync(join(tmpdir(),'cyberobarg-packing-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const edition=label=>{
    const folder=join(root,label)
    mkdirSync(join(folder,'assets'),{recursive:true})
    writeFileSync(join(folder,'.generated.json'),JSON.stringify(['course.js','art.webp','lesson.json']))
    for(const name of ['index.html','assets/course.js','assets/lesson.json','assets/art.webp']){
      const file=join(folder,name),text=label+' '+name
      writeFileSync(file,text)
      if(!name.endsWith('.webp')){
        writeFileSync(file+'.br',brotliCompressSync(text))
        writeFileSync(file+'.gz',gzipSync(text))
      }
    }
    return folder
  }
  return {free:edition('free'),full:edition('full')}
}
function query(app,path,encoding,state='open',method='GET'){
  const headers=new Map()
  const res={setHeader:(k,v)=>headers.set(k.toLowerCase(),v),hasHeader:k=>headers.has(k.toLowerCase()),
    end:body=>res.body=Buffer.from(body??'')}
  app.serve({headers:{'accept-encoding':encoding},method},res,{pathname:path},()=>state)
  assert.match(headers.get('cache-control'),/private, no-store/)
  const code=headers.get('content-encoding')
  const text=()=>String(code==='br'?brotliDecompressSync(res.body):code==='gzip'?gunzipSync(res.body):res.body)
  return {status:res.statusCode,headers,length:res.body.length,text,code}
}
test('Для каждого открытого текста выбирается разрешённое представление, HEAD не возвращает тело',t=>{
  const app=coursePreview(pair(t))
  for(const [prefix,key] of [['/','free'],['/full/','full']]){
    for(const name of ['','index.html','assets/course.js','assets/lesson.json']){
      for(const [accept,expected] of [
        [undefined,undefined],['',undefined],['gzip, deflate, br','br'],['BR; q=0.1, GZIP; q=1','gzip'],
        ['br;q=0, gzip','gzip'],['gzip;q=0, br;q=0',undefined],['*','br'],['br; q=0, *','gzip'],
        ['identity;q=1, gzip;q=0.5',undefined],['*;q=0,identity;q=1',undefined],['identity;q=0,gzip','gzip']
      ]){
        const path=prefix+name,r=query(app,path,accept),head=query(app,path,accept,'open','HEAD')
        assert.equal(r.status,200)
        assert.equal(r.code,expected,accept)
        assert.equal(r.text(),key+' '+(name||'index.html'))
        assert.match(r.headers.get('vary'),/Cookie, Accept-Encoding/i)
        assert.equal(r.length,Number(r.headers.get('content-length')))
        assert.deepEqual(head.headers,r.headers)
        assert.equal(head.length,0)
      }
    }
    assert.equal(query(app,prefix+'assets/art.webp','gzip').code,undefined)
    assert.equal(query(app,prefix+'assets/art.webp','gzip,identity;q=0').status,406)
    assert.equal(query(app,prefix,'*;q=0').status,406)
    assert.equal(query(app,prefix,'br;q=0,gzip;q=0,identity;q=0').status,406)
    for(const path of ['index.html.br','index.html.gz','assets/course.js.gz','assets/lesson.json.br'])
      assert.equal(query(app,prefix+path,'br').status,404)
  }
})
test('Сжатие сохраняет проверку доступа при ожидании, повторном обращении и возврате',t=>{
  const dirs=pair(t),app=coursePreview(dirs)
  for(const method of ['GET','HEAD']){
    for(const enc of ['gzip','br','*;q=0']){
      for(const [state,status] of [['guest',401],['waiting',403],['open',enc==='*;q=0'?406:200],['closed',403]]){
        const r=query(app,'/full/assets/course.js',enc,state,method)
        assert.equal(r.status,status)
        if(status!==200)assert.equal(r.code,undefined)
      }
    }
  }
  writeFileSync(join(dirs.free,'assets/course.js.gz'),gzipSync('old'))
  assert.throws(()=>coursePreview(dirs),/compressed/i)
})
