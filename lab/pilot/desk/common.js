'use strict'
const $=q=>document.querySelector(q)
const key=$('meta[name=link]').content
const startLesson=Number(location.pathname.split('/').pop())
const origins=document.body.dataset.parents.split(' ')
let courseOrigin
function channel(action,payload={}){
 if(courseOrigin)parent.postMessage({type:'daymayr.desk.v1',action,...payload},courseOrigin)
}
window.addEventListener('message',e=>{
 if(e.source!==parent||!origins.includes(e.origin)||e.data?.type!=='daymayr.desk.open'||e.data.n!==startLesson)return
 courseOrigin=e.origin
 channel('ready')
})
async function request(path,body){
 const res=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'X-Daymayr':key,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(16000)})
 if(res.status===403)throw Error('Сеанс истёк. Закрой панель и открой снова.')
 if(!res.ok)throw Error(res.status===409?'Операция пока недоступна. Проверь состояние ВМ.':'Не удалось выполнить запрос. Проверь подключение к лаборатории.')
 return res.json()
}
const esc=s=>String(s).replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]))
const pad=n=>String(n).padStart(2,'0')
function shopInfo(state,summary){
 const {services,ready}=state
 const badge=(tag,label)=>`<span class="service ${services?.[tag]?'on':''}">${label} · ${services?services[tag]?'работает':'остановлен':'—'}</span>`
 const title=!ready?'Нет SSH':!services?'Проверяю службы…':!services.nginx?'Nginx остановлен':!services.php?'PHP-FPM остановлен':!services.maria?'MariaDB остановлена':'Службы запущены'
 return `<div class="shop ${!services?.nginx?'dim':''}"><div><strong>DAYMAYR</strong><small>${title}</small></div>${summary}</div>
 <div class="units">${badge('nginx','Nginx')+badge('php','PHP-FPM')+badge('maria','MariaDB')}</div>`
}
