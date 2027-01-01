// Render the local lesson functions and fire their handlers. No browser, Lab,
// build or terminal commands are started by these tests.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lessons,place,labStart,labStop,shopSetup,shopRoads} from '../school/net/lessons.mjs'
import {createNetBook,run,begin,advance,seat,netTraining} from '../school/net/engine.mjs'
import {explain,explainer,layers} from '../school/net/words.mjs'
import {lessons as application} from '../school/app/lessons.mjs'
import {words} from '../school/app/words.mjs'

const read=f=>readFileSync(new URL('../school/'+f,import.meta.url),'utf8')
const play=read('play.js')
const {createNetUI,retainNetworkCheck}=new Function('netTraining','P','BE','PlayFace','$x','strictUI','reviewUI','requestAnimationFrame',
  play.slice(play.indexOf('function PlayCommand'),play.indexOf('function PlayFolders'))+
  '\n'+read('net/scenes.js')+'\n'+read('net/ui.js')+'\nreturn {createNetUI,retainNetworkCheck}')(netTraining,react(),x=>x,()=>null,()=>({id:screen}),{Frame:({children})=>children,scene:id=>'scene'+id,Top:({href,go})=>react().createElement('a',{href},go)},{AtFinish:()=>null},fn=>{frame=fn})
let screen,frame
function react(){
  let id=0
  return {
    useId:()=>'panel-'+(++id),
    createElement(type,props,...children){
      props={...props,children:children.length===1?children[0]:children}
      if(typeof type==='function')return type(props)
      if(!type)return children
      // Like HTMLInputElement.value, the mock keeps recalled text as a string.
      let value=''
      const node={type,props,get value(){return value},set value(text){value=String(text)}}
      if(props.ref)props.ref.current=node
      return node
    },
    useState:value=>[typeof value==='function'?value():value,()=>{}],
    useRef:current=>({current}),useLayoutEffect(){},useEffect(){}
  }
}
function flatten(el){
  if(el==null)return []
  if(Array.isArray(el))return el.flatMap(flatten)
  if(typeof el!=='object')return []
  return [el,...flatten(el.props.children)]
}
function render(l,start){
  const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}
  const book=createNetBook(lessons,storage)
  screen=l.id
  book.keep(l,start)
  // Keep the lesson's state and refs between a handler and the next render.
  const React=react(),hooks=[]
  let cursor
  React.useState=initial=>{
    const i=cursor++
    if(!(i in hooks))hooks[i]=typeof initial==='function'?initial():initial
    return [hooks[i],next=>{hooks[i]=typeof next==='function'?next(hooks[i]):next}]
  }
  React.useRef=current=>hooks[cursor++]??={current}
  const ui=createNetUI(React,{lessons,place,labStart,labStop,shopSetup,shopRoads},
    {run,begin,advance,seat,explain,layers},book,{key:'net',name:'Сети руками',list:'#/net',machine:'Главная машина'})
  const redraw=()=>{cursor=0;return controls(l,book,flatten(ui.Page()),redraw)}
  return redraw()
}
function controls(l,book,elements,redraw){
  const ids=elements.map(e=>e.props.id).filter(Boolean)
  assert.equal(new Set(ids).size,ids.length,l.title)
  for(const field of elements.filter(e=>e.type==='input'))assert(elements.some(e=>e.type==='label'&&e.props.htmlFor===field.props.id))
  const find=key=>elements.find(e=>e.props.id===key||e.props.className===key)
  const move=id=>elements.find(el=>el.props['data-move']===id)
  const submit=raw=>{
    const form=elements.find(e=>e.type==='form'),field=find('net-command')||find('net-ack')
    field.value=raw
    form.props.onSubmit({preventDefault(){},currentTarget:{elements:{ack:field}}})
  }
  const click=text=>elements.find(e=>e.type==='button'&&e.props.children===text).props.onClick()
  return {find,move,submit,click,elements,redraw,restore:()=>book.restore(l),count:book.count}
}
for(const [i,l] of lessons.entries())test('UI · '+(i+1)+' · каждое действие доступно, закрыть можно только решённый финал',()=>{
  let s=netTraining.start(l)
  for(let turn=0;turn<100;turn++){
    const step=l.steps[s.step],ui=render(l,s)
    const where=l.id+' / '+s.step+' / '+s.actions.length
    assert(ui.find('sc nx'),where)
    assert(ui.find('sc-desk')&&ui.find('sc-guide')&&ui.find('sc-win'),where)
    assert.equal(ui.find('net-heading').props.children,step.title)
    assert.equal(!!ui.find('sc-go'),s.won,where)
    if(s.won){
      ui.find('sc-go').props.onClick()
      if(step.final){assert.equal(ui.count(),1);return}
    }else{
      const beat=netTraining.beat(step,s)
      if(beat){
        assert(ui.find('net-command'),where)
        if(step.recall)assert(!ui.find('sc-cmd'),where)
        ui.submit(beat.cmd)
      }else{
        const task=netTraining.task(l,s)
        if(task.input)ui.submit(task.answer)
        else{
          const id=task.answer==='*'?task.options[0][0]:task.answer
          const choice=ui.move(id)
          assert.equal(choice?.type,'button',where+' · '+id)
          assert.equal(choice.props.type,'button')
          choice.props.onClick()
        }
      }
    }
    const next=ui.restore()
    assert(!next.error,where)
    assert(next.step>s.step||next.actions.length>s.actions.length,where)
    assert.equal(ui.count(),0)
    s=next
  }
  assert.fail('Повторяющийся шаг')
})

test('Сеть · наблюдение доступно до вывода, пройденные уровни больше не нажимаются',()=>{
  function view(number,step,...actions){
    const l=lessons[number-1]
    let s=netTraining.start(l,step-1)
    for(const action of actions)s=netTraining.beat(l.steps[s.step],s)?run(l,s,action):netTraining.move(l,s,action)
    const ui=render(l,s)
    const text=flatten(ui.find('nx-board')).map(el=>el.props.children).filter(v=>typeof v==='string').join(' ')
    return {...ui,text}
  }
  const ladder=view(2,6)
  assert(!ladder.move('5')&&ladder.move('6')&&ladder.move('7'))
  assert.doesNotMatch(view(5,10).text,/DOWN/)
  assert.match(view(5,10,'bridge link').text,/br-sklad · DOWN/)
  const access=view(8,6,'8443','local','check')
  assert.match(access.text,/8443.*5432/)
  assert(access.move('ok')&&!access.find('sc-go'))
  assert.match(view(9,5).text,/Ответ на 10\.0\.2\.254:48182/)
  assert.match(view(9,5,'10.0.1.2').text,/Ответ на 10\.0\.2\.254:38182/)
  const recordings=view(11,6,...lessons[10].steps.at(-1).do.map(b=>b.cmd))
  assert.match(recordings.text,/cap\.pcap .*DAYMAYR-TEST.*web\.pcap/)
  assert.doesNotMatch(recordings.text,/Открытый обмен|Метка не видна/)
  assert.match(view(15,2,'TCP','TLS').text,/https:\/\/shop\.lab\/coat/)
  assert.match(view(15,4,'name','time').text,/shop\.lab\/coats-old/)
})

test('1 · путь заказа на первом участке заканчивается у шлюза, до витрины идёт пакет',()=>{
  const l=lessons[0],mac=netTraining.start(l,4)
  const wrong=netTraining.move(l,mac,'site')
  assert.match(wrong.error,/IP.*пакет/)
  assert(!wrong.trip)
  const frame=netTraining.move(l,wrong,'router')
  assert.equal(frame.trip,'pc router')
  const service=netTraining.move(l,netTraining.next(l,frame),'443')
  assert.equal(service.trip,'pc router site router pc')
})

test('1 · путь заказа различает поиск адреса, кадр у шлюза, запрос на сервере и чек на кассе',()=>{
  const l=lessons[0],start=netTraining.start(l,6)
  let ui=render(l,start)
  assert(!ui.find('ns-talk')&&!ui.find('nx-route'))
  ui.move('2').props.onClick()
  ui=ui.redraw()
  assert.match(ui.find('nx-error').props.children,/адрес|IP/)
  assert.deepEqual(ui.restore().moves,[])
  const rows=[/DNS.*IP сервера/i,/шлюз.*кадр/i,/сервер.*запрос/i,/касса.*чек/i]
  for(const [i,pattern] of rows.entries()){
    ui.move(String(i)).props.onClick()
    ui=render(l,ui.restore())
    assert(!ui.find('ns-talk')&&!ui.move(String(i)))
    const list=ui.find('nx-route')
    assert.equal(list.type,'ol')
    const events=flatten(list).filter(el=>el.type==='li')
    assert.equal(events.length,i+1)
    assert.match(events.at(-1).props.children,pattern)
    if(i===0){
      ui.move('2').props.onClick()
      ui=ui.redraw()
      assert.match(ui.find('nx-error').props.children,/сосед|шлюз|подсет/)
    }
    if(i===1)assert.match(ui.find('nx-note').props.children,/MAC шлюза.*IP сервера/)
  }
  assert(ui.find('sc-go'))
  for(const [index,n] of [[6,3],[11,2]]){
    const lesson=lessons[index]
    assert(render(lesson,netTraining.start(lesson,n)).find('ns-talk'))
  }
})

test('Enter исполняет введённую строку, стрелки работают только с текущей историей, Tab свободен',()=>{
  const l=lessons[2]
  let ui=render(l,netTraining.start(l))
  ui.submit('hostname')
  assert.equal(ui.restore().step,1)
  let s=netTraining.start(l,l.steps.length-1)
  const key=(ui,key)=>{
    let prevented=false
    const input=ui.find('net-command')
    input.props.onKeyDown({key,preventDefault(){prevented=true}})
    return [input.value,prevented]
  }
  ui=render(l,s)
  assert.deepEqual(key(ui,'ArrowUp'),['',true])
  ui.submit('ping -c5 10.0.0.3')
  s=ui.restore()
  ui=render(l,s)
  assert.deepEqual(key(ui,'ArrowUp'),['ping -c5 10.0.0.3',true])
  assert.deepEqual(key(ui,'Tab'),['ping -c5 10.0.0.3',false])
  assert.deepEqual(key(ui,'ArrowDown'),['',true])
  ui.submit('ping -c 5 10.0.0.2')
  ui=render(l,ui.restore())
  assert(!ui.find('net-command'))
  assert(ui.move('10.0.0.3')&&!ui.find('sc-go'))
})

function arrow(input,key){
  input.props.onKeyDown({key,preventDefault(){}})
  return input.value
}
function resetInput(ui,l,start){
  // The mock creates fresh nodes on every render. Check the React key too:
  // without a remount the terminal would retain its private draft and cursor.
  const key=ui.find('sc-desk').props.key
  frame=null
  ui.click('Вернуть шаг к началу')
  const clean=ui.redraw(),desk=clean.find('sc-desk')
  assert.notEqual(desk.props.key,key,l.title)
  assert.deepEqual(clean.restore(),start)
  const command=clean.find('net-command'),field=command||clean.find('net-ack')
  let focused=false
  field.focus=()=>{focused=true}
  field.scrollIntoView=()=>{}
  desk.querySelector=q=>q.includes('#net-ack')?clean.find('net-ack'):null
  frame()
  assert(focused)
  assert.equal(field.value,'')
  if(command){
    const prompt=clean.elements.find(e=>e.props.htmlFor==='net-command')
    assert.equal(prompt.props.children,'student@'+(seat(l,start)||'main')+':~$')
    assert.equal(arrow(command,'ArrowDown'),'')
    assert.equal(arrow(command,'ArrowUp'),'')
    clean.submit(command.value)
    assert.deepEqual(clean.restore(),start)
  }else{
    assert(field.props.required)
    assert.match(clean.find('net-prompt').props.children,/SYN 7200/)
  }
  return clean
}
for(const [number,count] of [[3,1],[4,3],[5,2],[6,2],[7,1],[9,2],[10,3],[11,1],[13,1],[14,2],[14,3]]){
  test(number+' · явный сброс после действия № '+count+' возвращает фокус в пустое поле первого задания',()=>{
    const l=lessons[number-1],step=l.steps.at(-1),start=netTraining.start(l,l.steps.length-1)
    let s=start
    for(let i=0;i<count;i++)s=step.do?run(l,s,step.do[i].cmd):netTraining.move(l,s,'7201')
    assert.equal(s.actions.length,count)
    const ui=render(l,s),command=ui.find('net-command')
    if(command){
      command.value=step.do[count].cmd
      if(number===3)assert.equal(arrow(command,'ArrowUp'),step.do[0].cmd)
    }else ui.find('net-ack').value=number===7?'7238':'17'
    resetInput(ui,l,start)
  })
}

test('3 · явный сброс убирает личный ввод, но оставляет исходную строку Аслана',()=>{
  const l=lessons[2],sample=l.steps[2].typo,own=sample.replace('pong','pung')
  let ui=render(l,netTraining.start(l,2))
  assert.equal(arrow(ui.find('net-command'),'ArrowUp'),sample)
  ui.submit(own)
  ui=ui.redraw()
  assert.equal(arrow(ui.find('net-command'),'ArrowUp'),own)
  ui.click('Вернуть шаг к началу')
  ui=ui.redraw()
  const field=ui.find('net-command')
  assert.equal(field.value,'')
  assert.equal(arrow(field,'ArrowUp'),sample)
  ui.submit(field.value.replace('pong','ping'))
  assert(ui.restore().won)
})

test('обычная опечатка и подсказка оставляют строку для правки, явный сброс очищает и историю',()=>{
  const l=lessons[2],start=netTraining.start(l,l.steps.length-1),typo='pong -c 5 10.0.0.2'
  let ui=render(l,start)
  const key=ui.find('sc-desk').props.key
  ui.submit(typo)
  ui=ui.redraw()
  assert.equal(ui.find('sc-desk').props.key,key)
  assert.equal(arrow(ui.find('net-command'),'ArrowUp'),typo)
  ui.click('Подсказка')
  ui=ui.redraw()
  assert.equal(ui.find('sc-desk').props.key,key)
  const input=ui.find('net-command')
  input.value='черновик'
  assert.equal(arrow(input,'ArrowUp'),typo)
  ui=resetInput(ui,l,start)
  ui.submit(typo)
  ui=ui.redraw()
  const recalled=arrow(ui.find('net-command'),'ArrowUp')
  ui.submit(recalled.replace('pong','ping'))
  assert.deepEqual(ui.restore().done,[0])
  resetInput(ui.redraw(),l,start)
})

test('повторная проверка в схеме находит эквивалентную кнопку и не крадёт фокус диалога',()=>{
  let focus='',dialog=false
  const old={dataset:{test:'client'}}
  const buttons=['old','client','address'].map(test=>({dataset:{test},focus(){focus=test}}))
  const shadowRoot={querySelector:q=>q==='dialog[open]'&&dialog,querySelectorAll:()=>buttons}
  const event={currentTarget:{shadowRoot},composedPath:()=>[{},old,{}]}
  retainNetworkCheck(event)
  assert.equal(focus,'client')
  focus='close';dialog=true
  retainNetworkCheck(event)
  assert.equal(focus,'close')
  assert(!read('net/ui.js').includes("e.key==='Tab'"))
})

test('школа приложений сохраняет свой экран, команды, объяснения и отдельное хранилище',()=>{
  const own=explainer(words)
  const mem=new Map(),book=createNetBook(application,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)},'cyborg.linux.app.v1')
  const ui=createNetUI(react(),{lessons:application,place:id=>id},{run,begin,advance,seat,explain:own,layers},book,{key:'app'})
  for(const lesson of application){
    screen=lesson.id
    const tree=flatten(ui.Page())
    assert(tree.some(el=>el.type==='h1'&&el.props.children===lesson.title))
    assert(!tree.some(el=>el.props['data-lesson']||el.props.id==='net-command'))
    let state=begin()
    for(const step of lesson.steps){
      for(const beat of step.do||[]){
        assert.equal(own(beat.cmd).map(([part])=>part).join(' '),beat.cmd)
        state=run(lesson,state,beat.cmd)
      }
      if(step.do)assert(state.won,step.title)
      state=advance(state)
    }
    book.finish(lesson.id)
  }
  assert.deepEqual([...mem.keys()],['cyborg.linux.app.v1'])
})
