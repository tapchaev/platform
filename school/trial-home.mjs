import {mountPrice,priceView} from './course-price.mjs'
import {trialSummary} from './trial-offer.mjs'

// Only the first field of each public ticket is needed by checkout.
export function ticketTitles(file){
  return Object.fromEntries([['linux-lab','linux'],['networks','studio']].map(([key,name])=>{
    const text=file('school/'+name+'-stand.js').split('const tickets=[')[1].split('\n  ]')[0]
    const titles=Array.from(text.matchAll(/^    \['([^']+)',/gm),match=>match[1])
    if(titles.length!==6)throw Error('Missing course titles for '+name)
    return [key,titles]
  }))
}

// A trial is built only for the loopback server. Keep the four short exercises
// in both editions, but never ship the incident simulators in the public one.
function replace(text,from,to,before){
  const at=text.indexOf(from)
  if(at<0||text.indexOf(from,at+from.length)>=0)throw Error('Missing unique home marker: '+from)
  const end=before?text.indexOf(before,at+from.length):at+from.length
  if(end<0||before&&text.indexOf(before,end+before.length)>=0)throw Error('Missing unique home boundary: '+before)
  return text.slice(0,at)+to+text.slice(end)
}

const trialStyles=`
.trial-options{display:flex;align-items:center;gap:4px 22px;flex-wrap:wrap;font-size:18px;margin-top:16px}
.trial-options a{display:inline-flex;align-items:center;min-height:44px;text-decoration:underline;text-underline-offset:5px;text-decoration-thickness:1px}
.trial-free{color:var(--ink)}
.trial-free:hover{color:var(--trail)}
.trial-lead{font:inherit;color:var(--ink);white-space:nowrap}
a.trial-lead{text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px;color:var(--trail)}
a.trial-lead:hover{color:var(--ink)}
#start .start-table button{background:var(--jacket);color:var(--on-jacket)}
#start .start-table button:hover{background:var(--jacket-hi)}
.band.trial-access{padding-block:0 40px}
.trial-access .two{margin:0}
.trial-access h2{font:650 28px/1.2 var(--sign);letter-spacing:-.02em;padding-bottom:12px;border-bottom:1px solid var(--rule-2);margin:0;text-wrap:balance}
.trial-access p{margin:12px 0 0;color:var(--soft);max-width:42em}
.trial-access .trial-steps{display:flex;flex-wrap:wrap;column-gap:20px;margin-top:8px}
.trial-steps a,footer a{display:inline-flex;align-items:center;min-height:44px;text-decoration:underline;text-underline-offset:4px;color:var(--trail)}
.trial-steps a:hover,footer a:hover{color:var(--ink)}
.trial-access+.can{padding-top:28px}
@media(max-width:860px){.trial-options{font-size:16px;margin-top:0;gap:0 12px;justify-content:space-between}}
@media(max-width:680px){
 .trial-options{flex-direction:column;align-items:flex-start}
 .trial-options a{min-height:44px}
 #start:not([data-back]):has(.trial-free) .start-main{justify-content:flex-start;gap:12px}
 #start:not([data-back]):has(.trial-free) .start-stage{position:relative;margin-top:8px}
 #start:not([data-back]):has(.trial-free) .bed{height:clamp(94px,calc(100svh - 645px),202px)}
 #start:not([data-back]):has(.trial-free) .start-who{position:absolute;bottom:calc(100% - 13px);right:4px;height:clamp(86px,26vw,114px);pointer-events:none}
 #start:not([data-back]):has(.trial-free) .start-table{margin-top:0}
}
@media(max-width:600px) and (min-height:661px) and (max-height:810px){
 #start:not([data-back]):has(.trial-free) .start-lead>span{display:block;margin-bottom:4px}
 #start:not([data-back]):has(.trial-free) .start-main{gap:6px}
 #start:not([data-back]):has(.trial-free) .start-stage{margin:0}
}
@media(max-width:600px) and (max-height:610px){
 #start:not([data-back]):has(.trial-free) .start-main{gap:4px}
 #start:not([data-back]):has(.trial-free) .start-stage{margin-top:0}
 #start:not([data-back]):has(.trial-free) .bed{height:90px}
 #start:not([data-back]):has(.trial-free) .start-task{padding-block:6px}
}

@media(max-width:360px){.tr-in{padding-inline:10px;min-height:44px}.tr-head{gap:10px}.tr-logo{gap:6px}}
`

const {syllabus:facts}=trialSummary
const initial=priceView(trialSummary)
const priceText=key=>'<span data-trial-price="'+key+'">'+initial[key]+'</span>'
const signIn='Войти можно через Яндекс ID или по коду на почту. На стенде вход через Яндекс имитируется. Используй вымышленный адрес. Письмо не отправим, код появится на экране.'
function access(free){
  return `<section class="band trial-access" id="trial-access" aria-label="Состав курса и условия">
    <div class="two">
      <div><h2>Бесплатный модуль</h2>
        <p>Начинай без входа, прямо в браузере.</p>
        <p class="trial-steps"><a href="#/courses/1">4 урока Linux</a><a href="#/net">3 по сетям</a></p>
        <p>4 коротких задания</p>
        <p class="trial-steps"><a href="#foto">Фото</a><a href="#sait">Свой сайт</a><a href="#avariya">Сбой магазина</a><a href="#sluzhba">Запуск службы</a></p>
      </div>
      <div><h2>${free?priceText('title'):'Полный курс открыт'}</h2>
        <p>${facts} ${trialSummary.completion}</p>
        <p>${free?priceText('note')+' '+priceText('access'):'Доступ на 1 год. Дата окончания указана в заказе.'}</p>
        <p>Учебная оплата. Деньги не спишутся.</p>
        <p class="trial-steps"><a href="/#/order"${free?' data-trial-order':''}>${free?'Условия и оплата':'Мой заказ'}</a><a href="#/profile">Мой прогресс</a></p>
      </div>
    </div>
    <p>${signIn}</p>
  </section>
  `
}

function localPage(landing,free){
  const lead=free?'<a class="trial-free" href="#/courses">7 уроков бесплатно</a>':'<b>Полный курс открыт.</b>'
  const offer=free?'<a href="/#/order" class="trial-lead" data-trial-price="link">'+initial.link+'</a>':'<em class="trial-lead">Доступны все 67 занятий.</em>'
  landing=replace(landing,'<p class="start-lead">','<p class="start-lead"><span>Подготовь магазин Амины к открытию. Настрой сервер, подключи кассу и прими первый заказ. </span><b class="trial-options">'+lead+offer+'</b>','</p>\n      <a class="start-next"')
  landing=replace(landing,'<section class="band can"',access(free)+'<section class="band can"')
  landing=replace(landing,'<h3>Дальше в курсе</h3><span>',
    '<h3>Дальше в курсе</h3><span>'+(free?'Ещё 60 занятий в полном курсе.':'Все 67 занятий открыты.')+' Серверные работы на стенде можно только посмотреть.','</span></div><a class="item" href="#/courses/2"')
  landing=replace(landing,'Сейчас открыты все уроки, платить не нужно, карту мы не спрашиваем.',
    free?'Бесплатны 4 урока Linux, 3 по сетям и 4 коротких задания. '+priceText('title')+'. '+priceText('note')+' '+priceText('access')+' В учебном банке деньги не списываются.':
      'Полный курс уже открыт. Сумма и дата учебного платежа указаны в заказе. Реальных списаний нет.')
  landing=replace(landing,'<details><summary>Когда понадобится VirtualBox?',
    `<details><summary>Нужен ли сервер для первого урока?</summary><p>Нет, первые команды выполняются в браузере. В уроках 3 и 4 можно посмотреть условия двух работ на сервере. Для завершения курса подключи Lab и выполни 47 работ на виртуальных машинах. Каждую работу засчитает проверяющий.</p></details>
  <details><summary>Как проверить заказ?</summary><p>Открой <a href="/#/order">мой заказ</a> в том же профиле. Если заказ не виден, проверь способ входа. На локальном стенде все операции учебные.</p></details>
  `,'<details><summary>Меня возьмут на работу после курса?')
  landing=replace(landing,'Без входа он хранится в этом браузере. Войди через Яндекс ID, и продолжишь на любом устройстве.',
    'Без входа прогресс хранится в этом браузере. После входа его можно перенести в тестовый профиль. Профиль и заказ на сервере существуют до остановки стенда.')
  landing=replace(landing,'<footer>','<footer><p>CyberObarg · локальная проверка</p><p><a href="#/privacy">Данные</a><a href="#/profile">Мой прогресс</a></p>','</footer>')
  return landing
}

// Keep the catalogue and chapter IDs intact. Only the next action is restricted.
function linuxStart(){
  const path=window.linuxPath,start=path.start(),done=path.completedLessons(),net=netDone()
  const free=[1,2,3,4],current=Number(start.href.split('/').at(-1))
  const id=!start.app&&free.includes(current)&&!done.has(current)?current:free.find(n=>!done.has(n))
  if(id)return {href:'#/lesson/'+id,begun:!start.app&&current===id&&start.begun,continue:!!(start.continue||done.size||net.length)}
  const next=[1,2,3].find(n=>!net.includes(n))
  return next?{href:'#/net/'+next,net:next,continue:true}:{href:'/#/order',order:true,continue:true}
}

function publicRoutes(logic){
  logic=replace(logic,'    const rows=network.links()',
    `    return '<div class="program-title"><h3>Курс «Сети руками»</h3><span>'+lessons.length+' уроков</span></div><ol class="program">'+lessons.join('')+'</ol>'
`,'  }\n  const details = c.modules')
  logic=replace(logic,"(passed.includes(id)?'✓ Пройден':'Открыть')","(id>3?'Полный курс':passed.includes(id)?'✓ Пройден':'Открыть')")
  logic=replace(logic,'Собери сеть своими руками: провод, свитч, роутер, фаервол. Потом закрепи на шести поломках в магазине DAYMAYR Boutique.',
    'В первых трёх уроках проследи путь заказа от кассы до сервера. Остальные занятия и поломки входят в полный курс.')
  logic=replace(logic,`about+'<a class="lab-link" href="#linux-lab">'+icon('terminal')+'Заявки Амины '+icon('arrow')+'</a>'`,'about')
  logic=replace(logic,`about+'<a class="lab-link" href="#networks">К поломкам сети '+icon('arrow')+'</a>'`,'about')
  logic=replace(logic,'function linuxStart(){return window.linuxPath.start()}\nprepareLinuxFrame(',
    linuxStart.toString()+'\n','const entry = zahod.createEntries')
  logic=replace(logic,"  const netMatch=location.hash.match(", '', '  const found=zahod.match(location.hash)')
  logic=replace(logic,"  network.show(lab,Number(netMatch?.[1]))", '', '  entry.show(found)')
  logic=replace(logic,"function retired(hash) {",`function retired(hash) {
  if(/^#(?:networks|linux-lab)(?:[/?]|$)/.test(hash)){
    const dest=hash.slice(1).split('?')[0]
    return /^(?:networks|linux-lab)(?:[/][1-6])?$/.test(dest)?'#/order?next='+dest:'#/order'
  }`)
  logic=replace(logic,"lab||linux||!!found","!!found")
  logic=replace(logic,"&&!lab&&!linux&&","&&")
  logic=replace(logic,"linux?'Заявки Амины — Linux':lab?'Сети · DAYMAYR Boutique — CyberObarg':","")
  logic=replace(logic,"(start.finished?'К программе':start.continue?'Продолжить обучение':'Начать первый урок')",
    "(start.order?'Полный курс и мой заказ':start.net?'К сетям':start.continue?'Продолжить обучение':'Начать первый урок')")
  logic=replace(logic,"  $('#start-next strong').textContent = start.app ?",`
  $('#start-next strong').textContent = start.order?'Полный курс и мой заказ':start.net?'Сети · Урок '+start.net+' из 3':
    (start.begun?'Продолжить урок ':'Начать урок ')+path.label(id)
  $('#start-next small').textContent = start.order?'Семь бесплатных уроков пройдены':start.net?'Продолжить бесплатный модуль':
    'Глава «'+path.chapterOf(id).title+'»'`,'\n}\n// Whether the work')
  logic=replace(logic,"(?:path\\.|first\\.|vbox\\.", "(?:path\\.|first\\.|net\\.|vbox\\.")
  // Only lesson titles are public. A previous completion can still light up
  // a lamp, but the popup must not try to render a missing paid reflection.
  logic=replace(logic,'const thoughts = ','','const lamps = ')
  logic=replace(logic,"  const n = lit.length, few =",`  $('#fire-count').textContent='Пройдено глав Linux — '+lit.length+' из 15. За каждую главу на дереве загорается огонь.'
`,'}\nfunction showThought')
  logic=replace(logic,'aria-label="Мысль «\'+thoughts[i][0]+\'», глава ',
    'aria-label="Пройдена глава ')
  logic=replace(logic,"  info.innerHTML = '<div class=\"thought-art\"",`  info.innerHTML = '<p class="thought-from">Пройдена глава '+(i+1)+'</p><h2 id="heading">'+c.title+'</h2>'+
    '<a class="primary" href="'+(i?'#/order':'#/courses/1')+'">'+(i?'Проверить доступ':'Вернуться к главе')+'</a>'
`,'  const lamp = source.getBoundingClientRect()')
  if(/createInvestigationLab|prepareLinuxFrame|network\.(links|show)\(|linuxLab\.show\(|href="#(?:linux-lab|networks)/.test(logic))
    throw Error('Incident source in public landing')
  return logic
}

export function trialHome({landing,styles,logic,free,rehearsal}){
  landing=localPage(landing,free)
  if(rehearsal)landing=landing.replace(signIn,'Вход через тестовый Яндекс ID или по коду из отдельного учебного ящика на example.test.')
  logic=replace(logic,'Сейчас все уроки открыты бесплатно.',free?'Бесплатно доступны первые четыре урока Linux.':'Все уроки Linux открыты.')
  logic=replace(logic,'Уроки, тренажёр, сети и вопросы для собеседования работают целиком.',
    'На этом компьютере можно проходить занятия в браузере.')
  logic=replace(logic,'Первые работы на сервере ждут в уроках 3 и 4. Посмотри требования к памяти и месту на диске.',
    'В уроках 3 и 4 открыты условия первых работ. На стенде их можно посмотреть, сдать пока нельзя.')
  logic=replace(logic,'Если компьютер подходит','Практика на стенде')
  logic=replace(logic,'Начни с уроков в браузере. К работам на сервере вернёшься, когда появится подходящий компьютер: в «Курсе» видно, что осталось.',
    'Начни с уроков в браузере. Для серверных работ доступны только условия и прошлые результаты.')
  logic=replace(logic,'Я Аслан, помогу показать афишу с телефона.','Вместе проверим афишу в браузере.')
  logic=replace(logic,'Текст останется в ссылке, его увидит каждый, кому ты её передашь.',
    'Текст останется в локальной ссылке. Не указывай личные данные.')
  logic=replace(logic,'С телефона нет ответа','Афиша не открывается')
  logic=replace(logic,'Открой афишу с телефона','Открой афишу в новой вкладке')
  logic=replace(logic,'Наведи камеру на код. Всю страницу «',
    'Ссылка и QR-код содержат текст афиши. Она откроется только на этом устройстве, пока работает локальный стенд.','</p>\n      <p class="acts"><a class="quiet" href="#s/')
  logic=replace(logic,'Скопируй её целиком или наведи камеру на код ещё раз.','Скопируй локальную ссылку целиком и открой на этом же устройстве.')
  if(free){
    if(/id="(?:linuxlab|netlab)"/.test(landing))throw Error('Incident markup in public landing')
    logic=publicRoutes(logic)
    styles=styles.replaceAll('var(--ridge-chapter-15)','var(--ridge-foot)')
  }else{
    logic=replace(logic,'К бесплатным урокам</a>','К программе курса</a>')
  }
  if(/href="(?:mailto:|https?:|\/\/|\/install)|\sdownload(?:\s|=|>)/i.test(landing)||
     !logic.includes("location.origin+location.pathname+'#s/'"))throw Error('External action in local landing')
  if(free)logic+='\nwindow.coursePrice=('+mountPrice.toString()+')(root,'+JSON.stringify(trialSummary)+','+priceView.toString()+')\n'
  return {landing,styles:styles+trialStyles,logic}
}

// The tester edition shares the guest route guard and the layout, with its own copy.
export {publicRoutes,trialStyles,replace as homeReplace}
