import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {execFileSync,spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,posix} from 'node:path'
import {openBase} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')

test('на сервер уходят все файлы, без которых программа аккаунтов не запустится',()=>{
  const list=read('deploy/accounts/settings.yml').match(/program: \[([^\]]+)\]/)[1].split(', ')
  for(const name of list)for(const [,to] of read(name).matchAll(/from '(\.[^']+)'/g))
    assert.ok(list.includes(posix.join(posix.dirname(name),to)),name+' → '+to)
})
test('cookie получает только программа аккаунтов, сайт её не видит',()=>{
  assert.match(read('deploy/domain/proxy.inc.j2'),/proxy_set_header Cookie "";/)
  const edge=read('deploy/domain/edge.conf.j2'),api=edge.slice(edge.indexOf('location ^~ /api/'),edge.indexOf('access_log off'))
  assert.ok(api.length>100)
  assert.doesNotMatch(api,/proxy\.inc|Cookie/)
  assert.match(api,/X-Real-IP \$remote_addr/)
  assert.ok(Number(api.match(/client_max_body_size (\d+)m/)[1])*1e6>2e6)
  assert.match(read('deploy/accounts/container.yml'),/127\.0\.0\.1:\{\{ accounts_port \}\}:8090/)
})
test('копия снимается с работающей базы и не затирает прежнюю',t=>{
  const dir=mkdtempSync(join(tmpdir(),'accounts-copy-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const db=openBase(join(dir,'a.db'));db.prepare('INSERT INTO users(who,created,seen) VALUES(?,?,?)').run('x',1,Date.now())
  const copy=[new URL('../server/copy.mjs',import.meta.url).pathname,join(dir,'a.db'),join(dir,'b.db')]
  assert.match(execFileSync(process.execPath,copy,{encoding:'utf8'}),/accounts: 1/)
  assert.notEqual(spawnSync(process.execPath,copy).status,0)
  db.close()
})
test('обычный снимок не переносит сессии и не открывает возвращённую покупку даже при прямой установке',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'accounts-direct-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const original=join(dir,'a.db'),snapshot=join(dir,'b.db')
  const db=openBase(original)
  t.after(()=>db.close())
  db.exec(`INSERT INTO users VALUES(1,'profile',1,1);
    INSERT INTO sessions VALUES('session',1,9999999999999);
    INSERT INTO logins VALUES('pending','browser','verifier','/',9999999999999)`)
  const offer={product:'fixture',title:'Тест',description:'Материалы',version:'1',amount:12345,
    currency:'RUB',opens:1,support:'https://example.invalid/help',terms:'Тест'}
  let payment,charges=0
  const provider={
    find:async()=>payment??null,
    create:async input=>{charges++;return payment={...input,payment:'paid',status:'paid',paidAt:2}},
    ledger:async scope=>({...scope,complete:true,entries:[payment]})
  }
  const setup=db=>createOrders({db,offer,provider,merchant:'fixture'})
  const orders=setup(db)
  const {order}=await orders.run(1,'buy',{version:'1'})
  const counts=db=>['sessions','logins','recovery_lock'].map(table=>db.prepare('SELECT count(*) n FROM '+table).get().n)
  execFileSync(process.execPath,['server/copy.mjs',original,snapshot],{stdio:'pipe'})
  assert.deepEqual(counts(db),[1,1,0])
  assert.equal(orders.access(1,'fixture'),'open')
  payment={...payment,status:'refunded',refund:'returned',refundedAt:3}
  const copy=openBase(snapshot),recovered=setup(copy)
  t.after(()=>copy.close())
  assert.deepEqual(counts(copy),[0,0,1])
  assert.equal(recovered.access(1,'fixture'),'closed')
  await assert.rejects(recovered.run(1,'buy',{version:'1'}),{status:503})
  await assert.rejects(recovered.run(1,'refund',{id:order.id}),{status:503})
  await recovered.resumeAfterRestore()
  await recovered.resumeAfterRestore()
  assert.deepEqual(counts(copy),[0,0,0])
  assert.equal((await recovered.run(1,'read')).order.status,'refunded')
  assert.equal(recovered.access(1,'fixture'),'closed')
  assert.equal(charges,1)
})
// Docker и сеть понарошку, база и проверка настоящие.
test('восстановление ставит копию на место, а негодную не пускает',t=>{
  const home=mkdtempSync(join(tmpdir(),'accounts-restore-')),bin=join(home,'bin');t.after(()=>rmSync(home,{recursive:true,force:true}))
  mkdirSync(bin);mkdirSync(join(home,'data'))
  const tool=(name,text)=>writeFileSync(join(bin,name),'#!/bin/bash\n'+text,{mode:0o755})
  tool('docker',`echo "$1" >> "${home}/log"; [ "$1" = run ] || exit 0; while [ "$1" != node ]; do shift; done; shift
    exec "${process.execPath}" "\${@//\\/copy\\//${home}/data.next/}"`)
  tool('chown','');tool('sleep','');tool('curl',`[ ! -e "${home}/broken" ]`)
  const script=join(home,'restore');writeFileSync(script,read('deploy/accounts/restore.sh.j2').replaceAll('{{ home }}',home).replaceAll('{{ account_id }}','1').replaceAll('{{ accounts_port }}','1').replaceAll('{{ accounts_image }}','image'))
  const base=(file,...who)=>{const db=openBase(file);for(const w of who)db.prepare('INSERT INTO users(who,created,seen) VALUES(?,1,1)').run(w);db.exec('PRAGMA journal_mode=DELETE');db.close()}
  const now=()=>{const db=openBase(join(home,'data/accounts.db')),n=db.prepare('SELECT count(*) n FROM users').get().n;db.close();return n}
  const run=file=>spawnSync('bash',[script,file],{encoding:'utf8',env:{...process.env,PATH:bin+':'+process.env.PATH}})
  base(join(home,'data/accounts.db'),'a');base(join(home,'copy.db'),'a','b','c')
  writeFileSync(join(home,'bad.db'),'не база')
  assert.notEqual(run(join(home,'bad.db')).status,0);assert.equal(now(),1);assert.doesNotMatch(readFileSync(join(home,'log'),'utf8'),/stop/)
  writeFileSync(join(home,'broken'),'');assert.equal(run(join(home,'copy.db')).status,1);assert.equal(now(),1)
  rmSync(join(home,'broken'));const done=run(join(home,'copy.db'))
  assert.match(done.stdout,/accounts in the copy: 3[\s\S]*restored/,done.stderr);assert.equal(now(),3)
  assert.ok(readdirSync(home).some(n=>/^before-restore-.*Z$/.test(n)))
})
test('ключи создаются одной командой, секрет не виден, готовые не перезаписываются',t=>{
  const home=mkdtempSync(join(tmpdir(),'accounts-keys-')),bin=join(home,'bin'),far=join(home,'far');t.after(()=>rmSync(home,{recursive:true,force:true}))
  mkdirSync(bin)
  writeFileSync(join(bin,'ssh'),`#!/bin/bash\nexec bash -c "\${2//\\/opt\\/daymayr-linux/${far}}"`,{mode:0o755})
  writeFileSync(join(bin,'openssl'),`#!/bin/bash\nif [ "$1" = rand ]; then echo ${'p'.repeat(64)}; else while [ $# -gt 0 ]; do case $1 in -keyout|-out) echo ключ > "$2";; esac; shift; done; fi`,{mode:0o755})
  const run=(input,safe='safe')=>spawnSync('bash',[new URL('../deploy/accounts/keys.sh',import.meta.url).pathname,'root@x',join(home,safe)],{input,encoding:'utf8',env:{...process.env,PATH:bin+':'+process.env.PATH}})
  assert.equal(run('коротко\nнет\n').status,1);assert.equal(readdirSync(join(home,'safe')).length,0)
  const secret='s3cret-'.repeat(4),done=run('a'.repeat(32)+'\n'+secret+'\n')
  assert.equal(done.status,0,done.stderr);assert.equal((done.stdout+done.stderr).includes(secret),false)
  const keys=join(far,'accounts/keys'),sent=readFileSync(join(keys,'accounts.json'),'utf8')
  assert.deepEqual(JSON.parse(sent),{client:'a'.repeat(32),secret,pepper:'p'.repeat(64)})
  assert.deepEqual(readdirSync(keys).sort(),['accounts.json','backup.crt'])
  assert.equal(run('b'.repeat(32)+'\n'+secret+'\n','other').status,1);assert.equal(readFileSync(join(keys,'accounts.json'),'utf8'),sent)
})
test('ошибка связи с владельцем не оставляет готовую базу восстановления',t=>{
  const dir=mkdtempSync(join(tmpdir(),'accounts-invalid-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const from=join(dir,'bad.db'),to=join(dir,'restored.db')
  const db=openBase(from)
  db.exec("PRAGMA foreign_keys=OFF; INSERT INTO sessions VALUES('fixture',999,1)")
  db.close()
  assert.notEqual(spawnSync(process.execPath,['server/copy.mjs',from,to,'--restore']).status,0)
  assert.deepEqual(readdirSync(dir).filter(name=>name.startsWith('restored')),[])
})
