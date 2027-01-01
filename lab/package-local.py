"""Build offline-launchable desktop packages from an already built web/ tree.
Use python3 lab/package-local.py --cache <folder>. Only whitelisted files
are staged. The runtime and Go helper run locally. No VM, progress or key ships.
"""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output/local-lab'
DISK = ROOT / 'lab/pilot/disk'
VERSION = 'v24.24.0'
TARGETS = {
    'Linux-x64': ('linux', 'amd64', 'linux-x64.tar.xz', 'start.sh',
                  'e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17'),
    'Windows-x64': ('windows', 'amd64', 'win-x64.zip', 'Start.cmd',
                    '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'),
    'Mac-Apple-Silicon': ('darwin', 'arm64', 'darwin-arm64.tar.xz', 'Открыть курс.command',
                          'b44dda7ea8b483f634fc68905757ce3f75f20a52467d748a12dfc364eb605960'),
}

def sha(path):
    with path.open('rb') as f:
        h = hashlib.sha256()
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()

def cached_runtime(cache, archive, expected, *, download=True):
    name = f'node-{VERSION}-{archive}'
    src = cache / name
    if not src.is_file() and download:
        with tempfile.TemporaryDirectory(dir=cache) as tmp:
            download = Path(tmp) / 'node'
            subprocess.run(['curl', '-fsSL', '--proto', '=https', '--proto-redir', '=https',
                            '--retry', '2', '-o', download, f'https://nodejs.org/dist/{VERSION}/{name}'], check=True)
            if sha(download) != expected:
                raise ValueError(f'Bad checksum for {name}')
            download.replace(src)
    if not src.is_file() or src.is_symlink() or sha(src) != expected:
        raise ValueError(f'Bad checksum for {name}')
    return src

def runtime(cache, folder, archive, expected, *, download=True):
    src = cached_runtime(cache, archive, expected, download=download)
    name = src.name
    folder.mkdir()
    if name.endswith('.zip'):
        node = folder / 'node.exe'
        with zipfile.ZipFile(src) as z:
            node.write_bytes(z.read(name[:-4] + '/node.exe'))
            (folder/'LICENSE').write_bytes(z.read(name[:-4] + '/LICENSE'))
    else:
        node = folder / 'node'
        with tarfile.open(src, 'r:xz') as z:
            node.write_bytes(z.extractfile(name[:-7] + '/bin/node').read())
            (folder/'LICENSE').write_bytes(z.extractfile(name[:-7] + '/LICENSE').read())
    node.chmod(0o755)

def tool(folder, goos, arch):
    dest = folder / 'lab/pilot/bin'
    dest.mkdir()
    filename = 'lab-tool.exe' if goos == 'windows' else 'lab-tool'
    env = dict(os.environ, GOOS=goos, GOARCH=arch, CGO_ENABLED='0')
    subprocess.run(['go', 'build', '-mod=readonly', '-trimpath', '-buildvcs=false',
                    '-ldflags=-s -w', '-o', str(dest / filename), '.'], cwd=DISK, env=env, check=True)
    license_dir = folder / 'licenses'
    license_dir.mkdir()
    goroot = Path(subprocess.check_output(['go','env','GOROOT'], cwd=DISK, text=True).strip())
    license_path = next(p/'LICENSE' for p in (goroot, goroot.parent) if (p/'LICENSE').is_file())
    shutil.copyfile(license_path,license_dir/'go.txt')
    mods = subprocess.check_output(['go','list','-mod=readonly','-deps','-f',
        '{{if .Module}}{{if not .Module.Main}}{{.Module.Dir}}{{end}}{{end}}', '.'],
        text=True, cwd=DISK, env=env)
    for mod in sorted(set(mods.splitlines()) - {''}):
        path = Path(mod)
        shutil.copyfile(path/'LICENSE',license_dir/(path.name+'.txt'))

def files():
    yield from (ROOT / 'web').glob('index.html*')
    yield from (ROOT / 'web/assets').glob('*')
    yield from (ROOT / 'assets/ascent').glob('*-LICENSE')
    for mask in ['*.webp', 'golos*.woff2']:
        yield from (ROOT/'assets/ascent').glob(mask)
    for name in ['assets/daymayr/story/lesson-49.webp',
                 'assets/trail/geologica-cyr.woff2','assets/trail/geologica-lat.woff2','school/ascent/icons.svg',
                 'school/path.mjs','school/lesson-titles.mjs','school/lesson-index.mjs']:
        yield ROOT/name
    pilot = ROOT / 'lab/pilot'
    for mask in ['*.mjs', 'version.json', 'styles.css', 'app.js', 'view.html', 'desk/**/*', 'scripts/*']:
        for path in pilot.glob(mask):
            if path.name not in ['debian.sh', 'image.sh', 'pty.py'] and path.is_file():
                yield path

def payload(target, folder, cache):
    goos, arch, archive, launcher, expected = TARGETS[target]
    for file in files():
        if file.is_symlink() or file.name.startswith('.') or file.suffix in ('.pem','.vdi','.key','.log','.pub'):
            raise ValueError(file)
        dest = folder/file.relative_to(ROOT)
        dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(file,dest)
    runtime(cache,folder/'runtime',archive,expected)
    tool(folder,goos,arch)

def build(target, cache, out):
    goos, _, _, launcher, _ = TARGETS[target]
    with tempfile.TemporaryDirectory(dir=out) as stage:
        folder = Path(stage)/'DAYMAYR'
        payload(target,folder,cache)
        if (ROOT/launcher).is_symlink():
            raise ValueError(launcher)
        shutil.copyfile(ROOT/launcher,folder/launcher)
        (folder/launcher).chmod(0o755)
        first = './start.sh' if goos=='linux' else launcher
        (folder/'README.txt').write_text(
            'DAYMAYR Boutique · Linux · локальная проверочная сборка\n\n'
            '1. Полностью распакуй папку DAYMAYR. Запусти '+first+' из этой папки от своего обычного пользователя.\n'
            '2. Если VirtualBox ещё нет, нажми Enter в окне запуска. Lab скачает бесплатный VirtualBox 7.2 с сайта Oracle и проверит файл. Подтверди установку в системе. Уже установленный VirtualBox останется на месте.\n'
            '3. Оставь окно запуска открытым. Если браузер не открылся, перейди на http://127.0.0.1:58618/#/\n'
            '4. В уроке 3 открой лабораторию. Первому запуску нужен интернет. Дальше используй терминал в уроке.\n'
            '5. Перед выходом сохрани файлы и выключи учебные машины через лабораторию. Затем закрой окно запуска.\n\n'
            'Для первых двух уроков установку можно отложить. В следующий раз запусти '+first+' и нажми Enter. Для автоматической установки нужен интернет и доступ администратора. '
            + {'linux':'Автоустановка доступна в Ubuntu 22.04, 24.04 и 26.04 LTS и в Debian 12 и 13. Может потребоваться подтвердить ключ Secure Boot при перезагрузке. ',
               'windows':'Если потребуется, Lab предложит установить Microsoft Visual C++ x64. После запроса Windows на перезагрузку сохрани работу, перезагрузись и снова открой Start.cmd. ',
               'darwin':'В окне macOS подтверди установку VirtualBox. '}[goos] +
            'Для курса достаточно бесплатной базовой версии без Extension Pack.\n\n'
            'ВМ работают на этом компьютере. Node.js и вспомогательная программа уже в архиве. '
            'Сборки для Windows и Linux рассчитаны на Intel/AMD x64, проверка на реальных ПК ещё нужна. '
            'Для большинства работ ВМ нужна память 2 ГиБ, для самых тяжёлых 5 ГиБ. Системе и браузеру тоже нужен запас. '
            'Запускай только нужную работу. Остановка освобождает память, но файлы остаются на диске. '
            'Для продолжения используй тот же компьютер и тот же профиль браузера.\n\n'
            'Профиль и прогресс хранятся в этом браузере, машины в домашней папке пользователя .cyborg-obarg/pilot/vbox. '
            'Для одного занятия нужны одна или две машины. Дополнительная установка почты в уроке 46 пока рассчитана на Mac с Apple Silicon.\n',
            encoding='utf-8')
        fmt='gztar' if goos=='linux' else 'zip'
        result=Path(shutil.make_archive(str(Path(stage)/('DAYMAYR-'+target)),fmt,stage,'DAYMAYR'))
        result.replace(out/result.name)
        print(target, result.name, flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--cache',type=Path,default=Path.home()/'.cache/daymayr-build')
    parser.add_argument('--out',type=Path,default=OUT)
    parser.add_argument('--only',choices=TARGETS)
    args=parser.parse_args()
    args.cache.mkdir(parents=True,exist_ok=True)
    args.out.mkdir(parents=True,exist_ok=True)
    if not (ROOT/'web/index.html').is_file():raise RuntimeError('First run node build.mjs')
    for key in ([args.only] if args.only else TARGETS):
        build(key,args.cache.resolve(),args.out.resolve())
    archives = [args.out / ('DAYMAYR-' + key + ('.tar.gz' if spec[0] == 'linux' else '.zip'))
                for key, spec in sorted(TARGETS.items())]
    (args.out/'SHA256SUMS.txt').write_text(
        ''.join(f'{sha(p)}  {p.name}\n' for p in archives if p.is_file()), encoding='utf-8')
