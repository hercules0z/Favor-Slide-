# Favor Slides product specification

Dec 31, 2026 · @Jeremiah

Favor Slides lets a presenter upload a presentation and control it by voice: say “Hey Favor, next slide” and the slide moves. It is built for teachers, pastors and trainers, starting in Liberia, where the internet is not always available.

## The problem and who it is for

Presenters lose the room when they walk back to the laptop to change a slide. A clicker solves that only while someone has one, keeps it charged and has a free hand.

Favor Slides replaces the clicker with the presenter’s own voice. It has three main groups of users:

- **Teachers and lecturers**, who write on the board and move around the class.
- **Pastors and church speakers**, who hold a microphone or a Bible while they speak.
- **Trainers and business presenters**, including people who cannot easily use a clicker or keyboard.

Other voice tools for slides already exist. Favor Slides aims to be different in three ways: it works without internet, it is tested with Liberian and West African speakers, and it ignores normal speech.

## How a presentation works

1. The presenter opens Favor Slides and uploads a presentation.
2. The app prepares the slides and saves them on the laptop.
3. The presenter does a short voice check to confirm the app hears each command in that room.
4. The clean slide opens on the projector. The laptop shows the slide, the next slide, notes and a timer.
5. The presenter says “Hey Favor, next slide”. The slide moves, and a yellow bar on the laptop shows what the app heard.
6. If the voice fails, the presenter uses the Back and Next buttons or the keyboard. These always work.

## Voice commands

Every command starts with “Hey Favor”. The app acts only when it hears that phrase followed by a command from this list.

| Say “Hey Favor” and then | Also accepted | What happens | Version |
| --- | --- | --- | --- |
| next slide | next, go forward | Moves one slide forward | 1 |
| go back | previous slide, back | Moves one slide back | 1 |
| go to slide 5 | slide 5, open slide 5 | Jumps to that slide number | 1 |
| black screen | hide the screen | Turns the projector view black | 2 |
| resume | show the slide | Brings the slide back | 2 |
| first slide / last slide | go to the start / the end | Jumps to the start or end | 2 |
| start a 5-minute timer | 5-minute timer | Shows a countdown | 3 |
| show the slide about firewalls | find firewalls | Finds the slide by its words and opens it | 3 |

The listener follows these rules:

- “On the next slide we will see...” does nothing, because “Hey Favor” was not said.
- “Hey Favor” with no command does nothing after 3 seconds.
- A slide number that does not exist does nothing on the projector. The laptop shows “There is no slide 40”.
- If a topic search finds several slides, the laptop lists them and the projector does not change until the presenter picks one.
- The presenter can mute listening at any time and can change the wake phrase.

## Features by version

### Version 1: prove the voice works

- Upload a PDF and present it full screen.
- Two views: a clean slide for the projector and a control view for the laptop.
- Three voice commands: next, back and go to a slide number.
- A bar that shows what the app heard and what it did.
- Back and Next buttons, keyboard control and a microphone on/off button.

Version 1 runs in Chrome and may need internet for the listening part.

### Version 2: ready for a real classroom

- Listening works without internet.
- The app installs on the laptop and opens offline.
- PowerPoint (.pptx) upload, with speaker notes.
- Black screen, resume, first slide and last slide.
- A timer, a preview of the next slide and a list of saved presentations.
- A voice check that tests each command and adjusts how sensitive the listening is.

The voice check adjusts settings. It does not train a new speech model on the presenter’s voice.

### Version 3: go further than a clicker

- Find a slide by its topic.
- Use a phone as a wireless microphone and remote.
- Start timers by voice.
- A Windows helper that controls PowerPoint itself, so animations and videos are kept.
- Optional accounts to move presentations between laptops.

### Not in the plan

Favor Slides does not create or edit slides, and it does not record lectures.

## Screens

The app has five main screens, drawn in the [Favor Slides screen designs](https://claude.ai/artifact/5PyMeQ3LtjT5QWHNCrY8uR).

| Screen | What it is for | Main parts | Version |
| --- | --- | --- | --- |
| Home | Upload and choose a presentation | Upload box, saved presentations, command list | 1 (saved list in 2) |
| Presenter view | Run the talk from the laptop | Current slide, what was heard, Back and Next; notes, timer and next slide from version 2 | 1 |
| Projector view | What the audience sees | The slide and a small sign that a command worked | 1 |
| Voice check | Test the microphone and commands | Phrase to say, result for each command, wake phrase | 2 |
| Phone | Microphone and remote in the hand | Mute, Back, Next, Black screen | 3 |

## How the parts fit together

The speech engine is a separate part, so it can be replaced without changing the rest of the app. Dashed boxes come after version 1.

![Diagram: From version 2, only file conversion needs a server (Favor Slides architecture)](images/chart-24547136d2ec3a8f.png)

+ On the presenter’s laptop
  + Microphone · Built in, or plugged in · Audio is never saved
  + Speech engine · Turns speech into words · V1: browser’s own service · V2: offline model
  + Command reader · Needs “Hey Favor” and a known command · Ignores everything else
  + Slide controller (highlighted) · Knows the current slide · Keeps both views in step
  + Presenter view · Slide, notes and timer · What was heard · Back and Next buttons
  + Projector view · Clean slide for the room
  + Slide library · Slides and notes, saved for use offline
+ Phone (V3) (dashed) · Wireless microphone and remote
+ File converter (V2) (dashed) · Server: PowerPoint to PDF · Deletes the file after
+ Microphone → Speech engine
+ Speech engine → Command reader
+ Command reader → Slide controller
+ Slide controller → Presenter view
+ Slide controller → Projector view
+ Slide library → Slide controller
+ File converter (V2) → Slide library
+ Phone (V3) → Microphone

## Tech stack

Favor Slides is a web app, so one build works on Windows, Mac and Chromebook. Versions 1 and 2 need no database and no user accounts.

| Part | Choice | Why | Version |
| --- | --- | --- | --- |
| App | TypeScript, React, Vite | Widely known, so students and new developers can help | 1 |
| Showing slides | PDF.js | Draws PDF pages inside the browser | 1 |
| Two views in step | Browser BroadcastChannel | Links the laptop and projector windows without a server | 1 |
| Speech, first test | Web Speech API in Chrome | Nothing to install, so it is the fastest way to test the idea | 1 |
| Speech, offline | sherpa-onnx or Vosk, chosen by test | Both can run on the laptop without internet | 2 |
| Saved slides | IndexedDB | Keeps files on the laptop, inside the browser | 2 |
| Offline app | Progressive web app with a service worker | Installs like a normal app and opens without internet | 2 |
| PowerPoint files | Python, FastAPI and LibreOffice on a small server | Converts .pptx to PDF | 2 |
| Speaker notes | python-pptx | Reads the notes from the PowerPoint file | 2 |
| Phone link | WebRTC | Sends sound from the phone to the laptop | 3 |
| Windows helper | C# with PowerPoint automation | Controls PowerPoint and keeps animations | 3 |
| Testing | Vitest, Playwright and recorded voices | Checks the code, the screens and the listening | 1 |
| Hosting | Static web hosting with HTTPS; GitHub for code | Browsers allow the microphone only on secure pages | 1 |

### Choosing the speech engine

Version 1 uses the browser’s own recognition. By default, some browsers [send the audio to a web service](https://developer.mozilla.org/docs/Web/API/SpeechRecognition), so it needs internet. An on-device setting exists, but browser support is limited.

Version 2 compares two free offline engines on the same recordings:

- **sherpa-onnx keyword spotting** listens only for phrases we give it. [New phrases need no retraining](https://k2-fsa.github.io/sherpa/onnx/kws/index.html), and each has its own sensitivity setting. This is the first choice to test.
- **Vosk** turns all speech into text. Its [small US English model is about 40 MB](https://alphacephei.com/vosk/models) under the Apache 2.0 licence.

The engine that performs better with Liberian speakers wins. Published scores do not answer that question, so we must record and test.

## Quality targets and privacy

The voice must be right at least 95 times in 100, or presenters will go back to the clicker. These are proposed targets, to be adjusted after the first classroom test.

| What we measure | Target for version 2 |
| --- | --- |
| Commands heard correctly | At least 95 in 100 |
| Slides that move by mistake | No more than 1 in a 60-minute talk |
| Time from end of command to slide change | Under 1 second |
| Works without internet | Everything except converting a new PowerPoint file |
| Laptop needed | 4 GB of memory, with a normal built-in microphone |

### Privacy rules

- The app never saves sound.
- In version 1, Chrome may send sound to its speech service. The app must say so before it turns the microphone on.
- From version 2, sound stays on the laptop.
- PDF files never leave the laptop.
- PowerPoint files go to the converter over a secure connection and are deleted as soon as the PDF is returned.
- Recordings used for testing need each speaker’s written consent.

## Build plan

Each stage has a test. The next stage starts only when the test passes.

1. **Build version 1.** Passes when one presenter gives a full practice talk by voice and uses the buttons fewer than 3 times.
2. **Record real voices.** At least 10 Liberian speakers say every command, in a quiet room and in a noisy one. Passes when all recordings are labelled and have consent.
3. **Choose the offline engine.** Run both engines on the recordings. Passes when one reaches the accuracy targets.
4. **Build version 2.** Passes when the app runs a full lecture with the internet switched off.
5. **Pilot.** Five presenters use it for real, with at least one lecture and one church service. Passes when most of them choose to use it again.
6. **Build version 3.** Start with the feature the pilot users ask for most.

If neither engine passes stage 3, the fallback is a shorter command list or a model tuned on the recordings.

## Risks and open decisions

| Risk | What we do about it |
| --- | --- |
| The engine mishears Liberian accents | Record local speakers early and choose the engine from those results |
| “Favor” is common in church speech | Require “Hey Favor” plus a known command, and test on recorded sermons |
| Room noise or loudspeakers confuse the microphone | Test in real rooms; support plug-in and, later, phone microphones |
| Converted PowerPoint slides look different or lose animations | Show a preview after upload; suggest saving as PDF from PowerPoint |
| Similar tools already exist | Compete on offline use, local voices and easy setup |

### Decisions still needed

- [ ] Will the app be free, paid, or free with a paid plan?
- [ ] Is it a TechDefense product, a university project or a personal one?
- [ ] Is it acceptable to send PowerPoint files to a server for conversion, or should version 2 accept only PDF?
- [ ] Who builds it, and who pays for the converter server?
- [ ] Which lecturers and churches will join the pilot?
- [ ] Is the name “Favor Slides” free to register, along with a web address?

## Sources

- [MDN: SpeechRecognition](https://developer.mozilla.org/docs/Web/API/SpeechRecognition), on browser speech recognition and where the audio goes
- [sherpa-onnx: Keyword spotting](https://k2-fsa.github.io/sherpa/onnx/kws/index.html), on custom phrases and sensitivity settings
- [Vosk: Models](https://alphacephei.com/vosk/models), on model sizes and licences
