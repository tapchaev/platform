// Release workstation only. Secrets are read from a terminal with echo off
// or a pipe, never command-line arguments, logs, or the Git repository.
import {mkdirSync,lstatSync,readFileSync,writeFileSync,renameSync,realpathSync,unlinkSync} from 'node:fs'
import {join,resolve,dirname,sep} from 'node:path'
import {randomBytes} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {studentConfig} from '../../server/student-config.mjs'

process.umask(0o077)
const version='students-2027'
const abort=()=>{throw Error()}
function privatePath(file,directory=false){
  const stat=lstatSync(file)
  if(stat.uid!==process.getuid()||(stat.mode&0o777)!==(directory?0o700:0o600)||
    (directory?!stat.isDirectory():!stat.isFile()||stat.nlink!==1||stat.size>65536))abort()
}
function yandex(){
  if(!process.stdin.isTTY)return JSON.parse(readFileSync(0,'utf8'))
  return JSON.parse(execFileSync('python3',['-I','-c',[
    'import getpass,json,sys,warnings',
    'warnings.simplefilter("error", getpass.GetPassWarning)',
    'if not sys.stdin.isatty(): sys.exit(1)',
    'print(json.dumps(dict(client=getpass.getpass("Client ID: ").strip(),secret=getpass.getpass("Client secret: ").strip())))'
  ].join('\n')],{encoding:'utf8',stdio:['inherit','pipe','inherit']}))
}
function run(action,path,from,...extra){
  if(!['init','check','yandex','postbox'].includes(action)||!path||extra.length||(action==='postbox')!==(!!from))abort()
  const folder=resolve(path),parent=realpathSync(dirname(folder))
  const repo=realpathSync(fileURLToPath(new URL('../..',import.meta.url)))
  if(parent===repo||parent.startsWith(repo+sep))abort()
  const file=join(folder,'registration.json')
  if(action==='init'){
    mkdirSync(folder,{mode:0o700})
    writeFileSync(file,JSON.stringify({version,pepper:randomBytes(32).toString('hex')})+'\n',{mode:0o600,flag:'wx'})
    console.log('Private student key prepared. No provider enabled.')
    return
  }
  privatePath(folder,true)
  privatePath(file)
  const config=JSON.parse(readFileSync(file,'utf8'))
  if(action==='yandex'){
    const id=yandex()
    if(config.yandex&&config.yandex.client!==id.client)abort()
    config.yandex=id
  }
  if(action==='postbox'){
    if(process.stdin.isTTY)abort()
    config.mail={from,serviceAccount:JSON.parse(readFileSync(0,'utf8'))}
  }
  const {client,sendCode}=studentConfig(config)
  if(action!=='check'){
    const temp=file+'.'+randomBytes(8).toString('hex')
    writeFileSync(temp,JSON.stringify(config)+'\n',{mode:0o600,flag:'wx'})
    try{renameSync(temp,file)}catch{unlinkSync(temp);abort()}
  }
  console.log(JSON.stringify({email:!!sendCode,yandex:!!client}))
}
try{run(...process.argv.slice(2))}
catch{
  console.error('Student configuration unavailable. Check the directory, permissions and provider settings. No credentials were printed.')
  process.exitCode=1
}
