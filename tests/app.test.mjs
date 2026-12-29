import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {lessons,place,proxy,appWithSettings} from '../school/app/lessons.mjs'
import {words} from '../school/app/words.mjs'
import {appCards} from '../school/app/cards.mjs'
import {explainer} from '../school/net/words.mjs'
import {normalize,run,begin,advance,seat,createNetBook} from '../school/net/engine.mjs'
import {createBackup} from '../school/backup.mjs'

const explain=explainer(words)
const boxOf=(value={})=>{const m=new Map(Object.entries(value).map(([k,v])=>[k,JSON.stringify(v)]));return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),get length(){return m.size},key:i=>[...m.keys()][i]}}

test('три урока о своём приложении проходятся показанными командами, и каждое слово объяснено',()=>{
  assert.deepEqual(lessons.map(l=>l.id),[1,2,3])
  for(const lesson of lessons){
    assert(lesson.steps.some(s=>s.recall));assert(lesson.can.length&&lesson.free&&lesson.book.length&&lesson.home.files.length)
    const nodes=lesson.scheme.nodes.map(n=>n.id)
    let s=begin()
    for(const step of lesson.steps){
      assert(step.title&&step.say&&step.after)
      assert.equal((step.say+step.after).split('`').length%2,1,'Непарные кавычки: '+step.title)
      if(step.play==='sort'){const ids=step.with.bins.map(b=>b[0]);assert(step.with.ask);for(const [name,bin,why] of step.with.items)assert(name&&why&&ids.includes(bin))}
      else if(step.play==='order'){const {lines,show,no}=step.with;assert.deepEqual([...show].sort(),lines.map((_,i)=>i));assert.equal(no.length,lines.length)}
      else if(step.pick)assert(step.pick[step.right]&&step.no&&step.ask)
      else for(const b of step.do){
        const told=explain(b.cmd)
        assert(told,'Нет объяснения: '+b.cmd);assert.equal(told.map(([w])=>w).join(' '),b.cmd)
        for(const stop of (b.trip||'').split(' ').filter(Boolean))assert(stop==='!'||nodes.includes(stop))
        s=run(lesson,s,b.cmd);assert(!s.log.at(-1).slip,b.cmd+' → '+s.log.at(-1).out)
      }
      if(step.do)assert(s.won,step.title)
      s=advance(s)
    }
  }
})
test('терминал знает обычные варианты записи и помнит, что сервер изменился',()=>{
  const same=(a,b)=>assert.equal(normalize(a),normalize(b))
  same('sudo systemctl enable orders.service --now','systemctl enable --now orders')
  same('systemctl kill --signal=SIGKILL orders','systemctl kill -s KILL orders')
  same('curl http://127.0.0.1:8000/','curl localhost:8000')
  same('journalctl -n3 -u orders --no-pager','journalctl -u orders -n 3')
  same('tail -1 /var/log/nginx/error.log','tail -n 1 /var/log/nginx/error.log')
  assert.notEqual(normalize('systemctl stop orders'),normalize('systemctl start orders'))
  assert.notEqual(normalize('curl localhost:8000'),normalize('curl localhost:9000'))
  const l=lessons[0]
  assert.equal(seat(l,begin(1)),'Первое окно');assert.equal(seat(l,begin(0)),'')
  let s=run(l,begin(6),'systemctl enable --now orders')
  assert(s.log[0].note);assert.match(s.log[0].out,/уже сделано/)
  s=run(l,begin(9),'curl localhost:8000');assert(s.log[0].slip)
})
test('домашнее задание даёт те же файлы, что были в уроке',()=>{
  const shown=(l,start)=>l.steps.flatMap(s=>s.do||[]).find(b=>b.cmd.startsWith(start)).out
  const [first,second,third]=lessons.map(l=>new Map(l.home.files))
  assert.equal(first.get('/opt/orders/app.py'),shown(lessons[0],'cat /opt'))
  assert.equal(first.get('/etc/systemd/system/orders.service'),shown(lessons[0],'cat /etc/systemd'))
  assert.equal(second.get('/opt/orders/app.py'),appWithSettings)
  // The lesson shows line numbers of this very file.
  const lines=appWithSettings.split('\n')
  for(const row of shown(lessons[1],'grep -n environ').split('\n'))assert.equal(lines[row.split(':')[0]-1],row.slice(row.indexOf(':')+1))
  assert.equal(third.get('/etc/nginx/conf.d/orders.conf'),proxy)
  assert.equal(proxy.split('\n').findIndex(s=>s.includes('proxy_pass')),5)
  assert.equal(shown(lessons[2],'cat /etc/nginx'),proxy.replace('8000;','8000'))
})
test('прогресс трёх уроков живёт отдельно, переезжает файлом и открывает карточки',()=>{
  const key='cyborg.linux.app.v1',store=boxOf(),book=createNetBook(lessons,store,key)
  book.save(1,4);book.finish(2,1e12)
  assert.equal(store.getItem('cyborg.linux.net.v1'),null)
  const other=boxOf({[key]:{steps:{1:2},done:{3:2e12},last:3}}),from=createBackup(store,[1]),to=createBackup(other,[1])
  const opened=to.open(from.save());assert.equal(opened.file.app,1)
  assert(to.news(opened));assert(to.add(opened));assert(!to.news(opened))
  assert.deepEqual(JSON.parse(other.getItem(key)),{steps:{1:4},done:{2:1e12,3:2e12},last:3})
  assert.equal(appCards.length,lessons.length*2)
  for(const l of lessons)assert.equal(appCards.filter(c=>c.lesson==='app-'+l.id&&c.app===place(l.id)).length,2)
})
test('список уроков стоит на странице «Я пишу код», а обещания «скоро» больше нет',()=>{
  const page=readFileSync(new URL('../school/strict/catalog.js',import.meta.url),'utf8')
  assert.match(page,/appUI\.Rows/);assert.doesNotMatch(page,/Скоро /)
})
