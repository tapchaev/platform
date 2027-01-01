import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as model from '../school/play-lessons.mjs'

const source=readFileSync(new URL('../school/play.js',import.meta.url),'utf8')
// Use the lesson's own buttons and terminal. Only the hooks live in this test.
function lesson(id,name){
  const bookmark=model.playLessons[id].steps.findIndex(s=>s.name===name)
  assert.ok(bookmark>=0,name)
  const step=model.playLessons[id].steps[bookmark]
  const slots=[]
  let at,screen
  const P={
    createElement:(type,props,...children)=>({type,props,children}),
    useState(initial){
      const i=at++
      if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial
      return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]
    },
    useRef(current){return slots[at++]??={current}},
    useEffect(){},useMemo:f=>f()
  }
  const globals={...model,P,BE:x=>x,courseLab:{canInstall:false},viewSettings:{address:x=>x},localStorage:{getItem:()=>null,setItem(){}}}
  const render=Function(...Object.keys(globals),source+'\nreturn PlayLesson')(...Object.values(globals))
  const redraw=()=>{at=0;screen=render({id,bookmark,field:{current:null},save(){}})}
  const controls=()=>screen.children[0].children
  const send=line=>{screen.props.terminal.props.run(line);redraw()}
  const shown=()=>controls().find(c=>c?.props?.step)?.props.step
  redraw()
  return {
    send,
    text:()=>controls().filter(c=>c?.type==='p').map(c=>c.children[0]).join(' '),
    show(){
      for(const label of ['Подсказка','Показать команду']){
        if(shown())break
        const links=controls().find(c=>c?.props?.className==='sc-links')
        links.children.find(c=>c?.children?.[0]===label).props.onClick()
        redraw()
      }
    },
    check(...expected){
      this.show()
      assert.equal(screen.props.step,bookmark)
      // Follow one displayed line at a time, including a return or an overwrite prompt.
      for(let i=0;i<(expected.length||3)&&screen.props.step===bookmark;i++){
        const {cmd,parts}=shown(),line=cmd.split(' && ')[0]
        if(expected.length)assert.equal(cmd,expected[i])
        // The confirmation is one letter. It has a direct instruction instead
        // of a second breakdown of the original cp command.
        if(step.decline&&cmd==='n'){
          assert.match(this.text(),/латинскую букву `n`.*Enter/)
          assert.equal(parts,null)
        }else if(step.parts||!step.at&&cmd.startsWith('cd '))assert.ok(parts,cmd)
        if(parts)assert.equal(parts.map(([word])=>word).join(' '),cmd)
        send(line)
        assert.notEqual(screen.props.terminal.props.log.at(-1).bad,true,line)
        if(i+1<expected.length)assert.equal(screen.props.step,bookmark,line)
      }
      assert.equal(screen.props.step,bookmark+1,name)
    }
  }
}

for(const id of [3,4])for(const step of model.playLessons[id].steps)
  test('№'+id+' · '+step.name+' · из другой папки',()=>{
    const page=lesson(id,step.name)
    page.send('cd ~/documents')
    page.check()
  })

for(const [id,name,lines,...expected] of [
  [3,'Место для каждой вещи',['mkdir docs src'],'mkdir assets backups'],
  [3,'Папки внутри папки',['cd assets'],'mkdir images styles'],
  [3,'Папки внутри папки',['cd assets','mkdir styles'],'mkdir images'],
  [3,'Логотип',['mv ~/logo.png assets/'],'mv assets/logo.png assets/images/logo.png'],
  [3,'Текст страницы',['mv ~/notes.txt docs/project_brief.txt'],'cp docs/project_brief.txt ~/notes.txt'],
  [3,'Запас',['cd docs'],'cd ~/daymayr_project','cp -r docs backups/'],
  [3,'Запас',['mv docs backups/'],'cp -r backups/docs .'],
  [3,'Чтобы не повторилось',['cp -i ~/notes.txt docs/project_brief.txt'],'n'],
  [3,'Снимок куртки',['mv ~/jacket.jpg assets/images/'],'cp assets/images/jacket.jpg ~/jacket.jpg'],
  [3,'Не та папка',['mv src/price.txt .'],'mv price.txt docs/price.txt'],
  [3,'Перед показом',['mv assets backups/'],'cp -r backups/assets .'],
  [4,'Страница развалилась',['cd project_alpha'],'ls'],
  [4,'Сначала папки',['mkdir js images'],'mkdir css'],
  [4,'Кнопка не нажимается',['mv script.js js/'],'mv analytics.js js/'],
  [4,'Кнопка не нажимается',['mv script.js js/','mv analytics.js css/'],'mv css/analytics.js js/analytics.js'],
  [4,'Картинки',['mv background.jpg images/'],'mv logo.svg images/'],
  [4,'Проверь дерево папок',['ls js css'],'ls images'],
  [4,'Проверь дерево папок',['ls css js','cd images'],'ls'],
  [4,'Значок на вкладке',['mv images/logo.svg favicon.svg'],'cp favicon.svg images/logo.svg'],
  [4,'Последняя просьба',['mv ~/coat.jpg images/'],'cp images/coat.jpg ~/coat.jpg','mv ~/sale.js js/'],
  [4,'Последняя просьба',['cp ~/coat.jpg images/'],'mv ~/sale.js js/'],
  [4,'Последняя просьба',['mv ~/sale.js js/'],'cp ~/coat.jpg images/']
])test('№'+id+' · '+name+' · осталось '+expected,()=>{
  const page=lesson(id,name)
  page.show()
  lines.forEach(page.send)
  page.check(...expected)
})

for(const [lines,folder] of [
  [['cd docs','cat project_brief.txt'],'../backups/docs'],
  [['cd backups'],'docs'],
  [['cd backups/docs'],''],
  [[],'backups/docs']
])test('№3 · Проверь запас · '+(lines.join(', ')||'из корня проекта'),()=>{
  const page=lesson(3,'Проверь запас')
  lines.forEach(page.send)
  page.show()
  assert.ok(page.text().includes(folder?'`ls '+folder+'`':'`ls`'))
  if(folder)assert.ok(page.text().includes('`'+folder+'/`'))
  page.check('cat '+(folder?folder+'/':'')+'project_brief.txt')
})

for(const [lines,expected] of [
  [['mv price prices/'],'mv prices/price prices/price.txt'],
  [['mv price prices/','cd prices'],'mv price price.txt'],
  [['cd prices'],'mv ../price price.txt'],
  [['mv price price.txt'],'mv price.txt prices/price.txt'],
  [['mv price "prices/old price"'],"mv 'prices/old price' prices/price.txt"],
  [['cp price prices/'],'mv price prices/price.txt']
])test('№4 · Цена пропала · '+expected,()=>{
  const page=lesson(4,'Цена пропала')
  page.show()
  lines.forEach(page.send)
  const from=expected.slice(3,expected.lastIndexOf(' '))
  assert.ok(page.text().includes('`'+from+'`'))
  page.check(expected)
})
