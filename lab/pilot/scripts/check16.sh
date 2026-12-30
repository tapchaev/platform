f=/etc/nginx/sites-enabled/client.conf
# Активен нужный client.conf
( [[ -f $f && $f -ef /etc/nginx/sites-available/client.conf && ! -e /etc/nginx/sites-enabled/default ]] ) >/dev/null 2>&1 && echo config
# Сайт слушает порт 80 и использует каталог клиента
( has '^[[:space:]]*listen[[:space:]]+((\*|0\.0\.0\.0):)?80[[:space:];]' "$f" && has '^[[:space:]]*root[[:space:]]+/var/www/client/html/?[[:space:]]*;' "$f" ) >/dev/null 2>&1 && echo port
# Nginx запущен с корректной конфигурацией
( active nginx && asroot nginx -t ) >/dev/null 2>&1 && echo nginx
# Check what a fresh browser can decode. A header overrides a conflicting meta tag.
web -i --max-filesize 1048576 http://127.0.0.1/ | python3 -c '
import codecs, sys
from email.parser import BytesParser
from html.parser import HTMLParser
class Page(HTMLParser):
    encoding = None
    def handle_starttag(self, name, attrs):
        if name != "meta" or self.encoding:
            return
        meta = dict(attrs)
        self.encoding = meta.get("charset")
        if (meta.get("http-equiv") or "").lower() == "content-type":
            self.encoding = BytesParser().parsebytes(b"Content-Type: " + (meta.get("content") or "").encode()).get_content_charset()
headers, _, body = sys.stdin.buffer.read().partition(b"\r\n\r\n")
charset = BytesParser().parsebytes(headers.partition(b"\r\n")[2]).get_content_charset()
meta = Page()
meta.feed(body[:1024].decode("ascii", "ignore"))
encoding = "utf-8" if body.startswith(codecs.BOM_UTF8) else charset or meta.encoding
if not encoding or codecs.lookup(encoding).name != "utf-8":
    sys.exit(1)
sys.exit(0 if "Сайт клиента работает!" in body.decode("utf-8") else 1)
' && echo page
exit 0
