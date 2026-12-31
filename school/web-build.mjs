// Produce an HTTP edition from exactly the same document as the offline edition.
// The exporter is pinned by stable markers, so an upstream change fails at build time.
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {brotliCompressSync,constants,gzipSync} from 'node:zlib'

const digest=b=>createHash('sha256').update(b).digest('hex').slice(0,20)
function once(html,needle,replacement){
  const at=html.indexOf(needle)
  if(at<0||html.indexOf(needle,at+needle.length)!==-1)throw Error('Missing or repeated web export marker '+needle.slice(0,60))
  return html.slice(0,at)+replacement+html.slice(at+needle.length)
}

// Serialized into the existing React module. Keep links, API keys and saved user
// progress keyed by export ID, even when lessons move between chapters.
function LinuxRoute({courses}){
  const id=Number($x().id)
  const [attempt,retry]=P.useReducer(n=>n+1,0)
  const [state,set]=P.useState(null)
  const url=lessonFiles[id]
  const loaded=!!ox[id]?.dialogue
  P.useEffect(()=>{
    if(loaded||!url)return
    let live=true
    const controller=new AbortController()
    const timer=setTimeout(()=>{
      if(live){live=false;set({id,attempt,failed:true})}
      controller.abort()
    },30000)
    const chapter=workshopFiles[id]
    const loadedChapter=chapter&&!workshopLessons[id]?import(attempt?chapter+'#retry-'+attempt:chapter).then(mod=>{
      Object.assign(workshopLessons,mod.default())
      if(!workshopLessons[id])throw Error('Missing workshop')
    }):null
    Promise.all([loadedChapter,fetch(url,{signal:controller.signal}).then(response=>{
      if(!response.ok)throw response
      return response.json()
    })]).then(([,data])=>{
      if(!live)return
      if(!Array.isArray(data.dialogue)||typeof data.brief!=='string')throw Error('Incomplete lesson')
      ox[id]=data
      set({id,ready:true})
    }).catch(error=>{
      if(live)set({id,attempt,failed:true,stale:error?.status===404||error?.status===410})
    }).finally(()=>clearTimeout(timer))
    return ()=>{live=false;clearTimeout(timer);controller.abort()}
  },[url,id,attempt,loaded])
  if(!url)return p.jsx(ch,{})
  if(loaded)return p.jsx(LoadedLesson,{courses},id)
  const failed=state?.id===id&&state.attempt===attempt&&state.failed
  const stale=failed&&state.stale
  const h=P.createElement
  return h('section',{className:'sp web-opening','aria-busy':!failed},
    h('h2',null,h('span',{role:'status'},failed?'Не получилось загрузить урок':'Открываю урок '+schoolPath.number(id)+'…')),
    failed&&h('p',null,stale?'Файл урока мог измениться. Обнови курс, чтобы вернуться сюда.':'Проверь соединение и попробуй ещё раз. Твоя закладка на месте.'),
    failed&&h('button',{className:'sp-cta',onClick:stale?()=>location.reload():retry},stale?'Обновить курс':'Попробовать ещё раз'),
    h('a',{href:'#/courses',className:'sp-text'},'Все главы →'))
}

function startWeb(course){
  let started=false,failures=0
  const open=()=>{
    if(started||!location.hash.startsWith('#/'))return
    started=true
    const script=document.createElement('script')
    script.type='module'
    // WebKit can cache a failed module request for the life of this page.
    script.src=failures?course+"#retry-"+failures:course
    script.onerror=()=>{
      failures++
      started=false
      script.remove()
      const note=document.getElementById('web-note')
      if(!note||document.getElementById('web-retry'))return
      note.textContent='Не удалось открыть курс. Проверь соединение.'
      const button=document.createElement('button')
      button.textContent='Загрузить ещё раз'
      button.id='web-retry'
      button.onclick=()=>location.reload()
      note.after(button)
    }
    document.head.appendChild(script)
  }
  window.addEventListener('hashchange',open)
  open()
}

// Top-level CSS rules, with comments, strings and nested blocks respected.
export function cssRules(css){
  const rules=[];let from=0,depth=0
  for(let i=0;i<css.length;i++){
    const c=css[i]
    if(c==='/'&&css[i+1]==='*'){
      const end=css.indexOf('*/',i+2)+1
      if(!end)throw Error('Open CSS comment')
      if(!depth&&!css.slice(from,i).trim())from=end+1
      i=end
    }else if(c==='"'||c==="'"){
      while(css[++i]!==c){if(css[i]==='\\')i++;if(i>=css.length)throw Error('Open CSS string')}
    }else if(c==='{')depth++
    else if(c==='}'&&!--depth){rules.push(css.slice(from,i+1).trim());from=i+1}
  }
  if(depth||css.slice(from).trim())throw Error('Unbalanced CSS')
  return rules
}
// The landing needs only the tokens, fonts and page switch. Everything else
// styles React screens and travels with their script.
const shared=/^(?:@font-face|:root(?:\[[^\]]*\])?\s*\{|(?:html|body)(?:\[data-school\]|:not\(\[data-school\]\) #school|\s*\{))/

export function buildWeb(html,dir,out=dir,workshops={}){
  const base=join(out,'web'),folder=join(base,'assets'),generated=new Set()
  mkdirSync(folder,{recursive:true})
  const put=(target,data)=>{
    const temp=target+'.'+process.pid+'.tmp'
    writeFileSync(temp,data)
    renameSync(temp,target)
  }
  // These two files are on the first screen. Spend compression time here
  // without slowing down incremental builds of all the lesson bundles.
  function textFiles(target,data,entry=false){
    put(target+'.gz',gzipSync(data,{level:9}))
    put(target+'.br',brotliCompressSync(data,{params:{[constants.BROTLI_PARAM_QUALITY]:entry?10:6}}))
    put(target,data)
  }
  function asset(stem,ext,data){
    const name=stem+'-'+digest(data)+'.'+ext
    const target=join(folder,name)
    const packed=ext==='js'||ext==='json'
    if(!generated.has(name)&&(stem==='school'||!existsSync(target)||packed&&(!existsSync(target+'.gz')||!existsSync(target+'.br')))){
      if(packed)textFiles(target,data,stem==='school')
      else put(target,data)
    }
    generated.add(name)
    return 'assets/'+name
  }

  const treeOriginal=readFileSync(join(dir,'assets/engineering-tree.webp'))
  const treeId=digest(treeOriginal)
  // WebP derivatives are optional and tied to the exact original bytes.
  // Replacing an artwork cannot inadvertently reuse its previous derivative.
  const variant=name=>join(dir,'assets/web',name+'.webp')
  const reduced=join(dir,'assets/engineering-tree-small.webp')
  let tree
  const images=new Map(),previews={}
  html=html.replace(/data:(image\/(?:png|webp)|font\/woff2);base64,([A-Za-z0-9+/=]+)/g,(_,type,body)=>{
    let bytes=Buffer.from(body,'base64'),id=digest(bytes)
    if(images.has(id))return images.get(id)
    let ext=type.split('/')[1]
    if(ext==='png'&&existsSync(variant(id))){bytes=readFileSync(variant(id));ext='webp'}
    const url=asset(id===treeId?'tree':ext==='woff2'?'font':'art',ext,bytes)
    images.set(id,url)
    const preview=variant(digest(bytes)+'-thumb')
    if(existsSync(preview))previews[url]=asset('art','webp',readFileSync(preview))
    if(id===treeId)tree=url
    return url
  })
  // The hero, shop and album retain their large artwork. The 58px
  // chapter icons, dashboard links and profile icon only need a preview.
  html=html.replace(/(--(?:dm-facade|ridge-foot)):url\(([^)]+)\)/g,(entry,name,url)=>
    previews[url]?entry+';'+name+'-preview:url('+previews[url]+')':entry)
    .replace('var(--dm-facade) 73%','var(--dm-facade-preview,var(--dm-facade)) 73%')
    .replace('var(--ridge-foot);\n    background-size','var(--ridge-foot-preview,var(--ridge-foot));\n    background-size')
    .replace(/\.avatar,\.portrait div,\.panorama\{background-image:url\(([^)]+)\)/, (rule,url)=>
      previews[url]?'.avatar{background-image:url('+previews[url]+')}.portrait div,.panorama{background-image:url('+url+')':rule)
  if(!tree)throw Error('Missing tree illustration')
  const small=existsSync(reduced)?asset('tree-mobile','webp',readFileSync(reduced)):tree
  html=once(html,'<div class="city">','<div class="city" data-later>')
  html=once(html,'<section class="summit"','<section class="summit" data-later')
  // The tree is in a declarative shadow root. An unconditional src would
  // download it on direct links to lessons and both incident simulators.
  html=once(html,'<img src="'+tree+'"','<img width="1254" height="1254" data-tree="'+tree+'" data-small="'+small+'"')
  html=once(html,'<body data-school>','<body data-school><script>document.body.toggleAttribute("data-school",!location.hash.startsWith("#/"))</script>')

  const module=html.match(/<script type="module" crossorigin>([\s\S]*?)<\/script>/)
  if(!module)throw Error('Missing lesson app')
  let js=module[1]
  const start=js.indexOf('ox={"1":{"brief":'),end=js.indexOf(',Wn={name:',start)
  if(start<0||end<0)throw Error('Missing lesson export')
  const all=JSON.parse(js.slice(start+3,end)),index={},files={}
  for(const [id,data] of Object.entries(all)){
    // The catalog distinguishes a self-check from a full walkthrough without
    // downloading all reference material for a chapter.
    const turns=data.dialogue.filter((t,i,all)=>t.role==='student'&&all[i-1]?.role!=='student').length
    index[id]={project:data.project,turns}
    files[id]=asset('lesson-'+id,'json',JSON.stringify(data))
  }
  if(Object.keys(files).length!==49)throw Error('Expected 49 lessons')
  js=js.slice(0,start)+'ox='+JSON.stringify(index)+',lessonFiles='+JSON.stringify(files)+js.slice(end)
  // Chapter models use the same immutable URL policy as lesson JSON. A direct
  // link loads just that chapter, in parallel with the reference material.
  const workshopFiles={}
  for(const factory of Object.values(workshops)){
    const code=factory.toString().replace(/<\/script/gi,'<\\/script')
    const ids=Object.keys(factory())
    const url=asset('lesson-'+ids[0],'js','export default '+code)
    for(const id of ids)workshopFiles[id]='./'+url.slice('assets/'.length)
    js=once(js,'Object.assign(workshopLessons,('+code+')())','')
  }
  js=once(js,'const workshopLessons={}','const workshopLessons={},workshopFiles='+JSON.stringify(workshopFiles))
  js=once(js,'function LinuxRoute({courses}) {',LinuxRoute.toString()+'\nfunction LoadedLesson({courses}) {')
  js=once(js,'function thumb(id){','const previews='+JSON.stringify(previews)+';function thumb(id){')
  js=once(js,"'data-story-thumb':id,src:scene(id).src","'data-story-thumb':id,src:previews[scene(id).src]||scene(id).src")
  const sheet=html.match(/<style>(\s*body\[data-school\] \{margin:0[\s\S]*?)<\/style>/)
  if(!sheet)throw Error('Missing course styles')
  const rules=cssRules(sheet[1])
  js='document.getElementById("course-tokens").insertAdjacentHTML("afterend","<style>"+'+JSON.stringify(rules.filter(x=>!shared.test(x)).join('\n'))+'+"</style>");\n'+js
  html=html.replace(sheet[0],()=>'<style id="course-tokens">'+rules.filter(x=>shared.test(x)).join('\n')+'</style>')
  const course=asset('course','js',js)
  html=once(html,module[0],`<script>if(location.hash.startsWith('#/')){
    const link=document.createElement('link')
    link.rel='modulepreload'
    link.href='${course}'
    document.head.appendChild(link)
  }</script>`)
  // The first screen's text is readable before its script arrives, and a returning
  // visitor takes the script from the cache. A lost request gets one more try.
  const opening=html.match(/(<div id="root"><\/div>\s*)<script>(\(\(\)=>\{[\s\S]*?\}\)\(\))<\/script>/)
  if(!opening)throw Error('Missing landing script')
  const school=asset('school','js',opening[2])
  html=once(html,opening[0],opening[1]+`<script src="${school}" onerror="const s=document.createElement('script');s.src=this.src+'#again';document.body.append(s)"></script>`)
  html=once(html,'<div id="root"></div>',`<div id="root"><div class="sp web-opening"><div role="status" id="web-note">Открываю курс Linux…</div><a href="#map" class="sp-text">К дереву курсов →</a></div></div>`)
  html=once(html,'</head>',`<style>body:not([data-school]){background:var(--fog)}.web-opening{color:var(--ink);--a:var(--trail);font-family:ObargAscent,Arial,sans-serif;padding:9vh 6vw;display:grid;justify-items:start;gap:18px}.web-opening h2,#web-note{font-family:var(--sign)}.web-opening a{color:inherit}.web-opening>button{color:var(--ink);font-weight:600;cursor:pointer}</style></head>`)
  html=once(html,'</body>','<script>('+startWeb.toString()+')('+JSON.stringify(course)+')</script></body>')
  const prior=join(base,'.generated.json')
  const previous=existsSync(prior)?JSON.parse(readFileSync(prior,'utf8')):[]
  textFiles(join(base,'index.html'),html,true)
  put(prior,JSON.stringify([...generated]))
  for(const name of previous){
    if(generated.has(name)||!/^[a-z0-9-]+-[a-f0-9]{20}\.(js|json|png|webp|woff2)$/.test(name))continue
    for(const suffix of ['','.br','.gz']){
      const path=join(folder,name+suffix)
      if(existsSync(path))unlinkSync(path)
    }
  }
  return generated.size
}
