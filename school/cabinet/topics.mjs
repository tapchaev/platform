// The course as twelve skills in plain words. Each point sits on the trail of
// assets/ascent/map.webp, x and y are pixels of a 675 by 1200 canvas.
export const topics=[
  {id:'files',name:'Файлы и папки',chapters:[1,2],x:369,y:976,left:true},
  {id:'rights',name:'Права доступа',chapters:[3],x:263,y:910},
  {id:'services',name:'Программы и службы',chapters:[4],x:502,y:850,left:true},
  {id:'logs',name:'Журналы',chapters:[5],x:200,y:772},
  {id:'site',name:'Сеть и сайт',chapters:[6],x:388,y:712,left:true},
  {id:'safety',name:'Защита сервера',chapters:[7],x:153,y:650},
  {id:'scripts',name:'Скрипты и копии',chapters:[8],x:502,y:574,left:true},
  {id:'speed',name:'Скорость сервера',chapters:[9],x:94,y:486},
  {id:'disks',name:'Диски',chapters:[10,11],x:532,y:372,left:true},
  {id:'mail',name:'Почта и звонки',chapters:[12,13],x:335,y:318,left:true},
  {id:'watch',name:'Мониторинг',chapters:[14],x:297,y:192},
  {id:'shop',name:'Свой магазин',chapters:[15],x:340,y:27}
]
// Embedded verbatim in the offline course.
// know: every lesson is passed and the last answer to every question was right.
// weak: a question was missed. passed: the lessons are done, some questions were never asked.
export function createTopicMap(topics,chapters){
  const linux=topics.map(t=>({...t,ids:chapters.filter(c=>t.chapters.includes(c.id)).flatMap(c=>c.ids)}))
  // Other courses take part in the interview, but this painting is the Linux road.
  const others=[{id:'net',name:'Сети',ids:[]},{id:'app',name:'Своё приложение',ids:[]}]
  const all=linux.concat(others)
  // Networking lessons are 'net-3', application ones 'app-3', Linux ones are numbers.
  const of=lesson=>typeof lesson==='string'?others.find(t=>lesson.startsWith(t.id+'-')):linux.find(t=>t.ids.includes(lesson))
  function read(done,next,{unlocked}){
    return all.map(t=>{
      const cards=unlocked.filter(c=>of(c.lesson)===t)
      const missed=cards.filter(c=>c.record?.stage===0),fresh=cards.filter(c=>!c.record)
      const passed=t.ids.length>0&&t.ids.every(id=>done.has(id))
      return {...t,cards,missed,fresh,is:t.ids.includes(next)?'here':missed.length?'weak':!passed?'ahead':fresh.length?'passed':'know'}
    })
  }
  return {of,read,find:id=>all.find(t=>t.id===id)}
}
