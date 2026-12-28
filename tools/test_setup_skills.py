"""Offline checks for the opt-in installer. Run with python3 tools/test_setup_skills.py."""

import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

import setup_skills as setup


class SetupTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.dest = self.root / "dest"
        self.source = json.loads((setup.HERE / "skills.json").read_text(encoding="utf-8"))[0]

    def test_preview_and_repeat_without_downloads(self):
        with patch.object(setup, "fetch") as fetch, patch("builtins.print"):
            args = ["setup_skills.py", "--dest", str(self.dest)]
            with patch("sys.argv", args):
                setup.main()
            self.assertFalse(self.dest.exists())
            for name in setup.CORE:
                (self.dest / name).mkdir(parents=True)
                (self.dest / name / "SKILL.md").write_text("local")
            with patch("sys.argv", args + ["--install", "core"]):
                setup.main()
            fetch.assert_not_called()
            for name in setup.CORE:
                self.assertEqual((self.dest / name / "SKILL.md").read_text(), "local")

    def test_archive_checks(self):
        folder = "skills/selected"
        archive = self.root / "source.zip"
        with ZipFile(archive, "w") as bundle:
            bundle.writestr("source/skills/another/SKILL.md", "unselected")
            bundle.writestr("source/skills/selected/../../../outside", "unexpected")
        with patch.object(setup.subprocess, "run"), patch("builtins.print"):
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                setup.fetch(self.source, self.root, [folder])
            self.source["sha256"] = hashlib.sha256(archive.read_bytes()).hexdigest()
            with self.assertRaisesRegex(ValueError, "путь"):
                setup.fetch(self.source, self.root, [folder])
        self.assertFalse((self.root / "skills/another").exists())

    def test_bundled_skill_and_name_conflict(self):
        folder = setup.HERE / "skills/open-ui"
        with self.assertRaises(ValueError):
            setup.install(folder, self.dest, "wrong-name")
        with patch("builtins.print"):
            setup.install(folder, self.dest, "open-ui")
            with self.assertRaises(FileExistsError):
                setup.install(folder, self.dest, "open-ui")
        self.assertEqual((self.dest / "SKILL.md").read_bytes(), (folder / "SKILL.md").read_bytes())


if __name__ == "__main__":
    unittest.main()
