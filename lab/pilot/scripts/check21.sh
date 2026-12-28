# Nginx, MariaDB и PHP 8.3 FPM работают
( active nginx && active mariadb && active php8.3-fpm && asroot nginx -t ) >/dev/null 2>&1 && echo services
# WordPress установлен, название сайта john_coffee
( asroot test -s /var/www/html/wp-config.php && sql wordpress_db "SELECT option_value FROM wp_options WHERE option_name='blogname'" | grep -ixq john_coffee ) >/dev/null 2>&1 && echo site
# В БД есть опубликованная запись с текстом кроме начальной
( sql wordpress_db "SELECT COUNT(*) FROM wp_posts WHERE post_type='post' AND post_status='publish' AND ID>1 AND post_title<>'' AND post_content<>'' AND post_password=''" | grep -Eq '^[1-9]' ) >/dev/null 2>&1 && echo post
# Страница доступна через локальный HTTP без авторизации
( web -H 'Host: 127.0.0.1:48021' http://127.0.0.1/ | grep -iq john_coffee ) >/dev/null 2>&1 && echo public
exit 0
