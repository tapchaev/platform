import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createMail,postbox} from '../server/mail.mjs'

test('Адаптер Postbox · ровно одно письмо, смена IAM и проверка квитанции без обращения к сети',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'cyberobarg-mail-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const tokenFile=join(dir,'fixture')
  const from='course@example.test',to='student@example.test',sent=[]
  let reply={MessageId:'fixture'}
  const send=postbox({from,tokenFile},async(url,options)=>{
    sent.push({url,...options})
    return Response.json(reply)
  })
  for(const key of ['first','rotated']){
    writeFileSync(tokenFile,key+'\n')
    await send(to,'012346')
    const request=sent.at(-1),payload=JSON.parse(request.body)
    assert.equal(request.url,'https://postbox.cloud.yandex.net/v2/email/outbound-emails')
    assert.equal(request.headers['X-YaCloud-SubjectToken'],key)
    assert.equal(request.redirect,'error')
    assert.equal(request.method,'POST')
    assert.equal(payload.FromEmailAddress,from)
    assert.deepEqual(payload.Destination,{ToAddresses:[to]})
    assert.match(payload.Content.Simple.Body.Text.Data,/012346/)
    assert.doesNotMatch(payload.Content.Simple.Subject.Data,/012346/)
  }
  await assert.rejects(send('student@example.test\nCc: user@example.test','012346'))
  await assert.rejects(send(to,'abc'))
  assert.equal(sent.length,2)
  reply={}
  await assert.rejects(send(to,'111111'),/unavailable/)
})
test('Адрес доставки проверяется до отправки. Локальная часть сохраняется, домен нормализован',async()=>{
  const sent=[]
  const mail=createMail({now:Date.now,pepper:'t'.repeat(32),sendCode:async to=>sent.push(to)})
  for(const invalid of ['a','two@other@example.test','a@localhost','a@-invalid.test','a@many..dots','a..b@example.test','a@b.test\n','a@y.test/path','a@y.test:5050','a@a.b?c',{},null]){
    assert.equal((await mail.issue(invalid,{})).status,400)
  }
  assert.equal(sent.length,0)
  await mail.issue('Lab+one@EXAMPLE.TEST',{})
  assert.deepEqual(sent,['Lab+one@example.test'])
  assert.equal((await mail.issue('Lab+one@example.test',{})).status,429)
})
test('Письмо с задержкой не заменяет более свежий код и не продлевает срок',async()=>{
  let now=700,again
  const queue=[]
  const mail=createMail({now:()=>now,pepper:'j'.repeat(32),sendCode:async(to,code)=>{
    queue.push(code)
    if(queue.length===1)await new Promise(resolve=>{again=resolve})
  }})
  const first=mail.issue('x@example.test',{})
  now+=61000
  const second=await mail.issue('x@example.test',{})
  again()
  assert.equal((await first).status,503)
  assert.ok(mail.redeem(second.key,queue[1]).id)
  assert.equal(mail.redeem(second.key,queue[1]).status,400)
})
test('Код последней минуты сохраняет ограничения после очистки счётчиков',async()=>{
  let now=1000
  const queue=[],address='late@example.test'
  const mail=createMail({now:()=>now,pepper:'p'.repeat(32),sendCode:async(_,code)=>queue.push(code)})
  await mail.issue(address,{})
  now+=590000
  const recent=await mail.issue(address,{})
  now+=61000
  mail.prune()
  const fresh=await mail.issue(address,{})
  assert.equal(mail.redeem(recent.key,queue[1]).status,400)
  assert.ok(mail.redeem(fresh.key,queue[2]).id)
})
