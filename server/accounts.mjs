// Accounts of the school: Yandex ID, optional email codes and one progress record per student.
// The site itself stays static. If this program is down, lessons keep working and
// the browser sends its progress later.
//
// What is kept: a keyed hash of the number Yandex issues for this site only, session
// hashes and the progress. No e-mail, Yandex login, IP address or Yandex token is stored.
import {createServer} from 'node:http'
import {createMail} from './mail.mjs'
import {createHash,createHmac,randomBytes} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {createBackup} from '../school/backup.mjs'
import {chapters} from '../school/path.mjs'

const order=chapters.flatMap(c=>c.ids)
const minute=6e4,day=864e5,limit=2e6
const token=()=>randomBytes(32).toString('base64url')
const hash=text=>createHash('sha256').update(text).digest('base64url')
export const profileKey=row=>hash(row.who+":"+row.created)
// Earlier snapshots kept sessions and pending logins as bare base64url hashes.
// The dot cannot occur in those keys, including ones written after a downgrade.
const authKey=value=>'v2.'+hash(value)
const hasOrders=db=>!!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='orders'").get()

function memory(){
  const map=new Map()
  return {get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>{map.set(k,String(v))}}
}
// The same rules as for a progress file in the browser. Returns undefined for anything else.
export function combine(stored,sent,editSettings=false){
  const store=memory(),backup=createBackup(store,order),display='cyborg.linux.display.v1'
  for(const text of [stored,sent]){
    if(!text)continue
    const opened=backup.open(text)
    if(opened.error||!backup.add(opened))return
    // A file import fills gaps. An edit from a synced device may also
    // replace its own settings, never those of a newer server revision.
    if(editSettings&&text===sent&&opened.data.has(display))store.setItem(display,JSON.stringify(opened.data.get(display)))
  }
  return backup.save()
}

export function openBase(file){
  const db=new DatabaseSync(file)
  try{
    // Deleted rows are overwritten in the file, not only unlinked.
    db.exec('PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; BEGIN IMMEDIATE')
    const existing=db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name IN ('users','orders')").get()
    const legacy=db.prepare('PRAGMA user_version').get().user_version===0
    // The old VACUUM INTO tool also works on a newer schema. Its output
    // loses WAL mode. Check before enabling WAL, including on a failed retry.
    const journal=db.prepare('PRAGMA journal_mode').get().journal_mode
    const recover=existing&&(legacy||!['wal','memory'].includes(journal))
    db.exec(`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,who TEXT NOT NULL UNIQUE,created INTEGER NOT NULL,seen INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS email_links(identity TEXT PRIMARY KEY,user INTEGER NOT NULL UNIQUE REFERENCES users ON DELETE CASCADE) STRICT;
      CREATE TABLE IF NOT EXISTS consents(user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
        version TEXT NOT NULL,digest TEXT NOT NULL,accepted INTEGER NOT NULL,PRIMARY KEY(user,version,digest)) STRICT;
      CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,expires INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS progress(user INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE,version INTEGER NOT NULL,changed INTEGER NOT NULL,data TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS logins(state TEXT PRIMARY KEY,browser TEXT NOT NULL,verifier TEXT NOT NULL,next TEXT NOT NULL,expires INTEGER NOT NULL) STRICT;`)
    // A snapshot from before the store existed may predate a charge.
    if(legacy)db.exec('PRAGMA user_version=1')
    if(recover)db.exec(`CREATE TABLE IF NOT EXISTS recovery_lock(id INTEGER PRIMARY KEY CHECK(id=1)) STRICT;
      INSERT OR IGNORE INTO recovery_lock VALUES(1);
      DELETE FROM sessions; DELETE FROM logins;`)
    // Also discard credentials written by an older server after a downgrade.
    else db.exec(`DELETE FROM sessions WHERE instr(hash,'.')=0;
      DELETE FROM logins WHERE instr(state,'.')=0;`)
    db.exec('COMMIT; PRAGMA journal_mode=WAL')
  }catch(error){
    db.close() // rolls back the entire migration
    throw error
  }
  return db
}

function accountRoutes({db,site,client,secret,pepper,consent,orders,past,lab,tester,sendCode,demoMail=false,serveCourse,cookieScope='',sessionChoice=false,oauth='https://oauth.yandex.ru',login='https://login.yandex.ru',fetch=globalThis.fetch,now=Date.now,log=console.error},registration,students){
  if(!site||(!tester&&!(registration?.email&&!client&&!secret)&&(!client||!secret))||!pepper||pepper.length<32)throw Error('site, client, secret and a pepper of 32+ characters are required')
  if(tester&&(orders||client||secret||sendCode||demoMail||!consent||!sessionChoice||!serveCourse||hasOrders(db)))
    throw Error('A tester cohort requires isolated profiles without external providers')
  if(consent!==undefined&&![consent?.version,consent?.text].every(v=>typeof v==='string'&&v.trim()))throw Error('consent version and text required')
  const policy=consent&&{version:consent.version,text:consent.text}
  const mail=createMail({sendCode,demoMail,site,pepper,now})
  const member=students&&accountRoutes({db:students.db,site,pepper:students.pepper,consent:students.consent,
    client:students.client,secret:students.secret,sendCode:students.sendCode,fetch:students.fetch,
    sessionChoice:true,cookieScope,now,log},registration)
  // A change of policy invalidates any outstanding approval, including a legacy login.
  const digest=policy?hash(JSON.stringify(policy)):''
  const binding=browser=>hash(browser+':'+digest)
  const secure=site.startsWith('https://'),prefix=(secure?'__Host-':'')+cookieScope
  const back=site+'/api/login/done',life=90*day,silence=3*365*day
  const keepOrders=hasOrders(db)?' AND NOT EXISTS (SELECT 1 FROM orders WHERE user=users.id)':''
  const q=Object.fromEntries(Object.entries({
    begin:'INSERT INTO logins VALUES(?,?,?,?,?)',
    finish:'DELETE FROM logins WHERE state=? AND browser=? RETURNING verifier,next,expires',
    agree:'INSERT INTO consents(user,version,digest,accepted) VALUES(?,?,?,?) ON CONFLICT DO NOTHING',
    user:'INSERT INTO users(who,created,seen) VALUES(?,?,?) ON CONFLICT(who) DO UPDATE SET seen=excluded.seen RETURNING id',
    emailOwner:'SELECT user FROM email_links WHERE identity=?',
    email:'SELECT identity FROM email_links WHERE user=?',
    link:'INSERT INTO email_links(identity,user) VALUES(?,?)',
    seen:'UPDATE users SET seen=? WHERE id=?',silent:'DELETE FROM users WHERE seen<=?'+keepOrders,
    open:'INSERT INTO sessions VALUES(?,?,?)',
    session:'SELECT user,expires,who,created FROM sessions JOIN users ON users.id=sessions.user WHERE hash=? AND expires>?',
    extend:'UPDATE sessions SET expires=? WHERE hash=?',
    close:'DELETE FROM sessions WHERE hash=?',
    closeAll:'DELETE FROM sessions WHERE user=?',
    forget:'DELETE FROM users WHERE id=?'+keepOrders,
    read:'SELECT version,changed,data FROM progress WHERE user=?',
    write:'INSERT INTO progress VALUES(?,?,?,?) ON CONFLICT(user) DO UPDATE SET version=excluded.version,changed=excluded.changed,data=excluded.data',
    oldLogins:'DELETE FROM logins WHERE expires<=?',oldSessions:'DELETE FROM sessions WHERE expires<=?'
  }).map(([name,sql])=>[name,db.prepare(sql)]))

  const studentLock=registration&&!tester&&db.prepare("SELECT 1 FROM sqlite_schema WHERE name='recovery_lock' AND type='table'")
  const recovering=()=>!!orders?.recovering?.()||!!tester?.recovering()||
    !!(studentLock&&studentLock.get()&&db.prepare('SELECT 1 FROM recovery_lock').get())
  // Keep the full set of profiles until offline comparison finishes.
  // Expired session and login credentials are still removed immediately.
  function sweep(){
    q.oldLogins.run(now());q.oldSessions.run(now())
    if(recovering())return
    if(q.silent.run(now()-silence).changes)db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  }
  sweep()

  // Keep only temporary rate-limit keys, including on a quiet server.
  const visits=new Map(),salt=token()
  function busy(ip){
    const at=now(),key=hash(salt+ip),v=visits.get(key)
    if(!v||v.until<=at){
      if(visits.size>=5000)for(const [k,entry] of visits)if(entry.until<=at)visits.delete(k)
      if(visits.size>=5000)return true
      visits.set(key,{n:1,until:at+10*minute})
      return false
    }
    return ++v.n>30
  }
  const cookie=(name,value,age,path='/')=>prefix+name+'='+value+'; Path='+path+(age===null?'':'; Max-Age='+age)+'; HttpOnly; SameSite=Lax'+(secure?'; Secure':'')
  function cookies(req){
    const out={}
    for(const part of (req.headers.cookie||'').split(';')){
      const at=part.indexOf('=')
      if(at>0)out[part.slice(0,at).trim()]=part.slice(at+1).trim()
    }
    return name=>out[prefix+name]||''
  }
  function reply(res,status,body,headers={},head=false){
    const text=head||body===undefined?'':JSON.stringify(body)
    const size=head?{}:{'Content-Length':Buffer.byteLength(text)}
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...size,...headers})
    res.end(text)
  }
  const move=(res,to,set=[])=>reply(res,303,undefined,{Location:to,'Set-Cookie':set})
  function who(req){
    const value=cookies(req)('session')
    if(!value)return null
    const key=authKey(value),row=q.session.get(key,now())
    if(tester&&row&&!tester.active(row.user))return null
    return row?{profile:profileKey(row),user:row.user,key,expires:row.expires,value,
      ...(demoMail&&serveCourse?{trialProfile:row.who.startsWith('mail.')?'mail':'shared'}:{})}:null
  }
  async function body(req,raw=false,maximum=limit){
    if(!/^application\/json\b/.test(req.headers['content-type']||''))throw Object.assign(Error('type'),{status:415})
    const parts=[];let size=0
    for await(const part of req){
      size+=part.length
      if(size>maximum)throw Object.assign(Error('size'),{status:413})
      parts.push(part)
    }
    if(raw)return Buffer.concat(parts)
    try{return JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{throw Object.assign(Error('json'),{status:400})}
  }

  // Only places inside the course, so the address cannot lead the student elsewhere.
  const place=next=>{
    if(/^\/(?:[a-z]+(?:\/\d{1,2})?)?$/.test(next||''))return next
    // Only the loopback course supports a nested order bookmark. It stays
    // inside the site fragment and cannot select the OAuth return URL.
    if(serveCourse&&/^\/order\?next=(?:[a-z0-9-]|%2F|%3F|%3D){1,64}$/.test(next||''))return next
    return '/profile'
  }
  const home=(next,state)=>site+'/#'+next+(next.includes('?')?'&':'?')+'account='+state
  function start(req,res,url,temporary){
    sweep()
    const state=token(),browser=(temporary?'short.':'')+token(),verifier=token(),next=place(url.searchParams.get('next'))
    q.begin.run(authKey(state),binding(browser),verifier,next,now()+10*minute)
    const to=new URL('/authorize',oauth)
    // Never inherit extra permissions if the provider settings change.
    to.search=new URLSearchParams({response_type:'code',client_id:client,redirect_uri:back,scope:'login:info',
      state,code_challenge:hash(verifier),code_challenge_method:'S256'})
    move(res,to.href,[cookie('login',browser,600)])
  }
  async function identify(code,verifier){
    const signal=AbortSignal.timeout(8000)
    const answer=await fetch(new URL('/token',oauth),{method:'POST',signal,redirect:'error',body:new URLSearchParams({grant_type:'authorization_code',code,client_id:client,client_secret:secret,code_verifier:verifier})})
    if(!answer.ok)throw Error('token '+answer.status)
    const {access_token}=await answer.json()
    if(typeof access_token!=='string'||!access_token.trim())throw Error('no token')
    const info=await fetch(new URL('/info?format=json',login),{signal,redirect:'error',headers:{Authorization:'OAuth '+access_token}})
    if(!info.ok)throw Error('info '+info.status)
    const person=await info.json()
    // A token issued to another application must not open an account here.
    if(person.client_id!==client||typeof person.psuid!=='string'||!person.psuid.trim())throw Error('unexpected identity')
    return createHmac('sha256',pepper).update(person.psuid).digest('base64url')
  }
  // The provider may take seconds to answer. A fresh request from the
  // browser between identification and login carries its current cookies.
  // A second tab may have opened a different profile in the meantime.
  const confirmations=new Map()
  function cancelLogin(req,res){
    confirmations.delete(binding(cookies(req)('login')))
    return move(res,home('/profile','changed'),[cookie('login','',0)])
  }
  async function finish(req,res,url,confirming=false){
    const states=url.searchParams.getAll('state'),browser=cookies(req)('login')
    const key=browser&&binding(browser)
    const row=confirming?confirmations.get(key):key&&states.length===1&&q.finish.get(authKey(states[0]),key)
    if(confirming){
      if(!row||states.length!==1||row.state!==states[0])return move(res,home('/profile','expired'))
      confirmations.delete(key)
    }
    if(!row)return move(res,home('/profile','expired'))
    const clear=cookie('login','',0)
    const stop=reason=>move(res,home(row.next,reason),[clear])
    if(row.expires<=now())return stop('expired')
    if(url.searchParams.has('error'))return stop('cancelled')
    const codes=url.searchParams.getAll('code')
    if(!confirming&&(codes.length!==1||!codes[0]))return stop('failed')
    const short=browser.startsWith('short.')
    const value=(short?'short.':'')+token()
    try{
      const person=confirming?row.person:await identify(codes[0],row.verifier)
      if(row.expires<=now())return stop('expired')
      if(registration&&!confirming){
        if(confirmations.size>=5000)return stop('busy')
        const state=token()
        confirmations.set(key,{person,state,next:row.next,expires:Math.min(row.expires,now()+minute)})
        return move(res,site+'/api/login/confirm?state='+state)
      }
      db.exec('BEGIN IMMEDIATE')
      const old=who(req)
      if(old)q.close.run(old.key)
      const {id}=q.user.get(person,now(),now())
      if(policy)q.agree.run(id,policy.version,digest,now())
      q.open.run(authKey(value),id,now()+(short?day/2:life))
      db.exec('COMMIT')
      mail?.signedIn(authKey(value))
    }catch{
      if(db.isTransaction)db.exec('ROLLBACK')
      log('login failed')
      return stop('failed')
    }
    move(res,home(row.next,'in'),[clear,cookie('session',value,short?null:life/1000)])
  }
  async function accepted(req){
    if(req.headers.origin!==site||req.headers['content-type']?.split(';')[0]!=='application/x-www-form-urlencoded')return false
    const parts=[]
    let size=0
    for await(const part of req){
      size+=part.length
      if(size>4096)return false
      parts.push(part)
    }
    const form=new URLSearchParams(Buffer.concat(parts).toString())
    const versions=form.getAll('consent'),digests=form.getAll('digest')
    if(versions.length!==1||versions[0]!==policy.version||digests.length!==1||digests[0]!==digest)return false
    return {temporary:sessionChoice&&(form.getAll('remember').length!==1||form.get('remember')!=='yes')}
  }
  async function save(req,res,me){
    const sent=await body(req)
    if(typeof sent?.progress!=='string')return reply(res,400,{error:'progress'})
    // Serialize the read/merge/write even with two SQLite connections.
    db.exec('BEGIN IMMEDIATE')
    try{
      if(who(req)?.key!==me.key)return reply(res,401,{error:'login'})
      const row=q.read.get(me.user),data=combine(row?.data,sent.progress,!!row&&sent.baseVersion===row.version)
      if(data===undefined)return reply(res,422,{error:'progress'})
      if(data.length>limit)return reply(res,413,{error:'size'})
      const before=row&&JSON.stringify(JSON.parse(row.data).data)
      if(before===JSON.stringify(JSON.parse(data).data))return reply(res,200,{version:row.version,changed:row.changed,progress:row.data})
      const version=(row?.version||0)+1,changed=now()
      q.write.run(me.user,version,changed,data)
      db.exec('COMMIT')
      reply(res,200,{version,changed,progress:data})
    }finally{if(db.isTransaction)db.exec('ROLLBACK')}
  }

  async function email(req,res,starting){
    const reject=status=>reply(res,status,{error:'email'})
    if(req.headers.origin!==site)return reject(403)
    if(!policy)return reject(503)
    if(busy('email:'+String(req.headers['x-real-ip']||req.socket.remoteAddress)))return reject(429)
    const data=await body(req,false,4096)
    const expected=req.headers['x-profile']
    const me=who(req)
    if(expected!==undefined&&me&&expected!==me.profile)return reject(409)
    const confirmed=!!me&&expected===me.profile
    if(starting){
      if(data?.consent!==policy.version||data.digest!==digest)return reject(403)
      if(data.link===true){
        if(!confirmed||!mail.fresh(me.key))return reject(403)
        if(q.email.get(me.user))return reject(409)
      }else if(me||expected!==undefined)return reject(409)
      sweep()
      const request=await mail.issue(data.email,{session:me?.key,temporary:data.remember!==true})
      if(request.status)return reject(request.status)
      return reply(res,200,{ok:true,demoCode:request.demoCode},{'Set-Cookie':cookie('verify',request.key,300)})
    }
    const proof=mail.redeem(cookies(req)('verify'),data?.code,me?.key,confirmed)
    if(proof.status)return reject(proof.status)
    // The verified address is an alias for exactly one user. Only a recent
    // authenticated session can add a new alias. Never combine two profiles.
    const set=[cookie('verify','',0)]
    db.exec('BEGIN IMMEDIATE')
    try{
      const owner=q.emailOwner.get(proof.id)?.user
      let id=owner
      if(me){
        if(who(req)?.key!==me.key)return reject(403)
        if(owner||q.email.get(me.user))return reject(409)
        id=me.user
      }else if(!owner)id=q.user.get(proof.id,now(),now()).id
      if(!owner)q.link.run(proof.id,id)
      q.seen.run(now(),id)
      q.agree.run(id,policy.version,digest,now())
      if(!me){
        const value=(proof.temporary?'short.':'')+token()
        q.open.run(authKey(value),id,now()+(proof.temporary?day/2:life))
        set.push(cookie('session',value,proof.temporary?null:life/1000))
      }
      db.exec('COMMIT')
    }finally{if(db.isTransaction)db.exec('ROLLBACK')}
    return reply(res,200,{ok:true,linked:!!me},{'Set-Cookie':set})
  }

  async function enroll(req,res,url){
    const action=url.pathname.slice('/api/tester/'.length)
    if(!['prepare','login','create'].includes(action))return reply(res,404)
    if(req.method!=='POST'||url.search)return reply(res,400)
    if(recovering())return reply(res,503)
    if(req.headers.origin!==site||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')
      return reply(res,403)
    if(busy('tester:'+String(req.headers['x-real-ip']||req.socket.remoteAddress)))return reply(res,429)
    const data=await body(req,false,1024)
    const field=action==='prepare'?'promo':'key'
    if(!data||typeof data.remember!=='boolean'||Object.keys(data).length!==4||!Object.hasOwn(data,field)||
      data.consent!==policy.version||data.digest!==digest)return reply(res,403,{error:'consent'})
    if(who(req))return reply(res,409,{error:'profile'})
    if(action==='prepare')return reply(res,200,tester.prepare(data.promo))
    const temporary=!data.remember,value=(temporary?'short.':'')+token()
    db.exec('BEGIN IMMEDIATE')
    try{
      const id=tester.claim(action,data.key)
      q.seen.run(now(),id)
      q.agree.run(id,policy.version,digest,now())
      q.open.run(authKey(value),id,now()+(temporary?day/2:life))
      db.exec('COMMIT')
    }finally{if(db.isTransaction)db.exec('ROLLBACK')}
    return reply(res,200,{ok:true},{'Set-Cookie':cookie('session',value,temporary?null:life/1000)})
  }
  async function handle(req,res){
    const url=new URL(req.url,'http://x'),at=req.method+' '+url.pathname
    // Both audiences use a single active browser session. Its database,
    // never a request parameter, decides which account owns progress.
    // Protected files and Lab always go through the invitation service.
    if(member&&url.pathname.startsWith('/api/')){
      if(at==='GET /api/consent'&&url.search==='?student=1')return member.handle(req,res)
      if(url.pathname.startsWith('/api/tester/')&&member.signedIn(req))return reply(res,409,{error:'profile'})
      if(at==='GET /api/login/confirm'||at==='GET /api/login/done'){
        if(who(req)||member.signedIn(req))return member.cancelLogin(req,res)
        return member.handle(req,res)
      }
      if(['/api/login','/api/email/start','/api/email/verify'].includes(url.pathname)){
        if(who(req))return reply(res,409,{error:'profile'})
        return member.handle(req,res)
      }
      if(['/api/me','/api/progress','/api/logout','/api/logout-everywhere','/api/forget'].includes(url.pathname)&&!who(req))
        return member.handle(req,res)
    }
    if(studentLock&&recovering())return reply(res,503)
    if(tester&&url.pathname.startsWith('/api/tester/'))return enroll(req,res,url)
    if(mail&&(at==='POST /api/email/start'||at==='POST /api/email/verify'))return email(req,res,at.endsWith('/start'))
    if(at==='GET /api/healthz')return reply(res,200,{ok:!!db.prepare('SELECT 1 one').get().one&&(!member||member.ready())})
    if(at==='GET /api/readyz'){
      const ok=!recovering()&&!!db.prepare('SELECT 1 one').get().one&&(!member||member.ready())
      return reply(res,ok?200:503,{ok})
    }
    if(at==='GET /api/consent'){
      if(tester&&url.search)return reply(res,404)
      return reply(res,200,policy?{...policy,digest}:null)
    }
    if(registration&&client&&at==='GET /api/login/confirm')return finish(req,res,url,true)
    if(at==='GET /api/login'||at==='POST /api/login'||at==='GET /api/login/done'){
      if(tester||!client)return reply(res,404)
      if(!policy)return reply(res,503,{error:'consent'})
      if(busy(String(req.headers['x-real-ip']||req.socket.remoteAddress)))return move(res,home('/profile','busy'))
      if(at==='GET /api/login/done')return finish(req,res,url)
      const choice=req.method==='POST'&&await accepted(req)
      if(!choice){
        if(req.method==='POST'&&req.headers.origin===site&&req.headers.accept?.includes('text/html')){
          const next=place(url.searchParams.get('next'))
          return move(res,site+'/#/account?next='+encodeURIComponent(next)+'&account=consent')
        }
        return reply(res,403,{error:'consent'})
      }
      return start(req,res,url,choice.temporary)
    }
    if(orders&&at==='POST /api/order/event'){
      const raw=await body(req,true)
      await orders.notify({raw,headers:req.headers})
      return reply(res,200,{ok:true})
    }
    if(lab&&url.pathname.startsWith('/api/lab-device/')){
      // Local rehearsals only accept loopback. The pilot also accepts the
      // HTTPS edge proxy. Reports always need an independent review.
      if(req.method!=='POST'||url.search)return reply(res,405)
      if((!tester&&req.socket.remoteAddress!=='127.0.0.1')||req.headers.origin||req.headers.cookie||
        req.headers['sec-fetch-site']||req.headers['x-lab-version']!=='1')return reply(res,403)
      if(recovering())return reply(res,503)
      const action=url.pathname.slice('/api/lab-device/'.length)
      if(action==='start'&&busy('lab-device:'+String(req.headers['x-real-ip']||req.socket.remoteAddress)))return reply(res,429)
      return reply(res,200,lab.device(action,await body(req,false,2048)))
    }
    const me=who(req)
    if(serveCourse&&!url.pathname.startsWith('/api/'))
      return serveCourse(req,res,url,product=>me?(tester?'open':orders?.access(me.user,product)??'closed'):'guest')
    if(at==='GET /api/me'){
      const mode=registration?{registration,tester:!!tester&&!!me}:{}
      if(!me)return reply(res,200,{in:false,...mode},cookies(req)('session')?{'Set-Cookie':cookie('session','',0)}:{})
      const row=q.read.get(me.user),set={}
      // Whoever keeps studying stays signed in.
      const temporary=me.value.startsWith('short.')
      if(!temporary&&me.expires-now()<life-day){q.extend.run(now()+life,me.key);q.seen.run(now(),me.user);set['Set-Cookie']=cookie('session',me.value,life/1000)}
      return reply(res,200,{in:true,...mode,profile:me.profile,...(sessionChoice?{temporary}:{}),...(mail?{emailLinked:!!q.email.get(me.user)}:{}),
        ...(me.trialProfile?{trialProfile:me.trialProfile}:{}),version:row?.version||0,changed:row?.changed||0},set)
    }
    const expected=req.headers['x-profile']
    if(me&&(expected!==undefined||at==='PUT /api/progress')&&expected!==me.profile)return reply(res,409,{error:'profile'})
    if(lab&&url.pathname.startsWith('/api/lab')){
      if(!me)return reply(res,401,{error:'login'})
      if(expected!==me.profile||me.trialProfile==='shared')return reply(res,403)
      if(recovering())return reply(res,503)
      const action=at==='GET /api/lab'?'read':at==='POST /api/lab/pair'?'pair':at==='POST /api/lab/unlink'?'unlink':null
      if(!action||url.search)return reply(res,404)
      if(action!=='read'&&req.headers.origin!==site)return reply(res,403)
      if(action==='pair'&&busy('lab-pair:'+me.user))return reply(res,429)
      const data=action==='read'?{}:await body(req,false,256)
      if(who(req)?.profile!==expected)return reply(res,409)
      return reply(res,200,lab.student(me.user,action,data),{'Cache-Control':'private, no-store',Vary:'Cookie, X-Profile'})
    }
    if(past&&url.pathname.startsWith('/api/past')){
      if(!['GET','HEAD'].includes(req.method))return reply(res,405)
      if(!me)return reply(res,401,{error:'login'})
      if(expected!==me.profile||me.trialProfile==='shared')return reply(res,403)
      if(recovering())return reply(res,503)
      const match=/^\/api\/past(?:\/(linux|net|app)\/([1-9]\d?))?$/.exec(url.pathname)
      if(!match||url.search)return reply(res,404)
      try{
        const head=req.method==='HEAD'
        const data=match[1]?past(me.user,match[1],Number(match[2]),head):past(me.user)
        if(!data)return reply(res,404)
        return reply(res,200,data,{'Cache-Control':'private, no-store',Vary:'Cookie, X-Profile'},head)
      }catch{return reply(res,503)}
    }
    if(orders&&url.pathname.startsWith('/api/order')){
      if(!me)return reply(res,401,{error:'login'})
      if(expected!==me.profile||req.method==='POST'&&req.headers.origin!==site)return reply(res,403,{error:'origin'})
      if(at==='GET /api/order/access')return reply(res,200,{access:orders.access(me.user,url.searchParams.get('product'))})
      const action={
        'GET /api/order':'read','POST /api/order/buy':'buy','POST /api/order/check':'check',
        'POST /api/order/refund':'refund','POST /api/order/simulate':orders.simulate&&'simulate'
      }[at]
      if(!action)return reply(res,404,{error:'address'})
      const data=action==='read'?undefined:await body(req)
      if(who(req)?.key!==me.key)return reply(res,401,{error:'login'})
      const result=action==='simulate'?await orders.simulate(me.user,data):await orders.run(me.user,action,data)
      if(who(req)?.key!==me.key)return reply(res,401,{error:'login'})
      return reply(res,200,result)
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
      else if(at==='POST /api/logout-everywhere'){
        db.exec('BEGIN IMMEDIATE')
        try{
          q.closeAll.run(me.user)
          lab?.disconnect(me.user)
          db.exec('COMMIT')
        }finally{if(db.isTransaction)db.exec('ROLLBACK')}
      }
      else{
        if((await body(req))?.confirm!==true)return reply(res,400,{error:'confirm'})
        if(who(req)?.key!==me.key)return reply(res,401,{error:'login'})
        if(!q.forget.run(me.user).changes)return reply(res,409,{error:'order'})
        db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
      }
      return reply(res,200,{ok:true},out)
    }
    reply(res,404,{error:'address'})
  }
  function failure(req,res,e){
      // Only a disconnected client with a still incomplete HTTP message
      // belongs here. The same code after a complete request is a failure.
      if(e.code==='ECONNRESET'&&!req.complete&&req.destroyed&&res.destroyed){
        log('request interrupted')
        return
      }
      if(!e.status)log('request failed')
      if(res.headersSent)return res.destroy()
      reply(res,e.status||500,{error:e.status?e.message:'server'},{Connection:'close'})
  }
  const cleanup=setInterval(()=>{try{sweep()}catch{log('cleanup failed')}},day).unref()
  const prune=setInterval(()=>{
    const at=now()
    mail?.prune()
    for(const [key,row] of confirmations)if(row.expires<=at)confirmations.delete(key)
    for(const [key,v] of visits)if(v.until<=at)visits.delete(key)
  },minute).unref()
  let checking=false
  async function checkOrders(){
    if(checking||recovering())return
    checking=true
    try{await orders.sweep({background:true})}
    catch{log('reconciliation failed',orders.reconciliation?.())}
    finally{checking=false}
  }
  const timer=orders&&setInterval(checkOrders,minute).unref()
  return {handle,failure,cancelLogin,signedIn:req=>!!who(req),ready:()=>!recovering()&&!!db.prepare('SELECT 1 one').get().one,
    close(){clearInterval(cleanup);clearInterval(prune);clearInterval(timer);member?.close()}}
}

export function createAccounts(options){
  const {students,acceptRequest}=options
  let registration
  if(students!==undefined){
    if(!options.tester||!students?.db||students.db===options.db||students.pepper===options.pepper||
       !students.consent||students.consent.version===options.consent?.version||students.demoMail||
       students.orders||students.lab||students.tester||hasOrders(students.db)||
       !!students.client!==!!students.secret||(students.sendCode!==undefined&&typeof students.sendCode!=='function')||
       (!students.client&&!students.sendCode))
      throw Error('Independent student registration required')
    registration=Object.freeze({email:!!students.sendCode,yandex:!!students.client})
  }
  const routes=accountRoutes(options,registration,students)
  const server=createServer({maxHeaderSize:16384,requestTimeout:30000},(req,res)=>{
    if(acceptRequest&&!acceptRequest(req,res))return
    routes.handle(req,res).catch(e=>routes.failure(req,res,e))
  })
  server.once('close',routes.close)
  return server
}
