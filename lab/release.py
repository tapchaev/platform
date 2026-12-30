"""Build the files that https://cyberobarg.ru/install downloads and record their checksums.

    node build.mjs && python3 lab/release.py && node build.mjs

The first build prepares web/, the second one renders web/install from lab/install.sh and
lab/release.json. Nothing is uploaded: deploy/site.yml sends output/release/<version> to the server.
"""
import argparse
import json
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
BASE = runpy.run_path(str(HERE / 'package-local.py'))
MAC = runpy.run_path(str(HERE / 'mac/build.py'))
NAMES = {'mac': 'DAYMAYR-Lab-mac-arm64.zip', 'linux': 'DAYMAYR-Lab-linux-x64.tar.gz'}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--cache', type=Path, default=Path.home() / '.cache/daymayr-build')
    parser.add_argument('--replace', action='store_true', help='Rebuild a version that has not been published yet')
    opts = parser.parse_args()
    version = MAC['VERSION']
    out = ROOT / 'output/release' / version
    # A published version never changes: a learner's copy must match its checksum.
    if out.exists() and not opts.replace:
        sys.exit(f'{out} already exists. Raise the version in lab/pilot/version.json, or pass --replace before publication.')
    opts.cache.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='daymayr-release-') as temp:
        temp = Path(temp).resolve()
        for name in ('mac', 'dmg', 'linux'):
            (temp / name).mkdir()

        def mac():
            MAC['build'](temp / 'mac', opts.cache.resolve(), temp / 'dmg', '-')
            subprocess.run(['ditto', '-c', '-k', '--keepParent', '--norsrc', '--noextattr',
                            temp / 'mac/image' / (MAC['APP'] + '.app'), temp / NAMES['mac']], check=True)

        def linux():
            BASE['build']('Linux-x64', opts.cache.resolve(), temp / 'linux')
            (temp / 'linux/DAYMAYR-Linux-x64.tar.gz').rename(temp / NAMES['linux'])

        with ThreadPoolExecutor() as pool:
            for job in [pool.submit(mac), pool.submit(linux)]:
                job.result()
        files = {}
        for kind, name in NAMES.items():
            (out / name).write_bytes((temp / name).read_bytes())
            files[kind] = dict(name=name, sha256=BASE['sha'](out / name), bytes=(out / name).stat().st_size)
    (HERE / 'release.json').write_text(json.dumps(dict(version=version, notes=MAC['RELEASE']['notes'], files=files),
                                                  indent=2, ensure_ascii=False) + '\n')
    print(json.dumps(files, indent=2))


if __name__ == '__main__':
    main()
