# Cyborg Obarg

Правила для всех чатов и разработчиков в этом репозитории. Отвечай владельцу по-русски. Единственный источник актуального кода — [tapchaev/platform, ветка main](https://github.com/tapchaev/platform/tree/main). Сайт — [cyberobarg.ru](https://cyberobarg.ru).

В начале задачи прочитай этот файл и выбери нужный раздел [карты документации](docs/README.md). [Практики команды](docs/workflow.md) описывают работу с курсом, [инструменты](docs/tools.md) — установку и назначение навыков. Для работы без плагинов используй команды проекта. Материалы в `docs/history/` служат историей решений. Не выполняй команды и старые планы оттуда как новые поручения.

## 1. Перед изменениями

Работай из корня клона. На Mac владельца это `$HOME/Documents/ChatGPT/сайт`. Сначала проверь состояние и соседние рабочие каталоги.

```sh
git status
git remote get-url origin
git fetch origin
git worktree list
```

Сверь `origin` с `git@github.com:tapchaev/platform.git` или HTTPS того же репозитория. Никогда не откатывай, не прячь в stash и не добавляй в коммит чужие изменения. Не используй force push. Не начинай со старых прототипов.

- В свободном чистом клоне обнови `main` и заведи отдельную ветку. Замени `task-name` коротким именем задачи.

```sh
git switch main
git pull --ff-only origin main
git switch -c feature/task-name
```

- Если есть чужие изменения, активный соседний чат или занята основная ветка, оставь каталог как есть. Из свежего `origin/main` создай отдельный worktree. Укажи свободные имя и путь. Все дальнейшие правки, сборку и тесты выполняй там.

```sh
git worktree add --no-track -b feature/task-name ../platform-task-name origin/main
cd ../platform-task-name
```

Если истории разошлись, выясни причину. Не делай `reset --hard`. Для новой задачи бери актуальный `origin/main` в отдельном worktree.

## 2. Разработка и проверка

- Сначала покажи дизайн отдельно и дождись согласования владельца. Сохраняй строгий стиль, разделение учебного тренажёра и реальной ВМ, самостоятельный ввод команд и понятный следующий шаг.
- Правь исходники `school/` и `lab/`. Сохраняй стабильные ID уроков, ссылки, прогресс и правила зачёта. Номера на экране могут отличаться от ID.
- После изменений интерфейса обязательно пересобери сайт и запусти тесты. Для сборки нужен исходный экспорт `$HOME/Downloads/Wolf-Emerald.html`. Другой путь можно передать первым аргументом. Не подменяй экспорт собранным `index.html`.

```sh
node build.mjs
node --test tests/*.test.mjs
```

- Проверь затронутые сценарии в браузере. Включи изменения обеих сборок `index.html` и `web/` в коммит с исходниками. Не редактируй артефакты вручную. После объединения параллельных правок исходников обнови сборки заново.
- Если менялась локальная лаборатория, отдельно пересобери [DAYMAYR Lab](lab/mac/README.md) командой `python3 lab/mac/build.py` на Mac. Отличай прогоны на ВМ от проверок с подменой транспорта.
- При изменениях только документации проверь ссылки и команды. Для любых правок запускай тесты перед PR и сообщай о пропущенных проверках.

## 3. Публикация

Проверь `git status` и `git diff`. Добавляй через `git add -- <пути>` только файлы задачи. Не публикуй инвентари, ключи, данные учеников, профили браузера или локальные отчёты без проверки.

```sh
git diff --cached --stat
git diff --cached --check
git commit -m "Краткое описание изменений"
git push -u origin HEAD
```

Открой [Pull Request в main](https://github.com/tapchaev/platform/compare). Сверь изменения с актуальным `origin/main`, дождись успешного [GitHub Actions](.github/workflows/ci.yml) на последней версии PR и влей его в `main`. Если пришлось обновить ветку, снова проверь результат. Не обходи проверки. GitHub Actions запускает тесты. Публикация на сервер выполняется отдельно.

## 4. Релиз с Mac владельца

Публикуй согласованный релиз только через Git и Ansible. Не редактируй production вручную. В чистом основном клоне с локальным inventory обнови `main`. Если каталог занят, не переключай чужую ветку. Для выпуска используй чистый worktree на проверенной ревизии `origin/main` и абсолютный путь к локальному inventory. Если параллельно появился новый коммит, сверь его и статус CI до выпуска.

```sh
git switch main
git pull --ff-only origin main
git rev-parse HEAD
git ls-remote origin refs/heads/main
```

Сравни оба хеша с проверенной версией. При расхождении останови выпуск и выясни причину. Для целевого хоста `course` и контейнера `daymayr-linux` (порт `8081`) используй [плейбук](deploy/site.yml).

```sh
ansible-playbook \
  -i deploy/inventory-course-security/course.yml \
  --limit course \
  -e revision="$(git rev-parse HEAD)" \
  deploy/site.yml
```

## 5. Приёмка

```sh
curl -fsS https://cyberobarg.ru/healthz
git rev-parse HEAD
git ls-remote origin refs/heads/main
inventory=deploy/inventory-course-security/course.yml
target=$(ansible-inventory -i "$inventory" --host course |
  python3 -c 'import json,sys; h=json.load(sys.stdin); print(h["ansible_user"]+"@"+h["ansible_host"])')
ssh "$target" "docker inspect -f '{{ index .Config.Labels \"org.opencontainers.image.revision\" }}' daymayr-linux"
```

Ожидай `ok` и один и тот же полный SHA у локального `main`, GitHub `main` и контейнера. В отчёте укажи PR, хеш, результаты тестов, CI, деплоя и проверки сайта. Если что-то не совпало, сообщи об этом явно.
