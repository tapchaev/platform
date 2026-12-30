function createThing(React,things,parts){
  const {createElement:h,useRef,useLayoutEffect}=React
  const widths=[92,64,78,48,86,58,72,40,82,54,68]
  function Face({done,tag}){
    const ref=useRef(null)
    useLayoutEffect(()=>{
      const {draw,say}=window.cyberObarg
      ref.current.innerHTML=draw({crop:'head',mood:'sleep'})
      if(done)say(ref.current.firstChild,'ok',tag)
    },[done,tag])
    return h('i',{className:'th-face',ref})
  }
  return function Thing({id,checks,receipt,ids}){
    const made=things[id]
    if(!made||!checks)return null
    const [kind,name,tag]=made,list=parts(checks,receipt)
    const on=list.filter(x=>x==='on').length,done=on===list.length,seen=list.some(Boolean)
    const bits=list.map((state,i)=>h('i',{key:i,'data-is':state,style:{'--w':widths[i%widths.length]+'%'}}))
    const box={
      pass:()=>[h(Face,{key:'f',done,tag}),h('span',{key:'t'},h('small',null,'Доступ на '+ids[0]),h('b',null,tag),h('span',{className:'th-bits'},...bits))],
      site:()=>[h('span',{key:'u',className:'th-url'},h('i'),tag),h('span',{key:'b',className:'th-bits'},...bits)],
      paper:()=>[h('small',{key:'t'},tag),h('span',{key:'b',className:'th-bits'},...bits)],
      net:()=>[h('b',{key:'a'},ids[1]||'ты'),h('span',{key:'b',className:'th-bits'},...bits),h('b',{key:'c'},ids[0])],
      disk:()=>[h('span',{key:'b',className:'th-bits'},...bits),h('small',{key:'t'},tag)],
      board:()=>[h('small',{key:'t'},tag),h('span',{key:'b',className:'th-bits'},...bits)]
    }[kind]()
    return h('figure',{className:'thing','data-kind':kind,'data-done':done},
      h('div',{className:'th-box','aria-hidden':true},...box,h('em',null,'проверено')),
      h('figcaption',null,h('b',null,name),h('span',null,done?'Готово, Lab всё проверила':seen?'Собрано '+on+' из '+list.length:'Появится, когда Lab проверит работу')))
  }
}
