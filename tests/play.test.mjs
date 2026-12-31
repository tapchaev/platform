import test from 'node:test'
import assert from 'node:assert/strict'
import {playLessons,playShell,playState,playRescue,playMissing,playAdvice,playEnter,playComplete} from '../school/play-lessons.mjs'
const home='/home/student',project=home+'/daymayr_project',sale=home+'/project_alpha',brief=project+'/docs/project_brief.txt'
const before=(id,name)=>{const steps=playLessons[id].steps,n=steps.findIndex(s=>s.name===name);assert.ok(n>=0,name);return {state:playState(playLessons[id],n),step:steps[n]}}
// Does this way of working finish the step?
const solves=(id,name,...lines)=>{
  let {state,step}=before(id,name),out=''
  for(const line of lines){const res=playShell(state,line);assert.ok(res,line);state=res.state;out=res.out+(res.ask||'');var seen=res.seen}
  return playMissing(step,state,out,seen)===''
}
for(const id of [3,4])test('урок '+id+': каждый шаг решается своей командой и не засчитан заранее',()=>{
  const {steps}=playLessons[id]
  steps.forEach((step,i)=>{
    const state=playState(playLessons[id],i),res=playShell(state,step.cmd)
    assert.ok(res?.ok,step.name)
    assert.notEqual(playMissing(step,state),'',step.name+': уже готово')
    assert.equal(playMissing(step,res.state,res.out,res.seen,res.copy),'',step.name)
    assert.ok(step.text.length<=215,step.name+': '+step.text.length)
    assert.ok(step.help==='show'||step.hint,step.name+': нет подсказки')
  })
  const helps=steps.map(s=>s.help)
  assert.equal(helps.at(-1),'alone')
  assert.ok(helps.filter(x=>x==='show').length<=steps.length/2-1)
  assert.ok(helps.filter(x=>x==='alone').length>=2)
})
test('№3 · одноимённая соседняя папка не находится изнутри по относительному пути',()=>{
  const {step,state}=before(3,'Зайди внутрь')
  const inside=playShell(playShell(state,'mkdir daymayr_projet').state,'cd daymayr_projet').state
  const line='cd daymayr_project',fail=playShell(inside,line)
  assert.ok(!fail.ok)
  assert.match(playAdvice(step,inside,line,fail),/daymayr_projet.*daymayr_project.*домашней.*~\//)
  assert.equal(playMissing(step,playShell(inside,'cd ~/daymayr_project').state),'')
})
test('засчитывается результат, а не буквы',()=>{
  assert.ok(solves(3,'Зайди внутрь','cd ~/daymayr_project/'))
  assert.ok(solves(3,'Место для каждой вещи','mkdir docs','mkdir -p assets src','mkdir backups'))
  assert.ok(solves(3,'Папки внутри папки','cd assets','mkdir images styles'))
  assert.ok(solves(3,'Папки внутри папки','mkdir assets/{images,styles}'))
  assert.ok(solves(3,'Запас','cp -R docs backups'))
  assert.ok(!solves(3,'Проверь запас','ls -l backups'))
  assert.ok(!solves(3,'Проверь запас','cat docs/project_brief.txt'))
  assert.ok(solves(3,'Проверь запас','ls backups/docs','cat backups/docs/project_brief.txt'))
  assert.ok(solves(3,'Проверь запас','cd backups','ls','cat docs/project_brief.txt'))
  assert.ok(solves(3,'Не та папка','cd src','mv *.txt ../docs'))
  assert.ok(solves(4,'Картинки','mv *.jpg *.svg images'))
  assert.ok(solves(3,'Размеры пропали','cp -r backups/docs .'))
  assert.ok(solves(3,'Снимок куртки','cd assets/images','cp ~/jacket.jpg .'))
  assert.ok(solves(4,'Кнопка не нажимается','mv script.js js','mv analytics.js js'))
  assert.ok(solves(4,'Цена пропала','mv price prices/','cd prices','mv price price.txt'))
  assert.ok(solves(4,'Последняя просьба','cp ~/sale.js js/','mv ~/coat.jpg images/','cp images/coat.jpg ~','cd','mv sale.js project_alpha/js/'))
})
test('чужой результат не засчитывается',()=>{
  assert.ok(!solves(3,'Логотип','cp ~/logo.png assets/images/'))
  assert.ok(!solves(3,'Логотип','mv ~/logo.png assets/image'))
  assert.ok(!solves(3,'Запас','cp docs/project_brief.txt backups/'))
  assert.ok(!solves(3,'Проверь запас','ls'))
  assert.ok(!solves(3,'Не та папка','cp src/price.txt docs/'))
  assert.ok(!solves(4,'Куда делся файл','mv css/ main.css'))
  assert.ok(!solves(3,'Размеры пропали','mv backups/docs/project_brief.txt docs/'))
  assert.ok(!solves(3,'Снимок куртки','mv ~/jacket.jpg assets/images/'))
  assert.ok(!solves(4,'Значок на вкладке','mv images/logo.svg favicon.svg'))
  assert.ok(!solves(4,'Цена пропала','mv price prices/'))
  assert.ok(!solves(4,'Страница развалилась','ls project_alpha'))
})
test('размеры пропадают, возвращаются, а -i спрашивает',()=>{
  assert.doesNotMatch(before(3,'Размеры пропали').state.files[brief],/Размеры/)
  const {state,step}=before(3,'Чтобы не повторилось'),res=playShell(state,step.cmd)
  assert.equal(res.ask,"cp: overwrite 'docs/project_brief.txt'? ")
  assert.match(res.state.files[brief],/Размеры/)
  assert.doesNotMatch(res.yes.files[brief],/Размеры/)
  assert.notEqual(playMissing(step,res.yes,res.ask),'')
})
test('mv без папки переименовывает, а с чертой отказывает и ничего не теряет',()=>{
  const {state}=before(4,'Ошибка разработчика')
  assert.equal(playShell(state,'mv main.css css').state.files[sale+'/css'],'.buy { background: black; }')
  const no=playShell(state,'mv main.css css/')
  assert.equal(no.out,"mv: cannot move 'main.css' to 'css/': Not a directory")
  assert.deepEqual(no.state,state)
})
test('ошибки звучат как в Bash и не портят исходное состояние',()=>{
  const {state}=before(3,'Логотип'),was=JSON.stringify(state)
  for(const [line,out] of [['cat nope','cat: nope: No such file or directory'],['cd src/main.js','-bash: cd: src/main.js: Not a directory'],['mkdir src','mkdir: cannot create directory ‘src’: File exists'],
    ["mv logo.png assets/","mv: cannot stat 'logo.png': No such file or directory"],['cp src backups',"cp: -r not specified; omitting directory 'src'"],['cp src/main.js src/main.js',"cp: 'src/main.js' and 'src/main.js' are the same file"],
    ['mv assets assets/images',"mv: cannot move 'assets' to a subdirectory of itself, 'assets/images/assets'"],['mv src',"mv: missing destination file operand after 'src'"],['cd nope && mkdir x','-bash: cd: nope: No such file or directory']]){
    const res=playShell(state,line)
    assert.equal(res.out,out);assert.equal(res.ok,false)
  }
  assert.equal(JSON.stringify(state),was)
  for(const line of ['rm -rf /','echo hi','cd /etc','ls /','cp --help x','ls | wc','cd assets; ls','cat','cp -n a b'])assert.equal(playShell(state,line),null)
  assert.equal(playShell(before(4,'Проверь дерево папок').state,'ls -R').out,'.:\ncss  images  js\n\n./css:\nmain.css\n\n./images:\nbackground.jpg  logo.svg\n\n./js:\nanalytics.js  script.js')
})
test('Tab дописывает имена, соседи добавляют файлы',()=>{
  const {state}=before(3,'Файл для разработчика')
  assert.equal(playComplete(state,'touch sr').line,'touch src/')
  assert.equal(playComplete(state,'cp ~/no').line,'cp ~/notes.txt ')
  assert.deepEqual(playComplete(state,'mk'),{line:'mkdir ',list:[]})
  assert.deepEqual(playComplete(state,'ls assets/').list,['images','styles'])
  assert.deepEqual(playComplete(state,'ls zz'),{line:'ls zz',list:[]})
  assert.ok(home+'/jacket.jpg' in playEnter(state,{set:{[home+'/jacket.jpg']:''}}).files)
})
test('Bash раскрывает имена до команды, а каждое имя обрабатывается отдельно',()=>{
  const {state}=before(3,'Запас'),run=(line,from=state)=>playShell(from,line)
  assert.equal(run('cp docs/* backups').state.files[project+'/backups/project_brief.txt'],state.files[brief])
  assert.equal(run('ls *.zip').out,"ls: cannot access '*.zip': No such file or directory")
  assert.equal(run('ls "*"').out,"ls: cannot access '*': No such file or directory")
  const two=run('mkdir src new')
  assert.equal(two.out,'mkdir: cannot create directory ‘src’: File exists');assert.equal(two.state.files[project+'/new'],null);assert.equal(two.ok,false)
  assert.equal(run('cat ~/notes.txt docs/x').out,'Осенняя коллекция: 20 курток\ncat: docs/x: No such file or directory')
  assert.equal(run('cp ~/nofile docs').out,"cp: cannot stat '/home/student/nofile': No such file or directory")
  assert.equal(run('mkdir -p a/b/c').state.files[project+'/a/b/c'],null)
  assert.equal(run('ls -l src').out,'total 0\n-rw-r--r-- 1 student student     0 Dec 30 10:00 main.js')
  assert.equal(run('ls -a src').out,'.  ..  main.js')
  assert.equal(run('mv css/ main.css',before(4,'Куда делся файл').state).out,"mv: cannot stat 'css/': Not a directory")
})
test('копирование в обратную сторону меняет исходник и требует восстановления до новой попытки',()=>{
  const {step,state}=before(3,'Безобидная просьба')
  const broken=playShell(state,'cp docs/project_brief.txt ~/notes.txt').state
  assert.notEqual(broken.files[home+'/notes.txt'],state.files[home+'/notes.txt'])
  assert.match(playRescue(step,broken),/Порядок.*notes\.txt.*размерами.*Верни шаг к началу/)
  assert.match(playMissing(step,playShell(broken,step.cmd).state),/заметок/)
  assert.equal(playMissing(step,playShell(state,step.cmd).state),'')
})
test('частые ошибки новичка объяснены словами',()=>{
  const advice=(id,name,line)=>{const {state,step}=before(id,name);return playAdvice(step,state,line,playShell(state,line))}
  assert.match(advice(3,'Место для каждой вещи','mkdir src, assets, docs, backups'),/Запятые/)
  assert.match(advice(3,'Логотип','mv assets/images/ ~/logo.png'),/порядок/)
  assert.match(advice(3,'Логотип','mv ~/logo.png assets/image'),/Папки `image` нет/)
  assert.match(advice(3,'Безобидная просьба','cp ~/notes.txt docs/'),/под именем `notes.txt`/)
  assert.match(advice(4,'Цена пропала','mv price prices/'),/нужен `price.txt`/)
  for(const id of [3,4])for(const step of playLessons[id].steps)assert.equal(advice(id,step.name,step.cmd.split(' && ')[0]),'',step.name)
})
test('пустой файл и единственный экземпляр не заменяют копию',()=>{
  assert.equal(solves(3,'Снимок куртки','touch assets/images/jacket.jpg'),false)
  assert.equal(solves(3,'Запас','mv docs backups/'),false)
  assert.equal(solves(3,'Перед показом','mv assets backups/'),false)
  assert.equal(solves(4,'Цена пропала','mv price price.txt','touch prices/price.txt'),false)
  assert.equal(solves(4,'Кнопка не нажимается','mv analytics.js js/script.js','mv script.js js/analytics.js'),false)
  assert.equal(solves(4,'Значок на вкладке','touch favicon.svg'),false)
})
test('проверяем просмотр каталогов и файла, а не имена из сообщения об ошибке',()=>{
  assert.equal(solves(4,'Проверь дерево папок','ls main.css logo.svg script.js'),false)
  assert.equal(solves(4,'Проверь дерево папок','ls css js images'),true)
  assert.equal(solves(4,'Куда делся файл','mv css main.css'),false)
  assert.equal(solves(4,'Куда делся файл','cat css'),true)
})
test('обычный список и звёздочка не показывают скрытые файлы',()=>{
  const {state}=before(3,'Запас'),withHidden=playShell(state,'touch src/.keep').state
  assert.equal(playShell(withHidden,'ls src').out,'main.js')
  assert.equal(playShell(withHidden,'ls -a src').out,'.  ..  .keep  main.js')
  assert.equal(playShell(withHidden,'ls src/*').out,'src/main.js')
  assert.equal(playShell(withHidden,'ls -R src').out,'src:\nmain.js')
  assert.equal(playShell(state,'mv ~ docs'),null)
  assert.equal(playShell(state,'cd missing/../src'),null)
})

test('сохраняем исходники и просим отказ именно от перезаписи страницы',()=>{
  assert.ok(!solves(3,'Файл для разработчика','cp ~/logo.png src/main.js'))
  assert.ok(!solves(3,'Безобидная просьба','mv ~/notes.txt docs/project_brief.txt'))
  assert.ok(!solves(4,'Значок на вкладке','cp images/logo.svg images/background.jpg','cp images/logo.svg favicon.svg'))
  const {step,state}=before(3,'Чтобы не повторилось')
  const good=playShell(state,step.cmd)
  const wrong=playShell(state,'cp -i docs/project_brief.txt ~/notes.txt')
  assert.equal(playMissing(step,state,'',[],good.copy),'')
  assert.ok(playMissing(step,state,good.ask))
  assert.ok(playMissing(step,state,wrong.ask,[],wrong.copy))
  assert.ok(playMissing(step,wrong.yes,wrong.ask))
  assert.ok(playMissing(step,good.yes,good.ask))
})

test('путь к домашнему файлу и порядок переноса — две разные ошибки',()=>{
  const {step,state}=before(3,'Логотип')
  const advise=line=>playAdvice(step,state,line,playShell(state,line))
  assert.match(advise('mv logo.png assets/images/'),/дома.*~\//)
  assert.match(advise('mv assets/images/ ~/logo.png'),/порядок/)
})

test('повтор после опечатки в mv переносит оставшийся файл даже при ошибке первого имени',()=>{
  const {step,state}=before(4,'Кнопка не нажимается')
  const line='mv script.js analitics.js js/',first=playShell(state,line)
  assert.equal(first.ok,false)
  assert.equal(first.changed,true)
  assert.equal(first.state.files[sale+'/js/script.js'],state.files[sale+'/script.js'])
  assert.ok(playMissing(step,first.state))
  assert.match(playAdvice(step,state,line,first),/часть|уже/i)
  const fixed=playShell(first.state,step.cmd)
  assert.equal(fixed.ok,false)
  assert.match(fixed.out,/script\.js.*No such file/)
  assert.equal(fixed.changed,true)
  assert.equal(playMissing(step,fixed.state),'')
  assert.equal(fixed.state.files[sale+'/js/analytics.js'],state.files[sale+'/analytics.js'])
  const again=playShell(fixed.state,step.cmd)
  assert.ok(!again.ok&&!again.changed)
  assert.deepEqual(again.state,fixed.state)
})
test('changed относится только к реальной разнице после отказа, в том числе в цепочке',()=>{
  const {state}=before(3,'Запас')
  for(const line of ['mkdir src new','mkdir new && cd nope','touch a missing/b','cp ~/notes.txt absent docs/']){
    const r=playShell(state,line)
    assert.ok(!r.ok&&r.changed,line)
    assert.notDeepEqual(r.state,state)
  }
  for(const line of ['mkdir src','pwd && cd nope','touch src/main.js missing/b','mv docs temp && mv temp docs && cd nope','mv nowhere docs/']){
    const r=playShell(state,line)
    assert.ok(!r.ok&&!r.changed,line)
    assert.deepEqual(r.state,state)
  }
  assert.equal(playShell(state,'mkdir new').changed,undefined)
})
test('копирование каталога и его содержимого различается, включая скрытые имена',()=>{
  for(const [name,folder,child] of [['Запас','docs','project_brief.txt'],['Перед показом','assets','images/logo.png']]){
    const {state,step}=before(3,name)
    const source=playShell(state,'touch '+folder+'/.keep').state
    const line='cp -r '+folder+'/. backups/',r=playShell(source,line)
    assert.ok(r.ok)
    assert.ok(playMissing(step,r.state))
    assert.equal(r.state.files[project+'/backups/'+child],source.files[project+'/'+folder+'/'+child])
    assert.equal(r.state.files[project+'/backups/.keep'],'')
    assert.ok(!(project+'/backups/'+folder in r.state.files))
    assert.match(playAdvice(step,source,line,r),/содержим/)
    for(const cmd of ['cp -r '+folder+'/ backups/','cp -r '+folder+'/. backups/'+folder,'mkdir backups/'+folder+' && cp -R '+folder+'/./ backups/'+folder+'/']){
      assert.ok(solves(3,name,cmd),cmd)
    }
  }
})
test('конечная точка требует каталог, включая операнды назначения',()=>{
  for(const [id,name,line] of [[3,'Файл для разработчика','touch src/main.js/.'],[3,'Логотип','mv ~/logo.png/. assets/images/'],
    [4,'Ошибка разработчика','mv main.css css/.'],[4,'Куда делся файл','cat css/.'],[4,'Цена пропала','mv price/. prices/price.txt'],
    [4,'Цена пропала','mv price prices/price.txt/.'],[4,'Цена пропала','ls price/anything'],[3,'Запас','mkdir backups/missing/.']]){
    const {state}=before(id,name),r=playShell(state,line)
    assert.ok(r&&!r.ok&&!r.changed,line)
    assert.match(r.out,/Not a directory|No such file/,line)
    assert.deepEqual(r.state,state)
  }
  assert.ok(solves(4,'Стили','mv main.css ./css/.'))
  assert.ok(solves(3,'Файл для разработчика','touch ./src/./main.js'))
})
test('перенос читает следующее имя из обновлённого дерева и не переименовывает точку',()=>{
  const {state}=before(4,'Кнопка не нажимается')
  const r=playShell(state,'mv script.js script.js js/')
  assert.ok(!r.ok&&r.changed)
  assert.match(r.out,/No such file/)
  assert.equal(r.state.files[sale+'/js/script.js'],state.files[sale+'/script.js'])
  for(const line of ['mv css/. images/','mv . images/','mv script.js "js/','mv script.js js/ && "']){
    const result=playShell(state,line)
    assert.ok(!result||!result.ok&&!result.changed,line)
  }
})
test('терминал и подсказки работают после встраивания функций без окружения модуля',()=>{
  const api=Function([playShell,playState,playRescue,playMissing,playAdvice,playComplete].join('\n')+'\nconst playEnter='+playEnter+';\nreturn {playState,playShell,playAdvice,playMissing,playComplete}')()
  for(const id of [3,4]){
    const lesson=JSON.parse(JSON.stringify(playLessons[id]))
    for(const [i,t] of lesson.steps.entries()){
      const s=api.playState(lesson,i),r=api.playShell(s,t.cmd)
      assert.ok(r.ok,t.name)
      assert.equal(api.playMissing(t,r.state,r.out,r.seen,r.copy),'')
      assert.equal(api.playAdvice(t,s,t.cmd,r),'')
    }
  }
  const {state,step}=before(3,'Запас'),cmd='cp docs backups/'
  assert.equal(api.playAdvice(step,state,cmd,api.playShell(state,cmd)),'')
  assert.equal(api.playComplete(state,'ls do').line,'ls docs/')
  const move=before(4,'Кнопка не нажимается'),typo='mv script.js analitics.js js/'
  const partial=api.playShell(move.state,typo)
  assert.match(api.playAdvice(move.step,move.state,typo,partial),/analytics\.js/)
  const retry=api.playShell(partial.state,move.step.cmd)
  assert.ok(retry.changed&&!retry.ok&&!api.playMissing(move.step,retry.state))
})

test('повторная копия не превращает вложенные файлы в папки и наоборот',()=>{
  const {state,step}=before(3,'Перед показом')
  for(const [prepare,conflict] of [['mkdir backups/assets && touch backups/assets/images','images'],
    ['mkdir -p backups/assets/images/logo.png','images/logo.png']]){
    const s=playShell(state,prepare).state,was=JSON.stringify(s)
    const result=playShell(s,'cp -r assets backups/')
    assert.ok(!result.ok&&result.changed)
    assert.match(result.out,/cannot overwrite/)
    const path=project+'/backups/assets/'+conflict
    assert.equal(result.state.files[path],s.files[path])
    assert.equal(result.state.files[project+'/backups/assets/styles'],null)
    assert.ok(playMissing(step,result.state))
    assert.match(playAdvice(step,s,'cp -r assets backups/',result),/конфликт|файл.*папк|папк.*файл/i)
    if(conflict==='images')assert.ok(!(path+'/logo.png' in result.state.files))
    assert.equal(JSON.stringify(s),was)
  }
})
test('нельзя молча согласиться на интерактивную перезапись каталога или потерять команду после вопроса',()=>{
  const {state}=before(3,'Размеры пропали')
  assert.equal(playShell(state,'cp -ri backups/docs .'),null)
  assert.equal(playShell(state,'cp -i backups/docs/project_brief.txt docs/ && ls docs'),null)
  assert.ok(playShell(state,'cp -i backups/docs/project_brief.txt docs/').ask)
  assert.ok(playShell(state,'cp -ir assets backups/').ok)
})
test('файл вместо промежуточной папки не исчезает из пути перед двумя точками',()=>{
  const {state}=before(4,'Кнопка не нажимается')
  for(const line of ['cd main.css//../js','cd script.js/./../js','mkdir -p script.js//../test','mv script.js//../script.js js/']){
    const r=playShell(state,line)
    assert.ok(!r||!r.ok&&!r.changed,line)
  }
})

test('запас включает оба файла после исправления имени без сброса шага',()=>{
  const text=before(3,'Текст страницы'),{step}=before(3,'Запас')
  const misplaced=playShell(text.state,'cp ~/notes.txt docs/').state
  const fixed=playShell(misplaced,text.step.cmd).state
  assert.equal(playMissing(text.step,fixed),'')
  const source=playEnter(fixed,step)
  const partial=playShell(source,'mkdir backups/docs && cp docs/project_brief.txt backups/docs/').state
  assert.match(playMissing(step,partial),/notes\.txt/)
  const moved=playShell(JSON.parse(JSON.stringify(partial)),'mv docs/notes.txt backups/docs/').state
  assert.match(playMissing(step,moved),/исходн.*notes\.txt/i)
  const repaired=playShell(moved,'cp backups/docs/notes.txt docs/').state
  assert.equal(playMissing(step,repaired),'')
  assert.deepEqual(playEnter(repaired,before(3,'Проверь запас').step),{cwd:repaired.cwd,files:repaired.files})
  const wrong=playShell(partial,'cp docs/project_brief.txt backups/docs/notes.txt').state
  assert.match(playMissing(step,wrong),/notes\.txt/)
  assert.equal(playMissing(step,playShell(wrong,'cp -R docs backups/').state),'')
  assert.equal(playMissing(step,playShell(partial,'cp docs/notes.txt backups/docs/').state),'')
})
test('перед показом нужны вложенные стили, пустые папки и скрытые имена из текущей витрины',()=>{
  const {step,state}=before(3,'Перед показом')
  const source=playShell(state,'touch assets/styles/main.css && mkdir assets/styles/print && touch assets/.keep').state
  const partial=playShell(source,'mkdir backups/assets && cp -r assets/images backups/assets/ && mkdir backups/assets/styles').state
  assert.match(playMissing(step,partial),/main\.css/)
  const wrongType=playShell(partial,'mkdir backups/assets/styles/main.css').state
  assert.match(playMissing(step,wrongType),/main\.css/)
  const style=playShell(partial,'cp assets/styles/main.css backups/assets/styles/').state
  assert.match(playMissing(step,style),/print/)
  const dirs=playShell(style,'mkdir backups/assets/styles/print').state
  assert.match(playMissing(step,dirs),/\.keep/)
  for(const cmd of ['cp -r assets backups/','cp -R assets/. backups/assets/']){
    const r=playShell(partial,cmd)
    assert.ok(r.ok)
    assert.equal(playMissing(step,r.state),'')
  }
})
test('старая закладка без снимка исходников позволяет закончить копирование',()=>{
  for(const [name,folder] of [['Запас','docs'],['Перед показом','assets']]){
    const {state,step}=before(3,name)
    const saved={cwd:state.cwd,files:state.files}
    const partial=playShell(saved,'cp -r '+folder+' backups/ && touch '+folder+'/.keep').state
    assert.match(playMissing(step,partial),/\.keep/)
    const result=playShell(partial,step.cmd)
    assert.ok(result.ok)
    assert.equal(playMissing(step,result.state),'')
  }
})
test('одинаковый текст оригинала и запаса различается по фактически прочитанному пути',()=>{
  const {step,state}=before(3,'Проверь запас')
  for(const line of ['cat docs/project_brief.txt','cd docs && cat project_brief.txt']){
    const r=playShell(state,line)
    assert.equal(r.out,playShell(state,step.cmd).out)
    assert.match(playMissing(step,r.state,r.out,r.seen),/оригинал.*backups\/docs/i)
    assert.match(playAdvice(step,state,line,r),/оригинал.*backups\/docs/i)
  }
  for(const line of ['cat docs/project_brief.txt backups/docs/project_brief.txt','cd backups/docs && cat project_brief.txt']){
    const r=playShell(state,line)
    assert.equal(playMissing(step,r.state,r.out,r.seen),'')
    assert.equal(playAdvice(step,state,line,r),'')
  }
  const list=playShell(state,'ls backups/docs')
  assert.equal(playMissing(step,state,list.out,list.seen),step.more)
})
test('размеры в соседнем файле не доказывают, что уцелела запасная копия',()=>{
  const {step,state}=before(3,'Проверь запас')
  const damaged=playShell(state,'cp ~/notes.txt backups/docs/project_brief.txt').state
  const both='cat docs/project_brief.txt backups/docs/project_brief.txt'
  const r=playShell(damaged,both)
  assert.match(r.out,/Размеры: от 46 до 56/)
  assert.match(playMissing(step,r.state,r.out,r.seen),/копи.*размер/i)
  assert.match(playAdvice(step,damaged,both,r),/копи.*размер/i)
  const fixed=playShell(damaged,'cp docs/project_brief.txt backups/docs/ && cat backups/docs/project_brief.txt')
  assert.equal(playMissing(step,fixed.state,fixed.out,fixed.seen),'')
})
test('значок уже на месте, перенос вместо копии исправляется без сброса',()=>{
  const {step,state}=before(4,'Значок на вкладке'),line='mv images/logo.svg favicon.svg'
  const moved=playShell(state,line)
  assert.ok(moved.ok)
  const advice=playAdvice(step,state,line,moved)||playMissing(step,moved.state)
  assert.match(advice,/логотип.*images/i)
  assert.doesNotMatch(advice,/Папки .* нет|Вернуть шаг/)
  const repaired=playShell(moved.state,'cp favicon.svg images/logo.svg')
  assert.equal(playMissing(step,repaired.state),'')
})

test('Запас на шагах 10–11 можно потерять, но проверка не предлагает испорченный файл',()=>{
  const damage='cp ~/notes.txt backups/docs/project_brief.txt',overwrite='cp ~/notes.txt docs/project_brief.txt'
  for(const name of ['Безобидная просьба','Размеры пропали']){
    const {state,step}=before(3,name)
    const wrong=playShell(state,damage).state
    if(name==='Безобидная просьба'){
      assert.match(playMissing(step,wrong),/оригинал.*цел.*cp docs/)
      assert.ok(solves(3,name,damage,'cp docs/project_brief.txt backups/docs/',overwrite))
    }
    const lost=playShell(wrong,overwrite).state
    assert.match(playMissing(step,lost),/обеих/)
    assert.ok(!solves(3,name,damage,overwrite,'cp backups/docs/project_brief.txt docs/'))
  }
})
test('ls -l показывает размер содержимого, даже если пустая заготовка называется как фото',()=>{
  for(const [id,index,commands] of [
    [3,12,['touch assets/images/jacket.jpg','ls -l assets/images/jacket.jpg ~/jacket.jpg']],
    [4,11,['mv ~/coat.jpg images/','touch ~/coat.jpg','ls -l ~/coat.jpg images/coat.jpg']]]){
    let state=playState(playLessons[id],index),out
    for(const cmd of commands)({state,out}=playShell(state,cmd))
    const [empty,photo]=out.split('\n')
    assert.match(empty,/student\s+0 /)
    assert.match(photo,/student\s+48213 /)
  }
})


test('последние четыре шага защищают текст и копию, даже если на экране другая задача',()=>{
  const lesson=playLessons[3]
  for(let n=11;n<lesson.steps.length;n++){
    const step=lesson.steps[n],s=playState(lesson,n)
    const broken=playShell(s,'cp -i ~/notes.txt backups/docs/project_brief.txt').yes
    const asked=playShell(broken,step.cmd)
    assert.match(playMissing(step,asked.state,asked.out,asked.seen,asked.copy),/копии.*оригинал/)
    assert.match(playRescue(step,playShell(broken,'cp ~/notes.txt docs/project_brief.txt').state),/обеих/)
    assert.match(playRescue(step,playShell(s,'mv backups/docs backups/save').state),/Сначала верни/)
    assert.match(playRescue(step,playShell(s,'cp ~/notes.txt docs/project_brief.txt').state),/остались в запасе/)
    const fixed=playShell(broken,'cp docs/project_brief.txt backups/docs/').state
    assert.equal(playRescue(step,fixed),'')
    const result=playShell(fixed,step.cmd)
    assert.equal(playMissing(step,result.state,result.out,result.seen,result.copy),'')
  }
})

test('во время замены и восстановления размеров подсказка требует сначала вернуть папку',()=>{
  const lesson=playLessons[3]
  for(const n of [9,10]){
    const s=playState(lesson,n),step=lesson.steps[n]
    assert.equal(playRescue(step,s),'')
    for(const dir of ['docs','backups/docs']){
      const moved=playShell(s,'mv '+dir+' saved').state
      const why=playRescue(step,moved)
      assert.match(why,/Сначала верни/)
      assert.doesNotMatch(why,/Выполни/)
      const restored=playShell(moved,'mv saved '+dir).state
      assert.equal(playRescue(step,restored),'')
      const result=playShell(restored,step.cmd)
      assert.equal(playMissing(step,result.state,result.out,result.seen),'')
    }
    const blocked=playShell(s,'mv docs/project_brief.txt saved').state
    assert.match(playRescue(step,playShell(blocked,'mkdir docs/project_brief.txt').state),/теперь папка/)
  }
})
