// Ноутбук перед персонажем. Закрыт, пока сервер спит. Открыт, когда за ним работают.
import {brandMark} from '../strict/header.mjs'
export const notebook=k=>`<defs><radialGradient id="${k}n"><stop stop-color="#7fe8bd" stop-opacity=".5"/><stop offset="1" stop-color="#7fe8bd" stop-opacity="0"/></radialGradient></defs>
<g class="pz-desk"><ellipse class="pz-glow" cx="310" cy="318" rx="165" ry="135" fill="url(#${k}n)"/><path fill="#0b171c" stroke="#8fdcc1" stroke-width="1.2" d="M176 475h268l-6 9q-1 2-4 2H186q-3 0-4-2z"/><g class="pz-lid"><path fill="#1a2f37" stroke="#8fdcc1" stroke-width="1.4" d="M196 350h228q8 0 8 8l4 117H184l4-117q0-8 8-8z"/><g class="pz-logo" transform="translate(286 386) scale(1.5)">${brandMark}</g></g></g>`
// closed, open, work: крышка закрыта, поднята, на экране бегут строки.
export function lid(svg,state,fast=false){
  if(!svg)return
  svg.classList.toggle('pz-fast',fast)
  svg.classList.toggle('pz-open',state!=='closed')
  svg.classList.toggle('pz-work',state==='work')
}
