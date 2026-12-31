import {qrSvg} from './qr.mjs'
import {play,ok,miss,unknown,esc,frame,deadPage,sitePage,pack,lessons} from './tools.mjs'

const webroot='/var/www/html'
const publicLink=page=>'https://cyberobarg.ru/#s/'+pack(page)
const qrBytes=425 // Максимум для версии 13-L в qr.mjs. Ссылка состоит из ASCII.
const original='Скоро открытие'
const start='sudo systemctl start nginx'
const add=`echo '<p>Открыты до 23:00</p>' >> index.html`
const steps=[
  {title:'Придумай название афиши',text:'Амина готовит открытие DAYMAYR. Я Аслан, помогу показать афишу с телефона. Введи название до 28 знаков и нажми Enter. Текст останется в ссылке, его увидит каждый, кому ты её передашь.',
    prompt:'Название',cmd:'День открытых дверей',placeholder:'Афиша DAYMAYR',hint:'Можно взять название магазина или придумать своё. Не указывай личные данные.'},
  {title:'Найди страницу',text:'Ты в папке `/var/www/html`. Отсюда Nginx отдаёт файлы сайта. Я открыл тебе запись в один файл. Посмотри, как он называется.',
    cmd:'ls',show:true,hint:'`ls` выводит имена в текущей папке.',fix:'Первая буква — маленькая латинская L, вторая — S.'},
  {title:'Что увидят посетители?',text:'`index.html` — главная страница. Команда `cat` показывает текст файла. Найди своё название между метками заголовка.',
    cmd:'cat index.html',show:true,hint:'Имя файла идёт после команды через пробел.',fix:'Файл называется `index.html`, с точкой и маленькими буквами.'},
  {title:'Включи сайт',text:'Файл есть, а браузер не получает ответа. Запусти Nginx. `sudo` даёт права администратора для одной команды, `systemctl` управляет службами, `start` запускает службу.',
    cmd:start,show:true,hint:'Последнее слово — имя службы, которая отдаёт страницу.',fix:'Сверь порядок слов. Имя службы пишется `nginx`.'},
  {title:'Добавь строку к афише',text:'Напиши до 60 знаков. `echo` печатает текст, `>>` дописывает его в файл, а `>` стирает прежнее. Абзац `\'<p>Текст</p>\'` возьми в кавычки, иначе оболочка примет `<` и `>` за знаки перенаправления.',
    cmd:add,hint:'После `echo` напиши сообщение. Стрелки `>>` и имя файла `index.html` оставь за кавычками.'},
  {title:'Сверь афишу с файлом',text:'Посмотри содержимое главной страницы ещё раз. Проверь, что остались и заголовок, и прежняя строка, и твоя новая.',
    cmd:'cat index.html',hint:'Команда чтения начинается с `cat`. Файл лежит прямо здесь.'},
  {title:'С телефона нет ответа',text:'Час спустя Амина снова открыла афишу. Во время обслуживания Nginx остановили. Файл цел. Верни страницу посетителям самостоятельно.',
    fresh:true,cmd:start,hint:'Нужно запустить службу с правами администратора. Имя службы — `nginx`.'}
]
const restore={title:'Верни заголовок',text:'Одна стрелка заменила весь файл. Даже заголовок пропал. Я сохранил оригинал в домашней папке. Восстанови его, потом допишешь строку ещё раз.',
  hint:'`cp` копирует файл. Сначала укажи копию `~/index.html.bak`, затем место назначения.',cmd:'cp ~/index.html.bak index.html'}
const resume={title:'Служба остановлена',text:'Страница осталась на диске. Запусти Nginx, чтобы посетители снова получили ответ.',cmd:start,hint:'Службами управляет `systemctl`. Нужны права администратора.'}

export function siteTask(saved){
  const s={step:0,name:'',live:false,intact:true,raw:'',text:'',...saved}
  const page=()=>({n:s.name,l:[original,s.text].filter(Boolean)})
  // В HTML5 теги закрытия body и html здесь можно опустить. Добавляем весь абзац в конец.
  const source=()=>s.intact?['<!doctype html>','<meta charset="utf-8">','<title>'+esc(s.name)+'</title>',
    '<h1>'+esc(s.name)+'</h1>','<p>'+original+'</p>',s.raw].filter(Boolean).join('\n'):s.raw
  function task(){
    if(s.step===steps.length)return null
    if(!s.live&&s.step>3&&s.step<6)return {...resume,step:s.step,key:'off'}
    if(!s.intact)return {...restore,step:4,key:'restore'}
    return {...steps[s.step],step:s.step,key:s.step}
  }
  function run(line){
    if(!s.step){
      if([...line].length>28)return miss('Название длиннее 28 знаков. Сократи его и нажми Enter.')
      s.name=line.replace(/\s+/g,' ');s.step++
      return ok('','Афиша готова на учебном сервере. Сайт ещё не отвечает.')
    }
    const x=line.replace(/\s+/g,' ').replace(/^sudo /,'')
    if(x==='pwd')return ok(webroot)
    if(x==='whoami')return ok(/^sudo\s+/.test(line)?'root':'you')
    if(x==='hostname')return ok('server')
    if(/^ls(?: -[al1]+)?(?: \.\/?| \/var\/www\/html\/?)?$/.test(x)){
      if(s.step===1)s.step++
      return ok('index.html',x.includes(' -')?'Тренажёр показывает только имя файла.':'')
    }
    if(/^cat (?:\.\/|\/var\/www\/html\/)?index\.html$/.test(x)){
      if(s.step===2)s.step++
      else if(s.step===5&&s.live&&s.intact){
        s.step++;s.live=false
        return ok(source(),'Спустя час · Nginx остановлен на время обслуживания.')
      }
      return ok(source())
    }
    if(x==='systemctl status nginx'||x==='systemctl status nginx.service')return ok('nginx.service\n  Active: '+(s.live?'active (running)':'inactive (dead)'))
    const control=x.match(/^systemctl (start|restart|stop) nginx(?:\.service)?$/)
    if(control){
      if(!/^sudo\s+/.test(line))return miss('Управлять Nginx может администратор. Добавь sudo перед командой.','Access denied')
      if(s.step<3)return miss('Сначала выясни, что лежит в папке сайта.')
      s.live=control[1]!=='stop'
      if(!s.live)return ok('','Nginx выключен. Страница на диске не изменилась.')
      if(s.step===3||s.step===6)s.step++
      return ok('','Браузер снова запросил страницу и получил ответ.')
    }
    if(/^cp (?:~|\/home\/you)\/index\.html\.bak (?:\.\/|\/var\/www\/html\/)?index\.html$/.test(x)){
      if(s.intact)return miss('Оригинал на месте. Восстанавливать его не нужно.')
      s.intact=true;s.text='';s.raw='';s.step=4
      return ok('','Заголовок и первый абзац вернулись.')
    }
    const echo=line.replace(/^sudo\s+/,'')
    if(/^echo\b/.test(echo)){
      if(!s.live||s.step<4)return miss('Сначала верни сайт на экран.')
      if(!s.intact)return miss('Сначала восстанови заголовок из копии.')
      const m=echo.match(/^echo(?:\s+(?:'([^']*)'|"([^"$`\\]*)"|([\p{L}\d_][\p{L}\p{M}\d_.,:!%+ \t-]*)))?\s*(>>?)\s*(?:\.\/|\/var\/www\/html\/)?index\.html$/u)
      if(!m)return miss('Возьми всю фразу или абзац в одинарные кавычки. Стрелки и имя файла index.html оставь снаружи.')
      const value=m[1]??m[2]??(m[3]||'').trim().replace(/\s+/g,' ')
      const option=/^-[neE]+$/.test(value),raw=option?'':value,text=raw.match(/^<p>([^<>]*)<\/p>$/)?.[1]??raw
      if(/[<>&]/.test(text))return miss('Здесь поддерживается простой текст или один абзац <p>…</p>. Другие метки и сущности пока пропусти.')
      if(m[4]==='>'){
        s.intact=false;s.text=text;s.raw=raw;s.step=4
        return miss('Файл перезаписан. '+(text.trim()?'На странице осталась только новая строка.':'Теперь страница пуста.'))
      }
      if(option)return miss('Даже в кавычках echo воспринимает это как ключ. Чтобы вывести такой текст, помести его внутрь <p>…</p>.')
      if(!text.trim()||[...text].length>60)return miss('Введи от 1 до 60 знаков между метками абзаца.')
      if(s.step===5)return miss('Строка уже записана. Проверь файл, не добавляя дубль.')
      if(s.step!==4)return miss('Сейчас требуется вернуть сайт на связь.')
      const candidate={n:s.name,l:[original,text]}
      if(publicLink(candidate).length>qrBytes)return miss('Такой текст не поместится в QR-код. Сократи строку на несколько знаков.')
      s.text=text;s.raw=raw;s.step++
      return ok('','Страница обновилась. Вторая строка добавилась под первой.')
    }
    return unknown(x,['ls','cat','systemctl','cp','echo'])
  }
  function paint(el){
    const body=!s.name?deadPage('Афиша DAYMAYR','Здесь появится твоя страница.'):
      !s.live?deadPage('Нет соединения','Браузер не получил ответа от Nginx.'):
      s.intact?sitePage(page()):`<div class="site"><p>${esc(s.text)}</p></div>`
    el.innerHTML=frame('tvoy-sait.test',!s.name?'Предпросмотр':!s.live?'Нет ответа':s.intact?'200 OK':'Нет заголовка',body,!!s.name&&(!s.live||!s.intact))
  }
  function finish(){
    const link=publicLink(page())
    return `<div class="qrs">${qrSvg(link)}</div><div><h2>Открой афишу с телефона</h2>
      <p>Наведи камеру на код. Всю страницу «${esc(s.name)}» несёт сама ссылка. Учебный Nginx работал в тренажёре, а на телефоне афишу покажет CyberObarg.</p>
      <p class="acts"><a class="quiet" href="#s/${pack(page())}" target="_blank" rel="noopener">Открыть здесь</a><button class="quiet" data-copy="${esc(link)}">Скопировать ссылку</button></p>
      <p class="acts"><a class="go" href="${lessons()}">Начать первый урок</a></p></div>`
  }
  return {state:s,title:'Свой сайт',done:'Афиша снова открывается',count:steps.length,task,run,paint,finish,prompt:()=>'you@server:'+webroot}
}
export function first(root){return play(root,'sait',siteTask)}
