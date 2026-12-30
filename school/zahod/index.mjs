// Первые минуты: четыре захода и страница, которую новичок открывает с телефона по QR-коду.
// Работают на главной, без загрузки курса.
import {tone,sitePage,unpack} from './tools.mjs'
import {photos} from './photos.mjs'
import {first} from './site.mjs'
import {second} from './shop.mjs'
import {third} from './service.mjs'
export const entries={foto:['Рутина одной строкой',photos],sait:['Свой сайт',first],avariya:['02:47, магазин лежит',second],sluzhba:['Приложение, которое встаёт само',third]}
export function match(hash){
  const [,name,code]=hash.match(/^#(foto|sait|avariya|sluzhba|s)(?:\/([\w-]{1,900}))?$/)||[]
  return !name||(name==='s')!==!!code?null:{name,code,title:name==='s'?'Первый сайт':entries[name][0]}
}
function phone(root,code){
  let page
  try{page=unpack(code)}catch{}
  if(!page?.n){root.innerHTML='<div class="lost"><h1>Ссылка обрезана</h1><p>Скопируй её целиком или наведи камеру на код ещё раз.</p><p class="acts"><a class="go" href="#sait">Сделать свой сайт</a></p></div>';return}
  const [a,b]=tone(page.n)
  root.className='phone';root.style.setProperty('--a',a);root.style.setProperty('--b',b)
  root.innerHTML=sitePage(page,'')+'<p class="by">Учебная страница. Её сделал человек, который первый раз открыл терминал в CyberObarg. <a href="#sait">Сделать свою</a></p>'
}
export function createEntries(host){
  const shadow=host.shadowRoot||host.attachShadow({mode:'open'})
  if(!shadow.childElementCount)shadow.append(host.querySelector('template').content)
  const app=shadow.querySelector('main')
  shadow.addEventListener('click',async e=>{
    if(e.target.closest('[data-again]'))return open('avariya')
    const b=e.target.closest('[data-copy]');if(!b)return
    const old=b.textContent
    try{await navigator.clipboard.writeText(b.dataset.copy);b.textContent='Скопировано'}catch{b.textContent='Не вышло, выдели вручную'}
    setTimeout(()=>b.textContent=old,1500)
  })
  function open(name,code){
    const root=document.createElement('div')
    app.replaceChildren(root)
    if(name==='s')phone(root,code);else entries[name][1](root)
    window.scrollTo(0,0)
  }
  // Ушёл со страницы: заход убран, его часы и счётчики останавливаются сами.
  return {show(found){host.hidden=!found;if(found)open(found.name,found.code);else app.replaceChildren()}}
}
