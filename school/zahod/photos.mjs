import {say} from './persona.mjs'
import {esc,wait,plural,terminal,stage,lessons} from './tools.mjs'
// ---------- 0. Рутина: 312 снимков ----------
export function photos(root){
  const s=stage(root,{}),N=[17,14,22,24,31,33,41,38,29,24,18,21],hue=[[206,30],[212,24],[150,28],[122,34],[96,42],[52,70],[188,60],[42,76],[28,66],[18,60],[340,16],[222,34]]
  let step=0,made=new Set,cmds=0,moved=0,t0=Date.now(),night=false
  let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647
  const all=N.flatMap((n,m)=>Array.from({length:n},()=>({m,in:false,c:`hsl(${hue[m][0]+rnd()*24-12} ${hue[m][1]}% ${46+rnd()*26}%)`})));for(let i=all.length-1;i;i--){const j=Math.floor(rnd()*(i+1));[all[i],all[j]]=[all[j],all[i]]}
  s.view(`<div class="pile"><p class="cap"><b></b><span></span></p><div class="bed"></div></div>`)
  const bed=s.viewEl.querySelector('.bed'),cap=s.viewEl.querySelector('.cap b'),cap2=s.viewEl.querySelector('.cap span')
  const mm=m=>String(m+1).padStart(2,'0'),els=all.map(p=>{const i=document.createElement('i');i.style.background=p.c;return i})
  const slots=N.map((_,m)=>{const d=document.createElement('div');d.className='slot';d.style.setProperty('--m',m);d.innerHTML=`<b>${mm(m)}</b><small></small>`;return d});bed.append(...slots,...els)
  let calmNow=true
  const lay=(delay=()=>0)=>{const W=bed.clientWidth,col=W/12,t=Math.min(15,Math.floor(col/4.5)),per=Math.floor(W/(t+3)),cnt=Array(12).fill(0),H=bed.clientHeight;let k=0
    all.forEach((p,i)=>{let x,y;if(p.in){const n=cnt[p.m]++;x=p.m*col+(col-4*(t+1))/2+n%4*(t+1);y=H-30-(Math.floor(n/4)+1)*(t+1)}else{x=(k%per)*(t+3);y=Math.floor(k/per)*(t+3);k++}
      const e=els[i];e.style.width=e.style.height=t+'px';e.style.transition=calmNow?'none':'';e.style.transitionDelay=calmNow?'0ms':delay(p,i)+'ms';e.style.transform=`translate(${x}px,${y}px)`})
    slots.forEach((d,m)=>{d.classList.toggle('on',made.has(m));d.querySelector('small').textContent=cnt[m]||''});const left=all.length-all.filter(p=>p.in).length;cap.textContent=left?`${left} ${plural(left,'снимок','снимка','снимков')} вперемешку`:'Всё по месяцам';cap2.textContent=night?'03:00, ты спишь':'Папка «Фото», 2026 год'}
  const fly=(f,per)=>{calmNow=false;let n=0;all.forEach(p=>{if(!p.in&&f(p)){p.in=true;made.add(p.m);p.o=n++}});lay(p=>(p.o??0)*per);all.forEach(p=>{p.keep=p.o;delete p.o});moved+=n;return n}
  requestAnimationFrame(()=>lay());new ResizeObserver(()=>{if(root.isConnected){calmNow=true;lay()}}).observe(bed)
  const T=[
    [`<h2>312 снимков в одной куче</h2><p>Руками их раскладывать минут двадцать пять, если быстро. Попробуем иначе: попросим компьютер. Посмотри, как называются файлы. Набери <code>ls</code> и нажми Enter.</p>`,'ls'],
    [`<h2>Дата уже есть в имени</h2><p><code>IMG_<b>202607</b>14</code> — это 14 июля 2026 года. Заведи папку для июля:</p><p><code>mkdir 07</code></p>`,'mkdir 07'],
    [`<h2>Теперь одна звёздочка</h2><p>Она значит «а дальше что угодно». Эта строка возьмёт все снимки июля сразу:</p><p><code>mv IMG_202607* 07</code></p>`,'mv IMG_202607* 07'],
    [`<h2>41 снимок, одна строка</h2><p>Осталось одиннадцать месяцев. Повторять одно и то же скучно, а скуку отдают скрипту. Это файл с командами. Он лежит рядом, прочитай его, прежде чем запускать:</p><p><code>cat razbor.sh</code></p>`,'cat razbor.sh'],
    [`<h2>Он читает имя и находит месяц</h2><p>Такой скрипт напишет и нейросеть. Но запускать его или нет, решаешь ты, поэтому и стоило прочитать. Здесь ничего не удаляется. Запускай:</p><p><code>bash razbor.sh</code></p>`,'bash razbor.sh'],
    [`<h2>Завтра появятся новые</h2><p>Пусть компьютер разбирает их без тебя. Выбери, когда:</p><div class="seg" role="group" aria-label="Когда запускать"><button data-c="0 3 * * *">каждую ночь в три</button><button data-c="0 3 * * 0">по воскресеньям</button><button data-c="0 * * * *">каждый час</button></div>`,'']]
  const show=()=>{s.talk(T[step][0]);term.ghost(T[step][1])}
  const good=async ms=>{say(s.pz,'ok','да');step++;await wait(ms);show()}
  const SH='for f in IMG_*.jpg; do\n  m=${f:8:2}        # месяц: 9-й и 10-й знак имени\n  mkdir -p "$m"     # папка, если её ещё нет\n  mv "$f" "$m/"     # снимок в папку\ndone'
  const term=terminal(s.t,{host:'you@home',who:()=>s.pz,run:async(c,print)=>{cmds++;const x=c.replace(/\s+/g,' '),bad=(t,b)=>{print(t,'bad');say(s.pz,'miss',b||'не то')},left=all.filter(p=>!p.in).length
    if(x==='clear')return term.clear()
    if(/^ls\b/.test(x)){print((left?'IMG_20260714_1822.jpg  IMG_20260102_0911.jpg  IMG_20261031_2204.jpg\nIMG_20260508_1340.jpg  IMG_20260719_0755.jpg  IMG_20260223_1616.jpg\n… и ещё '+(left-6)+'\n':'')+[...made].sort((a,b)=>a-b).map(m=>mm(m)+'/').concat('razbor.sh').join('  '));return step===0?good(500):say(s.pz,'wait')}
    let m=x.match(/^mkdir (-p )?(\d\d)\/?$/);if(m){const k=+m[2]-1;if(k<0||k>11)return bad('Месяцев двенадцать: от 01 до 12.');if(made.has(k)&&!m[1])return bad(`mkdir: папка ${m[2]} уже есть`);made.add(k);calmNow=true;lay();if(step===1&&k===6)return good(450);return say(s.pz,'wait',m[2])}
    m=x.match(/^mv IMG_2026(\d\d)\*(?:\.jpg)? (\d\d)\/?$/);if(m){const k=+m[1]-1;if(!made.has(+m[2]-1))return bad(`Папки ${m[2]} ещё нет. Сначала <b>mkdir ${m[2]}</b>`,'mkdir?');if(m[1]!==m[2])return bad(`Так снимки за ${m[1]} уедут в папку ${m[2]}. Компьютер бы послушался. Проверь числа.`,'точно?')
      if(!all.some(p=>p.m===k&&!p.in))return bad('Таких снимков в куче нет.');const n=fly(p=>p.m===k,12);print(`Перенесено: ${n}`);if(step===2)return good(1500);return say(s.pz,'ok',String(n))}
    if(/^mv\b/.test(x))return bad('Нужны две вещи: что взять и куда положить. Например <b>mv IMG_202607* 07</b>','куда?')
    if(/^cat (\.\/)?razbor\.sh$/.test(x)){print(esc(SH));return step===3?good(500):say(s.pz,'wait')}
    if(/^(bash |sh |\.\/)(\.\/)?razbor\.sh$/.test(x)){if(step<3)return bad('Это скрипт. Дойдём до него через минуту.','рано');const n=fly(()=>true,5);print(`Перенесено: ${n}`);say(s.pz,'run',String(n));if(step<5){step=5;await wait(2300);say(s.pz,'ok',"готово");show();s.t.classList.add('dim')}return}
    if(/^rm\b/.test(x))return bad('Стой. Эта команда удаляет навсегда, корзины здесь нет.','стоп')
    const w=x.split(' ')[0];bad(`${esc(w)}: такой команды нет. ${/[а-яё]/i.test(w)?'Похоже, включена русская раскладка.':'Проверь буквы и пробелы.'}${T[step][1]?` Сейчас нужно <b>${esc(T[step][1])}</b>`:''}`)}})
  const when={'0 3 * * *':['каждую ночь в три','Ноль минут, три часа, любой день.'],'0 3 * * 0':['по воскресеньям в три ночи','Последний ноль — это воскресенье.'],'0 * * * *':['каждый час','Ноль минут каждого часа.']}
  s.sayEl.onclick=async e=>{const b=e.target.closest('button');if(!b)return
    if(b.dataset.c){const c=b.dataset.c;term.print(`<span class="ps">расписание</span>  ${c}  bash razbor.sh`,'cmd');say(s.pz,'ok',c);s.talk(`<h2>Записано: ${when[c][0]}</h2><p><code>${c}</code></p><p>${when[c][1]} Это расписание называется cron, ему пятьдесят лет, и по нему до сих пор работают серверы по всему миру.</p><button class="go" data-n>Лечь спать</button>`);s.sayEl.querySelector('.go').focus({preventScroll:true})}
    if('n'in b.dataset){b.disabled=true;root.classList.add('night');night=true;say(s.pz,'sleep');const add=Array.from({length:14},()=>{const m=11,p={m,in:false,c:`hsl(${212+rnd()*24} 34% ${46+rnd()*26}%)`};all.push(p);const i=document.createElement('i');i.style.background=p.c;els.push(i);bed.append(i);return p});calmNow=true;lay();term.print('Новых снимков: 14','cmd');await wait(1700);term.print('03:00  bash razbor.sh   перенесено 14','good');fly(()=>true,60);await wait(2200);root.classList.remove('night');night=false;calmNow=true;lay();fin()}}
  function fin(){say(s.pz,'ok','утро')
    s.end(`<div class="rep"><h2>Утро. Всё уже разложено</h2><p>Ты спишь, а четырнадцать новых снимков легли на место. Скажи компьютеру один раз, и дальше он сделает это без тебя.</p><dl><div><dt>${all.length}</dt><dd>снимков по папкам</dd></div><div><dt>${cmds} ${plural(cmds,'команда','команды','команд')}</dt><dd>и больше ни одной завтра</dd></div></dl>
      <h3>То же самое делают</h3><ol class="road plain"><li>с отчётом, который собирают каждую пятницу</li><li>с копией документов на случай, если диск умрёт</li><li>со счетами, письмами и таблицами</li><li>с сайтом: проверить каждую минуту и написать, если упал</li></ol></div>
      <div><h3>Скрипт настоящий, забирай</h3><pre>${esc(SH)}</pre><p class="sm">Подходит для имён с датой, так называют снимки многие телефоны на Android. Сначала попробуй на копии папки. <button class="quiet" data-copy="${esc(SH)}">Скопировать</button></p>
      <h3>Папку на своём компьютере видишь только ты. А сайт?</h3><p>Ещё три минуты, и у тебя будет свой. Его откроют с любого телефона.</p><p class="acts"><a class="go" href="#sait">Поднять свой сайт</a><a class="quiet" href="${lessons()}">Сразу к урокам</a></p></div>`)}
  show();term.focus()
}
