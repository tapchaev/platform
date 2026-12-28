"""Preview or install selected Codex skills. No hooks, package installs or project writes."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
CORE = {
    "git-workflow-and-versioning", "planning-and-task-breakdown", "frontend-ui-engineering",
    "accessibility-engineering", "browser-testing-with-devtools", "test-driven-development",
    "debugging-and-error-recovery", "security-and-hardening", "code-review-and-quality",
    "api-and-interface-design",
}


def fetch(source, work, folders):
    repo, rev = source["repo"], source["revision"]
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", repo) or not re.fullmatch(r"[a-f0-9]{40}", rev):
        raise ValueError("Проверь репозиторий и ревизию")
    print(repo, rev, flush=True)
    archive = work / "source.zip"
    subprocess.run([
        "curl", "-q", "-fsS", "--retry", "3", "--retry-all-errors",
        "--connect-timeout", "15", "--max-time", "120", "--max-filesize", "104857600",
        "-o", str(archive), f"https://codeload.github.com/{repo}/zip/{rev}",
    ], check=True)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != source["sha256"]:
        raise ValueError(f"{repo}: SHA-256 архива не совпадает. Проверь источник и ревизию.")
    prefixes = tuple(folder + "/" for folder in folders)
    with zipfile.ZipFile(archive) as bundle:
        for entry in bundle.infolist():
            path = entry.filename.partition("/")[2]
            if "graphify/skills/codex" in folders and path == "graphify/skill-codex.md":
                path = "graphify/skills/codex/SKILL.md"
            if entry.is_dir() or not path.startswith(prefixes):
                continue
            dst = (work / path).resolve()
            mode = entry.external_attr >> 16
            if ".." in Path(path).parts or work not in dst.parents or stat.S_ISLNK(mode):
                raise ValueError(f"Недопустимый путь {path}")
            dst.parent.mkdir(parents=True, exist_ok=True)
            with bundle.open(entry) as src, dst.open("xb") as out:
                shutil.copyfileobj(src, out)
            if mode & 0o111:
                dst.chmod(0o755)


def install(folder, target, name):
    lines = (folder / "SKILL.md").read_text(encoding="utf-8").splitlines()
    if "name: " + name not in lines:
        raise ValueError(f"Имя навыка не совпадает с {name}")
    # Atomic reservation. Never merge with or remove a pre-existing directory.
    target.mkdir()
    try:
        shutil.copytree(folder, target, dirs_exist_ok=True)
    except BaseException:
        shutil.rmtree(target)
        raise
    print("+", name)


def main():
    parser = argparse.ArgumentParser(description="Без --install показывает список и ничего не меняет.")
    parser.add_argument("--install", choices=["core", "all"])
    home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex")
    parser.add_argument("--dest", type=Path, default=home / "skills")
    args = parser.parse_args()
    dest = args.dest.expanduser().resolve()
    print("Каталог навыков:", dest)
    if not args.install:
        print("Только просмотр. Для установки добавь --install core или --install all.")
    for source in json.loads((HERE / "skills.json").read_text(encoding="utf-8")):
        pending = {}
        for name, folder in source["folders"].items():
            if args.install == "core" and name not in CORE:
                continue
            if not re.fullmatch("[a-z0-9-]+", name) or not all(
                re.fullmatch(r"\.?[a-z0-9-]+", part) for part in folder.split("/")
            ):
                raise ValueError("Недопустимый путь навыка")
            path = dest / name
            if path.exists() or path.is_symlink():
                print("есть" if (path / "SKILL.md").is_file() else "занято", name)
            elif not args.install:
                print("нет", name, "core" if name in CORE else "all", source.get("repo", "platform"))
            else:
                pending[name] = folder
        if not pending:
            continue
        dest.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory() as tmp:
            root = HERE
            if "repo" in source:
                root = Path(tmp).resolve()
                fetch(source, root, pending.values())
            for name, folder in pending.items():
                install(root / folder, dest / name, name)


if __name__ == "__main__":
    main()
