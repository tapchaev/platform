// The album reads the course sequence. Browsing it never visits a lesson or writes progress.
function createBoutiqueStory(React,path,art){
  const h=React.createElement,{order,pad,number,chapterOf}=path
  const scene=id=>art.lessons[id]
  const chapterName=c=>'Глава '+pad(c.id)+' · '+c.title
  const zoom=h('svg',{viewBox:'0 0 24 24',width:15,height:15,fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round','aria-hidden':true},
    h('path',{d:'M14 4h6v6M13 11l7-7M10 20H4v-6m7-1-7 7'}))
  function thumb(id){
    return h('img',{className:'dm-story-thumb','data-story-thumb':id,src:scene(id).src,alt:'',width:58,height:58,loading:'lazy'})
  }
  function cardImage(card,large=false){
    return h('img',{'data-card-art':card.id,src:art.cards[card.id].src,alt:large?art.cards[card.id].alt:'',width:408,height:408})
  }
  function Frame({close,children,label,style,keys}){
    const ref=React.useRef(null)
    React.useLayoutEffect(()=>{
      const d=ref.current
      d.showModal()
      return ()=>{if(d.open)d.close()}
    },[])
    return h('dialog',{className:'dm-album '+style,ref,'aria-label':label,onCancel:e=>{e.preventDefault();close()},
      onClick:e=>{if(e.target===ref.current)close()},onKeyDown:keys},
      h('div',{className:'dm-album-box'},
        h('button',{className:'dm-album-close',type:'button',onClick:close,'aria-label':'Закрыть'},'×'),children))
  }
  function CardArt({card}){
    const [expanded,set]=React.useState(false)
    return h('div',{className:'rv-image'},
      h('button',{className:'dm-story-zoom',type:'button','aria-label':'Рассмотреть иллюстрацию','aria-haspopup':'dialog',onClick:()=>set(true)},
        cardImage(card),h('span',null,zoom)),
      expanded&&h(Frame,{label:'Иллюстрация к карточке',close:()=>set(false),style:'dm-card-closeup'},cardImage(card,true)))
  }
  function Album({start,close}){
    const [at,select]=React.useState(order.indexOf(start))
    const id=order[at],c=chapterOf(id),artwork=scene(id)
    const here=location.hash.split('?')[0]==='#/lesson/'+id
    const step=n=>select(pos=>Math.min(order.length-1,Math.max(0,pos+n)))
    function keys(e){
      if(e.target.tagName==='SELECT'||e.metaKey||e.ctrlKey||e.altKey)return
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}
    }
    const nav=(diff,caption,symbol)=>h('button',{type:'button','aria-label':caption,onClick:()=>step(diff),disabled:!order[at+diff]},symbol)
    return h(Frame,{close,label:'История DAYMAYR Boutique',keys,style:'dm-book'},
      h('img',{className:'dm-plate',src:artwork.src,alt:artwork.alt,'data-scene':id}),
      h('div',{className:'dm-album-page'},
        h('div',{className:'dm-masthead'},'DAYMAYR',h('i',null,' Boutique')),
        h('select',{'aria-label':'Глава истории',value:c.id,onChange:e=>select(order.indexOf(path.chapters[Number(e.target.value)-1].ids[0]))},
          ...path.chapters.map(item=>h('option',{key:item.id,value:item.id},chapterName(item)))),
        h('div',{'aria-live':'polite','aria-atomic':true,className:'dm-subject'},
          h('div',{className:'dm-edition'},'Урок '+pad(at+1)+' / '+order.length),
          h('h2',null,artwork.name),h('p',null,artwork.copy)),
        h('div',{className:'dm-album-nav'},
          nav(-1,'Предыдущая сцена','←'),nav(1,'Следующая сцена','→'),
          here?h('button',{type:'button',onClick:close},'К уроку'):
            h('a',{href:'#/lesson/'+id,onClick:close},'Открыть урок '+(at+1)))))
  }
  function Open({id,variant='lesson'}){
    const initial=variant==='index'?Number(new URLSearchParams(location.hash.split('?')[1]).get('story')):0
    const [opened,setOpen]=React.useState(()=>order[initial-1]||null)
    React.useEffect(()=>{setOpen(order[initial-1]||null)},[initial,id])
    const close=()=>{
      setOpen(null)
      if(initial)window.history.replaceState(window.history.state,'',location.hash.split('?')[0])
    }
    const label='История DAYMAYR · '+scene(id).name
    const caption=variant==='hero'?'История · '+pad(number(id))+' / '+order.length:variant==='index'?'История магазина':null
    return h(React.Fragment,null,
      h('button',{type:'button',className:'dm-story-art dm-story-'+variant,onClick:()=>setOpen(id),
        'aria-label':caption||label,'aria-haspopup':'dialog',title:label},
        variant!=='index'&&h('img',{src:scene(id).src,alt:'','data-lesson-art':id}),
        h('span',null,caption,zoom)),
      opened&&h(Album,{start:opened,close}))
  }
  function Heading({id,title,intro=false}){
    return h('div',{className:'dm-story-heading',style:{'--scene':'var(--ridge-'+(['','trailhead','bridge'][chapterOf(id).id]||'chapter-'+chapterOf(id).id)+')'}},
      h(Open,{id}),h('div',null,
        intro?h('div',{className:'fl-label'},'Глава '+chapterOf(id).id+' · Урок '+number(id)+' из '+order.length):
          h('div',{className:'dm-story-caption'},'DAYMAYR',h('span',null,' / ',scene(id).name)),
        h('h1',null,strictUI.title(id,title))))
  }
  return {Open,Heading,thumb,CardArt,cardImage}
}
