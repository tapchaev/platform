// The student runs each block manually in a dedicated Ubuntu 24.04 ARM VM.
export const terminal = {
  info:String.raw`hostname
lsb_release -ds
uname -m
nproc
free -h
df -h /`,

  clock:String.raw`sudo timedatectl set-timezone Europe/Moscow
timedatectl show -p Timezone --value`,

  name:String.raw`sudo hostnamectl set-hostname mail.daymayr.test
hostname`,

  dns:String.raw`nslookup mail.daymayr.test`,

  apt:String.raw`sudo apt-get update
sudo apt-get install -y --no-install-recommends \
  curl ca-certificates openssl xz-utils jq dnsutils \
  nginx sqlite3 php8.3-{cli,fpm,mbstring,xml,curl,intl,sqlite3,gd,zip}`,

  folder:String.raw`mkdir -p ~/mail-lab
cd ~/mail-lab`,

  download:String.raw`curl -fL --retry 3 -o server.tar.gz https://github.com/stalwartlabs/stalwart/releases/download/v1.3.2/stalwart-aarch64-unknown-linux-gnu.tar.gz
curl -fL --retry 3 -o cli.tar.xz https://github.com/stalwartlabs/cli/releases/download/v2.0.2/stalwart-cli-aarch64-unknown-linux-gnu.tar.xz`,

  verify:String.raw`sha256sum -c <<'SUMS'
b5d5b44c1280932595ca14d01ce7114dff4c6c5a51c52fc487ef7a63cbf916f9  server.tar.gz
006d996a79e9a6f2c464a17e90cd71e4d8c2bffb1c7badcfd51c7d550692e8ce  cli.tar.xz
SUMS`,

  bin:String.raw`tar -xzf server.tar.gz
tar -xJf cli.tar.xz
sudo install -m 755 stalwart /usr/local/bin/stalwart
sudo install -m 755 stalwart-cli-aarch64-unknown-linux-gnu/stalwart-cli /usr/local/bin/stalwart-cli
stalwart --version
stalwart-cli --version`,

  unpriv:String.raw`sudo useradd --system --user-group --home-dir /var/lib/stalwart --shell /usr/sbin/nologin stalwart
sudo install -d -m 700 -o stalwart -g stalwart /var/lib/stalwart
sudo install -d -m 755 /etc/stalwart`,

  unit:String.raw`sudo tee /etc/systemd/system/stalwart.service >/dev/null <<'UNIT'
[Unit]
Description=DAYMAYR Boutique mail
After=network.target

[Service]
User=stalwart
Group=stalwart
WorkingDirectory=/var/lib/stalwart
ExecStart=/usr/local/bin/stalwart --config /var/lib/stalwart/config.json
Environment=STALWART_RECOVERY_MODE_BIND=127.0.0.1
Environment=STALWART_RECOVERY_MODE_PORT=8800
EnvironmentFile=-/run/stalwart-lab.env
UMask=0077
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
NoNewPrivileges=true
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
IPAddressDeny=any
IPAddressAllow=localhost
ReadWritePaths=/var/lib/stalwart

[Install]
WantedBy=multi-user.target
UNIT`,

  boot:String.raw`sudo sh -c 'umask 077; echo "STALWART_RECOVERY_ADMIN=admin:$(openssl rand -hex 24)" > /run/stalwart-lab.env'
sudo systemctl daemon-reload
sudo systemctl start stalwart`,

  listen:String.raw`sudo ss -ltnp | grep stalwart`,

  auth:String.raw`export STALWART_URL=http://127.0.0.1:8800
export STALWART_USER=admin
export STALWART_PASSWORD="$(sudo sed -n 's/^STALWART_RECOVERY_ADMIN=admin://p' /run/stalwart-lab.env)"`,

  init:String.raw`mkdir -p -m 700 ~/mail-lab/private
stalwart-cli update Bootstrap --stdin >> ~/mail-lab/private/admin.txt <<'JSON'
{
  "defaultHostname":"mail.daymayr.test",
  "defaultDomain":"daymayr.test",
  "requestTlsCertificate":false,
  "generateDkimKeys":false,
  "publishMx":false,
  "dataStore":{"@type":"RocksDb","path":"/var/lib/stalwart/store"},
  "tracer":{"@type":"Log","path":"/var/lib/stalwart/log"}
}
JSON
test -s ~/mail-lab/private/admin.txt && echo 'Данные администратора сохранены'`,

  recovery:String.raw`echo 'STALWART_RECOVERY_MODE=1' | sudo tee -a /run/stalwart-lab.env >/dev/null
sudo systemctl restart stalwart`,

  dom:String.raw`stalwart-cli query Domain --fields id,name`,

  https:String.raw`sudo openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
  -subj '/CN=mail.daymayr.test' \
  -addext 'subjectAltName=DNS:mail.daymayr.test,IP:127.0.0.1' \
  -keyout /etc/stalwart/mail.key -out /etc/stalwart/mail.pem
sudo chown root:stalwart /etc/stalwart/mail.key
sudo chmod 640 /etc/stalwart/mail.key`,

  cert:String.raw`stalwart-cli create Certificate --stdin <<'JSON'
{
  "certificate":{"@type":"File","filePath":"/etc/stalwart/mail.pem"},
  "privateKey":{"@type":"File","filePath":"/etc/stalwart/mail.key"}
}
JSON`,

  ports:String.raw`stalwart-cli create NetworkListener --json '{"name":"http","protocol":"http","useTls":false,"bind":{"127.0.0.1:8801":true}}' | sed -n '1p'
stalwart-cli create NetworkListener --json '{"name":"imaptls","protocol":"imap","useTls":true,"implicitTls":true,"bind":{"127.0.0.1:993":true}}' | sed -n '1p'
stalwart-cli create NetworkListener --json '{"name":"submission","protocol":"smtp","useTls":true,"implicitTls":false,"bind":{"127.0.0.1:587":true}}' | sed -n '1p'
stalwart-cli query NetworkListener --fields name,bind`,

  policy:String.raw`stalwart-cli update MtaStageRcpt --json '{"allowRelaying":{"else":"false"}}'
stalwart-cli get MtaStageRcpt --fields allowRelaying`,

  list:String.raw`stalwart-cli query Account --fields name,domainId`,

  normal:String.raw`sudo rm /run/stalwart-lab.env
unset STALWART_PASSWORD STALWART_USER STALWART_URL
sudo systemctl enable stalwart
sudo systemctl restart stalwart`,

  round:String.raw`cd ~/mail-lab
curl -fL --retry 3 -o roundcube.tar.gz https://github.com/roundcube/roundcubemail/releases/download/1.7.7/roundcubemail-1.7.7-complete.tar.gz
echo 'cc9358a27cda7b3e62c4b6758897bc0f132fe58420d02b2e842be7e10a1dd3fb  roundcube.tar.gz' | sha256sum -c -`,

  webroot:String.raw`tar -xzf roundcube.tar.gz
sudo mv roundcubemail-1.7.7 /opt/roundcube
sudo chown -R root:root /opt/roundcube`,

  db:String.raw`sudo install -d -o www-data -g www-data -m 700 /var/lib/roundcube /var/lib/roundcube/{temp,logs}
sudo -u www-data sqlite3 /var/lib/roundcube/mail.db < /opt/roundcube/SQL/sqlite.initial.sql`,

  key:String.raw`sudo install -o root -g www-data -m 640 /dev/null /etc/roundcube-lab.key
openssl rand -hex 12 | sudo tee /etc/roundcube-lab.key >/dev/null`,

  php:String.raw`sudo tee /opt/roundcube/config/config.inc.php >/dev/null <<'PHP'
<?php
$config['db_dsnw'] = 'sqlite:////var/lib/roundcube/mail.db?mode=0600';
$config['temp_dir'] = '/var/lib/roundcube/temp/';
$config['log_dir'] = '/var/lib/roundcube/logs/';
$config['des_key'] = trim(file_get_contents('/etc/roundcube-lab.key'));
$config['imap_host'] = 'ssl://127.0.0.1:993';
$config['smtp_host'] = 'tls://127.0.0.1:587';
$config['smtp_user'] = '%u';
$config['smtp_pass'] = '%p';
$config['imap_conn_options'] = $config['smtp_conn_options'] = [
    'ssl' => [
        'cafile' => '/etc/stalwart/mail.pem',
        'peer_name' => 'mail.daymayr.test',
        'verify_peer' => true,
        'verify_peer_name' => true
    ]
];
$config['product_name'] = 'DAYMAYR Boutique · Почта';
$config['language'] = 'ru_RU';
$config['enable_installer'] = false;
PHP
php -l /opt/roundcube/config/config.inc.php`,

  nginx:String.raw`sudo tee /etc/nginx/conf.d/daymayr-mail.conf >/dev/null <<'NGINX'
server {
    listen 127.0.0.1:8846 default_server;
    server_name localhost 127.0.0.1;
    if ($host !~ ^(localhost|127\.0\.0\.1)$) { return 403; }
    root /opt/roundcube/public_html;
    index index.php;
    location / { try_files $uri $uri/ /index.php?$query_string; }
    location ~ ^/(index|static)\.php(?:/|$) {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
    }
    location ~ \.php { return 404; }
}
NGINX`,

  reload:String.raw`sudo unlink /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx`,

  check:String.raw`systemctl is-active stalwart php8.3-fpm nginx
curl -s -o /dev/null -w 'HTTP %{http_code}\n' http://127.0.0.1:8846/`,

  domain:String.raw`DOMAIN_ID=$(stalwart-cli query Domain --where name=daymayr.test --fields id --json | jq -r '.id')
echo "$DOMAIN_ID"`,

  director:String.raw`{
  read -rsp 'Пароль для director: ' MAIL_PASS </dev/tty; echo
  printf '%s' "$MAIL_PASS" | jq -Rs --arg id "$DOMAIN_ID" '
    if length < 12 then error("Нужно от 12 символов") else
    {name:"director", domainId:$id, credentials:{"0":{"@type":"Password",secret:.}}} end
  ' | stalwart-cli create Account/User --stdin | sed -n '1p'
  unset MAIL_PASS
}`,

  manager:String.raw`{
  read -rsp 'Пароль для manager: ' MAIL_PASS </dev/tty; echo
  printf '%s' "$MAIL_PASS" | jq -Rs --arg id "$DOMAIN_ID" '
    if length < 12 then error("Нужно от 12 символов") else
    {name:"manager", domainId:$id, credentials:{"0":{"@type":"Password",secret:.}}} end
  ' | stalwart-cli create Account/User --stdin | sed -n '1p'
  unset MAIL_PASS
}`,

  sales:String.raw`{
  read -rsp 'Пароль для sales: ' MAIL_PASS </dev/tty; echo
  printf '%s' "$MAIL_PASS" | jq -Rs --arg id "$DOMAIN_ID" '
    if length < 12 then error("Нужно от 12 символов") else
    {name:"sales", domainId:$id, credentials:{"0":{"@type":"Password",secret:.}}} end
  ' | stalwart-cli create Account/User --stdin | sed -n '1p'
  unset MAIL_PASS
}`
}

