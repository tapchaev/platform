// Pure model embedded in the offline course. No grading or network calls.
export function createShopModel(chapters){
  const products=[
    ['Шерстяной пиджак','Хвойный','Итальянская шерсть, мягкое плечо и два накладных кармана.',18900,2],
    ['Хлопковая рубашка','Слоновая кость','Плотный хлопок с гладким переплетением. Прямой крой и открытый воротник.',6200,3],
    ['Кашемировый шарф','Терракота','Мягкий шарф с короткой бахромой. Длина 180 см, ширина 32 см.',5500,6],
    ['Пальто из шерсти','Верблюжий','Однобортное пальто с широким лацканом и двумя боковыми карманами.',24900,10],
    ['Свитер с косами','Оливковый','Объёмная вязка из мериноса. Круглый ворот и широкая резинка на манжетах.',8900,11],
    ['Кожаные лоферы','Коньячный','Гладкая кожа, ручной шов по мысу и тонкая подошва.',12500,11]
  ].map(([name,color,description,price,stage],id)=>({
    id,name,color,description,price,stage,
    sizes:id===2?['Единый']:id===5?['40','41','42','43','44']:['S','M','L','XL']
  }))
  const effects=[
    'Появятся названия, цены и макет каталога.',
    'Вернётся цветная обложка с пиджаком.',
    'Покупателям откроется фото рубашки.',
    'Запустится веб-сервер. Заработает корзина.',
    'Можно будет читать журнал запросов витрины.',
    'На витрине появится кашемировый шарф.',
    'Будут видны остатки для каждого размера.',
    'Можно будет сохранить и восстановить копию корзины.',
    'Начнётся распродажа со скидкой 20% на пиджак.',
    'После загрузки коллекции появится пальто.',
    'В каталог войдут свитер и лоферы.',
    'Откроется второй пункт самовывоза.',
    'В магазине появится почта с уведомлениями о заказах.',
    'Можно будет проверять состояние витрины и служб.',
    'Откроется оформление учебных заказов.'
  ]
  const outcomes=[
    'Макет собран. В каталоге появились цены.',
    'Обложка загружается. Пиджак виден покупателям.',
    'Права исправлены. Теперь покупатели видят рубашку.',
    'Nginx запущен. Выбери размер и положи товар в корзину.',
    'Открой товар и найди запрос картинки в журнале.',
    'Опубликована новая версия каталога с шарфом.',
    'В карточке товара можно проверить остаток по размеру.',
    'Сохрани копию корзины, удали товар и верни его из копии.',
    'Стартовала распродажа. Проверь скидку на пиджак в корзине.',
    'На диске снова есть место. Загрузилось новое пальто.',
    'Хранилище расширено. Добавились свитер и лоферы.',
    'Для самовывоза доступен второй бутик.',
    'После заказа в магазине останется письмо о готовности.',
    'Мониторинг показывает состояние четырёх сервисов.',
    'Выбери товар и оформи учебный заказ без оплаты.'
  ]
  const order=chapters.flatMap(c=>c.ids)
  const early=['Подключись к серверу магазина.','Создай папку для каталога.','Подготовь файлы проекта.','Собери макет витрины.']
  const changes=['Сервер photo-server на связи.','Папка ~/sites/catalog/images создана.','Файлы проекта готовы к публикации.']
  const layoutKey='cyborg.linux.preview.v1'
  const dirs=['css','js','images','images','images','catalog','catalog','catalog']
  const files=['style.css','script.js','photo1.jpg','photo2.png','photo3.gif','index.html','about.html','contacts.html']
  const matches=layout=>files.filter((f,i)=>layout?.[f]===dirs[i]).length
  function state(history,solved,layout={},demo=null){
    const sample=Number.isInteger(demo)
    const lessons=new Set(history.map(e=>e.id))
    const done=id=>sample?chapters.find(c=>c.ids.includes(id)).id<=demo:lessons.has(id)
    const built=!sample&&layout.copy===true&&matches(layout)===files.length
    const steps=chapters.map(({id,title,ids,ticket})=>{
      const pending=ids.find(i=>!done(i))
      const fixed=ticket&&(sample?id<=demo:!!solved(ticket))
      // An incident has its own visitor check. A self-mark on Ubuntu is never a substitute.
      let ready=!pending
      if(id===1)ready=done(4)||built
      if(ticket)ready=fixed&&(id!==15||!pending)
      const needsLab=ticket&&!fixed&&(!pending||id!==15)
      const task=ready?'Открыто':needsLab?'Заявка '+ticket:'Урок '+(order.indexOf(pending)+1)
      const href=ready?'#/courses/'+id:needsLab?'#linux-lab/'+ticket:'#/lesson/'+pending
      return {id,title,ready,task,href,effect:ready?outcomes[id-1]:effects[id-1],remaining:ids.filter(i=>!done(i)).length}
    })
    const has=id=>!!steps[id-1].ready
    const next=steps.find(s=>!s.ready)
    const count=steps.filter(s=>s.ready).length
    const started=has(1)||[2,3,4,6,9,10,11,15].some(has)
    const earlyIndex=[1,2,3,4].find(i=>!done(i))||4
    const status=has(4)?(has(15)?'Принимаем заказы':'Сайт работает'):
      started?'Предпросмотр':done(3)?'Файлы готовы':done(2)?'Каталог создан':done(1)?'photo-server на связи':'До открытия'
    const note=next?.id===1?early[earlyIndex-1]:next?.effect
    const available=p=>has(p.stage)
    const items=products.filter(p=>available(p)||p.id<3)
    return {steps,has,done,next,note,count,started,status,available,items,
      price:p=>p.id===0&&has(9)?p.price*0.8:p.price}
  }
  const keyOf=(p,size)=>p.id+'-'+size
  function lines(bag={}){
    return products.flatMap(p=>p.sizes.flatMap(size=>{
      const key=keyOf(p,size),qty=bag?.[key]
      return Number.isInteger(qty)&&qty>0?[{key,p,size,qty}]:[]
    }))
  }
  const stock=(sold,p,size)=>Math.max(0,(p.sizes.indexOf(size)===1?3:2)-(sold[keyOf(p,size)]||0))
  function cleanBag(obj,sold={}){
    const bag={}
    for(const {key,p,size,qty} of lines(obj)){
      const n=Math.min(qty,stock(sold,p,size))
      if(n>0)bag[key]=n
    }
    return bag
  }
  function sale(s,bag,sold,branch){
    const rows=lines(bag)
    if(!s.has(15)||!s.has(4)||!rows.length||![0,1].includes(branch)||(branch===1&&!s.has(12)))return null
    const after={...sold}
    let total=0
    for(const {key,p,size,qty} of rows){
      if(!s.available(p)||qty>stock(sold,p,size))return null
      after[key]=(after[key]||0)+qty
      total+=s.price(p)*qty
    }
    return {sold:after,total}
  }
  return {products,state,layoutKey,dirs,files,matches,changes,keyOf,stock,lines,cleanBag,sale}
}
