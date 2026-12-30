import {say} from './persona.mjs'
import {esc,wait,clock,plural,terminal,browser,deadPage,stage,next} from './tools.mjs'
// ---------- 3. Я пишу код ----------
export function third(root){
  const langs={node:['Node.js','node app.js','/usr/bin/node app.js','sudo pkill -9 -f app.js'],python:['Python','python3 app.py','/usr/bin/python3 app.py','sudo pkill -9 -f app.py'],go:['Go','./app','/home/dev/app','sudo pkill -9 app']}
  const s=stage(root,{});let lang='node',step=0,up=false,manual=false,unit=false,pid=4120,kills=[],total=0,dead=false,t0,cmds=0,down=0
  const paint=()=>s.view(browser('app.dev:3000',up?`<div class="app"><h3>Твоё приложение</h3><p>${langs[lang][0]}, процесс <b>${pid}</b></p><p class="sm">Запущено ${unit?'службой systemd':'руками из терминала'}</p></div>`:deadPage('Нет соединения','На порту 3000 никто не слушает.'),up)+(total?`<p class="loss calm">Убито: <b>${total}</b>, посетители ждали ${total*1} с</p>`:''))
  const texts=[
    ()=>`<h2>У тебя работает, а утром лежит</h2><p>Приложение на сервере, запусти его как привык:</p><p><code>${langs[lang][1]}</code></p><div class="seg" role="group" aria-label="Язык">${Object.entries(langs).map(([k,v])=>`<button data-l="${k}" aria-pressed="${k===lang}">${v[0]}</button>`).join('')}</div>`,
    ()=>`<h2>Открылось. Теперь закрой ноутбук</h2><p>Рабочий день кончился, соединение с сервером рвётся.</p><button class="go" data-lid>Закрыть ноутбук</button>`,
    ()=>`<h2>Процесс умер вместе с терминалом</h2><p>Он был его потомком. Отдай приложение системе, пусть живёт под присмотром. Файл службы уже написан, не хватает одного слова: что делать, если приложение упало?</p><pre>[Service]\nExecStart=${langs[lang][2]}\nRestart=<span class="blank-w">?</span>\nRestartSec=1\n\n[Install]\nWantedBy=multi-user.target</pre><div class="seg" role="group" aria-label="Значение Restart"><button data-r="no">no</button><button data-r="on-success">on-success</button><button data-r="always">always</button></div><div class="hint" hidden></div>`,
    ()=>`<h2>Включи службу</h2><p>Одной командой: запустить сейчас и поднимать после каждой перезагрузки.</p><p><code>sudo systemctl enable --now app</code></p>`,
    ()=>`<h2>А теперь убей его</h2><p>Без сигнала «пожалуйста», сразу девятым. Номер процесса виден на странице.</p><p><code>sudo kill -9 ${pid}</code></p>`,
    ()=>`<h2>Новый номер, прошла секунда</h2><p>Тебя никто не будил. Убей его ещё раза четыре подряд, быстро. Номер каждый раз новый, поэтому бей по имени, а стрелка вверх вернёт прошлую команду:</p><p><code>${langs[lang][3]}</code></p>${total>2?'<button class="quiet" data-loop>Пусть убьёт пять раз сам</button>':''}`,
    ()=>`<h2>Пять падений за десять секунд, и он сдался</h2><p>Так systemd защищает сервер: раз приложение падает без остановки, поднимать его бессмысленно, пора смотреть журнал. Этот предел стоит по умолчанию, и о нём обычно узнают ночью.</p><p>Сбрось счётчик и подними службу:</p><p><code>sudo systemctl reset-failed app</code><br><code>sudo systemctl start app</code></p>`]
  const ghosts=()=>[langs[lang][1],'','','sudo systemctl enable --now app','sudo kill -9 '+pid,langs[lang][3],'sudo systemctl reset-failed app']
  const show=()=>{s.talk(texts[step]());term.ghost(ghosts()[step]);}
  const start=print=>{pid+=1+Math.floor(Math.random()*37);up=true;paint();s.viewEl.firstChild.classList.add('flash')}
  s.sayEl.onclick=async e=>{const b=e.target.closest('button');if(!b)return
    if(b.dataset.l){lang=b.dataset.l;show();term.focus()}
    if('lid'in b.dataset){up=false;manual=false;paint();term.print('Connection to server closed.','bad');say(s.pz,'miss','нет');step=2;show()}
    if('loop'in b.dataset){b.disabled=true;kills=[];while(!dead&&root.isConnected){term.print('<span class="ps">dev@server:~$</span> '+esc(langs[lang][3]),'cmd');await boom(term.print);await wait(250)}}
    if(b.dataset.r){const h=s.sayEl.querySelector('.hint'),v=b.dataset.r;s.sayEl.querySelector('.blank-w').textContent=v;h.hidden=false
      if(v==='always'){say(s.pz,'ok','always');h.textContent='Упало по любой причине, значит, поднять.';await wait(900);step=3;show();term.print('Файл /etc/systemd/system/app.service сохранён.');term.focus()}
      else{say(s.pz,'miss',v==='no'?'no':'нет');h.textContent=v==='no'?'Упало и лежит до утра. Так же, как сейчас.':'Поднимет, только если приложение завершилось само и без ошибки. Падение сюда не входит.'}}}
  const boom=async(print)=>{const now=Date.now();total++;kills=kills.filter(t=>now-t<10000);kills.push(now);up=false;paint();say(s.pz,'miss','kill -9')
    if(!unit){print('Процесс убит, поднять его некому.','bad');return}
    if(kills.length>=5){dead=true;print('app.service: Start request repeated too quickly.\napp.service: Failed with result \'signal\'.','bad');say(s.pz,'miss','сдался');step=6;show();return}
    print('app.service: Main process exited, status=9/KILL','bad');await wait(1000);if(dead)return;start();print(`app.service: Scheduled restart job. Новый процесс ${pid}`);say(s.pz,'ok','жив');if(step===4)step=5;if(step===4||step===5){show();term.ghost(langs[lang][3])}}
  const term=terminal(s.t,{host:'dev@server',who:()=>s.pz,run:async(c,print)=>{cmds++;t0??=Date.now();const sudo=/^sudo /.test(c),x=c.replace(/^sudo\s+/,'').replace(/\s+/g,' '),bad=(t,b)=>{print(t,'bad');say(s.pz,'miss',b||'нет')}
    if(x==='clear')return term.clear()
    const l=Object.entries(langs).find(([k,v])=>v[1]===x||x==='python app.py'&&k==='python')
    if(l){if(up)return bad('EADDRINUSE: порт 3000 уже занят.','занято');lang=l[0];start();print('Слушаю порт 3000');say(s.pz,'ok',':3000');if(step===0){step=1;show()}return}
    if(/^ls/.test(x)){print({node:'app.js  package.json',python:'app.py  requirements.txt',go:'app  main.go'}[lang]);return say(s.pz,'wait')}
    if(/^(ps|pgrep)/.test(x)){print(up?`${pid} ${langs[lang][1]}`:'Процесса нет.');return say(s.pz,'wait',up?String(pid):'')}
    if(/^curl/.test(x)){print(up?'HTTP/1.1 200 OK':'curl: (7) Connection refused',up?'':'bad');return say(s.pz,'wait',up?'200':'')}
    if(/^journalctl/.test(x)){print(total?`app.service: падений ${total}, последнее: status=9/KILL`:'Журнал пуст.');return say(s.pz,'wait')}
    const k=x.match(/^kill(?: -(?:9|KILL|SIGKILL))? (\d+)$/),pk=/^(pkill|killall)( -(9|KILL))? (-f )?(app|node|python3?)(\.js|\.py)?$/.test(x)||/^systemctl kill/.test(x)
    if(k||pk){if(!up)return bad(dead?'Убивать некого, служба остановлена.':'Нет такого процесса.');if(!sudo&&unit)return bad('Доступ запрещён. Добавь впереди <b>sudo</b>.','sudo?');if(k&&+k[1]!==pid)return bad(`Процесса ${k[1]} нет. Сейчас работает ${pid}.`,String(pid));return boom(print)}
    const m=x.match(/^systemctl (enable --now|--now enable|enable|start|restart|stop|status|reset-failed|daemon-reload|is-active)(?: app(?:\.service)?)?$/)
    if(m){const v=m[1];if(step<3)return bad('Службы app ещё нет. Сначала шаг слева.');if(v==='status'||v==='is-active'){print(`● app.service\n   Active: ${up?'active (running), PID '+pid:dead?'failed (Result: start-limit-hit)':'inactive (dead)'}`,up?'':'bad');return say(s.pz,'wait',up?'жив':'')}
      if(!sudo)return bad('Доступ запрещён. Службами управляет администратор: добавь впереди <b>sudo</b>.','sudo?')
      if(v==='daemon-reload')return say(s.pz,'ok','ok')
      if(v==='reset-failed'){if(dead){dead=false;kills=[]}term.ghost('sudo systemctl start app');return say(s.pz,'ok','счёт 0')}
      if(v==='stop'){up=false;paint();print('Остановлена по твоей просьбе. Restart в этом случае не срабатывает.');return say(s.pz,'wait')}
      if(v==='enable'){print('Будет подниматься после перезагрузки. Сейчас не запущена: добавь --now.');return say(s.pz,'wait','--now?')}
      if(dead)return bad('Start request repeated too quickly. Сначала сбрось счётчик: <b>sudo systemctl reset-failed app</b>','счётчик')
      await wait(400);unit=true;if(!up||v==='restart')start();print(v.includes('enable')?'Created symlink multi-user.target.wants/app.service':'');say(s.pz,'ok','служба')
      if(step===3){step=4;show()}else if(step===6){s.talk('<h2>Снова в строю</h2><p>Номер процесса новый, адрес прежний. Посетители ничего не заметили.</p>');fin()}return}
    if(x==='reboot'){if(!unit){up=false;paint();return bad('Сервер вернулся, приложение нет.')}up=false;paint();await wait(1400);start();print('Сервер вернулся, приложение поднялось раньше тебя.');return say(s.pz,'ok','жив')}
    bad(`${esc(x.split(' ')[0])}: такой команды здесь нет.${ghosts()[step]?` Сейчас нужно <b>${esc(ghosts()[step])}</b>`:''}`,'не то')}})
  const fin=()=>setTimeout(()=>s.end(`<div class="rep"><h2>Приложение живёт без тебя</h2><p>Закрытый ноутбук, падение и перезагрузка ему больше не страшны, а бесконечные падения система остановит сама. Так же живут базы, сайты и почти всё, что должно работать круглые сутки.</p><dl><div><dt>${total} ${plural(total,'раз','раза','раз')}</dt><dd>процесс убит без предупреждения</dd></div><div><dt>${clock(Date.now()-t0)}</dt><dd>от «работает у меня» до службы</dd></div></dl></div>
    <div><h3>Файл можно забрать себе</h3><pre>[Unit]\nDescription=Моё приложение\nAfter=network.target\n\n[Service]\nUser=app\nWorkingDirectory=/srv/app\nExecStart=${langs[lang][2].replace('/home/dev/','/srv/app/')}\nRestart=always\nRestartSec=1\n\n[Install]\nWantedBy=multi-user.target</pre>
    ${next(['Дальше тому же приложению нужны секреты, адрес и Nginx','Три урока на примере твоего приложения, около часа. Бесплатно, регистрация не нужна.','Открыть «Своё приложение»','#/dev'])}</div>`),900)
  paint();show();term.focus()
}
