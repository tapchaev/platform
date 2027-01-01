"""Recheck local DAYMAYR Practice builds in place, without launching their code.

Use only build outputs from this checkout. Adjacent checksum files are not a
publisher signature. Checking the DMG requires macOS and a read-only mount.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import runpy
import subprocess
import sys
import tarfile
import tempfile
import zipfile


HERE = Path(__file__).resolve().parent
BUILD = runpy.run_path(str(HERE/'desktop-package.py'))
LINUX, MAC, HELPER, LICENSES = (BUILD[k] for k in ('LINUX', 'MAC', 'HELPER', 'LICENSES'))
check, sha = BUILD['check'], BUILD['BASE']['sha']
verify_linux = BUILD['verify_linux']
RES = 'Contents/Resources/'
EXECUTABLES = {'Contents/Helpers/node', 'Contents/Helpers/lab-tool', 'Contents/MacOS/Daymayr'}


def check_directory(root, required, nameset=(LINUX, MAC)):
    """Match the exact output tree before reading any name from a sidecar."""
    check(root.is_dir() and not root.is_symlink(), 'Expected a local build directory')
    paths = list(root.iterdir())
    check(all(not p.is_symlink() and p.is_file() for p in paths), 'Only regular output files are allowed')
    present = {p.name for p in paths}
    names = [name for name in nameset if name in present]
    check(required.issubset(names), 'Missing requested archive')
    expected = {'SHA256SUMS.txt', *names, *(name+'.files.json' for name in names)}
    check(present == expected, 'Check output files '+str(sorted(present ^ expected)))
    sums = ''.join(sha(root/name)+'  '+name+'\n' for name in names)
    check((root/'SHA256SUMS.txt').read_bytes() == sums.encode(), 'Archive checksum mismatch')


def sources(port):
    """Produce canonical practice bytes from trusted source, without app binaries."""
    with tempfile.TemporaryDirectory(prefix='daymayr-source-') as tmp:
        files = BUILD['STAGE'](Path(tmp), port)
    check(len(files) == 114 and {k for k in files if k.startswith('web/')} ==
          {'web/index.html'+suffix for suffix in ('', '.br', '.gz')}, 'Review source inventory')
    for name in ('course.mjs', 'desktop.mjs', 'account-link.mjs'):
        files['lab/pilot/'+name] = sha(HERE/'launcher'/name)
    release = BUILD['RELEASE']
    config = dict(edition='practice-only', version=release['version'], build=release['build'],
                  site=port, web=58618, agent=58715)
    files['lab/pilot/version.json'] = hashlib.sha256((json.dumps(config, sort_keys=True)+'\n').encode()).hexdigest()
    return files


def windows_helper_digest():
    """Rebuild only the helper, with local Go and cached dependencies. Never run the EXE."""
    env = dict(os.environ, GOOS='windows', GOARCH='amd64', GOAMD64='v1', CGO_ENABLED='0',
               GOENV='off', GOFLAGS='', GOWORK='off', GOTOOLCHAIN='local',
               GOPROXY='off', GONOPROXY='none', GOSUMDB='off', GOVCS='*:off')
    with tempfile.TemporaryDirectory(prefix='daymayr-helper-') as tmp:
        helper = Path(tmp)/'lab-tool.exe'
        subprocess.run(['go', 'build', '-mod=readonly', '-trimpath', '-buildvcs=false',
                        '-ldflags=-s -w', '-o', str(helper), '.'],
                       cwd=BUILD['BASE']['DISK'], env=env, check=True)
        return sha(helper)


def manifest(root, archive, files, port=4173):
    check(archive in BUILD['archive_names'](None)+BUILD['archive_names']('tester'), 'Unknown practice archive')
    raw = (root/(archive+'.files.json')).read_bytes()
    actual = json.loads(raw)
    check(isinstance(actual, dict) and raw == (json.dumps(actual, indent=2, sort_keys=True)+'\n').encode(),
          'Expected a canonical manifest without duplicate names')
    extra = LICENSES | {'runtime/LICENSE'}
    if archive in (BUILD['WINDOWS'], BUILD['TESTER_WINDOWS']):
        site = 'tester' if archive == BUILD['TESTER_WINDOWS'] else port
        fixed = {**files, **{name: hashlib.sha256(data).hexdigest()
                           for name, data in BUILD['win_text'](site).items()}}
        fixed['runtime/node.exe'] = BUILD['WIN_NODE_SHA256']
        fixed[HELPER+'.exe'] = windows_helper_digest()
        extra = BUILD['WIN_EXTRA'] - BUILD['WIN_BIN']
        count = 128
    elif archive in (LINUX, BUILD['TESTER_LINUX']):
        fixed = {**files, 'start.sh': sha(HERE/'launcher/start.sh')}
        extra |= {'runtime/node', HELPER, 'README.txt'}
        if archive == BUILD['TESTER_LINUX']:
            extra.remove('README.txt')
            fixed['README.txt'] = hashlib.sha256(BUILD['instructions']('tester').encode()).hexdigest()
        count = 127
    else:
        fixed = {RES+name: digest for name, digest in files.items()}
        fixed[RES+HELPER] = 'link ../../../../Helpers/lab-tool'
        extra = {RES+k for k in extra} | EXECUTABLES | {
            'Contents/Info.plist', 'Contents/_CodeSignature/CodeResources', RES+'Lab.icns'}
        count = 130
    for name in sorted(extra):
        digest = actual.get(name)
        check(isinstance(digest, str) and re.fullmatch('[0-9a-f]{64}', digest), 'Expected SHA-256 for '+name)
        fixed[name] = digest
    BUILD['match'](actual, fixed)
    check(len(fixed) == count, 'Review archive inventory')
    return fixed


def check_mac_modes(app):
    executed = {p.relative_to(app).as_posix() for p in app.rglob('*')
                if not p.is_symlink() and p.is_file() and p.stat().st_mode & 0o111}
    check(executed == EXECUTABLES, 'Check Mac executables '+str(sorted(executed ^ EXECUTABLES)))


def check_app_info(raw, site):
    info = plistlib.loads(raw)
    title = BUILD['app_name'](site)
    check(isinstance(info, dict) and info.get('CFBundleName') == info.get('CFBundleDisplayName') == title
          and info.get('CFBundleIdentifier') == BUILD['app_id'](site), 'Wrong practice edition')


def verify_mac(dmg, files, site=None):
    check(sys.platform == 'darwin', 'Use macOS to validate the DMG')
    call = BUILD['call']
    call('hdiutil', 'verify', '-quiet', dmg)
    with tempfile.TemporaryDirectory(prefix='daymayr-review-') as tmp:
        mount = Path(tmp).resolve()
        call('hdiutil', 'attach', '-quiet', '-readonly', '-nobrowse', '-noautoopen', '-mountpoint', mount, dmg)
        try:
            app = mount/(BUILD['app_name'](site)+'.app')
            allowed = {app.name, '.fseventsd', '.Trashes', '.HFS+ Private Directory Data\r',
                       '.Spotlight-V100', '.metadata_never_index'}
            check(app.is_dir() and not app.is_symlink() and all(p.name in allowed for p in mount.iterdir()),
                  'Unexpected disk contents')
            BUILD['verify_mac'](app, files)
            check_app_info((app/'Contents/Info.plist').read_bytes(), site)
            check_mac_modes(app)
        finally:
            call('hdiutil', 'detach', '-quiet', mount)


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('directory', type=Path)
    parser.add_argument('--target', choices=('linux', 'mac', 'windows', 'all'), default='all')
    BUILD['site_args'](parser, BUILD['port'])
    opts = parser.parse_args()
    root = opts.directory.absolute()
    linux, mac, windows = BUILD['archive_names'](opts.site_port)
    selected = {'linux': [linux], 'mac': [mac], 'windows': [windows], 'all': [linux, mac, windows]}[opts.target]
    check_directory(root, set(selected), (linux, mac, windows))
    expected = sources(opts.site_port)
    for name in selected:
        files = manifest(root, name, expected, opts.site_port)
        if name == linux:
            verify_linux(root/name, files, opts.site_port)
        elif name == windows:
            BUILD['verify_windows'](root/name, files, opts.site_port)
        else:
            verify_mac(root/name, files, opts.site_port)
        print(name, '·', len(files), 'entries · 3 executables · OK', flush=True)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, plistlib.InvalidFileException, tarfile.TarError, zipfile.BadZipFile, subprocess.CalledProcessError) as error:
        sys.exit('Practice verification failed: '+str(error))
