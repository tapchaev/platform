import {earlyInputs,earlySamples,earlyStart} from './inputs-early.mjs'
import {lateInputs,lateSamples,diskStart} from './inputs-late.mjs'

// Use the original exercise data. Keep the walkthrough and solution commands
// out of the assignment, including when a student visits it directly from Lab.
export function materials(id,brief){
  if(id===3||id===4||id===42)brief=brief.split('## Что прислать на проверку',1)[0]
  if(id===3||id===4){
    const examples=Array.from(brief.matchAll(/^bash\n(.+(?:\n.+)*)/gm),m=>m[1])
    if(id===3){
      if(!examples[0]?.includes('database_dump.sql')||!examples[1]?.includes('config.example'))
        throw Error('Урок 3. Изменились исходные файлы')
      return {
        title:'Файлы для склада',
        text:[
          'На учебной ВМ linux-01 войди как student. В домашней папке создай проект daymayr_store.',
          'Внутри ~/daymayr_store нужны папки db/current, db/backup, config, logs и пустой файл scripts/init.sh.',
          'Две строки ниже создают файлы в домашней папке. Вводи их по одной. Если файл есть, сверь текст и пропусти его строку. Если выгрузка уже в db/backup, повторно дома её не создавай.',
          'Перейди в ~/daymayr_store. Перемести файл ~/database_dump.sql из домашней папки в db/backup. Сделай копию ~/config.example под именем config/config.prod. Скопируй папку config в logs, чтобы получилась logs/config.'
        ],
        samples:examples.slice(0,2).map(line=>'(set -C; '+line+')')
      }
    }
    const setup=examples[0]
    if(setup?.match(/^  add /gm)?.length!==8||!setup.includes('set -C'))
      throw Error('Урок 4. Изменился исходный набор витрины')
    return {
      title:'Как получить восемь файлов',
      text:[
        'В терминале учебной ВМ linux-01 выполни блок целиком. Он добавит недостающие файлы в ~/project_catalog. Существующие файлы он пропустит. Если испортил снимок, переименуй его и повтори блок.',
        'После подготовки ты останешься в прежней папке. Перейди в ~/project_catalog и проверь набор. Нужны style.css, script.js, фото photo1.jpg, photo2.png и photo3.gif, страницы index.html, about.html и contacts.html.'
      ],
      samples:[setup]
    }
  }
  if(id===42){
    const files=Array.from(brief.matchAll(/^cat > data\/raw\/(metrics\.txt|events\.log) << 'EOF'\n([\s\S]*?\n)EOF$/gm)).slice(0,2)
    if(files[0]?.[1]!=='metrics.txt'||files[1]?.[1]!=='events.log')
      throw Error('Урок 19. Изменились исходные данные для анализа')
    return {
      title:'Данные для двух файлов',
      text:['В папке ~/filemaster/data/raw создай два файла. Первый блок сохрани как metrics.txt, второй как events.log. Сохрани порядок строк.'],
      samples:files.map(([,name,lines])=>lines)
    }
  }
  const text=earlyInputs.get(id)||lateInputs.get(id)
  const before=earlyStart.get(id)||diskStart.get(id)
  if(text||before)return {before,text:text||[],samples:[...earlySamples(id,brief),...lateSamples(id,brief)]}
}
