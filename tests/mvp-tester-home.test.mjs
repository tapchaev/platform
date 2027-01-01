import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {testerHome} from '../school/tester-home.mjs'
import {trialHome} from '../school/trial-home.mjs'
import {author} from '../school/owner.mjs'
import {headerMarkup} from '../school/strict/header.mjs'
import {program,tasks} from '../school/trail/program.mjs'
import {thoughts} from '../school/trail/thoughts.mjs'
import {lessons as networks} from '../school/net/lessons.mjs'
import {entryModule,entryMarkup} from '../school/zahod/build.mjs'
import {match} from '../school/zahod/index.mjs'

const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
function fixture(free){
  const progress='Без входа он хранится в этом браузере. Войди через Яндекс ID, и продолжишь на любом устройстве.'
  const lab=free?'':[['network','netlab'],['linux-lab','linuxlab']].map(([page,id])=>
    '<div id="'+id+'" hidden><template><style>'+file('school/'+page+'.css')+file('school/trail/ticket.css')+'</style>'+
    file('school/'+page+'.html')+'</template></div>').join('')
  const method=file('school/trail/method.html').replace('TALK_HOURS','20').replace('KEEP_PROGRESS',progress)
    .replace('TRAIL_PROGRAM',()=>program(15,3,47))
  const landing=file('school/landing.html').replace('TRAIL_HEADER',()=>headerMarkup(49,true))
    .replace('TRAIL_START',()=>file('school/trail/start.html')).replace('TRAIL_METHOD',()=>method)
    .replaceAll('AUTHOR_NAME',author.name).replaceAll('AUTHOR_MAIL',author.email)
    .replaceAll('AUTHOR_INSTAGRAM',author.instagram)+lab+entryMarkup(file)
  const entryFile=name=>file(name).replace("'https://cyberobarg.ru/#s/'","location.origin+location.pathname+'#s/'")
  const injected=free?['landing']:['studio-stand','linux-stand','linux-lab','network','landing']
  const content=injected.map(name=>file('school/'+name+'.js')).join('\n')
    .replace('CHAPTER_THOUGHTS',()=>JSON.stringify(free?thoughts.map(([heading])=>[heading,'']):thoughts))
    .replace('NET_LESSONS',()=>JSON.stringify(networks.map(l=>[l.id,l.title])))
  return {landing,styles:file('school/trail/landing.css'),logic:entryModule(entryFile)+'\n'+content,free}
}
const guest=testerHome(fixture(true)),member=testerHome(fixture(false))
const readable=s=>s.replace(/<style>[\s\S]*?<\/style>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
test('Контент тестеров исключает оплату в обеих редакциях',()=>{
  for(const {landing,logic,styles} of [guest,member]){
    assert.doesNotThrow(()=>new Function(logic))
    const text=readable(landing)
    assert.match(text,/пройди 67 занятий в браузере и выполни 47 работ на виртуальных машинах/)
    for(const pattern of [/49 уроков Linux/,/15 занятий по сетям/,/3 по запуску приложения/,/4 коротких задания/,/виртуальных машинах нужно отдельно подключить Lab/])assert.match(text,pattern)
    assert.ok(landing.includes('mailto:'+author.email))
    assert.ok(landing.includes('>'+author.name+', школа Linux и сетей'))
    assert.ok(landing.includes('href="#/privacy"'))
    assert.ok(landing.includes('href="#/profile"'))
    assert.ok(landing.includes('id="start-cmd"'))
    assert.ok(landing.includes('<button>Выполнить</button>'))
    assert.ok(styles.includes('.trial-options a{'))
    assert.ok(landing.indexOf('id="start-table"')<landing.indexOf('id="trial-access"'))
    assert.ok(!/₽|предзаказ|учебная оплата|стоимость курса|данные карты|войти через яндекс|тестовый ящик|локальный стенд|мой заказ|оплатить курс/i.test(text))
    assert.ok(!/course-price|coursePrice|trial-price|trial-order|Яндекс ID|example\.test|href="\/install|все уроки открыты бесплатно/i.test(landing+logic))
    for(const [id] of tasks)assert.ok(landing.includes('href="#'+id+'"'),id)
  }
})

function slice(text,from,to){
  const first=text.lastIndexOf(from),last=text.indexOf(to,first+from.length)
  assert.ok(first>=0&&last>first,from)
  return text.slice(first,last)
}
function script(text,scope={}){
  return new Function(...Object.keys(scope),text)(...Object.values(scope))
}

test('Вариант Б. Первый переход ведёт к пробе. Для участника открыта программа, для гостя вход и приглашение',()=>{
  for(const page of [guest,member]){
    const links=slice(page.landing,'<b class="trial-options">','</b>')
    assert.equal((links.match(/<a /g)??[]).length,2)
    assert.match(links,/^<b [^>]+><a class="trial-free" href="#foto".*>Попробовать<\/a>/)
    assert.match(page.landing,/312 фото для магазина Амины/)
  }
  assert.match(guest.landing,/class="trial-lead" href="\/#\/order">Получить доступ/)
  assert.match(guest.landing,/class="tr-in" href="\/#\/account\?login=1">Войти/)
  assert.ok(guest.landing.includes('href="/#/account?login=key">Войти по ключу</a>'))
  assert.ok(guest.landing.includes('href="/#/account?login=key">войди по нему</a>'))
  assert.match(readable(guest.landing),/4 урока Linux 3 по сетям 4 коротких задания/)
  assert.match(readable(guest.landing),/Тестовая группа рассчитана на пять человек/)
  assert.doesNotMatch(readable(guest.landing),/Для регистрации нужен промокод/)
  assert.match(member.landing,/class="trial-lead" href="#\/courses">К программе/)
  assert.match(readable(member.landing),/Все 67 занятий открыты/)
  assert.ok(!/href="\/?#\/(?:account|order)|Получить доступ|код группы/i.test(member.landing+member.logic))
  assert.ok(!/id="(?:netlab|linuxlab)"|createInvestigationLab|network\.show\(|linuxLab\.show\(/.test(guest.landing+guest.logic))
  for(const marker of ['id="netlab"','id="linuxlab"','prepareLinuxFrame','createInvestigationLab'])assert.ok((member.landing+member.logic).includes(marker))
})

test('Обе редакции исполняют первую задачу с 312 фотографиями и повтором после ошибки',()=>{
  for(const {logic} of [guest,member]){
    const tiles=[]
    const document={createElement:tag=>({tag,style:{setProperty(){}},classList:{toggle(){}}})}
    const bindings={window:{},document,requestAnimationFrame:fn=>fn(),ResizeObserver:class{observe(){}}}
    const entries=script(logic.slice(0,logic.indexOf('const host = document.getElementById(\'school\')'))+'\nreturn zahod',bindings)
    let focused=false
    const input={value:''},form={},task={innerHTML:'Введи команду'},caption={textContent:'312 фото для магазина Амины'}
    const bed={clientWidth:278,clientHeight:100,append(node){tiles.push(node)}}
    const table={input,form,'.bed':bed,'.cap b':caption,'.start-task':task,
      '.start-go':{focus(){focused=true},scrollIntoView(){}}}
    entries.hello({querySelector:name=>table[name]},null)
    assert.equal(tiles.filter(t=>t.tag==='i').length,312)
    const send=line=>{input.value=line;form.onsubmit({preventDefault(){}})}
    send('mv IMG_202607* 08')
    assert.match(task.innerHTML,/Проверь числа/)
    input.oninput()
    send('mv IMG_202607* 07')
    assert.equal(form.hidden,true)
    assert.ok(focused)
    assert.match(task.innerHTML,/41 снимок теперь в папке 07/)
    assert.match(task.innerHTML,/href="#\/courses"/)
    assert.ok(task.innerHTML.includes(logic===guest.logic?'К открытым урокам':'К программе курса'))
  }
})

test('Четыре пробы и афиша доступны в обеих редакциях. Закрытые задания гостя сохраняют путь',()=>{
  for(const {logic} of [guest,member]){
    const route=slice(logic,'function retired(hash)','\nroute()')
    function open(hash){
      const events=[]
      script(route+'\nroute()',{
        location:{hash,replace:target=>events.push(['go',target])},host:{dataset:{},toggleAttribute(){}},
        document:{body:{toggleAttribute(){}}},window:{},zahod:{match},entry:{show:task=>events.push(['entry',task?.name])},
        updateAccount(){},updateStart(){},drawn:true,dialog:{open:false},scrollToSection(){},
        network:{show(){}},linuxLab:{show(){}}
      })
      return events
    }
    for(const [id] of tasks)assert.deepEqual(open('#'+id),[['entry',id]])
    assert.deepEqual(open('#s/abc'),[['entry','s']])
    if(logic===guest.logic){
      for(const area of ['linux-lab','networks']){
        for(const suffix of ['','/1','/6'])assert.deepEqual(open('#'+area+suffix),[['go','/#/order?next='+area+suffix]])
        assert.deepEqual(open('#'+area+'/7'),[['go','/#/order']])
      }
    }
    const make=slice(logic,'const publicLink=','const qrBytes=')
    const link=script(make+'\nreturn publicLink({})',{location:{origin:'https://course.invalid',pathname:'/full/'},pack:()=>'abc'})
    assert.equal(link,'https://course.invalid/#s/abc')
  }
})

test('Продолжение после уроков 1–4 ведёт в сети, затем к получению доступа',()=>{
  const next=slice(guest.logic,'function linuxStart()','const entry = zahod.createEntries')
  const update=slice(guest.logic,'function updateStart()','// Whether the work')
  const controls={'#start':{toggleAttribute(){}},'#start-other':{},'#start-next':{},'#start-next strong':{},'#start-next small':{}}
  const path={start:()=>({href:'#/lesson/49',begun:true}),completedLessons:()=>new Set([1,2,3,4,49]),mine:()=>({})}
  const net=[1,3]
  const refresh=script(next+update+'\nreturn updateStart',{netDone:()=>net,window:{linuxPath:path},$:key=>controls[key],lightLamps(){},persona:{say(){}},who:{}})
  refresh()
  assert.equal(controls['#start-next'].href,'#/net/2')
  net.push(2)
  refresh()
  assert.equal(controls['#start-next'].href,'/#/order')
  assert.equal(controls['#start-next strong'].textContent,'Получить доступ')
  assert.equal(controls['#start-next small'].textContent,'Все 7 открытых уроков пройдены')
  const draw=slice(guest.logic,'function program(c)','function showCourse(')
  const links=script(draw+'\nreturn program({lab:true})',{netDone:()=>net,icon:()=>''})
  for(const {id} of networks){
    assert.ok(links.includes('href="'+(id>3?'/#/order?next=%2Fnet%2F':'#/net/')+id+'"'))
  }
  assert.equal((links.match(/Получить доступ/g)??[]).length,12)
})

test('Битая запись о сетях не ведёт к приглашению вместо открытого урока',()=>{
  const start=slice(guest.logic,'function linuxStart()','const entry = zahod.createEntries')
  const passed=slice(guest.logic,'function netDone()','function program(c)')
  const path={pilot:{net:networks.map(l=>l.id)},start:()=>({href:'#/net/3'}),completedLessons:()=>new Set([1,2,3,4])}
  const go=done=>script(passed+start+'\nreturn [linuxStart().href,netDone()]',{
    window:{linuxPath:path},localStorage:{getItem:key=>{assert.equal(key,'cyborg.linux.net.v1');return JSON.stringify({done})}}
  })
  for(const time of [0,null,'3',-1,true,1.3,864e13,{},[]]){
    assert.deepEqual(go({1:1,2:2,3:time}),['#/net/3',[1,2]])
  }
  for(const falseKey of ['03','3.0','3e0',' 3','16']){
    assert.deepEqual(go({1:1,2:2,[falseKey]:3}),['#/net/3',[1,2]])
  }
  assert.deepEqual(go([null,1,2,3]),['#/net/1',[]])
  assert.deepEqual(go({1:1,2:2,3:3}),['/#/order',[1,2,3]])
})

test('Обычная учебная сборка сохраняет исходные варианты. Смешанная разметка отклоняется',()=>{
  const base=fixture(true)
  const old=trialHome(base)
  assert.ok(old.logic.includes('window.coursePrice='))
  assert.ok(old.landing.includes('data-trial-price'))
  assert.throws(()=>testerHome({...base,free:undefined}))
  assert.throws(()=>testerHome({...base,landing:base.landing+'<div id="netlab"></div>'}))
  assert.throws(()=>testerHome({...base,logic:base.logic.replace("location.origin+location.pathname+'#s/'","'outside'")}))
  assert.throws(()=>testerHome({...base,landing:base.landing.replace('<footer>','<address>')}))
})
