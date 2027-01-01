// The generated Lab page lives in memory. All course traffic stays on the
// local preview. No agent, guest machine, payment or external identity is used.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {lessons} from '../lab/pilot/lessons.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'
import {mailLogin,trialBrowser} from './mvp-trial-harness.mjs'

function catalogue(site){
  const port=new URL(site).port
  const [web,agent]=['59010','59011','59012'].filter(p=>p!==port)
  const home=mkdtempSync(join(tmpdir(),'cyberobarg-lab-links-')),folder=join(home,'bundle')
  const stage=fileURLToPath(new URL('../lab/practice-only/desktop/stage.py',import.meta.url))
  try{
    execFileSync('python3',['-I','-B','-S',stage,folder,'--site-port',port,'--web-port',web,'--agent-port',agent],
      {cwd:home,env:{HOME:home,PATH:process.env.PATH,TMPDIR:home}})
    return {url:'http://127.0.0.1:'+web+'/',body:readFileSync(join(folder,'web/index.html'))}
  }finally{rmSync(home,{recursive:true,force:true})}
}

await trialBrowser(async({open,site,jump,engine,requests})=>{
  const lab=await open(375,812),{url,body}=catalogue(site)
  await lab.route(url,r=>r.fulfill({body,contentType:'text/html; charset=utf-8'}))
  await lab.goto(url)
  const checkTitle=t=>'Практика · '+t.no+'. '+t.title
  async function visit(t){
    const row=lab.locator('li[data-work="'+t.n+'"]')
    await lab.locator('#query').fill('Урок №'+t.no)
    await row.locator('.choose').press('Enter')
    const link=lab.locator('#lesson')
    assert.equal(await link.getAttribute('href'),site+'/#/lesson/'+t.id+'?lab=1')
    const [page]=await Promise.all([lab.context().waitForEvent('page',{timeout:7500}),link.press('Enter')])
    await page.waitForLoadState('domcontentloaded')
    assert.equal(page.url(),site+'/#/lesson/'+t.id+'?lab=1')
    assert(await page.evaluate(()=>!window.opener&&!document.referrer))
    return page
  }
  async function close(page){
    await page.close()
    await lab.bringToFront()
    await lab.locator('#back').press('Enter')
  }
  let count=0,total=0
  async function criteria(page,t){
    const brief=page.locator('.vm-room .sp-practice')
    await brief.getByRole('heading',{name:'Критерии проверки',exact:true}).waitFor()
    assert.match(await brief.locator('small').first().textContent(),new RegExp('^Урок '+t.no+' · '))
    const source=lessons.find(x=>x.id===t.id)
    assert.deepEqual(Object.keys(source.checks),Object.keys(t.checks))
    const points=await brief.locator('ol li').allTextContents()
    assert.deepEqual(points,Object.values(source.checks),'номер задания '+t.no)
    assert.equal(await brief.locator('a[href="#/lesson/'+t.id+'"]').count(),1)
    count++
    total+=points.length
  }
  // The first two assignments can be read without an account. No other
  // assignment may be downloaded until the simulated learner has access.
  for(const t of tasks.filter(t=>t.no<=4)){
    const page=await visit(t)
    await criteria(page,t)
    await close(page)
  }
  // Start with the first mismatch between a lab number, lesson ID and position.
  const paid=tasks.filter(t=>t.no>4)
  paid.unshift(paid.splice(paid.findIndex(t=>t.no===21),1)[0])
  for(const [index,t] of paid.entries()){
    const page=await visit(t)
    const locked=page.locator('.ob-locked')
    await locked.getByText(checkTitle(t),{exact:true}).waitFor()
    assert.equal(await page.locator('.sp-practice').count(),0)
    await locked.getByRole('link',{name:'Проверить доступ'}).press('Enter')
    await page.locator('.ob-order').getByText(checkTitle(t),{exact:true}).waitFor()
    if(!index){
      await page.getByRole('link',{name:'Войти и продолжить'}).press('Enter')
      await mailLogin(page,'labreader')
      const sheet=page.locator('.ob-sheet')
      await sheet.locator('form input').check()
      await sheet.locator('form button').click()
      await page.locator('dialog.ob-bank').getByRole('button',{name:'Подтвердить оплату'}).press('Enter')
      await sheet.locator('.ob-waiting').filter({hasText:'11 января 2027'}).waitFor()
      assert(!requests.some(([,path])=>path.startsWith('/full/')))
      jump(61000)
      await page.reload()
    }
    await page.locator('.ob-sheet').getByRole('button',{name:'К заданию',exact:true}).press('Enter')
    await page.waitForURL(site+'/full/#/lesson/'+t.id+'?lab=1')
    await criteria(page,t)
    await close(page)
  }
  assert.equal(requests.filter(([method,path])=>method==='POST'&&path==='/api/order/buy').length,1)
  assert.deepEqual([count,total],[47,250])
  console.log(engine+' · Lab → курс, 47 переходов в новой вкладке, 2 гостевых задания, 45 после входа, 250 критериев по порядку')
})
