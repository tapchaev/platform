// Accounts of the school: sign-in with Yandex ID and one progress record per student.
// The site itself stays static. If this program is down, lessons keep working and
// the browser sends its progress later.
//
// What is kept: a keyed hash of the number Yandex issues for this site only, session
// hashes and the progress. No e-mail, Yandex login, IP address or Yandex token is stored.
import {createServer} from 'node:http'
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {createBackup} from '../school/backup.mjs'
import {chapters} from '../school/path.mjs'

const order=chapters.flatMap(c=>c.ids)
const minute=6e4,day=864e5,limit=2e6
const token=()=>randomBytes(32).toString('base64url')
const hash=text=>createHash('sha256').update(text).digest('base64url')
const same=(a,b)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b))

function memory(){
  const map=new Map()
  return {get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>{map.set(k,String(v))}}
}
// The same rules as for a progress file in the browser. Returns undefined for anything else.
export function combine(stored,sent){
  const store=memory(),backup=createBackup(store,order)
  for(const text of [stored,sent]){
    if(!text)continue
    const opened=backup.open(text)
    if(opened.error||!backup.add(opened))return
  }
  return backup.save()
}

export function openBase(file){
  const db=new DatabaseSync(file)
  // Deleted rows are overwritten in the file, not only unlinked.
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,who TEXT NOT NULL UNIQUE,created INTEGER NOT NULL,seen INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,expires INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS progress(user INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE,version INTEGER NOT NULL,changed INTEGER NOT NULL,data TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS logins(state TEXT PRIMARY KEY,browser TEXT NOT NULL,verifier TEXT NOT NULL,next TEXT NOT NULL,expires INTEGER NOT NULL) STRICT;`)
  return db
}

export function createAccounts({db,site,client,secret,pepper,oauth='https://oauth.yandex.ru',login='https://login.yandex.ru',fetch=globalThis.fetch,now=Date.now,log=console.error}){
  if(!site||!client||!secret||!pepper||pepper.length<32)throw Error('site, client, secret and a pepper of 32+ characters are required')
  const secure=site.startsWith('https://'),prefix=secure?'__Host-':''
  const back=site+'/api/login/done',life=90*day,silence=3*365*day
  const q=Object.fromEntries(Object.entries({
    begin:'INSERT INTO logins VALUES(?,?,?,?,?)',
    finish:'DELETE FROM logins WHERE state=? RETURNING browser,verifier,next,expires',
    user:'INSERT INTO users(who,created,seen) VALUES(?,?,?) ON CONFLICT(who) DO UPDATE SET seen=excluded.seen RETURNING id',
    seen:'UPDATE users SET seen=? WHERE id=?',silent:'DELETE FROM users WHERE seen<=?',
    open:'INSERT INTO sessions VALUES(?,?,?)',
    session:'SELECT user,expires FROM sessions WHERE hash=? AND expires>?',
    extend:'UPDATE sessions SET expires=? WHERE hash=?',
    close:'DELETE FROM sessions WHERE hash=?',
    closeAll:'DELETE FROM sessions WHERE user=?',
    forget:'DELETE FROM users WHERE id=?',
    read:'SELECT version,changed,data FROM progress WHERE user=?',
    write:'INSERT INTO progress VALUES(?,?,?,?) ON CONFLICT(user) DO UPDATE SET version=excluded.version,changed=excluded.changed,data=excluded.data',
    oldLogins:'DELETE FROM logins WHERE expires<=?',oldSessions:'DELETE FROM sessions WHERE expires<=?'
  }).map(([name,sql])=>[name,db.prepare(sql)]))

  // The policy promises: three years without a visit, and the account is gone.
  function sweep(){
    q.oldLogins.run(now());q.oldSessions.run(now())
    if(q.silent.run(now()-silence).changes)db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  }
  sweep()
  setInterval(sweep,day).unref()
  // Addresses live only in memory, for ten minutes, to stop floods of sign-ins.
  const visits=new Map()
  function busy(ip){
    const at=now()
    if(visits.size>5000)for(const [k,v] of visits)if(v.until<=at)visits.delete(k)
    const v=visits.get(ip)
    if(!v||v.until<=at){visits.set(ip,{n:1,until:at+10*minute});return false}
    return ++v.n>30
  }
  const cookie=(name,value,age,path='/')=>prefix+name+'='+value+'; Path='+path+'; Max-Age='+age+'; HttpOnly; SameSite=Lax'+(secure?'; Secure':'')
  function cookies(req){
    const out={}
    for(const part of (req.headers.cookie||'').split(';')){
      const at=part.indexOf('=')
      if(at>0)out[part.slice(0,at).trim()]=part.slice(at+1).trim()
    }
    return name=>out[prefix+name]||''
  }
  function reply(res,status,body,headers={}){
    const text=body===undefined?'':JSON.stringify(body)
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Length':Buffer.byteLength(text),...headers})
    res.end(text)
  }
  const move=(res,to,set=[])=>reply(res,303,undefined,{Location:to,'Set-Cookie':set})
  function who(req){
    const value=cookies(req)('session')
    if(!value)return null
    const key=hash(value),row=q.session.get(key,now())
    return row?{user:row.user,key,expires:row.expires,value}:null
  }
  async function body(req){
    if(!/^application\/json\b/.test(req.headers['content-type']||''))throw Object.assign(Error('type'),{status:415})
    const parts=[];let size=0
    for await(const part of req){
      size+=part.length
      if(size>limit)throw Object.assign(Error('size'),{status:413})
      parts.push(part)
    }
    try{return JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{throw Object.assign(Error('json'),{status:400})}
  }

  // Only places inside the course, so the address cannot lead the student elsewhere.
  const place=next=>/^\/(?:[a-z]+(?:\/\d{1,2})?)?$/.test(next||'')?next:'/profile'
  const home=(next,state)=>site+'/#'+next+'?account='+state
  function start(req,res,url){
    sweep()
    const state=token(),browser=token(),verifier=token(),next=place(url.searchParams.get('next'))
    q.begin.run(hash(state),hash(browser),verifier,next,now()+10*minute)
    const to=new URL('/authorize',oauth)
    to.search=new URLSearchParams({response_type:'code',client_id:client,redirect_uri:back,state,code_challenge:hash(verifier),code_challenge_method:'S256'})
    move(res,to.href,[cookie('login',browser,600)])
  }
  async function identify(code,verifier){
    const signal=AbortSignal.timeout(8000)
    const answer=await fetch(new URL('/token',oauth),{method:'POST',signal,redirect:'error',body:new URLSearchParams({grant_type:'authorization_code',code,client_id:client,client_secret:secret,code_verifier:verifier})})
    if(!answer.ok)throw Error('token '+answer.status)
    const {access_token}=await answer.json()
    if(typeof access_token!=='string')throw Error('no token')
    const info=await fetch(new URL('/info?format=json',login),{signal,redirect:'error',headers:{Authorization:'OAuth '+access_token}})
    if(!info.ok)throw Error('info '+info.status)
    const person=await info.json()
    // A token issued to another application must not open an account here.
    if(person.client_id!==client||typeof person.psuid!=='string'||!person.psuid)throw Error('unexpected identity')
    return createHmac('sha256',pepper).update(person.psuid).digest('base64url')
  }
  async function finish(req,res,url){
    const state=url.searchParams.get('state')||'',row=q.finish.get(hash(state)),clear=cookie('login','',0)
    const browser=cookies(req)('login')
    if(!row||row.expires<=now()||!browser||!same(hash(browser),row.browser))return move(res,home('/profile','expired'),[clear])
    if(url.searchParams.get('error'))return move(res,home(row.next,'cancelled'),[clear])
    const code=url.searchParams.get('code')
    if(!code)return move(res,home(row.next,'failed'),[clear])
    let person
    try{person=await identify(code,row.verifier)}catch(e){log('login: '+e.message);return move(res,home(row.next,'failed'),[clear])}
    const old=who(req)
    if(old)q.close.run(old.key)
    const {id}=q.user.get(person,now(),now()),value=token()
    q.open.run(hash(value),id,now()+life)
    move(res,home(row.next,'in'),[clear,cookie('session',value,life/1000)])
  }
  async function save(req,res,me){
    const sent=await body(req)
    if(typeof sent?.progress!=='string')return reply(res,400,{error:'progress'})
    // No await between reading and writing: two devices cannot overwrite each other.
    const row=q.read.get(me.user),data=combine(row?.data,sent.progress)
    if(data===undefined)return reply(res,422,{error:'progress'})
    if(data.length>limit)return reply(res,413,{error:'size'})
    const before=row&&JSON.stringify(JSON.parse(row.data).data)
    if(before===JSON.stringify(JSON.parse(data).data))return reply(res,200,{version:row.version,changed:row.changed,progress:row.data})
    const version=(row?.version||0)+1,changed=now()
    q.write.run(me.user,version,changed,data)
    reply(res,200,{version,changed,progress:data})
  }

  async function handle(req,res){
    const url=new URL(req.url,'http://x'),at=req.method+' '+url.pathname
    if(at==='GET /api/healthz')return reply(res,200,{ok:!!db.prepare('SELECT 1 one').get().one})
    if(at==='GET /api/login'||at==='GET /api/login/done'){
      if(busy(String(req.headers['x-real-ip']||req.socket.remoteAddress)))return move(res,home('/profile','busy'))
      return at==='GET /api/login'?start(req,res,url):finish(req,res,url)
    }
    const me=who(req)
    if(at==='GET /api/me'){
      if(!me)return reply(res,200,{in:false})
      const row=q.read.get(me.user),set={}
      // Whoever keeps studying stays signed in.
      if(me.expires-now()<life-day){q.extend.run(now()+life,me.key);q.seen.run(now(),me.user);set['Set-Cookie']=cookie('session',me.value,life/1000)}
      return reply(res,200,{in:true,version:row?.version||0,changed:row?.changed||0},set)
    }
    if(at==='GET /api/progress'){
      if(!me)return reply(res,401,{error:'login'})
      const row=q.read.get(me.user)
      return reply(res,200,{version:row?.version||0,changed:row?.changed||0,progress:row?.data||null})
    }
    if(['PUT /api/progress','POST /api/logout','POST /api/logout-everywhere','POST /api/forget'].includes(at)){
      // Another site may make the browser send a request, but cannot forge its origin.
      if(req.headers.origin!==site)return reply(res,403,{error:'origin'})
      const out={'Set-Cookie':cookie('session','',0)}
      if(!me)return reply(res,at==='POST /api/logout'?200:401,{error:'login'},out)
      if(at==='PUT /api/progress')return save(req,res,me)
      if(at==='POST /api/logout')q.close.run(me.key)
      else if(at==='POST /api/logout-everywhere')q.closeAll.run(me.user)
      else{q.forget.run(me.user);db.exec('PRAGMA wal_checkpoint(TRUNCATE)')}
      return reply(res,200,{ok:true},out)
    }
    reply(res,404,{error:'address'})
  }
  return createServer({maxHeaderSize:16384,requestTimeout:30000},(req,res)=>{
    handle(req,res).catch(e=>{
      if(!e.status)log('request: '+e.message)
      if(res.headersSent)return res.destroy()
      reply(res,e.status||500,{error:e.status?e.message:'server'},{Connection:'close'})
    })
  })
}
