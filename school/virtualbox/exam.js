// An example is a read-only illustration. Only a VM report can unlock feedback or earn credit.
function createIndependentExam(React){
  const {createElement:h,Fragment,useState}=React
  function Inputs({task}){
    const {id}=task
    const {homework,brief}=ox[id]
    if(id===4){
      const start=brief.match(/^bash\n(.+(?:\n.+)*)/m)[1]
      return h(Fragment,null,
        h('details',null,h('summary',null,'Как должны лежать файлы'),h('pre',{tabIndex:0},homework.tree)),
        h('details',null,h('summary',null,'Исходные файлы'),
          h('p',null,'При первом запуске подготовь восемь пустых файлов в терминале linux-01. Если уже начал раскладывать их, пропусти этот шаг.'),h(bx,{value:start})))
    }
    if(id===42){
      const data=Array.from(brief.matchAll(/^cat > data\/raw\/(metrics\.txt|events\.log) << 'EOF'\n([\s\S]*?)\nEOF$/gm)).slice(0,2)
      return h('details',null,h('summary',null,'Исходные метрики и события'),...data.map(([,file,lines])=>
        h('div',{key:file},h('code',null,'data/raw/'+file),h(bx,{value:lines}))))
    }
    return null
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
        h('p',null,'В этом примере команды не выполняются. Файлы на ВМ и твой результат остаются без изменений.')))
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
    return h('div',{className:'sp sp-practice lp-exam','data-lesson':id},
      ...task.conditions.map((text,key)=>h('p',{key},text)),
      h(Inputs,{task}),h(courseLab.Practice,{id}),
      h(Criteria,{checks:card.checks,report:own}),
      h('p',{className:'lp-hint'},passed?'Зачёт сохранён. Повторные попытки его не отменят.':
        own?'Исправь отмеченные пункты и нажми «Проверить работу» ещё раз. Число попыток не ограничено.':
        'Выполни задание на своей ВМ и нажми «Проверить работу». Для зачёта нужны все пункты. Число попыток не ограничено.'),
      (own||passed||receipt?.example)&&button('Разобрать с Асланом',()=>toggle(true)),
      !receipt&&!passed&&!local&&button('Посмотреть учебный разбор без зачёта',()=>toggle(true)),
      id===4&&h(Fragment,null,
        button('Пример проверки',preview),
        (own||passed)&&h('a',{className:'lp-brief-link',href:'#/lesson/3?practice=1'},'Повторить тренировку →'),
        h(studioUI.Archive,{work:ox[id].homework})))
  }
  return {Exam,Example}
}
