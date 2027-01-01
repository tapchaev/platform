// State belongs to this tab. The URL holds the filter, not a second copy of progress.
function createCourseNavigation(React,path,titles){
  const h=React.createElement
  const pages={'/':'Учиться','/courses':'Курс','/project':'Магазин','/lab':'Мой сервер','/profile':'Мой прогресс','/register':'Имя ученика','/review':'Собеседование с Асланом','/shop':'Витрина DAYMAYR','/level':'Откуда начнём','/net':'Сети руками','/dev':'Linux для разработчика'}
  const positions=new Map(),origins=new Map()
  const section=hash=>hash.slice(1).split('?')[0]
  const lesson=hash=>Number(section(hash).match(/^\/lesson\/(\d+)$/)?.[1])
  pages['/order']=typeof accountUI!=='undefined'&&accountUI.testers?'Доступ к курсу':'Мой заказ'
  pages['/locked']='Полный курс'
  const params=()=>new URLSearchParams(location.hash.split('?')[1])
  function screenTitle(route,search){
    const id=lesson('#'+route),c=path.chapters.find(c=>route==='/courses/'+c.id)
    if(titles[id])return path.number(id)+'. '+titles[id]
    if(c)return 'Глава '+c.id+' · '+c.title
    if(route==='/review'&&new URLSearchParams(search).get('mode')==='lpic1')return 'LPIC-1'
    const net=route.match(/^\/net\/(\d+)$/)
    if(net){
      const position=typeof netLessons==='undefined'?-1:netLessons.findIndex(l=>l.id===Number(net[1]))
      return position<0?pages['/net']:'Сети руками. Урок '+(position+1)
    }
    return pages[route]||'CyberObarg'
  }
  path.screenTitle=screenTitle
  function observeRoute(notify){
    window.addEventListener('linux-query',notify)
    window.addEventListener('hashchange',notify)
    return ()=>{
      window.removeEventListener('linux-query',notify)
      window.removeEventListener('hashchange',notify)
    }
  }
  function useRoute(){
    return React.useSyncExternalStore(observeRoute,()=>location.hash.slice(1))
  }
  function save(key,value){
    const q=params()
    if(value)q.set(key,value);else q.delete(key)
    const suffix=q.toString()
    const next=location.hash.split('?')[0]+(suffix?'?'+suffix:'')
    if(location.hash===next)return
    window.history.replaceState(window.history.state,'',next)
    // replaceState does not issue hashchange. Keep the profile return URL up to date.
    window.dispatchEvent(new Event('linux-query'))
  }
  // The second half of a double click lands on whatever has just appeared in the
  // same place: a new question, a link away from the result. Nobody meant that.
  let last={}
  function settle(event){
    // A keyboard click can have detail=1 in Firefox. It has no pointing device.
    if(event.type==='keydown'||event.type==='input'||!event.detail||event.pointerId===-1){last={};return}
    const el=event.target.closest?.('a,button'),before=last
    last={el,text:el?.textContent,x:event.clientX,y:event.clientY,page:event.pageY,time:event.timeStamp}
    if(!el||!before.el||event.timeStamp-before.time>450||Math.hypot(event.clientX-before.x,event.clientY-before.y)>12)return
    if(before.el===el&&before.text===el.textContent)return
    // Order links only navigate. The mobile help link and the way back,
    // or a locked lesson and sign-in, can share the same screen position.
    // Keep the guard for every payment and refund button.
    if(el.matches?.('.ob-order a,.ob-locked a'))return
    // After scrolling, two existing commands can occupy the same screen pixel.
    // Keep protecting controls that have just replaced the previous one.
    if(before.el!==el&&before.el.isConnected&&Math.abs(event.pageY-before.page)>12)return
    // A third press in the same burst is still measured from the first one.
    last=before
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  function capture(event){
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return
    const a=event.target.closest?.('a[href^="#"]')
    if(!a||!location.hash.startsWith('#/'))return
    const dest=a.hash,from=location.hash,id=lesson(dest)
    if(from===dest)return
    if(id&&/^#\/(courses|dev|lab|project|profile)([/?]|$)/.test(from))origins.set(id,from)
    if(id&&section(from)==='/')origins.delete(id)
    const thread=document.querySelector('#root .thread')
    positions.set(from,{dest,y:window.scrollY,thread:thread?.scrollTop})
    if(positions.size>50)positions.delete(positions.keys().next().value)
  }
  // Old addresses of the practice lists and the setup screen lead to what replaced them.
  function retired(pathname,p){
    if(p.get('laboratory')==='1'&&['/','/courses','/lab'].includes(pathname))return '#/lab'
    if(pathname==='/lesson/3'&&p.get('setup')==='1')return '#/lab?lesson=3'
    if(!['/lab','/courses'].includes(pathname))return ''
    const kind=p.get('pending')==='1'||p.get('tab')==='debt'?'left':p.get('kind')
    if(pathname==='/courses'&&kind==='dev')return '#/dev'
    if(pathname==='/courses'&&!p.has('tab')&&!p.has('pending'))return ''
    if(pathname==='/lab'&&!['tab','pending','q','kind','chapter'].some(key=>p.has(key)))return ''
    if(p.has('chapter')&&!kind&&path.chapters[p.get('chapter')-1])return '#/courses/'+Number(p.get('chapter'))
    const q=new URLSearchParams()
    if(kind)q.set('kind',kind)
    if(p.get('q'))q.set('q',p.get('q'))
    return '#/courses'+(q.size?'?'+q:'')
  }
  function Keeper(){
    const {pathname,search}=yn()
    const previous=React.useRef('')
    React.useEffect(()=>{
      document.addEventListener('input',settle,true)
      // Escape dismisses a dialogue without producing a click. A subsequent
      // tap on the restored screen is a new action even at the same position.
      document.addEventListener('keydown',settle,true)
      document.addEventListener('click',settle,true)
      document.addEventListener('click',capture,true)
      return ()=>{
        document.removeEventListener('input',settle,true)
        document.removeEventListener('keydown',settle,true)
        document.removeEventListener('click',settle,true)
        document.removeEventListener('click',capture,true)
      }
    },[])
    React.useLayoutEffect(()=>{
      if(!location.hash.startsWith('#/'))return
      const moved=retired(pathname,params())
      if(moved){
        location.replace(moved)
        return
      }
      document.title=screenTitle(pathname,search)+' — Linux'
      const before=previous.current
      previous.current=pathname
      if(before===pathname&&pathname!=='/review')return
      const hash=location.hash, pos=positions.get(hash)
      // Every interview starts anew, so there is no place to come back to.
      const restore=pathname!=='/review'&&pos&&(section(pos.dest)===before||before==='/review'&&lesson(hash))
      const arrival=document.activeElement
      let frame,tries=0
      function land(){
        if(location.hash!==hash)return
        const heading=document.querySelector('#root main h1')
        if(!heading&&tries++<90){frame=requestAnimationFrame(land);return}
        if(document.querySelector('dialog[open]')||params().has('practice')||params().has('lab'))return
        // Leave focus where the learner put it while the page was loading.
        // A summary, link or button can already be awaiting Enter.
        const active=document.activeElement
        if(active!==arrival&&active?.closest('#root'))return
        if(active?.matches('#root main :is(input,textarea,select,summary,[contenteditable=true])'))return
        const link=restore&&Array.from(document.querySelectorAll('#root main a')).find(a=>a.hash===pos.dest)
        if(restore){
          window.scrollTo({top:pos.y,behavior:'instant'})
          const thread=document.querySelector('#root .thread')
          if(thread&&pos.thread!=null)thread.scrollTop=pos.thread
        }
        if(heading)heading.tabIndex=-1
        // A server list opens at its filter. The heading is above the viewport.
        const filter=pathname==='/courses'&&document.querySelector('#root .co-tools select')
        if(link||before&&before!==pathname)(link||filter||heading)?.focus({preventScroll:true})
      }
      frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(land)})
      return ()=>cancelAnimationFrame(frame)
    },[pathname,search])
    return h(React.Fragment,null,h(carryUI.Door),accountUI.on&&h(accountUI.Door))
  }
  function Back(){
    const id=Number($x().id),href=origins.get(id)||'#/'
    const label=href.startsWith('#/courses/')?'К главе':pages[section(href)]||'Учиться'
    return h('a',{className:'sp-text',href},'← '+label)
  }
  function program(){
    const match=Array.from(positions).reverse().find(([hash,pos])=>section(hash)==='/courses'&&pos.dest===location.hash)
    return match?.[0]||'#/courses'
  }
  return {Keeper,Back,program,params,save,useRoute}
}
