"""Offline release checks. Run after python3 lab/package-local.py."""
from pathlib import Path, PurePosixPath
import hashlib
import json
import runpy
import struct
import tarfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output' / 'local-lab'
build = runpy.run_path(str(ROOT / 'lab/package-local.py'))
sums = {line.split()[1]: line.split()[0] for line in (OUT / 'SHA256SUMS.txt').read_text().splitlines()}
assert len(sums) == len(build['TARGETS'])

def native(blob, system):
    if system == 'linux':
        assert blob[:6] == b'\x7fELF\x02\x01' and struct.unpack_from('<H', blob, 18)[0] == 62
    elif system == 'windows':
        assert blob[:2] == b'MZ'
        pos = struct.unpack_from('<I', blob, 60)[0]
        assert blob[pos:pos+6] == b'PE\0\0\x64\x86'
    else:
        assert system == 'darwin'
        assert blob[:8] == b'\xcf\xfa\xed\xfe\x0c\0\0\x01'

def check(name, spec):
    system, arch, _, entry, _ = spec
    gz = system == 'linux'
    path = OUT / ('DAYMAYR-' + name + ('.tar.gz' if gz else '.zip'))
    assert sums[path.name] == build['sha'](path)
    base = 'DAYMAYR/'
    win = system == 'windows'
    node = 'runtime/node' + ('.exe' if win else '')
    helper = 'lab/pilot/bin/lab-tool' + ('.exe' if win else '')
    expected = {p.relative_to(ROOT).as_posix() for p in build['files']()}
    expected.add(entry)
    assert sum(1 for f in expected if f.startswith('web/assets/lesson-') and f.endswith('.json')) == 49
    found = set()
    with (tarfile.open(path, 'r:gz') if gz else zipfile.ZipFile(path)) as pkg:
        for record in (pkg if gz else pkg.infolist()):
            if (record.isdir() if gz else record.is_dir()):
                continue
            if gz:
                assert record.isfile()
                member, mode = record.name, record.mode
            else:
                member, mode = record.filename, record.external_attr >> 16
                assert mode & 0o170000 != 0o120000
            assert member.startswith(base) and '..' not in PurePosixPath(member).parts
            item = member[len(base):]
            assert item not in found, item
            found.add(item)
            assert item in expected or item in (node, helper, 'runtime/LICENSE', 'README.txt') or (
                item.startswith('licenses/') and item.endswith('.txt')), item
            blob = pkg.extractfile(record).read() if gz else pkg.read(record)
            if item in expected:
                assert blob == (ROOT / item).read_bytes(), item
            if item in (node, helper):
                native(blob, system)
            if item in (node, helper, entry) and not win:
                assert mode & 0o100, item
            if item == 'README.txt':
                assert entry.encode() in blob and b'VirtualBox 7.2' in blob and b'\\n' not in blob
        assert expected.union({node, helper, 'runtime/LICENSE', 'README.txt', 'licenses/go.txt'}).issubset(found)
        assert not any(f.endswith(('.pem','.key','.pub','.vdi','.iso','.log')) or 'record.json' in f for f in found)
    return dict(target=name, arch=arch, bytes=path.stat().st_size, files=len(found), sha256=sums[path.name],
                launcher=entry, lessons=49, helper=True, runtime=True, sourceMatches=True)

if __name__ == '__main__':
    print(json.dumps([check(k, v) for k, v in build['TARGETS'].items()], ensure_ascii=False, indent=2))

