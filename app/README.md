# Favor Slides

Upload a PowerPoint or PDF and move the slides with your voice: “Hey Favor, next
slide”. This is version 3 of the product specification. It works without internet.

## Run it

You need Chrome, Node.js, Python 3.10 or newer, and PowerPoint or LibreOffice (for
PowerPoint files). PowerPoint is used first, because the slides then look as they were made.

```
npm install
npm start
```

This opens http://localhost:4321 in Chrome. The first start sets up the PowerPoint
converter and needs internet. When the page says “Ready to use without internet”,
the app also opens with the internet, or even this program, switched off. Only
converting a new PowerPoint file needs this program running.

To install it like a normal app, use the install icon in Chrome’s address bar.

`samples/` has a PowerPoint and a PDF to try.

## Voice commands

Say “Hey Favor” and then: next slide, go back, go to slide 5, first slide, last
slide, black screen, resume, start a 5-minute timer, stop the timer, show the slide
about firewalls (or: find firewalls).

Searching uses the words on the slides. If several slides fit, the laptop lists them
and the projector waits. By voice, it knows only words in the speech model, so use
the Find box for unusual names.

Keys: arrows, Space, Page Up / Page Down, Home, End, and B for a black screen.

## PowerPoint files

The converter in `../converter` starts the helper in `../powerpoint-helper`, which opens a copy
of the file in PowerPoint, without a window, and saves it as PDF. When there is no PowerPoint,
or it does not answer in 75 seconds, LibreOffice does the work.

## Languages

`src/languages` has the menus (`fr-menu.ts`) and the spoken commands (`fr.ts`) of each
language. English texts are the keys of the other menus, and `npm test` fails when a text is
missing. The spoken commands may use only words that the speech model knows.

English is part of the app. The local server downloads the other speech models when the
presenter asks, checks them, and keeps them in `.voices`. The addresses and checksums are in
`scripts/languages.mjs`. French, Spanish and German come from the release `voices-1` of this
repository, made with `scripts/pack-voice.py`. Arabic comes straight from alphacephei.com,
because no licence is stated for that file.

## Updates

When the app opens and there is internet, the local server asks GitHub for the address of the
newest installer (`scripts/updates.mjs`). It sends nothing about the presenter or the
slides. A newer version shows a blue bar, but never during a show, and nothing is installed by
itself. Set `FAVOR_UPDATES` to `off` to turn the check off.

For a new version, raise `version` in `package.json`, build the installer, and publish it as
`FavorSlides-Setup.exe` in a release named `v` and the version, marked as the latest.

The Windows app can update itself. A release has two more files, which the build makes: a list
of all program files with their checksums (`FavorSlides-Files.json`), and their contents
(`FavorSlides-Files.bin`). The app collects only the parts that are different
(`scripts/program-files.mjs`) and puts the new version in its own folder, beside the old one.
`windows-app/boot.mjs` starts the newest version, and goes back when it cannot start.

Upload both files with every release. Without them, or when Electron or `boot.mjs` changed, the
app offers the installer. After a change to `boot.mjs`, raise `BOOT` in `program-files.mjs`.
The files are as safe as the GitHub account that publishes them: they have no signature of
their own. Test updates with `desktop-update.spec.ts`.

## Train my voice

If Favor mishears you, open **Train my voice** and say each command two or three times.
The speech engine itself does not change. Instead, Favor remembers the words that the
engine writes when you speak, and then plays your tries again to check that this helps.
Only those words are kept, never the sound. Training belongs to one laptop and one wake
phrase, and works only with listening on the laptop.

## Hand signs (trial)

In a show, choose **Turn on camera**. Hold up an open hand for one second, then show a thumb
up (next), a thumb down (back) or a closed fist (black screen, or back to the slide). Like
“Hey Favor”, the open hand keeps normal movements from changing the slides.

MediaPipe reads the signs on the laptop (`public/gestures/worker.js`), and
`src/core/gestureReader.ts` has the rules. Pictures are never saved or sent. MediaPipe itself
would send usage reports to Google. `scripts/copy-gesture-assets.mjs` takes that out, and
stops the build if a new version does it in another way.

MediaPipe often misses a clear open hand, so `public/gestures/shape.js` also checks for straight
fingers. It was measured with one presenter's hand. It needs light on the hand, so try it in your
room first.

## Use a phone

In a show, choose **Connect a phone** and point the phone’s camera at the code. The
phone must be on the same Wi-Fi, or the laptop on the phone’s hotspot. No internet is
needed. Allow access if Windows Firewall asks.

The phone warns that the page is not private, because the laptop makes its own
certificate. The code holds a secret that changes every time, one phone can join, and
the laptop stops listening for phones when you disconnect or end the show.

## Present in PowerPoint

This keeps animations and videos, and needs Windows with PowerPoint. Open the file in
PowerPoint, then choose **Present in PowerPoint** in the app. Voice timers show only on
the laptop there.

## Move a presentation to another laptop

Choose **Save to a file** under a presentation, carry the `.favor` file over, and open
it there with **Choose a file**. Notes come along.

## Test with real voices

Put recordings in a folder with a `labels.csv`:

```
file,said
ama-01.wav,next slide
ama-02.wav,go to slide 12
sermon-01.wav,none
```

To test searching, add a `slides.txt` with the words of the slides.
Use `none` for normal speech, where nothing should happen. Then run:

```
npm run voice-test -- "C:\path\to\folder"
```

For another language, download its voice in the app first, then add `fr`, `es`, `de` or `ar`.

It prints each mistake and the share of commands heard correctly. The target is 95%.
Every speaker must give written consent, and recordings should not be kept in this folder.

## Check the code

```
npm test                          # voice rules and slide rules
npm run test:e2e                  # the whole app in Chrome, also with the server off
cd ../converter
.venv\Scripts\python -m unittest  # the PowerPoint converter
```

To build and test the Windows app (run `npm install` in `../windows-app` first):

```
npm run build:desktop
$env:FAVOR_DESKTOP = '1'; npx playwright test desktop.spec
```

`npm run screenshots` takes the pictures for the guides again.

To test PowerPoint control, open `samples/Network security basics.pptx` in PowerPoint,
add an animation to the text on slide 2, and run:

```
$env:FAVOR_POWERPOINT = '1'; npx playwright test powerpoint
```

`npm run dev` runs the development version, which shows code changes at once. The phone
and PowerPoint control work only with `npm start`.

The French test sound was made with [Piper](https://github.com/OHF-Voice/piper1-gpl) and its
voice `fr_FR-siwis-medium`, from the SIWIS recordings (CC BY 4.0).

## Put it online

`npm run build` makes `dist/`. Upload it to any static host with HTTPS. PowerPoint
upload also needs the converter on a server with LibreOffice. Build with
`VITE_CONVERTER_URL` set to its `/api/convert` address, and run it with
`FAVOR_ORIGINS` set to the app’s address. Add a limit on who can use it first: it
has no sign-in and no rate limit.

## Where things are

| Folder | What it does |
| --- | --- |
| `src/speech` | Speech engines. `VoskEngine.ts` listens offline, `grammar.ts` lists what it listens for |
| `src/languages` | Menus and spoken commands in five languages |
| `src/core` | Command reader, its timing rules, and the slide controller |
| `src/library` | Saved presentations and PowerPoint upload |
| `src/pdf` | Opens and draws PDF files |
| `src/show` | Projector link, keyboard, timer and microphone wiring |
| `src/phone` | The phone page, and the laptop’s side of the phone link |
| `src/screens` | Home, Voice check, Presenter and Projector screens |
| `public/gestures` | Reads hand signs. Model: MediaPipe gesture recognizer, Apache 2.0, from Google |
| `public/vosk` | Speech model: vosk-model-small-en-us-0.15, Apache 2.0, from alphacephei.com |
| `scripts` | The local server: phone link, PowerPoint link, start and test commands |
| `../powerpoint-helper` | Windows program that controls PowerPoint |
| `../converter` | PowerPoint to PDF, with speaker notes |
