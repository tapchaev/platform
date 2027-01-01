// Disposable SQLite files for a local, offline course rehearsal. No caller
// can nominate a directory, a DB connection, an existing backup or a secret.
import {randomBytes} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {openBase} from './accounts.mjs'

const handles=new WeakMap(),disposable=new WeakMap()
const copyTool=fileURLToPath(new URL('./copy.mjs',import.meta.url))
const guard=ok=>{if(!ok)throw Error('Invalid rehearsal store')}
export const isRehearsalFile=db=>disposable.has(db)
// The return URL is part of a provider's idempotent request. Reuse the
// ephemeral loopback port after a restart or fail before serving a new URL.
export async function listenOnLoopback(server,db){
  const binding=disposable.get(db)
  guard(!binding?.starting)
  if(binding)binding.starting=true
  try{
    await new Promise((resolve,reject)=>server.once('error',reject).listen(binding?.port||0,'127.0.0.1',resolve))
    if(binding)binding.port=server.address().port
  }finally{if(binding)binding.starting=false}
}
export function openRehearsal(key){
  guard(handles.has(key))
  return handles.get(key)()
}

export function courseFiles(created){
  guard(Number.isSafeInteger(created)&&created>0)
  const shopCreatedAt=new Date(created).toISOString()
  const directory=mkdtempSync(join(tmpdir(),'cyberobarg-rehearsal-'))
  const pepper=randomBytes(32).toString('base64url')
  const opened=new Set(),copies=new Set(),binding={port:0}
  let closed=false
  function filename(name){
    guard(!closed&&typeof name==='string'&&/^[a-z]{1,24}$/.test(name))
    return join(directory,name+'.db')
  }
  function store(name){
    const file=filename(name),key=Object.freeze({})
    handles.set(key,()=>{
      guard(!closed)
      const db=openBase(file)
      opened.add(db)
      disposable.set(db,binding)
      return {db,pepper,shopCreatedAt}
    })
    return key
  }
  function copy(from,to){
    const src=filename(from),dest=filename(to)
    execFileSync(process.execPath,[copyTool,src,dest],{env:{},stdio:'pipe'})
    copies.add(dest)
  }
  // An explicit transfer out of a locked, single-order snapshot. Never
  // rewrite a donor. The target stays locked pending independent comparison
  // of ownership, progress, accepted terms, receipts and the bank ledger.
  function transfer(from,to){
    const src=filename(from),dest=filename(to)
    guard(src!==dest&&copies.has(src))
    const {db}=openRehearsal(store(to))
    try{
      db.prepare('ATTACH DATABASE ? AS backup').run(src)
      db.exec('BEGIN IMMEDIATE')
      const schema=(base,table)=>db.prepare('PRAGMA '+base+'.table_info('+table+')').all()
      guard(!schema('backup','orders').some(c=>c.name==='previous')&&schema('main','orders').at(-1)?.name==='previous')
      guard(db.prepare('SELECT 1 FROM backup.recovery_lock').get())
      const tables=['users','email_links','consents','progress','past_lessons','orders',
        'order_acceptances','payment_methods','receipts','refunds','yoo_requests']
      if(schema('main','lab_attempts').length){
        guard(!db.prepare('SELECT 1 FROM backup.lab_stations').get())
        guard(!db.prepare("SELECT 1 FROM backup.lab_attempts WHERE ticket IS NOT NULL OR status='checking'").get())
        tables.push('lab_stations','lab_attempts')
      }
      // Static table names only. A changed schema or unknown records must
      // stop the exercise instead of producing an incomplete "success".
      const names=[...tables,'sessions','logins','recovery_lock'].sort()
      for(const base of ['main','backup']){
        const rows=db.prepare("SELECT name FROM "+base+".sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name").all()
        guard(rows.length===names.length&&rows.every((r,i)=>r.name===names[i]))
        for(const table of ['logins','sessions'])guard(!db.prepare('SELECT 1 FROM '+base+'.'+table).get())
      }
      db.exec('INSERT INTO main.recovery_lock VALUES(1)')
      for(const name of tables){
        guard(!db.prepare('SELECT 1 FROM main.'+name).get())
        const shape=schema('main',name)
        if(name==='orders')shape.pop()
        guard(JSON.stringify(shape)===JSON.stringify(schema('backup',name)))
        const previous=name==='orders'?',NULL':''
        db.exec('INSERT INTO main.'+name+' SELECT *'+previous+' FROM backup.'+name)
      }
      guard(!db.prepare('PRAGMA main.foreign_key_check').get())
      db.exec('COMMIT')
    }finally{db.close()} // Rolls back every table on error.
  }
  function clean(){
    if(closed)return
    closed=true
    for(const db of opened)if(db.isOpen)db.close()
    rmSync(directory,{recursive:true,force:true})
  }
  return {store,copy,transfer,clean}
}
