// The scenes of the network course: what usually stays invisible, made by hand.
// Everything happens in the browser, no letter leaves the page.
function createNetScenes(React){
  const h=React.createElement
  const {useState,useRef,useEffect,useLayoutEffect}=React
  const div=(className,...children)=>h('div',{className},...children)
  const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches
  const wait=ms=>new Promise(done=>setTimeout(done,still()?0:ms))
  // A scene may be left in the middle of a flight.
  function useAlive(){
    const alive=useRef(true)
    useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
    return alive
  }
  const Letter=()=>h('svg',{className:'ns-letter',viewBox:'0 0 34 24','aria-hidden':true},h('rect',{x:1,y:1,width:32,height:22,rx:4}),h('path',{d:'M2 3l15 11L32 3'}))

  // Two sides and the letters between them. `now` flies one letter after another.
  function Talk({sides,was=[],now=[],on=true}){
    const lines=was.concat(on?now:[]),box=useRef(null)
    useLayoutEffect(()=>{const b=box.current;if(b)b.scrollTop=b.scrollHeight},[lines.length])
    return h('div',{className:'ns-talk',ref:box},
      div('ns-sides',h('b',null,sides[0]),h('b',null,sides[1])),
      h('ol',{'aria-label':'Письма по порядку'},lines.map(([way,label,words,state],i)=>{
        const fresh=i>=was.length
        return h('li',{key:i,'data-way':way,'data-state':state||'',className:fresh?'fresh':'',style:fresh?{'--i':i-was.length}:null},
          way==='='?h('span',{className:'ns-note'},label):h(React.Fragment,null,
            h('code',null,label),h('i',{'aria-hidden':true},h(Letter)),
            h('small',null,words+(state==='lost'?' · потерялось':''))))
      })),
      !lines.length&&h('p',{className:'ns-hush'},'Здесь пока тихо. Ответь, и письма полетят.'))
  }

  // A picture in twelve numbered packets.
  const twelve=Array.from({length:12},(_,i)=>i+1),arrive=[3,1,5,2,4,8,6,10,7,12,9,11]
  const spot=n=>({'--x':((n-1)%4)/3*100+'%','--y':Math.floor((n-1)/4)/2*100+'%'})
  let dropped=[4,7,10]
  function pieces({data:{mode},win,won}){
    const alive=useAlive()
    const [lost,lose]=useState(mode==='tcp'?dropped:[]),[got,get]=useState([]),[phase,go]=useState('ready'),[again,ask]=useState([])
    async function send(){
      if(mode==='udp')dropped=lost.slice()
      go('fly')
      for(const n of arrive){
        await wait(260)
        if(!alive.current)return
        if(!lost.includes(n))get(list=>list.concat(n))
      }
      await wait(500)
      if(!alive.current)return
      go('there')
      if(mode!=='tcp')win()
    }
    async function repeat(n){
      if(again.includes(n))return
      const all=again.concat(n)
      ask(all)
      await wait(350)
      if(!alive.current)return
      get(list=>list.concat(n))
      if(all.length===lost.length){await wait(700);alive.current&&win()}
    }
    const picking=mode==='udp'&&phase==='ready'
    const status=won?(mode==='udp'?'Доехало '+(12-lost.length)+' из 12. Отправитель об этом не знает.':'Доехали все 12.'):
      phase==='fly'?'Летят…':
      phase==='there'?'Не хватает: '+lost.filter(n=>!again.includes(n)).join(', ')+'. Нажми на пустое место.':
      picking?(lost.length<3?'Выбери кусок, который потеряется. Осталось '+(3-lost.length)+'.':'Эти три не доедут. Отправляй.'):
      mode==='tcp'?'По дороге опять потеряются '+lost.join(', ')+'.':'Двенадцать кусков готовы.'
    const cell=(n,side)=>{
      const here=side===0||got.includes(n)
      const tap=side===0&&picking||side===1&&mode==='tcp'&&phase==='there'&&!here
      const name=side===0?'Кусок '+n+(lost.includes(n)?', потеряется':''):here?'Кусок '+n+' на месте':tap?'Попросить кусок '+n+' ещё раз':'Кусок '+n+' ещё не пришёл'
      const props={className:'ns-piece',style:spot(n),'data-here':here,'data-lost':side===0&&mode!=='send'&&lost.includes(n),'data-side':side,'data-again':side===1&&again.includes(n),'aria-label':name}
      return h('li',{key:n},tap?h('button',{type:'button',...props,'aria-pressed':side===0?lost.includes(n):undefined,
        onClick:()=>side?repeat(n):lose(l=>l.includes(n)?l.filter(x=>x!==n):l.length<3?l.concat(n):l)},h('b',null,n)):h('span',{role:'img',...props},h('b',null,n)))
    }
    return div('ns-pieces',
      div('ns-two',
        h('figure',null,h('figcaption',null,'Отправляет Амина'),h('ol',null,twelve.map(n=>cell(n,0)))),
        h('figure',null,h('figcaption',null,'Получает сервер'),h('ol',{'data-whole':got.length===12},twelve.map(n=>cell(n,1))))),
      h('p',{className:'ns-status',role:'status'},status),
      phase==='ready'&&h('button',{type:'button',className:'ns-act',disabled:mode==='udp'&&lost.length<3,onClick:send},'Отправить картину'))
  }

  // One letter at a time goes to its box. A wrong guess comes back at the end.
  function sort({data:{bins,items,ask='Куда это письмо?',back='Письмо вернётся в конце.'},win,won}){
    const [queue,set]=useState(()=>items.map((_,i)=>i)),[last,say]=useState(null)
    const item=items[queue[0]]
    function put(bin){
      const right=item[1]===bin
      say({right,text:item[2],bin,name:item[0]})
      const rest=queue.slice(1)
      const next=right?rest:rest.concat(queue[0])
      set(next)
      if(!next.length)win()
    }
    return div('ns-sort',
      item?h('p',{className:'ns-card',key:queue[0]+'.'+queue.length},h(Letter),h('b',null,item[0])):h('p',{className:'ns-card done'},h('b',null,'Всё разложено')),
      h('p',{className:'ns-status',role:'status','data-miss':last&&!last.right},last?(last.right?'Верно. ':'Нет, ')+(last.right?'':'«'+last.name+'»: ')+last.text+(last.right?'':' '+back):ask),
      h('div',{className:'ns-bins','data-n':bins.length},bins.map(([id,name,hint])=>h('button',{key:id,type:'button',disabled:won||!item,onClick:()=>put(id),'data-hit':last?.right&&last.bin===id},
        h('b',null,name),h('small',null,hint),
        h('span',{'aria-hidden':true},items.map((it,i)=>it[1]===id&&!queue.includes(i)&&h('i',{key:i})))))))
  }

  function order({data:{sides,lines,show,no,end},win,won}){
    const [n,set]=useState(0),[miss,say]=useState('')
    function tap(i){
      if(i!==n){say(no[n]);return}
      say('');set(n+1)
      if(n+1===lines.length)win()
    }
    const placed=lines.slice(0,n)
    return div('ns-order',h(Talk,{sides,was:placed.slice(0,-1),now:placed.slice(-1).concat(won&&end?[end]:[]),key:n}),
      !won&&h('p',{className:'ns-status',role:'status','data-miss':!!miss},miss||(n?'Верно. Что дальше?':'С чего начинается?')),
      !won&&div('ns-choices',show.filter(i=>i>=n).map(i=>h('button',{key:i,type:'button',onClick:()=>tap(i)},h('b',null,lines[i][1]),h('small',null,lines[i][2])))))
  }

  const windows=[
    ['22','SSH','сюда входит администратор','Администратор хочет войти на сервер'],
    ['25','SMTP','почта от других серверов','Другой сервер привёз почту'],
    ['53','DNS','отвечает, какой адрес у имени','Кто-то спрашивает адрес сайта по имени'],
    ['80','HTTP','сайт без шифрования','Старая ссылка, которая начинается с http://'],
    ['443','HTTPS','сайт с замком','Покупатель открывает сайт с замком'],
    ['5432','PostgreSQL','база с заказами','Программа магазина пришла за списком заказов']]
  function ports({data:{mode},win,won}){
    const recall=mode==='recall'
    const [lit,light]=useState([]),[queue,set]=useState([4,0,5,2,1,3]),[miss,say]=useState(''),[last,see]=useState(null)
    const ask=recall&&queue.length?windows[queue[0]]:null
    function tap(i){
      if(recall){
        if(i!==queue[0]){say('Это окошко '+windows[i][0]+': '+windows[i][1]+', '+windows[i][2]+'. Письмо вернётся в конце.');set(queue.slice(1).concat(queue[0]));return}
        say('');set(queue.slice(1))
      }
      see(i)
      const all=lit.includes(i)?lit:lit.concat(i)
      light(all)
      if(all.length===windows.length&&!won)win()
    }
    return div('ns-ports',
      h('p',{className:'ns-status',role:'status','data-miss':!!miss},miss||(won&&(recall||last==null)?'Все письма доставлены.':recall?(last==null?'Кто пришёл? Нажми его окошко.':'Верно, '+windows[last][0]+'. Следующий.'):
        last==null?'Нажми на любое окошко.':windows[last][0]+', '+windows[last][1]+': '+windows[last][2]+'.'+(won?' Свет горит везде.':''))),
      ask&&h('p',{className:'ns-card',key:queue[0]+'.'+queue.length},h(Letter),h('b',null,ask[3])),
      h('div',{className:'ns-house','data-lit':lit.length},h('p',null,'Сервер магазина'),h('ul',null,windows.map(([port,name,who],i)=>{
        const on=lit.includes(i)
        return h('li',{key:port},h('button',{type:'button','data-lit':on,disabled:won||recall&&on,onClick:()=>tap(i),'aria-label':'Порт '+port+(on?', '+name:'')},h('b',null,port),h('span',null,on?name:' ')))
      }))))
  }

  function knock({data:{doors},win,won}){
    const [at,set]=useState(null),[seen,see]=useState([])
    function tap(i){
      set({i,n:(at?.n||0)+1})
      const all=seen.includes(i)?seen:seen.concat(i)
      see(all)
      if(all.length===doors.length&&!won)win()
    }
    const door=at&&doors[at.i]
    return div('ns-knock',
      h('div',{className:'ns-doors'},doors.map(([port,name,,word],i)=>h('button',{key:port,type:'button',onClick:()=>tap(i),'data-kind':seen.includes(i)?i:'','aria-pressed':at?.i===i},h('b',null,port),h('small',null,seen.includes(i)?name:'постучаться')))),
      door?h(Talk,{key:at.n,sides:['Касса','10.0.2.1:'+door[0]],now:door[2].concat([['=','Программа напишет: '+door[3]]])}):h('p',{className:'ns-hush'},'Выбери дверь.'))
  }

  // What a router on the way can read. The cipher is a real one.
  let secret=''
  async function seal(text){
    const bytes=new TextEncoder().encode(text)
    let out
    try{
      const key=await crypto.subtle.generateKey({name:'AES-GCM',length:128},false,['encrypt'])
      out=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:crypto.getRandomValues(new Uint8Array(12))},key,bytes))
    }catch{
      // A page opened from a file has no crypto.subtle everywhere. A one-time pad hides as well.
      const pad=crypto.getRandomValues(new Uint8Array(bytes.length+16))
      out=pad.map((b,i)=>b^(bytes[i]||0))
    }
    return [...out].map(b=>b.toString(16).padStart(2,'0')).join(' ')
  }
  function spy({data:{mode},win,won}){
    const alive=useAlive(),safe=mode==='https'
    const [word,write]=useState(safe?secret:''),[road,see]=useState(null),[stage,go]=useState(0)
    async function send(e){
      e.preventDefault()
      const text=word.trim()
      if(!text||stage===1)return
      secret=text
      const body='login=amina&password='+text
      see({body:safe?await seal(body):body,text})
      go(1);await wait(1500)
      if(!alive.current)return
      go(2)
      if(!won)win()
    }
    return div('ns-spy',
      h('form',{onSubmit:send},h('label',{htmlFor:'ns-word'},'Слово вместо пароля'),h('input',{id:'ns-word',value:word,maxLength:24,autoComplete:'off',spellCheck:false,placeholder:'например, кофе42',onChange:e=>write(e.target.value)}),
        h('button',{type:'submit',className:won?'':'ns-act',disabled:!word.trim()},stage===2?'Ещё раз':'Отправить')),
      h('div',{className:'ns-way','data-stage':stage,'data-safe':safe,'aria-hidden':true},h('span',null,'Амина'),h('i',null,h(Letter)),h('span',null,'Чужой роутер'),h('i',null,h(Letter)),h('span',null,'Магазин')),
      div('ns-eyes',
        h('section',{'data-open':stage>0,'data-bad':!safe},h('h3',null,'Видит чужой роутер'),
          road&&stage?h(React.Fragment,null,h('p',null,'Кому: 203.0.113.10, порт '+(safe?443:80)+', сайт shop.lab'),
            safe?h('pre',null,road.body):h('pre',null,'POST /login HTTP/1.1\nHost: shop.lab\n\nlogin=amina&password=',h('mark',null,road.text))):h('p',null,'Ждёт письмо…')),
        h('section',{'data-open':stage===2},h('h3',null,'Видит магазин'),stage===2?h('pre',null,'login=amina&password='+road.text):h('p',null,'Ждёт письмо…'))),
      h('p',{className:'ns-status',role:'status'},stage===2?(safe?'Роутер: «Кому, вижу. Что внутри, не знаю».':'Роутер: «Спасибо, записал».'):'Слово останется на этой странице, в интернет оно не уйдёт.'))
  }

  // Diffie and Hellman with paint. Mixing is an average, so the order does not matter.
  const base=[244,211,94],theirs=[38,120,190],mine=[['Малиновая',[196,40,98]],['Изумрудная',[20,140,88]],['Оранжевая',[232,104,28]]]
  const mix=(...c)=>c[0].map((_,i)=>Math.round(c.reduce((s,x)=>s+x[i],0)/c.length)),css=c=>'rgb('+c.join()+')'
  function paint({win,won}){
    const [own,choose]=useState(null),[n,go]=useState(0)
    const a=own&&mix(base,own[1]),b=mix(base,theirs),both=own&&mix(base,own[1],theirs),guess=own&&mix(a,b)
    const next=['Смешать с жёлтой','Обменяться смесями','Добавить свою тайную','А что сможет шпион?']
    const say=['Жёлтую краску видят все. Выбери свою тайную.','Смеси готовы. По смеси не понять, какая краска в ней спрятана.','Смеси поменялись местами. Шпион видел обе.','Цвет одинаковый! Каждый добавил свою тайную в чужую смесь.','Шпион смешал всё, что видел. Цвет другой: тайных красок у него нет.']
    const pot=(name,c,hide)=>div('ns-pot',h('i',{style:c?{'--c':css(c)}:null,'data-empty':!c}),h('span',null,name,hide&&h('small',null,'никому')))
    return div('ns-paint',
      !own?h('div',{className:'ns-colours',role:'group','aria-label':'Твоя тайная краска'},mine.map(m=>h('button',{key:m[0],type:'button',onClick:()=>choose(m)},h('i',{style:{'--c':css(m[1])}}),m[0]))):
      div('ns-lab',
        h('section',null,h('h3',null,'Ты'),pot('тайная',own[1],true),n>0&&pot(n>1?'смесь магазина':'твоя смесь',n>1?b:a),n>2&&pot('общий ключ',both)),
        h('section',{className:'mid'},h('h3',null,'На виду у всех'),pot('жёлтая',base),n>1&&pot('твоя смесь',a),n>1&&pot('смесь магазина',b),n>3&&pot('догадка шпиона',guess)),
        h('section',null,h('h3',null,'Магазин'),pot('тайная',n>2?theirs:null,true),n>0&&pot(n>1?'твоя смесь':'смесь магазина',n>1?a:b),n>2&&pot('общий ключ',both))),
      h('p',{className:'ns-status',role:'status'},own&&!n?'Тайная выбрана. Смешай её с жёлтой, магазин сделает то же со своей.':say[n]),
      own&&n<4&&h('button',{type:'button',className:'ns-act',onClick:()=>{go(n+1);if(n===3)win()}},next[n]))
  }

  const covers=[['Слой 7','GET /kofe','сама просьба'],['Слой 4','порт 443','в какое окошко'],['Слой 3','IP 203.0.113.10','в какой дом'],['Слой 2','MAC aa:4c:19:e0:52:7d','кому из соседей отдать']]
  function wrap({win,won}){
    const [n,set]=useState(0),[miss,say]=useState('')
    const full=n===covers.length-1
    function read(i){
      if(i===2){say('');win()}
      else say(i===3?'MAC говорит, что письмо отдали именно этому роутеру. А куда его везти дальше?':i===1?'Порт прочитает сервер, когда письмо доедет. Роутеру нужен дом.':'Письмо внутри роутер не читает. Ему нужна только дорога.')
    }
    let inner=null
    for(let i=0;i<=n;i++){
      const label=h(full?'button':'div',{className:'ns-tag',...(full?{type:'button',disabled:won,onClick:()=>read(i),'data-right':won&&i===2}:{})},h('small',null,covers[i][0]),h('b',null,covers[i][1]),h('span',null,covers[i][2]))
      inner=h('div',{key:i,className:'ns-cover','data-n':i},label,inner)
    }
    return div('ns-wrap',inner,
      h('p',{className:'ns-status',role:'status','data-miss':!!miss},miss||(won?'Роутер прочитал IP и повёз дальше.':full?'Письмо у роутера. Какую надпись он прочитает, чтобы выбрать дорогу? Нажми на неё.':'Программа написала письмо. Дальше его подпишут слои ниже.')),
      !full&&h('button',{type:'button',className:'ns-act',onClick:()=>set(n+1)},'В конверт: '+covers[n+1][0].toLowerCase()+', '+covers[n+1][1].split(' ')[0]))
  }

  // The browser of Amina: what is on the screen at this moment of the way.
  function Screen({state,error}){
    return h('div',{className:'ns-screen','data-state':error?'error':state,role:'img','aria-label':error?'На экране: '+error[0]:state==='done'?'На экране витрина магазина':state==='html'?'На экране текст без картинок':'Экран пока пустой'},
      h('p',null,h('i',null),h('i',null),h('i',null),h('span',null,(state==='empty'?'':'https://')+'shop.lab/kofe')),
      error?div('ns-error',h('b',null,error[0]),h('small',null,error[1])):
        div('ns-page',h('b',null,'Кофе в зёрнах'),h('span',null),h('small',null,'480 ₽'),h('u',null,'В корзину')))
  }
  function Fall({way,n,now}){
    const total=way.at(-1)[2]
    return h('ol',{className:'ns-fall','aria-label':'На что ушло время'},way.map(([name,from,to],i)=>{
      const part=now==null?(i<n?1:0):Math.min(1,Math.max(0,(now-from)/(to-from)))
      return h('li',{key:name,'data-on':part>0},h('span',null,part||now!=null?name:'…'),h('i',null,h('u',{style:{left:from/total*100+'%',width:part?Math.max(1.2,(to-from)/total*100*part)+'%':0}})),h('b',null,part===1?to-from+' мс':''))
    }))
  }
  const view=n=>n<7?'empty':n<8?'html':'done'
  function Journey({way,n}){
    const ms=n?way[Math.min(n,way.length)-1][2]:0
    return div('ns-journey',div('ns-top',h(Screen,{state:n?n<7?'wait':view(n):'empty'}),h('p',{className:'ns-clock'},h('b',{key:ms},ms),h('span',null,'мс'))),h(Fall,{way,n}))
  }
  function journey({way,win,won}){
    const alive=useAlive(),[now,tick]=useState(0),[runs,done]=useState(0),[busy,set]=useState(false)
    const total=way.at(-1)[2]
    function run(length){
      set(true);tick(0)
      const from=performance.now(),time=still()?1:length
      const frame=t=>{
        if(!alive.current)return
        const part=Math.min(1,Math.max(0,(t-from)/time))
        tick(Math.round(part*total))
        if(part<1)requestAnimationFrame(frame)
        else{set(false);done(r=>r+1);if(length===total&&!won)win()}
      }
      requestAnimationFrame(frame)
    }
    const n=way.filter(w=>now>=w[2]).length
    return div('ns-journey',div('ns-top',h(Screen,{state:n<6?now?'wait':'empty':view(n)}),h('p',{className:'ns-clock'},h('b',null,now),h('span',null,'мс'))),h(Fall,{way,now}),
      h('p',{className:'ns-status',role:'status'},won?'Это и был тот самый миг.':runs?'Это было в 50 раз медленнее. А теперь по-настоящему. Не моргай.':'Сначала медленно.'),
      h('div',{className:'ns-pair'},!runs?h('button',{type:'button',className:'ns-act',disabled:busy,onClick:()=>run(total*50)},'Показать медленно'):
        h('button',{type:'button',className:won?'':'ns-act',disabled:busy,onClick:()=>run(total)},won?'Ещё раз':'С настоящей скоростью')))
  }

  const faults=[
    ['DNS не ответил',['Не удалось найти IP-адрес сервера shop.lab','ERR_NAME_NOT_RESOLVED'],'Имя не превратилось в адрес. До сервера дело даже не дошло.'],
    ['Охранник молчит',['Превышено время ожидания ответа от shop.lab','ERR_CONNECTION_TIMED_OUT'],'Письма уходят и пропадают. Это фаервол, обрыв или выключенный сервер.'],
    ['Nginx остановлен',['Сайт shop.lab не позволяет установить соединение','ERR_CONNECTION_REFUSED'],'Отказ пришёл сразу. Сервер жив, но на порту 443 никто не ждёт.'],
    ['Сертификат просрочен',['Подключение не защищено','NET::ERR_CERT_DATE_INVALID'],'Соединение есть, а паспорт сайта недействителен. Браузер не пускает.'],
    ['Программа упала',['502 Bad Gateway','nginx'],'Nginx на месте и сам об этом говорит. Не ответила программа за ним.'],
    ['Страницу удалили',['404 Not Found','Такой страницы нет'],'Вся дорога исправна, все программы живы. Просят то, чего нет.']]
  function faultsPlay({data:{mode},win,won}){
    const find=mode==='find'
    const [at,set]=useState(null),[seen,see]=useState([]),[queue,put]=useState([4,1,3,0,5,2]),[last,say]=useState(null)
    const now=find?queue[0]:at
    function tap(i){
      if(!find){
        set(i)
        const all=seen.includes(i)?seen:seen.concat(i)
        see(all)
        if(all.length===faults.length&&!won)win()
        return
      }
      const right=i===queue[0],next=right?queue.slice(1):queue.slice(1).concat(queue[0])
      say({right,text:right?faults[i][2]+(next.length?' А это следующий снимок.':''):'Нет, при такой поломке браузер написал бы: «'+faults[i][1][0]+'». Снимок вернётся в конце.'})
      if(right)see(seen.concat(i))
      put(next)
      if(!next.length)win()
    }
    return div('ns-faults',h(Screen,{key:String(now)+queue.length,state:'done',error:now!=null?faults[now][1]:null}),
      h('p',{className:'ns-status',role:'status','data-miss':find&&last&&!last.right},find?(last?(last.right?'Верно. ':'')+last.text:'Что сломалось?'):at==null?'Пока всё работает. Сломай что-нибудь.':faults[at][2]),
      h('div',{className:'ns-choices three'},faults.map(([name],i)=>h('button',{key:name,type:'button',disabled:find&&(won||seen.includes(i)),'data-seen':seen.includes(i),'aria-pressed':!find&&at===i,onClick:()=>tap(i)},h('b',null,name)))))
  }

  // An envelope travels over the scheme of the lesson. A «!» at the end: it is lost there.
  function fly(box,route){
    const names=route.split(' '),lost=names.at(-1)==='!'
    if(lost)names.pop()
    const from=box.getBoundingClientRect()
    if(still()||!from.width)return
    const at=names.map(id=>box.querySelector('[data-node="'+id+'"]')?.getBoundingClientRect()).filter(Boolean).map(r=>[r.left-from.left+r.width/2,r.top-from.top+r.height/2])
    if(!at.length)return
    box.querySelector('.ns-trip')?.remove()
    const el=document.createElement('span')
    el.className='ns-trip';el.setAttribute('aria-hidden','true')
    el.innerHTML='<svg class="ns-letter" viewBox="0 0 34 24"><rect x="1" y="1" width="32" height="22" rx="4"/><path d="M2 3l15 11L32 3"/></svg>'
    box.append(el)
    if(lost&&at.length===1)at.push([at[0][0]+from.width*.13,at[0][1]])
    const steps=at.map(([x,y])=>({transform:'translate('+x+'px,'+y+'px)',opacity:1}))
    if(lost)steps.push({transform:steps.at(-1).transform+' translateY(34px) rotate(50deg) scale(.6)',opacity:0})
    else steps.push({...steps.at(-1),opacity:0})
    el.animate(steps,{duration:520*steps.length,easing:'linear'}).finished.then(()=>el.remove(),()=>el.remove())
  }

  return {Talk,Journey,fly,plays:{pieces,sort,order,ports,knock,spy,paint,wrap,journey,faults:faultsPlay}}
}
