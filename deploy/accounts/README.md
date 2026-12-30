# Аккаунты на сервере

Плейбук `deploy/accounts.yml` запускает [программу аккаунтов](../../server/accounts.mjs) рядом с сайтом. Снаружи она доступна только через `/api/` основного домена.

## Один раз перед первым запуском

1. Владелец создаёт приложение в [Яндекс OAuth](https://oauth.yandex.ru/client/new/id/) с адресом возврата `https://cyberobarg.ru/api/login/done`.
2. На своём компьютере, вне репозитория, создаёт ключ для копий. `backup.key` остаётся только у владельца и хранится в двух местах: без него копию не открыть.

   ```sh
   openssl req -x509 -newkey rsa:4096 -sha256 -days 3650 -subj /CN=cyberobarg-backup -keyout backup.key -out backup.crt
   ```

3. На сервере в `/opt/daymayr-linux/accounts/keys` кладёт `backup.crt` и `accounts.json` с правами `0600`. `pepper` это случайная строка: `openssl rand -base64 48`. Её тоже нужно сохранить у себя, при потере все аккаунты станут чужими.

   ```json
   {"client":"ID приложения","secret":"пароль приложения","pepper":"случайная строка"}
   ```

## Запуск

Сначала `deploy/accounts.yml`, затем `deploy/domain.yml` с параметром `accounts_port: 8090`: он открывает `/api/`. После проверки входа с двух устройств включается `accounts:true` в `school/owner.mjs`.

## Копии

Каждую ночь и перед заменой программы сервер делает целую копию базы, шифрует её сертификатом и хранит 14 дней в `backups`. Копии лежат на том же сервере, поэтому их нужно ещё забирать в другое место. Проверка на компьютере владельца:

```sh
openssl cms -decrypt -binary -inform DER -in accounts-*.cms -inkey backup.key -out accounts.db
sqlite3 accounts.db 'PRAGMA integrity_check; SELECT count(*) FROM users;'
```
