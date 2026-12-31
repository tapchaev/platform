// Open only the offline pilot build in disposable profiles. NETWORK_LAYOUT_DIR
// optionally keeps viewport captures and coordinates alongside the local report.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {preview,fit,fitLabels,type} from './preview.mjs'
import {lessons} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {createNetBook,netTraining as train,run} from '../school/net/engine.mjs'

const dir=process.env.NETWORK_LAYOUT_DIR
if(dir)mkdirSync(dir,{recursive:true})
const problems=[],measurements=[],starts=[]
const check=(condition,message)=>{if(!condition)problems.push(message)}
const ready=p=>p.evaluate(async()=>{
  await document.fonts.ready
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
})
async function openLesson(p,url,key,id){
  await p.goto(url+'#/'+key+'/'+id)
  await p.locator(key==='net'?'.nx[data-lesson="'+id+'"]':'.nx-app').waitFor()
  await ready(p)
  await fit(p)
}
async function capture(p,name){
  if(dir)await p.screenshot({path:join(dir,name+'.png'),animations:'disabled'})
}
async function firstScreen(p,key,id){
  const {width,height}=p.viewportSize(),name=width+'x'+height+'-'+key+id
  const app=key==='app'
  const data=await p.locator('.sc.nx').evaluate(root=>{
    const box=e=>{
      if(!e)return null
      const {top,bottom,left,right}=e.getBoundingClientRect()
      return [top,bottom,left,right].map(n=>Math.round(n))
    }
    const at=s=>box(root.querySelector(s)),field=root.querySelector('input')
    return {heading:at('h1'),portrait:at('.sc-face'),title:at('h2'),question:at('#net-prompt'),
      answers:[...root.querySelectorAll('button[data-move]')].map(box),example:at('.sc-cmd'),
      sample:root.querySelector('.sc-cmd code')?.textContent,terminal:at('.sc-term'),input:box(field),
      terms:at('.sc-parts'),details:at('.sc-past summary'),hint:at('.sc-hint'),drawing:at('.nx-graph,.nt-scheme'),
      missing:[...root.querySelectorAll('.nt-node[data-here=false]')].map(n=>n.innerText),
      overflow:document.documentElement.scrollWidth-innerWidth,scroll:Math.round(scrollY)}
  })
  measurements.push({name,...data})
  const inView=rect=>rect&&rect[0]>=0&&rect[1]<=height&&rect[2]>=0&&rect[3]<=width
  const note=label=>name+' '+label
  check(!data.scroll&&!data.overflow,note('окно прокручено при входе или есть горизонтальная прокрутка'))
  check(inView(data.heading)&&inView(data.title),note('заголовки'))
  check(data.heading[2]>=data.portrait[3]+5||data.heading[0]>=data.portrait[1]+5,note('рамка заголовка поверх портрета'))
  if(app){
    check(inView(data.example)&&inView(data.input)&&inView(data.terminal),note('пример и ввод'))
    check(data.sample===apps[id-1].steps[0].do[0].cmd,note('полный образец'))
    if(width<=600){
      check(data.terminal[0]>=data.example[1]&&data.terminal[0]-data.example[1]<=20,note('ввод сразу за примером'))
      check(data.terms[0]>=data.terminal[1]&&data.details[0]>data.terms[1],note('словарь и подробности после ввода'))
    }
    if(id===2||id===3)check((await p.locator('.sc-guide').innerText()).includes('одной строкой'),note('одна команда с переносом'))
    if(id<3){
      check(data.missing.length===1&&data.missing[0]==='Узел скрыт',note('обозначение узла'))
      check((await p.locator('.nt-scheme').getAttribute('aria-label')).includes('Узел скрыт'),note('скрытый узел в описании'))
      const hidden=apps[id-1].scheme.nodes.find(n=>n.at>0)
      check(!(await p.locator('.nt-scheme').getAttribute('aria-label')).includes(hidden.name),note('название скрытого узла в описании'))
    }
  }else{
    check(inView(data.question)&&data.answers.length===(id===1?2:8)&&data.answers.every(inView),note('вопрос и все кнопки'))
    check(data.answers.every(a=>a[1]<=height-8),note('место для рамки фокуса'))
    check(data.answers.every(a=>a[1]-a[0]>=44),note('кнопки меньше 44 px'))
    if(id===1){
      check(!!data.drawing&&await p.locator('.nx-graph .nx-node').count()===3,note('схема'))
      check(!/shop\.lab\./.test(await p.locator('.nx-instruction').innerText()),note('точка после имени'))
      check(/shop\.lab[\s\S]*адрес неизвестен/.test(await p.locator('.nx-facts').innerText()),note('условие поиска'))
    }
  }
  await capture(p,name)
  await fitLabels(p,'.sc-nav a, .nx button:not(.ed-sr), .nx summary')
}

async function focused(p,selector){
  await ready(p)
  const el=p.locator(selector).first()
  const result=await el.evaluate(el=>{
    const r=el.getBoundingClientRect()
    const ring=getComputedStyle(el.closest('.sc-term')||el)
    return {active:el.getRootNode().activeElement===el,visible:r.top>=0&&r.bottom<=innerHeight+1,
      ring:ring.outlineStyle!=='none'&&parseFloat(ring.outlineWidth)>=2}
  })
  assert.deepEqual(result,{active:true,visible:true,ring:true},p.url()+' '+selector+' '+JSON.stringify(result))
}
async function keyboard(p,url){
  const prefix=p.viewportSize().width+'x'+p.viewportSize().height+'-'
  await openLesson(p,url,'net',1)
  await p.locator('.nx .sc-nav a').focus()
  await p.keyboard.press('Tab')
  await focused(p,'[data-move=send]')
  await p.keyboard.press('Space')
  await p.locator('.nx-error[role=alert]').waitFor()
  await p.keyboard.press('Tab')
  await focused(p,'[data-move=dns]')
  await capture(p,prefix+'net1-error')
  await p.keyboard.press('Enter')
  await focused(p,'.sc-go')
  assert.match(await p.locator('.nx-facts').innerText(),/10\.0\.2\.1/)
  await capture(p,prefix+'net1-result')
  await p.keyboard.press('Enter')
  await p.locator('.nx[data-step="1"]').waitFor()
  for(const id of ['site','local']){
    await p.locator('[data-move="'+id+'"]').press('Enter')
    await p.locator('.sc-go').press('Enter')
  }
  await p.locator('.nx[data-step="3"]').waitFor()
  const diagram=p.locator('.nx-graph button')
  assert.equal(await diagram.count(),3)
  await diagram.nth(1).press('Enter')
  await focused(p,'.sc-go')
  await openLesson(p,url,'net',12)
  await p.locator('.nx .sc-nav a').focus()
  for(let n=1;n<=8;n++){
    await p.keyboard.press('Tab')
    await focused(p,'[data-move="'+n+'"]')
  }
  await p.keyboard.press('Enter')
  await p.locator('.nx[data-actions="1"]').waitFor()
  await p.locator('[data-move="3"]').press('Space')
  await focused(p,'.sc-go')
  await p.keyboard.press('Enter')
  await p.locator('.nx[data-step="1"]').waitFor()
  assert.equal(await p.locator('.nx-cells button').count(),8)
  for(const app of apps){
    await openLesson(p,url,'app',app.id)
    await p.locator('.nx .sc-nav a').focus()
    await p.keyboard.press('Tab')
    await focused(p,'#app-command')
    await p.keyboard.press('Tab')
    await focused(p,'.nx-app .sc-past summary')
    await p.keyboard.press('Space')
    await p.locator('.sc-past[open]').waitFor()
    await p.keyboard.press('Shift+Tab')
    await focused(p,'#app-command')
    await p.keyboard.press('Enter')
    await ready(p)
    assert.match(await p.locator('.sc-term [role=status]').innerText(),/пустая/)
    await focused(p,'#app-command')
    // The string is submitted to the course's local JavaScript model.
    for(const beat of app.steps[0].do)await type(p,beat.cmd,'#app-command')
    await p.locator('.nx-app[data-won=true]').waitFor()
    await focused(p,'.sc-go')
    await fit(p)
    await capture(p,prefix+'app'+app.id+'-result')
    await p.keyboard.press('Enter')
    await p.locator('.nx-app[data-step="1"]').waitFor()
    await fit(p)
  }
}

// Recreate one completed exercise in a disposable profile. Use the same
// model and save format as the course rather than replaying unrelated steps.
async function linuxLinks(p,url){
  for(const [id,chapter] of [[3,4],[10,6],[8,7],[14,15]]){
    const i=lessons.findIndex(l=>l.id===id),l=lessons[i]
    for(const returning of [false,true]){
      if(!returning&&![3,10].includes(id))continue
      const entries=new Map(),book=createNetBook(lessons,{getItem:key=>entries.get(key),setItem:(k,v)=>entries.set(k,v)})
      for(const earlier of lessons.slice(0,i))book.finish(earlier.id,100)
      const last=l.steps.at(-1)
      let s=train.start(l,l.steps.length-1)
      for(let j=0;!s.won&&j<10;j++){
        const beat=train.beat(last,s)
        const task=beat?null:train.task(l,s)
        s=beat?run(l,s,beat.cmd):train.move(l,s,task.answer)
      }
      assert(s.won&&last.check(s.net)&&book.keep(l,s))
      await p.goto(url+'#/net')
      await p.locator('.nx-course').waitFor()
      await p.evaluate(rows=>{for(const [k,v] of rows)localStorage.setItem(k,v)},[...entries])
      await p.goto(url+'#/net/'+id+(returning?'?linux='+chapter:''))
      await p.locator('.nx[data-won=true] .sc-go').press('Enter')
      await p.locator('.nx-end').waitFor()
      const links=p.locator('.nx-end .tr-act a')
      const linux=links.nth(returning?0:1)
      assert.equal(await linux.getAttribute('href'),'#/courses/'+chapter)
      check((await linux.innerText()).startsWith(returning?'Вернуться к Linux · ':'По теме в Linux · '),'Linux '+id+' / '+returning)
      if(!returning)assert.equal(await links.first().getAttribute('href'),'#/net/'+lessons[i+1].id)
      await fit(p)
      if(id===3)await capture(p,returning?'finish-from-linux':'finish-net')
    }
  }
}

await preview(async({open,url})=>{
  for(const [w,h] of [[320,568],[320,640],[375,812],[1440,900]]){
    const p=await open(w,h,{isMobile:w<600,hasTouch:w<600})
    for(const [key,id] of [['net',1],['net',12],['app',1],['app',2],['app',3]]){
      await openLesson(p,url,key,id)
      await firstScreen(p,key,id)
    }
    for(const lesson of lessons){
      if([1,12].includes(lesson.id))continue
      await openLesson(p,url,'net',lesson.id)
      await fitLabels(p,'.nx .sc-hint, .nx button[data-move]')
      const start=await p.locator('#net-command, #net-ack, button[data-move]').first().boundingBox()
      check(start&&start.width>0&&start.height>0,w+'×'+h+' '+lesson.title+' нет первого действия')
      if(start){
        const bottom=Math.round(start.y+start.height)
        starts.push({w,h,id:lesson.id,top:Math.round(start.y),bottom})
        check(bottom<=h&&start.y>=0,w+'×'+h+' '+lesson.title+' первое действие до '+bottom)
        if([13,14].includes(lesson.id)){
          const end=await p.locator('button[data-move]').last().boundingBox()
          check(end.y+end.height<=h-6,w+'×'+h+' '+lesson.title+' последний ответ')
        }
        if(w===320&&[13,8,14].includes(lesson.id))await capture(p,w+'x'+h+'-net'+lesson.id)
      }
    }
    if(w===1440||h===568)await keyboard(p,url)
    if(w===1440)await linuxLinks(p,url)
    await p.context().close()
  }
  if(dir){
    writeFileSync(join(dir,'measurements.json'),JSON.stringify(measurements,null,2))
    writeFileSync(join(dir,'other-starts.json'),JSON.stringify(starts,null,2))
  }
  assert.deepEqual(problems,[])
  console.log('15 сетевых уроков, 3 приложения, 4 размера окна, управление с клавиатуры и 6 переходов в Linux')
})
