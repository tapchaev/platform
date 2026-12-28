#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../disk"
export PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin
vbox=/Applications/VirtualBox.app/Contents/MacOS/VBoxManage
base="$HOME/.cyborg-obarg/pilot/vbox"
cache="$HOME/Library/Caches/CyborgObarg/Linux/ubuntu.img"
mkdir -p "$base"
if [ -f "$base/noble.vdi" ]; then exit 0; fi
if [ ! -f "$cache" ]; then
 cache="$base/ubuntu.img"
 [ -f "$cache" ] || curl -fLSs --retry 2 -o "$cache" 'https://cloud-images.ubuntu.com/noble/20261215/noble-server-cloudimg-arm64.img'
fi
echo "988fa609ca9078ab9374d7574adb0c86ff108340a1afd24e1131018dcf9fb6c5  $cache" | shasum -a 256 -c -
tmp=$(mktemp -d "$base/image.XXXXXX")
trap 'rm -f "$tmp/ubuntu.raw" "$tmp/noble.vdi"; rmdir "$tmp"' EXIT
go run -mod=readonly . "$cache" >"$tmp/ubuntu.raw"
"$vbox" convertfromraw "$tmp/ubuntu.raw" "$tmp/noble.vdi" --format VDI
mv "$tmp/noble.vdi" "$base/noble.vdi"
