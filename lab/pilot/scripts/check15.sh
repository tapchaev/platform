# learning.service включена при загрузке
( enabled learning.service ) >/dev/null 2>&1 && echo enabled
# Inspect the running process, not just the unit on disk.
pid=$(systemctl show -p MainPID --value learning.service)
if active learning.service && [[ $pid =~ ^[1-9][0-9]*$ ]] &&
   [[ $(ps -o euser:32= -p "$pid" | xargs) == www-data ]] &&
   [[ $(asroot readlink -f "/proc/$pid/cwd") == "/var/www/html" ]] &&
   systemctl show -p ExecStart --value learning.service | grep -Eq 'python3.*http.server.*8080'; then
    echo active
fi
# Match the page itself. An HTTP directory listing or a different service won't do.
( set -o pipefail; test -s /var/www/html/index.html && web http://127.0.0.1:8080/ | cmp -s - /var/www/html/index.html ) >/dev/null 2>&1 && echo http
# В отчёте есть служба, автозапуск и данные о ресурсах
( grep -Fq learning.service learning_report.txt && grep -Eq '[Ee]nabled|[Аа]втозапуск|[Аа]втозагрузк' learning_report.txt && grep -Eq 'Mem:|[Пп]амят' learning_report.txt && grep -Eq '[Ll]oad average|[Нн]агрузк' learning_report.txt ) >/dev/null 2>&1 && echo report
exit 0
