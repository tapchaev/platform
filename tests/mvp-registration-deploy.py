"""Offline test of the actual Ansible tasks. Only temporary files and fixture keys."""
import json
from http.server import BaseHTTPRequestHandler, HTTPServer
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading

import yaml


ROOT = Path(__file__).resolve().parents[1]
DEPLOY = ROOT / 'deploy'
KEYS = ROOT / 'deploy/accounts/student-keys.mjs'


def read(name):
    return (DEPLOY / name).read_text()


def exercise(tmp, port):
    config, pilot, school = (tmp / name for name in ('settings', 'pilot', 'students'))
    pilot.mkdir()
    (pilot / 'backup.crt').write_text('fixture only\n')
    subprocess.run(['node', KEYS, 'init', config], check=True, stdout=subprocess.DEVNULL)
    identity = {'client': secrets.token_hex(16), 'secret': secrets.token_hex(24)}
    subprocess.run(['node', KEYS, 'yandex', config], input=json.dumps(identity), text=True, check=True, stdout=subprocess.DEVNULL)
    rotation = tmp / 'rotated'
    shutil.copytree(config, rotation)
    new_secret = secrets.token_hex(24)
    subprocess.run(['node', KEYS, 'yandex', rotation], input=json.dumps({**identity, 'secret': new_secret}),
                   text=True, check=True, stdout=subprocess.DEVNULL)
    # Scope the absolute deployment guard and the file ownership to this
    # disposable sandbox. Do not copy any inventory, vault, or cloud settings.
    check = read('pilot/registration-check.yml').replace('/opt/daymayr-linux/students', str(school))
    check = check.replace('127.0.0.1:8090/api/me', f'127.0.0.1:{port}/api/me')
    (tmp / 'check.yml').write_text(check)
    install = read('pilot/registration.yml').replace('owner: root', 'owner: ' + str(os.getuid()))
    install = install.replace('group: "{{ item.owner }}"', 'group: ' + str(os.getgid()))
    install = install.replace('group: "{{ account_id }}"', 'group: ' + str(os.getgid()))
    (tmp / 'install.yml').write_text(install)
    # Run only the previous-program block, with Docker inspection replaced by
    # mount metadata. Its file check must point inside the temporary pilot.
    program_check = next(t for t in yaml.safe_load(read('pilot/check.yml'))
                         if any(step.get('register') == 'previous_program' for step in t.get('block', [])))
    revision = 'a' * 40
    release = pilot / 'releases' / revision
    (release / 'server').mkdir(parents=True)
    (release / 'server/tester-main.mjs').touch()
    pilot_key = {'Destination': '/run/secrets/accounts.json', 'Source': str(pilot / 'keys/accounts.json'), 'RW': False}
    student_key = {'Destination': '/run/secrets/students.json', 'Source': '{{ registration_file }}', 'RW': False}
    def mounted(*keys, students=False):
        labels = {}
        mounts = [{'Destination': '/data', 'Source': str(pilot / 'data')},
                  {'Destination': '/app', 'Source': str(release)}]
        if students:
            labels['com.daymayr.students'] = 'students-2027'
            mounts.extend([pilot_key, {'Destination': '/students', 'Source': str(school / 'data')}])
        return {'ansible.builtin.set_fact': {'prior_service': {'exists': True, 'container': {
            'Config': {'Labels': labels}, 'Mounts': [*mounts, *keys]}}}}
    service = yaml.safe_load(read('accounts/container.yml'))[0]['community.docker.docker_container']
    render = {'ansible.builtin.set_fact': {
        'mode': service['env']['REGISTRATION'], 'volumes': service['volumes'],
        'audience': service['labels']['com.daymayr.students']}}
    check = {'ansible.builtin.include_tasks': 'check.yml'}
    enabled = {**check, 'vars': {'pilot_students': True}}
    rotated = {**check, 'vars': {'student_config': str(rotation)}}
    install = {'ansible.builtin.include_tasks': 'install.yml'}
    def expect(*conditions):
        return {'ansible.builtin.assert': {'that': list(conditions)}}
    def rejected(label, task=check, guard=None):
        rescue = [{'ansible.builtin.set_fact': {'denied': True}}]
        if guard:
            rescue.insert(0, expect(f"'{guard}' in (ansible_failed_result.assertion | default(''))"))
        return [{'ansible.builtin.set_fact': {'denied': False}},
                {'name': label, 'block': [task], 'rescue': rescue},
                {'name': 'Verify refusal for ' + label, **expect('denied')}]
    def mount_checks(key, task, students=False):
        cases = []
        guard = 'prior_student_keys' if students else 'pilot_key_mounts'
        for reason, keys in [
                ('wrong source', [{**key, 'Source': str(tmp / 'other.json')}]),
                ('missing source', [{k: v for k, v in key.items() if k != 'Source'}]),
                ('writable', [{**key, 'RW': True}]),
                ('missing read-only flag', [{k: v for k, v in key.items() if k != 'RW'}]),
                ('missing mount', []),
                ('duplicate mount', [key, key])]:
            cases.extend([mounted(*keys, students=students), *rejected(key['Destination'] + ' ' + reason, task, guard)])
        return [*cases, mounted(key, students=students), task]
    variables = {
        'ansible_python_interpreter': sys.executable, 'project': str(ROOT),
        'home': str(pilot), 'prior_account_sha': revision,
        'student_home': str(school), 'student_config': str(config), 'course_domain': 'school.example.test',
        'private_config': str(pilot), 'account_id': os.getuid(),
        'accounts_volumes': ['pilot:/data'], 'accounts_mail': False,
        'current': {'exists': True, 'container': {'Config': {'Labels': {'com.daymayr.audience': 'pilot'}}}}}
    # The first preflight cannot create any file, even when both services
    # are already active. The single-use permit is supplied only at install.
    tasks = [
        *mount_checks(pilot_key, program_check),
        check, expect('not student_registration', 'registration_mounts == []', 'prior_student_mounts == []'),
        enabled,
        expect("student_registration", "student_providers == {'yandex':true,'email':false}", 'registration_mounts | length == 2'),
        {'ansible.builtin.stat': {'path': str(school)}, 'register': 'before'}, expect('not before.stat.exists'),
        install, {'ansible.builtin.stat': {'path': str(school / 'data/.first-run')}, 'register': 'permit'},
        expect("permit.stat.isreg", "permit.stat.mode == '0400'"),
        {'ansible.builtin.set_fact': {'student_mounts': '{{ registration_mounts }}'}}, render,
        expect("mode == 'students-2027'", 'audience == mode', 'volumes | length == 3',
               "volumes[1] == student_home ~ '/data:/students'",
               "volumes[2] == registration_file ~ ':/run/secrets/students.json:ro'"),
        {'ansible.builtin.set_fact': {'student_mounts': '{{ prior_student_mounts }}'}}, render,
        expect("mode == 'off'", "volumes == ['pilot:/data']"),
        {'ansible.builtin.file': {'path': str(school / 'data/.first-run'), 'state': 'absent'}},
        *rejected('Credential directory without the database or permit', enabled),
        {'ansible.builtin.copy': {'dest': str(school / 'data/accounts.db'), 'content': 'fixture'}},
        *mount_checks(student_key, check, students=True),
        expect('student_registration', 'registration_mounts == prior_student_mounts'),
        *rejected('Normal update cannot replace settings implicitly', rotated),
        {**enabled, 'vars': {**enabled['vars'], **rotated['vars']}},
        expect('student_registration', 'registration_mounts != prior_student_mounts'),
        {'ansible.builtin.copy': {'dest': str(tmp / 'email-active'), 'content': 'fixture'}},
        *rejected('A stale file cannot remove an existing email sign-in', enabled),
        {'ansible.builtin.file': {'path': str(tmp / 'email-active'), 'state': 'absent'}},
        {'ansible.builtin.set_fact': {'pilot_students': False}},
        *rejected('Cannot silently switch off regular accounts'),
        {'ansible.builtin.set_fact': {'pilot_students': True}},
        {'ansible.builtin.file': {'path': str(school / 'data/accounts.db'), 'state': 'absent'}},
        *rejected('Lost database after activation')]
    raw = json.dumps([{'hosts': 'localhost', 'connection': 'local', 'gather_facts': False, 'vars': variables, 'tasks': tasks}])
    (tmp / 'offline.yml').write_text(raw)
    (tmp / 'ansible.cfg').write_text('[defaults]\n')
    result = subprocess.run(['ansible-playbook', '-i', 'localhost,', 'offline.yml'], cwd=tmp, capture_output=True,
                            text=True, timeout=100, env={**os.environ, 'ANSIBLE_NOCOLOR': '1', 'ANSIBLE_CONFIG': str(tmp / 'ansible.cfg')})
    output = result.stdout + result.stderr
    if any(v in output for v in [*identity.values(), new_secret]):
        raise RuntimeError('The test leaked provider configuration')
    if result.returncode:
        raise RuntimeError(output[-1600:])
    assert not (school / 'data/.first-run').exists()
    assert len(list((school / 'keys').glob('*.json'))) == 1
    print('OK invitation-only, preflight, first install, read-only key mounts, rollback, repeat install, rotation, 17 refusals')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='student-ansible-') as name:
        tmp = Path(name)

        class InstalledService(BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path != '/api/me' or self.headers.get('Host') != 'school.example.test' or self.headers.get('Cookie'):
                    self.send_error(403)
                    return
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({'in': False, 'tester': False,
                    'registration': {'email': (tmp / 'email-active').exists(), 'yandex': True}}).encode())

            def log_message(self, *args):
                pass

        with HTTPServer(('127.0.0.1', 0), InstalledService) as service:
            worker = threading.Thread(target=service.serve_forever, daemon=True)
            worker.start()
            try:
                exercise(tmp, service.server_port)
            finally:
                service.shutdown()
                worker.join()
