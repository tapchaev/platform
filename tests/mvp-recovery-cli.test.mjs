import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {copyFileSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const cli=fileURLToPath(new URL('../tools/mvp-recovery.mjs',import.meta.url))
function launch(script=cli,...args){
  const job=spawnSync(process.execPath,[script,...args],{
    cwd:tmpdir(),env:{OPERATOR_MARKER:'private-marker'},encoding:'utf8',timeout:60000})
  assert.ifError(job.error)
  const output=job.stdout+job.stderr
  assert.doesNotMatch(output,/\x1b|private-marker|example\.test|sale-123|\.mjs|\/Users\/|\/tmp\/|file:\/\//)
  return {code:job.status,output}
}

// Run an isolated copy with synthetic test files. The CLI has no input for
// choosing tests, databases or an external endpoint.
function fixture(t,scenario){
  const dir=mkdtempSync(join(tmpdir(),'recovery-cli-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const script=join(dir,'tools','mvp-recovery.mjs')
  mkdirSync(join(dir,'tools'))
  mkdirSync(join(dir,'tests'))
  copyFileSync(cli,script)
  const prelude=`import test from 'node:test'
    import assert from 'node:assert/strict'
    const privateText='sale-123 learner@example.test '+import.meta.url
    console.log(privateText)
    console.error(privateText)
    assert.equal(process.env.OPERATOR_MARKER,undefined)
    for(let i=0;i<`
  writeFileSync(join(dir,'tests','account-restore-links.test.mjs'),prelude+"6;i++)test('link '+i,()=>{})")
  writeFileSync(join(dir,'tests','mvp-order-storage.test.mjs'),prelude+"4;i++)test('term '+i,()=>{})")
  writeFileSync(join(dir,'tests','account-recovery-drill.test.mjs'),prelude+"8;i++)test('copy '+i,()=>{})\n"+scenario)
  return launch(script)
}

test('EXT-08 · оператор получает число проверок в каждой группе и значение сигналов готовности',()=>{
  const {code,output}=launch()
  assert.equal(code,0)
  assert.match(output,/Сверка с эталоном.*6 из 6/)
  assert.match(output,/Восстановление на копиях.*9 из 9/)
  assert.match(output,/Перенос и год доступа.*4 из 4/)
  assert.match(output,/ПРОЙДЕНО.*19 из 19.*\d+ мс/)
  assert.match(output,/healthz.*200.*readyz.*503.*200/)
  assert.match(output,/имитатор/i)
})

test('EXT-08 · пропуск, отложенная проверка и неполный набор исключают ложный успех',t=>{
  for(const scenario of ["test.skip(privateText,()=>{})","test.todo(privateText)",""]){
    const {code,output}=fixture(t,scenario)
    assert.equal(code,2)
    assert.match(output,/СБОЙ УПРАЖНЕНИЯ/)
    assert.doesNotMatch(output,/ПРОЙДЕНО/)
  }
})

test('EXT-08 · нарушенное условие блокирует приёмку без публикации текста ошибки',t=>{
  const {code,output}=fixture(t,'test(privateText,()=>assert.fail(privateText))')
  assert.equal(code,1)
  assert.match(output,/Восстановление на копиях.*8 из 9.*№ 9/)
  assert.match(output,/БЛОКИРОВКА/)
  assert.match(output,/не снимайте блокировку/i)
  assert.doesNotMatch(output,/ПРОЙДЕНО/)
})

test('EXT-08 · оборванный прогон и посторонний аргумент не дают заключения о восстановлении',t=>{
  for(const {code,output} of [fixture(t,'throw Error(privateText)'),launch(cli,'/tmp/sale-123.db')]){
    assert.equal(code,2)
    assert.match(output,/СБОЙ УПРАЖНЕНИЯ/)
    assert.doesNotMatch(output,/ПРОЙДЕНО/)
  }
})
