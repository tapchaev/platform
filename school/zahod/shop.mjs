import {say} from './persona.mjs'
import {esc,wait,clock,plural,terminal,browser,deadPage,stage,next} from './tools.mjs'
// ---------- 2. Пару команд знаю ----------
export function second(root){
  const s=stage(root,{mood:'miss'});let dir='/home/you',cmds=0,lost=3,hint=0,done=false,log=31,held=0,db=false,shop=true,bak=true,trick=false;const t0=Date.now(),seen=new Set()
  const free=()=>40-(7.8+(bak?1.2:0)+log+held),full=()=>free()<.05
  const bad=()=>!db||!shop
  const paint=()=>{s.view(browser('daymayr.test',bad()?deadPage('Ошибка 500','Магазин не может оформить заказ.'):`<div class="shop"><h3>DAYMAYR Boutique</h3><p>Новая коллекция. Заказы принимаем.</p></div>`,!bad())+`<p class="loss" aria-hidden="true">Сорвалось заказов: <b>${lost}</b></p>`)}
  paint()
  const hints=['Начни с вопроса «что сломалось?». Сервер сам покажет службы, которые не поднялись: <code>systemctl --failed</code>','База не запустилась. Почему, написано в её журнале: <code>journalctl -u mysql</code>','Место кончилось. Посмотри, сколько его: <code>df -h</code>. Кто его занял: <code>du -sh /var/*</code>, потом <code>du -sh /var/log/*</code>','Журнал пишет магазин, и файл у него открыт. Опустоши файл, не удаляя: <code>sudo truncate -s 0 /var/log/shop/debug.log</code>. Потом подними базу: <code>sudo systemctl restart mysql</code>']
  const brief=()=>s.talk(`<h2>02:47. Магазин лежит, причину никто не знает</h2><p>Покупатели видят «Ошибка 500». Сервер перед тобой. Готовых шагов не будет: ищи как умеешь и подними сайт.</p>${hint?`<div class="hint">${hints[hint-1]}</div>`:''}${hint<hints.length?`<button class="quiet" data-hint>${hint?'Ещё подсказка':'Дай подсказку'}</button>`:''}`)
  brief();s.sayEl.onclick=e=>{if(e.target.closest('[data-hint]')){hint++;brief();term.focus()}}
  const tick=setInterval(()=>{if(!root.isConnected||done){clearInterval(tick);return}if(bad()){lost++;const b=root.querySelector('.loss b');if(b)b.textContent=lost}
    if(!bak&&log>1&&free()>0){log=Math.min(32.2,log+.05);if(full()&&db){db=false;paint();term.print('mysql.service: No space left on device. Место снова кончилось, магазин упал.','bad');say(s.pz,'miss','0 ГБ')}}},4000)
  const gb=n=>n<.05?'0':n<1?Math.round(n*1000)+'M':(+n.toFixed(1))+'G'
  const abs=p=>{if(!p||p==='~')return '/home/you';const a=(p[0]==='/'?p:dir+'/'+p).split('/'),o=[];for(const x of a){if(!x||x==='.')continue;if(x==='..')o.pop();else o.push(x)}return '/'+o.join('/')}
  const tree=()=>({'/':['etc','home','srv','var'],'/etc':['nginx','mysql'],'/etc/nginx':['nginx.conf'],'/etc/mysql':['my.cnf'],'/home':['you'],'/home/you':[],'/srv':['shop'],'/srv/shop':['app.js','config.env'],'/var':['backups','lib','log'],'/var/backups':bak?['shop-2026-12-29.sql.gz']:[],'/var/lib':['mysql'],'/var/lib/mysql':['shop'],'/var/log':['mysql','nginx','shop','syslog'],'/var/log/mysql':['error.log'],'/var/log/nginx':['access.log','error.log'],'/var/log/shop':log>=0&&!gone?['debug.log']:[]})
  let gone=false
  const LOG='/var/log/shop/debug.log'
  const size=p=>({'/':free()<0?40:40-free(),'/etc':.012,'/home':.001,'/home/you':.001,'/srv':.24,'/srv/shop':.24,'/srv/shop/app.js':.001,'/srv/shop/config.env':.001,'/var':7.1+(bak?1.2:0)+log,'/var/backups':bak?1.2:0,'/var/backups/shop-2026-12-29.sql.gz':1.2,'/var/lib':2.1,'/var/lib/mysql':2.1,'/var/log':.4+log,'/var/log/shop':log,'/var/log/nginx':.2,'/var/log/mysql':.01,'/var/log/syslog':.19,[LOG]:log})[p]??.004
  const files={'/srv/shop/config.env':'PORT=3000\nDB_HOST=127.0.0.1\nLOG_LEVEL=debug   # включить на час, потом вернуть info','/var/log/mysql/error.log':'02:31:07 [ERROR] InnoDB: Write to file ./shop/orders.ibd failed\n02:31:07 [ERROR] OS error: 28 No space left on device\n02:31:08 [Note] mysqld: Shutdown complete','/var/log/nginx/error.log':'02:31:09 [error] connect() to 127.0.0.1:3000: upstream sent 500\n02:31:12 [error] connect() to 127.0.0.1:3000: upstream sent 500','/var/log/syslog':'02:31:07 server systemd[1]: mysql.service: Failed with result \'exit-code\'.','/srv/shop/app.js':'// магазин DAYMAYR: корзина, заказы, оплата','/var/log/nginx/access.log':'"POST /order" 500\n"POST /order" 500\n"POST /order" 500'}
  const isDir=p=>p in tree(),exists=p=>isDir(p)||(tree()[p.replace(/\/[^/]+$/,'')||'/']||[]).includes(p.split('/').pop())
  const debugLine='02:47:11 DEBUG cart: пересчёт корзины, полный дамп памяти 4096 байт…'
  const win=()=>{done=true;const ms=Date.now()-t0;paint();s.viewEl.firstChild.classList.add('flash');say(s.pz,'ok','200 OK');s.talk('<h2>Открылся. Заказы пошли</h2><p>Можно выдохнуть. Ниже то, что пишут после каждой аварии: что случилось и как не попасть сюда снова.</p>')
    const path=['systemctl --failed','journalctl -u mysql','df -h','du -sh /var/log/*','truncate -s 0 …/debug.log','systemctl restart mysql']
    setTimeout(()=>s.end(`<div class="rep"><h2>Магазин поднят за ${clock(ms)}</h2><p>Кто-то включил подробный журнал «на час» и забыл. За ночь файл вырос до 31 ГБ, диск кончился, база не смогла записать заказ и остановилась. Сайт показывал 500, хотя сам был исправен.</p>
      <dl><div><dt>${cmds} ${plural(cmds,'команда','команды','команд')}</dt><dd>${cmds<=6?'короче не бывает, кажется':'у инженера выходит около шести'}</dd></div><div><dt>${lost} ${plural(lost,'заказ','заказа','заказов')}</dt><dd>${bak?'сорвалось, пока шёл поиск':'сорвалось, а копии базы больше нет'}</dd></div></dl></div>
      <div><h3>Короткая дорога</h3><ol class="road">${path.map(p=>`<li><code>${esc(p)}</code></li>`).join('')}</ol>${trick?'<p>Удалённый файл не освободил место, потому что магазин держал его открытым. На этом спотыкаются и через пять лет работы.</p>':'<p>Попробуй как-нибудь удалить такой файл через <code>rm</code>. Место не вернётся, и будет понятно, почему это любят спрашивать на собеседовании.</p>'}
      ${next(['Завтра журнал вырастет снова','Чтобы не вставать по ночам, его режут по расписанию. Это глава о журналах, начать можно прямо с неё: все уроки открыты и бесплатны.','К главе о журналах','#/courses/5','<button class="quiet" data-again>Сломать ещё раз</button>'])}</div>`),900)}
  const check=()=>{paint();if(!bad()&&!done){if(!bak&&log>5)term.print('Сайт поднялся. Но журнал продолжает расти, места хватит на полминуты.','bad');else win()}}
  const term=terminal(s.t,{host:'you@shop',cwd:()=>dir==='/home/you'?'~':dir,who:()=>s.pz,run:async(c,print)=>{cmds++;if(done)return
    const root_=/^sudo /.test(c);let x=c.replace(/^sudo\s+/,'').replace(/\s+/g,' ').replace(/\s*\|\s*(sort|head|tail|less|more|grep|cat|wc)\b.*$/,'');const[w,...a]=x.split(' '),arg=a.filter(v=>v[0]!=='-'),bash=(t,b)=>{print(t,'bad');say(s.pz,'miss',b||'нет')},calm=(t='')=>say(s.pz,'wait',t)
    if(w==='clear'){term.clear();return calm()}
    if(w==='help'||w==='man'){print('Здесь работают: ls, cd, cat, tail, less, df, du, free, ps, uptime, systemctl, journalctl, lsof, curl, rm, truncate');return calm()}
    if(w==='pwd'){print(dir);return calm()}if(w==='whoami'){print('you');return calm()}if(w==='hostname'){print('shop');return calm()}if(w==='date'){print('Ср 30 дек 2026 02:49:12 MSK');return calm()}if(w==='uptime'){print('02:49  up 214 days,  load average: 0.31, 0.28, 0.30');return calm()}
    if(w==='free'){print('          total   used   free\nMem:       3.8G   1.4G   1.9G');return calm('память ок')}
    if(w==='ps'||w==='top'||w==='htop'){print(`  PID USER   COMMAND\n  612 root   nginx: master process\n  ${shop?'731 shop   node /srv/shop/app.js':''}${db?'\n 2210 mysql  /usr/sbin/mysqld':''}`);return calm()}
    if(w==='cd'){const p=abs(arg[0]);if(!isDir(p))return bash(`cd: ${esc(arg[0])}: такой папки нет`);dir=p;return calm()}
    if(w==='ls'||w==='ll'){const p=abs(arg[0]||dir);if(!exists(p))return bash(`ls: ${esc(arg[0])}: нет такого файла или папки`);const l=isDir(p)?tree()[p]:[p.split('/').pop()],long=w==='ll'||a.some(v=>/^-\w*[lh]/.test(v));print(long?l.map(n=>gb(size(isDir(p)?(p==='/'?'':p)+'/'+n:p)).padStart(6)+'  '+n).join('\n'):l.join('  '));return calm()}
    if(w==='df'){seen.add('df');print(`Filesystem   Size  Used  Avail  Use%  Mounted on\n/dev/sda1     40G  ${gb(Math.min(40,40-free())).padStart(4)}  ${gb(Math.max(0,free())).padStart(5)}  ${String(Math.round((1-Math.max(0,free())/40)*100)).padStart(3)}%  /`,full()?'warn':'');return say(s.pz,full()?'miss':'wait',full()?'0 ГБ':gb(free()))}
    if(w==='du'){let l=[];const src=arg.length?arg:[dir];for(const q of src){const st=/\*$/.test(q),p=abs(q.replace(/\/?\*$/,'')||(q[0]==='/'?'/':dir));if(!exists(p))return bash(`du: ${esc(q)}: нет такой папки`);if(st||a.some(v=>/max-depth|^-\w*d/.test(v))&&isDir(p))l.push(...(tree()[p]||[]).map(n=>[size((p==='/'?'':p)+'/'+n),(p==='/'?'':p)+'/'+n]));else l.push([size(p),p])}print(l.map(([n,p])=>`<span${n>20?' class="big"':''}>${gb(n).padStart(6)}  ${p}</span>`).join('\n'));return calm(log>20?gb(Math.max(...l.map(v=>v[0]))):'')}
    if(w==='systemctl'){const cmd=a.find(v=>v[0]!=='-')||'',u=(arg[1]||'').replace('.service',''),un=u==='mysqld'||u==='mariadb'?'mysql':u
      if(a.includes('--failed')||cmd==='list-units'){print(db&&shop?'Сломанных служб нет.':`● ${!db?'mysql.service   failed   База данных магазина':'shop.service   failed   Приложение магазина'}`,db&&shop?'':'warn');return calm(db?'':'mysql')}
      if(!['mysql','shop','nginx'].includes(un))return bash(`Служба ${esc(u||'?')} не найдена. Здесь живут nginx, shop и mysql.`)
      if(cmd==='status'){const on=un==='mysql'?db:un==='shop'?shop:true;print(`● ${un}.service\n   Active: ${on?'active (running)':'failed (Result: exit-code)'}${un==='mysql'&&!db?'\n   mysqld: No space left on device':''}${un==='shop'&&!db?'\n   shop: нет связи с базой 127.0.0.1:3306':''}`,on?'':'warn');return calm(on?'работает':'упала')}
      if(/^(re)?start$|^stop$/.test(cmd)){if(!root_)return bash('Доступ запрещён. Службами управляет администратор: добавь впереди <b>sudo</b>.','sudo?')
        await wait(500);if(un==='mysql'){if(cmd==='stop'){db=false}else if(full()){print('Job for mysql.service failed. Подробности: journalctl -u mysql','bad');say(s.pz,'miss','не встала');return}else db=true}
        if(un==='shop'){if(cmd!=='start'&&held){held=0;if(!full())print('Магазин отпустил удалённый файл, место вернулось.')}shop=cmd!=='stop';if(gone&&shop){gone=false;log=.001}}
        say(s.pz,'ok','ok');check();return}
      return bash(`systemctl: не понимаю «${esc(cmd)}». Есть status, start, stop, restart.`)}
    if(w==='journalctl'){const u=(x.match(/-u ?(\w+)/)||[])[1];print(u==='shop'?'02:31:09 shop[731]: ERROR нет связи с базой 127.0.0.1:3306':u==='nginx'?'02:31:09 nginx[612]: upstream sent 500':files['/var/log/mysql/error.log'],'warn');return calm(u==='mysql'||!u?'место?':'')}
    if(['cat','tail','less','head','more'].includes(w)){const p=abs(arg.filter(v=>!/^\d+$/.test(v))[0]);if(p===LOG&&exists(p)){print(log>1?Array(4).fill(debugLine).join('\n')+(w==='cat'||w==='less'?'\n… и ещё 31 ГБ такого же':''):'пусто');return calm(log>1?'DEBUG':'')}if(isDir(p))return bash(`${w}: ${esc(p)} это папка`);if(!files[p])return bash(`${w}: ${esc(arg[0]||'')}: нет такого файла`);print(esc(files[p]));return calm()}
    if(w==='lsof'){print(held?'COMMAND  PID  SIZE     NAME\nnode     731  31G      /var/log/shop/debug.log (deleted)':'Удалённых, но открытых файлов нет.',held?'warn':'');return calm(held?'держит':'')}
    if(w==='curl'){print(bad()?'HTTP/1.1 500 Internal Server Error':'HTTP/1.1 200 OK',bad()?'warn':'');return calm(bad()?'500':'200')}
    const zero=x.match(/^(?:truncate -s ?0 |: ?> ?|> ?|echo (?:""|'')? ?> ?|tee )(\S+)/)
    if(zero){const p=abs(zero[1]);if(p!==LOG||gone)return bash('Этот файл не поможет. Ищи тот, что занял диск.');if(!root_&&w==='truncate')return bash('Доступ запрещён. Добавь впереди <b>sudo</b>.','sudo?');log=.001;print('Файл пуст, магазин продолжает в него писать.');say(s.pz,'ok',gb(free()));check();return}
    if(w==='rm'){const p=abs((arg[0]||'').replace(/\/?\*$/,'')||dir),inLog=(p===LOG||p==='/var/log/shop')&&!gone
      if(!root_)return bash('Доступ запрещён. Добавь впереди <b>sudo</b>.','sudo?')
      if(inLog){gone=true;trick=true;held=shop?log:0;log=0;print(held?'Файл удалён.':'Файл удалён, место свободно.');return calm(held?'точно?':'')}
      if(p.startsWith('/var/backups')&&bak){bak=false;print('Удалено 1,2 ГБ. Это была вчерашняя копия базы.','bad');say(s.pz,'miss','копия!');return}
      if(p==='/'||p.startsWith('/var/lib')||p==='/var')return bash('Не дам. Это база с заказами, её уже никто не вернёт.','стоп')
      return bash('Удалять это нет смысла: места почти не займёт.')}
    if(w==='nano'||w==='vim'||w==='vi')return bash('Править файлы здесь не понадобится. Ищи, чего не хватает серверу.')
    if(w==='reboot'){print('Сервер перезагрузился. Ошибка на месте.','bad');return say(s.pz,'miss','500')}
    bash(`${esc(w)}: такой команды нет.${/[а-яё]/i.test(w)?' Похоже, включена русская раскладка.':' Список: help'}`)}})
  term.ghost('С чего начнёшь?');term.focus();say(s.pz,'miss','500')
}
