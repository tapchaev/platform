function LessonHelp({children}){
  const [shown,show]=P.useState(()=>viewSettings.values().hints!==false)
  if(shown)return children
  return P.createElement('div',{className:'help-fold'},
    P.createElement('button',{type:'button',onClick:()=>show(true)},'Открыть подсказки'))
}

// Both the exported sign-up form and the standalone demo use this field.
const studentNameField={
  name:'name',autoComplete:'given-name',required:true,maxLength:32,
  placeholder:'Твоё имя',autoCapitalize:'words',
  onInput:event=>{
    const f=event.currentTarget
    f.setCustomValidity(!f.value||viewSettings.normalize(f.value)?'':'Начни с буквы. Можно использовать пробел, дефис или апостроф.')
  }
}
function StudentWelcome(){
  const h=P.createElement
  const [save,status]=ri()
  const [value,setValue]=P.useState(viewSettings.values().name)
  const name=viewSettings.normalize(value)
  const requested=new URLSearchParams(yn().search).get('next')
  // Local routes only. Preserve filters without accepting an external redirect.
  const target=/^(?:\/(?:courses(?:\/\d+)?|review|lab|project|profile|level|net(?:\/\d+)?|lesson\/\d+)?|networks(?:\/[1-6])?|linux-lab(?:\/[1-6])?)(?:\?[a-zA-Z0-9._%=&+-]{1,400})?$/.test(requested)?requested:'/'
  const who=P.useRef(null)
  const face=()=>who.current?.firstChild
  const {draw,say,appear}=window.cyberObarg
  P.useLayoutEffect(()=>{
    who.current.innerHTML=draw()
    if(name)say(face(),'wait',name)
    else appear(face())
  },[])
  function proceed(){location.replace('#'+target)}
  function type(text){
    setValue(text)
    say(face(),'wait',text.trim())
  }
  async function submit(event){
    event.preventDefault()
    if(!name||status.isLoading)return
    const saved=await save({url:'settings',name})
    if(saved.error)return say(face(),'miss','ещё раз')
    // The greeting stays long enough to read.
    say(face(),'ok','салам')
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)proceed()
    else setTimeout(proceed,900)
  }
  return h('section',{className:'student-welcome','aria-labelledby':'student-greeting'},
    h('div',{className:'student-who',ref:who}),
    h('form',{onSubmit:submit},
      h('h1',{id:'student-greeting'},'Как тебя называть?'),
      h('p',null,'Наставник Аслан и Амина, хозяйка магазина, будут обращаться к тебе по имени.'),
      h('label',{className:'field'},h('span',{className:'ed-sr'},'Имя'),h('input',{...studentNameField,autoFocus:true,value,onChange:e=>type(e.target.value)})),
      status.isError&&h('p',{role:'alert'},'Не получилось сохранить имя. Попробуй ещё раз.'),
      h('button',{className:'primary full',disabled:status.isLoading},'Познакомиться'),
      !viewSettings.values().name&&h('button',{className:'switch',type:'button',onClick:()=>{viewSettings.skip();proceed()}},'Пока без имени'),
      h('small',null,'Имя и прогресс хранятся в этом браузере. '+(accountUI.on?'Чтобы продолжить на другом устройстве, войди в Кабинете.':'На другое устройство их можно перенести файлом из Кабинета.'))))
}

function LocalProfile(){
  const h=P.createElement
  return h(P.Fragment,null,h('section',{className:'panel pad tr-look'},h('h3',null,'Темп'),h(strictUI.Tempo)),
   h('section',{className:'panel pad local-profile'},
    h(accountUI.Panel,null,h(ThisBrowser)),
    h('p',null,'Файлы учебных машин хранятся отдельно в VirtualBox.')))
}
function ThisBrowser(){
  const h=P.createElement
  return h(P.Fragment,null,
    h('h3',null,'Этот браузер'),
    h('p',null,viewSettings.stored()&&schoolPath.saved()?
      'Имя и прогресс лежат только здесь. Чтобы продолжить на другом устройстве, перенеси их файлом.':
      'Браузер не даёт сохранить данные. Если перезагрузить страницу, часть прогресса может пропасть.'),
    h(MoveProgress),
    h(Forget))
}
// For a shared computer. Other open tabs reload too, or they would write everything back.
const forgotten='cyborg.forgotten'
window.addEventListener('storage',e=>{if(e.key===forgotten&&e.newValue)location.reload()})
function eraseRecords(){
  for(const store of [localStorage,sessionStorage])
    for(const key of Object.keys(store))if(/^(?:cyborg|daymayr)[.:]/.test(key))store.removeItem(key)
  localStorage.setItem(forgotten,String(Date.now()))
}
// The front page opens from its top and says what has just happened.
function startAgain(note){
  if(note){
    try{sessionStorage.setItem('cyborg.note',note)}catch{}
    location.hash='#start'
  }
  history.scrollRestoration='manual'
  window.scrollTo({top:0,behavior:'instant'})
  location.reload()
}
function forgetEverything(){eraseRecords();startAgain('erased')}
function Forget(){
  const h=P.createElement,[asking,ask]=P.useState(false),[saved,keep]=P.useState(false),[note,tell]=P.useState('')
  const erase=()=>{try{forgetEverything()}catch{tell('Браузер не дал стереть данные. Их можно удалить в настройках браузера.')}}
  if(!asking)return h('div',{className:'tr-move-act'},h('button',{type:'button',className:'tr-quiet',onClick:()=>ask(true)},'Стереть мои данные здесь'))
  return h('div',{className:'tr-found',role:'group','aria-label':'Стереть данные'},
    h('p',null,h('b',null,'Стереть имя и весь прогресс в этом браузере?')),
    h('p',null,'Вернуть их можно будет только из файла. Сначала сохрани его, если хочешь продолжить позже.'),
    h('div',{className:'tr-move-act'},
      h('button',{type:'button',className:'tr-calm',autoFocus:true,onClick:()=>{downloadProgress();keep(true)}},saved?'Файл сохранён':'Сохранить в файл'),
      h('button',{type:'button',className:'tr-calm tr-erase',onClick:erase},'Стереть'),
      h('button',{type:'button',className:'tr-quiet',onClick:()=>ask(false)},'Отмена')),
    h('p',{role:'status',className:'tr-move-note'},note))
}
function downloadProgress(){
  const url=URL.createObjectURL(new Blob([progressFile.save()],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url
  link.download='cyberobarg-'+new Date().toLocaleDateString('sv')+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
}
// One file carries the progress to another browser. Loading only adds.
const movedHere=(()=>{try{return !!sessionStorage.getItem('cyborg.moved')}catch{return false}})()
function MoveProgress(){
  const h=P.createElement
  const [found,set]=P.useState(null),[note,tell]=P.useState(()=>{
    try{const seen=sessionStorage.getItem('cyborg.moved');sessionStorage.removeItem('cyborg.moved');return seen?'Готово. Прогресс из файла добавлен.':''}catch{return ''}
  })
  const amount=carryUI.amount
  function save(){
    downloadProgress()
    set(null);tell('Файл сохранён в загрузки. Перенеси его на другое устройство и открой там этой же страницей.')
  }
  async function read(e){
    const file=e.target.files[0]
    e.target.value=''
    if(!file)return
    const opened=progressFile.open(file.size>2e6?'':await file.text().catch(()=>''))
    tell(opened.error||'');set(opened.error?null:opened)
  }
  function add(){
    if(!progressFile.add(found))return tell('Браузер не дал сохранить данные. То, что было здесь, на месте.')
    try{sessionStorage.setItem('cyborg.moved','1')}catch{}
    location.reload()
  }
  return h('div',{className:'tr-move'},
    carry.partner&&h(P.Fragment,null,
      h('h3',null,'Сайт и DAYMAYR Lab'),
      h('p',null,carry.inLab?'Открой сайт отсюда, и он добавит результаты из Lab, в том числе работы на сервере.':'Открой Lab отсюда или из урока, и она добавит прогресс с сайта. Программа должна быть запущена.'),
      h('div',{className:'tr-move-act'},h(carryUI.Enter,{className:'tr-calm',to:'#/profile',install:false},carry.inLab?'Отправить результаты на сайт':'Перенести прогресс в Lab'))),
    h('p',null,'Сохрани файл здесь и загрузи его там. Он никуда не отправляется.'),
    h('div',{className:'tr-move-act'},
      h('button',{type:'button',className:'tr-calm',onClick:save},'Сохранить в файл'),
      h('label',{className:'tr-calm'},'Загрузить из файла',h('input',{type:'file',accept:'.json,application/json',onChange:read}))),
    found&&h('div',{className:'tr-found'},
      h('p',null,h('b',null,'В файле: '),amount(found.file)+(found.saved?', сохранён '+new Date(found.saved).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'}).replace(/\s*г\.$/,''):'')+'.'),
      h('p',null,h('b',null,'Здесь: '),amount(found.here)+'.'),
      h('p',null,'Файл добавит то, чего здесь не хватает. Пройденное здесь останется.'),
      h('div',{className:'tr-move-act'},h('button',{type:'button',className:'tr-go',onClick:add},'Добавить'),h('button',{type:'button',className:'tr-quiet',onClick:()=>set(null)},'Отмена'))),
    h('p',{role:'status',className:'tr-move-note'},note))
}
function AuthorPreview({courses,plans=false}){
  const h=P.createElement
  const {mode,admin}=fo()
  if(mode!=='demo'||!admin)return h(ch)
  return h('div',{className:'author-preview'},
    h('section',{className:'panel pad'},
      h('strong',null,'Демонстрация для автора'),
      h('p',null,'Здесь вымышленные профили и тестовые платежи. Деньги не списываются. Перезагрузка сбросит изменения демо, а локальный учебный прогресс сохранится.'),
      h('nav',{'aria-label':'Демонстрация для автора'},
        h(st,{to:'/'},'← К курсу'),
        h(st,{to:plans?'/author':'/author/plans'},plans?'Управление':'Тарифы'),
        h(jE))),
    plans?h(DE):h(HE,{courses}))
}
