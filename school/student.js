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
  function proceed(){location.replace('#'+target)}
  async function submit(event){
    event.preventDefault()
    if(!name||status.isLoading)return
    const saved=await save({url:'settings',name})
    if(!saved.error)proceed()
  }
  return h('section',{className:'student-welcome','aria-labelledby':'student-greeting'},
    h('form',{className:'panel',onSubmit:submit},
      h('div',{className:'student-tag'},'Знакомство · Cyborg Obarg'),
      h('h1',{id:'student-greeting'},'Как к тебе обращаться?'),
      h('p',null,'Я Аслан, твой наставник. Будем разбирать учебные заявки магазина мужской одежды DAYMAYR Boutique.'),
      h('label',{className:'field'},'Имя',h('input',{...studentNameField,autoFocus:true,value,onChange:e=>setValue(e.target.value)})),
      h('div',{className:'student-example'},name?name+', привет! У нас первая заявка от Амины.':'Так тебя будут называть в уроках и заявках.'),
      status.isError&&h('p',{role:'alert'},'Не получилось сохранить имя. Попробуй ещё раз.'),
      h('button',{className:'primary full',disabled:status.isLoading},'Продолжить →'),
      !viewSettings.values().name&&h('button',{className:'switch',type:'button',onClick:()=>{viewSettings.skip();proceed()}},'Пока без имени'),
      h('small',null,'Имя и прогресс хранятся в этом браузере. На другом устройстве ты начнёшь с чистого листа.')))
}

function LocalProfile(){
  const h=P.createElement
  return h('section',{className:'panel pad local-profile'},
    h('h2',null,'Где хранится прогресс'),
    h('p',null,viewSettings.stored()&&schoolPath.saved()?
      'Имя, уроки и результаты проверок хранятся в этом браузере. Открывай курс по тому же адресу. В другом браузере или после очистки данных сайта ты начнёшь заново.':
      'Браузер не даёт сохранить данные. Если перезагрузить страницу, часть прогресса может пропасть.'),
    h(MoveProgress),
    h('p',null,'Файлы учебных машин хранятся отдельно в VirtualBox.'))
}
// One file carries the progress to another browser. Loading only adds.
function MoveProgress(){
  const h=P.createElement
  const [found,set]=P.useState(null),[note,tell]=P.useState(()=>{
    try{const seen=sessionStorage.getItem('cyborg.moved');sessionStorage.removeItem('cyborg.moved');return seen?'Готово. Прогресс из файла добавлен.':''}catch{return ''}
  })
  const amount=carryUI.amount
  function save(){
    const url=URL.createObjectURL(new Blob([progressFile.save()],{type:'application/json'}))
    const link=document.createElement('a')
    link.href=url
    link.download='cyborg-obarg-'+new Date().toLocaleDateString('sv')+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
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
      h('div',{className:'tr-move-act'},h('a',{className:'tr-calm',...carry.link('#/profile')},carry.inLab?'Отправить результаты на сайт':'Перенести прогресс в Lab'))),
    h('h3',null,'Перенести на другое устройство'),
    h('p',null,'Сохрани файл здесь и загрузи его там. В файле твоё имя и результаты, он никуда не отправляется.'),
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
