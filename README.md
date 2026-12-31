# Favor Slides

Move your slides with your voice: say “Hey Favor, next slide”. Works with PowerPoint
and PDF files, and without internet.

- Voice commands for moving, finding a slide by topic, a black screen and timers
- **Train my voice**, for when Favor mishears you
- Your phone as a wireless microphone and remote
- Control of PowerPoint itself on Windows, so animations and videos are kept
- Sound is never saved, and with offline listening it never leaves your devices

## Start

You need Chrome, Node.js, Python 3.10 or newer, and LibreOffice (for PowerPoint files).

```
cd app
npm install
npm start
```

See [app/README.md](app/README.md) for everything else.

| Folder | What it holds |
| --- | --- |
| `app` | The app, its local server and its tests |
| `converter` | Turns PowerPoint files into slides |
| `powerpoint-helper` | Controls PowerPoint on Windows |
