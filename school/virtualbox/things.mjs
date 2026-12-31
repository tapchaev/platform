// Что ученик делает в работе. Предмет собирается из стольких частей, сколько условий проверяет Lab,
// и часть появляется только после её проверки. Урок 4 рисует свои полки сам.
// Виды: pass пропуск, site сайт, paper бумага, net связь, disk диск, board пульт.
export const things={
  3:['paper','Папки склада','ostatki'],11:['pass','Место разработчика','d.ivanov'],35:['paper','Ярлыки к файлам','data.conf'],36:['paper','Список для коллеги','checklist'],
  28:['pass','Пропуск стажёра','junior'],41:['pass','Пропуска команды','zarema.m'],29:['pass','Доступ к сайту','lena'],31:['pass','Общая папка','agent002'],43:['pass','Отделы магазина','intern_max'],
  26:['site','Веб-сервер на Debian','debian-01'],27:['site','Первая страница','web-01'],12:['site','Сайт после перезагрузки','web-01:8080'],20:['site','Сайт клиента','client'],
  17:['paper','Отчёт по журналам','web-01'],24:['paper','Кто приходил на сайт','access.log'],42:['paper','Отчёт за день','daily_report'],
  23:['net','Имена вместо адресов','game.test'],45:['net','Путь до сервера','client-01'],6:['site','Блог кофейни','blog-01'],
  37:['net','Закрытый вход','access-01'],48:['net','Новая дверь для SSH','2222'],7:['pass','Общие папки отделов','Samba'],
  5:['paper','Архив проектов','tar.gz'],10:['paper','Копия сайта','tar.gz'],21:['paper','Копия базы','mysql-01'],47:['board','Состояние сервера','linux-01'],
  44:['board','Дежурный по расписанию','cron'],18:['board','Кто работает первым','nice'],19:['board','Копия без тормозов','ionice'],40:['board','Генератор отчётов','linux-01'],
  38:['site','Обновлённый сервер','debian-01'],32:['disk','Новый диск','5 ГиБ'],34:['disk','Диск для журналов','/var/log'],33:['disk','Починенный диск','37.img'],13:['disk','Диск при загрузке','/data'],
  22:['disk','Зеркало из двух дисков','RAID 1'],25:['disk','Том с запасом','300 МиБ'],46:['disk','Два хранилища','LVM'],39:['disk','Чистая Debian','install-01'],
  16:['net','Два сервера вместе','app ↔ db'],8:['board','Телефоны магазина','101 · 102'],9:['board','Меню и часы работы','pbx-01'],30:['board','Почтовый сервер','mail-01'],
  14:['board','Тревога по базе','Zabbix'],15:['board','Тревога по очереди','Zabbix'],49:['site','DAYMAYR Boutique','https']
}
// Без конкретного списка ошибок частичный балл не определяет, что именно работает.
export function parts(checks,receipt){
  const keys=Object.keys(checks),own=receipt&&!receipt.example&&receipt.total===keys.length?receipt:null
  if(!own)return keys.map(()=>'')
  if(Array.isArray(own.failed))return keys.map(key=>own.failed.includes(key)?'miss':'on')
  return keys.map(()=>own.passed===own.total?'on':own.passed===0?'miss':'')
}
