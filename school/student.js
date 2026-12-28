function LessonHelp({children}){
  const [shown,show]=P.useState(()=>Wn.hints!==false)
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
  const target=/^(?:\/(?:courses(?:\/\d+)?|review|lab|project|profile|lesson\/\d+)?|networks(?:\/[1-6])?|linux-lab(?:\/[1-6])?)$/.test(requested)?requested:'/'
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
    h('p',null,'Файлы учебных машин хранятся отдельно в VirtualBox.'))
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
