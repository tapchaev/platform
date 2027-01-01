// The web preview can start a course before anyone visits the landing page.
// Keep the original shadow root, live prices and guide available on both paths.
export function startLanding(url,host,root,persona,load=path=>import(path),env=window){
  const {location,document}=env
  let pending=null,broken=null,attempt=0,partial=false
  const course=()=>location.hash.startsWith('#/')
  // The form is visible before its lesson handler arrives. Never navigate
  // on Enter, or apply an old submission to an edited command or another page.
  const form=root.querySelector?.('#start-table form'),button=form?.querySelector('button')
  const label=button?.textContent
  let submitted=false
  function reset(){
    submitted=false
    if(button)button.textContent=label
  }
  if(form){
    form.onsubmit=event=>{
      event.preventDefault()
      if(broken){broken.focus();return}
      submitted=true
      button.textContent='Загрузка…'
    }
    form.addEventListener('input',reset)
    button.disabled=false
  }
  function fetchModule(){
    // WebKit can reuse a failed preload when only the fragment changes.
    const n=attempt++
    return load(n?url+'?retry='+n:url)
  }
  function stop(){
    if(pending)env.clearTimeout(pending.timer)
    pending=null
  }
  function failed(){
    stop()
    reset()
    if(course())return
    broken=document.createElement('button')
    broken.className='landing-reload'
    broken.textContent='Не удалось открыть главную. Загрузить ещё раз'
    broken.onclick=()=>location.reload()
    root.prepend(broken)
    broken.focus()
  }
  async function select(){
    broken?.remove()
    broken=null
    reset()
    if(course()){
      stop()
      document.body.removeAttribute('data-school')
      document.title=env.linuxPath?.screenTitle?env.linuxPath.screenTitle(...location.hash.slice(1).split('?'))+' — Linux':'CyberObarg Linux'
      return
    }
    document.body.setAttribute('data-school','')
    if(pending)return
    // A previous initializer may have installed listeners before it failed.
    if(partial)return failed()
    const work=pending={timer:env.setTimeout(failed,30000)}
    const current=()=>pending===work&&!course()
    let module
    try{
      module=await fetchModule()
    }catch{
      if(!current())return
      try{module=await fetchModule()}catch{if(current())failed();return}
    }
    if(!current())return
    stop()
    try{
      form?.removeEventListener('input',reset)
      module.default(host,root,persona)
      env.removeEventListener('hashchange',select)
      if(submitted){
        reset()
        form.requestSubmit()
      }
    }catch(error){
      partial=true
      failed()
      env.reportError?.(error)
    }
  }
  env.addEventListener('hashchange',select)
  select()
}

export function splitLanding(source,asset,free,templates='',focus=''){
  function at(marker){
    const i=source.indexOf(marker)
    if(i<0||source.lastIndexOf(marker)!==i)throw Error('Missing or repeated landing marker '+marker)
    return i
  }
  const after=at('const zahod='),host=at("const host = document.getElementById('school')"),ready=at('const $ = sel => root.querySelector(sel)')
  const end=source.length-4
  const price=free?at('window.coursePrice='):end
  if(!source.endsWith('})()')||!(after<host&&host<ready&&ready<price&&price<=end))throw Error('Unexpected landing order')
  const restore=templates?'const holder=document.createElement("template")\n'+
    'holder.innerHTML='+JSON.stringify(templates)+'\nroot.append(holder.content)\n':''
  const welcome='export default function showLanding(host,root,persona){\n'+restore+focus+source.slice(after,host)+source.slice(ready,price)+'\n}'
  const link=asset('landing','js',welcome)
  const early=source.slice(0,after)+source.slice(host,ready)+source.slice(price,end)+
    '\n;('+startLanding.toString()+')('+JSON.stringify('./'+link.slice('assets/'.length))+',host,root,persona)})()'
  return {early,link}
}
