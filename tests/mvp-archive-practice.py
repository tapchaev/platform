"""Small local fixtures. Never mount, extract or launch a package in CI."""
import hashlib
import io
import json
import os
from pathlib import Path
import runpy
import tarfile
import tempfile
import unittest
from unittest.mock import patch
import zipfile

VERIFY = runpy.run_path(str(Path(__file__).resolve().parents[1]/'lab/practice-only/verify-desktop.py'))
LINUX, MAC, HELPER = (VERIFY[key] for key in ('LINUX', 'MAC', 'HELPER'))
SHA = hashlib.sha256(b'data').hexdigest()
RES = 'Contents/Resources/'
BUILD = VERIFY['BUILD']
WIN_HELPER = HELPER+'.exe'
COMPARE = runpy.run_path(str(Path(__file__).resolve().parents[1]/'tools/check-lab-archives.py'))['compare']


def pe():
    data = bytearray(256)
    data[:2] = b'MZ'
    data[60:64] = (96).to_bytes(4, 'little')
    data[96:102] = b'PE\x00\x00\x64\x86'
    data[120:122] = b'\x0b\x02'
    return data


class Practice(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sources = VERIFY['sources'](4173)
        cls.tester = VERIFY['sources']('tester')

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def manifest(self, target, files, site=4173):
        path = self.root/(target+'.files.json')
        path.write_bytes((json.dumps(files, indent=2, sort_keys=True)+'\n').encode())
        sources = self.tester if site == 'tester' else self.sources
        if target == LINUX:
            with patch('subprocess.run', side_effect=self.offline_build):
                return VERIFY['manifest'](self.root, target, sources, site)
        return VERIFY['manifest'](self.root, target, sources, site)

    def windows(self, site):
        sources = self.tester if site == 'tester' else self.sources
        return {**sources, **{p: SHA for p in BUILD['WIN_EXTRA']},
                WIN_HELPER: hashlib.sha256(pe()).hexdigest(), 'runtime/node.exe': BUILD['WIN_NODE_SHA256'],
                **{p: hashlib.sha256(b).hexdigest() for p, b in BUILD['win_text'](site).items()}}

    def offline_build(self, command, *, cwd, env, check):
        self.assertEqual(command[:2], ['go', 'build'])
        self.assertEqual(command[-1], '.')
        self.assertEqual(cwd, BUILD['BASE']['DISK'])
        self.assertTrue(check)
        for flag in ('-trimpath', '-buildvcs=false', '-mod=readonly', '-ldflags=-s -w'):
            self.assertIn(flag, command)
        path = Path(command[command.index('-o')+1])
        target = {'lab-tool': 'linux', 'lab-tool.exe': 'windows'}[path.name]
        for key, value in dict(GOOS=target, GOARCH='amd64', GOAMD64='v1', CGO_ENABLED='0', GOWORK='off',
                               GOPROXY='off', GOSUMDB='off', GOTOOLCHAIN='local',
                               GONOPROXY='none', GOFLAGS='').items():
            self.assertEqual(env[key], value, key)
        path.write_bytes(pe() if target == 'windows' else b'compiled linux helper')

    def linux(self):
        return {**self.sources, **{p: SHA for p in VERIFY['LICENSES']},
                'runtime/LICENSE': SHA, 'runtime/node': BUILD['LINUX_NODE_SHA256'],
                HELPER: hashlib.sha256(b'compiled linux helper').hexdigest(),
                'README.txt': hashlib.sha256(BUILD['instructions'](4173).encode()).hexdigest(),
                'start.sh': VERIFY['sha'](VERIFY['HERE']/'launcher/start.sh')}

    def mac(self):
        resources = {RES+p: v for p, v in self.linux().items() if p not in ('runtime/node', 'README.txt', 'start.sh')}
        resources[RES+HELPER] = 'link ../../../../Helpers/lab-tool'
        return {**resources, 'Contents/Info.plist': hashlib.sha256(BUILD['app_plist'](4173)).hexdigest(),
                **{'Contents/'+p: SHA for p in ('Helpers/node', 'Helpers/lab-tool',
                'MacOS/Daymayr', '_CodeSignature/CodeResources', 'Resources/Lab.icns')}}

    def test_exact_sets(self):
        self.assertEqual(len(self.manifest(LINUX, self.linux())), 127)
        self.assertEqual(len(self.manifest(MAC, self.mac())), 130)

    def test_linux_build_inputs(self):
        for key in ('runtime/node', HELPER, 'README.txt'):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, key):
                self.manifest(LINUX, {**self.linux(), key: '0'*64})
        with self.assertRaisesRegex(ValueError, 'README.txt'):
            self.manifest(LINUX, self.linux(), 4183)

    def test_missing_runtime_cannot_download_during_packaging(self):
        base = BUILD['BASE']
        for target in ('Linux-x64', 'Windows-x64', 'Mac-Apple-Silicon'):
            _, _, archive, _, checksum = base['TARGETS'][target]
            with self.subTest(target=target), patch('subprocess.run', side_effect=AssertionError('unexpected fetch')):
                with self.assertRaisesRegex(ValueError, 'Bad checksum'):
                    base['runtime'](self.root, self.root/'runtime', archive, checksum, download=False)
                self.assertFalse((self.root/'runtime').exists())

    def test_mac_info_digest(self):
        with self.assertRaisesRegex(ValueError, 'Info.plist'):
            self.manifest(MAC, {**self.mac(), 'Contents/Info.plist': '0'*64})

    def test_compare_distributions(self):
        packages = {}
        for site in (4173, 'tester'):
            linux = {**self.linux(), **(self.tester if site == 'tester' else self.sources)}
            linux['README.txt'] = hashlib.sha256(BUILD['instructions'](site).encode()).hexdigest()
            packages['linux', site] = linux
            packages['windows', site] = {**self.windows(site), 'runtime/LICENSE': '1'*64}
        COMPARE(packages)
        with self.assertRaisesRegex(ValueError, 'editions'):
            COMPARE({**packages, ('linux', 'tester'): packages['linux', 4173]})
        with self.assertRaisesRegex(ValueError, 'editions'):
            COMPARE({**packages, ('windows', 'tester'): {**packages['windows', 'tester'], WIN_HELPER: '0'*64}})
        for site in (4173, 'tester'):
            packages['linux', site]['lab/pilot/course.mjs'] = SHA
        with self.assertRaisesRegex(ValueError, 'platforms'):
            COMPARE(packages)

    def test_windows_manifest_and_launcher(self):
        build = VERIFY['BUILD']
        data = build['win_text'](4173)
        self.assertIn(b'%~dp0', data['Start.cmd'])
        self.assertNotIn(b'\n', data['Start.cmd'].replace(b'\r\n', b''))
        self.assertIn(b'127.0.0.1:4173', data['README.txt'])
        self.assertNotIn(b'cyberobarg.ru', data['README.txt'])
        tester = build['win_text']('tester')
        self.assertIn(b'https://cyberobarg.ru/full/#/profile', tester['README.txt'])
        self.assertIn('До проверки работы выбери «Аккаунт Lab»', tester['README.txt'].decode('utf-8-sig'))
        self.assertNotIn(b'127.0.0.1:4173', tester['README.txt'])
        for text in (data, tester):
            self.assertTrue(text['README.txt'].startswith(b'\xef\xbb\xbf'))
            help_text = text['README.txt'].decode('utf-8-sig')
            self.assertLess(help_text.index('VirtualBox 7.2.x'), help_text.index('Start.cmd'))
            self.assertIn('Extract the entire ZIP', help_text)
            self.assertIn('не публикуй ссылку', help_text)
            for body in text.values():
                self.assertIn(b'\r\n', body)
                self.assertNotRegex(body.replace(b'\r\n', b''), br'[\r\n]')
        cmd = data['Start.cmd'].decode('ascii').splitlines()
        self.assertIn(r'if not exist ".\lab\pilot\bin\lab-tool.exe" goto missing', cmd)
        start = cmd.index(r'".\runtime\node.exe" ".\lab\pilot\course.mjs"')
        self.assertIn('set "ERRORLEVEL="', cmd[:start])
        self.assertEqual(cmd[start+1], 'if "%errorlevel%"=="0" exit /b 0')

    def test_windows_both_destinations_and_substitutions(self):
        with patch('subprocess.run', side_effect=self.offline_build):
            for site, other in [(4173, 'tester'), ('tester', 4173)]:
                target = BUILD['archive_names'](site)[2]
                files = self.windows(site)
                self.assertEqual(len(self.manifest(target, files, site)), 128)
                for key in ('Start.cmd', 'README.txt', 'lab/pilot/account-link.mjs', 'web/index.html',
                            'web/index.html.gz', 'web/index.html.br', 'lab/pilot/version.json',
                            'runtime/node.exe'):
                    with self.subTest(site=site, key=key), self.assertRaises(ValueError):
                        self.manifest(target, {**files, key: SHA}, site)
                with self.assertRaises(ValueError):
                    self.manifest(target, self.windows(other), site)
                for key in ('runtime/node.exe', WIN_HELPER):
                    replacement = files.copy()
                    replacement['other/'+key] = replacement.pop(key)
                    with self.subTest(site=site, path=key), self.assertRaises(ValueError):
                        self.manifest(target, replacement, site)

    def test_rewritten_windows_helper_and_digest(self):
        files = self.windows('tester')
        changed = pe()
        changed[-1] = 17
        BUILD['check_pe'](changed)
        files[WIN_HELPER] = hashlib.sha256(changed).hexdigest()
        with patch.dict(os.environ, GOFLAGS='-race', GONOPROXY='*'), \
                patch('subprocess.run', side_effect=self.offline_build) as run:
            with self.assertRaisesRegex(ValueError, 'lab-tool.exe'):
                self.manifest(BUILD['TESTER_WINDOWS'], files, 'tester')
            run.assert_called_once()

    def test_windows_names_even_when_manifest_agrees(self):
        target = self.root/'names.zip'
        def verify(names):
            with zipfile.ZipFile(target,'w') as archive:
                for name in names:
                    item = zipfile.ZipInfo('DAYMAYR/'+name)
                    item.external_attr = 0o100644 << 16
                    item.create_system = 3
                    archive.writestr(item, b'data', compress_type=zipfile.ZIP_DEFLATED)
            BUILD['verify_windows'](target, dict.fromkeys(names,SHA), 4173)
        verify(('Сборка 1/мой файл.txt','Сборка 1/COM10.ok','safe/auxiliary.js'))
        for names in [('README.txt','readme.TXT'), ('root/file','ROOT/other'), ('a','A/b'), ('a/b','A'),
                      ('Straße.txt','STRASSE.txt'), ('root/CON',), ('prn.txt',), ('aux .js',), ('nul/a',),
                      ('COM1.cfg',), ('lpt9',), ('conin$',), ('ConOut$.txt',), ('com¹',), ('lpt².dat',),
                      ('dir/file:stream',), ('dir./file',), ('name.',), ('file ',), ('folder /file',),
                      ('a//b',), ('../a',), ('x?y',), ('a\x01b',), ('foo\\bar',)]:
            with self.subTest(names=names), self.assertRaises(ValueError):
                verify(names)

    def test_windows_zip_is_exact_and_is_never_extracted(self):
        build = VERIFY['BUILD']
        prefix = build['linux_root']('tester')+'/'
        target = self.root/'archive.zip'
        def verify(name='README.txt', contents=b'data', mode=0o100644, site='tester', extra=''):
            with zipfile.ZipFile(target,'w') as archive:
                item = zipfile.ZipInfo(prefix+name)
                item.external_attr = mode << 16
                item.create_system = 3
                archive.writestr(item, contents, compress_type=zipfile.ZIP_DEFLATED)
                if extra:
                    archive.writestr(prefix+extra, b'data')
            build['verify_windows'](target, {'README.txt': SHA}, site)
        verify()
        for args in [dict(contents=b'changed'), dict(site=4173), dict(extra='readme.TXT'),
                     dict(mode=0o120777), dict(name='../README.txt'), dict(name='README.txt:hidden'),
                     dict(name=r'..\README.txt'), dict(extra='lab/pilot/unexpected.exe')]:
            with self.subTest(args=args), self.assertRaises(ValueError):
                verify(**args)
        self.assertEqual(list(self.root.iterdir()), [target])

    def test_windows_executable_requires_native_x64(self):
        check = VERIFY['BUILD']['check_pe']
        data = pe()
        check(data)
        for offset in (0,60,96,100,120):
            changed = data[:]
            changed[offset] ^= 0xff
            with self.subTest(offset=offset), self.assertRaises(ValueError):
                check(changed)
        with self.assertRaises(ValueError):
            check(b'MZ')

    def test_same_size_substitution(self):
        for target, files, prefix in [(LINUX, self.linux(), ''), (MAC, self.mac(), RES)]:
            removed = files.pop(prefix+'web/index.html.br')
            files[prefix+'school/platform.html'] = removed
            with self.subTest(target=target), self.assertRaises(ValueError):
                self.manifest(target, files)

    def test_rewritten_digests(self):
        for key in ('web/index.html', 'web/index.html.gz', 'lab/pilot/lessons.mjs',
                    'lab/pilot/course.mjs', 'lab/pilot/account-link.mjs', 'lab/pilot/version.json', 'start.sh'):
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.manifest(LINUX, {**self.linux(), key: SHA})

    def test_mac_link(self):
        with self.assertRaises(ValueError):
            self.manifest(MAC, {**self.mac(), RES+HELPER: 'link /usr/bin/false'})

    def test_executable_paths(self):
        for name in ('Helpers/node', 'Helpers/lab-tool', 'MacOS/Daymayr', 'Resources/extra'):
            path = self.root/'Contents'/name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.touch(mode=0o755)
            path.chmod(0o755)
        with self.assertRaises(ValueError):
            VERIFY['check_mac_modes'](self.root)
        path.chmod(0o644)
        VERIFY['check_mac_modes'](self.root)
        (self.root/'Contents/Helpers/node').chmod(0o644)
        with self.assertRaises(ValueError):
            VERIFY['check_mac_modes'](self.root)

    def test_checksum_file(self):
        (self.root/LINUX).write_bytes(b'data')
        (self.root/(LINUX+'.files.json')).write_text('{}')
        sums = self.root/'SHA256SUMS.txt'
        line = SHA+'  '+LINUX+'\n'
        sums.write_text(line)
        check = VERIFY['check_directory']
        check(self.root, {LINUX})
        with self.assertRaises(ValueError):
            check(self.root, {LINUX, MAC})
        for altered in (line+line, line.replace(LINUX, '../'+LINUX), '0'*64+line[64:]):
            sums.write_text(altered)
            with self.subTest(altered=altered), self.assertRaises(ValueError):
                check(self.root, {LINUX})
        sums.write_text(line)
        (self.root/LINUX).write_bytes(b'bad!')
        with self.assertRaises(ValueError):
            check(self.root, {LINUX})

    def test_linux_contents(self):
        def verify(entries):
            with tarfile.open(self.root/LINUX, 'w:gz') as archive:
                for name, mode, body in entries:
                    member = tarfile.TarInfo('DAYMAYR/'+name)
                    member.mode, member.size = mode, len(body)
                    archive.addfile(member, io.BytesIO(body))
            VERIFY['verify_linux'](self.root/LINUX, {'start.sh': SHA, 'web/index.html': SHA})
        start = ('start.sh', 0o755, b'data')
        page = ('web/index.html', 0o644, b'data')
        verify([start, page])
        for files in ([page], [start, page, page], [start, page, ('school/platform.html', 0o644, b'data')],
                      [start, ('web/index.html', 0o644, b'dat!')], [start, ('web/index.html', 0o755, b'data')],
                      [('start.sh', 0o644, b'data'), page]):
            with self.subTest(files=files), self.assertRaises(ValueError):
                verify(files)


if __name__ == '__main__':
    unittest.main()
