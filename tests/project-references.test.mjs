import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as file,readdirSync as files,existsSync} from 'node:fs'

test('относительные ссылки рабочей документации ведут к существующим файлам',()=>{
  const base=new URL('../',import.meta.url)
  const folders=['docs/audit/2026-12-30/','docs/audit/2026-12-31/','docs/handoff/']
  const docs=['README.md','AGENTS.md','MEMORY.md','ARCHITECTURE.md','ROADMAP.md','CHANGELOG.md',
    'BACKLOG.md','PRODOLZHENIE.md','docs/README.md','docs/workflow.md',
    ...folders.flatMap(dir=>files(new URL(dir,base)).filter(p=>p.endsWith('.md')).map(p=>dir+p))]
  const missing=[]
  for(const name of docs){
    const from=new URL(name,base)
    for(const [,path] of file(from,'utf8').matchAll(/\]\(([^) ]+)\)/g)){
      if(/^(?:[a-z]+:|\/|#)/i.test(path))continue
      const target=new URL(path,from)
      if(!existsSync(target))missing.push([name,path])
    }
  }
  assert.deepEqual(missing,[])
})
