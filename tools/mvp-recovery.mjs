import {spawnSync} from 'node:child_process'
import {realpathSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

// As a Node test reporter, discard names, diagnostics, output and traces.
export default async function* totals(events){
  let completed
  const problems=[]
  for await(const {type,data} of events){
    if(type==='test:fail')problems.push(data.testNumber)
    if(type!=='test:summary')continue
    // Node 22 may count a file crash as one more test in the overall total.
    if(data.file)completed=data.counts.tests
    else if(completed===data.counts.tests)yield JSON.stringify({...data.counts,problems})
  }
}

const groups=[
  ['Сверка с эталоном','account-restore-links',6],
  ['Восстановление на копиях','account-recovery-drill',9],
  ['Перенос и год доступа','mvp-order-storage',4]
]
function check([label,file,expected]){
  const job=spawnSync(process.execPath,['--test','--test-concurrency=1',
    '--test-reporter='+import.meta.url,'tests/'+file+'.test.mjs'],{
    cwd:new URL('../',import.meta.url),env:{},encoding:'utf8',timeout:60000})
  const {tests,passed,failed,cancelled,skipped,todo,problems}=JSON.parse(job.stdout)
  if(job.error||job.status!==(failed?1:0)||tests!==expected||passed+failed!==expected||
    cancelled||skipped||todo||problems.length!==failed)
    throw Error()
  const detail=failed?' Проверьте сценарии № '+problems.join(', ')+' в этой группе.':''
  console.log(label+' — пройдено '+passed+' из '+expected+'.'+detail)
  return failed
}

function rehearse(){
  const start=performance.now()
  console.log('Локальное упражнение. Временные копии SQLite и имитатор платежей.')
  if(process.argv.length!==2){
    console.error('СБОЙ УПРАЖНЕНИЯ (код 2). Запустите команду без аргументов.')
    return 2
  }
  let failures=0
  for(const group of groups){
    try{failures+=check(group)}
    catch{
      console.error('СБОЙ УПРАЖНЕНИЯ (код 2). Нет полного результата по группе «'+group[0]+'».')
      console.error('Сохраните блокировку. Проверьте Node.js, состав тестов и пропуски. Повторите упражнение.')
      return 2
    }
  }
  if(failures){
    console.error('БЛОКИРОВКА (код 1). Не снимайте блокировку и не открывайте доступ.')
    console.error('Разберите расхождение в указанной группе на одноразовой копии и повторите сверку.')
    return 1
  }
  const total=groups.reduce((sum,group)=>sum+group[2],0)
  console.log('ПРОЙДЕНО (код 0). '+total+' из '+total+' за '+Math.round(performance.now()-start)+' мс.')
  console.log('healthz 200 — база отвечает. При readyz 503 оставьте стенд в изоляции. После сверки readyz возвращает 200.')
  console.log('Старая копия отклонена. На свежей проверены профиль, прогресс, заказ, заявки и подтверждения операций.')
  return 0
}

if(process.argv[1]&&realpathSync(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=rehearse()
