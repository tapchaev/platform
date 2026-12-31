import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {first} from '../school/recall-first.mjs'
import {changes,createChecker} from '../school/recall.mjs'
import {playLessons,playState,playShell} from '../school/play-lessons.mjs'

const read=file=>readFileSync(new URL('../school/'+file,import.meta.url),'utf8')
const init=new Function('RECALL_FIRST','recallChecker','checkRecall','recallTasks','sessionStorage',read('recall-steps.js')+';return recallFirst')
const check=createChecker(changes)
const tab=()=>{const data=new Map();return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}}
const stage=(storage=tab())=>init(first,createChecker,check,changes,storage)
const root='~/daymayr_project',assets=root+'/assets'

test('№3 · после cd в одной строке действуют те же правила для mkdir',()=>{
  for(const path of ['fonts/','./fonts/','-p fonts','--parents ./fonts']){
    assert.ok(stage().run(3,'cd assets && mkdir '+path).ok,path)
  }
  for(const line of ['cd assets && mkdir fonts/extra','cd assets && mkdir assets/fonts/','cd assets "&&" mkdir fonts/','cd assets && mkdir fonts/ && pwd'])
    assert.equal(stage().run(3,line).ok,false,line)
})

test('№5 · пропущенная точка объясняет, почему файл не будет скрытым',()=>{
  const s=stage()
  for(const name of ['env_vars','./env_vars','~/env_vars']){
    const result=s.run(11,'touch '+name)
    assert.ok(!result.ok)
    assert.match(result.error,/точк.*виден/)
  }
  assert.ok(s.run(11,'touch .env_vars').ok)
})

test('№6 · цель ссылки отсчитывается от images, и после возврата сохраняется именно введённый путь',()=>{
  const storage=tab(),s=stage(storage)
  const bad=s.run(35,'ln -s winter/coat.jpg images/coat.jpg')
  assert.equal(bad.ok,false)
  assert.match(bad.error,/images\/winter/)
  assert.equal(s.run(35,'ln -s ./../winter/coat.jpg images/coat.jpg').ok,true)
  assert.match(stage(storage).output(35,check(35,'ls -l images').output),/20 Nov .* -> \.\/\.\.\/winter\/coat.jpg/)
})

test('№3 · переход в assets не засчитывает создание папки и не открывает проверку списка',()=>{
  const s=stage()
  assert.equal(s.run(3,'mkdir fonts').ok,false)
  assert.ok(s.run(3,'cd assets').ok)
  assert.equal(s.run(3,'pwd').output,'/home/student/daymayr_project/assets')
  assert.match(s.run(3,'ls assets').error,/втором задании/)
  for(const line of ['ls','mkdir assets/fonts','mkdir -p ./assets/fonts','cd assets && mkdir fonts',
    'mkdir font','mkdir fonts other','touch fonts','mkdir fonts && pwd','mkdir "~/daymayr_project/assets/fonts"']){
    assert.equal(s.run(3,line).ok,false,line)
    assert.ok(s.open(3))
  }
  assert.ok(s.run(3,'mkdir fonts').ok)
  assert.equal(s.open(3),false)
  assert.equal(s.prompt(3),root)
  assert.equal(check(3,'ls').ok,false)
  assert.equal(check(3,'ls assets').output,'fonts  images  styles')
})

test('№3 · ls -R показывает дерево assets только во втором задании',()=>{
  const tree='assets:\nfonts  images  styles\n\nassets/fonts:\n\nassets/images:\njacket.jpg  logo.png\n\nassets/styles:'
  assert.deepEqual(check(3,'ls -R assets'),{ok:true,output:tree})
  assert.equal(check(3,'ls ./assets --recursive').output,tree.replaceAll('assets','./assets'))
  assert.equal(check(3,'ls -R '+assets).output,tree.replaceAll('assets','/home/student/daymayr_project/assets'))
  assert.match(stage().run(3,'ls -R assets').error,/втором задании/)
  assert.equal(check(3,'ls -R assets/images').ok,false)
})

test('№3 и №4 · рекурсивный просмотр проекта показывает результат первого задания',()=>{
  const lesson=playLessons[3],end=playState(lesson,lesson.steps.length)
  const project=playShell(end,first[3].command).state
  const catalog='.:\ncatalog  css  images  js\n\n./catalog:\nabout.html  contacts.html  index.html  preview.jpg\n\n./css:\nstyle.css\n\n./images:\nphoto1.jpg  photo2.png  photo3.gif\n\n./js:\nscript.js'
  for(const [id,path,tree] of [[3,root,playShell(project,'ls -R').out],[4,'~/project_catalog',catalog]]){
    assert.match(stage().run(id,'ls -R').error,/втором задании/)
    for(const line of ['ls -R','ls --recursive','ls . -R'])assert.deepEqual(check(id,line),{ok:true,output:tree},line)
    assert.equal(check(id,'ls -R ./').output,tree.replace('.:','./:'))
    assert.equal(check(id,'ls '+path+' --recursive').output,tree.replace(/^\./gm,path.replace('~','/home/student')))
    assert.equal(check(id,'ls -1R').output,tree.replaceAll('  ','\n'))
    for(const line of ['ls .','ls -r','ls -R ..','ls -R ""','ls -R . extra','ls -R | cat','ls -R "'+path+'"'])
      assert.equal(check(id,line).ok,false,line)
  }
  assert.equal(check(4,'ls ./images/ --recursive').output,'./images/:\nphoto1.jpg  photo2.png  photo3.gif')
})

test('№3 · неверный переход не меняет папку, после cd .. снова нужен путь из проекта',()=>{
  const s=stage()
  for(const line of ['cd asset','cd assets/fonts','cd ..','cd assets &&','cd assets\nmkdir fonts','cd assets & & mkdir fonts']){
    assert.equal(s.run(3,line).ok,false,line)
    assert.equal(s.run(3,'mkdir fonts').ok,false)
  }
  assert.ok(s.run(3,'cd ./assets/').ok)
  assert.equal(s.run(3,'cd assets').ok,false)
  assert.equal(s.prompt(3),assets)
  assert.ok(s.run(3,'cd ..').ok)
  assert.equal(s.run(3,'pwd').output,'/home/student/daymayr_project')
  assert.equal(s.run(3,'mkdir fonts').ok,false)
  assert.ok(s.open(3))
  assert.ok(s.run(3,'mkdir assets/fonts').ok)
  assert.equal(s.open(3),false)
})

test('№3 · перезагрузка сохраняет папку только до сброса или открытия второго вопроса',()=>{
  const memory=tab()
  for(const line of ['mkdir ./fonts/','mkdir -p fonts','mkdir ~/daymayr_project/assets/fonts']){
    assert.ok(stage(memory).run(3,'cd assets/').ok)
    const s=stage(memory)
    assert.ok(s.open(3))
    assert.equal(s.prompt(3),assets)
    assert.equal(s.prompt(4),'$')
    assert.equal(stage().prompt(3),root)
    assert.ok(s.run(3,line).ok,line)
    assert.equal(stage(memory).open(3),false)
    assert.equal(stage(memory).prompt(3),root)
    stage(memory).reset(3)
  }
  const s=stage(memory)
  s.run(3,'cd assets')
  s.reset(3)
  assert.equal(s.prompt(3),root)
  assert.equal(stage(memory).run(3,'mkdir fonts').ok,false)
  assert.ok(stage(memory).run(3,'cd assets && mkdir fonts').ok)
})

test('№3 · подсказки учитывают путь и при отключённом хранилище вкладки',()=>{
  const blocked=()=>{throw Error('disabled')}
  const s=stage({getItem:blocked,setItem:blocked})
  assert.match(s.run(3,'mkdir fonts').error,/рядом с assets/)
  assert.ok(s.run(3,'cd "assets"').ok)
  assert.match(s.run(3,'cd assets').error,/cd \.\./)
  assert.match(s.run(3,'mkdir assets/fonts').error,/уже в assets/)
  assert.match(s.run(3,'sudo mkdir fonts').error,/без .*sudo/)
  assert.ok(s.open(3))
  assert.ok(s.run(3,'mkdir fonts').ok)
  assert.equal(s.open(3),false)
})

test('№3 · экран показывает текущую папку, подсказку и историю до самого зачёта',async()=>{
  const s=stage(),slots=[]
  let cursor,finished=false
  const P={
    createElement:(type,props,...children)=>({type,props,children}),
    useRef(current){return slots[cursor++]??={current}},useEffect(){},
    useState(initial){
      const i=cursor++
      slots[i]??=initial
      return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]
    }
  }
  const action=({id,command})=>({unwrap(){
    const first=s.open(id),result=first?s.run(id,command):check(id,command)
    if(!result.ok)throw {data:result}
    return {first,output:result.output}
  }})
  const ui={P,ri:()=>[action],recallFirst:s,recallTasks:changes,BE:x=>x,viewSettings:{address:x=>x},
    PlayScreen:'screen',PlayTerminal:'terminal',PlayCommand:'command'}
  const render=new Function(...Object.keys(ui),read('workshops/ui.js')+';return WorkCheck')(...Object.values(ui))
  const draw=()=>{cursor=0;return render({id:3,field:{current:null},finish:()=>{finished=true}})}
  const send=async line=>{await draw().props.terminal.props.run(line);return draw()}
  for(let i=0;i<2;i++)draw().children[0].children.at(-1).children[0].props.onClick()
  assert.match(JSON.stringify(draw().children),/mkdir assets\/fonts/)
  const entered=await send('cd assets')
  assert.equal(entered.props.step,0)
  assert.equal(entered.props.terminal.props.prompt,assets)
  assert.ok(JSON.stringify(entered.children).includes(assets))
  assert.match(JSON.stringify(entered.children),/mkdir fonts/)
  assert.doesNotMatch(JSON.stringify(entered.children),/mkdir assets\/fonts/)
  const second=await send('mkdir fonts')
  assert.equal(second.props.step,1)
  assert.equal(second.props.hint,0)
  assert.equal(second.props.terminal.props.prompt,root)
  assert.deepEqual(second.props.terminal.props.log.map(l=>l.at),[root,assets])
  assert.equal((await send('ls')).props.step,1)
  const done=await send('ls assets')
  assert.equal(done.props.stage,'checked')
  assert.equal(finished,false)
  await done.children[0].props.onClick()
  assert.ok(finished&&s.open(3))
  assert.equal(s.prompt(3),root)
})

test('№3–4 · подробный список даёт размеры и время, каталог и снимок различимы',()=>{
  const photos=check(4,'ls -l images').output
  for(const name of ['photo1.jpg','photo2.png','photo3.gif']){
    const row=photos.split('\n').find(line=>line.endsWith(' '+name))
    assert.match(row,/^-rw-r--r-- 1 student student +[1-9]\d* +\w+ +\d+ \d\d:\d\d /)
  }
  assert.match(check(3,'ls -la assets').output,/drwxr-xr-x 2 student student +4096 +\w+ +\d+ \d\d:\d\d fonts/)
})
