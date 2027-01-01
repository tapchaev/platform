// Owner's offline workstation only. The independently verified reference
// must be a stopped, clean SQLite store. Never run this in the web service.
import {execFileSync} from 'node:child_process'
import {chmodSync,constants,copyFileSync,linkSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmdirSync,rmSync} from 'node:fs'
import {basename,dirname,isAbsolute,join,resolve,sep} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {openBase} from '../server/accounts.mjs'
import {createLabAccount} from '../server/lab-account.mjs'
import {restoreTesters} from '../server/restore-accounts.mjs'
import {openTesterStore} from '../server/tester-store.mjs'
import {createTesters,requireTesterStorage} from '../server/testers.mjs'

const usage='node tools/pilot-recover.mjs --cms /archive.cms --latest /latest.db --owner /owner --out /new-directory --verified-latest'
const project=realpathSync(fileURLToPath(new URL('../',import.meta.url)))
const campaign='pilot-2027',limit=5
let stage='Проверь параметры. Все пути должны быть абсолютными. Обязателен независимо проверенный свежий эталон.'
function requireValue(ok){if(!ok)throw Error('Recovery refused')}
function options(args){
  const flags=new Set(['--cms','--latest','--owner','--out','--verified-latest'])
  const result={}
  for(let i=0;i<args.length;i++){
    const flag=args[i]
    requireValue(flags.delete(flag))
    if(flag==='--verified-latest')continue
    const name=args[++i]
    requireValue(name&&isAbsolute(name))
    result[flag.slice(2)]=resolve(name)
  }
  requireValue(!flags.size)
  return result
}
const exists=file=>!!lstatSync(file,{throwIfNoEntry:false})
function privatePath(info){
  requireValue(info.uid===process.getuid()&&(info.mode&0o077)===0)
}
function outside(dir){
  const path=realpathSync(dir)
  requireValue(path!==project&&!path.startsWith(project+sep))
  return path
}
function stamp(file,closed=false){
  if(closed)for(const suffix of ['-wal','-shm','-journal'])requireValue(!exists(file+suffix))
  const s=lstatSync(file,{bigint:true})
  requireValue(s.isFile()&&s.size>0n&&s.nlink===1n)
  return [s.dev,s.ino,s.size,s.ctimeNs,s.mtimeNs]
}
function ownerFiles(owner){
  const directory=lstatSync(owner)
  requireValue(directory.isDirectory())
  privatePath(directory)
  outside(owner)
  for(const name of ['accounts.json','backup.key','recovery.pass','backup.crt']){
    const file=join(owner,name)
    stamp(file)
    if(name!=='backup.crt')privatePath(lstatSync(file))
  }
  const {pepper,settings}=JSON.parse(readFileSync(join(owner,'accounts.json'),'utf8'))
  requireValue(settings?.campaign===campaign&&settings.limit===limit)
  return {pepper,settings}
}

// Only the tables and indexes of this release are supported. Schema creation
// happens in an empty in-memory schema, never on a reference supplied by the owner.
function schema(db){
  return db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' AND NOT(type='table' AND name='recovery_lock') ORDER BY type,name").all()
}
function expected(config){
  const db=openBase(':memory:')
  try{
    createTesters({db,...config})
    createLabAccount({db})
    return schema(db)
  }finally{db.close()}
}
function validate(db,shape,locked){
  db.exec('PRAGMA trusted_schema=OFF')
  requireValue(isDeepStrictEqual(schema(db),shape))
  requireValue(db.prepare('PRAGMA user_version').get().user_version===1)
  requireValue(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok')
  requireTesterStorage(db)
  const lock=db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name='recovery_lock'").get()
  if(lock)requireValue(lock.sql==='CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY CHECK(id=1)) STRICT')
  const rows=lock?db.prepare('SELECT id FROM recovery_lock').all():[]
  requireValue(locked?rows.length===1&&rows[0].id===1:!rows.length)
  const counts=db.prepare('SELECT campaign,issued FROM tester_counts').all()
  requireValue(counts.length===1&&counts[0].campaign===campaign)
  const {issued}=counts[0]
  requireValue(Number.isSafeInteger(issued)&&issued>=0&&issued<=limit)
  requireValue(db.prepare('SELECT count(*) n FROM tester_grants').get().n<=issued)
}
function readOnly(file){
  return new DatabaseSync(file,{readOnly:true,allowExtension:false})
}
function checkReady(db,shape){
  validate(db,shape,false)
  requireValue(db.prepare('PRAGMA journal_mode').get().journal_mode==='wal')
  for(const table of ['sessions','logins','lab_stations'])requireValue(!db.prepare('SELECT 1 FROM '+table).get())
  requireValue(!db.prepare("SELECT 1 FROM lab_attempts WHERE status='checking' OR ticket IS NOT NULL").get())
}

function recover({cms,latest,owner,out}){
  stage='Проверь приватный комплект владельца и настройки пилота.'
  const shape=expected(ownerFiles(owner))
  stage='Нужен новый каталог вне проекта с доступным родительским каталогом.'
  const parent=outside(dirname(out)),dest=join(parent,basename(out))
  requireValue(!exists(dest))
  stage='Нужен отдельный закрытый эталон без журналов SQLite и ссылок.'
  const source=stamp(latest,true)
  privatePath(lstatSync(latest))
  stage='Нужен отдельный архив CMS.'
  const archive=stamp(cms)
  requireValue(archive[0]!==source[0]||archive[1]!==source[1])

  // Keep the entire work area on the output filesystem. SQLite may create
  // -shm and -wal even for read-only access. Never open the original in SQLite.
  stage='Не удалось создать приватную рабочую копию.'
  const work=mkdtempSync(join(parent,'.pilot-restore-'))
  try{
    const reference=join(work,'latest.db'),ciphertext=join(work,'input.cms'),candidate=join(work,'accounts.db')
    copyFileSync(latest,reference,constants.COPYFILE_EXCL)
    copyFileSync(cms,ciphertext,constants.COPYFILE_EXCL)
    chmodSync(reference,0o600)
    chmodSync(ciphertext,0o600)
    stage='Эталон изменился, повреждён, заблокирован или не относится к действующему пилоту.'
    requireValue(isDeepStrictEqual(source,stamp(latest,true)))
    const ref=readOnly(reference)
    try{
      validate(ref,shape,false)
      requireValue(ref.prepare('PRAGMA journal_mode').get().journal_mode==='wal')
      stage='Не удалось открыть CMS исходным комплектом владельца.'
      execFileSync('openssl',['cms','-decrypt','-binary','-inform','DER','-passin','file:recovery.pass',
        '-recip','backup.crt','-inkey','backup.key','-in',ciphertext,'-out',candidate],
        {cwd:owner,env:{PATH:process.env.PATH,TMPDIR:work,HOME:work},stdio:'ignore',timeout:45000})
      chmodSync(candidate,0o600)
      stage='В архиве нужна целая резервная копия пилота с блокировкой восстановления.'
      const raw=readOnly(candidate)
      try{validate(raw,shape,true)}finally{raw.close()}

      // openBase restores WAL mode before unlock. Otherwise the next server
      // start treats the VACUUM output as a fresh restore and locks it again.
      stage='Не удалось сверить копию с эталоном. Проверь актуальность обоих источников.'
      const db=openTesterStore(work,campaign,limit)
      try{
        restoreTesters({db,latest:ref})
        checkReady(db,shape)
      }finally{db.close()}
    }finally{ref.close()}

    stage='Не пройдена проверка после повторного открытия базы.'
    const reopened=openTesterStore(work,campaign,limit)
    try{checkReady(reopened,shape)}finally{reopened.close()}
    stamp(candidate,true)
    privatePath(lstatSync(candidate))
    stage='За время сверки изменился источник. Получи свежий независимый эталон.'
    requireValue(isDeepStrictEqual(source,stamp(latest,true))&&isDeepStrictEqual(archive,stamp(cms)))
    stage='Не удалось создать новый приватный каталог с базой.'
    mkdirSync(dest,{mode:0o700})
    try{linkSync(candidate,join(dest,'accounts.db'))}
    catch(error){rmdirSync(dest);throw error}
  }finally{rmSync(work,{recursive:true,force:true})}
}

process.umask(0o077)
const args=process.argv.slice(2)
if(args.length===1&&args[0]==='--help')console.log(usage)
else try{
  recover(options(args))
  console.log('Готов новый приватный файл accounts.db.')
}catch{
  console.error('Восстановление остановлено. '+stage)
  process.exitCode=1
}
