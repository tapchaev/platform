// Run once on the release Mac. Provide the group invitation on stdin,
// never in arguments, the repository, Ansible variables or process output.
import {mkdirSync,lstatSync,readFileSync,writeFileSync,chmodSync,realpathSync,unlinkSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {join,resolve,dirname,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {inviteDigest} from '../../server/testers.mjs'

process.umask(0o077)
const [, ,out,...extra]=process.argv
if(!out||extra.length||process.stdin.isTTY)throw Error('Use an empty path and pipe the invitation to stdin')
const root=resolve(out),repo=realpathSync(fileURLToPath(new URL('../..',import.meta.url)))
const parent=realpathSync(dirname(root))
if(parent===repo||parent.startsWith(repo+sep)||lstatSync(root,{throwIfNoEntry:false}))
  throw Error('A new private directory outside the project is required')
const promo=readFileSync(0,'utf8').trim()
if(!promo||promo.length>128||/[\r\n]/.test(promo))throw Error('Invalid invitation')
const pepper=randomBytes(48).toString('base64url')
const settings={campaign:'pilot-2027',invite:inviteDigest(pepper,promo),limit:5,registration:true}
mkdirSync(root,{mode:0o700})
const save=(name,text)=>writeFileSync(join(root,name),text+'\n',{flag:'wx',mode:0o600})
save('accounts.json',JSON.stringify({pepper,settings}))
save('recovery.pass',randomBytes(48).toString('base64url'))
execFileSync('openssl',['req','-x509','-newkey','rsa:4096','-sha256','-days','3650',
  '-subj','/CN=CyberObarg-pilot-backup','-passout','file:recovery.pass','-keyout','backup.key','-out','backup.crt'],
  {cwd:root,stdio:'ignore'})
for(const name of ['backup.key','backup.crt'])chmodSync(join(root,name),0o600)
// An actual round trip checks compatibility before any service is exposed.
const probe=randomBytes(64)
const sealed=execFileSync('openssl',['cms','-encrypt','-binary','-stream','-aes-256-cbc','-outform','DER','backup.crt'],
  {cwd:root,input:probe})
// Give the OpenSSL reader a file and a closed stdin. The Node socket pair
// used for child stdin can otherwise interfere with passphrase reads on macOS.
const check=join(root,'test-copy.cms')
writeFileSync(check,sealed,{mode:0o600,flag:'wx'})
try{
  const opened=execFileSync('openssl',['cms','-decrypt','-binary','-inform','DER','-passin','file:recovery.pass',
    '-recip','backup.crt','-inkey','backup.key','-in',check],{cwd:root,stdio:['ignore','pipe','pipe']})
  if(!probe.equals(opened))throw Error('Backup verification failed')
}finally{unlinkSync(check)}
console.log('Pilot configuration and backup round trip OK')
