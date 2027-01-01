import test from 'node:test'
import assert from 'node:assert/strict'
import {workshops} from '../school/workshops/index.mjs'
import {workRun,workState} from '../school/workshops/engine.mjs'

const dns=workshops[6]()[23],rights=workshops[7]()[7]

for(const [no,lesson,n] of [[20,dns,0],[25,rights,1]]){
  test('№'+no+' · ошибка после && отменяет всю строку до проверки первого результата',()=>{
    const state=workState(lesson,n),before=structuredClone(state)
    for(const tail of ['cat > > file','cat < > file','cat | ;','cat |; wc','cat >> < file',
      'cat > & echo','cat >; echo','cat ><file','cat >>>file','cat | & echo','cat |& ;']){
      const line=lesson.steps[n].cmd+' && '+tail
      const result=workRun(lesson,n,state,line)
      assert.equal(result.passed,false,line)
      assert.equal(result.bad,true,line)
      assert.deepEqual(result.state,before,line)
      assert.equal(result.out,'',line)
    }
  })
}

test('№20 и №25 · допустимая строка сохраняет короткое замыкание и результат команды до ошибки выполнения',()=>{
  const start=workState(dns,0),check=dns.steps[0].cmd
  const expected=workRun(dns,0,start,check)
  assert.ok(expected.passed&&expected.bad)
  assert.deepEqual(workRun(dns,0,start,check+' && nonexistent_command'),expected)
  const state=workState(rights,1),change=rights.steps[1].cmd
  const result=workRun(rights,1,state,change+' && nonexistent_command')
  assert.ok(result.bad&&!result.passed)
  assert.notDeepEqual(result.state,state)
  assert.deepEqual(result.state,workRun(rights,1,state,change).state)
})

test('операторы без пробела и знаки в кавычках остаются в команде',()=>{
  const lesson={steps:[{pass:()=>true}],run:(_,line)=>({out:line})}
  for(const line of ['cmd >> file','cmd>>file 2>&1','cmd >file 2>errors','cmd <in | wc -l',
    'cmd 2>&1 | sort','cmd >|file','cmd |& sort','cmd || echo fail','cmd <&0',
    "grep 'a > > b | ;' file",'echo "< >" > file','echo \\> \\> file']){
    assert.equal(workRun(lesson,0,{},line).out,line,line)
  }
})

test('поле редактора принимает знаки перенаправления и конвейера как текст',()=>{
  const lesson={steps:[{form:[['value']],pass:()=>true}],run:(_,line)=>({out:line})}
  const line='> > file && cat | ;'
  assert.equal(workRun(lesson,0,{},line).out,line)
})
