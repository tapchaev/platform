// Accounts and permissions are fixtures of the disposable teaching server.
// Password prompts are handled by the exercise. No secrets are requested.
export function chapter03(){
  const show=(name,text,cmd,parts,pass)=>({name,text,cmd,parts,pass,help:'show'})
  const goal=(name,text,cmd,hint,pass)=>({name,text,cmd,hint,pass,help:'goal'})
  const own=(...args)=>({...goal(...args),help:'alone'})
  const saw=name=>(s,p)=>p===name
  const deny=(error,out)=>({error,out})
  const done=(proof,out='',patch)=>({proof,out,patch})
  const reset='Нажми «Вернуть шаг к началу».'
  const restore='В разделе «Не получается продолжить?» нажми «Восстановить по примеру».'
  // Сброс шага отменяет только сделанное на нём. Более ранняя правка требует исходного примера.
  const trial=(target,step)=>({...step,set:{trial:target,changedHere:false}})
  const afterTrial=step=>trial('',step)
  const track=(s,target,patch)=>s.trial===target?{...patch,changedHere:true}:patch
  const recovery=(s,target)=>s.trial===target?' '+(s.changedHere?reset:restore):''
  const needAdmin=()=>deny('Эту настройку меняет администратор. На учебном сервере у student есть право запустить команду через sudo.')
  const student=['student','sudo','catalog']
  // В этих примерах основная группа носит имя пользователя и её GID равен UID.
  const numbers={student:1000,editor:1001,photoadmin:1002,'aslan.a':1003,'leila.m':1004,'said.i':1005,'ruslan.a':1006,
    lena:1007,rita:1008,'www-data':33,dev_boris:1011,design_vera:1012,dev_anna:1013,intern_max:1014,
    sudo:27,developers:1010,photos:1020,catalog:1021,managers:1022,interns:1023,designers:1024,'web-team':1025,uploads:1026}
  function groupQuery(c,users){
    const q=c.match(/^(?:sudo )?(groups|id(?: -(?:Gn|nG))?) ([\w.-]+(?: [\w.-]+)*)$/)
    if(!q)return
    const [,cmd,names]=q,people=names.split(' ')
    if(cmd!=='groups'&&people.length>1)return
    if(people.some(user=>!Object.hasOwn(users,user)))return deny('Проверь имя учётной записи, такого сотрудника здесь нет.')
    const numbered=name=>numbers[name]+'('+name+')'
    const lines=people.map(user=>cmd==='id'?'uid='+numbered(user)+' gid='+numbered(user)+' groups='+users[user].map(numbered).join(','):
      (cmd==='groups'?user+' : ':'')+users[user].join(' '))
    return done('groups:'+names,lines.join('\n'))
  }
  function add(c,users,available){
    const a=c.match(/^sudo (?:usermod (?:-aG|-a -G|-G) ([\w,-]+) ([\w.-]+)|adduser ([\w.-]+) ([\w-]+)|gpasswd -a ([\w.-]+) ([\w-]+))$/)
    if(!a)return
    const user=a[2]||a[3]||a[5],groups=(a[1]||a[4]||a[6]).split(',')
    if(!Object.hasOwn(users,user))return deny('Первым после -aG укажи имя группы, последним логин человека. Проверь, что учётка уже есть.')
    const previous=users[user].slice(1)
    if(c.startsWith('sudo usermod -G ')){
      const lost=previous.filter(g=>!groups.includes(g))
      if(lost.length)return deny('Без -a команда заменит список дополнительных групп. Исчезнет доступ через '+lost.join(', ')+'. Тренажёр остановил изменение.')
      if(!previous.length)return deny('В этом задании добавь группу через -aG. Без -a команда заменяет весь список дополнительных групп.')
    }
    if(a[1]&&groups.includes(users[user][0]))
      return deny('Группа `'+users[user][0]+'` уже основная. Ключ `-G` задаёт дополнительные группы. С `-aG` достаточно указать только новую группу, затем логин.')
    if(groups.some(g=>!available.includes(g)&&!previous.includes(g)))
      return deny('Проверь группу и её назначение. В этой задаче разрешены только группы из заявки.')
    if(!groups.some(g=>available.includes(g)))return deny('Эта группа уже есть. Добавь к прежним группам ту, которая нужна для новой работы.')
    return done('add:'+user,a[1]?'':'Добавлен в группу.',{users:{...users,[user]:[...new Set([...users[user],...groups])]}})
  }
  const access={
    start:{users:{student,editor:['editor','photos']},login:'student',active:student,password:false,refused:false,ok:false},
    prompt:s=>s.login+'@daymayr:~',complete:['student','photoadmin','sudo','root','/bin/bash','editor','catalog'],
    panels:s=>[
      ['Учебный сервер · DAYMAYR',[
        ['Кто вошёл',s.login],['Группы этого сеанса',s.active.join(', ')],
        ['Результат проверки',s.ok?'photoadmin получил ответ root':s.refused?'Был отказ':'Пока не проверяли',s.refused&&!s.ok]]],
      ['Заявка на смену',[
        ['Администратор фото',s.users.photoadmin?s.users.photoadmin.join(', '):'Учётки ещё нет'],
        ['Локальный пароль',s.password?'Установлен в тренажёре':'Не задан'],
        ['Пароль root','Заблокирован'],
        ['Редактор',s.users.editor.join(', ')]]]],
    run(s,c){
      const on=s.login==='photoadmin'
      if(c==='whoami'||c==='id -un')return done('me',s.login)
      if(c==='groups'||c==='id -Gn'||c==='id -nG')return done('session',s.active.join(' '))
      if(c==='sudo whoami'||c==='sudo id -un'){
        if(!s.active.includes('sudo'))return {out:'photoadmin is not in the sudoers file.',bad:true,proof:'refused',patch:{refused:true}}
        if(on&&!s.refused)return {out:'root',more:'У дежурного уже есть права. Пропущена проверка до добавления в группу.'+recovery(s,'sudo')}
        if(!on)return {out:'root',proof:'admin',more:'Сейчас это права student. Для сравнения войди под photoadmin и повтори проверку.'}
        return done('approved','root',{ok:true})
      }
      if(c==='exit'||c==='logout')return on?{...done('back','logout',{login:'student',active:student}),halt:true,more:'Сеанс сменился. Введи следующую команду отдельно.'}:deny('Это основной сеанс student. Оставь его открытым. Проверь имя через `whoami`.')
      if(c==='sudo -iu photoadmin'||c==='sudo -i -u photoadmin'){
        if(on)return deny('Ты уже под photoadmin. Для входа заново сначала вернись к student.')
        if(!s.users.photoadmin)return deny('Учётной записи photoadmin пока нет.')
        return {...done('login','',{login:'photoadmin',active:s.users.photoadmin}),halt:true,more:'Сеанс сменился. Введи следующую команду отдельно.'}
      }
      if(on&&c.startsWith('sudo ')&&!s.active.includes('sudo'))return deny('Сейчас у photoadmin нет административных прав. Вернись к student через exit.')
      if(/^sudo useradd (?:-m -s \/bin\/bash|-s \/bin\/bash -m) photoadmin$/.test(c)){
        if(s.users.photoadmin)return deny('Учётка photoadmin уже есть.'+recovery(s,'photoadmin'),'useradd: user ‘photoadmin’ already exists')
        return done('create','',track(s,'photoadmin',{users:{...s.users,photoadmin:['photoadmin']}}))
      }
      if(c==='sudo passwd photoadmin'){
        if(!s.users.photoadmin)return deny('Сначала нужна учётная запись.')
        return done('password','passwd: password updated successfully',{password:true})
      }
      if(/^sudo passwd (?:-S|--status) root$/.test(c))return done('root','root L 2026-10-12 0 99999 7 -1')
      if(c.startsWith('sudo passwd '))return deny('Менять пароль можно только у photoadmin. Пароли в строку команды вводить нельзя.')
      if(c==='sudo -l -U photoadmin'&&s.users.photoadmin)return done('policy',s.users.photoadmin.includes('sudo')?'User photoadmin may run the following commands on daymayr:\n    (ALL : ALL) ALL':'User photoadmin is not allowed to run sudo on daymayr.')
      if(/^(useradd|passwd|usermod)\b/.test(c))return needAdmin()
      const result=groupQuery(c,s.users)||add(c,s.users,['sudo','catalog'])
      if(result?.patch){
        const user=result.proof.slice(4),role={photoadmin:'sudo',editor:'catalog'}[user]
        if(!role||result.patch.users[user].some(g=>g!==role&&!s.users[user].includes(g)))
          return deny('Полные права согласованы только для дежурного. Редактору нужен доступ к каталогу.')
        if(user==='photoadmin'&&!s.refused){
          const added=!s.users.photoadmin.includes('sudo')
          if(added)result.patch=track(s,'sudo',result.patch)
          result.more='Дежурный уже в группе sudo. Для сравнения нужна проба до добавления в группу.'+(added?' '+reset:recovery(s,'sudo'))
        }
      }
      return result
    },
    steps:[
      show('Чья это смена','У DAYMAYR новый дежурный. Только на учебной машине ему согласовали полные права. Сначала узнай свой логин, чтобы не перепутать сеансы.','whoami',[['whoami','имя текущего пользователя']],(s,p)=>p==='me'&&s.login==='student'),
      trial('photoadmin',show('Отдельное имя для входа','Создай дежурному запись `photoadmin`. Команда с `sudo` выполнится от администратора root. В обычной работе такие права дают только по согласованию.','sudo useradd -m -s /bin/bash photoadmin',[['sudo','на этом сервере выполнить от root'],['useradd -m','создать пользователя и дом'],['-s /bin/bash','выбрать командную оболочку'],['photoadmin','новый логин']],saw('create'))),
      afterTrial(show('Настрой вход','Задай пароль на учебной машине. На сервере его вводят дважды, символы не видны. Здесь это сделает тренажёр. Свой пароль нигде не пиши.','sudo passwd photoadmin',[['passwd','задать пароль'],['photoadmin','для кого']],saw('password'))),
      show('Новый сеанс','Зайди под дежурным из сеанса student. В приглашении сменится имя. Пароль root нам для этого не нужен.','sudo -iu photoadmin',[['-i','открыть оболочку как при входе'],['-u photoadmin','под этим пользователем']],(s,p)=>p==='login'&&s.password),
      trial('sudo',goal('Доступ до изменения','Узнай, от чьего имени дежурный может выполнить `whoami` через `sudo`. Если получишь отказ, сохрани его для сравнения.','sudo whoami','Вспомни, как запустить команду от root. Учебный пароль уже введён.',saw('refused'))),
      afterTrial(show('Вернись к student','`not in the sudoers file` означает, что правило sudo не разрешает доступ. Дежурный не может выдать его себе сам. Закрой вложенный сеанс.','exit',[['exit','закончить текущую оболочку и вернуться к предыдущей']],(s,p)=>s.login==='student'&&s.refused&&['back','me'].includes(p))),
      show('Добавь группу','На этом сервере правило sudo разрешает группе `sudo` выполнять команды от root. На другой машине правила могут отличаться. Добавь дежурного, сохранив прежние группы.','sudo usermod -aG sudo photoadmin',[['usermod','изменить пользователя'],['-a','добавить к прежнему списку'],['-G','список дополнительных групп, без -a заменит старый'],['sudo','имя группы из местного правила'],['photoadmin','кому выдаём доступ']],saw('add:photoadmin')),
      {...show('Сверь запись','Сверь запись дежурного в базе. Слева от двоеточия логин, справа здесь сначала основная группа `photoadmin`, затем дополнительная `sudo`. В открытом сеансе список мог остаться прежним.','groups photoadmin',[['groups','показать группы, без логина — свои в этом сеансе'],['photoadmin','проверить запись дежурного в базе']],(s,p)=>p==='groups:photoadmin'&&s.users.photoadmin.includes('sudo')),
        feedback:{session:'Это группы текущего сеанса. Для проверки записи в базе добавь логин `photoadmin`.'}},
      goal('Подхвати группы','Текущие процессы сохраняют прежние группы. Открой новый сеанс дежурного из student.','sudo -iu photoadmin','Вернись к команде входа с ключами `-i` и `-u`.',(s,p)=>p==='login'&&s.active.includes('sudo')),
      own('Сравни с отказом','Повтори от имени дежурного ту же проверку через sudo. В ответе должен появиться `root`.','sudo whoami','Проверь, от чьего имени выполняется одна команда. В приглашении останется photoadmin.',(s,p)=>p==='approved'&&s.refused),
      {...own('Кто остался в оболочке','Право действовало на одну команду. Покажи группы самого сеанса без указания пользователя.','groups','Убери имя после команды просмотра групп.',(s,p)=>p==='session'&&s.login==='photoadmin'),
        feedback:{session:'Сейчас ты под student. Для проверки групп дежурного снова войди под photoadmin.'}},
      own('Проверь второе условие','Вернись к student. Для сдачи дежурства нужно отдельно проверить пароль root.','exit','Закрой вложенную оболочку. Смотри на логин слева от @.',(s,p)=>s.login==='student'&&s.ok&&['back','me'].includes(p)),
      own('Не открывай вход root','Посмотри статус пароля root с ключом `-S` у знакомой команды паролей. Буква L означает блокировку пароля. Другие способы входа проверяют отдельно.','sudo passwd -S root','Нужны полномочия администратора. Укажи только статус и имя root.',(s,p)=>p==='root'&&s.login==='student'&&s.password&&s.ok),
      own('Доступ к каталогу','Редактор `editor` уже работает в группе `photos`. Амина поручила ему и каталог. Добавь группу `catalog`, сохранив доступ к фото.','sudo usermod -aG catalog editor','С `-aG` достаточно указать новую группу и логин. Основную группу и прежние дополнительные перечислять не нужно.',saw('add:editor')),
      {...own('Проверь редактора','Покажи группы редактора. В выводе groups слева от двоеточия `editor` — логин, справа `editor` — основная группа. Проверь дополнительные группы `photos` и `catalog`. Группы `sudo` быть не должно.','groups editor','Запроси группы по логину редактора, иначе увидишь свои.',(s,p)=>p==='groups:editor'&&s.users.editor.includes('photos')&&s.users.editor.includes('catalog')&&!s.users.editor.includes('sudo')),
        feedback:{session:'Это группы текущего сеанса. Добавь логин редактора `editor`. Входить под ним не нужно.',admin:'Чтобы проверить группы редактора, укажи его логин `editor` при запросе групп.'}}
    ],
    end:['Проверка дежурного пройдена','Имя у дежурного своё. Вход через пароль root остался закрытым. Для работы только с фотографиями хватило бы группы проекта, полные права тут нужны дежурному учебного сервера.']
  }

  const staffStart={student,'leila.m':['leila.m','managers'],'said.i':['said.i'],'ruslan.a':['ruslan.a','designers']}
  const staffNames=['aslan.a','leila.m','said.i']
  const staffChecks=[...staffNames.map(user=>'groups '+user),'sudo passwd -S ruslan.a','sudo chage -l ruslan.a']
  const summary='Пароль Руслана заблокирован'
  function reportIssue(s){
    const labels=['группы Аслана','группы Лейлы','группы Саида','статус пароля Руслана','срок учётки Руслана','вывод о блокировке']
    const i=s.report.findIndex((row,n)=>n>=labels.length||row!==(n===5?summary:staff.run(s,staffChecks[n])?.out))
    if(i>=0)return (labels[i]?'Проверь запись '+(i+1)+' про '+labels[i]+'.':'В отчёте есть повторы.')+' Запиши группы Аслана через `>`, остальные записи добавляй через `>>`.'
  }
  const reportNext=[
    'Начни отчёт с групп Аслана.',
    'Группы Аслана на месте. Через `>>` допиши группы Лейлы, затем Саида.',
    'Группы Лейлы сохранены. Теперь допиши группы Саида.',
    'Группы троих сотрудников сохранены. Добавь статус пароля Руслана и срок действия его учётки.',
    'Статус пароля записан. Осталось дописать срок учётки Руслана.',
    'Все пять записей на месте. В конце поясни отделу кадров, что пароль Руслана заблокирован.',
    'В отчёте пять записей и пояснение для отдела кадров. Прочитай файл и сверь все строки.'
  ]
  const reportAdvice=s=>reportIssue(s)||reportNext[s.report.length]
  const completeReport=(s,count)=>s.report.length===count&&!reportIssue(s)&&s.locked&&s.expired&&
    staffNames.every((user,i)=>s.users[user]?.includes(i===2?'interns':'developers'))&&s.users['leila.m'].includes('managers')
  const staff={
    start:{users:staffStart,groups:['managers','interns'],locked:false,expired:false,report:[]},
    complete:['developers','interns','managers','aslan.a','leila.m','said.i','ruslan.a','~/hr_report.txt'],
    panels:s=>[
      ['Команда магазина',[
        ['aslan.a · сайт',s.users['aslan.a']?.join(', ')||'Нет учётки',!s.users['aslan.a']?.includes('developers')],
        ['leila.m · менеджер и сайт',s.users['leila.m'].join(', '),!s.users['leila.m'].includes('developers')],
        ['said.i · стажёр',s.users['said.i'].join(', '),!s.users['said.i'].includes('interns')]]],
      ['Передача смены',[
        ['Пароль ruslan.a',s.locked?'Заблокирован':'Действует',s.users['said.i'].includes('interns')&&!s.locked],
        ['Срок учётки ruslan.a',s.expired?'Истёк':'Не истёк',s.locked&&!s.expired],
        ['Отчёт',s.report.map(r=>r.startsWith('Last password')?'Срок учётки':r.split(' : ')[0]).join('\n')||'Пусто']]]],
    run(s,c){
      if(c==='groups'||c==='id -Gn'||c==='id -nG')return done('self',student.join(' '))
      const q=groupQuery(c,s.users)
      if(q)return q
      if(c==='sudo groupadd developers'||c==='sudo addgroup developers'){
        if(s.groups.includes('developers'))return deny('Группа уже есть. Проверь запись через `getent group developers`.')
        return done('group',c.includes('addgroup')?'Adding group \`developers’ ...':'',{groups:[...s.groups,'developers']})
      }
      if(/^(?:sudo )?getent group developers$/.test(c))return {out:s.groups.includes('developers')?'developers:x:'+numbers.developers+':'+Object.keys(s.users).filter(k=>s.users[k].includes('developers')).join(','):'',proof:s.groups.includes('developers')?'exists':'absent',bad:!s.groups.includes('developers')}
      if(c==='sudo adduser aslan.a')return deny('Здесь adduser обычно не разрешает точку в логине. Уточни правило для согласованного имени через --allow-bad-names.')
      if(/^sudo (?:useradd -m(?: -s \/bin\/bash)?|adduser --allow-bad-names) aslan\.a$/.test(c)){
        if(s.users['aslan.a'])return deny('Учётка aslan.a уже есть.'+recovery(s,'aslan.a'))
        return done('created','Домашняя папка создана. Тренажёр отдельно задал учебный пароль Аслана.',track(s,'aslan.a',{users:{...s.users,'aslan.a':['aslan.a']}}))
      }
      if(c==='sudo usermod -L ruslan.a'||c==='sudo passwd -l ruslan.a')return done('locked',c.includes('passwd')?'passwd: password changed.':'',{locked:true})
      if(/^sudo passwd (?:-S|--status) ruslan\.a$/.test(c))return done('status','ruslan.a '+(s.locked?'L':'P')+' 2026-10-12 0 99999 7 -1')
      if(/^sudo (?:usermod (?:-e|--expiredate)|chage -E) (?:1|1970-01-02) ruslan\.a$/.test(c))return done('expired','',{expired:true})
      if(c==='sudo chage -l ruslan.a')return done('expiry','Last password change                                    : Oct 12, 2026\nPassword expires                                        : never\nPassword inactive                                       : never\nAccount expires                                         : '+(s.expired?'Jan 02, 1970':'never')+'\nMinimum number of days between password change          : 0\nMaximum number of days between password change          : 99999\nNumber of days of warning before password expires       : 7')
      const row=c.match(/^(.+?) *(>>?) *(?:~\/|\/home\/student\/|\.\/)?hr_report\.txt$/)
      if(row){
        const command=row[1].replace('passwd --status ','passwd -S ').replace(/^sudo (?=groups )/,'')
        const note=command.match(/^echo (['"]?)(.+)\1$/)
        if(note&&(!completeReport(s,5)||row[2]!=='>>'||note[2]!==summary))return deny('Проверь все пять записей. Допиши согласованную фразу о блокировке, сохранив предыдущие строки.')
        const groups=command.startsWith('groups ')&&command.split(' ').slice(1).every(name=>staffNames.includes(name))
        if(!note&&!groups&&!staffChecks.includes(command))return
        const result=note?{out:summary}:staff.run(s,command)
        if(result.error)return result
        const report=row[2]==='>'?[]:[...s.report]
        report.push(...(groups?result.out.split('\n'):[result.out]))
        if(report.length>6)return deny('Отчёт уже содержит повторы. Начни заново с первой строки и одного знака >.')
        return {patch:{report},proof:'write',more:reportAdvice({...s,report})}
      }
      if(/^cat (?:~\/|\/home\/student\/|\.\/)?hr_report\.txt$/.test(c))return s.report.length?{proof:'read',out:s.report.join('\n'),more:reportAdvice(s)}:deny(reportNext[0])
      if(/^(useradd|adduser|groupadd|usermod|chage|passwd)\b/.test(c))return needAdmin()
      const change=add(c,s.users,s.groups)
      if(change?.patch){
        const user=change.proof.slice(4),role=user==='said.i'?'interns':'developers'
        if(!staffNames.includes(user)||change.patch.users[user].length!==2+(user==='leila.m'?1:0)||!change.patch.users[user].includes(role))return deny('Сверь роль с заявкой. Тренажёр не выдаёт лишние права.')
      }
      return change
    },
    steps:[
      goal('Смена перед съёмкой','Аслан и Лейла займутся сайтом DAYMAYR. Саид пришёл на стажировку. Лейла продолжит работать и менеджером. Покажи её нынешние группы, чтобы сохранить доступ.','groups leila.m','После команды просмотра групп напиши логин сотрудника.',saw('groups:leila.m')),
      show('Одна группа на команду','Заведи обычную группу проекта `developers`. Позже ей дадут доступ к коду.','sudo groupadd developers',[['sudo','создать группу может администратор'],['groupadd','завести группу'],['developers','имя группы сайта']],(s,p)=>['group','exists'].includes(p)&&s.groups.includes('developers')),
      trial('aslan.a',show('Новая учётка','Создай Аслану логин с точкой и домашнюю папку. На этой машине adduser спросит пароль. Для каждой учётки нужен свой учебный пароль. Здесь его задаст тренажёр.','sudo adduser --allow-bad-names aslan.a',[['sudo adduser','создать пользователя и дом, настроить вход'],['--allow-bad-names','разрешить согласованное исключение из правил имени'],['aslan.a','логин с точкой']],saw('created'))),
      afterTrial(goal('Допуск к проекту','Добавь `aslan.a` в `developers`. Права на управление всей машиной ему не нужны.','sudo usermod -aG developers aslan.a','При дополнении групп нужны ключи `-aG`. Сначала название группы, затем логин.',saw('add:aslan.a'))),
      own('Две роли Лейлы','Пусть `leila.m` работает и с сайтом, и с прежней командой. Сохрани ей группу менеджеров.','sudo usermod -aG developers leila.m','Добавь ей группу, которую только что получил Аслан.',saw('add:leila.m')),
      own('Стажёр отдельно','У `said.i` уже есть логин. Добавь его только в группу стажёров `interns`.','sudo usermod -aG interns said.i','Как с Лейлой, только группа и логин другие.',saw('add:said.i')),
      goal('Проверь обе роли','Снова покажи группы Лейлы. Сравни со списком в начале. После нового входа ей понадобятся обе рабочие группы.','groups leila.m','Запроси группы конкретного человека, иначе увидишь свои.',(s,p)=>p==='groups:leila.m'&&['managers','developers'].every(g=>s.users['leila.m'].includes(g))),
      show('Закончился договор','Руслан больше не работает в магазине. По заявке заблокируй локальный пароль `ruslan.a`. Ключи и уже открытые сеансы проверяют отдельно.','sudo usermod -L ruslan.a',[['-L','lock, заблокировать пароль'],['ruslan.a','чей пароль']],saw('locked')),
      goal('Что уже закрыто','Проверь статус пароля Руслана. Буква L относится только к паролю. Не забудь отдельно проверить срок действия учётки.','sudo passwd -S ruslan.a','Как при проверке пароля root в прошлом уроке.',(s,p)=>p==='status'&&s.locked),
      show('Задай истёкший срок','Для новых входов на этой машине нужна действующая учётка. Установи дату в прошлом. Активные подключения это само по себе не прервёт.','sudo usermod -e 1970-01-02 ruslan.a',[['-e','срок действия учётной записи'],['1970-01-02','давно прошедшая дата']],saw('expired')),
      show('Сверь дату','Посмотри сроки действия учётки и пароля. Найди `Account expires`. Дата должна быть в прошлом, даже если у пароля стоит never.','sudo chage -l ruslan.a',[['sudo chage','просмотреть или изменить сроки чужой учётки'],['-l','только показать сроки'],['ruslan.a','чью учётку проверяем']],(s,p)=>p==='expiry'&&s.locked&&s.expired),
      own('Начни отчёт','Амина ждёт отчёт. Запиши вывод команды групп Аслана в новый файл `~/hr_report.txt`.','groups aslan.a > ~/hr_report.txt','После команды просмотра групп поставь `>` и путь к файлу.',(s,p)=>p==='write'&&completeReport(s,1)),
      own('Не затри первую строку','В тот же файл допиши группы Лейлы, затем группы Саида. Сохрани запись об Аслане.','groups leila.m >> ~/hr_report.txt && groups said.i >> ~/hr_report.txt','Знак `>>` сохраняет предыдущие строки. Можно перечислить логины через пробел или дописать их группы по очереди.',(s,p)=>p==='write'&&completeReport(s,3)),
      own('Оба подтверждения','В конец отчёта добавь статус пароля Руслана, следом сведения о сроке его учётки.','sudo passwd -S ruslan.a >> ~/hr_report.txt && sudo chage -l ruslan.a >> ~/hr_report.txt','Повтори обе проверки Руслана, каждый раз дописывая вывод в тот же файл через `>>`.',(s,p)=>p==='write'&&completeReport(s,5)),
      {...own('Прочитай отчёт','Проверь файл перед передачей смене. Ищи обе группы у Лейлы, стажёра в `interns` и дату окончания доступа Руслана.','cat ~/hr_report.txt','Распечатай весь файл командой чтения текста.',(s,p)=>p==='read'&&(completeReport(s,5)||completeReport(s,6))),
        next:(s,n)=>n+(completeReport(s,6)?2:1)},
      own('Итог для отдела кадров','Буква L понятна не всем. В конец того же файла допиши отдельной строкой «Пароль Руслана заблокирован» без кавычек.','echo "'+summary+'" >> ~/hr_report.txt','Передай фразу в кавычках команде `echo`. Сохрани все пять записей.',(s,p)=>p==='write'&&completeReport(s,6))
    ],
    end:['Смена готова','У каждого своя роль. Отчёт повторяет фактические группы и обе проверки Руслана. Для полного отзыва доступа ещё проверяют ключи, внешние сервисы и уже открытые сеансы.']
  }

  // In these fixtures the effective permissions come only from the Unix mode.
  // There are no ACLs. Files in an open directory can still be replaced.
  const bits=n=>parseInt(n,8)
  const symbolic=(mode,dir=false)=>{
    const m=bits(mode)
    const chars=[...'rwxrwxrwx'].map((ch,i)=>m&(1<<(8-i))?ch:'-')
    if(m&0o2000)chars[5]=chars[5]==='x'?'s':'S'
    if(m&0o1000)chars[8]=chars[8]==='x'?'t':'T'
    return (dir?'d':'-')+chars.join('')
  }
  const row=(name,[owner,group,mode,dir=false,size=0])=>symbolic(mode,dir)+' '+(dir?2:1)+' '+owner+' '+group+' '+(dir?4096:size)+' Dec 30 10:00 '+name
  const allowed=([owner,group,mode],user,groups,flag)=>{
    const shift=user===owner?6:groups.includes(group)?3:0
    return ((bits(mode)>>shift)&flag)===flag
  }
  const fileName=(input,dir)=>(dir&&input.startsWith(dir)?input.slice(dir.length):input).replace(/^(?:\.\/+)+/,'').replace(/\/+$/,'')
  const notDir=(op,input)=>deny('После имени файла убери конечный слеш. С ним нужен каталог. Тренажёр оставил права без изменений.',
    op+": cannot access '"+input+"': Not a directory")
  // Restrict changes to named fixtures. A symbolic mode is accepted when
  // it has the same effect as the requested octal mode.
  function change(c,s,cwd,authors){
    const m=c.match(/^sudo (chown|chgrp|chmod) (\S+) (.+)$/)
    if(!m)return
    const [,op,value,paths]=m,files={...s.files}
    for(const input of paths.split(' ')){
      const name=fileName(input,cwd)
      if(!Object.hasOwn(files,name))return deny('Проверь путь. Тренажёр меняет только файлы и папки этой задачи.')
      let [owner,group,mode,dir]=files[name]
      if(input.endsWith('/')&&!dir)return notDir(op,input)
      if(op==='chmod'){
        if(/^0?[0-7]{3}$/.test(value))mode=(dir&&bits(mode)&0o2000?'2':'')+value.slice(-3)
        else if(/^[12][0-7]{3}$/.test(value)&&dir)mode=value
        else if(value==='g+s'&&dir)mode=(bits(mode)|0o2000).toString(8)
        else if((value==='+t'||value==='o+t')&&dir)mode=(bits(mode)|0o1000).toString(8)
        else if(/^[ugo]+[+-][rwx]+(?:,[ugo]+[+-][rwx]+)*$/.test(value)){
          let n=bits(mode)
          for(const clause of value.split(',')){
            const [,who,how,what]=clause.match(/^([ugo]+)([+-])([rwx]+)$/)
            for(const x of who)for(const y of what){
              const mask=1<<('ogu'.indexOf(x)*3+'xwr'.indexOf(y))
              n=how==='+'?n|mask:n&~mask
            }
          }
          mode=n.toString(8).padStart(3,'0')
        }else return deny('Укажи три цифры от 0 до 7 для обычных прав. Первой можно добавить специальную цифру каталога.')
        if(mode.endsWith('7')||bits(mode)&2)return deny('Этим ты разрешишь запись посторонним. В упражнении такое изменение остановлено. Сверь последнюю цифру.')
      }else{
        const [user,g]=op==='chgrp'?['',value]:value.split(':')
        // Автор может быть указан при восстановлении только своего файла.
        const author=authors?.[name]
        const ownerOK=!user||user===author||s.owners.includes(user)
        const groupOK=!g||g===author||s.groups.includes(g)
        if(!ownerOK||!groupOK||(!user&&!g)||value.split(':').length>2||value.endsWith(':'))return deny('Проверь владельца и группу. Записывай их как имя:группа. У chgrp указывают только группу.')
        owner=user||owner;group=g||group
      }
      if(!matches(s,name,owner,group,mode))files[name]=[owner,group,mode,...files[name].slice(3)]
    }
    return done('changed','',{files})
  }
  const matches=(s,file,who,group,mode)=>s.files[file]?.slice(0,3).join(':')===[who,group,mode].join(':')
  function inspect(c,s,cwd){
    const m=c.match(/^(?:sudo )?ls -(l|dl|ld|al|la) (.+)$/)
    if(!m)return
    const inputs=m[2].split(' '),entries=inputs.map(path=>fileName(path,cwd))
    const wrong=inputs.find((path,i)=>path.endsWith('/')&&Object.hasOwn(s.files,entries[i])&&!s.files[entries[i]][3])
    if(wrong)return notDir('ls',wrong)
    if(entries.some(n=>!Object.hasOwn(s.files,n)||!m[1].includes('d')&&s.files[n][3]))return
    return done('list:'+entries.join(' '),entries.map(n=>row(n,s.files[n])).join('\n'))
  }
  const canUpload=s=>matches(s,'gallery','lena','uploads','775')&&allowed(s.files.gallery,'www-data',s.users['www-data'],3)
  const settingsAccess=(s,files=s.files)=>[...files['settings.php'],...s.users['www-data']].join(':')
  function projectIssue(s){
    if(!matches(s,'settings.php','lena','web-team','600'))return 'Проверь `settings.php`. Верни `lena:web-team` и режим `600`, чтобы только Лена могла читать и менять настройки.'
    if(!s.denied)return 'Права настроек восстановлены. Подтверди отказ для службы через `sudo -u www-data test -r settings.php`.'
    if(!matches(s,'index.html','lena','web-team','644'))return 'Проверь `index.html`. У страницы должны остаться `lena:web-team` и режим `644`.'
    if(!s.uploaded||!canUpload(s))return 'Проверь владельца, группу и режим папки gallery. Восстанови `lena:uploads` и `775`, затем повтори загрузку от www-data.'
    if(!matches(s,'backup.sh','lena','web-team','750'))return 'Проверь `backup.sh`. Нужны `lena:web-team` и режим `750`, чтобы группа могла читать и запускать скрипт.'
  }
  const projectReady=s=>!projectIssue(s)
  const roleFiles={
    prompt:'student@daymayr:/srv/showroom',complete:['index.html','settings.php','gallery/','backup.sh','www-data','lena','rita','web-team','uploads'],
    start:{
      users:{'www-data':['www-data'],lena:['lena','web-team'],rita:['rita','web-team']},groups:['web-team','uploads'],owners:['root','lena'],
      files:{'index.html':['root','root','600'],'settings.php':['lena','web-team','644'],gallery:['root','root','755',true],'backup.sh':['lena','web-team','640']},
      public:false,uploaded:false,uploadFailed:false,denied:false
    },
    panels:s=>[
      ['Учебный проект · /srv/showroom',Object.entries(s.files).map(([name,[owner,group,mode,dir]])=>[name,symbolic(mode,dir)+'\n'+owner+':'+group,(name!=='backup.sh'||s.denied)&&mode!==({'index.html':'644','settings.php':'600',gallery:'775','backup.sh':'750'})[name]])],
      ['Что может служба www-data',[
        ['Группы',s.users['www-data'].join(', ')],
        ['Запись в галерею',s.uploaded?'Проверена':s.uploadFailed?'Получен отказ':'Нужна проба',(s.public||s.uploadFailed)&&!s.uploaded],
        ['Файл настроек',s.denied?'Получен отказ':allowed(s.files['settings.php'],'www-data',s.users['www-data'],4)?'Читается службой':'Проверь от имени службы',s.uploaded&&!s.denied],
        ['Чтение страницы',s.public?'Проверено':s.pageCheck==='denied'?'Получен отказ':s.pageCheck==='changed'?'После изменения не проверяли':'Пока не проверяли']]]],
    run(s,c){
      const what=inspect(c,s)||groupQuery(c,s.users)
      if(what?.proof==='list:backup.sh')return {...what,more:projectIssue(s)}
      if(what)return what
      if(c==='ls -l'||c==='ls -l .')return done('list','total 4\n'+Object.keys(s.files).sort().map(name=>row(name,s.files[name])).join('\n'))
      if(c.startsWith('sudo usermod')||c.startsWith('sudo gpasswd')||c.startsWith('sudo adduser')){
        if(!c.includes('uploads'))return deny('Службе нужна только загрузка фото. На этом сервере для неё выделена группа uploads, без права изменять код.')
        const group=add(c,s.users,['uploads'])
        if(group?.patch&&group.proof!=='add:www-data')return deny('Доступ к загрузкам запросили только для службы www-data.')
        if(group?.patch&&!s.users['www-data'].includes('uploads'))Object.assign(group.patch,{uploaded:false,uploadFailed:false,denied:false})
        return group
      }
      if(/^(chmod|chown|chgrp)\b/.test(c))return needAdmin()
      const edit=change(c,s)
      if(edit){
        if(!edit.patch)return edit
        const {files}=edit.patch,patch={files}
        if(files.gallery!==s.files.gallery)Object.assign(patch,{uploaded:false,uploadFailed:false})
        if(files['settings.php']!==s.files['settings.php'])patch.denied=s.deniedFor===settingsAccess(s,files)
        if(files['index.html']!==s.files['index.html']&&(s.public||s.pageCheck))Object.assign(patch,{public:false,pageCheck:'changed'})
        const checkProject=s.uploaded||s.denied||files['backup.sh']!==s.files['backup.sh']
        return {...edit,patch,more:checkProject?projectIssue({...s,...patch}):undefined}
      }
      const m=c.match(/^sudo -u (www-data|lena|rita|nobody) (test -[rwx]|touch) (?:\.\/)?(index\.html|settings\.php|gallery\/photo\.jpg|backup\.sh)$/)
      if(m){
        const [,user,act,name]=m,groups=s.users[user]||[user]
        const touch=act==='touch'&&name==='gallery/photo.jpg'
        if(!touch&&(!s.files[name]||act==='touch'))return null
        const pass=allowed(s.files[touch?'gallery':name],user,groups,touch?3:({'test -r':4,'test -w':2,'test -x':1})[act])
        if(touch){
          const result=done((pass?'upload:':'noUpload:')+user,pass?'':"touch: cannot touch 'gallery/photo.jpg': Permission denied",
            user==='www-data'?{uploaded:pass,uploadFailed:!pass}:undefined)
          if(user!=='www-data')result.more='У каждого пользователя свои группы. Повтори пробу от имени службы www-data.'
          else if(!pass)result.more='Для загрузки нужны запись и вход в gallery. Проверь группу службы и права папки.'
          else result.more='Загрузка удалась. Для исходной пробы служба ещё не должна иметь права записи в gallery.'
          return {...result,bad:!pass}
        }
        // test itself is silent. Make the exit code visible in the simulator.
        const effect={}
        if(name==='index.html'&&act==='test -r'&&user==='nobody')Object.assign(effect,{public:pass,pageCheck:pass?'':'denied'})
        if(name==='settings.php'&&act==='test -r'&&user==='www-data'){
          effect.denied=!pass
          if(!pass)effect.deniedFor=settingsAccess(s)
        }
        const more=name==='backup.sh'&&act==='test -x'?projectIssue(s):undefined
        return {out:'[тренажёр · код выхода '+(pass?'0, да':'1, нет')+']',bad:!pass,proof:[user,name,act,pass].join(':'),patch:effect,more}
      }
    },
    steps:[
      show('Фото не загружаются','Лена не может загрузить фото на витрину DAYMAYR. Посмотри, кто владеет файлами проекта. Три тройки после первого знака — права владельца, группы и остальных.','ls -l',[['-l','права и имена владельцев'],['r · w · x','чтение, запись, выполнение'],['d в начале','папка, для входа в неё нужен x']],saw('list')),
      show('Верни страницу Лене','У страницы сейчас владелец root. Назначь Лену и группу редакторов. Владелец и права меняются разными командами.','sudo chown lena:web-team index.html',[['sudo','выполнить эту команду с правами администратора'],['chown','сменить владельца или группу'],['lena:web-team','владелец и группа'],['index.html','только эта страница']],s=>['600','644'].some(m=>matches(s,'index.html','lena','web-team',m))),
      show('Пусть читают все','На тестовой странице пока нет текста. Пусть её сможет менять только Лена, а читать — любой пользователь. Каждая цифра складывается из чтения 4, записи 2 и запуска 1.','sudo chmod 644 index.html',[['chmod','изменить права'],['6','4 + 2, владелец читает и пишет'],['4 и 4','группа и остальные только читают']],s=>matches(s,'index.html','lena','web-team','644')),
      show('Посмотри глазами гостя','Проверим чтение от имени постороннего пользователя nobody. Утилита test молчит. В тренажёре рядом покажем код выхода. Ноль означает «да».','sudo -u nobody test -r index.html',[['sudo -u nobody','запустить от имени гостя'],['test -r','разрешено ли читать файл']],saw('nobody:index.html:test -r:true')),
      goal('Воспроизведи сбой','Сайт работает под `www-data`. Попробуй создать от его имени пустой `gallery/photo.jpg`. Ищи отказ в записи. После каждой пробы тренажёр убирает тестовый снимок.','sudo -u www-data touch gallery/photo.jpg','После имени службы запусти команду создания пустого файла.',saw('noUpload:www-data')),
      goal('Раздели роли','Верхняя папка принадлежит root, служба менять её не может. Отдай только папку `gallery` Лене и отдельной группе `uploads`. Редактирование кода сайту не нужно.','sudo chown lena:uploads gallery','Вместе с именем владельца через двоеточие укажи группу загрузок.',s=>['755','775'].some(m=>matches(s,'gallery','lena','uploads',m))),
      goal('Разреши добавлять фото','На папке нужны чтение, запись и вход для Лены и группы. Остальные могут видеть список и входить, без записи. Подбери три цифры.','sudo chmod 775 gallery','Все три действия дают 4 + 2 + 1. Чтение и вход дают 4 + 1.',s=>matches(s,'gallery','lena','uploads','775')),
      own('Добавь службу','Добавь пользователя службы `www-data` в группу загрузок. Сохрани прежние группы. Уже запущенной службе потребуется перезапуск, наша проверка запустит новый процесс.','sudo usermod -aG uploads www-data','У `usermod` ключ `-a` добавляет к прежнему списку. После `-G` укажи группу, затем пользователя. Без `-a` прежние дополнительные группы пропадут.',saw('add:www-data')),
      own('Повтори загрузку','Проверь ещё раз создание `gallery/photo.jpg` от имени службы. Теперь ожидаем успех.','sudo -u www-data touch gallery/photo.jpg','Повтори действие, на котором получил Permission denied.',(s,p)=>p==='upload:www-data'&&canUpload(s)),
      own('Личные настройки','`settings.php` по ошибке доступен всем. Оставь только Лене чтение и запись, остальным закрой даже чтение.','sudo chmod 600 settings.php','По одной цифре для Лены, группы и остальных. Ноль снимает все три права.',s=>matches(s,'settings.php','lena','web-team','600')),
      own('Проверь запрет','От лица `www-data` проверь возможность читать `settings.php`, не печатая содержимое. Здесь правильный результат — отказ.','sudo -u www-data test -r settings.php','Используй ту же проверку чтения, что у гостя, теперь с именем службы.',saw('www-data:settings.php:test -r:false')),
      own('Право на запуск','Группа редакторов должна читать и запускать `backup.sh`. Лена сможет ещё и менять его, остальные не получат доступа. Выставь права.','sudo chmod 750 backup.sh','Для запуска файла нужен бит 1. У группы вместе с чтением получится 5.',projectReady),
      own('Сверь три тройки','Покажи подробный список только для `backup.sh`. Слева ожидаем `rwx`, у группы `r-x`, в конце три дефиса.','ls -l backup.sh','Сначала ключ подробного списка, затем имя файла.',(s,p)=>p==='list:backup.sh'&&projectReady(s)),
      own('Проверка снаружи','Убедись, что служба сайта не может запускать `backup.sh`. У `test` для запуска есть ключ `-x`.','sudo -u www-data test -x backup.sh','Запусти проверку от имени www-data. Нужен код выхода 1.',(s,p)=>p==='www-data:backup.sh:test -x:false'&&projectReady(s)),
      own('Проверка изнутри','Рита входит в web-team. От имени `rita` проверь право запуска того же скрипта. Сам скрипт не запускай. Сравни ответ с результатом службы.','sudo -u rita test -x backup.sh','Повтори проверку запуска под другим именем. Участнице группы нужен код выхода 0.',(s,p)=>p==='rita:backup.sh:test -x:true'&&projectReady(s))
    ],
    end:['Служба загружает фото','Права на файл и на папку проверяют отдельно. Запись в папку позволяет заменять имена файлов внутри. На рабочем сайте держи загрузки отдельно от кода и настроек.']
  }

  const team='/srv/team',cart=team+'/cart.js',menu=team+'/menu.js'
  const profile='/etc/profile.d/drafts.sh'
  const existing='Маска действует только при создании файла. Повторный `touch` не изменит права.'
  const retryCreation=(name,changedHere)=>{
    const command=name===draft?'sudo -iu intern_max touch '+base+draft:'sudo -iu leila touch '+name
    return existing+' '+(changedHere?reset:restore)+' Затем создай файл через `'+command+'`.'
  }
  const creationHint=(s,name)=>s.trial===name?retryCreation(name,s.changedHere):existing
  const mayTouch=(file,user,groups)=>file[0]===user||allowed(file,user,groups,2)
  const maskOnly=()=>deny('Введи в поле профиля только цифры маски, без команды.')
  const noProfile=()=>deny('Это терминал. Цифры маски можно сохранить только в открытой форме профиля.')
  const crew={leila:['leila','developers'],said:['said','developers']}
  const teamAuthors={[cart]:'leila',[menu]:'leila'}
  const canEditCart=s=>s.files[cart]&&allowed(s.files[team],'said',crew.said,1)&&allowed(s.files[cart],'said',crew.said,2)
  const cartReady=s=>s.edited&&s.files[cart]?.[0]==='leila'&&canEditCart(s)
  const create=(s,dir,user,mask)=>[user,bits(s.files[dir][2])&0o2000?s.files[dir][1]:user,
    (0o666&~bits(mask)).toString(8).padStart(3,'0')]
  const modeAt=(s,name)=>s.files[name]?s.files[name].slice(0,2).join(':')+' · '+symbolic(s.files[name][2]):'Не создан'
  const inheritance={
    start:{groups:['developers'],owners:['root'],files:{[team]:['root','developers','770',true],'/srv/builds':['root','developers','770',true],[profile]:['root','developers','640',false,11]},
      masks:{leila:'0022',said:'0022'},edited:false,kept:false},
    complete:[team+'/',cart,menu,'/srv/builds/',profile,'leila','said'],
    panels:s=>[
      ['Файлы для витрины',[
        ['Правка Саида',s.edited?canEditCart(s)?'Дополнено':'Запись снова закрыта':'Не записана'],
        ['Папка team',symbolic(s.files[team][2],true)+' · developers'],
        ['cart.js',modeAt(s,cart),!!s.files[cart]&&!cartReady(s)],
        ['menu.js',modeAt(s,menu)]]],
      ['Новые файлы',[
        ['Маска при входе · developers',s.masks.leila],
        ['drafts.sh',modeAt(s,profile)],
        ['Папка builds',symbolic(s.files['/srv/builds'][2],true)],
        ['Чужая пробная сборка',s.kept?'Удаление запрещено':'Проверка впереди']]]],
    run(s,c,form){
      if(form){
        if(!s.editingMask)return
        if(!/^0?[0-7]{3}$/.test(c))return maskOnly()
        if(!/^0?007$/.test(c))return deny('Сохрани запрошенные права владельца и группы, для остальных сними все три бита.')
        return done('setmask','',{editingMask:false,masks:{leila:'0007',said:'0007'}})
      }
      if(/^\d+$/.test(c))return noProfile()
      if(c==='umask')return done('mask','0022')
      const read=c.match(/^sudo -(iu|i -u|u) (leila|said) (umask|cat \/etc\/profile\.d\/drafts\.sh|test -[rw] \/etc\/profile\.d\/drafts\.sh)$/)
      if(read){
        const [,login,user,op]=read
        const can=allowed(s.files[profile],user,crew[user],op.startsWith('test -w')?2:4)
        if(op==='umask'){
          if(login==='u')return deny('Здесь umask встроена в оболочку. Открой новый сеанс с `-i`, чтобы прочесть профиль.')
          if(!can)return {out:'0022',more:'Оболочка не смогла прочесть drafts.sh. Проверь право чтения у группы.'}
          return done('profile:'+user,s.masks[user])
        }
        if(op.startsWith('cat'))return can?done('read:'+user,'umask '+s.masks[user]):deny('Для загрузки профиля группе нужно чтение. Проверь режим `640` у drafts.sh.','cat: '+profile+': Permission denied')
        let more
        if(op.startsWith('test -w')){
          if(can)more='Группа developers может менять профиль. Убери у группы запись, сохрани чтение и повтори проверку.'
          else if(!allowed(s.files[profile],user,crew[user],4))more='Запись закрыта, но группа потеряла и чтение. Верни ей чтение, чтобы профиль применялся при входе.'
          else if(s.edited&&s.files[cart]?.[0]!=='leila')more='У `cart.js` сменился владелец. Верни файл Лейле через `sudo chown leila:developers /srv/team/cart.js` и повтори проверку профиля.'
          else if(s.edited&&!allowed(s.files[team],'said',crew.said,1))more='У Саида нет прохода к файлам. Верни группе право входа в `/srv/team` и повтори проверку профиля.'
          else if(s.edited&&!canEditCart(s))more='Профиль защищён, но в `/srv/team/cart.js` Саид снова не может писать. Верни группе запись и повтори проверку профиля.'
          else if(s.files[menu]&&s.files[menu][0]!=='leila')more='У `/srv/team/menu.js` сменился владелец. Верни файл Лейле через `sudo chown leila /srv/team/menu.js` и повтори проверку профиля.'
        }
        return {proof:user+':'+op.slice(5,7)+':'+can,bad:!can,out:'[тренажёр · код выхода '+(can?'0, да':'1, нет')+']',more}
      }
      if(c.startsWith('umask '))return deny('Команда в твоём терминале изменила бы маску лишь для твоей оболочки. Для Лейлы и Саида нужен профиль группы.')
      if(c==='ls -ld /tmp'||c==='ls -dl /tmp')return done('tmp','drwxrwxrwt 12 root root 4096 Dec 30 10:00 /tmp')
      if(c==='ls -l /usr/bin/passwd')return done('suid','-rwsr-xr-x 1 root root 68248 Dec 30 10:00 /usr/bin/passwd')
      const inspectOrEdit=inspect(c,s)||change(c,s,undefined,teamAuthors)
      if(inspectOrEdit){
        if(s.trial&&inspectOrEdit.proof==='list:'+s.trial)inspectOrEdit.more=creationHint(s,s.trial)
        return inspectOrEdit
      }
      const newFile=c.match(/^sudo -(?:iu|i -u|u) leila touch (\/srv\/team\/(?:cart|menu)\.js)$/)
      if(newFile){
        const name=newFile[1],current=s.files[name],out="touch: cannot touch '"+name+"': Permission denied"
        if(!allowed(s.files[team],'leila',crew.leila,current?1:3))
          return deny(current?'Лейле нужен вход в папку /srv/team.':'Для создания файла Лейле нужны запись и вход в папку /srv/team.',out)
        if(current){
          if(!mayTouch(current,'leila',crew.leila))
            return deny('У Лейлы нет права записи в `'+name+'`. Верни владельца и группу через `sudo chown leila:developers '+name+'`.',out)
          return {more:creationHint(s,name)}
        }
        const login=!c.startsWith('sudo -u ')&&allowed(s.files[profile],'leila',crew.leila,4)
        const file=create(s,team,'leila',login?s.masks.leila:'0022')
        const patch=track(s,name,{files:{...s.files,[name]:file}})
        const more=login?'Сверь наследование группы и маску при входе. ':'Без входа с доступным профилем действует обычная маска 0022. '
        return {proof:login?'created:'+name:'touch',patch,more:more+creationHint({...s,...patch},name)}
      }
      const write=c.match(/^sudo -u said (?:sh|bash) -c (['"])echo (?:ok|"ok"|'ok') *>> *(\/srv\/team\/(?:cart|menu)\.js)\1$/)
      if(write){
        const name=write[2]
        if(!s.files[name])return deny('Нужен существующий файл Лейлы. Иначе перенаправление создаст файл от имени Саида.')
        const out='sh: 1: cannot create '+name+': Permission denied'
        if(!allowed(s.files[team],'said',crew.said,1))return deny('Саиду нужен проход через /srv/team. Проверь x у группы папки.',out)
        if(!allowed(s.files[name],'said',crew.said,2))return {bad:true,proof:'refused:'+name,out,more:'Нет записи в сам файл. Проверь w у группы.'}
        const file=[...s.files[name].slice(0,3),false,(s.files[name][4]||0)+3]
        return {proof:'edit:'+name,patch:{files:{...s.files,[name]:file},edited:s.edited||name===cart},
          more:'При этих правах Саид может дописать строку. Для исходной пробы сначала убери у группы право записи в файл.'}
      }
      if(/^sudo -u said echo .*>>/.test(c))return deny('Знак >> обработает твоя оболочка. Чтобы запись шла от имени Саида, передай всю строку в кавычках через `sh -c`.')
      if(c==='sudo -u said rm /srv/builds/demo.zip'){
        if(!allowed(s.files['/srv/builds'],'said',crew.said,3))return deny('Сначала верни группе запись и вход в builds. Иначе отказ ничего не скажет о sticky bit.','rm: cannot remove demo.zip: Permission denied')
        if(!(bits(s.files['/srv/builds'][2])&0o1000))return deny('В учебной папке пока нет защиты от удаления чужого имени. Включи sticky bit перед пробой.')
        return {bad:true,proof:'kept',patch:{kept:true},out:"rm: cannot remove '/srv/builds/demo.zip': Operation not permitted"}
      }
      if(/^(?:chmod|chown)\b/.test(c))return needAdmin()
    },
    steps:[
      goal('Правка не сохраняется','Лейла и Саид собирают меню DAYMAYR. Они в группе developers, но у новых файлов бывает другая группа. Выведи права самой папки `/srv/team`. Ключ `-d` показывает папку, без её содержимого.','ls -ld /srv/team','Объедини подробный список `-l` с ключом `-d`.',saw('list:'+team)),
      show('Наследуй группу','У папки группа developers. Включи setgid. Тогда новые файлы будут получать группу папки. Право записи оно само не даёт.','sudo chmod g+s /srv/team',[['g+s','включить setgid для папки'],['/srv/team','здесь будут появляться файлы']],s=>matches(s,team,'root','developers','2770')),
      trial(cart,goal('Проба Лейлы','Создай от имени Лейлы в новом сеансе пустой файл `/srv/team/cart.js`. Смотри, какая группа ему досталась.','sudo -iu leila touch /srv/team/cart.js','После команды входа от leila можно сразу написать `touch` и путь.',(s,p)=>p==='created:'+cart&&matches(s,cart,'leila','developers','644'))),
      afterTrial(show('Что убрала маска','Обычный файл от touch запрашивает 666. Маска umask снимает биты. Проверь маску входа Лейлы. При 0022 останется 644, у группы только чтение.','sudo -iu leila umask',[['-iu leila','учесть профиль Лейлы'],['umask','показать маску создания файлов']],saw('profile:leila'))),
      show('Попробуй дописать строку','Саид хочет добавить к файлу Лейлы слово ok. Поручи запись его оболочке. Проверь, хватит ли прав.','sudo -u said sh -c \'echo ok >> /srv/team/cart.js\'',[['sudo -u said','от имени Саида'],['sh -c','запустить оболочку с указанной строкой'],['одинарные кавычки','знак >> разберёт оболочка Саида'],['>>','добавить строку в конец']],saw('refused:'+cart)),
      goal('Исправь существующий файл','У группы есть чтение, не хватает записи. Добавь только группе право писать в `cart.js`. Буква w означает запись.','sudo chmod g+w /srv/team/cart.js','У `chmod` запись для группы добавляется через `g+w`.',s=>matches(s,cart,'leila','developers','664')),
      own('Закрой жалобу','Пусть Саид повторит попытку дописать ok в тот же файл. Ожидаем тишину без отказа.','sudo -u said sh -c \'echo ok >> /srv/team/cart.js\'','Верни прошлую команду стрелкой вверх. Заодно проверь, чья оболочка выполнит перенаправление.',saw('edit:'+cart)),
      {...goal('Настрой новые файлы','Саид дописал строку. В профиле группы developers задай маску для новых файлов. Сохрани владельцу и группе запрошенные права, остальным закрой всё. Для обычного файла останется 660.','007','Цифра 0 сохраняет запрошенные биты. 7 снимает все три. Введи только цифры после umask.',saw('setmask')),set:{editingMask:true},form:[['mask','umask в /etc/profile.d/drafts.sh','Три цифры']]},
      own('Новая сессия Лейлы','При входе оболочка читает файлы профиля. Действует последняя заданная маска. Проверь её у Лейлы. У уже созданного cart.js права не изменятся.','sudo -iu leila umask','Спроси маску через вход от имени leila.',(s,p)=>p==='profile:leila'&&s.masks.leila==='0007'),
      trial(menu,own('Проверь на новом файле','В новом сеансе Лейлы создай `/srv/team/menu.js`. Нужна группа developers, у владельца и группы чтение и запись, у остальных ничего.','sudo -iu leila touch /srv/team/menu.js','При запуске через `-iu` применяется профиль. Группа берётся от папки, права от запроса и маски.',(s,p)=>p==='created:'+menu&&matches(s,menu,'leila','developers','660'))),
      afterTrial(own('Тот же коллега','Пусть Саид допишет ok в `menu.js`. Убедись, что в этот раз не пришлось вручную менять права.','sudo -u said sh -c \'echo ok >> /srv/team/menu.js\'','Повтори проверку записи с новым путём.',saw('edit:'+menu))),
      goal('Сборки в общей папке','В общей папке можно удалить чужое имя даже без записи в файл. Посмотри права самой папки `/tmp`. Последняя буква t обозначает sticky bit.','ls -ld /tmp','Используй подробный просмотр самой папки.',saw('tmp')),
      goal('Сохрани чужие имена','Включи sticky bit в `/srv/builds`. Удалять файлы смогут владелец папки, владелец файла или администратор. Здесь появится `T`, потому что у остальных нет `x`. В `/tmp` у них есть `x`, поэтому там `t`.','sudo chmod +t /srv/builds','У chmod специальный бит добавляется через `+t`.',s=>matches(s,'/srv/builds','root','developers','1770')),
      own('Саид проверяет защиту','В пробной папке Лейле принадлежит пустой `/srv/builds/demo.zip`. Только в тренажёре попробуй убрать его от имени Саида. Убедись, что система откажет.','sudo -u said rm /srv/builds/demo.zip','Перед командой удаления укажи, от какого пользователя её запустить.',(s,p)=>p==='kept'&&s.edited&&matches(s,menu,'leila','developers','660')),
      own('Кто читает профиль','Лейла уже получила маску. Проверь и Саида. Прочти от его имени `/etc/profile.d/drafts.sh`. Для такого файла достаточно права чтения, запускать его не нужно.','sudo -u said cat '+profile,'Укажи пользователя для одного действия, затем прочти файл через cat.',saw('read:said')),
      own('Только чтение','Файл профиля принадлежит root. От имени Саида проверь, что он не может его изменить. У `test` ключ `-w` проверяет запись без правки файла.','sudo -u said test -w '+profile,'Как при проверке чтения, укажи Саида и полный путь. Нужен код выхода 1.',
        (s,p)=>p==='said:-w:false'&&matches(s,profile,'root','developers','640')&&matches(s,team,'root','developers','2770')&&
          cartReady(s)&&matches(s,menu,'leila','developers','660')&&s.files[menu][4]>0&&s.kept&&matches(s,'/srv/builds','root','developers','1770'))
    ],
    end:['Саид может дополнять меню','Setgid задаёт группу новых файлов в папке. Маска убирает права при создании, а sticky bit ограничивает удаление и переименование чужих файлов.']
  }

  const base='/srv/daymayr/'
  const assignment={code:['developers','770'],design:['designers','775'],shared:['developers','775'],docs:['developers','755']}
  const users={dev_boris:['dev_boris','developers'],design_vera:['design_vera','designers'],dev_anna:['dev_anna','developers'],intern_max:['intern_max','designers']}
  const teamReady=s=>Object.entries(assignment).every(([d,[g,m]])=>matches(s,d,'root',g,m))
  const authors={'code/app.py':'dev_boris','code/main.py':'dev_anna','design/review.txt':'dev_anna','design/mockup.psd':'design_vera','design/draft.txt':'intern_max'}
  const draft='design/draft.txt'
  const cover='shared/cover.jpg'
  // В старой закладке нет отметки о пробе. Только шаг создания требует новый файл.
  const draftTrial=step=>{
    const retry=retryCreation(draft,false)
    return {...trial(draft,step),feedback:{['list:'+draft]:retry,draftExists:retry}}
  }
  const draftFeedback=(s,proof='draftExists')=>({proof:s.trial===draft?'draftRetry':proof,more:draftIssue(s)})
  function draftIssue(s){
    const file=s.files[draft]
    if(!file)return 'Создай `design/draft.txt` в новом сеансе Максима.'
    if(s.trial===draft)return creationHint(s,draft)
    if(file[0]!=='intern_max'||file[1]!=='intern_max')return 'У `design/draft.txt` сейчас `'+file[0]+':'+file[1]+'`. Верни владельца и группу через `sudo chown intern_max:intern_max design/draft.txt`.'
    if(file[2]!=='640')return 'У `design/draft.txt` должен остаться режим `640`. Верни его через chmod и повтори проверку.'
  }
  function authorIssue(s){
    for(const [name,user] of Object.entries(authors)){
      if(!s.files[name])return 'Сначала верни файл `'+name+'` от имени `'+user+'`.'
      if(s.files[name][0]!==user)
        return 'У `'+name+'` сменился владелец. Верни файл автору через `sudo chown '+user+' '+name+'` и повтори сверку.'
      if(!allowed(s.files[name],user,s.users[user],6))
        return 'У владельца `'+name+'` нет чтения или записи. Верни оба права через `sudo chmod u+rw '+name+'`, затем повтори проверку.'
    }
  }
  const ready=s=>s.denied&&teamReady(s)&&s.mask==='0027'&&!draftIssue(s)&&!authorIssue(s)&&!s.files['code/test.txt']
  const visitorReads=(s,name)=>allowed(s.files[name.split('/')[0]],'nobody',[],1)&&allowed(s.files[name],'nobody',[],4)
  const annaResult=s=>['code/main.py','design/review.txt'].map(f=>f.split('/')[0]+(s.files[f]?.[0]==='dev_anna'?' ✓':' —'))
  const project={
    prompt:'student@daymayr:/srv/daymayr',complete:['code/','design/','shared/','docs/',...Object.keys(users),'developers','designers'],
    start:{groups:['developers','designers'],owners:['root'],users,
      files:{...Object.fromEntries(Object.keys(assignment).map(d=>[d,['root','root','755',true]])),[cover]:['root','developers','644',false,52418]},mask:'0022',denied:false},
    panels:s=>[
      ['DAYMAYR · группы и права',Object.keys(assignment).map(d=>[d,s.files[d][1]+' '+s.files[d][2],!matches(s,d,'root',...assignment[d])])],
      ['Проверка ролей',[
        ['Анна',s.users.dev_anna.slice(1).join(', ')],
        ['Пробы Анны',annaResult(s).join(' · ')],
        ['Вера в code',s.denied?'Получила отказ':s.exposed?'Удалось записать файл':'Нужно проверить',!!s.exposed],
        ['Маска Максима',s.mask],
        ['Файлы проекта',Object.keys(s.files).filter(f=>!s.files[f][3]).map(f=>f+' · '+s.files[f][0]+' '+s.files[f][2]).join('\n')]]]],
    run(s,c,form){
      if(form){
        if(!s.editingMask)return
        if(!/^0?[0-7]{3}$/.test(c))return maskOnly()
        if(/^0?027$/.test(c))return done('profile','',{editingMask:false,mask:'0027'})
        const after=mode=>'0'+(mode&~bits(c)).toString(8).padStart(3,'0')
        return deny('Получится файл '+after(0o666)+' и папка '+after(0o777)+'. Нужны 0640 и 0750. У группы сохрани вход в папку, убери только запись.')
      }
      if(/^\d+$/.test(c))return noProfile()
      const q=groupQuery(c,s.users)
      if(q)return q
      if(/^sudo (?:usermod|adduser|gpasswd) /.test(c)){
        if(!c.includes('dev_anna')||!c.includes('designers'))return deny('Нужны только дополнительные права Анны на дизайн. У остальных уже есть свои роли.')
        return add(c,s.users,['designers'])
      }
      if(/^sudo (?:chmod|chown|chgrp) /.test(c)){
        const res=change(c,s,base,authors)
        if(!res?.patch)return res
        if(s.files[draft])Object.assign(res,draftFeedback({...s,...res.patch}))
        if(!res.more&&res.patch.files.docs[2]!=='755')res.more='В `docs` только root меняет список файлов. Сохрани группе и остальным чтение списка и вход в папку.'
        return {...res,patch:{...res.patch,...res.patch.files.code!==s.files.code?{denied:false,exposed:false}:{}}}
      }
      const list=c.match(/^(?:sudo )?ls -(la|al|l -a|a -l|l --all|-all -l|l)(?: (?:\.\/?|\/srv\/daymayr\/?))?$/)
      if(list){
        const all=list[1].includes('a'),dirs=Object.keys(assignment).sort().map(d=>row(d,s.files[d])).join('\n')
        return {proof:all?'all':'folders',out:(all?'total 24\ndrwxr-xr-x 6 root root 4096 Dec 30 10:00 .\ndrwxr-xr-x 3 root root 4096 Dec 30 10:00 ..\n':'total 16\n')+dirs,
          more:!all?'Добавь показ скрытых имён.':!s.denied?'Права на code менялись. Повтори пробу Веры на code/test.txt.':s.files[draft]&&draftIssue(s)||authorIssue(s)}
      }
      if(/^sudo -(?:iu|i -u) intern_max umask$/.test(c))return done('mask',s.mask)
      if(c.startsWith('umask '))return deny('Так изменится маска только в твоей оболочке. Максиму нужна настройка профиля.')
      const reader=c.match(/^sudo -u (nobody|intern_max) test -r (\S+)$/)
      if(reader){
        const [,who,input]=reader,name=fileName(input,base)
        if(input.endsWith('/'))return deny('Убери слеш после имени файла. Со слешем получится запрос к папке.')
        if(![draft,cover].includes(name))return deny('В этой пробе можно сравнить два файла, `shared/cover.jpg` и `design/draft.txt`.')
        if(!s.files[name])return deny('Файла пока нет. Отсутствие файла не доказывает, что его защищают права.')
        const can=who==='nobody'?visitorReads(s,name):allowed(s.files[name.split('/')[0]],who,s.users[who],1)&&allowed(s.files[name],who,s.users[who],4)
        const more=who!=='nobody'?'Нужна проверка пользователя вне команды. Максим сам владеет черновиком.':
          draftIssue(s)||authorIssue(s)||(!ready(s)?'Права проекта изменились. Сверь назначения папок и пробы сотрудников.':
          !visitorReads(s,cover)?'Проверь вход в shared и чтение shared/cover.jpg для остальных.':visitorReads(s,draft)?'У посторонних есть доступ к черновику. Сверь его режим.':undefined)
        return {out:'[тренажёр · код выхода '+(can?'0, чтение разрешено':'1, чтение запрещено')+']',bad:!can,more,proof:who+':'+name}
      }
      const check=c.match(/^sudo -u (dev_boris|dev_anna|design_vera|intern_max) test -w (\S+)$/)
      if(check){
        const [,user,input]=check,dir=fileName(input,base)
        if(!Object.hasOwn(assignment,dir))return
        const can=allowed(s.files[dir],user,s.users[user],2)
        return {bad:!can,out:'[тренажёр · код выхода '+(can?'0, да':'1, нет')+']',
          more:'Проверено право записи в папку. Для создания файла нужен ещё и вход в неё. Повтори пробу через `touch` от имени сотрудника из задания.'}
      }
      const t=c.match(/^sudo -(iu|i -u|u) (dev_boris|dev_anna|design_vera|intern_max) touch (.+)$/)
      if(t){
        const [,login,user,paths]=t,inputs=paths.split(' ')
        if(login!=='u'&&inputs.some(path=>!path.startsWith(base)))return deny('При входе с `-i` текущей станет домашняя папка. Укажи абсолютный путь от /srv/daymayr/.')
        if(inputs.some(path=>path.endsWith('/')))return deny('Для создания обычного файла убери слеш после его имени.')
        const names=inputs.map(path=>fileName(path,base))
        if(names.length>2||names.some(n=>!/^(code|design|docs|shared)\/[a-z]+(?:\.[a-z]+)?$/.test(n)))return
        if(names.length===2&&(user!=='dev_anna'||names.some(n=>authors[n]!==user)))return deny('Две пробы в разных папках поручены Анне. Проверь пользователя и оба пути.')
        const mask=login!=='u'&&user==='intern_max'?s.mask:'0022'
        const files={...s.files},failed=[]
        let fileError
        for(const [i,name] of names.entries()){
          const dir=name.split('/')[0],file=files[name]
          if(!allowed(s.files[dir],user,s.users[user],file?1:3)){
            failed.push("touch: cannot touch '"+inputs[i]+"': Permission denied")
            continue
          }
          if(file&&!mayTouch(file,user,s.users[user])){
            failed.push("touch: cannot touch '"+inputs[i]+"': Permission denied")
            const issue=name===draft&&draftIssue(s)
            fileError='Файл уже есть. Для `touch` нужно быть его владельцем или иметь право записи в файл. '+(issue||'Проверь пользователя и права через `ls -l`.')
            continue
          }
          if(user==='design_vera'&&name==='code/test.txt')
            return {patch:{denied:false,exposed:true},out:'[тренажёр · code/test.txt создан и сразу убран]',
              more:'Вера смогла записать файл в code. Проверь группу папки и права остальных. Исправь доступ и повтори пробу.'}
          if(authors[name]!==user)return deny('Проверь, кто создаёт файл и в какой папке. Оставим имя свободным для сотрудника из заявки.')
          files[name]??=create(s,dir,user,mask)
        }
        const [name]=names
        if(failed.length){
          const out=failed.join('\n')
          if(user==='design_vera'&&name==='code/test.txt'&&!s.files[name])return {out,bad:true,proof:'rejected',patch:{denied:true,exposed:false}}
          if(user==='design_vera'&&name.startsWith('code/'))return deny('Нужна проба создания именно code/test.txt. Правка существующего файла проверяет другие права.',out)
          return {out,error:fileError||'Нет доступа на запись или вход. Проверь группу человека и права его папки.',patch:{files}}
        }
        if(names.length===1&&s.files[name])return name===draft?draftFeedback(s):{more:existing}
        const patch=name===draft&&s.mask==='0027'?{files,trial:draft,changedHere:true}:{files}
        const other=name.startsWith('code/')?'design/review.txt':'code/main.py'
        const more=user==='dev_anna'&&!files[other]?'Анна создала '+name+'. Проверь ещё '+other+'.':
          user==='intern_max'&&mask!=='0027'?'Без нового входа профиль не применился. '+creationHint({...s,...patch},name):undefined
        return {proof:'created:'+name,patch,more}
      }
      const view=inspect(c,s,base)
      if(view?.proof==='list:'+draft)Object.assign(view,draftFeedback(s,view.proof))
      return view
    },
    steps:[
      goal('Два отдела перед запуском','Амина готовит запуск DAYMAYR. Анна должна править и код, и макеты, но один отдел пока закрыт. Проверь группы `dev_anna`. Нужны developers и designers.','groups dev_anna','Когда после groups стоит имя, ответ относится к этому сотруднику.',saw('groups:dev_anna')),
      own('Добавь вторую роль','Дай Анне недостающую группу, сохранив прежнюю. У Бориса, Веры и Максима роли уже назначены.','sudo usermod -aG designers dev_anna','Добавь группу дизайна так же, как добавлял вторую роль Лейле.',saw('add:dev_anna')),
      goal('Что с папками','Ты в `/srv/daymayr`. Покажи владельцев, группы и права четырёх папок. Ищи общий признак, который мешает работать.','ls -l','Нужен список с подробностями в текущей папке.',(s,p)=>p==='folders'||p==='all'),
      goal('Код и документация','Владелец остаётся root. Назначь папкам `code`, `shared` и `docs` одну группу — developers. Все три имени можно перечислить через пробел.','sudo chown root:developers code shared docs','После имени и группы укажи три папки. Подойдёт и смена только группы через chgrp.',s=>['code','shared','docs'].every(d=>s.files[d][1]==='developers')),
      own('Место для дизайна','У папки `design` должны остаться владелец root и группа дизайнеров `designers`.','sudo chown root:designers design','Используй ту же команду, что для папки с кодом. Меняется группа.',s=>s.files.design[1]==='designers'),
      own('Закрой код','В `code` владелец и разработчики должны читать, писать и входить. Остальные не должны даже войти.','sudo chmod 770 code','Последняя цифра закрывает доступ остальным, первые две дают все три права.',s=>matches(s,'code','root','developers','770')),
      own('Открой макеты и общий раздел','В `design` и `shared` группе нужны все права, остальным только чтение списка и вход. В `docs` запись оставь только root, группе и остальным сохрани чтение списка и вход.','sudo chmod 775 design shared','Вспомни права галереи. Сначала режим, затем обе папки. У docs проверь последние две цифры.',teamReady),
      goal('Проба Бориса','Проверь, что разработчик `dev_boris` может создать `code/app.py`. Команда должна выполняться именно от его имени.','sudo -u dev_boris touch code/app.py','Пользователя для одного действия укажи через `sudo -u`.',s=>s.files['code/app.py']?.[0]==='dev_boris'),
      own('Должно быть запрещено','Теперь проверь дизайнера `design_vera` на файле `code/test.txt`. Ей нельзя писать код. Убедись, что файл не появился.','sudo -u design_vera touch code/test.txt','Повтори действие от имени Веры. Ожидаем отказ в доступе.',(s,p)=>p==='rejected'&&!s.files['code/test.txt']&&s.denied),
      own('Сохрани макет','Пусть Вера создаст `design/mockup.psd`. Это её рабочая папка, здесь отказ уже будет ошибкой.','sudo -u design_vera touch design/mockup.psd','Оставь роль Веры и укажи путь внутри отдела дизайна.',s=>s.files['design/mockup.psd']?.[0]==='design_vera'),
      own('Проверь Анну в обоих отделах','Создай от лица `dev_anna` файлы `code/main.py` и `design/review.txt`. Убедись, что обе папки приняли правку.','sudo -u dev_anna touch code/main.py && sudo -u dev_anna touch design/review.txt','Передай touch оба пути через пробел или проверь папки по очереди. Обе пробы выполни от имени Анны.',s=>s.files['code/main.py']?.[0]==='dev_anna'&&s.files['design/review.txt']?.[0]==='dev_anna'),
      {...own('Профиль стажёра','Анна создала оба файла. Подбери маску Максима. Владельцу оставь все запрошенные права. Группе нужны чтение файлов, просмотр папок и вход в них. Остальным закрой всё.','027','Файл запрашивает 666, папка 777. У группы убери запись, сохрани чтение и вход. В профиле действует последняя строка с umask.',saw('profile')),set:{editingMask:true},form:[['mask','umask в /home/intern_max/.profile','Три цифры']]},
      draftTrial(own('Испытай новый профиль','Пусть `intern_max` при новом входе создаст `/srv/daymayr/design/draft.txt` с правами 640. Вход меняет текущую папку на домашнюю. Без setgid файл получит основную группу Максима.','sudo -iu intern_max touch '+base+'design/draft.txt','Для чтения профиля нужен вход с `-iu`. Укажи путь от корня.',(s,p)=>p==='created:design/draft.txt'&&matches(s,'design/draft.txt','intern_max','intern_max','640'))),
      afterTrial(own('Сверь результат','Покажи права и владельца черновика. Владелец и группа должны быть `intern_max`. Для посторонних должны стоять три дефиса, у группы только чтение.','ls -l design/draft.txt','Проверь конкретный файл в design, как проверял скрипт запуска.',(s,p)=>p==='list:'+draft&&!draftIssue(s))),
      own('Сдача папок','Покажи права всех папок в `/srv/daymayr`, включая скрытые имена. Сверь назначения с панелью «DAYMAYR · группы и права».','ls -la /srv/daymayr/','Объедини подробный список и показ всех имён.',(s,p)=>p==='all'&&ready(s)),
      goal('Снимок опубликован','Обложка лежит в `shared/cover.jpg`. Проверь чтение от имени `nobody`. Он вне команды, как посетитель витрины. Команда `test -r` молчит. В тренажёре рядом виден её код выхода. Ноль значит, что читать можно.',
        'sudo -u nobody test -r shared/cover.jpg','Выполни `test -r` от имени посетителя через `sudo -u`.',(s,p)=>p==='nobody:'+cover&&ready(s)&&visitorReads(s,cover)),
      own('Увидит ли он черновик?','Тем же пользователем проверь чтение черновика Максима `design/draft.txt`. Файл существует. Если доступ закрыт, ожидай код 1.',
        'sudo -u nobody test -r design/draft.txt','Оставь роль посетителя и подставь путь к черновику.',(s,p)=>p==='nobody:'+draft&&ready(s)&&visitorReads(s,cover)&&!visitorReads(s,draft))
    ],
    end:['Права подтверждены действиями','Борис работает с кодом. Вера сохраняет макет и получает отказ в папке кода. У Анны работают обе роли. Пользователь вне команды читает обложку, а черновик Максима ему закрыт.']
  }
  return {28:access,41:staff,29:roleFiles,31:inheritance,43:project}
}
