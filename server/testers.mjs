// A separate, non-commercial cohort. A shared invitation only starts a new
// enrollment. It cannot retrieve a previous tester's profile or buy a course.
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'

const mac=(secret,text)=>createHmac('sha256',secret).update(text).digest('hex')
const tidy=text=>text.normalize('NFC').trim().toLowerCase()
export const inviteDigest=(pepper,promo)=>mac(pepper,'invitation\0'+tidy(promo))
const assertTest=(ok,status=403)=>{
  if(!ok)throw Object.assign(Error('tester'),{status})
}
const format=/^CO-(?:[A-F0-9]{5}-){7}[A-F0-9]{5}$/
const createKey=()=> 'CO-'+randomBytes(20).toString('hex').toUpperCase().match(/.{5}/g).join('-')

export function requireTesterStorage(db,{fresh=false}={}){
  const has=name=>!!db.prepare("SELECT 1 FROM sqlite_schema WHERE name=? AND type='table'").get(name)
  const grants=has('tester_grants')
  if(['orders','order_acceptances','refunds','student_store'].some(has)||grants!==has('tester_counts')||
    db.prepare('PRAGMA foreign_key_check').get()||db.prepare('SELECT 1 FROM email_links').get()||
    (!grants?(!fresh||db.prepare('SELECT 1 FROM users').get()):
      db.prepare("SELECT 1 FROM users LEFT JOIN tester_grants ON users.id=tester_grants.user WHERE user IS NULL OR who NOT GLOB 'tester.*'").get()))
    throw Error('tester database required')
}

export function createTesters({db,pepper,settings,now=Date.now}){
  const {campaign,invite,limit,registration=true}=settings
  if(typeof pepper!=='string'||pepper.length<32||typeof campaign!=='string'||!/^[a-z0-9-]{1,48}$/.test(campaign)||
    typeof invite!=='string'||!/^[a-f0-9]{64}$/.test(invite)||!Number.isSafeInteger(limit)||limit<1||
    typeof registration!=='boolean')
    throw Error('Invalid tester configuration')
  requireTesterStorage(db,{fresh:true})
  // Counts survive account deletion. No deleted tester identity is retained.
  db.exec(`CREATE TABLE IF NOT EXISTS tester_counts(campaign TEXT PRIMARY KEY,issued INTEGER NOT NULL CHECK(issued>=0),
      paused INTEGER NOT NULL DEFAULT 0 CHECK(paused IN (0,1)),
      generation INTEGER NOT NULL DEFAULT 0 CHECK(generation>=0)) STRICT;
    CREATE TABLE IF NOT EXISTS tester_grants(user INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE,
      campaign TEXT NOT NULL REFERENCES tester_counts,granted INTEGER NOT NULL,revoked INTEGER) STRICT`)
  const lock=db.prepare("SELECT 1 FROM sqlite_schema WHERE name='recovery_lock' AND type='table'")
  const recovering=()=>!!lock.get()&&!!db.prepare('SELECT 1 FROM recovery_lock').get()
  if(!recovering())db.prepare('INSERT OR IGNORE INTO tester_counts(campaign,issued) VALUES(?,0)').run(campaign)
  const enabled=db.prepare('SELECT 1 FROM tester_grants WHERE user=? AND campaign=? AND revoked IS NULL')
  const active=user=>!recovering()&&!!enabled.get(user,campaign)
  const count=db.prepare('SELECT issued,paused,generation FROM tester_counts WHERE campaign=?')
  // Closing enrollment invalidates unclaimed keys even after a later reopening.
  const increment=db.prepare('UPDATE tester_counts SET issued=issued+1 WHERE campaign=? AND issued<? AND paused=0 AND generation=?')
  const user=db.prepare('SELECT id FROM users WHERE who=?')
  const add=db.prepare('INSERT INTO users(who,created,seen) VALUES(?,?,?) RETURNING id')
  const grant=db.prepare('INSERT INTO tester_grants VALUES(?,?,?,NULL)')
  const pending=new Map()
  const identity=key=>'tester.'+mac(pepper,'tester\0'+campaign+'\0'+key)
  function prepare(promo){
    assertTest(!recovering(),503)
    assertTest(typeof promo==='string'&&promo.length<=128&&tidy(promo).length>0)
    assertTest(timingSafeEqual(Buffer.from(inviteDigest(pepper,promo),'hex'),Buffer.from(invite,'hex')))
    const state=count.get(campaign)
    assertTest(registration&&state?.paused===0&&state.issued<limit,409)
    const at=now()
    for(const [who,offer] of pending)if(offer.until<=at||offer.generation!==state.generation)pending.delete(who)
    assertTest(pending.size<512,429)
    const key=createKey()
    pending.set(identity(key),{until:at+600000,generation:state.generation})
    return {key}
  }
  // The caller records consent and opens a session in this same transaction.
  function claim(action,key){
    assertTest(db.isTransaction&&!recovering(),503)
    assertTest(typeof key==='string'&&format.test(key))
    const who=identity(key),at=now()
    if(action==='login'){
      const id=user.get(who)?.id
      assertTest(!!id&&active(id))
      return id
    }
    const offer=pending.get(who)
    assertTest(action==='create'&&offer?.until>at)
    pending.delete(who)
    assertTest(registration&&increment.run(campaign,limit,offer.generation).changes===1,409)
    const {id}=add.get(who,at,at)
    grant.run(id,campaign,at)
    return id
  }
  return Object.freeze({prepare,claim,active,recovering})
}
