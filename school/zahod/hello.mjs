import {say} from './persona.mjs'
import {esc,plural,pile,heap,month,lost} from './tools.mjs'
// ---------- Первая команда прямо на первом экране главной ----------
// Человек набирает её сам, видит, что она сделала, и попадает к бесплатным урокам.
export function hello(root,pz,free='#/courses'){
  const $=q=>root.querySelector(q),input=$('input'),task=$('.start-task'),want='mv IMG_202607* 07'
  const caption=$('.cap b'),title=caption.textContent
  const table=pile($('.bed'),12,(left,total)=>{caption.textContent=left===total?title:heap(left)})
  // A tap on an example puts the cursor in the prompt, even after a retry.
  task.onclick=e=>{if(e.target.closest('code'))input.focus()}
  const instruction=task.innerHTML
  const miss=(text,bar='не то')=>{
    say(pz,'miss',bar);task.innerHTML=text
    input.oninput=()=>{input.oninput=null;say(pz,'wait');task.innerHTML=instruction}
  }
  $('form').onsubmit=e=>{
    e.preventDefault()
    const line=input.value.trim().replace(/\s+/g,' ')
    if(!line)return miss(`Строка пустая. Набери <code>${esc(want)}</code> и нажми Enter.`,'жду')
    const m=line.match(/^mv IMG_2026(0[1-9]|1[0-2])\*(?:\.jpg)? (\d\d)\/?$/)
    if(!m)return miss(lost(line,want,['mv']))
    if(m[1]!==m[2])return miss(`Так снимки за ${m[1]} уедут в папку ${m[2]}. Компьютер бы послушался. Проверь числа.`,'точно?')
    if(m[1]!=='07')return miss('Месяц и папка совпали. Теперь разложи июль. У него номер <code>07</code>.','почти')
    const n=table.fly(p=>month(p.m)===m[1],14)
    say(pz,'ok',String(n));$('form').hidden=true
    task.innerHTML=`<b>${n} ${plural(n,'снимок','снимка','снимков')} теперь в папке 07.</b> Остальные файлы на месте. <a class="start-go" href="${free}">К бесплатным урокам</a>`
    const next=$('.start-go')
    next.focus({preventScroll:true})
    next.scrollIntoView({block:'nearest',behavior:'instant'})
  }
}
