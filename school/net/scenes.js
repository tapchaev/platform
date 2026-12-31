// The scenes of the network course: what usually stays invisible, made by hand.
// Everything happens in the browser, no letter leaves the page.
function createNetScenes(React){
  const h=React.createElement
  const {useState,useRef,useEffect,useLayoutEffect}=React
  const div=(className,...children)=>h('div',{className},...children)
  const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches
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

  // The application course uses the original sort and order widgets.
  // One letter at a time goes to its box. A wrong guess comes back at the end.
  function sort({data:{bins,items,ask='Куда это письмо?',back='Письмо вернётся в конце.'},s,choose}){
    const queue=s.queue||items.map((_,i)=>i),last=s.lastChoice
    const item=items[queue[0]]
    const previous=last&&items[last.current]
    return div('ns-sort',
      item?h('p',{className:'ns-card',key:queue[0]+'.'+queue.length},h(Letter),h('b',null,item[0])):h('p',{className:'ns-card done'},h('b',null,'Всё разложено')),
      h('p',{className:'ns-status',role:'status','data-miss':last&&!last.right},last?(last.right?bins.find(b=>b[0]===last.bin)[1]+'. ':'Нет, «'+previous[0]+'»: ')+previous[2]+(last.right?'':' '+back):ask),
      h('div',{className:'ns-bins','data-n':bins.length},bins.map(([id,name,hint],i)=>h('button',{key:id,type:'button',disabled:s.won||!item,onClick:()=>choose(i),'data-hit':last?.right&&last.bin===id},
        h('b',null,name),h('small',null,hint),
        h('span',{'aria-hidden':true},items.map((it,i)=>it[1]===id&&!queue.includes(i)&&h('i',{key:i})))))))
  }

  function order({data:{sides,lines,show,no,end},s,choose}){
    const n=s.placed||0,miss=s.miss&&no[n],won=s.won
    const placed=lines.slice(0,n)
    return div('ns-order',h(Talk,{sides,was:placed.slice(0,-1),now:placed.slice(-1).concat(won&&end?[end]:[]),key:n}),
      !won&&h('p',{className:'ns-status',role:'status','data-miss':!!miss},miss||(n?'Что дальше?':'С чего начинается?')),
      !won&&div('ns-choices',show.filter(i=>i>=n).map(i=>h('button',{key:i,type:'button',onClick:()=>choose(i)},h('b',null,lines[i][1]),h('small',null,lines[i][2])))))
  }

  // An envelope travels over the scheme of the lesson. A «!» at the end: it is lost there.
  function fly(box,route){
    const names=route.split(' '),lost=names.at(-1)==='!'
    if(lost)names.pop()
    const from=box.getBoundingClientRect()
    if(still()||!from.width||!box.animate)return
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


  // Network controls are native buttons. The diagram and the accessible text
  // both use the same observations; a missing reply never becomes a diagnosis.
  const button=(id,label,p,extra={})=>h('button',{key:id,type:'button','data-move':id,
    'data-wrong':p.s.wrong===id,'data-show':p.s.hint===2&&(p.task?.answers?.[0]??p.task?.answer)===id,
    onClick:()=>p.move(id),...extra},label)
  const row=(name,value,bad=false)=>h('div',{key:name,'data-bad':bad},h('span',null,name),h('strong',null,value))
  const facts=(...rows)=>div('nx-facts',...rows)

  function Graph(p){
    const {lesson,s,task,step,at}=p,m=s.net,id=lesson.id,box=useRef(null)
    const {nodes,links}=step.scheme||lesson.scheme,hub=nodes.find(n=>n.kind==='switch')
    const interactive=graphChoice(p),unmeasured=hub&&step.final&&!s.done.length
    useEffect(()=>{if(s.trip&&box.current)fly(box.current,s.trip)},[s.trip,s.actions.length,s.log.length])
    function item(n){
      const k=n.id,probe=m.probes[n.ip?.[1]],bridge=k==='br0'
      let detail=n.ip?.[1]||n.ns,flag='',exists=true,bad=false
      if(id===1&&s.step===0&&k==='site'&&!s.won)detail='shop.lab'
      if(id===3&&k==='kassa'&&(s.step>1||s.step===1&&s.won))detail=m.kassaIP
      if(id===4){
        exists=m.nodes.includes(k)
        detail=!exists?'ещё не создан':m[k+'IP']||'нет адреса'
        const linked=m.kassaUp&&m.skladUp
        if(m[k+'Attached'])flag='veth-'+k+' · '+(!m[k+'Up']?'DOWN':linked?'UP':'включён, ждёт второй конец')
        bad=!!(flag&&!linked)
      }
      if(id===5){
        if(bridge){exists=!!m.bridge;detail=exists?'br0 · '+(m.bridgeUp?'UP':'DOWN'):'не создан'}
        else if(unmeasured)flag='Порт не проверен'
        else{
          flag='br-'+k+' · '+(!m.members.includes(k)?'свободен':m[k+'Up']?'UP':'DOWN')
          bad=m.members.includes(k)&&!m[k+'Up']
        }
      }
      if(k==='kassa'&&id===7)detail=m.kassaIP
      if(k==='router'&&id===7)detail=m.viaKassa+' · 10.0.2.254'
      if(k==='router'&&id===6)detail='10.0.1.254 · '+(m.siteGateway||'10.0.2.254')
      if([6,11].includes(id)){
        const readForward=id===6?2:4
        if(k==='router'&&(s.step>readForward||s.step===readForward&&s.done.length)){
          flag='Пересылка · '+(m.forward?'да':'нет')
          bad=!m.forward
        }else if(k==='router'&&m.samples?.['vr-kassa']&&m.samples['vr-site']===0){
          flag='Между входом и выходом потеряны запросы'
          bad=true
        }
        if(k!=='router'&&id===6){
          const via=k==='site'?m.viaSite:m.viaKassa
          const known=step.final?k==='kassa'||s.done.includes(0):
            k==='kassa'?s.step>0||s.won:s.step>3||s.step===3&&s.won
          flag=via?'Шлюз '+via:known?'Только местная сеть':'Маршрут не проверен'
          if(via&&k==='site'&&m.siteRoute!=='default')flag=m.siteRoute+' через '+via
          bad=known&&!via
        }
      }
      if(k==='site'){
        if(id===7&&m.seenSource&&(!step.final||s.won))flag='Источник '+m.seenSource
        if((id===8||id===11&&s.step>=6)&&m.inspected){
          flag=m.rules.length?m.rules.map(([port,target])=>target+' '+port).join(' · '):'INPUT · ACCEPT'
          bad=m.rules.some(([port])=>!step.final||port===8080)
        }
        if(id===10&&m.resolved)flag=m.resolved
        if(id===1&&m.delivered)flag='Чек принят'
      }
      if(probe&&id===3){flag='Ответов '+probe.got+' из '+probe.count;bad=!probe.got}
      const content=h(React.Fragment,null,h('b',null,n.name),h('code',null,detail),flag&&h('small',null,flag))
      const props={className:'nx-node','data-node':k,'data-on':exists,'data-bad':bad,'data-at':at===k}
      return interactive?button(k,content,p,props):h('div',{key:k,...props},content)
    }
    const wire=(l,i)=>{
      let state='ok'
      if(id===1&&step.final&&i===1&&!m.link)state=s.moves.length?'bad':'idle'
      if(id===3){
        const peer=nodes.find(n=>n.id!=='kassa'&&(n.id===l.a||n.id===l.b))
        // A missing ICMP reply does not localize a physical fault.
        if(!m.probes[peer?.ip?.[1]]?.got)state='idle'
      }
      if(id===4)state=!m.pair?'none':!m.skladAttached||!m.kassaAttached?'idle':m.kassaUp&&m.skladUp?'ok':'bad'
      if(hub)state=unmeasured||!m.members.includes(l.a)?'idle':m[l.a+'Up']&&m.bridgeUp?'ok':'bad'
      if(id===11&&!m.forward)state=!i&&m.samples?.['vr-kassa']?'ok':'idle'
      const label={ok:'есть соединение',idle:'ещё не проверено',none:'нет соединения',bad:'связь прервана'}[state]
      return h('i',{key:i,className:'nx-wire','data-is':state,role:'img','aria-label':label})
    }
    return h('div',{ref:box,className:'nx-graph'+(hub?' nx-star':''),role:'group','aria-label':'Схема сети'},
      hub?h(React.Fragment,null,item(hub),div('nx-row',...links.map((link,i)=>
        h('div',{key:link.a,className:'nx-branch'},wire(link,i),item(nodes.find(n=>n.id===link.a)))))):
        nodes.flatMap((n,i)=>i?[wire(links[i-1],i-1),item(n)]:[item(n)]))
  }

  function Ladder(p){
    const {s,task,step,layers}=p
    const interactive=onDiagram(p)
    return h('ol',{className:'nx-ladder',reversed:true,'aria-label':'Уровни модели OSI'},layers.map(([name,job],i)=>{
      const key=String(i+1),done=s.net.tickets?.includes(key)||step.level&&(i+1<step.level||s.won&&i+1===step.level)
      const content=h(React.Fragment,null,h('b',null,key),h('strong',null,name),
        h('span',null,done?'Проверено':step.final?'':job))
      return h('li',{key,'data-done':!!done},interactive&&task?.options.some(([id])=>id===key)?button(key,content,p):h('div',null,content))
    }).reverse())
  }
  function Packet({s}){
    const tags={mac:'Кадр Ethernet · MAC шлюза',ip:'Пакет IPv4 · IP сервера',tcp:'Сегмент TCP · 80'}
    let inside=div('nx-inside','HTTP · GET /coat')
    for(const key of s.moves)inside=div('nx-inside',tags[key],inside)
    return inside
  }
  function Pieces(p){
    const {s,task}=p,m=s.net,first=!s.step,missing=m.lost||['4','7']
    const cells=side=>h('div',{className:'nx-cells'},Array.from({length:8},(_,i)=>{
      const id=String(i+1),lost=missing.includes(id),got=side===0||m.received?.includes(id)||!first&&!lost
      const label=side===0?'Часть '+id+(first&&lost?' потеряется':''):got?'Часть '+id+' получена':'Часть '+id+' не получена'
      const props={key:id,'data-lost':side===0?first&&lost:!got&&lost,'data-on':!!got,'aria-label':label}
      return side===(first?0:1)&&task?.options.some(([k])=>k===id)?button(id,id,p,props):
        h('span',{...props,role:'img'},got?id:'·')
    }))
    return div('nx-parts',h('section',null,h('strong',null,'Касса · 8 частей'),cells(0)),
      h('section',null,h('strong',null,'Получено · '+(m.received?.length??6)+' из 8'),cells(1)))
  }
  function Stopwatch({lesson,s}){
    const {way}=lesson,total=way.at(-1)[2],time=s.net.elapsed||0
    const [frame,tick]=useState(null)
    useEffect(()=>{
      if(frame===null)return
      const id=setTimeout(()=>tick(frame===way.length?null:frame+1),still()?0:420)
      return ()=>clearTimeout(id)
    },[frame])
    const elapsed=frame===null?time:way[frame-1][2]
    return div('nx-watch',
      h('code',null,'https://shop.lab/coat'),
      div('nx-timer',h('b',null,elapsed+' мс'),elapsed===total?'Пальто · 8 900 ₽':elapsed>=150?'HTML получен':'Ждём страницу',
        time===total&&h('button',{type:'button',onClick:()=>tick(frame?null:1)},frame?'Остановить':'Повторить медленно')),
      h('ol',{'aria-label':'Время этапов'},way.map(([name,from,to])=>h('li',{key:name,'data-on':to<=elapsed},
        h('span',null,to<=elapsed?name:'…'),h('i',null,to<=elapsed&&h('u',{style:{left:from/total*100+'%',width:Math.max(1,(to-from)/total*100)+'%'}})),
        h('b',null,to<=elapsed?(to-from)+' мс':'')))))
  }
  function PageView({s,task,step}){
    const m=s.net,cert=step.play==='cert',repair=step.play==='repair'
    const result=m.loaded||m.verified
    const path=step.paths?.[s.moves.length]||step.paths?.at(-1)||'/coat'
    const title=cert?m.host||m.expected||'shop.lab':repair?'sale.daymayr.test/coat':'shop.lab'+path
    const pending=repair&&!m.denied&&!result
    const status=result?'200 OK':pending?'Ждём повторной проверки':repair?'ERR_CONNECTION_TIMED_OUT':cert?'Проверка сертификата':step.play==='status'?'502 Bad Gateway':task?.prompt||'Проверки завершены'
    return div('nx-browser',h('code',null,title),h('strong',{'data-bad':!result&&!cert&&!pending&&!s.won},status),
      result?h('b',null,'DAYMAYR · Пальто · 8 900 ₽'):cert?h('span',null,m.cert?m.cert[0]+' · '+m.cert[1]+'–'+m.cert[2]+' июня':'Удостоверяющий центр DAYMAYR · учебная цепочка'):null,
      repair&&facts(row('Слушатель',m.observed.includes('ss')?m.listening?'LISTEN · 443':'нет слушателя':'нет замера'),
        row('Фильтр',m.observed.includes('counter')?m.denied?'DROP · '+m.startHits+' → '+m.hits:'Доступ разрешён':'нет замера')))
  }
  function Recordings({s,step}){
    const m=s.net
    const excerpt=packets=>packets?.map(packet=>packet.split('\n')[1]?.trim()).filter(Boolean).join(' ')
    return facts(row('cap.pcap',m.visible||s.step>=4?excerpt(m.files['cap.pcap']):m.files['cap.pcap']?'4 пакета':'нет записи'),
      m.trial&&!step.final&&row('Только смена порта · TCP 443',excerpt(m.trial)),
      step.final&&row('web.pcap',m.readFile==='web.pcap'?excerpt(m.files['web.pcap']):m.files['web.pcap']?'4 пакета':'нет записи'))
  }
  function Evidence(p){
    const {lesson,step,s,task}=p,m=s.net,n=s.moves.length
    if(step.play==='order'){
      const {lines,sides,end}=step.with,placed=lines.slice(0,n)
      // Events with different recipients have no common pair of endpoints.
      if(!sides)return n?h('ol',{className:'nx-route','aria-label':step.title},
        placed.map(([event],i)=>h('li',{key:i},event))):null
      return h(Talk,{sides,was:placed.slice(0,-1),now:placed.slice(-1).concat(s.won&&end?[end]:[]),key:n})
    }
    if(step.play==='pieces')return h(Pieces,p)
    if(step.play==='level'||step.play==='ladder')return h(Ladder,p)
    if(step.play==='wrap')return h(Packet,p)
    if(step.play==='journey'||step.play==='timing')return h(Stopwatch,p)
    if(['faults','repair','status','cert'].includes(step.play))return h(PageView,p)
    if(step.play==='knock'){
      const doors=step.with.doors,last=doors.find(d=>d[0]===s.moves.at(-1))
      return h(React.Fragment,null,last&&h(Talk,{key:last[0],sides:['Касса','Порт '+last[0]],now:last[2]}),
        facts(...doors.map(([port,,,status])=>row(port+'/tcp',s.moves.includes(port)?status:'нет пробы'))))
    }
    if(step.play==='spy'){
      const protectedMode=step.with.mode==='https',value=m.marker||'COAT-17'
      return div('nx-trace',facts(row('Браузер',m.marker||'выбери метку'),row('По пути',n?protectedMode?'Зашифрованные данные':'tag='+value:'нет отправки',n>0&&!protectedMode),row('Магазин',n?'tag='+value:'ждёт запрос')),
        h('small',null,protectedMode?'Условная передача · TLS · 203.0.113.10:443':'Условная передача · HTTP · 203.0.113.10:80'))
    }
    if(step.play==='delivery')return facts(row('Начало',step.final?'SYN '+m.syn:'SEQ 4001'),row('Данные',step.final?m.first?m.bytes+' байтов':'ждём ACK':'12 байтов'),row('Ответ','ACK '+(m.ack||m.first||s.moves.at(-1)||'…')))
    if(step.play==='sort')return facts(row('Накладная',s.moves[0]||'выбери транспорт'),row('Звук',s.moves[1]||'выбери транспорт'))
    if(step.play==='clients')return h(Talk,{sides:['Ноутбук','Витрина'],was:[['>','51514 → 443','Карточка товара'],['>','51515 → 443','Корзина']],now:n?[['<','443 → 51515','Ответ для корзины']]:[]})
    if(step.play==='ports')return facts(row('Клиент','Касса'),row('Протокол',s.step?'DNS':'HTTPS'),row('Порт',s.moves.at(-1)||'…'))
    if(step.play==='filter')return facts(row('TCP 5432','LISTEN'),row('Правило','DROP'),row('Совпадений',n?m.startHits+' → '+m.hits:m.startHits))
    if(step.play==='policy')return m.web===undefined?facts(row('Внешний доступ',m.allowed[0]||'нет'),row('База',m.local?'внутри':'проверить')):
      facts(row('Снаружи · TCP 8443',m.web?'Соединение установлено':'Недоступен'),row('Снаружи · TCP 5432',m.blocked?'Нет ответа · DROP +'+m.dropped:'Соединение установлено'))
    if(step.play==='nat')return facts(row('10.0.1.1:38182','10.0.2.254:38182'),row('10.0.1.2:38182','10.0.2.254:48182'))
    if(lesson.id===7)return step.final&&m.seenSource&&!s.won?null:facts(row(step.final?'Касса филиала':'Первая касса',m.kassaIP+':38182'),row(m.seenSource?'У сервера · '+m.readFile:'У сервера',m.seenSource?m.seenSource+':38182':'нет замера'))
    if(lesson.id===9)return h(Recordings,p)
    if(m.before){
      if(s.won)return facts(row('Пропал слушатель','TCP '+m.missing),row('Источник имени','Файл кассы'))
      if(step.phases[s.actions.length].at==='kassa')
        return facts(row('getent',m.hosts[m.resolved]||'нет замера'),row('dig',m.dnsStatus||'нет замера'))
      return facts(row('До обновления',m.before.join(' · ')),row('После',s.done.length?m.listeners.join(' · '):'нет замера'))
    }
    if(lesson.id===11&&!m.forward&&m.samples)return facts(row('Вход · vr-kassa',m.samples['vr-kassa']+' запроса'),
      row('Выход · vr-site',m.samples['vr-site']===0?'0 запросов':'нет замера',m.samples['vr-site']===0))
    if(lesson.id===10)return facts(row('Имя','shop.lab'),
      m.hosts['shop.lab']?row('В файле кассы',m.hosts['shop.lab']):row('Системный поиск',m.resolved===null?'Адрес не найден':'нет замера'),
      row('DNS',m.dnsStatus||'нет замера'))
    if(lesson.id===1&&s.step===0)return facts(row('Имя','shop.lab'),row('IPv4',n?'10.0.2.1':'адрес неизвестен'))
    return null
  }

  function Choice(p){
    const {task,move}=p
    if(!task)return null
    if(task.input)return h('form',{className:'nx-answer',onSubmit:e=>{
      e.preventDefault()
      const input=e.currentTarget.elements.ack
      move(input.value.trim());input.value=''
    }},h('label',{htmlFor:'net-ack'},task.input),h('input',{id:'net-ack',name:'ack',inputMode:'numeric',maxLength:8,autoComplete:'off',required:true,'aria-describedby':'net-prompt'}),
      h('button',{type:'submit'},'Подтвердить'))
    if(onDiagram(p))return null
    return h('div',{className:'nx-choices',role:'group','aria-label':task.prompt},task.options.map(([id,text])=>button(id,text,p)))
  }
  function graphChoice({lesson,task}){
    return lesson.id===1&&task?.options.some(([k])=>k==='router')&&task.options.some(([k])=>k==='pc')&&task.options.some(([,label])=>!/\d/.test(label))
  }
  function onDiagram(p){
    return p.step.play==='pieces'||p.step.play==='ladder'&&p.task?.options.every(([key])=>/^\d$/.test(key))||graphChoice(p)
  }
  function Board(p){
    const {step,s,lesson,task}=p
    const phase=step.phases?.[s.actions.length]
    const note=phase?.at&&s.log.at(-1)?.at!==phase.at?null:s.note
    const graph=(step.scheme||lesson.scheme)&&!['order','timing','faults','repair'].includes(step.play)&&!(task&&step.play==='report'&&lesson.id!==3)
    const inline=onDiagram(p)
    // The DNS question only needs the name and the missing address. Keep
    // interactive diagrams in front when the diagram itself is the answer.
    const lookup=lesson.id===1&&s.step===0&&task
    const pendingResult=!s.step&&task&&['ports','spy'].includes(step.play)
    const prompt=task&&h('p',{className:'nx-question',id:'net-prompt',tabIndex:-1,'aria-live':'polite'},task.prompt)
    return div('nx-board',
      inline&&prompt,
      graph&&!lookup&&h(Graph,p),
      !pendingResult&&h(Evidence,p),
      !inline&&prompt,
      h(Choice,p),
      !p.beat&&note&&h('div',{className:'nx-note',role:'status',key:s.actions.length+'.'+s.log.length,'data-bad':!!s.log.at(-1)?.bad&&!s.moves.length},note),
      s.error&&!p.beat&&h('p',{className:'nx-error',role:'alert'},s.error),
      pendingResult&&h(Evidence,p),graph&&lookup&&h(Graph,p),p.links)
  }
  return {Talk,Board,fly,plays:{sort,order}}
}
