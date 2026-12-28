// These are practice topics, keyed by saved lesson ID, independent of display order.
// Only the separate laboratory counters certify work on a VM.
const trailSkills={
 1:'Определять сервер и пользователя',
 2:'Создавать папку для сайта',
 3:'Находить файлы в каталогах',
 4:'Проверять состав каталога',
 11:'Находить скрытые файлы',
 35:'Проверять, куда ведёт ссылка',
 36:'Находить путь к программе',
 28:'Проверять права пользователя',
 41:'Проверять группы сотрудника',
 29:'Менять права на файлы',
 31:'Настраивать общий доступ',
 43:'Определять владельца папки',
 26:'Проверять список пакетов',
 27:'Искать пакеты по имени',
 12:'Проверять автозапуск Nginx',
 20:'Проверять настройки Nginx',
 17:'Считать записи в журнале',
 24:'Искать ошибки в журнале Nginx',
 42:'Считать ошибки в файлах',
 23:'Находить IP по имени узла',
 6:'Публиковать записи в WordPress',
 45:'Читать таблицу маршрутов',
 37:'Узнавать группы пользователя',
 48:'Проверять правила UFW',
 7:'Делиться папками через Samba',
 5:'Разрешать запуск скрипта',
 10:'Создавать копии по расписанию',
 21:'Проверять содержимое архива',
 47:'Находить параметры скрипта',
 18:'Задавать приоритет процесса',
 19:'Менять приоритет ввода и вывода',
 40:'Находить нужные библиотеки',
 44:'Искать, что занимает память',
 38:'Проверять службу веб-сервера',
 32:'Создавать разделы на диске',
 34:'Находить точку монтирования',
 33:'Восстанавливать данные на ext4',
 13:'Исправлять ошибки в fstab',
 22:'Собирать зеркало RAID 1',
 25:'Создавать тома LVM',
 46:'Проверять размер тома',
 39:'Проверять место на диске',
 16:'Проверять связь между ВМ',
 8:'Проверять службу Asterisk',
 9:'Настраивать голосовое меню',
 30:'Находить почтовый сервер',
 14:'Следить за базой через Zabbix',
 15:'Измерять очередь обработки фото',
 49:'Проверять переход на HTTPS'
}
function landscape(id){
 return 'var(--ridge-'+(id===1?'trailhead':id===2?'bridge':'chapter-'+id)+')'
}

// Only new lesson credits advance the journey. Browsing the map never writes progress.
function trailStop(count){
 if(count===path.order.length)return {stage:stages.at(-1),fraction:1}
 const chapter=path.chapterOf(path.order[count])
 // The final project begins on the last slope. Reach the summit only after finishing it.
 const stage=stages[Math.min(chapter.id-1,stages.length-2)]
 const from=path.order.indexOf(stage.ids[0])
 const to=stage===stages.at(-2)?path.order.length:from+stage.ids.length
 return {stage,fraction:(count-from)/(to-from)}
}
let previousCredit=path.completedLessons().size
function Trail({count}){
 const frame=React.useRef(null)
 const {stage,fraction}=trailStop(count)
 const [desktop,setDesktop]=React.useState(wide.matches)
 React.useEffect(()=>{
  const fit=()=>setDesktop(wide.matches)
  wide.addEventListener('change',fit)
  return ()=>wide.removeEventListener('change',fit)
 },[])
 React.useLayoutEffect(()=>{
  const prev=trailStop(previousCredit)
  const advance=previousCredit<count
  previousCredit=count
  if(!advance||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const scene=frame.current.querySelector('.ed-land')
  const animation=scene.animate(prev.stage===stage?
   [{left:trailFocus(prev.fraction)},{left:trailFocus(fraction)}]:
   [{opacity:.25},{opacity:1}],{duration:760,easing:'ease-in-out'})
  return ()=>animation.cancel()
 },[count,stage,fraction])
 const last=Array.from(path.completedLessons()).at(-1)
 const caption=count?'Уже умеешь':'Цель курса'
 const skill=count?trailSkills[last]:'Запустить сайт на сервере Linux'
 const label=[stage.place,count+' из '+path.order.length+' уроков',caption,skill].join('. ')
 const props=desktop?{type:'button','aria-haspopup':'dialog',onClick:()=>present(path.chapterOf(path.order[count]??path.order.at(-1)).id),
  'aria-label':'Маршрут курса. '+label}:{role:'img','aria-label':label}
 return h(desktop?'button':'div',{...props,className:'ed-trail',ref:frame,'data-lessons':count,'data-scene':stage.id},
  h('span',{className:'ed-land','aria-hidden':true,style:{backgroundImage:landscape(stage.id),left:trailFocus(fraction)}}),
  h('span',{className:'ed-ability'},h('span',null,caption),h('strong',null,skill)),
  h('span',{className:'ed-place'},
   h('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.55,'aria-hidden':true},
    h('path',{d:'M2 19 10 5l5 8 3-5 5 11ZM8 9l2 2 2-1'})),stage.place),
  desktop&&h('span',{className:'ed-open-map'},'Маршрут курса',
   h('svg',{width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.75,'aria-hidden':true},h('path',{d:'M5 19 18 6M6 6h12v12'}))))
}
// The person and the trail are part of the same original painting.
function trailFocus(fraction){return (71+11*fraction)+'%'}
