import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {generateKeyPairSync,randomBytes} from 'node:crypto'
import {chmodSync,readFileSync,mkdtempSync,statSync,rmSync} from 'node:fs'
import {readStudentConfig,studentConfig} from '../server/student-config.mjs'
const tool=fileURLToPath(new URL('../deploy/accounts/student-keys.mjs',import.meta.url))
const random=()=>randomBytes(32).toString('hex')
const yandex={client:random(),secret:random()}
const pepper=random(),version='students-2027'
test('Настройка обычного входа не принимает имитацию или неполный набор параметров',()=>{
  const base={version,pepper,yandex}
  assert.equal(studentConfig(base).client,yandex.client)
  for(const config of [{},{pepper,version},{...base,pepper:'x'},{...base,version:'pilot-2027'},
    {...base,yandex:{client:yandex.client}},{...base,yandex:{...yandex,oauth:'http://localhost'}},
    {...base,mail:null},{...base,demoMail:true},{...base,orders:{}},{...base,settings:{}},
    {...base,consent:{version:'test'}},{...base,mail:{from:'login@cyberobarg.ru',tokenFile:'fake'}}]){
    assert.throws(()=>studentConfig(config))
  }
})
test('Программе нужны только два внешних подключения. Закрытые данные не выводятся и не меняют ключ профилей',t=>{
  const dir=mkdtempSync(join(tmpdir(),'cyberobarg-keys-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const folder=join(dir,version),file=join(folder,'registration.json')
  function run(action,expected,input,args=[]){
    const res=spawnSync(process.execPath,[tool,action,folder,...args],{encoding:'utf8',input:input||''})
    for(const secret of [yandex.client,yandex.secret,input].filter(Boolean))
      assert.ok(!(res.stderr+res.stdout).includes(secret))
    assert.equal(res.status,expected,res.stderr)
    return res.stdout
  }
  run('check',1)
  run('init',0)
  assert.equal(statSync(file).mode&0o777,0o600)
  const original=JSON.parse(readFileSync(file,'utf8')).pepper
  run('init',1)
  run('check',1)
  run('yandex',1,'{'+yandex.secret)
  run('yandex',0,JSON.stringify(yandex))
  assert.deepEqual(JSON.parse(run('check',0)),{email:false,yandex:true})
  const onlyID=readFileSync(file,'utf8')
  run('yandex',1,JSON.stringify({...yandex,client:random()}))
  run('postbox',1,'{}',['login@cyberobarg.ru'])
  assert.equal(readFileSync(file,'utf8'),onlyID)
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
  const key={id:'mock-key',service_account_id:'mock-account',private_key:privateKey.export({format:'pem',type:'pkcs8'})}
  run('postbox',0,JSON.stringify(key),['login@cyberobarg.ru'])
  assert.deepEqual(JSON.parse(run('check',0)),{email:true,yandex:true})
  const result=readStudentConfig(file)
  assert.equal(result.pepper,original)
  assert.equal(result.client,yandex.client)
  assert.equal(typeof result.sendCode,'function')
  chmodSync(file,0o644)
  run('check',1)
})
