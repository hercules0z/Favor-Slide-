"""Run with: python -m unittest, in this folder. Needs LibreOffice."""

import base64
import io
import tempfile
import unittest
from pathlib import Path

from converter import app, find_libreoffice
from fastapi.testclient import TestClient
from pptx import Presentation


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
    def test_makes_pdf_with_matching_notes_and_deletes_the_file(self):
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
