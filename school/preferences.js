// The display name is independent of technical logins and course progress.
function createDisplayPreferences(profile,storage){
  const key='cyborg.linux.display.v1'
  const themeKey='cyborg.linux.theme.v1'
  let stored=true,guest=false,shade='light'
  function paint(){globalThis.document?.documentElement?.setAttribute('data-theme',shade)}
  try{if(storage.getItem(themeKey)==='dark')shade='dark'}catch{}
  paint()
  function normalize(value){
    if(typeof value!=='string')return ''
    const name=value.normalize('NFC').trim().replace(/\s+/gu,' ')
    return name.length<=32&&/^\p{L}[\p{L}\p{M} ’'ʼ-]*$/u.test(name)?name:''
  }
  function address(text){
    // Only the storyteller's direct address. Names in HR tasks, shell commands
    // and terminal output describe other people on the training server.
    if(!text?.includes('Саид,'))return text
    if(profile.name)return text.replace('Саид,',()=>profile.name+',')
    return text.replace('Ну что, Саид, ','Ну что, ')
      .replace(/(^|«|[.!?] )Саид, (\p{L})/u,(_,start,first)=>start+first.toUpperCase())
  }
  function apply(data){
    const name=normalize(data?.name)
    if(name)profile.name=name
    if(typeof data?.hints==='boolean')profile.hints=data.hints
  }
  try{apply(JSON.parse(storage.getItem(key)))}catch{}
  globalThis.addEventListener?.('storage',event=>{
    if(event.key===themeKey){shade=event.newValue==='dark'?'dark':'light';paint()}
    if(event.key!==key)return
    try{apply(JSON.parse(storage.getItem(key)))}catch{}
  })
  const values=()=>({name:profile.name,hints:profile.hints})
  return {
    normalize,address,values,
    label:()=>profile.name?profile.name+' · ученик':'Ученик',
    needsName:()=>!profile.name&&!guest,
    skip:()=>{guest=true},
    // Reading is light by default. The terminal stays dark in both themes.
    theme(value){
      if(value==='dark'||value==='light'){
        shade=value
        try{storage.setItem(themeKey,shade)}catch{}
        paint()
      }
      return shade
    },
    save(data){
      apply(data)
      try{storage.setItem(key,JSON.stringify(values()));stored=true}
      catch{stored=false}
    },
    stored:()=>stored
  }
}
