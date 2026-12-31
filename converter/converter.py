"""PowerPoint converter for Favor Slides.

Turns a .pptx file into a PDF and reads its speaker notes. The file is kept only
while it is being converted, then deleted.
"""

import asyncio
import base64
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pptx import Presentation

MAX_BYTES = 100 * 1024 * 1024
MAX_UNPACKED_BYTES = 1024 * 1024 * 1024
TIMEOUT_SECONDS = 180

# The latest LibreOffice, so that run.py can stop it with the app.
converting: subprocess.Popen | None = None


def find_libreoffice() -> str | None:
    places = [
        os.environ.get("LIBREOFFICE"),
        shutil.which("soffice"),
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
        "/Applications/LibreOffice.app/Contents/MacOS/soffice",
    ]
    return next((place for place in places if place and Path(place).exists()), None)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # LibreOffice gets its own settings folder, so it works while the user has it open.
    # It is kept, because making a new one takes about 20 seconds.
    app.state.profile = Path(os.environ.get("FAVOR_DATA", Path(__file__).parent)) / ".libreoffice"
    # One settings folder can be used by one LibreOffice at a time.
    app.state.turn = asyncio.Lock()
    yield


app = FastAPI(lifespan=lifespan)

# Only needed when the app is on another web address than the converter.
if origins := os.environ.get("FAVOR_ORIGINS"):
    app.add_middleware(
        CORSMiddleware, allow_origins=origins.split(","), allow_methods=["POST"]
    )


@app.get("/api/health")
def health() -> dict:
    return {"app": "favor-converter", "libreoffice": find_libreoffice() is not None}


@app.post("/api/convert")
async def convert(file: UploadFile) -> dict:
    if file.size is None or file.size > MAX_BYTES:
        raise HTTPException(413, "The file is larger than 100 MB. Make the pictures smaller first.")
    if find_libreoffice() is None:
        raise HTTPException(
            503,
            "PowerPoint files need LibreOffice, which is free: libreoffice.org. "
            "Install it, or save the file as PDF from PowerPoint.",
        )

    with tempfile.TemporaryDirectory(prefix="favor-", ignore_cleanup_errors=True) as folder:
        # Our own file name: the uploaded one is never used as a path.
        source = Path(folder) / "slides.pptx"
        with source.open("wb") as target:
            await run_in_threadpool(shutil.copyfileobj, file.file, target)
        notes = await run_in_threadpool(read_notes, source)
        async with app.state.turn:
            pdf = await run_in_threadpool(make_pdf, source, app.state.profile)
    return {"pdf": base64.b64encode(pdf).decode(), "notes": notes}


def read_notes(source: Path) -> list[str]:
    """One text for each slide that will be in the PDF."""
    try:
        with zipfile.ZipFile(source) as package:
            if sum(item.file_size for item in package.infolist()) > MAX_UNPACKED_BYTES:
                raise HTTPException(413, "The file is too large when unpacked.")
        slides = Presentation(str(source)).slides
        return [
            slide.notes_slide.notes_text_frame.text.replace("\v", "\n").strip()
            if slide.has_notes_slide and slide.notes_slide.notes_text_frame
            else ""
            for slide in slides
            # LibreOffice leaves hidden slides out, so their notes must go too.
            if slide.element.get("show") not in ("0", "false")
        ]
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(
            422, "It could not be read. It may be damaged or have a password."
        ) from error


def make_pdf(source: Path, profile: Path) -> bytes:
    command = [
        find_libreoffice(),
        f"-env:UserInstallation={profile.as_uri()}",
        "--headless", "--norestore", "--nolockcheck",
        "--convert-to", "pdf:impress_pdf_Export",
        "--outdir", str(source.parent),
        str(source),
    ]
    global converting
    # Its own empty input: sharing the one that run.py waits on would block LibreOffice.
    process = converting = subprocess.Popen(
        command,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        process.wait(TIMEOUT_SECONDS)
    except subprocess.TimeoutExpired:
        stop_with_children(process)
        raise HTTPException(504, "It took too long to convert. Save it as PDF from PowerPoint.")
    result = source.with_suffix(".pdf")
    if not result.exists():
        raise HTTPException(422, "It could not be converted. Save it as PDF from PowerPoint.")
    return result.read_bytes()


def stop_with_children(process: subprocess.Popen) -> None:
    # On Windows, soffice.exe starts a second program that must be stopped as well.
    if sys.platform == "win32":
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)], capture_output=True)
    else:
        process.kill()
    process.wait()
