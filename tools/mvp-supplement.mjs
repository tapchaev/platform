import {resolve} from 'node:path'

// The regular check can run without an old build or a signed-off local package.
// A supplied build must be verified completely. Never execute archive contents.
export function supplement({MVP_PREVIOUS_FREE_WEB:free,MVP_PREVIOUS_FULL_WEB:full,
  MVP_PRACTICE_DIR:folder,MVP_TESTER_PRACTICE_DIR:testers}){
  if(!!free!==!!full)throw Error('Для отката нужны обе сборки предыдущей редакции')
  if(folder&&testers&&resolve(folder)===resolve(testers))throw Error('Укажи разные каталоги для локальной Lab и тестеров')
  const jobs=[]
  if(free)jobs.push({args:['--test','tests/mvp-rollback.mjs']},{args:['tests/mvp-rollback-browser.mjs']})
  else jobs.push({label:'rollback',reason:'Для отката нужны MVP_PREVIOUS_FREE_WEB и MVP_PREVIOUS_FULL_WEB предыдущей редакции.'})
  const practice=(path,forTesters)=>{
    const dir=resolve(path),flag=forTesters?['--tester-site']:[]
    const target=forTesters?flag:['--site-port','4173']
    jobs.push({program:'python3',args:['-I','-B','-S','lab/practice-only/verify-desktop.py',dir,...target]},
      {args:['tests/mvp-lab-desktop-archive.mjs',dir,...flag]})
  }
  if(folder)practice(folder,false)
  else jobs.push({label:'practice',reason:'Для локальной Lab нужен MVP_PRACTICE_DIR с архивами Linux, Mac и Windows.'})
  if(testers)practice(testers,true)
  else jobs.push({label:'tester-practice',reason:'Для Lab тестеров нужен MVP_TESTER_PRACTICE_DIR с архивами Linux, Mac и Windows.'})
  return jobs
}

// Failed steps already stop the runner. Only a quick run permits skipped work.
export function completion(results,full){
  const passed=results.filter(item=>item.ok===true&&!item.skipped).length
  const skipped=results.filter(item=>item.skipped===true&&item.ok===null).length
  if(!results.length||passed+skipped!==results.length)throw Error('В отчёте есть незавершённый или ошибочный этап')
  return {passed,skipped,code:full&&skipped?2:0}
}
