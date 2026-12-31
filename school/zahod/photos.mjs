import {play,ok,miss,unknown,esc,lessons,pile,photoCounts,month,heap,plural} from './tools.mjs'

// Скрипт на экране и в памятке один и тот же. Тренажёр меняет только свою модель папок.
export const photoScript=`#!/usr/bin/env bash
for f in IMG_*.jpg; do
  [ -f "$f" ] || continue
  [[ $f =~ ^IMG_[0-9]{4}(0[1-9]|1[0-2])[0-9]{2}_.+\\.jpg$ ]] || continue
  year=\${f:4:4}
  month=\${f:8:2}
  dir="$year-$month"
  mkdir -p "$dir" && mv -n "$f" "$dir/"
done`
const schedules=[
  ['0 3 * * *','Каждую ночь в 03:00','Чт, 31 декабря · 03:00','Ноль минут, три часа, в любой день.'],
  ['0 3 * * 0','По воскресеньям в 03:00','Вс, 3 января 2027 · 03:00','Последний ноль задаёт воскресенье.'],
  ['0 * * * *','В начале каждого часа','Ср, 30 декабря · 19:00','Ноль минут каждого часа.']
]
const cron=i=>schedules[i][0]+' cd ~/Фото && bash razbor.sh'
const folder=m=>'2026-'+month(m)
const file=(m,i)=>'IMG_2026'+month(m)+String((i+13)%28+1).padStart(2,'0')+'_'+(1822+i%28+Math.floor(i/28)*100)+'.jpg'
const newPhoto=file(11,photoCounts[11])
const total=photoCounts.reduce((a,b)=>a+b,0)
// Два знака шаблона для этой папки. При несовпадении растягиваем последнюю *.
function matches(pattern,name){
  let i=0,j=0,star=-1,end=0
  while(j<name.length){
    if(pattern[i]==='?'||pattern[i]===name[j]){i++;j++}
    else if(pattern[i]==='*'){star=i++;end=j}
    else if(star<0)return false
    else{i=star+1;j=++end}
  }
  return /^\**$/.test(pattern.slice(i))
}
const scriptCommand=/^(?:bash (?:\.\/)?|\.\/)razbor\.sh$/
const tasks=[
  {title:'Разбери снимки для Амины',text:'В папке «Фото» смешались 312 снимков товаров DAYMAYR. В тренажёре проверь, есть ли в именах дата. Набери команду и нажми Enter.',
    cmd:'ls',show:true,hint:'`ls` выводит имена файлов и папок. Первая буква — маленькая латинская L.',fix:'Переключись на английский. Нужны две буквы, без знака $.'},
  {title:'Приготовь папку для июля',text:'В имени `IMG_20260714_1822.jpg` после года идёт месяц, потом день. Создай папку для июля 2026 года. Год поможет отличить снимки от прошлогодних.',
    cmd:'mkdir 2026-07',show:true,hint:'`mkdir` создаёт папку. Через пробел идёт её имя.',fix:'Между годом и месяцем поставь дефис. Ноль перед семёркой нужен.'},
  {title:'Перенеси только июль',text:'Оболочка подставит вместо `IMG_202607*` все имена с таким началом. Команда `mv` перенесёт их в папку после пробела. Чтобы сначала увидеть выборку, замени `mv` на `ls` и убери имя папки.',
    cmd:'mv IMG_202607* 2026-07',show:true,hint:'Проверь через `ls IMG_202607*`, что под звёздочку не попал другой месяц.',fix:'В имени файла цифры идут подряд, в имени папки есть дефис. Сохрани заглавные IMG.'},
  {title:'Теперь август сам',text:'Снимки июля уже на месте. Амина ждёт августовскую коллекцию. Создай для неё папку по тому же правилу.',
    fresh:true,cmd:'mkdir 2026-08',hint:'Вспомни, как создают папку. Месяц после дефиса состоит из двух цифр.'},
  {title:'Отбери снимки августа',text:'Перенеси все августовские файлы в новую папку. Сверь, сколько осталось вне папок.',
    cmd:'mv IMG_202608* 2026-08',hint:'Для переноса нужна `mv`. Общая часть имени заканчивается на 08, дальше нужна звёздочка.'},
  {title:'Прочитай скрипт до запуска',text:'Осталось десять месяцев. В папке есть файл команд `razbor.sh`. Прочитай его с помощью `cat`. Куда он отправит декабрьский снимок?',
    cmd:'cat razbor.sh',hint:'`cat` печатает содержимое файла. Имя поставь после пробела.'},
  {title:'Разложи остальные снимки',text:'`for` кладёт в `f` одно имя за раз. Возьмём `IMG_20261214_1822.jpg`. Срез `${f:4:4}` пропускает 4 знака и берёт 2026, `${f:8:2}` пропускает 8 и берёт 12. Получится папка `2026-12`. Запусти скрипт.',
    detail:'`continue` пропускает запись, если это не файл или имя не подходит. Например, `IMG_old.jpg` останется на месте.',
    cmd:'bash razbor.sh',show:true,hint:'`mkdir -p` не ругается на готовую папку. `mv -n` оставляет исходник на месте, если в папке уже есть файл с тем же именем.',fix:'Скрипт использует возможности Bash. Пиши `bash`, затем имя файла.'},
  {title:'Когда разбирать новые фото?',text:'Сейчас среда, 30 декабря, 18:20. Сервер магазина работает круглосуточно. Выбери расписание для cron, который запускает команду по часам. Можно ввести номер.',
    prompt:'Расписание',options:schedules.map(([,label],i)=>[String(i+1),(i+1)+'. '+label]),cmd:'1',hint:'Первый вариант сработает уже ближайшей ночью. Спящий компьютер пропустил бы запуск.'},
  {title:'Пришли 14 новых фотографий',text:'Амина добавила декабрьские снимки. Переводим часы сервера к следующему запуску.',delay:1300},
  {title:'Проверь декабрь',text:'У Амины был 21 декабрьский снимок. Посмотри содержимое папки за декабрь 2026 года. Найди новый снимок `'+newPhoto+'`.',
    cmd:'ls 2026-12',hint:'`ls` с именем папки показывает, что в ней находится.'}
]

export function photoTask(saved){
  const s={step:0,made:[],moved:[],schedule:null,...saved}
  if(saved&&s.step>=8&&!schedules[s.schedule])return photoTask()
  const count=m=>photoCounts[m]+(m===11&&s.step>=8?14:0)
  const left=m=>s.moved.includes(m)?0:count(m)
  const pending=()=>photoCounts.reduce((n,_,m)=>n+left(m),0)
  const task=()=>s.step<tasks.length?{...tasks[s.step],step:s.step,key:s.step}:null
  function advance(out,note){s.step++;return ok(out,note)}
  function selection(pattern){
    const files=[]
    for(let m=0;m<photoCounts.length;m++)for(let i=0;i<left(m);i++){
      const name=file(m,i)
      if(matches(pattern,name))files.push({m,name})
    }
    return files
  }
  function list(m){
    const files=[]
    // Показываем реальные имена из оставшихся групп, в том числе после переноса.
    const groups=m===undefined?[6,7,0,9,4,1,2,3,5,8,10,11]:[m]
    const size=m===undefined?pending():s.moved.includes(m)?count(m):0
    for(let i=0;files.length<Math.min(6,size);i++)for(const g of groups)
      if(files.length<6&&i<(m===undefined?left(g):size))files.push(file(g,i))
    if(m===11&&size>photoCounts[11])files[files.length-1]=newPhoto
    if(size>6)files.push('… ещё '+(size-6))
    if(m===undefined)files.push(...s.made.map(folder).sort(),'razbor.sh')
    return files.join('  ')
  }
  function run(line){
    const x=line.replace(/\s+/g,' ')
    if(s.step===7&&!scriptCommand.test(x)){
      const i=schedules.findIndex(([spec],i)=>x===String(i+1)||x===spec)
      if(i<0)return miss('Выбери одно из трёх расписаний или напиши его номер.')
      s.schedule=i
      return advance(cron(i),'Поля cron — минуты, часы, день месяца, месяц, день недели. * означает любое значение. '+schedules[i][3]+' После && Bash запустится только при успешном переходе в папку «Фото».')
    }
    if(x==='pwd')return ok('/home/you/Фото')
    let match=x.match(/^ls(?: -[1al]+)?(?: (?:\.\/)?(2026-(0[1-9]|1[0-2]))\/?| \.\/?)?$/)
    if(match){
      const note=x.includes(' -')?'Тренажёр показывает только выборку имён.':''
      if(!match[1])return s.step===0?advance(list(),note):ok(list(),note)
      const m=+match[2]-1
      if(!s.made.includes(m))return miss('Такой папки ещё нет.')
      if(s.step===9&&m===11)return advance(list(m),'35 снимков. Все 14 новых попали в декабрь.')
      return ok(list(m),note)
    }
    match=x.match(/^ls (?:\.\/)?(IMG_[a-zA-Z0-9_.*?-]+|\*\.jpg)$/)
    if(match){
      const files=selection(match[1]),n=files.length
      if(!n)return miss('В общей папке нет таких снимков. Проверь месяц или посмотри внутри папки.')
      const sample=files.slice(0,6).map(f=>f.name)
      if(n>6)sample.push('… ещё '+(n-6))
      return ok(sample.join('  '),n+' '+plural(n,'снимок','снимка','снимков')+' по шаблону. Переноса не было.')
    }
    if(/^mkdir (?:-p )?\d\d\/?$/.test(x))return miss('Добавь к месяцу год через дефис, чтобы не смешать съёмки разных лет.')
    match=x.match(/^mkdir (-p )?(?:\.\/)?2026-(0[1-9]|1[0-2])\/?$/)
    if(match){
      const m=+match[2]-1
      if(s.made.includes(m))return match[1]?ok():miss('Папка уже есть. Снимки пока остаются там же.','mkdir: File exists')
      if(m!==(s.step===1?6:s.step===3?7:-1))return miss('Проверь, за какой месяц Амина сейчас просит разобрать снимки. Папки не менялись.')
      s.made.push(m)
      return advance('','Появилась папка '+folder(m)+'. В ней пока пусто.')
    }
    if(/^mv \S+ \d\d\/?$/.test(x))return miss('Здесь в имени папки нужен и год. Сверь его с папкой, которую ты создал.')
    match=x.match(/^mv (?:-n )?(?:\.\/)?([a-zA-Z0-9_.*?-]+) (?:\.\/)?2026-(0[1-9]|1[0-2])\/?$/)
    if(match){
      const pattern=match[1],m=+match[2]-1
      if(matches(pattern,'razbor.sh')||s.made.some(k=>matches(pattern,folder(k))))return miss('Под шаблон попали папки или сам скрипт. Уточни имя снимков.')
      const files=selection(pattern),n=files.length,other=files.find(f=>f.m!==m)
      if(other)return miss('Под шаблон попал '+other.name+' из другого месяца. Тренажёр остановил перенос. Обычная mv перенесла бы и его.')
      if(!s.made.includes(m))return miss('Сначала создай папку для этого месяца.')
      if(!left(m))return miss('Эти снимки уже в папке. Проверь следующий месяц.')
      if(m!==(s.step===2?6:s.step===4?7:-1))return miss('Этот месяц сейчас не разбираем.')
      if(n!==left(m))return miss('По шаблону подходит '+n+' из '+left(m)+' снимков. Оставь общей частью год и месяц. Тренажёр сохранил файлы на месте.')
      s.moved.push(m)
      return advance('',folder(m)+' — '+n+' '+plural(n,'снимок','снимка','снимков')+'. Осталось в общей папке '+pending()+'.')
    }
    if(/^cat (?:\.\/)?razbor\.sh$/.test(x))return {...(s.step===5?advance(photoScript):ok(photoScript)),readFromTop:true}
    if(/^sh (?:\.\/)?razbor\.sh$/.test(x))return miss('В sh такой разбор имени может не работать. Этот скрипт написан для Bash.')
    if(scriptCommand.test(x)){
      if(s.step<6)return miss(s.step===5?'Сначала прочитай скрипт. Проверь, что он сделает с файлами.':'Сначала разложи июль и август вручную.')
      if(!pending())return ok('','Новых снимков нет. Папки остались как были.')
      const n=pending()
      s.moved=photoCounts.map((_,i)=>i);s.made=s.moved.slice()
      return advance('','Разложено '+n+' '+plural(n,'снимок','снимка','снимков')+'. В общей папке больше нет отдельных снимков.')
    }
    if(/^rm\b/.test(x))return miss('Для разбора фотографий ничего удалять не нужно. Все снимки на месте.')
    return unknown(x,['ls','mkdir','mv','cat','bash','sh'])
  }
  let table,stamp
  function paint(el){
    const first=!table
    if(first){
      el.innerHTML='<div class="win pile"><div class="bar"><span>~/Фото · 2026</span><b></b></div><div class="bed" aria-hidden="true"></div><p class="caption" role="status"></p></div>'
      table=pile(el.querySelector('.bed'),14,remaining=>{el.querySelector('.bar b').textContent=heap(remaining)})
    }
    if(stamp===s.step)return
    stamp=s.step
    if(s.step>=8&&table.all.length===total)table.add(14,11)
    for(const m of s.made)table.made.add(m)
    const inPlace=p=>s.moved.includes(p.m)&&(s.step!==8||table.all.indexOf(p)<total)
    if(first){table.all.forEach(p=>p.in=inPlace(p));table.still()}
    else table.fly(inPlace,s.step===7?3:12)
    const countIn=m=>table.all.filter(p=>p.in&&p.m===m).length
    el.querySelector('.caption').textContent=s.step>=8?schedules[s.schedule][2]+' · '+(s.step===8?'ожидаем cron':'в декабре '+countIn(11)+' фото'):
      s.step===7?'12 папок · '+total+' снимков':s.made.map(m=>folder(m)+' / '+countIn(m)).join('  ·  ')||'Каждая точка — один снимок товара'
  }
  function finish(){
    return `<div><h2>${total+14} снимков по папкам</h2><p>${schedules[s.schedule][2]} · cron разложил ещё 14 снимков. В декабре теперь 35 фото, включая <code>${newPhoto}</code>.</p><pre>${esc(cron(s.schedule))}</pre><p>Если компьютер спит или выключен, обычный cron пропустит запуск.</p>
      <p class="acts"><a class="go" href="#sait">Сделать афишу</a><a class="quiet" href="${lessons()}">К урокам</a></p></div>
      <div><h3>Скрипт для Bash</h3><p>Формат имени — <code>IMG_20260714_1822.jpg</code>. Сначала проверь на копии папки. Дубликаты останутся на месте.</p>
      <pre>${esc(photoScript)}</pre><button class="quiet" data-copy="${esc(photoScript)}">Скопировать скрипт</button></div>`
  }
  return {state:s,title:'Рутина одной строкой',done:'Декабрь проверен',count:tasks.length,task,run,paint,finish,prompt:()=>'you@home:~/Фото',
    tick:()=>advance(schedules[s.schedule][2]+'  bash razbor.sh','Разобрано ещё 14 снимков.')}
}
export function photos(root){return play(root,'foto',photoTask)}
