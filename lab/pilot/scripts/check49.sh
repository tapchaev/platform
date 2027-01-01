# Nginx запущен, включён и проходит nginx -t
( active nginx && enabled nginx && asroot nginx -t && listen 80 && listen 443 ) >/dev/null 2>&1 && echo nginx
# MariaDB запущена и слушает 3306
( active mariadb && enabled mariadb && listen 3306 && sql mysql 'SELECT 1' | grep -qx 1 ) >/dev/null 2>&1 && echo maria
# PHP-FPM 8.3 и драйвер PDO MySQL работают
( active php8.3-fpm && enabled php8.3-fpm && php -m | grep -ixq pdo_mysql && asroot php -l /var/www/daymayr/index.php ) >/dev/null 2>&1 && echo php
count(){ sql daymayr_db "SELECT COUNT(*) FROM visitors"; }
before=$(count)
# В daymayr_db создана таблица visitors
( [[ $before =~ ^[0-9]+$ ]] && sql daymayr_db 'SELECT id,ip_address,visit_time,page FROM visitors LIMIT 1' ) >/dev/null 2>&1 && echo db
# The name must resolve locally before we contact it. If it is broken, still
# diagnose the local server with the proper virtual host and TLS SNI.
local_http=(--resolve daymayr.test:80:127.0.0.1)
local_https=(--resolve daymayr.test:443:127.0.0.1)
if [[ $(getent ahostsv4 daymayr.test | awk '{print $1}' | sort -u) == 127.0.0.1 ]]; then
  echo domain-ok
  local_http=(-4)
  local_https=(-4)
fi
( [[ $(web "${local_http[@]}" -o /dev/null -w '%{http_code} %{redirect_url}' http://daymayr.test/) == '301 https://daymayr.test/' ]] ) >/dev/null 2>&1 && echo redirect
# Действующий сертификат выдан на daymayr.test
( pem=$(timeout 4 openssl s_client -connect 127.0.0.1:443 -servername daymayr.test </dev/null | openssl x509) && openssl x509 -noout -checkhost daymayr.test <<<"$pem" | grep -Fq 'does match certificate' && openssl x509 -noout -checkend 0 <<<"$pem" ) >/dev/null 2>&1 && echo cert
visit(){ web -k "${local_https[@]}" https://daymayr.test/; }
first=$(visit); middle=$(count); second=$(visit); after=$(count)
# На странице HTTPS заголовок магазина и коллекция
( [[ $first == *'<h1>DAYMAYR Boutique</h1>'* && $first == *'Осенняя коллекция'* && $first != *'Ошибка БД'* && $first != *'<title>PHP '* && $first != *'<h1>Configuration</h1>' ]] ) >/dev/null 2>&1 && echo shop
# Оба запроса записались в БД, счётчик на странице растёт
visits(){ local pattern="Всего визитов:[[:space:]]*$2[[:space:]]*(<|$)"; [[ $1 =~ $pattern ]]; }
( [[ $before =~ ^[0-9]+$ && $middle =~ ^[0-9]+$ && $after =~ ^[0-9]+$ ]] && ((middle>before && after>middle)) && visits "$first" "$middle" && visits "$second" "$after" ) >/dev/null 2>&1 && echo counter
# Пароль базы свой, посторонние его не читают
app=/var/www/daymayr/index.php
# Whoever may write to the folder can replace any file in it, even a read-only one.
if asroot test -f "$app"; then
  if asroot grep -Fq 'Secure_DB_Pass_2024' "$app"; then echo default-password
  elif asroot -u nobody test -r "$app" || asroot -u www-data test -w "$app"; then echo open-password
  elif asroot -u www-data test -w "${app%/*}"; then echo open-folder
  elif asroot -u www-data test -r "$app"; then echo secret; fi
fi
# Есть журналы запросов и ошибок магазина
( asroot test -s /var/log/nginx/daymayr_access.log && asroot test -f /var/log/nginx/daymayr_error.log ) >/dev/null 2>&1 && echo logs
exit 0
