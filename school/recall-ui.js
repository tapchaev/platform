function createRecallUI(React,exercises){
  const h=React.createElement
  function Prompt({id,input,update}){
    const {task,insert,command}=exercises[id]
    const placement=React.useRef(null)
    React.useLayoutEffect(()=>{
      if(!placement.current)return
      const {field,caret}=placement.current
      placement.current=null
      field.focus()
      field.setSelectionRange(caret,caret)
    },[input])
    function add(event){
      const field=event.currentTarget.closest('.workbench').querySelector('textarea')
      const a=field.selectionStart,b=field.selectionEnd
      const left=input.slice(0,a),right=input.slice(b)
      const prefix=left+(/\S$/.test(left)?' ':'')+insert
      const pathFirst=command.startsWith(insert)
      const pad=!left&&!pathFirst?' ':''
      const value=pad+prefix+(/^\S/.test(right)?' ':'')+right
      if(input===value){field.focus();return}
      placement.current={field,caret:left||pathFirst?prefix.length:0}
      update(value)
    }
    return h('div',{className:'practicePrompt recall-task'},
      h('small',null,'Самопроверка · симулятор Linux'),
      h('div',{id:'recall-task'},viewSettings.address(task)),
      insert&&h('button',{className:'recall-insert',type:'button',onClick:add,
        title:insert},'＋ Вставить '+(insert.startsWith('http')||!insert.includes('/')?'адрес':'путь'),
        !task.includes(insert)&&h('code',null,insert)))
  }
  function Feedback({id,passed,log}){
    const ex=exercises[id]
    const [stage,set]=React.useState(0)
    const output=React.useRef(null)
    React.useLayoutEffect(()=>{
      if(!log&&!stage)return
      const node=output.current
      const target=passed?node.nextElementSibling:stage?node.previousElementSibling.previousElementSibling:node
      target?.scrollIntoView({block:'nearest',inline:'nearest'})
    },[log,passed,stage])
    React.useEffect(()=>{if(passed)set(0)},[passed])
    const panel='recall-help-'+id
    const hint=(level,label)=>h('button',{type:'button','aria-controls':panel,
      'aria-expanded':stage===level,onClick:()=>set(stage===level?0:level)},label)
    const saved=log==='Черновик сохранён в этом браузере.'||log==='Сохранение недоступно. Скачай файл.'
    const error=log&&!saved&&!passed
    return h(React.Fragment,null,
      !passed&&h(LessonHelp,null,h('div',{className:'tips recall-tips'},
        hint(1,'Намекни'),hint(2,'Ещё подсказка'),hint(3,'Покажи решение'))),
      h('div',{className:'recall-panel',id:panel,hidden:!stage||passed,'aria-live':'polite'},
        stage===3?h('code',null,ex.command):stage===2?ex.more:stage===1?ex.hint:null,
        stage!==0&&!passed&&h('button',{onClick:()=>set(0),'aria-label':'Скрыть подсказку'},'×')),
      h('div',{className:'consoleTitle'},'Консоль'),
      h('div',{className:'recall-log',ref:output,role:'status','aria-live':'polite'},
        error?h('p',{className:'recall-retry'},log):
        h('pre',null,log||'Введи команду по памяти и нажми Enter.'),
        passed&&h('p',{className:'recall-done'},h('b',null,'✓ Аслан  '),ex.success)))
  }
  return {Prompt,Feedback}
}
