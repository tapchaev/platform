"""Destination checks with inert files only. No generator, package or OS tools."""
import argparse
from contextlib import redirect_stderr
import hashlib
import io
import json
from pathlib import Path
import plistlib
import runpy
import tempfile
import unittest
from unittest.mock import MagicMock, patch


VERIFY = runpy.run_path(str(Path(__file__).resolve().parents[1]/'lab/practice-only/verify-desktop.py'))
BUILD = VERIFY['BUILD']
LOCAL = BUILD['archive_names'](4173)
TESTING = BUILD['archive_names']('tester')
SHA = hashlib.sha256(b'data').hexdigest()


def fake_stage(root, site):
    assert site in (4173, 'tester')
    names = ['web/index.html'+ext for ext in ('', '.br', '.gz')]
    names.append('lab/pilot/lessons.mjs')
    names.extend('inert/'+str(i) for i in range(110))
    return {name: hashlib.sha256(name.encode()).hexdigest() for name in names}


class Testers(unittest.TestCase):
    def test_select_one_target(self):
        for kind in (BUILD['port'], BUILD['STAGER']['_port']):
            parser = argparse.ArgumentParser(allow_abbrev=False)
            BUILD['site_args'](parser, kind)
            self.assertEqual(parser.parse_args(['--site-port','4173']).site_port, 4173)
            self.assertEqual(parser.parse_args(['--tester-site']).site_port, 'tester')
            for args in [[], ['--tester'], ['--tester-site=https://cyberobarg.ru'], ['--site-port','tester'],
                         ['--site-port','https://other.invalid'], ['--tester-site','--site-port','4173'],
                         ['--site-port','4173','--tester-site'], ['--tester-site','https://other.invalid']]:
                with self.subTest(args=args), redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                    parser.parse_args(args)
        with patch('subprocess.run', side_effect=AssertionError('unexpected generator')):
            with tempfile.TemporaryDirectory() as root:
                for site in ('https://cyberobarg.ru', 'other', 58618, 58715, 80):
                    with self.subTest(site=site), self.assertRaises(ValueError):
                        BUILD['STAGE'](Path(root), site)

    def test_names_and_identity(self):
        self.assertEqual(LOCAL, ('DAYMAYR-Practice-Linux-x64.tar.gz', 'DAYMAYR-Practice-Mac-arm64.dmg', 'DAYMAYR-Practice-Windows-x64.zip'))
        self.assertEqual(TESTING, ('DAYMAYR-Practice-Testers-Linux-x64.tar.gz','DAYMAYR-Practice-Testers-Mac-arm64.dmg','DAYMAYR-Practice-Testers-Windows-x64.zip'))
        for site, other in [('tester', 4173), (4173,'tester')]:
            name = BUILD['app_name'](site)
            info = plistlib.loads(BUILD['app_plist'](site))
            self.assertEqual(info['CFBundleName'], name)
            self.assertEqual(info['CFBundleDisplayName'], name)
            self.assertEqual(info['CFBundleIdentifier'], BUILD['app_id'](site))
            self.assertEqual(info['CFBundleExecutable'], 'Daymayr')
            self.assertEqual(info['CFBundleVersion'], str(BUILD['RELEASE']['build']))
            self.assertEqual(info['CFBundleShortVersionString'], BUILD['RELEASE']['version'])
            self.assertEqual(info['LSMinimumSystemVersion'], BUILD['MIN_OS'])
            VERIFY['check_app_info'](plistlib.dumps(info), site)
            for key, wrong in [('CFBundleVersion', '0'), ('CFBundleExecutable', 'other'),
                               ('CFBundleShortVersionString', '0.0.0'), ('LSMinimumSystemVersion', '10.6')]:
                with self.subTest(site=site, key=key), self.assertRaises(ValueError):
                    VERIFY['check_app_info'](plistlib.dumps({**info, key: wrong}), site)
            with self.assertRaises(ValueError):
                VERIFY['check_app_info'](plistlib.dumps(info), other)
            info['CFBundleIdentifier'] = BUILD['app_id'](other)
            with self.assertRaises(ValueError):
                VERIFY['check_app_info'](plistlib.dumps(info), site)
        self.assertIn('127.0.0.1:4173', BUILD['instructions'](4173))
        self.assertNotIn('cyberobarg.ru', BUILD['instructions'](4173))
        self.assertNotIn('127.0.0.1:4173', BUILD['instructions']('tester'))
        self.assertIn('https://cyberobarg.ru/full/#/courses', BUILD['instructions']('tester'))

    def test_linux_extraction_roots(self):
        for site, folder, other in [('tester','DAYMAYR-Testers',4173), (4173,'DAYMAYR','tester')]:
            self.assertEqual(BUILD['linux_root'](site),folder)
            self.assertIn('Распакуй папку '+folder+' ', BUILD['instructions'](site))
            mocked = MagicMock()
            entry = MagicMock(mode=0o755)
            entry.name = folder+'/start.sh'
            mocked.__iter__.return_value = [entry]
            mocked.extractfile.side_effect = lambda _: io.BytesIO(b'data')
            with patch('tarfile.open') as archive:
                archive.return_value.__enter__.return_value = mocked
                VERIFY['verify_linux']('ignored', {'start.sh': SHA}, site)
                with self.assertRaises(ValueError):
                    VERIFY['verify_linux']('ignored', {'start.sh': SHA}, other)

    def test_disjoint_directories(self):
        check = VERIFY['check_directory']
        for expected, other in [(LOCAL, TESTING), (TESTING, LOCAL)]:
            with tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                for name in expected:
                    (root/name).write_bytes(b'data')
                    (root/(name+'.files.json')).write_text('{}')
                (root/'SHA256SUMS.txt').write_text(''.join(SHA+'  '+name+'\n' for name in expected))
                check(root, set(expected), expected)
                with self.assertRaises(ValueError):
                    check(root, set(other), other)
                (root/other[0]).write_bytes(b'data')
                with self.assertRaises(ValueError):
                    check(root, set(expected), expected)

    def test_tester_sources_and_manifests(self):
        with patch.dict(BUILD, STAGE=fake_stage), patch('subprocess.run', side_effect=AssertionError('unexpected build')):
            local = VERIFY['sources'](4173)
            testing = VERIFY['sources']('tester')
        self.assertNotEqual(local['lab/pilot/version.json'],testing['lab/pilot/version.json'])
        linux = {**testing, **{n: SHA for n in BUILD['LICENSES']}, 'runtime/LICENSE': SHA,
                 'runtime/node': BUILD['LINUX_NODE_SHA256'],
                 BUILD['HELPER']: SHA, 'start.sh': VERIFY['sha'](VERIFY['HERE']/'launcher/start.sh'),
                 'README.txt': hashlib.sha256(BUILD['instructions']('tester').encode()).hexdigest()}
        res = VERIFY['RES']
        mac = {res+key: digest for key,digest in linux.items() if key not in ('runtime/node','README.txt','start.sh')}
        mac[res+BUILD['HELPER']] = 'link ../../../../Helpers/lab-tool'
        mac.update({p: SHA for p in VERIFY['EXECUTABLES'] | {'Contents/_CodeSignature/CodeResources', res+'Lab.icns'}})
        mac['Contents/Info.plist'] = hashlib.sha256(BUILD['app_plist']('tester')).hexdigest()
        with tempfile.TemporaryDirectory() as tmp, patch.dict(VERIFY['manifest'].__globals__, helper_digest=lambda target: SHA):
            root = Path(tmp)
            for name, files, count in [(TESTING[0],linux,127),(TESTING[1],mac,130)]:
                path = root/(name+'.files.json')
                path.write_text(json.dumps(files, indent=2, sort_keys=True)+'\n')
                self.assertEqual(len(VERIFY['manifest'](root, name, testing)),count)
                with self.assertRaises(ValueError):
                    VERIFY['manifest'](root, name, local)
                if name == TESTING[0]:
                    files['README.txt'] = hashlib.sha256(BUILD['instructions'](4173).encode()).hexdigest()
                    path.write_text(json.dumps(files, indent=2, sort_keys=True)+'\n')
                    with self.assertRaises(ValueError):
                        VERIFY['manifest'](root, name, testing)


if __name__ == '__main__':
    unittest.main()
