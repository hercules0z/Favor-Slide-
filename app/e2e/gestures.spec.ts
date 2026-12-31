import { expect, test, type Page } from '@playwright/test';

const HANDS = { open: '\u{1F590}', up: '\u{1F44D}', down: '\u{1F44E}', fist: '\u{270A}' };
type Shown = keyof typeof HANDS | null;

declare global {
  interface Window {
    hand: { sign: string | null; tone: string; x: number; room: string };
    camera?: MediaStream;
  }
}

/** A pretend camera that shows the hand signs of the Windows emoji font. No person is needed. */
async function openShow(page: Page, tone = '\u{1F3FF}') {
  await page.addInitScript((tone) => {
    localStorage['favor-slides-settings'] = JSON.stringify({ voiceChecked: true });
    window.hand = { sign: null, tone, x: 320, room: '#c9ced2' };
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      if (!wanted?.video) return real(wanted);
      const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
      const pen = canvas.getContext('2d')!;
      setInterval(() => {
        pen.filter = 'none';
        pen.fillStyle = window.hand.room;
        pen.fillRect(0, 0, 640, 480);
        if (!window.hand.sign) return;
        // As soft as a camera picture.
        pen.filter = 'blur(3px)';
        pen.font = '150px "Segoe UI Emoji"';
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        pen.fillText(window.hand.sign + window.hand.tone, window.hand.x, 240);
      }, 50);
      return (window.camera = canvas.captureStream(20));
    };
  }, tone);
  await page.goto('/');
  await page.getByLabel('Presentation file').setInputFiles('samples/Network security basics.pdf');
  await page.getByRole('button', { name: 'Present Network security basics' }).click();
  await expect(page.locator('.current-slide canvas[data-slide="1"]')).toBeVisible();
}

const show = (page: Page, sign: Shown) =>
  page.evaluate((sign) => void (window.hand.sign = sign), sign && HANDS[sign]);
const status = (page: Page) => page.getByRole('status');

async function turnOn(page: Page) {
  await page.getByRole('button', { name: 'Turn on camera' }).click();
  await expect(page.getByText('No hand seen. Hold it up closer, with light on it.')).toBeVisible({ timeout: 20_000 });
}

async function makeSign(page: Page, sign: Shown) {
  await show(page, 'open');
  await expect(page.getByText('Open hand seen. Now make a sign.')).toBeVisible({ timeout: 10_000 });
  await show(page, sign);
}

test('hand signs move the slides, and nothing leaves the laptop', async ({ page, context }, info) => {
  test.setTimeout(60_000);
  const hosts = new Set<string>();
  context.on('request', (request) => hosts.add(new URL(request.url()).host));
  await openShow(page);
  await turnOn(page);
  await makeSign(page, 'up');
  await expect(status(page)).toContainText('Moved to slide 2');
  // One open hand gives one command, also when the thumb stays up.
  await page.waitForTimeout(2000);
  await expect(page.getByRole('heading', { name: 'Slide 2 of 6' })).toBeVisible();

  await makeSign(page, null);
  // The presenter must see the camera and its messages without scrolling.
  await expect(page.locator('.camera-state')).toBeInViewport({ ratio: 1 });
  await page.locator('.camera').screenshot({ path: 'test-results/camera.png' });
  await page.screenshot({ path: 'test-results/gestures.png', fullPage: true });
  await expect(status(page)).toContainText('No sign seen', { timeout: 12_000 });
  await makeSign(page, 'fist');
  await expect(status(page)).toContainText('Screen is black');
  await makeSign(page, 'fist');
  await expect(status(page)).toContainText('Back on slide 2');
  await makeSign(page, 'down');
  await expect(status(page)).toContainText('Moved to slide 1');

  // The browser itself keeps the program that sees the pictures from reaching anyone else.
  const watcher = page.workers().find((worker) => worker.url().includes('gestures'))!;
  expect(await watcher.evaluate(() => fetch('http://127.0.0.1:4173/').then(() => 'sent', () => 'refused'))).toBe('refused');
  expect([...hosts].filter((host) => !host.startsWith('localhost:') && host !== '')).toEqual([]);
  info.annotations.push({ type: 'hosts', description: [...hosts].join() });

  await page.getByRole('button', { name: 'Turn off camera' }).click();
  expect(await page.evaluate(() => window.camera!.getTracks().every((track) => track.readyState === 'ended'))).toBe(true);
  await expect(page.locator('.camera video')).toBeHidden();
});

for (const [name, tone] of [['light', '\u{1F3FC}'], ['medium', '\u{1F3FD}']]) {
  test(`a ${name} hand is understood too`, async ({ page }) => {
    test.setTimeout(60_000);
    await openShow(page, tone);
    await turnOn(page);
    await makeSign(page, 'up');
    await expect(status(page)).toContainText('Moved to slide 2');
    await makeSign(page, 'down');
    await expect(status(page)).toContainText('Moved to slide 1');
    await makeSign(page, 'fist');
    await expect(status(page)).toContainText('Screen is black');
  });
}

test('an open hand with the fingers together is understood', async ({ page }) => {
  test.setTimeout(60_000);
  await openShow(page);
  await turnOn(page);
  await page.evaluate(() => void (window.hand.sign = '\u{270B}'));
  await expect(page.getByText('Open hand seen. Now make a sign.')).toBeVisible({ timeout: 10_000 });
  await show(page, 'up');
  await expect(status(page)).toContainText('Moved to slide 2');
});

test('a dark room is explained', async ({ page }) => {
  await openShow(page);
  await turnOn(page);
  await page.evaluate(() => void (window.hand.room = '#0a0a0a'));
  await expect(page.getByText('Too dark to see your hand.')).toBeVisible();
  await page.evaluate(() => void (window.hand.room = '#c9ced2'));
  await expect(page.getByText('No hand seen.')).toBeVisible();
});

test('hands that move while talking do not move the slides', async ({ page }) => {
  test.setTimeout(60_000);
  await openShow(page);
  await turnOn(page);
  await page.evaluate((hands) => {
    let i = 0;
    setInterval(() => {
      i++;
      window.hand.sign = hands[Math.floor(i / 6) % hands.length];
      window.hand.x = 320 + 170 * Math.sin(i / 2);
    }, 100);
  }, [HANDS.open, HANDS.fist, HANDS.open, HANDS.up, null, HANDS.down] as (string | null)[]);
  await page.waitForTimeout(20_000);
  await expect(status(page)).toContainText('Ready');
  await expect(page.getByRole('heading', { name: 'Slide 1 of 6' })).toBeVisible();
});

test('the camera goes off with the show, and problems are explained', async ({ page }) => {
  await openShow(page);
  await turnOn(page);
  await page.getByRole('button', { name: 'End show' }).click();
  expect(await page.evaluate(() => window.camera!.getTracks().every((track) => track.readyState === 'ended'))).toBe(true);

  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotFoundError'));
  });
  await page.getByRole('button', { name: 'Present Network security basics' }).click();
  await page.getByRole('button', { name: 'Turn on camera' }).click();
  await expect(page.getByRole('alert')).toContainText('No camera was found');
});
