# Как устроена CyberObarg

[Правила](AGENTS.md) · [Обоснование решений](MEMORY.md) · [Карта документов](docs/README.md)

## Два места запуска

```mermaid
flowchart TD
    src["Экспорт + school + lab + assets"] --> build["node build.mjs"]
    build --> offline["index.html · автономный файл"]
    build --> web["web/ · страница, ресурсы и уроки"]
    web --> deploy["Git main → Ansible → Docker"]
    deploy --> site["cyberobarg.ru · публичный курс"]
    web --> local["Локальный курс · 127.0.0.1:58618"]
    site -. "ссылка на урок" .-> local
    local --> agent["Агент Lab · 127.0.0.1:58715"]
    agent --> manager["VBoxManage · управление"]
    manager --> machines["Учебные ВМ VirtualBox"]
    agent --> terminal["Терминал и проверка через SSH"]
    terminal --> machines
    agent --> result["Результаты по критериям"]
    result --> local
```

Сайт показывает учебные материалы. Ссылка открывает нужное задание на компьютере ученика. Локальная программа обслуживает курс, терминал и операции с ВМ. Публичный Docker-контейнер отдаёт статические файлы. У него нет полномочий управлять VirtualBox ученика. Серверный аккаунт и синхронизация пока находятся в [планах](ROADMAP.md).

## Как найти нужный исходник

| Что меняется | Источник и граница ответственности |
| --- | --- |
| Сборка | [build.mjs](build.mjs) читает оболочку [platform.html](school/platform.html) и материалы репозитория. [web-build.mjs](school/web-build.mjs) формирует веб-версию с подгрузкой уроков. В Git хранятся и автономный `index.html`, и `web/`. Перегенерируй их из исходников. |
| Навигация и путь | [Программа](school/path.mjs) задаёт порядок и постоянные номера работ `works`. [Состояние пути](school/progress.js) связывает главы, уроки и результаты. [Разделы](school/strict/ui.js), [маршруты и старые адреса](school/strict/navigation.js), [список уроков](school/strict/catalog.js) и [«Мой сервер»](school/virtualbox/plan.js) отвечают за представление. [Шапка](school/strict/header.mjs) со [стилями](school/strict/header.css) одна: витрина печатает её до загрузки курса, курс рисует те же разделы в React. [Финал](school/strict/finish.js) один для всех уроков. Картины и шрифты лежат рядом со схемой первых уроков в [school/ascent](school/ascent/). |
| Терминал разбора | [talk-desk.js](school/talk-desk.js) собирает команды и ответы сервера из самого диалога, отдельных данных нет. Работает от 851 пикселя, на телефоне и в уроке без команд (`id` 9) остаётся `ReaderGate`. Подпись кнопки урока даёт `lessonCall` в [catalog.js](school/strict/catalog.js). |
| Маршрут | Поле `route` в прогрессе (`all` или `dev`). [progress.js](school/progress.js): `setRoute`, `mine`, `place`. Страница `#/dev` в [catalog.js](school/strict/catalog.js), общая шапка трёх курсов — `Top` в [ui.js](school/strict/ui.js). |
| Внешний вид | [Цвета, шрифты и экраны курса](school/trail/theme.css), [главная](school/trail/landing.css), [заявки](school/trail/ticket.css), [картины во весь экран, терминал, практика и лаборатория](school/trail/scene.css). Эти файлы подключаются последними. В веб-версии правила курса лежат в его скрипте, на первой странице остаются только общие переменные и шрифты. |
| Вход на сервер и выход | Сцена от первого лица живёт на странице курса: ход событий в [passage.js](school/virtualbox/passage.js), руки в [hands.js](school/virtualbox/hands.js), вид в [passage.css](school/virtualbox/passage.css), горы в [view.webp](assets/trail/view.webp). Комната Lab в [app.js](lab/pilot/app.js) сообщает `wake`, `boot`, `again` и `out`, страница отвечает `left`, `inside` и `halt`. Выход замечает [console.js](lab/pilot/desk/console.js): `link`, `left`. Команд серверу сцена не даёт: `halt` нажимает кнопку комнаты, и Lab спрашивает подтверждение. Если страница молчит 15 секунд, комната открывает терминал сама. |
| Персонаж и заходы | [school/zahod/](school/zahod/): контуры и рисунок, терминал, QR-код и четыре захода. Адреса `#foto`, `#sait`, `#avariya`, `#sluzhba`, страница по QR-коду `#s/<текст в base64url>`. [build.mjs](school/zahod/build.mjs) кладёт их в скрипт главной и собирает `persona.js` и `persona.css` для Lab, руками их не правят. Курс и Lab берут рисунок из `window.cyberObarg`. В веб-версии скрипт главной лежит в `assets/school-*.js`: новый вид файла нужно разрешить в [web.mjs](lab/pilot/web.mjs) и [nginx.conf](deploy/nginx.conf). |
| Курс «Сети руками» | [Уроки](school/net/lessons.mjs) и [уроки со сценами](school/net/protocols.mjs), [сцены](school/net/scenes.js), [разбор команд и прогресс](school/net/engine.mjs), [экраны](school/net/ui.js). [пояснения слов](school/net/words.mjs), [вопросы](school/net/cards.mjs). Маршруты `#/net` и `#/net/1`–`#/net/15`. `id` урока постоянный, место в курсе даёт `place(id)`: уроки 12–15 стоят не в конце. |
| «Своё приложение на сервере» | [Уроки](school/app/lessons.mjs), [слова команд](school/app/words.mjs) и [вопросы](school/app/cards.mjs). Терминал, сцены и страница урока общие с «Сетями»: `createNetUI` в [ui.js](school/net/ui.js) получает описание курса из [build.mjs](build.mjs). Прогресс в `cyborg.linux.app.v1`. |
| Вход в Lab с сайта | `Enter` в [carry-ui.js](school/carry-ui.js) открывает вкладку и ждёт, спросит ли Lab прогресс (`reach` в [carry.mjs](school/carry.mjs)). Нет ответа за 5 секунд: вкладка закрывается, ученик видит, что делать. Запросов к чужому порту сайт не шлёт. |
| Аккаунты | [Программа на сервере](server/accounts.mjs) и [её запуск](server/main.mjs), [сохранение в браузере](school/account.mjs), [вход, политика и согласие](school/account-ui.js), [кто отвечает за данные](school/owner.mjs). Сервер складывает прогресс правилами [backup.mjs](school/backup.mjs). Не развёрнуто. |
| Перенос прогресса | [Файл прогресса](school/backup.mjs) со списком разрешённых ключей и слиянием без отката. Кнопки в [Кабинете](school/student.js). Новый ключ хранилища нужно добавить в этот список. |
| Переход между сайтом и Lab | [Обмен между вкладками](school/carry.mjs) и [окно согласия](school/carry-ui.js). Метка `carry=1` в адресе просит новую вкладку обратиться к той, что её открыла. Данные идут через `postMessage` только между `https://cyberobarg.ru` и `http://127.0.0.1:58618` и проходят проверки файла прогресса. Заголовок `Cross-Origin-Opener-Policy` на сайте или в Lab сломает обмен. |
| Объяснение урока | [Диалоги](school/talk/), [разборы, написанные по теме урока](school/topics/) — они заменяют диалог из экспорта, а прежний уходит в «Ещё один разбор», [сценарий](school/conversation.mjs), [тренажёр входа](school/first-login.js) и [задания](school/homework/). Условия реальной проверки сверяй отдельно в лаборатории. |
| Ввод и самопроверка | [typing.mjs](school/typing.mjs) отмечает реплики, где команду набирает ученик. Реплики `? команда` и `?? подсказка` в [темах](school/topics/) задают пропущенный шаг. [corrections.mjs](school/corrections.mjs) правит старые диалоги. Во всех трёх сборка останавливается, если диалог сдвинулся. [recall-first.mjs](school/recall-first.mjs) хранит первые задания, [recall-steps.js](school/recall-steps.js) держит их состояние только в памяти страницы: в прогресс, историю и файл переноса оно не попадает. |
| Формат практики | [formats.mjs](school/virtualbox/formats.mjs) выбирает тренировку, зачёт или проект. [Интерфейс](school/virtualbox/ui.js) открывает рабочую область. [lessons.mjs](lab/pilot/lessons.mjs) собирает каталог работ, машины, условия и критерии. |
| Локальная среда | [course.mjs](lab/pilot/course.mjs) обслуживает курс и проверяет готовность. [server.mjs](lab/pilot/server.mjs) обслуживает локальные запросы. [Рабочие области](lab/pilot/workspaces.mjs), [жизненный цикл](lab/pilot/lifecycle.mjs) и [VirtualBox](lab/pilot/vbox.mjs) управляют состоянием машин. |
| Выполнение и проверка | [Подготовка](lab/pilot/prepare.mjs), [консоль](lab/pilot/desk/console.js), [проверка результата](lab/pilot/grading.mjs) и [сервисы компании](lab/pilot/company.mjs). Проверяй фактическое состояние гостя и доступность нужной службы. |
| Вопросы с собеседования | [Вопросы](school/review/cards.mjs), [что спросить](school/review/book.mjs), [вид вопроса](school/review/quiz.js), [переписка с Асланом](school/review/interview.js), [конец урока и страница](school/review/ui.js), [банк LPIC-1](school/review/lpic.mjs). Подсказки к условиям практики в [lab-cards.mjs](school/review/lab-cards.mjs). |
| Кабинет | [Карта из 12 тем](school/cabinet/topics.mjs) решает, что ученик знает, а что подтянуть. [Экран](school/cabinet/ui.js) показывает первые шаги, карту на картине, мысль последней главы и закрытые строки результатов и настроек. [Правила](school/cabinet/README.md). |
| Магазин и рисунки | [Модель витрины](school/shop/model.mjs), [сцены](school/story/scenes.mjs) и [материалы](assets/daymayr/). Витрина по прогрессу и реально запущенный магазин в ВМ проверяются отдельно. |

## От нажатия до результата

1. Ученик выбирает отображаемый номер `n`. Для маршрутов, сохранённых результатов и иллюстраций используется постоянный `id`. Например, урок № 19 «Собираем отчёт по файлам» имеет `id=42` и ссылку `#/lesson/42?practice=1`. Пользуйся порядком глав, а не арифметикой над ID.
2. Уроки № 1–2 работают в браузере. Для № 3–49 каталог описывает задание. Формат определяет, что видит ученик и как учитывается результат. Открытие страницы и проверка готовности не должны создавать машины.
3. При запуске ученик работает с нужным набором ВМ. В [описании машин](lab/pilot/machines.mjs) 22 конфигурации. Это весь каталог, количество одновременно запущенных ВМ зависит от урока. Первый сетевой адаптер использует NAT, второй связывает учебные узлы. Для пары в № 43 предусмотрена отдельная сеть. [Подробности сети и ограничений](lab/pilot/README.md).
4. Проверка сопоставляет состояние ВМ с именованными критериями. Например, № 3 использует `linux-01` и шесть условий. В № 49 на `final-01` проверяются девять условий, включая Nginx, PHP, MariaDB и HTTPS. Запуск примера, недоступная среда и выполненная работа имеют разные последствия.
5. Если самостоятельная проверка вернула учебную ошибку, первое невыполненное условие выбирает подсказку рядом с заданием. Изменение ключей в `checks` требует пересмотра привязки в `lab-cards.mjs` и [тестов](tests/lab-review.test.mjs).

### Ограничение запуска ВМ

[План](lab/pilot/company.mjs) определяет размер группы. [Агент](lab/pilot/server.mjs) проверяет запас до изменения активных ВМ. [Адаптер](lab/pilot/vbox.mjs) заново читает объём гостя и вызывает [оценку состояния хоста](lab/pilot/host-memory.mjs) непосредственно перед запуском. [Подготовка FreePBX](lab/pilot/prepare.mjs) отдельно проверяет активацию вложенной системы. [Управление опросом](lab/pilot/lifecycle.mjs) ограничивает параллелизм и обращения после сбоя. Ошибки ресурсов не передаются в оценку ответа. Идентификатор [агента](lab/pilot/agent-health.mjs) меняется при несовместимых изменениях. [Границы проверки](lab/pilot/HOST-SAFETY.md).

## Данные и выпуск

Установщик: `lab/install.sh` (шаблон) + `lab/release.json` (версия и суммы от `lab/release.py`) → `web/install` и `web/latest.json`. Номер версии, сборка и список нового хранятся в `lab/pilot/version.json`. Установленная Lab узнаёт о новой версии из `/lab/latest.json` и [обновляет себя](lab/mac/README.md) только по кнопке в своём окне. Nginx отдаёт его как текст, архивы лежат на сервере отдельно, в `/opt/daymayr-linux/lab/<версия>`.

Прогресс живёт в хранилище браузера. Для пути используется ключ `cyborg.linux.path.v1`, у ответов на вопросы префикс `cyborg.linux.review.v1.`, у LPIC-1 — `cyborg.linux.lpic1.v1.`. Домен, локальный адрес и автономный файл могут видеть разные данные. Диски, снимки и SSH-ключи остаются на устройстве. Не переноси их в Git.

[GitHub Actions](.github/workflows/ci.yml) запускает тесты Node.js на push и PR. [Ansible](deploy/site.yml) упаковывает из конкретного SHA ресурсы `web/assets`, страницу и её сжатую версию, а также конфигурацию Nginx. [Контейнер](deploy/container.yml) обслуживает их на порту 8081. [Домен и HTTPS](deploy/domain/README.md) настраиваются отдельно. [Установщик Mac](lab/mac/build.py) и [локальные пакеты](lab/package-local.py) имеют свой цикл сборки. Обновление документации в Git не обновляет уже установленные приложения, для них нужен новый выпуск Lab.
