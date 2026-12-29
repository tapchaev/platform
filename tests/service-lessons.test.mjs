import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters} from '../school/path.mjs'
import {wordpress} from '../school/wordpress.mjs'
import {asterisk} from '../school/asterisk.mjs'
import {mailTitle} from '../school/mail.mjs'
import {terminal} from '../school/mail-commands.mjs'
import {changes,createChecker} from '../school/recall.mjs'
import {cards} from '../school/review/cards.mjs'

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const rows=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))
const commands=new Map([...html.matchAll(/\{id:(\d+),title:"[^"]*",task:"(?:\\.|[^"\\])*",command:("(?:\\.|[^"\\])*")\}/g)].map(([,id,cmd])=>[Number(id),JSON.parse(cmd)]))
const practice=id=>rows[id].brief.split('## Что прислать')[0]
const dialogue=id=>rows[id].dialogue.map(t=>t.text).join('\n')
const snippets=s=>[...s.matchAll(/^(?:PLAINTEXT|INI)\n([\s\S]*?)\n📋/gm)].map(m=>m[1])

test('46 · one domain across the contents, recall, DNS output and review card',()=>{
  assert.equal(chapters.flatMap(c=>c.ids)[45],30)
  assert.equal(rows[30].dialogue.length,169)
  assert.ok(rows[2].dialogue[0].text.includes(mailTitle))
  assert.equal(commands.get(30),'nslookup mail.daymayr.test')
  assert.equal(cards.find(t=>t.id==='cmd-30').options[0],'`'+commands.get(30)+'`')
  assert.doesNotMatch(html,/Zimbra|mail\.test-domain\.pro/i)
  const check=createChecker(changes)
  for(const tool of ['nslookup','host','dig +short']){
    const r=check(30,tool+' mail.daymayr.test')
    assert.ok(r.ok)
    assert.match(r.output,/192\.0\.2\.46/)
    assert.equal(check(30,tool+' mail.focus-event.pro').ok,false)
  }
})

test('46 · preserve CPU check, record the time zone in both copies of audit.sh',()=>{
  const pieces=rows[30].brief.split('## Что прислать на проверку')
  assert.equal(pieces.length,2)
  for(const text of pieces){
    assert.equal(text.split('timedatectl show -p Timezone --value').length,2)
    assert.equal(text.split("grep 'model name' /proc/cpuinfo | head -1").length,2)
  }
  assert.match(pieces[0],/mail\.daymayr\.test/)
  assert.match(pieces[0],/Europe\/Moscow/)
})

test('46 · copyable manual setup in order, local-only mail, three different users',()=>{
  const text=dialogue(30), blocks=snippets(text)
  assert.doesNotMatch(text,/sudo daymayr-mail|mail\.focus-event\.pro/i)
  assert.deepEqual(new Set(blocks),new Set(Object.values(terminal)))
  let cursor=-1
  for(const key of ['apt','download','verify','bin','unpriv','unit','boot','init','recovery','dom','domain','https','cert','ports','policy','director','manager','sales','list','normal','round','db','php','nginx','check']){
    const next=blocks.indexOf(terminal[key])
    assert.ok(next>cursor,key)
    cursor=next
  }
  assert.match(terminal.unit,/IPAddressDeny=any\nIPAddressAllow=localhost/)
  assert.match(terminal.policy,/"allowRelaying":\{"else":"false"\}/)
  assert.match(terminal.nginx,/listen 127\.0\.0\.1:8846/)
  assert.match(terminal.php,/'verify_peer_name' => true/)
  for(const user of ['director','manager','sales']){
    assert.match(terminal[user],/read -rsp/)
    assert.ok(terminal[user].includes('name:"'+user+'"'))
    assert.ok(text.includes(user+'@daymayr.test'))
  }
})

test('22 and 44 · keep progress positions, simulator checks and both submission screens',()=>{
  const order=chapters.flatMap(c=>c.ids)
  for(const [id,n,length,command] of [[6,22,170,'nginx -t'],[8,44,137,'sudo systemctl status asterisk']]){
    assert.equal(order[n-1],id)
    assert.equal(rows[id].dialogue.length,length)
    assert.equal(commands.get(id),command)
    assert.match(rows[id].brief,/## Что прислать на проверку\n\n1\. Скриншот терминала с результатом выполнения/)
    assert.equal(rows[id].brief.split('## Что прислать на проверку').length,2)
    assert.equal(rows[id].brief.match(/Секретный код:/g)?.length,id===8?2:1)
  }
  assert.throws(()=>wordpress({dialogue:[]}),/dialogue/)
  assert.throws(()=>asterisk({dialogue:[]}),/dialogue/)
})

test('22 · Ubuntu 24.04, PHP package, service and both Nginx configs agree',()=>{
  const talk=dialogue(6)
  const socket='fastcgi_pass unix:/run/php/php8.3-fpm.sock;'
  const server=snippets(talk).find(v=>v.startsWith('server {'))
  assert.ok(server.includes('try_files $uri $uri/ /index.php?$args;'))
  assert.ok(server.endsWith('\n}'))
  assert.ok(snippets(practice(6)).includes(server))
  assert.equal(snippets(talk).filter(s=>s.includes(socket)).length,2)
  for(const text of [talk,practice(6),rows[6].brief.split('Дай правильный ответ\n').at(-1)]){
    assert.match(text,/Ubuntu 24\.04/)
    assert.match(text,/sudo systemctl status php8\.3-fpm/)
    for(const pkg of ['fpm','mysql','mbstring','xml','curl','gd','zip'])assert.ok(text.includes('php8.3-'+pkg))
    assert.doesNotMatch(text,/Ubuntu 22\.04|php8\.1|PHP (Version )?8\.1|systemctl (?:restart|status) php-fpm/i)
    assert.ok(text.includes(socket))
  }
  assert.match(talk,/sudo systemctl restart php8\.3-fpm/)
})
test('21 · a visitor can read a published post after setup, not just a draft',()=>{
  for(const text of [dialogue(6),practice(6),rows[6].brief.split('Дай правильный ответ\n').at(-1)]){
    assert.doesNotMatch(text,/не будем устанавливать WordPress|остановимся на работающем Nginx|финальный рубеж — страница установки/i)
    assert.match(text,/wordpress_db[\s\S]+wordpress_user[\s\S]+localhost[\s\S]+Запустить установку[\s\S]+Установить WordPress[\s\S]+Добавить запись[\s\S]+Опубликовать[\s\S]+приватном окне/)
  }
})
test('44 · one set of PJSIP definitions for three phones and a two-way call',()=>{
  const talk=dialogue(8)
  assert.match(rows[8].dialogue[2].text,/john_coffee[\s\S]+101.+102.+103.+20 секунд/)
  const [accounts,plan]=snippets(practice(8))
  const guided=snippets(talk)
  assert.equal(accounts,guided[0]+'\n\n'+guided[1])
  assert.ok(guided.includes(plan))
  assert.ok(accounts.includes('bind=IP_АТС:5070'))
  assert.equal(accounts.match(/^type=(?:endpoint|auth|aor)$/gm).length,9)
  for(const [number,label] of [[101,'Касса'],[102,'Кухня'],[103,'Менеджер']]){
    const p=accounts.split('['+number+']')
    assert.equal(p.length,3)
    assert.ok(p[1].includes('type=endpoint\ntransport=coffee-udp\ncontext=coffee-internal'))
    assert.ok(p[1].includes(`callerid="${label}" <${number}>\nauth=auth${number}\naors=${number}`))
    assert.ok(p[1].includes(`[auth${number}]\ntype=auth\nauth_type=userpass\nusername=${number}\npassword=ПАРОЛЬ_${number}`))
    assert.ok(p[2].startsWith('\ntype=aor\nmax_contacts=1'))
  }
  assert.ok(plan.includes('exten => _10[12],1,Dial(PJSIP/${EXTEN},20)'))
  for(const text of [talk,practice(8),rows[8].brief.split('Дай правильный ответ\n').at(-1)]){
    assert.doesNotMatch(text,/\bsip\.conf|\bsip (?:reload|show peers)|Dial\(SIP\/|type=friend|secret=|[Бб]ариста|raw\.githubusercontent/)
    assert.match(text,/pjsip show endpoints[\s\S]+pjsip show contacts[\s\S]+core show channels/)
    assert.ok(text.includes('PJSIP/101')&&text.includes('PJSIP/102'))
    assert.ok(text.includes('UDP')&&text.includes('5070'))
  }
})
test('44 · voicemail stays in the walkthrough, with a registered manager and a private PIN',()=>{
  const talk=dialogue(8)
  assert.match(talk,/Dial\(PJSIP\/103,20\)\n same => n,VoiceMail\(103@default,u\)/)
  assert.ok(talk.includes('VoiceMailMain(${CALLERID(num)}@default)'))
  for(const name of ['imap','odbc'])assert.ok(talk.includes('noload => app_voicemail_'+name+'.so'))
  assert.match(talk,/отключи 102[\s\S]*Подключи 103[\s\S]*20 секунд[\s\S]*voicemail\/default\/103\/INBOX\//)
  const guide=snippets(talk).at(-1)
  assert.ok(guide.includes('*97')&&guide.includes('свой PIN')&&guide.includes('Нажми 1'))
  assert.doesNotMatch(talk,/103@internal|voicemail\/internal|PIN\s*[:=—-]?\s*\d+|103 => \d+|пароль\s*[:=]\s*[A-Za-z0-9]+/i)
  assert.doesNotMatch(practice(8),/VoiceMail\(|VoiceMailMain\(|\*97/)
})
