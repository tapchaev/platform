import assert from 'node:assert/strict'
import test from 'node:test'
import {bankPath} from '../school/rehearsal-payment.mjs'

const payment='a00bea38-300e-41a2-8762-33b9abcb3bc8'
const site='http://127.0.0.1:4173'
const url='https://yoomoney.ru/api-pages/v2/payment-confirm/epl?orderId='+payment

test('Отдельная страница банка получает только ID учебной операции на том же стенде',()=>{
  assert.equal(bankPath(site,url),site+'/_test/bank/'+payment)
  for(const origin of ['http://localhost:4173','https://example.test','http://127.0.0.1:4173/path','http://127.0.0.10:4173'])
    assert.throws(()=>bankPath(origin,url))
  for(const changed of [url.replace('https','http'),url.replace('yoomoney','sub.yoomoney'),url.replace('yoomoney','wrong@yoomoney'),
    url.replace('.ru/','.ru:555/'),url.replace('/epl','/other'),url+'#test',url+'&orderId='+payment,url+'&other=1',url.slice(0,-1),
    '//yoomoney.ru','',null])
    assert.throws(()=>bankPath(site,changed))
})
