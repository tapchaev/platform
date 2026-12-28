const $=q=>root.querySelector(q)
const $$=q=>[...root.querySelectorAll(q)]
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>'
const pad=n=>String(n).padStart(2,'0')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let step=1,scene,transitionId=0
function layout(n){
 const nodes={},edges=[]
 let rows=2, cols=3
 const add=(name,x,y)=>nodes[name]={x,y}
 const link=(a,b,type='')=>edges.push({a,b,type})
 const line=(...list)=>list.slice(1).forEach((b,i)=>link(list[i],b))
 let active=([null,'host user home site photos','photo cover','team rights','client nginx','logs','dns app db','fw samba','archive cron','proc','disk','pool','vm os','phone mail','zbx queue','dns client fw nginx app db'][n]).split(' ')
 if(n<6){
  rows=n===1?2:3; cols=n>=4?4:3
  add('host',0,0);add('user',1,0);add('home',2,0)
  line('host','user','home')
  add('site',2,1);add('photos',1,1);line('home','site','photos')
  if(n>=2){
   add('cover',2,2);add('photo',1,2);link('photos','photo');link('cover','photo','dash')
  }
  if(n>=3){add('team',0,1);add('rights',0,2);link('user','team');line('team','rights','photo')}
  if(n>=4){
   add('client',3,0);add('nginx',3,1);line('client','nginx','site')
   if(n===5){add('logs',3,2);link('nginx','logs')}
  }
 }else{
  rows=n<12?3:4;cols=5
  add('dns',0,0);add('client',1,0);add('nginx',3,0);add('app',4,0)
  if(n>=7){add('fw',2,0);line('dns','client','fw','nginx','app')}else line('dns','client','nginx','app')
  add('team',0,1);add('catalog',2,1);add('logs',3,1);add('db',4,1)
  if(n>=7){add('samba',1,1);line('team','samba','catalog')}else link('team','catalog')
  link('nginx','catalog');link('nginx','logs');link('app','db')
  if(n<8){
   add('rights',0,2);add('cover',1,2);add('photo',2,2)
   line('team','rights','cover');link('cover','photo','dash');link('catalog','photo')
  }
  if(n===8||n===9){add('photos',2,2);link('catalog','photos')}
  if(n>=8){add('archive',0,2);add('cron',1,2);line('catalog','cron','archive')}
  if(n>=9){add('proc',3,2);link('nginx','proc','side')}
  if(n===10){add('disk',2,2);link('logs','disk')}
  if(n>=11){add('pool',2,2);link('catalog','pool');link('logs','pool','dash')}
  if(n>=12){add('vm',2,3);add('os',3,3);line('pool','vm','os','proc')}
  if(n>=13){add('phone',0,3);add('mail',1,3);link('phone','vm','bus');link('mail','vm')}
  if(n>=14){add('zbx',4,2);add('queue',4,3);line('proc','zbx','queue')}
 }
 const first=Object.keys(nodes)
 for(const id of first){
  const node=nodes[id]
  node.x=.5+(node.x-(cols-1)/2)*(cols===2?.375:cols===3?.318:cols===4?.245:.2)
  node.y=.5+(node.y-(rows-1)/2)*(rows===2?.435:1/rows)
 }
 for(const e of edges){
  e.active=n===15?active.includes(e.a)&&active.includes(e.b):active.includes(e.a)||active.includes(e.b)
 }
 return {nodes,edges,active,rows,cols}
}
const canvas=$('#canvas'), wires=$('#wires'), wrap=$('#nodes')
let currentXY={},lines=[],size=0
function placeGraph(animated=true){
 const epoch=++transitionId
 const n=step,{nodes,edges,active,rows,cols}=scene
 canvas.dataset.rows=rows;canvas.dataset.cols=cols
 const w=canvas.clientWidth,h=canvas.clientHeight
 size=Math.round(Math.min(w/cols*.32,h/rows*.43,rows===2?78:rows===3?62:54))
 const fontSize=Math.min(18,Math.max(12,Math.min(w/cols*.108,h/rows*.15,16)))
 canvas.style.setProperty('--sz',size+'px')
 canvas.style.setProperty('--fnt',fontSize+'px')
 canvas.style.setProperty('--descr',Math.min(14,Math.max(10,fontSize*.795))+'px')
 canvas.style.setProperty('--g',Math.max(3,Math.min(9,h/rows*.06))+'px')
 const dest={}
 const fresh=[]
 for(const el of [...wrap.children])if(!nodes[el.dataset.node])el.remove()
 for(const [id,p] of Object.entries(nodes)){
  const [glyph,label,sub]=nodeInfo(id,n)
  let el=wrap.querySelector('[data-node="'+id+'"]')
  if(!el){
    el=document.createElement('button');el.dataset.node=id;wrap.append(el);el.onclick=()=>inspect(id)
    fresh.push(el)
  }
  el.className='node'+(active.includes(id)?' active':'')
  el.innerHTML='<i>'+icon(glyph)+(id==='catalog'?'<em>+</em>':'')+'</i><strong>'+label+'</strong><span>'+sub+'</span>'
  el.setAttribute('aria-label',label+' · '+sub+' — Подробнее')
 }
 for(const el of wrap.children){
  const id=el.dataset.node,p=nodes[id],height=el.offsetHeight
  dest[id]={x:p.x*w,y:p.y*h-height/2+size/2,b:height-size/2,el}
 }
 const move=animated&&!reduced.matches
 const start=performance.now(),from=currentXY
 wires.innerHTML=edges.map(e=>'<g class="'+(e.active?'lit':'dull')+(e.type==='dash'?' dashed':'')+'"><path class="base"/><circle class="port" r="2"/><circle class="port" r="2"/></g>').join('')
 lines=edges.map((e,i)=>({...e,g:wires.children[i]}))
 if(move)fresh.forEach((el,i)=>el.animate([{opacity:0,scale:'.84'},{opacity:1,scale:'1'}],{duration:380,delay:i*40,easing:'ease-out',fill:'backwards'}))
 function tick(t){
  if(epoch!==transitionId)return
  const p=move?Math.min(1,Math.max(0,(t-start)/510)):1,k=p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2
  currentXY={}
  for(const [id,point] of Object.entries(dest)){
   const orig=from[id]||point,x=orig.x+(point.x-orig.x)*k,y=orig.y+(point.y-orig.y)*k
   currentXY[id]={x,y,b:point.b}
   point.el.style.left=x+'px';point.el.style.top=(y-size/2)+'px'
  }
  for(const e of lines)wire(e,currentXY[e.a],currentXY[e.b],w,h)
  if(p<1)requestAnimationFrame(tick)
 }
 tick(start)
}
function wire(e,a,b,w,h){
 const offset=size/2+5
 let d,x=a.x,y=a.y,tx=b.x,ty=b.y
 const xsign=Math.sign(tx-x)||1
 const ysign=Math.sign(ty-y)||1
 const dx=Math.abs(tx-x),dy=Math.abs(ty-y)
 if(e.type==='side'){
  x+=offset;tx+=offset
  const mid=a.x+w*.101
  d='M'+x+' '+y+' H'+(mid-9)+' q9 0 9 9 V'+(ty-9)+' q0 9 -9 9 H'+tx
 }else if(e.type==='bus'){
  x+=offset;ty-=offset
  const mid=b.x-w*.305
  const upper=b.y-offset-3
  d='M'+x+' '+y+' H'+(mid-8)+' q8 0 8 -8 V'+(upper+8)+' q0 -8 8 -8 H'+(tx-8)+' Q'+tx+' '+upper+' '+tx+' '+ty
 }else if(dy<7){
  x+=xsign*offset;tx-=xsign*offset;d='M'+x+' '+y+' L'+tx+' '+ty
 }else if(dx<7){
  y+=ysign>0?a.b+3:-offset;ty+=ysign>0?-offset:b.b+3;d='M'+x+' '+y+' L'+tx+' '+ty
 }else{
  x+=xsign*offset;tx-=xsign*offset
  const mid=(x+tx)/2,r=Math.min(16,Math.abs(tx-x)/3,Math.abs(ty-y)/3)
  d='M'+x+' '+y+' H'+(mid-r*xsign)+' q'+(r*xsign)+' 0 '+(r*xsign)+' '+(r*ysign)+' V'+(ty-r*ysign)+' q0 '+(r*ysign)+' '+(r*xsign)+' '+(r*ysign)+' H'+tx
 }
 const g=e.g
 g.firstChild.setAttribute('d',d)
 g.children[1].setAttribute('cx',x);g.children[1].setAttribute('cy',y);g.children[2].setAttribute('cx',tx);g.children[2].setAttribute('cy',ty)
}
