// The field with the typed command is gone. The next Enter must press the reply.
function focusReply(panel){
  requestAnimationFrame(()=>{
    if(document.activeElement===document.body)
      // A guess takes the focus as a group: a ring on the first answer looks like a tip.
      panel()?.querySelector('.guess,.responses button,.pilot-send,.pilot-next,.reader-try')?.focus({preventScroll:true})
  })
}
// Keep the conversation in the DOM. Only an incoming answer waits for delivery.
// The course owns the actual dialogue, chapter progress and bookmarks.
function useChatHistory(log, revision, whole=false) {
  const [delivery,setDelivery]=P.useState(null)
  const [nav,setNav]=P.useState({canScroll:false,up:false,down:false,unread:false})
  const follow=P.useRef(true),top=P.useRef(0),saved=P.useRef(0),lastMode=P.useRef(whole)
  const ticket=P.useRef(null),timer=P.useRef(null),keyboard=P.useRef(false)
  const typing=!!delivery?.typing&&!whole
  const stop=()=>{clearTimeout(timer.current);ticket.current=null;setDelivery(null)}
  P.useEffect(()=>()=>clearTimeout(timer.current),[])
  function send(cut){
    if(ticket.current)return false
    keyboard.current=document.activeElement?.matches('button:focus-visible,#pilot-type')
    const token={cut,typing:true}
    ticket.current=token
    setDelivery(token)
    timer.current=setTimeout(()=>{
      if(ticket.current!==token)return
      ticket.current=null
      setDelivery({cut,typing:false})
    },1100)
    return true
  }
  function position(){
    const node=log.current
    if(!node?.clientHeight)return
    const max=node.scrollHeight-node.clientHeight
    const up=node.scrollTop>2,down=max-node.scrollTop>24
    // A scroll up during typing means the reader is checking an older answer.
    if(!down)follow.current=true
    else if(node.scrollTop<top.current-2)follow.current=false
    top.current=node.scrollTop
    setNav(old=>{
      const unread=old.unread&&down
      return old.canScroll===(max>24)&&old.up===up&&old.down===down&&old.unread===unread?
        old:{canScroll:max>24,up,down,unread}
    })
  }
  function scroll(y,smooth=false){
    const node=log.current
    if(!node)return
    const target=Math.min(node.scrollHeight-node.clientHeight,Math.max(0,y))
    const nearby=Math.abs(target-node.scrollTop)<node.clientHeight*2
    node.scrollTo({top:target,behavior:smooth&&nearby&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'})
    position()
  }
  function latest(smooth=false){
    const node=log.current
    if(!node)return
    const turns=node.querySelectorAll('.turn.learner,.pilot-turn.student')
    const last=turns[turns.length-1]
    if(!last){scroll(0);return}
    const answer=last.nextElementSibling
    // If the whole reply won't fit, keep its first line and command visible.
    const anchor=answer&&node.scrollHeight-last.offsetTop>node.clientHeight?
      Math.min(answer.offsetTop-12,last.offsetTop+last.offsetHeight):node.scrollHeight
    scroll(anchor,smooth)
  }
  P.useLayoutEffect(()=>{
    const node=log.current
    if(!node)return
    node.addEventListener('scroll',position,{passive:true})
    const wheel=e=>{if(e.deltaY<0)follow.current=false}
    node.addEventListener('wheel',wheel,{passive:true})
    const resize=typeof ResizeObserver==='function'?new ResizeObserver(position):null
    resize?.observe(node)
    const details=()=>position()
    node.addEventListener('toggle',details,true)
    return ()=>{
      node.removeEventListener('scroll',position)
      node.removeEventListener('wheel',wheel)
      node.removeEventListener('toggle',details,true)
      resize?.disconnect()
    }
  },[log])
  P.useLayoutEffect(()=>{
    const node=log.current
    if(!node?.clientHeight)return
    if(lastMode.current!==whole){
      lastMode.current=whole
      scroll(whole?0:saved.current)
      return
    }
    if(whole)return
    if(!delivery){latest();return}
    if(!follow.current){
      if(!typing)setNav(n=>({...n,unread:true,canScroll:true,down:true}))
      position()
      return
    }
    if(typing)scroll(node.scrollHeight,true)
    else {
      latest(true)
      if(keyboard.current&&document.activeElement===document.body){
        node.parentElement.querySelector('.guess,.responses button,.pilot-send,.pilot-next,.reader-try')?.focus({preventScroll:true})
      }
    }
  },[revision,whole,delivery])
  // Clearing the unread label can change the toolbar height on a narrow device.
  // Read the new scroll boundary after React has committed that change.
  const pendingJump=P.useRef(false)
  P.useLayoutEffect(()=>{
    if(!pendingJump.current||nav.unread||!log.current)return
    pendingJump.current=false
    scroll(log.current.scrollHeight,true)
  },[nav.unread])
  const jump=()=>{
    follow.current=nav.down
    if(nav.down&&nav.unread){
      pendingJump.current=true
      setNav(n=>({...n,unread:false}))
    }else scroll(nav.down?log.current.scrollHeight:0,true)
    log.current.focus({preventScroll:true})
  }
  return {typing,cut:delivery?.cut,send,stop,nav,jump,
    remember:()=>{saved.current=log.current?.scrollTop||0},
    section:element=>{
      if(!element)return
      follow.current=true
      scroll(element.offsetTop-12)
    }}
}
function ChatJump({history}){
  const h=P.createElement,{nav}=history
  if(!nav.canScroll)return null
  const title=nav.unread?'Новый ответ':nav.down?'Вниз, к последнему сообщению':'В начало переписки'
  return h('button',{type:'button',className:'chat-jump'+(nav.unread?' unread':''),
    title,'aria-label':title,onClick:history.jump},
    h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.9,
      'aria-hidden':true,style:{transform:nav.down?'none':'rotate(180deg)'}},
      h('path',{d:'M12 3v14m-6-6 6 6 6-6M5 21h14',strokeLinecap:'round',strokeLinejoin:'round'})),
    h('span',null,nav.unread?'Новый ответ':nav.down?'Вниз':'В начало'))
}
function ChatTyping(){
  const h=P.createElement
  return h('div',{className:'chat-typing',role:'status','aria-live':'polite'},
    h('span',null,'Аслан печатает…'),
    h('span',{className:'chat-dots','aria-hidden':'true'},h('i'),h('i'),h('i')))
}

