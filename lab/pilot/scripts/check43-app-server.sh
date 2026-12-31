# app-server видит db-server
( ping -c 2 -W 2 10.10.10.3 ) >/dev/null 2>&1 && echo link
# На app-server установлен nano
( pkg nano ) >/dev/null 2>&1 && echo nano
# На app-server есть результат сетевого теста
( asroot grep -Fxq 'Сеть работает!' /root/network_test.txt ) >/dev/null 2>&1 && echo data
# На трёх страницах блога есть заголовки
pages=true
for f in index about contact; do
  file="/var/www/blog/$f.html"
  if [[ -L /var/www/blog || -L $file || ! -f $file ]]; then
    echo "missing:$f"
    pages=false
  elif ! grep -Eiq '<h[1-6][^>]*>[^<]+</h[1-6]>' "$file"; then
    echo "heading:$f"
    pages=false
  fi
done
if [[ $pages == true ]]; then echo pages; fi
# Сверяем содержимое в потоке. Имена из tar не используем как пути на сервере.
if asroot timeout 8 /usr/bin/python3 -I -B -S - <<'PY'
import gzip, os, stat, tarfile
from pathlib import PurePosixPath

def matches(archive, page):
    names = {'index.html', 'about.html', 'contact.html'}
    found = set()
    folder = None
    with gzip.GzipFile(fileobj=archive, mode='rb') as gz, tarfile.open(fileobj=gz, mode='r|') as tar:
        for item in tar:
            path = PurePosixPath(item.name)
            if path.is_absolute() or '..' in path.parts:
                return False
            if item.isdir() and path.name not in names:
                continue
            if not item.isfile():
                return False
            if path.name not in names:
                continue
            if path.name in found or (folder is not None and folder != path.parent):
                return False
            folder = path.parent
            found.add(path.name)
            with page(path.name) as src, tar.extractfile(item) as saved:
                for block in iter(lambda: saved.read(65536), b''):
                    if src.read(len(block)) != block:
                        return False
                if src.read(1):
                    return False
        # tar останавливается раньше контрольной суммы gzip.
        while gz.read(65536):
            pass
    return found == names

def regular(name, directory=None):
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
    if not stat.S_ISREG(os.fstat(fd).st_mode):
        os.close(fd)
        raise ValueError('regular file required')
    return os.fdopen(fd, 'rb')

if __name__ == '__main__':
    # Закрытый архив мог создать root. Разбираем его уже от имени ученика.
    with regular('/tmp/blog_backup.tar.gz') as archive:
        os.setgroups([])
        os.setgid(int(os.environ['SUDO_GID']))
        os.setuid(int(os.environ['SUDO_UID']))
        blog = os.open('/var/www/blog', os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        ok = matches(archive, lambda name: regular(name, blog))
        os.close(blog)
    raise SystemExit(0 if ok else 1)
PY
then echo archive
fi
exit 0
