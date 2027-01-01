"""Build the separate, offline-built practice app. Local artifacts only."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import plistlib
import re
import runpy
import shutil
import stat
import subprocess
import tarfile
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
BASE = runpy.run_path(str(HERE.parent/'package-local.py'))
STAGER = runpy.run_path(str(HERE/'desktop/stage.py'))
STAGE, site_args = STAGER['stage'], STAGER['site_args']
APP = 'DAYMAYR Practice'
MAC = 'DAYMAYR-Practice-Mac-arm64.dmg'
LINUX = 'DAYMAYR-Practice-Linux-x64.tar.gz'
TESTER_LINUX = 'DAYMAYR-Practice-Testers-Linux-x64.tar.gz'
TESTER_MAC = 'DAYMAYR-Practice-Testers-Mac-arm64.dmg'
WINDOWS = 'DAYMAYR-Practice-Windows-x64.zip'
TESTER_WINDOWS = 'DAYMAYR-Practice-Testers-Windows-x64.zip'
RELEASE = json.loads((HERE.parent/'pilot/version.json').read_bytes())
HELPER = 'lab/pilot/bin/lab-tool'
LICENSES = {'licenses/'+name+'.txt' for name in ('go', 'iso9660@v0.4.0', 'go-qcow2reader@v0.8.0', 'crypto@v0.62.0')}
MIN_OS = '13.5'
WIN_BIN = {'runtime/node.exe', HELPER+'.exe'}
WIN_EXTRA = LICENSES | WIN_BIN | {'runtime/LICENSE', 'licenses/sys@v0.51.0.txt'}
# Digests of the binaries inside the pinned Node.js archives in lab/package-local.py.
LINUX_NODE_SHA256 = '33a44002e9325102d5c6b62ded489d780fa5de598991538bc3c83187718ce48f'
WIN_NODE_SHA256 = '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e'


def check(ok, message):
    if not ok:
        raise ValueError(message)


def port(value):
    check(value.isascii() and value.isdecimal() and 4 <= len(value) <= 5, 'Invalid site port')
    number = int(value)
    check(1024 <= number <= 65535 and number not in (58618, 58715), 'Reserved site port')
    return number


def archive_names(site):
    return (TESTER_LINUX, TESTER_MAC, TESTER_WINDOWS) if site == 'tester' else (LINUX, MAC, WINDOWS)


def linux_root(site):
    return 'DAYMAYR-Testers' if site == 'tester' else 'DAYMAYR'


def app_name(site):
    return 'DAYMAYR Practice Testers' if site == 'tester' else APP


def app_id(site):
    return 'app.daymayr.practice.testers' if site == 'tester' else 'app.daymayr.practice.local'


def inventory(root):
    files = {}
    for path in sorted(root.rglob('*')):
        name = path.relative_to(root).as_posix()
        if path.is_symlink():
            files[name] = 'link '+os.readlink(path)
        elif not path.is_dir():
            check(path.is_file() and path.stat().st_size, 'Unexpected file '+name)
            files[name] = BASE['sha'](path)
    return files


def match(actual, expected):
    different = set(actual) ^ set(expected)
    different.update(key for key in actual.keys() & expected.keys() if actual[key] != expected[key])
    check(not different, 'Check package contents '+str(sorted(different)))


def stage(root, cache, target, site_port):
    goos, arch, archive, _, checksum = BASE['TARGETS'][target]
    source = cache / ('node-'+BASE['VERSION']+'-'+archive)
    check(source.is_file() and not source.is_symlink() and BASE['sha'](source) == checksum,
          'Expected a verified local runtime for '+target)
    files = STAGE(root, site_port)
    check(len(files) == 114 and {n for n in files if n.startswith('web/')} ==
          {'web/index.html'+suffix for suffix in ('', '.br', '.gz')}, 'Review the desktop file list')
    for name in ['desktop.mjs', 'course.mjs', 'account-link.mjs']:
        origin = HERE/'launcher'/name
        relative = 'lab/pilot/'+name
        shutil.copyfile(origin, root/relative)
        files[relative] = BASE['sha'](origin)
    config = dict(edition='practice-only', version=RELEASE['version'], build=RELEASE['build'],
                  site=site_port, web=58618, agent=58715)
    version = 'lab/pilot/version.json'
    (root/version).write_bytes((json.dumps(config, sort_keys=True)+'\n').encode())
    files[version] = BASE['sha'](root/version)
    match(inventory(root), files)
    BASE['runtime'](cache, root/'runtime', archive, checksum, download=False)
    BASE['tool'](root, goos, arch)
    additions = WIN_EXTRA if goos == 'windows' else LICENSES | {'runtime/LICENSE', 'runtime/node', HELPER}
    for path in additions:
        files[path] = BASE['sha'](root/path)
    # Windows has no POSIX execute bit. verify_windows checks both x64 PE files on every host.
    if os.name != 'nt' or goos != 'windows':
        for path in (WIN_BIN if goos == 'windows' else ('runtime/node', HELPER)):
            check((root/path).stat().st_mode & stat.S_IXUSR, 'Not executable '+path)
    match(inventory(root), files)
    return files


def verify_linux(archive, expected, site=None):
    actual = {}
    prefix = linux_root(site)+'/'
    with tarfile.open(archive, 'r:gz') as package:
        for member in package:
            check(member.name.startswith(prefix) and member.isfile(), 'Unexpected archive entry')
            name = member.name[len(prefix):]
            check(name in expected and name not in actual, 'Check Linux file '+name)
            mode = 0o755 if name in ('runtime/node', HELPER, 'start.sh') else 0o644
            check(member.mode == mode, 'Check Linux permissions '+name)
            with package.extractfile(member) as file:
                actual[name] = hashlib.sha256(file.read()).hexdigest()
    match(actual, expected)


def smoke(node, root):
    """Only import web.mjs on an ephemeral port. No host checks or VM modules."""
    for name in ('course.mjs', 'desktop.mjs', 'account-link.mjs'):
        check((root/'lab/pilot'/name).read_bytes() == (HERE/'launcher'/name).read_bytes(),
              'Unexpected launcher')
    # On Windows select() cannot wait for pipes. Stop the child before joining the reader on timeout.
    with tempfile.TemporaryDirectory(prefix='daymayr-empty-') as home, ThreadPoolExecutor(1) as reader:
        env = dict(PATH=os.environ['PATH'], HOME=home, TMPDIR=home)
        if os.name == 'nt':
            env.update(SystemRoot=os.environ['SystemRoot'], USERPROFILE=home, LOCALAPPDATA=home, TEMP=home, TMP=home)
        process = subprocess.Popen([str(node), str(root/'lab/pilot/course.mjs'), '--catalogue-only'],
                                   cwd=home, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE)
        try:
            prefix = 'http://127.0.0.1:'
            address = reader.submit(process.stdout.readline, 80).result(timeout=10).decode('ascii').strip()
            check(address.startswith(prefix) and address.endswith('/'), 'Invalid catalogue address')
            number = port(address[len(prefix):-1])
            def read(path, code=200, encoding='identity'):
                conn = HTTPConnection('127.0.0.1', number, timeout=4)
                try:
                    conn.request('GET', path, headers={'Accept-Encoding': encoding})
                    response = conn.getresponse()
                    check(response.status == code, 'Unexpected HTTP status for '+path)
                    if code == 200:
                        check(response.getheader('Cache-Control') == 'no-store', 'Check catalogue cache')
                        check(response.getheader('Content-Encoding', 'identity') == encoding, 'Check catalogue encoding')
                    return response.read()
                finally:
                    conn.close()
            html = read('/')
            check(html == (root/'web/index.html').read_bytes() and html.count(b'data-work="') == 47,
                  'Check the number of tasks')
            check(gzip.decompress(read('/index.html', encoding='gzip')) == html, 'Incorrect gzip page')
            check(read('/', encoding='br') == (root/'web/index.html.br').read_bytes(), 'Incorrect Brotli page')
            check(json.loads(read('/lab-status')) == dict(agent=False, protocol=None, virtualbox=False),
                  'The check must not contact the agent')
            for path in ('/api/me', '/full/', '/lab-version', '/lab-account', '/lab/pilot/server.mjs', '/lab/pilot/account-link.mjs'):
                read(path, 404)
        finally:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
            process.stdout.close()


def instructions(site, *, windows=False):
    system = 'Windows x64' if windows else 'Linux x64'
    if site == 'tester':
        title = 'Практикум DAYMAYR · версия для тестеров · '+system
        when = 'До проверки работы' if windows else 'Для отправки результатов'
        course = ('Программа курса открывается на https://cyberobarg.ru/full/#/courses\n'
                  'Профиль доступен на https://cyberobarg.ru/full/#/profile\n'
                  f'{when} выбери «Аккаунт Lab» и следуй инструкции на экране. '
                  'Без привязки проверка остаётся локальной.')
    else:
        title = 'Практикум DAYMAYR · локальная проверка для '+system
        course = ('Уроки открываются в отдельном учебном сайте http://127.0.0.1:'+str(site)+'/ '
                  'Его запускают отдельно. В архиве только практикум.')
    launch = (f'Распакуй папку {linux_root(site)} и выполни в ней ./start.sh от обычного пользователя. ')
    setup = 'Для терминала нужен подготовленный учебный стенд с VirtualBox 7.2. '
    if windows:
        launch = ('Кандидат для проверки на Windows 11 x64 с процессором Intel или AMD. '
                  'Для Windows на ARM эта версия не подходит.\n'
                  'Для серверных заданий заранее подготовь VirtualBox 7.2.x.\n'
                  'В Проводнике выбери «Извлечь все» и укажи короткий путь на локальном диске. '
                  f'Открой папку {linux_root(site)} и дважды нажми Start.cmd от обычного пользователя.\n'
                  'Сообщение «Extract the entire ZIP» означает, что Lab не нашла нужные файлы. '
                  'Извлеки весь архив и открой Start.cmd в распакованной папке.\n'
                  'Если Windows блокирует запуск, остановись и напиши ведущему в закрытый чат. '
                  'Не отключай защиту, не публикуй ссылку на архив и не пересылай личный ключ или код привязки.\n')
        setup = ''
    return (f'{title}\n\n'+launch+
              'Оставь окно открытым. Если браузер не открылся, перейди на http://127.0.0.1:58618/\n'
              f'{course}\n{setup}'
              'Подготовка машин потребует места на диске и доступа в интернет. '
              'Запускай их только на компьютере, где тебе разрешено работать.\n'
              'Перед выходом сохрани файлы и выключи учебные машины через «Управление серверами». '
              'Затем нажми Ctrl+C в окне запуска.\n')


def linux(temp, cache, out, site):
    root = temp/linux_root(site)
    files = stage(root, cache, 'Linux-x64', site)
    command = HERE/'launcher/start.sh'
    shutil.copyfile(command, root/'start.sh')
    files['start.sh'] = BASE['sha'](command)
    (root/'README.txt').write_text(instructions(site), encoding='utf8')
    files['README.txt'] = BASE['sha'](root/'README.txt')
    match(inventory(root), files)
    linux_name = archive_names(site)[0]
    archive = temp/linux_name
    with archive.open('xb') as raw, gzip.GzipFile(filename='', fileobj=raw, mode='wb', mtime=0) as zipped:
        with tarfile.open(fileobj=zipped, mode='w|', format=tarfile.USTAR_FORMAT) as tar:
            for name in sorted(files):
                meta = tarfile.TarInfo(root.name+'/'+name)
                meta.mode = 0o755 if name in ('runtime/node', HELPER, 'start.sh') else 0o644
                meta.size = (root/name).stat().st_size
                with (root/name).open('rb') as src:
                    tar.addfile(meta, src)
    verify_linux(archive, files, site)
    call('/bin/sh', '-n', root/'start.sh')
    smoke('node', root)
    shutil.copyfile(archive, out/linux_name)
    return files


def win_text(site):
    command = (HERE/'launcher/Start.cmd').read_text(encoding='ascii')
    return {'Start.cmd': command.replace('\n','\r\n').encode('ascii'),
            'README.txt': instructions(site, windows=True).replace('\n','\r\n').encode('utf-8-sig')}


def check_pe(data):
    """Check PE signature, IMAGE_FILE_MACHINE_AMD64 and PE32+ without executing the file."""
    header = int.from_bytes(data[60:64], 'little')
    check(data[:2] == b'MZ' and header >= 64 and
          data[header:header+6] == b'PE\x00\x00\x64\x86' and
          data[header+24:header+26] == b'\x0b\x02', 'Expected a Windows x64 executable')


def check_windows_paths(names):
    """Every path component must have one spelling and one role in Explorer."""
    seen = {}
    for name in names:
        parts = name.split('/')
        for i, part in enumerate(parts):
            stem = part.partition('.')[0].rstrip(' ').upper()
            check(part and not part.endswith((' ', '.')) and
                  not re.search(r'[\x00-\x1f<>:"\\|?*]', part) and
                  not re.fullmatch(r'CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|(?:COM|LPT)[1-9¹²³]', stem),
                  'Invalid Windows path '+repr(name))
            prefix = '/'.join(parts[:i+1])
            key = prefix.casefold()
            directory = i < len(parts)-1
            check(key not in seen or (directory and seen[key] == prefix),
                  'Ambiguous Windows path '+repr(name))
            seen[key] = prefix if directory else None


def verify_windows(archive, expected, site):
    # ZIP entries below must match this set byte for byte, including case.
    check_windows_paths(expected)
    actual = {}
    prefix = linux_root(site)+'/'
    with zipfile.ZipFile(archive) as package:
        check(not package.comment and len(package.infolist()) == len(expected), 'Check ZIP entries')
        check(sum(m.file_size for m in package.infolist()) <= 256 * 1024**2, 'Unexpected ZIP size')
        for item in package.infolist():
            check(item.filename.startswith(prefix) and item.orig_filename == item.filename and
                  item.create_system == 3 and item.external_attr == (stat.S_IFREG | 0o644) << 16 and
                  item.compress_type == zipfile.ZIP_DEFLATED and not (item.flag_bits & 1),
                  'Unexpected ZIP entry')
            name = item.filename[len(prefix):]
            check(name in expected and name not in actual, 'Check Windows file '+name)
            data = package.read(item)
            if name in WIN_BIN:
                check_pe(data)
            actual[name] = hashlib.sha256(data).hexdigest()
            if name == 'runtime/node.exe':
                check(actual[name] == WIN_NODE_SHA256, 'Check Windows runtime')
    match(actual, expected)


def windows(temp, cache, out, site):
    root = temp/linux_root(site)
    files = stage(root, cache, 'Windows-x64', site)
    for name, data in win_text(site).items():
        (root/name).write_bytes(data)
        files[name] = hashlib.sha256(data).hexdigest()
    match(inventory(root), files)
    check_windows_paths(files)
    archive = temp/archive_names(site)[2]
    with zipfile.ZipFile(archive, 'x') as package:
        for name in sorted(files):
            entry = zipfile.ZipInfo(root.name+'/'+name)
            entry.create_system = 3
            entry.external_attr = (stat.S_IFREG | 0o644) << 16
            entry.compress_type = zipfile.ZIP_DEFLATED
            with package.open(entry, 'w') as dst, (root/name).open('rb') as src:
                shutil.copyfileobj(src, dst)
    verify_windows(archive, files, site)
    smoke('node', root)
    shutil.copyfile(archive, out/archive.name)
    return files


def call(*args):
    subprocess.run(args, check=True)


def verify_mac(app, expected):
    contents = app/'Contents'
    call('codesign', '--verify', '--deep', '--strict', app)
    call('plutil', '-lint', contents/'Info.plist')
    check((contents/'Resources'/HELPER).resolve() == (contents/'Helpers/lab-tool').resolve(),
          'Unexpected helper link')
    for path in ('Helpers/node', 'Helpers/lab-tool', 'MacOS/Daymayr'):
        check((contents/path).stat().st_mode & stat.S_IXUSR, 'Not executable '+path)
    match(inventory(app), expected)


def app_plist(site):
    title = app_name(site)
    info = dict(CFBundleName=title, CFBundleDisplayName=title, CFBundleExecutable='Daymayr',
                CFBundleIdentifier=app_id(site), CFBundleShortVersionString=RELEASE['version'],
                CFBundleVersion=str(RELEASE['build']), CFBundleInfoDictionaryVersion='6.0',
                CFBundleIconFile='Lab.icns', CFBundlePackageType='APPL', CFBundleDevelopmentRegion='ru',
                LSMultipleInstancesProhibited=True, LSMinimumSystemVersion=MIN_OS,
                NSHighResolutionCapable=True, NSPrincipalClass='NSApplication')
    return plistlib.dumps(info)


def mac(temp, cache, out, site):
    folder = temp/'image'
    mac_name = archive_names(site)[1]
    title = app_name(site)
    app = folder/(title+'.app')
    contents = app/'Contents'
    resources = contents/'Resources'
    helpers = contents/'Helpers'
    binary = contents/'MacOS/Daymayr'
    binary.parent.mkdir(parents=True)
    helpers.mkdir()
    files = stage(resources, cache, 'Mac-Apple-Silicon', site)
    (resources/'runtime/node').rename(helpers/'node')
    helper = resources/HELPER
    helper.rename(helpers/'lab-tool')
    helper.symlink_to(os.path.relpath(helpers/'lab-tool', helper.parent))
    files[HELPER] = 'link '+os.readlink(helper)
    node_hash = files.pop('runtime/node')
    (contents/'Info.plist').write_bytes(app_plist(site))
    call('xcrun', 'swiftc', '-swift-version', '6', '-target', 'arm64-apple-macos'+MIN_OS,
         '-O', '-parse-as-library', '-warnings-as-errors', HERE/'launcher/Practice.swift', '-o', binary)
    for executable in (binary, helpers/'lab-tool', helpers/'node'):
        details = subprocess.check_output(['xcrun', 'vtool', '-show-build', executable], text=True)
        version = details.split('minos', 1)[1].split()[0]
        check(tuple(map(int, version.split('.'))) <= tuple(map(int, MIN_OS.split('.'))),
              executable.name+' requires '+version)
    iconset = temp/'Lab.iconset'
    iconset.mkdir()
    call('xcrun', 'swift', HERE.parent/'mac/icon.swift', iconset)
    call('iconutil', '-c', 'icns', iconset, '-o', resources/'Lab.icns')
    files['Lab.icns'] = BASE['sha'](resources/'Lab.icns')
    call('codesign', '--verify', '--strict', helpers/'node')
    for path in (helpers/'lab-tool', app):
        call('codesign', '--force', '--sign', '-', '--options', 'runtime', path)
    expected = {'Contents/Resources/'+name: digest for name, digest in files.items()}
    expected['Contents/Helpers/node'] = node_hash
    for name in ('Helpers/lab-tool', 'MacOS/Daymayr', 'Info.plist', '_CodeSignature/CodeResources'):
        expected['Contents/'+name] = BASE['sha'](contents/name)
    verify_mac(app, expected)
    dmg = temp/mac_name
    call('hdiutil', 'create', '-quiet', '-srcfolder', folder, '-volname', title, '-format', 'UDZO',
         '-fs', 'HFS+', '-nospotlight', dmg)
    call('hdiutil', 'verify', '-quiet', dmg)
    mount = temp/'readonly'
    mount.mkdir()
    call('hdiutil', 'attach', '-quiet', '-readonly', '-nobrowse', '-noautoopen', '-mountpoint', mount, dmg)
    try:
        verify_mac(mount/app.name, expected)
        mounted = mount/app.name/'Contents'
        smoke(mounted/'Helpers/node', mounted/'Resources')
        check(all(p.name in (app.name, '.fseventsd', '.Trashes', '.HFS+ Private Directory Data\r',
                             '.Spotlight-V100', '.metadata_never_index') for p in mount.iterdir()),
              'Unexpected disk contents')
    finally:
        call('hdiutil', 'detach', '-quiet', mount)
    shutil.copyfile(dmg, out/mac_name)
    return expected


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('--cache', type=Path, default=Path.home()/'.cache/daymayr-build')
    site_args(parser, port)
    parser.add_argument('--target', choices=('linux','mac','windows','all'), default='all')
    parser.add_argument('--out', type=Path, required=True, help='new output folder')
    opts = parser.parse_args()
    # Match the offline verifier even on machines tuned for their local CPU.
    os.environ.update(GOTOOLCHAIN='local', GOWORK='off', GOPROXY='off', GONOPROXY='none',
                      GOVCS='*:off', GOENV='off', GOFLAGS='', GOAMD64='v1')
    out = opts.out.expanduser().absolute()
    out.mkdir(parents=True, exist_ok=False)
    sums = []
    for name, builder in zip(archive_names(opts.site_port), (linux, mac, windows), strict=True):
        key = builder.__name__
        if opts.target in (key, 'all'):
            with tempfile.TemporaryDirectory(prefix='daymayr-practice-') as tmp:
                files = builder(Path(tmp).resolve(), opts.cache.resolve(), out, opts.site_port)
                (out/(name+'.files.json')).write_bytes((json.dumps(files, indent=2, sort_keys=True)+'\n').encode())
                sums.append(BASE['sha'](out/name)+'  '+name+'\n')
                print(name, len(files), 'verified', flush=True)
    (out/'SHA256SUMS.txt').write_bytes(''.join(sums).encode())


if __name__ == '__main__':
    main()
