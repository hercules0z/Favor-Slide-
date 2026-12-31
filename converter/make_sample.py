"""Makes the PowerPoint sample, with speaker notes, for trying the app and for the tests."""

from pathlib import Path

from pptx import Presentation

SLIDES = [
    ("Network security basics", ["CSE 102"], "Welcome everyone. Ask who has had an account hacked before."),
    ("What are we protecting?", ["Data", "Devices", "People"], "Start with people. Most attacks begin with a message, not a machine."),
    ("Threats on a campus network", ["Fake login pages", "Shared passwords", "Infected flash drives"], "Ask the class for an example of each one before explaining."),
    ("Firewalls", ["Check traffic going in and out", "Follow the rules you write", "Block what the rules do not allow"], "Use the school gate as the example: the guard checks each person against a list."),
    ("Passwords that hold up", ["Long beats complicated", "One password for each account", "Turn on two-step sign-in"], "Do not ask students to say their real passwords."),
    ("Questions?", ["Next class: wireless security"], "Leave five minutes. Remind them about the assignment."),
]

deck = Presentation()
deck.slide_width, deck.slide_height = 12192000, 6858000
for title, points, note in SLIDES:
    slide = deck.slides.add_slide(deck.slide_layouts[1])
    for shape, top, height in zip(slide.placeholders, (500000, 2100000), (1300000, 4000000)):
        shape.left, shape.top, shape.width, shape.height = 838200, top, 10515600, height
    slide.shapes.title.text = title
    slide.placeholders[1].text = "\n".join(points)
    slide.notes_slide.notes_text_frame.text = note
deck.save(Path(__file__).parent.parent / "app" / "samples" / "Network security basics.pptx")
