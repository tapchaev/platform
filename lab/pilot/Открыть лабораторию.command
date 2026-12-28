#!/bin/bash
set -eu
umask 077
cd "$(dirname "$0")"
export PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
url=http://127.0.0.1:58715
healthy(){ curl -fsS --noproxy '*' --max-time 2 "$url/health" 2>/dev/null |grep -q '"app":"daymayr-vbox-47-host-v1"'; }
if healthy; then open "$url/#3"; exit 0; fi
if ! command -v node >/dev/null; then echo 'Не найден Node.js. Установи Node.js 22 или новее.'; exit 1; fi
if [ ! -x /Applications/VirtualBox.app/Contents/MacOS/VBoxManage ]; then echo 'Установи VirtualBox для Apple Silicon.';exit 1;fi
node server.mjs &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..60}; do
  if healthy; then
    open "$url/#3"
    echo 'Лаборатория запущена на этом Mac. Оставь это окно открытым.'
    echo 'Перед закрытием выключи машины кнопкой «Остановить все».'
    wait "$pid"
    exit 0
  fi
  sleep .2
done
echo 'Не удалось открыть лабораторию на 127.0.0.1:58715'
exit 1
