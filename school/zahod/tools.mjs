// Мелочи для первых минут: терминал, окно браузера и каркас захода.
import {draw,say} from './persona.mjs'
export const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
export const wait=ms=>new Promise(r=>setTimeout(r,ms))
export const clock=ms=>{const s=Math.max(1,Math.round(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
export const plural=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>1&&n%10<5&&(n%100<12||n%100>14)?b:c

// ---------- терминал ----------
export function terminal(el,{host,cwd=()=>'~',run,who}){
  el.classList.add('term');el.innerHTML=`<div class="out" role="log" aria-live="polite"></div><form><label><span class="ps"></span><input aria-label="Команда для сервера" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go"></label><button>Выполнить</button></form>`
  const out=el.querySelector('.out'),inp=el.querySelector('input'),ps=el.querySelector('.ps'),form=el.querySelector('form'),hist=[];let at=0,busy=false
  const mark=()=>ps.textContent=host+':'+cwd()+'$';mark()
  const print=(t,c='')=>{const d=document.createElement('div');if(c)d.className=c;d.innerHTML=t;out.append(d);out.scrollTop=1e9;return d}
  form.onsubmit=async e=>{e.preventDefault();const c=inp.value.trim();if(!c||busy)return;busy=true;hist.push(c);at=hist.length;print(`<span class="ps">${esc(ps.textContent)}</span> ${esc(c)}`,'cmd');inp.value='';say(who(),'run',c.split(' ').filter(x=>x!=='sudo')[0].split('/').pop())
    try{const r=await run(c,print);if(typeof r==='string'&&r)print(esc(r))}finally{busy=false;mark();out.scrollTop=1e9}}
  inp.onkeydown=e=>{if(e.key==='ArrowUp'&&at){inp.value=hist[--at];e.preventDefault()}else if(e.key==='ArrowDown'){inp.value=hist[++at]||'';if(at>hist.length)at=hist.length;e.preventDefault()}}
  out.onclick=()=>{if(!String(getSelection()))inp.focus()}
  return {print,focus:()=>inp.focus({preventScroll:true}),ghost:t=>inp.placeholder=t||'',clear:()=>out.innerHTML='',input:inp}
}
// ---------- окно браузера ----------
export const browser=(url,body,ok)=>`<div class="win ${ok?'up':'down'}"><div class="url"><i></i><span>${esc(url)}</span></div><div class="pg">${body}</div></div>`
export const deadPage=(t,s)=>`<div class="dead"><b>${t}</b><p>${s}</p></div>`
const tones=['#ffd9b8|#6b2413','#cfe9d8|#123f33','#f6d5dc|#5c1631','#d5e2f7|#17305f','#f3e6b3|#4c3a08']
export const tone=n=>tones[[...n].reduce((a,c)=>a+c.codePointAt(0),0)%tones.length].split('|')
export const sitePage=(s,foot)=>{const[a,b]=tone(s.n);return `<div class="site" style="--a:${a};--b:${b}"><h3>${esc(s.n)}</h3>${s.l.map(x=>`<p>${esc(x)}</p>`).join('')}${foot||''}</div>`}
export const pack=s=>{const b=new TextEncoder().encode(JSON.stringify([s.n,...s.l]));return btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
export const unpack=t=>{const a=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));return {n:String(a[0]).slice(0,28),l:a.slice(1,4).map(x=>String(x).slice(0,60))}}

// ---------- общий каркас захода ----------
export function stage(root,{title,mood='wait'}){
  root.innerHTML=`<div class="play"><div class="guide"><div class="face">${draw({crop:'head',mood})}</div><div class="say" aria-live="polite"></div></div><div class="desk"><div class="view"></div><div class="t"></div></div></div><section class="fin" tabindex="-1" hidden></section>`
  const $=s=>root.querySelector(s),pz=$('.face .pz')
  return {pz,view:h=>$('.view').innerHTML=h,viewEl:$('.view'),t:$('.t'),talk:h=>{$('.say').innerHTML=h},sayEl:$('.say'),
    end(h){const f=$('.fin');f.innerHTML=h;f.hidden=false;$('.play').classList.add('over');f.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});f.focus({preventScroll:true})}}
}
export const next=(on)=>`<h3>${on[0]}</h3><p>${on[1]}</p><p class="acts"><a class="go" href="${on[3]}">${on[2]}</a>${on[4]||''}</p>`

// Сначала знакомство, если имени ещё нет, потом первый урок.
export const lessons=()=>globalThis.studentDisplay?.values().name?'#/lesson/1':'#/register?next=/lesson/1'
