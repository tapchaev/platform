// Verify static data before opening a listener or switching the active pair.
import {createHash} from 'node:crypto'
import {lstatSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {trialTag} from '../school/trial-offer.mjs'

const asset=/^(?:(?:course|school|network|landing|assessment|views)-[a-f0-9]{20}\.js|lesson-\d+-[a-f0-9]{20}\.(?:json|js)|(?:art|tree|tree-mobile)-[a-f0-9]{20}\.(?:png|webp)|font-[a-f0-9]{20}\.woff2)$/
export const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
export const lesson=value=>typeof value?.brief==='string'&&Array.isArray(value.dialogue)&&typeof value.project==='string'
export function readEdition(directory,kind){
  const html=readFileSync(join(directory,'index.html'),'utf8')
  const tags=[...html.matchAll(/<meta name="course-offer" content="([a-f0-9]{64})">/g)]
  if(tags.length!==1||tags[0][1]!==trialTag)throw Error('Missing or stale course offer')
  const labels=[...html.matchAll(/<meta name="course-edition" content="([a-f0-9]{10})">/g)]
  if(labels.length!==1||html.split('name="course-access"').length!==2)throw Error('Incorrect release labels')
  const names=JSON.parse(readFileSync(join(directory,'.generated.json'),'utf8'))
  const files=names.filter(name=>/^lesson-\d+-[a-f0-9]+\.json$/.test(name))
  const ids=files.map(name=>Number(name.split('-')[1])).sort((a,b)=>a-b)
  const size=kind==='free'?4:49
  if(!['free','full'].includes(kind)||!html.includes('<meta name="course-access" content="'+kind+'">')||
    ids.length!==size||ids.some((id,i)=>id!==i+1)||
    kind==='free'&&names.some(name=>/^lesson-\d+-.+\.js$/.test(name)))throw Error('Incorrect '+kind+' course edition')
  if(new Set(names).size!==names.length)throw Error('Duplicate asset')
  const referenced=new Set(),routes=new Set()
  const views=names.find(name=>typeof name==='string'&&name.startsWith('views-'))
  for(const name of names){
    if(typeof name!=='string'||!asset.test(name))throw Error('Unknown asset')
    const bytes=readFileSync(join(directory,'assets',name))
    if(!name.includes('-'+hash(bytes).slice(0,20)+'.'))throw Error('Stale asset')
    if(name.endsWith('.json')&&!lesson(JSON.parse(bytes)))throw Error('Invalid lesson')
    const main=name.startsWith('course-')
    if(main||name===views){
      const text=bytes.toString(),links=text.match(/network-[a-f0-9]{20}\.js\b/g)??[]
      // Once views owns the import, even a matching link in course is unexpected.
      if(views&&main&&links.length)throw Error('Stale network links')
      for(const file of links)routes.add(file)
      if(main)for(const file of text.match(/lesson-\d+-[a-f0-9]{20}\.(?:json|js)\b/g)??[])referenced.add(file)
    }
  }
  // Older pairs used an embedded model. Only the complete edition can
  // name an external model, which both the entry page and its routing module must use.
  const network=names.filter(name=>name.startsWith('network-'))
  const preloads=new Set(html.match(/network-[a-f0-9]{20}\.js\b/g)??[])
  if(network.length>(kind==='full'?1:0)||
    [routes,preloads].some(links=>links.size!==network.length||network.some(name=>!links.has(name))))throw Error('Stale network links')
  const lessons=names.filter(name=>name.startsWith('lesson-'))
  if(lessons.length!==referenced.size||lessons.some(file=>!referenced.has(file)))throw Error('Stale course links')
  function only(prefix,ext){
    const files=names.filter(name=>name.startsWith(prefix+'-')&&name.endsWith('.'+ext))
    if(files.length!==1)throw Error('Required asset missing or ambiguous')
    return 'assets/'+files[0]
  }
  const school=only('school','js'),course=only('course','js')
  if(!html.includes(school)||!html.includes(course))throw Error('Stale index')
  // The earlier, single-file bundles remain valid for local rollback.
  function optionalModule(stem,entry){
    const known=names.filter(name=>name.startsWith(stem+'-'))
    const pattern=new RegExp(stem+'-[a-f0-9]{20}\\.js\\b','g')
    for(const text of [html,readFileSync(join(directory,entry),'utf8')]){
      const references=new Set(text.match(pattern)??[])
      if(known.length>1||references.size!==known.length||known.some(file=>!references.has(file)))
        throw Error('Stale '+stem+' links')
    }
  }
  optionalModule('landing',school)
  optionalModule('assessment',course)
  optionalModule('views',course)
  if(kind==='full')only('lesson-11','js')
  const shared=[1,2,3,4].map(id=>only('lesson-'+id,'json'))
  const rehearsal=html.includes('<meta name="course-rehearsal" content="separate">')
  return {id:labels[0][1],index:hash(html),school,course,chapter:shared[2],shared,rehearsal}
}

export const pairLabel='PAIR.json'
export const pairText=manifest=>JSON.stringify(manifest,null,2)+'\n'
// Both a temporary build and an exported demo use this receipt. Only the two
// web/ trees are served. A temporary build also has offline files beside them.
function inspectPair({free,full}){
  const guestRoot=realpathSync(free),root=dirname(dirname(guestRoot))
  if(guestRoot!==join(root,'free','web')||realpathSync(full)!==join(root,'full','web'))
    throw Error('Expected free/web and full/web from one release')
  const sha256={}
  function scan(dir,prefix){
    for(const name of readdirSync(dir).sort()){
      const file=join(dir,name),stat=lstatSync(file),path=prefix+'/'+name
      if(stat.isDirectory()&&name==='assets'&&prefix.endsWith('/web'))scan(file,path)
      else if(stat.isFile())sha256[path]=hash(readFileSync(file))
      else throw Error('Unexpected directory or link '+path)
    }
  }
  scan(free,'free/web')
  scan(full,'full/web')
  const guest=readEdition(free,'free'),paid=readEdition(full,'full')
  if(guest.rehearsal!==paid.rehearsal)throw Error('Different payment modes')
  if(guest.course===paid.course)throw Error('Identical free and full loaders')
  // Never bless two builds if the common lessons changed between invocations.
  if(guest.shared.some((path,i)=>path!==paid.shared[i]))throw Error('Different shared lessons')
  const use='Учебный режим. Только для показа на 127.0.0.1. Сборка непригодна для публикации.'
  const manifest={use,editions:{free:guest.id,full:paid.id},sha256}
  return {file:join(root,pairLabel),guest,paid,manifest}
}

// Write once, while both fresh outputs are still private to the builder.
export function recordPair(pair){
  const {file,manifest}=inspectPair(pair)
  writeFileSync(file,pairText(manifest),{flag:'wx'})
}

export function readPair(pair){
  const result=inspectPair(pair)
  if(!lstatSync(result.file,{throwIfNoEntry:false})?.isFile()||
    readFileSync(result.file,'utf8')!==pairText(result.manifest))throw Error('Incorrect '+pairLabel)
  return result
}
