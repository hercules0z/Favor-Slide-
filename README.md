# Favor Slides

Move your slides with your voice: say **“Hey Favor, next slide”**. It works with PowerPoint
and PDF files, and without internet.

### [⬇ Download for Windows](https://github.com/hercules0z/Favor-Slide-/releases/latest/download/FavorSlides-Setup.exe)

A desktop app for Windows 10 and 11 (about 181 MB). No administrator rights needed.
See the **[installation guide](INSTALL.md)** for the first start, updates and help.

![The presenter’s screen, after a voice command moved the slide](docs/screenshots/presenting.png)

## What it does

- **Voice commands** for moving, finding a slide by its topic, a black screen and timers
- **Five languages:** English, French, Spanish, German and Arabic, for the menus and the voice
  commands
- **Works without internet.** Listening happens on the laptop, and sound is never saved
- **Train my voice**, for when Favor mishears you
- **Updates with one button**, a few MB at a time, and only when you choose
- **Hand signs (trial):** move the slides with your hand in front of the laptop’s camera.
  Pictures stay on the laptop and are never saved
- **Your phone** as a wireless microphone and remote
- **PowerPoint control** on Windows, so animations and videos are kept
- **Speaker notes and the next slide** on your laptop, clean slides on the projector

## What you can say

| Say “Hey Favor” and then | What happens |
| --- | --- |
| next slide, go back | Moves one slide |
| go to slide 5, first slide, last slide | Jumps to a slide |
| show the slide about firewalls | Finds a slide by its words |
| black screen, resume | Hides and shows the slide |
| start a 5-minute timer, stop the timer | Shows a countdown |

### In other languages

Choose the language at the top of the app. The menus change at once, and Arabic runs from
right to left. For voice commands, choose **Download** once. After that they work without
internet too.

| | Say | Next slide | Go to a slide | Black screen | Download |
| --- | --- | --- | --- | --- | --- |
| **Français** | Dis Favor | diapo suivante | va à la diapo 5 | écran noir | 42 MB |
| **Español** | Oye Favor | siguiente diapositiva | ve a la diapositiva 5 | pantalla negra | 40 MB |
| **Deutsch** | Okay Favor | nächste Folie | gehe zu Folie 5 | schwarzer Bildschirm | 47 MB |
| **العربية** | مرحبا فيفر | الشريحة التالية | اذهب إلى الشريحة 5 | شاشة سوداء | 104 MB |

The app shows every command in your language. These languages are new: they were tested only
with computer voices, and native speakers have not checked the texts yet. If something sounds
wrong, please [tell us](https://github.com/hercules0z/Favor-Slide-/issues).

![The presenter’s screen in Arabic](docs/screenshots/arabic.png)

## Screenshots

**My slides:** upload and keep your presentations.

![My slides](docs/screenshots/my-slides.png)

**Voice check:** try the commands in a new room.

![Voice check](docs/screenshots/voice-check.png)

**Train my voice:** Favor learns how you sound.

![Train my voice](docs/screenshots/train-my-voice.png)

**Present:** choose your slides and start.

![Present](docs/screenshots/present.png)

**On the projector and on your phone**

<img src="docs/screenshots/projector.png" alt="The projector shows only the slide" width="66%"> <img src="docs/screenshots/phone.png" alt="The phone as microphone and remote" width="26%">

## For developers

Start with [From the source code](INSTALL.md#from-the-source-code), then see
[app/README.md](app/README.md) for tests and how the code is arranged.

| Folder | What it holds |
| --- | --- |
| `app` | The app, its local server and its tests |
| `converter` | Turns PowerPoint files into slides |
| `powerpoint-helper` | Controls PowerPoint on Windows |
| `windows-app` | The desktop app for Windows, and its installer |
| [Product specification](Favor%20Slides%20product%20specification/Favor%20Slides%20product%20specification.md) | The plan: who it is for, features and quality targets |
| [Screen designs](Voice%20slide%20app%20screens-project/README.md) | The first designs of the five screens |

[MIT License](LICENSE)
