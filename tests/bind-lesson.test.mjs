// Guard the text a learner actually copies. No VM or local lab account required.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {chapters} from '../school/path.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const html=read('index.html')
const course=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={name:')))
const order=chapters.flatMap(c=>c.ids)
const id=order[19],dns=course[id]
const create=runInNewContext(['plan','exam','ui'].map(name=>read('school/virtualbox/'+name+'.js').replace('LAB_RELEASE',()=>read('lab/pilot/version.json'))).join('\n')+'\ncreateCourseLab',{location:{origin:'http://127.0.0.1:58618'}})
const lab=create({createContext:()=>({})},{order,number:key=>order.indexOf(key)+1},lessons,{})
const source=lab.instructions(id,dns.brief)
const lines=source.split('\n')
const snippets=dns.homework.steps.map(([, ...items])=>items
 .filter(v=>typeof v!=='string')
 .map(v=>v.code??(Array.isArray(v)?lines.slice(v[0],v[1]+1).join('\n'):lines[v].trim())))

test('№ 20 · обе зоны копируются с первого столбца, имена и адреса совпадают с сетью ВМ',()=>{
 const forward=snippets[1].at(-1).split('\n'),reverse=snippets[4][0].split('\n')
 assert.deepEqual(forward.map(line=>line.split(/\s+/)[0]),['$TTL','@','@','ns','portal','game1'])
 assert.deepEqual(forward.slice(3).map(line=>line.split(/\s+/).slice(-2)),[
  ['A','192.168.56.53'],['A','192.168.56.10'],['A','192.168.56.21']])
 assert.deepEqual(reverse.map(line=>line.split(/\s+/)),[
  ['10','IN','PTR','portal.game.test.'],['21','IN','PTR','game1.game.test.']])
 assert.doesNotMatch(source,/^[ \t]+(?:\$TTL|(?:@|ns|portal|game1|10|21)\s+IN\s+)/m)
 assert.match(snippets[1][0],/^zone "game\.test" .*"\/etc\/bind\/zones\/db\.game\.test"/)
 assert.match(snippets[3][0],/^zone "56\.168\.192\.in-addr\.arpa" .*"\/etc\/bind\/zones\/db\.192\.168\.56"/)
})

test('№ 20 · два полных прогона BIND и две отдельные проверки перед reload, восемь критериев',()=>{
 const validate=zone=>['sudo named-checkconf -z','sudo named-checkzone '+zone,'sudo systemctl reload named']
 assert.deepEqual(snippets[2],validate('game.test /etc/bind/zones/db.game.test'))
 assert.deepEqual(snippets[4].slice(1),validate('56.168.192.in-addr.arpa /etc/bind/zones/db.192.168.56'))
 assert.equal(source.match(/sudo named-checkconf -z/g)?.length,4)
 assert.doesNotMatch(source,/sudo named-checkconf(?! -z)/)
 assert.deepEqual(snippets[5],['dig @192.168.56.53 portal.game.test','dig @192.168.56.53 game1.game.test +tcp'])
 const t=lessons.find(x=>x.n===20)
 assert.deepEqual(Object.keys(t.checks),['bind','syntax','zone','ns','portal','game','ptr1','ptr2'])
})

test('Общие действия не привязаны к Mac, платформенные примечания сохранены',()=>{
 for(const n of [13,14,16,21,24,44,49]){
  const t=lessons.find(x=>x.n===n)
  assert.doesNotMatch(JSON.stringify([course[t.id],t]),/\bMac\b/,String(n))
 }
 assert.match(JSON.stringify(course[order[44]]),/На тестовом Mac/)
 assert.match(JSON.stringify(course[order[45]]),/для Mac/)
})
