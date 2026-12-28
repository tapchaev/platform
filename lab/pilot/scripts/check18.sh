# Исходный журнал содержит девять запросов
( [[ $(wc -l <access.log) == 9 ]] && grep -q '/docs/secret.pdf' access.log && grep -q SuperCrawlerBot access.log ) >/dev/null 2>&1 && echo source
# secret_access.log содержит все три обращения
( [[ $(grep -cE '/secret\.pdf ' access.log) == 3 ]] && grep -E '/secret\.pdf ' access.log | cmp -s - secret_access.log ) >/dev/null 2>&1 && echo pdf
# IP роботов совпадают с журналом, включая повторные запросы
( test -s crawler_ips.txt && awk '/CrawlerBot/{print $1}' access.log | cmp -s - crawler_ips.txt ) >/dev/null 2>&1 && echo bots
# В jpeg_images.txt только пути к JPEG
( test -s jpeg_images.txt && awk '$7~/\.jpeg$/{print $7}' access.log | cmp -s - jpeg_images.txt ) >/dev/null 2>&1 && echo images
exit 0
