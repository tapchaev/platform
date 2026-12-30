// The way onto the server and back. The bar on his eyes opens to the whole window and
// closes again. The scene outside is the frame of the agent, so it only sends where the bar is.
const passageWords=['Linux','systemd','sshd','ssh','sudo -i','/etc/passwd','/var/log','/home/student','systemctl','journalctl -b','chmod 640','127.0.0.1','port 22','key accepted','drwxr-xr-x','#!/bin/bash','root:x:0:0','nginx -t','uptime','whoami','EXT4-fs','mounted filesystem','network.target','Started ssh.service','Started cron.service','multi-user.target','kernel','/dev/sda1','grep','ls -la','PID 1','login:']
function createPassage(){
  const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches
  const seen='cyborg.linux.inside.v1',nap=ms=>new Promise(done=>setTimeout(done,ms))
  let box,frame,run=0,raining=0,linked,measured,skip
  const wait=(ms,set)=>Promise.race([nap(ms),new Promise(done=>set(done))])
  function cover(){
    if(!box){
      box=document.createElement('div')
      box.className='vm-pass';box.tabIndex=-1
      box.innerHTML='<canvas aria-hidden="true"></canvas><div role="status"></div>'
      box.onclick=()=>skip?.()
      box.onkeydown=e=>{if(skip&&!['Tab','Shift','Meta','Control','Alt'].includes(e.key)){e.preventDefault();skip()}}
    }
    box.className='vm-pass';box.style.cssText='';box.lastChild.className='';box.lastChild.innerHTML=''
    document.body.append(box)
  }
  // Words of a waking Linux fly towards the student on the way in and away from him on the way out.
  function rain(way){
    const id=++raining,cv=box.firstChild,cx=cv.getContext('2d'),d=Math.min(2,devicePixelRatio)
    if(!way)return
    cv.width=innerWidth*d;cv.height=innerHeight*d
    const deep=2.7,drops=Array.from({length:innerWidth<700?70:150},(_,i)=>({a:Math.random()*6.283,r:.25+Math.random()*1.3,z:.15+Math.random()*2.5,w:passageWords[i%passageWords.length]}))
    let before=performance.now()
    const step=now=>{
      if(id!==raining||!box.isConnected)return
      const dt=Math.min(50,now-before)/1000;before=now
      cx.globalAlpha=1;cx.fillStyle='rgba(4,12,15,.6)';cx.fillRect(0,0,cv.width,cv.height);cx.textAlign='center'
      for(const p of drops){
        p.z-=dt*1.25*way
        if(p.z<.06){p.z=deep;p.a=Math.random()*6.283}else if(p.z>deep){p.z=.07;p.a=Math.random()*6.283}
        const k=1/p.z,x=cv.width/2+Math.cos(p.a)*p.r*k*cv.width*.32,y=cv.height/2+Math.sin(p.a)*p.r*k*cv.height*.36
        if(x<-300||x>cv.width+300||y<-60||y>cv.height+60)continue
        cx.globalAlpha=Math.min(1,(deep-p.z)*.7)*Math.min(1,p.z*4)
        cx.font='500 '+Math.min(64,11*k)*d+'px ui-monospace,Menlo,monospace'
        cx.fillStyle=k>3?'#e6fff5':k>1.2?'#86ecc4':'#3f8a72';cx.fillText(p.w,x,y)
      }
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  function zoom(bar,way,ms){
    // In a narrow window his eyes may be above the edge of the screen.
    const top=frame.getBoundingClientRect().y+bar.y
    if(top<0||top+bar.height>innerHeight)scrollBy({top:top-innerHeight/3,behavior:'instant'})
    const f=frame.getBoundingClientRect(),W=innerWidth,H=innerHeight,x=f.x+bar.x+bar.width/2,y=f.y+bar.y+bar.height/2
    const full=Math.max(2*Math.max(x,W-x)/bar.width,2*Math.max(y,H-y)/bar.height)*1.02
    frame.style.transformOrigin=(x-f.x)+'px '+(y-f.y)+'px'
    const set=q=>{
      const s=Math.exp(Math.log(full)*q),w=bar.width*s/2,h=bar.height*s/2
      frame.style.transform='scale('+s+')'
      box.style.clipPath=`inset(${Math.max(0,y-h)}px ${Math.max(0,W-x-w)}px ${Math.max(0,H-y-h)}px ${Math.max(0,x-w)}px round ${3*s>40?0:3*s}px)`
    }
    return new Promise(done=>{
      const id=run,start=performance.now()
      const step=now=>{
        if(id!==run)return done()
        const p=Math.min(1,(now-start)/ms),e=p<.5?4*p**3:1-(2-2*p)**3/2
        set(way>0?e:1-e)
        if(p<1)return requestAnimationFrame(step)
        frame.style.transform='';if(way>0)box.style.clipPath=''
        done()
      }
      set(way>0?0:1);requestAnimationFrame(step)
    })
  }
  const fits=bar=>bar&&['x','y','width','height'].every(k=>Number.isFinite(bar[k]))&&bar.width>1&&bar.height>1
  function drop(){
    run++;raining++;skip=null
    if(frame)frame.style.transform=''
    box?.remove()
  }
  async function enter(target,bar,arrive){
    let first=true
    try{first=!localStorage.getItem(seen);localStorage.setItem(seen,'1')}catch{}
    const still=calm()
    if(still&&!first||!fits(bar))return
    drop();const id=run
    frame=target;cover()
    const link=wait(7000,done=>linked=done)
    if(!still){rain(1);await zoom(bar,1,first?950:700)}
    if(id!==run)return
    if(first){
      const word=box.lastChild
      word.innerHTML='<h2>Ты на сервере</h2><p>Заходишь и выходишь, когда хочешь. Правила здесь пишешь ты.</p>'
      box.focus({preventScroll:true})
      requestAnimationFrame(()=>word.classList.add('on'))
      await wait(2300,done=>skip=done);skip=null
      if(id!==run)return
      word.className='off'
    }
    // The curtain opens on a living terminal, not on «Проверяю SSH…».
    await link
    if(id!==run)return
    box.classList.add('gone');arrive?.()
    await nap(420)
    if(id===run)drop()
  }
  async function leave(target,ask){
    if(calm()){ask();return}
    drop();const id=run
    frame=target;cover();box.classList.add('soon');rain(-1)
    await nap(180)
    if(id!==run)return
    let bar
    const known=wait(1500,done=>measured=v=>{bar=v;done()})
    ask();await known
    if(id!==run)return
    if(fits(bar))await zoom(bar,-1,850)
    if(id===run)drop()
  }
  return {enter,leave,drop,linked:()=>linked?.(),measured:bar=>measured?.(bar)}
}
