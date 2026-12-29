// Every lesson ends on the same screen: the place you have reached, what you did
// by heart, one way on. Everything else is a quiet offer below the painting.
function createFinish(React,path,{plural,scene,freedom,thoughts,title}){
  const h=React.createElement,{number,chapterOf,format}=path
  const div=(className,...children)=>h('div',{className},...children)
  return function Finish({id,repeated,proof=[recallFirst.command(id),recallTasks[id].command],note,again}){
    const c=chapterOf(id),done=path.completedLessons(),passed=c.ids.filter(x=>done.has(x)).length
    const whole=passed===c.ids.length,next=path.after(id),heading=React.useRef(null)
    const talk=id>2?pilotChoices(id,ox[id].dialogue.length).length:0
    const short=(Wn.choices[id]||'').length<talk
    React.useLayoutEffect(()=>{
      window.scrollTo(0,0)
      heading.current?.focus({preventScroll:true})
    },[id])
    const [thought,words]=thoughts[c.id-1]
    return div('tr-finish',
      h('section',{className:'tf-place',style:{'--scene':scene(c.id)},'aria-labelledby':'finish-title'},
        h('p',{className:'tf-where'},'Глава '+c.id+'. '+c.title),
        h('h1',{id:'finish-title',ref:heading,tabIndex:-1},whole?'Глава пройдена':repeated?'Урок '+number(id)+' повторён':'Урок '+number(id)+' пройден'),
        h('p',{className:'tf-lead'},whole?freedom[c.id-1]:title(id)),
        div('tf-proof',h('span',null,'Самопроверка:'),...proof.map(line=>h('code',{key:line},line))),
        h('ol',{className:'tf-steps','aria-label':'Пройдено '+passed+' '+plural(passed,'урок','урока','уроков')+' главы из '+c.ids.length},
          ...c.ids.map(x=>h('li',{key:x,'data-done':done.has(x),'data-here':x===id,'aria-hidden':true}))),
        div('tf-act',h(studioUI.Next,{id}),next&&h('span',null,title(next)+', '+format(path.talk[next]))),
        h('p',{className:'tf-saved'},path.saved()?'Результат сохранён в этом браузере.':'Браузер не даёт сохранить результат. Он пропадёт, когда закроешь страницу.')),
      note&&h('p',{className:'tf-note'},note),
      short&&h('p',{className:'tf-note'},'Самопроверка сдана, а разбор пройден не до конца. Он останется в уроке, вернуться можно в любой момент.'),
      whole&&h('section',{className:'tf-thought','aria-label':'Мысль на привале'},h('h2',null,thought),h('p',null,words)),
      whole&&h(netUI.Before,{chapter:c.id+1}),
      h('section',{className:'tf-more','aria-label':'По желанию'},
        h('h2',null,'Можно ещё'),
        h(studioUI.OnServer,{id}),
        whole&&h(studioUI.Ticket,{c}),
        h(reviewUI.LessonLink,{id}),
        h(shopUI.Result,{id}),
        studioUI.related(id),
        again&&h('button',{type:'button',className:'tr-quiet',onClick:again},'Пройти урок ещё раз')))
  }
}
