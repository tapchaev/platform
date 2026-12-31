// Visible homework for the first three Ubuntu sessions. Keep the export, including
// the solution after the hand-in heading, intact. Blocks refer to its Bash examples
// in order, after the existing VirtualBox adaptation in courseLab.instructions.
export const firstHomework={
  3:{
    request:'В пятницу привезут куртки. Хочу видеть, какие размеры ещё есть на складе. Подготовишь папки для учёта остатков?',
    question:'Мне всё складывать в ту же папку, где мы собирали витрину?',
    answer:'Витрина осталась в тренажёре. У склада будет своя папка `daymayr_store` на виртуальной машине. Она сохранится, даже когда ты выключишь сервер.',
    project:'/home/student/daymayr_store',
    steps:[
      {title:'На каком компьютере ты сейчас?',
        text:'Набери `hostname`. В ответе должно быть `linux-01`. Это сервер склада. Проверь своё имя командой `whoami` и папку командой `pwd`. Ожидай `student` и `/home/student`.'},
      {title:'Подготовь место для склада',
        text:'В домашней папке создай `daymayr_store` и зайди в неё. Внутри нужны четыре папки. В `db` будет база, в `logs` — журналы, в `config` — настройки, в `scripts` — файлы с командами.'},
      {title:'Раздели рабочие данные и копии',
        text:'Внутри `~/daymayr_store/db` сделай две папки. В `current` будут текущие данные, в `backup` — копии. В `~/daymayr_store/scripts` создай пустой файл `init.sh`. Проверь размер через `ls -l ~/daymayr_store/scripts/init.sh`. Ожидается 0 байт. Если файл уже был, `touch` сохранит содержимое. Прежде чем менять его, сохрани копию.'},
      {title:'Приготовь два файла',
        text:'Оба пока положи в `/home/student`. Строки готовы, их нужно только ввести. `echo` повторяет текст, а знак `>` кладёт его в файл вместо экрана. Осторожно: если такой файл уже есть, `>` заменит его без вопросов, как `cp`.',
        blocks:[0,1]},
      {title:'Перенеси выгрузку, скопируй настройки',
        text:'`database_dump.sql` — выгрузка, то есть копия базы одним файлом. Перемести её из дома в `~/daymayr_store/db/backup/`. А `~/config.example` оставь на месте. В `~/daymayr_store/config/` положи его копию под именем `config.prod`.'},
      {title:'Положи настройки рядом с журналами',
        text:'Когда сервис сбоит, админ читает журнал и спрашивает: «А какие тогда были настройки?» Поэтому сохраним рядом копию. В нашем файле только адрес базы. Если бы там был пароль, рядом с журналами его класть нельзя: их читает больше людей. Это разовый снимок для учёбы, а историю настроек в работе хранят отдельно, дойдём и до неё. Внутри `daymayr_store` скопируй всю папку `config` в `logs`. Если сервер напишет «omitting directory», ты уже знаешь, чего не хватает.'}
    ],
    tools:'Работаем на `linux-01`. Здесь останутся файлы склада.',
    tree:'/home/student/\n├── config.example\n└── daymayr_store/\n    ├── db/\n    │   ├── backup/\n    │   │   └── database_dump.sql\n    │   └── current/\n    ├── logs/\n    │   └── config/\n    │       └── config.prod\n    ├── config/\n    │   └── config.prod\n    └── scripts/\n        └── init.sh',
    check:'В `/home/student` остался образец настроек. Посмотри `ls ~` и `ls db/backup`: где выгрузка есть, а где её быть уже не должно? Совпадают ли обе папки `config`, скажет `diff -r config logs/config`: стой в `daymayr_store`. Если терминал промолчит, различий нет.'
  },
  4:{
    request:'На обложку хочу первый снимок, с зелёным пиджаком. Оригинал оставь дизайнеру, он ещё поработает с цветом.',
    question:'Значит, для обложки нужна копия. Снова работать в `project_alpha`?',
    answer:'Витрина магазина остаётся на месте. А обложку сперва соберём в черновике, на твоём сервере, в папке `project_catalog`. Копию логотипа мы сделали только что, здесь так же поступим со снимком. Внизу есть макет. На нём покажу, как будет выглядеть обложка.',
    project:'/home/student/project_catalog',
    steps:[
      {title:'Собери набор для витрины',
        text:'Под учётной записью `student` вставь блок целиком. Он подготовит пять пустых файлов и три снимка с подписями. Повторный запуск вернёт в `~/project_catalog` только недостающие файлы. Если испортил снимок, сначала дай ему свободное имя, например `photo1-old.jpg`. Затем повтори блок и переложи новый снимок в `images`. Если вместо папки стоит ссылка, остановись и проверь путь.',
        blocks:[0]},
      {title:'Зайди в проект',
        text:'Перейди в `~/project_catalog`. Это та же папка, что и `/home/student/project_catalog`.',
        blocks:[1],hint:'Как перейти в папку?'},
      {title:'Заведи четыре папки',
        text:'Внутри проекта создай `css`, `js`, `images` и `catalog`. Последняя нужна для страниц и обложки.',
        blocks:[2],hint:'Как создать все четыре за раз?'},
      {title:'Разложи восемь файлов',
        text:'Перенеси файлы в их папки. На живом сайте главную страницу `index.html` держат прямо в папке сайта, а здесь черновик, и страницы пустые. Косая черта после имени папки спасёт, если ошибёшься в букве.',
        moves:[['style.css','css'],['script.js','js'],['photo1.jpg, photo2.png, photo3.gif','images'],['index.html, about.html, contacts.html','catalog']],
        blocks:[3],hint:'Как перенести сразу несколько файлов?'},
      {title:'Подготовь обложку для Амины',
        text:'Скопируй `images/photo1.jpg` в `catalog`. Назови копию `preview.jpg`. Сам снимок оставь в `images`. Если восстанавливал первый снимок, сначала переименуй старую обложку, затем сделай новую копию.',
        blocks:[4],hint:'Как дать копии новое имя?'},
      {title:'Сверь папки',
        text:'Посмотри содержимое каждой папки с помощью `ls`. Например, `ls css` и `ls images/`. Дополнительно посмотри весь проект с вложенными папками через `ls -R`.'}
    ],
    tools:'Поработаем с теми же командами из разбора — `cd`, `mkdir`, `mv`, `ls` и `cp`. Если вспомнишь сам, подсказки можно не открывать.',
    tree:'/home/student/project_catalog/\n├── css/\n│   └── style.css\n├── js/\n│   └── script.js\n├── images/\n│   ├── photo1.jpg\n│   ├── photo2.png\n│   └── photo3.gif\n└── catalog/\n    ├── index.html\n    ├── about.html\n    ├── contacts.html\n    └── preview.jpg',
    check:'В папке проекта посмотри подписи командой `cat images/photo1.jpg images/photo2.png images/photo3.gif`. По порядку должны быть пиджак, рубашка и шарф. Если в старом задании все три снимка изначально были пустыми, оставь их как есть. В новом наборе нужны все три подписи. Сравни оригинал и обложку командой `diff images/photo1.jpg catalog/preview.jpg`. Если она ничего не вывела, содержимое совпадает. Обложка должна быть отдельным файлом.',
    extra:{
      title:'Дополнительно · архив блога',
      text:'Если каталог готов, можешь идти дальше. Здесь понадобятся права `sudo` и архивы, мы их ещё не проходили и вернёмся к ним в уроке 43. Хочешь забежать вперёд? Под `student` создай папку командой `sudo mkdir -p /var/www/blog`. Подготовь в своей папке `/home/student` три страницы — `index.html`, `about.html` и `contact.html`. Обрати внимание на имя `contact.html` — здесь оно без `s` на конце.',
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
        text:'Начни под `student`. Первая строка проверит, есть ли `d.ivanov`, и создаст учётку, только если её ещё нет. Увидишь `no such user` — так и надо: тогда сработает часть после `||`. `sudo` даёт права администратора на одну команду. Вторая откроет сеанс разработчика.',
        blocks:[0]},
      {title:'Создай папку для каталога',
        text:'Теперь ты работаешь как `d.ivanov`. В `/home/d.ivanov` создай `catalog` и зайди в неё. Внутри нужны три папки — `projects`, `images` и `styles`.'},
      {title:'Подготовь оба сайта',
        text:'В `projects` заведи `site1` и `site2`. В первой папке создай `index.html`. Вторую оставь пустой.'},
      {title:'Создай скрытый файл для снимка',
        text:'В `/home/d.ivanov/catalog/images` создай файл `.hidden_image.png`. Точка — часть имени. Прежде чем искать его, скажи себе, какой список его покажет, простой или полный. Потом проверь оба.'},
      {title:'Проверь дерево и вернись к student',
        text:'Вернись в `/home/d.ivanov` и посмотри дерево через `tree -a`. Флаг `-a` покажет и скрытые имена. Сверь ветку `catalog` со схемой. Перед уходом набери `history` и найди строку, где появился скрытый файл. Потом введи `exit`, чтобы вернуться к `student`.'}
    ],
    tools:'Для папок и файлов после входа используй только эти команды — `mkdir`, `cd`, `touch`, `pwd`, `ls`, `ls -a`, `tree` и `history`.',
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
