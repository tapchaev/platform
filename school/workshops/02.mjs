// The site grew a second catalogue. First locate the missing photo, then
// keep the old URL working and finally make a small copy for the storefront.
export function chapter02(){
  const show=(name,text,cmd,parts,pass)=>({name,text,cmd,parts,help:'show',pass})
  const goal=(name,text,cmd,hint,pass)=>({name,text,cmd,hint,help:'goal',pass})
  const own=(...args)=>({...goal(...args),help:'alone'})
  const saw=event=>(s,p)=>p===event
  const home='/home/student',site=home+'/project_catalog',sh='student@daymayr:~/project_catalog'
  const stylist='/home/stylist'
  const folders=new Set(['/','/home',home,stylist,home+'/documents',site,...['images','autumn','catalog','css','js','demo'].map(name=>site+'/'+name)])
  // Bash expands an unquoted leading ~ once. A link stores the resulting text
  // verbatim, but resolves it later, starting in the directory of the link.
  const expand=(word,login=home)=>word.replace(/^~(?=\/|$)/,login).replace(/^(["'])([^'"]+)\1$/,'$2')
  function resolve(text,from){
    if(!text||!/^[\w./~-]+$/.test(text))return null
    let at=text.startsWith('/')?'/':from
    for(const part of text.split('/')){
      if(!part)continue
      if(!folders.has(at))return null
      if(part==='..')at=at.slice(0,at.lastIndexOf('/'))||'/'
      else if(part!=='.')at=(at==='/'?'':at)+'/'+part
    }
    return text.endsWith('/')&&!folders.has(at)?null:at
  }
  function operand(word,from=site){
    const login=from===stylist?stylist:home,at=resolve(expand(word,login),from)
    if(!at)return null
    if(at===from)return '.'
    if(at.startsWith(from+'/')){
      const relative=at.slice(from.length+1)
      return /^(-|~(?:\/|$))/.test(relative)?null:relative
    }
    if(at===login)return '~'
    return at.startsWith(login+'/')?'~'+at.slice(login.length):null
  }
  function fileCommand(line,from=site){
    const [cmd,...args]=line.split(' ')
    const names=args.map(word=>word.startsWith('-')?word:operand(word,from))
    return names.includes(null)?null:[cmd,...names].join(' ')
  }
  function symbolic(line){
    const m=line.match(/^ln (-s|-sf|-fs|-s -f|-f -s|--symbolic) (\S+) (\S+)$/)
    if(!m)return null
    const dest=expand(m[2]),path=operand(m[3])
    if(!path||!/^[\w./~][\w./~-]*$/.test(dest))return null
    return {dest,path,force:m[1].includes('f')}
  }
  const config='SEASON=autumn\nCOVER=images/cover.jpg'
  const log='cd ~/project_catalog\nmkdir autumn\nmv images/cover.jpg autumn/\nexit'
  const pictures=['photo1.jpg','photo2.png','photo3.gif']
  const sizes={'.env_vars':config.length,'env_vars.bak':config.length,'.bash_history':log.length,'cover.jpg':18*1024*1024}
  const linkRow=(name,dest)=>'lrwxrwxrwx 1 student student '+dest.length+' Dec 30 10:15 '+name+' -> '+dest
  const photoRow=name=>'-rw-r--r-- 1 student student '+sizes['cover.jpg']+' Dec 30 10:00 '+name
  function listing(flag,at,items,dest){
    const names=flag.includes('a')?['.','..',...items]:flag==='-A'?items:items.filter(n=>!n.startsWith('.'))
    if(flag==='--all'||!flag.includes('l'))return names.join(flag==='-1'?'\n':'  ')
    // The parent of images has one more subdirectory (demo) in the links lesson.
    const parentCount=at==='~'?3:at===stylist?4:dest!==undefined?8:7
    let total=0
    const rows=names.map(name=>{
      if(name==='cover.jpg'&&dest)return linkRow(name,dest)
      const owner=name==='..'&&(at===stylist||at==='~')?'root':at===stylist?'stylist':'student'
      const folder=name==='.'||name==='..'||!name.includes('.')
      const size=folder?4096:sizes[name]||0
      total+=Math.ceil(size/4096)*4
      const count=name==='.'?2+items.filter(n=>!n.includes('.')).length:
        name==='..'?parentCount:name==='project_catalog'?7:2
      const mode=folder?'drwxr-xr-x '+count:'-rw-r--r-- 1'
      return mode+' '+owner+' '+owner+' '+size+' Dec 30 10:00 '+name
    })
    return ['total '+total,...rows].join('\n')
  }
  const hidden={
    prompt:s=>s.signed?'stylist@daymayr:~':sh,
    complete:['images/','autumn/','catalog/','css/','js/','.env_vars','~/.bash_history','~/documents/','images/cover.jpg','autumn/cover.jpg'],
    start:{read:false,found:false,history:false,copy:false,private:false,verified:false,account:false,signed:false,draft:false},
    panels:s=>s.staff?[
      ['Учебный сервер',[
        ['Вход',s.signed?'stylist':'student'],
        ['Дом стилиста',s.account?'/home/stylist':'Пока нет',!s.account]]],
      ['Черновик стилиста',[
        ['Место','Домашняя папка stylist'],['.sample.png',s.draft?'Создан для стилиста':'Файла пока нет',!s.draft],
        ['Обложка магазина','Оригинал в autumn']]]]:[
      ['Каталог · DAYMAYR',[
        ['Папка','~/project_catalog'],
        ['Настройки',s.read?'COVER=images/cover.jpg':'Путь к обложке неизвестен',!s.read],
        ['Снимок',s.found?'autumn/cover.jpg':'Где искать?',!s.found],
        ['Старая сессия',s.history?'В истории есть перенос':'Не смотрели']]],
      ['Витрина',[
        ['На месте пиджака','Пустое поле',true],
        ['Причина',s.read&&s.found?'Путь на сайте и адрес фото различаются':'Пока неизвестна'],
        ['Копия настроек',s.copy?'В documents':'Нет'],
        ...(s.private?[['Файл для дизайнера',s.verified?'Имя с точкой найдено':'Нужно проверить']]:[])]]
    ],
    run(s,c){
      if(s.staff){
        if(/^pwd(?: -[LP])?$/.test(c))return {out:s.signed?stylist:site,proof:s.signed?'stylistHome':'pwd'}
        if(c==='whoami'||c==='id -un')return {out:s.signed?'stylist':'student',proof:'identity',more:s.signed?'Ты уже вошёл как stylist.':'Ты всё ещё student. Чтобы сменить пользователя, сначала открой сеанс stylist.'}
        if(s.signed){
          if(c==='sudo -iu stylist'||c==='sudo -i -u stylist')return {error:'Ты уже вошёл под stylist. Подтверди это через `whoami`.'}
          const cmd=fileCommand(c,stylist)
          if(cmd==='touch .sample.png')return {patch:{draft:true},proof:'draft'}
          if(cmd==='touch sample.png')return {error:'Тренажёр оставил папку как была. Для скрытого черновика нужна точка перед именем.'}
          const list=cmd?.match(/^ls(?: (-a|-A|--all|-1|-la|-al|-l))?(?: \.)?$/)
          if(list){
            const flag=list[1]||'',all=/[aA]/.test(flag)
            const out=listing(flag,stylist,s.draft?['.sample.png']:[])
            return {out,proof:all&&s.draft?'shown':'list',
              more:!s.draft?'В новом доме ещё нет файла. Создай его здесь.':'В обычном списке имени с точкой не видно.'}
          }
          if(c==='exit')return {patch:{signed:false},proof:'exit'}
          return null
        }
        if(c==='id stylist')return s.account?{out:'uid=1001(stylist) gid=1001(stylist) groups=1001(stylist)',proof:'exists'}:
          {out:'id: ‘stylist’: no such user',bad:true,proof:'absent',patch:{checked:true}}
        if(/^sudo useradd (?:-m(?: -s \/bin\/bash)?|-s \/bin\/bash -m) stylist$/.test(c))return !s.checked?{error:'Прежде чем создавать учётку, посмотри, занято ли имя.'}:s.account?
          {error:'Учётка уже есть. Проверь её через `id stylist`.'}:{patch:{account:true},proof:'created'}
        if(c==='sudo -iu stylist'||c==='sudo -i -u stylist')return s.account?
          {patch:{signed:true},proof:'login'}:{error:'Войти ещё некуда. Проверь, есть ли пользователь stylist.'}
        if(c.startsWith('useradd '))return {error:'Создать учётку на этом стенде может администратор. Для одного действия есть sudo.'}
        if(c.startsWith('touch '))return {error:'Здесь ты ещё student. Сначала войди как stylist, иначе файл будет принадлежать тебе.'}
        return null
      }
      if(/^pwd(?: -[LP])?$/.test(c))return {out:site,proof:'pwd'}
      if(c==='whoami'||c==='id -un')return {out:'student',proof:'identity'}
      const cmd=fileCommand(c)
      if(!cmd)return null
      if(/^ls(?: -(?:l|al|la))? autumn\/cover\.jpg$/.test(cmd)){
        const name=expand(c.split(' ').at(-1))
        return {out:cmd.startsWith('ls -')?photoRow(name):name,proof:'found',patch:{found:true}}
      }
      const list=cmd.match(/^ls(?: (-a|-A|--all|-1|-la|-al|-l))?(?: (\.|images|autumn|~|~\/documents))?$/)
      if(list){
        const [,flag='',at='.']=list,all=/[aA]/.test(flag)
        const names={
          '.':['.env_vars','autumn','catalog','css','images','js'],images:pictures,
          autumn:['cover.jpg'],'~':['.bash_history','daymayr_project','documents','project_alpha','project_catalog','sites'],
          '~/documents':[...s.private?['.sample.png']:[],...s.copy?['env_vars.bak']:[]]}
        const proof=at==='.'?(all?'all':'list'):at==='images'?'images':at==='autumn'?'found':
          at==='~/documents'?(s.private&&all?'verified':'docs'):all?'home':'parent'
        return {out:listing(flag,at,names[at]),proof,patch:proof==='found'?{found:true}:proof==='verified'?{verified:true}:undefined}
      }
      if(cmd==='cat env_vars')return {out:'cat: '+expand(c.slice(4))+': No such file or directory',error:'Точка в начале входит в имя. Без неё ты запросил другой файл.'}
      if(cmd==='cat .env_vars')return {out:config,patch:{read:true},proof:'env'}
      if(cmd==='cat ~/.bash_history')return {out:log,proof:'history',patch:{history:true}}
      if(cmd==='cat .bash_history')return {out:'cat: .bash_history: No such file or directory',error:'Ты в папке сайта. Твоя история лежит дома. Вспомни знак `~`.'}
      if(/^(?:cat|ls(?: -(?:l|al|la))?) images\/cover\.jpg$/.test(cmd)){
        const name=expand(c.split(' ').at(-1))
        return {out:(cmd.startsWith('cat')?'cat: '+name:"ls: cannot access '"+name+"'")+': No such file or directory',bad:true,proof:'images'}
      }
      if(cmd==='cp .env_vars ~/documents/env_vars.bak')return {patch:{copy:true},proof:'backup'}
      if(cmd==='cat ~/documents/env_vars.bak')return s.copy?{out:config,proof:'backupRead'}:{error:'В `documents` ещё нет копии. Проверь имя и порядок путей в `cp`.'}
      if(cmd==='touch ~/documents/.sample.png')return {patch:{private:true},proof:'sample'}
      if(cmd==='touch ~/documents/sample.png')return {error:'У имени нет начальной точки. Оно будет видно в обычном списке. Тренажёр оставил папку как была.'}
      if(cmd==='tree -a ~/documents'){
        const names=[...s.private?['.sample.png']:[],...s.copy?['env_vars.bak']:[]]
        return {out:home+'/documents\n'+names.map((n,i)=>(i===names.length-1?'└── ':'├── ')+n).join('\n')+'\n\n0 directories, '+names.length+(names.length===1?' file':' files'),proof:s.private?'verified':'docs',patch:{verified:s.private}}
      }
      if(cmd.startsWith('history'))return {error:'`history` относится к текущей оболочке. Открой сохранённую историю прошлого сеанса в домашней папке.'}
      if(/^mv /.test(cmd))return {error:'Фотограф оставил снимок в осенней коллекции. Сейчас выясняем его адрес. Оригинал оставь на месте.'}
    },
    steps:[
      goal('Где мы сейчас','Амина пишет, что с главной пропал пиджак. У магазина появился второй каталог, `project_catalog`. Убедись, что мы в нём. Выведи полный путь.','pwd','Три буквы от print working directory.',saw('pwd')),
      goal('Что есть в каталоге','Путь верный. Имя обложки записано в настройках. Посмотри, что видно в этой папке при обычном просмотре.','ls','Две буквы от list, без имени папки.',saw('list')),
      show('Загляни за точку','Настроек не видно. Linux обычно пропускает имена с точкой в начале. Покажи всё и найди имя с `env`.','ls -a',[['ls','список имён'],['-a','all, включая скрытые'],['. и ..','текущая папка и родительская']],saw('all')),
      goal('Какой снимок нужен','Прочитай `.env_vars`. В строке `COVER` записан путь, по которому магазин ищет снимок. Точка входит в имя файла.','cat .env_vars','Текст печатает `cat`. Напиши имя целиком, с точкой.',saw('env')),
      goal('Сверь точный адрес','Посмотри в `images`, есть ли там именно `cover.jpg`. Даже если бы там был `.cover.jpg`, это было бы другое имя.','ls images','Папку можно передать в `ls`, оставаясь в каталоге.',saw('images')),
      goal('След прошлого сеанса','В домашней папке оболочка Bash хранит историю в `.bash_history`. Покажи скрытые имена дома, оставаясь в каталоге.','ls -a ~','После ключа `-a` укажи дом знаком `~`.',saw('home')),
      goal('Куда могли перенести фото','Прочитай файл `.bash_history` из дома. Найди строку с переносом. В истории бывают и неудачные команды, а логин здесь общий.','cat ~/.bash_history','Дома путь начинается с `~/`. Напечатай текст, как делал с настройками.',saw('history')),
      own('Проверь догадку','История не доказывает, кто перенёс файл и получилось ли это. Проверь сам, есть ли обложка в папке назначения из команды `mv`.','ls autumn','У `mv` место назначения стоит последним. Посмотри содержимое этой папки.',saw('found')),
      own('Запас перед правкой','Снимок нашли. Фотографу он нужен в `autumn`. До ремонта сохрани копию `.env_vars` в своей папке `documents` под именем `env_vars.bak`.','cp .env_vars ~/documents/env_vars.bak','Нужны два пути. Сначала исходный файл, затем место для копии с её новым именем.',saw('backup')),
      own('Проверь, что уцелело','Прочитай копию и сверь значение `COVER`. Убедись, что сохранил настройки именно этого каталога.','cat ~/documents/env_vars.bak','Прочитай тот файл, который только что записал в `documents`.',saw('backupRead')),
      own('Новая задача дизайнера','В домашней папке `documents` нужен пустой файл `.sample.png` для пробы. Создай его так, чтобы обычный список его пропускал. Точка ничего не защищает от чтения.','touch ~/documents/.sample.png','Пустой файл создаёт `touch`. Сразу после последней черты пути нужна точка.',saw('sample')),
      own('Файл действительно есть','Покажи содержимое `documents` вместе со скрытыми именами. В списке должны быть и копия настроек, и файл дизайнера.','ls -a ~/documents','Добавь к просмотру списка ключ all, как делал в папке сайта.',(s,p)=>p==='verified'&&s.copy&&s.private),
      {...show('Отдельное место для стилиста','Стилисту нужен личный черновик, который не попадёт на витрину. Прежде чем заводить ему учётку на учебном сервере, проверь, нет ли уже пользователя `stylist`.','id stylist',[['id','показать сведения о пользователе'],['stylist','имя для входа']],saw('absent')),set:{staff:true}},
      show('Дом для новой учётки','`no such user` значит «такого пользователя нет». Создай учётку стилиста с домашней папкой.','sudo useradd -m -s /bin/bash stylist',[['sudo useradd','администратор создаёт пользователя'],['-m','с домашней папкой'],['-s /bin/bash','при входе запустить Bash'],['stylist','логин']],(s,p)=>s.account&&['created','exists'].includes(p)),
      show('Войти как стилист','Пока в начале строки по-прежнему `student`. Открой сеанс стилиста. Посмотри, как изменится имя перед `@`.','sudo -iu stylist',[['sudo','здесь разрешён вход в учебную учётку'],['-i','начать сеанс с домашней папки'],['-u stylist','от имени стилиста']],(s,p)=>s.signed&&['login','identity'].includes(p)),
      goal('Что теперь значит волна','У каждого свой дом. Убедись, что `~` теперь указывает на папку стилиста. Покажи полный путь.','pwd','Вспомни три буквы из первого урока.',saw('stylistHome')),
      own('Личный черновик','Создай в этой папке свой пустой `.sample.png` для стилиста. Файл в `documents` у student оставь на месте.','touch .sample.png','Начальная точка входит в имя. Файл нужен здесь.',saw('draft')),
      own('Проверка из новой учётки','Убедись, что стилист может увидеть черновик в своей папке. Покажи список вместе со скрытыми именами.','ls -a','Вспомни ключ, с которым нашлись настройки магазина.',saw('shown'))
    ],
    end:['Снимок на месте, адрес изменился','Сайт ищет в images, а оригинал лежит в autumn. В следующем уроке вернём обложку на страницу, сохранив оригинал там, где он нужен фотографу.']
  }

  const link='images/cover.jpg',photo='autumn/cover.jpg',target='../autumn/cover.jpg'
  const correct=x=>resolve(x,site+'/images')===site+'/'+photo
  const originalMistake=x=>x.replace(/^(\.\/+)+/,'')===photo
  const configPath='demo/shoot.conf',other='demo/current.conf',copy='demo/spare.conf',data='LIGHT=day'
  const script='#!/bin/bash\ncat demo/preview.conf\n'
  const tooSoon='Обложка уже открывается. Для опыта со сломанной ссылкой нажми «Вернуть шаг к началу».'
  const changed='В ссылке другой путь. Чтобы увидеть исходную ошибку, нажми «Вернуть шаг к началу».'
  const originalLink={linked:tooSoon,live:tooSoon,arrow:changed,broken:changed,removed:'Ссылка уже убрана. Чтобы изучить её до удаления, нажми «Вернуть шаг к началу».'}
  const links={
    prompt:sh,
    complete:['images/','images/cover.jpg','autumn/cover.jpg','../autumn/cover.jpg','demo/','demo/shoot.conf','demo/current.conf','demo/spare.conf','demo/preview.conf'],
    start:{target:'',original:true,alias:false,backup:false,preview:''},
    panels:s=>s.program?[
      ['Программа фотографа',[
        ['demo/light.sh',script.trim()],['Синтаксис',s.valid?'Проверен':'Не проверен'],
        ['Запуск владельцем',s.exec?'Разрешён':'Запрещён',!s.exec]]],
      ['Предпросмотр',[
        ['demo/preview.conf','→ '+s.preview],['demo/view',s.short?'→ '+s.short:'Пока нет'],
        ['Свет',s.ran?'Дневной':'Ждём запуска']]]]:[
      ['Путь на витрине',[
        ['Оригинал','autumn/cover.jpg'],
        ['images/cover.jpg',s.target?'→ '+s.target:'Ссылки нет',!s.target],
        ['Покупатель',correct(s.target)?'Видит пиджак':s.target?'Ссылка ведёт мимо снимка':'Пустая обложка',!correct(s.target)]]],
      ['Пробные настройки · demo',[
        ['shoot.conf',s.original?'Файл 318':'Имя убрано',!s.original],
        ['current.conf',s.alias?'Файл 318':'Пока нет'],
        ['spare.conf',s.backup?'Отдельный файл 427':'Пока нет'],
        ['preview.conf',s.preview?'→ '+s.preview:'Пока нет']]]
    ],
    run(s,c){
      const ln=symbolic(c)
      const cmd=ln?null:fileCommand(c)
      if(s.program&&!/^ls -(?:il|li) demo$/.test(cmd)){
        if(cmd==='cat demo/light.sh')return {out:script.trim(),proof:'source'}
        if(cmd==='bash -n demo/light.sh')return {patch:{valid:true},proof:'syntax'}
        if(cmd==='ls -l demo/light.sh')return {out:(s.exec?'-rwxr--r--':'-rw-r--r--')+' 1 student student '+script.length+' Dec 30 10:30 demo/light.sh',proof:'mode'}
        const mode=c.match(/^chmod (?:u\+x|744|0744) (\S+)$/)
        if(mode&&operand(mode[1])==='demo/light.sh')return {patch:{exec:true},proof:'modeChanged'}
        if(c.startsWith('chmod '))return {error:'Дать запуск нужно только владельцу. В обозначениях прав это u, от user. Прочие права сохрани.'}
        if(cmd==='readlink demo/view')return s.short?
          {out:s.short,proof:'shortcut'}:{error:'В demo ещё нет имени view.'}
        if(ln?.path==='demo/view'){
          if(s.short&&!ln.force)return {error:'Ссылка уже есть. Проверь её через `readlink demo/view`. Эта команда показывает путь внутри ссылки.'}
          if(resolve(ln.dest,site+'/demo')!==site+'/demo/light.sh')return {error:'Проверь, откуда читается путь. Ссылка сама находится в demo. Тренажёр оставил всё как было.'}
          return {patch:{short:ln.dest},proof:'shortcut'}
        }
        if(operand(c)==='demo/view'){
          if(!s.short)return {error:'В demo ещё нет имени view.'}
          if(!s.exec)return {out:'bash: demo/view: Permission denied',error:'Ссылка есть, но у файла light.sh нет права на запуск.'}
          return {out:data,patch:{ran:true},proof:'ran'}
        }
        return null
      }
      if(ln){
        const {dest,force}=ln,path=ln.path==='images'?'images/'+dest.split('/').pop():ln.path
        if(path!==link&&path!=='demo/preview.conf')return null
        if(!force&&(path===link?s.target:s.preview))return {out:"ln: failed to create symbolic link '"+path+"': File exists",error:path!==link?
          'Ссылка уже есть. Проверь её через `file demo/preview.conf`.':correct(s.target)?
          'Обложка уже открывается. Команда `readlink images/cover.jpg` покажет путь внутри ссылки.':
          'Такое имя уже занято. Убедись, что это ссылка. Убери только её и задай новый путь.'}
        if(path===link){
          const literalHome=/^(\.\/+)*~\//.test(dest)
          const inAutumn=resolve(dest,site+'/images')?.startsWith(site+'/autumn/')
          if(!inAutumn&&!originalMistake(dest)&&!literalHome)return {error:'Тренажёр оставил всё как было. Проверь имя оригинала и путь от папки images.'}
          const more=literalHome?'Тильда раскрывается только в начале пути без кавычек.':'Проверь имя снимка и путь от папки images.'
          return {patch:{target:dest},proof:correct(dest)?'linked':'link',more:correct(dest)?'Обложка уже открывается.':'Ссылка создана, но ведёт мимо снимка. '+more+' Убери нерабочую ссылку и попробуй снова.'}
        }
        if(!s.alias)return {error:'Сначала дай настройкам второе имя в demo.'}
        if(!s.restored)return {error:'В опыте с жёсткими ссылками сначала сравни номера и верни имя shoot.conf. Предпросмотр подключим после этого.'}
        if(resolve(dest,site+'/demo')!==site+'/'+other)return {error:'Тренажёр не создал ссылку. Относительный путь начинается внутри demo. Цель лежит рядом.'}
        return {patch:{preview:dest},proof:'preview'}
      }
      if(!cmd)return null
      const details=cmd.match(/^ls (-l|-al|-la) images$/)
      if(details)return {out:listing(details[1],'images',s.target?['cover.jpg',...pictures]:pictures,s.target),proof:s.target?'arrow':'list'}
      if(/^ls -(?:l|la|al) images\/cover\.jpg$/.test(cmd)||cmd==='readlink '+link){
        if(!s.target)return {error:'В images ещё нет ссылки cover.jpg.'}
        return {out:cmd.startsWith('readlink')?s.target:linkRow(expand(c.split(' ').at(-1)),s.target),proof:'arrow'}
      }
      if(cmd==='file '+link||cmd==='file -L '+link){
        if(!s.target)return {error:'Ссылки с таким именем пока нет.'}
        const ok=correct(s.target)
        if(cmd.includes(' -L ')&&ok)return {out:link+': JPEG image data, 5184x3456',proof:'live'}
        return {out:link+': '+(ok?'':'broken ')+'symbolic link to '+s.target,proof:ok?'live':'broken',bad:!ok}
      }
      if(cmd==='rm '+link||cmd==='unlink '+link){
        if(!s.target)return {error:'Ссылки уже нет. Проверь папку через `ls -l images`. Оригинал остался в autumn.'}
        return {patch:{target:''},proof:'removed'}
      }
      if(cmd==='ls autumn'||cmd==='ls autumn/cover.jpg')return {out:cmd==='ls autumn'?'cover.jpg':expand(c.slice(3)),proof:'original'}
      if(/^ln (?:demo\/(?:shoot|current)\.conf) (?:demo\/(?:shoot|current)\.conf)$/.test(cmd)){
        const [,from,to]=cmd.split(' '),source=from===configPath?s.original:s.alias,exists=to===configPath?s.original:s.alias
        if(!source)return {error:'Под первым именем файла нет. Сначала укажи сохранившееся имя, затем новое.'}
        if(exists)return {error:from===to?'Ты дважды указал одно имя. Для жёсткой ссылки нужно другое.':
          'Оба имени уже есть. Введи `ls -li demo` и сравни номера в первой колонке. У одного файла они совпадут.'}
        return {patch:to===configPath?{original:true,restored:true}:{alias:true},proof:'hard'}
      }
      if(cmd==='cp '+configPath+' '+other||cmd==='cp '+other+' '+configPath)return {error:'Копия получила бы отдельный номер. Здесь нужны два имени одного файла, поэтому копирование в этом опыте пропускаем.'}
      if(cmd==='cp '+configPath+' '+copy||cmd==='cp '+other+' '+copy){
        if(cmd.split(' ')[1]===configPath?!s.original:!s.alias)return {error:'Под таким именем файла нет. Посмотри список demo.'}
        return {patch:{backup:true},proof:'backup'}
      }
      if(/^ls -(?:il|li) demo\/?$/.test(cmd)){
        const count=Number(s.original)+Number(s.alias)
        const rows=[s.alias&&['current.conf',318],s.original&&['shoot.conf',318],s.backup&&['spare.conf',427]].filter(Boolean)
        const listing=rows.map(([name,num])=>num+' -rw-r--r-- '+(num===318?count:1)+' student student 10 Dec 30 10:20 '+name)
        if(s.preview)listing.splice(1,0,'492 lrwxrwxrwx 1 student student '+s.preview.length+' Dec 30 10:21 preview.conf -> '+s.preview)
        if(s.program){
          listing.splice(1,0,'534 '+(s.exec?'-rwxr--r--':'-rw-r--r--')+' 1 student student '+script.length+' Dec 30 10:30 light.sh')
          if(s.short)listing.push('542 lrwxrwxrwx 1 student student '+s.short.length+' Dec 30 10:31 view -> '+s.short)
        }
        return {out:'total '+(rows.length+Number(!!s.program))*4+'\n'+listing.join('\n'),proof:'numbers'}
      }
      if(cmd==='rm '+configPath||cmd==='unlink '+configPath){
        if(!s.original&&s.alias&&s.backup)return {error:'Имя shoot.conf уже убрано. Посмотри оставшиеся имена через `ls -li demo`.'}
        if(!s.original||!s.alias||!s.backup)return {error:'Остановимся. Перед опытом проверь, что у пробного файла есть второе имя и отдельная копия.'}
        return {patch:{original:false},proof:'removedName'}
      }
      if(cmd==='cat '+other||cmd==='cat '+configPath||cmd==='cat '+copy){
        const file=cmd.slice(4),exists=file===other?s.alias:file===copy?s.backup:s.original
        return exists?{out:data,proof:file===other?'readAlias':'read'}:{out:'cat: '+file+': No such file or directory',error:'Этого имени в demo нет. Проверь, какое осталось.'}
      }
      if(cmd==='file demo/preview.conf'||cmd==='cat demo/preview.conf'){
        if(!s.preview||!s.alias)return {error:'Пока нет рабочей ссылки preview.conf.'}
        return {out:cmd.startsWith('cat')?data:'demo/preview.conf: symbolic link to '+s.preview,proof:'checked'}
      }
      if(/^rm\b/.test(cmd))return {error:'Здесь можно убрать только учебную ссылку или пробное имя в demo. Оригинал снимка нужен фотографу.'}
    },
    steps:[
      {...show('Покупатель ждёт обложку','Мы в `project_catalog`. Оригинал нужен фотографу в `autumn`. Попробуем дать странице короткий путь к нему. Повтори команду разработчика и посмотри на витрину.','ln -s autumn/cover.jpg images/cover.jpg',[['ln -s','символическая ссылка, внутри неё путь'],['autumn/cover.jpg','куда вести'],['images/cover.jpg','где создать ссылку']],(s,p)=>p==='link'&&originalMistake(s.target)),
        feedback:{linked:tooSoon}},
      {...goal('Что записано в ссылке','Витрина всё ещё пуста. Покажи подробный список папки `images`. После стрелки будет путь, который записан в ссылке.','ls -l images','Ключ `-l` покажет подробности. У ссылки первый знак строки — буква l.',(s,p)=>p==='arrow'&&originalMistake(s.target)),
        feedback:originalLink},
      {...show('Есть ли там файл','Команда `ln` запишет даже путь в никуда. Узнай, на что указывает ссылка. В сообщении ищи слово `broken`, оно означает «сломана».','file images/cover.jpg',[['file','определить тип файла'],['images/cover.jpg','ссылка, которую проверяем']],(s,p)=>p==='broken'&&originalMistake(s.target)),
        feedback:originalLink},
      show('Убери только ссылку','Путь читается от папки со ссылкой. Получилось `images/autumn/cover.jpg`. Убери ошибочную ссылку. Перед `rm` всегда сверяй имя, корзины здесь нет.','rm images/cover.jpg',[['rm','убрать указанное имя'],['images/cover.jpg','сама ссылка, без черты в конце']],(s,p)=>!s.target&&['removed','list'].includes(p)),
      {...goal('Оригинал остался','Покажи список в `autumn`. Снимок должен быть там.','ls autumn','Папку можно посмотреть, не заходя внутрь.',saw('original')),
        feedback:{linked:'Обложка открывается. Теперь проверь, сохранился ли оригинал в `autumn`.'}},
      goal('На уровень выше','Из `images` поднимись в пути на уровень выше, потом в `autumn`. Создай ссылку `images/cover.jpg` заново, чтобы покупатель увидел пиджак.','ln -s ../autumn/cover.jpg images/cover.jpg','Две точки ведут из `images` в каталог. Сначала путь к цели, потом имя ссылки.',(s,p)=>['linked','arrow'].includes(p)&&correct(s.target)),
      own('Проверь ремонт','Сайт открыл снимок. Проверь тип `images/cover.jpg` отдельно. В выводе не должно остаться слова `broken`.','file images/cover.jpg','Это та же команда, которой нашли сломанную ссылку.',saw('live')),
      show('Два имени одного файла','У фотографа есть пробный файл `demo/shoot.conf`. Дадим ему второе имя. Жёсткая ссылка указывает на тот же файл и работает в пределах одной файловой системы.','ln demo/shoot.conf demo/current.conf',[['ln без -s','дать файлу ещё одно имя'],['shoot.conf','существующее имя'],['current.conf','новое имя в demo']],(s,p)=>['hard','numbers'].includes(p)&&s.original&&s.alias),
      goal('Чем отличается копия','Сделай отдельную копию `demo/shoot.conf` под именем `demo/spare.conf`. Сравним номера трёх файлов.','cp demo/shoot.conf demo/spare.conf','Вспомни, как сохранял настройки до правки.',saw('backup')),
      {...show('Сравни номера','В первой колонке будет inode, номер файла в этой файловой системе. У двух имён он одинаковый. Число после прав показывает, сколько имён ведут к файлу.','ls -li demo',[['-l','подробности, включая число имён'],['-i','показать номер inode'],['demo','только папка с пробными файлами']],(s,p)=>p==='numbers'&&s.original&&s.alias&&s.backup),
        feedback:{removedName:'Имя shoot.conf уже убрано. Для сравнения всех трёх номеров нажми «Вернуть шаг к началу».'}},
      goal('Что переживёт удаление','Два имени с номером 318 указывают на одни данные. Убери только пробное имя `demo/shoot.conf`. Следи, что останется у `current.conf`.','rm demo/shoot.conf','Проверь путь перед `rm`. В папке demo нужна только запись shoot.conf.',(s,p)=>!s.original&&s.alias&&s.backup&&['removedName','numbers'].includes(p)),
      {...own('Убедись, что данные целы','Прочитай настройки через оставшееся имя с номером 318. Проверь, что сохранилось значение `LIGHT`.','cat demo/current.conf','Нужен исходный файл под вторым именем, копия получила другой номер.',(s,p)=>p==='readAlias'&&!s.original),
        feedback:{hard:'Имя уже восстановлено. Чтобы прочитать файл без shoot.conf, нажми «Вернуть шаг к началу».'}},
      own('Восстанови имя','Программа фотографа ищет `demo/shoot.conf`. Верни это имя тем же данным, чтобы будущие изменения были видны через оба имени.','ln demo/current.conf demo/shoot.conf','У жёсткой ссылки нет ключа `-s`. Сначала сохранившееся имя, затем утраченное.',(s,p)=>['hard','numbers'].includes(p)&&s.original&&s.alias),
      own('Для предпросмотра','Ещё одной программе нужен путь `demo/preview.conf`. Создай мягкую ссылку на соседний `current.conf`. Оба имени лежат в одной папке.','ln -s current.conf demo/preview.conf','Цель находится рядом со ссылкой. Внутри достаточно одного имени без папки.',(s,p)=>!!s.preview&&s.alias&&['preview','checked'].includes(p)),
      own('Проверка из программы','Открой настройки через `demo/preview.conf` или проверь тип ссылки. Заодно сверь, что пиджак на витрине остался.','cat demo/preview.conf','Открой файл через новое имя. Ожидается та же настройка света.',(s,p)=>p==='checked'&&s.original&&s.alias&&correct(s.target)),
      {...show('Что запустит фотограф','Текст скрипта виден в окне «Программа фотографа». Строка `#!/bin/bash` выбирает оболочку. Проверь синтаксис без запуска.','bash -n demo/light.sh',[['bash','оболочка, которая читает сценарий'],['-n','проверить синтаксис без выполнения'],['demo/light.sh','файл скрипта']],saw('syntax')),set:{program:true}},
      show('Разрешение на запуск','Синтаксис в порядке. Файл принадлежит нам, но запуск пока запрещён. Разреши его только владельцу. Права разберём в следующей главе.','chmod u+x demo/light.sh',[['chmod','изменить права файла'],['u','только владелец'],['+x','добавить право запуска']],saw('modeChanged')),
      own('Короткое имя для скрипта','Фотограф привык набирать `demo/view`. Создай мягкую ссылку с этим именем на соседний `light.sh`.','ln -s light.sh demo/view','Ссылка и файл лежат рядом. Укажи цель относительно папки ссылки.',saw('shortcut')),
      own('Нажимаем на спуск','Запусти проверенный скрипт по короткому пути. Просто введи путь со знаком `/` как команду. Если всё верно, увидишь настройку света.','demo/view','Набери путь к новому имени, начиная с папки demo.',(s,p)=>p==='ran'&&s.valid&&s.exec&&s.short&&correct(s.target))
    ],
    end:['Пиджак снова на витрине','Мягкая ссылка хранит путь. У жёстких ссылок общие данные, поэтому изменение через одно имя затронет и второе. Для отката нужна отдельная копия.']
  }

  const bin='/usr/local/bin/make-cover',conf='/srv/photo/make-cover.conf'
  const path='/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'
  const jpgs=[site+'/autumn/cover.jpg',site+'/images/photo1.jpg']
  const search={
    prompt:sh,
    complete:['make-cover','/srv/docs/','/srv/photo/','/srv/docs/photo.txt','~/project_catalog/','autumn/cover.jpg','images/cover_web.jpg','images/cover.jpg'],
    start:{bin:'',conf:'',fresh:false,queried:false,small:false,live:false,report:[],scanned:false},
    panels:s=>[
      ['Сервер · поиск',[
        ['Программа',s.bin||'Путь неизвестен'],['Настройки',s.conf||'Файл не найден'],
        ['Индекс имён',s.fresh?'Обновлён до обработки':'Вчерашний',!s.fresh],
        ['Запись для смены',s.report.join('\n')||'Пока пусто']]],
      ['Витрина · пиджак',[
        ['Снимок фотографа','5184 × 3456 · 18 МБ'],
        ['Копия для сайта',s.small?'1600 × 1067 · 412 КБ':'Пока нет'],
        ['Покупатель получает',s.live?'412 КБ':'18 МБ',!s.live],
        ...(s.scanned?[['Ограничение','Часть папок закрыта для student',true]]:[])]]],
    run(s,c){
      if(/^grep -(?:r|R) ['"]?cover['"]? \/srv\/docs\/?$/.test(c)){
        const rows=['/srv/docs/README:Для витрины используй make-cover.',...s.report.filter(x=>x.includes('cover')).map(x=>'/srv/docs/photo.txt:'+x)]
        return {out:rows.join('\n'),proof:'doc'}
      }
      if(/^(?:which|command -v|type -P) make-cover$/.test(c))return {out:bin,patch:{bin},proof:'bin'}
      if(c==='which -a make-cover')return {out:bin+'\n/usr/bin/make-cover\n/bin/make-cover',patch:{bin},proof:'all'}
      if(c==='echo $PATH'||c==='echo "$PATH"'||c==='printenv PATH')return {out:path,proof:'path'}
      if(c==='ls -l /bin')return {out:'lrwxrwxrwx 1 root root 7 Dec 28 12:00 /bin -> usr/bin',proof:'binLink'}
      const find=c.match(/^find (\/|\/srv\/?|\/etc\/?) (?:-type f )?-name (?:make-cover\.conf|'make-cover\.conf'|"make-cover\.conf")(?: -type f)?( 2> ?\/dev\/null)?$/)
      if(find){
        const global=find[1]==='/',etc=find[1].startsWith('/etc'),quiet=find[2]
        const rows=[]
        if(!quiet&&(global||etc))rows.push('find: ‘/etc/ssl/private’: Permission denied')
        if(!etc)rows.push(conf)
        if(global&&!quiet)rows.push('find: ‘/lost+found’: Permission denied')
        return {out:rows.join('\n'),proof:etc?'etc':global&&!quiet?'wide':'focused',bad:!quiet&&(global||etc),patch:{...!etc?{conf}:{},...global?{scanned:true}:{}}}
      }
      if(c==='cat '+conf)return {out:'WIDTH=1600\nQUALITY=80',proof:'settings'}
      if(/^locate ['"]\*\.jpg['"]\s*\|\s*wc -l$/.test(c))return {out:s.fresh?'3':'2',proof:s.fresh?'indexed':'stale'}
      if(c==='locate cover.jpg'||c==='locate -b cover.jpg'){
        const rows=s.fresh?[site+'/autumn/cover.jpg',site+'/images/cover.jpg']:[site+'/images/cover.jpg']
        return {out:rows.join('\n'),proof:s.fresh?'new':'old',patch:{queried:true}}
      }
      if(c==='sudo updatedb'&&s.small)return {error:s.fresh?
        'Сейчас сравниваем новый снимок с индексом до обработки. В этом опыте индекс оставим прежним.':
        'Копия появилась раньше обновления индекса. В разделе «Не получается продолжить?» нажми «Восстановить по примеру».'}
      if(c==='sudo updatedb')return s.queried?{patch:{fresh:true},proof:'refresh'}:{error:'В этом опыте сначала посмотри, что помнит старый индекс. Пока оставим его как есть.'}
      if(c==='updatedb')return {error:'Общую базу имён здесь обновляет администратор. В этой учебной системе тебе разрешена команда через sudo.'}
      const photos=c.match(/^find (\.|~\/project_catalog|\/home\/student\/project_catalog)\/? (.*?)?(?: ?\| ?wc -l)?$/)
      if(photos){
        const args=photos[2]||'',count=c.includes('|')
        // All the photos are in subdirectories. With no matches here Bash
        // passes an unquoted pattern unchanged. Keep quotes in the example.
        const filters=args.match(/-type f|-name (?:"\*\.jpg"|'\*\.jpg'|\*\.jpg)|-mtime -1/g)||[]
        if(filters.join(' ')!==args||!args.includes('-name'))return null
        const files=args.includes('-type f'),recent=args.includes('-mtime')
        const rows=[jpgs[0],...files?[]:[site+'/images/cover.jpg'],...s.small?[site+'/images/cover_web.jpg']:[],...recent?[]:[jpgs[1]]]
        return {out:count?String(rows.length):rows.map(x=>photos[1]==='.'?'.'+x.slice(site.length):x).join('\n'),proof:!files?'links':recent?count?'recentCount':'recent':count?'count':'jpgs',more:!files?'В выборку попала и ссылка. Ограничь поиск обычными файлами.':null}
      }
      const make=c.match(/^(?:make-cover|\/usr\/local\/bin\/make-cover) (\S+) (\S+)$/)
      if(make&&operand(make[1])===photo&&operand(make[2])==='images/cover_web.jpg'){
        if(!s.fresh)return {error:'Сначала обнови индекс имён. Иначе в него попадёт новая копия и сравнить списки не получится. Тренажёр оставил файлы как были.'}
        return {patch:{small:true},out:'autumn/cover.jpg      5184x3456  18 MB\nimages/cover_web.jpg  1600x1067  412 KB',proof:'copy'}
      }
      const ln=symbolic(c)
      if(ln?.path===link){
        if(!ln.force)return {out:"ln: failed to create symbolic link '"+link+"': File exists",error:'Ссылка уже есть. Сверь путь к копии перед заменой.'}
        if(!s.small)return {error:'Тренажёр остановил замену. Копии ещё нет, у покупателей пропадёт обложка.'}
        if(resolve(ln.dest,site+'/images')!==site+'/images/cover_web.jpg')return {error:
          (ln.dest==='images/cover_web.jpg'?'Путь читался бы из images, получилась бы вторая папка images. ':'Сверь путь к копии от папки images. ')+'Тренажёр оставил рабочую ссылку.'}
        return {patch:{live:true,liveTarget:ln.dest},proof:'live'}
      }
      const read=c.match(/^(file|readlink) (\S+)$/)
      if(read&&operand(read[2])===link)return {out:(read[1]==='file'?expand(read[2])+': symbolic link to ':'')+(s.live?s.liveTarget||'cover_web.jpg':target),proof:'link'}
      const note=c.match(/^echo (["']?)([\w./-]+)\1 ?(>>|>) ?\/srv\/docs\/photo\.txt$/)
      if(note){
        const report=note[3]==='>'?[note[2]]:[...s.report,note[2]]
        return {patch:{report},proof:'note',more:report[0]!==bin?
          'Первая строка должна содержать путь к программе. Заново запиши её через `>`.':
          report.length===1?'Первая строка верна. Допиши путь к настройкам через `>>`, чтобы не стереть её.':
          'Проверь вторую строку. Нужно ровно два пути в заданном порядке.'}
      }
      if(c==='cat /srv/docs/photo.txt')return s.report.length?{out:s.report.join('\n'),proof:'report'}:{error:'Отчёта ещё нет. Сначала запиши в него оба пути.'}
      if(c==='whereis make-cover')return {out:'make-cover: '+bin+' /usr/bin/make-cover /usr/share/man/man1/make-cover.1.gz',proof:'related'}
      if(/^sudo -u stylist cat \/srv\/docs\/photo\.txt$/.test(c))return s.report.length?{out:s.report.join('\n'),proof:'shared'}:{error:'В этой папке ещё нет отчёта.'}
    },
    steps:[
      show('Пиджак грузится слишком долго','Вчера вернули фото. Теперь покупатель загружает все 18 МБ. Поищи слово `cover` в текстах команды. Узнаем, как они уменьшают снимки.','grep -r cover /srv/docs',[['grep','найти строки с нужным текстом'],['-r','заглянуть и во вложенные папки'],['cover','что ищем'],['/srv/docs','где читать файлы']],saw('doc')),
      {...show('Какая программа запустится','В инструкции встретилась `make-cover`. Это программа магазина. Узнай, какой исполняемый файл оболочка найдёт первым.','which make-cover',[['which','первое совпадение в путях поиска'],['make-cover','имя программы']],(s,p)=>p==='bin'||p==='all'),checkNext:true},
      goal('Две версии','На сервере осталась и старая версия. У `which` ключ `-a` показывает все совпадения. Выведи список и сравни пути.','which -a make-cover','Добавь `-a` сразу после названия команды поиска.',saw('all')),
      show('Почему первой будет новая','Пути `/bin` и `/usr/bin` здесь ведут в одну папку. Оболочка ищет программы по очереди в папках из переменной PATH. Посмотри, что встречается раньше, `/usr/local/bin` или `/usr/bin`.','echo "$PATH"',[['echo','напечатать значение'],['"$PATH"','список папок через двоеточие']],saw('path')),
      show('Файл с настройками','Ищем `make-cover.conf`. Начнём от корня. Среди сообщений об отказе найди полный путь к настройкам. Чужие закрытые папки нам не нужны.','find / -name make-cover.conf',[['find','пройти по папкам сейчас'],['/','от корня'],['-name','совпадение имени файла']],saw('wide')),
      goal('Убери шум','Теперь ограничь поиск папкой `/srv` или спрячь ошибки, добавив в конец `2>/dev/null`. Двойка означает поток ошибок, `/dev/null` отбросит сообщения. Права не изменятся.','find /srv -name make-cover.conf','Можно сузить область поиска, заменив первый путь на `/srv`.',saw('focused')),
      goal('Какая ширина нужна','Прочитай найденный файл. Ширину в пикселях задаёт `WIDTH`.','cat /srv/photo/make-cover.conf','Путь уже есть в выводе поиска. Текст покажет `cat`.',saw('settings')),
      show('Что помнит вчерашний индекс','Ещё один способ поиска — по заранее собранному списку путей. Проверь, есть ли в нём новое имя в `autumn`.','locate cover.jpg',[['locate','поиск по индексу имён'],['cover.jpg','фрагмент пути']],saw('old')),
      goal('Обнови список','Индекс устарел. На этом сервере тебе разрешено обновить его через `sudo`. Команда называется `updatedb`.','sudo updatedb','Сначала `sudo` для запуска с правами администратора, затем команда обновления.',saw('refresh')),
      goal('Сверь два поиска','Повтори запрос к индексу. Теперь в нём должны быть и оригинал, и ссылка. Список имён ничего не говорит о размере файла.','locate cover.jpg','Повтори поиск по фрагменту пути. Стрелка вверх возвращает прошлые команды.',saw('new')),
      {...goal('Только свежие снимки','Найди обычные файлы `*.jpg` здесь и глубже за 24 часа. У `find` фильтр `-type f` исключит ссылки, `-mtime -1` отберёт изменённые за сутки файлы. Кавычки защитят шаблон от подстановки имён оболочкой.','find . -type f -name "*.jpg" -mtime -1','Начни с `find .`, добавь фильтры, имя задай через `-name "*.jpg"`. Кавычки оставляют звёздочку для find.',saw('recent')),
        feedback:{recentCount:'Число есть, но путь скрыт. Оставь сам поиск без подсчёта.'}},
      goal('Сделай лёгкую копию','У `make-cover` сначала идёт исходник, затем имя уменьшенной копии. Возьми `autumn/cover.jpg`, запиши результат в `images/cover_web.jpg`. Сверь ширину с настройками.','make-cover autumn/cover.jpg images/cover_web.jpg','Дай программе два пути через пробел. Оригинал останется на месте.',saw('copy')),
      own('Переключи витрину','Обнови символическую ссылку `images/cover.jpg`. Пусть ведёт к соседнему `cover_web.jpg`. Флаг `-f` разрешает заменить старую ссылку, сверь путь перед вводом.','ln -sf cover_web.jpg images/cover.jpg','Вспомни ссылку для предпросмотра. Цель лежит рядом, имя самой ссылки идёт последним.',saw('live')),
      {...own('Сколько снимков на диске','Посчитай обычные файлы `*.jpg` во всём каталоге, включая старые. Ссылку не считай. Через `|` можно передать найденные строки в `wc -l` для подсчёта.','find . -type f -name "*.jpg" | wc -l','Убери фильтр времени из поиска свежих снимков. В конце поставь `| wc -l`.',saw('count')),
        feedback:{recentCount:'Ты посчитал только свежие снимки. Убери фильтр `-mtime -1` и сохрани подсчёт через `| wc -l`.'}},
      own('Следующей смене','Запиши в `/srv/docs/photo.txt` два пути, по одному в строке. Начни с адреса программы через `>`. Затем добавь адрес настроек через `>>`. Второй знак спасает первую строку от замены.','echo "/usr/local/bin/make-cover" > /srv/docs/photo.txt && echo "/srv/photo/make-cover.conf" >> /srv/docs/photo.txt','Напечатай каждый путь через `echo` в кавычках. Первый направь в файл через `>`, второй через `>>`.',(s,p)=>p==='note'&&s.report.join('\n')===bin+'\n'+conf),
      own('Передай смену','Открой отчёт целиком. Сверь оба пути и посмотри, сколько теперь загружает покупатель.','cat /srv/docs/photo.txt','Для чтения нужен путь к файлу отчёта, а не к самой программе.',(s,p)=>p==='report'&&s.live&&s.small&&s.report.join('\n')===bin+'\n'+conf),
      show('Где искать справку','Стилист ищет документацию. Команда `whereis` ищет программу и связанные с ней файлы в известных каталогах. Где лежит справка по `make-cover`?','whereis make-cover',[['whereis','найти связанные пути'],['make-cover','имя программы'],['man','папка с руководствами']],saw('related')),
      goal('Сколько имён в индексе','Справка нашлась в `man`. А сколько имён с расширением `.jpg` в индексе по всему стенду? Индекс строился до обработки. В нём есть ссылка, но ещё нет уменьшенной копии.',"locate '*.jpg' | wc -l",'Поставь после `locate` шаблон в кавычках. Передай строки в команду подсчёта.',saw('indexed')),
      own('Сможет ли смена прочитать','Число то же, а состав другой. Теперь прочитай свой отчёт от лица `stylist`. Для этого на стенде разрешена одна команда от чужого имени через `sudo -u имя`.','sudo -u stylist cat /srv/docs/photo.txt','После `sudo -u stylist` добавь команду чтения файла отчёта целиком.',(s,p)=>p==='shared'&&s.live&&s.small&&s.report.join('\n')===bin+'\n'+conf)
    ],
    end:['Покупатель получает 412 КБ','Оригинал сохранился. Поиск по содержимому вывел нас на программу, поиск по имени — на настройки. Для следующей смены остались оба пути.']
  }
  return {11:hidden,35:links,36:search}
}
