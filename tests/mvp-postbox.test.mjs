import test from 'node:test'
import assert from 'node:assert/strict'
import {constants,generateKeyPairSync,verify} from 'node:crypto'
import {createMail} from '../server/mail.mjs'
import {createPostboxSender} from '../server/postbox.mjs'

// No credentials on disk, no requests sent. Generate a real key only for this process.
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048})
const serviceAccount=Object.freeze({
  id:'test-key',service_account_id:'test-service-account',key_algorithm:'RSA_2048',
  created_at:'2026-01-01T00:00:00Z',
  private_key:privateKey.export({type:'pkcs8',format:'pem'}),
  public_key:publicKey.export({type:'spki',format:'pem'})
})
const from='course@example.test',to='student@example.test',code='000042'
const iam='https://iam.api.cloud.yandex.net/iam/v1/tokens'
const box='https://postbox.cloud.yandex.net/v2/email/outbound-emails'
const start=Date.UTC(2027,0,1,23,59,59),hour=3600000
const decode=part=>JSON.parse(Buffer.from(part,'base64url'))
function fixture({getToken,deliver,account=serviceAccount}={}){
  let time=start
  const tokens=[],letters=[],now=()=>time
  const fetch=async(url,request)=>{
    if(url===iam){
      tokens.push(request)
      if(getToken)return getToken()
      return Response.json({iamToken:'fixture-'+tokens.length,expiresAt:new Date(time+12*hour).toISOString()})
    }
    assert.equal(url,box)
    letters.push(request)
    return deliver?deliver():Response.json({MessageId:'accepted'})
  }
  const send=createPostboxSender({from,serviceAccount:account},{fetch,now})
  return {send,tokens,letters,now,advance:ms=>time+=ms}
}

test('Postbox · JWT для IAM подписан PS256, адрес и код отправляются только в Postbox',async()=>{
  const {send,tokens,letters}=fixture()
  assert.equal(tokens.length,0)
  await send(to,code)
  assert.equal(tokens.length,1)
  assert.equal(letters.length,1)
  const [request]=tokens,[letter]=letters
  for(const entry of [request,letter]){
    assert.equal(entry.method,'POST')
    assert.equal(entry.redirect,'error')
    assert.equal(entry.headers['Content-Type'],'application/json')
    assert.ok(entry.signal instanceof AbortSignal)
  }
  assert.deepEqual(Object.keys(request.headers),['Content-Type'])
  const payload=JSON.parse(request.body)
  assert.deepEqual(Object.keys(payload),['jwt'])
  const [header,body,signature,...extra]=payload.jwt.split('.')
  assert.equal(extra.length,0)
  assert.deepEqual(decode(header),{alg:'PS256',typ:'JWT',kid:serviceAccount.id})
  const claims=decode(body)
  assert.deepEqual(claims,{iss:serviceAccount.service_account_id,aud:iam,iat:start/1000,exp:claims.exp})
  assert.ok(Number.isInteger(claims.exp)&&claims.exp>claims.iat&&claims.exp<=claims.iat+3600)
  assert.ok(verify('sha256',Buffer.from(header+'.'+body),{key:publicKey,padding:constants.RSA_PKCS1_PSS_PADDING,
    saltLength:32},Buffer.from(signature,'base64url')))
  assert.equal(letter.headers['X-YaCloud-SubjectToken'],'fixture-1')
  const mail=JSON.parse(letter.body)
  assert.equal(mail.FromEmailAddress,from)
  assert.deepEqual(mail.Destination,{ToAddresses:[to]})
  assert.ok(mail.Content.Simple.Body.Text.Data.includes(code))
  assert.ok(!mail.Content.Simple.Subject.Data.includes(code))
  assert.ok(!letter.body.includes(payload.jwt)&&!letter.body.includes('fixture-1'))
})

test('Postbox · проверка настроек и входных данных до первого запроса',async()=>{
  const ec=generateKeyPairSync('ec',{namedCurve:'P-256'})
  const invalid=[
    {serviceAccount:{...serviceAccount,private_key:'PLEASE DO NOT REMOVE THIS LINE! Yandex.Cloud SA Key ID foreign\n'+serviceAccount.private_key}},
    {serviceAccount:{...serviceAccount,private_key:'unrecognized data\n'+serviceAccount.private_key}},
    {from:'missing-domain'},{from:from+'\n'},{endpoint:'https://example.test'},
    {serviceAccount:null},{serviceAccount:[]},...[{id:''},{service_account_id:'bad\nkey'},{key_algorithm:'RSA_4096'},
      {private_key:'malformed secret'},{private_key:ec.privateKey.export({type:'pkcs8',format:'pem'})},
      {public_key:ec.publicKey.export({type:'spki',format:'pem'})},{token_uri:'https://example.test'}]
      .map(update=>({serviceAccount:{...serviceAccount,...update}}))
  ]
  let calls=0
  for(const update of invalid){
    assert.throws(()=>createPostboxSender({from,serviceAccount,...update},{fetch:()=>calls++}),{message:'invalid Postbox configuration'})
  }
  assert.equal(calls,0)
  const {send,tokens,letters}=fixture({account:{...serviceAccount,
    private_key:'PLEASE DO NOT REMOVE THIS LINE! Yandex.Cloud SA Key ID test-key\n'+serviceAccount.private_key}})
  for(const args of [[to+'\nCc: user@example.test',code],[to,123456],[to,'a12345']])await assert.rejects(send(...args),/invalid mail request/)
  assert.equal(tokens.length+letters.length,0)
  await send(to,code)
  assert.equal(letters.length,1)
})

test('Postbox · повторное использование IAM, обновление через час и перед окончанием срока',async()=>{
  const {send,advance,tokens,letters}=fixture()
  await send(to,code)
  advance(hour-1000)
  await send(to,code)
  assert.equal(tokens.length,1)
  advance(1000)
  await send(to,code)
  assert.equal(tokens.length,2)
  assert.equal(letters[2].headers['X-YaCloud-SubjectToken'],'fixture-2')
  const short=fixture({getToken:()=>Response.json({iamToken:'short',expiresAt:new Date(short.now()+120000).toISOString()})})
  await short.send(to,code)
  short.advance(119000)
  await short.send(to,code)
  assert.equal(short.tokens.length,2)
})

test('Postbox · одновременные запросы и задержка IAM не превышают общую скорость',async()=>{
  const deferred=Promise.withResolvers()
  const {send,advance,tokens,letters}=fixture({getToken:()=>deferred.promise})
  const first=send(to,code)
  await assert.rejects(send('other@example.test',code),{status:429})
  advance(2500)
  deferred.resolve(Response.json({iamToken:'delayed',expiresAt:new Date(start+hour).toISOString()}))
  await first
  await assert.rejects(send('third@example.test',code),{status:429})
  assert.equal(tokens.length,1)
  assert.equal(letters.length,1)
})

test('Postbox · 200 запросов за скользящие 24 часа для всех адресов',async()=>{
  const {send,advance,letters}=fixture()
  for(let i=0;i<200;i++){
    await send('student'+i+'@example.test',code)
    advance(1000)
  }
  advance(24*hour-200000-1)
  await assert.rejects(send(to,code),{status:429})
  assert.equal(letters.length,200)
  advance(1)
  await send(to,code)
  assert.equal(letters.length,201)
})

test('Postbox · отказ IAM и неверные ответы не выдают данные и не отправляют код',async()=>{
  const expiresAt=new Date(start+hour).toISOString()
  for(const getToken of [
    ()=>{throw Error('sensitive request')},()=>Response.redirect('https://example.test'),
    ()=>Response.json({iamToken:'bad\nheader',expiresAt}),()=>Response.json({iamToken:'bad',expiresAt:'invalid'}),
    ()=>Response.json({iamToken:'invalid-date',expiresAt:'2099'}),
    ()=>Response.json({iamToken:'expired',expiresAt:new Date(start).toISOString()}),
    ()=>Response.json({iamToken:'rejected',expiresAt},{status:403})
  ]){
    const {send,letters}=fixture({getToken})
    await assert.rejects(send(to,code),{message:'mail unavailable'})
    assert.equal(letters.length,0)
  }
})

test('Postbox · после сбоя обновления IAM следующий запрос повторяет обмен, без отправки со старым токеном',async()=>{
  const f=fixture({getToken:()=>{
    if(f.tokens.length===2)return new Response(null,{status:503})
    const expiresAt=new Date(f.now()+hour).toISOString().replace('.000Z','.123456789Z')
    return Response.json({iamToken:'new-'+f.tokens.length,expiresAt})
  }})
  await f.send(to,code)
  f.advance(hour)
  await assert.rejects(f.send(to,code),{message:'mail unavailable'})
  assert.equal(f.letters.length,1)
  f.advance(1000)
  await f.send(to,code)
  assert.equal(f.tokens.length,3)
  assert.equal(f.letters[1].headers['X-YaCloud-SubjectToken'],'new-3')
})

test('Postbox · отказ по предыдущему токену не отменяет новый',async()=>{
  const first=Promise.withResolvers(),started=Promise.withResolvers()
  const f=fixture({deliver:()=>{
    if(f.letters.length===1){started.resolve();return first.promise}
    return Response.json({MessageId:'ok'})
  }})
  const delayed=f.send(to,code)
  await started.promise
  f.advance(hour)
  await f.send(to,code)
  first.resolve(new Response(null,{status:401}))
  await assert.rejects(delayed,{message:'mail unavailable'})
  f.advance(1000)
  await f.send(to,code)
  assert.equal(f.tokens.length,2)
  assert.equal(f.letters[2].headers['X-YaCloud-SubjectToken'],'fixture-2')
})

test('Postbox · ошибка токена сбрасывает кеш, неоднозначная отправка не повторяется',async()=>{
  for(const [deliver,expected] of [
    [()=>Response.json({},{status:401}),2],[()=>Response.json({},{status:403}),2],
    [()=>Response.redirect('https://example.test'),1],[()=>Response.json({MessageId:' '}),1],
    [()=>Response.json({MessageId:123}),1],[()=>{throw Error('sensitive response')},1]
  ]){
    let rejected=true
    const {send,tokens,letters,advance}=fixture({deliver:()=>rejected?deliver():Response.json({MessageId:'ok'})})
    await assert.rejects(send(to,code),{message:'mail unavailable'})
    assert.equal(letters.length,1)
    advance(1000)
    rejected=false
    await send(to,code)
    assert.equal(tokens.length,expected)
    assert.equal(letters[1].headers['X-YaCloud-SubjectToken'],'fixture-'+expected)
  }
})

test('Postbox · локальный предел и квоты провайдера возвращают 429, сбой доставки — 503',async()=>{
  for(const [options,status] of [
    [{getToken:()=>new Response(null,{status:429})},429],
    [{deliver:()=>new Response(null,{status:429})},429],
    [{deliver:()=>Response.json({Code:'LimitExceededException'},{status:400})},429],
    [{deliver:()=>Response.json({Code:'MessageRejected'},{status:400})},503],
    [{deliver:()=>new Response(null,{status:500})},503]
  ]){
    const {send,now}=fixture(options)
    const mail=createMail({now,sendCode:send,pepper:'x'.repeat(32)})
    assert.deepEqual(await mail.issue(to,{}),{status})
  }
  const {send,now}=fixture()
  const mail=createMail({now,sendCode:send,pepper:'x'.repeat(32)})
  assert.ok((await mail.issue(to,{})).key)
  assert.deepEqual(await mail.issue('second@example.test',{}),{status:429})
})
