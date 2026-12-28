// Read the actual strings attached to the copy controls. Never execute them.
import {createRequire} from 'node:module'
import {writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {openPracticeGuide} from './practice-guide.mjs'
import {chapters} from '../school/path.mjs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const [url='http://127.0.0.1:58618/',out,debug]=process.argv.slice(2)
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome'})
const p=await browser.newPage({viewport:{width:1360,height:940},reducedMotion:'reduce'})
p.setDefaultTimeout(15500)
const rows=[],errs=[],evidence={}
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const source=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))
const order=chapters.flatMap(c=>c.ids)
const work=JSON.parse(html.split('const courseLab=createCourseLab(P,schoolPath,')[1].split(',reviewBook)')[0])
const create=runInNewContext(['plan','exam','ui'].map(name=>readFileSync(new URL('../school/virtualbox/'+name+'.js',import.meta.url),'utf8')).join('\n')+'\ncreateCourseLab',{location:{origin:new URL(url).origin}})
const lab=create({},{order,number:id=>order.indexOf(id)+1},work,{})
// Exercise the real click handler without replacing the user's clipboard.
await p.addInitScript(()=>{
  window.copiedBlocks=[]
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedBlocks.push(text)}}})
})
async function copied(selector){
  return p.locator(selector).evaluateAll(nodes=>{
    window.copiedBlocks=[]
    for(const node of nodes)node.parentElement.querySelector('button').click()
    return window.copiedBlocks
  })
}
p.on('pageerror',e=>errs.push(e.message))
const sha=s=>createHash('sha256').update(s).digest('hex')
const rawText=list=>list.map(x=>x.textContent)
// Export IDs stay fixed. Only these four source layouts are split or
// reordered to separate a worked example from an independent attempt.
function presentation(id,blocks){
  if(id===42){
    const at=blocks.findIndex(s=>s.startsWith('grep -c "ERROR"'))
    assert.ok(at>=0)
    const lines=blocks[at].split('\n')
    assert.equal(lines.length,3)
    blocks.splice(at,1,lines[2],lines[0],lines[1])
  }
  if(id===44){
    const at=blocks.findIndex(s=>s.startsWith('ps aux --sort=-%mem'))
    assert.ok(at>=0&&blocks[at+1].startsWith('ps aux --sort=-%cpu'))
    blocks.splice(at,2,blocks[at+1],blocks[at])
  }
  if(id===5||id===8){
    const last=id===5?'chmod +x ~/backup.sh':'sudo systemctl status asterisk'
    const at=blocks.findIndex(s=>s.endsWith('\n'+last))
    assert.ok(at>=0)
    blocks.splice(at,1,blocks[at].slice(0,-last.length-1),last)
  }
  return blocks
}
try{
  for(const id of chapters.flatMap(c=>c.ids.slice()).filter(i=>i>2)){
    await p.goto(url+'#/lesson/'+id+'?practice=1')
    await openPracticeGuide(p,id)
    const find=s=>p.locator(s).evaluateAll(rawText)
    assert.equal(await p.locator('.hw-response .snippet').count(),0)
    for(const actions of await p.locator('.hw-actions').all())
      await actions.getByRole('button',{name:'Покажи решение',exact:true}).click()
    // The standalone INFO example in #19 is the last line of a source block.
    const tagged=await find(id===42?'.sp-brief .snippet>code':'.sp-brief>.snippet>code, .hw-response>.snippet>code')
    const rawBrief=source[id].brief.split(/^[ \t]*(?:#{1,6}\s*Что прислать на проверку|Подсказки:|После выполнения всех шагов,? (?:предоставь скриншоты|пришлите содержимое)|Пришлите результаты выполнения команд для проверки)/im)[0].trim()
    const visible=lab.instructions(id,rawBrief)
    const expected=Array.from(visible.matchAll(/^BASH\r?\n((?:(?!^BASH$)[\s\S])*?)\r?\n📋[ \t]*$/gm),m=>m[1])
    const direct=(source[id].homework?.steps||[]).flat().filter(x=>x?.code).map(x=>x.code)
    // The four approved commands in #9 and #22 are written directly in the
    // interactive homework. Compare every command after revealing the answers.
    assert.deepEqual(tagged.filter(t=>direct.includes(t)),direct,'Incorrect inline commands '+id)
    assert.deepEqual(tagged.filter(t=>!direct.includes(t)),presentation(id,expected),'Block altered in practice '+id)
    const extras=await find('.sp-brief :is(.rich,.sp-source) .snippet>code')
    const commands=await find('.sp-brief .snippet>code')
    assert.deepEqual(await copied('.sp-brief .snippet>code'),commands,'Wrong clipboard content in homework '+id)
    for(const text of commands)assert.ok(visible.includes(text)||direct.includes(text),id+' snippet changed')
    if(id===48){
      for(const check of ['sudo systemctl restart fail2ban','sudo fail2ban-client get sshd actions'])
        assert.ok(commands.some(c=>c.split('\n').includes(check)),check)
    }
    if(id===40)assert.ok(commands.some(c=>c.startsWith('gcc -o ~/report-generator ')))
    if(id===15)assert.ok(commands.includes('sudo /usr/local/bin/video_converter.py'))
    if(id===9)assert.match(await p.locator('.sp-brief').innerText(),/без паролей и PIN-кодов/)
    const turns=[]
    await p.locator('.vm-modes .vm-train').click()
    await p.locator('.vm-room').waitFor({state:'hidden'})
    if(id===3||id===4){
      await p.locator('.pilot-mode').click()
      for(let j=0;j<(id===3?8:9);j++){
        turns.splice(0,turns.length,...await find('.pilot-thread .snippet>code'))
        await p.locator('.pilot-next').click()
      }
    }else{
      await p.locator('.reader-toggle').click()
      await p.locator('.finalProject').waitFor()
      turns.push(...await find('.thread .turn .snippet>code'))
      assert.deepEqual(await copied('.thread .turn .snippet>code'),turns,'Wrong clipboard content in dialogue '+id)
    }
    const raw=source[id].dialogue.map(t=>t.text).join('\n')
    if(id===6){
      const server=commands.find(c=>c.startsWith('server {'))
      assert.ok(server?.includes('fastcgi_pass unix:/run/php/php8.3-fpm.sock;')&&server.endsWith('\n}'))
      assert.ok(turns.includes(server))
      for(const copy of await p.locator('.sp-brief').allTextContents())assert.match(copy,/Опубликовать[\s\S]+приватном окне/)
    }
    if(id===8){
      const endpoints=commands.find(c=>c.startsWith('[coffee-udp]'))
      const plan=commands.find(c=>c.startsWith('[coffee-internal]'))
      const first=turns.find(c=>c.startsWith('[coffee-udp]'))
      const rest=turns.find(c=>c.startsWith('[102]'))
      assert.ok(rawBrief.includes(first+'\n\n'+rest))
      assert.equal(endpoints,lab.instructions(id,first+'\n\n'+rest))
      assert.ok(turns.includes(plan)&&plan.includes('Dial(PJSIP/${EXTEN},20)'))
      assert.ok(turns.some(c=>c.startsWith('[coffee-internal]')&&c.includes('VoiceMail(103@default,u)')))
      assert.ok(turns.some(c=>c.startsWith('exten => *97')&&c.includes('VoiceMailMain(${CALLERID(num)}@default)')))
      assert.ok(turns.includes('noload => app_voicemail_imap.so\nnoload => app_voicemail_odbc.so'))
    }
    if(id===24){
      const filters=turns.filter(c=>c.startsWith('grep -E')&&c.includes('jpeg'))
      assert.equal(filters.length,4)
      assert.ok(filters.every(c=>!c.includes('svg')))
      for(const file of ['task.txt','access.log']){
        assert.ok(turns.some(c=>c.startsWith("cat <<'EOF' > ~/project/"+file+'\n')&&c.endsWith('\nEOF')))
      }
    }
    const missing=turns.filter(x=>!raw.includes(x))
    if(missing.length)errs.push([id,'transformed',missing.length])
    evidence[id]={explicit:tagged.length,allPractice:commands.length,extra:extras.length,dialogue:turns.length,
      contentSHA:sha(JSON.stringify([commands,turns]))}
    rows.push({id,extras,turns})
  }
  console.log('Practice | explicit | other | conversation',Object.values(evidence).reduce((a,r)=>a.map((v,i)=>v+[r.allPractice,r.explicit,r.extra,r.dialogue][i]),[0,0,0,0]))
  assert.deepEqual(errs,[])
}finally{
  if(out)writeFileSync(out,JSON.stringify(evidence,null,2)+'\n')
  if(debug)writeFileSync(debug,JSON.stringify(rows))
  await browser.close()
}
