// Узкая заглушка узлов для контрактов формы. Здесь нет страницы, браузера и фоновых задач.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {entries} from '../school/zahod/index.mjs'

function screen(t,name){
  const store=new Map(),time=[],state=()=>JSON.parse(store.get('cyborg.linux.zahod.v1.'+name))
  const node=()=>({
    innerHTML:'',value:'',classList:{add(){},toggle(){}},style:{setProperty(){}},
    focus(){this.focused=true},select(){this.selected=true},setSelectionRange(){},scrollIntoView(){},
    append(){},setAttribute(key,value){this[key]=value},insertAdjacentHTML(_,html){this.innerHTML+=html}
  })
  const stubs={
    localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    matchMedia:()=>({matches:false}),getSelection:()=>'',setTimeout:f=>time.push(f),
    document:{createElement:node},ResizeObserver:class{observe(){}},requestAnimationFrame:f=>f()
  }
  for(const [key,value] of Object.entries(stubs)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
  }
  function mount(){
    const nodes=new Map()
    const find=key=>{
      if(key==='.pz'||key==='[data-retry]')return null
      if(!nodes.has(key))nodes.set(key,{...node(),querySelector:find})
      return nodes.get(key)
    }
    const root=find('root')
    entries[name][1](root)
    const input=find('input')
    input.isConnected=true
    const event=key=>({key,preventDefault(){this.prevented=true}})
    const key=k=>{const e=event(k);input.onkeydown(e);return e}
    function enter(...lines){
      for(const line of lines){
        assert.ok(!find('form').hidden,line)
        input.value=line
        const e=event('Enter')
        find('form').onsubmit(e)
        assert.ok(e.prevented)
      }
    }
    const click=(name,value)=>root.onclick({target:{closest:()=>({hasAttribute:k=>k===name,dataset:{answer:value}})}})
    return {root,find,input,enter,key,click}
  }
  const drain=()=>{let n=0;while(time.length){assert.ok(++n<20);time.shift()()}}
  return {mount,state,drain,store}
}

test('через форму — только Enter, подсказки 2/4, исправление, история, сохранение и новый заход',t=>{
  const {mount,state,store}=screen(t,'sait')
  const {root,find,enter,input,key,click}=mount()
  assert.match(root.innerHTML,/id="sait-command"/)
  assert.doesNotMatch(root.innerHTML.match(/<form>.*?<\/form>/s)[0],/button/)
  assert.equal(find('label').textContent,'Название')
  enter('Осень','ls','cat index.html','sudo systemctl start nginx')
  assert.match(find('label').textContent,/\/var\/www\/html\$$/)
  assert.match(find('.view').innerHTML,/Осень/)
  enter('ошибка')
  assert.ok(input.focused&&input.selected)
  assert.equal(input.value,'ошибка')
  assert.doesNotMatch(find('.say').innerHTML,/class="hint"/)
  enter('ещё')
  assert.match(find('.say').innerHTML,/class="hint"/)
  assert.doesNotMatch(find('.say').innerHTML,/class="sample"/)
  enter('мимо','мимо')
  assert.match(find('.say').innerHTML,/class="sample"/)
  input.value='черновик'
  assert.equal(key('Tab').prevented,undefined)
  assert.ok(key('ArrowUp').prevented)
  assert.equal(input.value,'мимо')
  key('ArrowDown');assert.equal(input.value,'черновик')
  enter('echo "Только текст" > index.html')
  assert.match(find('.say').innerHTML,/Верни заголовок/)
  assert.equal(state().state.intact,false)
  assert.equal(state().book.help,0)
  click('data-hint')
  const next=mount()
  assert.match(next.find('.say').innerHTML,/копирует/)
  next.enter('cp ~/index.html.bak index.html',`echo '<p>Завтра</p>' >> index.html`,'cat index.html')
  assert.doesNotMatch(next.find('.out').innerHTML,/systemctl/)
  assert.match(next.find('.view').innerHTML,/Нет соединения/)
  next.enter('sudo systemctl start nginx')
  assert.ok(next.find('form').hidden)
  assert.match(next.find('.fin').innerHTML,/class="qr"/)
  assert.ok(next.find('.fin').focused)
  assert.equal(store.size,1)
  next.click('data-retry')
  assert.equal(state().state.step,0)
})

test('фото — счётчик следует за папками, таймер на покинутом экране ничего не меняет',t=>{
  const {mount,drain,state}=screen(t,'foto')
  const {find,enter,input,click}=mount()
  assert.match(find('.bar b').textContent,/312/)
  enter('ls','mkdir 2026-07','mv IMG_202607* 2026-07')
  assert.match(find('.bar b').textContent,/271/)
  enter('mkdir 2026-08','mv IMG_202608* 2026-08','cat razbor.sh','bash razbor.sh')
  assert.match(find('.bar b').textContent,/Всё по месяцам/)
  click('data-answer','2')
  assert.match(find('.bar b').textContent,/14/)
  assert.match(find('.caption').textContent,/3 января 2027/)
  input.isConnected=false
  drain()
  assert.equal(state().state.step,8)
  const next=mount()
  drain()
  assert.match(next.find('.caption').textContent,/35 фото/)
  next.enter('ls 2026-12')
  assert.match(next.find('.fin').innerHTML,/326 снимков/)
})
test('авария — смена приглашения после cd, Esc из редактора и помощь после удаления',t=>{
  const {mount,state}=screen(t,'avariya')
  const {find,enter,key,click}=mount()
  enter('cd /var/log/shop','sudo rm debug.log')
  assert.match(find('label').textContent,/\/var\/log\/shop/)
  click('data-hint');click('data-hint')
  assert.match(find('.say').innerHTML,/lsof/)
  enter('sudo lsof +L1','sudo systemctl restart shop','df -h','sudo systemctl restart mysql','cat /srv/shop/config.env','sudo nano /srv/shop/config.env')
  assert.equal(find('label').textContent,'config.env')
  key('Escape')
  assert.equal(state().state.level,'debug')
  assert.equal(state().state.editing,false)
  assert.ok(!find('form').hidden)
})
test('авария — при возврате остаются файл, процесс и помощь без личных строк',t=>{
  const {mount,state}=screen(t,'avariya')
  const ui=mount()
  ui.enter('sudo truncate -s 0 /var/log/shop/debug.log','df -h','sudo systemctl start mysql',
    'cat /srv/shop/config.env','sudo nano /srv/shop/config.env','LOG_LEVEL=info','private@example.test','PAY_KEY=private')
  assert.doesNotMatch(JSON.stringify(state()),/private|PAY_KEY|sudo nano/)
  const back=mount()
  assert.match(back.find('.view').innerHTML,/файле info.*процессе debug/)
  assert.match(back.find('.say').innerHTML,/Примени настройку.*class="hint"/)
  back.enter('sudo nano /srv/shop/config.env')
  assert.match(back.find('.say').innerHTML,/LOG_LEVEL=info/)
  back.key('Escape')
  back.enter('sudo systemctl restart shop','curl -i -X POST http://localhost/order')
  assert.equal(state().state.done,false)
  assert.match(back.find('.say').innerHTML,/No space left.*31 ГБ/)
  const diagnosis=mount()
  diagnosis.enter('1')
  assert.equal(state().state.done,false)
  diagnosis.enter('2')
  assert.equal(state().state.orders,1)
  assert.equal(state().state.done,true)
})
test('служба — можно пройти клавиатурой, в ожидании форма скрыта, ответ и PID меняются',t=>{
  const {mount,drain}=screen(t,'sluzhba')
  const {find,enter}=mount()
  enter('go','./app','1','always','sudo systemctl enable --now app')
  const first=find('.view').innerHTML
  enter('sudo systemctl kill -s KILL app')
  assert.ok(find('form').hidden)
  drain()
  assert.notEqual(find('.view').innerHTML,first)
  enter('3');drain()
  assert.match(find('.say').innerHTML,/Пятый сбой/)
  enter('нет');drain()
  assert.match(find('.view').innerHTML,/start-limit-hit/)
  enter('sudo systemctl reset-failed app','sudo systemctl start app','1');drain()
  enter('systemctl status app')
  assert.match(find('.fin').innerHTML,/ExecStart=\/srv\/app\/app/)
})
test('чёрный экран использует шкалу шрифтов уроков и не обрезает длинную афишу',()=>{
  const css=readFileSync(new URL('../school/zahod/zahod.css',import.meta.url),'utf8')
  assert.match(css,/background:#000/)
  assert.match(css,/prefers-reduced-motion:reduce/)
  assert.match(css,/\.pg\{[^}]*overflow:auto/)
  const scale=['14','16','18','21','28','40','56','80']
  for(const [,value] of css.matchAll(/[;{\s]font(?:-size)?:\s*([^;}]+)/g))
    for(const [,n] of value.matchAll(/(?<![\w.\/-])(\d+(?:\.\d+)?)px/g))if(+n>=10)assert.ok(scale.includes(n),value)
})

test('данные других шагов не меняются, при недоступном хранилище можно продолжать',t=>{
  const {mount,store}=screen(t,'sait')
  store.set('cyborg.linux.play.v3','старый прогресс')
  store.set('cyborg.linux.zahod.v1.sait',JSON.stringify({state:{step:300},book:{rows:'нет'}}))
  const {find,enter}=mount()
  assert.equal(find('label').textContent,'Название')
  assert.equal(store.get('cyborg.linux.play.v3'),'старый прогресс')
  globalThis.localStorage.setItem=()=>{throw new Error('недоступно')}
  enter('Магазин','ls','cat index.html')
  assert.equal(find('.storage').hidden,false)
  assert.match(find('.say').innerHTML,/Включи сайт/)
})
