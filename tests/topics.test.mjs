import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {chapters,minutes} from '../school/path.mjs'
import {ids,parse,said,topics} from '../school/topics/index.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const html=read('index.html')
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={name:')))

test('новые разборы говорят о том, что обещает заголовок',()=>{
  const words={3:/mkdir src assets[\s\S]*-r not specified[\s\S]*Размеры пропали[\s\S]*Вернулись/,4:/mv main\.css css[\s\S]*Это же стили[\s\S]*ls -R[\s\S]*Поправь адреса/,45:/ip route[\s\S]*dig [\s\S]*ss -tlnp/,48:/sshd_config[\s\S]*fail2ban/,44:/ps aux[\s\S]*systemctl[\s\S]*crontab/,
    38:/apt update[\s\S]*lighttpd[\s\S]*unattended/,46:/fdisk[\s\S]*fstab[\s\S]*lvcreate/,43:/groupadd[\s\S]*chmod 770[\s\S]*umask/,
    42:/grep[\s\S]*sort [\s\S]*archive/,47:/#!\/bin\/bash[\s\S]*systemctl is-active[\s\S]*Код/,49:/nginx[\s\S]*php-fpm[\s\S]*mariadb[\s\S]*https/,
    29:/chown[\s\S]*-type d[\s\S]*775[\s\S]*664[\s\S]*www-data/,31:/umask[\s\S]*2770[\s\S]*\/tmp[\s\S]*chmod \+t[\s\S]*visudo/,
    11:/ls -a[\s\S]*\.env_vars[\s\S]*\.bash_history[\s\S]*history 5/,35:/ln -s[\s\S]*broken[\s\S]*ln autumn[\s\S]*ls -li/,36:/grep -r[\s\S]*which make-cover[\s\S]*PATH[\s\S]*find[\s\S]*updatedb[\s\S]*-mtime[\s\S]*>> \/srv\/docs[\s\S]*wc -l/}
  assert.deepEqual(ids.map(String).sort(),Object.keys(words).sort())
  for(const id of ids)assert.match(data[id].dialogue.map(t=>t.text).join('\n'),words[id],id+'')
})
test('прежний разбор остаётся в уроке для повторения',()=>{
  for(const id of ids){
    const {more}=data[id]
    assert.ok(more.title&&more.about&&more.turns.length>50,id)
    assert.doesNotMatch(more.turns[0].text,/^←/)
  }
  assert.match(data[45].more.turns.map(t=>t.text).join('\n'),/dev_khalim/)
})
test('реплики чередуются, этап начинается после ответа ученика, команды целы',()=>{
  for(const id of ids){
    const {dialogue,stages}=topics[id]
    let replies=0
    const starts=new Set([0])
    dialogue.forEach((turn,i)=>{
      if(turn.role==='student'){replies++;assert.notEqual(dialogue[i-1].role,'student',id+'/'+i)}
      else if(dialogue[i-1]?.role==='student')starts.add(replies+1)
      const code=turn.text.match(/```\n([\s\S]*?)\n```/)?.[1]
      if(code)assert.equal(spawnSync('bash',['-n'],{input:code,encoding:'utf8'}).stderr,'',id+'/'+i)
      assert.doesNotMatch(turn.text.split(said).at(-1),/^(?:Сделал|Выполнил|Понял|Записал|Открыл)\b/,id+'/'+i)
    })
    for(const [at,name] of stages)assert.ok(starts.has(at)&&name,id+'/'+name)
    assert.ok(stages.length>=6&&dialogue.length>=40,id)
  }
})
test('ошибка в тексте разбора останавливает сборку',()=>{
  const head='lead а\nreply б\ntodo в\nmore г\nmoreabout д\nend е\n\n== Первый\nА раз\n'
  assert.equal(parse(head+'$ pwd\n> /home\nС два').dialogue.at(-1).text,'Вывод:\n/home'+said+'два')
  assert.throws(()=>parse(head+'С два\nС три'),/two replies/)
  assert.throws(()=>parse(head+'\n== Второй\nА три\nС четыре'),/after a reply/)
  assert.throws(()=>parse(head+'> /home'),/without a command/)
  assert.throws(()=>parse(head+'! два | нет\n! три | нет\nА четыре\nС пять'),/right answer/)
  assert.throws(()=>parse(head+'! два | нет\n!! три | да\nС пять'),/answers a guess/)
  assert.throws(()=>parse(head+'% pwd\n$ ls\nС пять'),/typed and shown/)
})
test('закладка в середине прежнего разбора сбрасывается один раз, зачёт остаётся',()=>{
  const createPath=new Function(read('school/progress.js')+'\nreturn createLinuxPath')()
  const key='cyborg.linux.path.v1',store=new Map([[key,JSON.stringify({history:[{id:45,time:5}],last:48,steps:{},choices:{45:'nnnn',48:'nnnnnn',12:'nn'}})]])
  const start=()=>{
    const path=createPath(chapters,minutes,{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},{},ids)
    const user={history:[],steps:{},choices:{},last:1}
    path.initialize(chapters.map(c=>({lessons:c.ids.map(id=>({id}))})),user)
    return user
  }
  const user=start()
  assert.equal(user.choices[48]||'','')
  assert.equal(user.choices[12],'nn')
  assert.equal(user.choices[45],'nnnn')
  assert.deepEqual(user.history.map(x=>x.id),[45])
  const saved=JSON.parse(store.get(key));saved.choices[48]='nnn';store.set(key,JSON.stringify(saved))
  assert.equal(start().choices[48],'nnn')
})
test('в разборах нет результата без шага, который его даёт',()=>{
  const text=id=>topics[id].dialogue.map(t=>t.text).join('\n'),before=(id,a,b)=>assert.ok(text(id).search(a)>=0&&text(id).search(a)<text(id).search(b),id+' '+a)
  before(48,/apt install -y fail2ban/,/fail2ban-client status/)
  before(48,/ssh -i ~\/\.ssh\/daymayr_lab -p 2222/,/PasswordAuthentication no/)
  before(44,/crontab -e/,/crontab -l/)
  before(46,/tee -a \/etc\/fstab/,/findmnt --verify/)
  before(49,/php8\.1-fpm\.sock failed/,/sed -i 's\/php8\.1-fpm/)
  assert.doesNotMatch(text(38),/ -y /)
  assert.equal(text(38).match(/grep '<title>'/g).length,2)
})
test('предположение: свой ответ и свой отклик Аслана, без выбора разбор читается верно',()=>{
  const pilot=read('school/pilot.js')
  const told=new Function(pilot.slice(pilot.indexOf('function guessTold'),pilot.indexOf('function useGuesses'))+';return guessTold')()
  const guesses=[3,4,11,35,36].flatMap(id=>data[id].dialogue.flatMap((t,i)=>t.guess?[[id,i,t]]:[]))
  assert.ok(guesses.length>=24)
  for(const [id,i,turn] of guesses){
    const {dialogue}=data[id],next=dialogue[i+1]
    assert.equal(turn.role,'student',id+'/'+i);assert.equal(next.role,'teacher',id+'/'+i)
    // Вопрос задаёт Аслан, и до выбора он ответа не говорит.
    assert.equal(dialogue[i-1].role,'teacher',id+'/'+i)
    assert.equal(turn.text,turn.guess[turn.right][0]);assert.ok(next.text.startsWith(turn.guess[turn.right][1]))
    const plain=next.text.slice(turn.guess[turn.right][1].length)
    turn.guess.forEach(([text,say],n)=>{
      const mine=told(dialogue,{[i]:n})
      assert.equal(mine[i].text,text);assert.equal(mine[i+1].text,say+plain)
      assert.equal(mine.length,dialogue.length)
    })
    assert.equal(told(dialogue,{[i]:9})[i].text,turn.text)
  }
  // Верный ответ не стоит всегда на одном месте.
  assert.equal(new Set(guesses.map(([,,t])=>t.right)).size,3)
})
