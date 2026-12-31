import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {runInNewContext} from 'node:vm'
import {readCourse} from '../school/course-copy.mjs'
import {applyMentor} from '../school/mentor.mjs'
import {amendPractice} from '../school/practice-fixes.mjs'
import {attachFirstHomework} from '../school/first-homework.mjs'
import {practice} from '../lab/pilot/practice.mjs'

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const lesson=readCourse(read('school/platform.html')).data[4]
applyMentor(4,lesson)
const legacy=lesson.brief.match(/^bash\n(.+(?:\n.+)*)/m)[1]
amendPractice(4,lesson)
attachFirstHomework(4,lesson)
const blocks=Array.from(lesson.brief.split('## Что прислать')[0].matchAll(/^bash\n(.+(?:\n.+)*)/gm),m=>m[1])
const guide=lesson.homework.steps.slice(0,2).flatMap(step=>step.blocks.map(i=>blocks[i])).join('\n')
const example=read('lab/pilot/scripts/example4.sh')
const keys=Object.keys(practice.find(t=>t.n===4).checks)

function exam(receipt,passed=false){
  const h=(type,props,...children)=>typeof type==='function'?type(props):{type,props,children}
  const create=runInNewContext('('+read('school/virtualbox/exam.js')+')',{
    ox:{4:lesson},bx:'snippet',I_:()=>[],studioUI:{Archive:'archive'}
  })
  const {Exam}=create({createElement:h,useState:value=>[value]})
  const tree=Exam({task:{id:4},card:practice.find(t=>t.n===4),receipt,passed})
  const nodes=node=>node?.type?[node,...node.children.flatMap(nodes)]:[]
  return nodes(tree)
}
const examInputs=()=>exam().find(node=>node.type==='snippet').props.value

test('4 · ранняя проверка оставляет стартовый блок, а повторная попытка сохраняет прежний зачёт',()=>{
  const early=exam({passed:0,total:5,failed:keys})
  assert.equal(early.find(node=>node.type==='snippet').props.value,guide)
  assert.ok(!early.some(node=>node.type==='details'))
  const again=exam({passed:4,total:5,failed:['photos']},true)
  assert.ok(again.some(node=>node.type==='summary'&&node.children.join('').includes('недостающие')))
  assert.ok(again.some(node=>node.type==='p'&&node.children.join('').includes('зачёт сохранён')))
  assert.equal(again.find(node=>node.type==='snippet').props.value,guide)
})

test('4 · общий результат проверки файлов не указывает, какой именно файл отсутствует',()=>{
  const states=failed=>Object.fromEntries(exam({passed:5-failed.length,total:5,failed})
    .filter(node=>node.type==='li').map(node=>[node.children[0],node.props['data-state']]))
  const assets=states(['assets','moved']),html=states(['html','moved'])
  for(const name of ['style.css','script.js']){
    assert.equal(assets[name],'check')
    assert.equal(html[name],'pass')
  }
  for(const name of ['index.html','about.html','contacts.html']){
    assert.equal(html[name],'check')
    assert.equal(assets[name],'pass')
  }
  assert.equal(html['preview.jpg'],'pass')
  assert.equal(states(['copy'])['preview.jpg'],'miss')
})

test('4 · отмечены только проблемные снимки, старый отчёт без номеров просит проверить группу',()=>{
  const states=r=>exam(r).filter(node=>node.props?.['data-check']==='photos').map(node=>node.props['data-state'])
  const partial={passed:4,total:5,failed:['photos']}
  assert.deepEqual(states({...partial,badPhotos:[1,3]}),['miss','pass','miss'])
  assert.deepEqual(states({...partial,badPhotos:[2]}),['pass','miss','pass'])
  assert.deepEqual(states(partial),['check','check','check'])
  assert.deepEqual(states({passed:5,total:5}),['pass','pass','pass'])
  assert.deepEqual(states({...partial,badPhotos:[1],example:true}),['wait','wait','wait'])
})

// Treat the snippets as text only. Each file has its own buffer, including empty legacy files.
function files(source){
  const set=new Map()
  for(const raw of source.split('\n')){
    const line=raw.trim().replaceAll('~/project_catalog/','')
    if(line.startsWith('touch '))for(const name of line.slice(6).split(' '))set.set(name,Buffer.alloc(0))
    const entry=line.match(/^echo '([^']+)' > (photo\d\.\w+)$/)
    if(entry)set.set(entry[2],Buffer.from(entry[1]+'\n'))
    const add=line.match(/^add (\w+\.\w+)(?: '([^']+)')?$/)
    if(add)set.set(add[1],Buffer.from(add[2]?add[2]+'\n':''))
  }
  assert.deepEqual([...set.keys()].sort(),['about.html','contacts.html','index.html','photo1.jpg','photo2.png','photo3.gif','script.js','style.css'])
  return set
}

// With the eight originals correctly filed, only the byte comparison can fail for a fresh copy.
function submit(set,name){
  const preview=Buffer.from(set.get(name))
  return keys.filter(key=>key!=='copy'||preview.equals(set.get('photo1.jpg')))
}

test('4 · те же пять критериев, отдельная копия старого пустого оригинала по-прежнему подходит',()=>{
  assert.deepEqual(keys,['assets','photos','html','copy','moved'])
  const check=read('lab/pilot/scripts/check4.sh').split('\n').find(line=>line.endsWith('&& echo copy'))
  assert.match(check,/! -L catalog\/preview\.jpg && ! catalog\/preview\.jpg -ef images\/photo1\.jpg/)
  assert.match(check,/cmp -s images\/photo1\.jpg catalog\/preview\.jpg/)
  const old=files(legacy)
  assert.equal(old.get('photo1.jpg').length,0)
  assert.deepEqual(submit(old,'photo1.jpg'),keys)
})

for(const [kind,source] of [['разбор',guide],['зачёт',examInputs()],['пример',example]]){
  test('4 · '+kind+' · копия photo2.png даёт 4/5, photo1.jpg даёт 5/5',()=>{
    const set=files(source)
    assert.deepEqual(submit(set,'photo2.png'),['assets','photos','html','moved'])
    assert.deepEqual(submit(set,'photo3.gif'),['assets','photos','html','moved'])
    assert.deepEqual(submit(set,'photo1.jpg'),keys)
    const captions=['photo1.jpg','photo2.png','photo3.gif'].map(name=>set.get(name).toString().trim())
    assert.ok(captions.every(Boolean))
    assert.equal(new Set(captions).size,3)
    assert.match(captions[0],/пиджак/i)
    assert.match(captions[1],/рубашка/i)
    assert.match(captions[2],/шарф/i)
  })
}

test('4 · разбор и зачёт возвращают только недостающие исходники, без решения и перехода по ссылкам',()=>{
  assert.equal(examInputs(),guide)
  assert.doesNotMatch(guide,/\b(?:mv|cp|rm)\b|preview\.jpg/)
  const [beforeWrite,write]=blocks[0].split('echo "$2" > "$1"')
  assert.ok(beforeWrite.includes('for dir in ~/project_catalog ~/project_catalog/{css,js,images,catalog,.daymayr-photos}'))
  assert.match(beforeWrite,/\[\[ -L \$dir \]\].+exit 1[\s\S]+mkdir -p ~\/project_catalog && cd ~\/project_catalog \|\| exit 1/)
  assert.ok(beforeWrite.includes('set -C'))
  assert.ok(beforeWrite.includes('for dir in . css js images catalog'))
  assert.match(beforeWrite,/\[\[ -L \$dir\/\$1 \]\].+return 0/)
  assert.match(write,/^\s+else\s+: > "\$1"\s+fi/)
  assert.equal(blocks[1],'[[ ! -L ~/project_catalog ]] && cd ~/project_catalog')
  if(process.platform!=='win32')for(const input of [guide,example])execFileSync('/bin/bash',['-n'],{input,env:{}})
  assert.match(example,/^set -eu\ncd "\$HOME"\nmkdir project_catalog \|\| exit 40\ncd \.\/project_catalog\n/)
})

test('4 · только создание снимка с подписью отмечает новый набор, старые файлы пропускаются',()=>{
  const lines=guide.split('\n').map(line=>line.trim())
  const mark='mkdir -p .daymayr-photos || exit 1'
  assert.deepEqual(lines.filter(line=>line.startsWith('mkdir ')&&line.includes('.daymayr-photos')),[mark])
  const i=lines.indexOf(mark)
  assert.deepEqual(lines.slice(i-3,i+2),[
    '[[ -e $dir/$1 ]] && return 0','done','if [[ $# == 2 ]]; then',mark,'echo "$2" > "$1"'
  ])
  assert.match(example,/^mkdir css js images catalog \.daymayr-photos$/m)
  assert.doesNotMatch(legacy,/\.daymayr-photos/)
})

test('4 · пример и подсказка оставляют три оригинала и копируют первый снимок',()=>{
  assert.deepEqual(files(example),files(guide))
  assert.match(example,/^mv photo\* images\/$/m)
  assert.match(blocks[3],/^mv photo1\.jpg photo2\.png photo3\.gif images\/$/m)
  for(const source of [example,blocks[4]])assert.match(source,/^cp images\/photo1\.jpg catalog\/preview\.jpg$/m)
})
