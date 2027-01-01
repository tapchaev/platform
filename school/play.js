// Across the course: one task on the left, what the command changes and the terminal on the right.
function PlayFace({mood,word}){
  const ref=P.useRef(null)
  P.useLayoutEffect(()=>{if(!ref.current.firstChild)ref.current.innerHTML=window.cyberObarg.draw({crop:'head',mood:'wait'})},[])
  P.useEffect(()=>{window.cyberObarg.say(ref.current.firstChild,mood,word)},[mood,word])
  return P.createElement('div',{className:'sc-face',ref,'aria-hidden':true})
}
function PlayScreen({id,title,step,count,name,hint,stage='lesson',busy=false,mood='wait',word='',view,terminal,past=[],children}){
  const h=P.createElement
  const guide=P.useRef(null)
  P.useLayoutEffect(()=>{
    const heading=guide.current,screen=heading.closest('.sc-play')
    const entry=screen.querySelector('.sc-desk :is(input,textarea)')
    if(!entry||!screen.clientHeight||screen.previousElementSibling?.classList.contains('sp-far'))return
    const action=entry.closest('.sc-config')?.querySelector('button')||entry
    if(heading.getBoundingClientRect().top<0||action.getBoundingClientRect().bottom>innerHeight-8)
      heading.scrollIntoView({block:'start'})
  },[step,name,hint,busy])
  return h('section',{className:'sc','data-lesson':id},
    h('nav',{className:'sc-nav'},h(courseNavigation.Back),h('span',null,schoolPath.place(id),id<3?' · Тренажёр':''),h(courseLab.Launch,{id,stage})),
    stage==='lesson'&&step===0&&h(studioUI.Far,{id}),
    h('div',{className:'sc-play sc-lesson'},
      h('div',{className:'sc-guide'},
        h('div',{className:'sc-head'},h(PlayFace,{mood,word}),
        h('h1',null,title),
        h('div',{className:'sc-road',role:'img','aria-label':'Шаг '+Math.min(step+1,count)+' из '+count},Array.from({length:count},(_,i)=>h('i',{key:i,'data-is':i<step?'done':i===step?'now':''})))),
        h('div',{className:'sc-instruction','aria-live':'polite'},h('h2',{ref:guide},name),children),
        past.length>0&&h('details',{className:'sc-past'},h('summary',null,'Прошлые шаги'),
          h('ol',null,past.map(([what,text],i)=>h('li',{key:i},h('b',null,what),' ',BE(viewSettings.address(text))))))),
      h('div',{className:'sc-desk'},view,terminal)))
}
// The command stands apart from the words, so it is never searched for.
// Keep a short option like -m intact at a narrow line break. Spans
// contain the original characters, so copying still yields valid shell input.
function PlayCommand({children,input}){
  const h=P.createElement
  const code=h('code',null,typeof children!=='string'?children:children.split(/(\s+)/).map((token,i)=>
    /^--?\w[\w-]{0,20}$/.test(token)?h('span',{key:i,className:'sc-option'},token):token))
  // A tap on an example only moves the cursor. The learner still types.
  return input?h('label',{className:'sc-cmd',htmlFor:input},code):h('p',{className:'sc-cmd'},code)
}
function playExamples(step){
  if(step.oneAtATime)return [step.cmd.split(' && ')[0]]
  const joint=!step.form&&step.cmd.includes(' && ')&&(step.text.includes('&&')||step.parts?.some(([op])=>op.includes('&&')))
  return joint?[step.cmd]:step.cmd.split(step.form?'|':' && ')
}
function PlayExample({step,input}){
  const h=P.createElement,parts=step.parts,examples=playExamples(step)
  return h(P.Fragment,null,
        step.form?h('dl',{className:'sc-sample','aria-label':'Пример заполнения'},examples.map((value,i)=>
          h('div',{key:i},h('dt',null,step.form[i][1].split(' · ')[0]),h('dd',null,h('code',null,value))))):
          examples.map((cmd,i)=>h(PlayCommand,{key:i,input},cmd)),
        parts&&h('dl',{className:'sc-parts'},parts.map(([what,why])=>h('div',{key:what},h('dt',null,h('code',null,what)),h('dd',null,why)))))
}
// One roll of text, as in a real terminal: the line to type in comes right after the last answer.
function PlayTerminal({id,field,prompt,editor,log,error,bad=true,busy,run,complete,onEdit,answering=false}){
  const [empty,markEmpty]=P.useState(false)
  const h=P.createElement,out=P.useRef(null),own=P.useRef(null),input=field||own,back=P.useRef(0),draft=P.useRef(''),[names,list]=P.useState([])
  P.useLayoutEffect(()=>{
    const box=out.current
    box.scrollTop=box.scrollHeight
    const reply=box.querySelector('.sc-line:last-child pre')
    if(!reply||error||empty||names.length||id!=='sc-in')return
    // Keep headers of long tables readable. The prompt stays within reach
    // while the learner scrolls through the rest of the response.
    const hidden=box.getBoundingClientRect().top-reply.getBoundingClientRect().top
    if(hidden>0)box.scrollTop-=hidden+8
  },[log,error,empty,prompt,names])
  // Feedback and the on-screen keyboard can both hide the focused prompt.
  // Wait for layout and move only by the missing height. Ordinary scrolling
  // stays under the learner's control.
  P.useLayoutEffect(()=>{
    const view=window.visualViewport
    let frame
    const reveal=()=>{
      frame=undefined
      const el=input.current
      if(!el||document.activeElement!==el)return
      const bottom=view?view.offsetTop+view.height:innerHeight
      const overflow=el.getBoundingClientRect().bottom+12-bottom
      if(overflow>0)window.scrollBy({top:overflow,behavior:'instant'})
    }
    const schedule=()=>{if(frame===undefined)frame=requestAnimationFrame(reveal)}
    if(error||empty)schedule()
    const viewport=view||window
    viewport.addEventListener('resize',schedule)
    return ()=>{
      viewport.removeEventListener('resize',schedule)
      if(frame!==undefined)cancelAnimationFrame(frame)
    }
  },[log,error,empty])
  P.useLayoutEffect(()=>{if(matchMedia('(hover:hover)').matches)input.current?.focus({preventScroll:true})},[busy])
  const wrap=id==='sc-in'||id==='sc-check'
  function fit(){
    const el=input.current
    if(!wrap||!el)return
    const box=out.current,follow=box.scrollTop+box.clientHeight>=box.scrollHeight-2
    el.style.height='auto'
    el.style.height=Math.max(30,el.scrollHeight)+'px'
    if(follow)box.scrollTop=box.scrollHeight
  }
  P.useLayoutEffect(()=>{
    if(!wrap||busy)return
    fit()
    window.addEventListener('resize',fit)
    return ()=>window.removeEventListener('resize',fit)
  },[busy,wrap,prompt])
  const editors={'Маршрут АТС':'введи назначение звонка','Перенос':'раздел и решение','Письмо':'ящик и папка'}
  const typed=log.filter(l=>l.cmd&&(editor?l.at===editor+' › ':!l.ask))
  const key=e=>{
    if(e.nativeEvent?.isComposing)return
    if(empty&&['ArrowUp','ArrowDown','Tab'].includes(e.key))markEmpty(false)
    if((e.key==='PageUp'||e.key==='PageDown')&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      const box=out.current,was=box.scrollTop
      // Page through output without losing the command being typed. A long
      // editor keeps its own page keys, and the page can scroll at both ends.
      if(input.current.scrollHeight<=input.current.clientHeight+1){
        const by=Math.max(24,box.clientHeight-input.current.form.offsetHeight-24)
        box.scrollTop+=e.key==='PageUp'?-by:by
        if(box.scrollTop!==was)e.preventDefault()
      }
      return
    }
    if(wrap&&e.key==='Enter'){
      e.preventDefault()
      input.current.form.requestSubmit()
      return
    }
    if(e.key==='Tab'&&complete&&!e.shiftKey&&input.current.value.trim()){
      const res=complete(input.current.value)
      if(!res||res.line===input.current.value&&(!res.list.length||names.length))return
      e.preventDefault()
      input.current.value=res.line;fit();list(res.list)
      return
    }
    const by=e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0
    if(!by)return
    e.preventDefault()
    if(!back.current)draft.current=input.current.value
    list([])
    back.current=Math.min(typed.length,Math.max(0,back.current+by))
    input.current.value=back.current?typed.at(-back.current).cmd:draft.current
    fit()
  }
  return h('div',{className:'sc-term',ref:out,onClick:()=>{if(!String(getSelection()))input.current?.focus({preventScroll:true})}},
    h('div',{role:'log','aria-label':'Терминал'},
      log.map((l,i)=>h('div',{key:i,className:'sc-line'},h('span',{className:'sc-ps'},l.at+(l.ask?'':l.at==='$'?' ':'$ ')),h('b',null,l.cmd),l.out&&h('pre',{'data-bad':!!l.bad},l.out)))),
    names.length>0&&h('pre',null,names.join('  ')),
    h('p',{role:'status','data-bad':!empty&&bad},empty?
      'Строка пустая. Введи '+(editor?'значение':'команду')+' и нажми Enter.':error&&BE(error)),
    !busy&&h('form',{onInput:()=>{if(empty)markEmpty(false)},onSubmit:e=>{
      e.preventDefault()
      back.current=0;list([])
      const raw=input.current.value
      input.current.value='';fit()
      // An empty response to an interactive prompt still belongs to that prompt.
      if(!answering&&id!=='fl-in'&&!raw.trim())return markEmpty(true)
      markEmpty(false)
      run(raw)
    }},
      h('label',{htmlFor:id},editor?editor+' ›':/[$?#] ?$/.test(prompt)?prompt:prompt+'$'),
      h(wrap?'textarea':'input',{id,rows:wrap?1:undefined,ref:input,placeholder:log.length?'':editors[editor]||(editor?'введи строку расписания':'Команда + Enter'),maxLength:1024,autoComplete:'off',autoCapitalize:'off',autoCorrect:'off',spellCheck:false,enterKeyHint:'go','aria-description':'Нажми Enter, чтобы отправить строку.','aria-label':answering?'Ответ на вопрос о замене файла, y или n':editors[editor]?editor:editor?'Строка '+editor:'Команда Linux',onKeyDown:key,onInput:()=>{fit();if(names.length)list([]);onEdit?.()}}),
      // Screen readers and voice control can submit without synthesizing Enter.
      h('button',{type:'submit',className:'ed-sr',tabIndex:-1},'Отправить строку')))
}
function PlayWindow({place,note,ok,bad,children}){
  const h=P.createElement,page=P.useRef(null),label=P.useId()
  P.useLayoutEffect(()=>{
    const box=page.current
    const update=()=>{
      if(box.scrollHeight>box.clientHeight+1||box.scrollWidth>box.clientWidth+1)box.tabIndex=0
      else box.removeAttribute('tabindex')
    }
    const observer=new ResizeObserver(update)
    observer.observe(box)
    update()
    return ()=>observer.disconnect()
  },[children])
  return h('div',{className:'sc-win','data-is':bad?'bad':ok?'ok':''},
    h('div',{className:'sc-bar'},h('i'),h('span',{id:label},place),h('b',null,note)),h('div',{className:'sc-page',ref:page,role:'group','aria-labelledby':label},children))
}
// Folders as the learner would see them in a window. New ones light up, the current one is marked.
function PlayFolders({files,old=files,cwd}){
  const h=P.createElement,root='/home/student',up=p=>p.slice(0,p.lastIndexOf('/'))
  const list=at=>Object.keys(files).filter(p=>p!==at&&up(p)===at).sort((a,b)=>(files[a]!==null)-(files[b]!==null)||(a<b?-1:1))
  // A long tree scrolls inside its window to the place that has just changed.
  const box=P.useRef(null)
  P.useLayoutEffect(()=>{
    const page=box.current.closest('.sc-page'),all=s=>[...box.current.querySelectorAll(s)]
    for(const el of [...all('[data-here=true]'),...all('[data-new=true].sc-item').reverse()]){
      const a=el.getBoundingClientRect(),b=page.getBoundingClientRect()
      if(a.top<b.top+12)page.scrollTop+=a.top-b.top-12
      else if(a.bottom>b.bottom-12)page.scrollTop+=a.bottom-b.bottom+12
    }
  },[files,cwd])
  const row=p=>h('li',{key:p+(p in old)},
    h('span',{className:'sc-item','data-kind':files[p]===null?'dir':'file','data-here':p===cwd,'data-new':!(p in old)},p===root?'Дом, ~':p.split('/').pop(),p===cwd&&h('em',null,'ты здесь')),
    files[p]===null&&list(p).length>0&&h('ul',null,list(p).map(row)))
  return h('div',{ref:box,className:'sc-files'},h('ul',{'aria-label':'Папки на сервере'},row(root)))
}
// The page the files are for. Each part comes alive when its file gets to its place.
function playLost(page,files,n){
  if(!page.sizes||n<page.sizes[0])return false
  const path=page.parts.find(([part])=>part==='text')?.[1],text=files[page.root+'/'+path]
  return !!text&&!text.includes(page.sizes[1])
}
function PlayShop({page,files,n}){
  const h=P.createElement,at={},live={}
  for(const [part,path,from,expected] of page.parts)if(n>=from){at[part]=path;const file=files[page.root+'/'+path];live[part]=expected===undefined?!!file:file===expected}
  const gap=part=>h('span',{className:'sc-gap','data-part':part},typeof files[page.root+'/'+at[part]]==='string'?'не тот файл ':'нет файла ',h('code',null,at[part]))
  const shop=P.useRef(null)
  P.useLayoutEffect(()=>{
    const card=shop.current,box=card.parentElement
    const active=card.querySelector('.sc-lost,[data-price]')||card.querySelector('.sc-buy[data-live=true],.sc-photo[data-of=jacket]')
    if(!active)return
    const a=active.getBoundingClientRect(),b=box.getBoundingClientRect()
    if(a.bottom>b.bottom)box.scrollTop+=a.bottom-b.bottom+12
    else if(a.top<b.top)box.scrollTop+=a.top-b.top-12
  },[files,n])
  const picture=(part,name)=>part in at&&(live[part]?h('span',{key:part,className:'sc-photo','data-of':part},name):gap(part))
  const text=part=>(files[page.root+'/'+at[part]]||'').split('\n').filter(Boolean).map(l=>h('p',{key:l,'data-price':part==='price'?'':undefined},l))
  const lost=playLost(page,files,n),missing=Object.values(live).filter(x=>!x).length
  return h(PlayWindow,{place:h(P.Fragment,null,live.icon&&h('span',{className:'sc-icon',role:'img','aria-label':'Значок магазина'},'D'),'daymayr.test'),
    note:lost?'Размеры пропали':missing?'Не хватает файлов: '+missing:'Всё на месте',ok:!missing&&!lost,bad:lost},
    h('div',{ref:shop,className:'sc-shop','data-plain':live.style===false},
      live.style===false&&gap('style'),
      live.icon===false&&gap('icon'),
      h('div',{className:'sc-logo'},live.logo?'DAYMAYR':gap('logo')),
      picture('banner','Фото: осенняя витрина'),picture('jacket','Фото: куртка'),
      'button' in at&&h('strong',null,'Осенняя распродажа',live.off&&h('em',null,'−20%')),
      'off' in at&&!live.off&&gap('off'),
      'text' in at&&(live.text?text('text'):gap('text')),
      lost&&h('p',{className:'sc-lost'},h('s',null,page.sizes[1]),' пропали'),
      picture('coat','Фото: пальто'),
      'price' in at&&(live.price?text('price'):gap('price')),
      'button' in at&&h('span',{className:'sc-buy','data-live':live.button},live.button?'Купить':h(P.Fragment,null,'Купить: нет файла ',h('code',null,at.button)))))
}
// Unfinished work is kept as it is: the folders, the last lines and the way back to the start of the step.
const playBook={key:'cyborg.linux.play.v3',
  snapshot(id){return JSON.stringify(this.record(id)??null)},
  record(id){
    // Separate keys keep one tab from overwriting a different lesson. Only a
    // missing key can fall back to the old shelf. A saved null means reset.
    try{
      const saved=localStorage.getItem(this.key+'.'+id)
      return saved===null?JSON.parse(localStorage.getItem(this.key))?.[id]:JSON.parse(saved)
    }catch{return null}
  },
  read(id,lesson){
    try{
      const x=this.record(id)
      // Rebuild old file fixtures at the same milestone. Lesson 4 now separates
      // inspection from renaming, so every later milestone moved by one.
      if(x&&!x.model&&!lesson.run&&Number.isInteger(x.n)&&x.n>=0&&x.n<=lesson.steps.length){
        const n=Math.min(lesson.steps.length,x.n+(id===4&&x.n>=3?1:0)),state=playState(lesson,n)
        return {n,state,start:state,log:[]}
      }
      if(x?.model===2)for(const state of [x.state,x.start]){
        if((id===22||id===46)&&state?.entry===false)state.entry=''
        if(id===35&&state?.preview===false)state.preview=''
        if(id===43&&state?.files&&!state.files['shared/cover.jpg'])state.files['shared/cover.jpg']=lesson.start.files['shared/cover.jpg']
        // An older bookmark may predate a new diagnostic condition, or be at
        // the former end of a lesson, before entering its new final task.
        if(id===40&&!Object.hasOwn(state,'beforeDiagnosis'))
          state.beforeDiagnosis=x.n<lesson.steps.findIndex(t=>t.set?.beforeDiagnosis===false)
        const step=lesson.steps[x.n]
        if(step?.resumeKey&&!Object.hasOwn(state,step.resumeKey))Object.assign(state,step.set)
        const listed=step?.listed
        if(listed&&!Array.isArray(state.unlisted))state.unlisted=listed
      }
      const valid=state=>lesson.run?Object.keys(lesson.start).every(k=>Object.hasOwn(state,k)&&(lesson.start[k]===null||typeof state[k]===typeof lesson.start[k]&&Array.isArray(lesson.start[k])===Array.isArray(state[k]))):
        state.files['/home/student']===null&&(state.cwd==='/'||state.cwd==='/home'||state.files[state.cwd]===null)
      return x&&x.model===2&&Number.isInteger(x.n)&&x.n>=0&&x.n<=lesson.steps.length&&valid(x.state)&&valid(x.start)&&
        Array.isArray(x.log)&&x.log.every(l=>typeof l?.cmd==='string'&&typeof l.at==='string'&&(!l.out||typeof l.out==='string'))?x:null
    }catch{return null}
  },
  save(id,x){
    try{
      const previous=this.record(id)
      if(x&&previous?.model===2&&previous.n>x.n)return
      localStorage.setItem(this.key+'.'+id,JSON.stringify(x&&{...x,model:2}))
    }catch{}
  }}
// What a refusal means, in plain words.
const playWhy=[[/omitting directory/,'Прочитаем по словам. `omitting directory` значит «папку пропускаю», `-r not specified` — «не указан `-r`». Добавь `-r` после `cp`: так она возьмёт папку со всем содержимым.'],[/Not a directory/,'«Not a directory»: это не папка, или её здесь нет. Файл остался на месте.'],
  [/No such file/,'Такого имени здесь нет. Сверь его с картинкой или посмотри, что вокруг: `ls`.'],[/File exists/,'Такое имя уже занято.'],[/same file/,'Это один и тот же файл, копировать некуда.'],
  [/missing destination/,'Не хватает второго имени: куда.'],[/missing/,'После команды нужно имя.'],[/cannot overwrite/,'Папку и файл нельзя заменить друг другом. Проверь, что стоит первым, а что вторым.'],[/itself/,'Папку нельзя положить внутрь неё самой.'],[/not empty/,'Там уже есть непустая папка с таким именем.'],[/cd: too many/,'После `cd` нужно одно имя. Если в нём есть пробел, возьми его в кавычки.'],[/command not found/,'Такой команды нет. Проверь буквы.'],[/Is a directory/,'Это папка. Что в ней, покажет `ls`.']]
const playOther=/^(?:sudo|rm|rmdir|echo|man|nano|vim?|less|more|head|tail|grep|find|tree|history|id|date|df|du|chmod|chown|ln|which|file|stat|wc|sort|apt|help|exit|ls|cd|cat|cp|mv|mkdir|touch|pwd|whoami|hostname)$/
// The learner may have changed folders or already moved the file.
function playFileHint(step,state,start,asked){
  const example=playFileExample(step,state,start,asked)
  if(asked||example.recovery||!/(^|&&\s*)(mv|cp) /.test(example.cmd))return example
  // Check the suggested command in memory, including multi-file moves. A
  // destination may now be the only copy of a file needed by a later task.
  const result=playShell(state,example.cmd)
  if(!result)return example
  const kept=new Set(Object.values(result.state.files))
  const lost=Object.keys(state.files).find(path=>state.files[path]&&!kept.has(state.files[path]))
  if(!lost)return example
  const free=Object.keys(start.files).find(p=>start.files[p]===state.files[lost]&&!Object.hasOwn(state.files,p))
  const name=p=>p.startsWith(state.cwd+'/')?p.slice(state.cwd.length+1):p
  const quote=p=>/^[\w./][\w./-]*$/.test(p)?p:p.includes("'")?'"'+p+'"':"'"+p+"'"
  if(free){
    const from=quote(name(lost)),to=quote(name(free)),cmd='mv '+from+' '+to
    if(playShell(state,cmd)?.state.files[free]===state.files[lost])
      return {...step,cmd,text:'В `'+name(lost)+'` сейчас другой файл. Сначала верни его на прежнее место.',
        hint:'Освободи имя, чтобы не потерять файл.',parts:[['mv','перенести'],[from,'что'],[to,'куда вернуть']]}
  }
  return {...step,recovery:'Сохрани `'+name(lost)+'` под другим именем. Иначе единственная копия пропадёт.'}
}
function playFileExample(step,{cwd,files,unlisted,originals},{cwd:base,files:before},asked){
  const relative=path=>{
    const from=cwd.split('/').filter(Boolean),to=path.split('/').filter(Boolean)
    while(from.length&&from[0]===to[0]){from.shift();to.shift()}
    return '../'.repeat(from.length)+to.join('/')
  }
  function quoted(path){
    path=relative(path).replace(/^-/,'./-')
    const quote=/^[\w./-]+$/.test(path)?'':path.includes("'")?'"':"'"
    return quote+path+quote
  }
  if(asked&&step.decline)return {...step,cmd:'n',text:'Чтобы оставить файл без изменений, введи латинскую букву `n` и нажми Enter.',parts:null}
  if(step.at){
    if(cwd===step.at&&step.look)return {...step,cmd:'ls',text:step.more,hint:'Команда `ls` покажет файлы в текущей папке.'}
    if(cwd!==base)return {...step,cmd:step.cmd.replace(/^cd /,'cd ~/'),hint:'Начни путь после `cd` с `~/`. Так поиск начнётся в домашней папке.'}
    return step
  }
  if(step.read&&step.original){
    const path=relative(step.read),cmd='cat '+path
    if(cmd===step.cmd)return step
    const folder=path.slice(0,path.lastIndexOf('/')+1)
    return {...step,cmd,parts:[step.parts[0],[path,step.parts[1][1]]],
      text:step.text.replace('ls backups/docs',folder?'ls '+folder.slice(0,-1):'ls'),
      hint:folder?step.hint.replace('backups/docs/',folder):'Ты уже в папке с копией. После `cat` напиши имя файла.'}
  }
  if(step.cmd.startsWith('mkdir ')&&step.want.length>1&&step.want.every(([path])=>path.startsWith(cwd+'/'))){
    const left=step.want.filter(([path])=>files[path]!==null).map(([path])=>relative(path))
    const cmd='mkdir '+left.join(' ')
    if(left.length&&cmd!==step.cmd)return {...step,cmd,text:'Осталось создать: `'+left.join('`, `')+'`.',hint:'После `mkdir` укажи только недостающие папки.'}
  }
  if(step.listed&&unlisted?.length===1&&unlisted[0]===cwd)return {...step,cmd:'ls',parts:[['ls','показать файлы текущей папки']],text:'Осталось посмотреть файлы в текущей папке.',hint:'Открой список без пути.'}
  const price=step.cmd==='mv price prices/price.txt'
  if(cwd!==base&&!price){
    const folder=base.replace(/^\/home\/student/,'~')
    return {...step,cmd:'cd '+folder,text:step.text+' Пути в задании указаны от `'+folder+'`. Можешь вернуться туда или указать путь из текущей папки.',
      hint:'Начни путь от домашней папки `~`.',parts:[['cd','перейти в папку'],[folder,'откуда продолжить шаг']]}
  }
  if(step.backup){
    const [original,copy]=step.backup
    if(!Object.hasOwn(files,original)){
      const contents=Object.entries(originals||before).filter(([p])=>p.startsWith(original+'/'))
      const intact=p=>files[p]===null&&contents.length&&contents.every(([k,v])=>files[p+k.slice(original.length)]===v)
      if(intact(copy))return {...step,cmd:'cp -r '+relative(copy)+' .',
        text:'Папка переехала в запас. Верни копию в проект.',hint:'Скопируй папку целиком. Точка означает текущую папку.'}
      const found=Object.keys(files).filter(p=>p!==base&&intact(p)&&!Object.hasOwn(before,p))
      if(found.length===1)return {...step,cmd:'mv '+quoted(found[0])+' '+relative(original),
        text:'Папка сохранилась под именем `'+relative(found[0])+'`. Сначала верни её на прежнее место.',
        hint:'Сначала укажи, где папка сейчас, затем её прежнее имя.'}
      return {...step,recovery:'Проверь, где исходная папка. Если не находишь её, верни шаг к началу.'}
    }
    return step
  }
  if(step.listed&&unlisted?.length&&unlisted.length<step.listed.length){
    const folders=unlisted.map(relative).join(' ')
    return {...step,cmd:'ls '+folders,text:'Осталось посмотреть содержимое: `'+folders+'`.',parts:[['ls','показать содержимое'],[folders,'куда ещё не заглянули']]}
  }
  // Match a misplaced file by its lesson contents. A copy needs its original back.
  for(const [original,value] of step.want||[]){
    const data=before[original],move=value===false
    if(!data||!move&&value!==data||!price&&files[original]===data)continue
    const target=move?step.want.find(([,v])=>v===data)?.[0]:original
    if(!target||files[target]===data&&!Object.hasOwn(files,original))continue
    const source=files[original]===data?original:Object.keys(files).find(p=>files[p]===data)
    if(!source||source===target)continue
    const from=quoted(source),to=target.startsWith(base+'/')||price?relative(target):target.replace(/^\/home\/student/,'~')
    const op=move?'mv':'cp',cmd=op+' '+from+' '+to
    if(cmd===step.cmd)return step
    return {...step,cmd,text:price?step.text:move?'Файл переехал. Перенеси его на нужное место.':'Верни копию файла на прежнее место.',
      hint:'Сначала укажи текущий путь `'+from+'`, затем куда '+(move?'перенести':'скопировать')+' файл: `'+to+'`.',
      parts:[[op,move?'перенести':'скопировать'],[from,'что'],[to,'куда']]}
  }
  if(step.cmd.startsWith('mv ')&&step.want.length===4){
    const folder=step.cmd.split(' ').at(-1),left=step.want.filter(([path,value])=>value===false&&Object.hasOwn(files,path))
    if(left.length===1){
      const file=relative(left[0][0])
      return {...step,cmd:'mv '+file+' '+folder,text:'Осталось перенести `'+file+'` в `'+folder+'`.',hint:'После `mv` укажи один файл и папку назначения.'}
    }
  }
  if(step.cmd.startsWith('cp ')&&step.cmd.includes(' && ')){
    const [copy,move]=step.cmd.split(' && '),[photo,original,script,source]=step.want.slice(-4)
    const done=([path,value])=>value===false?!Object.hasOwn(files,path):files[path]===value
    if(done(photo)&&done(original))return {...step,cmd:move,text:'Снимок на месте. Скрипт `sale.js` нужен в `js`. Дома его остаться не должно.',hint:'Для переноса нужна `mv`.'}
    if(done(script)&&done(source))return {...step,cmd:copy,text:'Скрипт на месте. Снимок `coat.jpg` нужен и в `images`, и дома.',hint:'Для копии нужна `cp`.'}
  }
  return step
}
function PlayLesson({id,title,finish,bookmark,save,skip,field}){
  const h=P.createElement,lesson=playLessons[id]||workshopLessons[id],work=!!lesson.run,count=lesson.steps.length
  const savedAtOpen=P.useRef(null)
  function restore(){
    savedAtOpen.current=playBook.snapshot(id)
    const saved=playBook.read(id,lesson)
    if(saved&&saved.n>=bookmark)return saved
    const n=Math.min(count,bookmark),state=work?workState(lesson,n):playState(lesson,n)
    return {n,state,start:state,log:[]}
  }
  const [now,put]=P.useState(restore),{n,state,start,log}=now,step=lesson.steps[n],over=n===count
  function pending(block){
    if(work||typeof block.pending!=='string'||block.pending.length>1024)return null
    const question=playShell(block.state,block.pending)
    return question?.ask?question:null
  }
  const [old,was]=P.useState(state),[told,tell]=P.useState({}),[face,look]=P.useState(['wait','']),[hint,help]=P.useState(0),[asked,ask]=P.useState(()=>pending(now)),misses=P.useRef(0)
  const next=P.useRef(null)
  const at=cwd=>'student@daymayr:'+cwd.replace('/home/student','~')
  const prompt=work?(typeof lesson.prompt==='function'?lesson.prompt(state):lesson.prompt||'student@daymayr:~'):at(state.cwd)
  P.useEffect(()=>{if(face[0]==='wait')return;const t=setTimeout(()=>look(['wait','']),face[0]==='ok'?1100:2600);return ()=>clearTimeout(t)},[face])
  P.useEffect(()=>{if(over)next.current?.focus({preventScroll:true})},[over])
  // After two failures the hint opens by itself, after four so does the command.
  const slip=()=>{misses.current++;if(step.help!=='show'&&misses.current>1)help(x=>Math.max(x,misses.current>3?2:1))}
  // A higher step number alone misses partial work in another tab. Never
  // apply stale input to a different directory or to an unexpected prompt.
  function changedElsewhere(){
    if(savedAtOpen.current===playBook.snapshot(id))return false
    const saved=restore()
    put(saved);was(saved.state);ask(pending(saved));help(0);misses.current=0
    tell({text:'В другой вкладке изменился урок. Открыли сохранённый шаг. Последний ввод не применён. Сверь задание и продолжай.'})
    return true
  }
  function keep(x){
    put(x)
    playBook.save(id,x)
    savedAtOpen.current=playBook.snapshot(id)
    if(x.n>n)save(x.n)
  }
  function advance(state,lines,to=n+1){
    keep({n:to,state,start:state,log:lines});tell({});help(0);misses.current=0;look(['ok','да'])
  }
  function run(raw){
    if(changedElsewhere())return
    let line=raw.trim(),entry={at:prompt,cmd:line},res
    if(work){
      if(!step.form&&!line)return
      const result=workRun(lesson,n,state,line)
      if(result.cleared){tell({});return keep({...now,state:result.state,log:[]})}
      // A settings form may contain sensitive values. Keep its title and
      // the result in history, never the entered fields or a shell command.
      if(step.form)entry={at:'Настройки · ',cmd:step.name,ask:true}
      const lines=step.form&&!result.passed?log:log.concat({...entry,out:result.out,bad:result.bad}).slice(-30)
      was(state)
      if(result.passed){
        const to=result.next??n+1
        return advance(workEnter(lesson,to,result.state),lines,to)
      }
      keep({...now,state:result.state,log:lines})
      // Showing one command is not a request for the answer to the next task.
      if(!step.form&&step.example&&step.example(state)?.cmd!==step.example(result.state)?.cmd){
        help(0)
        misses.current=0
      }
      // Reading a status or a file is useful progress, even if it is
      // not the final answer. Only real failures open a hint automatically.
      if(result.bad||step.form)slip()
      if(result.bad)look(['miss','проверь'])
      tell({bad:result.bad,text:result.advice})
      return result.field||''
    }
    if(/[\r\n]/.test(line)){
      look(['miss','по одной'])
      return tell({bad:true,text:asked?'Введи только ответ на вопрос: `y` или `n`.':'Вводи по одной команде. Нажми Enter после каждой. Ничего не изменилось.'})
    }
    if(asked){
      // An unrecognised reply leaves the file alone. Only an explicit refusal earns credit.
      const yes=/^y/i.test(line),no=/^n(?:o)?$/i.test(line)
      entry={at:asked.ask,cmd:line,ask:true};res={out:'',ok:true,state:yes?asked.yes:asked.state,declined:no?asked.copy:null};ask(null)
      if(step.decline&&!yes&&!no&&step.decline.every((path,i)=>asked.copy?.[i]===path)){
        keep({...now,state:res.state,pending:undefined,log:log.concat(entry).slice(-30)})
        return tell({retry:line==='pwd'?'`pwd`':'ввод',cmd:now.pending})
      }
    }else{
      if(line==='clear'){tell({});return keep({...now,log:[]})}
      if(!line)return keep({...now,log:log.concat(entry).slice(-30)})
      res=playShell(state,line)
      if(!res){
        const cmd=line.split(/\s/)[0],known=playOther.test(cmd),ru=/[а-яё]/i.test(cmd)
        keep({...now,log:log.concat(known?{...entry,out:'[в тренажёре не выполняется]'}:{...entry,out:cmd+': command not found',bad:true}).slice(-30)})
        look(['miss','не то']);slip()
        return tell({bad:!known,text:ru?'Похоже, включена русская раскладка. Команды пишут латиницей.':known?'Это тренажёр: здесь есть только твоя домашняя папка и команды из урока. Ничего не изменилось. На настоящем сервере ответ был бы другим.':'Такой команды нет. Проверь буквы.'})
      }
    }
    if(res.ask){
      // Earlier commands have already run. A reload must only reconstruct
      // the last question, never repeat a mkdir or change directory twice.
      tell({});ask(res)
      return keep({...now,state:res.state,pending:line.split(/\s*&&\s*/).at(-1),
        log:log.concat(res.out?{...entry,out:res.out}:entry).slice(-30)})
    }
    const lines=log.concat({...entry,out:res.out,bad:!res.ok}).slice(-30),missing=playMissing(step,res.state,res.out,res.seen,res.declined),advice=playAdvice(step,state,line,res)
    was(state)
    // A failed extra operand does not undo the directories ls actually showed.
    if(!missing&&(res.ok||res.changed||step.listed)){
      advance(playEnter(res.state,lesson.steps[n+1]),lines)
      if(!res.ok)tell({text:step.listed
        ?'Все три папки просмотрены. Шаг зачтён. В выводе выше есть и ошибка — проверь, к чему она относится.'
        :advice||'Шаг зачтён. Часть команды сработала. Выше видно, что не получилось.'})
      return
    }
    keep({...now,state:res.state,pending:undefined,log:lines})
    if(advice)slip()
    if(!res.ok){if(!advice)slip();look(['miss','отказ']);return tell({bad:true,text:advice||playWhy.find(([re])=>re.test(res.out))?.[1]||'Сервер отказал. Прочитай, на что он жалуется.'})}
    if(step.read&&advice)return tell({text:advice})
    if(step.read&&res.ok&&line.startsWith('ls'))return tell({text:missing})
    // Looking around needs no comment. A change that is not enough gets one.
    tell(res.state!==state&&JSON.stringify(res.state)!==JSON.stringify(state)||asked?{text:advice||missing,bad:!!advice}:{})
  }
  // Recover from an early change made several steps ago as well as a typo
  // on this one. The checkpoint contains only already completed tasks.
  const snapshot=P.useMemo(()=>work?workState(lesson,n):playState(lesson,n),[lesson,n])
  const changed=JSON.stringify(state)!==JSON.stringify(start),different=JSON.stringify(start)!==JSON.stringify(snapshot)
  function reset(example=false){
    if(changedElsewhere())return
    const clean=example?snapshot:start
    was(state);ask(null);tell({text:example?'Вернули учебный пример к этому шагу.':restoreFiles?'Файлы восстановлены. Предыдущие задания пройдены.':'Вернулись к началу шага. Твои предыдущие решения сохранены.'})
    keep({n,state:clean,start:clean,log:example?[]:log})
    field.current?.form?.reset()
    field.current?.focus({preventScroll:true})
  }
  function insert(text){
    const target=field.current
    if(!target||target.value.length+text.length-(target.selectionEnd-target.selectionStart)>target.maxLength)return
    target.setRangeText(text,target.selectionStart,target.selectionEnd,'end')
    target.focus()
    target.dispatchEvent(new Event('input',{bubbles:true}))
  }
  const repair=!asked&&playRescue(step,state),damagedStart=repair&&!!playRescue(step,start)
  const restoreFiles=id===4&&repair&&!step.renameTo&&!damagedStart
  const confirmed=repair&&log.at(-1)?.ask&&/^y/i.test(log.at(-1).cmd)
  const notice=confirmed?'Ответ y разрешил перезапись. Файл заменён.':repair===told.text?'':told.text
  const choosing=asked&&!step.decline?.every((path,i)=>asked.copy?.[i]===path)
  const shown=step&&!choosing&&(step.help==='show'||hint>1)
  const example=told.retry&&step?.decline?
    {...step,cmd:told.cmd||step.cmd,text:'Файл цел. `cp` приняла '+told.retry+' за ответ. Повтори команду. Когда появится вопрос `overwrite`, введи `n`.',parts:null}:
    work&&(step?.example||shown&&(different||changed))?workExample(lesson,n,state):
    !work&&step?playFileHint(step,state,snapshot,asked):step
  const link=(text,onClick)=>h('button',{type:'button',className:'sc-hint',onClick},text)
  const first=shown&&!step.form&&!example.recovery&&playExamples(example)[0]
  const repeat=first&&!step.decline&&log.filter(l=>l.cmd&&!l.ask).slice(-2).some(l=>l.cmd===first)
  return h(PlayScreen,{id,title,step:n,count,hint,name:over?lesson.end[0]:step.name,mood:face[0],word:face[1],
    past:lesson.steps.slice(0,n).map(s=>[s.name+'.',s.text+' `'+s.cmd.replaceAll(s.form?'|':' && ','`, потом `')+'`']),
    view:work?h(WorkPanels,{lesson,state,old}):h('div',{className:'sc-pair'},h(PlayWindow,{place:'Файлы в тренажёре'},h(PlayFolders,{files:state.files,old:old.files,cwd:state.cwd})),h(PlayShop,{page:lesson.page,files:state.files,n})),
    terminal:step?.form?h(WorkForm,{key:n,step,run,field,state,error:told.text,log}):h(PlayTerminal,{id:'sc-in',field,prompt:asked?asked.ask:prompt,answering:!!asked,log,error:notice,bad:!!told.bad,busy:over,run,complete:asked?null:line=>work?workComplete(lesson,line):playComplete(state,line)})},
    over?h(P.Fragment,null,h('p',null,BE(lesson.end[1])),h('button',{type:'button',className:'sc-go',ref:next,onClick:finish},'К самопроверке')):
    repair?h(P.Fragment,null,h('p',{role:'status'},BE(restoreFiles?playRescue(step,state,log.at(-1)?.cmd):repair)),
      damagedStart&&h('p',null,'Вернём данные из примера. Предыдущие шаги останутся пройденными, история команд этого урока очистится.'),
      link(damagedStart?'Восстановить по примеру':restoreFiles?'Восстановить файлы задания':'Вернуть шаг к началу',()=>reset(damagedStart))):
      h(P.Fragment,null,!choosing&&h('p',null,BE(viewSettings.address(example.text))),
        !work&&playLost(lesson.page,state.files,n)&&h('p',{className:'sc-outcome'},h('s',null,lesson.page.sizes[1]),' пропали'),
        choosing&&h('p',{className:'sc-alone',role:'status'},BE('Команда ждёт ответа. `y` заменит файл, `n` оставит прежний. Введи одну букву.')),
        !choosing&&step.help==='alone'&&!hint&&h('p',{className:'sc-alone'},'Попробуй самостоятельно.'),
        !choosing&&hint>0&&!example.recovery&&h('p',{className:'sc-alone'},BE(example.hint)),
        shown&&(example.recovery?h('p',{className:'sc-alone',role:'status'},BE('Состояние уже изменилось. '+example.recovery)):
          h(PlayExample,{step:example,input:'sc-in'})),
        shown&&!example.recovery&&step.insertions&&h('div',{className:'sc-insert',role:'group','aria-label':'Вставить в строку команды'},
          h('p',null,'Вставить на место курсора'),
          step.insertions.map(([label,text])=>h('button',{key:label,type:'button',className:'sc-hint','aria-label':'Вставить '+label.toLowerCase(),title:text,onClick:()=>insert(text)},label))),
        id===3&&n===0&&h('p',{className:'sc-alone sc-later'},courseLab.preview?
          'Сейчас ты в тренажёре. После самопроверки можно посмотреть задание для сервера или перейти к следующему уроку.':courseLab.canInstall?
          'Сейчас всё в браузере. После самопроверки будет отдельное задание в программе DAYMAYR Lab. Она поможет установить VirtualBox и запустит учебный сервер с Linux.':
          'Сейчас всё в браузере. После самопроверки задание в программе DAYMAYR Lab можно отложить. На подходящем компьютере Lab запустит через VirtualBox учебный сервер с Linux.'),
        id===3&&example.cmd==='cp ~/notes.txt docs/project_brief.txt'&&shown&&h('p',{className:'sc-alone'},'Одна команда. Нажми Enter только в конце, даже если путь перенёсся на новую строку.'),
        repeat&&h('p',{className:'sc-alone'},'Эта команда уже была. Стрелка ↑ возвращает прошлые команды. Сверь строку перед Enter.'),
        h('div',{className:'sc-links'},!choosing&&!shown&&link(hint?(step.form?'Показать пример':'Показать команду'):'Подсказка',()=>{help(hint+1);field.current?.focus({preventScroll:true})}),
          (asked||changed||step.form&&told.bad)&&link('Вернуть шаг к началу',()=>reset()),
          different&&(told.text||hint>0||example.recovery)&&h('details',{className:'sc-rescue',open:!!example.recovery&&!changed||undefined},h('summary',null,'Не получается продолжить?'),
            h('p',null,'Можно вернуться к этому шагу с данными из примера. Твои значения и история терминала в этом уроке заменятся. Пройденные шаги сохранятся.'),
            link('Восстановить по примеру',()=>reset(true)))),
        skip&&h('button',{className:'sc-skip',type:'button',onClick:skip},'Сразу к самопроверке')))
}
