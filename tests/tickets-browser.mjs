// Play through the simulator in a new browser profile. No OS, network probe or stored test answer is used.
import {createRequire} from 'node:module'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const [base='http://127.0.0.1:58618/',out,width='1320',snapshot]=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome'})
const p=await browser.newPage({viewport:{width:+width,height:860},reducedMotion:'reduce'})
p.setDefaultTimeout(12500)
p.setDefaultNavigationTimeout(40000)
await p.route(url=>!!snapshot||!url.href.startsWith(base),r=>!r.request().url().startsWith(base)?r.abort():
  snapshot&&r.request().url()===base?r.fulfill({path:resolve(snapshot),contentType:'text/html'}):r.continue())
const data={tickets:[],errors:[],warnings:[]}
p.on('pageerror',e=>data.errors.push(e.message))
const answers={
  dns:['192.0.2.20','dns','client'],hosts:['Удалить привязку','hosts','dns'],
  port:['443','ports','new'],proxy:['8080','app','config'],cert:['Новый · до 30 июня 2027','cert','date'],
  name:['Переименовать в cover.jpg','images','manifest'],access:['Дать группе право чтения','rights','group'],
  service:['Запустить службу','status','client'],space:['Очистить кеш превью и повторить экспорт','usage','exportLog'],
  root:['/home/student/sites/catalog','version','config']
}
const save=()=>{if(out)writeFileSync(out,JSON.stringify(data,null,2)+'\n')}
try{
 for(const linux of [false,true]){
  const type=linux?'linux':'networks'
  const lab=p.locator(linux?'#linuxlab':'#netlab')
  const s=v=>lab.locator(v).first()
  const b=v=>s(v).click()
  const t=v=>s(v).innerText()
  const shell=async input=>{if(input)await s('#shell').fill(input);await s('#shell').press('Enter')}
  const reload=async()=>{await p.reload();await s('#summary').waitFor()}
  const fact=async id=>{
    if(id==='client'&&!linux){
      await b('[data-host="client"]')
      await b('#inspect [data-test="client"]')
    }else{
      await b('#help')
      await b('[data-input="'+id+'"]')
      assert.ok(await s('#shell').inputValue())
      await shell()
    }
    return await t('#signal')
  }
  await p.goto(base+'#'+(linux?'linux-lab/1':'networks'))
  await s('#tickets').waitFor()
  for(let i=0;i<6;i++){
    if(i>0){
      await b('#tickets')
      await b('[data-case="'+i+'"]')
    }
    const first=linux&&i===0
    const row={type,id:i+1,title:await t('h1'),fixes:[],observations:[]}
    data.tickets.push(row)
    if((await p.evaluate(()=>document.documentElement.scrollWidth))>+width)data.warnings.push([type,i+1,'overflow'])
    await b('#hint')
    await b('dialog details summary')
    row.expandedHint=!!(await t('dialog details p'))
    await b('#back')
    if(first)await b('#begin')
    await shell('oops')
    row.unknown=!!(await t('#output')).trim()
    if(first){
      await shell('mv images/Cover.jpg images/cover.jpg')
      assert.match(await t('#output'),/две проверки/)
      row.noEvidence=true
    }else{
      await b('#diagnose')
      row.noEvidence=await s('dialog[data-mode="short"]').isVisible()
      await b('#back')
    }
    assert.ok(row.noEvidence)
    const observe=async id=>{const output=await fact(id);row.observations.push(id);return output}
    const fix=async id=>{
      const [value,a,c]=answers[id]
      for(const check of [a,c])if(!row.observations.slice(row.start||0).includes(check))await observe(check)
      if(first)await shell('mv images/Cover.jpg images/cover.jpg')
      else{
        await b('#diagnose')
        await s('#reason').selectOption(id)
        await s('#setting').selectOption(value)
        for(const k of [a,c])await s('#proof input[value="'+k+'"]').check()
        const bad=await s('#setting').evaluate((node,v)=>[...node.options].find(o=>o.value&&o.value!==v)?.value,value)
        await s('#setting').selectOption(bad)
        await b('#apply')
        assert.ok(await t('#warning'))
        await s('#setting').selectOption(value)
        await b('#apply')
        if(await s('#warning').isVisible())throw Error(id+' '+await t('#warning'))
      }
      row.start=row.observations.length
      row.fixes.push(id)
      if(await s('#report').isVisible())throw Error('Closed before visitor check')
      if(id==='dns'){
        await observe('cache')
        await b('#time')
      }
    }
    if(!first)await observe('client')
    if(!linux){
      if(i<5)await fix(['dns','port','hosts','proxy','cert'][i])
      else{
        const dns=await observe('dns')
        await fix(dns.includes('192.0.2.10')?'dns':'hosts')
        const result=await observe('client')
        await fix(/refused/.test(result)?'port':/502/.test(result)?'proxy':'cert')
      }
    }else if(i<5)await fix(['name','access','service','space','root'][i])
    else{
      await fix('service')
      const result=await observe('client')
      await fix(result.includes('403')?'access':result.includes('404')?'name':'root')
    }
    row.before=await t('#source')
    await reload()
    assert.equal(await t('h1'),row.title)
    assert.ok(!await s('#report').isVisible())
    if(first){await b('#task [data-test=client]');await b('#report')}
    else await observe('client')
    await s('dialog[data-mode=report]').waitFor()
    const report=await t('#content')
    assert.match(report,/HTTP 200/)
    assert.equal(await lab.locator('#content .entry').count(),2*row.fixes.length)
    await b('#close')
    assert.equal(await lab.locator('.photo.fresh').count(),1)
    await reload()
    row.status=await t('#score')
    assert.match(row.status,new RegExp((i+1)+'\\s*/\\s*6'))
    row.reload=true
    console.log(row.type,row.status,row.title,row.fixes.join('+'))
    save()
  }
 }
 assert.deepEqual(data.errors,[])
 if(!snapshot)assert.deepEqual(data.warnings,[])
 assert.equal(data.tickets.length,12)
 console.log('12/12',data.warnings)
}finally{save();await browser.close()}
