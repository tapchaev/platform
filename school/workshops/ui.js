// Two views of the same exercise. A row changes only when the model changes.
function WorkPanels({lesson,state,old}){
  const h=P.createElement,before=lesson.panels(old),pair=P.useRef(null)
  P.useLayoutEffect(()=>{
    for(const panel of pair.current.querySelectorAll('.sc-page')){
      const changes=panel.querySelectorAll('[data-new=true]')
      if(!changes.length)continue
      const {top,bottom}=panel.getBoundingClientRect()
      const a=changes[0].getBoundingClientRect(),b=changes[changes.length-1].getBoundingClientRect()
      if(b.bottom>bottom)panel.scrollTop+=b.bottom-bottom+5
      else if(a.top<top)panel.scrollTop+=a.top-top-5
    }
  },[state])
  return h('div',{className:'sc-pair',ref:pair},lesson.panels(state).map(([title,rows],i)=>
    h(PlayWindow,{key:i,place:title},h('dl',{className:'sc-status','aria-label':title},
      rows.map(([name,value,bad],j)=>{
        const was=before[i]?.[1].find(row=>row[0]===name)
        return h('div',{key:j,'data-bad':!!bad,'data-new':!was||was[1]!==value},
          h('dt',null,name),h('dd',null,value))
      })))))
}
// Some lessons use an appliance's settings panel or a short configuration file.
function WorkForm({step,field,run,state,error,log}){
  const previous=log.at(-1)
  const values=typeof step.values==='function'?step.values(state):step.values
  const h=P.createElement,[invalid,warn]=P.useState('')
  P.useLayoutEffect(()=>{if(matchMedia('(hover:hover)').matches)field.current?.focus({preventScroll:true})},[])
  const last=P.useRef(null)
  function submit(e){
    e.preventDefault()
    const inputs=[...e.currentTarget.querySelectorAll('input')]
    const entered=inputs.map(input=>input.value.trim())
    const bad=inputs.find(input=>input.value.includes('|'))
    // An accepted answer replaces this form. On error, keep editing the
    // incomplete field, or the last one the learner touched.
    if(bad){bad.focus();return warn('Убери знак «|». Каждое значение вводи в своём поле.')}
    warn('')
    const key=run(entered.join('|'))
    if(key===undefined)return
    const target=inputs.find(el=>el.name===key)||inputs.find(el=>!el.value.trim())||last.current||inputs[0]
    target.focus({preventScroll:true})
  }
  const examples=step.cmd.split('|')
  // Skip prefilled service fields. An incorrect initial setting is itself a task.
  const first=step.groups&&values?Math.max(0,examples.findIndex((v,i)=>v!==values[i])):0
  const fields=step.form.map(([key,label,placeholder],i)=>h('label',{key,'data-long':examples[i].length>23},label,
    h('input',{name:key,defaultValue:values?.[i]??'',ref:i===first?field:null,placeholder:placeholder||'',maxLength:200,autoCapitalize:'off',spellCheck:false})))
  return h('form',{className:'sc-config',onSubmit:submit,onInput:e=>last.current=e.target,
    onFocus:e=>{if(e.target.tagName==='INPUT')field.current=e.target},autoComplete:'off'},
    previous?.out&&h('details',{className:'sc-previous',open:true},
      h('summary',null,previous.ask?previous.cmd:'Последний ответ терминала'),h('pre',null,previous.out)),
    log.length>1&&h('details',{className:'sc-previous'},
      h('summary',null,'История терминала'),
      h('pre',{tabIndex:0},log.map(l=>[l.at+(l.ask?'':'$ ')+l.cmd,l.out].filter(Boolean).join('\n')).join('\n'))),
    step.groups?step.groups.map(([start,name],i)=>h('fieldset',{key:start},
      h('legend',null,name),fields.slice(start,step.groups[i+1]?.[0]))):fields,
    h('p',{role:'status'},(invalid||error)&&BE(invalid||error)),
    h('button',{type:'submit',className:'sc-go'},'Применить'))
}
// Use the very same examples as the lesson. The older case study has
// separate starting conditions. Keep it optional, with a clear boundary.
function WorkNotes({id,field}){
  const h=P.createElement,[open,show]=P.useState(false),[archive,read]=P.useState(false)
  const lesson=playLessons[id]||workshopLessons[id]
  function resume(e){
    const notes=e.currentTarget.closest('.sc-reference'),screen=notes.closest('main').querySelector('.sc-play')
    notes.open=false
    const target=field.current||screen.querySelector('.sc-guide .sc-go')
    target?.focus({preventScroll:true})
    screen.querySelector('.sc-instruction h2').scrollIntoView({block:'start'})
  }
  return h('details',{className:'sc-reference',onToggle:e=>{
    show(e.currentTarget.open)
    if(!e.currentTarget.open)read(false)
  }},
    h('summary',null,'Конспект с объяснениями'),
    open&&h('div',null,
      lesson.steps.map((s,i)=>h('section',{key:i},h('b',null,i+1+'. '+s.name),
        h('p',null,BE(viewSettings.address(s.text))),
        s.help==='show'&&h(PlayExample,{step:s}))),
      h('details',{className:'sc-archive',onToggle:e=>read(e.currentTarget.open)},
        h('summary',null,'Другой пример из архива'),
        h('p',null,'Это отдельная задача. У неё свои пользователи, файлы и настройки. Для текущего урока используй разбор выше.'),
        archive&&ox[id].dialogue.map((t,i)=>h('section',{key:i,'data-who':t.role},
          h('b',null,t.role==='teacher'?'Аслан':'Ученик'),h(t.role==='teacher'?studioUI.Talk:studioUI.Reply,{text:vx(t.text)})))),
      h('button',{className:'sc-hint',type:'button',onClick:resume},'Вернуться к заданию')))
}

// The first answer survives a reload in this tab. The last one earns credit via
// the same checker as before. Opening help never changes progress.
function WorkCheck({id,title,back,replay,finish,field,checked}){
  const h=P.createElement,[action]=ri(),next=P.useRef(null),misses=P.useRef(0)
  const [lines,write]=P.useState([]),[error,tell]=P.useState(''),[hint,help]=P.useState(0),[answer,pass]=P.useState(''),[busy,wait]=P.useState(false)
  const first=recallFirst.open(id),tasks=[recallFirst.current(id),recallTasks[id]].filter(Boolean)
  const index=first?0:tasks.length-1,task=tasks[index],done=!!answer
  const prompt=recallFirst.prompt(id)
  P.useEffect(()=>{if(done)next.current?.focus({preventScroll:true})},[done])
  async function submit(raw,complete=false){
    const command=raw.trim()
    if(busy||!command)return
    if(command==='clear'&&!complete){field.current.value='';write([]);tell('');return}
    wait(true)
    const append=(out,bad=false)=>write(prev=>prev.concat({cmd:command,at:task.editor?task.editor+' › ':prompt,ask:!!task.editor,out,bad}).slice(-30))
    try{
      const data=await action({url:complete?'complete':'run',id,command}).unwrap()
      if(complete){recallFirst.reset(id);finish(data.xp);return}
      append(data.first?data.output:recallFirst.output(id,data.output))
      tell('');misses.current=0
      if(!data.first||!recallFirst.open(id))help(0)
      if(!data.first){pass(command);checked?.()}
    }catch(e){
      const msg=e.data?.error||'Не удалось проверить. Попробуй ещё раз.'
      const [out,note]=msg.includes('Аслан · ')?msg.split(/\n?Аслан · /):['',msg]
      if(!complete)append(out||'Не выполнено в тренажёре',true)
      tell(note)
      misses.current++
      if(misses.current>=2)help(n=>Math.max(n,misses.current>=4?2:1))
    }finally{wait(false)}
  }
  function insert(){
    const input=field.current,a=input.selectionStart,b=input.selectionEnd
    const pad=!a&&!task.command.startsWith(task.insert)
    input.setRangeText((pad||/\S$/.test(input.value.slice(0,a))?' ':'')+task.insert+(/^\S/.test(input.value.slice(b))?' ':''),a,b,'end')
    if(pad)input.setSelectionRange(0,0)
    input.focus({preventScroll:true})
  }
  const link=(text,onClick)=>h('button',{type:'button',className:'sc-hint',onClick,disabled:busy},text)
  return h(PlayScreen,{id,title,hint,busy,stage:done?'checked':'check',step:done?tasks.length:index,count:tasks.length,
    name:done?'Самопроверка пройдена':'Самопроверка · '+(index+1)+' из '+tasks.length,
    mood:done?'ok':error?'miss':'wait',word:done?'да':'',
    view:h('div',{className:'sc-checks','aria-live':'polite'},
      h('p',null,done?'Самопроверка засчитана':index?'Первое задание выполнено':'Тренажёр · попробуй по памяти'),
      tasks.slice(0,done?tasks.length:index).map((t,i)=>h('div',{key:i,'data-done':true},
        h('b',null,'✓ '+(i+1)),h('p',null,BE(t.success))))),
    terminal:h(PlayTerminal,{id:'sc-check',field,prompt,editor:task.editor,log:lines,error,busy:busy||done,run:submit})},
    done?h('button',{className:'sc-go',type:'button',ref:next,disabled:busy,onClick:()=>submit(answer,true)},'К итогам'):
    h(P.Fragment,null,h('p',{id:'recall-task'},BE(viewSettings.address(task.task))),
      task.sample&&h('pre',{className:'sc-sample'},task.sample),
      hint>0&&h('p',{className:'sc-alone'},BE(viewSettings.address(task.hint))),
      hint>1&&h(P.Fragment,null,h('p',{className:'sc-alone'},BE(viewSettings.address(task.more))),h(PlayCommand,{input:'sc-check'},task.command)),
      h('div',{className:'sc-links'},
        hint<2&&link(hint?(task.editor?'Показать строку':'Показать команду'):'Подсказка',()=>{help(hint+1);field.current?.focus({preventScroll:true})}),
        task.insert&&link('Вставить '+task.insert,insert),
        link(replay?'Повторить разбор с начала':'К разбору',back))))
}
