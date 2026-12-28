p=$HOME/istore; [[ -f $p/server_monitor.sh ]] || p=/root/istore
f=$p/server_monitor.sh
# server_monitor.sh исполняемый и синтаксически корректен
( asroot test -x "$f" && asroot test -s "$f" && asroot bash -n "$f" ) >/dev/null 2>&1 && echo script
# Определены ключи помощи, порогов и выходного файла
( for s in --help --disk --mem --output;do has "$s" "$f" || exit 1;done ) >/dev/null 2>&1 && echo options
# В файле отчёта пять разделов проверки
(
  for s in 'дисков' 'памяти' 'CPU' 'сервисов' 'Топ-5';do has "$s" /tmp/my_report.txt || exit 1;done
  # Never execute the learner's script. Compare its SSH row with the live unit.
  if active ssh && has '^\[ВНИМАНИЕ\][[:space:]]+sshd?(\.service)?([[:space:]]|:|$)' /tmp/my_report.txt; then
    echo ssh-false-alarm
    exit 1
  fi
) && echo report
# Второй скрипт file_stats.sh проходит bash -n
( asroot test -s "$p/file_stats.sh" && asroot test -x "$p/file_stats.sh" && asroot bash -n "$p/file_stats.sh" ) >/dev/null 2>&1 && echo stats
exit 0
