import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))
const brief=id=>data[id].brief.split('## Что прислать')[0]
const blocks=s=>[...s.matchAll(/^BASH\n([\s\S]*?)\n📋/gm)].map(m=>m[1])
const shell=script=>{
  const result=spawnSync('/bin/bash',['--noprofile','--norc','-n'],{input:script+'\n',encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
}
test('10 · all the files for the web permissions task exist before the first step',()=>{
  const prep=brief(29).split('1. Смена владельца')[0]
  assert.match(prep,/sudo touch \/var\/www\/daymayr-project\/settings\.php/)
  shell(prep.split('\n').find(s=>s.includes('backup.sh')))
})
test('18 · local handout, actual logs and the student answers agree',()=>{
  // После вывода может идти реплика ученика, сверяем только сам вывод.
  const turns=data[24].dialogue.map(t=>t.text.split('\n\nОтвет: ')[0])
  for(const n of [87,89,93,96]){
    assert.match(turns[n],/jpeg/)
    assert.doesNotMatch(turns[n],/svg/)
  }
  assert.doesNotMatch(turns.join('\n'),/my\.yodo\.im\/files\/1007232|sudo mkdir -p ~\/project/)
  assert.match(turns[2],/mkdir -p ~\/project/)
  for(const [i,name] of [[2,'task.txt'],[5,'access.log']]){
    const source=turns[i].match(/cat <<'EOF' > ~\/project\/(\S+)\n([\s\S]*?)\nEOF/)
    assert.equal(source[1],name)
    shell(source[0])
    if(i===2)assert.ok(turns[3].includes(source[2]))
    else{
      const lines=source[2].split('\n')
      assert.equal(lines.length,12)
      for(const row of lines)assert.equal(row.match(/"(?:GET|POST) /g)?.length,1)
      assert.doesNotMatch(source[2],/supergadgets/i)
      assert.equal(source[2].split('https://daymayr.test/').length,3)
      assert.ok(turns[6].includes(lines.slice(0,10).join('\n')))
      assert.ok(turns[77].includes(lines.slice(0,5).join('\n')))
      assert.ok(turns[51].includes(lines.find(l=>l.includes('EvilBot'))))
      const bot=lines.filter(l=>l.includes('EvilBot')).map(l=>l.split(' ')[0]).join('\n')
      for(const j of [59,72])assert.ok(turns[j].endsWith(bot))
      const images=lines.filter(l=>/\.(jpg|jpeg|png|gif)/.test(l)).map(l=>l.split(' ')[6]).join('\n')
      for(const j of [94,99])assert.ok(turns[j].endsWith(images))
    }
  }
})
test('24 · explicit port, check before switching, verify from client and write as root',()=>{
  const text=data[48].brief
  for(const command of ['sudo systemctl restart fail2ban','sudo fail2ban-client get sshd actions']){
    assert.equal(text.split(command).length,3)
  }
  assert.doesNotMatch(text,/StrongPass789|sudo cat >|sed -i .*MaxAuthTries\.|sudo systemctl reload sshd/)
  for(const word of ['sudo passwd secadmin','sudo sshd -t','sudo sshd -T','PermitRootLogin no','MaxAuthTries 3','Port 2222','ssh.socket','sudo tee /etc/fail2ban/jail.local','secadmin@'])assert.ok(brief(48).includes(word),word)
  assert.ok(brief(48).indexOf('ufw allow 2222')<brief(48).indexOf('systemctl restart ssh.socket'))
  assert.ok(brief(48).indexOf('secadmin@')<brief(48).indexOf('ufw --force enable'))
  for(const code of blocks(text))shell(code)
})
test('32 · both dependencies can actually be recovered and are referenced in C',()=>{
  const b=data[40].brief
  assert.ok(b.includes('#include <stdio.h>'))
  assert.ok(blocks(b).some(c=>c.startsWith('gcc -o ~/report-generator ')))
  assert.doesNotMatch(b,/rm \/tmp\/libmissing/)
  for(const i of [1,2]){
    assert.ok(b.includes('missing'+i+'_func();'))
    assert.ok(b.includes('~/libmissing'+i+'.so.'+i))
  }
})
test('33 · intact heredocs, root writes and all the cron steps in the answer',()=>{
  const text=data[44].brief
  assert.doesNotMatch(text,/sudo cat >|^ +EOF$|^cat \/var\/log$/m)
  for(const dest of ['/etc/systemd/system/serverwatch.service','/usr/local/bin/server_check.sh']){
    const b=blocks(text).filter(v=>v.startsWith('sudo tee '+dest+' '))
    assert.equal(b.length,2)
    assert.equal(b[0],b[1])
    shell(b[0])
  }
  assert.equal(text.split('*/5 * * * * /usr/local/bin/server_check.sh').length,3)
})
test('41 · only a partition can get ext4, a filesystem UUID and a mount',()=>{
  const b=data[46].brief
  assert.doesNotMatch(b,/(?:mkfs.ext4|mount|blkid(?: -s UUID -o value)?) \/dev\/loop10(?:\s|\))/)
  for(const op of ['lsblk','mkfs.ext4','mount','blkid','findmnt --verify','umount'])assert.ok(brief(46).includes(op),op)
  assert.ok(brief(46).includes('sudo pvcreate /dev/loop11'))
  assert.ok(brief(46).includes('df -h /mnt/lvm_data'))
})
test('45 · the report never requests a voicemail secret',()=>{
  assert.doesNotMatch(brief(9),/Пароли, которые ты установил/)
  assert.match(brief(9),/без паролей/i)
})
test('48 · executable Python and an explicit launch, original monitoring conditions',()=>{
  const b=brief(15)
  const script=b.split("#!/usr/bin/env python3\n")[1].split('\nPYEOF')[0]
  const r=spawnSync('python3',['-c','import ast,sys; ast.parse(sys.stdin.read())'],{input:script,encoding:'utf8'})
  assert.equal(r.status,0,r.stderr)
  assert.match(b,/^sudo \/usr\/local\/bin\/video_converter.py$/m)
  assert.match(b,/chmod 666/)
  assert.ok(data[15].brief.includes('log[/var/log/video_converter_errors.log,ERROR] > 0'))
})
