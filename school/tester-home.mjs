import {homeReplace as replace,publicRoutes,trialStyles} from './trial-home.mjs'
import {author} from './owner.mjs'

const subjects='49 уроков Linux, 15 занятий по сетям и 3 по запуску приложения.'
const practice='Для работ на виртуальных машинах нужно отдельно подключить Lab. Чтобы завершить курс, пройди 67 занятий в браузере и выполни 47 работ на виртуальных машинах. Каждую работу засчитает проверяющий.'
const exercises=`<p class="trial-steps"><a href="#foto">Фото</a><a href="#sait">Свой сайт</a><a href="#avariya">Сбой магазина</a><a href="#sluzhba">Запуск службы</a></p>`

function courseAccess(free){
  const left=free?`<h2>7 уроков без входа</h2>
      <p class="trial-steps"><a href="#/courses/1">4 урока Linux</a><a href="#/net">3 по сетям</a></p>
      <p>4 коротких задания</p>${exercises}`:
    `<h2>Все 67 занятий открыты</h2><p>${subjects}</p>
      <p class="trial-steps"><a href="#/courses">Linux</a><a href="#/net">Сети</a><a href="#/dev">Своё приложение</a></p>`
  const right=free?`<h2>Полный курс по приглашению</h2><p>${subjects}</p>
      <p>Тестерам нужен промокод. Сохрани личный ключ, чтобы вернуться к занятиям.</p>
      <p class="trial-steps"><a href="/#/order">Получить доступ</a><a href="/#/account?login=key">Войти по ключу</a></p>`:
    `<h2>4 коротких задания</h2>${exercises}<p class="trial-steps"><a href="#/profile">Мой прогресс</a></p>`
  return `<section class="band trial-access" id="trial-access" aria-label="Состав курса">
    <div class="two"><div>${left}</div><div>${right}</div></div>
    <p>Занятия проходят в браузере. ${practice}</p>
  </section>
  `
}

function page(landing,free){
  const lead=free?'Настрой сервер и прими первый заказ. Начни без входа.':'Тебе доступны все 67 занятий.'
  const link=free?'<a class="trial-lead" href="/#/order">Получить доступ</a>':'<a class="trial-lead" href="#/courses">К программе</a>'
  landing=replace(landing,'<a class="tr-in" href="#/account">Войти</a>',free?'<a class="tr-in" href="/#/account?login=1">Войти</a>':'')
  landing=replace(landing,'<p class="start-lead">',`<p class="start-lead"><span>Подготовь магазин Амины к открытию. ${lead}</span><b class="trial-options"><a class="trial-free" href="#foto" aria-label="Попробовать задание с фото">Попробовать</a>${link}</b>`,'</p>\n      <a class="start-next"')
  landing=replace(landing,'<section class="band can"',courseAccess(free)+'<section class="band can"')
  landing=replace(landing,'<h3>Бесплатный модуль</h3><span>',`<h3>Первые занятия</h3><span>7 уроков, около 2 часов в браузере${free?', вход не нужен':''}`,'</span></div><a class="item" href="#/courses/1"')
  landing=replace(landing,'<h3>Дальше в курсе</h3><span>','<h3>Дальше в курсе</h3><span>'+
    (free?'Ещё 60 занятий по приглашению':'Ещё 60 занятий в твоей программе'),'</span></div><a class="item" href="#/courses/2"')
  landing=replace(landing,'<p>В финальном проекте','<p>В финальном проекте разберёшь запуск учебного магазина на Linux. Чтобы проверить сайт и базу данных после перезагрузки сервера, подключи Lab отдельно.','</p>\n  <p class="acts">')
  landing=replace(landing,'<button data-pc="mac">','<button data-pc="mac">Mac M1 и новее</button><button data-pc="linux">Linux x64</button><button data-pc="win">Windows x64</button>','<button data-pc="phone">')
  landing=replace(landing,'От компьютера зависит, пойдут ли работы на настоящем сервере.','Для уроков нужен браузер. Для Lab проверь, подходит ли твой компьютер.')
  landing=replace(landing,'С работами на своём сервере вместе выйдет около 90 часов. Если заниматься по часу в день, это три месяца.',
    'На практику в Lab понадобится дополнительное время.')
  landing=replace(landing,'<details><summary>Сколько это стоит?',free?
    '<details><summary>Как открыть все 67 занятий?</summary><p>Тестовая группа рассчитана на пять человек. Если тебе прислали промокод, выбери <a href="/#/order">«Получить доступ»</a>. Если личный ключ уже есть, <a href="/#/account?login=key">войди по нему</a>.</p></details>':
    '<details><summary>Как продолжить на другом устройстве?</summary><p>Открой сайт и выбери «Войти». Введи личный ключ, который сохранил при регистрации.</p></details>',
    '<details><summary>Как проходит урок?')
  landing=replace(landing,'<details><summary>Когда понадобится VirtualBox?',`<details><summary>Нужна ли виртуальная машина для уроков?</summary><p>В браузере команды выполняются в тренажёре. В уроках 3 и 4 можно прочитать условия первых работ на сервере. ${practice}</p></details>
  <details><summary>Где сохранится прогресс?</summary><p>${free?'Без входа он хранится в этом браузере. После входа можно перенести его в свой профиль.':'Прогресс сохраняется в твоём профиле. Перед сменой устройства проверь синхронизацию в разделе «Мой прогресс».'}</p></details>
  <details><summary>Куда писать, если что-то не получается?</summary><p>Участникам помогаем в чате группы. Если приглашения в чат ещё нет, напиши на <a href="mailto:${author.email}">почту школы</a>. Укажи номер урока и что произошло. Личный ключ и код Lab оставь при себе.</p></details></div>\n</section>\n  `,
    '<section class="hero" id="map"')
  landing=replace(landing,'<footer>',`<footer><p>${author.name}, школа Linux и сетей</p><p><a href="mailto:${author.email}">${author.email}</a><a href="#/privacy">Данные</a><a href="#/profile">Мой прогресс</a></p>`,'</footer>')
  return landing
}

// Preserve the first command, chapter catalogue and the four exercises in
// both editions. Do not mount the trial offer or its price request.
export function testerHome({landing,styles,logic,free}){
  if(typeof free!=='boolean')throw Error('Choose a tester edition')
  landing=page(landing,free)
  // A poster opened by QR belongs to the public exercise, even if its
  // author started in /full/. Only the exercise text goes in the fragment.
  logic=replace(logic,"location.origin+location.pathname+'#s/'","location.origin+'/#s/'")
  logic=replace(logic,'Сейчас все уроки открыты бесплатно.',free?'Без входа открыты первые четыре урока Linux.':'Все уроки Linux открыты.')
  logic=replace(logic,'const LAB_HERE = ',`const LAB_HERE = {
  mac:['Проверь чип Mac','В меню Apple открой «Об этом Mac». Для проверки Lab нужен Apple M1 или новее. На Mac с Intel доступны уроки в браузере.'],
  linux:['Проверь систему','Для проверки Lab нужны Ubuntu или Debian на Intel или AMD x64.'],
  unknown:['Уроки в браузере','Выбери свою систему, чтобы узнать требования к Lab.'],
  win:['Проверь тип системы','В «Параметрах» открой «Система» → «О системе». Для проверки Lab нужна Windows 11 и процессор Intel или AMD x64. На ARM доступны уроки в браузере.'],
  phone:['Уроки на телефоне','Для тренажёра хватит браузера. Для Lab понадобится компьютер.']
}
const LAB_WINDOWS = ['Практика на сервере','Готовим версию Lab для Windows. Уже можно посмотреть задания к урокам 3 и 4.','#/lab','Открыть «Мой сервер»']
const LAB_TRY = ['Практика на сервере','${practice} В уроках 3 и 4 можно посмотреть первые задания.','#/lab','Открыть «Мой сервер»']
const LAB_LATER = ['С чего начать','Попробуй первую команду в тренажёре. Устанавливать ничего не нужно.','#/lesson/1','Начать урок 1']
`,'function pickComputer(pc)')
  logic=replace(logic,"pc==='mac'||pc==='linux' ? LAB_TRY : LAB_LATER","pc==='win' ? LAB_WINDOWS : pc==='mac'||pc==='linux' ? LAB_TRY : LAB_LATER")
  if(free){
    if(/id="(?:linuxlab|netlab)"/.test(landing))throw Error('Incident markup in guest edition')
    logic=publicRoutes(logic)
      .replaceAll('Полный курс и мой заказ','Получить доступ')
      .replaceAll('Семь бесплатных уроков пройдены','Все 7 открытых уроков пройдены')
      .replaceAll('Продолжить бесплатный модуль','Продолжить без входа')
    logic=replace(logic,"?'#/order?next='+dest:'#/order'","?'/#/order?next='+dest:'/#/order'")
    logic=replace(logic,"href=\"#/net/'+id+'\">",`href="'+(id>3?'/#/order?next=%2Fnet%2F':'#/net/')+id+'">`)
    logic=replace(logic,"id>3?'Полный курс'","id>3?'Получить доступ'")
    logic=replace(logic,'Проверить доступ','Получить доступ')
    logic=replace(logic,'К бесплатным урокам</a>','К открытым урокам</a>')
    styles=styles.replaceAll('var(--ridge-chapter-15)','var(--ridge-foot)')
  }else{
    logic=replace(logic,'К бесплатным урокам</a>','К программе курса</a>')
    logic=replace(logic,"(start.finished?'К программе':start.continue?'Продолжить обучение':'Начать первый урок')",
      "(start.cta||(start.continue?'Продолжить обучение':'Начать первый урок'))")
    logic=replace(logic,"  $('#start-next strong').textContent = start.app ?",`
  $('#start-next strong').textContent = start.cta || (start.begun?'Продолжить урок ':'Начать урок ')+path.label(id)
  $('#start-next small').textContent = start.cta ? start.title :
`,'    own.dev ?')
  }
  if(/href="(?:https?:|\/\/|\/install)|\sdownload(?:\s|=|>)/i.test(landing)||
    /data-trial-price|course-price\.json|window\.coursePrice|Мой заказ|Яндекс ID|example\.test/i.test(landing+logic))
    throw Error('Unexpected tester landing content')
  const computers='@media(max-width:560px){#pick{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:1fr}#pick button{padding:9px 5px;text-align:center;justify-content:center;line-height:1.32;text-wrap:balance;overflow-wrap:anywhere}}'
  return {landing,styles:styles+trialStyles+computers,logic}
}
