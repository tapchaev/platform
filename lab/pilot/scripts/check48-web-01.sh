# На web-01 есть каталоги и процесс конвертера
( [[ -d /var/videoarchive/incoming && -d /var/videoarchive/converted ]] && pgrep -f '(^|/)python3? [^ ]*video_converter\.py( |$)' ) >/dev/null 2>&1 && echo folders
# Агент на web-01 работает и читает журнал
( { active zabbix-agent || active zabbix-agent2; } && asroot -u zabbix test -r /var/log/video_converter_errors.log ) >/dev/null 2>&1 && echo agent
# Задан UserParameter для каталога incoming
( asroot grep -rE '^UserParameter=videoarchive\.incoming\.size,.*/var/videoarchive/incoming/?([[:space:]][^|]*)?[|][[:space:]]*wc[[:space:]]+(-l|--lines)([[:space:]]|$)' /etc/zabbix ) >/dev/null 2>&1 && echo parameter
exit 0
