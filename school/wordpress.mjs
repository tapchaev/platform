// Route № 22, export id 6. Only the PHP environment and the publication
// milestone change. Keep the existing SSH, database and cleanup steps intact.
// https://wordpress.org/about/requirements/   https://packages.ubuntu.com/noble/php8.3-fpm
// https://developer.wordpress.org/advanced-administration/before-install/howto-install/
// https://wordpress.org/documentation/article/wordpress-block-editor/
const block=code=>'PLAINTEXT\n'+code+'\n📋'
const bash=code=>'BASH\n'+code+'\n📋'
const socket='/run/php/php8.3-fpm.sock'
const handler=`location ~ \\.php$ {
    include snippets/fastcgi-php.conf;
    fastcgi_pass unix:${socket};
}`
const connect='Нажми «Вперёд!». База — wordpress_db, пользователь — wordpress_user, пароль — тот, который задан для него в MariaDB. Сервер базы — localhost. Оставь префикс wp_ и нажми «Отправить».'
const install='Нажми «Запустить установку». Назови сайт john_coffee. Создай отдельную учётную запись администратора WordPress, укажи учебный адрес почты и нажми «Установить WordPress».'
const compose='Войди в панель WordPress. В меню «Записи» выбери «Добавить запись».'
const post='Придумай заголовок и напиши пару слов о новом сорте кофе. Например, «Зёрна из Эфиопии» и «В субботу в john_coffee завариваем новый сорт. Заглядывай с девяти!»'
const publish='Нажми «Опубликовать». Если открылась панель проверки, подтверди публикацию ещё раз.'
const view='Скопируй ссылку на опубликованную запись и открой её в приватном окне без входа. Проверь заголовок и текст. Если видишь их оба, гости кофейни тоже смогут прочитать новость на этом стенде.'

function assignment(s,server,installPHP){
  const first=s.indexOf('6. Установи PHP')
  const maria=s.indexOf('8. Установи MariaDB')
  const stop=s.indexOf('После выполнения этих шагов')
  const proof=s.indexOf('## Что прислать на проверку')
  const oldAnswer=s.indexOf('После выполнения всех шагов, открой браузер',proof)
  const tail=s.indexOf('\n\n Секретный код',oldAnswer)
  const markers=[first,maria,stop,proof,oldAnswer,tail]
  if(!markers.every((v,i)=>v>=0&&(!i||v>markers[i-1])))throw Error('Check the WordPress practice')
  const ready=`**От приветствия Nginx до блога**

11. Если ты уже прошёл установку с Асланом на этой Ubuntu, переходи к публикации. На чистом стенде повтори из разбора создание базы wordpress_db и пользователя wordpress_user, скачивание WordPress и копирование его файлов в /var/www/html.

12. Проверь конфиг сайта в /etc/nginx/sites-available/default. Для WordPress нужен один блок server. В нём Nginx передаёт PHP-файлы в сокет PHP 8.3.

${block(server)}

Проверь синтаксис. Если увидишь test is successful, примени настройки.

${bash('sudo nginx -t')}
${bash('sudo systemctl reload nginx')}

Проверь владельца и права файлов WordPress по разбору. Открой блог по тому же адресу, где проверял Nginx. В браузере на своём компьютере используй HTTP · 18080 и дальше открывай сайт по этому же адресу.

13. ${connect}

14. ${install}

**Опубликуй новость для гостей**

${compose} ${post}

${publish} ${view}`
  const head=s.slice(0,first)
    .replace('Твоя задача — повторить все шаги по установке и настройке Nginx, PHP и MariaDB.','Подними блог и опубликуй новость. Если блог уже установлен на этом стенде, переходи сразу к публикации.')
  const php=`6. Установи PHP 8.3 и расширения для WordPress.

${bash(installPHP)}

7. Проверь версию PHP и состояние PHP-FPM. Найди строку active (running). Если вывод занял весь экран, нажми q.

${bash('php -v\nsudo systemctl status php8.3-fpm')}

`
  const answer=s.slice(proof,oldAnswer)
    .replace('sudo apt install php-fpm php-mysql php-mbstring php-xml php-curl php-gd php-zip',installPHP)
    .replace('sudo systemctl status php-fpm','sudo systemctl status php8.3-fpm')
    .replace('Если у тебя возникли конкретные вопросы по какой-либо команде, не стесняйся спрашивать!',
      'Страница Nginx показывает, что отвечает веб-сервер. Если не открывается WordPress, сверь версию службы php8.3-fpm и путь '+socket+'. Для проверки публикации открой ссылку на запись без входа.')
  return (head+php+s.slice(maria,stop)+ready+'\n\n'+answer+ready+s.slice(tail)).replaceAll('Ubuntu 22.04','Ubuntu 24.04')
}

export function wordpress(lesson){
  const d=lesson.dialogue
  if(d.length!==170||!d[41].text.includes('php8.1-fpm')||!d[148].text.includes('установке'))throw Error('Check the WordPress dialogue')
  for(const i of [1,3,41,45,46,55,62,118,142]){
    d[i].text=d[i].text.replaceAll('Ubuntu 22.04','Ubuntu 24.04')
      .replaceAll('8.1','8.3').replace('/var/run/php/php8.3-fpm.sock',socket)
  }
  const installPHP=d[41].text.split('\n').at(-1)
  const server=d[118].text.match(/^server \{[\s\S]*?^}$/m)?.[0]
  if(!server?.includes(socket)||!installPHP.startsWith('sudo apt install php8.3-fpm'))throw Error('Check PHP config in WordPress lesson')
  lesson.brief=assignment(lesson.brief,server,installPHP)
  d[1].text=d[1].text.replace(/Твоя задача — настроить Nginx[\s\S]*$/,'Подними WordPress, опубликуй новость и проверь, что её можно прочитать без входа в блог.')
  d[3].text=d[3].text.replace(/Конечный результат:.*$/m,'Для проверки опубликуй новость о новом сорте кофе. Хотим открыть ссылку и прочитать её так же, как наши гости.')
  const turns={
    5:'Сначала поднимем сервер. Потом опубликуем новость и откроем её глазами посетителя. Готов?',
    41:'Nginx уже показывает страницу. Теперь нужен PHP, на котором написан WordPress. Для учебной Ubuntu 24.04 поставь PHP 8.3 вместе с расширениями.\n\n'+installPHP,
    45:'PHP-FPM будет выполнять код сайта, а расширения помогут WordPress работать с базой, текстом и картинками. Проверь, запустилась ли служба.\n\nsudo systemctl status php8.3-fpm',
    46:'Вижу php8.3-fpm.service — The PHP 8.3 FastCGI Process Manager. В строке Active написано active (running).',
    47:'Обработчик запущен. Теперь осталось показать Nginx, куда передавать файлы PHP.',
    55:`Внутри блока server найди строку index и поставь index.php первым.

${block('index index.php index.html index.htm index.nginx-debian.html;')}

Замени закомментированный пример обработки PHP на этот блок. Оставь только одну активную строку fastcgi_pass. Сохрани файл через Ctrl+O, Enter и выйди через Ctrl+X.

${block(handler)}`,
    116:'Теперь подключим постоянные ссылки WordPress. Снова открой конфиг сайта.\n\nsudo nano /etc/nginx/sites-available/default',
    118:'Замени содержимое файла целиком. Сокет PHP 8.3 оставляем тот же. Сохрани изменения и выйди из редактора.\n\n'+block(server),
    147:'На экране «Добро пожаловать!». Всё, можно отдавать ссылку кофейне?',
    148:'Ещё рано. Пока мы видим установщик. Давай свяжем WordPress с базой и проверим сайт на первой записи. Если видишь выбор языка, выбери русский.',
    149:'Тут просят данные для подключения. Что вводить?',
    150:connect,
    151:'Появилась кнопка «Запустить установку». А кого теперь создавать?',
    152:'У wordpress_user одна работа — дать сайту доступ к базе. В панель блога ты будешь заходить через отдельную учётную запись.',
    153:install,
    154:'Установка прошла, вижу кнопку «Войти». Где писать новость?',
    155:compose,
    156:'Если открылось знакомство с редактором, закрой его. Вверху будет поле для заголовка, ниже — место для текста.',
    157:post,
    158:'Посмотри на статус записи.',
    159:'Вижу «Черновик». Если я сейчас скопирую адрес, гости увидят текст?',
    160:'Пока запись видна тебе в редакторе. '+publish,
    161:'Появилось «Запись опубликована». Тут есть «Просмотреть запись».',
    162:'Открой её. Скопируй адрес самой новости. Ссылка из редактора ведёт в админку.',
    163:'Скопировал. Как убедиться, что всё работает у посетителя?',
    164:'Открой ссылку в приватном окне, где ты не входил в WordPress. Видишь заголовок и весь текст без запроса пароля?',
    165:'Да. Вижу «Зёрна из Эфиопии» и приглашение зайти в субботу.',
    166:'Вот теперь можно показать блог кофейне. WordPress сохранил запись в MariaDB и по новому запросу отдал её гостю через PHP и Nginx.',
    167:'Теперь понимаю, зачем проверять ссылку без входа.'
  }
  for(const [i,text] of Object.entries(turns))d[i].text=text
}

