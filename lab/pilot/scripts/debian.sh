#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../disk"
tmp=$(mktemp -d "$2/debian.XXXXXX")
trap 'rm -f "$tmp/bookworm.raw" "$tmp/bookworm.vdi"; rmdir "$tmp"' EXIT
go run -mod=readonly . "$1" >"$tmp/bookworm.raw"
/Applications/VirtualBox.app/Contents/MacOS/VBoxManage convertfromraw "$tmp/bookworm.raw" "$tmp/bookworm.vdi" --format VDI
mv "$tmp/bookworm.vdi" "$2/bookworm.vdi"
