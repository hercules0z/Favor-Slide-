# Install Favor Slides

There are two ways. Most people want the first.

- [Windows app](#windows-app): download the installer and open it.
- [From the source code](#from-the-source-code): for developers, and for Mac and Linux.

## Windows app

**You need:** Windows 10 or 11 (64-bit), a microphone, and about 1 GB of free space. You do
not need a browser, or administrator rights.

### 1. Download

**[Download FavorSlides-Setup.exe](https://github.com/hercules0z/Favor-Slide-/releases/latest/download/FavorSlides-Setup.exe)** (about 181 MB)

You can also copy the file to another laptop with a flash drive. It needs no internet.

### 2. Install it

Double-click `FavorSlides-Setup.exe`. Windows may show a blue window that says
“Windows protected your PC”. It appears because the app is new and has no paid
certificate. If you downloaded the file from this page, choose **More info**, then
**Run anyway**.

<details>
<summary>How to check that your file is the original</summary>

Run this in PowerShell, in the folder with the file:

```powershell
Get-FileHash .\FavorSlides-Setup.exe
```

The result must be the same as the SHA-256 on the
[release page](https://github.com/hercules0z/Favor-Slide-/releases/latest).
</details>

Favor Slides installs itself, then opens in its own window. It also adds an icon to the
desktop and the Start menu.

### 3. PowerPoint files

With PowerPoint on the laptop, PowerPoint files work at once. Favor Slides uses it quietly
to prepare the slides, and leaves your open presentations alone. PDF files always work.

Without PowerPoint, install [LibreOffice](https://www.libreoffice.org/download/), which is
free, or save your slides as PDF and upload that.

### 4. Try your voice

For French, Spanish, German or Arabic, choose your language at the top right first, then choose
**Download** in the yellow bar. This needs internet once (40 to 104 MB). English needs no
download.

1. Upload a presentation under **My slides**.
2. Open **Voice check** and turn on the microphone.
3. If Favor mishears you, open **Train my voice**. It takes about three minutes.
4. Connect the projector. In Windows, press **Windows + P** and choose **Extend**.
5. Open **Present** and choose your slides. They fill the projector, and your notes stay on
   the laptop. With only one screen, the slides open in a second window.

### Every day

- **Open it:** use the Favor Slides icon on the desktop or in the Start menu.
- **Close it:** close the window.
- **Update:** a blue bar shows when a newer version is ready. Choose **Update now**, then
  **Restart now**. Only the changed files are collected, usually a few MB. You can also choose
  **Check for updates** at the end of the first page. If the bar says **Download**, that version
  needs the full installer: download it, close Favor Slides, then open the file. Your
  presentations stay. **Not now** hides the bar for a week. Versions before 0.9.0 need
  [the newest installer](https://github.com/hercules0z/Favor-Slide-/releases/latest/download/FavorSlides-Setup.exe)
  once.
- **Remove:** in Windows, open **Settings**, **Apps**, **Installed apps**, and uninstall
  Favor Slides. Your presentations stay in `%APPDATA%\Favor Slides`, in case you install it
  again. Delete that folder to remove them too.

### If you used `FavorSlides.exe` or the browser before

Your presentations there do not move by themselves. Upload them again, or choose
**Save to a file** beside each one there, and open that file here.
If you have the old `FavorSlides.exe`, quit it from its icon beside the clock, then delete it
and the folder `%LOCALAPPDATA%\Favor Slides`.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| “Favor Slides could not start” and a port | Another program uses that port. Restart the laptop and open Favor Slides first |
| The microphone is blocked | In Windows, open **Settings**, **Privacy & security**, **Microphone**, and allow desktop apps |
| The camera is blocked | In Windows, open **Settings**, **Privacy & security**, **Camera**, and allow desktop apps |
| The voice download did not finish | Check the internet and choose **Download** again |
| Commands are missed | Move closer to the microphone, then use **Voice check** and **Train my voice** |
| The projector shows the laptop’s screen | Press **Windows + P** and choose **Extend**, then start the show again |
| “This laptop needs PowerPoint, or LibreOffice” | Install LibreOffice, or save the slides as PDF |
| The phone page does not open | Use the same Wi-Fi. If Windows asks about network access for Favor Slides, allow it. Some school Wi-Fi keeps devices apart: use the phone’s hotspot |
| The phone says the page is not private | This is expected, because the phone talks straight to your laptop. Choose **Advanced**, then continue |

Still stuck? [Open an issue](https://github.com/hercules0z/Favor-Slide-/issues) and describe
what you see.

## From the source code

**You need:** [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22.12 or newer,
[Python](https://www.python.org) 3.10 or newer, Google Chrome, and PowerPoint or LibreOffice for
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

To build the Windows app yourself, on Windows, run `npm install` in `windows-app`, then
`npm run build:desktop` in `app`. The result is `windows-app/out/FavorSlides-Setup.exe`.
