// No guest, shell, learner files or services. Read the probe text and inject only synthetic replies.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {checkResult} from '../lab/pilot/grading.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'

const read=name=>readFileSync(new URL('../lab/pilot/scripts/'+name,import.meta.url),'utf8')
const grade=(n,reply,inspect=()=>{})=>checkResult(lessons.find(l=>l.n===n),async(m,body)=>{
  inspect(body)
  return typeof reply==='string'?reply:reply[m.id]||''
},()=>assert.fail('unexpected network request'))

test('26–28 · only a regular archive dated like its mtime may be selected, no fallback path',()=>{
  const recent=read('common.sh').split('recent(){')[1].split('\n}')[0]
  assert.doesNotMatch(recent,/\bdone\s+printf/)
  assert.match(recent,/test -f "\$f"/)
  assert.match(recent,/test ! -L "\$f"/)
  assert.match(recent,/stat -c %Y "\$f"/)
  assert.match(recent,/== "\$day"/)
  assert.match(recent,/done\s+return 1\s*$/)
  const shifts=recent.match(/for shift in ([0-9 ]+);/)[1].split(' ').map(Number)
  assert.deepEqual(shifts,[0,1,2])
  // Model a year boundary using the actual list of accepted ages.
  const day=i=>new Date(Date.UTC(2026,0,1-i)).toISOString().slice(0,10)
  const choose=rows=>shifts.map(day).find(date=>rows.some(([name,mtime,link])=>
    name===date&&date===mtime&&!link))
  const [today,yesterday,two,old]=[0,1,2,3].map(day)
  for(const rows of [[],[[today,old]],[[yesterday,today]],[[old,old]],[[today,today,true]]])
    assert.equal(choose(rows),undefined)
  assert.equal(choose([[today,old],[yesterday,yesterday]]),yesterday)
  assert.equal(choose([[today,today,true],[two,two]]),two)
  assert.equal(choose([[yesterday,yesterday],[today,today]]),today)
  for(const n of [26,27,28])assert.match(read('check'+n+'.sh'),/\$\(recent /)
})

test('12 · the trainee may work in design but may never read, change or enter code',async()=>{
  const text=read('check12.sh')
  const denied=[...text.matchAll(/asroot -u intern_max test ! -([rwx]) code/g)].map(m=>m[1])
  assert.deepEqual(denied.sort(),['r','w','x'])
  assert.match(text,/! member intern_max developers/)
  assert.match(text,/asroot -u intern_max test -w design/)
  assert.match(text,/asroot -u intern_max test -x design/)
  assert.match(text,/asroot -u design_vera test ! -w code/)
  assert.match(text,/intern_limited[\s\S]*echo code[\s\S]*echo intern-code/)
  const bad=await grade(12,'groups\ndesign\nintern-code')
  assert.deepEqual(bad.passed,['groups','design'])
  assert.match(bad.details.code,/intern_max.*code/)
  assert.deepEqual((await grade(12,'groups\ncode\ndesign')).passed,['groups','code','design'])
})

// Reuse the two POSIX expressions from the guest. The fixture never calls UFW or a shell.
function portsIn(rows){
  const text=read('check24-guard-01.sh')
  const expression=key=>{
    const found=text.match(new RegExp(key+"='([^']+)'"))
    assert.ok(found,key)
    return new RegExp(found[1].replaceAll('[[:space:]]','\\s').replaceAll('[^[:space:]]','\\S'))
  }
  const action=expression('action'),target=expression('target')
  const ports=new Set()
  for(const row of rows){
    const rule=action.exec(row.split('#')[0])
    if(!rule||['OUT','FWD'].includes(rule[3]))continue
    const to=target.exec(rule[1])
    if(!to)return false
    for(const port of to[1].split(',')){
      if(!['80','443','2222'].includes(port))return false
      if(!rule[1].includes('(v6)'))ports.add(port)
    }
  }
  return ports.size===3
}
test('24 · only the three required inbound ports, including grouped rules, limits and IPv6',()=>{
  const valid=['2222/tcp   LIMIT IN  Anywhere  # SSH','80,443/tcp   ALLOW IN  Anywhere']
  assert.ok(portsIn(valid))
  assert.ok(portsIn(['80 ALLOW Anywhere','443/tcp ALLOW Anywhere','2222/tcp LIMIT Anywhere']))
  assert.ok(portsIn([...valid,'80,443/tcp (v6) ALLOW IN Anywhere (v6)','22/tcp DENY IN Anywhere','53 ALLOW OUT Anywhere']))
  assert.ok(portsIn(['80,443/tcp (Nginx Full) ALLOW IN Anywhere',valid[0]]))
  for(const extra of ['9','22/tcp','8080','80,443,9000/tcp','53/udp','Anywhere','OpenSSH','8000:8100/tcp','8888/tcp (v6)'])
    assert.equal(portsIn([...valid,extra+'  ALLOW IN  Anywhere']),false,extra)
  assert.equal(portsIn([...valid,'22 LIMIT IN Anywhere']),false)
  assert.equal(portsIn([valid[0],'80,443/tcp (v6) ALLOW IN Anywhere (v6)']),false)
  assert.equal(portsIn([valid[0],'80,443/udp ALLOW IN Anywhere']),false)
  const guard=read('check24-guard-01.sh')
  assert.match(guard,/ufw status verbose/)
  assert.match(guard,/Default:.*deny.*reject/)
  assert.match(guard,/80\|443\|2222/)
  assert.match(guard,/firewall-extra/)
})
test('24 · a broad policy or additional rule cannot give a firewall pass',async()=>{
  for(const failure of ['firewall-extra','firewall-wide']){
    const result=await grade(24,{'guard-01':'admin\nfirewall\n'+failure+'\nlogin-confirmed','client-01':'client'})
    assert.deepEqual(result.passed,['admin','client'])
    assert.match(result.details.firewall,/входящ/i)
  }
  assert.deepEqual((await grade(24,{'guard-01':'firewall'})).passed,['firewall'])
})

test('28 · a table name or a nonempty result is never sufficient evidence of equal rows',async()=>{
  const flags='mysql\nscript\nfiles\nage\ndump\nrestore'
  const legacy=await grade(28,flags)
  assert.deepEqual(legacy.passed,['mysql','script','files','age'])
  assert.match(legacy.details.restore,/сверить|сравнить/i)
  const good=await grade(28,flags+'\ndump-rows-ok\nrestore-rows-ok')
  assert.deepEqual(good.passed,['mysql','script','files','dump','age','restore'])
  assert.equal(good.details,undefined)
  const columns=await grade(28,flags+'\ndump-rows-ok\nrestore-columns-differ')
  assert.ok(!columns.passed.includes('restore'))
  assert.match(columns.details.restore,/столбцов/)
  const wrong=await grade(28,flags+'\ndump-rows-ok\nrestore-rows-differ')
  assert.deepEqual(wrong.passed,['mysql','script','files','dump','age'])
  assert.match(wrong.details.restore,/отличаются/)
  const stale=await grade(28,flags+'\ndump-rows-differ\nrestore-rows-ok')
  assert.deepEqual(stale.passed,['mysql','script','files','age','restore'])
  assert.match(stale.details.dump,/отличаются/)
  assert.deepEqual((await grade(28,'dump-rows-ok\nrestore-rows-ok')).passed,[])
  const partial=await grade(28,'empty-restore\nempty-dump\nrestore-rows-ok\ndump-rows-ok')
  assert.deepEqual(partial.passed,[])
  const empty=await grade(28,'empty-restore\nempty-dump')
  assert.match(empty.details.restore,/строк/)
  assert.match(empty.details.dump,/строк/)
})

test('28 · an unavailable source and a partial recovery are distinct from a wrong value',async()=>{
  const unreadable=await grade(28,'mysql\nrows-unavailable')
  assert.deepEqual(unreadable.passed,['mysql'])
  assert.match(unreadable.details.dump,/исходн/)
  assert.match(unreadable.details.restore,/исходн/)
  assert.doesNotMatch(unreadable.details.restore,/отличаются|нет строк/)
  const incomplete=await grade(28,'mysql\nempty-restore\nempty-dump')
  assert.match(incomplete.details.restore,/не во все/)
  assert.match(incomplete.details.dump,/не для всех/)
  const missing=await grade(28,'mysql\ndump\nrestore\nrestore-rows-ok')
  assert.deepEqual(missing.passed,['mysql','restore'])
  assert.match(missing.details.dump,/mysqldump/)
  assert.doesNotMatch(missing.details.dump,/обеих баз/)
})

test('28 · row proofs are computed in the guest, no SQL import, no paths from the dump',async()=>{
  await grade(28,'',body=>{
    assert.match(body,/verify_rows <<'DAYMAYR_ROWS'/)
    assert.match(body,/--single-transaction.*--skip-lock-tables/)
    assert.match(body,/set -o pipefail/)
    assert.match(body,/saad_store_db/)
    assert.match(body,/saad_store_restore/)
    assert.doesNotMatch(body,/\|\s*(?:asroot\s+)?(?:mysql|mariadb|bash|sh)\b/)
    assert.doesNotMatch(body,/\b(?:source|eval)\s+["$]/)
    assert.match(body,/-- "\$dump_member"/)
    assert.match(body,/\$t =~ /)
    assert.match(body,/table_count!=n/)
    assert.match(body,/information_schema.columns.*ORDER BY table_name, ordinal_position/)
  })
})

// The only subprocess in this model test is isolated Python over in-memory strings.
// No lab shell or database client is invoked. SQL text is input, never a program.
test('28 · compare the multiset of training rows, not their order or INSERT grouping',async()=>{
  const {execFileSync}=await import('node:child_process')
  const model=read('backup_rows.py')
  assert.doesNotMatch(model,/\b(?:subprocess|os|socket|eval|exec|open|sqlite3)\b/)
  const sample="INSERT INTO `orders` VALUES (1,'Linux'),(2,'Чашка, (синяя)'),(2,'Чашка, (синяя)'),(3,NULL);"
  const shuffled=[
    "-- a demo dump", "CREATE TABLE `orders` (id INT, title VARCHAR(80));",
    "INSERT INTO orders VALUES (3, NULL);", "REPLACE INTO `orders` VALUES (2,'Чашка, (синяя)');",
    "INSERT INTO orders (id,title) VALUES (1, 'Linux'),(2,'Чашка, (синяя)');"
  ].join('\n')
  const typical=[
    '-- MySQL dump','/*!40101 SET NAMES utf8mb4 */;', 'DROP TABLE IF EXISTS `orders`;',
    'CREATE TABLE `orders` (','  `id` int NOT NULL,','  `title` varchar(80) DEFAULT NULL',') ENGINE=InnoDB;',
    'LOCK TABLES `orders` WRITE;', '/*!40000 ALTER TABLE `orders` DISABLE KEYS */;',sample,
    '/*!40000 ALTER TABLE `orders` ENABLE KEYS */;', 'UNLOCK TABLES;'
  ].join('\r\n')
  const fixtures=[sample,shuffled,sample.replace('Linux','Unix'),sample.replace("(2,'Чашка, (синяя)'),",''),
    sample.replace('orders','skus'),sample.replace('NULL',"'NULL'"),'-- no records',
    "INSERT INTO other.orders VALUES (1,'Linux');","INSERT INTO orders VALUES (1,now());",
    "INSERT INTO orders VALUES (1,'Linux')",sample+" DELETE FROM orders;",
    "INSERT INTO orders VALUES (1,'L\\'été'),(2,'A;B');",
    "INSERT INTO orders VALUES (2,'A;B'),(1,'L\\'été');",
    "INSERT INTO orders (title,id) VALUES ('Linux',1);",
    "INSERT INTO orders (id,title) VALUES (1,'Linux');",
    "INSERT INTO orders (id,price) VALUES (1,'Linux');",
    "INSERT INTO orders VALUES (1);","INSERT INTO orders VALUES (1,'Linux');\nDELETE FROM orders;",
    typical,typical+'\nDROP TABLE orders;',sample+'\n/* ignored */ DELETE FROM orders;',
    '/*\n'+sample+'\n*/',sample.replace('`orders`','`saad_store_db`.`orders`')]
  const output=execFileSync('python3',['-I','-B','-c',"__name__='model'\n"+model+'\nimport json\nprint(json.dumps([signature(s, {"orders":["id","title"],"skus":["id","title"]}) for s in json.load(sys.stdin)]))'],
    {input:JSON.stringify(fixtures),encoding:'utf8',timeout:4000})
  const [good,same,wrong,lost,renamed,literal,blank,foreign,expr,truncated,extra,escaped,reordered,reversed,original,unknown,short,deleted,mysql,dropped,hidden,comment,qualified]=JSON.parse(output)
  assert.ok(good&&blank&&escaped)
  assert.equal(same,good)
  assert.equal(mysql,good)
  assert.equal(qualified,good)
  assert.equal(comment,blank)
  for(const other of [wrong,lost,renamed,literal,blank]){
    assert.ok(other)
    assert.notEqual(other,good)
  }
  assert.ok(original)
  assert.equal(reversed,original)
  for(const invalid of [foreign,expr,truncated,extra,unknown,short,deleted,dropped,hidden])assert.equal(invalid,null)
  assert.equal(escaped,reordered)
  assert.doesNotMatch(output,/Linux|Чашка|orders/)
})

test('10 · редакторы отделены от загрузок, при новой проверке прежняя схема не проходит',async()=>{
  const keys=['base','gallery','private','exec']
  const result=await grade(10,keys.join('\n'),p=>{
    assert.match(p,/member www-data uploads/)
    for(const check of ['-w .','-w index.html','-x backup.sh','-w backup.sh','-r settings.php'])
      assert.ok(p.includes('! asroot -u www-data test '+check),check)
    assert.doesNotMatch(p,/echo legacy-group/)
    assert.match(p,/if member www-data web-team; then\s+echo editor-service\s+elif/)
  })
  assert.deepEqual(result.passed,keys)
  assert.equal(result.details,undefined)
  const legacy=await grade(10,keys.join('\n')+'\nlegacy-group')
  assert.deepEqual(legacy.passed,['base','private'])
  assert.match(legacy.details.gallery,/web-team.*uploads/)
  const mixed=await grade(10,'base\nprivate\neditor-service')
  assert.deepEqual(mixed.passed,['base','private'])
  assert.match(mixed.details.gallery,/web-team.*uploads/)
})
