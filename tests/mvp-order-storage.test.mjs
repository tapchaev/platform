// All stores and bank operations belong to this temporary drill. No account
// file, external endpoint, live merchant, email address or session is accepted.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openBase,profileKey} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'
import {createFixture} from '../server/account-fixture.mjs'
import {createYooKassa} from '../server/yookassa.mjs'
import {pastLessons} from '../server/past-lessons.mjs'
import {restoreAccounts} from '../server/restore-accounts.mjs'
import {courseTerms,courseOpens} from '../school/trial-offer.mjs'
import {courseFiles,openRehearsal} from '../server/course-files.mjs'

const yearEnd=Date.parse('2028-01-11T00:00:00+03:00')
const following=Date.parse('2029-01-11T00:00:00+03:00')
const owner={id:1,who:'mail.fixture',created:courseOpens-300000}
const profile=profileKey(owner),merchant='100500'
const progress=JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:1,
  data:{'cyborg.linux.path.v1':{history:[{id:11,time:1}],steps:{},choices:{},last:11}}})
function setup(t){
  let time=courseOpens-120000
  const files=courseFiles(time-60000),now=()=>time,bank=createFixture(now)
  t.after(()=>files.clean())
  function open(slot,allowRepeat=true){
    const {db,shopCreatedAt}=openRehearsal(files.store(slot))
    const provider=createYooKassa({db,shopId:merchant,key:'test_fixture',method:'smart',now,
      returnUrl:'http://127.0.0.1:8123/',fetch:bank.fetch,shopCreatedAt})
    const options={db,merchant,...courseTerms(time),provider,now,requireAcceptance:true,allowRepeat}
    const orders=createOrders(options)
    return {db,orders,options,past:pastLessons({db,now}),read:()=>orders.run(1,'read')}
  }
  function seed({db,past}){
    db.prepare('INSERT INTO users VALUES(?,?,?,?)').run(owner.id,owner.who,owner.created,owner.created)
    db.prepare('INSERT INTO email_links VALUES(?,1)').run(owner.who)
    db.prepare('INSERT INTO progress VALUES(1,1,?,?)').run(owner.created,progress)
    db.prepare('INSERT INTO consents VALUES(1,?,?,?)').run('demo','digest',owner.created)
    assert.equal(past.operator.confirm(profile,'linux',11,'review-demo'),true)
  }
  async function pay({db,orders,read},method){
    const state=await read()
    const body={version:state.offer.version,accepted:state.reorder?.approval||state.approval}
    if(state.order)body.replaces=state.order.id
    const [a,b]=await Promise.all([orders.run(1,'buy',body),orders.run(1,'buy',body)])
    assert.equal(a.order.id,b.order.id)
    const {payment}=db.prepare('SELECT payment FROM orders WHERE id=?').get(a.order.id)
    assert.ok(bank.decide(payment,true,method))
    return orders.run(1,'check',{id:a.order.id})
  }
  return {files,now,at:stamp=>time=stamp,open,seed,pay,bank}
}
function checkHistory(state,first,second){
  assert.equal(state.order.id,second.order.id)
  assert.equal(state.order.method,'sbp')
  assert.equal(state.order.accessUntil,following)
  assert.equal(state.order.offer.amount,490000)
  assert.equal(state.history.length,1)
  assert.equal(state.history[0].id,first.order.id)
  assert.equal(state.history[0].offer.amount,290000)
  assert.equal(state.history[0].method,'bank_card')
  assert.equal(state.history[0].accessUntil,yearEnd)
  assert.equal(state.history[0].receipts.length,1)
  assert.equal(state.order.receipts.length,1)
}

test('DATA-01 · произвольная база, путь, вымышленное хранилище и несогласованная схема отклоняются',t=>{
  const {files,open}=setup(t)
  assert.throws(()=>files.store('../ordinary'))
  assert.throws(()=>openRehearsal({}))
  const folder=mkdtempSync(join(tmpdir(),'cyberobarg-unrelated-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  const db=openBase(join(folder,'ordinary.db'))
  const testShop=open('trial')
  try{
    assert.throws(()=>createOrders({...testShop.options,db}),{status:409})
    assert.equal(db.prepare("SELECT name FROM sqlite_schema WHERE name='orders'").get(),undefined)
    assert.throws(()=>createOrders({...testShop.options,allowRepeat:false}),{status:409})
    assert.throws(()=>createOrders({...testShop.options,merchant:'other'}),{status:409})
    assert.throws(()=>createOrders({...testShop.options,requireAcceptance:false}),{status:409})
  }finally{db.close();testShop.db.close()}
  const key=files.store('trial'),path=openRehearsal(key).db.location()
  files.clean()
  assert.equal(existsSync(path),false)
  assert.throws(()=>openRehearsal(key))
})

test('DATA-01 · два годовых заказа переживают перезапуск, старая копия закрыта, свежая сверена',async t=>{
  const {files,open,at,pay,seed,bank}=setup(t)
  const before=open('current')
  seed(before)
  const first=await pay(before,'bank_card')
  assert.equal(first.access,'waiting')
  assert.equal(first.order.accessUntil,yearEnd)
  files.copy('current','old')
  before.db.close()
  at(yearEnd)
  const again=open('current')
  assert.equal((await again.read()).access,'expired')
  const second=await pay(again,'sbp')
  checkHistory(second,first,second)
  files.copy('current','new')
  again.db.close()
  at(yearEnd+1)
  const latest=open('current'),stale=open('old'),fresh=open('new')
  assert.equal(latest.orders.recovering(),false)
  assert.equal(fresh.orders.recovering(),true)
  assert.equal((await fresh.read()).access,'closed')
  assert.throws(()=>fresh.past.read(1))
  await assert.rejects(restoreAccounts({...stale,latest:latest.db}),/orders differ/)
  assert.equal(stale.orders.recovering(),true)
  await restoreAccounts({...fresh,latest:latest.db})
  const restored=await fresh.read()
  checkHistory(restored,first,second)
  assert.equal(restored.access,'open')
  assert.equal(fresh.past.read(1,'linux',11).id,11)
  assert.equal(fresh.past.read(1,'linux',12),null)
  assert.equal(fresh.db.prepare('SELECT data FROM progress WHERE user=1').get().data,progress)
  assert.equal(fresh.db.prepare('SELECT count(*) n FROM order_acceptances').get().n,2)
  fresh.db.close()
  const restoredAgain=open('new')
  checkHistory(await restoredAgain.read(),first,second)
  at(following-1)
  assert.equal((await restoredAgain.read()).access,'open')
  at(following)
  assert.equal((await restoredAgain.read()).access,'expired')
  assert.equal(restoredAgain.past.read(1,'linux',11).id,11)
  assert.deepEqual(bank.counts,{created:2,captured:2,refunded:0})
})

test('DATA-01 · отдельный перенос снимка с единственным заказом сохраняет согласие, срок, повтор и прогресс',async t=>{
  const {files,open,at,pay,seed,bank}=setup(t)
  const original=open('single',false)
  seed(original)
  const first=await pay(original,'bank_card')
  files.copy('single','snapshot')
  files.copy('single','reference')
  original.db.close()
  const source=open('snapshot',false)
  assert.throws(()=>createOrders({...source.options,allowRepeat:true}),{status:409})
  assert.throws(()=>files.transfer('single','target'))
  assert.throws(()=>files.transfer('snapshot','single'))
  function migrate(from,to){
    const dest=open(to)
    files.transfer(from,to)
    assert.equal(dest.orders.recovering(),true)
    assert.equal(dest.db.prepare('PRAGMA foreign_key_check').get(),undefined)
    return dest
  }
  const upgraded=migrate('snapshot','target'),reference=migrate('reference','expected')
  assert.throws(()=>files.transfer('snapshot','target'))
  await restoreAccounts({...upgraded,latest:reference.db})
  assert.equal((await upgraded.read()).order.id,first.order.id)
  assert.equal(upgraded.past.read(1,'linux',11).id,11)
  assert.equal(upgraded.db.prepare('SELECT data FROM progress WHERE user=1').get().data,progress)
  at(yearEnd)
  const second=await pay(upgraded,'sbp')
  checkHistory(second,first,second)
  const donor=open('single',false)
  assert.equal((await donor.read()).order.id,first.order.id)
  assert.equal((await donor.read()).reorder,undefined)
  assert.equal(donor.db.prepare('SELECT COUNT(*) n FROM orders').get().n,1)
  assert.deepEqual(bank.counts,{created:2,captured:2,refunded:0})
})

test('DATA-01 · при неизвестном столбце или разрыве переноса пустая база остаётся пустой',async t=>{
  const {files,open,seed,pay}=setup(t)
  const source=open('single',false)
  seed(source)
  await pay(source,'sbp')
  files.copy('single','candidate')
  files.copy('single','broken')
  const target=open('current'),db=target.db
  const incompatible=open('broken',false)
  incompatible.db.exec('ALTER TABLE receipts RENAME COLUMN created TO original_time')
  function unchanged(){
    for(const table of ['users','orders','past_lessons','progress','recovery_lock','receipts'])
      assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0)
    assert.equal(source.db.prepare('SELECT count(*) n FROM orders').get().n,1)
  }
  assert.throws(()=>files.transfer('broken','current'))
  unchanged()
  db.exec("CREATE TRIGGER broken_insert BEFORE INSERT ON receipts BEGIN SELECT RAISE(ABORT,'interrupted'); END")
  assert.throws(()=>files.transfer('candidate','current'),/interrupted/)
  unchanged()
  db.exec('DROP TRIGGER broken_insert')
  files.transfer('candidate','current')
  assert.equal(target.orders.recovering(),true)
  assert.equal((await target.read()).access,'closed')
})
