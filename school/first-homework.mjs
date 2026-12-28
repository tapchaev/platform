// Visible homework for the first three Ubuntu sessions. Keep the export, including
// the solution after the hand-in heading, intact. Blocks refer to its Bash examples
// in order, after the existing VirtualBox adaptation in courseLab.instructions.
export const firstHomework={
  3:{
    request:'В пятницу привезут куртки. Хочу видеть, какие размеры ещё есть на складе. Подготовишь папки для учёта остатков?',
    question:'Мне всё складывать в ту же папку, где мы собирали витрину?',
    answer:'Витрину в `daymayr_project` оставь как есть. На `linux-01` у тебя есть своя домашняя папка `/home/student`. Там и заведи отдельную папку `daymayr_store` для склада.',
    project:'/home/student/daymayr_store',
    steps:[
      {title:'Подготовь место для склада',
        text:'В `/home/student` создай `daymayr_store`. Внутри заведи четыре папки. В `db` будет база, в `logs` — журналы работы сервиса, в `config` — настройки, в `scripts` — скрипты.'},
      {title:'Раздели рабочие данные и копии',
        text:'Внутри `db` сделай две папки. В `current` будут текущие данные, в `backup` — копии. В `scripts` создай пустой файл `init.sh`.'},
      {title:'Приготовь два файла',
        text:'Оба пока положи в `/home/student`. Вот готовые строки для примера. Первая создаст `database_dump.sql` с пометкой о выгрузке базы, вторая — образец настроек `config.example`.',
        blocks:[0,1]},
      {title:'Перенеси выгрузку, скопируй настройки',
        text:'Перемести `~/database_dump.sql` в `~/daymayr_store/db/backup/`. А `~/config.example` оставь на месте. В `~/daymayr_store/config/` положи его копию под именем `config.prod`.'},
      {title:'Сделай бэкап папки с настройками',
        text:'Внутри `daymayr_store` скопируй всю папку `config` в `logs`. В конце проверь, что внутри `logs/config` тоже лежит `config.prod`.'}
    ],
    tools:'Пользуйся только командами из урока — `mkdir`, `touch`, `mv`, `cp`, `cd`, `pwd` и `ls`. Для подготовки файлов возьми две готовые строки из шага 3.',
    tree:'/home/student/\n├── config.example\n└── daymayr_store/\n    ├── db/\n    │   ├── backup/\n    │   │   └── database_dump.sql\n    │   └── current/\n    ├── logs/\n    │   └── config/\n    │       └── config.prod\n    ├── config/\n    │   └── config.prod\n    └── scripts/\n        └── init.sh',
    check:'В `/home/student` остался образец настроек. Выгрузка базы теперь только в `db/backup`. Сравни обе папки `config` — файлы должны совпасть.'
  },
  4:{
    request:'На обложку хочу первый снимок, с зелёным пиджаком. Оригинал оставь дизайнеру, он ещё поработает с цветом.',
    question:'Значит, для обложки нужна копия. Снова работать в `project_alpha`?',
    answer:'Для витрины заведём `project_catalog`. В разборе мы делали копию логотипа, здесь так же поступим со снимком. Внизу есть макет. На нём покажу, как будет выглядеть обложка.',
    project:'/home/student/project_catalog',
    steps:[
      {title:'Собери набор для витрины',
        text:'Начни в `/home/student`. Эти команды подготовят папку и восемь файлов. Команда `touch` создаёт пустые файлы, так что настоящих фотографий в них пока нет.',
        blocks:[0]},
      {title:'Зайди в проект',
        text:'Перейди в `~/project_catalog`. Это та же папка, что и `/home/student/project_catalog`.',
        blocks:[1],hint:'Как перейти в папку?'},
      {title:'Заведи четыре папки',
        text:'Внутри проекта создай `css`, `js`, `images` и `catalog`. Последняя нужна для страниц и обложки.',
        blocks:[2],hint:'Как создать все четыре за раз?'},
      {title:'Разложи восемь файлов',
        text:'Перенеси файлы из корня проекта в их папки.',
        moves:[['style.css','css'],['script.js','js'],['photo1.jpg, photo2.png, photo3.gif','images'],['index.html, about.html, contacts.html','catalog']],
        blocks:[3],hint:'Как перенести сразу несколько файлов?'},
      {title:'Подготовь обложку для Амины',
        text:'Скопируй `images/photo1.jpg` в `catalog`. Назови копию `preview.jpg`. Сам снимок оставь в `images`.',
        blocks:[4],hint:'Как дать копии новое имя?'},
      {title:'Сверь папки',
        text:'Посмотри содержимое каждой папки с помощью `ls`. Например, `ls css` и `ls images/`. Дополнительно посмотри весь проект с вложенными папками через `ls -R`.'}
    ],
    tools:'Поработаем с теми же командами из разбора — `cd`, `mkdir`, `mv`, `ls` и `cp`. Если вспомнишь сам, подсказки можно не открывать.',
    tree:'/home/student/project_catalog/\n├── css/\n│   └── style.css\n├── js/\n│   └── script.js\n├── images/\n│   ├── photo1.jpg\n│   ├── photo2.png\n│   └── photo3.gif\n└── catalog/\n    ├── index.html\n    ├── about.html\n    ├── contacts.html\n    └── preview.jpg',
    check:'Ищи оригинал в `images`, а копию в `catalog`. Если видишь оба файла, дизайнер и Амина получили каждый свой экземпляр.',
    extra:{
      title:'Дополнительно · архив блога',
      text:'Если каталог готов, можешь идти дальше. К блогу вернёмся в уроке 43. Хочешь попробовать сейчас? Под `student` создай папку командой `sudo mkdir -p /var/www/blog`. Подготовь в своей папке `/home/student` три страницы — `index.html`, `about.html` и `contact.html`. Обрати внимание на имя `contact.html` — здесь оно без `s` на конце.',
      html:'В каждый файл добавь HTML-заголовок с названием страницы. Для записи в папку блога нужны права. Скопируй страницы в `/var/www/blog/` через `sudo cp`. Архив собери уже под `student`.',
      check:'Загляни в архив и проверь, что все три страницы попали внутрь.'
    }
  },
  11:{
    request:'У нас будет два сайта. Для первого уже нужна главная страница, а для второго пока просто оставь место. Разработчик зайдёт под `d.ivanov`.',
    question:'Если я сейчас зайду в домашнюю папку, это будет моя папка или его?',
    answer:'Пока ты работаешь как `student`, твой дом — `/home/student`. В первом шаге переключимся на `d.ivanov`. Тогда `~` приведёт в `/home/d.ivanov`. Вот там и соберём каталог.',
    project:'/home/d.ivanov/catalog',
    steps:[
      {title:'Переключись на разработчика',
        text:'Начни под `student`. Первая строка проверит, есть ли `d.ivanov`, и создаст учётку, только если её ещё нет. Вторая откроет сеанс разработчика.',
        blocks:[0]},
      {title:'Создай папку для каталога',
        text:'Теперь ты работаешь как `d.ivanov`. В `/home/d.ivanov` создай `catalog` и зайди в неё. Внутри нужны три папки — `projects`, `images` и `styles`.'},
      {title:'Подготовь оба сайта',
        text:'В `projects` заведи `site1` и `site2`. В первой папке создай `index.html`. Вторую оставь пустой.'},
      {title:'Создай скрытый файл для снимка',
        text:'В `/home/d.ivanov/catalog/images` создай файл `.hidden_image.png`. Видишь точку в начале? Она тоже часть имени.'},
      {title:'Проверь дерево и вернись к student',
        text:'Вернись в `/home/d.ivanov` и посмотри дерево через `tree -a`. Флаг `-a` покажет и скрытые имена. Сверь ветку `catalog` со схемой. Когда закончишь, введи `exit`, чтобы вернуться к `student`.'}
    ],
    tools:'Для папок и файлов после входа используй только эти команды — `mkdir`, `cd`, `touch`, `pwd`, `ls`, `ls -a` и `tree`.',
    tree:'/home/d.ivanov/\n└── catalog/\n    ├── images/\n    │   └── .hidden_image.png\n    ├── projects/\n    │   ├── site1/\n    │   │   └── index.html\n    │   └── site2/\n    └── styles/',
    check:'У `site1` есть страница, `site2` пустая. В `images` виден файл с точкой. Если в домашней папке есть и другие файлы, сверяй только ветку `catalog`.'
  }
}

// Guard the links between prompts and original command blocks at build time.
export function attachFirstHomework(id,lesson){
  const copy=firstHomework[id]
  if(!copy)return
  const source=lesson.brief.split(/^## Что прислать на проверку/m,1)[0]
  const commands=source.match(/^bash\n.+(?:\n.+)*/gm)||[]
  const refs=copy.steps.flatMap(step=>step.blocks||[])
  if(refs.length!==commands.length||refs.some((n,i)=>n!==i))
    throw Error('Re-read Bash examples in homework '+id)
  const archive=source.match(/tar -[ct]zf .+/g)||[]
  if(archive.length!==(copy.extra?2:0))throw Error('Re-read archive examples in homework '+id)
  lesson.homework={...copy,archive}
}
