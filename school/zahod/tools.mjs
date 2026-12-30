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
  form.onsubmit=async e=>{e.preventDefault();const c=inp.value.trim();if(busy)return;if(!c){print(inp.placeholder?`Строка пустая. Набери <b>${esc(inp.placeholder)}</b> и нажми Enter.`:'Строка пустая. Набери команду и нажми Enter.','warn');return}busy=true;hist.push(c);at=hist.length;print(`<span class="ps">${esc(ps.textContent)}</span> ${esc(c)}`,'cmd');inp.value='';say(who(),'run',c.split(' ').filter(x=>x!=='sudo')[0].split('/').pop())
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

// ---------- стол с фотографиями: каждый квадрат это файл ----------
// Первый экран главной отдаёт разобранный стол заданию, чтобы человек не начинал сначала.
export const carry={sorted:false}
export const month=m=>String(m+1).padStart(2,'0')
export function pile(bed,tile,caption){
  const N=[17,14,22,24,31,33,41,38,29,24,18,21],hue=[[206,30],[212,24],[150,28],[122,34],[96,42],[52,70],[188,60],[42,76],[28,66],[18,60],[340,16],[222,34]]
  let seed=7,calm=true;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,made=new Set,els=[]
  const photo=(m,c)=>({m,in:false,c}),all=N.flatMap((n,m)=>Array.from({length:n},()=>photo(m,`hsl(${hue[m][0]+rnd()*24-12} ${hue[m][1]}% ${46+rnd()*26}%)`)))
  for(let i=all.length-1;i;i--){const j=Math.floor(rnd()*(i+1));[all[i],all[j]]=[all[j],all[i]]}
  const slots=N.map((_,m)=>{const d=document.createElement('div');d.className='slot';d.style.setProperty('--m',m);d.textContent=month(m);bed.append(d);return d})
  const lay=(delay=()=>0)=>{const W=bed.clientWidth,H=bed.clientHeight,col=W/12,t=Math.min(tile,Math.floor(col/4.5)),per=Math.floor(W/(t+3)),cnt=Array(12).fill(0);let k=0
    all.forEach((p,i)=>{if(!els[i]){els[i]=document.createElement('i');els[i].style.background=p.c;bed.append(els[i])}
      let x,y;if(p.in){const n=cnt[p.m]++;x=p.m*col+(col-4*(t+1))/2+n%4*(t+1);y=H-30-(Math.floor(n/4)+1)*(t+1)}else{x=(k%per)*(t+3);y=Math.floor(k/per)*(t+3);k++}
      const e=els[i].style;e.width=e.height=t+'px';e.transition=calm?'none':'';e.transitionDelay=calm?'0ms':delay(p)+'ms';e.transform=`translate(${x}px,${y}px)`})
    slots.forEach((d,m)=>d.classList.toggle('on',made.has(m)));caption(left())}
  const left=()=>all.filter(p=>!p.in).length
  const still=()=>{calm=true;lay()}
  requestAnimationFrame(()=>lay())
  let wide=0;new ResizeObserver(()=>{if(bed.isConnected&&bed.clientWidth!==wide){wide=bed.clientWidth;still()}}).observe(bed)
  return {all,made,left,still,
    // Снимки летят один за другим, возвращает, сколько улетело.
    fly(which,ms){calm=false;let n=0;all.forEach(p=>{if(!p.in&&which(p)){p.in=true;made.add(p.m);p.o=n++}});lay(p=>(p.o??0)*ms);all.forEach(p=>delete p.o);return n},
    add(n,m){for(let i=0;i<n;i++)all.push(photo(m,`hsl(${212+rnd()*24} 34% ${46+rnd()*26}%)`));still()}}
}
export const heap=left=>left?`${left} ${plural(left,'снимок','снимка','снимков')} вперемешку`:'Всё по месяцам'
// Ответ на строку, которую задание не поняло. Верную команду с другим именем ошибкой не называем.
export function lost(line,want,known){
  const w=line.replace(/^sudo\s+/,'').split(/\s/)[0]
  return (/[а-яё]/i.test(w)?`${esc(w)}: такой команды нет. Похоже, включена русская раскладка.`:
    known.includes(w)?`Команда <b>${esc(w)}</b> верная, а после неё нужно другое.`:
    `${esc(w)}: такой команды нет. Проверь буквы и пробелы.`)+(want?` Сейчас нужно <b>${esc(want)}</b>`:'')
}
