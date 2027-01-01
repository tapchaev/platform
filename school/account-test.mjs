import {mountOrder,orderRequest} from './order.mjs'

const $=id=>document.getElementById(id)
const get=async path=>{
  const res=await fetch(path,{cache:'no-store',redirect:'error'})
  if(!res.ok)throw Error('offline')
  return res.json()
}
function notice(text){
  $('notice').textContent=text
  $('notice').hidden=false
  $('notice').scrollIntoView({block:'nearest'})
}
function openSection(){
  const id=location.hash.slice(1)
  if(!['privacy','cookies','consent','support'].includes(id))return
  $(id).open=true
  $(id).querySelector('summary').focus()
}
window.addEventListener('hashchange',openSection)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
for(const link of document.querySelectorAll('a[href^="#"]')){
  link.addEventListener('click',()=>{if(location.hash===link.hash)openSection()})
}

async function start(){
  const [settings,policy,me]=await Promise.all([get('/settings'),get('/api/consent'),get('/api/me')])
  const returned=new URLSearchParams(location.search).has('return')
  const outcome=new URLSearchParams(location.hash.split('?')[1]).get('account')
  if(outcome||returned)history.replaceState(null,'','/')
  $('privacy').querySelector('p').textContent=settings.policy
  $('consent').querySelector('p').textContent=policy.text+'\nРедакция '+policy.version
  $('loading').hidden=true
  openSection()
  if(outcome&&outcome!=='in'){
    const reason={expired:'Запрос на вход истёк. Начни вход заново.',cancelled:'Вход отменён.',busy:'Слишком много попыток. Повтори вход через 10 минут.',
      consent:'Условия входа изменились. Прочитай согласие ещё раз и подтверди его, если согласен.'}
    notice(reason[outcome]||'Вход не завершён. Повтори попытку.')
  }
  if(!me.in){
    $('login').hidden=false
    $('signin').elements.consent.value=policy.version
    $('signin').elements.digest.value=policy.digest
    $('mode').textContent=(settings.localLogin?'Один тестовый профиль для всех окон и браузеров этого стенда. Пароль не нужен. Заказ исчезнет при остановке стенда. ':'Откроется Яндекс ID. ')+
      (settings.localBank?'СБП работает в имитаторе. Реальные деньги не спишутся.':'Тестовый магазин ЮKassa. Используй только тестовую карту или тестовый кошелёк ЮMoney.')
    if(returned)notice('Войди повторно, чтобы проверить статус заказа. Не плати второй раз.')
    return
  }
  const headers={'Content-Type':'application/json','X-Profile':me.profile}
  function reset(){
    history.replaceState(null,'','/')
    location.reload()
  }
  const post=async(path,data)=>{
    const res=await fetch(path,{method:'POST',headers,body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(12000)})
    if(res.status===401){reset();throw Error('expired')}
    return res
  }
  let pending=''
  function redirect(url,order){
    if(!settings.localBank)return location.assign(url)
    pending=order.id
    $('total').textContent=(order.offer.amount/100).toLocaleString('ru-RU',{style:'currency',currency:order.offer.currency})
    $('bank').showModal()
  }
  async function decide(success){
    $('pay').disabled=$('cancel').disabled=true
    try{
      const answer=await post('/api/order/simulate',{id:pending,success})
      if(!answer.ok)throw Error('unknown')
      location.replace('/?return=1')
    }catch{
      $('bank').close()
      notice('Проверь статус заказа. Не плати повторно.')
    }finally{$('pay').disabled=$('cancel').disabled=false}
  }
  $('pay').onclick=()=>decide(true)
  $('cancel').onclick=()=>decide(false)
  $('later').onclick=()=>$('bank').close()
  $('account').hidden=$('order').hidden=false
  $('session').textContent=me.temporary?'Вход до закрытия браузера, максимум на 12 часов.':'Вход запомнен на 90 дней с продлением.'
  const unmount=mountOrder($('order'),{
    request:orderRequest(me.profile),redirect,afterReturn:returned,
    method:settings.localBank?'ЮKassa · СБП · Локальная имитация без списания':'ЮKassa · Тестовая карта или ЮMoney · Без реального списания',
    helpUrl:settings.localBank?'#support':undefined
  })
  const channel=new BroadcastChannel('preview-session')
  function leave(){
    unmount()
    reset()
  }
  channel.onmessage=leave
  document.addEventListener('visibilitychange',async()=>{
    if(document.visibilityState!=='visible')return
    try{if((await get('/api/me')).profile!==me.profile)leave()}catch{notice('Проверь соединение и обнови страницу.')}
  })
  async function closeSession(action){
    try{
      const res=await post('/api/'+action,{confirm:true})
      if(res.status===409&&action==='forget'){
        notice('Профиль не удалён. Проверь вход и обратись в поддержку, если есть заказ.')
        return
      }
      if(!res.ok||(await res.json())?.ok!==true)throw Error('offline')
      channel.postMessage('logout')
      leave()
    }catch{notice('Сервер не подтвердил операцию. Проверь связь и повтори попытку.')}
  }
  $('leave').onclick=()=>closeSession('logout')
  $('everywhere').onclick=()=>closeSession('logout-everywhere')
  $('delete').onclick=()=>$('forget').showModal()
  $('stay').onclick=()=>$('forget').close()
  $('confirm').onclick=()=>{$('forget').close();closeSession('forget')}
}
start().catch(()=>{
  $('loading').hidden=true
  notice('Стенд не отвечает. Обнови страницу после восстановления связи.')
})
