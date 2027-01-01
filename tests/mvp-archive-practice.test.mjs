// Small, offline fixtures. The release step also verifies the built archives.
import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

test('готовый практикум · состав, суммы и права доступа Linux, Windows и Mac на контрольных данных',()=>{
  const suite=fileURLToPath(new URL('./mvp-archive-practice.py',import.meta.url))
  const result=spawnSync('python3',['-I','-B','-S',suite],{encoding:'utf8',timeout:30000})
  assert.equal(result.status,0,result.error?.message||result.stderr)
})
