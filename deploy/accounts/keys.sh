#!/bin/bash
# Владелец запускает на своём компьютере: bash deploy/accounts/keys.sh root@СЕРВЕР
# Спрашивает ID и секрет приложения Яндекса, создаёт остальные ключи и кладёт на сервер то, что нужно ему.
# Ничего не печатает и не перезаписывает: потеря pepper делает все аккаунты чужими.
set -euo pipefail
umask 077
server=${1:?bash deploy/accounts/keys.sh root@СЕРВЕР}
safe=${2:-$HOME/cyberobarg-keys} home=/opt/daymayr-linux/accounts/keys
mkdir -p "$safe"
if [ ! -s "$safe/accounts.json" ]; then
  read -rp 'ID приложения (ClientID): ' client
  read -rsp 'Секрет приложения (Client secret), на экране его не видно: ' secret; echo
  for value in "$client" "$secret"; do [[ $value =~ ^[A-Za-z0-9_-]{16,}$ ]] || { echo 'Это не похоже на ID или секрет из кабинета Яндекса, начни ещё раз.' >&2; exit 1; }; done
  printf '{"client":"%s","secret":"%s","pepper":"%s"}\n' "$client" "$secret" "$(openssl rand -base64 48 | tr -d '\n')" > "$safe/accounts.json.part"
  mv "$safe/accounts.json.part" "$safe/accounts.json"
fi
if [ ! -s "$safe/backup.crt" ]; then
  echo 'Придумай пароль к ключу копий. Без него и без этого файла копию базы не открыть.'
  openssl req -x509 -newkey rsa:4096 -sha256 -days 3650 -subj /CN=cyberobarg-backup -keyout "$safe/backup.key" -out "$safe/backup.crt.part" 2>/dev/null
  mv "$safe/backup.crt.part" "$safe/backup.crt"
fi
ssh "$server" "test ! -e $home/accounts.json || { echo 'На сервере уже есть accounts.json, менять его нельзя.' >&2; exit 1; }; install -d -m 700 $home"
for name in backup.crt accounts.json; do ssh "$server" "umask 077; cat > $home/$name.part && mv $home/$name.part $home/$name" < "$safe/$name"; done
echo "Готово. Папку $safe скопируй ещё в одно надёжное место, например на флешку."
