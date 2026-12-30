// His hands as he sees them himself: gloves, a ring, a studded strap and lights on the
// fingertips, the same as on the owner's drawing. Only a canvas, nothing about the course.
function createHands(canvas,places){
  const cx=canvas.getContext('2d'),ink='#050b0d'
  const lerp=(a,b,t)=>a+(b-a)*t
  const tips=Array.from({length:10},()=>[0,0]),wrists=[[0,0],[0,0]],press=Array(10).fill(0)
  let mode='away',settled=false,dense=1
  // Fingers 0–4 are the left hand from the thumb to the little finger, 5–9 the right one.
  function goals(W,H){
    const {keys,lid}=places(),span=keys[9][0]-keys[4][0],size=span*.37,low=keys[0][1]
    const tips=keys.map((key,i)=>{
      const side=i<5?-1:1,k=i%5
      if(mode==='keys')return key
      if(mode==='lid')return [lid[i][0],lid[i][1]+(k?-2:size*.16)]
      if(mode==='rest')return [W/2+side*(span*.56+k*size*.19),low+size*(k?.12:.5)]
      return [W/2+side*(span*.5+k*size*.2),H+size*1.3]
    })
    const wrists=[0,1].map(s=>{
      const a=tips[s*5+2],b=tips[s*5+3]
      return [(a[0]+b[0])/2+(s?1:-1)*size*.3,(a[1]+b[1])/2+size*1.42]
    })
    return {tips,wrists,size}
  }
  // A soft body along a line, its width changes on the way.
  function body(points,width){
    const n=points.length,left=[],right=[]
    points.forEach(([x,y],i)=>{
      const a=points[Math.max(0,i-1)],b=points[Math.min(n-1,i+1)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1
      const nx=-(b[1]-a[1])/d,ny=(b[0]-a[0])/d,q=width(i/(n-1))/2
      left.push([x+nx*q,y+ny*q]);right.push([x-nx*q,y-ny*q])
    })
    const path=new Path2D(),[x,y]=points[n-1],from=Math.atan2(left[n-1][1]-y,left[n-1][0]-x)
    left.forEach((p,i)=>i?path.lineTo(...p):path.moveTo(...p))
    path.arc(x,y,width(1)/2,from,from-Math.PI,true)
    right.reverse().forEach(p=>path.lineTo(...p))
    path.closePath()
    return path
  }
  const curve=(a,c,b,n=12)=>Array.from({length:n+1},(_,i)=>{
    const t=i/n,q=1-t
    return [q*q*a[0]+2*q*t*c[0]+t*t*b[0],q*q*a[1]+2*q*t*c[1]+t*t*b[1]]
  })
  function hand(s,T,w,h,H,lit){
    const out=s?1:-1,line=(a,b,c)=>{cx.beginPath();cx.moveTo(...a);c?cx.quadraticCurveTo(...b,...c):cx.lineTo(...b);cx.stroke()}
    const disc=([x,y],r,fill)=>{cx.beginPath();cx.arc(x,y,r,0,7);if(fill){cx.fillStyle=fill;cx.fill()}}
    // The palm looks from the wrist to the middle of the fingers. P(forward, towards the little finger).
    let ax=(T[1][0]+T[4][0])/2-w[0],ay=(T[1][1]+T[4][1])/2-w[1]
    const d=Math.hypot(ax,ay)||1;ax/=d;ay/=d
    const px=-ay*out,py=ax*out,P=(f,x)=>[w[0]+ax*f*h+px*x*h,w[1]+ay*f*h+py*x*h]
    const knuckles=[P(.84,-.335),P(.92,-.11),P(.89,.115),P(.78,.325)],widths=[.262,.27,.26,.225]
    const fingers=[4,3,2,1].map(i=>{
      const a=knuckles[i-1],b=T[i],bend=[lerp(a[0],b[0],.52)+px*(i-2.4)*.05*h,lerp(a[1],b[1],.52)-h*.13],points=curve(a,bend,b)
      return {width:widths[i-1]*h,points,path:body(points,t=>h*widths[i-1]*(lerp(1,.8,t)+.035*Math.sin(t*9.5)))}
    })
    const thumb={points:curve(P(.32,-.34),P(.62,-.62),T[0])}
    thumb.path=body(thumb.points,t=>h*lerp(.33,.2,t))
    const palm=new Path2D()
    palm.moveTo(...P(.02,-.29));palm.quadraticCurveTo(...P(.45,-.45),...P(.9,-.46));palm.quadraticCurveTo(...P(1.02,-.08),...P(.86,.44));palm.quadraticCurveTo(...P(.4,.42),...P(.02,.29));palm.closePath()
    const elbow=[w[0]+out*h*.95,Math.max(H+h*.6,w[1]+h*1.9)]
    const arm=body(curve(P(.1,0),[lerp(w[0],elbow[0],.35),lerp(w[1],elbow[1],.5)],elbow),t=>h*lerp(.68,1.35,t))
    const all=[arm,thumb.path,palm,...fingers.map(f=>f.path)]
    cx.lineJoin=cx.lineCap='round'
    cx.strokeStyle='#8fdcc1';cx.lineWidth=h*.062;all.forEach(p=>cx.stroke(p))
    cx.strokeStyle=ink;cx.lineWidth=h*.042;all.forEach(p=>cx.stroke(p))
    const top=Math.min(...T.map(t=>t[1])),cloth=cx.createLinearGradient(0,top,0,top+h*2.6),thin=h*.021
    cloth.addColorStop(0,lit?'#7fa59f':'#5b7178');cloth.addColorStop(.3,'#4a5e65');cloth.addColorStop(1,'#2c3c42')
    const put=p=>{cx.fillStyle=cloth;cx.fill(p);cx.strokeStyle=ink;cx.lineWidth=thin*1.15;cx.stroke(p)}
    put(arm);put(thumb.path);put(palm)
    // The strap on the sleeve with six studs.
    const Q=(f,x)=>P(-f,x+f*.02)
    cx.save();cx.clip(arm);cx.strokeStyle=ink;cx.lineWidth=thin*1.3
    line(Q(.02,-.42),Q(.1,0),Q(.02,.42));line(Q(.14,-.46),Q(.24,0),Q(.14,.46))
    cx.fillStyle='#33444b';cx.beginPath();[Q(.3,-.17),Q(.3,.17),Q(1.02,.2),Q(1.02,-.2)].forEach((p,i)=>i?cx.lineTo(...p):cx.moveTo(...p));cx.closePath();cx.fill();cx.stroke()
    for(const f of [.42,.64,.86])for(const x of [-.085,.085]){disc(Q(f,x),h*.034,'#d9e6e6');cx.stroke()}
    line(Q(.4,-.5),Q(.7,-.36),Q(1.4,-.42));line(Q(.4,.5),Q(.8,.36),Q(1.4,.44));cx.restore()
    // Three seams meet at the ring.
    const ring=P(.42,.02)
    cx.strokeStyle=ink;cx.lineWidth=thin*1.4
    line(ring,P(.62,-.18),knuckles[0]);line(ring,P(.62,.16),knuckles[3]);line(ring,P(.2,0),P(0,.02))
    cx.lineWidth=thin;for(const x of [-.03,.05])line(P(.66,x),P(.84,x*1.6))
    for(const {path,points,width} of fingers){
      put(path)
      const fold=(at,k)=>{
        const i=Math.round(at*(points.length-1)),a=points[i-1],b=points[i+1],q=points[i],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1
        const dx=(b[0]-a[0])/l,dy=(b[1]-a[1])/l
        cx.lineWidth=thin;line([q[0]-dy*width*k,q[1]+dx*width*k],[q[0]+dx*width*.22,q[1]+dy*width*.22],[q[0]+dy*width*k,q[1]-dx*width*k])
      }
      cx.strokeStyle=ink;fold(.45,.36);fold(.74,.3)
      cx.strokeStyle='#a9c9c2';cx.lineWidth=thin*.9;cx.globalAlpha=lit?.7:.3
      line([points[2][0]-out*width*.2,points[2][1]],[points[5][0]-out*width*.2,points[5][1]]);cx.globalAlpha=1
    }
    cx.strokeStyle=ink;cx.lineWidth=thin*1.2;for(const [x,y] of knuckles){disc([x,y+h*.03],h*.038,'#b9a7a2');cx.stroke()}
    disc(ring,h*.082);cx.strokeStyle=ink;cx.lineWidth=h*.07;cx.stroke();cx.strokeStyle='#b9a7a2';cx.lineWidth=h*.032;cx.stroke()
    for(const {points} of [thumb,...fingers]){
      const [x,y]=points[points.length-1]
      cx.save();cx.shadowColor='#7fe8bd';cx.shadowBlur=h*.16*dense;disc([x,y+h*.012],h*.048,'#dffcf0');cx.restore()
      cx.strokeStyle=ink;cx.lineWidth=thin*.8;cx.stroke()
    }
  }
  function draw(now,dt,still,lit){
    const W=innerWidth,H=innerHeight,to=goals(W,H),h=to.size
    // A hidden or collapsed laptop has no keys to reach for.
    if(!(h>0))return
    const q=settled&&!still?1-Math.exp(-dt*(mode==='keys'?13:16)):1
    settled=true
    tips.forEach((t,i)=>{press[i]=Math.max(0,press[i]-dt*9);t[0]=lerp(t[0],to.tips[i][0],q);t[1]=lerp(t[1],to.tips[i][1],q)})
    wrists.forEach((w,s)=>{w[0]=lerp(w[0],to.wrists[s][0],q*.85);w[1]=lerp(w[1],to.wrists[s][1],q*.85)})
    cx.setTransform(dense,0,0,dense,0,0);cx.clearRect(0,0,W,H)
    if(mode==='away'&&tips[2][1]>H+h)return
    const sway=still?0:Math.sin(now/900)*h*.008
    for(const s of [0,1])hand(s,[0,1,2,3,4].map(i=>{
      const k=s*5+i
      return [tips[k][0],tips[k][1]-(mode==='keys'?h*(.05+Math.sin(press[k]*Math.PI)*.13):0)+sway]
    }),[wrists[s][0],wrists[s][1]+sway],h,H,lit)
  }
  return {
    draw,
    go:next=>{mode=next},
    reset(){mode='away';settled=false},
    tap:i=>{press[i]=1},
    size(){dense=Math.min(2,devicePixelRatio);canvas.width=innerWidth*dense;canvas.height=innerHeight*dense}
  }
}
