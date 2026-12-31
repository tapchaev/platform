// An example is a read-only illustration. Only a VM report can unlock feedback or earn credit.
function createIndependentExam(React){
  const {createElement:h,Fragment,useState}=React
  function Inputs({task,recover}){
    const {id}=task
    const {brief}=ox[id]
    if(id===4){
      const [setup,enter]=Array.from(brief.matchAll(/^bash\n(.+(?:\n.+)*)/gm),m=>m[1])
      return h('div',{className:'sh-first'},
        h('p',null,'На linux-01 войди как student и вставь весь блок. Он откроет ~/project_catalog и добавит только недостающие файлы. Уже разложенные файлы останутся на месте.'),
        recover&&h('p',null,'Если подпись неверная, сначала дай снимку свободное имя, например photo1-old.jpg. Повтори блок и переложи новый снимок из project_catalog. Если заменил первый снимок, заново подготовь обложку.'),
        h(bx,{value:setup+'\n'+enter}))
    }
    if(id===42){
      const data=Array.from(brief.matchAll(/^cat > data\/raw\/(metrics\.txt|events\.log) << 'EOF'\n([\s\S]*?)\nEOF$/gm)).slice(0,2)
      return h('details',null,h('summary',null,'Исходные метрики и события'),...data.map(([,file,lines])=>
        h('div',{key:file},h('code',null,'data/raw/'+file),h(bx,{value:lines}))))
    }
    return null
  }
  // The folders are shelves. Every file has a place, and the check lights the places up,
  // so the layout, the conditions and the result are one picture.
  function Shelves({checks,report}){
    const total=Object.keys(checks).length,failed=!report?null:report.passed===total?[]:Array.isArray(report.failed)?report.failed:null
    const state=key=>!failed?'wait':failed.includes(key)?'miss':'pass'
    const bad=Array.isArray(report?.badPhotos)?report.badPhotos.filter(n=>[1,2,3].includes(n)):[]
    const word={wait:'место свободно',pass:'на месте',miss:'нужно исправить',check:'проверь'}
    function file(name,key,photo,number){
      let status=state(key)
      if(status==='miss'&&(key==='assets'||key==='html'))status='check'
      if(key==='photos'&&status==='miss')status=!bad.length?'check':bad.includes(number)?'miss':'pass'
      return h('li',{key:name,'data-state':status,'data-photo':photo,'data-check':key},name,h('span',{className:'sh-say'},': '+word[status]))
    }
    const row=(name,...files)=>h('div',{className:'sh-row'},h('b',null,name),h('ul',{'aria-label':'Папка '+name},...files))
    return h('section',{className:'sh'},
      h('h3',null,'Разложи их по папкам',failed&&h('span',null,'готово ',report.passed,' из ',total)),
      h('p',{className:'sh-rule','data-check':'moved','data-state':state('moved')},
        'Перенеси все восемь файлов. В самой project_catalog их остаться не должно.'),
      h('p',{className:'sh-rule'},'Для обложки создай отдельную копию photo1.jpg под именем preview.jpg.'),
      h('div',{className:'sh-two'},row('css',file('style.css','assets')),row('js',file('script.js','assets'))),
      state('assets')==='miss'&&h('p',{className:'sh-rule'},'У style.css и script.js общая проверка. Сверь, в какой папке лежит каждый файл.'),
      row('images',file('photo1.jpg','photos','jacket',1),file('photo2.png','photos','shirt',2),file('photo3.gif','photos','scarf',3)),
      state('photos')==='miss'&&h('p',{className:'sh-rule'},'Проверь имена и подписи в images. По порядку должны быть пиджак, рубашка и шарф. Если все три снимка из старого урока пустые, оставь их как есть.'),
      row('catalog',file('index.html','html'),file('about.html','html'),file('contacts.html','html'),file('preview.jpg','copy','cover')),
      state('html')==='miss'&&h('p',{className:'sh-rule'},'У трёх HTML-файлов общая проверка. Сверь их имена в папке catalog.'))
  }
  function Criteria({checks,report}){
    const entries=Object.entries(checks)
    const full=report?.passed===entries.length
    const missing=Array.isArray(report?.failed)?report.failed:null
    return h('section',{className:'lp-criteria'},
      h('h3',null,report?'Результат проверки':'Что проверяется',h('span',null,report?report.passed+' из '+entries.length:entries.length)),
      h('ul',null,...entries.map(([key,text])=>{
        const state=full?'pass':!missing?'wait':missing.includes(key)?'miss':'pass'
        const status={pass:'Выполнено',miss:'Нужно исправить',wait:'Критерий'}[state]
        return h('li',{key,'data-check':key,'data-state':state},h('b',{'aria-label':status,role:'img'},{pass:'✓',miss:'!',wait:'○'}[state]),text)
      })))
  }
  function Example(){
    const [fixed,show]=useState(false)
    const [params,update]=I_()
    const {checks}=labCards.find(c=>c.lesson===4)
    function back(){
      const next=new URLSearchParams(params)
      next.delete('sample')
      update(next,{replace:true,preventScrollReset:true})
    }
    const report=fixed?{passed:5,failed:[]}:{passed:4,failed:['copy']}
    return h('section',{className:'lp-example','aria-label':'Пример проверки'},
      h('div',{className:'lp-example-bar'},
        h('strong',null,'Пример проверки · без зачёта'),
        h('button',{type:'button',onClick:back},'К своему заданию →')),
      h('div',{className:'vm-brief'},
        h('h2',null,'Запрос Амины'),
        h('p',{className:'lp-request'},ox[4].homework.request),
        h(Criteria,{checks,report})),
      h('div',{className:'lp-example-result'},
        h('h3',null,'Пример вывода терминала'),
        h('pre',null,'$ ls images/\nphoto1.jpg  photo2.png  photo3.gif\n\n$ ls -F catalog/\nabout.html  contacts.html  index.html  preview.jpg'+(fixed?'':'@')),
        h('div',{'aria-live':'polite'},
          h('strong',null,fixed?'5 из 5 · Обложка готова':'4 из 5 · Проверь обложку'),
          h('p',null,fixed?'Теперь у дизайнера есть оригинал, а у Амины — отдельная копия. Содержимое обоих файлов совпадает.':'У preview.jpg стоит знак @. Это ссылка. В этом задании для обложки нужен отдельный файл с тем же содержимым, что и у photo1.jpg.')),
        h('button',{type:'button',onClick:()=>show(!fixed)},fixed?'Показать ошибку':'Показать после исправления →'),
        h('p',null,'В этом примере команды не выполняются. Файлы на сервере и твой результат остаются без изменений.')))
  }
  function Exam({task,card,receipt,passed,local}){
    const {id}=task
    const [params,update]=I_()
    const [study,toggle]=useState(false)
    const own=receipt&&!receipt.example?receipt:null
    function preview(){
      const next=new URLSearchParams(params)
      next.set('sample','1')
      update(next,{replace:true,preventScrollReset:true})
    }
    const button=(label,action)=>h('button',{type:'button',className:'lp-brief-link',onClick:action},label)
    if(study)return h(Fragment,null,button('← К условиям зачёта',()=>toggle(false)),h(studioUI.Practice,{id}))
    if(id===4)return h('div',{className:'sp sp-practice lp-exam','data-lesson':id},
      !passed&&(!own||own.passed===0)?h(Inputs,{task,recover:!!own}):
        h('details',{className:'vm-recap'},h('summary',null,'Вернуть недостающие файлы'),h(Inputs,{task,recover:true})),
      passed&&own&&own.passed<own.total&&h('p',{className:'lp-hint'},'Прежний зачёт сохранён. Ниже результат последней попытки.'),
      h(Shelves,{checks:card.checks,report:own}),
      h('div',{className:'sh-more'},
        button('Разобрать вместе с Асланом',()=>toggle(true)),
        button('Как выглядит проверка',preview)),
      h(studioUI.Archive,{work:ox[id].homework}))
    return h('div',{className:'sp sp-practice lp-exam','data-lesson':id},
      (id===36||id===48)&&h(studioUI.Preparation,{id}),
      ...task.conditions.map((text,key)=>h('p',{key},text)),
      h(Inputs,{task}),h(courseLab.Practice,{id}),
      h(Criteria,{checks:card.checks,report:own}),
      h('p',{className:'lp-hint'},passed?'Зачёт сохранён. Повторные попытки его не отменят.':
        own?'Исправь отмеченные пункты и нажми «Проверить ещё раз». Число попыток не ограничено.':
        'Выполни задание на своём сервере и нажми «Проверить работу». Для зачёта нужны все пункты. Число попыток не ограничено.'),
      (own||passed||receipt?.example)&&button('Разобрать с Асланом',()=>toggle(true)),
      !receipt&&!passed&&!local&&button('Сначала вместе с Асланом',()=>toggle(true)))
  }
  return {Exam,Example}
}
