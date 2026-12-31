import {play,ok,miss,unknown,esc,frame,deadPage,ownProcesses,connectionFailure} from './tools.mjs'

const langs={
  node:['Node.js','node app.js','/usr/bin/node app.js','app.js  package.json'],
  python:['Python','python3 app.py','/usr/bin/python3 app.py','app.py  requirements.txt'],
  go:['Go','./app','/srv/app/app','app  main.go']
}
const kill='sudo systemctl kill -s KILL app'
const limit='app.service: Start request repeated too quickly.\napp.service: Failed with result \'start-limit-hit\'.'
const unit=(lang,policy)=>`[Unit]
Description=DAYMAYR
After=network.target
StartLimitIntervalSec=10s
StartLimitBurst=5

[Service]
User=app
WorkingDirectory=/srv/app
ExecStart=${langs[lang][2]}
Restart=${policy}
RestartSec=1

[Install]
WantedBy=multi-user.target`

// Учебные часы тикают только во время перезапуска. Ученик может спокойно читать.
export function serviceTask(saved){
  const s={step:0,lang:'node',up:false,enabled:false,pid:4120,starts:[],failed:false,
    clock:0,wait:0,pending:'',more:0,crashes:0,events:[],...saved}
  const age=()=>s.starts.filter(t=>s.clock-t<10)
  const log=line=>{s.events.push(line);s.events=s.events.slice(-12);return line}
  const load=()=>s.enabled?'enabled':'disabled'
  const active=()=>s.failed?'failed':s.up?'active':'inactive'
  const checks={enabled:'автозапуск',active:'работу службы',pid:'PID на странице'}
  const remaining=()=>Object.keys(checks).filter(key=>s.checked?.[key]!==s.pid)
  function observe(out,...keys){
    if(s.step!==10||!s.up||!s.enabled)return ok(out)
    // В зачёт идут только наблюдения за процессом после одной и той же загрузки.
    s.checked??={}
    for(const key of keys)s.checked[key]=s.pid
    if(!remaining().length)s.step++
    return ok(out)
  }
  function task(){
    const t=(key,title,text,hint,cmd)=>({key,step:s.step,title,text,hint,cmd})
    if(s.pending)return {key:'wait',step:s.step,title:s.pending==='boot'?'Сервер загружается':s.pending==='fail'?'Новый процесс запущен':'Процесс остановлен',
      text:s.pending==='boot'?'Проверяем, запустится ли служба без терминала.':s.pending==='fail'?'Серия сбоев продолжается. Следи за PID.':'До следующей попытки одна учебная секунда.',delay:s.pending==='fail'?450:1000}
    switch(s.step){
      case 0:return {...t(s.lang,'Запусти приложение магазина','Амина ждёт страницу заказов. В тренажёре запусти приложение из папки `/srv/app`. Можно сменить язык.',
        'Запускай из текущей папки. Нужные файлы покажет `ls`.',langs[s.lang][1]),show:true,fix:'Проверь расширение файла. В Go перед именем нужны точка и косая черта.',
        selected:s.lang,options:Object.entries(langs).map(([id,[label]])=>[id,label])}
      case 1:return {...t('lid','Что будет без терминала?','Приложение заняло терминал и зависит от этого сеанса. В тренажёре разорви связь с сервером и проверь страницу Амины.',
        'В этой сессии приложение получит сигнал при разрыве связи.','1'),prompt:'Действие',options:[['1','1. Закрыть ноутбук']]}
      case 2:return {...t('policy','Кто поднимет процесс?','Сеанс оборвался, заказы пропали. Теперь процессом будет управлять systemd. Выбери значение Restart для запуска после сбоя и после обычного выхода.',
        '`no` отключает повторы. `on-success` сработает только при успешном завершении.','always'),prompt:'Restart',options:['no','on-success','always'].map(v=>[v,v])}
      case 3:{
        if(s.up)return t('enable','Сейчас работает. А после перезагрузки?','Процесс есть, но автоматический запуск выключен. Включи его.',
          'Действие `enable` привязывает службу к цели из раздела Install.','sudo systemctl enable app')
        if(s.enabled)return t('start','Служба включена, процесс стоит','При загрузке приложение запустится. Запусти его и сейчас.',
          '`start` запускает службу один раз.','sudo systemctl start app')
        return {...t('install','Передай приложение системе','Включи автозапуск службы app при загрузке сервера (`enable`) и запусти её сразу (`--now`). Управляет службами `systemctl`, права администратора даёт `sudo`.',
          'В файле `WorkingDirectory` задаёт папку, `ExecStart` — команду. Автозапуск при обычной загрузке описан в `[Install]`.','sudo systemctl enable --now app'),show:true,fix:'Нужны два дефиса перед now. Имя учебной службы — app.'}
      }
      case 4:return {...t('crash','Останови один процесс','Сейчас номер процесса (PID) — '+s.pid+'. В тренажёре отправь сигнал KILL службе app. Сравни PID после перезапуска.',
        '`-s KILL` выбирает сигнал немедленного завершения. Обычная остановка через `stop` не считается падением.',kill),show:true,fix:'Команда начинается с sudo. В конце укажи ровно одну службу app.'}
      case 5:{
        const n=5-age().length
        return {...t('series','Проверь серию сбоев','Номер изменился. У этой службы лимит — пять запусков за десять секунд. Ускорь проверку до пятого запуска. Время на чтение не считается.',
          'Счётчик включает первый запуск. За каждый повтор система ждёт секунду.',String(n)),prompt:'Число сбоев',options:[[String(n),'Смоделировать ещё '+n+(n===1?' сбой':' сбоя')]]}
      }
      case 6:return {...t('forecast','Пятый сбой. Встанет снова?','Уже было пять запусков за десять учебных секунд. Сделай прогноз перед следующим сбоем.',
        'Ограничение считает запуски. Первый запуск был ещё до первого сбоя.','нет'),prompt:'Прогноз',options:[['да','Да, запустится'],['нет','Нет, достигнут лимит']]}
      case 7:return t('reset','Лимит исчерпан','Шестой запуск заблокирован. В журнале и статусе службы видно `start-limit-hit`. Причину тестовых падений мы убрали. Сбрось счётчик службы.',
        'Действие `reset-failed` снимает состояние ошибки и сбрасывает лимит. Потребуются права администратора.','sudo systemctl reset-failed app')
      case 8:return {...t('restore','Теперь верни страницу сам','Автозагрузка включена, но сейчас покупатель ждёт. Запусти службу приложения.',
        'Используй `systemctl` с действием `start` и именем службы.','sudo systemctl start app'),fresh:true}
      case 9:return {...t('boot','Сработает ли автозагрузка?','Страница открылась. Перезагрузи только учебный сервер. Посмотри, сохранится ли адрес при смене PID.',
        'Выбери действие на экране. Другие устройства оно не затронет.','1'),prompt:'Действие',options:[['1','1. Перезагрузить учебный сервер']]}
      case 10:return {...t('verify','Проверь запуск без тебя','Проверь службу app после загрузки. Осталось сверить '+remaining().map(key=>checks[key]).join(', ')+'.',
        'У `systemctl` действие `status` покажет всё сразу. Можно проверить по отдельности через `is-enabled`, `is-active` и список процессов `ps aux`.','systemctl status app'),fresh:true}
      default:return null
    }
  }

  function start(){
    s.starts=age()
    if(s.starts.length>=5){
      s.up=false;s.failed=true;s.step=7
      return log(limit)
    }
    s.starts.push(s.clock);s.up=true;s.pid++
    return log('app.service: Started DAYMAYR. PID '+s.pid)
  }
  function crash(){
    s.pending='restart';s.up=false;s.crashes++
    return ok(log('app.service: Main process exited, code=killed, status=9/KILL'))
  }
  function tick(){
    const event=s.pending
    s.pending=''
    if(event==='fail')return crash()
    if(event==='boot'){
      s.starts=[];s.step=s.enabled?10:3
      return ok(s.enabled?start():'Служба не включена при загрузке.')
    }
    s.clock++;s.wait++
    const out=start()
    if(s.failed)return ok(out,'Система остановила повторы. Мы завершили серию тестовых сбоев.')
    if(s.more){s.more--;s.pending='fail'}
    s.step=age().length===5?6:5
    return ok(out)
  }
  function run(line){
    const sudo=/^sudo\s+/.test(line),x=line.replace(/^sudo\s+/,'').replace(/\s+/g,' ')
    const a=line.replace(/\s+/g,' ').toLowerCase()
    if(s.step===1){
      if(!['1','закрыть ноутбук'].includes(a))return miss('Сейчас терминал занят процессом. Выбери закрытие ноутбука.')
      s.up=false;s.step=2
      return ok('Connection to server closed.','Новое подключение. На порту 3000 больше никто не отвечает.')
    }
    if(s.step===2){
      if(a!=='always')return miss(a==='no'?'Повторов не будет.':a==='on-success'?'После ошибки эта политика не сработает.':'Выбери одно из предложенных значений Restart.')
      s.step=3
      return ok('/etc/systemd/system/app.service','Файл сохранён. systemd перечитал настройки. RestartSec=1 даёт секунду между попытками.')
    }
    if(s.step===5){
      if(line!==String(5-age().length))return miss('Нужно довести число запусков до пяти. Считай от числа запусков на экране.')
      s.more=5-age().length-1
      return crash()
    }
    if(s.step===6){
      if(!['нет','no','2'].includes(a))return miss('Следующая попытка станет шестой. Сравни её с пределом запусков.')
      return crash()
    }
    if(s.step===9){
      if(!['1','перезагрузка'].includes(a))return miss('Выбери перезагрузку только внутри тренажёра.')
      s.beforeBoot=s.pid;s.pending='boot';s.up=false
      return ok('Сервер перезагружается…')
    }
    if(!s.step&&Object.hasOwn(langs,line)){s.lang=line;return {...ok(),at:'Язык',cmd:langs[line][0],shell:false}}
    const program=Object.keys(langs).find(k=>langs[k][1]===x||k==='python'&&x==='python app.py')
    if(program){
      if(s.up)return miss('Адрес уже занят.','EADDRINUSE: port 3000')
      if(s.step)return miss('Так процесс опять будет зависеть от терминала. Теперь нужен запуск через systemd.')
      if(program!==s.lang)return miss('В папке файлы для '+langs[s.lang][0]+'. Проверь их через ls или выбери '+langs[program][0]+' над терминалом.')
      if(sudo)return miss('Приложению на порту 3000 не нужны права администратора. Запусти его без sudo.')
      s.step=1;s.up=true
      return ok('DAYMAYR · listening on :3000')
    }
    if(x==='pwd')return ok('/srv/app')
    if(x==='ls')return ok(langs[s.lang][3])
    if(x==='ps')return ownProcesses()
    if(x==='ps aux')return observe(s.up?`USER   PID COMMAND\napp   ${s.pid} ${langs[s.lang][1]}`:'Процесса нет.','pid')
    if(/^curl (?:(?:-[sSiI]+|--head|--include|--silent|--show-error) )*(?:http:\/\/)?(?:localhost|127\.0\.0\.1|app\.dev):3000\/?$/.test(x)){
      if(!s.up)return connectionFailure(x.split(' ').slice(1,-1))
      const header='HTTP/1.1 200 OK'
      if(/ --head | -[sSiI]*I/.test(x))return ok(header)
      const body='DAYMAYR · Заказы · '+langs[s.lang][0]+'\nPID '+s.pid
      return observe((/ --include | -[sSiI]*i/.test(x)?header+'\n\n':'')+body,'pid')
    }
    if(/^journalctl -u app(?:\.service)?(?: --no-pager)?$/.test(x))return ok(s.events.join('\n')||'-- No entries --')
    if(x==='cat /etc/systemd/system/app.service'&&s.step>=3)return ok(unit(s.lang,'always'))
    const ctl=x.replace(/ --no-pager(?= |$)/g,'').replace(/^systemctl enable (app(?:\.service)?) --now$/,'systemctl enable --now $1')
    const m=ctl.match(/^systemctl (enable --now|--now enable|enable|start|restart|stop|status|reset-failed|is-enabled|is-active) app(?:\.service)?$/)
    const target=x.match(/^kill -(?:9|KILL|SIGKILL) (\d+)$/)
    const signal=/^systemctl kill (?:-s |--signal=|--signal )(?:9|KILL|SIGKILL) app(?:\.service)?$/.test(ctl)
    if(/^(?:pkill|killall)\b/.test(x))return miss('По имени можно задеть чужие процессы. Ограничь сигнал службой app.')
    if(!m&&!target&&!signal)return unknown(x,['systemctl','kill','journalctl','node','python3','./app','curl'])
    if(!s.step)return miss('Сначала запусти приложение из терминала.')
    const action=m?.[1]
    if(action==='is-active')return observe(active(),'active')
    if(action==='is-enabled')return observe(load(),'enabled')
    if(action==='status'){
      const out=`● app.service - DAYMAYR\n   Loaded: loaded (/etc/systemd/system/app.service; ${load()})\n   Active: ${active()}`+
        (s.failed?' (Result: start-limit-hit)':s.up?' (running)\n Main PID: '+s.pid:' (dead)')
      return observe(out,...Object.keys(checks))
    }
    if(!sudo)return miss('Для управления службой нужны права администратора. Добавь sudo.','Access denied')
    if(target||signal){
      if(s.step!==4||!s.up)return miss('Для опыта нужна работающая служба с включённой автозагрузкой.')
      if(target&&Number(target[1])!==s.pid)return miss('Сверь PID на странице. Этот номер не принадлежит приложению.')
      return crash()
    }
    if(action==='reset-failed'){
      if(!s.failed)return miss('Сейчас нет ошибки, которую нужно сбросить.')
      s.failed=false;s.starts=[];s.step=8
      return ok('','Счётчик обнулён. Само приложение пока не запущено.')
    }
    if(s.failed)return miss('Сначала сбрось ошибку службы.',limit)
    if(action==='stop'){
      s.up=false
      s.step=s.step>=8?8:3
      return ok('','Штатная остановка. Автозагрузка не меняется. systemd ждёт явного запуска.')
    }
    const enable=action.includes('enable')
    if(enable)s.enabled=true
    const launch=action==='restart'||(action!=='enable'&&!s.up)
    let out=''
    if(launch){
      // Обычные действия разделены паузой. Быстрые запуски моделируем только в серии.
      s.clock+=10;out=start()
      if(s.step===10){
        s.step=9
        return ok(out,'Это уже ручной запуск. Повтори учебную перезагрузку и проверь процесс до перезапуска службы.')
      }
    }
    if(s.step===3&&s.up&&s.enabled)s.step=4
    else if(s.step===8&&s.up&&s.enabled)s.step=9
    return ok(out,enable?'Автозагрузка включена.':'')
  }

  function paint(el){
    const showUnit=s.step===2||s.step===3&&!s.up
    const page=s.up?`<div class="store"><strong>DAYMAYR</strong><p>Заказы · ${langs[s.lang][0]}</p><p>PID <b>${s.pid}</b> · ${s.step===1?'из терминала':'systemd'}</p></div>`:
      deadPage(s.failed?'Лимит запусков':s.pending==='boot'?'Сервер загружается':'Нет соединения','На порту 3000 никто не слушает.')
    const config=unit(s.lang,s.step===2?'?':'always')
    const excerpt=s.step===2?config.slice(config.indexOf('[Service]'),config.indexOf('[Install]')).trim():
      config.slice(config.indexOf('WorkingDirectory='))
    el.innerHTML=(showUnit?frame('app.service · фрагмент',s.step===2?'Выбери Restart':load(),'<pre>'+esc(excerpt)+'</pre>'):
      frame('app.dev:3000',s.failed?'start-limit-hit':s.up?'200 OK':'Нет ответа',page,!s.up))+
      `<p class="caption" role="status">${s.step>=3?`Автозагрузка ${s.enabled?'включена':'выключена'} · Запуски за 10 с — ${age().length} из 5`:s.step===1?'Приложение связано с сеансом терминала':'Учебный сервер · /srv/app'}</p>`
  }
  function finish(){
    return `<div><h2>Приложение вернулось после загрузки</h2><pre>Loaded: loaded (${load()})
Active: ${active()} (running)
Main PID: ${s.pid}</pre>
      <p>${s.beforeBoot?'До перезагрузки был PID '+esc(s.beforeBoot)+'. ':''}Сейчас на странице заказов PID ${s.pid}, как в статусе службы.</p>
      <p>После каждого сбоя systemd ждал по одной учебной секунде. Пять запусков исчерпали лимит. Шестой запуск система заблокировала.</p>
      <p><code>enabled</code> означает запуск при загрузке, <code>active</code> — работу сейчас.</p>
      <p class="acts"><a class="go" href="#/dev?from=sluzhba">Я пишу код · 18 уроков</a><a class="quiet" href="#/dev">Своё приложение · 3 урока</a></p></div>
      <div><h3>Служба DAYMAYR</h3><p>В примере есть пользователь app, приложение и права на папку /srv/app. На своём сервере сначала проверь эти условия и путь к программе.</p><pre>${esc(unit(s.lang,'always'))}</pre></div>`
  }
  return {state:s,title:'Приложение, которое встаёт само',done:'Автозагрузка проверена',count:11,task,run,tick,paint,finish,prompt:()=>'dev@server:/srv/app'}
}
export function third(root){
  play(root,'sluzhba',serviceTask)
  // Каталог монтируется после перехода из теневой области, иногда с подгрузкой курса.
  root.addEventListener?.('click',event=>{
    if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button||
      !event.target.closest('a[href="#/dev"]'))return
    let frames=0
    function findSection(){
      if(location.hash!=='#/dev')return
      const title=document.querySelector('#root .dv-own h2')
      if(!title){if(++frames<120)requestAnimationFrame(findSection);return}
      // На телефоне раздел выше окна. Позиционируем его заголовок под шапкой.
      const bar=document.querySelector('#root .tr-head')?.offsetHeight||0
      title.tabIndex=-1
      title.focus({preventScroll:true})
      window.scrollTo({top:window.scrollY+title.getBoundingClientRect().top-bar-16,behavior:'instant'})
    }
    window.addEventListener('hashchange',()=>requestAnimationFrame(()=>requestAnimationFrame(findSection)),{once:true})
  })
}
