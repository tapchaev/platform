import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {match,entries} from '../school/zahod/index.mjs'
import {pack,unpack,esc,tone,lost} from '../school/zahod/tools.mjs'
import {qr} from '../school/zahod/qr.mjs'
import {draw} from '../school/zahod/persona.mjs'
import {things,parts} from '../school/virtualbox/things.mjs'
import {lessons as vmLessons} from '../lab/pilot/lessons.mjs'
import {brandMark} from '../school/strict/header.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')

test('у каждого захода свой адрес, чужие адреса остаются курсу и карте',()=>{
  for(const name of Object.keys(entries))assert.equal(match('#'+name)?.name,name)
  assert.equal(match('#s/WyJhIl0').code,'WyJhIl0')
  for(const other of ['','#','#s','#s/','#foto/x','#map','#/lesson/1','#/review','#s/<img>','#s/'+'a'.repeat(901)])assert.equal(match(other),null,other)
})
test('сайт ученика переживает ссылку и не может принести в страницу чужую разметку',()=>{
  const page={n:'Кофе у Мадины',l:['Скоро открытие','Открыты до 23:00 ☕']}
  assert.match(pack(page),/^[\w-]+$/)
  assert.deepEqual(unpack(pack(page)),page)
  const long=unpack(pack({n:'я'.repeat(99),l:Array(9).fill('ы'.repeat(200))}))
  assert.equal(long.n.length,28)
  assert.equal(long.l.length,3)
  assert.ok(match('#s/'+pack(long)),'самая длинная страница помещается в адрес')
  assert.equal(esc('<img src=x onerror="a">&'),'&lt;img src=x onerror=&quot;a&quot;&gt;&amp;')
  assert.equal(tone('Мадина').length,2)
})
test('верную команду с другим именем не называют неизвестной',()=>{
  const known=['mkdir','mv']
  assert.match(lost('mkdir июль','mkdir 07',known),/Команда <b>mkdir<\/b> верная.*Сейчас нужно <b>mkdir 07<\/b>/)
  assert.match(lost('sudo mkdri 07','mkdir 07',known),/^mkdri: такой команды нет. Проверь буквы/)
  assert.match(lost('ьлвшк 07','',known),/русская раскладка\.$/)
  assert.doesNotMatch(lost('<img src=x>','',known),/<img/)
})
test('QR-код вмещает ссылку, у него три угловых знака и ровная сетка',()=>{
  for(const size of [10,120,300]){
    const code=qr('https://cyberobarg.ru/#s/'+'a'.repeat(size)),n=code.length
    assert.equal((n-21)%4,0)
    assert.ok(code.every(row=>row.length===n&&row.every(x=>x===0||x===1)))
    for(const [y,x] of [[0,0],[0,n-7],[n-7,0]]){
      assert.deepEqual(code[y].slice(x,x+7),[1,1,1,1,1,1,1])
      assert.equal(code[y+3][x+3],1)
      assert.equal(code[y+1][x+1],0)
    }
  }
  assert.throws(()=>qr('a'.repeat(900)),/длинная/)
})
test('персонаж один: знак в шапке, иконка вкладки и рисунок для Lab собраны из тех же файлов',()=>{
  assert.ok(read('assets/mark.svg').includes(brandMark))
  assert.match(draw({crop:'head',mood:'sleep'}),/^<svg[^>]+class="pz/)
  assert.match(read('lab/pilot/desk/persona.js'),/window\.cyberObarg=/)
  // Рисунок живёт и внутри Lab: её стили не должны знать имён его частей.
  const lab=read('lab/pilot/styles.css')+read('lab/pilot/desk/console.css')
  for(const [,name] of read('school/zahod/persona.css').matchAll(/\.([a-z][\w-]*)/g))
    if(!name.startsWith('pz'))assert.doesNotMatch(lab,new RegExp('\\.'+name+'(?![\\w-])'),name)
})
test('у каждой работы свой предмет, часть появляется только после проверки',()=>{
  for(const lesson of vmLessons){
    if(lesson.id===4){assert.equal(things[4],undefined);continue}
    assert.equal(things[lesson.id]?.length,3,'урок '+lesson.id)
  }
  const checks={a:'',b:'',c:''}
  assert.deepEqual(parts(checks),['','',''])
  assert.deepEqual(parts(checks,{example:true,passed:3,total:3}),['','',''])
  assert.deepEqual(parts(checks,{passed:2,total:3,failed:['b']}),['on','miss','on'])
  assert.deepEqual(parts(checks,{passed:1,total:3}),['on','miss','miss'])
  assert.deepEqual(parts(checks,{passed:3,total:3}),['on','on','on'])
  // Условия работы сменились после обновления: старый отчёт ничего не доказывает.
  assert.deepEqual(parts(checks,{passed:2,total:2}),['','',''])
})
test('заходы держат ту же шкалу текста, что и курс',()=>{
  const scale=new Set(['14','16','18','21','28','40','56','80'])
  for(const file of ['school/zahod/zahod.css','school/virtualbox/thing.css'])
    for(const [,value] of read(file).matchAll(/[;{\s]font(?:-size)?:\s*([^;}]+)/g))
      for(const [,n] of value.matchAll(/(?<![\w.\/-])(\d+(?:\.\d+)?)px/g))if(+n>=10)assert.ok(scale.has(n),file+': '+value)
})
