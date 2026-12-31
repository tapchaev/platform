export default function chapter06(){
  const fail=(error,out='')=>({error,out})
  const noPipe=()=>fail('В этом тренажёре конвейеры не выполняются. Запроси вывод одной команды без |.')
  const seen=key=>(s,p)=>p===key
  // Повторное чтение тех же данных не меняет панель и не отменяет результат перед &&.
  const observation=(s,key,value=true)=>s[key]===value?undefined:{[key]:value}
  const show=(name,text,cmd,parts,pass,options)=>({name,text,cmd,parts,pass,help:'show',...options})
  const goal=(name,text,cmd,hint,pass,options)=>({name,text,cmd,hint,pass,help:'goal',...options})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const edit=(...labels)=>labels.map((label,i)=>['field'+i,label])
  const fieldError=(i,error)=>({error,field:'field'+i})
  const prompt=s=>'student@'+s.machine+':~'
  const client={machine:'client-01'},net={machine:'net-01'}
  const dnsIP='192.168.56.53',zone='game.test',reverse='56.168.192.in-addr.arpa'
  const forwardPath='/etc/bind/zones/db.game.test',reversePath='/etc/bind/zones/db.192.168.56'
  const studioPath='/etc/bind/zones/db.studio.test'
  const hosts={ns:53,portal:10,game1:21}
  const ip=name=>'192.168.56.'+hosts[name]
  const fqdn=name=>name+'.'+zone+'.'

  // В двух уроках запрос идёт прямо к одному BIND. Локальный hosts сюда не попадает.
  function query(records,c){
    // У имён DNS регистр не важен, у ключей утилит важен: host -T и -t различаются.
    const [tool,...words]=c.split(' ')
    if(!['dig','host','nslookup'].includes(tool))return null
    let server,q,type='',tcp=false,short=false,recurse=true
    if(tool==='dig'){
      for(let i=0;i<words.length;i++){
        const w=words[i]
        if(w.startsWith('@')&&!server)server=w.slice(1)
        else if(w==='-t'&&!type&&/^(a|ptr|soa|ns)$/i.test(words[i+1]))type=words[++i].toLowerCase()
        else if(w==='+short')short=true
        else if(w==='+tcp'||w==='+vc')tcp=true
        else if(w==='+norecurse')recurse=false
        else if(w==='-x'&&!q&&!type){
          type='ptr';q=words[++i]
          if(!/^\d+\.\d+\.\d+\.\d+$/.test(q))return fail('После -x нужен сам IPv4. Полное имя обратной зоны запрашивают с типом PTR без -x.')
        }
        else if(/^(a|ptr|soa|ns)$/i.test(w)&&!type)type=w.toLowerCase()
        else if(!q&&!/^[-+@]/.test(w))q=w
        else return null
      }
    }else{
      if(tool==='host'){
        while(words[0]?.startsWith('-')){
          const option=words.shift()
          if(option==='-T')tcp=true
          else if(option==='-t'&&!type&&/^(a|ptr)$/i.test(words[0]))type=words.shift().toLowerCase()
          else return null
        }
      }
      if(tool==='nslookup'&&/^-type=(a|ptr)$/i.test(words[0]))type=words.shift().split('=')[1].toLowerCase()
      if(words.length>2)return null
      q=words[0]
      server=words[1]
      if(!type&&/^\d+\.\d+\.\d+\.\d+$/.test(q))type='ptr'
    }
    if(server!==dnsIP)return fail('Запрашивай именно net-01 (192.168.56.53). У dig сервер идёт после @, у nslookup и host он последний.')
    if(!q)return fail('Укажи полное имя или адрес для обратного поиска.')
    q=q.toLowerCase().replace(/\.$/,'')
    type=type||'a'
    if(!['a','ptr','soa','ns'].includes(type))return null
    const ptr=type==='ptr',top=type==='soa'||type==='ns'
    const name=Object.keys(hosts).find(h=>ptr?(q===ip(h)||q===hosts[h]+'.'+reverse):q===h+'.'+zone)
    if(top?(tool!=='dig'||q!==zone):(!name||ptr&&name==='ns'))return fail('Сверь имя и направление. В этой сети есть ns, portal и game1 в зоне game.test, обратные записи готовим для .10 и .21.')
    if(tool==='dig'&&ptr&&q===ip(name)&&!words.includes('-x'))return fail('Для IP нужен ключ `-x`. Без него dig не развернёт адрес в имя обратной зоны.')
    const owner=top?zone+'.':ptr?hosts[name]+'.'+reverse+'.':fqdn(name)
    const exists=top||name==='ns'||records[name]
    const value=type==='soa'?'ns.game.test. admin.game.test. '+records.a+' 600 60 86400 60':
      type==='ns'?fqdn('ns'):ptr?fqdn(name):ip(name)
    const proof=exists?(top?type+(short?'-short':recurse?'-rd':''):(ptr?'ptr-':'a-')+name+(tcp?'-tcp':'')):
      short?'empty':(ptr?'missing-ptr-':'missing-')+name
    // NXDOMAIN — полученный ответ. В отличие от host и nslookup, dig завершился успешно.
    const result={proof,bad:!exists&&tool!=='dig'}
    if(type==='soa'&&(short||recurse))result.more=short?'Убери +short, чтобы увидеть флаги ответа.':'Флаг aa есть, но rd означает запрос рекурсии. Отключи её ключом +norecurse.'
    if(ptr&&exists)result.patch={ptr:ip(name)+' → '+value}
    if(tool==='dig'){
      const head=';; ->>HEADER<<- opcode: QUERY, status: '+(exists?'NOERROR':'NXDOMAIN')+
        '\n;; flags: qr aa'+(recurse?' rd':'')+'; QUERY: 1, ANSWER: '+Number(!!exists)+', AUTHORITY: '+Number(!exists)+', ADDITIONAL: 1'
      return {...result,out:short?(exists?value:''):head+'\n;; QUESTION SECTION:\n;'+owner+' IN '+type.toUpperCase()+
        (exists?'\n;; ANSWER SECTION:\n'+owner+' 60 IN '+type.toUpperCase()+' '+value:'')+
        '\n;; SERVER: '+dnsIP+'#53('+dnsIP+') ('+(tcp?'TCP':'UDP')+')'}
    }
    const header=tool==='nslookup'?'Server: '+server+'\nAddress: '+server+'#53\n\n':'Using domain server:\nName: '+server+'\nAddress: '+server+'#53\nAliases:\n\n'
    return {...result,out:header+(!exists?(tool==='nslookup'?'** server can\'t find '+q+': NXDOMAIN':'Host '+q+' not found: 3(NXDOMAIN)'):
      ptr?owner.slice(0,-1)+(tool==='host'?' domain name pointer ':' name = ')+value:
      tool==='host'?q+' has address '+value:'Name: '+q+'\nAddress: '+value)}
  }

  const zoneFields=edit('Прямая зона · serial','A · имя и адрес','Обратная зона · serial','PTR · полное имя с точкой')
  const zoneGroups=[[0,'Прямая зона · имя → адрес'],[2,'Обратная зона · адрес → имя']]
  function recordsForm(s,c){
    const fields=c.trim().split('|').map(x=>x.trim())
    if(fields.length!==4)return fail('Нужны два номера версий и две полные строки записей.')
    // +1 — действие редактора. В файлы зон всегда попадают числа.
    const [,lineA,,lineR]=fields
    const serial=(value,old)=>value==='+1'?String(old+1):value
    const a=serial(fields[0],s.live.a),r=serial(fields[2],s.live.r)
    const newer=(v,old)=>/^[0-9]{1,10}$/.test(v)&&+v<=4294967295&&+v>old&&+v-old<2147483648
    if(!newer(a,s.live.a))return fieldError(0,'Сейчас версия прямой зоны — '+s.live.a+'. Увеличь её. В редакторе можно ввести +1.')
    const match=/^(portal|game1)(?:\.game\.test\.)?\s+(?:IN\s+)?A\s+(\S+)$/i.exec(lineA)
    if(!match)return fieldError(1,'В прямой зоне укажи короткое имя, тип A и IPv4. Перед типом можно добавить класс IN. Полное имя заканчивается точкой.')
    const name=match[1].toLowerCase()
    if(name==='game1'&&!s.live.portal)return fieldError(1,'Сначала опубликуй адрес портала. Для стенда будет отдельное изменение, когда портал уже отвечает.')
    if(s.live[name])return fieldError(1,'Эта пара записей уже опубликована. Сверь имя и адрес нового узла.')
    if(match[2]!==ip(name))return fieldError(1,'Адрес в A расходится с заявкой для '+name+'. Проверь все четыре числа, особенно последнее.')
    if(!newer(r,s.live.r))return fieldError(2,'Сейчас версия обратной зоны — '+s.live.r+'. Увеличь её независимо от прямой. Можно ввести +1.')
    const back=/^(\d+)(?:\.56\.168\.192\.in-addr\.arpa\.)?\s+(?:IN\s+)?PTR\s+(\S+)$/i.exec(lineR)
    if(!back||back[1]!==String(hosts[name]))return fieldError(3,'Слева в PTR нужен последний октет того же адреса. Подсеть уже указана в имени обратной зоны.')
    if(!back[2].endsWith('.'))return fieldError(3,'Без конечной точки BIND добавит к имени ещё и суффикс обратной зоны. Исправь полное имя.')
    if(back[2].toLowerCase()!==fqdn(name))return fieldError(3,'PTR должен возвращать то самое имя из прямой зоны, включая game.test и точку.')
    if(s.disk[name]&&+a===s.disk.a&&+r===s.disk.r)return {out:'Обе строки и версии уже записаны.'}
    const disk={...s.disk,[name]:true,a:+a,r:+r}
    return {patch:{disk,config:false,forward:false,reverse:false},
      out:'db.game.test v'+disk.a+'  ·  '+name+' IN A '+ip(name)+'\ndb.192.168.56 v'+disk.r+'  ·  '+hosts[name]+' IN PTR '+fqdn(name)}
  }
  const bothZones=s=>s.config&&s.forward&&s.reverse&&(!s.studio||s.studioChecked)
  const published=name=>s=>!!s.live[name]&&s.live.a===s.disk.a&&s.live.r===s.disk.r
  // Правка файлов сбрасывает проверки. До следующей смены машины достаточно
  // результатов для текущей пары версий, даже если цепочку завершил запрос статуса.
  function nextZoneStep(s,n){
    let i=n+1
    for(const step of dns.steps.slice(i)){
      if(step.set||step.form||!step.pass(s,''))break
      i++
    }
    if(i>n+1)return i
  }
  function bind(s,c,form){
    if(!form&&c.includes('|'))return noPipe()
    if(!form&&/^[а-яё]/i.test(c))return null
    if(s.machine==='client-01'&&!/^(?:sudo )?(?:dig|host|nslookup) /.test(c))return fail('Здесь открыт клиент для запросов DNS. Файлы BIND находятся на net-01.')
    if(form&&s.studioDraft){
      const [type,file,address,...extra]=c.split('|').map(v=>v.trim())
      if(!/^(primary|master)$/i.test(type))return fieldError(0,'Основная зона хранит записи в своём файле. Возьми тип из объявления game.test.')
      if(file!==studioPath)return fieldError(1,'В file нужен полный путь к файлу зоны studio.test без кавычек.')
      if(extra.length||!/^ns(?:\.studio\.test\.)?\s+(?:IN\s+)?A\s+192\.168\.56\.53$/i.test(address))return fieldError(2,'В файле студии нужна запись IPv4 для её собственного сервера имён ns. Укажи адрес net-01.')
      return {patch:{studio:true,studioChecked:false,config:false},out:'studio.test · сохранено на диске'}
    }
    if(form)return recordsForm(s,c)
    const command=c.replace(/^sudo /,'')
    if(/^(dig|nslookup|host) /.test(command)){
      const answer=query(s.live,command)
      // На сервере объясняем отсутствие записей, которые ещё не опубликованы.
      if(answer?.proof?.startsWith('missing-')&&s.machine==='net-01')
        answer.more='Пока сервер отвечает NXDOMAIN. Сверь версии зон на диске и в памяти.'
      if(answer?.bad&&s.machine==='net-01')return fail('Сервер не нашёл запись. Сверь имя и версии зон в памяти.',answer.out)
      return answer
    }
    if(/^systemctl is-active (named|bind9)(\.service)?$/.test(command))return {out:'active',proof:'named',patch:observation(s,'namedSeen')}
    if(command==='cat /etc/bind/named.conf.local')return {proof:'zones',out:
      'zone "'+zone+'" { type primary; file "'+forwardPath+'"; };\nzone "'+reverse+'" { type primary; file "'+reversePath+'"; };'+
      (s.studio?'\nzone "studio.test" { type primary; file "'+studioPath+'"; };':'')}
    if(command==='cat '+studioPath&&s.studioDraft)return {out:'$TTL 60\n@ IN SOA ns.studio.test. admin.studio.test. ( 1 600 60 86400 60 )\n@ IN NS ns.studio.test.'+
      (s.studio?'\nns IN A '+dnsIP:'')}
    if(command==='cat '+forwardPath||command==='cat '+reversePath){
      const direct=command.endsWith('game.test')
      const lines=['$TTL 60','@ IN SOA ns.game.test. admin.game.test. ( '+(direct?s.disk.a:s.disk.r)+' 600 60 86400 60 )','@ IN NS ns.game.test.']
      if(direct)lines.push('ns IN A '+dnsIP)
      for(const h of ['portal','game1'])if(s.disk[h])lines.push(direct?h+' IN A '+ip(h):hosts[h]+' IN PTR '+fqdn(h))
      return {out:lines.join('\n'),proof:direct?'read-a':'read-ptr',patch:direct?observation(s,'zoneRead'):undefined}
    }
    const loaded=(z,n)=>'zone '+z+'/IN: loaded serial '+n
    if(/^named-checkconf( -z)?( \/etc\/bind\/named\.conf)?$/.test(command)){
      if(!command.includes(' -z'))return {out:'',proof:'syntax'}
      return {patch:observation(s,'config'),out:loaded(zone,s.disk.a)+'\n'+loaded(reverse,s.disk.r)+(s.studio?'\n'+loaded('studio.test',1):''),proof:'config'}
    }
    if(command.startsWith('named-checkzone ')){
      const [,z,file,...rest]=command.split(' ')
      if(rest.length||!z||!file)return fail('Нужна пара из имени зоны и пути к её файлу.')
      if(s.studio&&z.replace(/\.$/,'')==='studio.test'&&file===studioPath)
        return {patch:observation(s,'studioChecked'),out:loaded('studio.test',1)+'\nOK',proof:'studio'}
      const direct=z.replace(/\.$/,'')===zone
      if(!direct&&z.replace(/\.$/,'')!==reverse||file!==(direct?forwardPath:reversePath))return fail('Проверь пару зона и файл по named.conf.local. Для обратной зоны первые три октета идут справа налево.')
      const key=direct?'forward':'reverse'
      return {patch:observation(s,key),out:loaded(direct?zone:reverse,direct?s.disk.a:s.disk.r)+'\nOK',proof:key}
    }
    if(/^(systemctl reload (named|bind9)(\.service)?|rndc reload|service (named|bind9) reload)$/.test(command)){
      if(s.studioDraft)return fail('Студия просила только проверить черновик. Оставь действующие зоны без изменений.')
      if(!c.startsWith('sudo '))return fail('Для применения конфигурации нужны права администратора.')
      if(!bothZones(s))return fail('До перечитывания проверь текущие файлы. Нужны загрузка зон в named-checkconf и отдельная проверка каждого файла через named-checkzone.')
      return {patch:{live:{...s.disk}},proof:'published',out:command==='rndc reload'?'server reload successful':''}
    }
    if(/^systemctl restart (named|bind9)/.test(command))return fail('Служба отвечает. Для публикации новых записей достаточно перечитать конфигурацию без остановки.')
    return null
  }
  const checkConfig='sudo named-checkconf -z'
  const checkA='sudo named-checkzone '+zone+' '+forwardPath,checkR='sudo named-checkzone '+reverse+' '+reversePath
  const lookup=(host,kind)=>(s,p)=>p===kind+'-'+host||p===kind+'-'+host+'-tcp'
  const dns={
    start:{...client,disk:{a:1,r:1},live:{a:1,r:1},config:false,forward:false,reverse:false},
    prompt,complete:['named','bind9',forwardPath,reversePath,studioPath,'/etc/bind/named.conf.local','portal.game.test','game1.game.test','ns.game.test'],
    end:['Портал и стенд находятся по имени','Клиент получил адреса и обратные имена. Файл фотостудии прошёл проверку и ждёт публикации. Вспомни, как обновить данные без остановки BIND и спросить адрес у конкретного сервера.'],
    panels:s=>[
      ['net-01 · BIND9',[['Служба',s.namedSeen?'named · active':'Работает · TCP и UDP 53'],['На диске','A v'+s.disk.a+' · PTR v'+s.disk.r],
        ...(s.studioDraft?[['studio.test',s.studioChecked?'Файл проверен':s.studio?'На диске':'Черновик']]:[]),
        ['Проверены',[s.config&&'конфиг',s.forward&&'прямая',s.reverse&&'обратная'].filter(Boolean).join(', ')||'Нет проверок',!!s.disk.portal&&!bothZones(s)],
        ['В памяти','A v'+s.live.a+' · PTR v'+s.live.r,s.disk.a!==s.live.a||s.disk.r!==s.live.r]]],
      ['game.test',[
        ...(s.zoneRead?[['NS · A',fqdn('ns')+' → '+dnsIP]]:[]),
        ...['portal','game1'].map(h=>[h,s.live[h]?ip(h):s.disk[h]?'Только в файлах':'Имя не найдено',(h==='portal'||!!s.ptr)&&!s.live[h]]),
        ...(s.ptr?[['Ответ PTR',s.ptr]]:[])]]
    ],
    run:bind,
    steps:[
      show('Кто ответил Амине','На портале DAYMAYR новые цены, но его имя не находится. На client-01 есть dnsutils. Спроси адрес portal.game.test прямо у внутреннего DNS на net-01. Посмотри, кто ответил.',
        'nslookup portal.game.test 192.168.56.53',[['nslookup','Запрашивает DNS'],['portal.game.test','Имя портала'],[dnsIP,'Сервер, у которого спрашиваем. #53 в ответе обозначает порт']],seen('missing-portal'),{more:'Нужен прямой запрос имени. Если короткий ответ пуст, убери +short, чтобы увидеть причину.'}),
      goal('Границы зон','NXDOMAIN означает, что запрошенного имени нет. О доступности сайта пока ничего не знаем. На net-01 установлен BIND9. Прочти объявления зон в `/etc/bind/named.conf.local`.',
        'cat /etc/bind/named.conf.local','Выведи содержимое файла командой cat. Сопоставь каждое имя с путём file.',seen('zones'),{set:net}),
      goal('Кто хранит записи','Зона — часть пространства имён под управлением сервера. Прочти файл прямой зоны game.test. Найди NS (сервер зоны) и его запись A (IPv4). В записи SOA первое число в скобках задаёт версию зоны.',
        'cat '+forwardPath,'Путь к файлу был в строке с game.test. TTL задаёт время хранения ответа в кеше.',seen('read-a'),
        {parts:[['SOA','Параметры зоны. По номеру версии другие серверы могут заметить обновление'],['NS','Имя сервера, который отвечает за зону'],['A','IPv4-адрес этого сервера']]}),
      show('Две записи для портала','Редактор уже увеличил обе версии SOA на 1. Свяжи portal с адресом 192.168.56.10. В обратной зоне BIND дополнит 10 до 10.56.168.192.in-addr.arpa. Справа в PTR нужно полное имя с точкой.',
        '2|portal IN A 192.168.56.10|2|10 IN PTR portal.game.test.',[['serial','Свой номер версии у каждой зоны'],['IN','Класс Internet. В обеих зонах он действует по умолчанию, поэтому IN можно опустить'],['portal IN A','К короткому имени добавится game.test'],['10 IN PTR','По адресу можно узнать имя, например для журнала'],['Точка в конце','Без неё к имени добавится обратная зона']],s=>!!s.disk.portal,
        {form:zoneFields,groups:zoneGroups,values:s=>[String(s.live.a+1),'',String(s.live.r+1),'']}),
      show('Пробная загрузка','Файлы изменились. Проверь конфигурацию вместе с загрузкой всех основных зон. В выводе должны появиться обе новые версии. Клиенты пока получают прежние ответы.',
        checkConfig,[['sudo','Доступ к файлам сервера'],['named-checkconf','Проверка конфигурации BIND'],['-z','Пробует загрузить и зоны']],s=>s.config,{next:nextZoneStep,more:'Одна проверка синтаксиса без -z пропустит проблемы в записях.'}),
      show('Прямая зона','Проверь файл game.test отдельно. В выводе сверяй имя зоны, номер версии и итог OK. Такая проверка заметит ошибку формата, но не опечатку в допустимом адресе.',
        checkA,[['named-checkzone','Читает один файл зоны'],[zone,'Относительно этого имени раскрываются короткие имена'],['/etc/bind/zones/…','Полный путь из объявления зоны']],s=>s.config&&s.forward,{next:nextZoneStep}),
      goal('Обратная зона','Проверь отдельно зону адресов 192.168.56.0/24. Возьми имя обратной зоны и путь из объявления. В имени зоны порядок чисел обратный, в имени файла — прямой.',
        checkR,'Та же утилита. После 56.168.192 добавь .in-addr.arpa. Файл лежит рядом с прямой зоной и называется db.192.168.56.',
        bothZones,{next:nextZoneStep}),
      show('Обнови ответы','Обе зоны прошли проверки. Попроси работающую службу перечитать настройки без остановки. Сравни версии на диске и в памяти.',
        'sudo systemctl reload named',[['systemctl reload','Передаёт службе запрос на перечитывание'],['named','Служба BIND9. Встречается и имя bind9']],published('portal')),
      show('Ответ самого сервера','С клиента спроси запись SOA без рекурсии. В строке flags ищи aa — сервер отвечает за зону. Флага rd быть не должно, иначе мы ещё и просим поиск у других серверов.',
        'dig @192.168.56.53 game.test SOA +norecurse',[['dig','Показывает ответ DNS и его флаги'],['@192.168.56.53','Выбирает сервер'],['game.test SOA','Запрос версии и параметров зоны'],['+norecurse','Не просить сервер искать ответ у других']],seen('soa'),{set:client,more:'Для чтения флагов оставь полный ответ, без +short.'}),
      goal('Адрес портала','Повтори первый запрос с client-01. У nslookup вверху адрес сервера, который ответил, а под Name — адрес портала. Сверь его с заявкой Амины.',
        'nslookup portal.game.test 192.168.56.53','После имени портала укажи IP net-01.',lookup('portal','a')),
      show('Путь от адреса к имени','Теперь в отчёте только IP 192.168.56.10. Спроси у того же сервера запись PTR и сравни её с исходным именем портала. Для краткого ответа у dig есть +short.',
        'dig @192.168.56.53 -x 192.168.56.10 +short',[['-x','Разворачивает адрес и запрашивает PTR'],['+short','Оставляет только значение записи']],lookup('portal','ptr')),
      alone('Второй стенд','Добавь на net-01 обе записи для game1.game.test с адресом 192.168.56.21. Сохрани портал. Для каждой зоны введи новую версию или +1. Редактор прибавит единицу к её опубликованному номеру.',
        '+1|game1 IN A 192.168.56.21|+1|21 IN PTR game1.game.test.','Сверь версии в окне BIND. В файлы попадут числа. Справа в PTR нужно полное имя с точкой.',s=>!!s.disk.game1,{form:zoneFields,groups:zoneGroups,set:net}),
      alone('Контроль новой версии','Перед применением проверь общий конфиг с загрузкой зон и оба файла отдельно. Старые проверки относятся к прошлой версии.',
        checkConfig+' && '+checkA+' && '+checkR,'Понадобятся named-checkconf с флагом загрузки и два вызова named-checkzone. Пути можно снова посмотреть в named.conf.local.',
        bothZones,{next:nextZoneStep,more:'В окне net-01 видны уже проверенные части. Проверь оставшиеся.'}),
      alone('Без перерыва в работе','Обнови данные работающей службы, чтобы новый стенд стал доступен по имени.',
        'sudo systemctl reload bind9','Попроси systemctl перечитать настройки службы bind9 или named.',published('game1')),
      alone('Другой транспорт','С клиента проверь A для game1.game.test у net-01 именно по TCP. Обычно dig начинает с UDP. Для переключения транспорта есть параметр `+tcp`.',
        'dig @192.168.56.53 game1.game.test +tcp +short','Задай сервер через @, имя и ключ TCP. Короткий вывод необязателен.',seen('a-game1-tcp'),{set:client,parts:[['+tcp','Передаёт запрос по TCP на тот же порт 53']],more:'Нужен ответ для нового стенда по TCP. Обычный запрос проверяет UDP.'}),
      alone('Проверка для журнала','В журнале фигурирует 192.168.56.21. Проверь с клиента, какое полное имя для него возвращает net-01.',
        'dig @192.168.56.53 -x 192.168.56.21 +short','Выполни обратный запрос к тому же DNS. У dig адрес пишут после -x.',lookup('game1','ptr')),
      alone('Зона фотостудии','На net-01 опиши основную зону studio.test. В /etc/bind/zones/db.studio.test уже есть SOA и NS для ns.studio.test. Добавь адрес этого сервера имён, 192.168.56.53. Публикация пока не нужна.',
        'primary|'+studioPath+'|ns IN A 192.168.56.53','В named.conf.local тип primary означает основную зону. В самом файле зоны для ns нужна запись A.',s=>s.studio,
        {set:{...net,studioDraft:true,namedSeen:false},form:edit('studio.test · type','Путь file без кавычек','Запись в файле зоны')}),
      alone('Проверка перед передачей','Убедись, что служба named активна. Проверь конфигурацию с загрузкой зон и отдельно файл studio.test. Службу оставь работать с прежними данными.',
        'systemctl is-active named && '+checkConfig+' && sudo named-checkzone studio.test '+studioPath,
        'Вспомни проверку службы через systemctl и две проверки BIND. Имя нового файла есть в named.conf.local.',
        (s,p)=>s.namedSeen&&s.studioChecked&&s.config&&['named','studio','config'].includes(p),{more:'Нужны три результата. Сверь службу, загрузку зон и проверку файла студии.'})
    ]
  }

  const portal='portal.game.test',gateway='10.0.2.2'
  const addr='1: lo: <LOOPBACK,UP,LOWER_UP> state UNKNOWN\n    inet 127.0.0.1/8 scope host lo\n2: enp0s8: <BROADCAST,MULTICAST,UP,LOWER_UP> state UP\n    inet 10.0.2.15/24 scope global dynamic enp0s8\n3: enp0s9: <BROADCAST,MULTICAST,UP,LOWER_UP> state UP\n    inet 192.168.56.20/24 scope global enp0s9'
  const routes='default via 10.0.2.2 dev enp0s8 proto dhcp src 10.0.2.15 metric 100\n10.0.2.0/24 dev enp0s8 proto kernel scope link src 10.0.2.15\n192.168.56.0/24 dev enp0s9 proto kernel scope link src 192.168.56.20'
  const sockets='State   Recv-Q Send-Q Local Address:Port Peer Address:Port Process\nLISTEN  0      4096   127.0.0.53:53      0.0.0.0:*         users:(("systemd-resolve",pid=620,fd=15))\nLISTEN  0      4096   0.0.0.0:22         0.0.0.0:*         users:(("sshd",pid=745,fd=3))'
  const reportPath='/tmp/network_summary.txt',downloadPath='/tmp/test_download.html'
  const example='<html>\n<head><title>Example Domain</title></head>\n<body><h1>Example Domain</h1></body>\n</html>'
  const resolved=s=>s.stale?'192.168.56.9':ip('portal')
  const sectionNames={addr:'адреса IPv4',route:'маршруты',ports:'TCP-сокеты с процессами'}
  const sectionCommands={addr:'ip -4 addr show',route:'ip route show',ports:'sudo ss -tlnp'}
  const missingSections=report=>Object.keys(sectionNames).filter(k=>!report.includes(k))
  const reportReady=s=>!missingSections(s.report).length
  function reportExample({report}){
    const missing=missingSections(report)
    if(!missing.length)return {cmd:'cat '+reportPath,text:'Три раздела уже записаны. Прочти сводку и сверь её содержимое.'}
    // Модель хранит до девяти разделов. Пример не перезаписывает частичную сводку без предупреждения.
    const restart=report.length+missing.length>9
    const sections=restart?Object.keys(sectionCommands):missing
    const cmd=sections.map((key,i)=>sectionCommands[key]+(i||report.length&&!restart?' >> ':' > ')+reportPath).join(' && ')
    if(restart)return {cmd,text:'В файле слишком много повторов. Пример начнёт сводку заново и заменит старые строки.'}
    return report.length?{cmd,text:'Дополни '+reportPath+' без замены готовых разделов.',hint:reportAdvice(report)}:{cmd}
  }
  function readReportExample(s){
    if(reportReady(s))return
    const fix=reportExample(s)
    return {...fix,text:(fix.text||'Добавь три раздела сводки.')+' Затем прочти весь файл.',cmd:fix.cmd+' && cat '+reportPath}
  }
  function reportAdvice(report){
    const missing=missingSections(report)
    if(!missing.length)return 'Все три раздела есть. Прочти сводку целиком.'
    return 'Готово '+(3-missing.length)+' из 3. Добавь через >> '+sectionNames[missing[0]]+'.'+
      (missing.length>1?' Затем добавь '+missing.slice(1).map(k=>sectionNames[k]).join(', ')+'.':'')+
      (missing.includes('ports')&&report.includes('listen')?' Порты видны без процессов. Для имён процессов нужны sudo и ключ p.':'')
  }
  const localFields=edit('Имя в /etc/hosts','Действие · удалить или закомментировать')
  const hostsLines=s=>['127.0.0.1 localhost',
    (s.stale||s.commented)&&(s.stale?'':'# ')+'192.168.56.9 portal.game.test',
    s.local&&'127.0.0.1 testapp.local'].filter(Boolean)
  function network(s,c,form){
    if(form)return hostsForm(s,c)
    if(c.includes('|'))return noPipe()
    const command=c.replace(/^sudo /,'')
    if(/^(dig|host|nslookup) /.test(command))return query({a:3,portal:true,game1:true},command)
    const redirect=command.match(/^(.*?)\s*(>>?)\s*(\/tmp\/\S+)$/)
    const read=redirect?redirect[1]:command
    const key=/^ip (?:-4 )?(?:addr(?:ess)?|a)(?: show| list)?$/.test(read)?'addr':
      /^ip (?:-4 )?(?:route|r)(?: show| list)?$/.test(read)?'route':
      /^ss(?: -[tlnp]+)+$/.test(read)&&['t','l','n'].every(flag=>read.includes(flag))?'ports':''
    const sections={addr,route:routes,ports:sockets}
    if(key){
      const out=key==='ports'&&(!c.startsWith('sudo ')||!read.includes('p'))?sockets.replace(/ +users:.*| Process/g,''):sections[key]
      if(!redirect)return {proof:key==='ports'&&out===sockets?'ports-full':key,out,
        more:key==='ports'&&out!==sockets?'Видны порты без имён процессов. Добавь к ss ключ -p и запусти команду через sudo.':undefined}
      if(redirect[3]!==reportPath)return fail('Сводку ждут в '+reportPath+'. Сверь путь, чтобы не потерять другие файлы.')
      const prior=redirect[2]==='>'?[]:s.report
      if(prior.length>=9)return fail('В сводке много повторов. Начни её заново с одного знака > и добавь к ней остальные разделы.')
      const report=[...prior,key==='ports'&&out!==sockets?'listen':key]
      return {patch:{report},proof:'write-report',more:(redirect[2]==='>'&&s.report.length?'Знак > заменил файл. ':'')+reportAdvice(report)}
    }
    if(command==='cat '+reportPath)
      return s.report.length?{out:s.report.map(k=>k==='listen'?sockets.replace(/ +users:.*| Process/g,''):sections[k]).join('\n'),proof:'read-report',
        more:reportReady(s)?undefined:reportAdvice(s.report)}:
        fail('Сначала сохрани хотя бы один раздел сводки.','cat: '+reportPath+': No such file or directory')
    if(/^ip (?:-4 )?(?:route|r) get (192\.168\.56\.(10|53)|10\.0\.2\.2)$/.test(command)){
      const dest=command.split(' ').at(-1)
      return {out:dest+(dest===gateway?' dev enp0s8 src 10.0.2.15':' dev enp0s9 src 192.168.56.20')+' uid 1000\n    cache',proof:'via-'+dest}
    }
    if(command.startsWith('ping ')){
      const ping=/^ping (?:-4 )?(?:-c ?([1-4]) (?:-4 )?(\S+)|(\S+) -c ?([1-4]))$/.exec(command)
      if(!ping)return fail('Ограничь проверку ключом -c и числом от 1 до 4. Адрес или имя бери из заявки.')
      const target=ping[2]||ping[3],count=Number(ping[1]||ping[4])
      if(![gateway,ip('portal'),dnsIP,portal].includes(target))return fail('Сверь адрес. Здесь проверяем шлюз, портал и внутренний DNS.')
      const dest=target===portal?resolved(s):target,ok=dest!=='192.168.56.9'
      const rows=Array.from({length:count},(_,i)=>ok?'64 bytes from '+dest+': icmp_seq='+(i+1)+' ttl=64 time=0.46 ms':
        'From 192.168.56.20 icmp_seq='+(i+1)+' Destination Host Unreachable')
      return {out:'PING '+target+' ('+dest+') 56(84) bytes of data.\n'+rows.join('\n')+'\n--- '+target+' ping statistics ---\n'+count+
        ' packets transmitted, '+(ok?count:0)+' received, '+(ok?'0':'100')+'% packet loss',bad:!ok,proof:'ping-'+target+'-'+count,
        patch:target===gateway?observation(s,'gatewayReplies',count):undefined}
    }
    if(command==='command -v traceroute')return {out:'/usr/bin/traceroute',proof:'tool'}
    if(/^traceroute (?:-n -m 5|-m 5 -n) 192\.0\.2\.10$/.test(command))
      return {out:'traceroute to 192.0.2.10 (192.0.2.10), 5 hops max, 60 byte packets\n 1  10.0.2.2  0.34 ms  0.32 ms  0.31 ms\n 2  * * *\n 3  192.0.2.10  4.16 ms  4.02 ms  4.22 ms',proof:'hops'}
    const get=/^getent (hosts|ahostsv4|ahosts) (portal\.game\.test|testapp\.local)$/.exec(command)
    if(get){
      if(get[2]!==portal&&!s.local)return {out:'',bad:true,proof:'no-local'}
      const address=get[2]===portal?resolved(s):'127.0.0.1'
      return {proof:'system-'+get[2],patch:get[2]===portal&&!s.stale?observation(s,'systemIP',address):undefined,out:get[1]==='hosts'?address+'    '+get[2]:
        address+'    STREAM '+get[2]+'\n'+address+'    DGRAM\n'+address+'    RAW'}
    }
    if(command==='cat /etc/hosts'||/^grep (?:-F )?(['"]?)portal(?:\.game\.test)?\1 \/etc\/hosts$/.test(command))
      return {out:hostsLines(s).filter(x=>command.startsWith('cat ')||x.includes(portal)).join('\n'),patch:observation(s,'inspected'),proof:'hosts'}
    if(/^cp (?:-[ap] )?\/etc\/hosts \/etc\/hosts\.bak$/.test(command)){
      if(!c.startsWith('sudo '))return fail('Для записи в /etc нужны права администратора.',"cp: cannot create regular file '/etc/hosts.bak': Permission denied")
      if(s.backup&&!s.stale)return fail('Сохрани исходную копию. Правки в рабочем файле уже начались.')
      return {patch:{backup:true}}
    }
    if(/^curl(?: (?:-[sSI4]+|--head|--silent|--show-error|--ipv4))+ http:\/\/portal\.game\.test\/?$/.test(command)&&
      /(?:-[sS4]*I|--head)/.test(command)){
      if(s.stale)return fail('Имя указывает на недоступный узел. Сравни ответы системы и DNS.','curl: (7) Failed to connect to portal.game.test port 80: No route to host')
      return {out:'HTTP/1.1 200 OK\nServer: nginx/1.24.0 (Ubuntu)\nContent-Type: text/html\nConnection: keep-alive',proof:'http',patch:observation(s,'httpOK')}
    }
    if(/^curl (?:-sS |--silent )?(?:-o \/tmp\/test_download\.html http:\/\/192\.0\.2\.10\/?|http:\/\/192\.0\.2\.10\/? -o \/tmp\/test_download\.html)$/.test(command)||
       /^wget (?:-q )?-O \/tmp\/test_download\.html http:\/\/192\.0\.2\.10\/?$/.test(command))return {patch:{download:true}}
    if(/^(cat|head(?: -n 5)?) \/tmp\/test_download\.html$/.test(command))
      return s.download?{out:example,proof:'read-file'}:fail('Файла пока нет. Сохрани ответ с помощью -o у curl.',command.split(' ')[0]+': '+downloadPath+': No such file or directory')
    return null
  }
  function hostsForm(s,c){
    const pair=c.split('|').map(x=>x.trim().toLowerCase())
    if(pair.length!==2)return fail('Укажи одно имя и одно действие или адрес.')
    if(!s.backup)return fail('Сначала сохрани исходный /etc/hosts под именем /etc/hosts.bak.')
    if(s.stale){
      if(pair[0]!==portal)return fieldError(0,'Сверь полное имя портала со строкой устаревшего адреса .9. Сохрани localhost.')
      if(!/^(удалить|убрать|закомментировать|#)$/.test(pair[1]))return fieldError(1,'Не закрепляй новый адрес вручную. Убери устаревшую привязку, чтобы изменения из DNS доходили до клиента.')
      const patch={stale:false,commented:['закомментировать','#'].includes(pair[1])}
      return {patch,out:hostsLines({...s,...patch}).join('\n')}
    }
    if(pair[0]!=='testapp.local')return fieldError(0,'Укажи имя приложения из заявки. Оставь localhost и имя портала без изменений.')
    if(pair[1]!=='127.0.0.1')return fieldError(1,'Для локального приложения нужен IPv4 интерфейса lo без маски /8.')
    return {patch:{local:true},out:'127.0.0.1 testapp.local'}
  }
  const diagnostics={
    start:{stale:true,inspected:false,backup:false,local:false,download:false,report:[]},
    prompt:'student@client-01:~',complete:['/etc/hosts','/etc/hosts.bak',reportPath,downloadPath,portal,'testapp.local'],
    end:['Портал снова открывается','Локальная строка перекрывала DNS. В самопроверке проверь шлюз и таблицу маршрутов. На сервере сохрани страницу Example Domain и сводку в /tmp. Проверь оба файла сразу, при перезагрузке их могут удалить.'],
    panels:s=>[
      ['DAYMAYR · client-01',[['Портал',s.stale?'Нет связи':s.httpOK?'HTTP 200':'HTTP не проверен',s.stale],['Поиск имени',!s.inspected?'Не проверен':s.stale?'Локальная запись':s.systemIP?'DNS · '+s.systemIP:'Проверь адрес заново',s.stale],
        ['Исходный hosts',s.backup?'Копия сохранена':'Без копии'],['Шлюз',s.gatewayReplies?gateway+' · '+s.gatewayReplies+' received':'Нет замера'],['testapp.local',s.local?'Только на клиенте':'Не задано']]],
      ['Для следующей смены',[['Страница',s.download?'Сохранена в /tmp':'Файла нет'],['Адрес клиента',s.report.includes('addr')?'192.168.56.20':'Нет в сводке'],
        ['Маршрут',s.report.includes('route')?'default via '+gateway:'Нет в сводке'],['Сокеты',s.report.includes('ports')?'LISTEN с процессами':s.report.includes('listen')?'Без процессов':'Нет в сводке']]]
    ],
    run:network,
    steps:[
      show('Две сети клиента','У Амины на client-01 не открывается портал DAYMAYR. Начни с адресов IPv4. Найди интерфейсы со статусом UP и строкой inet. Через lo компьютер обращается к себе.',
        'ip -4 addr show',[['ip','Показывает параметры сети'],['-4','Оставляет IPv4'],['addr show','Адреса интерфейсов. /24 означает общий префикс из первых 24 бит']],seen('addr')),
      show('Куда пойдут пакеты','Портал должен отвечать на 192.168.56.10. Посмотри таблицу маршрутов. Строка с /24 ведёт к соседям, а default через шлюз используется, когда нет более точного маршрута.',
        'ip route show',[['route show','Выводит таблицу маршрутизации'],['via','Адрес следующего узла'],['dev и src','Интерфейс и предпочтительный адрес отправителя']],seen('route')),
      show('Отдели IP от имени','Проверь портал напрямую по IP тремя запросами ICMP. Нулевые потери подтвердят обмен пакетами. Если ответа нет, ICMP мог заблокировать фильтр.',
        'ping -c 3 192.168.56.10',[['ping','Отправляет эхо-запросы ICMP'],['-c 3','Остановится после трёх запросов'],['192.168.56.10','Числовой адрес исключает поиск имени']],seen('ping-192.168.56.10-3')),
      goal('Сравни с именем','Сделай один такой же запрос к portal.game.test. Сравни IP в скобках с тем, на который только что пришли ответы.',
        'ping -c 1 portal.game.test','После -c поставь единицу. Вместо IP укажи имя портала.',seen('ping-portal.game.test-1')),
      goal('Мнение DNS','Клиент отправил пакет на .9. Спроси адрес portal.game.test у сервера 192.168.56.53 напрямую. В этой сети короткий ответ даст один IPv4.',
        'dig +short @192.168.56.53 portal.game.test','Задай адрес сервера через @ у dig или последним аргументом nslookup.',lookup('portal','a')),
      goal('Проверь обратную связь','Для отчёта сверь PTR ожидаемого адреса .10 у того же DNS. Если обе записи согласованы, посмотри, откуда клиент взял другой адрес.',
        'dig +short @192.168.56.53 -x 192.168.56.10','Вспомни флаг обратного запроса и укажи весь IPv4.',lookup('portal','ptr')),
      goal('Локальное исключение','На этом клиенте сначала проверяется `/etc/hosts`, потом DNS. Найди в файле строку портала. Она действует только на этой машине.',
        'grep portal /etc/hosts','Ищи слово portal через grep. Можно прочитать и весь файл.',seen('hosts')),
      goal('Страховка перед правкой','Сохрани рядом с `/etc/hosts` исходную копию с суффиксом .bak. Оставь рабочий файл на месте.',
        'sudo cp /etc/hosts /etc/hosts.bak','Нужны sudo и cp. Сначала исходный файл, затем полный путь копии.',s=>s.backup),
      goal('Убери старую привязку','В редакторе hosts удали или закомментируй только строку портала. Сохрани localhost. Если снова записать IP портала вручную, при следующем переезде проблема вернётся.',
        'portal.game.test|удалить','Введи полное имя с устаревшим адресом. Можно удалить строку или оставить её как комментарий с # в начале.',s=>!s.stale,{form:localFields}),
      show('Ответ для приложений','Проверь, какой адрес теперь получает обычная программа. Здесь getent следует порядку источников системы. Сравни результат с прямым запросом к BIND.',
        'getent hosts portal.game.test',[['getent','Обращается к системной службе поиска'],['hosts','Ищет адрес по имени с учётом /etc/hosts и DNS']],(s,p)=>s.systemIP===ip('portal')&&['system-'+portal,'http'].includes(p),{checkNext:true}),
      show('Ответ сайта','Для Амины важно, отвечает ли сайт. Получи заголовки по HTTP без загрузки страницы. Строка 200 OK означает успешный ответ на этот запрос.',
        'curl -I http://portal.game.test/',[['curl','Выполняет запрос к указанному адресу'],['-I','Запрашивает заголовки методом HEAD'],['http://','Здесь используется TCP-порт 80']],seen('http')),
      show('За пределами подсети','Для отчёта проверь путь к учебной копии Example Domain на 192.0.2.10. Здесь все узлы смоделированы. Звёздочка означает, что ответ на пробу не пришёл. Смотри, есть ли ответы дальше.',
        'traceroute -n -m 5 192.0.2.10',[['traceroute','Показывает отвечающие узлы по пути'],['-n','Оставляет числовые адреса'],['-m 5','Ограничивает путь пятью переходами']],seen('hops')),
      show('Сохрани страницу','Скачай тело страницы учебной копии в /tmp/test_download.html. При следующей проверке нас интересует содержимое файла, одного статуса HTTP мало.',
        'curl -sS -o /tmp/test_download.html http://192.0.2.10/',[['-sS','Скрывает индикатор загрузки, оставляет ошибки'],['-o','Следующий аргумент задаёт файл для ответа']],s=>s.download),
      goal('Что в файле','Прочти сохранённую страницу. Найди Example Domain внутри title или h1. Это позволит отличить страницу от сообщения посредника об ошибке.',
        'head -n 5 /tmp/test_download.html','Посмотри первые пять строк или выведи короткий файл целиком.',seen('read-file')),
      show('Кто слушает на клиенте','Посмотри ожидающие подключения TCP-сокеты client-01 и имена процессов. Адрес 127.0.0.53 доступен локально. Привязка к 0.0.0.0 охватывает все IPv4-интерфейсы, доступ зависит и от фильтра.',
        'sudo ss -tlnp',[['ss','Показывает сокеты этой машины'],['-t и -l','TCP в состоянии LISTEN'],['-n и -p','Числа вместо имён служб и сведения о процессах'],['sudo','Позволяет увидеть чужие процессы']],(s,p)=>p==='ports-full'),
      alone('Проверка шлюза','Смена просит отдельно проверить шлюз по умолчанию. Найди его в таблице маршрутов и отправь ему ровно три эхо-запроса.',
        'ping -c 3 10.0.2.2','Если забыл адрес, выведи таблицу маршрутов. У default возьми значение после via.',seen('ping-10.0.2.2-3')),
      alone('Локальная примерка','Все три ответа шлюза получены. Теперь добавь в hosts имя testapp.local для приложения только на client-01. Используй IPv4-адрес localhost. Портал оставь под управлением DNS.',
        'testapp.local|127.0.0.1','На client-01 у интерфейса lo была строка inet 127.0.0.1/8. Возьми адрес до косой черты. Маску в hosts не пишут.',s=>s.local,{form:edit('Имя в /etc/hosts','IPv4')}),
      alone('Проверь новое имя','Спроси у системы адрес testapp.local так, как это сделало бы приложение. Прямой запрос к DNS пропустит локальную запись.',
        'getent hosts testapp.local','Вспомни getent и базу имён компьютеров.',seen('system-testapp.local')),
      alone('Сводка для смены','Собери /tmp/network_summary.txt по одному разделу за раз. Включи адреса IPv4, маршруты и слушающие TCP-порты с процессами в любом порядке. После каждого ввода сверяй, что осталось.',
        reportExample({report:[]}).cmd,
        'Знак > начинает файл заново, >> добавляет раздел в конец. Для первой строки вспомни, как смотрел адреса клиента.',
        (s,p)=>reportReady(s)&&['write-report','read-report'].includes(p),
        {example:reportExample,checkNext:true,more:'Сверь окно сводки. Отправь вывод недостающих проверок в файл.'}),
      alone('Передай результат','Прочти сводку целиком. Проверь, что в одном файле видны адрес client-01, строка default и LISTEN с именами процессов.',
        'cat /tmp/network_summary.txt','Выведи содержимое network_summary.txt из /tmp.',(s,p)=>p==='read-report'&&reportReady(s)&&s.local&&s.download&&!s.stale,
        {example:readReportExample,more:'Если > затёр часть отчёта, добавь пропавший вывод через >> и перечитай файл.'})
    ]
  }

  const blog={machine:'blog-01'},reader={machine:'reader-01'}
  const site='/etc/nginx/sites-available/default',main='/etc/nginx/nginx.conf'
  const blogURL='http://127.0.0.1:48021',socket='unix:/run/php/php8.3-fpm.sock'
  const oldSocket='/run/php/php8.2-fpm.sock'
  const siteValues=s=>[s.siteRoot||'/var/www/html',s.siteIndex||'index.php index.html',s.fixed?socket:'unix:'+oldSocket]
  const stack=['nginx','php8.3-fpm','mariadb']
  const postURL=id=>blogURL+'/?p='+id
  const postAt=(s,id)=>s.news[id]||(String(id)==='18'?s.incoming:null)
  const postFields=edit('ID в редакторе','Заголовок','Текст новости','Действие · черновик или публикация')
  const offer='Пальто стоило 9 900 ₽, теперь 8 900 ₽. К размерам 48 и 50 добавили 52.'
  const offerSeen=s=>s.mailId==='18'&&s.incoming?.public&&s.guest?.id==='18'&&s.guest.status==='200 OK'&&
    s.guest.body===s.incoming.title+' · '+s.incoming.body
  const goodCopy=s=>s.mainCopy&&s.siteCopy
  function blogForm(s,c){
    const fields=c.split('|').map(v=>v.trim())
    if(s.mailId==='18'){
      if(!offerSeen(s))return fail('Сначала прочти исправленную ссылку от лица гостя. Одних заголовков недостаточно.')
      if(!/^8[ \u00a0\u202f]?900(?:\s*₽)?$/.test(fields[0]))return fieldError(0,'Сверь текущую цену в тексте гостевого ответа. Первая сумма относится к прошлой цене.')
      if(fields.length!==2||fields[1]!=='52')return fieldError(1,'Введи один новый размер. Два размера были в продаже и раньше.')
      return {patch:{offerChecked:true},proof:'offer',out:'Гость видит пальто за 8 900 ₽. Новый размер — 52.'}
    }
    if((fields.length===3)!==(s.machine==='blog-01'))return fail('На сервере редактируют Nginx. Установщик и записи WordPress открыты на reader-01.')
    const invalid=fields.findIndex(v=>!v||/[\r\n<>]/.test(v))
    if(invalid>=0)return fieldError(invalid,'Заполни поле обычным текстом без HTML. Пароли здесь не нужны.')
    const [first,second,third,fourth,fifth]=fields
    if(fields.length===3){
      if(!goodCopy(s))return fail('Сначала сделай копии основного конфига и файла сайта.')
      const clean=v=>v.replace(/;$/,'').trim()
      if(!/^\/var\/www\/html\/?$/.test(clean(first)))return fieldError(0,'Корень сайта должен указывать на каталог с файлами WordPress в /var/www.')
      const siteRoot=clean(first),siteIndex=clean(second).replace(/\s+/g,' ')
      if(siteIndex!=='index.php index.html')return fieldError(1,'Сохрани оба исходных файла в прежнем порядке. Сначала index.php, затем index.html.')
      if(clean(third)!==socket)return fieldError(2,'Сверь fastcgi_pass с сокетом из /run/php. Для локального сокета нужен префикс unix: и полный путь. Проверка синтаксиса сама этот путь не проверит.')
      if(s.fixed&&s.siteRoot===siteRoot&&s.siteIndex===siteIndex)return {out:'Эти настройки уже сохранены.'}
      return {patch:{fixed:true,siteRoot,siteIndex,tested:false},out:'root '+siteRoot+';\nindex '+siteIndex+';\nfastcgi_pass '+socket+';'}
    }
    if(!s.live)return fail('Сначала добейся ответа от PHP через Nginx. Сейчас мастер WordPress недоступен.')
    if(fields.length===5){
      if(!s.access)return fail('Сначала выдай приложению права на базу блога.')
      const connectionError=(i,error)=>({...fieldError(i,error),out:'Error establishing a database connection'})
      if(first!=='wordpress_db')return connectionError(0,'Сверь имя базы с именем после CREATE DATABASE.')
      if(second!=='wordpress_user')return connectionError(1,'Введи логин из GRANT после TO, без кавычек и узла.')
      if(third.toLowerCase()!=='localhost')return connectionError(2,'В правах пользователя указан localhost. Введи это имя узла для локального подключения.')
      if(fourth!=='wp_')return fieldError(3,'Оставь стандартный префикс таблиц вместе с подчёркиванием.')
      if(fifth!=='john_coffee')return fieldError(4,'Сверь название блога с заявкой кофейни. Это отдельное поле, оно не совпадает с именем базы.')
      if(s.installed)return {out:'WordPress is already installed.'}
      return {patch:{installed:true},out:'WordPress установлен.\nНазвание сайта: john_coffee\nАдрес сайта: '+blogURL}
    }
    if(!s.installed)return fail('Мастер ещё не закончил установку сайта.')
    if(fields.length===2){
      const post=postAt(s,first)
      if(s.mailId){
        if(first!=='18')return fieldError(0,'Найди в редакторе именно «Примерку пальто». Сверь ID этой записи с номером в письме.')
        if(!/^(?:исправить|заменить|изменить) ссылку$/i.test(second))return fieldError(1,'Запись уже опубликована. Сравни параметр p в письме и в ссылке редактора. Повторная публикация адрес письма не изменит.')
        return {patch:{mailId:first},out:'Ссылка в письме изменена на '+postURL(first)}
      }
      if(first!=='17'||!post)return fieldError(0,'Открой существующий черновик по его номеру в редакторе.')
      if(!s.previewed)return fail('Перед публикацией нужно проверить доступность черновика для гостя.')
      if(!/^(опубликовать|публикация|publish)$/i.test(second))return fieldError(1,'Гостю доступна открытая публикация. Предпросмотр и приватная запись требуют входа.')
      return {patch:{news:{...s.news,[first]:{...post,public:true}}},out:'Запись опубликована. '+postURL(first)}
    }
    if(fields.length!==4)return fail('Проверь поля редактора.')
    if(first!=='17')return fieldError(0,'Сверь номер открытой записи в редакторе.')
    if(!/[а-яёa-z]/i.test(second)||second.length>80)return fieldError(1,'В заголовке нужны буквы. Ограничь его 80 знаками.')
    if(!/[а-яёa-z]/i.test(third)||third.length>200)return fieldError(2,'В тексте нужны буквы. Ограничь его 200 знаками.')
    if(second.toLowerCase()===third.toLowerCase())return fieldError(2,'Добавь в текст новости подробности, которых нет в заголовке.')
    const publish=/^(опубликовать|публикация|publish)$/i.test(fourth)
    if(!publish&&!/^(черновик|draft)$/i.test(fourth))return fieldError(3,'Выбери одно из действий в подписи. Защищённые и запланированные записи здесь не используются.')
    if(publish&&!s.previewed)return fieldError(3,'Редактор ещё не согласовал первую новость. Сохрани её как черновик и проверь ссылку от лица гостя.')
    if(s.news[first]?.public&&!publish)return fieldError(3,'Новость уже опубликована. Не снимай её с витрины.')
    return {patch:{news:{...s.news,[first]:{title:second,body:third,public:publish}}},
      out:(publish?'Опубликовано':'Черновик сохранён')+' · '+postURL(first)}
  }
  function visit(s,c){
    const words=c.slice(5).split(' '),args=words.filter(v=>v.startsWith('-'))
    if(args.some(v=>v.includes('http://')))return fail('Между флагом curl и ссылкой нужен пробел. Это два отдельных аргумента.')
    if(words.length-args.length!==1)return fail('Передай curl одну ссылку гостя. Параметры можно поставить до или после неё.')
    if(args.some(v=>!/^(-[sSiI4]+|--head|--include|--silent|--show-error|--ipv4)$/.test(v)))return fail('Проверь ключи curl. Для заголовков подходит -I, для заголовков с текстом — -i.')
    const url=words.find(v=>!v.startsWith('-'))
    const req=/^(['"]?)http:\/\/127\.0\.0\.1:48021\/?(?:\?p=(\d+))?\1$/.exec(url)
    if(!req)return fail('Используй учебную ссылку с reader-01. Сохрани порт 48021, для записи добавь /?p= и её ID. Ссылку с вопросительным знаком удобно взять в кавычки.')
    const id=req[2],head=args.some(v=>v==='--head'||v.includes('I'))
    const headers=head||args.some(v=>v==='--include'||/^-[sSiI4]*i/.test(v))
    // У curl без --fail код HTTP не прерывает цепочку при успешной передаче.
    const page=(code,body,proof,extra='')=>({out:(headers?'HTTP/1.1 '+code+'\nServer: nginx/1.24.0 (Ubuntu)\n'+extra+'Content-Type: text/html; charset=UTF-8':'')+
      (head?'':(headers?'\n\n':'')+body),proof})
    if(!s.live)return page('502 Bad Gateway','<h1>502 Bad Gateway</h1>',headers&&!id?'502':'upstream')
    if(!s.installed)return page('302 Found','',headers&&!id?'setup':'empty','Location: '+blogURL+'/wp-admin/setup-config.php\n')
    const post=postAt(s,id)
    if(id&&!post?.public){
      const response=page('404 Not Found','<h1>Страница не найдена</h1>',headers&&!head?'404-'+id:'missing')
      response.patch={guest:{id,status:'404 Not Found',body:head?'':'Страница не найдена'},previewed:s.previewed||!!post&&response.proof==='404-17'}
      return response
    }
    const article=p=>'<h1>'+p.title+'</h1>\n<p>'+p.body+'</p>'+(p===s.incoming?'\n<p>'+offer+'</p>':'')
    const content=id?article(post):[postAt(s,18),postAt(s,17)].filter(p=>p?.public).map(article).join('\n')
    const response=page('200 OK','<title>john_coffee</title>\n'+content,head?'headers':id?'guest-'+id:'home')
    if(id)response.patch={guest:{id,status:'200 OK',body:head?'':post.title+' · '+post.body}}
    return response
  }
  function wordpress(s,c,form){
    if(form)return blogForm(s,c)
    if(c.includes('|'))return noPipe()
    if(/^[а-яё]/i.test(c))return null
    const command=c.replace(/^sudo /,'')
    if(command.startsWith('curl '))return s.machine==='reader-01'?visit(s,command):fail('Порт 48021 принадлежит учебному читателю. На blog-01 сервис слушает 80.')
    if(s.machine!=='blog-01')return fail('На reader-01 проверяй гостевую ссылку. Настройки служб доступны на blog-01.')
    const services=/^systemctl is-active (.+)$/.exec(command)
    if(services){
      const units=services[1].split(' ').map(u=>u.replace(/\.service$/,''))
      if(units.some(u=>!stack.includes(u)))return fail('Проверь имя и версию службы. На этом сервере PHP 8.3 работает через FPM.')
      const checked=stack.filter(u=>units.includes(u)||s.unitsSeen?.includes(u))
      const missing=stack.filter(u=>!checked.includes(u))
      return {out:units.map(()=>'active').join('\n'),proof:missing.length?'unit':'stack',
        patch:checked.length===s.unitsSeen?.length?undefined:{unitsSeen:checked},
        more:missing.length?'Осталось проверить '+missing.join(', ')+'.':undefined}
    }
    if(/^ls (?:-1 )?\/run\/php\/?$/.test(command))return {out:'php8.3-fpm.pid\nphp8.3-fpm.sock\nphp-fpm.sock',proof:'socket',patch:observation(s,'socketSeen')}
    if(['grep fastcgi_pass '+site,'grep -F fastcgi_pass '+site,'cat '+site].includes(command)){
      const [root,index,target]=siteValues(s)
      const line='    fastcgi_pass '+target+';'
      return {proof:'upstream-path',patch:observation(s,'routeSeen'),out:command.startsWith('grep')?line:
        'server {\n  listen 80;\n  root '+root+';\n  index '+index+';\n  location / { try_files $uri $uri/ /index.php?$args; }\n  location ~ \\.php$ {\n    include snippets/fastcgi-php.conf;\n'+line+'\n  }\n}'}
    }
    if(!c.startsWith('sudo ')&&/^(cp |mariadb |mysql |systemctl reload )/.test(command))return fail('Для этой операции нужны права администратора на blog-01. Добавь sudo.')
    const copy=/^cp (?:-[ap] )?(\S+) (\S+)$/.exec(command)
    if(copy){
      if(![main,site].includes(copy[1])||copy[2]!==copy[1]+'.bak')return fail('Сохрани исходник рядом с ним под тем же именем с суффиксом .bak. Оригинал не перезаписывай.')
      if(s.fixed)return fail('Копии уже сделаны до правки. Сохрани их для восстановления.')
      return {patch:{[copy[1]===site?'siteCopy':'mainCopy']:true}}
    }
    if(['nginx -t','nginx -t -c '+main,'nginx -c '+main+' -t'].includes(command)){
      if(!c.startsWith('sudo '))return fail('На blog-01 проверке нужны права на служебные файлы. Запусти её с sudo.','nginx: [emerg] open() "/run/nginx.pid" failed (13: Permission denied)\nnginx: configuration file /etc/nginx/nginx.conf test failed')
      return {out:'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful',patch:observation(s,'tested'),proof:'test'}
    }
    if(/^(systemctl reload nginx(?:\.service)?|service nginx reload|nginx -s reload)$/.test(command)){
      if(!c.startsWith('sudo '))return fail('Перечитать конфигурацию может администратор.')
      if(!s.tested)return fail('После последней правки ещё не было проверки Nginx. Сначала проверь конфигурацию.')
      return {patch:{live:s.fixed},proof:'reload'}
    }
    const sql=/^(?:mariadb|mysql) (?:-e|--execute) (['"])(.*)\1$/.exec(command)
    if(sql){
      const statement=sql[2].trim().replace(/;$/,'').replace(/\s+/g,' ')
      if(/^CREATE DATABASE (IF NOT EXISTS )?wordpress_db$/i.test(statement)&&statement.endsWith('wordpress_db')){
        if(s.db&&!/IF NOT EXISTS/i.test(statement))return fail('Ты уже создал эту базу. Добавь IF NOT EXISTS после CREATE DATABASE, чтобы оставить её как есть.','ERROR 1007 (HY000): Can\'t create database \'wordpress_db\'; database exists')
        return {patch:{db:true},proof:'blog-db'}
      }
      const grant=/^GRANT ALL(?: PRIVILEGES)? ON (\S+) TO (.+)$/i.exec(statement)
      if(grant&&grant[1]==='wordpress_db.*'&&grant[2]==="'wordpress_user'@'localhost'"&&sql[1]==='"'){
        if(!s.db)return fail('Сначала создай отдельную базу для блога.')
        return {patch:{access:true}}
      }
      return fail('В этом упражнении доступны создание wordpress_db и выдача прав только на неё локальному пользователю блога. Не выдавай глобальные права.')
    }
    return null
  }

  const blogLesson={
    start:{...reader,mainCopy:false,siteCopy:false,fixed:false,tested:false,live:false,db:false,access:false,installed:false,previewed:false,news:{}},
    prompt,complete:['nginx','php8.3-fpm','mariadb','/run/php/',main,main+'.bak',site,site+'.bak'],
    end:['Гость видит новую цену и размер','Первую запись опубликовали, у второй исправили ссылку. В гостевом ответе подтвердились цена 8 900 ₽ и размер 52. В самопроверке сохрани конфиг и проверь другую новость.'],
    panels:s=>[
      ['blog-01 · WordPress',[['Копии конфигов',String(+s.mainCopy + +s.siteCopy)+' из 2'],['Правка Nginx',s.fixed?s.tested?'Проверена':'Ждёт проверки':'Старая версия',s.fixed&&!s.tested],
        ['Сокет Nginx',!s.routeSeen?'Путь не проверен':s.fixed&&!s.live?
          'В файле '+socket.slice(5)+'\nВ работе '+oldSocket:'В файле и в работе '+(s.live?socket.slice(5):oldSocket),s.routeSeen&&!s.live],
        ['Сокет FPM',s.socketSeen?socket.slice(5):'Путь не проверен'],['База',s.access?'Права выданы':s.db?'Создана':'Не создана',s.live&&!s.access]]],
      ['Редактор · запрос гостя',[['Блог',s.installed?'john_coffee':s.live?'Мастер установки':'502 Bad Gateway',!s.installed],
        ...[17,18].map(id=>{
          const post=postAt(s,id)
          return ['№'+id,post?(post.public?'Опубликовано · ':'Черновик · ')+post.title+'\n'+postURL(id):'Пока нет',!!post&&!post.public]
        }),
        ...(s.mailId?[['В письме',postURL(s.mailId)]]:[]),
        ...(s.guest?[['Запрос №'+s.guest.id,s.guest.status+'\n'+(s.guest.body||'Без тела ответа')+
          (s.guest.id==='18'&&s.guest.body&&s.guest.status==='200 OK'?'\n'+offer:''),s.guest.status.startsWith('4')]]:[])]]
    ],
    run:wordpress,
    steps:[
      show('Вместо блога ошибка','Амина готовит показ коллекции DAYMAYR с кофейней john_coffee. На reader-01 порт 48021 ведёт на Nginx сервера blog-01. Проверь заголовки по ссылке гостя, без входа.',
        'curl -I '+blogURL+'/',[['-I','Запрашивает заголовки ответа'],['127.0.0.1:48021','Локальный вход учебного читателя. На сервере Nginx принимает HTTP на 80']],seen('502')),
      goal('Живы ли службы','502 означает, что Nginx не получил пригодного ответа от следующего сервиса. На blog-01 уже есть файлы WordPress. Проверь nginx, php8.3-fpm и mariadb вместе или по очереди.',
        'systemctl is-active nginx php8.3-fpm mariadb','После is-active перечисли три службы через пробел. Каждой соответствует одна строка.',seen('stack'),{set:blog}),
      goal('Куда уходит PHP','Локальный сокет связывает два процесса на одной машине. По нему Nginx передаёт запросы PHP-FPM. Найди путь fastcgi_pass в `/etc/nginx/sites-available/default` и сверь версию.',
        'grep fastcgi_pass '+site,'Поищи fastcgi_pass через grep в файле сайта.',seen('upstream-path')),
      goal('Что есть на диске','Посмотри содержимое `/run/php/`. Сравни версию в файле с окончанием .sock с тем, куда обращается Nginx. Файл .pid содержит номер процесса.',
        'ls /run/php/','Запроси список файлов каталога с помощью ls.',seen('socket')),
      goal('Подготовь откат','Сохрани основной файл `/etc/nginx/nginx.conf` и файл сайта `/etc/nginx/sites-available/default`. Для каждого сделай копию рядом с суффиксом .bak. Оригиналы оставь на месте.',
        'sudo cp '+main+' '+main+'.bak && sudo cp '+site+' '+site+'.bak','Сделай две копии через sudo cp. Одна копия nginx.conf не содержит подключённых файлов сайта.',goodCopy,{more:'Нужны две копии. Проверь основной файл и подключённый default.'}),
      show('Направь запросы в PHP','В редакторе default уже стоят значения из файла. Сохрани корень сайта и порядок входных файлов. Исправь путь к сокету PHP. Редактор сам добавит имена директив и точки с запятой.',
        '/var/www/html|index.php index.html|'+socket,[['root','Где лежат файлы сайта'],['index','В каком порядке искать входные файлы каталога'],['fastcgi_pass','Куда передать исполнение PHP'],['unix:','Путь к локальному сокету работающей версии FPM']],s=>s.fixed,{form:edit('root','index','fastcgi_pass'),values:siteValues}),
      show('Проверка до применения','Сначала проверь синтаксис и доступность файлов конфигурации с правами администратора. Успех проверки не гарантирует, что PHP ответит по указанному сокету.',
        'sudo nginx -t',[['sudo','Даёт доступ к служебным файлам'],['nginx -t','Читает и проверяет конфигурацию без смены рабочих процессов']],(s,p)=>p==='test'||p==='reload'&&s.live,{checkNext:true}),
      goal('Примени правку','После test is successful попроси Nginx перечитать конфигурацию без остановки. Сверь путь к сокету в файле и в работе.',
        'sudo systemctl reload nginx','Используй reload для службы nginx.',s=>s.live),
      goal('Новая точка отказа','С reader-01 повтори запрос заголовков на тот же адрес. Теперь ожидаем перенаправление к установщику. Проверь строку Location и порт в ней.',
        'curl -I '+blogURL+'/','Используй локальный адрес читателя и заголовки ответа. Код 302 ведёт на следующий URL.',seen('setup'),{set:reader}),
      show('Отдельная база','PHP ответил. WordPress будет хранить новости и настройки в MariaDB. На blog-01 создай отдельную базу wordpress_db. Здесь администратор базы входит локально через sudo.',
        'sudo mariadb -e "CREATE DATABASE IF NOT EXISTS wordpress_db"',[['mariadb','Клиент базы данных'],['-e','Выполнить один запрос из кавычек'],['CREATE DATABASE','Создать базу с указанным именем'],['IF NOT EXISTS','Пропустить создание, если уже сделал это раньше']],seen('blog-db'),{set:blog}),
      show('Права только для блога','Для приложения подготовлена локальная учётка wordpress_user. Разреши ей создавать и менять таблицы только в новой базе. Системные базы и другие сайты ей не нужны.',
        'sudo mariadb -e "GRANT ALL PRIVILEGES ON wordpress_db.* TO \'wordpress_user\'@\'localhost\'"',[['GRANT ALL PRIVILEGES','Разрешает операции в указанной области'],['wordpress_db.*','Все таблицы одной базы'],["'wordpress_user'@'localhost'",'Отдельный пользователь приложения с локальным входом']],s=>s.access),
      goal('Мастер WordPress','На reader-01 укажи базу и учётку из выданных прав. Затем впиши название блога из заявки кофейни. Узел localhost и префикс таблиц wp_ уже заданы. Учебный пароль вводить не нужно.',
        'wordpress_db|wordpress_user|localhost|wp_|john_coffee','В «Прошлых шагах» открой «Права только для блога». База идёт после ON до точки, логин после TO. Имя сайта — john_coffee.',s=>s.installed,
        {form:edit('База','Пользователь MariaDB','Сервер базы','Префикс таблиц','Название сайта'),groups:[[0,'Подключение к MariaDB'],[3,'Параметры WordPress']],values:['','','localhost','wp_',''],set:reader}),
      goal('Новость на согласование','Открыта запись №17. Придумай заголовок и текст про кофе на показе. Редактор просит оставить её в черновиках до согласования. Сохрани и посмотри на ссылку.',
        '17|Кофе на показе|В субботу угощаем гостей фильтр-кофе.|черновик','Номер возьми из редактора. Заголовок и основной текст должны отличаться.',s=>!!s.news[17]&&!s.news[17].public,{form:postFields}),
      show('Что видит гость','Запроси ссылку на запись №17 без входа. Смотри и статус, и тело ответа. Даже когда главная работает, у отдельной новости могут быть свои ограничения.',
        "curl -i '"+blogURL+"/?p=17'",[['-i','Заголовки вместе с телом ответа, в отличие от заглавной I'],['?p=17','Постоянный номер записи WordPress'],['Кавычки','Защищают вопросительный знак от обработки оболочкой']],seen('404-17'),{more:'Нужны статус 404 и тело ответа. У curl заглавная I убирает тело.'}),
      goal('Открой согласованную запись','404 для гостя объясняется статусом черновика. Амина согласовала текст. В панели записи №17 подтверди действие «Опубликовать». Сохрани заголовок и текст.',
        '17|опубликовать','Укажи ID согласованного черновика и действие публикации.',s=>!!s.news[17]?.public,{form:edit('ID записи','Действие')}),
      goal('Проверь текст','Повтори гостевой запрос к записи №17. В теле ответа найди свой заголовок и текст. Одни заголовки HTTP этого не подтвердят.',
        "curl -i '"+blogURL+"/?p=17'",'Для тела ответа используй строчную i или curl без флага.',seen('guest-17')),
      alone('Жалоба на рассылку','Амина прислала пробное письмо про «Примерку пальто». Читатели не видят новость. Проверь без входа адрес из строки «В письме». Получи и статус, и текст ответа.',
        "curl -i '"+postURL(81)+"'",'Возьми ссылку именно из письма. Строчная i у curl покажет заголовки вместе с текстом.',seen('404-81'),
        {set:{incoming:{title:'Примерка пальто',body:'Ждём вас в зале с десяти утра.',public:true},mailId:'81'},more:'Сначала воспроизведи жалобу. Нужен запрос по ссылке из письма с заголовками и телом.'}),
      alone('Почему снова 404','Сверь статус «Примерки пальто» в редакторе и оба адреса. Укажи ID нужной новости и выбери, что исправить перед рассылкой. Текст новости сохрани.',
        '18|исправить ссылку','Проверь, открыта ли запись гостям и совпадает ли число после ?p= в письме с её номером.',s=>s.mailId==='18',
        {form:edit('ID новости в редакторе','Действие · опубликовать или исправить ссылку')}),
      alone('Письмо для покупателей','Открой обновлённую ссылку без входа. В тексте «Примерки пальто» найди новую цену и добавленный размер. Заголовков HTTP для этого мало.',
        "curl -i '"+postURL(18)+"'",'Передай curl исправленный адрес из письма и запроси тело ответа.',(s,p)=>offerSeen(s)&&p==='guest-18',{more:'Нужен текст именно второй записи. Заглавная I вернёт только заголовки.'}),
      alone('Что увидел покупатель','Амина просит сверить витрину перед рассылкой. По ответу гостю укажи, сколько сейчас стоит пальто и какой размер добавили.',
        '8900|52','Сравни прежнюю и нынешнюю цену. В списке размеров найди тот, которого раньше не было.',
        (s,p)=>offerSeen(s)&&s.offerChecked&&p==='offer',{form:edit('Цена сейчас · рубли','Новый размер')})
    ]
  }
  return {23:dns,45:diagnostics,6:blogLesson}
}