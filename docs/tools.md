# Подготовка среды после клонирования

[Правила](../AGENTS.md) · [Карта](README.md) · [Сценарии проверок](workflow.md)

## Запуск за несколько минут

Нужны Git, Node.js 24 (версия в [CI](../.github/workflows/ci.yml)) и Python 3. Для просмотра готовой сборки достаточно Python. Команды приведены для терминала macOS или Linux.

```sh
git clone git@github.com:tapchaev/platform.git
cd platform
node --test tests/*.test.mjs
python3 -m http.server 8000 --bind 127.0.0.1 --directory web
```

Открой [локальную веб-версию](http://127.0.0.1:8000/). Без SSH-ключа для чтения можно использовать `git clone https://github.com/tapchaev/platform.git`. Для публикации используй собственную учётную запись с доступом к репозиторию.

| Работа | Что ещё нужно |
| --- | --- |
| Пересобрать веб-версию | Только Node.js. Выполнить `node build.mjs`. |
| Открыть локальные уроки | `node lab/pilot/course.mjs --no-open` и [локальный курс](http://127.0.0.1:58618/). Для настоящей практики нужен [VirtualBox](https://www.virtualbox.org/wiki/Downloads) с подходящей для хоста архитектурой. |
| Собрать приложение | [Mac](../lab/mac/README.md) требует Swift, Go и Python 3. Для остальных локальных пакетов см. [сборку и проверки](../lab/pilot/README.md). |
| Выпустить релиз | На Mac выпуска нужны Ansible, `ansible-galaxy collection install -r deploy/requirements.yml`, разрешённый SSH-доступ и локальный inventory. На сервере используются Docker и Nginx. Клонирование не выдаёт доступа к production. |

## Проверить выпуск без подключения к серверу

Для тестов пилота нужны Node.js 24, OpenSSL с поддержкой CMS и Python из окружения Ansible с PyYAML. В этом же окружении должны быть доступны команды `ansible-playbook` и `node`. В активированном окружении проверь импорт, затем выполни команды из корня проекта.

```sh
python3 -IB -c 'import ansible, yaml'
python3 -IB tests/mvp-registration-deploy.py
python3 -IB tests/mvp-pilot-http2.py
python3 -IB tests/mvp-pilot-archive.py
```

Первая проверка использует временные настройки [двух способов входа](../deploy/accounts/REGISTRATION.md). Вторая сверяет шаблоны Nginx и условия включения HTTP/2. Третья проверяет [перенос зашифрованного файла](../deploy/pilot/ARCHIVE.md) через Ansible с локальным источником. Закрытый инвентарь, ключи операторов и рабочие профили не нужны. При нескольких установках Python подставь в команды путь к интерпретатору Ansible из `ansible --version`.

## Навыки для Codex

Начни с просмотра. [Установщик](../tools/setup_skills.py) использует Python 3.9+ и curl 7.71+. Без `--install` он читает только локальные пути. Клонирование не включает автоматическую установку.

```sh
python3 tools/setup_skills.py
python3 tools/setup_skills.py --install core
```

Для полного набора вместо `core` выбери `all`. Повторный запуск пропускает существующие каталоги. Для отдельной пробной установки укажи `--dest`.

```sh
python3 tools/setup_skills.py --install all
python3 tools/setup_skills.py --install all --dest "$(mktemp -d)/skills"
```

Установка по умолчанию идёт в `$CODEX_HOME/skills` или `~/.codex/skills`. При нестандартном расположении укажи путь явно. Запусти новую сессию Codex из корня проекта и проверь список навыков, например вызовом `$git-workflow-and-versioning`. Если каталог занят, сначала проверь свою версию. Установщик не удаляет и не обновляет её.

Для проверки самого установщика без сети выполни `python3 tools/test_setup_skills.py`.

В [списке источников](../tools/skills.json) закреплены репозитории, полные ревизии, каталоги и SHA-256 архивов. Проверь их перед установкой. При несовпадении суммы скачивание этого набора не приводит к установке. Ранее установленные наборы сохраняются. Установщик копирует каталоги навыков. Он не запускает сторонние сценарии, не меняет конфигурацию MCP и не устанавливает внешние программы.

### Какие навыки выбрать

В рабочем окружении проекта установили 43 навыка из четырёх наборов. Для `all` к ним добавлены Impeccable и две переносимые инструкции проекта. Всего 46. Встроенные возможности Codex и подключаемые сервисы учитываются отдельно.

**Базовые 10** из [Agent Skills от Addy Osmani](https://github.com/addyosmani/agent-skills) покрывают наиболее частые задачи. Это рекомендуемый состав для нового разработчика.

| Задача | Навыки |
| --- | --- |
| Планирование и параллельная работа | `planning-and-task-breakdown`, `git-workflow-and-versioning` |
| Урок, интерфейс, API лаборатории | `frontend-ui-engineering`, `accessibility-engineering`, `api-and-interface-design` |
| Воспроизведение ошибки и проверка | `browser-testing-with-devtools`, `debugging-and-error-recovery`, `test-driven-development` |
| Ревью и работа с доступом | `code-review-and-quality`, `security-and-hardening` |

**Дополнительные наборы** доступны для отдельных задач. Установка означает, что инструмент был доступен команде. Не каждый навык применялся при разработке каждого раздела.

| Источник | Полный перечень сверх базовых 10 |
| --- | --- |
| Addy Osmani, подготовка | `using-agent-skills`, `idea-refine`, `interview-me`, `context-engineering`, `constraint-driven-development`, `spec-driven-development`, `source-driven-development` |
| Addy Osmani, разработка и выпуск | `incremental-implementation`, `doubt-driven-development`, `code-simplification`, `performance-optimization`, `observability-and-instrumentation`, `deprecation-and-migration`, `documentation-and-adrs`, `ci-cd-and-automation`, `shipping-and-launch` |
| [Ponytail](https://github.com/DietrichGebert/ponytail) | `ponytail`, `ponytail-audit`, `ponytail-debt`, `ponytail-gain`, `ponytail-help`, `ponytail-review`, `ponytail-task-to-pr` |
| [Vercel Agent Skills](https://github.com/vercel-labs/agent-skills) | `vercel-composition-patterns`, `vercel-react-best-practices`, `vercel-react-native-skills`, `vercel-react-view-transitions`, `web-design-guidelines`, `writing-guidelines`, `vercel-optimize`, `deploy-to-vercel`, `vercel-cli-with-tokens` |
| [Graphify](https://github.com/Graphify-Labs/graphify) | `graphify` |
| [Impeccable](https://github.com/pbakaus/impeccable) | `impeccable` |
| Переносимые версии локальных навыков | [open-ui](../tools/skills/open-ui/SKILL.md), [be-ambitious](../tools/skills/be-ambitious/SKILL.md) |

### Как применяли инструменты

- **Ponytail** использовали для сокращения объёма правок в Lab. **Agent Skills** помогали планировать, проверять шаги от лица ученика и находить причины ошибок. Навыки React рассматривали для интерфейса. Для production используем Docker и Ansible, даже если установлен `deploy-to-vercel`.
- **Graphify** проверили на небольшом наборе файлов для анализа зависимостей. Для команд нужна отдельная программа. В исходной среде использовали `graphifyy==0.9.133`. Установка через `uv tool install graphifyy==0.9.133` или `pipx install graphifyy==0.9.133`, затем `graphify --version`. Если пропустил `--install all`, навык можно получить отдельно через `graphify install --platform codex`. Не отправляй закрытые данные и локальные инвентари внешним моделям.
- **Impeccable** применяли для аудита интерфейса. Локальная упаковка плагина имела версию 4.13.21. В наборе поставляется соответствующий навык с ресурсами из исходного репозитория. При наличии плагина отдельная копия не обязательна. Сигналы детектора сверяли вручную на телефоне и компьютере.
- **Open UI** использовали для изучения жестов, движения по дереву и возврата фокуса. Для справки достаточно [каталога](https://github.com/21ar/open-ui/tree/main/guides). Чтобы получить заметки локально без всей видеотеки, выполни команды ниже один раз из корня проекта. Папка `open-ui/` исключена из Git.

```sh
git clone --filter=blob:none --sparse https://github.com/21ar/open-ui.git open-ui
git -C open-ui sparse-checkout set guides
export OPEN_UI_DIR="$PWD/open-ui"
```

## Плагины, встроенные навыки и MCP

В [каталоге плагинов Codex](https://developers.openai.com/codex/plugins/) найди нужное имя и установи доступное для своей учётной записи расширение. Перед подключением проверь издателя и права. Доступность зависит от клиента и настроек организации. Личные подключения владельца не переносятся.

| Инструмент в рабочем окружении | Для чего использовали и чем заменить |
| --- | --- |
| Visualize (`visualize:visualize`) | Варианты кабинета, урока и схемы лаборатории до согласования. Альтернатива — отдельный HTML-макет вне сборки. |
| ImageGen (`imagegen`) | Дерево и иллюстрации уроков. Встроенный навык при наличии генерации. Готовые ассеты и запросы хранятся в репозитории. |
| Video Understanding (`video-tool:video-understanding`), `pdf` | Анализ присланного видео и материалов курса. Для разработки по готовым исходникам достаточно локального просмотрщика. |
| `skill-installer`, `openai-docs`, `plugin-management:plugin-management` | Проверка доступных инструментов, их установки и документации. Проверь встроенный список [навыков](https://developers.openai.com/codex/skills/) в своём клиенте. |
| Codex Desktop, инструменты проекта и Computer Use (`codex_app`, `cua_repl`) | Сверка соседних задач и проверка в браузере. Вне этого окружения используй Git, PR, Chrome и Playwright. |
| JARVIS MCP | Частный контекст владельца. Подключение другим разработчикам не требуется. Общий контекст находится в [AGENTS.md](../AGENTS.md) и [документации](README.md). |
| GitHub и GitHub Actions | Ветки, PR и тесты. Подойдёт Git с браузером или [GitHub CLI](https://cli.github.com/) со своей авторизацией. Плагин GitHub необязателен. |

## Проверки браузера и доступности

[Повторяемый аудит со всеми версиями и командами](../tools/launch-audit/README.md) охватывает браузер, LPIC-1, доступность, измерения, проверку в Docker и подготовку отдельного стенда. [Результаты 28 декабря](audit/2026-12-28/README.md) связывают сценарии с задачами запуска.

Установи Google Chrome. Приведённые команды помещают зависимости вне рабочего дерева и открывают тестовую страницу в отдельном профиле. Укажи `NODE_PATH` в терминале, где запускаешь тесты.

```sh
QA="$HOME/.cache/cyborg-obarg-qa"
npm install --prefix "$QA" --no-save --no-package-lock playwright@1.62.1
export NODE_PATH="$QA/node_modules"
node tests/course-tree-browser.mjs
```

Для углублённого аудита применяли [axe-core](https://github.com/dequelabs/axe-core), [Pa11y](https://github.com/pa11y/pa11y) и [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp). Для воспроизведения запусти локальный HTTP-сервер из начала инструкции. В другом терминале можно установить инструменты вместе с Playwright и проверить главную страницу.

```sh
QA="$HOME/.cache/cyborg-obarg-qa"
npm install --prefix "$QA" --no-save --no-package-lock playwright@1.62.1 axe-core@4.14.1 pa11y@10.0.0
"$QA/node_modules/.bin/pa11y" --runner axe http://127.0.0.1:8000/
```

Если используешь Codex CLI и нужен доступ к DevTools, добавь отдельное подключение командой `codex mcp add chrome-devtools -- npx -y chrome-devtools-mcp@1.17.0 --isolated`. Проверь список через `codex mcp list`. Используй тестовый профиль без личных сессий.
