// The previous static course has no trustworthy server-side completion list.
// A reviewed completion and a learner's editable backup are separate records.
import {chapters} from '../school/path.mjs'
import {courseTitles} from '../school/lesson-titles.mjs'
import {lessons as networks} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {profileKey} from './accounts.mjs'
import {linuxCopy} from './legacy-linux.mjs'
import {scenarioCopy} from './legacy-scenarios.mjs'

const linux=chapters.flatMap(c=>c.ids).map(id=>({id,title:courseTitles[id]}))
const catalog=new Map()
for(const [track,lessons,free] of [['linux',linux,4],['net',networks,3],['app',apps,0]]){
  for(const [index,{id,title}] of lessons.entries())if(index>=free)
    catalog.set(track+'/'+id,Object.freeze({track,id,number:index+1,title}))
}
function item(track,id){
  return typeof track==='string'&&Number.isInteger(id)&&catalog.get(track+'/'+id)
}
function cleanStep(step){
  if(!step||!['title','text'].every(name=>typeof step[name]==='string'&&step[name].trim()))throw Error('Missing step')
  return Object.fromEntries(['title','text','hint','answer','output'].filter(name=>typeof step[name]==='string').map(name=>[name,step[name]]))
}

const lessonCopy=(track,id)=>track==='linux'?linuxCopy(id):scenarioCopy(track,id)
export function pastLessons({db,now=Date.now,privateMailOnly=false,material=lessonCopy}){
  if(typeof material!=='function')throw Error('Lesson collection required')
  db.exec(`CREATE TABLE IF NOT EXISTS past_lessons(
    user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    track TEXT NOT NULL CHECK(track IN ('linux','net','app')),
    lesson INTEGER NOT NULL CHECK(lesson>0), reference TEXT NOT NULL,
    approved INTEGER NOT NULL CHECK(approved>0), revoked INTEGER,
    PRIMARY KEY(user,track,lesson)) STRICT`)
  const lock=db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='recovery_lock'")
  function available(){
    if(lock.get()&&db.prepare('SELECT 1 FROM recovery_lock').get())throw Error('Recovery pending')
  }
  const members=db.prepare('SELECT id,who,created FROM users')
  const insert=db.prepare(`INSERT INTO past_lessons(user,track,lesson,reference,approved)
    VALUES(?,?,?,?,?) ON CONFLICT(user,track,lesson) DO NOTHING`)
  const remove=db.prepare('UPDATE past_lessons SET revoked=? WHERE user=? AND track=? AND lesson=? AND revoked IS NULL')
  const completed=db.prepare('SELECT track,lesson FROM past_lessons WHERE user=? AND revoked IS NULL')
  const single=db.prepare('SELECT 1 FROM past_lessons WHERE user=? AND track=? AND lesson=? AND revoked IS NULL')

  // Only for the in-process operator, after independent verification. Never
  // expose this interface over HTTP. A reused SQLite id is not an identity.
  function member(profile,track,id){
    available()
    if(!item(track,id))throw Error('Invalid previous lesson')
    for(const row of members.iterate()){
      if(profileKey(row)===profile&&(!privateMailOnly||row.who.startsWith('mail.')))return row.id
    }
    throw Error('Personal profile required')
  }
  const operator=Object.freeze({
    confirm(profile,track,id,reference){
      if(typeof reference!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,62}$/.test(reference))throw Error('Review reference required')
      return insert.run(member(profile,track,id),track,id,reference,now()).changes===1
    },
    revoke(profile,track,id){
      return remove.run(now(),member(profile,track,id),track,id).changes===1
    }
  })
  function read(user,track,id,head=false){
    available()
    if(track===undefined&&id===undefined){
      const ids=new Set(completed.all(user).map(row=>row.track+'/'+row.lesson))
      return {items:[...catalog.values()].filter(x=>ids.has(x.track+'/'+x.id))}
    }
    const meta=item(track,id)
    if(!meta||!single.get(user,track,id))return null
    if(head)return meta
    const copy=material(track,id)
    if(copy?.number!==meta.number||!Array.isArray(copy.steps)||!copy.steps.length)throw Error('Lesson unavailable')
    return {...meta,steps:copy.steps.map(cleanStep),summary:typeof copy.summary==='string'?copy.summary:''}
  }
  return {operator,read}
}
