#!/usr/bin/env python3
"""Pack the lesson files into web/files. The same sources always give the same bytes."""
import sys
import zipfile
from pathlib import Path

here = Path(__file__).resolve().parent
out = Path(sys.argv[1]) if len(sys.argv) > 1 else here.parent.parent / 'web/files'
out.mkdir(parents=True, exist_ok=True)


def pack(folder, name, extra=()):
    with zipfile.ZipFile(out / name, 'w', zipfile.ZIP_STORED) as z:
        files = [(p.relative_to(here / folder).as_posix(), p) for p in (here / folder).rglob('*') if p.is_file()]
        for target, path in sorted(files + list(extra)):
            info = zipfile.ZipInfo(target, (2025, 11, 13, 12, 0, 0))
            info.external_attr = 0o644 << 16
            info.create_system = 3
            info.compress_type = zipfile.ZIP_STORED
            z.writestr(info, path.read_bytes())


pack('site', 'artfactor-site.zip', [('artfactor_request.txt', here / 'zayavka.txt')])
pack('shop', 'tehnosfera.zip')
for source, name in (('zayavka.txt', 'artfactor_request.txt'), ('technosfera_db.sql', 'technosfera_db'),
                     ('image_processor.py', 'image_processor.py')):
    (out / name).write_bytes((here / source).read_bytes())
