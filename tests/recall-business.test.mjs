import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters} from '../school/path.mjs'
import {first} from '../school/recall-first.mjs'
import {familiar} from '../school/recall-more.mjs'
import {changes,createChecker,practiceResponse} from '../school/recall.mjs'

// Те же две проверки, что при переходе из первого шага сразу к самопроверке.
const ids=chapters.flatMap(c=>c.ids).slice(41)
const second={...changes,...familiar},check=createChecker(changes)
const init=new Function('RECALL_FIRST','recallChecker','checkRecall','recallTasks','sessionStorage',
  readFileSync(new URL('../school/recall-steps.js',import.meta.url),'utf8')+';return recallFirst')
const stage=storage=>init(first,createChecker,check,second,storage)
const start=createChecker(Object.fromEntries(ids.map(id=>[1000+id,first[id]])))
const run=(id,line)=>start(1000+id,line)

test('№42 · для решения нужны раздел сайта и место с запасом под журналы',()=>{
  const task=first[39]
  assert.equal(task.editor,'Перенос')
  assert.match(task.task,/31 ГиБ/)
  assert.match(task.task,/8 ГиБ/)
  assert.match(task.sample,/df -h \/var\/www\/html\n.*Avail.*\n\/dev\/sda4\s+40G\s+190M\s+38G\s+1%\s+\/var/)
  assert.ok(changes[39].output.includes(task.sample.split('\n').at(-1)))
  for(const line of ['/dev/sda4 нет','sda4 Нет','/dev/sda4 NO'])assert.ok(run(39,line).ok,line)
  assert.match(run(39,'/dev/sda4 да').error,/Avail.*журнал/)
  assert.match(run(39,'/var нет').error,/Filesystem/)
  assert.match(task.success,/39 ГиБ.*38 ГиБ/)
})

test('№43 · другая сеть и собственный адрес для выбора соседа видны после возврата',()=>{
  assert.match(first[16].task,/kassa-02/)
  assert.match(changes[16].sample,/kassa-02.*10\.20\.5\.14/)
  for(const name of ['hostname','uname -n']){
    for(const result of [run(16,name),check(16,name)]){
      assert.ok(!result.ok)
      assert.match(JSON.stringify(result),/kassa-02/)
      assert.doesNotMatch(JSON.stringify(result),/app-server/)
    }
  }
  for(const address of ['10.10.10.3','10.20.5.14'])assert.ok(!check(16,'ping -c 4 '+address).ok)
  assert.ok(check(16,'ping -c 4 10.20.5.21').ok)
})

test('№49 · короткая проверка начинается с нового ответа после загрузки',()=>{
  const t=changes[49]
  assert.match(t.task,/перезагрузки/)
  assert.match(t.sample,/301.*\nLocation: https:\/\/daymayr\.test\/index\.php/)
  assert.match(t.success,/SQL/)
  assert.equal(check(49,'curl -k https://daymayr.test/index.php').ok,false)
  assert.equal(check(49,t.command).ok,true)
})

test('№44 · при active запрос контактов отличает регистрацию от профиля и разговора',()=>{
  assert.match(first[8].task,/active/)
  for(const line of ['sudo asterisk -rx "pjsip show contacts"', "sudo asterisk -r -x 'pjsip show contacts'"]){
    const result=run(8,line)
    assert.ok(result.ok,line)
    assert.match(result.output,/Contact: +201\/sip:201@.*\nObjects found: 1/)
    assert.doesNotMatch(result.output,/202/)
  }
  assert.match(first[8].success,/202/)
  assert.match(run(8,'sudo asterisk -rx "pjsip show endpoints"').error,/профил/i)
  assert.match(run(8,'sudo asterisk -rx "core show channels"').error,/разговор|канал/i)
  assert.match(run(8,'sudo asterisk -rx pjsip show contacts').error,/кавыч/)
  assert.match(run(8,'asterisk -rx "pjsip show contacts"').error,/sudo/)
})

test('№46 · доказательство доставки относится к нужной теме и ящику получателя',()=>{
  const task=first[30]
  assert.equal(task.editor,'Письмо')
  assert.match(task.task,/Поставка 81/)
  const rows=task.sample.split('\n').slice(1).map(row=>row.split(/\s{2,}/))
  assert.deepEqual(rows.filter(([,subject])=>subject==='Поставка 81'),
    [['sales','Поставка 81','Отправленные'],['director','Поставка 81','Входящие']])
  assert.ok(rows.some(([user,subject,folder])=>user==='manager'&&subject==='Поставка 18'&&folder==='Входящие'))
  for(const line of ['director Входящие','director@daymayr.test Inbox','director   INBOX'])assert.ok(run(30,line).ok,line)
  assert.match(run(30,'sales Отправленные').error,/копи.*доставк/i)
  assert.match(run(30,'manager Входящие').error,/тем/i)
  assert.ok(!run(30,'director@mail.daymayr.test Inbox').ok)
  assert.match(task.success,/проч/i)
})

test('№47 · прямой опрос с monitor-01 требует адрес нового узла и ключ агента',()=>{
  const ip='192.168.56.41'
  assert.ok(first[14].task.includes(ip))
  assert.match(first[14].task,/monitor-01/)
  for(const line of ['zabbix_get -s '+ip+' -k agent.ping',"sudo zabbix_get -k 'agent.ping' -p 10050 -s "+ip,
    'zabbix_get --host='+ip+' --key=agent.ping','zabbix_get --key agent.ping --host '+ip+' --port 10050'])
    assert.deepEqual(run(14,line),{ok:true,output:'1'},line)
  assert.match(run(14,'ping -c 4 '+ip).error,/агент/)
  assert.match(run(14,'zabbix_get -s 192.168.56.40 -k agent.ping').error,/адрес|IP/)
  assert.match(run(14,'zabbix_get -s '+ip+' -k proc.num[mariadbd]').error,/ключ/)
  for(const extra of [' -s '+ip,' -k agent.ping',' -p 10051',' --port=10050 -p 10050',' -q',' | cat',' ; true'])
    assert.equal(run(14,'zabbix_get -s '+ip+' -k agent.ping'+extra).ok,false,extra)
  assert.match(first[14].success,/истори|регулярн/)
})

for(const [id,old] of [
  [39,['sudo apt update','sudo apt-get update']],
  [8,['sudo systemctl restart asterisk','sudo systemctl restart asterisk.service','systemctl is-active asterisk']],
  [30,['systemctl is-active stalwart','systemctl is-active stalwart.service']],
  [14,['sudo systemctl enable --now zabbix-agent','sudo systemctl --now enable zabbix-agent.service','systemctl status zabbix-agent']]
])test('№'+(42+ids.indexOf(id))+' · прежнее действие не открывает второе задание',()=>{
  const s=stage()
  for(const line of old){
    assert.equal(s.run(id,line).ok,false,line)
    assert.ok(s.open(id))
  }
})

test('№42–49 · после ошибки и перезагрузки задания остаются на своих местах',()=>{
  assert.deepEqual(ids,[39,16,8,9,30,14,15,49])
  const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
  const s=stage(storage)
  for(const id of ids){
    const a=first[id],b=second[id]
    assert.ok(!a.task.includes(a.command)&&!a.hint.includes(a.command),id)
    assert.ok(!a.sample?.replace(/\s+/g,' ').includes(a.command),id)
    assert.equal(s.run(id,b.command).ok,false)
    assert.ok(stage(storage).open(id))
    assert.ok(s.run(id,a.command).ok)
  }
  const again=stage(storage)
  for(const id of ids){
    const {command,output}=second[id]
    assert.ok(!again.open(id))
    assert.deepEqual(again.proof(id),[first[id].command,command])
    assert.equal(changes[id]?check(id,command).output:practiceResponse(id,command,command,output),output)
    again.reset(id)
    assert.ok(stage(storage).open(id))
  }
})
