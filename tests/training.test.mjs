import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {base,files,ownFiles} from '../school/training.mjs'
import {author} from '../school/owner.mjs'

const root=new URL('../',import.meta.url),read=name=>readFileSync(new URL(name,root),'utf8')
const lesson=id=>JSON.parse(read('web/assets/'+readdirSync(new URL('web/assets/',root)).find(n=>new RegExp('^lesson-'+id+'-[a-f0-9]+\\.json$').test(n))))

test('учебные файлы лежат на самом сайте и собраны из исходников',t=>{
  const temp=mkdtempSync(join(tmpdir(),'daymayr-files-'));t.after(()=>rmSync(temp,{recursive:true}))
  execFileSync('python3',[fileURLToPath(new URL('assets/training/pack.py',root)),temp])
  assert.deepEqual(readdirSync(new URL('web/files/',root)).sort(),[...files].sort())
  const rule=new RegExp(read('deploy/nginx.conf').match(/location ~ "(\^\/files\/[^"]+)"/)[1])
  for(const name of files){
    assert.deepEqual(readFileSync(join(temp,name)),readFileSync(new URL('web/files/'+name,root)),name)
    assert.match('/files/'+name,rule)
  }
  assert.doesNotMatch('/files/../index.html',rule)
  assert.match(read('deploy/site.yml'),/- web\/files\n/)
})
test('уроки не зависят от чужого репозитория, незнакомый файл останавливает сборку',()=>{
  const names=readdirSync(new URL('web/assets/',root)).filter(n=>/^(?:lesson|course)-.*\.js(?:on)?$/.test(n))
  assert.ok(names.length>49)
  for(const name of names)assert.doesNotMatch(read('web/assets/'+name),/nik-kit-a|photo-server/,name)
  const all=[10,15,21].map(id=>JSON.stringify(lesson(id))).join()
  for(const name of files)assert(all.includes(base+name),name)
  assert.throws(()=>ownFiles({brief:'https://raw.githubusercontent.com/nik-kit-a-11-11f/yodo/refs/heads/main/new.txt',dialogue:[]}),/No own copy/)
})
test('распаковщик ставится до первого архива, вывод совпадает с файлами',()=>{
  const words=lesson(10).dialogue.map(t=>t.text)
  assert(words[11].indexOf('apt install unzip')<words[11].indexOf('sudo unzip'))
  assert(words[11].includes('apt install unzip'))
  assert.match(lesson(21).dialogue[5].text,/apt install mysql-server unzip/)
  assert(words[12].includes(' '+readFileSync(new URL('web/files/artfactor-site.zip',root)).length+' '))
  assert(words[6].includes(read('web/files/artfactor_request.txt').trim()))
})
test('на главной есть автор, почта и Instagram',()=>{
  const page=read('web/index.html')
  for(const text of ['Автор курса — '+author.name,'mailto:'+author.email,'https://www.instagram.com/'+author.instagram+'/'])assert(page.includes(text),text)
})
