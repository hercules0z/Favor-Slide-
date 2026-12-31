"""Run with: python -m unittest, in this folder. Tests PowerPoint and LibreOffice where they are installed."""

import base64
import io
import os
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

import converter
from converter import app, find_libreoffice, find_powerpoint
from fastapi.testclient import TestClient
from pptx import Presentation


# app/scripts/converter.mjs builds it and sets this.
os.environ.setdefault(
    "FAVOR_HELPER",
    str(Path(__file__).parent.parent / "powerpoint-helper" / "bin" / "FavorPowerPoint.exe"),
)


def is_powerpoint_open() -> bool:
    tasks = subprocess.run(["tasklist"], capture_output=True, text=True).stdout
    return "POWERPNT.EXE" in tasks.upper()


def make_pptx() -> bytes:
    deck = Presentation()
    for title, note, hidden in [
        ("Welcome", "Ask who has been hacked before.", False),
        ("Hidden", "Secret note", True),
        ("Firewalls", "", False),
        ("Questions", "Leave five minutes.\nThank them.", False),
    ]:
        slide = deck.slides.add_slide(deck.slide_layouts[5])
        slide.shapes.title.text = title
        if note:
            slide.notes_slide.notes_text_frame.text = note
        if hidden:
            slide.element.set("show", "0")
    target = io.BytesIO()
    deck.save(target)
    return target.getvalue()


def leftovers() -> set[Path]:
    return set(Path(tempfile.gettempdir()).glob("favor-*"))


class ConverterTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = cls.enterClassContext(TestClient(app))

    def send(self, content: bytes):
        return self.client.post("/api/convert", files={"file": ("../talk.pptx", content)})

    @unittest.skipIf(find_libreoffice() is None, "LibreOffice is not installed")
    def test_makes_pdf_in_libreoffice(self):
        with mock.patch.object(converter, "find_powerpoint", return_value=None):
            self.check_pdf()

    @unittest.skipIf(find_powerpoint() is None, "PowerPoint is not installed")
    def test_makes_pdf_in_powerpoint_and_leaves_it_as_it_was(self):
        was_open = is_powerpoint_open()
        with mock.patch.object(converter, "find_libreoffice", return_value=None):
            self.check_pdf()
        for _ in range(20):
            if is_powerpoint_open() == was_open:
                break
            time.sleep(0.5)
        self.assertEqual(is_powerpoint_open(), was_open)

    @unittest.skipIf(find_libreoffice() is None, "LibreOffice is not installed")
    def test_libreoffice_helps_when_powerpoint_fails(self):
        # Any program that fails will do as the helper.
        with mock.patch.object(converter, "find_powerpoint", return_value=sys.executable):
            self.check_pdf()

    def test_says_what_is_missing(self):
        with (
            mock.patch.object(converter, "find_powerpoint", return_value=None),
            mock.patch.object(converter, "find_libreoffice", return_value=None),
        ):
            answer = self.send(make_pptx())
        self.assertEqual(answer.status_code, 503)
        self.assertIn("libreoffice.org", answer.json()["detail"])

    def check_pdf(self):
        before = leftovers()
        answer = self.send(make_pptx())
        self.assertEqual(answer.status_code, 200)
        pdf = base64.b64decode(answer.json()["pdf"])
        self.assertTrue(pdf.startswith(b"%PDF"))
        self.assertIn(b"/Count 3", pdf)
        # The hidden slide is left out of both.
        self.assertEqual(
            answer.json()["notes"],
            ["Ask who has been hacked before.", "", "Leave five minutes.\nThank them."],
        )
        self.assertEqual(leftovers(), before)

    def test_explains_a_damaged_file(self):
        answer = self.send(b"not a real file")
        self.assertEqual(answer.status_code, 422)
        self.assertIn("could not be read", answer.json()["detail"])


if __name__ == "__main__":
    unittest.main()
