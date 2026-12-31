// A second, separate browser session using hand-picked plausible answers.
// These diagnostic strings are never executed or added to the course.
import {createRequire} from 'node:module'
import {writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {chapters} from '../school/path.mjs'
const [url='http://127.0.0.1:58618/',out]=process.argv.slice(2)
const {chromium}=createRequire(import.meta.url)('playwright')
const variants={
  1:['uname -n','id -un','pwd -P','cat /etc/hostname'],
  2:['ls ~','cd ~/sites','mkdir -p catalog','cd ./catalog','pwd -L','mkdir -p images','cd ./images','pwd -P'],
  3:'ls ./assets/',4:'ls -1 images',11:'ls -la',35:'ls -l ./run',36:'command -v apache2',28:'id -Gn',
  41:'id -Gn zarina.r',29:'ls -l ./index.html',31:'umask -S',43:'ls -al /srv/daymayr',26:'apt show "curl"',
  27:'dpkg -l | grep -i exim4',12:'systemctl is-enabled nginx.service',20:'nginx -t',17:'wc -l < access.log',
  24:"grep -E '\" 40(3|4) ' ~/project/access.log" ,42:'grep -c ERROR ./data/raw/events.log',23:'dig +short git.office.local',
  6:'sudo nginx -t',45:'ip r',37:'id -Gn dev_user',48:'sudo ufw status verbose',7:'systemctl is-active smbd.service',
  5:'chmod u+x ~/backup.sh',10:'crontab -l  ',21:'tar -tf /var/backups/istore-backup-$(date +%F).tar.gz',
  47:'/home/student/istore/server_monitor.sh --help',18:' /usr/bin/nice ',19:'ps -o pid,ni,comm -p 42',
  40:'/sbin/ldconfig -p',44:'ps aux --sort=-%mem | head -6',38:'df -h /var/log/',32:'lsblk -o NAME,SIZE,TYPE,FSTYPE',
  34:'findmnt /dev/sdb1',33:'lsblk --fs',13:'systemctl   get-default',22:'cat  /proc/mdstat',25:'sudo lvs',
  46:'df -h /mnt/lvm_data/',39:'df --human-readable',16:'ping -c 4 10.10.10.3',8:'systemctl status asterisk.service',
  9:'fwconsole --version ',30:'dig +short mail.daymayr.test',14:'systemctl is-active zabbix-agent.service',
  15:'ls -1 /var/photostock/queue | wc -l',49:'curl -4 -sS https://daymayr.test/index.php --cacert /etc/ssl/certs/daymayr.crt'
}
const browser=await chromium.launch({channel:'chrome'})
const p=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'})
p.setDefaultTimeout(11500)
const rows=[],errors=[]
p.on('pageerror',err=>errors.push(err.message))
await p.route(uri=>!uri.href.startsWith(url),r=>r.abort())
const find=s=>p.locator(s).first()
try{
 const order=chapters.flatMap(t=>t.ids)
 for(const [k,id] of order.entries()){
    const answer=variants[id]
    const row={position:k+1,id,answer}
    await p.goto(url+'#/lesson/'+id)
    if(id>=3)await p.waitForFunction(id=>JSON.parse(localStorage.getItem('cyborg.linux.path.v1')||'{}').last===id,id)
    if(id<=2){
      for(const line of answer){await p.fill('#fl-in',line);await p.press('#fl-in','Enter')}
      await find('.fl-actions').waitFor()
      row.matched=true
    }else{
      if(id<=4){
        await find('.pilot-mode').click()
        for(let i=0;i<(id===3?8:9);i++)await find('.pilot-next').click()
      }else{
        const reply=find('.responses button')
        await reply.waitFor()
        const rect=await reply.boundingBox()
        row.replyInsideViewport=rect.y>=0&&rect.y+rect.height<=720
        row.replyY=Math.round(rect.y+rect.height)
      }
      const edit=find('.codeArea textarea')
      const msg=find('.workbench [role=status]')
      const before=await msg.innerText()
      await edit.fill(answer)
      assert.equal(await edit.inputValue(), answer)
      await edit.press('Enter')
      await p.waitForFunction(old=>document.querySelector('.workbench [role=status]')?.innerText!==old,before)
      row.matched=!!(await find('.workbench .full').count())
      row.automaticSolution=!row.matched&&/Ожидается:|Ожидалось:|Правильная команда:/.test(await msg.innerText())
    }
    rows.push(row)
 }
 // Only the two automatic introductions should have been credited.
 assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage['cyborg.linux.path.v1']).history.map(e=>e.id)),[1,2])
 assert.deepEqual(errors,[])
 assert.equal(rows.length,49)
 console.log('Matched', rows.filter(x=>x.matched).length,'/ 49')
 console.log('Review variants', rows.filter(x=>!x.matched).map(x=>x.position))
 console.log('CTA below viewport', rows.filter(x=>x.replyInsideViewport===false).map(x=>[x.position,x.replyY]))
}finally{
 if(out)writeFileSync(out,JSON.stringify({rows,errors},null,2)+'\n')
 await browser.close()
}
