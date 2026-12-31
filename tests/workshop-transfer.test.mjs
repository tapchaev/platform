import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {homework} from '../school/homework/index.mjs'

test('Практика отделяет результат разбора от проверки на своей машине',()=>{
  const ids=chapters.flatMap(c=>c.ids)
  const work=n=>homework[ids[n-1]]
  const step=(n,i)=>work(n).steps[i-1].join(' ')

  assert.match(step(25,6),/по SMB.*designer1.*права группы.*чтение и запись/)
  assert.match(step(25,6),/Если есть вторая учётка.*второго дизайнера.*правку от имени первого/)
  const draft=work(28).steps[1].find(part=>part.code)?.code
  assert.match(draft,/mysqldump .*saad_store_db.*\n.*tar -czf .*orders\.sql/)
  assert.match(draft,/-name "saad_store-backup-\*\.tar\.gz" -mtime \+7 -print$/)
  assert.match(step(40,4),/DAYMAYR-40 .*tee \/mnt\/app_logs\/order\.log/)
  assert.match(step(40,5),/cat \/mnt\/app_logs\/order\.log.*DAYMAYR-40/)
  assert.match(work(44).tools,/шагу 4.*только если.*на этой машине.*номера.*план/)
})
