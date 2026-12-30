// The question on arrival, and one quiet line after the answer.
function createCarryUI(React,carry,plural){
  const h=React.createElement
  const there=carry.inLab?'На сайте':'В DAYMAYR Lab'
  const amount=({lessons,net,app,works})=>[(lessons||!net&&!app&&!works)&&lessons+' '+plural(lessons,'урок','урока','уроков')+' Linux',
    net&&net+' '+plural(net,'урок','урока','уроков')+' по сетям',app&&app+' '+plural(app,'урок','урока','уроков')+' о своём приложении',works&&works+' '+plural(works,'работа','работы','работ')+' на сервере'].filter(Boolean).join(', ')
  // Whoever has opened Lab once needs the way into it, not the way to install it.
  const seen='cyborg.lab.seen.v1'
  const remember=()=>{try{localStorage.setItem(seen,'1')}catch{}}
  const hasLab=()=>{try{return !!localStorage.getItem(seen)}catch{return false}}
  carry.answer()
  const arrival=carry.receive()
  function Door(){
    const dialog=React.useRef(null)
    const [found,set]=React.useState(null),[failed,fail]=React.useState(false)
    const [note,tell]=React.useState(()=>{
      try{const seen=sessionStorage.getItem('cyborg.carried');sessionStorage.removeItem('cyborg.carried');return !!seen}catch{return false}
    })
    function add(opened){
      if(!carry.add(opened)){set(opened);fail(true);return}
      // The course reads its progress once, at the start.
      try{sessionStorage.setItem('cyborg.carried','1')}catch{}
      location.reload()
    }
    React.useEffect(()=>{
      let live=true
      arrival.then(opened=>{if(!opened)return;if(!carry.inLab)remember();if(live)carry.trusted(opened)?add(opened):set(opened)})
      return ()=>{live=false}
    },[])
    React.useEffect(()=>{if(found&&!dialog.current.open)dialog.current.showModal()},[found])
    React.useEffect(()=>{
      if(!note)return
      const timer=setTimeout(()=>tell(false),7000)
      return ()=>clearTimeout(timer)
    },[note])
    const people=found&&carry.names(found)
    return h(React.Fragment,null,
      found&&h('dialog',{ref:dialog,className:'carry','aria-labelledby':'carry-title',onClose:()=>set(null)},
        h('h2',{id:'carry-title'},carry.inLab?'Взять прогресс с сайта?':'Добавить результаты из DAYMAYR Lab?'),
        h('dl',null,h('dt',null,there),h('dd',null,amount(found.file)),h('dt',null,'Здесь'),h('dd',null,amount(found.here))),
        carry.strangers(found)&&h('p',{className:'carry-names'},there+' занимается '+people.theirs+', а здесь '+people.mine+'. Если это разные люди, результаты смешаются.'),
        h('p',null,'Добавится только то, чего здесь не хватает. Всё пройденное здесь останется.',!carry.strangers(found)&&' В следующий раз это произойдёт само.'),
        failed&&h('p',{role:'alert'},'Браузер не дал сохранить данные. То, что было здесь, на месте.'),
        h('div',{className:'tr-move-act'},h('button',{type:'button',className:'tr-go',onClick:()=>add(found)},'Добавить прогресс'),
          h('button',{type:'button',className:'tr-quiet',onClick:()=>dialog.current.close()},'Не сейчас'))),
      note&&h('p',{className:'carry-note',role:'status'},carry.inLab?'Прогресс с сайта добавлен':'Результаты из DAYMAYR Lab добавлены'))
  }
  // The way into the Lab. If the program is not running, its tab closes again and the
  // student reads what to do instead of the browser's «Страница не найдена».
  function Enter({to,className,children,install=true}){
    const [state,set]=React.useState('')
    const link=carry.link(to),checks=carry.partner&&!carry.inLab
    async function open(e){
      if(!checks||e.metaKey||e.ctrlKey||e.shiftKey||e.button)return
      const tab=window.open(link.href,'_blank')
      if(!tab)return
      e.preventDefault()
      set('wait')
      const there=await carry.reach(tab)
      if(!there&&!tab.closed)tab.close()
      if(!there)window.focus()
      if(there)remember()
      set(there?'':'silent')
    }
    return h(React.Fragment,null,h('a',{className,...link,onClick:open},children),
      state==='wait'&&h('p',{className:'lab-wait',role:'status'},'Ищу Lab на этом компьютере. Несколько секунд.'),
      state==='silent'&&h('div',{className:'lab-silent',role:'alert'},
        h('b',null,'Lab не ответила, поэтому страница не открылась'),
        h('p',null,'С сайта её не запустить: это отдельная программа на твоём компьютере.'),
        install&&h('p',null,h('b',null,'Ещё не установлена?'),' Начни с команды установки выше.'),
        h('p',null,h('b',null,'Уже стоит? '),courseLab.howToLaunch,' Потом вернись сюда и нажми кнопку ещё раз.'),
        h('p',null,'Lab была открыта, а вкладка закрылась? Значит, у тебя старая версия, она не умеет отвечать сайту. ',
          h('a',link,'Открыть без проверки'),'.')))
  }
  return {hasLab,Door,amount,Enter}
}
