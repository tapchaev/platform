#!/bin/bash
# Keep the VM and its SSH identity separate from other Lima instances.
set -euo pipefail
export LIMA_HOME="$HOME/.cyborg-obarg/lima"
here="$(cd "$(dirname "$0")" && pwd)"
cache="$HOME/Library/Caches/CyborgObarg/Linux"
ctl="$cache/lima/bin/limactl"
name=photo-server
template=studio.yaml
case "${1:-shell}" in
  mail|start-mail|stop-mail) name=daymayr-mail; template=mail.yaml;;
esac
umask 077
mkdir -p "$cache" "$LIMA_HOME"
fetch(){
  local path="$cache/$1" sum="$2" url="$3"
  if [[ ! -f "$path" ]]; then
    curl -fLSs --retry 2 -o "$path.part" "$url"
    printf '%s  %s\n' "$sum" "$path.part" | shasum -a 256 -c -
    mv "$path.part" "$path"
  fi
  printf '%s  %s\n' "$sum" "$path" | shasum -a 256 -c -
}
if [[ "$(uname -sm)" != 'Darwin arm64' ]]; then echo "Нужен Mac с Apple Silicon"; exit 1; fi
if [[ ! -x "$ctl" ]]; then
  fetch lima.tgz 40fcf4757d218735382c25ac69b82eb6cff87e85f55eb476352372080d92cf51 https://github.com/lima-vm/lima/releases/download/v2.3.2/lima-2.3.2-Darwin-arm64.tar.gz
  mkdir -p "$cache/lima"
  tar xf "$cache/lima.tgz" -C "$cache/lima"
fi
case "${1:-shell}" in
  stop|stop-mail) exec "$ctl" stop "$name";;
  status) exec "$ctl" list;;
  shell|start|mail|start-mail) ;;
  *) exit 2;;
esac
if [[ ! -e "$LIMA_HOME/$name/lima.yaml" ]]; then
  fetch ubuntu.img 988fa609ca9078ab9374d7574adb0c86ff108340a1afd24e1131018dcf9fb6c5 https://cloud-images.ubuntu.com/noble/20261215/noble-server-cloudimg-arm64.img
  sed "s|IMAGE_PATH|$cache/ubuntu.img|" "$here/$template" > "$cache/$name.yaml"
  "$ctl" create --tty=false --mount-none "$cache/$name.yaml"
fi
"$ctl" start --tty=false "$name"
if [[ "$name" == daymayr-mail ]]; then
  echo 'Почта DAYMAYR Boutique · отдельная Ubuntu для урока 46'
  echo 'Установи Stalwart и Roundcube вручную по шагам в разборе Аслана.'
  echo 'После настройки веб-почта откроется на Mac по адресу http://127.0.0.1:18046/'
fi
if [[ "${1:-shell}" == shell || "${1:-shell}" == mail ]]; then
  exec "$ctl" shell --workdir /home/student "$name"
fi
