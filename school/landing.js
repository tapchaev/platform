const host = document.getElementById('school')
if (!host.shadowRoot) {
  const template = host.querySelector('template')
  host.attachShadow({mode:'open'}).append(template.content)
}
const root = host.shadowRoot
const $ = sel => root.querySelector(sel)
const icon = id => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'
const status = { open:'Доступно', soon:'Скоро', future:'В планах' }
const state = key => '<span class="state ' + key + '">' + status[key] + '</span>'
const courses = [
  {name:'Сети', id:'network', level:'open', at:[27,74],
    about:'Шесть заявок от DAYMAYR Boutique. Проверь сеть, найди причину сбоя и убедись, что покупатели видят новую коллекцию.',
    topics:['IP-адреса и маски подсетей','Маршруты и шлюзы','DNS, TCP и HTTP','Диагностика сетевых сбоев'],
    lab:true},
  {name:'Linux', id:'terminal', level:'open', at:[73,74],
    about:'Подготовь сервер магазина мужской одежды DAYMAYR Boutique к запуску коллекции. Дальше освой Bash, Nginx и мониторинг. Первые три урока доступны бесплатно.',
    modules:window.linuxPath.chapters.map(({id,title,ids})=>({id,title,lessons:ids.length}))},
  {name:'DevOps', id:'devops', level:'soon', at:[13,48],
    about:'Научись проводить изменение от коммита до работающего сервиса и безопасно откатывать неудачный релиз.',
    topics:['Git и проверка изменений','Сборка образов в Docker','Автоматизация тестов и релизов в CI/CD','Мониторинг и откат релиза']},
  {name:'Кибербезопасность', id:'secure', level:'open', at:[50,54],
    about:'Научись защищать учётные записи, ограничивать права и замечать подозрительные события в журналах сервера.',
    topics:['Пароли и многофакторная аутентификация','Права пользователей и доступ к файлам','Безопасная настройка сервера','Журналы событий и разбор инцидента'],
    quiz:['Что снижает риск входа в аккаунт, если пароль уже утёк?', ['Скрытый логин','Второй фактор входа','Очистка истории браузера'],1,'Для входа потребуется отдельное подтверждение. Скомпрометированный пароль тоже нужно заменить.', 'Нужно дополнительное подтверждение личности при входе.']},
  {name:'DevSecOps', id:'devsecops', level:'future', at:[86,48],
    about:'Встрой проверки безопасности в процесс разработки, чтобы команда замечала проблемы до развёртывания.',
    topics:['Моделирование угроз','Проверка зависимостей и образов','Хранение и ротация секретов','Политики безопасности в CI/CD']},
  {name:'ML', id:'ml', level:'future', at:[24,25],
    about:'Построй первую модель машинного обучения и оцени, насколько хорошо она работает на новых данных.',
    topics:['Подготовка и анализ данных','Разделение выборки для обучения и теста','Обучение первой модели','Метрики качества и анализ ошибок']},
  {name:'MLOps', id:'mlops', level:'future', at:[76,25],
    about:'Соедини машинное обучение с инженерной практикой. Научись воспроизводить эксперименты и запускать модели в рабочей среде.',
    topics:['Версии данных и экспериментов','Автоматизация обучения','Развёртывание модели как сервиса','Мониторинг качества модели']},
  {name:'Архитектор', id:'layers', level:'future', at:[50,7],
    about:'Спроектируй систему под заданную нагрузку и обоснуй решения с учётом надёжности, безопасности и стоимости.',
    topics:['Требования и оценка нагрузки','Границы сервисов и потоки данных','Масштабирование и отказоустойчивость','Защита архитектурного решения']}
]
const mobile = matchMedia('(max-width:730px)')
const spots = [[23,74],[77,74],[16,44],[50,56],[82,44],[21,24],[77,24],[50,7]]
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
const fork = ' C651 541 638 524 641 474'
const trails = {
  network: leftRoot,
  terminal: rightRoot,
  devops: west + trunk + ' C655 565 590 513 547 504 S450 466 407 481 Q375 493 357 486',
  secure: east + trunk + ' Q653 558 623 545',
  devsecops: east + trunk + ' C659 536 702 466 756 461 Q817 457 841 438',
  ml: west + trunk + fork + ' C623 424 595 363 554 349 Q501 319 462 317',
  mlops: east + trunk + fork + ' C637 394 686 348 729 331 Q745 324 756 322',
  layers: west + trunk + fork + ' C622 399 664 360 640 300 S611 251 627 191'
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
  wires.innerHTML = courses.map((course,i) => {
    const [x,y] = mobile.matches ? spots[i] : course.at
    const node = nodes.children[i]
    node.style.left = x + '%'
    node.style.top = y + '%'
    const strokes = ['aura','vein','core','spark'].map(name =>
      '<path class="'+name+'" pathLength="100" d="'+trails[course.id]+'"/>').join('')
    const radius = mobile.matches ? 6 : 4
    return '<g class="branch '+course.level+(i===active?' lit':'')+'">'+
      '<g class="sap" transform="translate(-35 -20) scale(0.85326954)">'+strokes+'</g>'+
      '<path class="wire"/><g class="end"><circle class="pin" r="'+radius+'"/><circle class="halo" r="'+(radius+5)+'"/></g></g>'
  }).join('')
  // Derive the leaders from the actual endpoints, including for the compact layout.
  for (const [i,group] of [...wires.children].entries()) {
    const line = group.querySelector('.core')
    const tip = line.getPointAtLength(line.getTotalLength()).matrixTransform(line.parentNode.transform.baseVal.consolidate().matrix)
    tips[i] = {x:tip.x/1000, y:tip.y/1000}
    const [x,y] = mobile.matches ? spots[i] : courses[i].at
    group.querySelector('.wire').setAttribute('d', 'M'+x*10+' '+y*10+' H'+(x*4+tip.x*.6)+' L'+tip.x+' '+tip.y)
    group.querySelector('.end').setAttribute('transform','translate('+tip.x+' '+tip.y+')')
  }
}
positionNodes()
mobile.addEventListener('change', positionNodes)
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
for (let n=0; n<39; n++) {
  const star = document.createElement('i')
  star.style.cssText = 'left:' + ((n*71+14)%103) + '%;top:' + (8+(n*n*13+7*n)%81) + '%;animation-delay:-' + (n*.71) + 's;scale:' + (.35+(n%7)/10)
  $('.lights').append(star)
}
const dialog = $('dialog'), info = $('#info')
let returnTo

// Keep the branch tip in the space beside the card, or above the mobile sheet.
// The untransformed map stays in the page so it also gives us the return frame.
function frameBranch() {
  if (selected<0 || !dialog.open) return
  const {x,y} = tips[selected]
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
  const course = courses[index]
  dialog.dataset.side = tips[index].x<.43 ? 'right' : 'left'
  marker.innerHTML = icon(course.id)
  marker.className = 'marker '+course.level
  hero.classList.add('framing')
  frameBranch()
  hero.classList.add('zoomed')
}
function releaseBranch() {
  if (selected<0) return
  selected = -1
  hero.classList.remove('zoomed')
  restoreLight()
  // An interrupted return must never reset a newly opened course.
  Promise.allSettled(camera.getAnimations().map(anim=>anim.finished)).then(()=>{
    if (selected<0) hero.classList.remove('framing')
  })
}
function toggleMenu(open) {
  $('#links').classList.toggle('visible',open)
  $('#menu').setAttribute('aria-expanded',String(open))
  $('#menu use').setAttribute('href',open?'#close':'#burger')
}
$('#menu').onclick = () => toggleMenu(!$('#links').classList.contains('visible'))
function program(c) {
  if(c.lab){
    const rows=network.links().map(({title,done,started},i)=>'<li><a class="link" href="#networks/'+(i+1)+'">'+title+'<small>'+(done?'✓ Решена':started?'В работе':'Открыть')+'</small>'+icon('arrow')+'</a></li>')
    return '<div class="program-title"><h3>Заявки в тренажёре</h3><span>6 заявок</span></div><ol class="program">'+rows.join('')+'</ol>'+
      '<details class="net-plan"><summary>Темы полного курса · в планах</summary><ul>'+c.topics.map(topic=>'<li>'+topic+'</li>').join('')+'</ul></details>'
  }
  const details = c.modules
    ? c.modules.reduce((total,m)=>total+m.lessons,0)+' уроков'
    : 'Предварительная'
  const rows = c.modules ? c.modules.map(m =>
    '<li><a class="link" href="#/courses/'+m.id+'">'+m.title+'<small>'+window.linuxPath.format(window.linuxPath.time(window.linuxPath.chapters[m.id-1].ids))+'</small>'+icon('arrow')+'</a></li>'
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
    info.innerHTML = '<h2 id="heading">Все курсы</h2>' + courses.map((item,i) =>
      '<button class="row '+item.level+'" data-index="'+i+'">'+icon(item.id)+item.name+state(item.level)+'</button>').join('')
  } else {
    info.innerHTML = state(c.level)+'<h2 id="heading">'+c.name+'</h2><p>'+c.about+'</p>'+program(c)
    if (c.modules) {
      const start = linuxStart()
      info.innerHTML += '<a class="primary" href="'+start.href+'">'+(start.finished?'К программе':start.continue?'Продолжить обучение':'Начать первый урок')+' '+icon('arrow')+'</a>'
      info.innerHTML += '<a class="lab-link" href="#linux-lab">'+icon('terminal')+'Заявки Амины · тренажёр '+icon('arrow')+'</a>'
    } else if (c.lab) {
      info.innerHTML += '<a class="primary" href="#networks">'+network.label()+' '+icon('arrow')+'</a>'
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
  if (event.composedPath().includes($('#menu'))) return
  if(target?.dataset.act==='catalog'&&desktop.matches&&!dialog.open){location.hash='tracks';return}
  if (target?.dataset.act === 'catalog') {
    showCourse(undefined,target)
    if (target.closest('nav') && $('#links').classList.contains('visible')) returnTo = $('#menu')
  }
  if (target?.hasAttribute('data-index')) {
    const index = Number(target.dataset.index)
    if(desktop.matches && index===1 && !dialog.open){location.hash='tracks';return}
    touched = event.pointerType==='touch' && target.classList.contains('node') ? index : -1
    showCourse(index,target)
  }
  toggleMenu(false)
  // Deep links stay usable. Offer a name once when entering from the course tree.
  if(target?.matches('a') && /^#(?:\/(?:courses|lesson\/|$)|networks|linux-lab)/.test(target.hash)
    && window.studentDisplay.needsName() && !(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)){
    event.preventDefault()
    if(dialog.open)dialog.close()
    location.hash='/register?next='+encodeURIComponent(target.hash.slice(1))
    return
  }
  if (target?.matches('a[href^="#/"]') && dialog.open) dialog.close()
  if (target?.matches('a[href="#method"],a[href="#map"]')) {
    event.preventDefault()
    if(host.dataset.land){location.hash=target.hash;return}
    const dest = target.hash==='#method' ? $('#method') : $('header')
    dest.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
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
document.addEventListener('keydown', e => {
  if(e.key==='Escape' && $('#links').classList.contains('visible')) {
    toggleMenu(false)
    $('#menu').focus()
  }
})
$('#exercise').onsubmit = e => {
  e.preventDefault()
  const field = $('#command')
  const command=field.value.trim()
  const ok = ['hostname','uname -n','cat /etc/hostname'].includes(command)
  $('#history').textContent = '$ ' + command + '\n' + (ok?'photo-server\nВерно! Сервер называется photo-server.': 'Попробуй команду hostname.')
  field.value=''
  field.focus()
}
$('#reset').onclick = ()=>{
  $('#history').textContent=''
  $('#command').value=''
  $('#command').focus()
}
/* ASCENT_NAV */
function linuxStart(){return window.linuxPath.start()}
prepareLinuxFrame($('#netlab'),$('#linuxlab'))
const network = createInvestigationLab($('#netlab'))
const linuxLab = createInvestigationLab($('#linuxlab'),true)
function route() {
  const netMatch=location.hash.match(/^#networks(?:\/([1-6]))?$/)
  const lab = !!netMatch
  const match=location.hash.match(/^#linux-lab(?:\/([1-6]))?$/)
  const linux=!!match
  host.toggleAttribute('in-lab',lab||linux)
  network.show(lab,Number(netMatch?.[1]))
  linuxLab.show(linux,Number(match?.[1]))
  const school = !location.hash.startsWith('#/')
  if (school) {
    $('.account span').textContent=window.studentDisplay.values().name||'Личный кабинет'
    const start=linuxStart()
    $('#start-linux').href=start.href
    $('#start-linux').innerHTML=(start.finished?'Программа Linux':start.continue?'Продолжить Linux':'Начать с Linux')+icon('arrow')
  }
  document.body.toggleAttribute('data-school',school)
  renderJourney()
  document.title = !school&&window.linuxPath?.screenTitle?window.linuxPath.screenTitle(...location.hash.slice(1).split('?'))+' — Linux':location.hash.startsWith('#/shop')?'DAYMAYR Boutique · Учебный магазин':linux?'Заявки Амины — Linux':lab?'Сети · DAYMAYR Boutique — Cyborg Obarg':school?'Cyborg Obarg — школа инженеров':'Cyborg Obarg Linux'
  if (dialog.open) dialog.close()
  if(location.hash==='#method')$('#method').scrollIntoView();else window.scrollTo(0,0)
}
route()
window.addEventListener('hashchange',route)

