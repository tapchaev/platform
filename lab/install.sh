#!/bin/sh
# DAYMAYR Lab @VERSION@ · установка одной командой
#
#   Установить или обновить:  curl -fsSL https://cyberobarg.ru/install | sh
#   Удалить программу:        curl -fsSL https://cyberobarg.ru/install | sh -s -- --uninstall
#
# Что делает этот скрипт:
#   1. Смотрит, какой у тебя компьютер.
#   2. Скачивает DAYMAYR Lab с cyberobarg.ru и сверяет контрольную сумму.
#   3. Кладёт программу в «Программы» (Mac) или в ~/.local/share/daymayr-lab (Linux).
#      Если Lab открыта на Mac, сначала просит её закрыться, а потом открывает новую.
# Чего не делает: не просит пароль, не меняет настройки системы, ничего не отправляет.
# Сам VirtualBox предложит поставить уже программа, с сайта Oracle и только с твоего согласия.
set -eu
umask 022

FROM='https://cyberobarg.ru/lab/@VERSION@'
MAC_FILE='@MAC_FILE@'
MAC_SHA='@MAC_SHA@'
LINUX_FILE='@LINUX_FILE@'
LINUX_SHA='@LINUX_SHA@'
APP_NAME='DAYMAYR Lab.app'
APP_ID='app.daymayr.lab'

say() { printf '%s\n' "$*"; }
stop() { printf '\n%s\n' "$*" >&2; exit 1; }

# Скачанное лежит во временной папке и стирается при любом исходе.
work=''
clean() { if [ -n "$work" ]; then rm -rf "$work"; fi; }

fetch() { # имя файла, ожидаемая сумма, размер словами
  work=$(mktemp -d "${TMPDIR:-/tmp}/daymayr-lab.XXXXXX")
  say "Скачиваю DAYMAYR Lab @VERSION@, $3"
  curl -fL --proto '=https' --retry 2 --connect-timeout 20 --progress-bar -o "$work/$1" "$FROM/$1" ||
    stop 'Не получилось скачать. Проверь интернет и запусти команду ещё раз.'
  if command -v shasum >/dev/null 2>&1; then got=$(shasum -a 256 "$work/$1"); else got=$(sha256sum "$work/$1"); fi
  [ "${got%% *}" = "$2" ] ||
    stop 'Контрольная сумма не сошлась: файл повреждён или подменён. Ничего не установлено.'
  say 'Контрольная сумма сошлась.'
}

# --- Mac ---

mac_app() { # где программа лежит сейчас или куда её положить
  for place in /Applications "$HOME/Applications"; do
    if [ -d "$place/$APP_NAME" ]; then printf '%s' "$place/$APP_NAME"; return; fi
  done
  if [ -w /Applications ]; then printf '%s' "/Applications/$APP_NAME"
  else printf '%s' "$HOME/Applications/$APP_NAME"; fi
}

mac_ours() { # под этим именем должна лежать именно Lab
  [ "$(/usr/bin/plutil -extract CFBundleIdentifier raw "$1/Contents/Info.plist" 2>/dev/null)" = "$APP_ID" ] ||
    stop "По адресу $1 лежит другая программа. Я её не трогаю."
}

mac_open() { pgrep -f "$1/Contents/MacOS/" >/dev/null 2>&1; }

mac_closed() { # работающую программу не меняем: просим её выйти, как через меню. Открытый терминал и серверы она назовёт сама
  mac_open "$1" || return 0
  say 'DAYMAYR Lab открыта, закрываю её. Если она о чём-то спросит, ответь в её окне.'
  /usr/bin/osascript -l JavaScript -e "ObjC.import('AppKit'); $.NSRunningApplication.runningApplicationsWithBundleIdentifier('$APP_ID').js.forEach(app => app.terminate)" >/dev/null 2>&1 || true
  waited=0
  while mac_open "$1"; do
    waited=$((waited + 1))
    [ "$waited" -le 120 ] || stop 'DAYMAYR Lab осталась открытой, ничего не изменилось. Заверши её через значок терминала в строке меню и запусти команду ещё раз.'
    sleep 1
  done
}

install_mac() {
  arm=$(sysctl -n hw.optional.arm64 2>/dev/null || true)
  [ "$arm" = 1 ] || stop 'Пока есть версия только для Mac с Apple Silicon (M1 и новее). Разборы и самопроверки работают в браузере: https://cyberobarg.ru'
  version=$(sw_vers -productVersion)
  major=${version%%.*}; rest=${version#*.}; minor=${rest%%.*}
  if [ "$major" -lt 13 ] || { [ "$major" -eq 13 ] && [ "$minor" -lt 5 ]; }; then
    stop "Нужна macOS 13.5 или новее, а у тебя $version. Обнови систему и вернись."
  fi
  app=$(mac_app)
  if [ -d "$app" ]; then mac_ours "$app"; fi
  fetch "$MAC_FILE" "$MAC_SHA" '@MAC_SIZE@'
  /usr/bin/ditto -x -k "$work/$MAC_FILE" "$work/new"
  mac_ours "$work/new/$APP_NAME"
  /usr/bin/codesign --verify --deep --strict "$work/new/$APP_NAME" ||
    stop 'Программа повреждена. Ничего не установлено.'
  mkdir -p "${app%/*}"
  # Всё скачано и проверено, поэтому Lab закрывается только на несколько секунд.
  if [ -d "$app" ]; then mac_closed "$app"; fi
  # Прежняя версия остаётся до тех пор, пока новая не встала на место.
  if [ -d "$app" ] && ! mv "$app" "$work/old.app"; then
    stop 'macOS не дала заменить прежнюю версию. Перенеси DAYMAYR Lab из «Программ» в Корзину и запусти команду ещё раз. Учебные серверы останутся.'
  fi
  if ! /usr/bin/ditto "$work/new/$APP_NAME" "$app"; then
    rm -rf "$app"
    if [ -d "$work/old.app" ]; then mv "$work/old.app" "$app"; fi
    stop 'Не получилось записать программу. Прежняя версия на месте.'
  fi
  say ''
  say "Готово: $app"
  if curl -fs -m 2 -o /dev/null http://127.0.0.1:58618/lab-status; then
    say 'На этом компьютере уже открыта другая копия Lab. Закрой её и открой новую из «Программ».'
  else
    /usr/bin/open "$app" || say 'Открой DAYMAYR Lab из «Программ».'
    say 'Дальше в окне Lab: «Установить VirtualBox», если его ещё нет, затем «Открыть курс».'
  fi
}

remove_mac() {
  app=$(mac_app)
  if [ ! -d "$app" ]; then say 'DAYMAYR Lab не установлена.'; return; fi
  mac_ours "$app"; mac_closed "$app"
  rm -rf "$app" || stop 'macOS не дала удалить программу. Перенеси DAYMAYR Lab из «Программ» в Корзину.'
  say "Удалено: $app"
}

# --- Linux ---

linux_closed() {
  if pgrep -f "$1/runtime/node" >/dev/null 2>&1 || pgrep -f 'runtime/node lab/pilot/course.mjs' >/dev/null 2>&1; then
    stop 'DAYMAYR Lab сейчас открыта. Выключи учебные серверы, закрой окно Lab и запусти команду ещё раз.'
  fi
}

install_linux() {
  case $(uname -m) in x86_64|amd64) ;; *) stop 'Пока есть версия только для Linux на Intel/AMD x64. Разборы и самопроверки работают в браузере: https://cyberobarg.ru';; esac
  home="$HOME/.local/share/daymayr-lab"
  bin="$HOME/.local/bin/daymayr-lab"
  if [ -e "$home" ] && [ ! -f "$home/lab/pilot/course.mjs" ]; then stop "В папке $home лежит что-то другое. Я её не трогаю."; fi
  if [ -e "$home" ]; then linux_closed "$home"; fi
  fetch "$LINUX_FILE" "$LINUX_SHA" '@LINUX_SIZE@'
  mkdir "$work/new"
  tar -xzf "$work/$LINUX_FILE" -C "$work/new"
  [ -x "$work/new/DAYMAYR/start.sh" ] || stop 'Архив неполный. Ничего не установлено.'
  mkdir -p "${home%/*}" "${bin%/*}"
  if [ -d "$home" ]; then mv "$home" "$work/old"; fi
  if ! cp -R "$work/new/DAYMAYR" "$home"; then
    rm -rf "$home"
    if [ -d "$work/old" ]; then mv "$work/old" "$home"; fi
    stop 'Не получилось записать программу. Прежняя версия на месте.'
  fi
  printf '#!/bin/sh\nexec "%s/start.sh" "$@"\n' "$home" > "$bin"
  chmod 755 "$bin"
  say ''
  say "Готово: $home"
  say "Запусти: $bin"
  say 'Lab предложит установить VirtualBox, если его ещё нет. Окно не закрывай, пока занимаешься.'
}

remove_linux() {
  home="$HOME/.local/share/daymayr-lab"
  if [ ! -f "$home/lab/pilot/course.mjs" ]; then say 'DAYMAYR Lab не установлена.'; return; fi
  linux_closed "$home"
  rm -rf "$home"
  rm -f "$HOME/.local/bin/daymayr-lab"
  say "Удалено: $home"
}

# Всё собрано в функции: если скачивание скрипта оборвётся, не выполнится ничего.
main() {
  [ "$(id -u)" -ne 0 ] || stop 'Запусти команду без sudo, от своего обычного пользователя.'
  [ -n "${HOME:-}" ] || stop 'Не вижу домашнюю папку.'
  trap clean EXIT
  trap 'exit 1' HUP INT TERM
  case $(uname -s) in
    Darwin) kind=mac;;
    Linux) kind=linux;;
    *) stop 'Эта команда для Mac и Linux. Разборы и самопроверки работают в браузере: https://cyberobarg.ru';;
  esac
  case ${1:-} in
    '') "install_$kind";;
    --uninstall)
      "remove_$kind"
      say 'Учебные серверы и их файлы остались в ~/.cyborg-obarg. Сначала удали машины группы DAYMAYR-Linux в VirtualBox, потом эту папку.';;
    *) stop "Не знаю параметра $1. Есть только --uninstall.";;
  esac
}
main "$@"
