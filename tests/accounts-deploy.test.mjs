import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {execFileSync,spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,posix} from 'node:path'
import {openBase} from '../server/accounts.mjs'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')

test('на сервер уходят все файлы, без которых программа аккаунтов не запустится',()=>{
  const list=read('deploy/accounts.yml').match(/program: \[([^\]]+)\]/)[1].split(', ')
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
  assert.match(read('deploy/accounts.yml'),/127\.0\.0\.1:\{\{ accounts_port \}\}:8090/)
})
test('копия снимается с работающей базы и не затирает прежнюю',t=>{
  const dir=mkdtempSync(join(tmpdir(),'accounts-copy-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const db=openBase(join(dir,'a.db'));db.prepare('INSERT INTO users(who,created,seen) VALUES(?,?,?)').run('x',1,Date.now())
  const copy=[new URL('../server/copy.mjs',import.meta.url).pathname,join(dir,'a.db'),join(dir,'b.db')]
  assert.match(execFileSync(process.execPath,copy,{encoding:'utf8'}),/accounts: 1/)
  assert.notEqual(spawnSync(process.execPath,copy).status,0)
  db.close()
})
