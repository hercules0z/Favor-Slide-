"""Turns a speech model from alphacephei.com/vosk/models into the file that the app downloads.

Usage: python pack-voice.py fr vosk-model-small-fr-0.22.zip
Then put the size and checksum in languages.mjs, and upload the file to the release named there.
"""

import gzip
import hashlib
import io
import sys
import tarfile
import zipfile
from pathlib import Path

language, source = sys.argv[1:]
target = Path(__file__).parent.parent / ".voices" / f"model-{language}.tar.gz"
target.parent.mkdir(exist_ok=True)
with (
    zipfile.ZipFile(source) as package,
    target.open("wb") as raw,
    # No time and no file name inside, so the same model always gives the same checksum.
    gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed,
    tarfile.open(fileobj=packed, mode="w", format=tarfile.USTAR_FORMAT) as archive,
):
    files = {i.filename.partition("/")[2]: i for i in package.infolist() if not i.is_dir()}
    folders = sorted({str(p).replace("\\", "/") for name in files for p in Path(name).parents} - {"."})
    for folder in ["", *folders]:
        entry = tarfile.TarInfo(f"model/{folder}".rstrip("/"))
        entry.type, entry.mode = tarfile.DIRTYPE, 0o755
        archive.addfile(entry)
    for name in sorted(files):
        data = package.read(files[name])
        entry = tarfile.TarInfo(f"model/{name}")
        entry.size = len(data)
        archive.addfile(entry, io.BytesIO(data))
content = target.read_bytes()
print(f"{language}: {{ size: {len(content)}, sha256: '{hashlib.sha256(content).hexdigest()}' }},")
