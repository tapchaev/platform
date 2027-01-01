// Make a second, data-limited edition from reviewed technical sources. Fail closed
// when an upstream edit moves a boundary, so that a solution cannot silently return.
function once(source,needle,next){
  if(source.split(needle).length!==2)throw Error('Проверь границу сборки '+needle.slice(0,55))
  return source.replace(needle,()=>next)
}
function cut(source,start,end,replacement=''){
  const i=source.indexOf(start),j=source.indexOf(end,i+start.length)
  if(i<0||j<=i||source.lastIndexOf(start)!==i)throw Error('Проверь границу блока '+start)
  return source.slice(0,i)+replacement+source.slice(j)
}
function lines(source,matches,count){
  const kept=source.split('\n').filter(line=>!matches.test(line))
  if(source.split('\n').length-kept.length!==count)throw Error('Проверь технические строки '+matches)
  return kept.join('\n')
}

// Only the two packaged targets are valid. No hostname, path or URL comes
// from the browser, shell environment or a command-line URL override.
export function practiceTarget(args){
  const validPort=raw=>typeof raw==='string'&&/^[1-9][0-9]{3,4}$/.test(raw)&&+raw>=1024&&+raw<=65535
  const tester=args[0]==='tester'
  const ports=tester?args.slice(1):args
  if(args.length!==3||!ports.every(validPort)||new Set(ports).size!==ports.length)
    throw Error('Проверь назначение сайта и разные порты Lab.')
  const [site,web,agent]=[tester?'tester':+args[0],+args[1],+args[2]]
  const protocol='daymayr-practice-47-v1-'+web+'-'+agent+(tester?'-tester':'')
  const website=tester?'https://cyberobarg.ru/full/#':'http://127.0.0.1:'+site+'/#'
  return {config:{site,web,agent,protocol},website,lesson:id=>website+'/lesson/'+id+(tester?'?lab=1':'')}
}

// Pure navigation renderer, shared by the offline generator and link checks.
export function practiceLinks(template,groups,tasks,{website,lesson,config}){
  const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const list=groups.map(({title,ids})=>{
    const rows=ids.map(id=>{
      const {n,no,title}=tasks.find(t=>t.id===id)
      const name=escape(title)
      return `<li data-work="${n}" data-lesson="${id}">
<button type="button" class="choose"><span class="sr">Практика №</span><span class="num">${String(no).padStart(2,'0')}</span><span class="title">${name}</span><span class="score"></span></button>
<a href="${lesson(id)}" target="_blank" rel="noopener noreferrer" aria-label="Урок №${no} на сайте. ${name}">Урок <span aria-hidden="true">↗</span></a>
</li>`
    })
    return `<section class="chapter"><h2>${escape(title)}</h2><ul>${rows.join('\n')}</ul></section>`
  }).join('\n')
  return template.replaceAll('@@WEBSITE@@',website).replace('@@ROWS@@',()=>list)
    .replace('@@DESTINATION@@',config.site==='tester'?'Тестовая версия · cyberobarg.ru':'Локальное приложение')
}

function server(s,{web,agent,site}){
  s=once(s,"import {checkResult,example}","import {checkResult}")
  s=lines(s,/^import \{openWorkspaces\}|^const workspaces=|^ if\(workspaceActions\.includes|^   if\(req.url===.*workspaceActions|^   const examples=workspaces/,5)
  s=cut(s,'async function switchWorkspace(','async function execute(')
  s=once(s,'newBoot,workspaceActions,','newBoot,')
  s=once(s,'||(workspaceActions.includes(action)&&!l.example)','')
  // Closing an untouched catalogue must not start VirtualBox or contact
  // a guest. After connecting, only the host's power states are needed.
  s=once(s,' const vms=busy?[]:await status(true)',` const vms=busy||pending||!inventory?[]:await readInventory(machines,async m=>{
  try{return {id:m.id,state:(await inspect(m)).state}}
  catch{return {id:m.id,state:'unavailable'}}
 })`)
  s=once(s,'return {busy:!!busy,sessions:sessionCount()','return {busy:!!(busy||pending),sessions:sessionCount()')
  // Keep the action and status arrays aligned when removing example and mode switches.
  for(const name of ["'example',","'own','resume',","'Настраиваю пример',","'Готовлю отдельную попытку','Возвращаю твою машину',"]){
    s=once(s,name,'')
  }
  s=cut(s,"example:'Открыт учебный пример.","boot:'Машины урока запущены.'")
  s=cut(s,"phones:voiceConnected()?'Порты телефонов", "switch:'Машины урока запущены.'",
    "phones:voiceConnected()?'Подключение телефонов включено.':'Подключение телефонов отключено.',manager:'Окно VirtualBox открыто.',prepare:'Подготовка завершена. Продолжи по инструкции на сайте.',")
  s=once(s,"port=58715,","port="+agent+",")
  s=once(s,"const courseOrigins=['http://127.0.0.1:58618','http://localhost:58618']",
    "const courseOrigins=['http://127.0.0.1:"+web+"']\nconst publicTasks=lessons.map(({scripts,...task})=>task)")
  s=once(s,"{vms,lessons,project:projectState(vms),examples,workspaces:workspaces.summary(),",
    "{vms,lessons:publicTasks,project:projectState(vms),")
  // Return this operation's own grade. A previous check or an automatic
  // grade during boot must never be treated as a new, explicit submission.
  s=once(s,'  checks.set(l.n,{passed,installing,details,badPhotos,verified,time:Date.now(),boot:initial})\n  return',
    '  const result={passed,installing,details,badPhotos,verified,time:Date.now(),boot:initial}\n  checks.set(l.n,result)\n  return result')
  s=once(s," await grade(l,action!=='check',verified)"," return grade(l,action!=='check',verified)")
  s=once(s,'function launch(body){',`let accountLink
export function connectAccount(link){
 if(accountLink||!link||typeof link.check!=='function'||link.site!==${JSON.stringify(site==='tester'||Number.isSafeInteger(site)?site:null)})throw Error('Lab configuration')
 accountLink=link
}
async function liveResult(l,result){
 const current=()=>!!result&&checks.get(l.n)===result&&l.ids.every(id=>get(id)?.ready)&&result.boot===epoch(l)
 if(!current())return false
 for(const id of l.ids){
  const before=get(id).epoch
  if(!before||await bootID(byID(id))!==before)return false
 }
 return current()
}
function runAction(action,l,m,body){
 const run=()=>execute(action,l,m,body)
 if(!accountLink||!['check','verify-restart','verify-shop'].includes(action))return run()
 return accountLink.check(l,action,run,result=>liveResult(l,result))
}
function launch(body){`)
  s=once(s,' execute(action,l,m,body).then(()=>{',' runAction(action,l,m,body).then(()=>{')
  // The host page is the only entry. Keep the existing per-work frame and nonce boundary.
  s=once(s,"(embed||files.has(req.url))","(embed||req.url!=='/'&&files.has(req.url))")
  if(/workspaces|switchWorkspace|workspaceActions|['"]example['"]|\bexample:/.test(s))throw Error('Осталась смена режима')
  return s
}

function grading(s){
  // Preserve the actual grader, including every passed.add/delete and the nested
  // faults for work 32. Only redact its human feedback, never marker strings.
  s=s.slice(0,s.indexOf('export async function example('))
  if(!s.endsWith('}\n')||!s.includes('export async function setupMonitor('))throw Error('Проверь границу подготовки')
  s=once(s,"+(key==='zsetup'?'.py':'.sh')","+'.sh'")
  const a=s.indexOf(' const details={}'),b=s.indexOf('export async function check(')
  if(a<0||b<=a)throw Error('Не найдены границы проверки')
  const core=s.slice(a,b).replace(/'(?:\\.|[^'\\\n])*'/g,token=>/[А-Яа-яЁё]/.test(token)?"'•'":token)
  if(/[А-Яа-яЁё]/.test(core))throw Error('Текст подсказки остался в проверке')
  s=s.slice(0,a)+core+s.slice(b)
  s=once(s,',...Object.keys(details).length?{details}:{}','')
  return once(s,'пример не применён','подготовка остановлена')
}

function desk(name,s){
  if(name==='assets.mjs'){
    s=lines(s,/^import \{works\}|^register\('\/daymayr\.webp'/,2)
    return once(s,"(match[1]==='cabinet'?n<=works.length:lessons.some(t=>t.n===n))","lessons.some(t=>t.n===n)")
  }
  if(name==='console.js'){
    s=once(s,"(c.vm.area?.startsWith('demo-')?'Готовый пример, без зачёта. ':'')+",'')
    s=once(s,"name=(c.vm.area?c.vm.area+'-':'')+c.vm.id","name='practice-'+c.vm.id")
    s=once(s,'.cyborg-obarg/pilot/vbox','.cyborg-obarg/practice/vbox')
    s=once(s,'Зачёт — в задании.','Результат остаётся в Lab.')
    s=once(s,'Открой курс на компьютере и проверь связь.','Открой приложение Lab и проверь подключение.')
    return s.replaceAll("'daymayr.typed'","'daymayr.practice.typed'").replaceAll("'daymayr.ssh.tab.'","'daymayr.practice.ssh.tab.'")
  }
  if(name==='cabinet.js'){
    s=cut(s,'${m.area?', '</div>\n')
    return cut(s,'${server?\'<p class="project-guide">','</div></aside>`')
  }
  if(name==='project.js'){
    s=lines(s,/^ const demo=servers|^  \$\{demo\.length/,2)
    return cut(s,'${connected?`<div class="host-commands">','\n </section>`')
  }
  if(name==='cabinet.css')return once(s,'url(/daymayr.webp)','none')
  if(name==='console.css')return once(s,',url(/daymayr.webp) center 52% /cover','')
  return s
}

export function adapt(name,s,config){
  if(name.startsWith('desk/'))return desk(name.slice(5),s)
  switch(name){
    case 'agent-health.mjs':
      return once(s,"'daymayr-vbox-47-host-v1'",JSON.stringify(config.protocol))
    case 'server.mjs':return server(s,config)
    case 'grading.mjs':return grading(s)
    case 'machines.mjs':{
      const changed=s.replace(/^\s*guide:'[^'\n]+'/gm,'')
      if(changed===s||changed.includes('guide:'))throw Error('Проверь данные серверов')
      return changed
    }
    case 'lifecycle.mjs':
      s=lines(s,/^export const workspaceActions=/,1)
      s=once(s,',...workspaceActions','')
      return cut(s,'export const restartChecks=','export function newBoot(')
    case 'vbox.mjs':
      s=once(s,'.cyborg-obarg/pilot/vbox','.cyborg-obarg/practice/vbox')
      return cut(s,'export function vmName(m){','const seed=m=>',"export function vmName(m){return 'practice-'+m.id}\n")
    case 'platform.mjs':
      s=once(s,"'CyborgObarg','Linux'","'CyborgObarg','Practice'")
      s=once(s,'127.0.0.1:58618','127.0.0.1:'+config.web)
      return cut(s,'export function setupHint(','export function guestType(',
        "export function setupHint(){return 'Для практики нужен подготовленный стенд с VirtualBox.'}\n")
    case 'web.mjs':
      return cut(s,' const asset=req.url.match(',' const target=new URL(',
        " if(!page)return miss()\n const type='html',text=true,name='index.html'\n const coding=encoding(req.headers['accept-encoding'])\n")
    default:return s
  }
}
