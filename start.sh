#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")"
if [ -x ./runtime/node ]; then exec ./runtime/node lab/pilot/course.mjs "$@"; fi
if ! command -v node >/dev/null; then
 echo 'Для Linux распакуй готовую сборку курса целиком. В ней уже есть Node.js.'
 exit 1
fi
exec node lab/pilot/course.mjs "$@"
