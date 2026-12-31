import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as model from '../school/play-lessons.mjs'

// Keep only the component's state between submissions. Reload from the same
// in-memory bookmarks with fresh hooks and the actual lesson handlers.
const read=file=>readFileSync(new URL('../school/'+file,import.meta.url),'utf8')
const source=read('first-login.js')+'\n'+read('play.js')
function lesson(id,bookmark=0,data=new Map()){
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
  let slots,at,screen,render,proof
  const P={
    createElement:(type,props,...children)=>({type,props,children}),
    useState(initial){
      const i=at++
      if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial
      return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]
    },
    useRef(current){return slots[at++]??={current}},
    useEffect(){},useLayoutEffect(){},useMemo:f=>f()
  }
  const globals={...model,P,courseLab:{canInstall:true},localStorage:storage,BE:x=>x,viewSettings:{address:x=>x},studioUI:{},strictUI:{}}
  const action=({attempts})=>({unwrap(){proof=attempts}})
  const redraw=()=>{at=0;screen=render({id,bookmark,field:{current:null},save(){}})}
  function reload(){
    slots=[]
    const {createChapter,PlayLesson}=Function(...Object.keys(globals),source+'\nreturn {createChapter,PlayLesson}')(...Object.values(globals))
    render=id===1?createChapter(P,()=>[action],{history:[]}).Page:PlayLesson
    redraw()
  }
  const terminal=()=>screen.props.terminal.props
  const controls=()=>screen.children[0].children
  reload()
  return {
    reload,terminal,step:()=>screen.props.step+1,proof:()=>proof,
    lines:()=>terminal().log.map(l=>l.cmd),
    content:()=>[terminal().error,...controls().filter(c=>c?.type==='p').flatMap(c=>c.children)].join(' '),
    example:()=>controls().find(c=>c?.props?.step)?.props.step.cmd,
    async send(...lines){for(const line of lines){await terminal().run(line);redraw()}},
    click(label){
      const items=controls().flatMap(c=>c?.props?.className==='sc-links'?c.children:[c])
      items.find(c=>c?.children?.[0]===label).props.onClick()
      redraw()
    }
  }
}

test('№1 · собственная ошибка до разминки и исправление восстанавливаются по одному разу',async()=>{
  const page=lesson(1)
  await page.send('salam','hostname','Whoami','whoami')
  assert.equal(page.step(),6)
  page.reload()
  assert.equal(page.step(),6)
  assert.deepEqual(page.lines().slice(-3),['hostname','Whoami','whoami'])
  assert.match(page.terminal().log.at(-2).out,/command not found/)
  assert.equal(page.terminal().log.at(-1).out,'student')
  await page.send('pwd')
  assert.equal(page.step(),7)
  await page.send('hostname')
  assert.deepEqual(page.proof(),['hostname','whoami','pwd','hostname'])
})

test('№1 · обычная разминка сохраняет оба настоящих ввода whoami',async()=>{
  const page=lesson(1)
  await page.send('salam','hostname','whoami','Whoami')
  page.reload()
  assert.equal(page.step(),5)
  await page.send('whoami')
  page.reload()
  assert.equal(page.step(),6)
  assert.deepEqual(page.lines().slice(-4),['hostname','whoami','Whoami','whoami'])
})

test('№1 · запоздалый ввод в другой вкладке не откатывает разминку на том же шаге',async()=>{
  const data=new Map(),a=lesson(1,0,data)
  await a.send('salam','hostname','whoami')
  const b=lesson(1,0,data)
  await a.send('Whoami','whoami')
  await b.send('Whoami')
  b.reload()
  assert.equal(b.step(),6)
  assert.deepEqual(b.lines().slice(-2),['Whoami','whoami'])
})

test('№1 · ранняя Whoami сохраняет место до или после имени сервера при возврате до исправления',async()=>{
  for(const early of [true,false]){
    const page=lesson(1)
    await page.send('salam',...(early?[]:['uname -n']),'Whoami')
    page.reload()
    assert.equal(page.step(),early?2:3)
    assert.equal(page.lines().at(-1),'Whoami')
    if(early)await page.send('uname -n')
    await page.send('whoami')
    page.reload()
    assert.equal(page.step(),6)
    assert.deepEqual(page.lines().slice(-3),early?['Whoami','uname -n','whoami']:['uname -n','Whoami','whoami'])
  }
})

test('№1 · id -un показывает логин, но не заменяет исправление регистра',async()=>{
  const page=lesson(1)
  await page.send('salam','hostname','Whoami','id -un')
  page.reload()
  assert.equal(page.step(),4)
  await page.send('Whoami','whoami')
  page.reload()
  assert.equal(page.step(),6)
  assert.deepEqual(page.lines().slice(-5),['hostname','Whoami','id -un','Whoami','whoami'])
})

test('№3 · подсказка про ↑ сверяет историю с показанным путём из соседней папки',async()=>{
  const page=lesson(3)
  await page.send('mkdir daymayr-project','mkdir daymayr_project','cd daymayr-project')
  page.reload()
  await page.send('cd daymayr_project')
  page.click('Подсказка')
  page.click('Показать команду')
  assert.equal(page.example(),'cd ~/daymayr_project')
  assert.doesNotMatch(page.content(),/Эта команда уже была/)
  await page.send('cd ~/daymayr_project')
  assert.equal(page.step(),3)
})

test('№3 · после возврата домой подсказка про ↑ доступна для показанной команды',async()=>{
  const page=lesson(3)
  await page.send('mkdir daymayr-project','mkdir daymayr_project','cd daymayr-project','cd daymayr_project','cd ..')
  page.reload()
  page.click('Подсказка')
  assert.doesNotMatch(page.content(),/Эта команда уже была/)
  page.click('Показать команду')
  assert.equal(page.example(),'cd daymayr_project')
  assert.match(page.content(),/Эта команда уже была/)
})

test('№3 · перепутанные имена при cp -i видны после y, чтения и возврата до сброса',async()=>{
  const page=lesson(3,11)
  const why=/Заметки Амины изменились/
  await page.send('cp -i docs/project_brief.txt ~/notes.txt','y')
  assert.match(page.content(),why)
  page.reload()
  assert.equal(page.step(),12)
  assert.match(page.content(),why)
  assert.match(page.terminal().error,/Ответ y разрешил перезапись/)
  await page.send('cat ~/notes.txt')
  assert.match(page.content(),why)
  await page.send('cp -i ~/notes.txt docs/project_brief.txt','n')
  assert.equal(page.step(),12)
  assert.match(page.content(),why)
  page.click('Вернуть шаг к началу')
  page.reload()
  assert.doesNotMatch(page.content(),why)
  await page.send('cp -i ~/notes.txt docs/project_brief.txt','n')
  assert.equal(page.step(),13)
})

test('№3–4 · визит в /home или / не обнуляет частично выполненный шаг при перезагрузке',async()=>{
  for(const path of ['/home','/']){
    const folders=lesson(3,2)
    await folders.send('mkdir src assets','cd '+path)
    folders.reload()
    assert.deepEqual(folders.lines(),['mkdir src assets','cd '+path])
    await folders.send('pwd')
    assert.equal(folders.terminal().log.at(-1).out,path)
    await folders.send('cd ~/daymayr_project','mkdir docs backups')
    assert.equal(folders.step(),4)

    const viewed=lesson(4,8)
    await viewed.send('ls css js','cd '+path)
    viewed.reload()
    await viewed.send('ls ~/project_alpha/images')
    assert.equal(viewed.step(),10)
  }
})
