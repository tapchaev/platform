// Deterministic teaching model. No commands are passed to an OS.
function createLinuxStand(){
  const root='/home/student/sites/catalog'
  const tickets=[
    ['Пропала обложка коллекции','«Саид, я положила обложку осенней коллекции в images. На главной вместо пиджака пустое место. Посмотришь?»','Амина, управляющая','name'],
    ['Товар виден только фотографу','«У меня фото рубашки открывается, а на сайте покупателям пишет „Доступ запрещён“. Можешь глянуть?»','Тимур, фотограф','access'],
    ['Витрина не отвечает','«Остановили витрину перед обновлением цен. Работы закончили, но покупатели по-прежнему не могут открыть каталог. Глянем вместе?»','Халим, администратор','service'],
    ['Загрузка коллекции прервалась','«Саид, загрузка осенней коллекции остановилась на половине. В каталоге всё ещё прошлый сезон. Что могло случиться?»','Лейла, стилист','space'],
    ['Опубликован прошлый сезон','«Проверила дважды. Экспорт прошёл, файлы свежие. Открываю ссылку из письма, а там прошлый сезон. Как так?»','Амина, управляющая','root'],
    ['Ночь перед стартом продаж','«Саид, после обслуживания сайт не открывается. Утром стартуют продажи осенней коллекции. Выручишь?»','Амина, управляющая','mixed']
  ]
  const names={client:'Сайт',files:'Файлы',access:'Доступ',service:'Служба',disk:'Диск'}
  const devices={client:['client','hostname','who'],files:['pwd','list','images','manifest','version'],access:['rights','group','read'],service:['status','log','config'],disk:['usage','size','exportLog']}
  const tools={
    client:['Открыть сайт','curl https://daymayr.test/','Запрос посетителя. HTTP 200 означает, что есть ответ. Проверь, какая коллекция открылась.'],
    hostname:['Сервер','hostname','Имя компьютера, на котором ты работаешь.'],
    who:['Пользователь','whoami','Имя текущего пользователя. Служба сайта работает от другой учётной записи.'],
    pwd:['Текущий путь','pwd','Полный путь к рабочей папке. Точка в пути обозначает текущую папку.'],
    list:['Список файлов','ls','Показывает имена в рабочей папке. Сравни их посимвольно.'],
    images:['Фото','ls images','Здесь лежат фотографии товаров. В этой системе регистр букв важен.'],
    manifest:['Данные витрины','cat gallery.txt','Здесь записано имя фотографии, которую сайт пытается загрузить. cat выводит содержимое текстового файла.'],
    version:['Версия','cat release.txt','Метка выпуска в рабочей папке. Помогает отличить текущую версию от архива.'],
    rights:['Права файла','ls -l images/','После типа файла идут тройки прав владельца, группы и остальных. r — чтение, w — запись, x — исполнение, дефис — права нет.'],
    group:['Группы службы','id gallery','Сайт работает от пользователя gallery. Для чтения важны его группы и группа файла.'],
    read:['Чтение службой','gallery-check read','Проверка стенда. Может ли пользователь gallery прочитать файл, указанный в gallery.txt?'],
    status:['Состояние','systemctl status gallery','Служба — фоновая программа. active (running) означает, что процесс запущен. inactive (dead) — остановлен.'],
    log:['События','journalctl -u gallery -n 3','Последние события службы. Смотри, для какого пути возникла ошибка и что произошло перед ней.'],
    config:['Настройки','cat /etc/gallery.conf','ROOT задаёт каталог публикации. Из него служба читает фотографии товаров. USER показывает, от чьего имени она работает.'],
    usage:['Свободное место','df -h .','Сколько места осталось на разделе. Avail — доступный объём, Use% — занятая доля.'],
    size:['Размер папок','du -sh images cache','Сравнение суммарных размеров. В cache находятся временные копии превью, оригиналы хранятся отдельно.'],
    exportLog:['Журнал экспорта','tail export.log','Последние строки отчёта о загрузке снимков. Проверь, завершилась ли публикация.']
  }
  const faults={
    name:{name:'Имя снимка отличается от ожидаемого',field:'Действие с файлом в images',
      values:['Переименовать в cover.png','Переименовать в cover.jpg','Оставить исходное имя'],correct:'Переименовать в cover.jpg',
      pairs:[['images','manifest'],['images','log'],['rights','manifest'],['list','manifest'],['rights','log'],['images','read'],['list','log'],['images','client'],['list','client'],['rights','client'],['list','read'],['rights','read']],
      reason:'Имена Cover.jpg и cover.jpg различаются регистром первой буквы. Файл теперь называется так же, как в gallery.txt.',cmd:'mv images/Cover.jpg images/cover.jpg'},
    access:{name:'У группы сайта нет права чтения',field:'Изменение прав обложки',
      values:['Дать группе право записи','Дать группе право чтения','Добавить чтение владельцу'],correct:'Дать группе право чтения',
      pairs:[['rights','group'],['rights','read'],['rights','log'],['rights','client']],
      reason:'student владеет файлом, а сайт читает его через группу gallery. Группе добавили только чтение.',cmd:'chmod g+r images/cover.jpg'},
    service:{name:'Служба витрины остановлена',field:'Действие с gallery',
      values:['Включить только автозапуск','Запустить службу','Остановить службу'],correct:'Запустить службу',
      pairs:[['status','client'],['status','log'],['client','log']],
      reason:'Процесс gallery был остановлен. Запуск возвращает его в работу сейчас. Настройка автозапуска сама по себе этого не делает.',cmd:'systemctl start gallery'},
    space:{name:'Экспорт прервался из-за заполненного диска',field:'Как завершить публикацию',
      values:['Повторить экспорт без изменений','Очистить кеш превью и повторить экспорт','Сжать текстовый отчёт'],correct:'Очистить кеш превью и повторить экспорт',
      pairs:[['usage','exportLog'],['usage','size'],['size','exportLog']],
      reason:'Новой коллекции требовалось 800 МБ. Удалили только временные превью, повторили экспорт и проверили публикацию. Оригиналы сохранились.',cmd:'Стенд · очистка временных превью и повтор экспорта'},
    root:{name:'Служба публикует другой каталог',field:'Каталог ROOT после перезагрузки настроек',
      values:['/srv/archive',root,root+'/images'],correct:root,
      pairs:[['config','pwd'],['config','version'],['config','exportLog'],['log','version'],['log','pwd'],['config','client']],
      reason:'Служба читала старый архив. Каталог публикации теперь совпадает с папкой проекта, в которой лежат gallery.txt и свежий выпуск.',cmd:'Стенд · ROOT='+root+' и перечитывание настроек'}
  }
  function fresh(i,previous){
    const choices=['name','access','root'].filter(id=>!previous?.issues.includes(id))
    const issues=i===5?['service',choices[Math.floor(Math.random()*choices.length)]]:[tickets[i][3]]
    return {issues,fixes:[],observed:{},history:[],attempts:0,tests:0,done:false,view:null,cwd:root}
  }
  const broken=(s,id)=>s.issues.includes(id)&&!s.fixes.some(f=>f.id===id)
  function state(s){
    const name=broken(s,'name')?'Cover.jpg':'cover.jpg'
    const dir=broken(s,'root')?'/srv/archive':root
    const denied=broken(s,'access'),stopped=broken(s,'service'),full=broken(s,'space')
    const mode=stopped?'offline':name!=='cover.jpg'?'missing':denied?'denied':full||dir!==root?'v1':'v2'
    return {name,dir,denied,stopped,full,mode}
  }
  const views={
    offline:['Сайт недоступен','СОЕДИНЕНИЕ ОТКЛОНЕНО','Connection refused · нет ответа'],
    missing:['Снимок не найден','HTTP 404','HTTP 404 · /images/cover.jpg · Not Found'],
    denied:['Доступ запрещён','HTTP 403','HTTP 403 · /images/cover.jpg · Forbidden'],
    v1:['Монохром','DAYMAYR / V1','HTTP 200 · v1 · Монохром'],
    v2:['Осенняя коллекция','DAYMAYR / V2','HTTP 200 · v2 · Осенняя коллекция']
  }
  function append(s,event){
    s.history.push(event)
    if(s.history.length>80)s.history.shift()
  }
  function check(s,id,typed){
    const {name,dir,denied,stopped,full,mode}=state(s)
    const folder=s.cwd===root
    const text={
      client:views[mode][2],hostname:'photo-server',who:'student',pwd:s.cwd,
      list:(typed==='ls -a'?'.  ..  ':'')+(folder?'cache/   export.log   gallery.txt   images/   release.txt':name),
      images:name,manifest:'images/cover.jpg',version:full?'v1 · Монохром':'v2 · Осенняя коллекция',
      rights:(denied?'-rw-------':'-rw-r-----')+' 1 student gallery 425120 Jul 1 08:15 '+name,
      group:'uid=1100(gallery) gid=1100(gallery) groups=1100(gallery)',
      read:'gallery → images/cover.jpg · '+(denied?'Permission denied':name!=='cover.jpg'?'No such file or directory':'OK'),
      status:'gallery.service · Active: '+(stopped?'inactive (dead)':'active (running)'),
      config:'USER=gallery\nROOT='+dir,
      log:stopped?'Stopping gallery.service\nStopped gallery.service':'Started gallery.service · ROOT='+dir+'\n'+(mode==='missing'?'images/cover.jpg · No such file or directory':denied?'images/cover.jpg · Permission denied':'Published '+mode),
      usage:'Size   Used   Avail   Use%   Mounted on\n'+(full?'20G    20G    0       100%   /home':'20G    15G    5G       75%   /home'),
      size:(full?'2.2G  images\n5.8G  cache':'3.0G  images\n0  cache'),
      exportLog:full?'Export v2 · 800 MB · No space left on device':'Export v2 · OK → '+root
    }[id]
    const event={id,text,cmd:typed||command(s,id),cwd:s.cwd}
    s.observed[id]=event
    s.tests++
    append(s,event)
    if(id==='client'){
      s.view={id,mode}
      s.done=mode==='v2'&&s.issues.every(x=>!broken(s,x))
    }
  }
  function command(s,id){
    const raw=tools[id][1]
    if(s.cwd===root)return raw
    return ({images:'ls .',manifest:'cat ../gallery.txt',version:'cat ../release.txt',rights:'ls -l .',size:'du -sh . ../cache',exportLog:'tail ../export.log'})[id]||raw
  }
  function resolve(s,typed){
    // The lessons teach these commands with sudo and curl -I. They fit here too.
    const cmd=typed.replace(/^sudo (?=systemctl |journalctl |ls |cat |tail |du |df )/,'').replace(/^curl -(?:I|i|s|v) /,'curl ')
    if(/^(?:sudo )?(?:systemctl (?:status|is-active|start|restart|reload) nginx|nginx -t|journalctl -u nginx)(?:\.service)?(?: .*)?$/.test(typed))
      return {error:'Ход мысли верный. Только на этом сервере витрину показывает не nginx, а служба gallery. Повтори команду с её именем, например systemctl status gallery.'}
    const folder=s.cwd===root
    if(cmd==='cd ..'||cmd==='cd '+root||cmd==='cd ~/sites/catalog'||cmd==='cd images'||cmd==='cd '+root+'/images'||cmd==='cd .'){
      if((!folder&&cmd==='cd images')||(folder&&cmd==='cd ..'))return {error:'За пределами папок стенда. Доступны catalog и её каталог images.'}
      if(cmd!=='cd .')s.cwd=cmd.endsWith('images')?root+'/images':root
      append(s,{cmd,text:'Рабочая папка · '+s.cwd})
      return {moved:true}
    }
    const match=Object.keys(tools).find(id=>command(s,id)===cmd)
    if(match)return {id:match}
    const aliases={'uname -n':'hostname','id -un':'who','pwd -P':'pwd','pwd -L':'pwd','ls -a':'list','ls ./':'list',
      'curl https://daymayr.test':'client','curl daymayr.test':'client','systemctl status gallery.service':'status','systemctl is-active gallery':'status',
      'journalctl -u gallery':'log','df -h':'usage',['ls -l '+root+'/images']:'rights',['ls '+root+'/images']:'images'}
    if(folder)Object.assign(aliases,{'ls images/':'images','ls ./images':'images','ls -l images':'rights','ls -la images':'rights','ls -l images/cover.jpg':'rights'})
    else Object.assign(aliases,{'ls -l':'rights','ls -la':'rights'})
    if(cmd==='ls -l images/cover.jpg'&&broken(s,'name'))return {error:'images/cover.jpg · No such file or directory'}
    return Object.hasOwn(aliases,cmd)?{id:aliases[cmd]}:{error:'В этой симуляции доступны команды из справочника. Для изменения настроек выбери «Предложить решение».'}
  }
  function repair(s,id,value,picks){
    const item=faults[id]
    if(!item||!value||picks.length!==2||new Set(picks).size!==2||!picks.every(k=>s.observed[k]))return 'Выбери причину, изменение и две разные проверки.'
    s.attempts++
    const badPath=(picks.includes('list')&&s.observed.list.cwd===root)||(picks.includes('pwd')&&s.observed.pwd.cwd!==root)
    const unrelated=id!=='service'&&broken(s,'service')&&picks.some(k=>k==='log'||k==='client')
    if(!broken(s,id)||badPath||unrelated||!item.pairs.some(pair=>pair.every(k=>picks.includes(k)))){
      if(unrelated)return 'Пока служба остановлена, её ответ и журнал не показывают, что происходит с файлами. Выбери независимые проверки.'
      if(badPath)return 'Посмотри, в какой папке выполнена проверка. Нужен вывод именно о том объекте, который ты предлагаешь изменить.'
      return 'Наблюдения не подтверждают выбранную причину. Что должно происходить и что видно на сервере? Сравни эти данные. Стенд не изменён.'
    }
    if(value!==item.correct)return 'Причина подтверждена. Но выбранное действие не устранит её. Проверь, что изменит эта операция.'
    s.fixes.push({id,value,proof:picks.map(k=>s.observed[k])})
    s.observed={}
    append(s,{cmd:item.cmd,text:'Изменение применено · '+value})
    return ''
  }
  // Ticket 1 shares exactly the same evidence and repair checks as the form.
  function coverPair(s){
    return faults.name.pairs.find(pair=>pair.every(key=>s.observed[key])&&
      (!pair.includes('list')||s.observed.list.cwd===root+'/images'))
  }
  function renameCover(s,cmd){
    if(s.issues.length!==1||!broken(s,'name'))return 'Сейчас переименование не требуется.'
    const expected=s.cwd===root?faults.name.cmd:'mv Cover.jpg cover.jpg'
    if(cmd!==expected)return 'Сверь текущую папку, путь к файлу и новое имя. Сервер не изменён.'
    const pair=coverPair(s)
    if(!pair)return 'Сначала нужны две проверки. Выясни, что ищет сайт и что есть на сервере.'
    const error=repair(s,'name',faults.name.correct,pair)
    if(!error)s.history.at(-1).cmd=cmd
    return error
  }
  const tips={
    name:['Какой файл пытается открыть сайт? Совпадает ли имя до последнего символа?','Открой «Файлы». Сравни «Данные витрины» и «Фото». В Linux заглавные и строчные буквы в именах различаются.'],
    access:['Кто именно должен прочитать снимок? У автора и у сайта могут быть разные права.','В «Доступе» сопоставь «Права файла» и «Группы службы». Вторая тройка символов относится к группе. Есть ли в ней r?'],
    service:['Если нет даже ответа сайта, какая программа должна его отправить?','Сопоставь «Открыть сайт» и «Служба → Состояние». Справочник объясняет, чем active отличается от inactive.'],
    space:['Успела ли завершиться публикация? Какие ресурсы нужны для новой коллекции?','Открой «Диск». Сравни число в Avail с объёмом из «Журнала экспорта». Проверь, какие папки заняли место.'],
    root:['Ты видишь свежий выпуск на сервере. Обязательно ли сайт читает именно эту папку?','Сравни ROOT в «Служба → Настройки» с путём проекта в «Файлы → Текущий путь». Проверь метку выпуска.']
  }
  function hints(s){
    const issue=s.issues.find(id=>broken(s,id))
    return tips[issue]||['Как узнать, решена ли проблема клиента?','Выбери «Сайт → Открыть сайт». Проверь код ответа и версию каталога.']
  }
  return {tickets,tools,devices,names,faults,fresh,check,repair,hints,views,resolve,command,root,coverPair,renameCover}
}
