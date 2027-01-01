// Состояние упражнений и их терминал. Введённые строки разбирают только модели ниже.
import {draw,say} from './persona.mjs'
export const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
export const plural=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>1&&n%10<5&&(n%100<12||n%100>14)?b:c
export const ok=(out='',note='')=>({out,note})
export const ownProcesses=()=>ok('  PID TTY          TIME CMD\n  890 pts/0    00:00:00 bash\n  908 pts/0    00:00:00 ps',
  'Обычный ps показывает свои процессы в этом терминале. Службу другого пользователя ищи в ps aux.')
export const miss=(note,out='')=>({out,note,bad:true})
export function connectionFailure(flags,reason=''){
  const quiet=flags.some(a=>a==='--silent'||/^-[^-]*s/.test(a))
  const show=flags.some(a=>a==='--show-error'||/^-[^-]*S/.test(a))
  const muted=quiet&&!show
  const out=muted?'':'curl: (7) Connection refused'
  const note=muted?'Соединение не установлено. Ключ -s скрыл ошибку. Повтори запрос с -sS, чтобы её увидеть.':reason
  return reason?miss(note,out):ok(out,note)
}
export function unknown(line,known){
  const cmd=line.replace(/^sudo\s+/,'').split(/\s+/)[0]
  if(/[а-яё]/i.test(cmd))return miss('Похоже, включена русская раскладка. Команды пишут латиницей.')
  return known.includes(cmd)?miss('Команда знакомая. Проверь параметры и имя в конце строки.'):
    miss('Тренажёр не знает эту команду. Проверь написание или попроси подсказку.',cmd+': command not found')
}

// Две ступени помощи, одна история ввода на текущее упражнение.
// Вывод отделён от совета Аслана. Переход определяет фактическое состояние задания.
export function practice(mission,saved={}){
  const book={rows:[],misses:0,help:0}
  if(Array.isArray(saved?.rows)){
    book.rows=saved.rows.filter(r=>r&&typeof r.cmd==='string').slice(-28)
    if(Number.isSafeInteger(saved.misses)&&saved.misses>=0)book.misses=saved.misses
    if([1,2].includes(saved.help))book.help=saved.help
  }
  let back=0,draft=''
  function hint(){book.help=Math.min(2,book.help+1)}
  function recall(delta,value){
    const history=book.rows.filter(r=>r.shell&&r.cmd)
    if(!back)draft=value
    back=Math.min(history.length,Math.max(0,back+delta))
    return back?history.at(-back).cmd:draft
  }
  function enter(value,automatic=false){
    const before=mission.task()
    if(!before||!!before.delay!==automatic)return
    const cmd=value.trim(),shell=!before.prompt&&!automatic
    const at=automatic?'':before.prompt||mission.prompt()+'$'
    back=0;draft=''
    if(shell&&cmd==='clear'){book.rows=[];return ok()}
    if(shell&&cmd==='help'){hint();return ok()}
    const result=automatic?mission.tick():cmd?mission.run(cmd):miss('Строка пустая. Введи ответ и нажми Enter.')
    const after=mission.task(),changed=before.key!==after?.key
    if(changed){
      book.misses=0;book.help=0
      if(after?.fresh)book.rows=[]
    }else if(result.bad){
      book.misses++
      if(book.misses>=2)book.help=Math.max(book.help,book.misses>=4?2:1)
    }
    const hide=changed&&after?.fresh
    book.rows.push({at:hide?'':at,cmd:hide?'':cmd,shell:shell&&!hide,...result})
    book.rows=book.rows.slice(-28)
    return result
  }
  return {book,enter,hint,recall}
}

export const frame=(place,status,body,bad=false)=>`<div class="win" data-is="${bad?'bad':'ok'}">
  <div class="bar"><span>${esc(place)}</span><b>${esc(status)}</b></div><div class="pg" tabindex="0">${body}</div></div>`
export const deadPage=(title,message)=>`<div class="dead"><strong>${esc(title)}</strong><p>${esc(message)}</p></div>`
const inline=t=>esc(t).split('`').map((part,i)=>i%2?'<code>'+part+'</code>':part).join('')
const option=(value,label,selected)=>`<button type="button" class="quiet" data-answer="${esc(value)}"${selected?` aria-pressed="${value===selected}"`:''}>${esc(label)}</button>`
export function guide(task,help){
  const shown=task.show||help===2
  return `<h2 id="goal">${esc(task.title)}</h2><p>${inline(task.text)}</p>`+
    (task.detail?`<p class="hint">${inline(task.detail)}</p>`:'')+
    (task.options?`<div class="choices">${task.options.map(([value,label])=>option(value,label,task.selected)).join('')}</div>`:'')+
    (help&&task.hint?`<p class="hint">${inline(task.hint)}</p>`:'')+
    (shown&&task.cmd?`<p class="sample"><code>${esc(task.cmd)}</code></p>`:'')+
    (help===2&&task.fix?`<p class="hint">${inline(task.fix)}</p>`:'')+
    (!task.delay&&help<2?`<button class="quiet" type="button" data-hint>${help?(task.show?'Как исправить':task.prompt?'Показать пример':'Показать команду'):'Подсказка'}</button>`:'')
}

// Каждое упражнение хранит только свой снимок. Ключи уроков и профиль не затрагиваются.
export function play(root,id,create,again=false){
  const key='cyborg.linux.zahod.v1.'+id
  let saved
  if(!again)try{saved=JSON.parse(localStorage.getItem(key))}catch{}
  let mission=create(undefined,again),history
  if(saved?.state){
    try{
      const data=saved.state
      const valid=Object.entries(mission.state).every(([k,v])=>v===null||(
        Array.isArray(v)?Array.isArray(data[k]):data[k]!=null&&typeof v===typeof data[k]))
      const step=data.step??0
      if(valid&&Number.isInteger(step)&&step>=0&&step<=mission.count){
        const restored=create(data)
        if(restored.task()||step===restored.count||data.done){mission=restored;history=saved.book}
      }
    }catch{/* Повреждён только снимок этого задания. */}
  }
  // В аварии сохраняем состояние учебного сервера и помощь, но не свободный ввод.
  const savedBook=b=>mission.persistRows===false?{misses:b?.misses,help:b?.help,rows:[]}:b
  const session=practice(mission,savedBook(history)),{book}=session
  root.innerHTML=`<div class="play" data-entry="${id}">
    <div class="guide"><div class="face" aria-hidden="true">${draw({crop:'head',mood:'wait'})}</div>
    <h1>${esc(mission.title)} · DAYMAYR</h1><div class="road" role="img"></div>
    <div class="say" aria-live="polite"></div><p class="storage" hidden>Не удалось сохранить шаг. При выходе новые изменения могут потеряться.</p></div>
    <div class="desk"><div class="view"></div><div class="t term" role="region" aria-label="Учебный терминал">
    <div class="out" tabindex="0" role="log" aria-label="Ответы терминала"></div>
    <form><label class="ps" for="${id}-command"></label><input id="${id}-command" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="240" enterkeyhint="go" aria-describedby="goal"></form>
    </div><p class="foot">Тренажёр в браузере</p></div>
    </div><section class="fin" tabindex="-1" hidden></section>`
  const $=q=>root.querySelector(q),form=$('form'),input=$('input'),out=$('.out'),terminal=$('.term'),face=$('.pz')
  let previous,currentSpeech
  function focus(changed=false){
    input.focus({preventScroll:true})
    if(!matchMedia('(max-width:900px)').matches)return
    const goal=$('#goal')
    if(changed)goal.scrollIntoView({block:'start',behavior:'instant'})
    if(!changed||input.getBoundingClientRect?.().bottom>globalThis.innerHeight)
      input.scrollIntoView({block:'nearest',behavior:'instant'})
  }
  const row=r=>`<div class="line">${r.at?`<span class="ps">${esc(r.at)} </span><b>${esc(r.cmd)}</b>`:''}${r.out?`<pre>${esc(r.out)}</pre>`:''}${r.note?`<p data-bad="${!!r.bad}">${esc(r.note)}</p>`:''}</div>`
  function render(result){
    const task=mission.task(),road=$('.road'),last=book.rows.at(-1)
    try{localStorage.setItem(key,JSON.stringify({book:savedBook(book),state:mission.state}))}catch{$('.storage').hidden=false}
    const n=task?.step??mission.count
    road.setAttribute('aria-label',task?`Шаг ${n+1} из ${mission.count}`:'Готово')
    road.innerHTML=Array.from({length:mission.count},(_,i)=>`<i data-is="${i<n?'done':i===n?'now':''}"></i>`).join('')
    const speech=task?guide(task,book.help):`<h2 id="goal">${esc(mission.done)}</h2>`
    const changed=currentSpeech!==speech
    if(changed){$('.say').innerHTML=speech;currentSpeech=speech}
    mission.paint($('.view'))
    if(result&&last&&last!==previous&&book.rows.length>1){
      out.insertAdjacentHTML('beforeend',row(last))
      while(out.childElementCount>book.rows.length)out.firstElementChild.remove()
    }else if(previous!==last)out.innerHTML=book.rows.map(row).join('')
    previous=last
    form.hidden=!task||!!task.delay
    $('.foot').textContent='Тренажёр в браузере'+(form.hidden?'':' · Enter отправляет строку'+(task.prompt?'':' · ↑ возвращает команду'))
    if(!form.hidden){
      form.querySelector('label').textContent=task.prompt||mission.prompt()+'$'
      input.placeholder=task.placeholder||(!book.rows.length?'Введи строку и нажми Enter':'')
      input.setAttribute('aria-label',task.prompt||'Команда для сервера')
    }
    terminal.classList.toggle('reading',!!last?.readFromTop)
    const start=last?.readFromTop&&out.lastElementChild?.querySelector('pre')
    out.scrollTop=start?start.offsetTop:out.scrollHeight
    if(!task){
      const f=$('.fin')
      f.innerHTML=mission.finish()
      if(!f.querySelector('[data-retry]'))f.querySelector('.acts').insertAdjacentHTML('beforeend','<button type="button" class="quiet" data-retry>Пройти ещё раз</button>')
      f.hidden=false;$('.play').classList.add('over')
      say(face,'ok','готово');f.focus({preventScroll:true});f.scrollIntoView({block:'start'})
      return
    }
    if(result)say(face,result.bad?'miss':'ok',result.bad?'проверь':'да')
    if(task.delay)setTimeout(()=>{if(input.isConnected)send('',true)},task.delay)
    else if(result||matchMedia('(hover:hover)').matches)focus(changed&&!!result)
  }
  function send(text,automatic=false){
    const result=session.enter(text,automatic)
    if(!result)return
    input.value=result.bad&&book.misses?text:''
    render(result)
    if(result.bad&&!form.hidden)input.select()
  }
  form.onsubmit=e=>{e.preventDefault();send(input.value)}
  input.onkeydown=e=>{
    if(e.isComposing)return
    if(e.key==='Escape'){e.preventDefault();if(mission.task()?.cancel)send('Отмена');else input.value=''}
    if(e.key!=='ArrowUp'&&e.key!=='ArrowDown'||mission.task()?.prompt)return
    e.preventDefault();input.value=session.recall(e.key==='ArrowUp'?1:-1,input.value)
    input.setSelectionRange(input.value.length,input.value.length)
  }
  terminal.onclick=()=>{if(!form.hidden&&!String(getSelection()))focus()}
  root.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.hasAttribute('data-hint')){session.hint();render();focus(true)}
    if(b.hasAttribute('data-answer'))send(b.dataset.answer)
    if(b.hasAttribute('data-retry')){play(root,id,create,true);root.scrollIntoView({block:'start'})}
  }
  render()
}

const tones=['#ffd9b8|#6b2413','#cfe9d8|#123f33','#f6d5dc|#5c1631','#d5e2f7|#17305f','#f3e6b3|#4c3a08']
export const tone=n=>tones[[...n].reduce((a,c)=>a+c.codePointAt(0),0)%tones.length].split('|')
export const sitePage=(s,foot)=>{const[a,b]=tone(s.n);return `<div class="site" style="--a:${a};--b:${b}"><h3>${esc(s.n)}</h3>${s.l.map(x=>`<p>${esc(x)}</p>`).join('')}${foot||''}</div>`}
export const pack=s=>{const b=new TextEncoder().encode(JSON.stringify([s.n,...s.l]));return btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
export const unpack=t=>{
  const a=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))))
  const clip=(s,n)=>[...String(s)].slice(0,n).join('')
  return {n:clip(a[0],28),l:a.slice(1,4).map(x=>clip(x,60))}
}

// Сначала знакомство, если имени ещё нет, потом первый урок.
export const lessons=()=>globalThis.studentDisplay?.values().name?'#/lesson/1':'#/register?next=/lesson/1'

// ---------- стол с фотографиями: каждый квадрат это файл ----------
export const month=m=>String(m+1).padStart(2,'0')
export const photoCounts=[17,14,22,24,31,33,41,38,29,24,18,21]
export function pile(bed,tile,caption){
  const N=photoCounts,hue=[[206,30],[212,24],[150,28],[122,34],[96,42],[52,70],[188,60],[42,76],[28,66],[18,60],[340,16],[222,34]]
  let seed=7,calm=true;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,made=new Set,els=[]
  const photo=(m,c)=>({m,in:false,c}),all=N.flatMap((n,m)=>Array.from({length:n},()=>photo(m,`hsl(${hue[m][0]+rnd()*24-12} ${hue[m][1]}% ${46+rnd()*26}%)`)))
  for(let i=all.length-1;i;i--){const j=Math.floor(rnd()*(i+1));[all[i],all[j]]=[all[j],all[i]]}
  const slots=N.map((_,m)=>{const d=document.createElement('div');d.className='slot';d.style.setProperty('--m',m);d.textContent=month(m);bed.append(d);return d})
  const lay=(delay=()=>0)=>{
    const W=bed.clientWidth,H=bed.clientHeight,col=W/12,cnt=Array(12).fill(0)
    if(!W||!H){caption(left(),all.length);return}
    // Оставляем между общей кучей и самой высокой стопкой просвет даже на низком экране.
    const columns=H<=145?5:4,rows=Math.ceil(Math.max(...N)/columns)
    let t=Math.max(1,Math.min(tile,Math.floor(col/columns)-1)),k=0
    const gap=H<=145?1:3
    const across=()=>Math.max(1,Math.floor(W/(t+gap)))
    while(t>1&&Math.ceil(all.length/across())*(t+gap)+rows*(t+1)+34>H)t--
    const per=across()
    all.forEach((p,i)=>{if(!els[i]){els[i]=document.createElement('i');els[i].style.background=p.c;bed.append(els[i])}
      let x,y;if(p.in){const n=cnt[p.m]++;x=p.m*col+(col-columns*(t+1))/2+n%columns*(t+1);y=H-30-(Math.floor(n/columns)+1)*(t+1)}else{x=(k%per)*(t+gap);y=Math.floor(k/per)*(t+gap);k++}
      const e=els[i].style;e.width=e.height=t+'px';e.transition=calm?'none':'';e.transitionDelay=calm?'0ms':delay(p)+'ms';e.transform=`translate(${x}px,${y}px)`})
    slots.forEach((d,m)=>d.classList.toggle('on',made.has(m)));caption(left(),all.length)}
  const left=()=>all.filter(p=>!p.in).length
  const still=()=>{calm=true;lay()}
  requestAnimationFrame(()=>lay())
  new ResizeObserver(()=>{if(bed.isConnected)still()}).observe(bed)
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
