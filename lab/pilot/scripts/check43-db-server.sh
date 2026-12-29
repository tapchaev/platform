# db-server видит app-server
( ping -c 2 -W 2 10.10.10.2 ) >/dev/null 2>&1 && echo reverse
# Вход по ключу с db-server и чтение результата по SSH
enter(){ timeout 5 ssh -n -F /dev/null -o ConnectTimeout=3 -o BatchMode=yes -o StrictHostKeyChecking=yes "$@" student@10.10.10.2 'sudo -n cat /root/network_test.txt' | grep -Fxq 'Сеть работает!'; }
# Lesson 24 teaches to name a key, so try the student's own names after the default ones.
key_works(){
  local pub key n=0
  enter && return
  for pub in .ssh/*.pub; do
    key=${pub%.pub}
    [[ -f $key && $key != .ssh/id_* ]] || continue
    ((++n<=2)) || return 1
    enter -i "$key" -o IdentitiesOnly=yes && return
  done
  return 1
}
( key_works ) >/dev/null 2>&1 && echo key
exit 0
