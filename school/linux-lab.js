// Linux shares the ticket journal, two-step hints and evidence form with Networks.
function prepareLinuxFrame(source,target){
  const copy=source.querySelector('template').content.cloneNode(true)
  const template=target.querySelector('template')
  const parts=template.content
  copy.querySelector('.board').replaceWith(parts)
  copy.querySelector('.kicker b').textContent='Заявки Амины'
  copy.querySelector('#tickets span').textContent='Все заявки'
  copy.querySelector('#tickets').insertAdjacentHTML('beforebegin','<button id="tour" aria-haspopup="dialog">Я с нуля</button>')
  copy.querySelector('.cap h2').innerHTML='<svg class="ico"><use href="#angle"/></svg>photo-server'
  copy.querySelector('#inspect').setAttribute('aria-label','Проверки на сервере')
  copy.querySelector('#shell').placeholder='Введи команду или help'
  template.content.append(copy)
}
function linuxExtras({$,open,active,action,esc,stand,currentIndex}){
  const {tools,devices,root,views}=stand
  const domains={
    client:'Проверь, что видит клиент и к какому серверу ты подключён.',
    files:'Сравни файлы проекта с тем, что запрашивает сайт.',
    access:'Проверь, от чьего имени сайт читает фотографии и что ему разрешено.',
    service:'Служба gallery показывает фотографии товаров. Здесь доступны её состояние, события и настройки.',
    disk:'При экспорте снимков нужен свободный объём. Сравни место на диске и размер папок.'
  }
  function inspect(selected){
    const s=active()
    for(const el of docButtons()){
      el.setAttribute('aria-pressed',String(selected===el.dataset.host))
      el.dataset.seen=devices[el.dataset.host].some(k=>s.observed[k])?'true':'false'
    }
    $('.node-info').textContent=domains[selected]
    $('#inspect').innerHTML=devices[selected].map(id=>'<button data-test="'+id+'" title="'+esc(tools[id][2])+'">'+(id==='manifest'?'Какой файл ищет сайт':id==='images'?'Файлы в images':tools[id][0])+'</button>').join('')
    $('form label').textContent='student:'+ (s.cwd===root?'catalog':'images')+'$'
  }
  function docButtons(){return $('.linux-tools').querySelectorAll('button')}
  function preview(s,i){
    const mode=s.view?.mode||['missing','denied','offline','v1','v1','offline'][i]
    $('#source').textContent=s.view?'Проверка сайта':'От клиента'
    $('.photo').className='photo '+(mode==='v1'?'':mode==='v2'?'fresh':'failed')
    $('#collection').textContent=views[mode][0]
    $('#version').textContent=views[mode][1]
  }
  function interpret(){
    const event=active().history.at(-1)
    if(!event?.id)return
    open('Как читать результат','<pre>$ '+esc(event.cmd)+'\n'+esc(event.text)+'</pre><p>'+esc(tools[event.id][2])+'</p>'+
      '<p>Сформулируй, что удалось установить. Какая ещё проверка поможет исключить другое объяснение?</p>'+action('back','К проверкам'),'explain')
  }
  const lessons=[
    ['Что такое терминал?','Терминал принимает текстовые команды и показывает ответ. Символ $ уже стоит перед строкой ввода. Здесь всё происходит в симуляторе.','hostname','photo-server','Имя машины совпадает с заявкой. Теперь выясним, где лежат файлы.'],
    ['Где мы находимся?','Каталог — это папка. Команда pwd печатает полный путь от корня / до текущей папки.','pwd','/home/student/sites/demo','Последняя часть пути — имя папки demo. Это учебная копия.'],
    ['Что лежит в папке?','Команда ls показывает имена файлов и папок. В примере папка с фотографиями отмечена символом /.','ls -F','images/   catalog.txt','В файле catalog.txt записано имя обложки. Прочитаем его.'],
    ['Как прочитать файл?','cat показывает текст файла. Аргумент после пробела указывает, какой файл нужен.','cat catalog.txt','images/coat.jpg','Теперь известно, что запрашивает сайт. Проверим, есть ли такой снимок.']
  ]
  function tour(step=0){
    const title='Разминка · '+(step+1)+' из 5'
    if(step===4){
      open(title,'<h3>Какой вывод можно сделать?</h3><pre>$ cat catalog.txt\nimages/coat.jpg\n$ ls images\nshirt.jpg</pre><p>Сайт ищет обложку в папке images. Что доказали эти две команды?</p>'+
        '<div class="mini"><button data-quiz="disk">Диск заполнен</button><button data-quiz="file">В папке нет coat.jpg</button><button data-quiz="web">Служба остановлена</button></div><div role="status" id="quizResult"></div>','tour')
      return
    }
    const [label,body,cmd]=lessons[step]
    open(title,'<h3>'+label+'</h3><p>'+body+'</p><div id="sample">'+action('demo','Выполнить '+cmd)+'</div>'+
      '<a class="lesson-link" href="#/lesson/1">К первому уроку Linux →</a>','tour')
    $('#demo').onclick=()=>{
      const [,,,out,why]=lessons[step]
      $('#sample').innerHTML='<pre>$ '+cmd+'\n'+out+'</pre><p>'+why+'</p>'+action('more',step===3?'Проверить себя':'Дальше')
      $('#more').onclick=()=>tour(step+1)
      $('#more').focus()
    }
  }
  function quiz(choice){
    const good=choice==='file'
    $('#quizResult').innerHTML=good?'<p>Верно. Имя в заказе и имя в папке разные. На основной площадке выбери раздел и проверку или введи команду. В журнале отметь два доказательства, предложи исправление и снова зайди на сайт.</p>'+action('back','К своей заявке'):
      '<p class="result">По списку файлов нельзя судить о '+(choice==='disk'?'месте на диске':'работе службы')+'. Сравни имя в catalog.txt с выводом ls.</p>'
    if(good&&currentIndex()===0)$('#quizResult p').textContent='Верно. Имена разные. Вернись к заявке и проверь свою догадку в терминале.'
    if(good)$('#back').focus()
  }
  const topics=[
    ['Путь и имя файла','Путь описывает, где искать объект. Имя после последней косой черты — сам файл. В учебной системе буквы разного регистра обозначают разные имена.',
      '$ pwd\n/home/student/demo\n$ ls covers\nCoat.jpg','Какой путь у показанного снимка?',
      ['covers/coat.jpg','covers/Coat.jpg'],1,'Заглавная C входит в имя. Относительный путь начинается от текущей папки.'],
    ['Кто читает файл','В Linux у файла есть владелец, группа и остальные. Пропусти первый символ типа файла. Затем читай три тройки прав подряд. Буква r разрешает чтение, w — запись, x — исполнение.',
      '$ ls -l\n-rw-r----- 1 anna editors 811 Jul 1 08:15 price.txt','Халим состоит в группе editors. Что он может делать с price.txt?',
      ['Только читать','Читать и менять'],0,'Вторая тройка r-- относится к группе editors. Право записи есть только у владельца anna.'],
    ['Жизнь службы','Служба — программа, которая работает в фоне. У неё есть текущее состояние и отдельная настройка автозапуска при загрузке компьютера.',
      '$ systemctl status print\nLoaded: loaded (enabled)\nActive: inactive (dead)','Работает ли печать прямо сейчас?',
      ['Да, она включена','Нет, служба остановлена'],1,'enabled относится к будущей загрузке. Текущее состояние показано в строке Active.'],
    ['Разделы и каталоги','Диск хранит файлы. df показывает, сколько осталось на разделе. du помогает найти крупные папки. Перед очисткой нужно отличить оригиналы от воспроизводимых копий.',
      '$ df -h .\nSize  Used  Avail\n10G   9G    1G','Хватит ли места для одной новой копии размером 2 ГБ?',
      ['Нет','Да'],0,'Avail показывает 1 ГБ свободного места. Размер всего раздела здесь 10 ГБ.'],
    ['Откуда сайт берёт файлы','Рабочая папка пользователя и каталог публикации службы могут различаться. Сравни полный путь, настройки и версию, которую действительно видит посетитель.',
      '$ pwd\n/srv/draft\n$ cat /etc/demo.conf\nROOT=/srv/live','Из какой папки эта служба читает сайт после загрузки настроек?',
      ['/srv/draft','/srv/live'],1,'pwd отвечает на вопрос о терминале. ROOT отвечает на вопрос об этой учебной службе.'],
    ['Повторная проверка','После каждого изменения воспроизведи жалобу. Изменившийся симптом помогает отделить одну причину от другой.',
      'До правки · нет ответа\nПосле правки · HTTP 200, версия v1\nЗаказчик ожидает v2','Можно ли закрыть такую заявку?',
      ['Да, есть HTTP 200','Нет, версия не та'],1,'Доступность — один из критериев. Клиенту важно и содержимое.']
  ]
  function concept(){
    const [title,body,sample,question,answers,right,why]=topics[currentIndex()]
    open(title,'<p>'+body+'</p><pre>'+esc(sample)+'</pre><p>'+question+'</p><div class="mini">'+
      answers.map((a,i)=>'<button data-answer="'+i+'">'+a+'</button>').join('')+
      '</div><div role="status" id="feedback"></div>'+action('back','К проверкам'),'concept')
    for(const button of $('#content').querySelectorAll('[data-answer]')){
      button.onclick=()=>{
        $('#feedback').innerHTML='<p>'+(Number(button.dataset.answer)===right?'Верно. ':'Проверь ещё раз. ')+why+'</p>'
      }
    }
  }
  function firstCase(error){
    const s=active(),first=currentIndex()===0
    const main=$('main')
    main.classList.toggle('first-case',first)
    const guide=$('#case-guide')
    guide.replaceChildren()
    const consolePanel=$('.console')
    consolePanel.hidden=false
    consolePanel.querySelector("form").hidden=false
    $('#shell').placeholder=first?'Введи команду':'Введи команду или help'
    $('#help').hidden=first&&s.done
    if(!first)return
    const started=s.started||s.history.length>0, fixed=!!s.fixes.length
    const pair=stand.coverPair(s)
    const stage=s.done?3:fixed?2:pair?1:0
    const labels=['Найди причину','Исправь','Проверь сайт']
    const prompt=[
      'Проверь в терминале, почему сайт не показывает обложку. Две подходящие проверки я отмечу сам.',
      'Я отметил две проверки. Сравни вывод и внеси правку через терминал или форму.',
      'Файл переименован. Обнови сайт и проверь, видит ли Амина обложку.',
      'Амина видит осеннюю коллекцию. Заявка закрыта!'
    ][stage]
    consolePanel.hidden=!started
    main.dataset.stage=started?String(stage):'start'
    guide.innerHTML='<ol>'+labels.map((label,i)=>'<li '+(stage===i?'aria-current="step"':'')+'><span>'+(i<stage?'✓':i+1)+'</span>'+label+'</li>').join('')+'</ol>'+
      '<h3>Аслан</h3><p>'+(started?prompt:'Вернём на витрину обложку осенней коллекции DAYMAYR. Ты работаешь на учебной копии сервера. Если застрянешь, открой подсказку.')+'</p>'+
      (!started?action('begin','Начать диагностику →'):s.done?'<div class="case-links">'+action('report','Разбор решения')+'<button id="next">Следующая заявка →</button></div>':
        '<div class="case-links"><button id="journal">Журнал · '+s.tests+'</button>'+
        (s.history.at(-1)?.id?'<button id="interpret">Разобрать вывод</button>':'')+
        '<button id="concept">Пример по теме</button></div>')
    $('#summary').innerHTML='<div class="row steps"><span>Заявка № 01</span><small>'+(!started?'Новая':s.done?'Решена':fixed?'Проверка':pair?'Исправление':'Диагностика')+'</small></div><h3>Витрина DAYMAYR</h3>'
    if(fixed&&!s.done)$('#source').textContent='До исправления'
    if(s.done)$('#source').textContent='HTTP 200'
    $('#task').innerHTML=(s.done?'<p class="case-success">✓ Обложка на месте · версия 2</p><a href="#/shop">Открыть магазин →</a>':
      !started?'<p>Покупатели видят ошибку вместо обложки коллекции.</p>':
      '<button class="'+(fixed?'primary':'case-refresh')+'" data-test="client">↻ Обновить сайт</button>')+
      (started&&!fixed?'<button id="diagnose" class="tip">Исправить через форму</button>':'')
    if(!s.history.length&&!error)$('#output').textContent='# Симулятор Linux · photo-server\nВведи команду и нажми Enter. Забыл команду? Открой справочник.'
    consolePanel.querySelector('form').hidden=s.done
    $('#output').scrollTop=$('#output').scrollHeight
  }
  return {inspect,preview,interpret,tour,quiz,concept,firstCase}
}
