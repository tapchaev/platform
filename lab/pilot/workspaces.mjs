import {readFile,readdir,mkdir,writeFile,rename} from 'node:fs/promises'
import path from 'node:path'

// A course ID (e.g. linux-01) continues to select the same lesson, IP and SSH
// port. Switch the entire pair of *powered-off* VMs to different records, keys,
// disks and snapshots. No rollback, deletion or guessing from snapshot dates.
export async function openWorkspaces(dir,lessons,machines){
 const file=path.join(dir,'workspaces.json')
 const demos=lessons.filter(l=>l.example)
 const target=n=>demos.find(l=>l.n===n)
 const group=l=>[...l.ids].sort().join('+')
 const groups=new Map(demos.map(l=>[group(l),l.ids]))
 const keys=new Map()
 for(const [key,ids] of groups)for(const id of ids){
  if(keys.has(id))throw Error('Пересечение групп учебных машин.')
  keys.set(id,key)
 }
 const legacy=new Set((await readdir(dir).catch(e=>{if(e.code==='ENOENT')return [];throw e}))
  .filter(name=>/^example-\d+$/.test(name)).map(name=>Number(name.slice(8))))
 let state={version:1,active:{},prepared:[],attempts:[]}
 try{state=JSON.parse(await readFile(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
 const valid=(key,mode)=>mode&&target(mode.n)&&group(target(mode.n))===key&&['own','demo'].includes(mode.kind)
 if(state?.version!==1||!state.active||!['prepared','attempts'].every(k=>Array.isArray(state[k])&&state[k].every(target))||
    !Object.entries(state.active).every(([key,v])=>valid(key,v)&&(!v.back||(v.kind==='demo'&&valid(key,v.back)&&v.back.kind==='own'&&!v.back.back))))
   throw Error('Проверь файл учебных машин workspaces.json. Переключение приостановлено, чтобы сохранить работу.')
 function apply(){
  for(const vm of machines){
   const mode=state.active[keys.get(vm.id)]
   if(mode)vm.area=mode.kind+'-'+mode.n
   else delete vm.area
  }
 }
 apply()
 async function save(next){
  await mkdir(dir,{recursive:true})
  await writeFile(file+'.new',JSON.stringify(next),{mode:0o600})
  await rename(file+'.new',file)
  state=next
  apply()
 }
 function current(n){
  const task=lessons.find(l=>l.n===n)
  return [...new Set(task.ids.map(id=>state.active[keys.get(id)]).filter(Boolean))]
 }
 function examples(){
  return lessons.filter(l=>{
   const active=current(l.n)
   return active.some(v=>v.kind==='demo')||(!active.length&&l.example&&legacy.has(l.n))
  }).map(l=>l.n)
 }
 async function select(n,action){
  const lesson=target(n)
  if(!lesson||!['own','example','resume'].includes(action))throw Error('Нет такого режима работы.')
  const key=group(lesson),next=structuredClone(state),prev=next.active[key]
  if(action==='resume'){
   if(!prev||prev.n!==n)throw Error('Режим работы уже изменился. Обнови лабораторию.')
   if(prev.back)next.active[key]=prev.back
   else delete next.active[key]
  }else if(action==='own'){
   next.active[key]={kind:'own',n}
   if(!next.attempts.includes(n))next.attempts.push(n)
  }else{
   const back=prev?.kind==='own'?prev:prev?.back
   next.active[key]={kind:'demo',n,...(back?{back}:{})}
  }
  await save(next)
 }
 async function finish(n){
  if(!target(n)||!current(n).some(m=>m.kind==='demo'&&m.n===n))throw Error('Пример не выбран.')
  if(!state.prepared.includes(n))await save({...state,prepared:[...state.prepared,n]})
 }
 return {select,current,examples,finish,deployed:n=>state.prepared.includes(n),
  summary:()=>({active:Object.values(state.active),attempts:state.attempts,prepared:state.prepared})}
}
