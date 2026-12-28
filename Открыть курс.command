#!/bin/bash
set -eu
umask 077
cd "$(dirname "$0")"
export PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
if [ -x ./runtime/node ]; then exec ./runtime/node lab/pilot/course.mjs "$@"; fi
if ! command -v node >/dev/null; then echo 'Не найден Node.js. Для локального запуска нужен Node.js 22 или новее.'; exit 1; fi
exec node lab/pilot/course.mjs "$@"

