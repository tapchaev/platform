"""Rebuild the tiny offline attachment used in the lesson. Ubuntu remains a first-run download."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).parent
files = ["Открыть почту.command", "Остановить почту.command", "studio.sh", "mail.yaml"]
with ZipFile(root / "daymayr-mail.zip", "w") as archive:
    for name in files:
        source = root / name
        info = ZipInfo("lab/" + name, (2026, 12, 26, 0, 0, 0))
        info.create_system = 3
        info.external_attr = source.stat().st_mode << 16
        archive.writestr(info, source.read_bytes(), compress_type=ZIP_DEFLATED)

