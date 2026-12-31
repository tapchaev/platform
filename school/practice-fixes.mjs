// Approved amendments only, using the permanent IDs from the original export.
// Missing source phrases must fail the build rather than silently skipping a fix.
function amend(input,from,to,count=1){
  const parts=input.split(from)
  if(parts.length!==count+1)throw Error('Re-read practice before editing '+String(from).slice(0,65))
  return parts.join(to)
}
const bash=code=>'BASH\n'+code+'\n📋'

function bindZones(s){
  // In master files, a leading space means "reuse the previous owner".
  // Keep the spacing between fields, the line references and named.conf intact.
  s=s.replace(/^[ \t]+(?=\$TTL\b|(?:@|ns|portal|game1|20|21)[ \t]+IN[ \t]+(?:SOA|NS|A|PTR)\b)/gm,'')
  s=amend(s,'sudo named-checkconf /etc/bind/named.conf.local','sudo named-checkconf -z',2)
  s=amend(s,'sudo named-checkconf и sudo named-checkzone','sudo named-checkconf -z и sudo named-checkzone')
  return amend(s,'\nsudo named-checkconf\n','\nsudo named-checkconf -z\n')
}

function permissions(s){
  const root='/var/www/daymayr-project'
  s=amend(s,'sudo groupadd web-team\nsudo useradd -m -G web-team lena',
    'getent group web-team || sudo groupadd web-team\ngetent group uploads || sudo groupadd uploads\nid lena || sudo useradd -m -G web-team lena')
  s=amend(s,'Для этого добавь www-data в группу web-team: sudo usermod -aG web-team www-data.',
    'Назначь папке gallery группу uploads и добавь в неё www-data. Права редакторов web-team веб-службе не нужны.')
  s=amend(s,'sudo usermod -aG web-team www-data','sudo chown lena:uploads '+root+'/gallery\nsudo usermod -aG uploads www-data')
  s=amend(s,'Команда usermod добавляет пользователя www-data в группу web-team.',
    'Группа uploads может добавлять фото. Права на запись в корень проекта и запуск backup.sh остаются у редакторов.')
  return amend(s,'echo "echo "#!/bin/bash" | sudo tee '+root+'/backup.sh',
    'sudo touch '+root+'/settings.php\n'+
    "echo '#!/bin/bash' | sudo tee "+root+'/backup.sh >/dev/null')
}

function libraries(s){
  s=amend(s,'Создай тестовую утилиту и библиотеку в домашней директории:\nbash\n# Создаём тестовую программу, которая зависит от двух библиотек\nsudo apt install -y gcc',
    'Подготовь компилятор для утилиты и двух учебных библиотек.\n\n'+bash('sudo apt install -y gcc'))
  const compile='gcc -o ~/report-generator /tmp/report-generator.c -L/tmp -l:libmissing1.so.1 -l:libmissing2.so.2'
  s=amend(s,compile,bash(compile))
  s=amend(s,'#include\nint main() {',`#include <stdio.h>
void missing1_func(void);
void missing2_func(void);
int main(void) {
missing1_func();
missing2_func();`)
  s=amend(s,'# Удаляем заглушки, чтобы ldd показал "not found"\nrm /tmp/libmissing1.so.1',
    '# Оставим обе библиотеки вне путей поиска загрузчика\nmv /tmp/libmissing1.so.1 ~/libmissing1.so.1')
  s=amend(s,'Библиотека libmissing2.so.2 является пользовательской. Она предоставлена в твоей домашней директории. Создай директорию /opt/missing_libs/ и перемести туда libmissing2.so.2.',
    'Обе учебные библиотеки лежат в твоей домашней папке. Создай каталог /opt/missing_libs/ и перемести туда libmissing1.so.1 и libmissing2.so.2.')
  s=amend(s,'755 на файл libmissing2.so.2','755 на оба файла')
  s=amend(s,'что libmissing2.so.2 теперь видна системе с помощью ldconfig -p | grep libmissing2',
    'что обе библиотеки видны системе с помощью ldconfig -p | grep libmissing')
  s=amend(s,'4. Создай директорию и перемести libmissing2.so.2:', '4. Создай директорию и перемести обе библиотеки.')
  s=amend(s,'   sudo mv ~/libmissing2.so.2 /opt/missing_libs/', 'sudo mv ~/libmissing1.so.1 ~/libmissing2.so.2 /opt/missing_libs/')
  s=amend(s,'sudo chmod 755 /opt/missing_libs/libmissing2.so.2','sudo chmod 755 /opt/missing_libs/libmissing1.so.1 /opt/missing_libs/libmissing2.so.2')
  s=amend(s,'что библиотека видна системе','что обе библиотеки видны системе')
  return amend(s,'ldconfig -p | grep libmissing2','ldconfig -p | grep libmissing')
}

function processCheck(s){
  for(const path of ['/etc/systemd/system/serverwatch.service','/usr/local/bin/server_check.sh']){
    s=amend(s,'sudo cat > '+path+' <<','sudo tee '+path+' >/dev/null <<',2)
    const begin=s.indexOf('sudo tee '+path)
    const end=s.indexOf('\n📋',begin)
    const answer=s.lastIndexOf('sudo tee '+path)
    s=s.slice(0,answer)+s.slice(begin,end)+s.slice(s.indexOf('\n📋',answer))
  }
  const last=s.slice(s.indexOf('20. Запусти скрипт вручную'),s.indexOf('## Что прислать')).trim()
  return amend(s,'20. Запуск скрипта вручную:\n```bash\nsudo /usr/local/bin/server_check.sh\ncat /var/log\n➤',last+'\n➤')
}

function video(s){
  // Same script as in the original answer. Keep even the combined import line intact.
  const body=s.split('PYTHON\n')[1].split('\n📋')[0]
  const loop=body.slice(body.indexOf('while True:'))
  const broken=loop.replace(/^ +/gm,'')
  s=amend(s,broken+'\nPYEOF',loop+'\nPYEOF')
  return amend(s,'sudo chmod +x /usr/local/bin/video_converter.py',
    'sudo chmod +x /usr/local/bin/video_converter.py\n\n'+
    'Открой второй терминал на этой же учебной Ubuntu и запусти обработчик. Оставь его работать, пока настраиваешь мониторинг. Остановить можно через Ctrl+C.\n\n'+
    bash('sudo /usr/local/bin/video_converter.py'))
}

// The snippets in the homework cards and their solutions share the same source.
function hrAccounts(s){
  s=amend(s,'пароль для всех 12345, остальную информацию можно пропустить','задай каждому свой учебный пароль, остальные поля можно пропустить')
  for(const name of ['zarema.m','timur.a']){
    s=amend(s,'sudo useradd -m '+name+'\necho "'+name+':12345" | sudo chpasswd','sudo adduser --allow-bad-names '+name)
  }
  s=amend(s,'с помощью команды useradd. Не забудь указать пароль для новых учетных записей.', 'через adduser --allow-bad-names. Для каждого сотрудника задай свой учебный пароль.')
  return amend(s,'С помощью useradd создаем учетные записи и устанавливаем пароли с помощью chpasswd.', 'Для логинов с точкой указываем --allow-bad-names при запуске adduser. Пароли вводим в терминале и в отчёт не записываем.')
}
function learningServer(s){
  const init=`sudo mkdir -p /var/www/html
if [ ! -e /var/www/html/index.html ] && [ ! -L /var/www/html/index.html ]; then
    echo '<h1>Learning Online</h1>' | sudo tee /var/www/html/index.html >/dev/null
fi`
  s=amend(s,"sudo bash -c 'cat > /etc/systemd/system/learning.service",init+"\nsudo bash -c 'cat > /etc/systemd/system/learning.service",2)
  return amend(s,'Type=simple\nExecStart=/usr/bin/python3 -m http.server 8080',
    'Type=simple\nUser=www-data\nWorkingDirectory=/var/www/html\nExecStart=/usr/bin/python3 -m http.server 8080',2)
}
function monitorReport(s){
  const first=s.indexOf('check_services() {'),last=s.indexOf('\n}',first)
  if(first<0||last<first||!s.slice(first,last).includes('local services=("sshd" "cron")'))throw Error('Re-read check_services')
  const services=`check_services() {
    echo "--- Проверка сервисов ---"
    local services=("ssh" "cron")
    local svc state
    for svc in "\${services[@]}"; do
        if [ "$(systemctl show -p LoadState --value "$svc")" = not-found ]; then
            state=not-found
        else
            state=$(systemctl is-active "$svc")
        fi
        case "$state" in
            active) echo "[OK] $svc — активен (active)"; continue ;;
            inactive) echo "[ВНИМАНИЕ] $svc — остановлен (inactive)" ;;
            not-found) echo "[ВНИМАНИЕ] $svc — юнит не найден (not-found)" ;;
            *) echo "[ВНИМАНИЕ] $svc — состояние $state" ;;
        esac
        WARNINGS=$((WARNINGS + 1))
    done
    echo ""
}`
  s=amend(s,s.slice(first,last+2),services)
  // 1 is a warning from the server, 2 is a mistake in the command.
  const typo='echo "Неизвестный параметр: $1"\n            exit '
  s=amend(s,typo+1,typo+2)
  const script=s.split("<< 'SCRIPT'\n")[1]?.split('\nSCRIPT')[0]
  const at=s.lastIndexOf('```bash\n#!/bin/bash'),end=s.indexOf('\n➤',at)
  if(!script?.endsWith('\nfi')||at<0||end<at)throw Error('Re-read monitoring answer')
  return s.slice(0,at)+'```bash\n'+script+'\n```'+s.slice(end)
}

export function amendPractice(id,lesson){
  // Lesson 4 is about the slash that saves a mistyped folder, so its homework has it too.
  if(id===4){
    const files=['style.css','script.js','photo1.jpg','photo2.png','photo3.gif','index.html','about.html','contacts.html']
    const original=['mkdir -p ~/project_catalog',...files.map(name=>'touch ~/project_catalog/'+name)].join('\n')
    // Keep the helper and noclobber local to the preparation block.
    lesson.brief=amend(lesson.brief,original,`(
  for dir in ~/project_catalog ~/project_catalog/{css,js,images,catalog,.daymayr-photos}; do
    if [[ -L $dir ]]; then echo "Вместо папки $dir стоит ссылка. Подготовка остановлена."; exit 1; fi
  done
  mkdir -p ~/project_catalog && cd ~/project_catalog || exit 1
  set -C
  add() {
    for dir in . css js images catalog; do
      if [[ -L $dir/$1 ]]; then echo "Пропускаю ссылку $dir/$1"; return 0; fi
      [[ -e $dir/$1 ]] && return 0
    done
    if [[ $# == 2 ]]; then
      mkdir -p .daymayr-photos || exit 1
      echo "$2" > "$1"
    else
      : > "$1"
    fi
  }
  add style.css
  add script.js
  add photo1.jpg 'Зелёный пиджак'
  add photo2.png 'Светлая рубашка'
  add photo3.gif 'Кашемировый шарф'
  add index.html
  add about.html
  add contacts.html
)`).replace(/^cd ~\/project_catalog$/m,'[[ ! -L ~/project_catalog ]] && cd ~/project_catalog')
      .replace(/^(mv .+ (?:css|js|images|catalog))$/gm,'$1/')
  }
  if(id===35)lesson.brief=lesson.brief.replace('# saad_store Configuration','# DAYMAYR backup settings')
  // Keep diagnostics and raw request data out of the public storefront.
  if(id===49)lesson.brief=lesson.brief
    .replaceAll("phpinfo(INFO_GENERAL | INFO_CONFIGURATION);\n",'')
    .replaceAll('    echo "<p>Ошибка БД: " . $e->getMessage() . "</p>";', '    http_response_code(500);\n    echo "<p>Ошибка БД. Проверь журнал PHP-FPM.</p>";')
    .replaceAll('        echo "<li>{$row', "        $row = array_map('htmlspecialchars', $row);\n        echo \"<li>{$row")
    .replaceAll('echo "<h1>DAYMAYR Boutique</h1>";', 'echo \'<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>DAYMAYR Boutique</title>\';\necho "<h1>DAYMAYR Boutique</h1>";')
  // Restore shell wildcards and arithmetic operators lost in the original course export.
  if(id===42)lesson.brief=lesson.brief
    .replaceAll('find ~/filemaster -name ".txt"','find ~/filemaster -name "*.txt"')
    .replaceAll('find ~/filemaster -type d -name "\ndata"','find ~/filemaster -type d -name "*data*"')
    .replaceAll('cp data/raw/\n.txt data/archive/','cp data/raw/*.txt data/archive/')
    .replaceAll('из 6 директорий внутри data','из трёх директорий внутри data')
  if(id===47)lesson.brief=lesson.brief
    .replaceAll('used  100 / total','used * 100 / total')
    .replaceAll('\n        )\n            echo "Неизвестный параметр','\n        *)\n            echo "Неизвестный параметр')
    .replaceAll('} | tee "$REPORT_FILE"','} > "$REPORT_FILE"\ncat "$REPORT_FILE"')
    .replaceAll('/root/istore/server_monitor.sh','~/istore/server_monitor.sh')
    .replaceAll('    case "$1" in\n        --disk)', '    if [ "$#" -lt 2 ]; then echo "Нужны ключ и значение" >&2; exit 2; fi\n    case "$1" in\n        --disk)')
  if(id===24)logLesson(lesson.dialogue)
  const fix={9:s=>amend(amend(s,'Они хотят такую же систему телефонии, как у «istore», но с небольшими изменениями.',
    'В рабочее время покупатели выбирают отдел в голосовом меню. Когда магазин закрыт, они могут оставить сообщение менеджеру.'),'Пароли, которые ты установил для voicemail каждого номера.',
    'Подтверждение, что голосовая почта настроена для 201, 202 и 203, без паролей и PIN-кодов.'),
    15:video,23:bindZones,29:permissions,40:libraries,44:processCheck,46:diskMaster,48:secureAccess}[id]
  if(fix)lesson.brief=fix(lesson.brief)
  if(id===41)lesson.brief=hrAccounts(lesson.brief)
  if(id===12)lesson.brief=learningServer(lesson.brief)
  if(id===20)lesson.brief=amend(lesson.brief,'echo "Сайт клиента работает!"',`echo '<meta charset="UTF-8"><h1>Сайт клиента работает!</h1>'`)
  if(id===47)lesson.brief=monitorReport(lesson.brief)
  if(id===44)lesson.brief=amend(lesson.brief,'sudo systemctl status sshd --no-pager','sudo systemctl status ssh --no-pager',2)
  if(id===15)lesson.brief=amend(lesson.brief,'proc.num[video_converter.py]','proc.num[python3,,,video_converter.py]',2)
}

// Both files travel inside the offline course. The original letter and the
// existing eleven records are the source of every example in this walkthrough.
function logLesson(turns){
  const task=turns[3].text.split('Вывод:\n')[1]
  const log=turns[5].text.match(/cat <<EOF > access\.log\n([\s\S]*?)\nEOF/)[1]
  const lines=log.split('\n'),bot=lines.filter(line=>line.includes('EvilBot'))
  const media=lines.filter(line=>/\.(jpg|jpeg|png|gif)/.test(line)).map(line=>line.split(' ')[6])
  if(!task?.startsWith('Привет, админ!')||lines.length!==11||bot.length!==1||media.length!==2||
    !turns[105].text.includes('images_list.txt'))throw Error('Re-read log examples')
  const ip=bot[0].split(' ')[0]
  const file=(name,text)=>"cat <<'EOF' > ~/project/"+name+"\n"+text+"\nEOF"
  const keepCommand=(i,why)=>why+'\n\n'+turns[i].text.split('\n').at(-1)
  const replies={
    2:'Амина прислала письмо из DAYMAYR. В учебной Ubuntu подготовь папку и скопируй блок целиком, до строки EOF включительно.\n\nmkdir -p ~/project\n\n'+file('task.txt',task)+'\n\nОткрой письмо.\n\ncat ~/project/task.txt',
    5:'А вот и журнал. Скопируй этот блок в тот же терминал. Получится файл ~/project/access.log с 11 запросами.\n\n'+file('access.log',log)+'\n\nГлянем на первые строки.\n\nhead ~/project/access.log',
    6:'Вижу первые десять строк.\n'+lines.slice(0,10).join('\n'),
    14:'Пусто. Я что-то пропустил?',
    15:'Всё в порядке. Точка в шаблоне означает один любой символ. Три точки здесь заняли «- -». Дальше шаблон ждёт пробел и дефис, а в журнале после пробела идёт «[». Совпадений нет.',
    25:'Вижу три разных кода — 401, 403 и 404.',
    28:'К ним добавились две строки с кодом 500.',
    31:'Насчитал пять строк. Так и должно быть?',
    32:'Да, три ошибки 4xx и две 5xx. Давай подсветим коды, чтобы их было проще найти.',
    51:'Вот его запрос.\n'+bot[0],
    59:'Получил один адрес.\n'+ip,
    64:'В этом журнале у бота один запрос. В большом файле один и тот же адрес может встретиться сотни раз.',
    65:keepCommand(65,'Давай подготовим список для Амины. Сначала отсортируем адреса.'),
    66:'Адрес остался тот же — '+ip+'.',
    67:keepCommand(67,'Так и должно быть. Команда sort собирает одинаковые строки рядом, а uniq убирает соседние повторы. Попробуй добавить её в конец конвейера.'),
    68:'Та же строка. Убирать повторы здесь не пришлось.',
    72:'В файле один адрес.\n'+ip,
    77:'Вот первые пять строк.\n'+lines.slice(0,5).join('\n'),
    78:'Посмотри на запрос в третьей строке.\n\n"GET '+media[0]+' HTTP/1.1"',
    79:'GET — метод запроса, а '+media[0]+' — путь к картинке.',
    85:'По .jpg ничего не нашлось. А логотип ведь был?',
    86:'Был, у него расширение .png. Обратная косая черта перед точкой в \\.jpg нужна, чтобы grep искал саму точку. Без неё подойдёт любой символ.',
    88:'Теперь вижу две строки с .png. Логотип запрашивали дважды.',
    94:'Вот оба запроса.\n'+media.join('\n'),
    99:'В файле две строки.\n'+media.join('\n'),
    100:'Верно. Картинка одна, а запроса два. Поэтому в отчёте оставляем обе строки.',
    105:'Вижу письмо task.txt, исходный access.log и три отчёта — errors.log, bot_ips.txt и images_list.txt.'
  }
  for(const [i,text] of Object.entries(replies))turns[i].text=text
  turns[87].text=amend(amend(turns[87].text,'.png, .gif и .svg','.jpeg, .png и .gif'),
    '\\.jpg|\\.png|\\.gif|\\.svg','\\.jpg|\\.jpeg|\\.png|\\.gif')
  for(const i of [89,93,96])turns[i].text=amend(turns[i].text,'(jpg|png|gif|svg)','(jpg|jpeg|png|gif)')
}

function diskMaster(s){
  // This exercise uses the two fixed names only on an empty, isolated Ubuntu VM.
  // Never apply mkfs to a disk just partitioned by fdisk.
  const prep='sudo dd if=/dev/zero of=/tmp/disk1.img bs=1M count=200'
  const warning='Только на чистой учебной Ubuntu. Если /tmp/disk1.img или /tmp/disk2.img уже есть, loop10 или loop11 заняты либо /mnt/storage1 уже используется, остановись. Не подставляй сюда системный диск.'
  s=amend(s,'BASH\n'+prep,warning+'\n\nBASH\n'+prep,2)
  s=amend(s,'sudo losetup /dev/loop10 /tmp/disk1.img','sudo losetup --partscan /dev/loop10 /tmp/disk1.img',2)
  s=amend(s,'losetup -a | grep loop1[01]',"sudo losetup -a | grep -E '^/dev/loop1[01]:'")
  s=amend(s,'sudo fdisk -l /dev/loop10','sudo fdisk -l /dev/loop10\nsudo udevadm settle\nlsblk -o NAME,TYPE,SIZE,FSTYPE,MOUNTPOINTS /dev/loop10',2)
  const verify='Продолжай, только если loop10 привязан к /tmp/disk1.img, а под ним виден пустой раздел loop10p1 с типом part. Если его нет, остановись.'
  s=amend(s,'6. Создай файловую систему ext4 на этом разделе:',verify+'\n\n6. Создай файловую систему ext4 на разделе /dev/loop10p1.')
  s=amend(s,'MOUNTPOINTS /dev/loop10\nsudo mkfs.ext4','MOUNTPOINTS /dev/loop10\n📋\n'+verify+'\n\nBASH\nsudo mkfs.ext4')
  for(const cmd of ['mkfs.ext4','mount','blkid -s UUID -o value','blkid']){
    s=amend(s,'sudo '+cmd+' /dev/loop10','sudo '+cmd+' /dev/loop10p1',cmd==='blkid'?1:2)
  }
  s=amend(s,'echo "UUID=$UUID /mnt/storage1 ext4 defaults,nofail 0 2" | sudo tee -a /etc/fstab',
    '[ -n "$UUID" ] && ! findmnt --fstab --mountpoint /mnt/storage1 >/dev/null &&\n  echo "UUID=$UUID /mnt/storage1 ext4 defaults,nofail 0 2" | sudo tee -a /etc/fstab',2)
  const check=`sudo findmnt --verify && sudo systemctl daemon-reload &&
  sudo umount /mnt/storage1 && sudo mount /mnt/storage1 &&
  findmnt --mountpoint /mnt/storage1 && cat /mnt/storage1/test.txt`
  s=amend(s,'sudo mount -a',check,2)
  return amend(s,'Если ошибок нет — запись корректна.',
    'В выводе ищи /dev/loop10p1 и строку «saad_store test data». Это проверка повторного подключения по fstab в текущем сеансе. После перезагрузки файл из /tmp и привязка loop могут исчезнуть.')
}

function secureAccess(s){
  const guard='Эта работа для отдельной учебной Ubuntu 24.04 с прямым доступом по SSH и резервной консолью. Перед началом проверь, что у тебя есть доступ к консоли и можешь открыть TCP-порт 2222 в панели стенда. На основной машине, общем сервере магазина или при доступе только через управляемый порт 22 этот шаг не выполняй.'
  const settings='/etc/ssh/sshd_config.d/00-daymayr.conf'
  const ports='/etc/ssh/sshd_config.d/01-daymayr-ports.conf'
  const inspect="sudo sshd -t && sudo sshd -T | grep -E '^(port|permitrootlogin|maxauthtries|passwordauthentication) '"
  const activate=`sudo sshd -t && sudo systemctl daemon-reload &&
if systemctl is-active --quiet ssh.socket; then
  sudo systemctl restart ssh.socket ssh.service
else
  sudo systemctl restart ssh.service
fi`
  const connect='ssh -o IdentitiesOnly=yes -i ~/.ssh/daymayr_lab -p 2222 secadmin@АДРЕС_СЕРВЕРА'
  const steps=[
    '2. Сохрани копию основного файла. Дальше будем менять только два новых файла в /etc/ssh/sshd_config.d. Если 00-daymayr.conf или 01-daymayr-ports.conf уже есть, остановись.',
    bash('sudo cp /etc/ssh/sshd_config /etc/ssh/sshd_config.bak'),
    '3. Создай администратора. Придумай для него отдельный учебный пароль. Он понадобится для sudo. При вводе символы не видны.',
    bash('sudo useradd -m -s /bin/bash secadmin\nsudo passwd secadmin\nsudo usermod -aG sudo secadmin'),
    '4. На своём компьютере открой второй терминал. Первое подключение к серверу оставь открытым. Создай ключ для этой работы и скопируй строку из файла с расширением .pub. Если ключ уже есть, не перезаписывай его. Закрытый ключ остаётся у тебя. Команда спросит фразу для ключа. На работе её ставят, чтобы украденный файл был бесполезен. Для учебного ключа можно дважды нажать Enter.',
    bash('ssh-keygen -t ed25519 -f ~/.ssh/daymayr_lab\ncat ~/.ssh/daymayr_lab.pub'),
    '5. На сервере открой authorized_keys. Вставь туда одну строку публичного ключа. В nano нажми Ctrl+O, Enter и Ctrl+X.',
    bash('sudo install -d -m 700 -o secadmin -g secadmin /home/secadmin/.ssh\nsudo -u secadmin nano /home/secadmin/.ssh/authorized_keys'),
    'Ограничь доступ к файлу и посмотри отпечаток ключа сервера. Он понадобится при подключении.',
    bash('sudo chmod 600 /home/secadmin/.ssh/authorized_keys\nsudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub'),
    '6. На сервере запрети вход root по SSH и ограничь число попыток аутентификации.',
    bash("sudo tee "+settings+" >/dev/null <<'EOF'\nPermitRootLogin no\nMaxAuthTries 3\nEOF"),
    '7. Разреши 2222/tcp в панели стенда и в UFW. Пока оставь оба порта, чтобы сохранить доступ по старому адресу.',
    bash("sudo apt-get install -y ufw\nsudo ufw allow 2222/tcp comment 'SSH on custom port'\nsudo tee "+ports+" >/dev/null <<'EOF'\nPort 22\nPort 2222\nEOF"),
    '8. Проверь синтаксис и действующие настройки.',
    bash(inspect),
    'Должны быть port 22, port 2222, permitrootlogin no и maxauthtries 3. При ошибке или другом результате остановись. Если всё верно, примени настройки.',
    bash(activate),
    '9. На сервере проверь, что оба порта слушаются.',
    bash("sudo ss -tlnp | grep -E ':(22|2222) '"),
    'Во втором терминале на своём компьютере подставь адрес учебного сервера. При первом входе сверь отпечаток ED25519 с тем, что увидел на шаге 5.',
    bash(connect),
    'Во втором подключении проверь имя и права. Для sudo введи пароль secadmin.',
    bash('whoami\nsudo whoami'),
    'Увидел secadmin и root? Оставь оба подключения открытыми. Если вход не получился, сохрани старый порт и проверь ключ, адрес и правила доступа.',
    'Только после успешной проверки в первом сеансе запрети вход по паролю и оставь порт 2222. Пароль можно подобрать, ключ нет.',
    bash("echo 'PasswordAuthentication no' | sudo tee -a "+settings+" >/dev/null\necho 'Port 2222' | sudo tee "+ports+" >/dev/null\n"+inspect),
    'В выводе должны быть один port 2222 и passwordauthentication no. При ошибке остановись. Если всё в порядке, примени изменения.',
    bash(activate),
    'Ещё раз подключись со своего компьютера через 2222. Закрой старый сеанс только после успешного входа. Для следующих шагов оставайся в сеансе secadmin.',
    bash(connect)
  ].join('\n')
  for(const [from,to] of [['2. Сделай резервную копию конфигурации SSH:', '---\n\n## Часть 3.'],['BASH\nsudo cp /etc/ssh/sshd_config /etc/ssh/sshd_config.bak\nsudo useradd', '### Часть 3.']]){
    const a=s.indexOf(from),b=s.indexOf(to,a)
    if(a<0||b<a)throw Error('Re-read SSH task')
    s=s.slice(0,a)+steps+'\n\n'+s.slice(b)
  }
  s=amend(s,'## Часть 1. Обновление системы\n\n1.',guard+'\n\n## Часть 1. Обновление системы\n\n1.')
  s=amend(s,'10. Установи и включи UFW:', '10. UFW уже установлен. Повторный запуск проверит, что пакет на месте.')
  s=amend(s,'14. Включи файрвол:', '14. Убедись, что работаешь через 2222 и правило для 2222/tcp добавлено. Только тогда включи файрвол.')
  s=amend(s,'sudo cat > /etc/fail2ban/jail.local <<','sudo tee /etc/fail2ban/jail.local >/dev/null <<',2)
  s=amend(s,'18. Запусти и включи в автозагрузку:', '18. Включи автозапуск и перезапусти Fail2ban, чтобы он прочитал новый файл.')
  s=amend(s,'sudo systemctl start fail2ban','sudo systemctl restart fail2ban',2)
  const verify='Дай службе пару секунд на запуск. В последней строке списка действий для sshd должно появиться ufw.'
  s=amend(s,'19. Проверь статус fail2ban и его «тюрьмы»:', '19. Проверь Fail2ban и защиту SSH. '+verify)
  s=amend(s,'sudo systemctl restart fail2ban\nsudo fail2ban-client status','sudo systemctl restart fail2ban\n📋\n'+verify+'\n\nBASH\nsudo fail2ban-client status')
  s=amend(s,'sudo fail2ban-client status sshd','sudo fail2ban-client status sshd\nsudo fail2ban-client get sshd actions',2)
  s=amend(s,"sudo su - secadmin -c 'sudo whoami'",'sudo whoami',2)
  const summary=s.slice(s.indexOf('echo "SSH порт:'),s.indexOf('echo ""\necho "UFW статус:'))
  if(!summary.includes('MaxAuthTries'))throw Error('Missing SSH report')
  return amend(s,summary,inspect+'\n',2)
}
