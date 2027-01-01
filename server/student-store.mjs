import {createHmac} from 'node:crypto'
import {closeSync,lstatSync,openSync,readFileSync,readdirSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {isDeepStrictEqual} from 'node:util'
import {openBase} from './accounts.mjs'

const audience='students-2027'
const marker='CREATE TABLE student_store(id INTEGER PRIMARY KEY CHECK(id=1),client TEXT,proof TEXT NOT NULL) STRICT'
const lock='CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY CHECK(id=1)) STRICT'
const proof=(pepper,client)=>createHmac('sha256',pepper).update(audience+'\0'+(client??'')).digest('base64url')
function configuration({pepper,client}){
  if(typeof pepper!=='string'||pepper.trim().length<32||
     client!=null&&(typeof client!=='string'||!client||/[\s\0]/.test(client)))
    throw Error('Invalid student configuration')
}

// Derive the exact account schema from this release without ever running
// migrations against a supplied database to decide whether it belongs here.
const schema=db=>db.prepare(`SELECT type,name,tbl_name,sql FROM sqlite_schema
  WHERE name NOT GLOB 'sqlite_*' AND NOT(type='table' AND name='recovery_lock') ORDER BY type,name`).all()
let expected
function studentSchema(){
  if(!expected){
    const empty=openBase(':memory:')
    try{empty.exec(marker);expected=schema(empty)}finally{empty.close()}
  }
  return expected
}
function validate(db,config,{locked=false,allowFirstClient=false}={}){
  configuration(config)
  const {pepper,client}=config
  const recovery=db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name='recovery_lock'").get()
  if(recovery&&recovery.sql!==lock||
     !!(recovery&&db.prepare('SELECT 1 FROM recovery_lock').get())!==locked)
    throw Error('Unexpected student recovery lock')
  if(db.prepare('PRAGMA user_version').get().user_version!==1||
     db.prepare('PRAGMA journal_mode').get().journal_mode!=='wal'||
     !isDeepStrictEqual(schema(db),studentSchema())||
     db.prepare('PRAGMA foreign_key_check').get()||
     db.prepare("SELECT 1 FROM users WHERE who GLOB 'tester.*'").get())
    throw Error('Student database required')
  const row=db.prepare('SELECT client,proof FROM student_store WHERE id=1').get()
  if(!row||row.proof!==proof(pepper,row.client)||
     client&&client!==row.client&&!(allowFirstClient&&row.client===null))
    throw Error('Student identity configuration differs')
}

// Validation alone must never create a marker, enroll an OAuth client or
// allow a locked database to reach the login and profile cleanup handlers.
export function requireStudentStorage(db,config){
  validate(db,config)
}
export function requireStudentSnapshot(db,config){
  validate(db,config,{locked:true})
}

export function openStudentStore(root,config){
  configuration(config)
  const {pepper,client}=config
  const file=join(root,'accounts.db'),permit=join(root,'.first-run')
  const info=path=>lstatSync(path,{throwIfNoEntry:false})
  const regular=s=>s?.isFile()&&s.nlink===1
  if(!info(root)?.isDirectory())throw Error('Student data directory required')
  const existing=info(file)
  if(!existing){
    if(readdirSync(root).length!==1||!regular(info(permit))||readFileSync(permit,'utf8')!==audience+'\n')
      throw Error('Student initialization refused')
    unlinkSync(permit)
    closeSync(openSync(file,'wx',0o600))
  }else{
    if(!regular(existing)||!existing.size||info(permit))throw Error('Check the existing student database')
    for(const suffix of ['-wal','-shm','-journal']){
      const sidecar=info(file+suffix)
      if(sidecar&&!regular(sidecar))throw Error('Check the student database journal')
    }
    const previous=new DatabaseSync(file,{readOnly:true})
    try{validate(previous,config,{allowFirstClient:true})}finally{previous.close()}
  }
  const db=openBase(file)
  try{
    db.exec('BEGIN IMMEDIATE')
    if(!existing){
      db.exec(marker)
      db.prepare('INSERT INTO student_store VALUES(1,?,?)').run(client??null,proof(pepper,client))
    }else if(client){
      // Disabling Yandex leaves its binding intact. Only the first enable
      // may pin the public client ID, including across concurrent restarts.
      db.prepare('UPDATE student_store SET client=?,proof=? WHERE id=1 AND client IS NULL AND proof=?')
        .run(client,proof(pepper,client),proof(pepper,null))
    }
    requireStudentStorage(db,config)
    db.exec('COMMIT')
    return db
  }catch(error){
    db.close()
    throw error
  }
}
