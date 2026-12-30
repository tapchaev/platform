// Персонаж CyberObarg. Контуры обведены с рисунка владельца, полоса на глазах живая.
import {P} from './persona-paths.mjs'
import {notebook} from './notebook.mjs'
let n=0
const zig=(x0,x1,y0,y1,s)=>{let d='M'+x0+' '+y0,r=1;for(let y=y0;y<=y1;y+=s){d+='L'+(r?x1:x0)+' '+(y+s/2);r^=1}return d}
export function draw(o={}){
  const k='pz'+(++n),box=o.crop==='head'?'212 66 196 236':'146 58 348 432'
  return `<svg class="pz pz-${o.crop||'full'}" data-mood="${o.mood||'wait'}" viewBox="${box}" role="img" aria-label="CyberObarg">
<defs><linearGradient id="${k}f" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="336" y2="404"><stop stop-color="#fff"/><stop offset="1"/></linearGradient>
<mask id="${k}c" maskUnits="userSpaceOnUse" x="140" y="50" width="360" height="450"><path fill="#fff" d="M140 50h360v450H140z"/><path fill="url(#${k}f)" d="M238 336h164v84H238z"/></mask>
<mask id="${k}l" maskUnits="userSpaceOnUse" x="140" y="50" width="360" height="450"><path fill="#fff" d="M140 50h360v450H140z"/><path d="M253 380h134v40H253z"/></mask>
<mask id="${k}b" maskUnits="userSpaceOnUse" x="140" y="50" width="360" height="450"><path class="pz-whole" fill="#fff" d="M140 50h360v450H140z"/><g class="pz-brush"><path pathLength="1" d="${zig(214,408,72,300,26)}"/><path pathLength="1" d="${zig(300,160,300,480,30)}"/><path pathLength="1" d="${zig(340,480,300,480,30)}"/></g></mask></defs>
<g mask="url(#${k}b)"><path class="skin" mask="url(#${k}c)" d="${P.rim}"/><path class="ink" fill-rule="evenodd" d="${P.dark}"/><path class="wool" fill-rule="evenodd" d="${P.grey}"/><path class="stud" d="${P.lights}"/></g>
<g mask="url(#${k}l)"><path class="rim" pathLength="1" d="${P.rim}"/></g>
<g class="pz-tips"><circle cx="256.3" cy="356.5" r="6"/><circle cx="380" cy="353" r="6"/><circle cx="270.8" cy="392.3" r="5.5"/><circle cx="365" cy="388.3" r="5.5"/></g>
<g class="pz-nib"><circle r="7"/><circle r="2.6"/></g>
<g class="pz-bar"><rect x="257" y="188" width="107" height="28" rx="3"/><text x="310.5" y="208" text-anchor="middle"></text><path class="pz-cur" d="M264 194h9v16h-9z"/></g>${o.laptop?notebook(k):''}</svg>`
}
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
// Полоса это маленький экран: до девяти знаков.
export function say(svg,mood,text=''){if(!svg)return;const t=svg.querySelector('.pz-bar text');t.textContent=text.slice(0,9);svg.dataset.mood=mood;svg.classList.toggle('talks',!!text)
  if(mood==='miss'&&!calm()){const b=svg.querySelector('.pz-bar');b.getAnimations().forEach(a=>a.cancel());b.animate([{transform:'none'},{transform:'translateX(-5px)'},{transform:'translateX(5px)'},{transform:'translateX(-3px)'},{transform:'none'}],320)}}
// Сначала в темноте мигает одна полоса. Перо обводит контур, тушь ложится штрихами, загораются пальцы.
export async function appear(svg){
  if(calm())return
  const rim=svg.querySelector('.rim'),nib=svg.querySelector('.pz-nib'),br=svg.querySelectorAll('.pz-brush path'),tips=svg.querySelectorAll('.pz-tips circle')
  svg.classList.add('blank');br.forEach(b=>b.style.strokeDashoffset=1);rim.style.strokeDashoffset=1
  const stop=()=>{svg.classList.remove('blank');[rim,...br].forEach(e=>e.style.strokeDashoffset='');nib.style.opacity=0}
  await new Promise(r=>setTimeout(r,650));if(!svg.isConnected)return
  const L=rim.getTotalLength(),T=1500,t0=performance.now();nib.style.opacity=1
  const ease=x=>x<.5?2*x*x:1-(2-2*x)**2/2
  const step=now=>{const x=Math.min(1,(now-t0)/T),e=ease(x),q=rim.getPointAtLength(L*e);rim.style.strokeDashoffset=1-e;nib.setAttribute('transform',`translate(${q.x} ${q.y})`);if(x<1&&svg.isConnected)requestAnimationFrame(step);else nib.style.opacity=0}
  requestAnimationFrame(step)
  const go=(e,d,ms)=>e.animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:ms,delay:d,fill:'both',easing:'cubic-bezier(.45,.1,.4,1)'}).finished
  const all=[go(br[0],500,1300),go(br[1],1150,700),go(br[2],1250,700)]
  tips.forEach((c,i)=>c.animate([{opacity:0},{opacity:1}],{duration:160,delay:1750+i*110,fill:'backwards'}))
  await Promise.all(all).catch(()=>{});await new Promise(r=>setTimeout(r,450));br.forEach(b=>b.getAnimations().forEach(a=>a.cancel()));stop()
}
