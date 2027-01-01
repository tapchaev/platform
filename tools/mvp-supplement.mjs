import {resolve} from 'node:path'

// The regular check can run without an old build or a signed-off local package.
// A supplied build must be verified completely. Never execute archive contents.
export function supplement({MVP_PREVIOUS_FREE_WEB:free,MVP_PREVIOUS_FULL_WEB:full,MVP_PRACTICE_DIR:folder}){
  if(!!free!==!!full)throw Error('Для отката нужны обе сборки предыдущей редакции')
  const jobs=[]
  if(free)jobs.push({args:['--test','tests/mvp-rollback.mjs']},{args:['tests/mvp-rollback-browser.mjs']})
  else jobs.push({label:'rollback',reason:'Для отката нужны MVP_PREVIOUS_FREE_WEB и MVP_PREVIOUS_FULL_WEB предыдущей редакции.'})
  if(folder){
    const dir=resolve(folder)
    jobs.push({program:'python3',args:['-I','-B','-S','lab/practice-only/verify-desktop.py',dir,'--site-port','4173']},
      {args:['tests/mvp-lab-desktop-archive.mjs',dir]})
  }else jobs.push({label:'practice',reason:'Для проверки архивов практикума нужен MVP_PRACTICE_DIR с комплектом для двух систем.'})
  return jobs
}
