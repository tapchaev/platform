// Build the invited cohort exclusively from one Git revision. The application
// and guest archives are intentionally disjoint. No checkout. Registration needs separate server credentials.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {cpSync,existsSync,mkdirSync,mkdtempSync,lstatSync,readdirSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve,sep} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath,pathToFileURL} from 'node:url'

export const program=[
  'server/tester-main.mjs','server/tester-admin.mjs','server/tester-store.mjs','server/tester-site.mjs','server/testers.mjs','server/accounts.mjs',
  'server/student-store.mjs','server/student-config.mjs','server/postbox.mjs','server/mail.mjs',
  'server/copy.mjs','server/restore-accounts.mjs','server/course-preview.mjs',
  'server/course-outcome.mjs','server/lab-account.mjs','lab/practice-only/desktop/tasks.mjs',
  'school/owner.mjs','school/backup.mjs','school/path.mjs','school/lesson-titles.mjs',
  'school/trial-offer.mjs','school/net/lessons.mjs','school/net/model.mjs','school/net/words.mjs',
  'school/net/protocols.mjs','school/app/lessons.mjs'
]
const source=fileURLToPath(new URL('../',import.meta.url))
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const env={...process.env,COPYFILE_DISABLE:'1',COPY_EXTENDED_ATTRIBUTES_DISABLE:'1'}
for(const name of ['TRIAL','TESTER_BUILD','NODE_TEST_CONTEXT'])delete env[name]
// A stable file manifest makes a second rollout of the same Git commit
// independent of gzip timestamps. It never includes secrets, data or symlinks.
export function contents(root){
  const files=[]
  function visit(path){
    for(const entry of readdirSync(join(root,path)).sort()){
      if(!/^[a-zA-Z0-9._-]+$/.test(entry)||entry.startsWith('._')||entry==='.DS_Store')
        throw Error('Unexpected packaged name: '+entry)
      const name=join(path,entry),absolute=join(root,name)
      const stat=lstatSync(absolute)
      if(stat.isDirectory())visit(name)
      else if(stat.isFile())files.push(sha(absolute)+'  '+name)
      else throw Error('Unexpected packaged type: '+name)
    }
  }
  visit('')
  return files.join('\n')+'\n'
}
function stage(repo,dest,revision){
  const guest=join(dest,'public'),account=join(dest,'app')
  const dir=kind=>join(account,kind,'web')
  for(const kind of ['free','full']){
    const out=join(account,kind)
    mkdirSync(out,{recursive:true})
    execFileSync(process.execPath,['build.mjs'],{cwd:repo,env:{...env,TESTER_BUILD:JSON.stringify({out,edition:kind})}})
    rmSync(join(out,'index.html'))
  }
  execFileSync(process.execPath,['--test','--test-concurrency=1','tests/mvp-edition-content.mjs'],{cwd:repo,
    env:{...env,MVP_FREE_WEB:dir('free'),MVP_FULL_WEB:dir('full')}})
  for(const name of program)cpSync(join(repo,name),join(account,name))
  // Check that the isolated program, not the source tree, can serve the pair.
  const check=`import {createTesterSite} from './server/tester-site.mjs'
    import {studentConfig} from './server/student-config.mjs'
    import {openBase} from './server/accounts.mjs'
    import {randomBytes} from 'node:crypto'
    const db=openBase(':memory:')
    studentConfig({version:'students-2027',pepper:randomBytes(32).toString('hex'),
      yandex:{client:randomBytes(16).toString('hex'),secret:randomBytes(24).toString('hex')}})
    const site=createTesterSite({site:'https://cyberobarg.ru',db,pepper:randomBytes(32).toString('hex'),
      settings:{campaign:'pilot-2027',invite:randomBytes(32).toString('hex'),limit:5},free:'free/web',full:'full/web'})
    site.close()
    db.close()`
  execFileSync(process.execPath,['--input-type=module','-e',check],{cwd:account,env})
  cpSync(dir('free'),join(guest,'web'),{recursive:true})
  cpSync(join(repo,'web/files'),join(guest,'web/files'),{recursive:true})
  cpSync(join(repo,'deploy/nginx.conf'),join(guest,'deploy/nginx.conf'))
  // The old standalone course and previous installers have their own immutable
  // storage. Do not mount that storage under the pilot's guest document root.
  mkdirSync(join(guest,'empty-lab'))
  const editions={}
  for(const kind of ['free','full']){
    const index=join(dir(kind),'index.html')
    const html=readFileSync(index,'utf8')
    const edition=html.match(/<meta name="course-edition" content="([a-f0-9]{10})">/)?.[1]
    if(!edition||!html.includes('<meta name="course-pilot" content="invite">')||
       !html.includes('<meta name="course-access" content="'+kind+'">')||/course-price\.json|course-offer|@example\.test/.test(html))
      throw Error('Wrong tester edition '+kind)
    editions[kind]={edition,sha256:sha(index)}
  }
  const packages={},trees={}
  for(const [name,folder] of [['site',guest],['accounts',account]]){
    const archive=join(dest,name+'.tar.gz')
    writeFileSync(join(folder,'.revision'),revision+'\n',{flag:'wx'})
    const index=join(folder,'files.sha256')
    writeFileSync(index,contents(folder),{flag:'wx'})
    trees[name]=sha(index)
    execFileSync('tar',['-czf',archive,'-C',folder,...readdirSync(folder).sort()],{env})
    packages[name]=sha(archive)
  }
  const manifest={revision,editions,packages,trees}
  writeFileSync(join(dest,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'})
  return manifest
}
export function packageTesters(directory,revision){
  const out=resolve(directory),parent=realpathSync(dirname(out))
  if(existsSync(out)||parent===resolve(source)||parent.startsWith(resolve(source)+sep)||
    !/^(?:local|[0-9a-f]{40})$/.test(revision))throw Error('Choose a new release directory outside the project and a full revision')
  const temp=mkdtempSync(join(tmpdir(),'cyberobarg-pilot-source-'))
  try{
    let repo=source
    if(revision!=='local'){
      const input=join(temp,'source.tar')
      repo=join(temp,'source')
      mkdirSync(repo)
      execFileSync('git',['archive','--format=tar','--output='+input,revision],{env,cwd:source})
      execFileSync('tar',['-xf',input,'-C',repo],{env})
      if(sha(join(repo,'tools/tester-package.mjs'))!==sha(fileURLToPath(import.meta.url)))
        throw Error('Run the packager from the revision being deployed')
    }
    mkdirSync(out,{mode:0o700})
    return stage(repo,out,revision)
  }finally{rmSync(temp,{recursive:true,force:true})}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [, ,directory,revision,...extra]=process.argv
  if(!directory||!revision||extra.length)throw Error('node tools/tester-package.mjs NEW_DIRECTORY local|GIT_SHA')
  console.log(JSON.stringify(packageTesters(directory,revision)))
}
