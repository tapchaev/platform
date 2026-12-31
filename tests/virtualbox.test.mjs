import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {chapters,works} from '../school/path.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {machines,byID,installerSetup} from '../lab/pilot/vbox.mjs'
import * as grade from '../lab/pilot/grading.mjs'
const numbers=chapters.flatMap(c=>c.ids)
test('every practice has a unique, correctly ordered route and actual checks',()=>{
 assert.deepEqual(lessons.map(l=>l.no),numbers.slice(2).map((_,i)=>i+3))
 assert.deepEqual(lessons.map(l=>l.id),numbers.slice(2))
 for(const l of lessons){
  assert.equal(l.id,works[l.n-1])
  assert.ok(l.goal&&l.title&&l.command&&l.steps.length>=2)
  assert.ok(l.ids.length&&l.ids.length<=2&&l.ids.every(byID))
  assert.ok(Object.keys(l.checks).length>=3)
  assert.equal(l.ids.length,l.scripts.length)
  for(const name of l.scripts)execFileSync('/bin/bash',['-n'],{input:readFileSync(new URL('../lab/pilot/scripts/'+name+'.sh',import.meta.url))})
 }
})
test('a lesson moves in the course and keeps its server work',()=>{
 // Saved attempts, receipts and published Lab versions know the work by this number.
 assert.deepEqual(works,[1,2,3,4,11,35,36,28,41,29,31,43,26,27,12,20,17,24,42,23,6,45,37,48,7,5,10,21,47,18,19,40,44,38,32,34,33,13,22,25,46,39,16,8,9,30,14,15,49])
 for(const [id,n,ids] of [[6,21,['blog-01']],[45,22,['client-01','net-01']],[44,33],[18,30],[40,32]]){
  const l=lessons.find(t=>t.id===id)
  assert.equal(l.n,n)
  assert.deepEqual(l.scripts,l.scripts.filter(s=>s.startsWith('check'+n)))
  if(ids)assert.deepEqual([...l.ids].sort(),ids)
 }
})
test('separate disk sets, Debian installation and unique local ports',()=>{
 const ports=machines.flatMap(m=>[m.port,m.http,...(m.forward||[]).map(r=>r[0])]).filter(Boolean)
 assert.equal(new Set(ports).size,ports.length)
 assert.deepEqual(byID('raid-01').disks,[2048,2048])
 assert.deepEqual(byID('disk-01').disks,[5120])
 assert.equal(byID('install-01').os,'install')
 assert.equal(byID('install-01').size,80)
 assert.equal(byID('debian-01').os,'debian')
 assert.equal(byID('app-server').ip,'10.10.10.2')
 assert.equal(byID('db-server').ip,'10.10.10.3')
 assert.ok(!byID('not-mine'))
})
test('grader runs every assigned guest, rejects unrelated output and cannot credit blank output',async()=>{
 for(const t of lessons){
  const calls=[]
  const result=await grade.check(t,async(m,s)=>{calls.push(m.id);assert.ok(s.length>100);return 'unknown-line'},async()=>null)
  assert.deepEqual(result,[])
  assert.deepEqual(calls.sort(),[...t.ids].sort())
 }
})
test('explicit examples only and no missing scripts',()=>{
 assert.deepEqual(lessons.filter(t=>t.example).map(t=>t.n),[3,4,14,20,25,47])
 for(const t of lessons)for(const key of t.prepare||[])assert.ok(readFileSync(new URL('../lab/pilot/scripts/'+key+'.sh',import.meta.url)).length>50)
})

test('only exact check tags count, and HTTP needs a real local Nginx response',async()=>{
 const l=lessons.find(x=>x.n===14)
 const exec=async()=> 'package\nno service\nstatus: syntax\nhtop\n'
 assert.deepEqual(await grade.check(l,exec,async()=>new Response('OK')),['package','htop'])
 assert.deepEqual(await grade.check(l,exec,async()=>new Response('OK',{headers:{server:'nginx/1.26'}})),['package','htop','http'])
})
test('coverage and lifecycle constraints for the exercises',async()=>{
 assert.deepEqual(lessons.filter(t=>t.manual).map(t=>t.n),[25,45,49])
 assert.deepEqual(lessons.filter(t=>t.prepare).map(t=>t.n),[37,38,45,47,48])
 assert.deepEqual(new Set(lessons.flatMap(l=>l.ids)),new Set(machines.map(m=>m.id)))
 assert.equal(new Set(machines.map(m=>m.ip)).size,machines.length)
 assert.equal(lessons.reduce((sum,t)=>sum+Object.keys(t.checks).length,0),250)
 for(const name of ['common','prepare37','prepare38','prepare45','example4','zrepo']){
  execFileSync('/bin/bash',['-n'],{input:readFileSync(new URL('../lab/pilot/scripts/'+name+'.sh',import.meta.url))})
 }
 await assert.rejects(grade.example(lessons.at(-1)),/нет готового/)
})
test('installer key uses the student account, a scoped shutdown rule and the internal adapter',()=>{
 const setup=installerSetup(byID('install-01'),{mac2:'080027ABCDEF'},'ssh-ed25519 test-key')
 execFileSync('/bin/bash',['-n'],{input:setup})
 assert.match(setup,/^keys=\/home\/student\/\.ssh\/authorized_keys$/m)
 assert.match(setup,/\/usr\/sbin\/visudo -c -f -/)
 assert.match(setup,/NOPASSWD: \/usr\/bin\/systemctl poweroff --no-block/)
 assert.doesNotMatch(setup,/NOPASSWD:\s*ALL|\/home\/admin/)
 assert.match(setup,/08:00:27:AB:CD:EF/)
 assert.match(setup,/address 192\.168\.56\.42\/24/)
})
test('fixed ports for both softphones are distinct from VM forwarding rules',async()=>{
 const {voicePorts}=await import('../lab/pilot/voice.mjs')
 assert.equal(voicePorts[0],5070)
 assert.equal(new Set(voicePorts).size,13)
 assert.ok(voicePorts.slice(1).every(p=>p>=16000&&p<=16011))
 assert.ok(!machines.some(m=>m.forward.some(([n])=>voicePorts.includes(n))))
})
test('Debian and ELF regressions from the student walkthrough',t=>{
 const cwd=mkdtempSync(join(tmpdir(),'course-probe-'))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 const probe=(n,prelude)=>execFileSync('/bin/bash',['--noprofile','--norc'],{
  cwd,encoding:'utf8',input:prelude+'\n'+readFileSync(new URL('../lab/pilot/scripts/check'+n+'.sh',import.meta.url),'utf8')
 }).trim().split('\n')
 const debian=state=>probe(13,'pkg(){ return 1; }; web(){ return 1; }; dpkg-query(){ echo "'+state+'"; }')
 assert.ok(!debian('ii').includes('removed'))
 assert.ok(!debian('rc').includes('removed'))
 assert.ok(!debian('').includes('report'))
 writeFileSync(join(cwd,'my_packages.txt'),'atop/stable\nlighttpd/stable\n')
 assert.ok(debian('').includes('removed')&&debian('').includes('report'))
 writeFileSync(join(cwd,'my_packages.txt'),'atop/stable\nlighttpd/stable\nnano/stable\n')
 assert.ok(!debian('ii').includes('report'))
 const exported=list=>{
  writeFileSync(join(cwd,'installed_packages.txt'),list)
  return probe(34,'pkg(){ return 1; }; active(){ return 1; }').includes('export')
 }
 assert.ok(exported('nginx\tinstall\ntree\tinstall\n'))
 assert.ok(exported('ii  nginx  1.22 arm64\nii  tree  2.1 arm64\n'))
 assert.ok(exported('tree/bookworm,now 2.1 arm64 [installed]\nnginx/stable,now 1.22 arm64 [installed,automatic]\n'))
 assert.ok(exported('tree/stable,now 2 arm64 [установлен]\nnginx/stable,now 1 arm64 [установлен, автоматически]\n'))
 assert.ok(!exported('ii  nginx  1 arm64\nrc  tree  2 arm64\n'))
 assert.ok(!exported('nginx/stable 1 arm64\ntree/stable 2 arm64\n'))
 assert.ok(!exported('nginx\tinstall\ntree-doc\tinstall\n'))
 writeFileSync(join(cwd,'report-generator'),'#!/bin/bash\n',{mode:0o700})
 // The guest directory is absent in this fixture. Do not query the host's /opt
 // with GNU find flags. launch-grading.test.mjs checks the permission mask.
 const elf=v=>probe(32,'find(){ return 1; }; readelf(){ echo "libmissing1.so.1 libmissing2.so.'+v+'"; }; ldconfig(){ echo "/opt/missing_libs/libmissing1.so.1 /opt/missing_libs/libmissing2.so.'+v+'"; }')
 const good=elf(2),bad=elf(1)
 assert.ok(good.includes('binary')&&good.includes('cache'))
 assert.ok(!bad.includes('binary')&&!bad.includes('cache'))
 for(const result of [good,bad])assert.ok(result.includes('loose-lib-dir')&&!result.includes('libs'))
})
test('FreePBX recordings must exist for the default channel language or a fallback',t=>{
 const cwd=mkdtempSync(join(tmpdir(),'course-sounds-'))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 const check=readFileSync(new URL('../lab/pilot/scripts/check45.sh',import.meta.url),'utf8')
 const helper=check.match(/recording_ready\(\)\{[\s\S]*?\n\}/)[0].replace('/var/lib/asterisk/sounds/','./')
 const probe=()=>execFileSync('/bin/bash',['--noprofile','--norc'],{cwd,encoding:'utf8',input:[
   'runuser(){ shift 3; "$@"; }',helper,'language=en_US',
   'recording_ready "custom/hello&custom/closed" && echo ready || echo missing'
 ].join('\n')}).trim()
 for(const dir of ['ru/custom','en/custom','custom'])mkdirSync(join(cwd,dir),{recursive:true})
 writeFileSync(join(cwd,'ru/custom/hello.wav'),'hello')
 writeFileSync(join(cwd,'custom/closed.wav'),'closed')
 assert.equal(probe(),'missing')
 writeFileSync(join(cwd,'en/custom/hello.wav'),'')
 assert.equal(probe(),'missing')
 writeFileSync(join(cwd,'en/custom/hello.wav'),'hello')
 assert.equal(probe(),'ready')
})
test('FreePBX installer on Debian leaves routing checks pending',async()=>{
 const l=lessons.find(x=>x.n===45)
 const actual=await grade.checkResult(l,async()=>['debian','installing-freepbx','pbx','unknown-line'].join('\n'))
 assert.deepEqual(actual,{passed:['debian'],installing:true})
 const ready=await grade.checkResult(l,async()=>Object.keys(l.checks).join('\n'))
 assert.deepEqual(ready,{passed:Object.keys(l.checks),installing:false})
})
