// UI checks from P05, U05, U07–10, T08 and the one-terminal replacement
// for the old script editor. Only the public course runs in this preview.
import assert from 'node:assert/strict'
import {preview,ids,models,checks,title,type,fit,history} from './preview.mjs'
import {openPracticeGuide} from './practice-guide.mjs'

await preview(async({open,url})=>{
  for(const w of [1366,375]){
    const p=await open(w,w<700?812:768,{hasTouch:w<700})
    const go=hash=>p.goto(url+'#/'+hash)
    const lesson=(n,suffix='')=>go('lesson/'+ids[n-1]+suffix)
    const room=p.locator('.vm-room:visible'),launch=p.locator('.vm-modes .vm-entry'),back=p.locator('.vm-modes .vm-train')
    const opened=async n=>{
      await room.locator('.sp-practice[data-lesson="'+ids[n-1]+'"]').waitFor()
      assert.equal(await room.count(),1)
      assert.equal(await launch.getAttribute('aria-pressed'),'true')
      assert.equal(await p.locator('dialog.vm-window[open]').count(),0)
      await fit(p)
    }
    const closed=async n=>{
      await room.waitFor({state:'hidden'})
      await p.locator('.sc-play').waitFor()
      assert.equal(await back.getAttribute('aria-pressed'),'true')
      assert.equal(new URL(p.url()).hash,'#/lesson/'+ids[n-1])
    }
    await lesson(5)
    await p.locator('.vm-stages').waitFor()
    assert.equal(await launch.count(),0)
    await lesson(5,'?lab=1');await opened(5)
    await p.goBack();await closed(5)
    await p.goForward();await opened(5)
    await back.press('Enter');await closed(5)
    await launch.press('Enter');await opened(5)
    await p.reload();await opened(5)
    await back.press('Enter');await closed(5)
    assert.ok(await back.evaluate(b=>b===document.activeElement||b.getClientRects().length===0))
    for(let n=3;n<=49;n++){
      await lesson(n,n===5?'?practice=1&lab=1':'?lab=1')
      await opened(n)
      await back.press('Enter')
      await closed(n)
      const input=p.locator('.sc-desk :is(input,textarea)').first()
      const scratch='запись '+n
      assert.equal(await input.inputValue(),'')
      await input.fill(scratch)
      await launch.press('Enter')
      await opened(n)
      await back.press('Enter')
      await closed(n)
      assert.equal(await input.inputValue(),scratch)
    }
    assert.equal((await history(p)).length,0)
    console.log(w,'47 открытий по прежним адресам, переходы и черновики без зачёта')
    for(const [path,selector] of [['','.tr-learn'],['courses','.co-courses'],['profile','.co-profile'],['admin','.co-missing'],['plans','.co-missing'],['author','.co-missing'],['lesson/11','.sc-lesson']]){
      await go(path)
      await p.locator(selector).first().waitFor()
      assert.doesNotMatch(await p.locator('body').innerText(),/Администратор|Тарифы|тестовые платежи|Перезагрузить демо|Логин · demo/i)
      assert.equal(await p.locator('a[href*="/author"],a[href="#/admin"],a[href="#/plans"]').count(),0)
      await fit(p)
    }
    // A single catalog now searches lessons and the related server work.
    for(const path of ['courses','courses?kind=left']){
      await go(path)
      const input=p.getByRole('searchbox',{name:'Найти урок или главу'})
      for(const [term,want] of [['tree',[3,5]],['PHP',[22,49]],['SSH',[24,43]],['ЗАББИХХ',[]],['№ 49',[49]],['Урок 05',[5]],['сети',[43]],['zabbix',[47,48]],...([21,22,30,31,32,33].map(n=>['Урок '+n,[n]]))]){
        await input.fill(term)
        const found=await p.locator('.sp-hit').evaluateAll(nodes=>nodes.map(a=>Number(a.hash.split('/').at(-1).split('?')[0])))
        const numbers=found.map(id=>ids.indexOf(id)+1)
        if(!want.length){
          assert.deepEqual(found,[])
          assert.match(await p.locator('.co-courses [role=status]').first().innerText(),/Ничего не нашлось/)
          await p.getByRole('button',{name:'Сбросить',exact:true}).press('Enter')
          assert.equal(await input.inputValue(),'')
          assert.ok(await input.evaluate(el=>el===document.activeElement))
        }
        if(/^№|^Урок/.test(term))assert.deepEqual(numbers,want)
        for(const n of want)assert.ok(numbers.includes(n),term+' missing '+n+' got '+numbers)
        await fit(p)
      }
    }
    console.log(w,'пути ученика и поиск по обоим фильтрам')
    const guide=async n=>{
      await lesson(n,'?practice=1')
      await opened(n)
      await openPracticeGuide(p,ids[n-1])
    }
    await guide(4)
    assert.equal(await p.locator('.hw-extra').first().evaluate(el=>el.open),false)
    await guide(43)
    await room.locator('a[href="#/lesson/4?blog=1"]').first().press('Enter')
    await p.locator('.hw-extra[open]').first().waitFor()
    await room.locator('a[href="#/lesson/16?practice=1"]').first().press('Enter')
    await opened(43)
    for(const [n,words] of [[43,['Proxmox','VirtualBox']],[45,['FreePBX','15 секунд']],[46,['mail-lab','mail-01']],[47,['15 секунд','Zabbix']],[48,['фотографий','видео']],[49,['витрин','final-01']]]){
      await guide(n)
      const text=await room.locator('.vm-scope').first().innerText()
      for(const word of words)assert.ok(text.includes(word),n+' '+word)
      await fit(p)
    }
    for(const [n,file] of [[21,'test_download.html'],[29,'my_report.txt'],[43,'blog_backup.tar.gz']]){
      await guide(n)
      assert.ok((await room.locator('.vm-temporary').first().innerText()).includes('/tmp/'+file))
    }
    console.log(w,'шесть описаний стендов, три временных файла и задание по блогу')
    for(const [n,bad,good] of [[8,'id -Gn other','id intern'],[10,'ls -l ./main.html','ls -l ./index.html'],
      [13,'apt show curl2','sudo apt show curl'],[25,"smbclient //192.168.56.53/design -U designer2 -c 'put update.txt coat.txt'","smbclient -U designer2 //192.168.56.53/design -c 'put update.txt scarf.txt'"],
      [30,'ps aux --sort=-%cpu | head -6','ps aux --sort=-%mem | head -6'],[31,'nice -n 4','/usr/bin/nice'],[32,'ionice -p 24','ionice -p42'],[33,'/sbin/ldconfig','/sbin/ldconfig -p'],
      [35,'lsblk --tree','lsblk --output NAME,FSTYPE'],[37,'sudo fsck -y /dev/sdb1','sudo fsck -t ext4 -p /dev/sdb1'],
      [46,'dig mail.daymayr.test','dig +short mail.daymayr.test'],[47,'systemctl is-active zabbix-server.service','systemctl is-active zabbix-agent.service']]){
      const id=ids[n-1]
      await lesson(n);await title(p,models[id].steps[0].name)
      await p.locator('.sc-skip').press('Enter')
      const tasks=checks(id)
      if(tasks.length===2)await type(p,tasks[0].command,'#sc-check')
      await title(p,'Самопроверка · '+tasks.length+' из '+tasks.length)
      await type(p,bad,'#sc-check')
      await p.locator('#sc-check').waitFor()
      assert.ok((await p.locator('.sc-term [role=status]').innerText()).length>0,bad)
      assert.ok(!(await history(p)).some(x=>x.id===id))
      await type(p,good,'#sc-check')
      await title(p,'Самопроверка пройдена')
      await p.getByRole('button',{name:'К итогам'}).press('Enter')
      await p.locator('.tr-finish').first().waitFor()
      assert.equal((await history(p)).filter(e=>e.id===id).length,1)
    }
    console.log(w,'12 неверных команд, 12 правильных альтернатив')
    await p.context().close()
  }
})
