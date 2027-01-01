"""Run the actual archive play on local disposable paths. No inventory or keys."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import yaml


SCRIPT = Path(__file__).resolve().parents[1] / 'deploy/pilot-archive.yml'
FIRST = 'accounts-20270101T010000Z-ff0011223344.cms'
SECOND = 'accounts-20270101T010000Z-001122334455.cms'


def fixture(marker):
    # Synthetic CMS envelope with no recipients or secret material. Only
    # container parsing and exact byte transport are exercised here.
    header = bytes.fromhex('3080 06092a864886f70d010703 a080 3080 020100 3100 '
                           '3080 06092a864886f70d010701 301d 060960864801650304012a 0410')
    return header + bytes(16) + bytes.fromhex('a080 0410') + marker * 16 + bytes(10)


def exercise(root):
    source = root / 'source'
    for store in ('pilot', 'students'):
        (source / store / 'backups').mkdir(parents=True, mode=0o700)
    pilot = source / 'pilot/backups'
    students = source / 'students/backups'
    target = root / 'saved'
    target.mkdir(mode=0o700)
    original = SCRIPT.read_text()
    assert 'hosts: course' in original and '/opt/daymayr-linux' in original
    play = original.replace('/opt/daymayr-linux', str(source)).replace('hosts: course', 'hosts: localhost')
    # Only the local process, with fixture ownership instead of root.
    play = play.replace('stat.uid == 0', 'stat.uid == ' + str(os.getuid()))
    config = root / 'ansible.cfg'
    config.write_text('[defaults]\nretry_files_enabled=False\n')
    env = {'PATH': os.environ['PATH'], 'HOME': str(root), 'ANSIBLE_CONFIG': str(config),
           'ANSIBLE_NOCOLOR': '1', 'LC_ALL': 'en_US.UTF-8'}
    total = 0

    def run(label, *, ok=False, name=FIRST, store='pilot', folder=target, interrupt=None):
        nonlocal total
        document = yaml.safe_load(play)
        if interrupt:
            # Inject a race or I/O error immediately after the real fetch.
            block = next(t['block'] for t in document[0]['tasks'] if 'always' in t)
            index = next(i for i, t in enumerate(block) if 'ansible.builtin.fetch' in t)
            block.insert(index + 1, interrupt)
        file = root / 'fixture.yml'
        file.write_text(json.dumps(document) if interrupt else play)
        args = {'archive_name': name, 'archive_dest': str(folder), 'ansible_python_interpreter': sys.executable}
        if store is not None:
            args['archive_store'] = store
        extra = ['-e', json.dumps(args)]
        if ok:
            extra = ['-e', f'archive_store={store}', '-e', f'archive_name={name}',
                     '-e', f"archive_dest='{folder}'", '-e', f'ansible_python_interpreter={sys.executable}']
        result = subprocess.run(['ansible-playbook', '-i', 'localhost,', '-c', 'local', '--limit', 'localhost',
                                 *extra, str(file)], cwd=root, env=env,
                                text=True, capture_output=True, timeout=60)
        log = result.stdout + result.stderr
        if (result.returncode == 0) != ok or ('localhost' not in log) or ('unreachable=0' not in log):
            raise AssertionError(label + '\n' + log[-1500:])
        if interrupt:
            assert 'simulate transfer event' in log, log[-1000:]
        if ok:
            out = folder / name
            assert out.read_bytes() == (source / store / 'backups' / name).read_bytes()
            assert out.stat().st_mode & 0o777 == 0o600 and out.stat().st_nlink == 1
            assert hashlib.sha256(out.read_bytes()).hexdigest() in log
        assert not list(target.glob('.archive-*'))
        total += 1
        print('OK', label, flush=True)

    def put(path, data):
        path.write_bytes(data)
        path.chmod(0o600)

    def event(action, *paths):
        return {'name': 'simulate transfer event', 'ansible.builtin.command': {
            'argv': [sys.executable, '-I', '-c', 'import os,sys,pathlib; ' + action, *map(str, paths)]}}

    a, b = pilot / FIRST, pilot / SECOND
    put(a, fixture(b'a'))
    put(b, fixture(b'b'))
    put(students / FIRST, fixture(b's'))
    run('exact selected file despite a tied timestamp', ok=True)
    run('no overwrite')
    run('different store cannot overwrite', store='students')
    assert (target / FIRST).read_bytes() == a.read_bytes()
    run('second file with same timestamp', name=SECOND, ok=True)
    (target / FIRST).unlink()
    run('students cannot be confused with pilot', store='students', ok=True)
    (target / FIRST).unlink()
    (target / SECOND).unlink()

    run('no default store', store=None)
    run('invalid store', store='unknown')
    run('path traversal', name='../' + FIRST)
    run('newline', name=FIRST + '\n')
    run('unfinished copy', name=FIRST[:-3] + 'part')
    run('relative destination', folder='saved')
    target.chmod(0o755)
    run('open output directory')
    target.chmod(0o700)
    (root / '.git').touch()
    run('Git worktree')
    (root / '.git').unlink()
    alias = root / 'alias'
    alias.symlink_to(target)
    run('symlinked output directory', folder=alias)
    (target / FIRST).symlink_to('absent')
    run('dangling output link')
    assert (target / FIRST).is_symlink() and not (target / 'absent').exists()
    (target / FIRST).unlink()
    pilot.chmod(0o755)
    run('open source directory')
    pilot.chmod(0o700)
    a.chmod(0o644)
    run('open source file')
    a.chmod(0o600)
    a.unlink()
    run('missing source')
    a.symlink_to(b)
    run('source link')
    a.unlink()
    os.link(b, a)
    run('source hard link')
    a.unlink()
    put(a, b'')
    run('empty source')
    put(a, fixture(b'a')[:-8])
    run('truncated CMS')
    put(a, bytes.fromhex('300f 06092a864886f70d010701 a002 0400'))
    run('CMS data without encryption')
    put(a, fixture(b'a'))
    run('transfer interrupted', interrupt={'name': 'simulate transfer event', 'ansible.builtin.fail': {}})
    run('destination claimed after fetch', interrupt=event(
        'pathlib.Path(sys.argv[1]).write_bytes(b"existing")', target / FIRST))
    assert (target / FIRST).read_bytes() == b'existing'
    (target / FIRST).unlink()
    run('same size staged file changed', interrupt=event(
        'pathlib.Path(sys.argv[1]).write_bytes(pathlib.Path(sys.argv[2]).read_bytes())', '{{ stage.path }}', b))
    run('directory made public during transfer', interrupt=event('os.chmod(sys.argv[1], 0o755)', target))
    target.chmod(0o700)
    run('Git marker created during transfer', interrupt=event(
        'pathlib.Path(sys.argv[1]).touch()', root / '.git'))
    (root / '.git').unlink()
    run('source replaced after transfer', interrupt=event('os.replace(*sys.argv[1:])', b, a))
    put(b, a.read_bytes())
    run('source replaced with identical bytes', interrupt=event('os.replace(*sys.argv[1:])', b, a))
    assert not list(target.iterdir())
    print('Passed', total, 'local scenarios')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='cms-local-') as name:
        exercise(Path(name).resolve())
