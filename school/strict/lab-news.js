// The installed Lab tells its own pages which version is running and whether a newer one is out.
// The page only shows the way to the Lab window. It cannot start an update itself.
function createLabNews(React,inLab){
  const h=React.createElement,key='cyborg.lab-news.v1'
  const told=()=>{try{return localStorage.getItem(key)}catch{return null}}
  const listeners=new Set()
  let news=null,running
  // An answer the learner is writing is worth more than a fresh page.
  const writing=()=>[...document.querySelectorAll('textarea')].some(field=>field.value.trim())
  async function ask(){
    if(document.hidden)return
    try{
      const res=await fetch('/lab-version',{cache:'no-store',signal:AbortSignal.timeout(4000)})
      if(!res.ok)return
      const {version,latest,mac}=await res.json()
      // Lab has been replaced under an open tab: this page belongs to the previous version.
      if(running&&running!==version&&!writing())return location.reload()
      running??=version
      news=latest?{version:latest,mac}:null
      listeners.forEach(tell=>tell(news))
    }catch{}
  }
  if(inLab){
    ask()
    setInterval(ask,60000)
    document.addEventListener('visibilitychange',ask)
  }
  const sign=h('svg',{width:19,height:19,viewBox:'0 0 24 24',role:'img','aria-label':'терминала'},h('path',{d:'M3 5h18v14H3zM7 9l3 3-3 3M12.500 15H16'}))
  return function LabNews(){
    const [now,tell]=React.useState(news),[seen,see]=React.useState(told)
    React.useEffect(()=>{listeners.add(tell);tell(news);return ()=>{listeners.delete(tell)}},[])
    if(!now||seen===now.version)return null
    const hide=()=>{try{localStorage.setItem(key,now.version)}catch{}see(now.version)}
    return h('aside',{className:'tr-news','aria-label':'Новая версия Lab'},
      h('p',null,'Вышла Lab '+now.version+'. ',now.mac?h(React.Fragment,null,'Обновить её можно в окне программы: значок ',sign,' вверху экрана.'):'Команда для обновления написана в окне, где запущена Lab.'),
      h('button',{type:'button',onClick:hide},'Понятно'))
  }
}
