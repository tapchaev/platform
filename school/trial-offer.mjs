// Fixed Moscow instants, shared by every local server, browser edition and test.
// The server picks an offer again inside the purchase transaction.
import {createHash} from 'node:crypto'

export const courseOpens=Date.parse('2027-01-11T00:00:00+03:00')
export const discountEnds=Date.parse('2027-02-01T00:00:00+03:00')
const syllabus='49 уроков Linux, 15 занятий по сетям и 3 по запуску приложения.'
const completion='Чтобы завершить курс, пройди 67 занятий в браузере и выполни 47 работ на виртуальных машинах. Каждую работу засчитает проверяющий.'
const format=amount=>(amount/100).toLocaleString('ru-RU',{style:'currency',currency:'RUB',minimumFractionDigits:0})
const discount=290000,regular=490000
const price=format(discount),later=format(regular)
const calendar='До 31 января 2027 включительно — '+price+'. С 1 февраля — '+later+'. Время московское.'
const description=syllabus+' '+completion+' Серверные работы выполняются отдельно в Lab. На этом стенде можно прочитать условия.'
const terms='Оплата сразу и целиком. На стенде банк имитирует оплату. Цена фиксируется при переходе к оплате. Доступ на 1 год с открытия курса или с подтверждения оплаты, если платишь позже.'
const base={product:'linux-demo',title:'Linux и сети · полный курс',currency:'RUB',description,opens:courseOpens,accessYears:1,
  support:'https://example.invalid/support'}
export const trialOffer=Object.freeze({...base,amount:discount,version:'local-11',terms:calendar+' '+terms})
const regularOffer=Object.freeze({...base,amount:regular,version:'local-12',terms})
export const trialSummary=Object.freeze({syllabus,completion,calendar,price,later,discount,regular,opens:courseOpens,ends:discountEnds,
  early:trialOffer.version,standard:regularOffer.version})
export const trialTag=createHash('sha256').update(JSON.stringify([trialOffer,regularOffer,discountEnds])).digest('hex')

export function courseTerms(time,opens=courseOpens){
  const next={...regularOffer,opens}
  if(time>=discountEnds)return {offer:next}
  return {offer:{...trialOffer,opens},change:{at:discountEnds,offer:next}}
}
