import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {base,files,former} from '../school/training.mjs'
import {author} from '../school/owner.mjs'

const root=new URL('../',import.meta.url),read=name=>readFileSync(new URL(name,root),'utf8')
const lesson=id=>JSON.parse(read('web/assets/'+readdirSync(new URL('web/assets/',root)).find(n=>new RegExp('^lesson-'+id+'-[a-f0-9]+\\.json$').test(n))))

test('учебные файлы лежат на самом сайте и собраны из исходников',t=>{
  const temp=mkdtempSync(join(tmpdir(),'daymayr-files-'));t.after(()=>rmSync(temp,{recursive:true}))
  execFileSync('python3',[fileURLToPath(new URL('assets/training/pack.py',root)),temp])
  assert.deepEqual(readdirSync(new URL('web/files/',root)).sort(),[...files,...former].sort())
  const rule=new RegExp(read('deploy/nginx.conf').match(/location ~ "(\^\/files\/[^"]+)"/)[1])
  for(const name of files){
    assert.deepEqual(readFileSync(join(temp,name)),readFileSync(new URL('web/files/'+name,root)),name)
    assert.match('/files/'+name,rule)
  }
  assert.doesNotMatch('/files/../index.html',rule)
  assert.match(read('deploy/site.yml'),/- web\/files\n/)
})
test('в исходнике и на сайте нет чужих ссылок, тарифов и прежних названий, все файлы уроков свои',()=>{
  const names=readdirSync(new URL('web/assets/',root)).filter(n=>/^(?:lesson|course)-.*\.js(?:on)?$/.test(n)).map(n=>'web/assets/'+n)
  assert.ok(names.length>49)
  for(const name of [...names,'school/platform.html']){
    const text=read(name)
    assert.doesNotMatch(text,/nik-kit-a|my\.yodo|photo-server|artfactor|technosfera|tehnosfera|Премиум|9990|t\.me\/|data:image\/png/,name)
  }
  const used=new Set(names.flatMap(name=>[...read(name).matchAll(/cyberobarg\.ru\/files\/([\w.-]+\w)/g)].map(m=>m[1])))
  assert.deepEqual([...used].sort(),[...files].sort())
})
test('распаковщик ставится до первого архива, вывод совпадает с файлами',()=>{
  const words=lesson(10).dialogue.map(t=>t.text)
  assert(words[11].indexOf('apt install unzip')<words[11].indexOf('sudo unzip'))
  assert(words[11].includes('apt install unzip'))
  assert.match(lesson(21).dialogue[5].text,/apt install mysql-server unzip/)
  assert(words[12].includes(' '+readFileSync(new URL('web/files/daymayr-site.zip',root)).length+' '))
  assert(words[6].includes(read('web/files/daymayr_request.txt').trim()))
})
test('на главной есть автор, почта и Instagram',()=>{
  const page=read('web/index.html')
  for(const text of [author.name+', школа Linux и сетей','mailto:'+author.email,'https://www.instagram.com/'+author.instagram+'/'])assert(page.includes(text),text)
})
