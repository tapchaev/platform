// One student's browser history and independently verified Lab work.
// Read-only. This is neither a route authorizer nor an issuer of credentials.
import {createBackup} from '../school/backup.mjs'
import {chapters,works} from '../school/path.mjs'
import {lessons as networks} from '../school/net/lessons.mjs'
import {lessons as applications} from '../school/app/lessons.mjs'

const linuxIds=chapters.flatMap(chapter=>chapter.ids)
const netIds=networks.map(lesson=>lesson.id),appIds=applications.map(lesson=>lesson.id)
// Work numbers follow the published matrix. Suggest the next task in course order.
const workIds=linuxIds.filter(id=>works.slice(2).includes(id))
const backup=createBackup({length:0,getItem:()=>null},linuxIds)

// Same saved-command replay as createLinuxPath in school/progress.js. In an
// account backup the older first-lesson records are shape-checked only. A
// sequence of the correct command names with wrong paths is insufficient.
function introPassed(id,commands){
  if(!Array.isArray(commands)||commands.length>12||commands.some(s=>typeof s!=='string'||s.length>150))return false
  const host=/^(hostname|uname -n|cat \/etc\/hostname)$/,pwd=/^pwd( -[LP])?$/
  const home='/home/student',sites=home+'/sites',project=sites+'/catalog',images=project+'/images'
  const goals=id===1?[host,/^(whoami|id -un)$/,pwd,host]:
    [['ls',home],['cd',sites],['mkdir',project],['cd',project],pwd,['mkdir',images],['cd',images],pwd]
  const dirs=new Set(['','/home',home,sites,home+'/documents'])
  let step=0,cwd=home
  for(const raw of commands){
    const line=raw.trim().replace(/\s+/g,' ').replace(/\bportfolio\b/g,'catalog'),goal=goals[step]
    if(Array.isArray(goal)){
      const [cmd,...args]=line.split(' ')
      if(cmd!==goal[0])continue
      const parents=cmd==='mkdir'&&args[0]==='-p'
      if(parents||cmd==='ls'&&/^-(a|l|la|al|1)$/.test(args[0]))args.shift()
      if(args.length>1||!args.length&&cmd!=='ls')continue
      const path=(args[0]||'.').replace(/^~(?=\/|$)/,home).replace(/^(["'])([^"']+)\1$/,'$2')
      let dir=path.startsWith('/')?'':cwd
      for(const part of path.split('/').filter(Boolean)){
        if(!dirs.has(dir)&&!(parents&&dir===goal[1]&&part==='.')){dir=null;break}
        if(part==='..')dir=dir.slice(0,dir.lastIndexOf('/'))
        else if(part!=='.')dir+='/'+part
      }
      if(dir!==goal[1])continue
      if(cmd==='cd')cwd=dir
      if(cmd==='mkdir')dirs.add(dir)
    }else if(!goal.test(line))continue
    if(++step===goals.length)return true
  }
  return false
}

function section(order,credits){
  const done=new Set(credits),ids=order.filter(id=>done.has(id))
  return {done:ids.length,total:order.length,ids,next:order.find(id=>!done.has(id))??null}
}

function summarize(progress,verified){
  const saved=backup.open(progress).data??new Map()
  const history=saved.get('cyborg.linux.path.v1')?.history.map(entry=>entry.id)??[]
  const first=saved.get('cyborg.linux.first.v1')
  for(const id of [1,2])if(introPassed(id,first?.[id]?.passed))history.push(id)
  const finished=key=>Object.keys(saved.get(key)?.done??{}).map(Number)
  const linux=section(linuxIds,history)
  const net=section(netIds,finished('cyborg.linux.net.v1'))
  const app=section(appIds,finished('cyborg.linux.app.v1'))
  const done=linux.done+net.done+app.done,total=linux.total+net.total+app.total
  const browser={done,total,complete:done===total}
  // Backup receipts, order status and introductory challenges never grant credit.
  const practice=section(workIds,verified)
  return {linux,net,app,browser,practice,complete:browser.complete&&practice.done===practice.total}
}

// Inject a synchronous server-side reader of verified permanent lesson IDs
// for this account only. The session, not the request body, supplies user.
export function createCourseOutcome({db,readVerifiedWorks=()=>[]}){
  const progress=db.prepare('SELECT p.data FROM users u LEFT JOIN progress p ON p.user=u.id WHERE u.id=?')
  return function outcome(user){
    if(!Number.isSafeInteger(user)||user<=0)return null
    const row=progress.get(user)
    if(!row)return null
    const verified=readVerifiedWorks(user)
    if(!Array.isArray(verified))throw TypeError('Expected confirmed Lab lesson IDs')
    return summarize(row.data,verified)
  }
}
