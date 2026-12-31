// Local simulation only. All observations and grading share the same state.
function createStudioStand() {
  const oldIP='192.0.2.10', newIP='192.0.2.20'
  const tickets=[
    ['Старая витрина после переезда','«Саид, мы перенесли каталог на новый сервер. По старой ссылке до сих пор чёрно-белая витрина прошлого сезона. Глянешь?»','Амина, управляющая','dns'],
    ['Сайт перестал открываться','«Саид, ночью закончили работы, и теперь браузер сразу отклоняет подключение. Покупатели уже спрашивают про размеры. Выручишь?»','Халим, администратор','port'],
    ['На ноутбуке старые цены','«Сижу рядом с ребятами. У всех в каталоге новая коллекция, а у меня на ноутбуке ещё летние цены. Как так?»','Лейла, стилист','hosts'],
    ['Ошибка 502 вместо каталога','«Обновили сайт. Открываю раздел с пиджаками, а там ошибка 502. Поможешь вернуть каталог?»','Тимур, фотограф','proxy'],
    ['Браузер прерывает загрузку','«Саид, со вчерашнего дня браузер ругается на защищённое соединение. Посмотришь, что случилось?»','Амина, управляющая','cert'],
    ['Сбой перед распродажей','«Через час начнётся распродажа. Перехожу по ссылке из рассылки, а там прошлая коллекция. Саид, проверь, пожалуйста, весь сайт».','Амина, управляющая','mixed']
  ]
  // Pairs are unordered. A check can support a claim only if its result actually exhibits it.
  const faults={
    dns:{name:'DNS указывает на старый сервер',field:'Запись A · daymayr.test',
      values:[oldIP,newIP],correct:newIP,
      reason:'Запись A вела на '+oldIP+'. Теперь DNS отдаёт '+newIP+'.',
      pairs:[['dns','client'],['dns','new'],['dns','address'],['dns','old'],['dns','cache']]},
    hosts:{name:'Локальная запись переопределяет DNS',field:'Строка для daymayr.test в hosts',
      values:['Сохранить привязку','Удалить привязку'],correct:'Удалить привязку',
      reason:'Локальная привязка в hosts отправляла этот ноутбук на старый сервер. Система снова использует DNS.',
      pairs:[['hosts','dns'],['hosts','address'],['hosts','client']]},
    port:{name:'Веб-сервер слушает другой порт',field:'Порт HTTPS на новом сервере',
      values:['80','443','8443'],correct:'443',
      reason:'Nginx слушал 8443. Теперь он принимает обычные запросы HTTPS на порту 443.',
      pairs:[['ports','client'],['ports','new'],['ports','config'],['ports','socket'],['config','socket'],['config','client'],['config','new']]},
    proxy:{name:'Прокси отправляет запросы не на тот порт',field:'Порт приложения в proxy_pass',
      values:['8080','8081','8443'],correct:'8080',
      reason:'Прокси обращался на 8081, хотя приложение работало на 8080. Теперь порты совпадают.',
      pairs:[['config','app'],['config','ports'],['errors','app'],['errors','ports']]},
    cert:{name:'Истёк срок сертификата сайта',field:'Сертификат для daymayr.test',
      values:['Архивный · до 30 июня 2026','Новый · до 30 июня 2027'],correct:'Новый · до 30 июня 2027',
      reason:'Срок сертификата истёк 30 июня 2026 года. На сервер установлен действующий сертификат daymayr.test.',
      pairs:[['cert','client'],['cert','new'],['cert','date']]}
  }
  const direct=ip=>'curl --resolve daymayr.test:443:'+ip+' https://daymayr.test/'
  const tools={
    client:['Открыть сайт','curl https://daymayr.test/','Какую коллекцию видит посетитель по обычной ссылке HTTPS? Одних заголовков для проверки версии мало.'],
    address:['Адрес в системе','getent hosts daymayr.test','Какой адрес выбрала система с учётом локальных настроек?'],
    hosts:['Файл hosts','cat /etc/hosts','Локальные имена в этом стенде имеют приоритет перед DNS.'],
    cache:['Кеш DNS','cache','Сохранённый ответ DNS и остаток его времени жизни на ноутбуке.'],
    date:['Дата','date -u','Часы посетителя в учебной среде.'],
    dns:['Запись A','dig daymayr.test +noall +answer','Ответ DNS-сервера без локальных записей ноутбука.'],
    old:['Открыть напрямую',direct(oldIP),'Загружает сайт с выбранного IP, сохраняя имя daymayr.test.'],
    new:['Открыть напрямую',direct(newIP),'Однократная проверка в обход выбора адреса. Настройки не изменятся.'],
    socket:['Порт 443','nc -zv '+newIP+' 443','Проверка TCP-соединения с новым сервером с устройства посетителя.'],
    ports:['Порты','ss -lnt','Порты, которые слушают службы нового сервера.'],
    config:['Nginx','cat /etc/nginx/conf.d/daymayr.conf','listen задаёт порт сайта, proxy_pass — адрес приложения.'],
    app:['Приложение','curl http://127.0.0.1:8080/health','Проверяет приложение локально на новом сервере, минуя Nginx.'],
    errors:['Ошибки','tail /var/log/nginx/error.log','Последняя ошибка передачи запроса от Nginx приложению.'],
    cert:['Сертификат','openssl x509 -in daymayr.crt -noout -dates','Срок действия сертификата нового сервера в UTC.']
  }
  // The form and the model use the same exact command list. Only a site's root
  // URL may omit its slash. The fourth field records the expected response.
  for(const tool of Object.values(tools))tool.push(new Map([[tool[1],'normal']]))
  for(const id of ['client','old','new'])tools[id][3].set(tools[id][1].slice(0,-1),'normal')
  for(const suffix of ['','/']){
    tools.client[3].set('curl -I https://daymayr.test'+suffix,'headers')
    tools.client[3].set('curl daymayr.test'+suffix,'http')
    tools.client[3].set('curl http://daymayr.test'+suffix,'http')
  }
  for(const cmd of ['dig daymayr.test','dig daymayr.test A'])tools.dns[3].set(cmd,'normal')
  for(const cmd of ['dig +short daymayr.test','dig daymayr.test +short'])tools.dns[3].set(cmd,'short')
  tools.dns[3].set('nslookup daymayr.test','lookup')
  const devices={client:['client','address','hosts','cache','date'],dns:['dns'],old:['old'],new:['new','socket','ports','config','app','errors','cert']}
  function fresh(i,previous) {
    const kind=tickets[i][3]
    const variants=['dns','hosts'].flatMap(a=>['port','proxy','cert'].map(b=>[a,b]))
      .filter(pair=>pair.join()!==previous?.issues.join())
    const issues=kind==='mixed'?variants[Math.floor(Math.random()*variants.length)]:[kind]
    return {issues,fixes:[],observed:{},history:[],attempts:0,tests:0,cache:'',minutes:600,done:false,view:null}
  }
  function status(s){
    const broken=id=>s.issues.includes(id)&&!s.fixes.some(f=>f.id===id)
    const dns=broken('dns')?oldIP:newIP
    const address=broken('hosts')?oldIP:s.cache||dns
    return {dns,address,hosts:broken('hosts'),listen:broken('port')?8443:443,proxy:broken('proxy')?8081:8080,expired:broken('cert')}
  }
  function observation(s,id,typed=tools[id][1]){
    const format=tools[id][3].get(typed.trim().replace(/\s+/g,' '))
    if(!format)return
    const v=status(s)
    const ip=id==='old'?oldIP:id==='new'?newIP:v.address
    const event={id,text:'',path:'',tag:'',cmd:typed}
    if(['old','new','client'].includes(id)){
      if(format==='http')return {cmd:typed,text:ip+' → HTTP · порт 80. Для проверки коллекции открой сайт по HTTPS.'}
      const mode=ip===oldIP?'v1':v.listen!==443?'refused':v.expired?'tls':v.proxy!==8080?'bad':'v2'
      const [tag,result]={
        v1:['HTTPS · 200','HTTP 200 · v1 · Монохром'],
        v2:['HTTPS · 200','HTTP 200 · v2 · Осенняя коллекция'],
        refused:['TCP · RST','TCP 443 · Connection refused'],
        tls:['TLS','TLS · certificate has expired'],
        bad:['HTTP · 502','HTTP 502 · Bad Gateway']
      }[mode]
      if(format==='headers'){
        const statusLine=mode==='v1'||mode==='v2'?'HTTP 200':result
        return {cmd:typed,text:ip+' → '+statusLine+' · Запрошены только заголовки. Для проверки коллекции загрузи страницу по HTTPS без -I.'}
      }
      event.path=ip===oldIP?'old':'new'
      event.tag=tag
      event.text=ip+' → '+result
      event.mode=mode
    }else{
      const hour=Math.floor(s.minutes/60)%24
      const clock=String(hour).padStart(2,'0')+':'+String(s.minutes%60).padStart(2,'0')
      event.text={
        dns:format==='short'?v.dns:format==='lookup'?'Name: daymayr.test\nAddress: '+v.dns:'daymayr.test.  60  IN  A  '+v.dns,
        address:v.address+'  daymayr.test',
        hosts:'127.0.0.1 localhost'+(v.hosts?'   ·   '+oldIP+' daymayr.test':''),
        cache:s.cache?'daymayr.test → '+s.cache+' · TTL 60 с':'В кеше нет записи для daymayr.test',
        date:'01 июля 2026 · '+clock+' UTC',
        socket:newIP+':443 · '+(v.listen===443?'TCP connected':'Connection refused'),
        ports:'LISTEN 0.0.0.0:'+v.listen+'  ·  LISTEN 127.0.0.1:8080',
        config:'listen '+v.listen+' ssl;  proxy_pass http://127.0.0.1:'+v.proxy+';',
        app:'127.0.0.1:8080 → HTTP 200 · healthy · v2',
        errors:v.proxy!==8080?'connect() failed (111: Connection refused) · upstream 127.0.0.1:8081':'Ошибок подключения к приложению нет',
        cert:'daymayr.test · 01.04.2026 — 30.06.'+(v.expired?'2026':'2027')+' UTC'
      }[id]
      if(id==='date')event.minute=s.minutes
      if(id==='dns'){event.path='dns';event.tag='DNS · A'}
      if(id==='socket'){event.path='new';event.tag=v.listen===443?'TCP · OK':'TCP · RST'}
    }
    return event
  }
  function check(s,id,typed){
    const event=observation(s,id,typed)
    if(!event)return
    if((id==='client'||id==='address')&&!s.cache){
      const v=status(s)
      if(!v.hosts){
        s.cache=v.dns
        delete s.observed.cache
      }
    }
    if(event.mode){
      s.view={id,mode:event.mode}
      if(id==='client'&&event.mode==='v2'&&s.issues.every(x=>s.fixes.some(f=>f.id===x)))s.done=true
    }
    // Informational requests stay in the log without replacing the last page.
    if(event.id)s.observed[id]=event
    s.tests++
    append(s,event)
  }
  function append(s,event){
    s.history.push(event)
    if(s.history.length>80)s.history.shift()
  }
  function tick(s){
    s.minutes++
    s.cache=''
    delete s.observed.cache
    append(s,{cmd:'Часы стенда +60 с',text:'Время жизни сохранённых DNS-ответов истекло.'})
  }
  function repair(s,id,value,picks) {
    const item=faults[id]
    if(!item||!value||picks.length!==2||new Set(picks).size!==2||!picks.every(k=>s.observed[k]))return 'Нужны гипотеза, изменение и две разные проверки из текущего журнала.'
    s.attempts++
    const valid=s.issues.includes(id)&&!s.fixes.some(f=>f.id===id)
    const evidence=item.pairs.some(pair=>pair.every(k=>picks.includes(k)))
    // A cached visit still belongs to the archive after the DNS TTL expires.
    const unrelated=picks.includes('client')&&s.observed.client.path!=='new'&&!['hosts','dns'].includes(id)
    const noCache=picks.includes('cache')&&!s.cache
    if(!valid||!evidence||unrelated||noCache) {
      if(unrelated)return 'Посетитель попал на старый сервер. Этот ответ ничего не говорит о состоянии нового. Снова открой сайт с ноутбука и сверь адрес.'
      if(id==='hosts'&&!picks.includes('hosts'))
        return 'Старый адрес мог остаться в кеше. Выбери «Файл hosts» и сравни строку daymayr.test с записью A или адресом на ноутбуке.'
      if(id==='hosts'&&!valid)
        return 'В файле hosts нет привязки daymayr.test к старому серверу. Сравни «Кеш DNS» с записью A.'
      if(id==='proxy'&&!evidence)
        return picks.includes('config')||picks.includes('errors')
          ?'Оставь «Nginx» или «Ошибки». Второй проверкой выбери «Приложение» или «Порты», чтобы узнать рабочий порт приложения.'
          :'Сравни две проверки. «Nginx» или «Ошибки» покажут, куда прокси отправляет запрос. «Приложение» или «Порты» покажут, где его ждут.'
      if(picks.includes('client')&&picks.includes('new')&&['dns','hosts'].includes(id))
        return 'Разница между страницами показывает симптом. По этим двум ответам нельзя определить, кто выбрал адрес для ноутбука.'
      if(picks.includes('errors')&&picks.includes('config')&&id==='port')
        return 'Раздели два соединения. Порт сайта и порт, куда прокси передаёт запрос, относятся к разным участкам пути.'
      return 'Два выбранных наблюдения не подтверждают эту причину. Сравни, где выполнены проверки и что именно они показывают. Настройки не изменились.'
    }
    // Reproduce only the two selected readings without warming the DNS cache,
    // recording another visit or granting credit during a repair.
    for(const k of picks){
      const saved=s.observed[k]
      // The certificate is evaluated by date. A clock tick within the same
      // day does not invalidate the visitor's recorded time.
      const sameDay=k==='date'&&Number.isInteger(saved.minute)&&saved.minute<=s.minutes&&
        Math.floor(saved.minute/1440)===Math.floor(s.minutes/1440)
      const now=observation(sameDay?{...s,minutes:saved.minute}:s,k,saved.cmd)
      if(saved.id!==k||now?.id!==k||saved.path!==now.path||saved.text!==now.text)
        return 'Результат проверки «'+tools[k][0]+'» уже не совпадает с текущим состоянием. Повтори её перед правкой.'
    }
    if(value!==item.correct)return 'Причина подтверждена, но эта настройка не восстановит работу сайта. Сверь значение с результатами проверок.'
    s.fixes.push({id,value,proof:picks.map(k=>s.observed[k])})
    s.observed={}
    append(s,{cmd:'Изменение принято',text:item.field+' → '+value})
    return ''
  }
  function hints(s) {
    const v=status(s)
    if(s.cache && s.cache!==v.dns && !v.hosts) return [
      'Мог ли ноутбук запомнить прежний адрес, даже если на DNS-сервере запись уже изменилась?',
      'Сравни «Кеш DNS» у посетителя и «Запись A» на DNS-сервере. Если адреса различаются, переведи часы кнопкой «+60 с» и снова открой сайт с ноутбука.'
    ]
    if(v.address===oldIP) return v.hosts ? [
      'Всегда ли ноутбук получает адрес сайта от DNS-сервера? Что ещё может повлиять на выбор адреса на одном устройстве?',
      'Открой «Файл hosts» на ноутбуке и сравни строку daymayr.test с ответом «Запись A» на DNS-сервере. Какой адрес выберет ноутбук?'
    ] : [
      'Как узнать, на какой сервер попадает посетитель, когда вводит имя сайта?',
      'Сравни «Запись A» на DNS-сервере с адресом нового сервера. Открой его напрямую. Совпадает ли его адрес с тем, который выдаёт DNS?'
    ]
    if(v.listen!==443) return [
      'Соединение прерывается до загрузки страницы. Принимает ли сервер подключения там, куда обращается браузер?',
      'На новом сервере сравни результаты проверок «Порт 443» и «Порты». На каком порту веб-сервер ждёт подключений?'
    ]
    if(v.expired) return [
      'Что браузер проверяет при установке защищённого соединения? Какие данные при этом зависят от времени?',
      'Выбери «Дата» на ноутбуке и «Сертификат» на новом сервере. Попадает ли дата посетителя в период действия сертификата?'
    ]
    if(v.proxy!==8080) return [
      'Если веб-сервер уже ответил кодом 502, с каким следующим звеном у него могли возникнуть проблемы?',
      'На новом сервере сравни адрес proxy_pass в разделе «Nginx» с адресом в проверке «Приложение». Совпадают ли порты?'
    ]
    return [
      'Как убедиться, что посетитель видит новую коллекцию по обычной ссылке?',
      'Выбери на схеме «Посетитель» и нажми «Открыть сайт». Проверь, что по имени daymayr.test загружается версия v2.'
    ]
  }
  return {tickets,tools,devices,faults,fresh,check,tick,repair,hints}
}
