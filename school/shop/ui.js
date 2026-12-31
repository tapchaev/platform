// The store reads achievements, but never changes the course record.
function createShopUI(React,path,history,model){
  const h=React.createElement
  const cls=className=>({className})
  const div=(name,...children)=>h('div',cls(name),...children)
  const span=(name,...children)=>h('span',cls(name),...children)
  const a=(href,text,className)=>h('a',{href,className},text)
  const button=(label,onClick,className='',props={})=>h('button',{type:'button',onClick,className,...props},label)
  const money=n=>n.toLocaleString('ru-RU')+' ₽'
  const url='#/shop',demoURL=url+'?demo=15',key='cyborg.daymayr.shop.v1'
  const branches=['Центральный бутик','Бутик у парка']
  const vectors={
    bag:'M4 7h16l1 14H3L4 7zM8 9V6a4 4 0 0 1 8 0v3',
    box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
    left:'M20 12H4m7-7-7 7 7 7',close:'M5 5l14 14m0-14L5 19',arrow:'M3 12h17m-7-7 7 7-7 7',
    down:'M12 3v18m-7-7 7 7 7-7',pulse:'M2 12h5l3-9 4 18 3-9h5',plus:'M4 12h16M12 4v16',
    check:'M4 12l5 5L20 6',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5'
  }
  const icon=name=>h('svg',{viewBox:'0 0 24 24',width:20,height:20,'aria-hidden':true,fill:'none',stroke:'currentColor',strokeWidth:1.55,strokeLinecap:'round',strokeLinejoin:'round'},h('path',{d:vectors[name]}))
  const artwork=(p,muted=false)=>span('dm-picture dm-item-'+p.id+(muted?' dm-sketch':''))
  const productPrice=(p,s)=>span('dm-price',s.price(p)!==p.price&&h('s',null,money(p.price)),money(s.price(p)))
  let transientLayout
  function saveLayout(layout){
    try{localStorage.setItem(model.layoutKey,JSON.stringify(layout));transientLayout=null}
    catch{transientLayout=layout}
    window.dispatchEvent(new Event('daymayr-layout'))
  }
  const readLayout=()=>{
    if(transientLayout)return transientLayout
    try{return JSON.parse(localStorage.getItem(model.layoutKey),(_,v)=>v==='portfolio'?'catalog':v)||{}}catch{return {}}
  }
  const current=(demo=null,layout=readLayout())=>model.state(history(),path.solved,layout,demo)
  let memory
  function readShop(){
    let raw
    try{raw=JSON.parse(localStorage.getItem(key))}catch{}
    const book=memory||raw||{}
    const sold=model.cleanBag(book.sold)
    const valid=o=>Number.isSafeInteger(o?.n)&&Number.isSafeInteger(o.total)&&[0,1].includes(o.branch)&&model.lines(o.bag).length
    return {sold,bag:model.cleanBag(book.bag,sold),copy:model.cleanBag(book.copy,sold),
      orders:Array.isArray(book.orders)?book.orders.filter(valid).slice(0,30):[]}
  }
  function useRefresh(){
    const [,update]=React.useReducer(n=>n+1,0)
    React.useEffect(()=>{
      function refresh(e){if(!e.key||e.key.startsWith('cyborg.linux.'))update()}
      window.addEventListener('storage',refresh)
      window.addEventListener('focus',refresh)
      window.addEventListener('daymayr-layout',refresh)
      return ()=>{
        window.removeEventListener('storage',refresh)
        window.removeEventListener('focus',refresh)
        window.removeEventListener('daymayr-layout',refresh)
      }
    },[])
  }
  function Entry(){
    useRefresh()
    const s=current()
    return h('a',{href:url,className:'dm-entry'},
      span('dm-thumb'),span('dm-label',h('strong',null,'Мой магазин'),h('small',null,s.status+' · '+s.count+' из 15 этапов')),span('dm-open','На витрину →'))
  }
  function Result({id}){
    const s=current(),step=s.steps[path.chapterOf(id).id-1]
    const note=model.changes[id-1]||(step.ready?step.effect:step.remaining?'В главе осталось уроков · '+step.remaining:step.task+' откроет следующий этап.')
    return a(url,'В магазине Амины: '+note.charAt(0).toLowerCase()+note.slice(1),'dm-result')
  }
  function Drawer({title,close,children}){
    const ref=React.useRef(null)
    React.useLayoutEffect(()=>{
      const el=ref.current
      el.showModal()
      return ()=>el.close()
    },[])
    React.useLayoutEffect(()=>{
      const el=ref.current
      el.scrollTop=0
      el.querySelector('h2').focus({preventScroll:true})
    },[title])
    return h('dialog',{className:'dm-drawer',ref,'aria-labelledby':'dm-title',onCancel:e=>{e.preventDefault();close()},
      onClick:e=>{if(e.target===e.currentTarget&&e.clientX<ref.current.getBoundingClientRect().left)close()}},
      div('dm-dhead',h('h2',{id:'dm-title',tabIndex:-1},title),button(icon('close'),close,'dm-close',{'aria-label':'Закрыть'})),
      div('dm-inner',children))
  }
  function Page(){
    const param=new URLSearchParams(yn().search).get('demo')
    const demo=param!==null?Math.min(15,Math.max(0,parseInt(param,10)||0)):null
    return h(Store,{key:param===null?'live':'demo-'+param,initial:demo})
  }
  function Store({initial}){
    useRefresh()
    const [stage,setStage]=React.useState(initial)
    const demo=initial!==null
    const s=current(stage),{next,has}=s
    const [book,setBook]=React.useState(()=>demo?{sold:{},bag:{},copy:{},orders:[]}:readShop())
    const [panel,setPanel]=React.useState(null)
    const [size,select]=React.useState('')
    const [branch,choose]=React.useState(0)
    const [message,tell]=React.useState('')
    const [limited,warn]=React.useState(!!memory)
    const [logs,log]=React.useState([])
    const [filter,show]=React.useState(0)
    const list=React.useRef(null)
    const {bag,sold,orders}=book
    const rows=model.lines(bag)
    const total=rows.reduce((n,r)=>n+s.price(r.p)*r.qty,0)
    const quantity=rows.reduce((n,r)=>n+r.qty,0)
    const event=line=>log(old=>[new Date().toLocaleTimeString('ru-RU')+'  '+line,...old].slice(0,12))
    function save(fields){
      const updated={...book,...fields}
      if(!demo){
        try{localStorage.setItem(key,JSON.stringify(updated));memory=null;warn(false)}
        catch{memory=updated;warn(true)}
      }
      setBook(updated)
    }
    function open(value){
      tell('')
      setPanel(value)
      if(value?.name){
        select(value.sizes.length===1?value.sizes[0]:'')
        event('GET /images/'+['cover','shirt','scarf','coat','knit','shoes'][value.id]+'.jpg  '+(s.available(value)?200:value.id===1?403:404))
      }
    }
    const close=()=>open(null)
    function scroll(){
      close()
      list.current.scrollIntoView({block:'start'})
      list.current.focus({preventScroll:true})
    }
    React.useEffect(()=>{
      if(demo)return
      function sync(e){
        if(!e.key||e.key===key){setBook(readShop());tell('Корзина обновлена в другой вкладке.')}
      }
      window.addEventListener('storage',sync)
      return ()=>window.removeEventListener('storage',sync)
    },[demo])
    function preview(n){
      setStage(n)
      show(0)
      choose(0)
      close()
      if(n<stage){
        setBook({sold:{},bag:{},copy:{},orders:[]})
        log([])
      }
    }
    function adjust(p,variant,amount){
      const k=model.keyOf(p,variant)
      const n=(bag[k]||0)+amount
      if(!p.sizes.includes(variant)||n>model.stock(sold,p,variant))return
      save({bag:model.cleanBag({...bag,[k]:n},sold)})
      tell('')
      if(panel!=='bag'){
        open('bag')
        tell('Добавлено в корзину')
      }
      event('PUT /cart  200')
    }
    function order(){
      const sale=model.sale(s,bag,sold,branch)
      if(!sale)return
      const record={n:(orders[0]?.n||1000)+1,total:sale.total,branch,bag}
      save({bag:{},sold:sale.sold,orders:[record,...orders]})
      event('POST /orders  201')
      open('success')
    }
    const gate=(id,label)=>{
      const step=s.steps[id-1]
      return demo?button(label+' →',()=>preview(id),'dm-text'):a(step.href,label+' · '+step.task+' →','dm-text')
    }
    const products=s.items.filter(p=>!filter||filter===(p.id===2||p.id===5?2:1))

    function stepList(){
      return div('dm-progress',
        h('p',null,demo?'Выбери главу, чтобы увидеть результат. Демо не влияет на прогресс и корзину курса.':'Пройденные уроки и решённые заявки меняют твою витрину. В главах с заявками проверь сайт от лица покупателя.'),
        s.steps.map(step=>{
          const ids=path.chapters[step.id-1].ids
          const art=step.ready?ids.at(-1):ids.find(id=>!s.done(id))||ids.at(-1)
          const content=[span('dm-phase-art',boutiqueStory.thumb(art),span('dm-num',step.ready?icon('check'):path.pad(step.id))),
            span('dm-copy',h('b',null,step.title),span('',step.effect),h('small',null,demo?'Показать главу '+step.id:step.ready?'Открыто':step.task+' →'))]
          const props={className:'dm-phase'+(step.ready?' ready':''),key:step.id}
          return demo?h('button',{...props,onClick:()=>preview(step.id)},...content):h('a',{...props,href:step.href},...content)
        }))
    }
    function product(p){
      const live=s.available(p),room=model.stock(sold,p,size)
      const canAdd=live&&has(4)
      const need=live?4:p.stage
      return div('dm-detail',artwork(p,!live),div('dm-pair',span('',p.color),s.started&&productPrice(p,s)),
        h('p',null,p.description),
        !live&&div('dm-hint',!s.started?'Это эскиз. Собери каталог в первой главе.':p.id===0?'HTTP 404 · Сайт не нашёл обложку коллекции.':p.id===1?'HTTP 403 · Сайт не может прочитать фото рубашки.':'В новой версии каталога будет шарф. Пока что сайт показывает старую коллекцию.'),
        live&&div('dm-options',h('b',null,'Размер'),
          div('dm-sizes',...p.sizes.map(v=>button(v,()=>select(v),'',{'aria-pressed':size===v,disabled:!model.stock(sold,p,v),key:v}))),
          size&&has(7)&&h('small',null,'На складе · '+room+' шт.')),
        canAdd?button(!size?'Выберите размер':!room?'Распродано':(bag[model.keyOf(p,size)]||0)>=room?'Все экземпляры в корзине':'В корзину',
          ()=>adjust(p,size,1),'dm-buy',{disabled:!size||(bag[model.keyOf(p,size)]||0)>=room}):
          gate(s.started?need:1,!s.started?'Собрать каталог':live?'Запустить корзину':p.id===0?'Вернуть обложку':p.id===1?'Открыть доступ к фото':'Обновить витрину'))
    }
    function summary(o){
      return h('article',{key:o.n,className:'dm-order'},div('dm-pair',h('b',null,'Заказ № '+o.n),money(o.total)),
        model.lines(o.bag).map(({p,key,size,qty})=>h('p',{key},p.name+' · '+size+' × '+qty)),
        h('p',null,'Самовывоз · '+branches[o.branch]),
        has(13)&&div('dm-hint','Входящие · DAYMAYR',h('br'),'Заказ № '+o.n+' собран. Назовите его номер при получении.'))
    }
    function cart(){
      return div('dm-cart',
        !rows.length&&div('dm-empty',icon('bag'),h('h3',null,'В корзине пока пусто'),
          button('К коллекции ↓',scroll,'dm-text')),
        rows.map(({key,p,size,qty})=>h('article',{className:'dm-line',key},
          artwork(p),div('dm-details',h('b',null,p.name),h('small',null,p.color+' · '+size),
            div('dm-pair',div('dm-qty',button('−',()=>adjust(p,size,-1),'',{'aria-label':'Убрать одну единицу · '+p.name}),qty,
              button('+',()=>adjust(p,size,1),'',{disabled:qty>=model.stock(sold,p,size),'aria-label':'Добавить ещё · '+p.name})),money(s.price(p)*qty))))),
        has(8)&&div('dm-backups',
          !!rows.length&&button('Сохранить копию',()=>{save({copy:{...bag}});tell('Копия корзины сохранена.')},'dm-text'),
          !!model.lines(book.copy).length&&button('Восстановить копию',()=>{save({bag:model.cleanBag(book.copy,sold)});tell('Корзина восстановлена с учётом остатков.')},'dm-text')),
        has(12)&&!has(15)&&pickup(),
        !!rows.length&&div('dm-checkout',div('dm-pair',h('b',null,'Итого'),h('b',null,money(total))),
          has(15)?button('К оформлению →',()=>open('checkout'),'dm-buy'):gate(15,'Открыть оформление'),
          !has(15)&&h('small',null,'Чтобы оформить заказ, запусти корзину, пройди урок №49 и реши заявку Амины №6.')),
        !has(4)&&gate(4,'Запустить корзину'))
    }
    function pickup(){
      return div('dm-checkout',h('h3',null,'Самовывоз'),
        ...branches.slice(0,has(12)?2:1).map((b,i)=>h('label',{key:b},h('input',{type:'radio',name:'branch',checked:branch===i,onChange:()=>choose(i)}),b)))
    }
    function checkout(){
      return div('dm-checkout',pickup(),
        rows.map(({key,p,size,qty})=>h('div',{className:'dm-pair',key},p.name+' · '+size+' × '+qty,money(s.price(p)*qty))),
        div('dm-pair',h('b',null,'Итого'),h('b',null,money(total))),
        h('p',null,'Проверка работы магазина. Оплаты, реальной отправки и сбора личных данных нет.'),
        button('Оформить учебный заказ',order,'dm-buy',{disabled:!rows.length}),
        button('← В корзину',()=>open('bag'),'dm-text'))
    }
    function system(){
      return div('dm-system',
        h('p',null,'Учебный стенд · daymayr.test'),
        has(14)&&div('dm-health',
          ...[['Nginx',4],['Обложка',2],['Доступ к фото',3],['Заказы',15]].map(([label,id])=>
            h('div',{className:'dm-pair',key:id},label,has(id)?'Доступно':gate(id,'Проверить')))),
        has(5)&&div('dm-log',h('h3',null,'Запросы витрины'),
          h('p',null,'Открой товар или измени корзину. Здесь появятся последние запросы симулятора за этот просмотр.'),
          logs.length>0&&h('pre',null,logs.join('\n'))))
    }
    function drawer(){
      if(panel?.name)return product(panel)
      if(panel==='steps')return stepList()
      if(panel==='system')return system()
      if(panel==='bag')return cart()
      if(panel==='checkout')return checkout()
      if(panel==='success'||panel==='orders')return div('dm-orders',
        panel==='success'&&div('dm-hint','Учебный заказ принят. Деньги не списаны.'),
        has(13)&&!orders.length&&div('dm-hint',h('b',null,'Входящие · Амина'),h('br'),'Учебная почта работает. Здесь появится сообщение, когда заказ будет готов к выдаче.'),
        !orders.length?h('p',null,'Заказов пока нет.'):(panel==='success'?orders.slice(0,1):orders).map(summary),
        button('Вернуться к коллекции',scroll,'dm-buy'))
      return div('dm-about',div('dm-scene'),h('h3',null,'DAYMAYR Boutique'),
        h('p',null,'Учебный магазин мужской одежды. Собери витрину, решая задачи по Linux, и проверь путь покупателя от выбора размера до заказа.'),
        h('p',null,'Товары, цены, адреса и заказы вымышлены. Магазин работает в этом браузере без связи с реальным бутиком.'),
        button('Посмотреть этапы →',()=>open('steps'),'dm-text'))
    }
    const title=panel?.name||{about:'О бутике',steps:'Как оживает магазин',system:'Состояние сервисов',orders:'Мои заказы',bag:'Корзина',checkout:'Оформление',success:'Заказ оформлен'}[panel]
    function tryStage(){
      if(stage===4||stage===7||stage===9||stage===15)return open(model.products[0])
      if(stage===5||stage===14)return open('system')
      if(stage===8||stage===12)return open('bag')
      if(stage===13)return open('orders')
      if(!stage||stage===1)return scroll()
      open(model.products[({2:0,3:1,6:2,10:3,11:4})[stage]])
    }
    const featured=has(2)&&!has(6)
    const [headline,line]=!s.started?['Скоро','открытие']:featured?['Цвет','хвои']:
      has(9)&&!has(10)?['Осенние','скидки']:['Осенняя','коллекция']
    return h('section',{className:'dm',lang:'ru'},
      div('dm-bar',a('#/project',span('dm-link',icon('left'),'Мой проект'),'dm-back'),
        button(span('dm-link',icon('layers'),demo?'Демо · '+stage+' / 15':'Этапы · '+s.count+' / 15'),()=>open('steps'),'dm-track'),
        a(demo?url:demoURL,demo?'Мой магазин':'Показать финал','dm-demo')),
      demo&&div('dm-compare',button('−',()=>preview(stage-1),'',{'aria-label':'Предыдущий этап',disabled:stage===0}),
        h('input',{type:'range',min:0,max:15,value:stage,onChange:e=>preview(+e.target.value),'aria-label':'Показать магазин после главы'}),
        button('+',()=>preview(stage+1),'',{'aria-label':'Следующий этап',disabled:stage===15}),
        h('span',{className:'dm-caption','aria-live':'polite'},stage?path.pad(stage)+'  /  '+s.steps[stage-1].title:'До первого урока')),
      h('nav',{className:'dm-nav','aria-label':'Магазин'},
        div('dm-links',button('Коллекция',scroll),button('О бутике',()=>open('about'))),
        div('dm-logo','DAYMAYR',span('','BOUTIQUE')),
        div('dm-icons',button(icon('box'),()=>open('orders'),'dm-orders-btn',{'aria-label':'Мои заказы',title:'Мои заказы'}),
          button(span('dm-link',icon('bag'),span('dm-bag-label','Корзина'),span('dm-count',quantity)),()=>open('bag'),'dm-bag'))),
      div('dm-hero'+(featured?' dm-inside':''),div('dm-poster',
        div('dm-kicker',s.started?'Мужская одежда  /  01':'Первая коллекция'),
        h('h1',null,headline,h('br'),h('em',null,line)),
        button(span('dm-link',s.started?'К коллекции':'Посмотреть эскизы',icon('down')),scroll,'dm-button'))),
      div('dm-note',
        div('dm-status',span('dm-signal'+(has(4)?' online':'')),span('',s.status,h('small',null,'daymayr.test'))),
        div('dm-desc',demo?(stage?s.steps[stage-1].effect:'Проведи ползунок вправо, чтобы запустить магазин.'):
          next?s.note:'Все этапы пройдены. Оформи заказ и проверь остаток товара.'),
        demo?button(stage?'Проверить →':'Начать показ →',()=>stage?tryStage():preview(1),'dm-action'):next?a(next.href,next.task+' →','dm-action'):button('К покупкам ↓',scroll,'dm-action')),
      limited&&div('dm-limited','Хранилище недоступно. Заказы и корзина сохранятся до перезагрузки.'),
      h('section',{className:'dm-catalog',ref:list,tabIndex:-1,'aria-label':'Коллекция'},
        div('dm-heading',h('h2',null,s.started?'Коллекция':'Эскизы коллекции',h('sup',null,path.pad(s.items.length))),
          s.started&&div('dm-filters',...['Всё','Одежда','Аксессуары и обувь'].map((name,i)=>button(name,()=>show(i),'',{key:name,'aria-pressed':filter===i})))),
        div('dm-grid',...products.map(p=>{
          const soldOut=p.sizes.every(size=>!model.stock(sold,p,size))
          const label=!s.started?'Эскиз':!s.available(p)?p.id===0?'Нет обложки · 404':p.id===1?'Фото закрыто · 403':'Скоро':soldOut?'Распродано':s.price(p)!==p.price?'−20%':''
          return button(h(React.Fragment,null,
            div('dm-img',artwork(p,!s.available(p)),label&&span('dm-badge',label),span('dm-plus',icon('plus'))),
            div('dm-product',span('',h('b',null,p.name),h('small',null,p.color)),s.started&&productPrice(p,s))),
            ()=>open(p),'dm-card',{key:p.id,'data-product':p.id})
        })),
        has(2)&&!featured&&div('dm-story',div('dm-cover'),div('dm-story-copy',span('dm-kicker','Образ сезона'),
          h('h2',null,'Цвет хвои'),h('p',null,'Шерстяной пиджак, светлая рубашка и тёплый акцент терракоты.'),
          button('Посмотреть пиджак →',()=>open(model.products[0]),'dm-text')))),
      div('dm-bottom',span('',demo?'Демо · Прогресс и покупки не сохраняются':'DAYMAYR Boutique · Учебный магазин'),div('dm-links',
        (has(5)||has(14))&&button(span('dm-link',icon('pulse'),'Сервисы'),()=>open('system')),
        button('Этапы',()=>open('steps')),a('#/','Вернуться в курс →'))),
      panel&&h(Drawer,{title,close},message&&div('dm-notice',h('span',{role:'status'},message)),drawer()))
  }
  return {Page,Entry,Result,readLayout,saveLayout,current,useRefresh}
}
