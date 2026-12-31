function pilotChoices(id,end){
  return 'n'.repeat(ox[id].dialogue.slice(0,end).filter((t,i,all)=>t.role==='student'&&all[i-1]?.role!=='student').length)
}
function pilotReady(id){
  return Wn.choices[id]===pilotChoices(id)||Wn.history.some(entry=>entry.id===id)
}
// A section boundary changes the topic, never the history above it.
function sameCommand(typed,wanted){
  const words=line=>{
    const [cmd,...rest]=line.trim().replace(/[“”«»„"]/g,"'").split(/\s+/)
    const args=rest.map(x=>cmd==='cp'&&/^-(?:R|a|-recursive)$/.test(x)?'-r':x.length>1?x.replace(/\/$/,''):x)
    return [cmd,...(cmd==='mkdir'?args.sort():args)].join(' ')
  }
  return words(typed)===words(wanted)
}
function commandHint(typed,wanted){
  const text=typed.trim(),as=wanted.match(/^sudo (?:-u \S+ )?/)?.[0]||'',bare=wanted.slice(as.length),cmd=bare.split(' ')[0]
  if(/^(?:\$|~|[^\s]+@[^\s]+[$#])\s/.test(text))return 'Приглашение терминала вводить не нужно, только саму команду.'
  if(/^[а-яё]/i.test(text))return 'Похоже, включена русская раскладка. Команды пишут латиницей.'
  if(text.toLowerCase()===wanted.toLowerCase())return 'Почти. Linux различает большие и маленькие буквы.'
  if(text.replace(/\s/g,'')===wanted.replace(/\s/g,''))return 'Почти. Проверь пробелы: они отделяют команду от имён.'
  if(bare!==wanted&&sameCommand(text,bare))return as==='sudo '?'Команда верная, но прав не хватит. Начни строку с sudo.':'Команда верная, но выполнить её надо от другого имени. Начни строку с '+as.trim()+'.'
  if(text.replace(/^sudo\s+(?:-u\s+\S+\s+)?/,'').split(/\s/)[0]===cmd)return 'Начало верное. Сверь остальное с командой Аслана.'
  return 'Здесь нужна команда '+cmd+'. Она в последнем сообщении Аслана.'
}
function Pilot({id,done}){
  const h=P.createElement,[action]=ri(),title=courseTitles[id],field=P.useRef(null)
  const lesson=playLessons[id]||workshopLessons[id],count=lesson.steps.length,choices=pilotChoices(id)
  // 0..499 used to address dialogue turns. New bookmarks contain a step number
  // only. Keep the equivalent old progress for profiles that travel with Lab.
  const cursor=Wn.steps[id],previous=Wn.choices[id]?.length||0
  const bookmark=cursor>=500&&cursor<=500+count?cursor-500:
    Math.min(count-1,Math.floor(count*previous/Math.max(1,choices.length)))
  // A voluntary repeat belongs to this tab. The earned credit and full
  // bookmark stay intact, even if the learner leaves on the second step.
  const key=playBook.key+'.repeat.'+id
  const [replay,restart]=P.useState(()=>{
    try{
      const value=sessionStorage.getItem(key)
      if((pilotReady(id)||done(id))&&(value==='lesson'||value==='check'))return value
    }catch{}
    return ''
  })
  const [stage,view]=P.useState(()=>replay||(done(id)?'finish':pilotReady(id)||recallFirst.tasks[id]&&!recallFirst.open(id)?'check':'lesson'))
  const [again,repeated]=P.useState(false)
  function go(next,repeat=!!replay){
    const value=repeat&&next!=='finish'?next:''
    try{if(value)sessionStorage.setItem(key,value);else sessionStorage.removeItem(key)}catch{}
    restart(value)
    view(next)
  }
  const [error,warn]=P.useState('')
  P.useLayoutEffect(()=>{window.scrollTo(0,0)},[stage])
  function save(n){
    const reached=n>=count?choices.length:Math.max(1,Math.floor(n*choices.length/count))
    return action({url:'open',id,step:500+n,choices:choices.slice(0,Math.max(reached,previous))})
  }
  async function check(){
    // A previous pass might only cover the self-check. Upgrade it once
    // the whole walkthrough is done, without altering a partial replay.
    if(replay&&previous>=choices.length)return go('check')
    try{await save(count).unwrap();go('check')}
    catch{warn('Не удалось открыть самопроверку. Попробуй ещё раз.')}
  }
  function checked(){
    // The final answer already counts. Reload must not ask for it again.
    if(replay)try{sessionStorage.removeItem(key)}catch{}
  }
  const saved=stage!=='lesson'?playBook.read(id,lesson)?.n:null
  const walked=previous>=choices.length
  const replayAll=stage==='finish'?walked:(saved??bookmark)===count
  function back(){
    if(replayAll)playBook.save(id,null)
    // A detour to the explanation must not discard a passed first check.
    if(stage==='finish')recallFirst.reset(id)
    go('lesson',stage==='finish'||replayAll||!!replay)
  }
  if(stage==='finish'){
    const againLabel=walked?'Пройти урок ещё раз':saved||bookmark?'Продолжить разбор':'Начать разбор'
    return h(P.Fragment,null,h(studioUI.LessonHeader,{id}),h(strictUI.Finish,{id,repeated:again,again:back,againLabel}))
  }
  const repeating=replay&&walked
  return h(P.Fragment,null,
    stage==='check'?h(WorkCheck,{id,title,field,back,checked,replay:replayAll,finish:xp=>{repeated(xp===0);go('finish')}}):
      h(PlayLesson,{id,title,field,bookmark:repeating?0:bookmark,save:repeating?()=>{}:save,finish:check,skip:id>4||pilotReady(id)?()=>go('check'):null}),
    error&&h('p',{role:'alert'},error),
    h(WorkNotes,{id,field}))
}
