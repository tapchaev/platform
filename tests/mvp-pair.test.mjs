import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {brotliCompressSync,gzipSync} from 'node:zlib'
import {mkdtempSync,readFileSync,readdirSync,renameSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {buildPair,checkPair} from '../tools/mvp-pair.mjs'

// A real clean pair. All changes below affect this temporary output only.
test('Две локальные сборки, раздельная выдача и контроль каталога',async t=>{
  const scratch=mkdtempSync(join(tmpdir(),'cyberobarg-pair-test-'))
  t.after(()=>rmSync(scratch,{recursive:true,force:true}))
  const root=join(scratch,'trial'),entry=path=>join(root,path)
  const expected=buildPair(root)
  const check=()=>checkPair(root,expected)
  const manifest=entry('PAIR.json')
  const original=readFileSync(manifest)
  await t.test('Манифест и только два веб-каталога без автономного курса',()=>{
    assert.deepEqual(readdirSync(root).sort(),['PAIR.json','free','full'])
    assert.deepEqual(JSON.parse(original),expected)
    assert.match(expected.use,/127\.0\.0\.1/)
    assert.match(expected.use,/непригодна для публикации/i)
    assert.notEqual(expected.editions.free,expected.editions.full)
    for(const [kind,count] of [['free',4],['full',49]]){
      assert.deepEqual(readdirSync(entry(kind)),['web'])
      const paths=Object.keys(expected.sha256).filter(name=>name.startsWith(kind+'/web/'))
      assert.equal(paths.filter(name=>/\/lesson-\d+-.+\.json$/.test(name)).length,count)
      assert.ok(paths.includes(kind+'/web/index.html.br'))
      assert.ok(paths.includes(kind+'/web/index.html.gz'))
      assert.ok(!paths.some(path=>/\/(install|latest\.json)$/.test(path)))
    }
    check()
  })
  await t.test('Сборка не заменяет существующее дерево',()=>{
    assert.throws(()=>buildPair(root))
    assert.deepEqual(readFileSync(manifest),original)
    check()
  })
  await t.test('Лишние файлы у корня, рядом с web и внутри assets',()=>{
    for(const name of ['index.html','full/index.html','free/web/install','free/web/assets/stale.js']){
      writeFileSync(entry(name),'stale',{flag:'wx'})
      assert.throws(check)
      unlinkSync(entry(name))
    }
    check()
  })
  await t.test('Подмена метки, HTML, gzip или Brotli обнаруживается по независимому эталону',()=>{
    for(const name of ['PAIR.json','free/web/index.html','full/web/index.html.gz','free/web/index.html.br']){
      const file=entry(name),before=readFileSync(file)
      writeFileSync(file,'changed')
      assert.throws(check)
      writeFileSync(file,before)
    }
    check()
  })
  await t.test('Перестановка редакций и внешние ссылки отклоняются',()=>{
    const free=entry('free'),full=entry('full'),other=join(scratch,'other')
    renameSync(free,other)
    renameSync(full,free)
    renameSync(other,full)
    assert.throws(check)
    renameSync(full,other)
    renameSync(free,full)
    symlinkSync(other,free,'dir')
    assert.throws(check)
    unlinkSync(free)
    renameSync(other,free)
    check()
  })
  await t.test('Другая версия gzip допустима только с исходным HTML и своей контрольной суммой',()=>{
    const changed=JSON.parse(original),key='free/web/index.html.gz'
    const saved=readFileSync(entry(key)),html=readFileSync(entry('free/web/index.html'))
    function repack(data){
      const bytes=gzipSync(data,{level:1})
      writeFileSync(entry(key),bytes)
      changed.sha256[key]=createHash('sha256').update(bytes).digest('hex')
      return JSON.stringify(changed,null,2)+'\n'
    }
    const different=repack(html)
    assert.notEqual(changed.sha256[key],expected.sha256[key])
    assert.throws(check)
    writeFileSync(manifest,different)
    check()
    writeFileSync(manifest,repack('stale'))
    assert.throws(check)
    writeFileSync(entry(key),saved)
    writeFileSync(manifest,original)
    check()
  })
  await t.test('Другой выпуск с согласованным собственным манифестом не подменяет эталон',()=>{
    const changed=JSON.parse(original),key='full/web/index.html'
    const id=changed.editions.full,other=id.startsWith('0')?'1111111111':'0000000000'
    const marker='course-edition" content="'
    const html=Buffer.from(readFileSync(entry(key),'utf8').replace(marker+id,marker+other))
    assert.ok(html.includes(marker+other))
    changed.editions.full=other
    for(const [suffix,bytes] of [['',html],['.br',brotliCompressSync(html)],['.gz',gzipSync(html)]]){
      writeFileSync(entry(key+suffix),bytes)
      changed.sha256[key+suffix]=createHash('sha256').update(bytes).digest('hex')
    }
    writeFileSync(manifest,JSON.stringify(changed,null,2)+'\n')
    assert.throws(check,/Different course builds/)
    writeFileSync(manifest,original)
    assert.throws(check,/PAIR\.json/)
  })
})
