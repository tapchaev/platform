// Every lesson ends on the same screen: the place you have reached, what you did
// by heart, one way on. Everything else is a quiet offer below the painting.
function createFinish(React,path,{plural,scene,freedom,thoughts,title}){
  const h=React.createElement,{number,chapterOf,format}=path
  const div=(className,...children)=>h('div',{className},...children)
  return function Finish({id,repeated,proof=recallFirst.proof(id),note,again}){
    const c=chapterOf(id),done=path.completedLessons(),passed=c.ids.filter(x=>done.has(x)).length
    // On the developers' road the steps and the count belong to that road.
    const own=path.mine(),dev=own.dev&&own.ids.includes(id),steps=dev?own.ids:c.ids,at=dev?own.done:passed
    const whole=passed===c.ids.length,top=dev?own.finished:whole,next=path.after(id),heading=React.useRef(null)
    const talk=id>2?pilotChoices(id,ox[id].dialogue.length).length:0
    const short=(Wn.choices[id]||'').length<talk
    React.useLayoutEffect(()=>{
      window.scrollTo(0,0)
      heading.current?.focus({preventScroll:true})
    },[id])
    const [thought,words]=thoughts[c.id-1]
    // The talk is half of the lesson. Until the server agrees, the hands still have work.
    courseLab.useReceipt(id)
    const pending=top&&steps.filter(x=>courseLab.supports(x)&&!courseLab.credited(x)).length
    const duty=courseLab.supports(id)&&!courseLab.credited(id)?courseLab.duty(id):null
    const onward=next&&h('span',null,title(next)+', '+format(path.talk[next]))
    return div('tr-finish',
      h('section',{className:'tf-place',style:{'--scene':scene(c.id)},'aria-labelledby':'finish-title'},
        h('p',{className:'tf-where'},dev?'Linux для разработчика':'Глава '+c.id+'. '+c.title),
        h('h1',{id:'finish-title','data-lesson':id,ref:heading,tabIndex:-1},top?(pending?(dev?'Уроки маршрута пройдены':'Уроки главы пройдены'):dev?'Маршрут пройден':'Глава пройдена'):repeated?'Урок '+path.label(id)+' повторён':duty?'Тренажёр пройден':'Урок '+path.label(id)+' пройден'),
        h('p',{className:'tf-lead'},top?(pending?'Работ без подтверждения на сервере — '+pending+'.':dev?'Ты настроил сервер, нашёл причину сбоя и запустил сайт. Результаты проверок сохранились в разделе «Мой прогресс».':freedom[c.id-1]):title(id)),
        div('tf-proof',h('span',null,id===1?'Имя сервера в тренажёре':id===2?'Как создать папку и узнать её путь':'Пример решения самопроверки'),...proof.map(line=>h('code',{key:line},line))),
        h('ol',{className:'tf-steps','aria-label':'Пройдено '+at+' '+plural(at,'урок','урока','уроков')+(dev?' маршрута из ':' главы из ')+steps.length},
          ...steps.map(x=>h('li',{key:x,'data-done':done.has(x),'data-here':x===id,'aria-hidden':true}))),
        duty&&h('ul',{className:'tf-two','aria-label':'Две части урока'},
          h('li',{'data-done':true},h('i',{'aria-hidden':true},'✓'),short?'Самопроверка сдана':'Разбор пройден'),
          h('li',null,h('i',{'aria-hidden':true}),duty.label+': '+duty.title)),
        duty?.can&&id===3&&h('p',{className:'tf-later'},'Теперь соберём склад на linux-01. Это отдельный компьютер с Linux внутри твоего. DAYMAYR Lab включит его через VirtualBox и подключит терминал урока. Папки из тренажёра остаются в браузере.'),
        duty?.can?div('tf-act',h('a',{className:'tr-go',href:courseLab.href(id)},duty.go),h(studioUI.Next,{id,quiet:true,className:'tf-on'})):
          div('tf-act',h(studioUI.Next,{id}),onward),
        (duty||!!pending)&&h('p',{className:'tf-later'},
          !duty||duty.can?'Вернуться к практике позже можно через ':
            (duty.phone?'С телефона сервер не запустить.':'Для Lab нужен Mac с чипом Apple или Ubuntu либо Debian на x64.')+' Работа подождёт в разделе ',
          h('a',{href:'#/profile'},'«Мой прогресс»'),'.'),
        h('p',{className:'tf-saved'},h(accountUI.Saved))),
      note&&h('p',{className:'tf-note'},note),
      short&&h('p',{className:'tf-note'},'Самопроверка сдана, а разбор пройден не до конца. Он останется в уроке, вернуться можно в любой момент.'),
      h(reviewUI.AtFinish,{key:id,id,next:next&&h(studioUI.Next,{id})}),
      whole&&h('section',{className:'tf-thought','aria-label':'Мысль на привале'},h('h2',null,thought),h('p',null,words)),
      whole&&h(netUI.Before,{chapter:c.id+1}),
      h('section',{className:'tf-more','aria-label':'Продолжение урока'},
        h('h2',null,'К этому уроку'),
        !duty&&h(studioUI.OnServer,{id}),
        whole&&h(studioUI.Ticket,{c}),
        h(shopUI.Result,{id}),
        studioUI.related(id),
        again&&h('button',{type:'button',className:'tr-quiet',onClick:again},'Пройти урок ещё раз')))
  }
}
