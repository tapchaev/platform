// A workshop models only the equipment on the desk. Nothing the learner enters
// is ever evaluated or sent to the host. A command can change the model without
// completing the assignment, and a check can prove something without changing it.
export function workEnter(lesson,n,state){
  const step=lesson.steps[n]
  return step?.set?{...state,...step.set}:state
}

export function workRun(lesson,n,initial,line){
  const step=lesson.steps[n]
  let state=initial,passed=false,bad=false,advice='',more='',field,next
  const output=[],assist=step.help==='show'?'Сверь ввод с примером.':'Если нужно, открой подсказку.'
  if(step.form?.length===1&&!line.trim())return {state,passed:false,bad:true,out:'',
    field:step.form[0][0],advice:'Поле пустое. Введи ответ и примени его.'}
  // A successful clear is itself the most recent command in a shell.
  if(!step.form&&line.trim()==='clear'){
    if(typeof state.code==='number'&&'last' in state)state={...state,code:0,last:'clear'}
    return {state,passed:false,cleared:true,bad:false,out:'',advice:''}
  }
  // A pasted line break must not silently join two shell commands.
  if(!step.form&&/[\r\n]/.test(line.trim()))
    return {state,passed:false,bad:true,out:'',advice:'Вводи по одной команде. Нажми Enter после каждой. Ничего не изменилось.'}
  // Preserve quoted spaces, regular expressions and literal pipes.
  const prepared=step.form?line:line.replace(/"[^"]*"|'[^']*'|&&/g,x=>x==='&&'?' && ':x)
  const chunks=step.form?[line]:prepared.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)
  if(!chunks||!step.form&&chunks.join('').replace(/\s/g,'')!==line.replace(/\s/g,''))
    return {state,passed:false,bad:true,out:'',advice:'Проверь, у каждой ли кавычки есть пара.'}
  if(!step.form&&chunks.some((word,i)=>word==='&&'&&(chunks[i-1]?.endsWith('&')||chunks[i+1]?.startsWith('&'))))
    return {state,passed:false,bad:true,out:'',advice:'После знака фонового запуска `&` не ставят `&&`. Введи команды по очереди. Ничего не запустилось.'}
  const commands=['']
  for(const word of chunks){
    if(word==='&&'&&!step.form)commands.push('')
    else commands[commands.length-1]+=(commands.at(-1)?' ':'')+word
  }
  if(commands.includes('')||commands.length>8)return {state,passed:false,bad:true,out:'',advice:'Вводи по одной команде. По обе стороны от «&&» нужна команда.'}
  // Parse the whole input before the first change. A later *runtime* error
  // still leaves earlier work in place. Quoted patterns and form fields are data.
  if(!step.form)for(const cmd of commands){
    const plain=cmd.replace(/"[^"]*"|'[^']*'|\\./g,'x').replace(/\$\([^()]+\)/g,'x')
    if(/[()]/.test(plain))return {state,passed:false,bad:true,out:'',advice:'Проверь скобки. Если они входят в текст для поиска, возьми его в кавычки. Команда не запускалась.'}
    // Keep compound operators (>> or >&) intact. A separate > cannot
    // supply the filename for the preceding redirection.
    if(!/[|<>]/.test(plain))continue
    const tokens=plain.match(/<<<?|<>|>>|>\||[<>]&|&>>?|\|[|&]|[|&;<>]|[^\s|&;<>]+/g)
    if(tokens.some((token,i)=>{
      const next=tokens[i+1]
      if(/[<>]/.test(token))return !next||/^[|&;<>]/.test(next)
      if(token.startsWith('|'))return !i||!next||/^[|;]/.test(next)||next==='&'
    }))
      return {state,passed:false,bad:true,out:'',advice:'Проверь запись. С обеих сторон от | нужна команда, после перенаправления — имя файла. Ничего не изменилось.'}
  }
  for(const cmd of commands){
    // Editors share the model with the shell, but only a form can submit its fields.
    const res=lesson.run(state,cmd,!!step.form,step)
    if(!res){
      const [verb]=cmd.split(' ')
      advice=step.form?'Проверь значения в полях. Изменения не применены.':
        /[а-яё]/i.test(verb)?'Проверь раскладку. Команды Linux пишут латиницей.':
        /^\$|@.*:/.test(verb)?'Начало строки уже напечатано. Введи только команду после знака $.':
        'Такой вариант в тренажёре не выполняется. Проверь команду, пробелы и имена. '+assist
      bad=true
      break
    }
    // Keep the original failure observable until the diagnostic step is done.
    // Check the effect in the model so that equivalent commands behave alike.
    if(res.patch&&!res.error){
      for(const key of Object.keys(res.patch)){
        if(state[key]===res.patch[key])continue
        const guard=step.beforeChange?.[key]||lesson.steps.find((t,i)=>i>=n&&t.preserveUntil?.[key])?.preserveUntil[key]
        if(guard){advice=guard;bad=true;break}
      }
      if(advice)break
    }
    more=step.feedback?.[res.proof]||res.more
    if(res.out)output.push(res.out)
    bad=!!(res.error||res.bad)
    if(res.patch)state={...state,...res.patch}
    if(res.error){advice=res.error;field=res.field;break}
    // A read-only check after the correct action keeps its proof. A later
    // change, error or unsupported command must prove the result again.
    passed=step.pass(state,res.proof||'')||passed&&!res.patch&&!bad
    // A chain can prove several checks for the same configuration. A lesson
    // must opt in and keep the evidence for the current version only.
    if(!passed||bad)next=undefined
    else if(step.next)next=step.next(state,n)
    else if(step.checkNext&&lesson.steps[n+1]?.pass(state,res.proof||''))next=n+2
    // An interactive question or a closed shell ends the line without an error.
    if(bad||res.halt)break
  }
  if(advice)passed=false
  if(!passed&&!advice){
    const first=!step.form&&step.cmd.includes(' && ')&&step.cmd.split(' && ')[0]===commands.at(-1)
    advice=more||step.more||(first?'Первая команда выполнена. Посмотри на результат и продолжай со следующей.':'Сверь результат с заданием. '+assist)
  }
  return {state,out:output.join('\n'),passed,bad,advice,...(field?{field}:{}),...(passed&&next?{next}:{})}
}

// A partially successful command can leave the learner ahead of the example.
// Check the model without applying its patch or granting any progress.
export function workExample(lesson,n,state){
  const base=lesson.steps[n]
  const change=base.example?.(state,base)
  const step=change?{...base,...change}:base
  if(step.form)return step
  const trial=workRun(lesson,n,state,step.cmd)
  if(trial.passed)return step
  const commands=step.cmd.split(' && ')
  for(let i=1;i<commands.length;i++){
    const cmd=commands.slice(i).join(' && ')
    if(workRun(lesson,n,state,cmd).passed)return {...step,cmd,parts:undefined,hint:'Продолжи с оставшейся команды.'}
  }
  const generic=!trial.advice||/открой подсказку|сверь ввод с примером/i.test(trial.advice)
  return {...step,cmd:undefined,recovery:generic?'Для этой задачи восстанови данные начала шага.':trial.advice}
}

// A portable bookmark contains only a step number. Rebuild the known starting
// state from the reference path when the local terminal history is unavailable.
export function workState(lesson,n){
  let state=workEnter(lesson,0,lesson.start)
  for(let i=0;i<n;i++)state=workEnter(lesson,i+1,workRun(lesson,i,state,lesson.steps[i].cmd).state)
  return state
}

export function workComplete(lesson,line){
  const word=line.match(/\S*$/)[0],start=line.slice(0,line.length-word.length)
  const options=start?lesson.complete||[]:lesson.steps.filter(s=>!s.form).flatMap(s=>s.cmd.split(' && ').map(c=>c.split(' ')[0]))
  const matches=[...new Set(options)].filter(x=>x.startsWith(word)).sort()
  if(!matches.length)return {line,list:[]}
  let common=matches[0]
  while(!matches.every(x=>x.startsWith(common)))common=common.slice(0,-1)
  return {line:start+common+(matches.length===1&&!common.endsWith('/')?' ':''),list:matches.length>1&&common===word?matches:[]}
}
