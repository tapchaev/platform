"""Create a static rehearsal archive in a fresh temporary directory only."""
import argparse
import base64
import json
import os
from pathlib import Path
import stat
import subprocess
import tempfile
import zipfile


HERE = Path(__file__).resolve().parent
NAMES = ('web/index.html', 'web/index.html.br', 'web/index.html.gz')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', required=True, help='local course preview port')
    args = parser.parse_args()
    port = args.port
    if not (port.isascii() and port.isdigit() and 4 <= len(port) <= 5
            and 1024 <= int(port) <= 65535 and int(port) not in (58618, 58715)):
        parser.error('expected the port of the local course, outside the two Lab services')
    temp = Path(tempfile.gettempdir()).resolve()
    if HERE.parents[1] in (temp, *temp.parents):
        parser.error('use a temporary directory outside the repository')
    result = subprocess.run(
        ['node', str(HERE / 'catalog.mjs'), str(int(port))],
        env={'PATH': os.environ['PATH']}, check=True, stdout=subprocess.PIPE,
    )
    copies = json.loads(result.stdout)
    if len(copies) != len(NAMES):
        raise ValueError('incomplete page')
    root = Path(tempfile.mkdtemp(prefix='cyberobarg-practice-preview-', dir=temp))
    path = root / 'practice-preview.zip'
    try:
        with zipfile.ZipFile(path, 'x') as archive:
            for name, encoded in zip(NAMES, copies):
                info = zipfile.ZipInfo(name)
                info.create_system = 3
                info.external_attr = (stat.S_IFREG | 0o644) << 16
                archive.writestr(info, base64.b64decode(encoded, validate=True))
    except BaseException:
        path.unlink(missing_ok=True)
        root.rmdir()
        raise
    print(path)


if __name__ == '__main__':
    main()
