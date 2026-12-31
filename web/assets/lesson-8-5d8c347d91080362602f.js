export default function chapter13(){
  const show=(name,text,cmd,parts,pass,extra)=>({name,help:'show',text,cmd,parts,pass,...extra})
  const goal=(name,text,cmd,hint,pass,extra)=>({name,help:'goal',text,cmd,hint,pass,...extra})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const saw=tag=>(s,p)=>p===tag
  const stop=(error,out='')=>({error,out})
  const invalid=(field,error)=>({error,field})
  const admin=()=>stop('У student нет прямого доступа к этой операции. Сверь цель и укажи `sudo`.')
  const readFields=c=>c.split('|').map(v=>v.trim())
  const yes=v=>/^(да|yes|on|enabled|вкл|включено)$/i.test(v)
  const no=v=>/^(нет|no|off|disabled|выкл|отключено)$/i.test(v)
  // Запросы можно выполнять в любом порядке. В примере видна только очередная цель.
  function sequential(task,checks){
    const commands=task.cmd.split(' && ')
    return {...task,oneAtATime:true,example:s=>{
      const pending=checks.map((_,i)=>i).filter(i=>!checks[i][0](s))
      if(!pending.length)pending.push(checks.length-1)
      const [,text,parts]=checks[pending[0]]
      const selected=parts.map(i=>task.parts[i])
      return {text,cmd:pending.map(i=>commands[i]).join(' && '),parts:selected,hint:selected[0][1]}
    }}
  }
  const ast=action=>'sudo asterisk -rx "'+action+'"'
  const cli=cmd=>cmd.match(/^asterisk (?:-rx|-r -x) (["'])([^"']+)\1$/)?.[2]
  const timezone='Europe/Moscow'
  const moscow='sudo timedatectl set-timezone '+timezone
  const clockRead=(cmd,local)=>{
    const zone=local?timezone:'Etc/UTC'
    if(cmd==='timedatectl show -p Timezone --value'||cmd==='timedatectl show --value -p Timezone')return {proof:'clock',out:zone}
    if(cmd==='timedatectl'||cmd==='timedatectl status')return {proof:'clock',out:'               Local time: Tue 2026-12-29 '+(local?'11:30:00 MSK':'08:30:00 UTC')+'\n           Universal time: Tue 2026-12-29 08:30:00 UTC\n                Time zone: '+zone+(local?' (MSK, +0300)':' (UTC, +0000)')}
  }
  const lines=['101','102','103']
  const context='coffee-internal'
  const dial='Dial(PJSIP/$'+'{EXTEN},20)'
  const inbox='/var/spool/asterisk/voicemail/default/103/INBOX'
  const ready=s=>s.transport&&s.rtp&&s.nat&&s.endpoints&&s.routes
  const expectedContacts=s=>!!(s.contacts[101]&&s.contacts[102])
  const phoneFields=[['user','Логин SIP и имя авторизации'],['server','Сервер UDP с портом'],['port','Локальный порт клиента']]
  const callFields=[['from','С какого номера'],['to','Кому'],['answer','Ответить / Не отвечать / Отбой']]
  function secondPhone(s,base){
    if(!s.contacts[101]||base.cmd.startsWith('101|'))return
    const port=s.contacts[s.previousProfile]??(s.contacts[101]===5092?5091:5092)
    return {cmd:base.cmd.replace(/\|\d+$/,'|'+port)}
  }
  const phoneForm={form:phoneFields,set:{dialing:false},values:()=>['','127.0.0.1:5070',''],example:secondPhone}
  const switchPhone=number=>({
    form:phoneFields,set:{dialing:false,previousProfile:number},example:secondPhone,
    values:s=>[number,'127.0.0.1:5070',String(s.contacts[number]??'')]
  })
  const callForm={form:callFields,set:{dialing:true},example:s=>s.call&&{
    cmd:s.call.replace('→','|')+'|Отбой',
    text:'На линии ещё идёт разговор '+s.call+'. Сначала выбери «Отбой» в последнем поле. Затем повтори вызов по заданию.',
    hint:'Оставь номера текущего разговора и заверши его. Регистрации сохранятся.'
  }}
  const numberConfig=[['context','Контекст набора'],['numbers','Касса, кухня, менеджер · через запятую']]
  const contactsCommand=ast('pjsip show contacts')
  const channelsCommand=ast('core show channels')
  const voiceStatus='systemctl status asterisk'
  const contact=(n,port)=>n+'/sip:'+n+'@127.0.0.1:'+port
  const showCalls=s=>{
    if(!s.call)return '0 active channels\n0 active calls\n'+s.count+' calls processed'
    const [a,b]=s.call.split('→')
    return 'Channel                Location                 State   Application(Data)\nPJSIP/'+a+'-00000000     '+b+'@coffee-internal:1    Up      Dial(PJSIP/'+b+',20)\nPJSIP/'+b+'-00000001     (None)                   Up      AppDial((Outgoing Line))\n2 active channels\n1 active call\n'+s.count+' calls processed'
  }
  const astQuery=(s,query)=>{
    if(!s.installed||!s.live)return stop('Сначала проверь службу. Подключиться к консоли не получилось.','Unable to connect to remote asterisk (does /var/run/asterisk/asterisk.ctl exist?)')
    const members=Object.keys(s.contacts)
    const state=n=>s.call.split('→').includes(n)?'In use':s.contacts[n]?'Not in use':'Unavailable'
    // Учитываем только запросы к загруженной конфигурации. Повторный просмотр её не меняет.
    const seen=key=>s.loaded&&!s[key]?{[key]:true}:undefined
    if(query==='core show uptime')return {proof:'uptime',out:'System uptime: 2 minutes, 11 seconds'}
    if(query==='pjsip show transports')return {proof:'transport',patch:seen('sawTransport'),more:'Сверь ещё границы диапазона RTP.',out:s.loaded?'Transport:  coffee-udp     udp    0    0    0.0.0.0:5070\nObjects found: 1':'No objects found.'}
    if(query==='rtp show settings')return {proof:'rtp',patch:seen('sawRtp'),more:'Проверь также порт транспорта SIP.',out:'RTP Engine Settings:\n  Port start: '+(s.loaded?'16000':'10000')+'\n  Port end:   '+(s.loaded?'16011':'20000')}
    if(query==='pjsip show endpoints')return {proof:'endpoints',patch:seen('sawEndpoints'),more:s.sawRoutes?'':'Проверь также план набора для всего контекста.',out:s.loaded?lines.map(n=>'Endpoint:  '+n+'     '+state(n)).join('\n')+'\nObjects found: 3':'No objects found.'}
    if(/^pjsip show endpoint 10[123]$/.test(query)){
      const n=query.slice(-3)
      return {proof:'endpoint'+n,out:s.loaded?'Endpoint: '+n+'     '+state(n)+'\n  context : coffee-internal\n  auth : auth'+n+'\n  aors : '+n+'\n  direct_media : false\n  force_rport : true\n  rewrite_contact : true\n  rtp_symmetric : true':"Unable to find object "+n+'.'}
    }
    if(query==='dialplan show '+context||/^dialplan show 10[123]@coffee-internal$/.test(query)){
      if(!s.loaded)return stop('План пока не загружен. Сверь сохранение файлов и перезапуск.',"There is no existence of '"+context+"' context")
      const n=query.includes('@')?query.split(' ')[2].slice(0,3):''
      const head="[ Context 'coffee-internal' created by 'pbx_config' ]"
      const entries=["  '_10[12]' => 1. "+dial,"  '103' => 1. Dial(PJSIP/103,20)\n           2. VoiceMail(103@default,u)"]
      return {proof:n?'route'+n:'routes',patch:n?undefined:seen('sawRoutes'),out:head+'\n'+(n?entries[n==='103'?1:0]:entries.join('\n')),
        more:n?'Покажи весь контекст, включая маршрут менеджера.':'Сверь список профилей PJSIP.'}
    }
    if(query==='pjsip show contacts')return {proof:'contacts',out:members.length?members.map(n=>'Contact:  '+contact(n,s.contacts[n])+'    NonQual     nan').join('\n')+'\nObjects found: '+members.length:'No objects found.'}
    if(query==='core show channels')return {proof:'channels',out:showCalls(s)}
  }
  const voice={
    prompt:'student@voice-01:~',
    start:{fresh:false,installed:false,live:false,transport:false,nat:false,rtp:false,endpoints:false,routes:false,loaded:false,sawTransport:false,sawRtp:false,sawEndpoints:false,sawRoutes:false,bridge:false,contacts:{},call:'',count:0,mail:false},
    complete:['asterisk','asterisk.service','/etc/asterisk/pjsip.conf','/etc/asterisk/rtp.conf','/etc/asterisk/extensions.conf',inbox+'/'],
    panels:s=>[
      ['voice-01 · Asterisk',[
        ['Служба',s.live?'Работает':s.installed?'Остановлена':'Не установлена',!s.live],
        ['Сигнализация',s.loaded?'UDP · 5070':s.transport?'Транспорт сохранён':'Нет транспорта',s.live&&!s.transport],
        ['Медиа',s.loaded?'RTP · 16000–16011':s.rtp?'Новый диапазон сохранён':'Стандартный диапазон',s.transport&&!s.rtp],
        ['Абоненты',s.endpoints&&s.nat?'Три профиля':s.nat?'Есть шаблон':'Нет профилей',s.rtp&&!s.endpoints],
        ['План набора',s.loaded?'Действует':s.routes?'Нужен перезапуск':'Не задан',s.endpoints&&!s.loaded]
      ]],
      ['DAYMAYR · кафе',[
        ['Вызов',s.call||'Нет активного разговора'],
        ...(Object.keys(s.contacts).length?Object.entries(s.contacts).map(([n,port])=>['Contact '+n,contact(n,port)]):[['Телефоны',s.bridge?'Пока нет регистраций':'Не подключены',s.sawEndpoints&&s.sawRoutes]]),
        ['Ящик менеджера',s.mail?'Новое сообщение':'Пуст']
      ]]
    ],
    run(s,c,editor){
      if(!editor){
        const cmd=c.replace(/^sudo /,'').replace(/^apt-get /,'apt ')
        if(/^(?:apt |asterisk |systemctl (?:restart|start|enable)|ls -l \/var\/spool)/.test(cmd)&&!c.startsWith('sudo '))return admin()
        if(cmd==='apt update')return {patch:{fresh:true},out:'Reading package lists... Done'}
        if(/^apt install (?:-y )?asterisk(?: -y)?$/.test(cmd)){
          if(!s.fresh)return stop('Сначала обнови локальный индекс пакетов Ubuntu.')
          return {patch:{installed:true,live:true},out:s.installed?'asterisk is already the newest version.':'Setting up asterisk ...\nCreated symlink /etc/systemd/system/multi-user.target.wants/asterisk.service → /usr/lib/systemd/system/asterisk.service.'}
        }
        if(/^systemctl (?:--no-pager )?(?:status|is-active) asterisk(?:\.service)?(?: --no-pager)?$/.test(cmd)){
          if(!s.installed&&cmd.includes('is-active'))return {bad:true,out:'inactive',more:'Ответ inactive не объясняет причину. Запроси полный статус через `systemctl status asterisk`.'}
          if(!s.installed)return {proof:'missing',bad:true,out:'Unit asterisk.service could not be found.'}
          const status=s.live?'active':'inactive'
          return {proof:cmd.includes('status')?'status':'active',out:cmd.includes('is-active')?status:'● asterisk.service - Asterisk PBX\n     Loaded: loaded (enabled)\n     Active: '+status+(s.live?' (running)':' (dead)')}
        }
        if(/^systemctl restart asterisk(?:\.service)?$/.test(cmd)){
          if(!s.installed||!ready(s))return stop('Проверь транспорт, RTP, три профиля и план набора. Применяй комплект целиком.')
          if(s.call||s.loaded)return stop('Настройки уже загружены. Повторный перезапуск прервёт звонки и регистрации. Проверь службу через `systemctl status asterisk`.')
          return {patch:{live:true,loaded:true},proof:'restarted'}
        }
        const query=cli(cmd)
        if(query)return astQuery(s,query)
        if(cmd==='ls -l '+inbox||cmd==='ls -l '+inbox+'/'){
          if(!s.mail)return stop('Сначала оставь сообщение после сигнала. До первого сообщения входящая папка может отсутствовать.')
          return {proof:'inbox',out:'-rw-r----- 1 asterisk asterisk   252 Dec 29 11:35 msg0000.txt\n-rw-r----- 1 asterisk asterisk 48044 Dec 29 11:35 msg0000.wav'}
        }
        return
      }
      if(s.natReview){
        const [target,reply,audio,...other]=readFields(c)
        if(target!=='rewrite_contact')return invalid('contact','Телефон указал локальный адрес в Contact. Нужна настройка, которая заменит его адресом и портом источника запроса.')
        if(reply!=='force_rport')return invalid('reply','Для ответа на запрос SIP важен исходный порт этого запроса. Телефон может указать в заголовке другой порт.')
        if(audio!=='rtp_symmetric'||other.length)return invalid('audio','Голос идёт по RTP. Найди настройку, которая возвращает поток туда, откуда уже поступают голосовые пакеты.')
        return {proof:'nat-review'}
      }
      if(/^подключить телефоны$/i.test(c)){
        if(!s.loaded)return stop('Сначала проверь действующую конфигурацию станции.')
        return {patch:{bridge:true}}
      }
      if(/^(?:[^|]*\|[^|]*\|)?\s*(отбой|завершить|hangup)$/i.test(c)){
        if(!s.call)return stop('Сейчас активного звонка нет.')
        return {patch:{call:''},proof:'hangup',more:s.call==='101→103'?'Линия свободна. Повтори вызов менеджеру и оставь его без ответа.':'Линия свободна. Проверь направление звонка и повтори вызов.'}
      }
      if(!c.includes('|')){
        if(s.loaded&&!s.bridge&&s.sawRoutes&&s.sawEndpoints)return invalid('bridge','Для регистрации сначала подключи телефоны к учебному мосту.')
        if(s.call==='102→101'&&s.mail)return invalid('action','Разговор ещё идёт. Заверши звонок, сохранив регистрации.')
        return null
      }
      if(!s.live)return stop('Сначала установи и проверь Asterisk.')
      const values=readFields(c),[a,b,d]=values
      if(s.bridge&&values.length===3&&!s.dialing){
        if(!s.previousProfile&&a!==(s.contacts[101]?'102':'101'))return invalid('user',s.contacts[101]?'Касса уже подключена. Теперь выбери профиль кухни.':'Сначала подключи профиль кассы. Порт второго телефона пока оставь свободным.')
        if(!lines.includes(a))return invalid('user','Выбери номер из списка профилей PJSIP.')
        if(b!=='127.0.0.1:5070')return invalid('server','Сверь адрес софтфона. Нужен локальный вход 127.0.0.1 и порт транспорта UDP. 0.0.0.0 — адрес привязки службы.')
        if(!/^\d+$/.test(d)||+d<1024||+d>65535||+d===5070||+d>=16000&&+d<=16011)return invalid('port','Выбери свободный локальный порт клиента, кроме 5070 и диапазона RTP 16000–16011.')
        if(s.call)return stop('Заверши разговор до смены профиля.')
        if(s.previousProfile&&a==='101')return invalid('user','Касса остаётся на первом телефоне. Измени профиль второго.')
        if(a===s.previousProfile)return invalid('user','На втором телефоне уже выбран этот профиль. Сверь номер с поручением.')
        const contacts={...s.contacts}
        // The second softphone can switch between kitchen and manager.
        if(a==='102')delete contacts[103]
        if(a==='103')delete contacts[102]
        if(Object.entries(contacts).some(([n,port])=>n!==a&&port===+d))return invalid('port','Локальный порт уже занят другим клиентом. Два телефона на одной машине должны иметь разные порты.')
        return {patch:{contacts:{...contacts,[a]:+d}},proof:'registered:'+a}
      }
      if(s.bridge&&values.length===3&&s.dialing){
        if(s.call)return invalid('answer','Линия занята. Выбери «Отбой» в последнем поле и повтори вызов.')
        if(!Object.hasOwn(s.contacts,a))return invalid('from','Сверь номер звонящего со списком Contact.')
        if(!Object.hasOwn(s.contacts,b)||a===b)return invalid('to','Для проверки нужен другой зарегистрированный номер. Сверь список Contact.')
        if(/^(не отвечать|нет|timeout)$/i.test(d)){
          if(b!=='103')return invalid('answer','В этом плане почта после ожидания есть только у менеджера.')
          return {patch:{mail:true,count:s.count+1},proof:'message:'+a}
        }
        if(!/^(ответить|ответ|да|answer)$/i.test(d))return invalid('answer','Укажи действие принимающего телефона.')
        const patch={call:a+'→'+b,count:s.count+1}
        if(b==='103')return {patch,...invalid('answer','Менеджер поднял трубку, поэтому почта не включилась. Выбери «Отбой», затем повтори вызов без ответа.')}
        return {patch,proof:'call',more:'Проверь, кто кому звонит. Для новой попытки введи «Отбой» в последнем поле.'}
      }
      if(s.loaded)return stop('Станция уже настроена. Проверь значения в форме телефона и действующие контакты.')
      if(values.length===3){
        if(a!=='coffee-udp')return invalid('name','Сверь имя транспорта UDP с примером.')
        if(b!=='0.0.0.0:5070')return invalid('bind','Проверь привязку на всех интерфейсах учебной машины и порт 5070.')
        if(d!=='127.0.0.1')return invalid('local','В этой локальной схеме и для сигнализации, и для медиа нужен адрес обратной петли.')
        return {patch:{transport:true}}
      }
      if(values.length!==2)return null
      if(!s.rtp){
        if(!s.transport)return stop('Сначала настрой транспорт SIP.')
        if(a!=='16000')return invalid('lo','Начни диапазон RTP с нижней границы, которую передаёт мост.')
        if(b!=='16011')return invalid('hi','Мост передаёт RTP до порта 16011 включительно.')
        return {patch:{rtp:true}}
      }
      if(!s.nat){
        if(!no(a))return invalid('media','Голос должен идти через АТС. Отключи прямой обмен.')
        if(!yes(b))return invalid('nat','Включи три параметра обратной связи через NAT.')
        return {patch:{nat:true}}
      }
      if(!s.endpoints){
        if(a!==context)return invalid('context','Сверь имя общего контекста набора.')
        if(b.split(/\s*,\s*/).join()!==lines.join())return invalid('numbers','Проверь номера кассы, кухни и менеджера. Каждому нужны собственные endpoint, auth и aor.')
        return {patch:{endpoints:true}}
      }
      if(a!=='_10[12]')return invalid('pattern','Шаблон должен охватить только кассу и кухню.')
      if(b.replace(/\s*,\s*/g,',')!==dial)return invalid('call','Сверь подстановку набранного номера и время ожидания с маршрутом менеджера.')
      return {patch:{routes:true}}
    },
    steps:[
      goal('Есть ли станция','До запуска связи в магазине Амина просит проверить её в кафе DAYMAYR. С кассы не дозвониться на кухню. Проверь статус телефонной станции Asterisk на voice-01. Отсутствие службы тоже результат.',voiceStatus,'Спроси `systemctl` о статусе службы asterisk.',(s,p)=>['missing','status'].includes(p),{
        beforeChange:{installed:'Сначала посмотри статус asterisk. Как различить выключенную службу и отсутствующий пакет?'}
      }),
      goal('Установи АТС','Обнови индекс Ubuntu и установи asterisk из учебного репозитория. Пакет запускает службу. Проверь её полный статус.','sudo apt update && sudo apt install asterisk && '+voiceStatus,'Сначала `update` и `install` через apt. Затем снова запроси `status`.',(s,p)=>s.live&&p==='status'),
      show('Сигнализация SIP','Сначала настрой приём вызовов. В pjsip.conf уже выбран UDP. Задай имя транспорта, адрес для приёма SIP и адрес местного моста для ответов и голоса.','coffee-udp|0.0.0.0:5070|127.0.0.1',[['coffee-udp','секция transport с protocol=udp'],['bind','слушать SIP на всех интерфейсах учебной машины'],['127.0.0.1','только для местного моста, в external_signaling_address и external_media_address']],s=>s.transport,{groups:[[0,'Транспорт SIP'],[2,'Учебный мост']],values:()=>['coffee-udp','',''],form:[['name','Имя транспорта'],['bind','bind'],['local','Адрес для SIP и медиа']]}),
      goal('Путь голоса','SIP устанавливает вызов, RTP передаёт голос. В rtp.conf уже открыта секция [general]. Задай границы портов моста от 16000 до 16011.','16000|16011','rtpstart — первый порт, rtpend — последний. Не добавляй вторую секцию [general].',s=>s.rtp,{form:[['lo','rtpstart'],['hi','rtpend']]}),
      show('Адреса за NAT','При трансляции адресов (NAT) телефон может сообщить свой внутренний адрес. Оставь голос на АТС и включи в шаблоне три правила обратной связи.','no|yes',[['direct_media','разрешать ли прямой обмен в обход станции'],['rewrite_contact','заменить адрес и порт Contact данными источника запроса'],['rtp_symmetric','слать голос на порт источника RTP'],['force_rport','вернуть ответ SIP на порт, с которого пришёл запрос']],s=>s.nat,{form:[['media','direct_media'],['nat','Три настройки NAT · yes / no']]}),
      goal('Три абонента','В контексте coffee-internal объедини кассу 101, кухню 102 и менеджера 103. У каждого номера есть профиль PJSIP (endpoint), учётка для входа (auth) и список адресов (aor).','coffee-internal|101,102,103','Контекст задаёт доступные номера. Для каждого профиля редактор сам свяжет auth и aor и выдаст отдельный секрет.',s=>s.endpoints,{form:numberConfig,values:()=>[context,'']}),
      show('План набора','В extensions.conf уже есть маршрут менеджера. Настрой вызовы кассы и кухни в coffee-internal с таким же ожиданием. После 20 секунд почта включается только у менеджера.','_10[12]|'+dial,[['_10[12]','шаблон только для 101 и 102'],[dial,'подставить набранный номер и ждать 20 секунд'],['Dial(PJSIP/103,20)','отдельный вызов менеджера'],['VoiceMail(103@default,u)','его ящик после ожидания']],s=>s.routes,{form:[['pattern','Шаблон для кассы и кухни'],['call','Действие Dial']]}),
      goal('Примени изменения','Проверь, что сейчас никто не звонит. Перезапусти учебную АТС, чтобы она прочитала транспорт и диапазон RTP. Перезапуск прервёт активные разговоры.','sudo systemctl restart asterisk','Вспомни действие `restart` для службы asterisk.',(s,p)=>s.loaded&&['restarted','status','active','uptime'].includes(p),{checkNext:true}),
      goal('Проверь службу','Запроси полный статус Asterisk после изменения конфигурации. Ищи active (running).',voiceStatus,'У `systemctl` запроси `status`.',(s,p)=>s.loaded&&p==='status'),
      sequential(show('Проверь порты','Сверь порты на работающей станции. Запросы можно вводить по одному. В первом выводе ищи порт вызовов SIP, во втором — границы диапазона для голоса RTP.',ast('pjsip show transports')+' && '+ast('rtp show settings'),[['asterisk -rx','подключиться к консоли АТС и выполнить одну команду'],['pjsip show transports','имя транспорта, протокол и порт SIP'],['rtp show settings','действующий диапазон медиапортов']],(s,p)=>s.loaded&&s.sawTransport&&s.sawRtp&&['transport','rtp'].includes(p)),[
          [s=>s.sawTransport,'В запросе к работающей АТС найди имя транспорта и порт для вызовов SIP.',[0,1]],
          [s=>s.sawRtp,'Теперь сверь начало и конец диапазона RTP для голоса с настройками в rtp.conf.',[0,2]]
        ]),
      sequential(show('Кто может звонить','Проверь, для всех ли трёх профилей есть маршруты. Запроси профили, затем правила набора. Статус Unavailable ожидаем до регистрации телефонов.',ast('pjsip show endpoints')+' && '+ast('dialplan show coffee-internal'),[['pjsip show endpoints','профили абонентов, включая ещё недоступные'],['dialplan show','правила набора в контексте'],[context,'имя раздела extensions.conf']],(s,p)=>s.loaded&&s.sawEndpoints&&s.sawRoutes&&['endpoints','routes'].includes(p)),[
          [s=>s.sawEndpoints,'Запроси все профили абонентов. Пока телефоны не зарегистрированы, статус Unavailable ожидаем.',[0]],
          [s=>s.sawRoutes,'В плане набора проверь, что у всех трёх профилей есть маршруты. Найди отдельное правило голосовой почты менеджера.',[1,2]]
        ]),
      goal('Локальные телефоны','В панели voice-01 выбери действие соединения телефонов. В модели нет реальных клиентов, открытых портов или передачи голоса.','Подключить телефоны','Название действия в панели — «Подключить телефоны».',s=>s.bridge,{form:[['bridge','Действие · Подключить телефоны / Отключить телефоны']]}),
      show('Первый софтфон','Софтфон заменяет телефон программой. Подключи кассу по UDP. Введи номер один раз для логина и авторизации. Секрет уже привязан. У клиента свой порт.','101|127.0.0.1:5070|5091',[['101','данные профиля auth101'],['127.0.0.1:5070','сервер на стороне клиента'],['5091','порт клиента вне 5070 и диапазона RTP']],saw('registered:101'),phoneForm),
      show('Кто зарегистрирован','Проверь фактические контакты. Сравни их число с количеством созданных профилей. Для разговора пока не хватает кухни.',contactsCommand,[['pjsip show contacts','куда АТС может отправить вызов сейчас'],['Contact','номер и зарегистрированный SIP-адрес']],(s,p)=>p==='contacts'&&!!s.contacts[101]),
      goal('Второй софтфон','Подключи кухню к той же учебной АТС. Возьми её учётную запись и свободный локальный порт. Проверь, какой порт уже занят кассой.','102|127.0.0.1:5070|5092','У кухни номер 102, протокол и адрес сервера те же. Локальный порт должен отличаться.',(s,p)=>expectedContacts(s)&&p==='registered:102',phoneForm),
      goal('Два контакта','Проверь регистрации обоих телефонов. Важно, чтобы были две строки Contact, по одной для каждого номера.',contactsCommand,'Запроси `pjsip show contacts` через консоль работающей АТС.',(s,p)=>expectedContacts(s)&&p==='contacts'),
      goal('Передай заказ','Позвони с кассы на кухню и ответь на втором телефоне. В магазине так будут уточнять размеры на складе. На практике попроси повторить заказ, чтобы проверить звук в обе стороны.','101|102|Ответить','Сначала номер кассы, затем кухни и действие принимающего телефона.',s=>s.call==='101→102',callForm),
      show('Два канала','Посмотри каналы во время разговора. У активного звонка два плеча PJSIP в состоянии Up. По ним видно соединение, слышимость проверяют люди.',channelsCommand,[['core show channels','открытые каналы Asterisk'],['2 active channels','по одному на каждого собеседника'],['1 active call','один разговор']],(s,p)=>s.call==='101→102'&&p==='channels'),
      goal('После отбоя','Собеседники повесили трубки. Проверь, что открытых каналов не осталось.',channelsCommand,'Повтори запрос активных каналов.',(s,p)=>!s.call&&p==='channels',{set:{call:''}}),
      alone('Поменяй профиль','Менеджер просит проверить почту. На втором клиенте вместо кухни зарегистрируй 103. Секрет модель выберет из auth103. Порт второго клиента можно использовать снова.','103|127.0.0.1:5070|5092','Оставь прежний сервер и протокол. Поменяй номер на 103.',(s,p)=>p==='registered:103'&&!!s.contacts[101]&&!s.contacts[102],switchPhone('102')),
      alone('Пропущенный вызов','С кассы набери менеджера. Оставь звонок без ответа, не сбрасывай. Через 20 секунд модель оставит сообщение о курьере в его ящике.','101|103|Не отвечать','Выбери «Не отвечать» на телефоне менеджера.',saw('message:101'),callForm),
      alone('Проверь почту','Покажи подробный список файлов в каталоге входящих /var/spool/asterisk/voicemail/default/103/INBOX. Ищи сведения о звонке и запись.','sudo ls -l '+inbox+'/','У `ls` запроси длинный формат. Для служебного каталога используй `sudo`.',saw('inbox')),
      alone('Верни кухню','Верни второму клиенту профиль кухни, сохранив кассу. Снова нужны оба телефона для передачи заказов.','102|127.0.0.1:5070|5092','На втором клиенте снова используй 102 и свободный порт.',(s,p)=>expectedContacts(s)&&p==='registered:102',switchPhone('103')),
      alone('Обратный вызов','Теперь кухня звонит кассиру. Настрой вызов в обратном направлении и ответь.','102|101|Ответить','Источник 102, получатель 101.',s=>s.call==='102→101',callForm),
      alone('Подтверди разговор','Проверь по работающей АТС, что у обратного звонка открыты оба канала. На практике повтори заказ вслух в обе стороны.',channelsCommand,'Список каналов доступен через `core show channels`.',(s,p)=>s.mail&&expectedContacts(s)&&s.call==='102→101'&&p==='channels'),
      alone('Освободи линию','Заказ принят. Заверши разговор, сохранив обе регистрации для следующего заказа.','Отбой','Сбрось текущий звонок. Профили телефонов менять не нужно.',(s,p)=>p==='hangup'&&!s.call&&s.mail&&expectedContacts(s),{form:[['action','Действие телефона · Ответить / Отбой']]}),
      alone('Проверь шаблон соседней точки','У второго кафе телефоны за NAT. Для каждой ситуации укажи имя подходящей настройки PJSIP. Выбирай из rtp_symmetric, rewrite_contact и force_rport. Службу трогать не нужно.',
        'rewrite_contact|force_rport|rtp_symmetric','Contact хранит адрес для новых запросов. Ответ на текущий запрос отправляют на порт SIP. Симметричная передача голоса использует источник RTP.',
        (s,p)=>s.natReview&&p==='nat-review'&&!s.call&&s.mail&&expectedContacts(s),{
          set:{natReview:true},resumeKey:'natReview',groups:[[0,'Сигнализация SIP'],[2,'Голос RTP']],
          form:[['contact','В Contact указан недоступный адрес'],['reply','Ответить на порт входящего запроса'],['audio','Вернуть звук на порт источника']]
        })
    ],
    end:['Касса и кухня на связи','Оба телефона зарегистрированы, линия свободна. Открытые каналы подтверждают соединение. Чтобы проверить слышимость, попроси собеседника повторить заказ и ответь ему.']
  }

  const menuName='Магазин',schedule='График',closed='Закрыто'
  const departments={201:/^менеджер(?: магазина)?$/i,202:/^(продажи|отдел продаж)$/i,203:/^(?:(?:отдел|служба) доставки|доставка)$/i}
  const numbersReady=s=>Object.keys(departments).every(n=>departments[n].test(s.numbers[n]))
  const extensionFields=[['number','User Extension'],['label','Display Name'],['mailbox','Voicemail · Enabled / Disabled'],['ring','Ring Time · секунды']]
  const extensionForm={form:extensionFields,groups:[[0,'Кто принимает вызов'],[2,'Если сотрудник не ответил']]}
  const nextExtension={...extensionForm,values:()=>['','','Enabled','15']}
  const incomingForm=[['route','Inbound Route'],['type','Set Destination · раздел'],['name','Назначение']]
  const applyForm=[['action','Панель · Submit / Apply Config']]
  const simulate=[['day','День · пн, вт, ср, чт, пт, сб, вс'],['time','Москва · ЧЧ:ММ'],['key','Клавиша или «нет»'],['answer','Сотрудник ответил · да / нет']]
  const probeForm={form:simulate,groups:[[0,'Когда звонит покупатель'],[2,'Как прошёл вызов']]}
  const days=['пн','вт','ср','чт','пт','сб','вс']
  const platformCheck=s=>{
    const remaining=[!s.initialized&&'дождаться cloud-init',!s.debian&&'сверить версию Debian',!s.arch&&'проверить архитектуру'].filter(Boolean)
    return remaining.length?'Осталось '+remaining.join(' и ')+'.':''
  }
  const pbxReady=s=>s.pbx&&s.local&&s.restart
  const draftReady=s=>numbersReady(s)&&s.files&&s.menu&&s.route
  const dayName=v=>{
    const names=['monday','tuesday','wednesday','thursday','friday','saturday','sunday']
    const index=names.findIndex(n=>[n,n.slice(0,3)].includes(v.toLowerCase()))
    return index<0?v.toLowerCase():days[index]
  }
  const routeCall=(s,day,time,key,answer)=>{
    if(!s.applied)return stop('На АТС пока нет входящего маршрута. Проверь Submit и Apply Config.')
    if(!days.includes(day))return invalid('day','Укажи день недели по образцу над полем.')
    if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))return invalid('time','Укажи время в формате ЧЧ:ММ, от 00:00 до 23:59.')
    if(!['1','2'].includes(key)&&!no(key))return invalid('key','В меню две клавиши. Для проверки только приветствия укажи «нет».')
    if(!yes(answer)&&!no(answer))return invalid('answer','В последнем поле укажи «да» или «нет».')
    const working=day!=='вс'&&time>='10:00'&&time<='19:59'
    const open=s.applied==='ivr'||working
    const to=key==='1'?'202':key==='2'?'203':''
    if(!open&&(to||yes(answer)))return invalid(to?'key':'answer','Вне графика нет меню и звонка сотруднику. Повтори пробу без клавиши и без ответа.')
    if(!to&&yes(answer))return invalid('answer','Пока отдел не выбран, сотруднику нечего принимать. Проверь последние два поля.')
    const path=!open?'Объявление → почта 201 · '+s.numbers[201]:!to?'IVR · выбор отдела':'IVR → '+to+' · '+s.numbers[to]+(yes(answer)?' · ответ':' → 15 с → почта '+to)
    const last=day+' '+time+' · '+path
    const more=last+'. '+(open?'Сверь день, время, клавишу и ответ отдела с заявкой.':'Вне графика звонок уходит менеджеру. Сверь день и время пробы.')
    const before=s.applied==='ivr'&&day==='пн'&&time==='20:00'&&!to?{evening:{day,time,last}}:{}
    return {patch:{last,wrongHours:open&&!working,...before},more,proof:day+' '+time+' '+(!open?'closed':!to?'menu':to+(yes(answer)?'-answer':'-mail'))}
  }
  const pbx={
    prompt:s=>s.guest?'student@debian-pbx:~':'student@pbx-01:~',
    start:{guest:false,initialized:false,debian:false,arch:false,pbx:false,local:false,restart:false,language:false,wrongHours:false,numbers:{},files:false,menu:false,announcement:false,hours:false,condition:false,route:'',applied:'',pending:false,last:''},
    complete:['~/pbx','/etc/debian_version','Europe/Moscow','freepbx','asterisk'],
    panels(s){
      const station=['pbx-01 · учебная АТС',[
        ['Консоль',s.guest?(s.debian?'Debian 12':'Debian')+(s.arch?' · amd64':''):'Внешняя Ubuntu',!s.guest],
        ...(s.language?[['Язык АТС','ищет en · файлы '+(s.files?'ru и en':'только ru'),!s.files]]:[]),
        ['Станция',s.pbx?'FreePBX 17 · Asterisk':'Не подготовлена',s.guest&&!s.pbx],
        ['Часы',!s.local?'UTC':s.restart?'Москва':'Ожидают перезапуска',s.pbx&&!s.restart],
        ['Номера',Object.entries(s.numbers).map(([n,label])=>n+' '+label).join('\n')||'Нет внутренних номеров',pbxReady(s)&&!numbersReady(s)]
      ]]
      const call=['DAYMAYR · входящий звонок',[
        ...(s.evening&&s.applied==='hours'&&s.last!==s.evening.last&&s.last.startsWith('пн 20:00 ')?[['До настройки графика',s.evening.last]]:[]),
        ['Последняя проба',s.last||'Звонков пока нет',s.wrongHours],
        ['Панель',s.pending?'Изменения не применены':s.applied?'Применено':'Настроек нет',s.pending],
        ['На АТС',s.applied==='hours'?'Через расписание':s.applied==='ivr'?'Сразу в меню':'Нет маршрута',s.menu&&s.applied!=='hours'],
        ['После закрытия',s.announcement?'Объявление и почта':'Не задано',s.wrongHours&&!s.announcement]
      ]]
      return s.last?[call,station]:[station,call]
    },
    run(s,c,editor){
      const cmd=c.replace(/^sudo /,'')
      if(editor&&s.guest&&!s.pbx){
        if(!s.initialized||!s.arch||!s.debian)return stop('Дождись завершения cloud-init и проверь версию и архитектуру Debian.')
        if(!/^FreePBX 17\|/i.test(c))return invalid('package','Для Debian 12 amd64 выбрана FreePBX 17.')
        if(!/^FreePBX 17\|(?:обычный|обычная установка|standard|default)$/i.test(c))return invalid('mode','Нужен обычный режим. Дополнительный флаг --opensourceonly в этом задании не используем.')
        return {patch:{pbx:true}}
      }
      if(editor&&/^FreePBX (?:16|17)\|/i.test(c))return stop('Установка уже завершена. Повторно запускать установщик нельзя.')
      if(!editor){
        if(cmd==='~/pbx'||cmd==='/home/student/pbx'){
          if(s.guest)return stop('Ты уже внутри Debian. Сверь приглашение терминала.')
          // Только следующая строка вводится в Debian. Вся цепочка текущей строки принадлежит Ubuntu.
          return {proof:'login',out:'Linux debian-pbx 6.1.0-18-amd64 x86_64\nDebian GNU/Linux 12 (bookworm)'}
        }
        if(!s.guest)return stop('Введи `~/pbx` отдельно. Команду после `&&` выполнит внешняя Ubuntu при выходе из SSH. Проверяй гостевую систему в приглашении debian-pbx.')
        if(cmd==='cloud-init status --wait')return {patch:{initialized:true},proof:'init',out:'status: done',more:platformCheck({...s,initialized:true})}
        if(cmd==='uname -m'||cmd==='dpkg --print-architecture')return {proof:'arch',patch:{arch:true},out:cmd.startsWith('dpkg')?'amd64':'x86_64',more:platformCheck({...s,arch:true})}
        if(cmd==='cat /etc/debian_version')return {proof:'debian',patch:{debian:true},out:'12.9',more:platformCheck({...s,debian:true})}
        if(!s.pbx)return stop('Дождись завершения установки в модели. Проверки АТС доступны после неё.')
        if(cmd==='fwconsole --version'||cmd==='fwconsole -V')return {proof:'version',out:'FW Console 17.0.19'}
        if(/^(?:timedatectl set-timezone|fwconsole restart|asterisk )/.test(cmd)&&!c.startsWith('sudo '))return admin()
        if(cmd===moscow.slice(5))return {patch:{local:true,restart:s.restart&&s.local}}
        if(cmd.startsWith('timedatectl set-timezone'))return stop('Время работы магазина дано для Москвы. Воспользуйся именем часового пояса Europe/Moscow.')
        if(cmd.startsWith('timedatectl'))return clockRead(cmd,s.local)
        if(cmd==='fwconsole restart'){
          if(s.restart)return stop('АТС уже перезапущена. Проверь местное время через `timedatectl`, повторно прерывать работу службы не нужно.')
          if(!s.local)return stop('Сначала исправь часовой пояс внутри гостевой Debian.')
          return {patch:{restart:true},out:'Running FreePBX shutdown...\nStarting Asterisk...\nAsterisk Started'}
        }
        const query=cli(cmd)
        if(query==='core show uptime')return {proof:'uptime',out:'System uptime: 3 minutes, 5 seconds'}
        if(query==='core show settings')return {proof:'language',patch:{language:true},out:'PBX Core settings\n  Version: 22.2.0\n  Default language: en'}
        if(cmd!=='fwconsole reload')return
      }
      if(!pbxReady(s))return stop('Сверь время на сервере и перезапусти учебную АТС после смены часового пояса.')
      if(editor&&cmd==='fwconsole reload')return invalid('action','Команды fwconsole вводят в терминале Debian. В этой панели выбери Apply Config.')
      if(editor?/^(Apply Config|применить изменения)$/i.test(c):cmd==='fwconsole reload'){
        if(c==='fwconsole reload')return {...admin(),field:'action'}
        if(!draftReady(s))return stop('В этой модели сначала свяжи три номера, две записи, меню и входящий маршрут.')
        if(s.route==='hours'&&!s.condition)return stop('Сначала заполни обе ветки условия времени.')
        if(!s.pending)return stop('Изменений для применения нет. Проверь назначение входящего маршрута.')
        return {patch:{applied:s.route,pending:false},out:cmd==='fwconsole reload'?'Reload Started\nReload Complete':''}
      }
      if(/^submit$/i.test(c))return invalid('action','Submit сохраняет поля, но АТС всё ещё использует старые настройки. Выбери применение конфигурации.')
      if(s.pending&&s.route&&!c.includes('|'))return invalid('action','Сверь название действия для применения сохранённых настроек на АТС.')
      if(!c.includes('|'))return null
      const values=readFields(c),[a,b,d,e]=values,n=values.length
      if(n===4&&s.applied)return routeCall(s,dayName(a),b,d,e)
      if(n===4&&!s.files){
        if(!Object.hasOwn(departments,a))return invalid('number','Проверь нумерацию этой станции. Здесь используются 201, 202 и 203.')
        if(!departments[a].test(b))return invalid('label','Подпись не соответствует номеру. На 201 менеджер, на 202 продажи, на 203 доставка.')
        if(!yes(d))return invalid('mailbox','Включи личную голосовую почту для пропущенных звонков.')
        if(e!=='15')return invalid('ring','Сверь Ring Time. В этом магазине ждут 15 секунд.')
        return {patch:{numbers:{...s.numbers,[a]:b},pending:true},proof:'extension:'+a,more:'Сверь номер с отделом из заявки. Можно вернуться к уже созданному номеру.'}
      }
      if(n===3&&!s.files){
        if(!s.language)return stop('Сначала проверь Default language в действующей АТС.')
        if(a!=='welcome')return invalid('welcome','Укажи название записи, которая предлагает выбрать отдел.')
        if(b!=='closed')return invalid('closed','Сверь имя записи о закрытии магазина.')
        if(d.toLowerCase()!=='en')return invalid('language','Файлы для ru уже есть, но Asterisk запрашивает en. Добавь те же русские записи для активного языка.')
        return {patch:{files:true,pending:true}}
      }
      if(n===4){
        if(!numbersReady(s))return stop('Проверь наличие всех трёх номеров.')
        if(a!==menuName)return invalid('name','Сверь имя голосового меню.')
        if(b!=='welcome')return invalid('audio','В меню нужна запись с приглашением выбрать отдел.')
        if(d!=='202')return invalid('one','Первая клавиша соединяет с продажами. Укажи номер отдела.')
        if(e!=='203')return invalid('two','Вторая клавиша соединяет с доставкой. Укажи номер отдела.')
        return {patch:{menu:true,pending:true}}
      }
      if(n===3&&(!s.applied||s.condition)){
        if(!s.menu)return stop('Сначала подготовь меню выбора отдела.')
        if(a!=='Вход')return invalid('route','Открой входящий маршрут с именем из задания.')
        const byTime=/^(time conditions?|условия времени)$/i.test(b)
        if(s.condition?!byTime:b.toLowerCase()!=='ivr')return invalid('type',s.condition?'Прямой вход в IVR пропустит проверку времени. Выбери раздел условий времени.':'Для первого теста направь вызов прямо в IVR.')
        if(d!==(byTime?schedule:menuName))return invalid('name',byTime?'Укажи имя созданного условия времени.':'Сверь имя созданного меню IVR.')
        return {patch:{route:byTime?'hours':'ivr',pending:true}}
      }
      if(n===3&&!s.announcement){
        if(a!==closed)return invalid('name','Сверь название объявления о закрытии.')
        if(b!=='closed')return invalid('audio','Укажи запись, которая сообщает расписание.')
        if(!['201','201@default','Voicemail 201'].includes(d))return invalid('mailbox','После объявления нужна голосовая почта менеджера.')
        return {patch:{announcement:true,pending:true}}
      }
      if(n===5){
        if(a!==schedule)return invalid('name','Сверь название группы времени.')
        if(dayName(b)!=='пн')return invalid('from','Рабочая неделя начинается в понедельник.')
        if(dayName(d)!=='сб')return invalid('to','Магазин работает и в субботу.')
        if(e!=='10:00')return invalid('open','Проверь время открытия по Москве.')
        if(values[4]!=='19:59')return invalid('finish','Финальная минута входит в диапазон. При 20:00 вызов в эту минуту ещё попал бы сотруднику.')
        return {patch:{hours:true,pending:true}}
      }
      if(n===3){
        if(!s.hours||!s.menu)return stop('Не хватает расписания или меню.')
        if(a!==schedule)return invalid('time','Назови условие так же, как группу времени.')
        if(b!==menuName)return invalid('match','При совпадении с графиком нужно меню выбора отдела.')
        if(d!==closed)return invalid('else','Для вечерних вызовов укажи объявление о закрытии.')
        return {patch:{condition:true,pending:true}}
      }
      return stop('Сверь имена объектов, номера и поля панели. Личные PIN и пароли в модель не вводи.')
    },
    steps:[
      show('Внутренняя машина','Амина хочет меню DAYMAYR с разными правилами днём и вечером. Войди с pbx-01 в гостевую Debian по SSH. Выполни только команду входа. Дождись приглашения debian-pbx.','~/pbx',[['~/pbx','готовый сценарий входа по SSH из Ubuntu в Debian'],['debian-pbx','имя гостевой машины в новом приглашении']],saw('login')),
      sequential(show('Проверь платформу','Установщику нужны Debian 12 и amd64. В гостевой системе по очереди проверь завершение настройки, версию ОС и архитектуру. Каждую команду можно ввести отдельно.','cloud-init status --wait && cat /etc/debian_version && uname -m',[['cloud-init status --wait','дождаться начальной настройки гостя и показать её итог'],['/etc/debian_version','версия Debian'],['uname -m','архитектура, видимая ядру'],['x86_64','обозначение архитектуры amd64']],(s,p)=>s.guest&&s.initialized&&s.debian&&s.arch&&['init','debian','arch'].includes(p),{set:{guest:true}}),[
          [s=>s.initialized,'В приглашении debian-pbx дождись завершения начальной настройки гостя. Ищи статус done.',[0]],
          [s=>s.debian,'Узнай версию гостевой Debian из файла системы. Для установки нужна ветка 12.',[1]],
          [s=>s.arch,'Проверь архитектуру гостевой системы. Нужна amd64, даже если на внешнем компьютере процессор ARM.',[2,3]]
        ]),
      goal('Учебная установка','В форме выбери обычную установку FreePBX 17. Здесь только модель без скачивания. В практике дождись конца установки до проверок. Учётка администратора в модели подготовлена.','FreePBX 17|обычный','Укажи название с версией и режим без дополнительных флагов.',s=>s.pbx,{form:[['package','Система и версия'],['mode','Режим · обычный / --opensourceonly']]}),
      show('Какая версия','FreePBX управляет настройками Asterisk через панель. Проверь версию его консольной утилиты. Дождавшись ответа, проверим саму станцию.','fwconsole --version',[['fwconsole','управление FreePBX из терминала'],['--version','только показать версию']],saw('version')),
      goal('Проверь АТС','Спроси у Asterisk, сколько времени он работает. Ответ подтвердит доступность самой станции, отдельно от FreePBX.',ast('core show uptime'),'Вызови `core show uptime` в кавычках через `asterisk -rx` с правами администратора.',saw('uptime')),
      show('Чьи часы','Амина дала расписание по Москве. Проверь локальное время Debian. При UTC утреннее открытие по часам сервера запоздает на три часа.','timedatectl',[['timedatectl','системные часы и часовой пояс'],['Local time','часы сервера'],['Time zone','текущий пояс']],saw('clock'),{
        preserveUntil:{local:'Сначала посмотри часовой пояс станции. Сравни показания с расписанием магазина.'}
      }),
      show('Согласуй часы','Установи московский пояс внутри гостевой Debian. Перезапусти учебную АТС, пока звонков нет. Перепроверь местное время.',moscow+' && sudo fwconsole restart && timedatectl',[['timedatectl set-timezone','сменить часовой пояс'],[timezone,'московское время'],['fwconsole restart','перезапустить службы под управлением FreePBX']],(s,p)=>pbxReady(s)&&p==='clock'),
      show('Менеджер','В Applications → Extensions заведи менеджера 201. Включи почту и отведи 15 секунд на ответ. Для каждого номера свой секрет телефона и отдельный PIN, модель их не запрашивает.','201|Менеджер|Enabled|15',[['User Extension','внутренний номер PJSIP'],['Display Name','подпись сотрудника'],['Voicemail','личный ящик при отсутствии ответа'],['Ring Time','ожидание ответа в секундах']],saw('extension:201'),extensionForm),
      goal('Продажи','Заведи отдел продаж на 202. Нужны своя почта и такое же время звонка. Форма сохраняет запись как Submit.','202|Продажи|Enabled|15','Укажи номер, подпись, статус почты и ожидание в секундах.',saw('extension:202'),nextExtension),
      alone('Доставка','Создай 203 для доставки с теми же правилами пропущенных звонков.','203|Доставка|Enabled|15','Сверь статус Voicemail и Ring Time с менеджером.',(s,p)=>numbersReady(s)&&p==='extension:203',nextExtension),
      show('Почему нет приветствия','В System Recordings два русских объявления есть только для ru. Узнай, в какой языковой папке Asterisk ищет запись по умолчанию.',ast('core show settings'),[['core show settings','действующие параметры ядра Asterisk'],['Default language','какой вариант звукового файла будет запрошен']],saw('language')),
      goal('Верни записи','Привяжи файлы welcome и closed к языку из Default language. Первый предлагает выбрать отдел, второй сообщает расписание. Текст в обоих файлах остаётся русским.','welcome|closed|en','В этом окружении АТС запрашивает английский вариант файла. Код языка виден в строке «Язык АТС».',s=>s.files,{form:[['welcome','Приветствие'],['closed','После закрытия'],['language','Язык Asterisk · en / ru']]}),
      show('Меню IVR','В Applications → IVR создай меню «Магазин». В приветствии единица означает продажи, двойка доставку. Привяжи клавиши к нужным внутренним номерам.',menuName+'|welcome|202|203',[['IVR','голосовое меню с выбором клавишей'],['Announcement','запись с приглашением'],['Digits и Destination','нажатая клавиша и её получатель']],s=>s.menu,{groups:[[0,'Голосовое меню'],[2,'Кому направить вызов']],values:()=>['','welcome','',''],form:[['name','IVR Name'],['audio','Announcement'],['one','Клавиша 1 · Extension'],['two','Клавиша 2 · Extension']]}),
      show('Первый маршрут','Для пробы в Connectivity → Inbound Routes направь входящий «Вход» прямо в созданное меню. В модели нет линии оператора, звонки проверим внутри АТС.','Вход|IVR|Магазин',[['Inbound Route','куда попадёт новый вызов'],['IVR','пока без проверки времени'],['Магазин','созданное меню']],s=>s.route==='ivr'&&s.pending,{form:incomingForm}),
      show('Сохрани и примени','Submit сохранил настройки в панели. Передай их работающей станции. Пока этого не сделать, она будет обрабатывать звонки по прежней схеме.','Apply Config',[['Submit','сохранение в панели уже выполнено'],['Apply Config','применение сохранённых изменений на АТС']],s=>s.applied==='ivr'&&!s.pending,{form:applyForm}),
      show('Вечерняя ошибка','Смоделируй входящий в понедельник в 20:00. Ничего не нажимай. Магазин уже закрыт. В окне последней пробы видно, куда ушёл звонок.','пн|20:00|нет|нет',[['пн и 20:00','день и местное время пробы'],['нет','оставить меню без нажатия, сотрудник не отвечает']],(s,p)=>p==='пн 20:00 menu',probeForm),
      goal('После закрытия','В 20:00 звонящий всё ещё слышит меню. В Announcements создай «Закрыто». После записи closed направь вызов на голосовую почту менеджера.','Закрыто|closed|201','Менеджер принимает сообщения на 201. Указывай ящик, а не новый вызов сотруднику.',s=>s.announcement,{form:[['name','Description'],['audio','Recording'],['mailbox','После записи · номер Voicemail']]}),
      goal('Последняя минута','В Time Groups создай «График». Рабочие дни с понедельника по субботу, с 10 утра до 20:00. Время окончания включительно. Укажи последнюю открытую минуту.','График|пн|сб|10:00|19:59','Если в 20:00 уже закрыто, вычти одну минуту. Для дней подойдут пн и сб.',s=>s.hours,{groups:[[0,'Рабочие дни'],[3,'Часы работы · включительно']],values:()=>[schedule,'','','10:00',''],form:[['name','Time Group'],['from','Первый день'],['to','Последний день'],['open','Time Start'],['finish','Time Finish']]}),
      goal('Две ветки','Создай одноимённое условие Time Conditions для группы «График». При совпадении открой меню, иначе проиграй объявление. Укажи названия созданных объектов.','График|Магазин|Закрыто','При совпадении нужен IVR «Магазин», вечером — объявление «Закрыто».',s=>s.condition,{values:()=>[schedule,'',''],groups:[[0,'Расписание'],[1,'Какая ветка сработает']],form:[['time','Условие и группа'],['match','Совпадение · IVR'],['else','Вне графика · Announcements']]}),
      alone('Исправь входящий','Само расписание ещё не влияет на вызов. Измени маршрут «Вход», чтобы он сначала проверял время.','Вход|Time Conditions|График','В поле Set Destination укажи раздел `Time Conditions` и имя условия.',s=>s.route==='hours'&&s.pending,{form:incomingForm,values:s=>s.route==='ivr'?['Вход','IVR',menuName]:['Вход','','']}),
      alone('Включи новую схему','Сохранённые условия пока только в панели. Примени изменения на АТС.','Apply Config','Вспомни действие после Submit.',s=>s.applied==='hours'&&!s.pending,{form:applyForm}),
      alone('Повтори вечерний тест','Повтори пробу понедельника ровно в 20:00 без нажатий и ответа. Сравни путь с первым тестом. Должно прозвучать расписание, затем открыться почта менеджера.','пн|20:00|нет|нет','Повтори время первой пробы. В обоих последних полях укажи «нет».',saw('пн 20:00 closed'),{
        ...probeForm,values:s=>[s.evening?.day??'пн',s.evening?.time??'20:00','','']
      }),
      alone('Продажи не ответили','В понедельник в 10:00 позвони в продажи. Смоделируй отсутствие ответа. Проверь, чей ящик примет сообщение через 15 секунд.','пн|10:00|1|нет','Выбери клавишу продаж и укажи, что сотрудник не ответил.',saw('пн 10:00 202-mail'),probeForm),
      alone('Другой отдел','В субботу за минуту до закрытия дозвонись в доставку. Сотрудник ответил. Найди номер в последней пробе.','сб|19:59|2|да','Выбери клавишу доставки в последнюю открытую минуту.',saw('сб 19:59 203-answer'),probeForm),
      alone('Выходной','Покупатель звонит в воскресенье в 12:00. Ничего не нажимает, никто не отвечает. Проверь, работает ли выходной маршрут даже в середине дня.','вс|12:00|нет|нет','Укажи вс и полдень, оставь оба действия отрицательными.',(s,p)=>s.applied==='hours'&&!s.pending&&p==='вс 12:00 closed',probeForm),
      alone('Сообщение для доставки','Покупатель хочет оставить сообщение в ящике доставки. Сам выбери день и время и проведи звонок. Сотрудники заняты. Проверь по маршруту, чей ящик принял сообщение.',
        'ср|13:40|2|нет','Нужно дозвониться в отдел в часы работы. Выбери клавишу доставки и не отвечай на телефоне сотрудника. После закрытия сообщение получил бы менеджер.',
        (s,p)=>s.applied==='hours'&&!s.pending&&p.endsWith(' 203-mail'),probeForm)
    ],
    end:['Расписание разделяет вызовы','В рабочее время отвечают продажи или доставка. Через 15 секунд без ответа включается почта выбранного отдела. После закрытия за объявлением следует почта 201. В практике отдельно проверь записи и настоящий звонок.']
  }

  const domain='daymayr.test',mailHost='mail.'+domain
  const addresses=['director','sales','manager'].map(name=>name+'@'+domain)
  const [director,sales,manager]=addresses
  const subjects=['Старт продаж','Размеры в наличии','Витрина готова']
  const mailSettings=['ssl://127.0.0.1:993','tls://127.0.0.1:587',mailHost,'да']
  const mailForm=[['from','Roundcube · ящик отправителя'],['to','Кому · полный адрес'],['topic','Тема'],['message','Учебный текст · без личных данных']]
  const compose={form:mailForm,groups:[[0,'Участники переписки'],[2,'Содержание письма']]}
  const replyForm=[['from','Ответить из ящика · логин или адрес'],['message','Текст ответа']]
  const publishQuestion='Можно публиковать витрину?'
  const questions=[
    /^(?:успеем (?:открыть продажи )?к пятнице|готовы к пятнице)\s*\?$/i,
    /^(?:подскажите, )?(?:какие размеры (?:куртки )?(?:ещ[её] )?(?:остались|в наличии|есть)|что есть в наличии по размерам|какие есть размеры)\s*\?$/i,
    /^(?:(?:можно (?:ли )?(?:уже )?|разрешите |разрешаете )(?:опубликовать|публиковать) витрину|(?:разрешите|разрешаете) публикацию витрины)\s*\?$/i
  ]
  const receiptForm=[['mailbox','Войти как · полный адрес'],['folder','Папка'],['subject','Открыть тему']]
  const approvalTopic='Re: '+subjects[2]
  // Решение передаётся по короткому шаблону. Совпадения отдельных слов в свободном тексте недостаточно.
  function approval(text){
    const match=text.match(/^(?:публикуем|разрешаю (?:публикацию(?: витрины)?|публиковать(?: витрину)?)|публикация разрешена|разрешено) в пятницу в (\d\d:\d\d)[.!]?$/i)
      ||text.match(/^в пятницу в (\d\d:\d\d) (?:публикуем(?: витрину)?|разрешаю публикацию(?: витрины)?|публикация разрешена)[.!]?$/i)
    if(match)return {decision:'разрешено',time:match[1]}
  }
  const localMessage=(s,c)=>{
    if(!s.web)return stop('Сначала проверь соединение Roundcube с почтовой службой.')
    const parts=readFields(c)
    let [from,to,topic,text]=parts
    if(parts.length===2&&s.opened===approvalTopic){
      const received=s.messages.find(m=>m.to===manager&&m.topic===approvalTopic)
      if(!received?.decision)return stop('Сначала открой ответ во входящих менеджера.')
      if(from.toLowerCase()!==received.decision)return invalid('decision','Сверь решение директора с текстом открытого письма.')
      if(to!==received.time)return invalid('time','Возьми время из письма директора и запиши его в формате ЧЧ:ММ.')
      return {proof:'decision',patch:{confirmed:true}}
    }
    const reply=parts.length===2
    if(reply){
      const source=s.messages.find(m=>m.topic===s.opened)
      if(!source||!subjects.includes(source.topic))return stop('Для ответа нужно открытое входящее письмо.')
      if(!from.includes('@'))from+='@'+domain
      if(from!==source.to)return invalid('from','Ответить может получатель открытого письма. Проверь, чей ящик выбран.')
      text=parts[1]
      to=source.from
      topic=source.topic
    }
    if(!addresses.includes(from))return invalid(parts.length===3?'mailbox':'from','Проверь полный адрес ящика. Домен сотрудников daymayr.test, без префикса mail.')
    if(parts.length===3){
      const incoming=/^(входящие|inbox)$/i.test(to)
      if(!incoming&&!/^(отправленные|sent)$/i.test(to))return invalid('folder','Выбери папку «Входящие» или «Отправленные».')
      const expected=s.messages.at(-1)
      const msg=s.messages.find(m=>(incoming?m.to:m.from)===from&&m.topic===topic)
      const patch=msg?{opened:incoming?topic:'',sent:incoming?'':topic}:undefined
      if(!incoming)return {...invalid('folder','Копия в «Отправленных» не подтверждает доставку. Открой «Входящие» адресата.'),patch}
      if(from!==expected?.to)return {...invalid('mailbox','Проверь, кому адресовано последнее письмо. Открой ящик получателя.'),patch}
      if(!msg||msg!==expected)return {...invalid('subject','Сверь тему последнего письма. В ответе перед темой стоит Re: с пробелом.'),patch}
      return {patch,proof:'in:'+topic}
    }
    if(!reply&&parts.length!==4)return null
    if(!addresses.includes(to)||from===to)return invalid('to','Выбери другой ящик внутри учебного домена. Внешняя доставка отключена.')
    if(!text||text.length>90)return invalid('message','Введи непустую короткую фразу до 90 символов.')
    const index=subjects.indexOf(topic),other=(index+1)%3
    if(index<0)return invalid('topic','Сверь тему с поручением. Для ответа открой входящее письмо.')
    if(from!==addresses[reply?other:index])return invalid('from','Проверь, из чьего ящика нужно отправить письмо.')
    if(to!==addresses[reply?index:other])return invalid('to','Сверь адрес получателя с поручением.')
    if(index>0&&!s.messages.some(m=>m.topic==='Re: '+subjects[index-1]))return stop('Прежде чем продолжить, дождись ответа на письмо «'+subjects[index-1]+'».')
    const heading=reply?'Re: '+topic:topic
    if(s.messages.some(m=>m.topic===heading))return stop('Письмо с этой темой уже отправлено. Проверь папку получателя, не создавая дубль.')
    const permission=heading===approvalTopic?approval(text):null
    if(heading===approvalTopic&&permission?.time!=='10:00')return invalid('message','Решение должно быть однозначным. Используй шаблон «Публикуем в … в ЧЧ:ММ» и сверь день и время.')
    if(!reply&&!questions[index].test(text)){
      const purpose=['Уточни готовность к пятнице.','Спроси, какие размеры остались.','Запроси разрешение на публикацию витрины.'][index]
      return invalid('message','Оставь один вопрос по образцу. '+purpose+(text.includes('?')?'':' В конце нужен знак «?».'))
    }
    if(reply&&index===0&&!/^(?:к пятнице (?:мы )?готовы|(?:мы )?готовы к пятнице)[.!]?$/i.test(text))return invalid('message','Подтверди срок по шаблону «Готовы к …».')
    if(reply&&index===1&&!/^(?:(?:есть|в наличии|остались|размеры) )?(?:M(?: и |,? )L|L(?: и |,? )M)[.!]?$/i.test(text))return invalid('message','Укажи только два доступных размера латиницей через пробел или союз «и».')
    const msg={from,to,topic:heading,body:text,...permission}
    return {patch:{messages:[...s.messages,msg],sent:heading,opened:''},proof:'sent:'+heading}
  }
  function mailbox(s){
    const msg=s.messages.find(m=>m.topic===(s.opened||s.sent))
    return ['DAYMAYR · почта',[
      ['Письмо',msg?msg.topic+' · '+msg.body:'Нет сообщений'],
      ['Папка',!msg?'Не открыта':s.opened?msg.to.split('@')[0]+' · Входящие':msg.from.split('@')[0]+' · Отправленные → '+msg.to],
      ...addresses.map(a=>[a.split('@')[0],s.messages.filter(m=>m.to===a).length+' вход. · '+s.messages.filter(m=>m.from===a).length+' отпр.'])
    ]]
  }
  const sent=subject=>saw('sent:'+subject)
  const auditDir='~/audit'
  const auditFile=auditDir+'/audit.sh'
  const reportGlob=auditDir+'/audit_report_*.txt'
  const hostCommand='sudo hostnamectl set-hostname '+mailHost
  const zoneQuery='timedatectl show -p Timezone --value'
  const timePattern='%Y-%m-%d_%H-%M-%S'
  const datedPatterns=[timePattern,'%F_%H-%M-%S']
  const sampleReadings=[
    ['hostname -I','192.0.2.46','адрес машины'],
    ['cat /etc/os-release','PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"\nNAME="Debian GNU/Linux"\nVERSION_ID="12"','версия системы'],
    ['nproc','4','число доступных процессоров']
  ]
  const sections=[
    ['Имя хоста','hostname\n'+zoneQuery],
    ['IP-адреса','hostname -I'],
    ['Версия ОС','cat /etc/os-release'],
    ['Процессор','nproc'],
    ['Оперативная память','free -h'],
    ['Дисковое пространство','df -h /'],
    ['Uptime и нагрузка','uptime']
  ]
  const scriptText=s=>[
    '#!/bin/bash','set -eu','stamp=$(date +'+s.pattern+')','{',
    ...sections.flatMap(([label,commands],i)=>[
      ...(i===0?['  # Сверяем имя и часовой пояс']:i===1?['','  # Адреса и версия системы']:i===3?['','  # Ресурсы и нагрузка']:[]),
      '  echo "'+label+'"',...commands.split('\n').map(line=>'  '+line)
    ]),
    '} > "$HOME/audit/audit_report_$stamp.txt"'
  ].join('\n')
  const reportText=r=>[
    sections[0][0],r.host,r.zone,
    sections[1][0],'10.0.2.15 192.168.56.46',
    sections[2][0],'PRETTY_NAME="Ubuntu 24.04 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"',
    sections[3][0],'2',
    sections[4][0],'               total        used        free      shared  buff/cache   available\nMem:           2.9Gi       526Mi       1.6Gi       4.0Mi       792Mi       2.1Gi',
    sections[5][0],'Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda1        20G  5.2G   14G  28% /',
    sections[6][0],' '+r.time+' up 18 min,  1 user,  load average: 0.02, 0.03, 0.01'
  ].join('\n')
  const nameOf=r=>'audit_report_'+r.stamp+'.txt'
  const scriptMode=s=>s.scriptMode||(s.executable?'rwxr--r--':'rw-r--r--')
  const summaryOK=s=>s.confirmed&&s.syntax&&s.executable&&s.reports.length===2&&s.reports[0].stamp!==s.reports[1].stamp&&s.reports[0].host==='mail-01'&&s.reports[0].zone==='Etc/UTC'&&s.reports[1].host===mailHost&&s.reports[1].zone===timezone
  const auditRun=(s,c,editor)=>{
    if(editor){
      const [path,pattern,...rest]=readFields(c)
      if(s.reports.length){
        if(s.readReports.length!==2||!summaryOK(s))return stop('Сначала сравни оба отчёта.')
        const latest=s.reports.at(-1)
        if(path!==latest.host)return invalid('host','Сверь полное имя узла с первым разделом нового отчёта.')
        if(rest.length||pattern!==latest.zone)return invalid('zone','Укажи часовой пояс из нового отчёта. Он записан под именем узла.')
        return {proof:'handover'}
      }
      if(!s.dir||![auditFile,'/home/student/audit/audit.sh'].includes(path)||rest.length)return invalid('file','Сохрани учебный шаблон под именем audit.sh в папке ~/audit.')
      if(!datedPatterns.includes(pattern)&&!['%Y%m%d_%H%M%S','%Y%m%d%H%M%S'].includes(pattern))return invalid('date','В шаблоне нужны дата и время до секунд. Для даты подходят %F или %Y-%m-%d, для времени — %H-%M-%S.')
      if(s.pattern)return stop('Рабочая копия скрипта уже есть. Проверь её перед запуском.')
      return {patch:{pattern}}
    }
    const cmd=c.replace(/^sudo /,'').replaceAll('/home/student/','~/')
    const time=clockRead(cmd,s.local)
    if(time)return time
    if(cmd==='hostname'||cmd==='hostnamectl --static')return {proof:'host',out:s.host}
    if(/^mkdir (?:-p )?~\/audit\/?$/.test(cmd)){
      if(c.startsWith('sudo '))return stop('Папка нужна пользователю student. Создай её без sudo, чтобы он смог записать скрипт.')
      return {patch:{dir:true},proof:'directory'}
    }
    if(cmd==='cat '+auditFile&&s.pattern)return {proof:'source',out:scriptText(s)}
    if(cmd==='bash -n '+auditFile){
      if(!s.pattern)return stop('Сначала сохрани файл скрипта.')
      return {patch:{syntax:true},proof:'syntax',more:'Синтаксис проверен. Теперь разреши владельцу запуск файла.'}
    }
    const chmod=cmd.match(/^chmod (u\+x|\+x|700|750|755) ~\/audit\/audit\.sh$/)
    if(chmod){
      if(!s.pattern)return stop('Сначала подготовь файл в папке аудита.')
      if(!s.syntax)return stop('Сначала проверь синтаксис через `bash -n`. Право запуска пока не выдано.')
      const current=scriptMode(s)
      const modes={'u+x':current.replace(/^rw-/,'rwx'),'+x':current.replace(/(..)./g,'$1x'),700:'rwx------',750:'rwxr-x---',755:'rwxr-xr-x'}
      return {patch:{executable:true,scriptMode:modes[chmod[1]]},proof:'executable'}
    }
    if(cmd===auditFile||cmd==='bash '+auditFile){
      if(c.startsWith('sudo '))return stop('Отчёты нужны в домашней папке student. Для чтения этих сведений sudo не требуется.')
      if(!s.pattern)return stop('Сначала сохрани файл скрипта.')
      if(cmd===auditFile&&!s.executable)return stop('Для прямого запуска нужен флаг x. Проверь синтаксис через `bash -n` и выдай право запуска владельцу.','bash: /home/student/audit/audit.sh: Permission denied')
      if(!s.syntax)return stop('В этом упражнении сначала проверь синтаксис без выполнения через `bash -n`.')
      const more=!s.executable?'Bash прочитал файл и сохранил отчёт. Для прямого запуска выдай владельцу право на выполнение через `chmod u+x`.':undefined
      if(s.reports.length===2)return stop('Оба отчёта уже сохранены. Проверь их имена через `ls -lt ~/audit`. Для чтения исходного и нового снимков используй `cat ~/audit/audit_report_*.txt`.')
      // Повтор в ту же секунду пишет по прежнему имени, второго снимка пока нет.
      if(s.reports.length&&!s.local&&s.host===s.reports[0].host)return {more:more||'Отчёт с той же меткой времени перезаписан. Прочитай его через `cat`.'}
      if(s.reports.length&&(!s.local||s.host!==mailHost))return stop('Первый отчёт уже сохранён. Прочитай его через `cat` и проверь имя и часовой пояс перед повторным запуском.')
      const time=s.local?'11:30:02':'08:30:00'
      const stamp=datedPatterns.includes(s.pattern)?'2026-12-29_'+time.replaceAll(':','-'):'20261229'+(s.pattern.includes('_')?'_':'')+time.replaceAll(':','')
      const record={stamp,time,host:s.host,zone:s.local?timezone:'Etc/UTC'}
      return {more,patch:{reports:[...s.reports,record]}}
    }
    if(cmd===moscow.slice(5)||cmd===hostCommand.slice(5)){
      if(!c.startsWith('sudo '))return admin()
      if(!s.reports.length)return stop('Сначала зафиксируй исходную систему. Иначе сравнивать будет не с чем.')
      return {patch:cmd.startsWith('hostnamectl')?{host:mailHost}:{local:true}}
    }
    if(/^hostnamectl set-hostname /.test(cmd))return stop('У машины полное имя с префиксом mail. Не подставляй адрес ящика или голое имя домена.')
    if(/^timedatectl set-timezone /.test(cmd))return stop('Укажи регион и город с правильным регистром, как в расписании Москвы.')
    const listing=cmd.match(/^ls (?:-lt|-tl|-l -t|-t -l) (.+)$/)?.[1]
    const directory=listing==='~/audit/'||listing==='~/audit'
    if(directory||listing===reportGlob){
      if(!s.dir)return stop('Сначала создай папку аудита.')
      if(!directory&&!s.reports.length)return stop('Отчёта ещё нет. Запусти проверенный скрипт.')
      const row=(mode,body,name)=>'-'+mode+' 1 student student '+new TextEncoder().encode(body+'\n').length+' Dec 29 '+(s.local?'11':'08')+':30 '+name
      const rows=[...s.reports].reverse().map(r=>row('rw-r--r--',reportText(r),nameOf(r)))
      if(directory&&s.pattern)rows.push(row(scriptMode(s),scriptText(s),'audit.sh'))
      return {proof:directory&&!s.reports.length?'directory':'files',out:rows.join('\n')}
    }
    const read=cmd.match(/^(cat|diff(?: -u)?) (~\/audit\/audit_report_\S+(?: \S+)?)$/)
    if(!read)return
    // В явном списке важен порядок аргументов, в том числе для знаков в diff.
    const [,action,paths]=read
    const rows=paths===reportGlob?s.reports:paths.split(' ').map(path=>s.reports.find(r=>auditDir+'/'+nameOf(r)===path))
    if(!rows.length||rows.includes(undefined))return stop('Нет такого отчёта. Сверь имя и дату в выводе ls -lt.')
    if(action==='cat'){
      const out=rows.map(reportText).join('\n')
      if(s.reports.length===1)return {out,proof:'before'}
      const readReports=[...new Set([...s.readReports,...rows.map(nameOf)])]
      return {out,patch:{readReports},proof:readReports.length===2?'both':rows.includes(s.reports[0])?'before':'one',more:'Прочитан один отчёт. Выведи также второй файл.'}
    }
    if(!summaryOK(s)||rows.length!==2||rows[0]===rows[1])return stop('Для сравнения нужны два разных отчёта со старыми и новыми параметрами.')
    const [old,now]=rows
    const out=action==='diff -u'?'--- '+nameOf(old)+'\n+++ '+nameOf(now)+'\n@@ -1,5 +1,5 @@\n Имя хоста\n-'+old.host+'\n-'+old.zone+'\n+'+now.host+'\n+'+now.zone+'\n IP-адреса\n 10.0.2.15 192.168.56.46\n@@ -18,2 +18,2 @@\n Uptime и нагрузка\n- '+old.time+' up 18 min,  1 user,  load average: 0.02, 0.03, 0.01\n+ '+now.time+' up 18 min,  1 user,  load average: 0.02, 0.03, 0.01':
      '2,3c2,3\n< '+old.host+'\n< '+old.zone+'\n---\n> '+now.host+'\n> '+now.zone+'\n19c19\n< '+reportText(old).split('\n').at(-1)+'\n---\n> '+reportText(now).split('\n').at(-1)
    return {proof:'difference',bad:true,out,patch:{readReports:s.reports.map(nameOf)}}
  }

  // Запись и её подтверждение делят одну старую закладку. Повторный запуск
  // после прерванной строки перезаписал бы снимок с той же меткой времени.
  function auditPair(step,changed,first,text,hint){
    const [,proof]=step.cmd.split(' && ')
    return {...step,oneAtATime:true,example:s=>changed(s)
      ?{cmd:proof,text,hint,parts:step.parts?.slice(-1)}
      :{cmd:step.cmd,text:first,hint:step.hint,parts:step.parts?.slice(0,-1)}}
  }
  const mail={
    prompt:s=>s.audit?'student@'+s.host+':~':'student@mail-lab:~',
    start:{audit:false,live:false,accounts:false,web:false,sent:'',opened:'',confirmed:false,messages:[],readings:[],dir:false,pattern:'',syntax:false,executable:false,reports:[],readReports:[],host:'mail-01',local:false},
    complete:['stalwart','stalwart.service',mailHost,'/opt/roundcube/config/config.inc.php','~/audit/',auditFile,'Europe/Moscow'],
    panels:s=>s.audit?[
      ['mail-01 · отдельная машина',[
        ['Имя хоста',s.host,s.reports.length>0&&s.host!==mailHost],
        ['Часовой пояс',s.local?timezone:'Etc/UTC',s.reports.length>0&&!s.local],
        ['Аудит',s.executable&&s.syntax?'Можно запускать':s.syntax?'Для прямого запуска нужен x':s.pattern?'Проверь скрипт':s.dir?'Каталог создан':'Нет скрипта',!s.executable||!s.syntax]
      ]],
      ['DAYMAYR · отчёты',[
        ['Снимки',s.reports.length+' из 2',s.executable&&s.reports.length!==2],
        ['До',s.reports.length?s.reports[0].host+' · '+s.reports[0].zone:'Не сохранён'],
        ['После',s.reports.length===2?s.reports[1].host+' · '+s.reports[1].zone:'Не сохранён',s.local&&s.host===mailHost&&!summaryOK(s)],
        ...(s.reports.length?[['mail-lab','Debian 12 · 4 процессора'],['mail-01','Ubuntu 24.04 · 2 процессора']]:[])
      ]]
    ]:[
      ['mail-lab · только внутри модели',[
        ['Stalwart',s.live?'Активен':'Остановлен',!s.live],
        ['Ящики',s.accounts?'Три локальных ящика':'Не созданы',s.live&&!s.accounts],
        ['Roundcube',s.web?'IMAP и SMTP настроены':'Ждёт настройки',s.accounts&&!s.web],
        ['Внешняя отправка','Отключена']
      ]],
      s.confirmed?['mail-lab · замеры перед переходом',sampleReadings.map(([cmd,value,label])=>[
        label,s.readings.includes(cmd)?value.split('\n')[0]:'Нет замера',!s.readings.includes(cmd)
      ])]:mailbox(s)
    ],
    run(s,c,editor){
      if(s.audit)return auditRun(s,c,editor)
      if(editor){
        if(!c.includes('|'))return
        const values=readFields(c)
        if(values.length===4&&!s.web){
          if(!s.live)return stop('Сначала запусти локальную почтовую службу.')
          if(s.accounts){
            if(values[0]!==mailSettings[0])return invalid('in','Проверь IMAP. Входящие читают на 993, TLS начинается сразу, в Roundcube это ssl://.')
            if(values[1]!==mailSettings[1])return invalid('out','Проверь SMTP. Для порта 587 нужен STARTTLS с префиксом tls://.')
            if(values[2]!==mailHost)return invalid('name','Сверь имя сервера с именем в сертификате.')
            if(!yes(values[3]))return invalid('verify','Оставь проверку сертификата включённой.')
            return {patch:{web:true}}
          }
          if(values[0]!==domain)return invalid('domain','Имя сервера и домен ящиков различаются. Проверь домен сотрудников.')
          const bad=values.slice(1).findIndex((v,i)=>v+'@'+domain!==addresses[i])
          if(bad!==-1)return invalid(['one','two','three'][bad],'Сверь логин с ролью в подписи поля. Укажи только часть адреса до @.')
          return {patch:{accounts:true}}
        }
        return localMessage(s,c)
      }
      const cmd=c.replace(/^sudo /,'')
      if(cmd==='hostname')return {proof:'host',out:mailHost}
      const sample=sampleReadings.find(row=>row[0]===cmd)
      if(sample){
        const readings=[...new Set([...s.readings,cmd])]
        const remaining=sampleReadings.filter(row=>!readings.includes(row[0])).map(row=>row[2])
        return {out:sample[1],patch:{readings},proof:'sample',more:remaining.length?'Осталось проверить — '+remaining.join(', ')+'.':''}
      }
      const dns=cmd.replace(/ mail\.daymayr\.test\.?(?= |$)/i,' '+mailHost)
      if(dns==='nslookup '+mailHost)return {proof:'dns',out:'Server: 192.0.2.53\nAddress: 192.0.2.53#53\n\nNon-authoritative answer:\nName: '+mailHost+'\nAddress: 192.0.2.46'}
      if(dns==='dig +short '+mailHost||dns==='dig '+mailHost+' +short'||dns==='host '+mailHost)return {proof:'dns',out:cmd.startsWith('host')?mailHost+' has address 192.0.2.46':'192.0.2.46'}
      if(/^systemctl is-active stalwart(?:\.service)?$/.test(cmd))return {proof:s.live?'active':'inactive',bad:!s.live,out:s.live?'active':'inactive'}
      if(/^systemctl (?:enable --now|--now enable|start) stalwart(?:\.service)?$/.test(cmd)){
        if(!c.startsWith('sudo '))return admin()
        return {patch:{live:true},out:cmd.includes('enable')&&!s.live?'Created symlink /etc/systemd/system/multi-user.target.wants/stalwart.service → /etc/systemd/system/stalwart.service.':''}
      }
      const ports=cmd.match(/^ss ((?:-[ltnp]+ )*-[ltnp]+) *\| *grep (['"]?)stalwart\2$/)
      if(ports&&[...'ltnp'].every(flag=>ports[1].includes(flag))){
        if(!c.startsWith('sudo '))return admin()
        return s.live?{proof:'ports',out:[8801,993,587].map((port,i)=>'LISTEN 0 128 127.0.0.1:'+port+' 0.0.0.0:* users:(("stalwart",pid=611,fd='+(10+i)+'))').join('\n')}:{bad:true,proof:'absent'}
      }
      if(cmd.startsWith('curl ')){
        const args=cmd.slice(5).split(' '),flags=args.filter(a=>a.startsWith('-'))
        if(flags.length!==args.length-1||!args.some(a=>/^http:\/\/(?:127\.0\.0\.1|localhost):8846\/?$/.test(a)))return
        if(!flags.every(a=>/^(-[4sSI]+|--head|--silent|--show-error|--ipv4)$/.test(a))||!flags.some(a=>a==='--head'||a.includes('I')))return
        return s.web?{proof:'web',out:'HTTP/1.1 200 OK\nServer: nginx\nContent-Type: text/html; charset=UTF-8'}:
          stop('Сначала заверши настройку Roundcube.','HTTP/1.1 503 Service Temporarily Unavailable')
      }
    },
    steps:[
      goal('Почему письма не уходят','Амина ждёт подтверждения старта продаж DAYMAYR. В изолированной модели mail-lab пакеты и сертификат подготовлены. Проверь одним словом состояние службы stalwart.','systemctl is-active stalwart','Спроси `systemctl`, активна ли служба прямо сейчас.',(s,p)=>['inactive','active'].includes(p),{
        beforeChange:{live:'До запуска проверь текущее состояние stalwart. Иначе потеряешь исходный признак сбоя.'}
      }),
      show('Проверь имя сервера','Убедись, что учебный DNS знает mail.daymayr.test. Адрес 192.0.2.46 существует только в симуляторе. Адреса сотрудников будут короче.','nslookup '+mailHost,[['nslookup','запрос к службе имён'],[mailHost,'имя узла'],['Address','сначала адрес DNS, ниже адрес запрошенного узла']],saw('dns')),
      goal('Запусти почту','Запусти подготовленную службу Stalwart, которая принимает и хранит почту. Проверь её текущее состояние повторно.','sudo systemctl start stalwart && systemctl is-active stalwart','Воспользуйся действием `start`, затем `is-active`.',(s,p)=>s.live&&p==='active'),
      show('Только местные порты','Сверь, куда может подключиться Roundcube, веб-клиент для чтения и отправки. Служба слушает только петлю 127.0.0.1 на этой машине.','sudo ss -ltnp | grep stalwart',[['ss -ltnp','слушающие TCP-порты с номерами и процессами'],['grep stalwart','оставить службу почты'],['993 и 587','IMAP для чтения и SMTP для отправки'],['8801','внутреннее управление сервером']],saw('ports')),
      show('Три ящика','В редакторе Stalwart создай домен и три ящика для директора, продаж и менеджера. Внешняя доставка отключена. Учебные секреты назначаются отдельно, не вводи пароли.','daymayr.test|director|sales|manager',[['daymayr.test','часть адреса после @'],['director, sales и manager','части адресов до @'],['mail.daymayr.test','имя узла, не домен ящиков']],s=>s.accounts,{groups:[[0,'Адрес после @'],[1,'Имена до @']],values:()=>[domain,'','',''],form:[['domain','Домен'],['one','Логин директора'],['two','Логин продаж'],['three','Логин менеджера']]}),
      show('Свяжи Roundcube со Stalwart','В редакторе Roundcube задай входящие и отправку на локальной машине. Доверенный сертификат уже задан. Проверку имени и сертификата оставь включённой.',mailSettings.join('|'),[['ssl://127.0.0.1:993','IMAP, TLS с начала соединения'],['tls://127.0.0.1:587','SMTP, переход на TLS через STARTTLS'],['peer_name','имя узла из сертификата'],['verify_peer','проверять сертификат сервера']],s=>s.web,{groups:[[0,'Чтение и отправка'],[2,'Проверка подлинности сервера']],values:()=>['','',mailHost,''],form:[['in','imap_host'],['out','smtp_host'],['name','peer_name'],['verify','Проверять сертификат · да / нет']]}),
      goal('Проверка веб-входа','Проверь заголовки страницы входа внутри mail-lab. Nginx принимает запросы на 127.0.0.1, порт 8846. Ответ HTTP ещё не означает, что письма доставляются.','curl -I http://127.0.0.1:8846/','Запроси только заголовки через `curl`. Обязательно укажи порт после адреса.',saw('web')),
      show('Вопрос директора','В модели Roundcube отправь продавцам вопрос о пятнице. Адреса только учебные. Сначала увидишь копию в «Отправленных» директора.',director+'|'+sales+'|Старт продаж|Успеем открыть продажи к пятнице?',[['Отправитель','вход в выбранный учебный ящик'],['Кому','полный адрес внутри daymayr.test'],['Старт продаж','тема для поиска ответа'],['Текст','короткий вопрос о пятнице']],sent(subjects[0]),{...compose,values:()=>[director,'','','']}),
      show('Докажи получение','Перейди в ящик продаж и открой входящее письмо директора. Одной копии в «Отправленных» недостаточно.',sales+'|Входящие|Старт продаж',[['sales@daymayr.test','учётная запись адресата'],['Входящие','проверка полученной почты'],['Старт продаж','тема из первого письма']],saw('in:Старт продаж'),{form:receiptForm}),
      goal('Ответ отдела','Ответь директору из открытого письма. Выбери ящик получателя и подтверди готовность к пятнице по шаблону «Готовы к …». Roundcube подставит адрес директора и добавит Re: к теме.','sales|Готовы к пятнице.','Выбери логин продавцов и укажи согласованный день в ответе.',sent('Re: '+subjects[0]),{form:replyForm}),
      alone('Запрос на склад','Продажи подтвердили директору срок. Теперь узнай у менеджера, какие размеры остались. Напиши с адреса отдела короткий вопрос с темой «Размеры в наличии».',sales+'|'+manager+'|Размеры в наличии|Какие размеры остались?','От sales к manager внутри daymayr.test. Тренажёр понимает короткие вопросы вроде «Какие размеры остались?» и «Что есть в наличии по размерам?».',sent(subjects[1]),compose),
      alone('Ответ менеджера','Открыто входящее письмо об остатках. Выбери ящик, из которого нужно ответить продавцам. У менеджера есть размеры M и L. Укажи только размеры латиницей через пробел.','manager|M L','На вопрос отвечает получатель. Адрес продавцов и тему подставит Roundcube.',sent('Re: '+subjects[1]),{form:replyForm,set:{opened:subjects[1]}}),
      alone('Запрос разрешения','Остатки у менеджера. Теперь он просит у директора разрешение на публикацию. Расставь адреса и тему «Витрина готова». Вопрос в черновике можно переформулировать.',manager+'|'+director+'|Витрина готова|'+publishQuestion,'Отправитель manager, получатель director. Вопрос в черновике — «'+publishQuestion+'»',sent(subjects[2]),{...compose,values:()=>['','','',publishQuestion]}),
      alone('Подтверждение времени','На запрос менеджера ответь от имени директора. Коротко и однозначно разреши публикацию в пятницу в 10:00. Тему и адрес менеджера подставит Roundcube.','director|Публикуем в пятницу в 10:00.','Подойдут фразы «Публикуем в … в ЧЧ:ММ» и «В … в ЧЧ:ММ разрешаю публикацию». Укажи день и время из поручения.',sent(approvalTopic),{form:replyForm,set:{opened:subjects[2]}}),
      alone('Сверь у получателя','В ящике manager открой входящий ответ про готовую витрину. Проверь, что ответ лежит именно у получателя.',manager+'|Входящие|'+approvalTopic,'Ищи ответ с префиксом Re: во входящих менеджера.',(s,p)=>s.messages.length===6&&p==='in:'+approvalTopic,{form:receiptForm}),
      alone('Что передать смене','Посмотри на открытое письмо. Какое решение принял директор и на какое время? Передай оба значения дежурному.','разрешено|10:00','Возьми решение и время из текста письма во входящих. Тема сама по себе ничего не разрешает.',saw('decision'),{form:[['decision','Публикация · разрешено / запрещено'],['time','Время · ЧЧ:ММ']]}),
      sequential(show('Откуда взять замеры','Письмо получено. Перед запуском зафиксируй параметры mail-lab для сравнения с новым сервером. Вводи по одной команде. Отметки в панели покажут, что осталось проверить.',sampleReadings.map(r=>r[0]).join(' && '),sampleReadings.map(([cmd,,label])=>[cmd,label]),(s,p)=>s.confirmed&&p==='sample'&&s.readings.length===sampleReadings.length),[
          [s=>s.readings.includes('hostname -I'),'Разрешение получено. До запуска сравни две машины. Для начала узнай адрес текущей mail-lab.',[0]],
          [s=>s.readings.includes('cat /etc/os-release'),'На той же машине проверь версию системы. В файле найди строку PRETTY_NAME.',[1]],
          [s=>s.readings.includes('nproc'),'Осталось сверить, сколько процессоров доступно на mail-lab. Сохрани число для сравнения с новым сервером.',[2]]
        ]),
      goal('Другая машина','До открытия проверь, верны ли имя и время на будущем почтовом сервере mail-01. Иначе в отчётах легко перепутать машину и час запуска. Подготовь каталог audit в домашней папке.','mkdir -p ~/audit','Работай под student. Используй `mkdir` с домашним путём.',(s,p)=>s.dir&&p==='directory',{set:{audit:true}}),
      show('Скрипт аудита','В редакторе есть шаблон аудита. Сохрани его как audit.sh в новой папке и укажи формат даты для имени отчёта. Секунды помогают различить два запуска.',auditFile+'|'+timePattern,[['~/audit/audit.sh','путь к скрипту пользователя student'],['%Y-%m-%d','год, месяц и число, краткая запись — %F'],['%H-%M-%S','часы, минуты и секунды'],['audit_report_','начало имени отчёта в шаблоне']],s=>!!s.pattern,{form:[['file','Сохранить шаблон в файл'],['date','Формат для date после знака +']]}),
      goal('Что соберёт скрипт','Прочитай скрипт до запуска. Здесь `set -eu` прервёт работу при ошибке или незаданной переменной. В первом разделе найди две команды для имени и часового пояса. Проследи, куда записывается весь блок.','cat '+auditFile,'Прочитай через `cat`. В stamp записана дата для имени отчёта. Знак > после } направляет все семь разделов в файл.',saw('source')),
      auditPair(goal('Разреши запуск','Проверь синтаксис файла без выполнения. Только при успехе разреши владельцу запускать скрипт напрямую. Bash может прочитать файл и без права запуска.','bash -n '+auditFile+' && chmod u+x '+auditFile,'У Bash есть `-n` для проверки. Право запуска владельцу добавляет `chmod u+x`.',(s,p)=>s.executable&&s.syntax&&p==='executable'),s=>s.syntax,
        'Проверь синтаксис файла без выполнения. Пока Bash читает скрипт как текст, право запуска не требуется.',
        'Синтаксис проверен. Теперь разреши владельцу запускать файл напрямую.','Добавь владельцу право x через chmod.'),
      auditPair(goal('Снимок до изменений','Под student запусти audit.sh и прочитай отчёт. Если уже запускал скрипт через Bash, прочитай готовый файл. Проверь старое имя и часовой пояс.',auditFile+' && cat '+reportGlob,'После запуска выведи через `cat` файлы с началом имени audit_report_ и окончанием .txt в ~/audit.',(s,p)=>s.executable&&s.reports[0]?.host==='mail-01'&&s.reports[0].zone==='Etc/UTC'&&['before','both'].includes(p)),s=>s.reports.length>0,
        'Под student запусти audit.sh. Первый снимок сохранит имя и часовой пояс до изменений.',
        'Отчёт уже есть. Прочитай его, найди исходные имя и часовой пояс. По системе и числу процессоров сверь, что это mail-01.',
        'Прочитай через cat файлы audit_report_*.txt из ~/audit. Для проверки достаточно чтения.'),
      auditPair(alone('Часы сервера','Приведи время mail-01 к часовому поясу магазина и проверь результат. Магазин работает по Москве.',moscow+' && '+zoneQuery,'Вспомни `timedatectl` и пояс Europe/Moscow. Повтори запрос времени.',(s,p)=>s.local&&p==='clock'),s=>s.local,
        'Приведи время mail-01 к часовому поясу магазина. Магазин работает по Москве.',
        'Настройка сохранена. Запроси текущее имя часового пояса у самой системы.','У timedatectl запроси свойство Timezone или покажи состояние часов.'),
      auditPair(show('Имя почтового узла','Установи полное имя почтового сервера на учебной машине и сверь его. Изменение имени хоста само по себе не создаёт запись DNS.',hostCommand+' && hostname',[['hostnamectl set-hostname','задать имя системы'],[mailHost,'полное имя хоста'],['hostname','показать текущее имя']],(s,p)=>s.host===mailHost&&p==='host'),s=>s.host===mailHost,
        'Установи полное имя почтового узла на учебной машине. Изменение имени хоста само по себе не создаёт запись DNS.',
        'Проверь, как теперь называется сама машина. Сверь ответ с именем сервера в сертификате.','Запроси имя системы через hostname.'),
      auditPair(alone('Второй снимок','В модели прошло две секунды. Повтори аудит и покажи файлы отчётов от нового к старому. Метки в именах различаются ещё и на три часа из-за смены часового пояса.',auditFile+' && ls -lt '+reportGlob,'Запусти тот же файл. Используй `ls -lt` с шаблоном имён отчётов.',(s,p)=>summaryOK(s)&&p==='files'),s=>s.reports.length===2,
        'В модели прошло две секунды. Повтори аудит после изменения имени и часового пояса.',
        'Оба файла сохранены. Покажи их от нового к старому. Метки в именах различаются ещё и на три часа из-за смены часового пояса.',
        'Используй ls -lt и шаблон имён отчётов в ~/audit.'),
      alone('Сверь изменения','Сравни оба отчёта. Прочитай оба файла вместе, по одному или покажи различия. В первом разделе найди, что изменилось после настройки сервера.','cat '+reportGlob,'Оба имени начинаются с audit_report_. У `diff` код 1 означает, что файлы различаются. Для этой проверки это ожидаемый результат.',(s,p)=>summaryOK(s)&&s.readReports.length===2&&['both','difference'].includes(p)),
      alone('Данные для смены','Какой узел готов к запуску и в каком часовом поясе он работает? Передай смене оба значения из нового отчёта.','mail.daymayr.test|Europe/Moscow','Обе строки под «Имя хоста» нужны из нового снимка. В diff -u знак + указывает на второй файл в команде.',saw('handover'),{form:[['host','Имя узла после настройки'],['zone','Часовой пояс после настройки']]})
    ],
    end:['Публикация согласована, аудит завершён','Менеджер получил разрешение на пятницу, 10:00. Мы проверили доставку внутри домена. На mail-01 в новом отчёте видны полное имя и московский пояс. Сохрани оба снимка для сравнения.']
  }
  return {8:voice,9:pbx,30:mail}
}