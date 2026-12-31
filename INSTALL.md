# Install Favor Slides

There are two ways. Most people want the first.

- [Windows program](#windows-program): download one file and open it.
- [From the source code](#from-the-source-code): for developers, and for Mac and Linux.

## Windows program

**You need:** Windows 10 or 11 (64-bit), Google Chrome, a microphone, and about 400 MB of
free space. You do not need administrator rights.

### 1. Download

**[Download FavorSlides.exe](https://github.com/hercules0z/Favor-Slide-/releases/latest/download/FavorSlides.exe)** (about 111 MB)

You can also copy the file to another laptop with a flash drive. It needs no internet.

### 2. Open it

Double-click `FavorSlides.exe`. The first time, Windows may show a blue window that says
“Windows protected your PC”. It appears because the program is new and has no paid
certificate. If you downloaded the file from this page, choose **More info**, then
**Run anyway**.

<details>
<summary>How to check that your file is the original</summary>

Run this in PowerShell, in the folder with the file:

```powershell
Get-FileHash .\FavorSlides.exe
```

The result must be the same as the SHA-256 on the
[release page](https://github.com/hercules0z/Favor-Slide-/releases/latest).
</details>

The first start unpacks the app, which can take up to a minute. Then Favor Slides opens in
your browser, at `http://localhost:4321`. An icon beside the clock shows that it is running.

### 3. Add LibreOffice, for PowerPoint files

PDF files work at once. To upload PowerPoint files, install
[LibreOffice](https://www.libreoffice.org/download/), which is free. Without it, save your
slides as PDF from PowerPoint and upload that.

### 4. Try your voice

1. Upload a presentation under **My slides**.
2. Open **Voice check**, turn on the microphone, and allow it when the browser asks.
3. If Favor mishears you, open **Train my voice**. It takes about three minutes.
4. Open **Present** and choose your slides. Drag the projector window to the projector and
   click it to fill the screen.

### Every day

- **Open it again:** double-click `FavorSlides.exe`, or the icon beside the clock.
- **Close it:** right-click the icon beside the clock and choose **Quit**. The icon may be
  behind the small arrow.
- **Update:** quit, download the new file, and open it. Your presentations stay.
- **Remove:** quit, then delete `FavorSlides.exe` and the folder `%LOCALAPPDATA%\Favor Slides`.
  Your presentations are kept by the browser. Remove them first under **My slides**, or
  clear the browser’s data for `localhost`.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| “Favor Slides could not start” and a port | Another program uses port 4321. Restart the laptop and open Favor Slides first |
| The microphone is blocked | Click the icon beside the web address and allow the microphone |
| Commands are missed | Move closer to the microphone, then use **Voice check** and **Train my voice** |
| The projector window does not open | Allow pop-ups for the page, or choose **Open projector window** |
| “PowerPoint files need LibreOffice” | Install LibreOffice, or save the slides as PDF |
| The phone page does not open | Use the same Wi-Fi. If Windows asks about network access for Node.js, allow it. Some school Wi-Fi keeps devices apart: use the phone’s hotspot |
| The phone says the page is not private | This is expected, because the phone talks straight to your laptop. Choose **Advanced**, then continue |

Still stuck? [Open an issue](https://github.com/hercules0z/Favor-Slide-/issues) and describe
what you see. The program’s own notes are in `%LOCALAPPDATA%\Favor Slides\data\log.txt`.

## From the source code

**You need:** [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22.12 or newer,
[Python](https://www.python.org) 3.10 or newer, Google Chrome, and LibreOffice for
PowerPoint files. It was tested on Windows 11. Control of PowerPoint works only on Windows.

```
git clone https://github.com/hercules0z/Favor-Slide-
cd Favor-Slide-/app
npm install
npm start
```

The first start prepares the PowerPoint converter and needs internet. Then open
`http://localhost:4321` in Chrome. Press Ctrl+C to stop.

To get a newer version, run `git pull`, `npm install` and `npm start` again.

To build the Windows program yourself, on Windows, run `npm run build:exe`. The result is
`windows-app/out/FavorSlides.exe`.
