import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as model from '../school/play-lessons.mjs'

// Inspect the rendered guide and terminal together, including after a reload.
const source=readFileSync(new URL('../school/play.js',import.meta.url),'utf8')
export function practiceSession(id,name,initial){
  const bookmark=model.playLessons[id].steps.findIndex(s=>s.name===name)
  assert.ok(bookmark>=0)
  const storage=new Map()
  let slots=[],index,screen
  const P={
    createElement:(type,props,...children)=>({type,props,children}),
    useState(initial){
      const i=index++
      if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial
      return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]
    },
    useRef(current){return slots[index++]??={current}},
    useEffect(){},useMemo:f=>f()
  }
  const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
  const globals={...model,P,localStorage,courseLab:{canInstall:false},BE:x=>x,viewSettings:{address:x=>x}}
  const {PlayLesson:render,playBook}=Function(...Object.keys(globals),source+'\nreturn {PlayLesson,playBook}')(...Object.values(globals))
  if(initial)playBook.save(id,{n:bookmark,start:model.playState(model.playLessons[id],bookmark),state:initial,log:[]})
  const terminal=()=>screen.props.terminal.props
  const controls=()=>screen.children[0].children
  function draw(){
    index=0
    screen=render({id,bookmark,field:{current:null},save(){}})
    return {
      ...terminal(),step:screen.props.name,advanced:screen.props.step-bookmark,last:terminal().log.at(-1),
      example:controls().find(c=>c?.props?.step)?.props.step.cmd,
      text:controls().filter(c=>c?.type==='p').flatMap(c=>c.children).join(' ')
    }
  }
  draw()
  return {
    send(line){terminal().run(line);return draw()},
    saved:()=>playBook.read(id,model.playLessons[id]),
    reload(){slots=[];return draw()},
    click(label){
      const items=controls().flatMap(c=>c?.props?.className==='sc-links'?c.children:[c])
      items.find(c=>c?.children?.[0]===label).props.onClick()
      return draw()
    }
  }
}
