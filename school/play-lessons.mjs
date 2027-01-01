// A lesson is a row of tasks on one shop page. The learner runs real commands, the result is what counts.
//   help   'show': the command is on the screen, 'goal': only the aim, 'alone': an unseen problem
//   cmd    one way to do it, for the hint and the tests       hint  words before the command is shown
//   want   [path, what must be there, what to say if it is not]: null is a folder, text is a file
//          with that text, true is any file, false means nothing is left there
//   backup [source, copy] also checks files and folders added by the learner
//   at     the folder to end up in      see   words the last command must print      look  folders, one of which must be listed
//   listed folders to inspect together or separately during this step
//   parts  what each piece of a new command means
//   set    what other people change on the server before the step
const home='/home/student',project=home+'/daymayr_project',sale=home+'/project_alpha'
const notes='Осенняя коллекция: 20 курток',sizes=notes+'\nРазмеры: от 46 до 56',brief=project+'/docs/project_brief.txt'
// Distinct fixtures let us tell the right picture from an empty file with its name.
const reserve={original:brief,notes:home+'/notes.txt',backup:project+'/backups/docs/project_brief.txt',expected:sizes}
const keepBoth={...reserve,both:true}
const logo='PNG · DAYMAYR',jacket='JPEG · куртка',banner='JPEG · осенняя витрина',coat='JPEG · пальто'
const vector='<svg><title>DAYMAYR</title></svg>',jacketPrice='Куртка: 12 900 ₽',coatPrice='Пальто: 24 900 ₽'
const visit="console.log('visit')",buy="buy.onclick = () => location = '/cart'",discount="price.after(' −20%')"
const css='.buy { background: black; }'
export const playLessons={
  3:{
    start:{cwd:home,files:{[home]:null,[home+'/documents']:null,[home+'/sites']:null,[home+'/logo.png']:logo,[home+'/notes.txt']:notes}},
    // What the page is made of: the part, its file, the step from which it is needed.
    page:{root:project,parts:[['logo','assets/images/logo.png',0,logo],['text','docs/project_brief.txt',0],['jacket','assets/images/jacket.jpg',0,jacket],['price','docs/price.txt',13,jacketPrice]],sizes:[8,'Размеры: от 46 до 56']},
    end:['Страница готова к показу','Амина пишет: «Всё видно, спасибо!» Страница собрана, размеры спасены, запас есть. Но он лежит на том же диске: сломается диск, пропадёт и запас. Поэтому копии держат ещё и на другом сервере, до этого мы дойдём. Дальше два коротких задания по памяти.'],
    steps:[
      {name:'Страница пустая',help:'show',text:'Амина пишет: «Завтра показ коллекции, а страница пустая!» Она ждёт файлы из папки `daymayr_project`, а такой папки ещё нет. Создай её.',cmd:'mkdir daymayr_project',
        parts:[['mkdir','создать папку'],['daymayr_project','её имя']],want:[[project,null]]},
      {name:'Зайди внутрь',help:'goal',text:'Папка появилась. Перейди в неё, как в прошлом уроке. Отметка «ты здесь» должна переехать.',cmd:'cd daymayr_project',
        hint:'Заходит в папку команда `cd`, после неё пишут имя папки.',at:project},
      {name:'Место для каждой вещи',help:'goal',text:'Нужны четыре папки: `src` для кода, `assets` для картинок, `docs` для текстов, `backups` для запаса. Одна команда создаст все: имена пишут через пробел.',cmd:'mkdir src assets docs backups',
        hint:'Команда та же, что создала `daymayr_project`. После неё четыре имени.',want:['src','assets','docs','backups'].map(d=>[project+'/'+d,null])},
      {name:'Папки внутри папки',help:'goal',text:'Дизайнер просит `images` и `styles` внутри `assets`. Заходить туда не нужно: путь `assets/images` значит «`images` внутри `assets`».',cmd:'mkdir assets/images assets/styles',
        hint:'Снова `mkdir`, а вместо имён два пути.',want:['images','styles'].map(d=>[project+'/assets/'+d,null])},
      {name:'Файл для разработчика',help:'show',text:'Разработчику нужен `main.js` в `src`. Команда `touch` создаёт пустой файл. Если он уже есть, текст сохранится. Набери `touch sr` и нажми Tab. Терминал допишет `src/`. Без Tab введи путь целиком.',cmd:'touch src/main.js',parts:[['touch','создать файл'],['src/main.js','где и с каким именем']],want:[[project+'/src/main.js','','Для кода нужна пустая заготовка. Верни шаг к началу и создай её через `touch`.']]},
      {name:'Логотип',help:'show',text:'Он лежит дома, а страница ждёт его в `assets/images`. Команда `mv` переносит файл: сначала что, потом куда. Волна `~` значит «дом».',cmd:'mv ~/logo.png assets/images/',parts:[['mv','перенести'],['~/logo.png','что'],['assets/images/','куда']],
        want:[[project+'/assets/images/logo.png',logo],[home+'/logo.png',false,'Логотип теперь в двух местах. Перенеси домашний файл в `assets/images/` через `mv`. Он заменит свою копию.']]},
      {name:'Текст страницы',help:'show',text:'Логотип на месте. Заметки Амины нужны и странице, и ей самой, поэтому берём `cp`: она делает копию. Страница ждёт файл с именем `project_brief.txt`.',cmd:'cp ~/notes.txt docs/project_brief.txt',parts:[['cp','скопировать'],['~/notes.txt','что'],['docs/project_brief.txt','куда и под каким именем']],
        want:[[brief,notes],[home+'/notes.txt',notes,'Текст на странице. Верни Амине копию заметок под именем `~/notes.txt`.']]},
      {name:'Запас',help:'goal',text:'Менеджер дописал на страницу размеры. Больше их нет нигде. Сделай запас: скопируй всю папку `docs` в `backups`.',cmd:'cp -r docs backups/',set:{[brief]:sizes},backup:[project+'/docs',project+'/backups/docs'],
        hint:'Порядок прежний: `cp`, что, куда. Для папки нужен ещё флаг `-r`, «со всем содержимым».',want:[[brief,sizes,'Копия должна быть и в проекте, и в запасе. Верни шаг к началу.'],[project+'/backups/docs/project_brief.txt',sizes,'В `backups` должна лежать вся папка `docs`, вместе с файлом.']]},
      {name:'Проверь запас',reserve:keepBoth,help:'goal',text:'Флаг `-r` у `cp` копирует папку со всем содержимым, включая вложенные папки. Проверь именно копию. Имена покажет `ls backups/docs`. Набери `cat` и путь к копии. Найди размеры от 46 до 56.',cmd:'cat backups/docs/project_brief.txt',
        parts:[['cat','показать содержимое файла'],['backups/docs/project_brief.txt','путь к запасной копии']],
        hint:'Допиши к `backups/docs/` имя файла из списка. Перед путём поставь команду чтения.',original:brief,read:project+'/backups/docs/project_brief.txt',see:['Размеры: от 46 до 56'],more:'Прочитай копию в `backups/docs`, чтобы проверить размеры.',
        want:[[project+'/backups/docs/project_brief.txt',sizes,'В копии должен сохраниться текст с размерами. Верни шаг к началу и прочитай файл в `backups/docs`.'],[brief,sizes,'Исходный текст изменился. Верни шаг к началу и прочитай копию.']]},
      {name:'Безобидная просьба',reserve,help:'goal',text:'Запас на месте. Амина просит ещё раз выложить её заметки. Скопируй их под именем `project_brief.txt`. Проверь, остались ли размеры на странице DAYMAYR.',cmd:'cp ~/notes.txt docs/project_brief.txt',
        hint:'Заметки лежат в `~/notes.txt`, а страница читает `docs/project_brief.txt`.',want:[[brief,notes],[home+'/notes.txt',notes,'В `~/notes.txt` должны остаться исходные заметки Амины. Верни шаг к началу и скопируй их из дома в `docs`.']]},
      {name:'Размеры пропали',reserve,help:'alone',text:'Старые заметки заменили текст с размерами. Обычная `cp` делает это без вопроса, а `cp -i` ждёт твоего `y`. Корзины здесь нет. Верни размеры от 46 до 56 из запаса.',cmd:'cp backups/docs/project_brief.txt docs/',
        hint:'Файл с размерами уцелел в запасе. Скопируй его обратно в `docs`.',want:[[brief,sizes],[project+'/backups/docs/project_brief.txt',sizes,'Страница цела, но запаса больше нет. Скопируй файл обратно в `backups/docs`.']]},
      {name:'Чтобы не повторилось',reserve:keepBoth,help:'show',text:'Флаг `-i` включает вопрос о замене файла. Выполни команду и откажись от замены.',cmd:'cp -i ~/notes.txt docs/project_brief.txt',decline:[home+'/notes.txt',brief],parts:[['cp -i','скопировать, но сначала спросить'],['~/notes.txt','что'],['docs/project_brief.txt','куда']],
        more:'Теперь ещё раз `cp -i`, а на вопрос ответь `n`.',want:[[brief,sizes,'Файл заменён, размеры снова пропали. Верни шаг к началу.'],[home+'/notes.txt',notes,'Заметки Амины изменились. Верни шаг к началу и проверь порядок имён.']]},
      {name:'Снимок куртки',reserve:keepBoth,help:'alone',text:'Дизайнер прислал `jacket.jpg`, он лежит дома. Поставь снимок на страницу. Дома он тоже должен остаться.',cmd:'cp ~/jacket.jpg assets/images/',set:{[home+'/jacket.jpg']:jacket},
        hint:'Нужна копия. Место на странице подписано: `assets/images`.',want:[[project+'/assets/images/jacket.jpg',jacket],[home+'/jacket.jpg',jacket,'Снимок на странице, но дома его больше нет. Нужны оба.']]},
      {name:'Не та папка',reserve:keepBoth,help:'alone',text:'Менеджер положил цены, файл `price.txt`, в папку `src`. А страница ищет их в `docs`. Перенеси файл, в `src` он не нужен.',cmd:'mv src/price.txt docs/',set:{[project+'/src/price.txt']:jacketPrice},
        hint:'Нужен перенос, а не копия. Сначала что, потом куда, как с логотипом.',want:[[project+'/docs/price.txt',jacketPrice],[project+'/src/price.txt',false,'В `src` остался файл с ценой. Нужен перенос. Команда `mv` заменит копию в `docs` исходным файлом.']]},
      {name:'Перед показом',reserve:keepBoth,help:'alone',text:'Страница готова. Сохрани в `backups` всю папку `assets` с картинками, стилями и вложенными папками. На витрине всё должно остаться как было.',cmd:'cp -r assets backups/',backup:[project+'/assets',project+'/backups/assets'],
        hint:'Для текстов ты уже делал запас. Теперь то же самое с папкой `assets`.',want:['/assets','/backups/assets'].flatMap(dir=>[['/images/logo.png',logo],['/images/jacket.jpg',jacket],['/styles',null]].map(([f,data])=>[project+dir+f,data,dir==='/assets'?'Исходники пропали с витрины. Верни шаг к началу и сделай копию.':'В `backups` нужна копия всей папки `assets`, включая картинки и стили.'])).concat([[brief,sizes],[project+'/backups/docs/project_brief.txt',sizes],[project+'/docs/price.txt',jacketPrice]])}
    ]},
  4:{
    start:{cwd:home,files:{[home]:null,[home+'/documents']:null,[home+'/sites']:null,[sale]:null,[sale+'/analytics.js']:visit,[sale+'/background.jpg']:banner,[sale+'/logo.svg']:vector,[sale+'/main.css']:css,[sale+'/script.js']:buy}},
    page:{root:sale,parts:[['style','css/main.css',0,css],['button','js/script.js',0,buy],['logo','images/logo.svg',0,vector],['banner','images/background.jpg',0,banner],['icon','favicon.svg',9,vector],['price','prices/price.txt',10,coatPrice],['coat','images/coat.jpg',11,coat],['off','js/sale.js',11,discount]]},
    end:['Распродажа началась','Запомни главное: для сайта путь к файлу — это адрес. Переложили файл, значит, правят и страницу. Скоро кто-то об этом забудет, и искать придётся нам. А пока два задания по памяти.'],
    steps:[
      {name:'Страница развалилась',help:'goal',text:'Амина пишет: «Распродажа через час, а страница сломалась!» Сайт ищет файлы в новых папках, а их ещё не разложили. Зайди в `project_alpha` и посмотри, что там.',cmd:'cd project_alpha && ls',
        hint:'Сначала `cd` с именем папки, потом команда, которая показывает файлы.',at:sale,look:[sale],see:['main.css','logo.svg'],more:'Ты внутри. Теперь посмотри, что здесь лежит.'},
      {name:'Ошибка разработчика',help:'show',text:'`.css` — это стили, внешний вид страницы. Она ждёт их в папке `css`. Разработчик набрал эту команду, и файл исчез. Повтори за ним, выясним куда.',cmd:'mv main.css css',renameTo:sale+'/css',
        parts:[['mv','переместить или переименовать'],['main.css','файл со стилями'],['css','имя, которое дали файлу']],want:[[sale+'/main.css',false],[sale+'/css',css,'Здесь нужна именно эта ошибка. Верни шаг к началу и повтори команду точно.']]},
      {name:'Куда делся файл',help:'goal',text:'`main.css` пропал, зато появился `css`. Папка или файл? Команда `cat` выводит текст файла. Загляни внутрь. Если это стили, увидим правило для кнопки `.buy`.',cmd:'cat css',
        hint:'Текст файла печатает `cat`. Дай ей новое имя файла.',see:[css],read:sale+'/css',want:[[sale+'/css',css,'Верни стили в файл `css`, затем прочитай его.']],more:'Прочитай сам файл `css`. Если он переехал, верни шаг к началу.'},
      {name:'Верни имя',help:'goal',text:'Видишь `.buy`? Это и есть наши стили. Папки не было, поэтому файл получил имя `css`. Верни ему прежнее имя `main.css`.',cmd:'mv css main.css',
        hint:'Папки `css` не было, и `mv` дала файлу такое имя. Значит, ею же можно вернуть старое.',want:[[sale+'/main.css',css],[sale+'/css',false]]},
      {name:'Сначала папки',help:'goal',text:'Если имя свободно, `mv` переименует файл. Если это имя другого файла, `mv` может его заменить. Странице нужны папки `css`, `js` и `images`. Заведи все три.',cmd:'mkdir css js images',
        hint:'Одна команда и три имени через пробел.',want:['css','js','images'].map(d=>[sale+'/'+d,null])},
      {name:'Стили',help:'show',text:'Перенеси стили ещё раз, но с чертой в конце. Она говорит серверу: «это папка». Если такой папки нет, `mv` откажется, и файл не потеряется.',cmd:'mv main.css css/',parts:[['mv','перенести'],['main.css','что'],['css/','в какую папку']],want:[[sale+'/css/main.css',css],[sale+'/main.css',false]]},
      {name:'Кнопка не нажимается',help:'goal',text:'Скрипт `script.js` оживит кнопку, а `analytics.js` учтёт визит. Перенеси оба в `js`. После `mv` укажи имена файлов, затем папку.',cmd:'mv script.js analytics.js js/',
        hint:'После `mv` два имени через пробел, в конце папка с чертой.',want:['script.js','analytics.js'].flatMap(f=>[[sale+'/js/'+f,f==='script.js'?buy:visit],[sale+'/'+f,false]])},
      {name:'Картинки',help:'goal',text:'Кнопка ожила. На странице ещё два пустых места, и оба подписаны. Перенеси логотип и фон в `images`, чтобы в корне проекта их не осталось.',cmd:'mv logo.svg background.jpg images/',
        hint:'Так же, как скрипты: два файла и папка `images/`.',want:['logo.svg','background.jpg'].flatMap(f=>[[sale+'/images/'+f,f==='logo.svg'?vector:banner],[sale+'/'+f,false]])},
      {name:'Проверь дерево папок',help:'show',text:'Страница цела. Загляни в `css`, `js` и `images` по очереди или сразу. `ls` с большой `-R` показывает содержимое всех вложенных папок. Строка с двоеточием — имя папки, под ней её файлы.',cmd:'ls -R',parts:[['ls','показать'],['-R','и всё, что внутри папок']],listed:['css','images','js'].map(d=>sale+'/'+d),more:'Посмотри содержимое папок `css`, `images` и `js`. Сообщение об ошибке не показывает файлы.'},
      {name:'Значок на вкладке',help:'goal',text:'Амина просит значок магазина на вкладке браузера. Это копия логотипа с именем `favicon.svg`, прямо в `project_alpha`. Сам логотип остаётся в `images`.',cmd:'cp images/logo.svg favicon.svg',
        hint:'`cp`, путь к логотипу, новое имя. Папку перед новым именем писать не нужно.',want:[[sale+'/images/background.jpg',banner,'Исходный фон изменился. Верни шаг к началу, а значок положи рядом с папкой `images`.'],[sale+'/favicon.svg',vector],[sale+'/images/logo.svg',vector,'Значок на месте. Верни логотип на страницу. Скопируй `favicon.svg` в `images` под именем `logo.svg`.']]},
      {name:'Цена пропала',help:'alone',text:'Менеджер хотел выложить новую цену. Он набрал `mv price.txt price`, но цена на странице так и не появилась. Папка для цен называется `prices`. Найди файл и положи его на место.',cmd:'mv price prices/price.txt',set:{[sale+'/prices']:null,[sale+'/price']:coatPrice},
        hint:'Папки `price` нет, поэтому файл просто сменил имя. Перенеси его в `prices` под именем `price.txt`.',want:[[sale+'/price',false],[sale+'/prices/price.txt',coatPrice,'Страница ждёт файл `price.txt` с исходной ценой в папке `prices`. Если имя уже верное, осталось перенести файл туда.']]},
      {name:'Последняя просьба',help:'alone',text:'Дизайнер оставил дома снимок `coat.jpg` и скрипт скидки `sale.js`. Поставь оба на страницу. Снимок нужен ему и дома, а скрипт нет.',cmd:'cp ~/coat.jpg images/ && mv ~/sale.js js/',set:{[home+'/coat.jpg']:coat,[home+'/sale.js']:discount},
        hint:'Одному файлу нужна копия, другому переезд. Картинки лежат в `images`, скрипты в `js`.',want:[[sale+'/css/main.css',css],[sale+'/js/script.js',buy],[sale+'/js/analytics.js',visit],[sale+'/images/background.jpg',banner],[sale+'/images/logo.svg',vector],[sale+'/favicon.svg',vector],[sale+'/prices/price.txt',coatPrice],[sale+'/images/coat.jpg',coat],[home+'/coat.jpg',coat,'Снимок на странице, но дома его больше нет. Нужны оба.'],[sale+'/js/sale.js',discount],[home+'/sale.js',false,'Скрипт на месте, но дома лежит лишний. Нужен был переезд.']]}
    ]}
}
// A small shell over {path: text, folder: null}. It never changes the state it was given.
// It answers null when it cannot do what a real server would, so that it never makes an answer up.
export function playShell(state,line){
  // Limit expansion on a long paste, including repeated brace expressions.
  if(/[\r\n]/.test(line)||line.length>512||line.split('{').length>5||line.split(',').length>13||line.split('*').length>9)return null
  // A failed operand does not undo earlier ones. Compare the net result, not
  // object identity or insertion order, including for a whole && chain.
  const partial=result=>{
    if(result.ok)return result
    const {cwd,files}=result.state,keys=Object.keys(files)
    if(cwd!==state.cwd||keys.length!==Object.keys(state.files).length||keys.some(p=>files[p]!==state.files[p]))result.changed=true
    else delete result.changed
    return result
  }
  // Check all segments before executing the first, even after a failing command.
  function tokenize(part){
    if(/[;|<>`$&\\]/.test(part)||/[()]/.test(part.replace(/"[^"]*"|'[^']*'/g,'')))return null
    const tokens=part.match(/"[^"]*"|'[^']*'|[^\s'"]+/g)
    const spaced=part.trim().replace(/"[^"]*"|'[^']*'|\s+/g,x=>x.trim()?x:' ')
    return tokens?.join(' ')===spaced?tokens:null
  }
  const parts=line.split(/\s*&&\s*/)
  if(parts.length>1){
    if(parts.length>8||parts.some(part=>!tokenize(part)))return null
    let all={out:'',ok:true,state,seen:[]}
    for(const [i,part] of parts.entries()){
      const res=playShell(all.state,part)
      if(!res||res.ask&&i!==parts.length-1)return null
      all={...res,out:[all.out,res.out].filter(Boolean).join('\n'),seen:[...all.seen,...res.seen||[]]}
      if(!res.ok||res.ask)break
    }
    return partial(all)
  }
  const tokens=tokenize(line)
  if(!tokens)return null
  const {cwd}=state,files={...state.files},home='/home/student'
  const path=arg=>{const out=[];for(const part of arg.replace(/^(?!\/)/,cwd+'/').split('/'))if(part==='..')out.pop();else if(part&&part!=='.')out.push(part);return '/'+out.join('/')}
  const has=p=>Object.hasOwn(files,p),dir=p=>p==='/'||p==='/home'||has(p)&&files[p]===null,base=p=>p.split('/').pop(),up=p=>p.slice(0,p.lastIndexOf('/'))||'/'
  const inside=at=>at==='/home'?['student']:Object.keys(files).filter(p=>p!==at&&up(p)===at).map(base).sort()
  // What Bash does before the command starts: {a,b}, ~ and *. Quotes switch it off.
  const brace=w=>{const m=w.match(/^(.*?)\{([^{}]*,[^{}]*)\}(.*)$/);return m?m[2].split(',').flatMap(x=>brace(m[1]+x+m[3])):[w]}
  const glob=w=>{
    if(!/[*?]/.test(w))return [w]
    let found=['']
    w.split('/').forEach((seg,i,all)=>{
      const re=new RegExp('^'+seg.replace(/[.+^()[\]]/g,'\\$&').replaceAll('*','.*').replaceAll('?','.')+'$')
      found=/[*?]/.test(seg)?found.flatMap(f=>dir(path(f||'.'))?inside(path(f||'.')).filter(n=>(!n.startsWith('.')||seg.startsWith('.'))&&re.test(n)).map(n=>f+n):[]):found.map(f=>f+seg)
      found=i<all.length-1?found.map(f=>f+'/').filter(f=>dir(path(f))):found.filter(f=>has(path(f)))
    })
    return found.length?found:[w]
  }
  const words=tokens.flatMap(w=>/^(["']).*\1$/.test(w)?[w.slice(1,-1)]:brace(w).map(x=>x.replace(/^~(?=\/|$)/,home)).flatMap(glob))
  const [cmd,...rest]=words,flags=rest.filter(w=>/^-./.test(w)).map(w=>w.slice(1)).join(''),args=rest.filter(w=>!/^-./.test(w))
  const allowed={pwd:'',ls:'R1la',cd:'',cat:'',mkdir:'p',touch:'',mv:'if',cp:'rRaif',whoami:'',hostname:''}[cmd]
  if(typeof allowed!=='string'||[...flags].some(f=>!allowed.includes(f)))return null
  // Only the home folder is modelled. The rest of the server exists, but is not here.
  const far=p=>!['/','/home'].includes(p)&&p!==home&&!p.startsWith(home+'/')
  if(args.some(arg=>far(path(arg))||!arg))return null
  if(['mkdir','touch','mv','cp'].includes(cmd)&&args.some((arg,i)=>!path(arg).startsWith(home+'/')&&!(path(arg)===home&&i>0&&i===args.length-1&&(cmd==='mv'||cmd==='cp'))))return null
  if(['hostname','whoami','pwd'].includes(cmd)&&args.length)return null
  const none='No such file or directory',errors=[]
  const say=(out,more)=>({out,ok:true,state,...more})
  const done=(out='',where=cwd)=>partial(say([...errors,out].filter(Boolean).join('\n'),{ok:!errors.length,state:{...state,cwd:where,files}}))
  // Check before simplifying: in price/. even the last named component must be a directory.
  const parentError=(arg,beforeUp=false)=>{
    const parts=arg.split('/').filter(Boolean),end=beforeUp?parts.lastIndexOf('..'):parts.length-1
    let at=arg.startsWith('/')?'/':cwd
    for(let i=0;i<end;i++){
      const part=parts[i]
      if(part==='.')continue
      at=part==='..'?up(at):at.replace(/\/$/,'')+'/'+part
      if(!dir(at))return has(at)?'Not a directory':none
    }
    return ''
  }
  if(args.some(arg=>arg.includes('..')&&parentError(arg,true)))return null
  const wrong=arg=>parentError(arg)||(!has(path(arg))&&!dir(path(arg))?none:/\/$/.test(arg)&&!dir(path(arg))?'Not a directory':'')
  if(cmd==='pwd')return say(cwd)
  if(cmd==='whoami')return say('student')
  if(cmd==='hostname')return say('daymayr')
  if(cmd==='ls'){
    const names=args.length?args:['.'],seen=[]
    if(names.some(n=>path(n)==='/')||flags.includes('R')&&/[la]/.test(flags))return null
    for(const n of names)if(wrong(n))errors.push(`ls: cannot access '${n}': ${wrong(n)}`)
    const size=p=>files[p]===null||p==='/home'?4096:/^(?:JPEG|PNG) · /.test(files[p])?48213:new TextEncoder().encode(files[p]).length
    const row=(p,name)=>`${dir(p)?'drwxr-xr-x 2':'-rw-r--r-- 1'} student student ${String(size(p)).padStart(5)} Dec 30 10:00 ${name}`
    const show=list=>flags.includes('l')?list.map(([p,n])=>row(p,n)).join('\n'):list.map(x=>x[1]).join(flags.includes('1')?'\n':'  ')
    const body=p=>{
      seen.push(p)
      const list=[...flags.includes('a')?[[p,'.'],[up(p),'..']]:[],...inside(p).filter(n=>flags.includes('a')||!n.startsWith('.')).map(n=>[p+'/'+n,n])]
      return (flags.includes('l')?['total '+list.reduce((n,[x])=>n+Math.ceil(size(x)/4096)*4,0)]:[]).concat(show(list)||[]).join('\n')
    }
    const visible=p=>inside(p).filter(n=>!n.startsWith('.'))
    const walk=(p,title)=>[title+':'+(visible(p).length?'\n'+body(p):(seen.push(p),'')),...visible(p).filter(n=>dir(p+'/'+n)).flatMap(n=>walk(p+'/'+n,title.replace(/\/$/,'')+'/'+n))]
    const good=names.filter(n=>!wrong(n)),plain=good.filter(n=>!dir(path(n))),dirs=good.filter(n=>dir(path(n)))
    const out=[plain.length?show(plain.map(n=>[path(n),n])):null,...dirs.flatMap(n=>flags.includes('R')?walk(path(n),n):[names.length>1?n+':\n'+body(path(n)):body(path(n))])].filter(x=>x!==null)
    const next=state.unlisted?{...state,unlisted:state.unlisted.filter(p=>!seen.includes(p))}:state
    return say([...errors,out.join('\n\n')].filter(Boolean).join('\n'),{ok:!errors.length,seen,state:next})
  }
  if(cmd==='cd'){
    if(args.length>1)return say('-bash: cd: too many arguments',{ok:false})
    const to=args[0]||home
    return dir(path(to))?done('',path(to)):say(`-bash: cd: ${to}: ${wrong(to)||'Not a directory'}`,{ok:false})
  }
  // cat without a name waits for typing, which this screen cannot show.
  if(!args.length)return cmd==='cat'?null:say(`${cmd}: missing ${cmd==='mkdir'?'':'file '}operand`,{ok:false})
  if(cmd==='cat'){
    if(args.some(arg=>/^(?:JPEG|PNG) · /.test(files[path(arg)])))return null
    const out=args.map(arg=>{const why=wrong(arg)||dir(path(arg))&&'Is a directory';if(why)errors.push(1);return why?`cat: ${arg}: ${why}`:files[path(arg)]})
    // A later command can move or overwrite a file. Keep its exact contents
    // at the time it was read, separate from the names listed by ls.
    const seen=args.filter(arg=>!wrong(arg)&&typeof files[path(arg)]==='string')
      .map(arg=>({path:path(arg),text:files[path(arg)]}))
    return say(out.filter(Boolean).join('\n'),{ok:!errors.length,seen})
  }
  if(cmd==='mkdir'||cmd==='touch'){
    for(const arg of args){
      const at=path(arg),there=has(at),quote=cmd==='mkdir'?`mkdir: cannot create directory ‘${arg}’: `:`touch: cannot touch '${arg}': `
      if(cmd==='mkdir'&&flags.includes('p')){
        const list=[]
        for(let p=at;p!=='/home'&&p!=='/';p=up(p))list.unshift(p)
        const file=list.find(p=>typeof files[p]==='string')
        if(file)errors.push(quote+(file===at?'File exists':'Not a directory'))
        else for(const p of list)files[p]=null
      }else if(parentError(arg))errors.push(quote+parentError(arg))
      else if(cmd==='mkdir'&&(there||dir(at)))errors.push(quote+'File exists')
      else if(cmd==='touch'&&/\/$/.test(arg)&&!dir(at))errors.push(quote+(there?'Not a directory':none))
      else if(!there)files[at]=cmd==='mkdir'?null:''
    }
    return done()
  }
  if(args.length<2)return say(`${cmd}: missing destination file operand after '${args[0]}'`,{ok:false})
  const to=args.at(-1),into=dir(path(to)),all=/[rRa]/.test(flags),parent=parentError(to)
  let where=cwd
  if(args.length>2&&!into)return say(`${cmd}: target '${to}': ${parent||(has(path(to))?'Not a directory':none)}`,{ok:false})
  for(const arg of args.slice(0,-1)){
    const from=path(arg),contents=/(?:^|\/)\.\/*$/.test(arg)
    if(dir(from)&&(cmd==='mv'&&contents||/(?:^|\/)\.\.\/*$/.test(arg)))return null
    const nested=into&&!contents,at=nested?path(to)+'/'+base(from):path(to),name=nested?to.replace(/\/$/,'')+'/'+base(from):to
    const no=wrong(arg)?`cannot stat '${arg}': ${wrong(arg)}`
      :cmd==='cp'&&dir(from)&&!all?`-r not specified; omitting directory '${arg}'`
      :parent||!into&&!dir(from)&&/\/$/.test(to)?`cannot ${cmd==='mv'?`move '${arg}' to`:'create regular file'} '${to}': ${parent||'Not a directory'}`
      :from===at?`'${arg}' and '${name}' are the same file`
      :(at+'/').startsWith(from+'/')?(cmd==='mv'?`cannot move '${arg}' to a subdirectory of itself, '${name}'`:`cannot copy a directory, '${arg}', into itself, '${name}'`)
      :has(at)&&dir(at)!==dir(from)?`cannot overwrite ${dir(at)?'directory':'non-directory'} '${name}' with ${dir(at)?'non-directory':`directory '${arg}'`}`
      :cmd==='mv'&&dir(from)&&has(at)&&inside(at).length?`cannot move '${arg}' to '${name}': Directory not empty`:''
    if(no){errors.push(cmd+': '+no);continue}
    const overwrite=has(at)&&!dir(at)
    // Merge recursive copies directory by directory. A conflicting child must
    // not replace a whole subtree or prevent unrelated siblings from copying.
    const entries=Object.entries(files).filter(([p])=>p===from||p.startsWith(from+'/'))
    const blocked=[]
    for(const [p,data] of entries.sort(([a],[b])=>a.length-b.length)){
      if(blocked.some(prefix=>p.startsWith(prefix)))continue
      const suffix=p.slice(from.length),dest=at+suffix
      if(cmd==='cp'&&suffix&&has(dest)){
        if(dir(dest)!==(data===null)){
          errors.push("cp: cannot overwrite "+(dir(dest)?'directory':'non-directory')+" '"+name+suffix+"' with "+(data===null?'directory':'non-directory'))
          blocked.push(p+'/')
          continue
        }
        if(data!==null&&flags.includes('i'))return null
      }
      files[dest]=data
      if(cmd==='mv')delete files[p]
    }
    if(cmd==='mv'&&(cwd+'/').startsWith(from+'/'))where=at+cwd.slice(from.length)
    // shortcut: -i asks only about one file at a time, enough until a lesson replaces several.
    if(flags.includes('i')&&overwrite)return args.length>2?null:{out:'',ok:true,state,ask:`${cmd}: overwrite '${name}'? `,copy:cmd==='cp'?[from,at]:null,yes:{...state,cwd:where,files}}
  }
  return done('',where)
}
// Steps 10 and 11 deliberately change the page. Every later task still
// depends on both files, even when the learner is busy copying pictures.
export function playRescue(step,state,line=''){
  if(step?.renameTo&&state.files[step.renameTo]===null)return 'Папка `css` уже есть. В этом случае `mv` переносит файл внутрь. Чтобы повторить ошибку разработчика, вернись к примеру без этой папки.'
  if(!step?.want||!state.files)return ''
  // A move may have overwritten another required file. A renamed copy is
  // enough to repair it by hand, but a missing payload cannot be recreated.
  const remaining=Object.values(state.files)
  const lost=step.want.find(([,value])=>typeof value==='string'&&value&&!remaining.includes(value))
  const missingFile=()=>{
    if(!lost)return ''
    const name=lost[0].split('/').pop()
    const [op,first,second,folder]=step.cmd.split(' ')
    const [move,from,to,extra]=line.trim().split(/\s+/)
    if(op==='mv'&&folder&&move==='mv'&&!extra&&to===name&&
       (from===first&&to===second||from===second&&to===first))
      return '`mv` заменил `'+to+'` файлом `'+from+'`. В конце команды пропущена папка `'+folder+'`.'
    return 'Прежнее содержимое `'+name+'` потеряно. Копии в тренажёре нет.'
  }
  if(!step.reserve)return missingFile()
  const {original,backup,expected,both}=step.reserve
  const files=state.files,pageOK=files[original]===expected,copyOK=files[backup]===expected
  const source=copyOK?backup:original,target=!pageOK?original:backup
  const folder=target.slice(0,target.lastIndexOf('/'))
  const relative=p=>p.startsWith(state.cwd+'/')?p.slice(state.cwd.length+1):p.replace(/^\/home\/student\//,'~/')
  for(const path of [original,backup]){
    const parent=path.slice(0,path.lastIndexOf('/'))
    if(files[parent]!==null)return 'Папки `'+relative(parent)+'` на месте нет. Сначала верни её или восстанови этот шаг.'
    if(files[path]===null)return 'По пути `'+relative(path)+'` теперь папка. Верни имя файлу или восстанови этот шаг.'
  }
  if(copyOK&&(!both||pageOK)){
    // Either copy can overwrite the notes while both size lists stay intact.
    const note=step.want?.find(([path])=>path===step.reserve.notes)
    if(!note||files[note[0]]===note[1]||remaining.includes(note[1]))return missingFile()
    if(!step.decline&&files[note[0]]===expected)return 'Порядок перепутан. В `~/notes.txt` теперь текст с размерами вместо заметок Амины. Верни шаг к началу. Сначала укажи, что копировать, потом куда.'
    return note[2]
  }
  if(!remaining.includes(expected))return 'Размеры пропали из обеих версий. Копировать между ними уже бесполезно. Восстанови учебные данные этого шага.'
  if(files[target]&&remaining.indexOf(files[target])===remaining.lastIndexOf(files[target]))
    return 'В `'+relative(target)+'` теперь единственный экземпляр другого файла. Если вернуть размеры поверх него, этот файл пропадёт. Сначала перенеси его на своё место или восстанови этот шаг.'
  if(!copyOK&&!pageOK){
    const spare=Object.keys(files).find(key=>files[key]===expected)
    const path=spare.startsWith(state.cwd+'/')?relative(spare).replace(/^-/,'./-'):spare,quote=path.includes("'")?'"':"'"
    return 'Размеры сохранились в другой копии. Верни их на страницу командой `cp '+quote+path+quote+' '+relative(original)+'`.'
  }
  const why=copyOK?'На странице нет размеров. Они остались в запасе.':'В копии нет размеров. Пока оригинал цел, верни их в запас.'
  return why+' Выполни `cp '+relative(source)+' '+relative(folder)+'/`.'
}
// Is the step done? Returns '' or what is still missing, in words.
export function playMissing(step,state,out='',seen=[],declined){
  const look=p=>'`'+p.replace(/^\/home\/student/,'~')+'`'
  const repair=playRescue(step,state)
  if(repair)return repair
  if(step.backup){
    const [source,copy]=step.backup
    if(!Object.hasOwn(state.files,source)&&state.files[copy]===null)
      return 'Папка переехала в запас. Скопируй её обратно в проект, сохрани обе копии.'
  }
  for(const [path,value,say] of step.want||[]){
    const has=Object.hasOwn(state.files,path),now=state.files[path]
    const right=value===false?!has:value===true?typeof now==='string':has&&now===value
    if(!right&&path===step.reserve?.notes&&Object.values(state.files).includes(value))return 'Копия заметок сохранилась. Верни её в `~/notes.txt`.'
    if(!right)return say||(value===null?'Пока нет папки '+look(path)+'.':value===false?'На старом месте ещё лежит '+look(path)+'.':has?'В файле '+look(path)+' пока не тот текст.':'Пока нет файла '+look(path)+'.')
  }
  if(step.backup){
    const [source,copy]=step.backup
    for(const [path,value] of Object.entries(state.originals||{})){
      if(state.files[path]!==value)return 'В исходной папке нужно сохранить '+look(path)+'. Верни оригинал или начни шаг заново.'
    }
    for(const [path,value] of Object.entries(state.files)){
      if(path!==source&&!path.startsWith(source+'/'))continue
      const dest=copy+path.slice(source.length)
      if(!Object.hasOwn(state.files,dest))return 'В запасе нет '+look(dest)+'. Скопируй папку целиком.'
      if(state.files[dest]!==value)return 'В запасе '+look(dest)+' отличается от оригинала. Сверь тип и содержимое.'
    }
  }
  if(step.decline&&!step.decline.every((name,i)=>name===declined?.[i]))return step.more
  if(step.at&&state.cwd!==step.at)return 'Осталось зайти в '+look(step.at)+'.'
  if(step.read&&!seen.some(v=>v.path===step.read&&v.text===state.files[step.read]&&step.see.every(s=>v.text.includes(s)))){
    const other=seen.some(v=>v.path&&v.path!==step.read&&step.see.every(s=>v.text.includes(s)))
    const wrong=other?'Текст совпал, но ты читаешь другой файл. ':''
    if(!step.original)return wrong?wrong+'Проверь `css`.':step.more
    const here=state.cwd.split('/').filter(Boolean),folder=step.read.split('/').filter(Boolean).slice(0,-1)
    while(here.length&&here[0]===folder[0]){here.shift();folder.shift()}
    const path=[...here.map(()=>'..'),...folder].join('/')
    const prefix=seen.some(v=>v.path===step.original)?'Ты прочитал оригинал. ':wrong
    return prefix+(path?step.more.replace('backups/docs',path):'Ты в папке с копией. После `cat` напиши имя файла из списка.')
  }
  if(step.listed){
    const left=state.unlisted??step.listed.filter(p=>!seen.includes(p))
    if(left.length)return left.length===step.listed.length?step.more:'Осталось посмотреть содержимое '+left.map(look).join(', ')+'.'
    // A previous version could save all three visits without advancing.
    if(!step.listed.some(path=>seen.includes(path)))return step.more
  }
  if(step.look&&!step.look.some(p=>seen.includes(p)))return step.more
  if(!(step.see||[]).every(word=>out.includes(word)))return step.more||'Осталось проверить командой.'
  return ''
}
// What most likely went wrong, in plain words. Empty when there is nothing special to say.
export function playAdvice(step,state,line,res){
  const home='/home/student',words=line.trim().split(/\s+/),cmd=words[0],args=words.slice(1).filter(w=>w[0]!=='-'),back=' Нажми «Вернуть шаг к началу» и попробуй ещё раз.'
  if(res.ok&&step.read&&res.seen?.some(v=>v.path))
    return playMissing(step,res.state,res.out,res.seen)
  if(res.changed){
    const remaining=playMissing(step,res.state,res.out,res.seen)
    if(!remaining)return 'Часть команды сработала. Результат уже на месте, несмотря на ошибку.'
    if(res.out.includes('cannot overwrite'))return 'Часть команды сработала. Файл и папку нельзя заменить друг другом. Проверь имя из сообщения об ошибке.'
    return 'Часть команды сработала. Посмотри, что уже на месте. '+remaining
  }
  if(cmd==='cp'&&res.ok&&args.slice(0,-1).some(a=>/(?:^|\/)\.\/*$/.test(a))&&playMissing(step,res.state))
    return 'Точка в конце пути означает содержимое папки. Чтобы скопировать и саму папку, укажи её имя без `/.` в конце.'
  if(/,(?:\s|$)/.test(line)&&/^(?:mkdir|touch|mv|cp)$/.test(cmd))return 'Запятые попали в сами имена. Имена разделяют только пробелом.'+(res.state===state?'':back)
  if(cmd==='cd'&&step.at&&state.cwd!==home&&state.cwd!==step.at&&state.files[step.at]===null){
    const here=state.cwd.replace(/^\/home\/student\//,'')
    return 'Сейчас ты в `'+here+'`. Папка `'+step.at.slice(home.length+1)+'` лежит в домашней папке. Начни путь с `~/`.'
  }
  if(!/^(?:mv|cp)$/.test(cmd))return ''
  if(!res.ok&&args[0]&&!args[0].includes('/')&&state.cwd!==home&&!Object.hasOwn(state.files,state.cwd+'/'+args[0])&&Object.hasOwn(state.files,home+'/'+args[0]))
    return 'В текущей папке такого имени нет. Файл лежит дома. Поставь `~/` перед именем `'+args[0]+'`.'
  if(args.length===2){
    const turned=playShell(state,[cmd,...words.slice(1).filter(w=>w[0]==='-'),args[1],args[0]].join(' '))
    if(turned?.ok&&!playMissing(step,turned.state))return playRescue(step,res.state)||'Похоже, перепутан порядок. Сначала пишут, что взять, потом куда положить.'
  }
  // A tree can contain several correctly named files at the wrong depth.
  // Let playMissing describe the missing folder instead of guessing a rename.
  if(step.backup||cmd==='cp'&&step.cmd.startsWith('mv '))return ''
  const split=p=>[p.slice(0,p.lastIndexOf('/')),p.slice(p.lastIndexOf('/')+1)],files=res.state.files
  for(const made of Object.keys(files).filter(p=>!Object.hasOwn(state.files,p)&&files[p]!==null))for(const [path,value] of step.want||[]){
    if(value===false||value===null||typeof files[path]==='string'&&(value===true||files[path]===value))continue
    const [dir,name]=split(made),[needDir,need]=split(path)
    // A requested filename is not a mistaken directory. Let the step explain what is missing.
    if(step.want.some(w=>w[0]===made)||typeof value==='string'&&value!==files[made])continue
    if(dir===needDir&&name!==need)return 'Папка верная, но файл лёг под именем `'+name+'`, а нужен `'+need+'`. Новое имя пишут в конце пути.'
    if(name!==need&&dir===split(needDir)[0]&&!args.some(a=>split('/'+a)[1]===name&&a!==args.at(-1)))return 'Папки `'+name+'` нет, поэтому файл просто получил такое имя.'+
      (cmd==='mv'&&value===files[made]&&files[needDir]===null?' Перенеси его в `'+needDir.split('/').pop()+'/` под именем `'+need+'`.':back)
  }
  return ''
}
// Other people work on the server too: a manager adds a line, a designer sends a picture.
export const playEnter=(state,step)=>{
  if(!step?.set&&!step?.backup&&!state.originals&&!step?.listed&&!state.unlisted)return state
  const next={...state}
  if(step?.listed)next.unlisted=step.listed
  else delete next.unlisted
  if(step?.set)next.files={...state.files,...step.set}
  // Keep the source as it was on entry. Moving an extra file into the backup
  // must not silently shrink the set that needs to exist in both places.
  if(step?.backup)next.originals=Object.fromEntries(Object.entries(next.files).filter(([p])=>p.startsWith(step.backup[0]+'/')))
  else delete next.originals
  return next
}
// The state in front of step n if every step was done by its own command.
export function playState(lesson,n){
  let state=playEnter(lesson.start,lesson.steps[0])
  for(let i=0;i<n;i++)state=playEnter(playShell(state,lesson.steps[i].cmd).state,lesson.steps[i+1])
  return state
}
// The Tab key: finishes a name, or lists the names that fit.
export function playComplete(state,line){
  const word=line.match(/\S*$/)[0],start=line.slice(0,line.length-word.length)
  const cut=word.lastIndexOf('/')+1,folder=word.slice(0,cut),part=word.slice(cut),first=!start.trim()||/&&\s*$/.test(start)
  const names=first?['cat','cd','cp','hostname','ls','mkdir','mv','pwd','touch','whoami']:(playShell(state,'ls -1 '+(folder||'.'))||{ok:false}).ok?playShell(state,'ls -1 '+(folder||'.')).out.split('\n').filter(Boolean):[]
  const fit=names.filter(n=>n.startsWith(part))
  if(!fit.length)return {line,list:[]}
  let same=fit[0]
  while(!fit.every(n=>n.startsWith(same)))same=same.slice(0,-1)
  const folderNow=!first&&fit.length===1&&playShell(state,'cd '+folder+same)?.ok
  return {line:start+folder+same+(fit.length>1?'':folderNow?'/':' '),list:fit.length>1&&same===part?fit:[]}
}
