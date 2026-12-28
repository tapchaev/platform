# db-server видит app-server
( ping -c 2 -W 2 10.10.10.2 ) >/dev/null 2>&1 && echo reverse
# Вход по ключу с db-server и чтение результата по SSH
( timeout 7 ssh -n -F /dev/null -o ConnectTimeout=3 -o BatchMode=yes -o StrictHostKeyChecking=yes student@10.10.10.2 'sudo -n cat /root/network_test.txt' | grep -Fxq 'Сеть работает!' ) >/dev/null 2>&1 && echo key
exit 0
