"""Verify four disposable packages. Only --download may fetch the pinned Node archives."""
import argparse
import json
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT/'lab/practice-only'
BUILD = runpy.run_path(str(PACK/'desktop-package.py'))
EDITIONS = {'README.txt', 'lab/pilot/version.json', 'lab/pilot/server.mjs', 'lab/pilot/agent-health.mjs',
            'web/index.html', 'web/index.html.br', 'web/index.html.gz'}


def compare(manifests):
    """Do not silently ship a different practice, helper or licence to testers."""
    for target in ('linux', 'windows'):
        left, right = manifests[target, 4173], manifests[target, 'tester']
        if left.keys() != right.keys() or {k for k in left if left[k] != right[k]} != EDITIONS:
            raise ValueError('Review differences between editions for '+target)
    for site in (4173, 'tester'):
        left, right = manifests['linux', site], manifests['windows', site]
        shared = left.keys() & right.keys()
        if len(shared) != 124 or {k for k in shared if left[k] != right[k]} != {'README.txt', 'runtime/LICENSE'}:
            raise ValueError('Review differences between platforms for '+str(site))


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('--cache', type=Path, default=Path.home()/'.cache/daymayr-build')
    parser.add_argument('--download', action='store_true', help='Fetch missing archives into --cache before packaging')
    args = parser.parse_args()
    cache = args.cache.resolve()
    if args.download:
        cache.mkdir(parents=True, exist_ok=True)
        base = BUILD['BASE']
        for key in ('Linux-x64', 'Windows-x64'):
            _, _, filename, _, checksum = base['TARGETS'][key]
            base['cached_runtime'](cache, filename, checksum)

    manifests = {}
    with tempfile.TemporaryDirectory(prefix='practice-ci-') as tmp:
        for site in (4173, 'tester'):
            linux, _, windows = BUILD['archive_names'](site)
            for target, name in [('linux', linux), ('windows', windows)]:
                out = Path(tmp)/(target+'-'+str(site))
                common = ['--target', target] + (['--tester-site'] if site == 'tester' else ['--site-port', str(site)])
                python = [sys.executable, '-I', '-B', '-S']
                subprocess.run([*python, PACK/'desktop-package.py', '--cache', cache, '--out', out, *common], check=True)
                subprocess.run([*python, PACK/'verify-desktop.py', out, *common], check=True)
                manifests[target, site] = json.loads((out/(name+'.files.json')).read_bytes())
                print((out/'SHA256SUMS.txt').read_text().strip(), flush=True)
        compare(manifests)
        print('4 archives verified · 7 edition-specific files · 124 shared paths per edition')


if __name__ == '__main__':
    main()
