// Render the networking board with an in-memory element factory. This checks
// staged disclosure and accessible text, not pixel layout or browser behaviour.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lessons} from '../school/net/lessons.mjs'
import {run,seat,netTraining as train} from '../school/net/engine.mjs'
import {layers} from '../school/net/words.mjs'

const source=readFileSync(new URL('../school/net/scenes.js',import.meta.url),'utf8')
const {Board}=new Function(source+'\nreturn createNetScenes')()({
  useRef:current=>({current}),useState:value=>[value],useEffect(){},useLayoutEffect(){},
  createElement(type,props,...children){
    if(typeof type==='function')return type({...props,children})
    return [props?.['aria-label'],...children].flat(Infinity).filter(x=>typeof x==='string').join(' ')
  }
})
function board(number,index,...actions){
  const lesson=lessons[number-1],step=lesson.steps[index-1]
  let s=train.start(lesson,index-1)
  for(const a of actions){
    s=train.beat(step,s)?run(lesson,s,a):train.move(lesson,s,a)
    assert(!s.error,s.error)
  }
  const beat=train.beat(step,s),task=step.play&&!beat&&!s.won?train.task(lesson,s):null
  return Board({lesson,s,step,at:seat(lesson,s),task,beat,layers})
}

test('3 · старая запись видна отдельно от действующего склада. Нет ответа не означает обрыв провода',()=>{
  const old=board(3,5,'ping -c 1 10.0.0.9')
  assert.match(old,/10\.0\.0\.9.*Ответов 0 из 1/)
  assert.doesNotMatch(old,/10\.0\.0\.2|связь прервана|есть соединение/)
  assert.match(board(3,6,'ping -c 2 10.0.0.2'),/10\.0\.0\.2.*Ответов 2 из 2/)
  const before=board(3,7)
  assert.doesNotMatch(before,/Ответов|есть соединение|связь прервана/)
})
test('4 · включение одного конца veth не выдаётся за работающий канал',()=>{
  const one=board(4,3,'ip addr add 10.0.0.1/24 dev veth-kassa','ip link set veth-kassa up')
  assert.match(one,/ждёт|второй|нет сигнала/)
  assert.doesNotMatch(one,/veth-kassa · UP/)
  assert.match(board(4,5,'ip link set veth-sklad up'),/veth-kassa · UP.*veth-sklad · UP/)
})
test('6 · причина потери и обратный маршрут не появляются до проверки',()=>{
  assert.doesNotMatch(board(6,1),/Пересылка · нет|Нет маршрута/)
  assert.doesNotMatch(board(6,3),/Пересылка · нет/)
  assert.match(board(6,3,'sysctl net.ipv4.ip_forward'),/Пересылка · нет/)
  assert.doesNotMatch(board(6,8),/Нет маршрута|Только местная сеть/)
  assert.match(board(6,8,'ip route'),/Нет маршрута|Только местная сеть/)
})
test('8 · счётчик растёт после пробы, результаты двух внешних проверок не раскрыты заранее',()=>{
  assert.doesNotMatch(board(8,5),/7 → 8/)
  assert.match(board(8,5,'test'),/7 → 8/)
  assert.doesNotMatch(board(8,6,'8443','local'),/Соединение установлено/)
  assert.match(board(8,6,'8443','local','check'),/8443.*Соединение установлено.*5432.*Нет ответа.*DROP \+1/i)
})
test('13 · вывод DNS и местная правка появляются после измерений, а не при входе',()=>{
  for(const i of [1,2,3,4])assert.doesNotMatch(board(13,i),/NXDOMAIN|нет записи/)
  assert.match(board(13,4,'dig shop.lab'),/NXDOMAIN/)
  assert.match(board(13,5,'echo "10.0.2.1 shop.lab" >> /etc/hosts'),/В файле кассы 10\.0\.2\.1/)
})
test('15 · после ремонта старый тайм-аут не выглядит результатом повторной загрузки',()=>{
  const steps=['path','counter','ss','allow']
  const repaired=board(15,5,...steps)
  assert.match(repaired,/заново|повтор/i)
  assert.doesNotMatch(repaired,/ERR_CONNECTION_TIMED_OUT|200 OK/)
  assert.match(board(15,5,...steps,'reload'),/200 OK.*Пальто/)
})
