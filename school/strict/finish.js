// Every lesson ends on the same screen: the place you have reached, what you did
// by heart, one way on. Everything else is a quiet offer below the painting.
function walkthroughDone(id){
  if(id<=2)return true
  if(!ox[id])return false
  const required=ox[id].turns??pilotChoices(id).length
  return (Wn.choices[id]||'').length>=required
}
function createFinish(React,path,{plural,scene,outcome,thoughts,title}){
  const h=React.createElement,{number,chapterOf,format}=path
  const div=(className,...children)=>h('div',{className},...children)
  return function Finish({id,repeated,proof=recallFirst.proof(id),note,again,againLabel='Пройти урок ещё раз'}){
    const c=chapterOf(id),done=path.completedLessons(),passed=c.ids.filter(x=>done.has(x)).length
    // On the developers' road the steps and the count belong to that road.
    const own=path.mine(),dev=own.dev&&own.ids.includes(id),steps=dev?own.ids:c.ids,at=dev?own.done:passed
    const whole=passed===c.ids.length,top=dev?own.finished:whole,heading=React.useRef(null)
    const app=dev&&top&&path.appAfter(id),next=!app&&path.after(id)
    const short=!walkthroughDone(id)
    React.useLayoutEffect(()=>{
      window.scrollTo(0,0)
      heading.current?.focus({preventScroll:true})
    },[id])
    const [thought,words]=thoughts[c.id-1]
    // A linked VM report lives in the account. The lesson has no authoritative copy.
    courseLab.useReceipt(id)
    const {pilot,limited}=courseLab
    const pending=!pilot&&top&&steps.filter(x=>courseLab.supports(x)&&!courseLab.credited(x)).length
    const duty=courseLab.supports(id)&&!courseLab.credited(id)?courseLab.duty(id):null
    const serverOnly=courseLab.supports(id)&&courseLab.credited(id)&&!Wn.history?.some(h=>h.id===id)
    const shortProject=short&&!serverOnly&&id===49
    const onward=next&&!(pilot&&limited)&&h('span',null,title(next)+', '+format(path.talk[next]))
    return div('tr-finish',
      h('section',{className:'tf-place',style:{'--scene':scene(c.id)},'aria-labelledby':'finish-title'},
        h('p',{className:'tf-where'},dev?'Linux для разработчика':'Глава '+c.id+'. '+c.title),
        h('h1',{id:'finish-title','data-lesson':id,ref:heading,tabIndex:-1},serverOnly?'Работа на сервере зачтена':shortProject?'Самопроверка проекта сдана':top?(pilot||pending?(dev?'Уроки маршрута пройдены':'Уроки главы пройдены'):dev?'Маршрут пройден':'Глава пройдена'):repeated?'Урок '+path.label(id)+' повторён':duty?'Тренажёр пройден':'Урок '+path.label(id)+' пройден'),
        h('p',{className:'tf-lead'},serverOnly?'Разбор в тренажёре и самопроверка доступны в этом уроке.':shortProject?'Витрина ответила по HTTPS. Чтобы проверить запуск служб и запись визита в базу, закончи разбор проекта.':top&&!pilot?(pending?'Работ без подтверждения на сервере — '+pending+'.':dev?'Все уроки маршрута зачтены. Результаты сохранились в разделе «Мой прогресс».':outcome(c)):title(id)),
        !serverOnly&&div('tf-proof',h('span',null,id===1?'Имя сервера в тренажёре':id===2?'Как создать папку и узнать её путь':'Пример решения самопроверки'),...proof.map(line=>h('code',{key:line},line))),
        h('ol',{className:'tf-steps','aria-label':'Пройдено '+at+' '+plural(at,'урок','урока','уроков')+(dev?' маршрута из ':' главы из ')+steps.length},
          ...steps.map(x=>h('li',{key:x,'data-done':done.has(x),'data-here':x===id,'aria-hidden':true}))),
        duty&&h('ul',{className:'tf-two','aria-label':'Две части урока'},
          h('li',{'data-done':true},h('i',{'aria-hidden':true},'✓'),short?'Самопроверка сдана':'Разбор пройден'),
          h('li',null,!pilot&&h('i',{'aria-hidden':true}),duty.label+': '+duty.title)),
        duty?.can&&id===3&&h('p',{className:'tf-later'},pilot?
          'Папки из тренажёра остались в браузере. В Lab собери склад на учебной машине linux-01.':courseLab.preview?
          'Теперь посмотри, как устроена работа на linux-01. Здесь можно прочитать задание. Запуск сервера и зачёт на этом стенде выключены.':
          'Теперь соберём склад на linux-01. Это отдельный компьютер с Linux внутри твоего. DAYMAYR Lab включит его через VirtualBox и подключит терминал урока. Папки из тренажёра остаются в браузере.'),
        duty?.can?div('tf-act',h('a',{className:'tr-go',href:courseLab.href(id)},duty.go),h(studioUI.Next,{id,quiet:true,className:'tf-on'})):
          div('tf-act',h(studioUI.Next,{id}),onward),
        pilot&&duty&&h('p',{className:'tf-later'},limited?
          h('a',{href:courseLab.access(id)},'Войти или создать профиль для зачёта на ВМ'):
          h('a',{href:'#/profile'},'Зачёты за работы на ВМ в «Моём прогрессе»')),
        !pilot&&(duty||!!pending)&&h('p',{className:'tf-later'},
          !duty||duty.can?'Вернуться к практике позже можно через ':
            (duty.phone?'С телефона сервер не запустить.':'Для Lab нужен Mac с чипом Apple или Ubuntu либо Debian на x64.')+' Работа подождёт в разделе ',
          h('a',{href:'#/profile'},'«Мой прогресс»'),'.'),
        h('p',{className:'tf-saved'},h(accountUI.Saved))),
      note&&h('p',{className:'tf-note'},note),
      short&&!serverOnly&&!shortProject&&h('p',{className:'tf-note'},'Самопроверка сдана, а разбор пройден не до конца. Он останется в уроке, вернуться можно в любой момент.'),
      h(reviewUI.AtFinish,{key:id,id,next:(pilot||app||next)&&h(studioUI.Next,{id})}),
      whole&&c.ids.every(walkthroughDone)&&h('section',{className:'tf-thought','aria-label':'Мысль на привале'},h('h2',null,thought),h('p',null,words)),
      whole&&h(netUI.Before,{chapter:c.id+1}),
      h('section',{className:'tf-more','aria-label':'Продолжение урока'},
        h('h2',null,'К этому уроку'),
        !duty&&h(studioUI.OnServer,{id}),
        whole&&h(studioUI.Ticket,{c}),
        h(shopUI.Result,{id}),
        studioUI.related(id),
        again&&h('button',{type:'button',className:'tr-quiet',onClick:again},againLabel)))
  }
}
