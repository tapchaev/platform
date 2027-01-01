// Exercise only the pure in-memory export. No script from the document is run.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {editCourse,readLessons} from '../school/course-copy.mjs'
import {changes,createChecker} from '../school/recall.mjs'
import {familiar} from '../school/recall-more.mjs'
import {limitedExport} from '../school/free-export.mjs'

const edited=editCourse(readFileSync(new URL('../school/platform.html',import.meta.url),'utf8'))
const free=limitedExport(edited)
function parse(html){
  const first=html.indexOf('const e0='),middle=html.indexOf(',ox=',first),end=html.indexOf(',Wn=',middle)
  const raw=html.slice(first+9,middle)
  const chapters=JSON.parse(raw.replace(/([{,])(id|title|category|difficulty|about|lessons|task|command):/g,'$1"$2":'))
  const lessons=chapters.flatMap(c=>c.lessons)
  return {chapters,lessons,payload:JSON.parse(html.slice(middle+4,end)),raw,head:html.slice(0,first),tail:html.slice(end)}
}
const original=parse(edited),out=parse(free)

test('Все 49 ID и заголовков на месте. Только у 1–4 есть задание, команда и содержимое урока',()=>{
  assert.equal(out.lessons.length,49)
  assert.deepEqual(out.lessons,original.lessons.map(l=>l.id<5?l:{id:l.id,title:l.title}))
  assert.deepEqual(out.chapters.map(c=>c.lessons.map(l=>l.id)),original.chapters.map(c=>c.lessons.map(l=>l.id)))
  assert.deepEqual(readLessons(free),Object.fromEntries([1,2,3,4].map(id=>[id,original.payload[id]])))
  assert.deepEqual(Object.keys(out.payload),['1','2','3','4'])
  assert.equal(out.head,original.head)
  assert.equal(out.tail,original.tail)
  assert.equal(free.match(/lessons:\[/g).length,5)
  assert.equal(free.match(/,task:"/g).length,4)
  assert.equal(free.match(/,command:"/g).length,4)
})

test('Уникальные тексты закрытых упражнений, выходные данные, объяснения и дополнительные материалы не публикуются',()=>{
  const text=data=>{
    const strings=new Set()
    JSON.stringify(data,(_,v)=>{
      if(typeof v==='string'&&v.length>=12)strings.add(JSON.stringify(v).replaceAll('<','\\u003c'))
      return v
    })
    return strings
  }
  const disclosed=text([original.chapters.map(c=>c.title),original.lessons.map(l=>l.title),
    original.lessons.slice(0,4),[1,2,3,4].map(id=>original.payload[id])])
  const privateRows=original.lessons.slice(4).map(({id,task,command})=>({task,command,body:original.payload[id]}))
  const hidden=text([privateRows,original.chapters.slice(1).map(c=>c.about)])
  const unique=[...hidden].filter(value=>!disclosed.has(value))
  assert(unique.length>8000)
  assert.equal(unique.filter(value=>free.includes(value)).length,0)
})

test('После отбора работают маркеры build.mjs, контрольные команды и обе практики 3–4',()=>{
  const markers=[
    'Установка Wordpress в виртуальную машину",task:"Узнай имя виртуальной машины перед установкой WordPress.',
    'Работа с командной строкой",task:"Покажи полный путь к текущему каталогу.',
    'Освой командную строку, Bash и настройку сервисов на примерах WordPress, Samba и Asterisk.',
    'ox={"1":{"brief":',',Wn={name:', 'function UE({courses:o}){',
    'if(c.command.trim().replace(/\\s+/g," ")!==d.command)return{error:{status:422,data:{error:"Проверь команду и аргументы."}}};u.output=ox[i].output'
  ]
  for(const marker of markers)assert.equal(free.split(marker).length,2,marker)
  const replaced=[]
  const updated=free.replace(/(\{id:(\d+),title:"[^"]*",task:)"[^"]*",command:"[^"]*"\}/g,(original,prefix,id)=>{
    const task=changes[id]||familiar[id]
    if(!task)return original
    replaced.push(Number(id))
    return prefix+JSON.stringify(task.task)+',command:'+JSON.stringify(task.command)+'}'
  })
  assert.deepEqual(replaced,[3,4])
  const {lessons,payload}=parse(updated)
  assert.deepEqual(lessons.slice(0,4).map(l=>l.command),['hostname','pwd','ls assets','ls images'])
  const check=createChecker({3:changes[3],4:changes[4]})
  for(const {id,command} of lessons.slice(2,4)){
    assert.equal(check(id,command).ok,true)
    assert.equal(check(id,command).output,payload[id].output)
    assert(payload[id].homework&&payload[id].more&&payload[id].dialogue.length)
  }
})

test('Явный список выбирает постоянные ID и не раскрывает новые поля закрытых записей',()=>{
  const extra=edited.replace('{id:11,title:', '{id:11,answer:"PRIVATE_CATALOGUE_EXTRA",title:')
  const result=limitedExport(extra,[4,1])
  assert(!result.includes('PRIVATE_CATALOGUE_EXTRA'))
  const {lessons,payload}=parse(result)
  assert.deepEqual(Object.keys(payload),['1','4'])
  assert.deepEqual(lessons.filter(l=>'task' in l).map(l=>l.id),[1,4])
})

test('Кавычки и похожие на поля фрагменты внутри строки остаются текстом',()=>{
  const title='Папка "проекта",task:пример {id:11,title:"файл"} </script>'
  const marked=edited.replace('{id:11,title:'+JSON.stringify(original.lessons[10].title),
    ()=>'{id:11,title:'+JSON.stringify(title))
  const clean=limitedExport(marked)
  assert(clean.includes('{id:11,title:'+JSON.stringify(title).replaceAll('<','\\u003c')+'}'))
  assert.deepEqual(readLessons(clean),out.payload)
})

test('Пропавший раздел, неоднозначная граница, повторённый или неизвестный ID и код вместо данных останавливают экспорт',()=>{
  for(const bad of [
    edited.replace('const e0=','const absent='),
    edited+',Wn={name:',
    edited.replace(',ox=',',other='),
    edited.replace('{id:11,title:', '{id:12,title:'),
    edited.replace(',"11":{"brief":',',"88":{"brief":'),
    edited.replace('{id:11,title:', '{id:11,title:someFunction(),other:')
  ])assert.throws(()=>limitedExport(bad))
  for(const ids of [[1,1],[1,99],[1,'3']])assert.throws(()=>limitedExport(edited,ids))
})
