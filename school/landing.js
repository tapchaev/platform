const host = document.getElementById('school')
if (!host.shadowRoot) {
  const template = host.querySelector('template')
  host.attachShadow({mode:'open'}).append(template.content)
}
const root = host.shadowRoot
const $ = sel => root.querySelector(sel)
const icon = id => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'
const status = { open:'Доступно', soon:'Скоро' }
const state = key => '<span class="state ' + key + '">' + status[key] + '</span>'
const courses = [
  {name:'Сети', id:'network', level:'open', at:[27,74],
    about:'Собери сеть своими руками: провод, свитч, роутер, фаервол. Потом закрепи на шести поломках в магазине DAYMAYR Boutique.',
    lab:true},
  {name:'Linux', id:'terminal', level:'open', at:[73,74],
    about:'Подготовь сервер магазина мужской одежды DAYMAYR Boutique к запуску коллекции. Дальше освой Bash, Nginx и мониторинг. Все уроки открыты и бесплатны.',
    modules:window.linuxPath.chapters.map(({id,title,ids})=>({id,title,lessons:ids.length}))},
  {name:'DevOps', id:'devops', level:'soon', at:[13,48],
    about:'Научись проводить изменение от коммита до работающего сервиса и безопасно откатывать неудачный релиз.',
    topics:['Git и проверка изменений','Сборка образов в Docker','Автоматизация тестов и релизов в CI/CD','Мониторинг и откат релиза']},
  {name:'Кибербезопасность', id:'secure', level:'soon', at:[50,54],
    about:'Научись защищать учётные записи, ограничивать права и замечать подозрительные события в журналах сервера.',
    topics:['Пароли и многофакторная аутентификация','Права пользователей и доступ к файлам','Безопасная настройка сервера','Журналы событий и разбор инцидента'],
    quiz:['Что снижает риск входа в аккаунт, если пароль уже утёк?', ['Скрытый логин','Второй фактор входа','Очистка истории браузера'],1,'Для входа потребуется отдельное подтверждение. Скомпрометированный пароль тоже нужно заменить.', 'Нужно дополнительное подтверждение личности при входе.']}
]
const desktop = matchMedia('(min-width:1000px)')
const mobile = matchMedia('(max-width:730px)')
const spots = [[23,74],[77,74],[16,44],[50,56]]
const wideSpots = [[28.6,82.3],[71.4,82.3],[17,52],[50,61.5]]
const spot = i => desktop.matches ? wideSpots[i] : mobile.matches ? spots[i] : courses[i].at
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const tree = $('.tree')
function windLayers() {
  tree.querySelectorAll('img:not(:first-child)').forEach(layer=>layer.remove())
  if (reduced.matches) return
  for (const part of ['crown','west','east']) {
    const layer = tree.firstElementChild.cloneNode()
    layer.className = part
    tree.append(layer)
  }
}
windLayers()
reduced.addEventListener('change',windLayers)

// Coordinates follow the luminous fibers in the 1254 × 1254 artwork.
const leftRoot = 'M186 1066 C233 1032 284 1053 341 1026 S438 1009 473 968'
const rightRoot = 'M1068 1054 C1012 1011 925 1054 873 998 Q850 978 786 961'
const west = leftRoot + ' C510 921 523 916 565 900 S656 882 684 832'
const east = rightRoot + ' C738 941 661 946 672 899 Q690 854 684 832'
const trunk = ' C675 783 619 758 621 704 S652 650 659 612'
const trails = {
  network: leftRoot,
  terminal: rightRoot,
  devops: west + trunk + ' C655 565 590 513 547 504 S450 466 407 481 Q375 493 357 486',
  secure: east + trunk + ' Q653 558 623 545'
}
const map = $('.map')
const wires = $('.wires')
const nodes = $('#nodes')
const hero = $('.hero')
const camera = $('.camera')
const marker = $('.marker')
const tips = []
let selected = -1
let active = -1
function illuminate(i) {
  if (i===active) return
  active = i
  map.classList.toggle('tracing', i>=0)
  courses.forEach((c,j) => {
    wires.children[j].classList.toggle('lit', i===j)
    nodes.children[j].classList.toggle('selected', i===j)
  })
}
nodes.innerHTML = courses.map((c,i) => '<button class="node ' + c.level + '" data-index="' + i + '" aria-haspopup="dialog" aria-label="' + c.name + ', ' + status[c.level] + '">' + icon(c.id) + c.name + '<i class="dot"></i></button>').join('')
function positionNodes() {
  // The wide canvas and the compact tree use different artwork bounds.
  const transform = desktop.matches ? 'scale(.8 .95)' : 'translate(-35 -20) scale(0.85326954)'
  wires.innerHTML = courses.map((course,i) => {
    const [x,y] = spot(i)
    const node = nodes.children[i]
    node.setAttribute('aria-haspopup','dialog')
    node.style.left = x + '%'
    node.style.top = y + '%'
    const strokes = ['aura','vein','core','spark'].map(name =>
      '<path class="'+name+'" pathLength="100" d="'+trails[course.id]+'"/>').join('')
    const radius = mobile.matches ? 6 : 4
    return '<g class="branch '+course.level+(i===active?' lit':'')+'">'+
      '<g class="sap" transform="'+transform+'">'+strokes+'</g>'+
      '<path class="wire"/><g class="end"><circle class="pin" r="'+radius+'"/><circle class="halo" r="'+(radius+5)+'"/></g></g>'
  }).join('')
  // Derive the leaders from the actual endpoints, including for the compact layout.
  for (const [i,group] of [...wires.children].entries()) {
    const line = group.querySelector('.core')
    const tip = line.getPointAtLength(line.getTotalLength()).matrixTransform(line.parentNode.transform.baseVal.consolidate().matrix)
    tips[i] = {x:tip.x/1000, y:tip.y/1000}
    const [x,y] = spot(i)
    const bend = desktop.matches ? '' : ' H'+(x*4+tip.x*.6)
    group.querySelector('.wire').setAttribute('d', 'M'+x*10+' '+y*10+bend+' L'+tip.x+' '+tip.y)
    group.querySelector('.end').setAttribute('transform','translate('+tip.x+' '+tip.y+')')
  }
}
positionNodes()
mobile.addEventListener('change', positionNodes)
desktop.addEventListener('change', positionNodes)
let hovered = -1, focused = -1, touched = -1, touchTimer
function restoreLight() {
  clearTimeout(touchTimer)
  illuminate(selected>=0 ? selected : hovered>=0 ? hovered : focused)
}
function flashRoute(i) {
  clearTimeout(touchTimer)
  illuminate(i)
  touchTimer = setTimeout(restoreLight, 1900)
}
for (const [i,node] of [...nodes.children].entries()) {
  node.onpointerenter = e => {
    if (e.pointerType==='touch') return
    hovered = i
    restoreLight()
  }
  node.onpointerleave = () => {
    if (hovered===i) { hovered = -1; restoreLight() }
  }
  node.onfocus = () => {
    if (!node.matches(':focus-visible')) return
    focused = i
    hovered = -1
    restoreLight()
  }
  node.onblur = () => {
    if (focused===i) { focused = -1; restoreLight() }
  }
  node.onpointerdown = e => {
    if (e.pointerType!=='touch') return
    flashRoute(i)
  }
  node.onpointercancel = restoreLight
}
// Every passed chapter lights one lamp in the crown, from the lower branches to
// the top. Coordinates belong to the same 1254 × 1254 artwork as the branches.
const thoughts = CHAPTER_THOUGHTS
const lamps = [[480,520],[790,475],[968,590],[1108,636],[1060,500],[900,505],[625,325],[490,385],[250,400],[160,330],[330,240],[1090,370],[920,300],[560,215],[715,118]]
const fires = $('.fires')
function lightLamps() {
  const done = window.linuxPath.completedLessons()
  const chapters = window.linuxPath.chapters
  const lit = chapters.filter(c=>c.ids.every(id=>done.has(id)))
  fires.innerHTML = lamps.map(([x,y],i) => {
    const at = 'style="left:'+x/12.54+'%;top:'+y/12.54+'%;--n:'+i+'"'
    return lit.includes(chapters[i])
      ? '<button '+at+' data-lamp="'+i+'" aria-haspopup="dialog" aria-label="Мысль «'+thoughts[i][0]+'», глава '+(i+1)+'"></button>'
      : '<i '+at+'></i>'
  }).join('')
  const n = lit.length, few = n%10>1 && n%10<5 && (n<10||n>20)
  $('#fire-count').textContent = !n ? 'В кроне 15 огней. Каждая пройденная глава зажигает один.' :
    n===15 ? 'Горят все 15 огней. В каждом своя мысль, нажми на любой.' :
    (n===1?'Горит 1 огонь':few?'Горят '+n+' огня':'Горит '+n+' огней')+' из 15. В каждом мысль, нажми на огонь.'
}
function showThought(i,source) {
  returnTo = source
  const c = window.linuxPath.chapters[i]
  $('#all').hidden = true
  info.innerHTML = '<div class="thought-art" style="background-image:var(--ridge-'+(i===0?'foot':i===1?'bridge':'chapter-'+(i+1))+')"></div>'+
    '<p class="thought-from">Глава «'+c.title+'»</p><h2 id="heading">'+thoughts[i][0]+'</h2><p class="thought">'+thoughts[i][1]+'</p>'
  const lamp = source.getBoundingClientRect(), box = map.getBoundingClientRect()
  document.documentElement.style.overflow='hidden'
  dialog.showModal()
  focusTip({x:(lamp.left+lamp.width/2-box.left)/box.width,y:(lamp.top+lamp.height/2-box.top)/box.height})
  dialog.scrollTop=0
  $('#exit').focus({preventScroll:true})
}
const dialog = $('dialog'), info = $('#info')
let returnTo, focusPoint

// Keep the branch tip in the space beside the card, or above the mobile sheet.
// The untransformed map stays in the page so it also gives us the return frame.
function frameBranch() {
  if (!focusPoint || !dialog.open) return
  const {x,y} = focusPoint
  const bounds = map.getBoundingClientRect()
  if (!bounds.width) return
  const stacked = getComputedStyle(dialog).getPropertyValue('--stacked').trim()==='1'
  const card = dialog.getBoundingClientRect()
  const right = dialog.dataset.side==='right'
  const targetX = stacked ? innerWidth/2 : right ? card.left*.47 : card.right+(innerWidth-card.right)*.53
  const targetY = stacked ? (innerHeight-card.height)*.51 : innerHeight*(.31+y*.34)
  const zoom = stacked ? 1.92 : Math.min(2.35,Math.max(1.7,innerWidth/bounds.width))
  const dx = targetX - bounds.left - x*bounds.width*zoom
  const dy = targetY - bounds.top - y*bounds.height*zoom
  camera.style.setProperty('--shot','translate3d('+dx+'px,'+dy+'px,0) scale('+zoom+')')
  marker.style.left = x*100+'%'
  marker.style.top = y*100+'%'
  marker.style.setProperty('--size',(stacked?50:64)/zoom+'px')
}
const resizeFrame = new ResizeObserver(frameBranch)
resizeFrame.observe(map)
resizeFrame.observe(dialog)
window.addEventListener('resize',frameBranch)

function focusBranch(index) {
  selected = index
  hovered = -1
  restoreLight()
  marker.innerHTML = icon(courses[index].id)
  marker.className = 'marker '+courses[index].level
  focusTip(tips[index])
}
function focusTip(point) {
  focusPoint = point
  if (selected<0) {
    marker.innerHTML = ''
    marker.className = 'marker lamp'
  }
  dialog.dataset.side = point.x<.43 ? 'right' : 'left'
  hero.classList.add('framing')
  frameBranch()
  hero.classList.add('zoomed')
}
function releaseBranch() {
  if (!focusPoint) return
  selected = -1
  focusPoint = undefined
  hero.classList.remove('zoomed')
  restoreLight()
  // An interrupted return must never reset a newly opened course.
  Promise.allSettled(camera.getAnimations().map(anim=>anim.finished)).then(()=>{
    if (!focusPoint) hero.classList.remove('framing')
  })
}
function netDone(){
  try{return Object.keys(JSON.parse(localStorage.getItem('cyborg.linux.net.v1'))?.done||{}).map(Number)}catch{return []}
}
function program(c) {
  if(c.lab){
    const passed=netDone()
    const lessons=NET_LESSONS.map(([id,title])=>'<li><a class="link" href="#/net/'+id+'">'+title+'<small>'+(passed.includes(id)?'✓ Пройден':'Открыть')+'</small>'+icon('arrow')+'</a></li>')
    const rows=network.links().map(({title,done,started},i)=>'<li><a class="link" href="#networks/'+(i+1)+'">'+title+'<small>'+(done?'✓ Решена':started?'В работе':'Открыть')+'</small>'+icon('arrow')+'</a></li>')
    return '<div class="program-title"><h3>Курс «Сети руками»</h3><span>'+lessons.length+' уроков</span></div><ol class="program">'+lessons.join('')+'</ol>'+
      '<div class="program-title"><h3>Поломки сети</h3><span>6 поломок</span></div><ol class="program">'+rows.join('')+'</ol>'
  }
  const details = c.modules
    ? c.modules.reduce((total,m)=>total+m.lessons,0)+' уроков'
    : 'Предварительная'
  const rows = c.modules ? c.modules.map(m =>
    '<li><a class="link" href="#/courses/'+m.id+'">'+m.title+'<small>'+window.linuxPath.format(window.linuxPath.talkTime(window.linuxPath.chapters[m.id-1].ids))+'</small>'+icon('arrow')+'</a></li>'
  ) : c.topics.map(topic=>'<li>'+topic+'</li>')
  return '<div class="program-title"><h3>'+(c.modules?'<a href="#/courses">Все 15 глав →</a>':'Программа обучения')+'</h3><span>'+details+'</span></div>'+
    '<ol class="program">'+rows.join('')+'</ol>'
}
function showCourse(index,source) {
  if (!dialog.open) returnTo = source || root.activeElement
  const c = courses[index]
  $('#all').hidden = !c
  if (!c) {
    releaseBranch()
    delete dialog.dataset.side
    info.innerHTML = '<h2 id="heading">Все направления</h2>' + courses.map((item,i) =>
      '<button class="row '+item.level+'" data-index="'+i+'">'+icon(item.id)+item.name+state(item.level)+'</button>').join('')
  } else {
    info.innerHTML = state(c.level)+'<h2 id="heading">'+c.name+'</h2><p>'+c.about+'</p>'+program(c)
    if (c.modules) {
      const start = linuxStart()
      info.innerHTML += '<a class="primary" href="'+start.href+'">'+(start.finished?'К программе':start.continue?'Продолжить обучение':'Начать первый урок')+' '+icon('arrow')+'</a>'
      info.innerHTML += '<a class="lab-link" href="#linux-lab">'+icon('terminal')+'Заявки Амины '+icon('arrow')+'</a>'
    } else if (c.lab) {
      info.innerHTML += '<a class="primary" href="#/net">'+(netDone().length?'Продолжить курс':'Начать с первого урока')+' '+icon('arrow')+'</a>'
      info.innerHTML += '<a class="lab-link" href="#networks">К поломкам сети '+icon('arrow')+'</a>'
    } else if (c.quiz) {
      const [question,answers,right,yes,no] = c.quiz
      info.innerHTML += '<h3>Пробная задача</h3><p>'+question+'</p>' + answers.map(label=>'<button class="choice" aria-pressed="false">'+label+'</button>').join('') + '<p id="answer" role="status"></p>'
      const buttons = info.querySelectorAll('.choice')
      buttons.forEach((button,i)=>button.onclick=()=>{
        buttons.forEach(other=>other.setAttribute('aria-pressed',String(other===button)))
        button.className = 'choice ' + (right===i?'open':'soon')
        $('#answer').textContent = right===i ? 'Верно. '+yes : no
      })
    } else {
      info.innerHTML += '<button class="primary" data-index="1">Начать с Linux '+icon('arrow')+'</button>'
    }
  }
  if (!dialog.open) {
    document.documentElement.style.overflow='hidden'
    dialog.showModal()
  }
  if (c && !desktop.matches) focusBranch(index)
  dialog.scrollTop=0
  $('#exit').focus({preventScroll:true})
}

root.addEventListener('click', event => {
  const target = event.target.closest('button,a')
  if (target?.dataset.act === 'catalog') {
    showCourse(undefined,target)
  }
  if (target?.hasAttribute('data-lamp')) showThought(Number(target.dataset.lamp),target)
  if (target?.hasAttribute('data-index')) {
    const index = Number(target.dataset.index)
    touched = event.pointerType==='touch' && target.classList.contains('node') ? index : -1
    showCourse(index,target)
  }
  if (target?.matches('a[href^="#/"]') && dialog.open) dialog.close()
  // A repeated click on the same anchor fires no hashchange.
  if (target?.matches('a[href="#map"],a[href="#start"]') && location.hash===target.hash) {
    event.preventDefault()
    scrollToSection(target.hash)
  }
})
$('#exit').onclick = () => dialog.close()
dialog.onclick = event => {
  const b = dialog.getBoundingClientRect()
  if(event.target===dialog && (event.clientX<b.left || event.clientX>b.right || event.clientY<b.top || event.clientY>b.bottom)) dialog.close()
}
dialog.onclose = () => {
  if (dialog.open) return
  releaseBranch()
  document.documentElement.style.overflow=''
  returnTo?.focus({preventScroll:true})
  // On phones the course panel covers the roots until it is dismissed.
  if (touched>=0 && document.body.hasAttribute('data-school')) flashRoute(touched)
  touched = -1
}
let touchY
dialog.addEventListener('touchstart',e=>{
  touchY = dialog.scrollTop===0 && e.target.closest('.panel-top,.handle') ? e.touches[0].clientY : null
},{passive:true})
dialog.addEventListener('touchend',e=>{
  if(touchY!=null && e.changedTouches[0].clientY-touchY>72) dialog.close()
  touchY=null
})
// The first command is not a demo. It is step one of lesson one and is saved
// in the lesson's own book, so the lesson continues from the second step.
$('#exercise').onsubmit = e => {
  e.preventDefault()
  const field = $('#command'), history = $('#history')
  const command = field.value.trim().replace(/\s+/g,' ')
  if (!command) return field.focus()
  const right = ['hostname','uname -n','cat /etc/hostname'].includes(command)
  const line = document.createElement('div'), out = document.createElement('div')
  line.textContent = '~ $ ' + command
  if (right) out.textContent = 'photo-server'
  else {
    out.className = 'slip'
    out.textContent = /[а-яё]/i.test(command) ? 'Похоже, включена русская раскладка. Переключи её на английскую и набери ещё раз.' : command.toLowerCase()==='hostname' ? 'Почти. Linux различает большие и маленькие буквы: набери hostname маленькими.' :
      'Такой команды в этом шаге нет. Набери hostname, одним словом.'
  }
  history.replaceChildren(line,out)
  // A mistake stays in the field: fixing one letter teaches more than retyping.
  if (!right) return field.focus()
  field.value = ''
  const key = 'cyborg.linux.first.v1'
  try {
    let book
    try { book = JSON.parse(localStorage.getItem(key)) } catch {}
    if (!book || typeof book!=='object' || Array.isArray(book)) book = {}
    if (!book[1]?.commands?.length) book[1] = {...book[1],commands:[command]}
    book.last = 1
    localStorage.setItem(key,JSON.stringify(book))
  } catch {}
  $('#exercise').hidden = true
  $('#start-won').hidden = false
  $('#start-won h2').focus({preventScroll:true})
  $('#start-won').scrollIntoView({block:'nearest'})
}
function linuxStart(){return window.linuxPath.start()}
prepareLinuxFrame($('#netlab'),$('#linuxlab'))
const network = createInvestigationLab($('#netlab'))
const linuxLab = createInvestigationLab($('#linuxlab'),true)
// The course leaves the time of the nearest cards, see usePlan in review/ui.js.
function cardsToday(){
  try{
    const read=key=>JSON.parse(localStorage.getItem('cyborg.linux.'+key))||{}
    const {daily,times}=read('cards.v1'),{day,n}=read('review-day.v1')
    const left=daily-(day===new Date().toLocaleDateString('sv')?n:0)
    return Math.max(0,Math.min(left,times.filter(t=>t<=Date.now()).length))||0
  }catch{return 0}
}
// The same header as in the course: name, progress and cards for today.
function updateAccount(){
  const name=window.studentDisplay.values().name
  const passed=window.linuxPath.mine().text
  $('.tr-ava').textContent=Array.from(name||'Я')[0].toUpperCase()
  $('.tr-who b').textContent=name||'Кабинет'
  $('.tr-who small').textContent=passed
  $('.tr-me').setAttribute('aria-label','Личный кабинет, пройдено '+passed)
  const due=cardsToday()
  for(const badge of root.querySelectorAll('.tr-due')){
    badge.hidden=!due
    badge.firstElementChild.textContent=due
  }
}
window.addEventListener('storage',e=>{if(e.key==='cyborg.linux.display.v1')updateAccount()})
// A newcomer types the first command. Someone who has already begun sees one
// button that leads to their own next lesson.
function updateStart() {
  lightLamps()
  const start = linuxStart()
  const back = start.continue || start.finished
  $('#start').toggleAttribute('data-back',back)
  // The command typed a moment ago stays on screen with its answer.
  if (!$('#start-won').hidden) return
  $('#start-term').hidden = $('#start-level').hidden = back
  $('#start-back').hidden = !back
  if (!back) return
  const done = window.linuxPath.completedLessons()
  const c = window.linuxPath.chapterOf(Number(start.href.split('/').at(-1)))
  $('#start-title').textContent = start.finished ? 'Ты на вершине' : 'С возвращением'+(window.studentDisplay.values().name?', '+window.studentDisplay.values().name:'')
  $('.start-lead').textContent = start.finished ? 'Все 49 уроков пройдены. Магазин Амины работает на сервере, который ты понимаешь.' :
    window.linuxPath.mine().dev ? 'Linux для разработчика. Пройдено '+window.linuxPath.mine().text+' уроков.' :
    'Глава «'+c.title+'». '+(done.size?'Пройдено '+done.size+' из 49 уроков.':'Первый урок уже начат.')
  $('#start-linux').href = start.href
  $('#start-linux').textContent = start.finished ? 'Открыть весь курс' : (start.begun?'Продолжить урок ':'Начать урок ')+window.linuxPath.number(Number(start.href.split('/').at(-1)))
}
function scrollToSection(hash) {
  const target = {'#map':'#map','#method':'#method'}[hash]
  if (!target) return window.scrollTo(0,0)
  $(target).scrollIntoView()
}
// Two retired screens lead to the pages that replaced them.
function retired(hash) {
  const chapter = hash.match(/^#ridge(?:\/([1-9]|1[0-5]))?$/)
  return chapter ? '#/courses'+(chapter[1]?'/'+chapter[1]:'') : hash==='#tracks' ? '#map' : ''
}
function route() {
  const moved = retired(location.hash)
  if (moved) return location.replace(moved)
  const netMatch=location.hash.match(/^#networks(?:\/([1-6]))?$/)
  const lab = !!netMatch
  const match=location.hash.match(/^#linux-lab(?:\/([1-6]))?$/)
  const linux=!!match
  host.toggleAttribute('in-lab',lab||linux)
  // Over the painting the header is transparent, over a trainer it is a bar.
  $('.tr-head').classList.toggle('tr-over',!lab&&!linux)
  network.show(lab,Number(netMatch?.[1]))
  linuxLab.show(linux,Number(match?.[1]))
  const school = !location.hash.startsWith('#/')
  if (school) {
    updateAccount()
    updateStart()
  }
  document.body.toggleAttribute('data-school',school)
  document.title = !school&&window.linuxPath?.screenTitle?window.linuxPath.screenTitle(...location.hash.slice(1).split('?'))+' — Linux':location.hash.startsWith('#/shop')?'DAYMAYR Boutique · Учебный магазин':linux?'Заявки Амины — Linux':lab?'Сети · DAYMAYR Boutique — CyberObarg':school?'CyberObarg — школа инженеров':'CyberObarg Linux'
  if (dialog.open) dialog.close()
  scrollToSection(location.hash)
}
route()
// After erasing or signing out the student sees that it worked.
try {
  const note = {erased:'Готово. Имя и прогресс стёрты из этого браузера.',left:'Готово. Прогресс сохранён в аккаунте, в этом браузере его больше нет.'}[sessionStorage.getItem('cyborg.note')]
  if (note) {
    sessionStorage.removeItem('cyborg.note')
    $('#start-note').textContent = note
    $('#start-note').hidden = false
    window.addEventListener('load',()=>{window.scrollTo({top:0,behavior:'instant'});history.scrollRestoration='auto'},{once:true})
  }
} catch {}
// On a slow line the field is on screen before this script. Its answer waits here.
if ($('#exercise').dataset.early) {
  delete $('#exercise').dataset.early
  $('#exercise button').textContent = 'Выполнить'
  if (!$('#start-term').hidden) $('#exercise').requestSubmit()
}
window.addEventListener('hashchange',route)
// The path merges another tab's progress first; the page must not lose focus.
window.addEventListener('storage',e=>{
  if(e.key&&!/^cyborg\.linux\.(?:path\.|first\.|vbox\.(?:last|earned)\.)/.test(e.key))return
  setTimeout(()=>{if(!location.hash.startsWith('#/')&&!fires.contains(root.activeElement)){updateAccount();updateStart()}})
})
