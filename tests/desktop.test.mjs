import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {desktop} from '../lab/pilot/desktop.mjs'

const idle={busy:false,sessions:0,phones:false,running:[]}
async function run(commands,states){
 const results=[]
 await desktop(async()=>'ready',async()=>states.shift()??idle,
  Readable.from(commands.map(line=>line+'\n')),msg=>results.push(msg))
 return results
}
test('Меню Mac · только запрос статуса, неизвестный ввод не вызывает действий',async()=>{
 assert.deepEqual(await run(['start','status','quit','status'],[]),[{status:'ready'}])
})
test('Меню Mac · выход во время установки блокируется, ВМ остаются включёнными',async()=>{
 const vm={...idle,running:['linux-01']},busy={...vm,busy:true}
 const log=await run(['confirm','quit','confirm','quit','confirm','status'],[vm,busy,vm,vm,vm])
 assert.deepEqual(log.map(r=>r.status),['confirm','busy','confirm','confirm'])
 assert.deepEqual(log.at(-1).running,['linux-01'])
})
test('Меню Mac · новый SSH-сеанс или смена ВМ отменяют прежнее подтверждение',async()=>{
 const a={...idle,sessions:1},b={...idle,running:['web-01']},c={...idle,phones:true}
 const log=await run(['quit','confirm','confirm','confirm','status'],[a,b,c,c])
 assert.deepEqual(log.map(r=>r.status),['confirm','confirm','confirm'])
 assert.equal(log[0].sessions,1)
 assert.equal(log[2].phones,true)
})

test('Меню Mac · неизвестное состояние ВМ не означает, что все машины выключены',async()=>{
 const unknown={...idle,unknown:true}
 const log=await run(['quit','confirm','status'],[unknown,unknown])
 assert.deepEqual(log,[{status:'confirm',...unknown}])
})
