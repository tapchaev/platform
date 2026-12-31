// Guest, chosen name and the 12 requests all use the same local identity.
import assert from 'node:assert/strict'
import {preview,fit,go,type} from './preview.mjs'
await preview(async({open,url:base})=>{
  const fromTree=await open(1366,800),guest=await open(360,780)
  const name='Айша-Нур',p=fromTree
  await p.goto(base+'#/register?next=/lesson/1')
  const field=p.locator('.student-welcome input')
  await field.press('Enter')
  assert.ok(await field.evaluate(e=>document.activeElement===e&&e.validity.valueMissing))
  assert.match(await field.evaluate(e=>e.validationMessage),/имя.*Пока без имени/)
  await field.fill('   ')
  await field.press('Enter')
  assert.ok(await field.evaluate(e=>!e.validity.valid))
  await field.fill('<test>')
  await field.press('Enter')
  assert.ok(await field.evaluate(e=>!e.validity.valid))
  await field.fill('  '+name+'   ')
  await field.press('Enter')
  await p.locator('#fl-in').waitFor()
  assert.equal(new URL(p.url()).hash,'#/lesson/1')
  await type(p,'salam','#fl-in')
  await p.reload()
  await p.locator('#fl-in').waitFor()
  assert.match(await p.locator('.sc-instruction').innerText(),/Имя сервера/)
  await p.goto(base+'#map')
  const menu=p.locator('#school .tr-me:visible')
  await menu.waitFor()
  const shown=await menu.locator('.tr-who small').textContent()
  assert.ok((await menu.getAttribute('aria-label')).startsWith(name+', '+shown))
  assert.equal(await menu.locator('.tr-ava').getAttribute('data-initial'),Array.from(name)[0].toUpperCase())
  await menu.press('Enter')
  await p.locator('.co-profile h1').waitFor()
  const row=p.locator('.cb-set .cb-line').filter({has:p.getByText('Имя',{exact:true})})
  await row.locator('summary').press('Enter')
  await row.locator('input').fill('Лейла')
  await row.getByRole('button',{name:'Сохранить',exact:true}).press('Enter')
  await p.locator('#root .tr-head').getByText('Лейла').waitFor()
  await p.reload()
  await p.locator('#root .tr-head').getByText('Лейла').waitFor()
  await fit(p)

  await guest.goto(base+'#/register?next=/lesson/1')
  await guest.getByRole('button',{name:'Познакомиться'}).click()
  assert.match(await guest.locator('.student-welcome input').evaluate(e=>e.validationMessage),/Пока без имени/)
  await guest.getByRole('button',{name:'Пока без имени'}).press('Enter')
  await guest.locator('#fl-in').waitFor()
  await go(guest,base,5)
  assert.doesNotMatch(await guest.locator('.sc-instruction').innerText(),/Саид|Айша-Нур|Лейла/)
  await fit(guest)
  // Some requests do not address the student by name. Keep those intact, too.
  for(const [route,host,personal] of [['networks','#netlab',[1,2,5,6]],['linux-lab','#linuxlab',[1,4,6]]]){
    for(let i=1;i<=6;i++){
      const read=async client=>{
        await client.goto(base+'#'+route+'/'+i)
        const lab=client.locator(host)
        await lab.locator('#summary').filter({hasText:(route==='networks'?'Поломка':'Заявка')+' № 0'+i}).waitFor({state:'attached'})
        const quote=await lab.locator('.lead').textContent()
        assert.doesNotMatch(quote,/Саид, /)
        return quote.split(' · ')[1]
      }
      const named=await read(fromTree),neutral=await read(guest)
      assert.equal(named.includes('Лейла, '),personal.includes(i),route+' '+i)
      assert.equal(neutral,named.replace(/Лейла, (.)/u,(_,letter)=>letter.toUpperCase()))
    }
  }

  await guest.goto(base+'#/profile')
  await guest.locator('.co-profile h1').waitFor()
  const guestName=guest.locator('.cb-set .cb-line').filter({has:guest.getByText('Имя',{exact:true})})
  await guestName.locator('summary').press('Enter')
  const long='Лейла-Амина Мухаммедова'
  await guestName.locator('input').fill(long)
  await guestName.locator('input').press('Enter')
  await guest.locator('#root .tr-head').getByText(long).waitFor({state:'attached'})
  await guest.goto(base+'#map')
  assert.ok((await guest.locator('#school .tr-me:visible').getAttribute('aria-label')).includes(long))
  await fit(guest)
  console.log('Знакомство, гость, 12 заявок с именем и без, перезагрузка, переименование, узкий экран')
})
