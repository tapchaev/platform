cd filemaster || exit 0
# Созданы дерево, файл конфигурации и заглушки
( [[ -d logs && -f scripts/analyze.sh && -f reports/daily_report.txt ]] && grep -q LOG_LEVEL=debug scripts/config.env && grep -q OUTPUT_DIR=./reports scripts/config.env ) >/dev/null 2>&1 && echo structure
# Есть десять строк метрик и десять событий
( [[ $(wc -l <data/raw/metrics.txt) == 10 && $(wc -l <data/raw/events.log) == 10 ]] ) >/dev/null 2>&1 && echo raw
# В отчёте три ошибки из журнала
( [[ $(grep -c ERROR data/raw/events.log) == 3 ]] && grep ERROR data/raw/events.log | cmp -s - reports/errors.txt ) >/dev/null 2>&1 && echo errors
# Второй отчёт содержит ошибки и предупреждения
( grep -q WARNING data/raw/events.log && grep -E 'ERROR|WARNING' data/raw/events.log | cmp -s - reports/issues.txt ) >/dev/null 2>&1 && echo issues
# Метрики отсортированы по CPU численно
( test -s data/raw/metrics.txt && sort -t= -k2 -nr data/raw/metrics.txt | cmp -s - data/processed/metrics_sorted.txt ) >/dev/null 2>&1 && echo sort
# Датированные копии совпадают с исходниками
( same data/raw/metrics.txt data/archive/metrics_2024-01-15.txt && same data/raw/events.log data/archive/events_2024-01-15.log ) >/dev/null 2>&1 && echo archive
exit 0
