import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {honest} from '../school/corrections.mjs'
import {readLessons} from '../school/course-copy.mjs'

const root=new URL('../',import.meta.url)
const old=/Cyborg(?:\s|&nbsp;|<[^>]*>)*Obarg/
test('the school has one name on every screen',()=>{
  const pages=['index.html','web/index.html','lab/pilot/view.html',...readdirSync(new URL('web/assets/',root)).filter(n=>/\.(?:js|json)$/.test(n)).map(n=>'web/assets/'+n)]
  for(const page of pages)assert.doesNotMatch(readFileSync(new URL(page,root),'utf8'),old,page)
  assert.match(readFileSync(new URL('web/index.html',root),'utf8'),/<title>CyberObarg/)
})
test('a listing never ends a name with a full stop and knows the size of a link',()=>{
  assert.equal(honest('Вывод: -rw-r--r-- 1 a a 5 Nov 10 12:35 /home/a/errors.log.'),'Вывод: -rw-r--r-- 1 a a 5 Nov 10 12:35 /home/a/errors.log')
  assert.equal(honest('drwxr-xr-x 2 a a 4096 Nov 10 12:35 .\ndrwxr-xr-x 2 a a 4096 Nov 10 12:35 ..'),'drwxr-xr-x 2 a a 4096 Nov 10 12:35 .\ndrwxr-xr-x 2 a a 4096 Nov 10 12:35 ..')
  assert.equal(honest('lrwxrwxrwx 1 a a 99 Nov 10 12:35 run -> /bin/ls'),'lrwxrwxrwx 1 a a 7 Nov 10 12:35 run -> /bin/ls')
  assert.equal(honest('Готово. Всё на месте.'),'Готово. Всё на месте.')
})
test('in the earlier talk of lesson 35 one link keeps one size and one date',()=>{
  const turns=readLessons(readFileSync(new URL('index.html',root),'utf8'))[35].more.turns
  const seen=turns.slice(0,75).flatMap(t=>t.role==='student'?t.text.match(/lrwx.* run -> .*/g)||[]:[])
  assert.equal(seen.length,6);assert.equal(new Set(seen).size,1)
})
