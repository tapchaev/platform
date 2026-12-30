# Оба агента в secret_agents
( member agent001 secret_agents && member agent002 secret_agents ) >/dev/null 2>&1 && echo team
# У root и secret_agents есть общая папка с SGID
( [[ $(perms /srv/secret_chat) == root:secret_agents:2770 ]] ) >/dev/null 2>&1 && echo sgid
# В профиле группы задана маска 0027
mask=/etc/profile.d/secret_agents_umask.sh
# The login shell reads this file, it never runs it: both agents need «r», nobody needs «x».
# Read the last explicit setting in the lesson's profile. Never run a submitted file.
( body=$(asroot -u agent001 cat "$mask") && asroot -u agent002 test -r "$mask" && bash -n <<<"$body" &&
  awk '
    /^[[:space:]]*umask[[:space:]]+/ {
      ok=($0~/^[[:space:]]*umask[[:space:]]+0?027[[:space:]]*;?[[:space:]]*($|[[:space:]]#)/)
    }
    END{exit !ok}
  ' <<<"$body" ) >/dev/null 2>&1 && echo mask
# Сообщение принадлежит agent001 и группе, режим 640
( [[ $(perms /srv/secret_chat/message_1.txt) == agent001:secret_agents:640 ]] ) >/dev/null 2>&1 && echo message
# agent002 может читать, но не изменять файл
( asroot -u agent002 test -r /srv/secret_chat/message_1.txt && ! asroot -u agent002 test -w /srv/secret_chat/message_1.txt ) >/dev/null 2>&1 && echo read
exit 0
