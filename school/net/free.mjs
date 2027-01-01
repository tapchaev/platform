// Public web edition. Only compile the three introductory network lessons.
// Keep the full catalogue order for links, historical progress and backups.
import {netModule} from './build.mjs'
import {lessons} from './lessons.mjs'
import {lessons as apps} from '../app/lessons.mjs'
import {createNetBook} from './engine.mjs'
import {explain,layers} from './words.mjs'
import {freshNetwork} from './model.mjs'

const included=new Set([1,2,3])
const metadata=({id,title,minutes,steps})=>({id,title,minutes,stepCount:steps.length,locked:true})
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c')
// The selected exercises have pure callbacks for their choices and final checks.
// Compile from the source objects so neither a new paid lesson nor a changed
// position in the catalogue can add a body to the public export.
function literal(value){
  if(typeof value==='function')return '('+String(value).replace(/<\/script/gi,'<\\/script')+')'
  if(value===undefined)return 'undefined'
  if(Array.isArray(value))return '['+value.map(literal).join(',')+']'
  if(value&&typeof value==='object')return '{'+Object.entries(value).map(([k,v])=>json(k)+':'+literal(v)).join(',')+'}'
  return json(value)
}

// Like the web exporter, fail the build when an expected source boundary moves.
// Select known common sections of the shared simulator, never whole paid modules.
function sections(text,name){
  function at(marker){
    if(!marker)return text.length
    const index=text.indexOf(marker)
    if(index<0||index!==text.lastIndexOf(marker))throw Error(name+': missing or repeated '+marker)
    return index
  }
  return (from,to)=>{
    const start=at(from),end=at(to)
    if(start>=end)throw Error(name+': invalid section '+from)
    return text.slice(start,end)
  }
}

function terminalModel(m){
  return [
    'const freshNetwork=id=>id===3?'+json(freshNetwork(3))+':'+json(freshNetwork(1)),
    'const ipAt=(m,at)=>m[at+"IP"]',
    m('function probe(','  const noRoute='),
    m('  if(id===3){','  }else if(id===4){')+'}',
    m("  const lines=['PING '",'  const observation='),
    "const observation=' · потери 100%'",
    m('  return {patch,trip,bad:', 'function connect('),
    m('export function simulate(', "  if(cmd.startsWith('ip netns add '").replace('id===3||cableOn(m)','id===3'),
    '}'
  ].join('\n')
}

// createNetBook validates progress by lesson length. A closed title is a
// read-only record. A real exercise is required for every write, including
// the draft that accompanies a saved step.
function publicBook(lessons,store,key){
  const enabled=id=>lessons.some(l=>l.id===id&&!l.locked)
  // Keep the entire portable step range (backup.mjs) for records we cannot
  // replay. Only the full course can migrate a bookmark from an older lesson.
  const records=lessons.map(l=>l.locked?{id:l.id,steps:{length:100}}:l)
  const book=commonBook(records,store,key)
  return {...book,
    next(b=book.read()){
      const next=book.next(b)
      if(enabled(next))return next
      return lessons.find(l=>!l.locked&&!b.done[l.id])?.id??next
    },
    save:(id,step)=>enabled(id)&&book.save(id,step),
    finish:(id,time)=>enabled(id)&&book.finish(id,time),
    restore:l=>enabled(l.id)?book.restore(l):null,
    keep:(l,s)=>enabled(l.id)&&book.keep(l,s),
    commit:(l,s,complete)=>enabled(l.id)?book.commit(l,s,complete):{saved:false}}
}

function terminal(e){
  return [
    e('const objects=','// Keep counts and filters.'),
    e('function tidyProbe(','// Check the words in the learner'),
    "const tidy=t=>t[0]==='ip'?tidyIp(t):t[0]==='ping'?tidyProbe(t):t",
    'function normalize(line){',
    e('  const pipes=line','  if(/^journalctl'),
    e('  const typed=line','  let next=state'),
    '  return state\n}',
    'const commonBook='+createNetBook,
    'const createNetBook='+publicBook,
    e('function enterNetwork(','  if(!step.final||beat?.cmd'),
    '  return beat\n}',
    e('function networkLine(','  // Validate the timeout'),
    e('  const ipv6=tool', "  }else if(tool==='ss'){")+'}',
    e('  if(/["\']/.test(raw)&&tool!==', "  if(tool==='echo'&&/"),
    '  return {line:normalize(raw)}\n}',
    e('function networkRun(', "  if(full&&cmd.startsWith('echo ')"),
    '  const matchLine=line',
    e('  const left=step.do.map((_,i)=>i).filter(i=>!s.done.includes(i))', "    if(cmd==='iptables -S INPUT'){"),
    e("    return reject('Пока рано. '+(beat.task||'Сначала", "    if(wanted.startsWith('conntrack ')"),
    e('    const earlier=lesson.steps.', '    if(step.final&&/^iptables'),
    e('    if(earlier.some(matches))', "      if(cmd.startsWith('curl '))"),
    "      return {...s,log:record(res),note:res.note,trip:res.trip,error:''}\n    }",
    e("    if(words[0]==='ping'&&wanted.startsWith", "    if(cmd.startsWith('ip addr add ')&&"),
    e('    const why=/[а-яё]/i.test(words[0])',"      cmd.startsWith('iptables -D INPUT')?"),
    e('      advice(left.map(i=>step.do[i]),line,raw)',"    const what=cmd.startsWith('tcpdump ')"),
    "    const what='Результат проверки отличается от условий опыта.'",
    e("    return reject(what+' Верни шаг")
  ].join('\n')
}

function diagrams(s){
  return [
    s('function createNetScenes(', '  // The application course'),
    s('  function fly(', '      if(id===4){'),
    "      if(k==='site'&&id===1&&m.delivered)flag='Чек принят'",
    s('      if(probe&&id===3)', "      if(id===4)state="),
    s('      const label={ok:', '  function Pieces('),
    s('  function Evidence(', "    if(step.play==='pieces')"),
    s("    if(step.play==='level'", "    if(step.play==='journey'"),
    s('    if(lesson.id===1&&s.step===0)return facts','  return {Talk,Board,fly,plays:'),
    '  return {Talk,Board,fly}\n}'
  ].join('\n')
}

// Compiled into createNetUI, with the same book and course as NetworkLesson.
function Rows({b=book.read(),next=nextLesson(b)}={}){
  return h('ol',{className:'nt-list'},lessons.map(l=>{
    const done=!!b.done[l.id],n=b.steps[l.id]
    const length=l.stepCount??l.steps.length
    const detail=done?'Пройден':n?'Шаг '+Math.min(n+1,length)+' из '+length:l.minutes+' мин'
    return h('li',{key:l.id,className:done?'done':l.id===next?'here':''},
      h('a',{href:course.root+'/'+l.id},h('i',{'aria-hidden':true},done?'✓':place(l.id)),
        h('span',null,h('b',null,l.title),h('small',null,l.locked?'Входит в полный курс':l.goal)),
        h('em',null,detail)))
  }))
}
function Page(){
  const id=Number($x().id),lesson=lessons.find(l=>l.id===id)
  if(lesson?.locked){
    if(course.Locked)return h(course.Locked,{section:course.key,id,number:place(id)})
    return h(strictUI.Frame,{section:course.section},h('h1',null,lesson.title),
      h('p',null,'Этот урок входит в полный курс.'),h('a',{href:course.list},'К программе'))
  }
  if(lesson)return h(NetworkLesson,{key:id,lesson})
  return h(strictUI.Frame,{section:course.section},h(course.List||Course))
}
function Homework({lesson}){
  return h('details',{className:'nx-home'},
    h('summary',null,'Задача для повторения'),
    h('p',null,rich(lesson.home.task)),
    h('p',null,h('b',null,'Проверка. '),rich(lesson.home.show)))
}
function views(u){
  return [
    u('function createNetUI(', '  function Layers('),
    u('  function Book(', '  function Homework('),
    Homework,
    u('  function Finish(', '  // Отдельно от общей книги'),
    Rows,
    u('  function Course()', '  function Page()'),
    Page,
    u('  const before={', '    6:{title:')+'}',
    u('  const shortLink=', '  function tipFor('),
    '  const tipFor=()=>null',
    u('  function finishLinks(', "    if(course.key==='app'&&!next"),
    u('    // Only a link from Linux', '    if(lesson.id===6)return'),
    '    return [full,list]\n  }',
    u('  function Before(', '    const why=partial&&chapter===6'),
    '    const why=route.why',
    u("    return div('nt-before'",'// The fault simulator')
  ].join('\n')
}

export function freeNetModule(file){
  const read=name=>sections(file('school/net/'+name),name)
  const open=lessons.filter(l=>included.has(l.id))
  if(open.map(l=>l.id).join()!=='1,2,3')throw Error('Missing free network lessons')
  const commands=open.flatMap(l=>l.steps.flatMap(s=>(s.do||[]).flatMap(b=>[b.cmd,...b.alt||[]])))
  const glossary=Object.fromEntries(commands.map(cmd=>[cmd,explain(cmd)]))
  const catalogue=lessons.map(l=>included.has(l.id)?l:metadata(l))
  const sources={
    'school/net/words.mjs':'const layers='+json(layers)+',glossary='+json(glossary)+
      ',explain=cmd=>glossary[cmd]||null,explainer=()=>()=>null',
    'school/net/model.mjs':terminalModel(read('model.mjs')),
    'school/net/protocols.mjs':'',
    'school/net/lessons.mjs':'const lessons='+literal(catalogue)+
      ',place=id=>lessons.findIndex(l=>l.id===id)+1,labStart="",labStop="",shopSetup="",shopRoads=""',
    'school/net/practice.mjs':file('school/net/practice.mjs'),
    'school/net/engine.mjs':terminal(read('engine.mjs')),
    'school/app/lessons.mjs':'const lessons='+json(apps.map(metadata)),
    'school/app/words.mjs':'const words=[]',
    'school/net/scenes.js':diagrams(read('scenes.js')),
    'school/net/ui.js':views(read('ui.js'))
  }
  return netModule(name=>{
    if(!Object.hasOwn(sources,name))throw Error('Unexpected public network module '+name)
    return sources[name]
  })
}
