// The installed Lab tells its own pages which version is running and whether a newer one is out.
// The page has no way to start an update itself: the link opens the Lab window, the program does the rest.
function createLabNews(React,inLab){
  const h=React.createElement,key='cyborg.lab-news.v1'
  const told=()=>{try{return localStorage.getItem(key)}catch{return null}}
  const listeners=new Set()
  let news=null,running,reloading=false
  // An answer the learner is writing is worth more than a fresh page.
  const writing=()=>[...document.querySelectorAll('textarea,.sc-term input,.sc-config input,.term-line input,.talk-line input,input[aria-label*=Команд],input[role=textbox]')].some(field=>field.value.trim())
  async function ask(){
    if(document.hidden||reloading)return
    try{
      const res=await fetch('/lab-version',{cache:'no-store',signal:AbortSignal.timeout(4000)})
      if(!res.ok)return
      const {version,build,edition,latest,mac}=await res.json()
      const current=[version,build,edition].join('/')
      // Lab has been replaced under an open tab: this page belongs to the previous version.
      if(running&&running!==current&&!writing()&&!reloading){
        reloading=true
        return location.reload()
      }
      running??=current
      news=latest?{version:latest,mac}:null
      listeners.forEach(tell=>tell(news))
    }catch{}
  }
  if(inLab){
    ask()
    setInterval(ask,60000)
    document.addEventListener('visibilitychange',ask)
  }
  return function LabNews(){
    const [now,tell]=React.useState(news),[seen,see]=React.useState(told)
    React.useEffect(()=>{listeners.add(tell);tell(news);return ()=>{listeners.delete(tell)}},[])
    if(!now||seen===now.version)return null
    const hide=()=>{try{localStorage.setItem(key,now.version)}catch{}see(now.version)}
    return h('aside',{className:'tr-news','aria-label':'Новая версия Lab'},
      h('p',null,'Вышла Lab '+now.version+'. ',!now.mac&&'Команда для обновления написана в окне, где запущена Lab.'),
      now.mac&&h('a',{href:'daymayr-lab://update'},'Обновить'),
      h('button',{type:'button',onClick:hide},now.mac?'Позже':'Понятно'))
  }
}
