import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script,runInNewContext} from 'node:vm'
import {trialHome} from '../school/trial-home.mjs'
import {headerMarkup} from '../school/strict/header.mjs'
import {program,tasks} from '../school/trail/program.mjs'
import {chapters} from '../school/path.mjs'
import {entryModule,entryMarkup} from '../school/zahod/build.mjs'
import {match} from '../school/zahod/index.mjs'

const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
function fixture(free){
  const progress='Без входа он хранится в этом браузере. Войди через Яндекс ID, и продолжишь на любом устройстве.'
  const lab=free?'':'<div id="netlab" hidden></div><div id="linuxlab" hidden></div>'
  const method=file('school/trail/method.html').replace('TALK_HOURS','20').replace('KEEP_PROGRESS',progress)
    .replace('TRAIL_PROGRAM',()=>program(15,3,free?2:47))
  const landing=file('school/landing.html').replace('TRAIL_HEADER',()=>headerMarkup(49,true))
    .replace('TRAIL_START',()=>file('school/trail/start.html')).replace('TRAIL_METHOD',()=>method)
    .replaceAll('AUTHOR_NAME','AuthorMarker').replaceAll('AUTHOR_MAIL','fixture@example.test')
    .replaceAll('AUTHOR_INSTAGRAM','ExternalMarker')+lab+entryMarkup(file)
  const entryFile=name=>file(name).replace("'https://cyberobarg.ru/#s/'","location.origin+location.pathname+'#s/'")
  const injected=free?['landing']:['studio-stand','linux-stand','linux-lab','network','landing']
  const content=injected.map(name=>file('school/'+name+'.js')).join('\n')
    .replace('CHAPTER_THOUGHTS',()=>JSON.stringify(chapters.map(c=>[c.title,free?'':'Full thought'])))
    .replace('NET_LESSONS',()=>JSON.stringify(Array.from({length:15},(_,i)=>[i+1,'Сеть '+(i+1)])))
  return {landing,styles:file('school/trail/landing.css'),logic:entryModule(entryFile)+'\n'+content,free}
}
const original=fixture(true),guest=trialHome(original),paid=trialHome(fixture(false))
const readable=s=>s.replace(/<style>[\s\S]*?<\/style>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
test('Локальные главные · видимая граница уроков, цена, способы входа и отсутствие внешних ссылок',()=>{
  for(const {landing,logic,styles} of [guest,paid]){
    assert.doesNotThrow(()=>new Script('(()=>{'+logic+'\n})()'))
    const text=readable(landing)
    for(const pattern of [/4 урока Linux/,/3 [^.,]{0,20}сетям/,/4 (?:коротких )?задания/,/49 уроков Linux/,/15 [^.,]{0,20}сетям/,/3 [^.,]{0,28}приложени/,/Яндекс ID/,/код.{0,24}почт/i,/деньги не спиш/i])assert.match(text,pattern)
    assert.match(landing,/href="\/#\/order"/)
    assert.match(landing,/href="#\/profile"/)
    assert.doesNotMatch(landing+logic,/AuthorMarker|ExternalMarker|fixture@example|mailto:|href="(?:https?:|\/\/)|\/install\b|\sdownload(?:=|\s|>)|все уроки открыты бесплатно|открыты все уроки|Сейчас тоже открыты|на любом устройстве|0 работ на своём сервере/i)
    assert.doesNotMatch(logic,/https:\/\/cyberobarg\.ru|Открой афишу с телефона|Наведи камеру на код|на телефоне афишу/i)
    assert.ok(logic.includes("location.origin+location.pathname+'#s/'"))
    assert.ok(landing.includes('id="start-cmd"'))
    assert.ok(landing.includes('<button>Выполнить</button>'))
    assert.ok(styles.includes('.start-main{min-height:'))
    assert.ok(landing.indexOf('id="start-table"')<landing.indexOf('id="trial-access"'))
    for(const [id] of tasks)assert.ok(landing.includes('href="#'+id+'"'),id)
  }
  assert.match(readable(guest.landing),/2 900 ₽.*4 900 ₽/)
  assert.match(readable(guest.landing),/11 января 2027/)
  assert.doesNotMatch(readable(paid.landing),/2 900 ₽|4 900 ₽/)
  assert.match(readable(paid.landing),/Полный курс открыт/i)
  assert.doesNotMatch(readable(paid.landing),/Оформить|Перейти к оплате|Купить|Условия предзаказа/)
})
test('Локальная главная · платные тренажёры остаются только в полной части',()=>{
  for(const marker of ['prepareLinuxFrame','createInvestigationLab','network.links()','network.show(','linuxLab.show(']){
    assert.ok(!guest.logic.includes(marker),marker)
    assert.ok(paid.logic.includes(marker),marker)
  }
  assert.doesNotMatch(guest.landing,/id="(?:netlab|linuxlab)"/)
  assert.match(paid.landing,/id="netlab"/)
  assert.match(paid.landing,/id="linuxlab"/)
  assert.ok(paid.logic.includes('href="#networks"'))
  assert.ok(paid.logic.includes('href="#linux-lab"'))
})
function slice(text,from,to){
  const first=text.lastIndexOf(from),last=text.indexOf(to,first+from.length)
  assert.ok(first>=0&&last>first,from)
  return text.slice(first,last)
}
test('Бесплатная главная · закрытые адреса дают только переход к заказу, все пробы запускаются',()=>{
  const route=slice(guest.logic,'function retired(hash)','\nroute()')
  function open(hash){
    const events=[],scope={location:{hash,replace:target=>events.push(['go',target])},host:{dataset:{},toggleAttribute(){}},
      document:{body:{toggleAttribute(){}}},window:{},zahod:{match},entry:{show:task=>events.push(['entry',task?.name])},
      updateAccount(){},updateStart(){},drawn:true,dialog:{open:false},scrollToSection(){}}
    runInNewContext(route+'\nroute()',scope)
    return events
  }
  for(const name of ['#linux-lab','#networks']){
    for(const tail of ['','/1','/6','/4?return=1'])
      assert.deepEqual(open(name+tail),[['go','#/order?next='+(name+tail).slice(1).split('?')[0]]])
    for(const tail of ['/999','/0','/1/2','/1&next=other'])
      assert.deepEqual(open(name+tail),[['go','#/order']])
  }
  for(const [id] of tasks)assert.deepEqual(open('#'+id),[['entry',id]])
  assert.deepEqual(open('#s/abc'),[['entry','s']])
  assert.deepEqual(open('#ridge/3'),[['go','#/courses/3']])
})
test('Бесплатная главная · продолжение четырёх уроков Linux и трёх по сетям не требует покупки',()=>{
  const next=slice(guest.logic,'function linuxStart()','const entry = zahod.createEntries')
  function start(ids,net=[],href='#/lesson/11'){
    const path={completedLessons:()=>new Set(ids),start:()=>({href,continue:!!ids.length,begun:true})}
    return runInNewContext(next+'\nlinuxStart()',{netDone:()=>net,window:{linuxPath:path}})
  }
  assert.equal(start([]).continue,false)
  assert.equal(start([1,2],[],'#/lesson/3').href,'#/lesson/3')
  assert.equal(start([1,2,4,11,49]).href,'#/lesson/3')
  assert.equal(start([1,2,3,4]).href,'#/net/1')
  assert.equal(start([1,2,3,4],[1,3,10]).href,'#/net/2')
  assert.equal(start([1,2,3,4],[1,3,2,10]).href,'/#/order')
})
test('Главная · неполная подстановка не делает старые продажи и тренажёры доступными',()=>{
  assert.throws(()=>trialHome({...original,logic:original.logic.replace('prepareLinuxFrame','changedFrame')}))
  assert.throws(()=>trialHome({...original,landing:original.landing.replace('<footer>','<footer-v2>')}))
  assert.throws(()=>trialHome({...original,landing:original.landing+'<div id="netlab"></div>'}))
  assert.throws(()=>trialHome({...original,logic:original.logic.replace("location.origin+location.pathname+'#s/'","'https://example.invalid/#s/'")}))
  assert.throws(()=>trialHome({...original,landing:original.landing+'<a href="/install">Получить приложение</a>'}))
})
test('Бесплатная главная · переход к сети и заказу с прежней закладкой в чужой части каталога',()=>{
  const start=slice(guest.logic,'function linuxStart()','const entry = zahod.createEntries')
  const update=slice(guest.logic,'function updateStart()','// Whether the work')
  const controls={'#start':{toggleAttribute(){}},'#start-other':{},'#start-next':{},'#start-next strong':{},'#start-next small':{}}
  const passed=[1,3],path={start:()=>({href:'#/app/3',app:3,finished:true}),mine:()=>({}),completedLessons:()=>new Set(chapters.flatMap(c=>c.ids))}
  const scope={window:{linuxPath:path},netDone:()=>passed,$:key=>controls[key],lightLamps(){},persona:{say(){}},who:{}}
  runInNewContext(start+update+'\nupdateStart()',scope)
  assert.equal(controls['#start-next'].href,'#/net/2')
  assert.match(controls['#start-next strong'].textContent,/Сети · Урок 2 из 3/)
  passed.push(2)
  runInNewContext('updateStart()',scope)
  assert.equal(controls['#start-next'].href,'/#/order')
  assert.match(controls['#start-next small'].textContent,/Семь бесплатных уроков пройдены/)
})
test('Бесплатная главная · дерево без закрытых мыслей и вызовов платного тренажёра',()=>{
  assert.doesNotMatch(guest.logic,/thoughts\[|const thoughts = /)
  const draw=slice(guest.logic,'function program(c)','function showCourse(')
  const path={chapters,format:()=>'5 мин',talkTime:()=>5}
  const ui={window:{linuxPath:path},netDone:()=>[2,14],icon:()=>''}
  const cards=runInNewContext(draw+'\nprogram({lab:true})',ui)
  assert.match(cards,/#\/net\/2">Сеть 2<small>✓ Пройден/)
  assert.match(cards,/#\/net\/3">Сеть 3<small>Открыть/)
  assert.match(cards,/#\/net\/14">Сеть 14<small>Полный курс/)
  assert.doesNotMatch(cards,/#networks|Поломки сети/)
  assert.match(runInNewContext('program({modules:window.linuxPath.chapters})',ui),/#\/courses\/15/)
})
test('Локальные главные · ссылка на афишу остаётся внутри текущей редакции',()=>{
  for(const [pathname,{logic}] of [['/',guest],['/full/',paid]]){
    const make=slice(logic,'const publicLink=','const qrBytes=')
    const address=runInNewContext(make+'\npublicLink({})',{location:{origin:'http://127.0.0.1:49123',pathname},pack:()=>'abc'})
    assert.equal(address,'http://127.0.0.1:49123'+pathname+'#s/abc')
    assert.match(logic,/Открой афишу в новой вкладке/)
    assert.match(logic,/только на этом устройстве/)
  }
})
