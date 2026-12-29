// The drawing follows the desk's existing poll. A selection must never start a VM,
// connect to SSH, or interpret two ready guests as a successful network check.
let detail=''
function diagram(){
 const pair=current.ids.length===2&&current.ids.includes(selected)
 const preview=!selected
 const ids=pair?current.ids:[selected||data.lessons.find(t=>t.n===3).ids[0]]
 const primary=vm(ids[0])
 const state=m=>preview?'С урока 3':error?'Нет связи':label(m)
 const live=m=>!preview&&!error&&m.ready
 const computer={key:'computer',name:'Терминал',kind:'client',note:preview?'В первых двух уроках команды выполняются в симуляторе.':'Для SSH выбери работающую машину и нажми «Открыть терминал».',online:!preview&&!error}
 const server=(m,kind)=>({key:m.id,kind,name:m.id,online:live(m),note:state(m)+' · '+m.ip+' · '+m.title})
 const disk={key:'storage',name:'Диск',kind:'storage',online:live(primary),
   note:primary.id+' · '+primary.size+' ГиБ'+(primary.disks.length?' · Дополнительно '+primary.disks.map(size=>size/1024+' ГиБ').join(' + '):'')}
 const nodes=[computer,server(primary,'host'),pair?server(vm(ids[1]),/^(db-|mysql-)/.test(ids[1])?'storage':'host'):disk]
 const info=nodes.find(node=>node.key===detail)
 const draw=(node,i)=>{
   const chosen=selected===node.key
   const caption=node.name+(ids.includes(node.key)?' · '+state(vm(node.key)):'')
   return b('node:'+node.key,`<i class="machine-art ${node.kind}"></i><span>${esc(node.name)}</span>`,
     'topo-node pos-'+i+(chosen?' chosen-vm':'')+(node.online?' online':''),
     `aria-label="${esc(caption)}" aria-expanded="${node===info}" ${chosen?'aria-current="true"':''}`)
 }
 const wire=(left,right,d)=>`<path d="${d}" class="trace ${left.online&&right.online?'lit':''}"/>`
 return `<section class="topo" aria-label="Схема урока ${preview?3:current.no||n}">
  ${preview?'<div class="topo-preview">Первая машина · урок 3</div>':''}
  <div class="topo-stage">
  <svg class="net-grid" viewBox="0 0 600 365" preserveAspectRatio="none" aria-hidden="true">
   <defs><pattern id="topo-mesh" width="72" height="40" patternUnits="userSpaceOnUse"><path d="M0 0 72 40M0 40 72 0" fill="none" stroke="#255575" opacity=".65"/><circle cx="36" cy="20" r="1.5" fill="#557a98"/></pattern></defs>
   <rect x="-200" y="-60" width="1000" height="520" fill="url(#topo-mesh)"/>
   <g fill="#21759230" stroke="#48cce885" stroke-width="1.4"><path d="M12 239 96 192 179 239 96 286Z"/><path d="M189 157 299 96 410 157 299 218Z"/><path d="M427 239 509 193 591 239 509 285Z"/></g>
   ${wire(nodes[0],nodes[1],'M96 239 299 129')+wire(nodes[1],nodes[2],'M299 129 508 239')}
  </svg>
  ${nodes.map(draw).join('')}
  </div>
  ${info?`<div role="status" class="node-info">${esc(info.note)}</div>`:''}
 </section>`
}
