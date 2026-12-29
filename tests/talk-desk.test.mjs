import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const {talkLines}=new Function(read('school/source-blocks.js')+read('school/talk-desk.js').split('const wideScreen')[0]+';return {talkLines}')()
const html=read('index.html'),data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))

test('терминал разбора собран из диалога и не выдаёт команду раньше ученика',()=>{
  const talk=data[17].dialogue
  assert.deepEqual(talkLines(talk,3,true),[])
  assert.deepEqual(talkLines(talk,3,false),[{cmd:'cd /var/log/nginx/'}])
  const lines=talkLines(talk,10)
  assert.equal(lines.at(-1).text,'150425 access.log')
  for(const id in data){
    if(id<3)continue
    const all=talkLines(data[id].dialogue,data[id].dialogue.length)
    // Ответ сервера всегда стоит под своей командой.
    all.forEach((line,i)=>{if(line.text)assert.ok(all[i-1]?.cmd,id)})
    for(const turn of data[id].dialogue)for(const cmd of turn.type||[])assert.ok(all.some(l=>l.cmd===cmd),id+': '+cmd)
  }
})
test('весь текст стоит на одной шкале',()=>{
  const scale=new Set(['14','16','18','21','28','40','56','80'])
  const files=['school/','school/trail/','school/strict/','school/net/','school/review/','school/shop/'].flatMap(d=>readdirSync(new URL('../'+d,import.meta.url)).filter(f=>f.endsWith('.css')).map(f=>d+f))
  for(const file of files)for(const [,value] of read(file).matchAll(/[;{\s]font-size:\s*([^;}]+)/g))
    for(const [,n] of value.matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px/g))if(+n>=10)assert.ok(scale.has(n),file+': '+value)
})
