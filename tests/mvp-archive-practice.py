"""Small local fixtures. Never mount, extract or launch a package in CI."""
import hashlib
import io
import json
from pathlib import Path
import runpy
import tarfile
import tempfile
import unittest

VERIFY = runpy.run_path(str(Path(__file__).resolve().parents[1]/'lab/practice-only/verify-desktop.py'))
LINUX, MAC, HELPER = (VERIFY[key] for key in ('LINUX', 'MAC', 'HELPER'))
SHA = hashlib.sha256(b'data').hexdigest()
RES = 'Contents/Resources/'


class Practice(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sources = VERIFY['sources'](4173)

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def manifest(self, target, files):
        path = self.root/(target+'.files.json')
        path.write_text(json.dumps(files, indent=2, sort_keys=True)+'\n', encoding='utf8')
        return VERIFY['manifest'](self.root, target, self.sources)

    def linux(self):
        return {**self.sources, **{p: SHA for p in VERIFY['LICENSES']},
                'runtime/LICENSE': SHA, 'runtime/node': SHA, HELPER: SHA, 'README.txt': SHA,
                'start.sh': VERIFY['sha'](VERIFY['HERE']/'launcher/start.sh')}

    def mac(self):
        resources = {RES+p: v for p, v in self.linux().items() if p not in ('runtime/node', 'README.txt', 'start.sh')}
        resources[RES+HELPER] = 'link ../../../../Helpers/lab-tool'
        return {**resources, **{'Contents/'+p: SHA for p in ('Helpers/node', 'Helpers/lab-tool',
                'MacOS/Daymayr', '_CodeSignature/CodeResources', 'Resources/Lab.icns', 'Info.plist')}}

    def test_exact_sets(self):
        self.assertEqual(len(self.manifest(LINUX, self.linux())), 127)
        self.assertEqual(len(self.manifest(MAC, self.mac())), 130)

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
