// The way onto the server and back, seen with his own eyes. The camera flies through the bar,
// his hands open the laptop, wake the machine and enter it with ssh. `exit` leads back outside.
// The scene only shows what Lab reports. It never sends a command: `lab` has four short answers.
const passageView='PASSAGE_VIEW'
const passageBoot=({os,ram}={},id)=>['[    0.000000] Booting Linux on physical CPU 0x0','[    0.000000] Linux version '+(os==='debian'?'6.1.0 (Debian 12)':'6.8.0-generic (Ubuntu 24.04 LTS)'),'[    0.214071] Memory: '+(ram||2)*1048576+'K available','[    0.391120] smp: Brought up 1 node','[    0.803344] NET: Registered PF_INET protocol family','[    1.120558] sd 0:0:0:0: [sda] Attached SCSI disk','[    1.377015] EXT4-fs (sda1): mounted filesystem','[    1.902881] systemd[1]: Detected virtualization oracle.','[    1.954210] systemd[1]: Hostname set to <'+id+'>.','[  OK  ] Mounted boot.mount - /boot.','[  OK  ] Started systemd-journald.service - Journal Service.','[  OK  ] Started cron.service - Regular background processing.','[  OK  ] Reached target network.target - Network.','[  OK  ] Started systemd-resolved.service - Name Resolution.','[  OK  ] Started rsyslog.service - System Logging Service.','[  OK  ] Started ssh.service - OpenBSD Secure Shell server.','[  OK  ] Reached target multi-user.target - Multi-User System.',id+' login:']
const passageWords=['ssh','sudo -i','/etc/passwd','/var/log','/home/student','systemctl','journalctl -b','chmod 640','127.0.0.1','port 22','key accepted','drwxr-xr-x','#!/bin/bash','root:x:0:0','nginx -t','uptime','whoami','grep','ls -la','PID 1']
function createPassage(lab){
  const seen='cyborg.linux.inside.v1',open=5,shut=-113
  const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches
  const nap=ms=>new Promise(done=>setTimeout(done,ms)),slow=ms=>nap(calm()?0:ms)
  const clean=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;')
  let box,part,hands,frame,run=0,raining=0,skip,linked,link,stage=0,names=[],turn=0,phase='',covered=false
  const lid={now:shut,from:shut,to:shut,ms:0,at:0}
  function build(){
    box=document.createElement('section')
    box.className='fp';box.tabIndex=-1;box.setAttribute('aria-label','Вход на сервер')
    box.innerHTML='<div class="fp-out"><div class="fp-shot"><div class="fp-world"><i></i><i></i></div><div class="fp-table"></div>'+
      '<div class="fp-cam"><div class="fp-lap"><div class="fp-base"><div class="fp-keys">'+[14,14,13,12,8].map(n=>'<div>'+'<b></b>'.repeat(n)+'</div>').join('')+'</div><div class="fp-pad"></div></div>'+
      '<div class="fp-lid"><div class="fp-back"><i></i></div><div class="fp-face"><div class="fp-screen" aria-hidden="true"></div></div></div></div></div><canvas class="fp-hands" aria-hidden="true"></canvas></div>'+
      '<div class="fp-visor"></div><p class="fp-hud"><b></b><span></span></p>'+
      '<div class="fp-fin"><h2>You’re out</h2><p></p><div><button type="button" class="fp-again">Войти снова</button><button type="button" class="fp-halt"></button></div></div><p class="fp-sub" role="status"></p></div>'+
      '<div class="fp-in"><canvas aria-hidden="true"></canvas><div class="fp-word"><h2>You’re in</h2><p>Your machine. Your rules. Leave any time.</p><p>Это твой сервер. Правила здесь пишешь ты, выйти можно в любой момент.</p></div></div>'+
      '<button type="button" class="fp-quit">К уроку</button>'
    part=Object.fromEntries(['out','shot','world','base','keys','lid','screen','hands','hud','fin','again','halt','sub','in','word','quit'].map(name=>[name,box.querySelector('.fp-'+name)]))
    for(const i of part.world.children)i.style.backgroundImage='url('+passageView+')'
    const pin=(parent,x,y)=>{const u=document.createElement('u');u.style.left=x+'%';u.style.top=(y||0)+'%';parent.append(u);return u}
    const keys=[[44,51],[38.5,34],[32,31],[25.5,32.5],[19,37],[56,51],[61.5,34],[68,31],[74.5,32.5],[81,37]].map(([x,y])=>pin(part.base,x,y))
    const edge=[41,38,33,28,23,59,62,67,72,77].map(x=>pin(part.lid,x))
    const at=u=>{const r=u.getBoundingClientRect();return [r.x,r.y]}
    hands=createHands(part.hands,()=>({keys:keys.map(at),lid:edge.map(at)}))
    part.again.onclick=()=>again()
    part.halt.onclick=()=>{close();lab.halt()}
    part.quit.onclick=()=>close()
    part.in.onclick=()=>skip?.()
    box.onkeydown=e=>{
      if(['Tab','Shift','Meta','Control','Alt'].includes(e.key))return
      if(skip){e.preventDefault();skip()}
      else if(e.key==='Escape'){e.preventDefault();close()}
    }
  }
  function size(){
    const W=innerWidth,H=innerHeight,width=Math.min(W*(W<860?.92:.6),H*.86,860)
    box.style.setProperty('--lw',width+'px')
    box.style.setProperty('--hy',Math.round(W<860?H*.58:Math.max(H*.53,width*.625+24))+'px')
    hands.size()
  }
  function cover(ids){
    if(!box)build()
    drop();names=ids?.length?ids:['linux-01']
    box.className='fp';box.style.cssText=''
    for(const layer of [part.out,part.in,part.shot])layer.style.cssText=''
    for(const name of ['out','in','word','fin'])part[name].className='fp-'+name
    part.screen.innerHTML='';part.sub.textContent='';phase='way';covered=false
    part.hud.firstChild.textContent=names.join(' + ')
    part.fin.querySelector('p').textContent=names.length>1?'Серверы остались работать и ждут. Дальше решаешь ты.':'Сервер остался работать и ждёт. Дальше решаешь ты.'
    part.halt.textContent=names.length>1?'Выключить серверы':'Выключить сервер'
    // With servers of other lessons on, Lab has no single button for all of them. It will say.
    part.halt.hidden=names.length>1;part.quit.hidden=true
    status('asleep','');hands.reset();Object.assign(lid,{now:shut,from:shut,to:shut,ms:0})
    document.body.append(box);size();addEventListener('resize',size)
    // Everything under the scene waits: neither Tab nor a screen reader may wander there.
    document.getElementById('root').inert=true
    document.documentElement.classList.add('fp-on')
    box.focus({preventScroll:true})
    paint()
    return run
  }
  function drop(){
    run++;raining++;skip=null;phase=''
    removeEventListener('resize',size)
    if(frame)frame.style.transform=''
    if(!box?.isConnected)return
    box.remove()
    document.getElementById('root').inert=false
    document.documentElement.classList.remove('fp-on')
  }
  // The scene melts, and what Lab shows now is underneath.
  async function fade(after){
    const id=run
    if(frame)frame.style.transform=''
    box.classList.add('fp-gone')
    document.getElementById('root').inert=false
    after?.()
    await slow(420)
    if(id===run)drop()
  }
  function close(){
    if(!phase)return
    // From the server's side of the screen there is only one way: to the terminal.
    if(covered){run++;arrive();return}
    run++;phase='';skip=null
    fade(()=>lab.home())
  }
  const status=(text,mood)=>{
    part.hud.lastChild.textContent=text
    box.classList.toggle('fp-lit',mood==='on'||mood==='live')
    box.classList.toggle('fp-live',mood==='live'||mood==='wait')
  }
  const asleep=()=>names.length>1?'Серверы спят внутри этого ноутбука. Будим их первой командой.':'Сервер спит внутри этого ноутбука. Будим его первой командой.'
  const say=text=>{if(part.sub.textContent!==text)part.sub.textContent=text}
  const log=markup=>{
    const row=document.createElement('div')
    row.innerHTML=markup;part.screen.append(row);part.screen.scrollTop=1e6
    return row
  }
  const lift=(to,ms)=>Object.assign(lid,{from:lid.now,to,ms:calm()?0:ms,at:performance.now()})
  function paint(){
    const id=run
    let before=performance.now()
    const step=now=>{
      if(id!==run||!box.isConnected)return
      const p=lid.ms?Math.min(1,(now-lid.at)/lid.ms):1
      lid.now=lid.from+(lid.to-lid.from)*ease(p)
      box.style.setProperty('--lid',lid.now+'deg')
      // While the camera flies the hands are a part of the picture.
      if(!part.shot.style.transform)hands.draw(now,Math.min(.05,(now-before)/1000),calm(),box.classList.contains('fp-lit'))
      before=now
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  const ease=p=>p<.5?4*p**3:1-(2-2*p)**3/2
  // Words of a waking Linux fly towards him on the way in and away on the way out.
  function rain(way){
    const id=++raining,cv=part.in.firstChild,cx=cv.getContext('2d'),dense=Math.min(2,devicePixelRatio)
    cv.width=innerWidth*dense;cv.height=innerHeight*dense
    if(!way||calm())return
    const words=passageBoot({},names[0]).map(x=>x.replace(/^\[.*?\] /,'')).concat(passageWords)
    const deep=2.7,drops=Array.from({length:innerWidth<700?70:150},(_,i)=>({a:Math.random()*6.283,r:.25+Math.random()*1.3,z:.15+Math.random()*2.5,w:words[i%words.length]}))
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
        cx.font='500 '+Math.min(64,11*k)*dense+'px ui-monospace,Menlo,monospace'
        cx.fillStyle=k>3?'#e6fff5':k>1.2?'#86ecc4':'#3f8a72';cx.fillText(p.w,x,y)
      }
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  // A small window of `scene` grows until its layer fills everything, or the other way round.
  function zoom(scene,hole,layer,way,ms){
    scene.style.transform='';layer.classList.add('on')
    const f=scene.getBoundingClientRect(),W=innerWidth,H=innerHeight,x=hole.x+hole.width/2,y=hole.y+hole.height/2
    const end=()=>{scene.style.transform='';layer.style.clipPath='';if(way<0)layer.classList.remove('on')}
    if(calm()||!(hole.width>1&&hole.height>1)){end();return Promise.resolve()}
    const full=Math.max(2*Math.max(x,W-x)/hole.width,2*Math.max(y,H-y)/hole.height)*1.02
    scene.style.transformOrigin=(x-f.x)+'px '+(y-f.y)+'px'
    const set=q=>{
      const s=Math.exp(Math.log(full)*q),w=hole.width*s/2,h=hole.height*s/2
      scene.style.transform='scale('+s+')'
      layer.style.clipPath=`inset(${Math.max(0,y-h)}px ${Math.max(0,W-x-w)}px ${Math.max(0,H-y-h)}px ${Math.max(0,x-w)}px round ${3*s>40?0:3*s}px)`
    }
    return new Promise(done=>{
      const id=run,start=performance.now()
      const step=now=>{
        if(id!==run)return done()
        const p=Math.min(1,(now-start)/ms),e=ease(p)
        set(way>0?e:1-e)
        if(p<1)return requestAnimationFrame(step)
        end();done()
      }
      set(way>0?0:1);requestAnimationFrame(step)
    })
  }
  // Through his bar. Lab says where it is inside its own frame.
  async function through(target,bar,ms){
    frame=target
    if(!target||!['x','y','width','height'].every(k=>Number.isFinite(bar?.[k])))return void part.out.classList.add('on')
    const top=target.getBoundingClientRect().y+bar.y
    if(top<0||top+bar.height>innerHeight)scrollBy({top:top-innerHeight/3,behavior:'instant'})
    const f=target.getBoundingClientRect()
    await zoom(target,{x:f.x+bar.x,y:f.y+bar.y,width:bar.width,height:bar.height},part.out,1,ms)
  }
  function tap(letter){
    const space=letter===' ',i=space?(turn++%2?0:5):[1,6,2,7,3,8,4,9][(letter.charCodeAt(0)*7+turn++)%8]
    const row=part.keys.children[space?4:1+turn%3],key=row.children[space?3:Math.floor(row.children.length*(i<5?.15+.07*(5-i):.5+.08*(i-5)))]
    hands.tap(i);key?.classList.add('hit');setTimeout(()=>key?.classList.remove('hit'),110)
  }
  async function type(command,ms){
    const id=run,row=log('')
    row.className='cur'
    for(let i=calm()?command.length:1;i<=command.length;i++){
      row.innerHTML='<i>$</i> <b>'+clean(command.slice(0,i))+'</b>'
      tap(command[i-1])
      await nap(ms*(.7+Math.random()*.6))
      if(id!==run)return
    }
    row.className=''
  }
  async function raise(ms){
    const id=run
    hands.go('lid');await slow(ms*.55)
    if(id!==run)return
    lift(open,ms);await slow(ms*.52)
    if(id!==run)return
    hands.go('keys');status(stage>1?'online':'waking up','on');await slow(ms*.5)
  }
  // The server sets the pace. The lines only fill the wait and never hold the door closed.
  async function wake(target,{bar,ids,on,os,ram}){
    if(phase)return
    const id=cover(ids)
    stage=0;linked=false
    await through(target,bar,1000)
    if(id!==run)return
    part.quit.hidden=false
    await raise(900)
    if(id!==run)return
    if(!on)for(const name of names){
      if(!part.sub.textContent)say(asleep())
      await type('VBoxManage startvm '+name,34)
      if(id!==run)return
      log('Waiting for VM "'+clean(name)+'" to power on...')
    }
    hands.go('rest')
    while(stage<1){await nap(120);if(id!==run)return}
    if(!on)for(const name of names)log('VM "'+clean(name)+'" has been successfully started.')
    const lines=passageBoot({os,ram},names[0])
    for(const [i,line] of lines.entries()){
      if(i===lines.length-1)while(stage<2){await nap(120);if(id!==run)return}
      log(clean(line).replace('[  OK  ]','[<i>  OK  </i>]'))
      if(i===1)say('Linux просыпается: находит память, диск и сеть.')
      if(i===10)say('Теперь запускает службы. Среди них ssh, это вход.')
      // Slower and slower: a long start still has lines left to show.
      for(let ms=230*1.2**i;ms>0&&stage<2;ms-=100){await nap(Math.min(100,ms));if(id!==run)return}
      if(stage>1){await nap(26);if(id!==run)return}
    }
    status('online','live');hands.go('keys');say('Входим. Твой ключ подходит к замку сервера.');await slow(320)
    if(id!==run)return
    await type('ssh student@'+names[0],46)
    if(id!==run)return
    log('key accepted');await slow(240)
    if(id===run)await dive()
  }
  async function again(target,bar){
    let id=run
    if(target){if(phase)return;id=cover(names);await through(target,bar,800);if(id!==run)return;part.quit.hidden=false}
    phase='way';stage=2;linked=false
    part.fin.className='fp-fin';box.classList.remove('fp-dawn');part.screen.innerHTML='';box.focus({preventScroll:true})
    await raise(440)
    if(id!==run)return
    status('online','live');await type('ssh student@'+names[0],20)
    if(id===run){await slow(80);if(id===run)await dive()}
  }
  // Into the screen. The curtain opens on a living terminal, not on «Проверяю SSH…».
  async function dive(){
    const id=run
    let first=false
    try{first=!localStorage.getItem(seen);localStorage.setItem(seen,'1')}catch{}
    say('');part.quit.hidden=true;rain(1)
    await zoom(part.shot,part.screen.getBoundingClientRect(),part.in,1,first?1000:720)
    if(id!==run)return
    covered=true
    const ready=linked?Promise.resolve():Promise.race([nap(7000),new Promise(done=>link=done)])
    lab.inside()
    if(first){
      part.word.className='fp-word on'
      await Promise.race([nap(2600),new Promise(done=>skip=done)]);skip=null
      if(id!==run)return
      part.word.className='fp-word off';await slow(200)
    }
    await ready
    if(id===run)arrive()
  }
  function arrive(){phase='';covered=false;fade(()=>lab.arrive())}
  // He typed exit. The machine keeps running, he is the one who left.
  async function leave(target,ids){
    if(phase)return
    const id=cover(ids)
    frame=target;stage=2
    part.in.classList.add('on','fp-soon');rain(-1)
    await slow(180)
    if(id!==run)return
    part.out.classList.add('on');status('online','live');lid.now=lid.from=lid.to=open;hands.go('keys')
    log('<i>$</i> <b>ssh student@'+clean(names[0])+'</b>');log('logout');log('Connection to '+clean(names[0])+' closed.');log('<i>$</i> ').className='cur'
    lab.outside()
    await slow(260)
    if(id!==run)return
    await zoom(part.shot,part.screen.getBoundingClientRect(),part.in,-1,900)
    if(id!==run)return
    part.quit.hidden=false;raining++;hands.go('lid');await slow(260)
    if(id!==run)return
    box.classList.add('fp-dawn');lift(shut,760);await slow(620)
    if(id!==run)return
    status('running, waiting for you','wait');hands.go('away');await slow(260)
    if(id!==run)return
    phase='out';part.fin.classList.add('on');part.again.focus({preventScroll:true})
  }
  return {
    leave,drop,
    wake,
    again:(target,msg)=>{names=msg.ids?.length?msg.ids:names;return again(target,msg.bar)},
    linked(){linked=true;link?.()},
    // Lab reports: 0 it is getting up, 1 Linux is starting, 2 SSH answers, -1 it did not work out.
    boot({stage:next,text}){
      if(next<0){if(phase&&!covered){run++;phase='';fade(()=>lab.home())}}
      else if(next>1){if(!phase)lab.inside()}
      else if(phase&&!next&&stage<1)say(!text||/^Запускаю/.test(text)?asleep():text)
      stage=Math.max(stage,next)
    },
    mayHalt(yes){if(box)part.halt.hidden=!yes},
    preload(){new Image().src=passageView}
  }
}
