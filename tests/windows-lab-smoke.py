"""python -I -B -S tests/windows-lab-smoke.py <tester.zip> <sha256 from the verified build job>"""
from concurrent.futures import ThreadPoolExecutor
import hashlib
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import zipfile


def check(ok, message):
    if not ok:
        raise ValueError(message)


def extract(archive, digest, folder):
        # The offline verifier checked the binaries and manifest. Run exactly those bytes.
    with archive.open('rb') as source:
        check(hashlib.sha256(source.read()).hexdigest() == digest.lower(), 'Unexpected ZIP digest')
        with zipfile.ZipFile(source) as package:
            items = package.infolist()
            check(len(items) == 128 and sum(i.file_size for i in items) <= 256 * 1024**2, 'Unexpected ZIP size')
            for item in items:
                parts = item.orig_filename.split('/')
                check(parts[0] == 'DAYMAYR-Testers' and len(parts) > 1 and item.external_attr == 0o100644 << 16
                      and all(re.fullmatch(r'[a-zA-Z0-9_@.-]+', p) and not p.endswith('.')
                              and not re.fullmatch(r'CON|PRN|AUX|NUL|COM\d|LPT\d', p.split('.')[0], re.I)
                              for p in parts), 'Unexpected Windows ZIP entry')
                target = folder.joinpath(*parts)
                target.parent.mkdir(parents=True, exist_ok=True)
                with target.open('xb') as output:
                    output.write(package.read(item))
    return folder/'DAYMAYR-Testers'


def get(port, path):
    connection = HTTPConnection('127.0.0.1', port, timeout=10)
    try:
        connection.request('GET', path)
        response = connection.getresponse()
        check(response.status == 200, 'Unexpected status on '+path)
        return response.read()
    finally:
        connection.close()


def smoke(root, home):
    pilot = root/'lab/pilot'
    config = json.loads((pilot/'version.json').read_bytes())
    version, build = config.pop('version'), config.pop('build')
    check(re.fullmatch(r'\d+\.\d+\.\d+', version) and build.isdecimal(), 'Invalid Lab version')
    check(config == dict(edition='practice-only', site='tester', web=58618, agent=58715), 'Wrong Lab edition')
    # Only local, disposable paths. No Node options, account credentials or proxy settings.
    system = Path(os.environ['SystemRoot'])
    env = dict(SystemRoot=str(system), USERPROFILE=str(home), LOCALAPPDATA=str(home), TEMP=str(home), TMP=str(home))
    # With this environment platform.mjs can select only the standard Windows location.
    check(not os.environ.get('VBOX_MSI_INSTALL_PATH') and not os.environ.get('VBOX_INSTALL_PATH')
          and not Path('C:/Program Files/Oracle/VirtualBox/VBoxManage.exe').exists(), 'Use a clean runner without VirtualBox')
    node = root/'runtime/node.exe'
    run = dict(cwd=root, env=env, timeout=10, stdin=subprocess.DEVNULL)
    runtime = subprocess.check_output([node, '--version'], **run).strip()
    check(runtime == b'v24.24.0', 'Unexpected Node version')
    check(subprocess.check_output([pilot/'bin/lab-tool.exe', 'host', 'windows-x64'], **run).strip() == b'amd64',
          'Native Windows x64 required')
    # A complete Start.cmd opens Explorer. Exercise its incomplete ZIP guard separately.
    (home/'Start.cmd').write_bytes((root/'Start.cmd').read_bytes())
    guard = subprocess.run([system/'System32/cmd.exe', '/d', '/c', 'Start.cmd'], cwd=home, env=env,
                           input=b'\r\n', stdout=subprocess.PIPE, timeout=10)
    check(guard.returncode == 1 and b'Extract the entire ZIP' in guard.stdout, 'Missing Start.cmd warning')
    # The packaged desktop pipe reports readiness only after binding both loopback ports.
    with ThreadPoolExecutor(1) as pool, subprocess.Popen(
            [node, pilot/'course.mjs', '--desktop'], cwd=root, env=env,
            stdin=subprocess.PIPE, stdout=subprocess.PIPE) as app:
        try:
            ready = pool.submit(app.stdout.readline).result(timeout=15)
            check(ready.strip() == b'{"status":"ready"}', 'Lab did not start')
            page = get(58618, '/')
            check(page == (root/'web/index.html').read_bytes() and page.count(b'data-work="') == 47,
                  'Unexpected catalogue')
            protocol = 'daymayr-practice-47-v1-58618-58715-tester'
            check(json.loads(get(58715, '/health')) == dict(app=protocol), 'Wrong agent')
            check(json.loads(get(58618, '/lab-status')) ==
                  dict(agent=True, protocol=protocol, virtualbox=False, diagnosis='virtualbox'), 'Wrong diagnosis')
            # EOF also closes an idle Lab. Keep stdin open to verify the quit command itself.
            app.stdin.write(b'quit\n')
            app.stdin.flush()
            check(app.wait(timeout=10) == 0, 'Lab did not exit on quit')
        finally:
            if app.poll() is None:
                app.kill()
    print(f'Windows x64 Lab {version} build {build}, Node {runtime.decode()}, 47 works, VirtualBox absent, clean exit')


if __name__ == '__main__':
    check(sys.platform == 'win32' and len(sys.argv) == 3, __doc__)
    archive = Path(sys.argv[1]).absolute()
    check(re.fullmatch('[a-zA-Z]:', archive.drive), 'Use a local ZIP')
    with tempfile.TemporaryDirectory(prefix='Lab Ученик ') as name:
        home = Path(name).resolve(strict=True)
        smoke(extract(archive, sys.argv[2], home), home)
