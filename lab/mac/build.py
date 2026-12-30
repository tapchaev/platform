"""Build the self-contained Mac app from the same web/ and checked tools as the pilot."""
import argparse
import json
import os
from pathlib import Path
import plistlib
import runpy
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
BASE = runpy.run_path(str(HERE.parent / 'package-local.py'))
APP = 'DAYMAYR Lab'
DMG = 'DAYMAYR-Lab-Mac-Apple-Silicon.dmg'
RELEASE = json.loads((HERE.parent / 'pilot/version.json').read_text())  # Raise version and build for every release.
VERSION = RELEASE['version']
BUILD = RELEASE['build']
MIN_OS = '13.5'  # The bundled arm64 Node executable requires macOS 13.5.


def call(*args):
    subprocess.run(args, check=True)


def build(directory, cache, out, identity):
    stage = directory / 'image'
    app = stage / (APP + '.app')
    contents = app / 'Contents'
    resources = contents / 'Resources'
    helpers = contents / 'Helpers'
    binary = contents / 'MacOS' / 'Daymayr'
    binary.parent.mkdir(parents=True)
    helpers.mkdir()
    BASE['payload']('Mac-Apple-Silicon', resources, cache)
    # Keep executables in the nested code location. Only the tool needs
    # a relative symlink for the existing cross-platform platform.mjs.
    (resources/'runtime/node').rename(helpers/'node')
    helper = resources/'lab/pilot/bin/lab-tool'
    helper.rename(helpers/'lab-tool')
    helper.symlink_to(os.path.relpath(helpers/'lab-tool', helper.parent))

    info = dict(CFBundleName=APP, CFBundleDisplayName=APP, CFBundleExecutable=binary.name,
                CFBundleIdentifier='app.daymayr.lab', CFBundleShortVersionString=VERSION,
                CFBundleVersion=BUILD, CFBundleInfoDictionaryVersion='6.0', CFBundleIconFile='Lab.icns',
                CFBundleURLTypes=[dict(CFBundleURLName='app.daymayr.lab', CFBundleURLSchemes=['daymayr-lab'])],
                CFBundlePackageType='APPL', CFBundleDevelopmentRegion='ru', LSUIElement=True,
                LSMultipleInstancesProhibited=True, LSMinimumSystemVersion=MIN_OS,
                NSHighResolutionCapable=True, NSPrincipalClass='NSApplication')
    (contents/'Info.plist').write_bytes(plistlib.dumps(info))
    call('xcrun', 'swiftc', '-swift-version', '6', '-target', 'arm64-apple-macos'+MIN_OS, '-O',
         '-warnings-as-errors', HERE/'main.swift', HERE/'Panel.swift', HERE/'Update.swift', '-o', binary)
    for path in (binary, helpers/'lab-tool', helpers/'node'):
        settings = subprocess.check_output(['xcrun', 'vtool', '-show-build', path], text=True)
        minimum = settings.split('minos', 1)[1].split()[0]
        if tuple(map(int, minimum.split('.'))) > tuple(map(int, MIN_OS.split('.'))):
            raise RuntimeError(f'{path.name} requires macOS {minimum}')
    iconset = directory/'Lab.iconset'
    iconset.mkdir()
    call('xcrun', 'swift', HERE/'icon.swift', iconset)
    call('iconutil', '-c', 'icns', iconset, '-o', resources/'Lab.icns')

    sign = ['codesign', '--force', '--sign', identity, '--options', 'runtime']
    if identity != '-':
        sign.append('--timestamp')
    # The Node distribution already has its original Developer ID and JIT entitlements.
    call('codesign', '--verify', '--strict', helpers/'node')
    call(*sign, helpers/'lab-tool')
    call(*sign, app)
    call('codesign', '--verify', '--deep', '--strict', app)
    call('plutil', '-lint', contents/'Info.plist')
    assert len(list((resources/'web/assets').glob('lesson-*.json'))) == 49
    assert helper.resolve() == helpers/'lab-tool'
    assert all((resources/f.relative_to(BASE['ROOT'])).read_bytes() == f.read_bytes()
               for f in BASE['files']())
    assert not list(resources.rglob('*.command'))
    (stage/'Applications').symlink_to('/Applications')
    dmg = directory/DMG
    call('hdiutil', 'create', '-quiet', '-srcfolder', stage, '-volname', APP, '-format', 'UDZO',
         '-fs', 'HFS+', '-nospotlight', dmg)
    if identity != '-':
        call('codesign', '--sign', identity, '--timestamp', dmg)
    call('hdiutil', 'verify', '-quiet', dmg)
    dmg.replace(out/DMG)
    (out/'SHA256SUMS.txt').write_text(BASE['sha'](out/DMG) + '  ' + DMG + '\n')
    print(out/DMG, 'local build' if identity == '-' else 'signed, pending notarization')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--cache', type=Path, default=Path.home()/'.cache/daymayr-build')
    parser.add_argument('--out', type=Path, default=BASE['ROOT']/'output/daymayr-mac')
    parser.add_argument('--identity', default='-', help='Developer ID Application identity for a release build')
    opts = parser.parse_args()
    opts.cache.mkdir(exist_ok=True, parents=True)
    opts.out.mkdir(exist_ok=True, parents=True)
    # Keep unsigned intermediates outside iCloud Documents and Finder metadata.
    with tempfile.TemporaryDirectory(prefix="daymayr-app-") as temp:
        build(Path(temp).resolve(), opts.cache.resolve(), opts.out.resolve(), opts.identity)
