import {topics} from '../school/topics/index.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters} from '../school/path.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const rows=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))
const ids=chapters.flatMap(c=>c.ids)
test('the eleven renamed lessons tell the learner what the independent job is',()=>{
  const keys={
    12:/рабочие папки/,19:/отчёт по файлам/,22:/Диагностируем сеть/,24:/SSH.*Fail2ban/,
    29:/мониторинг сервера/,33:/службы и cron/,34:/Обновляем Debian/,41:/разделы и LVM/,
    43:/два сервера/,46:/почту.*аудит/,49:/Финальный проект.*DAYMAYR Boutique/
  }
  for(const [n,pattern] of Object.entries(keys)){
    const id=ids[n-1]
    const title=html.match(new RegExp('\\{id:'+id+',title:"([^"]*)",task:'))?.[1]
    assert.match(title,pattern,'title '+n)
    assert.equal(lessons[n-3].title,title)
    assert.ok(rows[2].dialogue[0].text.includes(title))
    const turn=rows[id].dialogue.find(t=>t.lead)
    assert.ok(turn.lead.length<=310,'short lead '+n)
    // The nine dialogues written on the subject itself name the job as they go.
    if(topics[id])assert.match(JSON.stringify(rows[id].dialogue),/самостоятельн|на своём/,'job '+n)
    else assert.match(turn.lead,/сам|[Тт]ы |тебе|у тебя|тебя ждёт|тво[яё]/i)
  }
  assert.doesNotMatch(html,/\{id:\d+,title:"Тест [1-8]"/)
  assert.doesNotMatch(rows[2].dialogue[0].text,/^Тест [1-8]$/m)
})
