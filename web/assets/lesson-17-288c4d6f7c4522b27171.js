export default function chapter05(){
  const show=(name,text,cmd,parts,pass)=>({name,text,cmd,parts,pass,help:'show'})
  const goal=(name,text,cmd,hint,pass,more)=>({name,text,cmd,hint,pass,help:'goal',...(more?{more}:{})})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const saw=key=>(s,p)=>p===key
  const same=(a,b)=>a?.length===b.length&&a.every((v,i)=>v===b[i])
  const saved=(file,rows)=>s=>same(s.files[file],rows)
  const mark=(s,file,rows)=>{
    const data=s.files[file],ok=same(data,rows)
    return [file,!data?'нет файла':!data.length?'0 строк · файл пуст':(ok?'проверено':'проверь содержимое')+' · строк '+data.length,!ok&&(s.next!==false||file.startsWith('project/'))&&(file!=='~/warnings.log'||!!data||clean(s))]
  }
  const missing=file=>({out:file+': No such file or directory',error:'Проверь имя и папку. Для нового отчёта сначала запиши результат в файл.'})
  const literalHome=/^(?:\.\/+)+~\//
  const path=(file,dir)=>{
    if(literalHome.test(file))return file
    const f=file.replace(/^\/home\/student\//,'~/')
    return (f.startsWith(dir+'/')?f.slice(dir.length+1):f).replace(/^(?:\.\/+)+/,'')
  }

  // Кавычки группируют части одного слова. Только операторы вне кавычек
  // отделяются даже без пробела. Подстановки оболочки не выполняются.
  function logWords(c){
    const words=[]
    let word,quote=''
    for(let i=0;i<c.length;i++){
      const ch=c[i]
      if(!quote&&/[\s|<>]/.test(ch)){
        word=undefined
        if(ch==='>'&&c[i+1]==='>'){words.push('>>');i++}
        else if(!/\s/.test(ch))words.push(ch)
        continue
      }
      if(!word){
        word={value:'',home:c.startsWith('~/',i)}
        words.push(word)
      }
      if(ch===quote){quote='';word.quoted=true;continue}
      if(!quote&&word.quoted)word.joined=true
      if(!quote&&(ch==='"'||ch==="'")){
        if(word.value)word.joined=true
        quote=ch
        continue
      }
      if(quote!=="'"){
        // В двойных кавычках \. передаётся grep целиком, а \$ защищает поле awk.
        if(ch==='\\'&&(!quote||/["\\$`]/.test(c[i+1]))){
          if(++i===c.length)return
          word.value+=c[i]
          continue
        }
        if(ch==='$'&&/\d/.test(c[i+1]))word.field=ch+c[i+1]
      }
      word.value+=ch
    }
    if(!quote)return words
  }

  // Только выражения из разбора журналов. Без произвольных повторителей и обратных ссылок.
  function grep(rows,args){
    const pattern=args.at(-1),options=args.slice(0,-1).map(a=>({'--count':'-c','--extended-regexp':'-E','--fixed-strings':'-F','--ignore-case':'-i','--only-matching':'-o'}[a]||a))
    if(!pattern||pattern.startsWith('-')||pattern.length>90||options.some(a=>!/^-[iEFco]+$/.test(a)))return
    const flags=options.join(''),fixed=flags.includes('F'),extended=flags.includes('E')
    if(fixed&&extended)return
    let re=pattern
    if(fixed)re=re.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')
    else{
      if(/\\(?![./[\]])|[*+?]|[\r\n]/.test(re))return
      if(!extended)re=re.replace(/[|(){}]/g,'\\$&')
      else re=re.replaceAll('[0-9]{2}','[0-9][0-9]')
      if(/[{}]/.test(re))return
    }
    let test
    try{test=new RegExp(re,flags.includes('i')?'i':'')}catch{return}
    const selected=rows.filter(v=>test.test(v))
    const more=!selected.length&&!extended&&pattern.includes('|')?
      'Здесь grep ищет сам знак |. Для выбора между вариантами используй `grep -E` и оставь весь шаблон в кавычках.':undefined
    if(flags.includes('c'))return {rows:[String(selected.length)],counted:selected,kind:'count',more}
    if(flags.includes('o')){
      if(!/^[a-zA-Z]+$/.test(pattern))return
      return {rows:rows.flatMap(row=>row.match(new RegExp(re,test.flags+'g'))||[]),kind:'matches'}
    }
    return {rows:selected,kind:'selection',more}
  }
  function field(rows,expr){
    const print=expr.match(/^\s*(?:\/([A-Za-z]+)\/|\$7\s*~\s*\/(\\\.jpeg\$)\/)?\s*\{\s*print\s+\$(1|7|9)\s*\}\s*$/)
    if(print){
      const chosen=rows.filter(row=>!print[1]||row.includes(print[1])).map(row=>row.split(/\s+/)[Number(print[3])-1]||'')
      if(print[2]&&print[3]!=='7')return
      return {rows:print[2]?chosen.filter(v=>v.endsWith('.jpeg')):chosen,kind:'field'}
    }
    const pair=expr.match(/^\s*\$9\s*==\s*(40[34])\s*\|\|\s*\$9\s*==\s*(40[34])\s*$/)
    if(pair)return {rows:rows.filter(v=>[pair[1],pair[2]].includes(v.split(' ')[8])),kind:'selection'}
  }
  // Выборка из одного учебного файла. Сравниваем сами строки вплоть до их порядка и повторов.
  function extract(s,c,dir,sources,targets,observe){
    const words=logWords(c)
    if(!words)return
    const root=words[0]?.value==='sudo'
    if(root)words.shift()
    const spacing=words.some(w=>w.joined)?
      {error:'Без пробела текст рядом с кавычками становится частью того же слова. Отдели команду, ключи, шаблон и имя файла пробелами. Эту команду тренажёр не выполнял.'}:undefined
    if(!['grep','wc','cat','head','tail','awk'].includes(words[0]?.value))return spacing
    const redir=words.indexOf('>')
    if(words.includes('>>'))return {error:'Здесь нужен новый снимок. При дописывании в старый файл в отчёт попадут повторы.'}
    if(redir!==-1&&redir!==words.length-2)return
    const target=redir===-1?null:words.pop()
    if(redir!==-1){
      if(!target.value)return
      words.pop()
    }
    const stages=[[]]
    for(const word of words){
      if(word==='|')stages.push([])
      else stages.at(-1).push(word)
    }
    const first=stages[0]
    if(first.length<2)return spacing
    const source=first.pop(),raw=source.value
    if(!raw)return
    if([source,target].some(w=>w&&(literalHome.test(w.value)||w.value.startsWith('~/')&&!w.home)))
      return {error:'Тильда означает домашнюю папку только в начале пути без кавычек. Убери `./` перед `~/` или напиши полный путь от `/home/student/`.'}
    const file=path(raw,dir),output=target?path(target.value,dir):''
    if(target&&!output)return {error:'После `>` укажи имя файла для отчёта. Сейчас там только папка.'}
    const data=Object.hasOwn(sources,file)?sources[file]:s.files[file]
    if(!Array.isArray(data)&&!targets.includes(file))return spacing
    const secure=dir===logDir&&Object.hasOwn(sources,file)
    const input=first.at(-1)==='<'
    if(input)first.pop()
    if(stages.some(stage=>!stage.length||stage.some(word=>typeof word==='string')))return
    const denied=secure&&(!root||input)
    const failure=denied?{out:(input?'bash':first[0].value)+': '+raw+': Permission denied',
      error:input?'При `<` журнал открывает оболочка student до запуска sudo. Передай имя файла самой программе.':
        'Нет доступа к журналу. Поставь `sudo` перед программой, которая сама откроет файл.'}:!data?missing(raw):null
    // В «< журнал > отчёт» оболочка остановится уже на первом перенаправлении.
    if(input&&failure&&stages.length===1)return failure
    if(output&&dir===logDir&&Object.hasOwn(sources,output))
      return {out:'bash: '+target.value+': Permission denied',error:'Оболочка student открывает файл после `>` до запуска команды, даже с sudo. Запись запрещена, исходный журнал цел. В доступном для записи файле `>` обнуляет содержимое. Сохрани выборку отдельно в `~/`.'}
    if(output&&(output===file||Object.hasOwn(sources,output)))
      return {error:'Тренажёр остановил запись. Знак `>` обнулит файл до чтения. Выбери отдельное имя для результата.'}
    if(output&&!targets.includes(output)){
      if(secure&&!output.startsWith('~/'))return {out:'bash: '+output+': Permission denied',error:'Файл открывает оболочка student. Для записи выбери домашнюю папку через `~/`.'}
      return {error:'Проверь имя и папку отчёта. Тренажёр пишет только в файлы из заявки.'}
    }
    let rows=failure?[]:data,kind='read',counted,bad=false,more,cut=false
    for(const [i,tokens] of stages.entries()){
      const [verb,...args]=tokens.map(w=>w.value)
      const flags=args.join(' ')
      bad=false
      if(verb==='cat'&&!flags&&i===0)continue
      if(verb==='wc'&&['-l','--lines'].includes(flags)){
        counted=rows
        rows=[String(rows.length)+(i===0&&!input?' '+raw:'')]
        kind='count'
      }else if(verb==='grep'||verb==='awk'){
        if(verb==='awk'){
          const expanded=tokens.find(w=>w.field)
          if(expanded)return {error:'Оболочка подставит значение '+expanded.field+' ещё до запуска awk. Заключи выражение в одинарные кавычки или защити знак $ обратной чертой.'}
          if(args.length!==1)return
        }
        const part=verb==='grep'?grep(rows,args):field(rows,args[0])
        if(!part)return spacing
        rows=part.rows
        kind=part.kind
        counted=part.counted
        bad=verb==='grep'&&!(counted||rows).length
        if(part.more)more=part.more
      }else if((verb==='head'||verb==='tail')&&/^(?:-n ?[1-9]\d?|-[1-9]\d?)?$/.test(flags)){
        const n=Number(flags.replace(/\D/g,''))||10
        if(n<rows.length)cut=true
        rows=verb==='head'?rows.slice(0,n):rows.slice(-n)
        kind=verb
      }else if(i>0&&verb==='sort'&&['','-u','--unique'].includes(flags)){
        rows=[...rows].sort()
        if(flags)rows=[...new Set(rows)]
        kind='sorted'
      }else if(i>0&&verb==='uniq'&&!flags){
        rows=rows.filter((row,n)=>n===0||rows[n-1]!==row)
        kind='unique'
      }else return spacing
      if(i===0&&failure)rows=[]
    }
    if(failure){
      if(denied&&!input&&!output&&stages.length===1&&first[0].value==='wc')return {out:failure.out,bad:true,proof:'denied'}
      if(!output)return {out:[failure.out,...rows].join('\n'),error:failure.error+(rows[0]==='0'?' Ноль после отказа не означает, что журнал пуст.':'')}
      return {out:failure.out,patch:{files:{...s.files,[output]:rows}},
        error:'Оболочка уже обнулила `'+output+'`. '+failure.error+' Проверь и восстанови отчёт.'}
    }
    if(output)return {patch:{files:{...s.files,[output]:rows}},bad,more}
    return {out:rows.join('\n'),proof:observe(file,rows,kind,counted,cut),bad,more}
  }

  const logDir='/var/log/nginx'
  const access=[
    '09:01:07 INFO GET / HTTP/1.1 200',
    '09:02:11 ERROR GET /coat/blue.jpeg HTTP/1.1 404',
    '09:02:43 WARNING GET /coat/red.jpeg HTTP/1.1 200 slow response',
    '09:04:12 INFO GET /sizes HTTP/1.1 200',
    '09:05:38 ERROR GET /coat/black.jpeg HTTP/1.1 403',
    '09:06:14 WARNING GET /checkout HTTP/1.1 504 timeout',
    '09:08:27 INFO GET / HTTP/1.1 200'
  ]
  const errors=access.filter(v=>v.includes('ERROR')),warnings=access.filter(v=>v.includes('WARNING'))
  const old=['access.log.1.gz','access.log.2.gz','error.log.1.gz'],bundle='archived_logs.tar.gz'
  const archiveNames=(dir,files)=>[dir,...files.map(name=>dir+name)].join('\n')
  const packed=s=>same(s.archive,old)
  const clean=s=>s.checked&&packed(s)&&s.old===null
  const reportTargets=['~/errors.log','~/warnings.log']
  const bothLogs=s=>same(s.files['~/errors.log'],errors)&&same(s.files['~/warnings.log'],warnings)
  function logFiles(s,line){
    const root=line.startsWith('sudo '),c=line.replace(/^sudo /,'')
    const loose=old.filter(v=>!s.old?.includes(v)&&!(s.checked&&s.old===null))
    const local=f=>{
      const name=path(f,logDir)
      return name==='old_logs/'?'old_logs':name
    }
    const [verb,...args]=c.split(' ')
    const denied={error:'В /var/log/nginx изменения требуют прав администратора. Используй `sudo` только для нужной операции.'}
    if(verb==='ls'){
      const long=args.includes('-l'), where=local(args.filter(a=>a!=='-l').join(' '))
      let names,proof
      if(where==='old_logs'){
        if(!s.old)return missing(where)
        names=s.old
        if(same(names,old))proof='moved'
      }else if(['*.log.*.gz','*.log.?.gz','*.gz'].includes(where)){
        names=where==='*.gz'&&s.archive?[...loose,bundle]:loose
        if(!names.length)return missing(where)
        if(same(names,old))proof='rotated'
      }else if(['','.',logDir].includes(where)){
        names=['access.log',...loose,...(s.old?['old_logs']:[]),...(s.archive?[bundle]:[])].sort()
        proof=long?'details':'names'
      }else return
      const info=n=>{
        if(n==='old_logs')return 'drwxr-xr-x 2 root     root 4096 Jan 15 09:11 '+n
        const size=n==='access.log'?access.join('\n').length+1:n===bundle?896:150+old.indexOf(n)*20
        return (n===bundle?'-rw-r----- 1 root     root ':'-rw-r----- 1 www-data adm  ')+size+' Jan 15 '+(n==='access.log'?'09:08':n===bundle?'09:12':'00:00')+' '+n
      }
      return {out:long?names.map(info).join('\n'):names.join('  '),proof}
    }
    if(['mkdir','mv','tar','rm'].includes(verb)&&!root)return denied
    if(verb==='mkdir'&&local(args.at(-1))==='old_logs'&&(args.length===1||args.length===2&&args[0]==='-p')){
      if(clean(s))return {error:'Архив проверен, временная папка уже убрана. Оставь её вне каталога.'}
      if(s.old&&!args.includes('-p'))return {out:"mkdir: cannot create directory 'old_logs': File exists",error:'Каталог уже есть. Подтверди это через `ls old_logs` и перенеси только недостающие файлы.'}
      return {patch:{old:s.old||[]}}
    }
    if(verb==='mv'&&args.length>=2&&local(args.at(-1))==='old_logs'){
      if(!s.old)return {error:'Подготовь папку old_logs, иначе mv с одним файлом может просто переименовать его.'}
      if(same(s.old,old))return {error:'Все три журнала уже перенесены. Проверь содержимое папки через `ls old_logs`.'}
      const chosen=args.slice(0,-1).map(local).flatMap(n=>['*.log.*.gz','*.log.?.gz','*.gz'].includes(n)?n==='*.gz'&&s.archive?[...loose,bundle]:loose:n)
      if(!chosen.length||chosen.some(n=>!loose.includes(n)))return {error:'В папку можно переместить только оставшиеся нумерованные .gz. Не трогай текущий журнал и готовый архив.'}
      return {patch:{old:[...new Set([...s.old,...chosen])].sort(),checked:false}}
    }
    if(verb==='tar'){
      const [opts,dest,dir]=args
      if(/^-[ctzv]*f.+/.test(opts)||/^\w*f\w*f/.test(opts))return {error:'В этой задаче нужно одно имя архива. Оставь одну f последней среди флагов, затем укажи имя через пробел.'}
      if(dest&&local(dest)===bundle+'/')return {error:'Архив — файл. Убери слеш после его имени. После имени папки old_logs слеш допустим.'}
      if(!dest||local(dest)!==bundle||!/^[-]?[ctzvf]+$/.test(opts)||!opts.endsWith('f'))return
      if(opts.includes('c')&&!opts.includes('t')&&dir&&local(dir)==='old_logs'&&args.length===3){
        if(!opts.includes('z'))return {error:'Расширение .gz само по себе не включает сжатие. Добавь gzip к параметрам создания.'}
        if(!s.old)return missing('old_logs')
        const archive=[...s.old],source=dir.endsWith('/')?dir:dir+'/'
        const archiveDir=source.replace(/^\//,''),lines=[]
        if(archiveDir!==source)lines.push("tar: Removing leading `/' from member names")
        if(opts.includes('v'))lines.push(archiveNames(source,archive))
        return {out:lines.join('\n'),patch:{archive,archiveDir,checked:false}}
      }
      if(opts.includes('t')&&!opts.includes('c')&&!opts.includes('v')&&args.length===2){
        if(!s.archive)return missing(dest)
        return {out:archiveNames(s.archiveDir??'old_logs/',s.archive),patch:{checked:packed(s)},proof:'contents'}
      }
    }
    if(verb==='rm'){
      if(!/^rm (?:-r|-R|--recursive) (?:-- )?(?:\.\/|\/var\/log\/nginx\/)?old_logs\/?$/.test(c))
        return {error:'В этом упражнении можно убрать только временную папку old_logs без масок и принудительного удаления.'}
      if(clean(s))return {error:'Временная папка уже убрана. Проверь через `ls`, что архив и текущий журнал на месте.'}
      if(!s.old)return missing('old_logs')
      if(!s.checked||!packed(s)||!same(s.old,old))return {error:'Тренажёр сохранил оригиналы. Собери все три файла и выведи состав актуального архива перед удалением.'}
      return {patch:{old:null}}
    }
    const result=extract(s,line,logDir,{'access.log':access},reportTargets,(file,rows,kind,counted)=>{
      if(file==='access.log'&&same(counted,access))return 'total'
      if(file==='access.log'&&same(rows,errors))return 'found'
      if(file==='~/errors.log'&&same(rows,errors))return 'readErrors'
      if(file==='~/warnings.log'&&same(counted,warnings))return 'countWarnings'
    })
    if(!result||result.error)return result
    const files=result.patch?.files||s.files
    if(files['~/errors.log']&&!same(files['~/errors.log'],errors))
      result.more='В `~/errors.log` неверные строки. Восстанови выборку ERROR из access.log в этом файле. Предупреждения сохрани отдельно.'
    else if(files['~/warnings.log']&&!same(files['~/warnings.log'],warnings))
      result.more='В `~/warnings.log` нужны все строки WARNING из текущего журнала.'
    return result
  }
  const logs={
    prompt:'student@web-01:'+logDir,complete:['access.log',...old,'old_logs/',bundle,...reportTargets],
    start:{files:{},old:null,archive:null,checked:false},
    panels:s=>[
      ['web-01 · /var/log/nginx',[
        ['Текущий журнал','access.log · www-data:adm'],
        ['Доступ student','вне группы adm'],
        ['Временная папка',s.old?'файлов '+s.old.length:'нет',!!s.old],
        ['Старые журналы',!s.archive?'не упакованы':s.checked?'состав проверен':'архив без проверки',(!!s.old||same(s.files['~/errors.log'],errors))&&!s.checked]
      ]],
      ['Выборки Амины',[
        mark(s,'~/errors.log',errors),mark(s,'~/warnings.log',warnings)
      ]]
    ],
    run:logFiles,
    steps:[
      goal('Не видны фотографии','В зале пальто видно, покупатели DAYMAYR жалуются на пропавшие снимки. Ты в /var/log/nginx. Выведи файлы с правами и владельцами. Найди текущий журнал access.log.',
        'ls -l','Покажи длинный список текущей папки. Посмотри на владельца и группу.',saw('details')),
      show('Попробуй прочитать','На стенде короткая выборка из журнала. Каждая строка — один запрос. Посчитай строки как student, без повышения прав. Сопоставь результат с правами файла и своей группой.',
        'wc -l access.log',[['wc','считает строки, слова и байты'],['-l','оставить только число переводов строки'],['access.log','действующий журнал запросов']],saw('denied')),
      goal('Получить настоящий счёт','Читать журнал могут владелец и группа adm. У student есть право воспользоваться sudo. Повтори подсчёт с правами для чтения, не меняя доступ к журналу.',
        'sudo wc -l access.log','Добавь sudo перед программой, открывающей файл.',saw('total')),
      goal('Время сбоя','В этот учебный access.log добавили метки уровней. В обычном журнале запросов ищут коды HTTP. Выведи строки с `ERROR` и найди в них время и пути снимков.',
        'sudo grep ERROR access.log','После grep укажи метку и файл. Для чтения системного журнала нужны права.',saw('found')),
      show('Отчёт под своим именем','Сохрани найденные строки в домашней папке. Оболочка student откроет выходной файл до запуска grep. Если в ответ ничего не напечатано, проверь сам файл.',
        'sudo grep "ERROR" access.log > ~/errors.log',[['sudo grep','читать закрытый журнал с повышенными правами'],['"ERROR" access.log','оставить строки с меткой, включая время'],['>','заменить содержимое выходного файла'],['~/errors.log','пишет student в своей папке']],saved('~/errors.log',errors)),
      alone('Проверь, что получит Амина','Прочти `~/errors.log` и сверь обе фотографии с исходной выборкой. Права администратора для своей копии не нужны.',
        'cat ~/errors.log','Выведи содержимое сохранённого файла.',saw('readErrors')),
      show('Записи прошлых дней','Ночью система меняет имена старых журналов и сжимает их. Проверь маску для нумерованных файлов gzip. Текущий access.log должен остаться на месте.',
        'ls *.log.*.gz',[['ls','показать совпавшие имена'],['*.log.','любое начало до .log.'],['*.gz','здесь после точки идут номер и расширение gzip']],saw('rotated')),
      goal('Папка для упаковки','Рядом с текущим журналом создай временную папку `old_logs`. Для записи в системном каталоге понадобятся права администратора.',
        'sudo mkdir old_logs','Вспомни создание папки через mkdir. Имя относительное, ты уже в /var/log/nginx.',s=>s.old!==null),
      goal('Отдели старые файлы','Перемести в old_logs только три нумерованных журнала. Воспользуйся проверенной маской или перечисли имена.',
        'sudo mv *.log.*.gz old_logs/','После mv укажи файлы и в конце папку. Для перемещения здесь нужен sudo.',s=>same(s.old,old),'Часть журналов ещё снаружи. Проверь оставшиеся имена, затем перенеси их в ту же папку.'),
      show('Один архив','Упакуй временную папку вместе с содержимым. Журналы уже сжаты. Главная польза архива здесь в том, что все три файла теперь можно хранить вместе.',
        'sudo tar -czf archived_logs.tar.gz old_logs/',[['sudo tar','работа с архивом в системном каталоге'],['-czf','c создать, z сжать gzip, f взять имя архива дальше'],[bundle,'выходной файл'],['old_logs/','источник вместе с вложенными файлами']],packed),
      show('Что внутри','Выведи состав архива без распаковки. Проверь два журнала запросов и один журнал ошибок. При упаковке по полному пути tar убирает начальный слеш, но сохраняет имена папок.',
        'sudo tar -tzf archived_logs.tar.gz',[['-t','показать состав вместо создания'],['z','использовать gzip'],['f','дальше имя архива']],(s,p)=>p==='contents'&&s.checked),
      show('Убери временную папку','Только в этой учебной копии и после проверки всех трёх файлов убери old_logs. В рабочей системе сначала нужна проверенная резервная копия и разрешение на удаление.',
        'sudo rm -r -- old_logs',[['sudo rm','удалить в системной папке'],['-r','вместе с содержимым'],['--','конец параметров'],['old_logs','точное имя проверенной папки без звёздочек']],clean),
      alone('Текущий журнал на месте','Снова выведи содержимое /var/log/nginx. Сверь, что текущий журнал остался рядом с архивом, а временной папки нет.',
        'ls','Покажи список в текущей папке.',(s,p)=>clean(s)&&['names','details'].includes(p)),
      alone('Новая заявка','Амина заметила задержку при заказе. Сохрани строки с меткой `WARNING` из текущего журнала в `~/warnings.log`. Предыдущий отчёт оставь без изменений.',
        'sudo grep WARNING access.log > ~/warnings.log','Прочитай журнал с sudo и направь отобранные строки в новый файл в домашней папке.',bothLogs),
      alone('Сколько предупреждений','Посчитай строки в сохранённом `~/warnings.log`. Нужен объём выборки, а не всего журнала.',
        'wc -l ~/warnings.log','Передай wc путь к своему отчёту и выбери подсчёт строк.',(s,p)=>p==='countWarnings'&&bothLogs(s)&&clean(s))
    ],
    end:['Снимки и время сбоя найдены','В errors.log видны пути и время запросов. Задержки собраны отдельно. В практике повтори выборку на web-01 до ночной смены журналов и сверь имена всех трёх файлов в архиве.']
  }

  // Формат combined. Поля 1, 7 и 9 известны именно для этих записей.
  const log=(hour,entries)=>entries.map(([ip,url,code,agent,size],i)=>
    '192.0.2.'+ip+' - - [15/Jan/2024:'+hour+':0'+i+':12 +0000] "GET '+url+' HTTP/1.1" '+code+' '+(size??(code===200?1403+i:168))+' "-" "'+agent+'"')
  const shop=log('09',[
    [18,'/images/coat-404.jpeg',200,'Mozilla/5.0',502],
    [42,'/images/blue.jpeg',404,'Mozilla/5.0'],
    [42,'/staff/sizes',403,'Mozilla/5.0'],
    [25,'/visits/192.0.2.42',500,'EvilBot/1.0'],
    [13,'/images/coat.png',200,'EvilBot/2.0'],
    [25,'/sizes',200,'EvilBot/1.0'],
    [5,'/account',401,'Mozilla/5.0'],
    [42,'/images/coat.jpeg?size=s',200,'Mozilla/5.0',403],
    [18,'/images/newXjpeg',200,'Mozilla/5.0',168]
  ])
  const second=log('10',[
    [7,'/docs/secret.pdf',403,'SuperCrawlerBot/1.0'],
    [32,'/images/coat.jpeg',200,'Mozilla/5.0'],
    [28,'/docs/secretXpdf',200,'Mozilla/5.0'],
    [22,'/docs/secret.pdf',404,'CrawlerBotPro/2.2'],
    [7,'/images/coat.jpeg',200,'SuperCrawlerBot/1.0'],
    [53,'/docs/secret.pdf',200,'Mozilla/5.0'],
    [18,'/images/vest.jpeg?color=red',200,'Mozilla/5.0'],
    [7,'/images/blue.jpeg',404,'CrawlerBot/1.0'],
    [1,'/images/pocketXjpeg',200,'Mozilla/5.0']
  ])
  const statusOf=row=>Number(row.split(' ')[8])
  const paths=rows=>rows.map(row=>row.split(' ')[6])
  const ips=rows=>rows.map(row=>row.split(' ')[0])
  const bot=shop.filter(row=>row.includes('EvilBot'))
  const visit=ips(bot),urls=paths(shop)
  const reports={
    'project/errors.log':shop.filter(row=>statusOf(row)>=400),
    'project/bot.txt':bot,
    'project/bot_ips.txt':[...new Set(visit)].sort(),
    'secret_access.log':second.filter(row=>row.split(' ')[6]==='/docs/secret.pdf'),
    'crawler_ips.txt':ips(second.filter(row=>row.includes('CrawlerBot'))),
    'jpeg_images.txt':paths(second).filter(url=>url.endsWith('.jpeg'))
  }
  const shopCopy='project/shop.log',shopFile='~/'+shopCopy
  // Для сохранённых разборов исходная выгрузка по-прежнему читается по старому пути.
  const shopSources={[shopCopy]:shop,'project/access.log':shop}
  const codeHint='Даже у ответов с кодом 200 встречается размер 502, 403 или 168 байт. Ищи код 4xx или 5xx сразу после закрывающей кавычки запроса и пробела.'
  function requests(s,line){
    const files=s.next?{...shopSources,'access.log':second}:shopSources
    const targets=Object.keys(reports).filter(file=>s.next||file.startsWith('project/'))
    const result=extract(s,line,'~',files,targets,(file,rows,kind,counted,cut)=>{
      if(Object.hasOwn(shopSources,file)){
        if(same(rows,shop.slice(0,3)))return 'sample'
        if(cut)return 'excerpt'
        if(kind==='selection'&&same(rows,shop.filter(v=>v.includes('404'))))return 'loose'
        if(kind==='selection'&&same(rows,shop.filter(v=>[403,404].includes(statusOf(v)))))return 'pair'
        if(same(rows,reports['project/errors.log']))return 'errors'
        if(same(rows,urls))return 'paths'
        if(same(rows,urls.filter(v=>/\.(jpeg|png)$/.test(v))))return 'pictures'
        if(same(rows,shop.filter(v=>v.startsWith('192.0.2.42 '))))return 'address'
      }
      if(file==='project/bot.txt'&&same(rows,visit))return 'visits'
      if(file==='project/bot_ips.txt'&&same(rows,reports[file]))return 'unique'
      if(file==='access.log'&&same(rows,second.slice(0,4)))return 'newLog'
      if(file==='access.log'&&same(counted,second))return 'sourceCount'
      if(file==='jpeg_images.txt'&&same(rows,reports[file]))return 'picturesSaved'
    })
    if(result&&!result.error){
      const current=result.patch?.files||s.files
      const broken=targets.find(file=>s.files[file]&&!same(current[file],reports[file])&&current[file]===s.files[file])
      if(broken)result.more='Проверь `~/'+broken+'`. Восстанови его из исходной выгрузки, сохрани порядок и повторы из задания.'
      else if(result.proof==='excerpt')result.more='После head или tail виден только отрывок. Примени фильтр ко всему журналу, чтобы не пропустить другие ответы.'
      else if(current['project/errors.log']?.some(row=>statusOf(row)===200))result.more=codeHint
    }
    return result
  }
  const correctReport=file=>saved(file,reports[file])
  const analysis={
    prompt:'student@linux-01:~',complete:[shopFile,...Object.keys(reports).map(n=>'~/'+n),'~/access.log'],
    start:{files:{},next:false},
    panels:s=>[
      ['DAYMAYR · первая выгрузка · shop.log',[
        ['Запросы',String(shop.length)],
        [urls[0],'HTTP '+statusOf(shop[0])],
        ...Object.keys(reports).slice(0,3).map(n=>mark(s,n,reports[n]))
      ]],
      ['Вторая выгрузка · домашняя папка',[
        ['access.log',s.next?'получен · '+second.length+' строк':'ждём от Амины'],
        ...Object.keys(reports).slice(3).map(n=>mark(s,n,reports[n]))
      ]]
    ],
    run:requests,
    steps:[
      show('Один запрос на строку','Амина просит выяснить, почему не открываются фото DAYMAYR. В журнале нет меток ERROR. Прочти первые три строки учебной копии `shop.log`. Слева адрес, в скобках время, в кавычках запрос. Следом код HTTP.',
        'head -n 3 '+shopFile,[['head','прочитать начало'],['-n 3','только три строки'],[shopFile,'своя копия, sudo не нужен']],saw('sample')),
      goal('Два разных 404','Ответ 404 означает, что ресурс не найден. Найди все строки, где встречается `404` в любом месте. Сравни коды сразу после кавычек. Успешный ответ имеет код 200.',
        'grep 404 '+shopFile,'Передай grep три цифры и путь к первой выгрузке.',saw('loose')),
      {...show('Отдели код от имени','В пути первой строки есть `404`, хотя снимок открылся с кодом `200`. Отбери ответы 403 и 404. При 403 сервер отказал в доступе. Ищи код сразу после закрывающей кавычки запроса.',
        "grep '\" 40[34] ' "+shopFile,[['grep','отобрать совпавшие строки'],["' … '",'сохранить пробелы и двойную кавычку в шаблоне'],['" ','конец запроса и пробел перед кодом'],['40[34]','после 40 одна цифра, 3 или 4']],saw('pair')),more:'У успешного ответа 404 может встретиться в имени файла, а 403 — в размере ответа. Сверь код сразу после кавычки запроса.'},
      {...show('Один ли это адрес','У двух отказов совпадает IP. Поищи все запросы с этого адреса. Ограничь поиск началом строки, чтобы не зацепить адрес в самом запросе.',
        "grep '^192\\.0\\.2\\.42 ' "+shopFile,[['^','начало строки'],['\\.','точка в адресе, без обратной черты подошёл бы любой символ'],['42 и пробел','закончить первое поле здесь']],saw('address')),more:'Адрес встречается и в пути запроса другого клиента. Проверь первое поле с начала строки.'},
      {...show('Все неудачные запросы','Добавь другие ответы 4xx и сбои на стороне сервера 5xx. После кода указан размер ответа в байтах. Оба числа могут состоять из трёх цифр.',
        "grep -E '\" (4[0-9][0-9]|5[0-9][0-9]) ' "+shopFile,[['-E','расширенные регулярные выражения'],['" ','конец запроса и пробел'],['[0-9]','одна цифра от 0 до 9'],['(…|…)','выбрать одну из двух групп внутри кавычек']],saw('errors')),more:codeHint},
      goal('Передай время и путь','Сохрани все ответы 4xx и 5xx из `'+shopFile+'` в `~/project/errors.log`. Нужны полные строки в исходном порядке.',
        "grep '\" [45][0-9][0-9] ' "+shopFile+' > ~/project/errors.log','Повтори отбор с перенаправлением. Два варианта первой цифры можно записать как [45].',correctReport('project/errors.log')),
      alone('Кто обходит витрину','Последнее поле — User-Agent, имя, которое сообщает клиент. Собери полные строки с `EvilBot` из первой выгрузки в `~/project/bot.txt`. Версия робота может меняться.',
        'grep EvilBot '+shopFile+' > ~/project/bot.txt','Ищи общую часть имени через grep и сохрани результат отдельно.',correctReport('project/bot.txt')),
      show('Адрес каждого визита','Из сохранённых строк робота достань адрес каждого обращения. Здесь awk делит строку по пробельным символам. Проверь, повторяется ли один адрес.',
        "awk '{print $1}' ~/project/bot.txt",[['awk','обработать каждую входную строку'],["'{print $1}'",'вывести первое поле, одинарные кавычки сохраняют знак $'],['~/project/bot.txt','только визиты робота']],saw('visits')),
      show('Список без повторов','Для этого отчёта Амина просит по одному экземпляру каждого адреса. Одинаковые адреса могут быть разделены другими строками. Сначала поставь их рядом.',
        "awk '{print $1}' ~/project/bot.txt | sort | uniq > ~/project/bot_ips.txt",[["awk '{print $1}'",'получить адреса'],['| sort','упорядочить строки как текст'],['| uniq','убрать соседние дубликаты'],['> ~/project/bot_ips.txt','сохранить отдельный список']],correctReport('project/bot_ips.txt')),
      alone('Сравни с визитами','Прочти `~/project/bot_ips.txt`. Почему адресов в списке меньше, чем запросов в bot.txt?',
        'cat ~/project/bot_ips.txt','Открой файл через cat и сравни с выводом awk.',saw('unique')),
      goal('Где искать путь','В первой выгрузке дата и часовой пояс занимают два поля. Метод GET находится в шестом, путь в седьмом, код в девятом. Выведи только пути всех запросов.',
        "awk '{print $7}' "+shopFile,'Вспомни вывод адресов. Замени номер поля и читай исходный файл.',saw('paths')),
      show('Точное расширение','Оставь пути с окончанием .jpeg или .png. Для grep точка означает любой символ. Кавычки сохраняют обратную черту перед точкой и защищают скобки и `|` от оболочки. Проверь, что newXjpeg исчез.',
        "awk '{print $7}' "+shopFile+" | grep -E '\\.(jpeg|png)$'",[['$7','сначала выделить поле пути'],['| grep -E','фильтровать уже выделенные пути'],['\\.','буквальная точка'],['(jpeg|png)$','одно из расширений в самом конце строки']],saw('pictures')),
      {...alone('Пришла новая выгрузка','Амина прислала `~/access.log`. Кто запрашивал закрытый документ? С каких адресов заходил CrawlerBot? Какие снимки JPEG искали? Прочти первые четыре строки и сравни имена документов.',
        'head -n 4 ~/access.log','Новый файл лежит прямо в домашней папке. У head можно задать число строк.',saw('newLog')),set:{next:true}},
      alone('Доступ к документу','Собери из `~/access.log` все обращения к `/docs/secret.pdf` в `~/secret_access.log`. Нужны полные строки, включая отказы. Похожее имя с другой буквой вместо точки не подходит.',
        "grep '/docs/secret\\.pdf ' ~/access.log > ~/secret_access.log",'Экранируй точку в шаблоне и оставь пробел после имени. Сохрани вывод grep без awk.',correctReport('secret_access.log'),'Сверь точку в имени файла. Без экранирования grep также пропустит secretXpdf.'),
      alone('Каждое обращение робота','Из второго журнала выпиши адреса всех клиентов с `CrawlerBot` внутри User-Agent в `~/crawler_ips.txt`. Нужны и повторные запросы в исходном порядке.',
        "grep CrawlerBot ~/access.log | awk '{print $1}' > ~/crawler_ips.txt",'Отфильтруй строки по части имени, затем возьми первое поле. Пропусти сортировку и удаление повторов.',correctReport('crawler_ips.txt'),'SuperCrawlerBot и CrawlerBotPro тоже подходят. Один адрес может встречаться несколько раз.'),
      alone('Картинки для каталога','Сохрани в `~/jpeg_images.txt` только пути из второго журнала, которые заканчиваются на .jpeg. Оставь исходный порядок и повторы, даже при ошибке HTTP.',
        "awk '{print $7}' ~/access.log | grep '\\.jpeg$' > ~/jpeg_images.txt",'Выдели седьмое поле. Проверь буквальную точку и конец строки через $.',correctReport('jpeg_images.txt'),'В pocketXjpeg нет точки. Сохрани обратную черту перед точкой с помощью одинарных кавычек. Проверь и конец пути.'),
      alone('Перед отправкой','Прочти файл `~/jpeg_images.txt`. Сравни с исходными запросами. Два обращения к одному снимку должны остаться двумя строками.',
        'cat ~/jpeg_images.txt','Проверь сохранённый результат через cat.',(s,p)=>p==='picturesSaved'&&Object.keys(reports).every(n=>correctReport(n)(s))),
      alone('Вся ли выгрузка','Амина выгрузила девять запросов. Пересчитай строки в исходном `~/access.log`, чтобы убедиться, что ни одна запись не потерялась при копировании.',
        'wc -l ~/access.log','Используй счётчик строк, как в прошлом уроке. В домашней папке доступен сам файл.',(s,p)=>p==='sourceCount'&&Object.keys(reports).every(n=>correctReport(n)(s)))
    ],
    end:['В отчёте виден каждый запрос','Отказы отделены от цифр в именах. Для первой выгрузки адреса собраны без дублей. В практике по девяти строкам сохрани все повторы и проверь, где нужны целые записи, а где одно поле.']
  }

  const project='~/filemaster',eventsFile='data/raw/events.log',metricsFile='data/raw/metrics.txt'
  const metrics=[
    [41,58,33],[88,71,34],[100,84,34],[79,90,35],[9,74,35],
    [91,95,36],[32,71,37],[17,61,37],[28,59,38],[15,56,38]
  ].map(([cpu,mem,disk],i)=>'2024-01-15 '+String(9+i).padStart(2,'0')+':00 cpu='+cpu+' mem='+mem+' disk='+disk)
  const events=[
    '[INFO] 09:00 Shop opened',
    '[WARNING] 10:15 Slow response',
    '[ERROR] 10:41 Database timeout',
    '[INFO] 11:00 Collection published',
    '[ERROR] 11:02 Cart unavailable',
    '[INFO] 11:05 Cart recovered',
    '[WARNING] 12:10 Image queue growing',
    '[ERROR] 14:32 Database timeout',
    '[WARNING] 14:40 Worker returned WARNING twice',
    '[INFO] 18:00 Shift closed'
  ]
  const late=['[INFO] 18:10 Import started','[ERROR] 18:11 Import returned ERROR','[WARNING] 18:14 Retrying','[ERROR] 18:16 Upload failed','[INFO] 18:18 Rollback complete']
  const evening='data/raw/evening.log'
  const errorRows=events.filter(row=>row.includes('ERROR')),warningRows=events.filter(row=>row.includes('WARNING'))
  const issues=events.filter(row=>/ERROR|WARNING/.test(row))
  const lateRows=late.filter(row=>row.includes('ERROR'))
  const cpu=line=>line.match(/cpu=(\d+)/)[1]
  const ranked=[...metrics].sort((a,b)=>Number(cpu(b))-Number(cpu(a)))
  const sorted='data/processed/metrics_sorted.txt'
  const err='reports/errors.txt',both='reports/issues.txt',night='reports/evening.txt'
  const copies={'data/archive/events_2024-01-15.log':eventsFile,'data/archive/metrics_2024-01-15.txt':metricsFile}
  const [backupLog,backupStats]=Object.keys(copies)
  const raw={ [eventsFile]:events,[metricsFile]:metrics,'scripts/analyze.sh':[],'scripts/config.env':['LOG_LEVEL=debug','OUTPUT_DIR=./reports'],'reports/daily_report.txt':[] }
  const placeholders=['scripts/morning.sh','reports/morning.txt']
  const morning='scripts/morning.env',settings=['SHIFT=morning','DEST=./reports']
  const emptyFiles=s=>placeholders.every(name=>same(s.files[name],[]))
  const copiesOK=s=>Object.entries(copies).every(([to,from])=>same(s.files[to],raw[from]))
  function sortMetrics(s,c){
    const command=c.replace(/ *([|>]) */g,' $1 ').replace(/-t ?(['"]?)=\1/g,'-t=').replace(/-k 2/g,'-k2')
    const match=command.match(/^sort (.+?) (\S+)(?: (>|[|]) (.+))?$/)
    if(!match)return
    const [,options,input,pipe,dest]=match
    if(path(input,project)!==metricsFile)return
    const flags=options.split(' ')
    if(!flags.includes('-t=')||!flags.some(v=>/^-k2(?:,2)?[nr]*$/.test(v)))
      return {error:'При обычном разделении третье поле начинается с букв cpu=. Используй разделитель «=» и ключ со второго поля.'}
    if(flags.filter(v=>v.startsWith('-k')).length!==1||flags.some(v=>!/^-(?:t=|k2(?:,2)?[nr]*|[nr]{1,2})$/.test(v)))return
    const keyFlags=flags.find(v=>v.startsWith('-k')).match(/[nr]*$/)[0]
    const order=keyFlags||options,numeric=order.includes('n'),desc=order.includes('r')
    const rows=[...metrics].sort((a,b)=>(desc?-1:1)*(numeric?Number(cpu(a))-Number(cpu(b)):cpu(a).localeCompare(cpu(b),'en')))
    if(!pipe)return {out:rows.join('\n')}
    if(pipe==='|'&&/^head (?:-n ?3|-3)$/.test(dest))
      return {out:rows.slice(0,3).join('\n'),proof:desc&&!numeric?'textOrder':''}
    if(pipe==='>'){
      if(path(dest,project)!==sorted)return {error:'Оставь исходные замеры в raw. Отдельный файл результата должен быть в data/processed.'}
      if(!s.folders.includes('processed'))return missing('data/processed')
      return {patch:{files:{...s.files,[sorted]:rows}}}
    }
  }
  function shift(s,c){
    const files=s.late?{...raw,[evening]:late}:raw
    const [verb,...args]=c.split(' ')
    if(s.morning&&verb==='touch'){
      const names=args.map(n=>path(n,project))
      if(!names.length||names.some(n=>!placeholders.includes(n)))return {error:'Нужны только две пустые заготовки утренней смены. Исходные данные оставь без изменений.'}
      const files={...s.files}
      for(const name of names)files[name]??=[]
      const left=placeholders.find(name=>!files[name])
      return {patch:{files},more:left?'Осталось создать `'+left+'`.':undefined}
    }
    if(s.morning&&['printf','echo'].includes(verb)){
      const write=c.match(/^(printf (?:'%s\\n'|"%s\\n")|echo) (.+?) *(>>?) *(\S+)$/)
      if(!write)return {error:'Чтобы записать каждое значение на своей строке, используй формат `%s\\n` в одинарных кавычках.'}
      if(path(write[4],project)!==morning)return {error:'Сохрани настройки утренней смены в отдельном файле scripts/morning.env.'}
      const values=write[2].split(' ').map(value=>value.replace(/^(['"])(.+)\1$/,'$2'))
      if(values.some(value=>!/^([A-Z_]+)=[\w./]+$/.test(value)))return {error:'У каждой настройки имя и значение соединены знаком равенства без пробелов.'}
      const rows=write[3]==='>>'?[...s.files[morning]||[]]:[]
      rows.push(...(verb==='echo'?[values.join(' ')]:values))
      if(rows.length>4)return {error:'Удали повторы, записав обе настройки заново с одним знаком `>`.'}
      return {patch:{files:{...s.files,[morning]:rows}},more:rows.length===1&&rows[0]===settings[0]?'Первая строка на месте. Допиши вторую через `>>`.':'Сверь имена и порядок двух строк. Запиши их заново через `>`.'}
    }
    if(/^find \. (?:-type f -empty|-empty -type f)$/.test(c))
      return {out:Object.entries({...files,...s.files}).filter(([,rows])=>!rows.length).map(([name])=>'./'+name).join('\n'),proof:'empty'}
    if(verb==='mkdir'){
      const dirs=args.filter(v=>v!=='-p'&&v!=='--parents').map(v=>path(v,project).replace(/\/$/,'')).flatMap(v=>
        /^data\/\{(?:processed,archive|archive,processed)\}$/.test(v)?['data/processed','data/archive']:[v])
      if(!dirs.length||dirs.some(v=>!['data/processed','data/archive'].includes(v)))return
      const folders=new Set(s.folders),parents=args.includes('-p')||args.includes('--parents'),errors=[]
      for(const path of dirs){
        const name=path.slice(5)
        if(!parents&&folders.has(name))errors.push("mkdir: cannot create directory '"+path+"': File exists")
        folders.add(name)
      }
      const patch={folders:[...folders]}
      return errors.length?{patch,bad:true,out:errors.join('\n'),more:'Папка уже есть. Укажи только недостающую или добавь `-p`, чтобы повтор пропускал готовые папки.'}:{patch}
    }
    if(verb==='sort')return sortMetrics(s,c)
    if(verb==='wc'&&['-l','--lines'].includes(args[0])&&args.length===3&&args[1]!=='<'){
      const names=args.slice(1).map(n=>path(n,project))
      if(!names.includes(err)||!names.includes(both))return
      if(names.some(v=>!s.files[v]))return missing(names.find(v=>!s.files[v]))
      const total=names.reduce((n,f)=>n+s.files[f].length,0)
      return {out:[...names.map((f,i)=>' '+s.files[f].length+' '+args[i+1]),' '+total+' total'].join('\n'),proof:'sizes'}
    }
    if(verb==='cp'||verb==='cmp'||verb==='diff'){
      const paths=args.filter(a=>verb!=='cp'||!['-p','-a'].includes(a)).map(n=>path(n,project))
      if(paths.length!==2)return
      if(!s.folders.includes('archive'))return missing('data/archive')
      if(verb!=='cp'&&Object.hasOwn(copies,paths[0]))paths.reverse()
      const [from,to]=paths
      if(![eventsFile,metricsFile].includes(from)||!Object.hasOwn(copies,to))return {error:'Для архива нужны исходники из data/raw. Добавь к имени копии дату перед расширением.'}
      const pair=copies[to]===from
      if(verb==='cp')return {patch:{files:{...s.files,[to]:raw[from]}},more:pair?undefined:'Содержимое записано под чужим именем. Сохрани в имени копии исходное расширение и дату.'}
      if(!s.files[to])return missing(to)
      if(!same(s.files[to],raw[from]))return {out:verb==='cmp'?from+' '+to+' differ: byte 1, line 1':undefined,error:'Содержимое различается. Сделай копию нужного исходника заново.'}
      if(!pair)return {more:'Байты совпадают, но перепутаны имена. Скопируй каждый исходник под своим именем с датой и повтори сравнение.'}
      const broken=Object.keys(copies).find(name=>!same(s.files[name],raw[copies[name]]))
      return {proof:'equal:'+from,more:broken?'Эта пара совпала. Восстанови копию `'+broken+'` из соответствующего файла в data/raw.':undefined}
    }
    const result=extract(s,c,project,files,[err,both,'errors.txt',...(s.late?[night]:[])],(file,rows,kind,counted)=>{
      if(file===metricsFile&&same(rows,metrics.slice(0,3)))return 'head'
      if([err,'errors.txt'].includes(file)&&same(s.files[file],errorRows)&&same(counted,errorRows))return 'errors'
      if(file===eventsFile){
        if(same(rows,events.slice(-4)))return 'tail'
        if(same(counted,errorRows))return 'errors'
        if(same(counted,warningRows))return 'warnings'
      }
      if(file===sorted&&same(rows,ranked.slice(0,3)))return 'peak'
      if(file===evening&&same(counted,lateRows))return 'lateCount'
      if(file===night&&same(rows,lateRows))return 'readLate'
      if(file===morning&&same(rows,settings))return 'readSettings'
    })
    if(result?.proof==='readSettings'&&!same(s.files[night],lateRows))
      result.more='Восстанови `'+night+'`. Сохрани полные строки с ERROR из `'+evening+'` без подсчёта и снова прочти `'+morning+'`.'
    return result
  }
  const dayReady=s=>same(s.files[err],errorRows)&&same(s.files[both],issues)&&same(s.files[sorted],ranked)&&copiesOK(s)
  const filemaster={
    prompt:'student@linux-01:~/filemaster',
    complete:[eventsFile,metricsFile,evening,err,both,night,sorted,backupLog,backupStats,'data/processed/','data/archive/','reports/',...placeholders,morning],
    start:{files:{},folders:[],late:false,morning:false},
    panels:s=>[
      ['FileMaster · 15 января',[
        ['Исходники',s.late?'замеры и два журнала':'замеры и журнал событий'],
        ['Папки для обработки и копий',s.folders.length+' из 2',s.folders.length<2],
        ['Сортировка CPU',!s.files[sorted]?'нет результата':same(s.files[sorted],ranked)?'по убыванию':'проверь порядок',s.files[sorted]?!same(s.files[sorted],ranked):same(s.files[both],issues)],
        ['Копии за день',Object.entries(copies).filter(([to,from])=>same(s.files[to],raw[from])).length+' из 2',s.files[backupLog]||s.files[backupStats]?!copiesOK(s):same(s.files[sorted],ranked)]
      ]],
      ['Что отправить Амине',[
        mark(s,err,errorRows),mark(s,both,issues),...(s.late?[mark(s,night,lateRows)]:[]),
        ...(s.morning?[['Заготовки на утро',placeholders.filter(name=>s.files[name]).length+' из 2',!emptyFiles(s)],mark(s,morning,settings)]:[])
      ]]
    ],
    run:shift,
    steps:[
      show('Файлы смены','Амина разбирает, почему DAYMAYR тормозил 15 января. В ~/filemaster уже лежат замеры, события, настройки и заготовки. Найди пустые файлы, чтобы не принять их за готовые отчёты.',
        'find . -type f -empty',[['find .','обойти текущую папку и всё внутри'],['-type f','обычные файлы'],['-empty','только пустые']],saw('empty')),
      show('Сохрани исходники','Оригиналы уже в data/raw. Рядом подготовь processed для обработки и archive для копий с датой. Готовые отчёты пойдут в существующую папку reports.',
        'mkdir -p data/{processed,archive}',[['mkdir -p','создать недостающие каталоги'],['data/','общая часть двух путей'],['{processed,archive}','Bash развернёт список без пробелов в два имени']],s=>s.folders.length===2),
      goal('Как записаны замеры','Посмотри первые три строки `data/raw/metrics.txt`. После даты и времени идут проценты нагрузки на процессор, памяти и занятого диска.',
        'head -n 3 '+metricsFile,'Вспомни чтение начала журнала с заданным числом строк.',saw('head')),
      show('Что повторяется','Посмотри последние четыре записи журнала за день. Где стоит метка уровня события? Обрати внимание на строку, в которой слово WARNING повторяется.',
        'tail -n 4 '+eventsFile,[['tail','прочитать конец файла'],['-n 4','последние четыре строки'],[eventsFile,'журнал событий в папке исходников']],saw('tail')),
      alone('Первый отчёт','Собери строки с `ERROR` из `data/raw/events.log` в `reports/errors.txt`. Оставь время и описание каждого события.',
        'grep ERROR '+eventsFile+' > '+err,'Отбери через grep полные строки и запиши их вывод в папку reports.',saved(err,errorRows),'В проекте файл нужен в папке reports. Проверь путь и метку ошибки.'),
      show('События, а не слова','Амине нужно число строк с ошибками в исходном журнале. У grep есть режим подсчёта. Если в одной записи метка встретится дважды, запись даст единицу.',
        'grep -c ERROR '+eventsFile,[['grep -c','посчитать совпавшие строки вместо их вывода'],['ERROR','метка ошибки'],[eventsFile,'тот же журнал смены']],saw('errors')),
      alone('Отдельно предупреждения','Сколько строк с `WARNING` в дневном журнале? Посчитай их по исходнику. Два упоминания в одной строке относятся к одному событию.',
        'grep -c WARNING '+eventsFile,'Оставь режим подсчёта совпавших строк. Можно передать результат поиска в wc.',saw('warnings'),'Считай строки журнала с предупреждениями. Отдельные вхождения слова дают другое число.'),
      alone('Второй отчёт','Положи ошибки и предупреждения из `data/raw/events.log` вместе в `reports/issues.txt`. Сохрани исходную последовательность событий.',
        "grep -E 'ERROR|WARNING' "+eventsFile+' > '+both,'Используй расширенный шаблон с двумя вариантами через | внутри кавычек.',saved(both,issues),'Поиск в два прохода может нарушить хронологию. Отбери оба уровня за один проход.'),
      goal('Сверь размеры','За один вызов посчитай строки в `reports/errors.txt` и `reports/issues.txt`. Почему итог total не равен числу разных событий?',
        'wc -l '+err+' '+both,'Передай wc с флагом подсчёта строк сразу два имени через пробел.',(s,p)=>p==='sizes'&&same(s.files[err],errorRows)&&same(s.files[both],issues)),
      show('Как сортирует текст','Обе выборки содержат ошибки. Теперь проверь замеры. Раздели строки по знаку равенства и отсортируй поле CPU как текст. Сравни начало списка с уже виденными замерами.',
        'sort -t= -k2,2r '+metricsFile+' | head -n 3',[['sort','упорядочить строки'],['-t=','разделить поля по знаку равенства'],['-k2,2r','второе поле в обратном порядке, пока как текст'],['| head -n 3','показать только начало результата']],saw('textOrder')),
      {...show('По величине нагрузки','В обратном текстовом порядке 9 опережает 100. Сравни числа в начале второго поля, сохрани все замеры от большей загрузки к меньшей. Исходник останется в raw.',
        'sort -t= -k2,2nr '+metricsFile+' > '+sorted,[['-t=','после первого = начинается число CPU'],['-k2,2nr','второе поле, n по числу, r по убыванию'],['>','сохранить результат отдельно'],[sorted,'все десять замеров']],saved(sorted,ranked)),
        more:'Сравни 9 и 100. У числа 100 первая цифра меньше, а нагрузка выше. Добавь к ключу `n` для сравнения чисел и `r` для убывания. Сохрани все десять строк.'},
      alone('Время пика','Посмотри первые три строки `data/processed/metrics_sorted.txt`. Найди время наибольшей загрузки. Совпадение по времени с ошибкой само по себе ещё не доказывает её причину.',
        'head -n 3 '+sorted,'Проверь начало результата, не исходника.',(s,p)=>p==='peak'&&same(s.files[sorted],ranked)),
      goal('Оригинал журнала','Скопируй `data/raw/events.log` в data/archive. Перед расширением добавь к имени подчёркивание и дату смены 2024-01-15.',
        'cp '+eventsFile+' '+backupLog,'Порядок у cp такой же, как при копировании конфигов. Сначала оригинал, затем полный путь к копии.',saved(backupLog,events)),
      alone('Оригинал замеров','Таким же способом оставь в архиве датированную копию `data/raw/metrics.txt`. Нужен изначальный порядок замеров.',
        'cp '+metricsFile+' '+backupStats,'Возьми metrics.txt из raw. Вставь _2024-01-15 перед расширением .txt.',saved(backupStats,metrics)),
      show('Сверь копию по байтам','Имя с датой не гарантирует, что скопирован нужный файл. Сравни исходный журнал с его копией. При совпадении cmp ничего не печатает и завершает работу успешно.',
        'cmp '+eventsFile+' '+backupLog,[['cmp','сравнить два файла побайтно'],[eventsFile,'оригинал'],[backupLog,'архивный экземпляр']],saw('equal:'+eventsFile)),
      alone('Вторая сверка','Проверь тем же способом копию исходных замеров. После совпадения обоих файлов можно разбирать следующую смену.',
        'cmp '+metricsFile+' '+backupStats,'Сравни метрики из raw и archive через cmp.',(s,p)=>p==='equal:'+metricsFile&&dayReady(s)),
      {...alone('После закрытия','Поступил отдельный журнал `data/raw/evening.log`. Узнай число строк с меткой `ERROR` за вечер. Повторное упоминание в одном сообщении не меняет счёт.',
        'grep -c ERROR '+evening,'Используй режим grep для подсчёта строк с меткой в новом файле.',saw('lateCount')),set:{late:true}},
      alone('Вечерние ошибки','Сохрани только строки вечернего журнала с `ERROR` в `reports/evening.txt`. Дневные отчёты не трогай.',
        'grep ERROR '+evening+' > '+night,'Здесь нужно содержимое строк, поэтому отключи подсчёт. Направь вывод в новый файл.',saved(night,lateRows)),
      alone('Что случилось вечером','Прочти `reports/evening.txt`. Сверь число записей с подсчётом и посмотри, когда произошли ошибки.',
        'cat '+night,'Открой весь короткий отчёт через cat.',(s,p)=>p==='readLate'&&same(s.files[night],lateRows)&&dayReady(s)),
      {...alone('Утренняя смена','Амина просит заготовки на завтра. Создай пустые `scripts/morning.sh` и `reports/morning.txt`. Заготовка отмечает место для будущего файла, готовых данных в ней ещё нет.',
        'touch '+placeholders.join(' '),'Для создания пустых файлов передай touch оба пути через пробел.',emptyFiles),set:{morning:true}},
      show('Две строки настроек','Для утреннего сбора запиши в `scripts/morning.env` смену и папку отчётов. Каждая настройка займёт свою строку. Таким же способом можно перенести несколько готовых записей журнала.',
        "printf '%s\\n' SHIFT=morning DEST=./reports > "+morning,[['printf','повторить формат для каждого аргумента'],["'%s\\n'",'подставить строку и добавить перевод строки'],['SHIFT и DEST','две настройки, аргументы с пробелами заключают в кавычки'],['>','записать результат в отдельный файл']],saved(morning,settings)),
      alone('Проверь заготовку','Прочти `scripts/morning.env` целиком. Убедись, что вторая настройка начинается с новой строки и указывает на папку отчётов.',
        'cat '+morning,'Покажи содержимое файла с настройками утренней смены.',(s,p)=>p==='readSettings'&&same(s.files[morning],settings)&&emptyFiles(s)&&same(s.files[night],lateRows)&&dayReady(s))
    ],
    end:['Сводка и исходники разделены','Пик CPU виден в 11:00. Дневные и вечерние события сохранены отдельно. На утро есть две пустые заготовки и файл настроек. При переносе записей в файлы сверяй и число строк, и их порядок.']
  }
  return {17:logs,24:analysis,42:filemaster}
}