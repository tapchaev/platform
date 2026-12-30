import {qrSvg} from './qr.mjs'
import {say} from './persona.mjs'
import {esc,wait,clock,plural,terminal,browser,deadPage,sitePage,pack,stage,next,lessons} from './tools.mjs'
// ---------- 1. Терминал вижу впервые ----------
export function first(root){
  const s=stage(root,{}),site={n:'',l:[]};let live=false,step=0,t0,cmds=0
  const url='tvoy-sait.test'
  const paint=()=>s.view(browser(url,!site.n?deadPage('Здесь пока ничего нет','Это окно браузера. Таким твой сайт увидят люди.'):live?sitePage(site):deadPage('Сайт не открывается','Сервер не ответил на запрос браузера.'),live))
  paint();s.t.hidden=true
  s.talk(`<h2>Нейросеть сделает страницу за минуту. Открыть её для людей должен ты</h2><p>Начнём с названия. Кофейня, канал, мастерская, что угодно.</p><form class="nm"><input aria-label="Название сайта" maxlength="28" placeholder="Например, Кофе у Мадины" autocomplete="off"><button class="go">Готово</button></form>`)
  const f=s.sayEl.querySelector('form');f.querySelector('input').focus({preventScroll:true})
  f.querySelector('input').oninput=e=>say(s.pz,'wait',e.target.value.slice(0,9))
  const steps=[
    ()=>[`<h2>Страница готова и лежит на сервере</h2><p>Сервер — это компьютер, который не выключают. Мышки у него нет, с ним переписываются. Спроси, какие файлы у него есть. Набери <code>ls</code> и нажми Enter.</p>`,'ls'],
    ()=>[`<h2><code>index.html</code> — это и есть твой сайт</h2><p>Целый сайт в одном файле. Загляни внутрь: <code>cat index.html</code></p>`,'cat index.html'],
    ()=>[`<h2>Внутри обычный текст</h2><p>Слова в уголках подсказывают браузеру, что здесь заголовок, а что строка. Но файл лежит молча. Его некому отдать посетителю. Этим занимается программа Nginx, включи её:</p><p><code>sudo systemctl start nginx</code></p>`,'sudo systemctl start nginx'],
    ()=>[`<h2>Работает. Теперь поменяй его при посетителях</h2><p>Допиши строку, любую свою, до 60 знаков. Вот так, вместе с кавычками:</p><p><code>echo "Открыты до 23:00" &gt;&gt; index.html</code></p><p class="sm">Две стрелки значат «добавь в конец». С одной стрелкой старое сотрётся.</p>`,'echo "Открыты до 23:00" >> index.html']]
  const show=()=>{const[h,g]=steps[step]();s.talk(h);term.ghost(g)}
  const html=()=>['<html>',`  <h1>${site.n}</h1>`,...site.l.map(x=>`  <p>${x}</p>`),'</html>'].join('\n')
  const good=async()=>{say(s.pz,'ok','да');step++;await wait(500);if(step<steps.length)show();else finish()}
  const term=terminal(s.t,{host:'you@server',who:()=>s.pz,run:async(c,print)=>{cmds++
    const x=c.replace(/^sudo\s+/,'').replace(/\s+/g,' ')
    if(/^ls( -\w+)?$/.test(x)){print('index.html');if(step===0)await good();else say(s.pz,'wait');return}
    if(/^cat (\.\/)?index\.html$/.test(x)){print(esc(html()));if(step===1)await good();else say(s.pz,'wait');return}
    if(/^systemctl (re)?start nginx(\.service)?$/.test(x)){if(!/^sudo /.test(c)){print('Доступ запрещён: включать программы может только администратор. Добавь впереди <b>sudo</b>.','bad');say(s.pz,'miss','sudo?');return}
      if(!live){live=true;await wait(500);paint();s.viewEl.firstChild.classList.add('flash')}if(step===2)await good();return}
    if(/^systemctl stop nginx(\.service)?$/.test(x)){live=false;paint();print('Nginx выключен. Сайт погас у всех посетителей сразу. Включи обратно.','bad');say(s.pz,'miss','погас');if(step>2)term.ghost('sudo systemctl start nginx');return}
    const m=x.match(/^echo (?:"([^"]*)"|'([^']*)'|(.+?)) ?(>>?) ?(\.\/)?index\.html$/)
    if(m){const v=(m[1]??m[2]??m[3]).trim().slice(0,60);if(step<3){print('Чуть позже. Сначала включи сайт.','bad');say(s.pz,'wait');return}
      if(!v){print('Между кавычками пусто. Напиши что-нибудь.','bad');say(s.pz,'miss');return}
      if(m[4]==='>')site.l=[];site.l=[...site.l,v].slice(-3);paint();s.viewEl.firstChild.classList.add('flash');if(!live){print('Строка записана. Но Nginx выключен, её никто не видит.','bad');return}await good();return}
    if(/^echo/.test(x)){print('Текст напечатан на экране, а в файл не попал. В конце нужно <b>&gt;&gt; index.html</b>.','bad');say(s.pz,'miss','>> ?');return}
    if(x==='clear'){term.clear();return}
    if(x==='hostname'){print('server');say(s.pz,'wait');return}if(x==='whoami'){print('you');say(s.pz,'wait');return}if(x==='pwd'){print('/home/you');say(s.pz,'wait');return}
    const want=steps[Math.min(step,3)]()[1],w=c.split(' ')[0]
    print(`${esc(w)}: такой команды нет. ${/[а-яё]/i.test(w)?'Похоже, включена русская раскладка.':'Проверь буквы и пробелы.'} Сейчас нужно <b>${esc(want)}</b>`,'bad');say(s.pz,'miss','не то')}})
  f.onsubmit=e=>{e.preventDefault();site.n=f.querySelector('input').value.trim().replace(/\s+/g,' ');if(!site.n){f.querySelector('input').focus();return}site.l=['Скоро открытие'];t0=Date.now();paint();s.t.hidden=false;show();say(s.pz,'wait');term.focus()}
  function finish(){const link='https://cyberobarg.ru/#s/'+pack(site)
    s.end(`<div class="qrs">${qrSvg(link)}</div><div><h2>Открой свой сайт с телефона</h2><p>Наведи камеру. Там будет «${esc(site.n)}» с твоей строкой. Ссылку можно отправить кому угодно, она живая.</p><p class="acts"><a class="quiet" href="#s/${pack(site)}" target="_blank">Открыть здесь</a><button class="quiet" data-copy="${esc(link)}">Скопировать ссылку</button></p>
      <dl><div><dt>${clock(Date.now()-t0)}</dt><dd>от названия до работающего сайта</dd></div><div><dt>${cmds} ${plural(cmds,'команда','команды','команд')}</dt><dd>на настоящем сервере они такие же</dd></div></dl>
      ${next(['А откуда телефон узнал, куда идти?','Адрес, провода, другой конец страны, и всё за полсекунды. Как это устроено, разберём по дороге. Первый урок занимает 18 минут, платить не нужно.','Начать первый урок',lessons()])}<p class="sm">Терминал здесь учебный и работает в браузере. Твоя страница спрятана в самой ссылке, а отдаёт её настоящий сервер cyberobarg.ru.</p></div>`);say(s.pz,'ok','online')}
}
