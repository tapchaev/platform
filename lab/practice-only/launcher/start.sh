#!/bin/sh
set -eu
cd -P -- "$(dirname -- "$0")"
unset NODE_OPTIONS NODE_PATH
exec ./runtime/node ./lab/pilot/course.mjs
