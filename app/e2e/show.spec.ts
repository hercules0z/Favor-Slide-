import { expect, test, type Page } from '@playwright/test';

const SAMPLE = 'samples/Network security basics.pdf';

/** Uses online listening with a pretend service, so the tests decide what was "heard". */
async function fakeSpeech(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      'favor-slides-settings',
      JSON.stringify({ listening: 'online', voiceChecked: true }),
    );
    class FakeRecognition {
      static current: FakeRecognition | null = null;
      results: { isFinal: boolean; 0: { transcript: string }; length: 1 }[] = [];
      onstart?: () => void;
      onend?: () => void;
      onerror?: (event: { error: string }) => void;
      onresult?: (event: unknown) => void;
      start() {
        FakeRecognition.current = this;
        setTimeout(() => this.onstart?.());
      }
      abort() {
        FakeRecognition.current = null;
      }
    }
    Object.assign(window, {
      SpeechRecognition: FakeRecognition,
      webkitSpeechRecognition: FakeRecognition,
      micIsOn: () => FakeRecognition.current !== null,
      hear: (transcript: string, isFinal = true) => {
        const mic = FakeRecognition.current!;
        const last = mic.results.at(-1);
        if (last && !last.isFinal) mic.results.pop();
        mic.results.push({ isFinal, 0: { transcript }, length: 1 });
        mic.onresult?.({ resultIndex: mic.results.length - 1, results: mic.results });
      },
      failSpeech: (error: string) => {
        const mic = FakeRecognition.current!;
        mic.onerror?.({ error });
        mic.onend?.();
      },
    });
  });
}

const hear = (page: Page, text: string, isFinal = true) =>
  page.evaluate(([t, f]) => (window as any).hear(t, f), [text, isFinal] as const);

const expectSlide = (page: Page, slide: number) =>
  expect(
    page.locator(`:is(.current-slide, .projector) canvas[data-slide="${slide}"]`),
  ).toBeVisible();

async function startShow(page: Page) {
  page.on('pageerror', (error) => {
    throw error;
  });
  await fakeSpeech(page);
  await page.goto('/');
  await page.getByLabel('Presentation file').setInputFiles(SAMPLE);
  await expect(page.getByText('6 slides, PDF')).toBeVisible();
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Present Network security basics' }).click();
  const projector = await popup;
  await expectSlide(page, 1);
  await expectSlide(projector, 1);
  return projector;
}

test('voice moves both views, and normal speech does not', async ({ page }) => {
  const projector = await startShow(page);
  const heard = page.getByRole('status');

  await expect(page.getByText('may send the sound to its speech service')).toBeVisible();
  expect(await page.evaluate(() => (window as any).micIsOn())).toBe(false);
  await page.getByRole('button', { name: 'Turn on microphone' }).click();
  await expect(page.getByRole('heading', { name: 'Say “Hey Favor”' })).toBeVisible();

  await hear(page, 'on the next slide we will see');
  await expect(heard).toContainText('Ignored');
  await expectSlide(projector, 1);

  await hear(page, 'hey favor next slide');
  await expect(heard).toContainText('Moved to slide 2');
  await expectSlide(page, 2);
  await expectSlide(projector, 2);
  await expect(projector.locator('.sign')).toHaveText('Slide 2');
  await expect(projector.locator('.sign')).toBeHidden();

  // A steady guess is enough. The engine does not have to finish first.
  await hear(page, 'hey favor go to slide five', false);
  await expectSlide(projector, 5);
  // The same phrase arriving as final speech must not act again.
  await hear(page, 'hey favor go to slide five');
  await expect(heard).toContainText('Moved to slide 5');

  await hear(page, 'hey favor go back');
  await hear(page, 'hey favor go to slide 40');
  await expect(heard).toContainText('There is no slide 40');
  await expectSlide(projector, 4);

  await hear(page, 'hey favor black screen');
  await expect(projector.locator('.black-screen')).toBeVisible();
  await expect(page.getByText('The audience sees a black screen')).toBeVisible();
  await hear(page, 'hey favor resume');
  await expect(projector.locator('.black-screen')).toBeHidden();
  await expect(heard).toContainText('Back on slide 4');
  await hear(page, 'hey favor last slide');
  await expectSlide(projector, 6);
  await hear(page, 'hey favor first slide');
  await expectSlide(projector, 1);

  await page.getByRole('button', { name: 'Turn off microphone' }).click();
  expect(await page.evaluate(() => (window as any).micIsOn())).toBe(false);
});

test('buttons and keys work without a microphone, from both windows', async ({ page }) => {
  const projector = await startShow(page);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expectSlide(projector, 2);
  await page.getByRole('button', { name: 'Go to slide 6' }).click();
  await expectSlide(projector, 6);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('status')).toContainText('This is the last slide');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expectSlide(projector, 5);

  await projector.keyboard.press('PageUp');
  await expectSlide(page, 4);
  await expectSlide(projector, 4);
});

test('the projector catches up after a reload and closes with the show', async ({ page }) => {
  const projector = await startShow(page);
  await page.keyboard.press('ArrowRight');
  await expectSlide(projector, 2);
  await projector.reload();
  await expectSlide(projector, 2);

  await projector.close();
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open projector window' }).click();
  const again = await popup;
  await expectSlide(again, 2);

  const closed = again.waitForEvent('close');
  await page.getByRole('button', { name: 'End show' }).click();
  await closed;
  await expect(page.getByText('6 slides, PDF')).toBeVisible();
});

test('the laptop slide is redrawn when its window changes size', async ({ page }) => {
  await startShow(page);
  const canvas = page.locator('.current-slide canvas');
  const before = await canvas.evaluate((c: HTMLCanvasElement) => c.width);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await expect.poll(() => canvas.evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(before);
});

test('speech problems are explained, and listening recovers', async ({ page }) => {
  const projector = await startShow(page);
  const turnOn = page.getByRole('button', { name: 'Turn on microphone' });

  await turnOn.click();
  await page.evaluate(() => (window as any).failSpeech('network'));
  await expect(page.getByRole('alert')).toContainText('cannot be reached');
  await page.waitForTimeout(800);
  await hear(page, 'hey favor next slide');
  await expect(page.getByRole('alert')).toBeHidden();
  await expectSlide(projector, 2);

  await page.evaluate(() => (window as any).failSpeech('not-allowed'));
  await expect(page.getByRole('alert')).toContainText('blocked the microphone');
  await expect(turnOn).toBeVisible();
});

test('files that cannot be shown are explained', async ({ page }) => {
  await page.goto('/');
  const input = page.getByLabel('Presentation file');
  const alert = page.getByRole('alert');
  const buffer = Buffer.from('not a real file');
  await input.setInputFiles({ name: 'old.ppt', mimeType: 'application/octet-stream', buffer });
  await expect(alert).toContainText('Save it as .pptx or PDF');
  await input.setInputFiles({ name: 'broken.pdf', mimeType: 'application/pdf', buffer });
  await expect(alert).toContainText('broken.pdf could not be opened');
  await page.route('**/api/convert', (route) => route.abort());
  await input.setInputFiles({ name: 'talk.pptx', mimeType: 'application/octet-stream', buffer });
  await expect(alert).toContainText('converter cannot be reached');
});

test('presentations stay after a reload, until they are removed', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Presentation file').setInputFiles(SAMPLE);
  await expect(page.getByText('6 slides, PDF')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Look through Network' }).click();
  const preview = page.getByRole('dialog');
  await preview.getByRole('button', { name: 'Next' }).click();
  await expect(preview.locator('canvas[data-slide="2"]')).toBeVisible();
  await preview.getByRole('button', { name: 'Close' }).click();

  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Remove Network' }).click();
  await expect(page.getByText('6 slides, PDF')).toBeHidden();
  await page.reload();
  await expect(page.getByText('will show here once you upload')).toBeVisible();
});

test('PowerPoint slides are converted and keep their notes', async ({ page }) => {
  test.setTimeout(90_000);
  await fakeSpeech(page);
  await page.goto('/');
  await page
    .getByLabel('Presentation file')
    .setInputFiles('samples/Network security basics.pptx');
  await expect(page.getByText('6 slides, PowerPoint')).toBeVisible({ timeout: 70_000 });
  await page.screenshot({ path: 'test-results/home.png', fullPage: true });
  await page.getByRole('button', { name: 'Present Network security basics' }).click();
  await expectSlide(page, 1);
  await expect(page.getByText('Ask who has had an account hacked')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Most attacks begin with a message')).toBeVisible();
  await expect(page.locator('.next-slide canvas[data-slide="3"]')).toBeVisible();
  // The timer starts with the first move.
  await expect(page.getByRole('timer')).toHaveText('0:02');
  await page.screenshot({ path: 'test-results/presenter.png', fullPage: true });
});

test('the voice check comes before the first talk', async ({ page }) => {
  await fakeSpeech(page);
  await page.addInitScript(() => {
    if (!sessionStorage.started) {
      localStorage.setItem('favor-slides-settings', JSON.stringify({ listening: 'online' }));
      sessionStorage.started = 'yes';
    }
  });
  await page.goto('/');
  await page.getByLabel('Presentation file').setInputFiles(SAMPLE);
  await page.getByRole('button', { name: 'Present Network security basics' }).click();
  await expect(page.getByRole('heading', { name: '“Hey Favor, next slide”' })).toBeVisible();

  // One word is refused, and the old phrase stays.
  const wake = page.getByLabel('What you say before a command');
  await wake.fill('Favor');
  await expect(page.getByText('Use at least two words')).toBeVisible();
  await wake.fill('Okay slides');

  await page.getByRole('button', { name: 'Turn on microphone' }).click();
  await expect(page.getByRole('button', { name: 'Skip this one' })).toBeVisible();
  await hear(page, 'okay slides go back');
  await expect(page.getByRole('status')).toContainText('Favor heard “go back”');
  await hear(page, 'okay slides next slide');
  await expect(page.getByRole('heading', { name: '1 of 9 heard' })).toBeVisible();
  await page.screenshot({ path: 'test-results/check.png', fullPage: true });
  for (const say of ['go back', 'black screen', 'resume', 'go to slide 5', 'last slide', 'first slide', 'start a 5-minute timer', 'stop the timer']) {
    await hear(page, `okay slides ${say}`);
  }
  await expect(page.getByRole('heading', { name: 'You are ready' })).toBeVisible();
  expect(await page.evaluate(() => (window as any).micIsOn())).toBe(false);

  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Start presenting' }).click();
  const projector = await popup;
  await expectSlide(projector, 1);
  await page.getByRole('button', { name: 'Turn on microphone' }).click();
  await expect(page.getByRole('heading', { name: 'Say “Okay slides”' })).toBeVisible();
  await hear(page, 'hey favor next slide');
  await hear(page, 'okay slides last slide');
  await expectSlide(projector, 6);
});

test('a topic opens its slide, and several results wait for a choice', async ({ page }) => {
  const projector = await startShow(page);
  const heard = page.getByRole('status');
  await page.getByRole('button', { name: 'Turn on microphone' }).click();
  await expect(page.getByRole('heading', { name: 'Say “Hey Favor”' })).toBeVisible();

  await hear(page, 'hey favor show the slide about firewalls');
  await expect(heard).toContainText('Found it on slide 4');
  await expectSlide(projector, 4);

  await hear(page, 'hey favor find passwords');
  await expect(heard).toContainText('Found it on slide 5');
  await hear(page, 'hey favor find volcanoes');
  await expect(heard).toContainText('No slide about “volcanoes”');

  await page.getByLabel('Find a slide by its words').fill('network');
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(heard).toContainText('Found 2 slides');
  await expectSlide(projector, 5);
  await page.getByRole('button', { name: '3. Threats on a campus network' }).click();
  await expectSlide(projector, 3);
  await expect(page.getByRole('list', { name: 'Slides found' })).toBeHidden();
});

test('a timer started by voice counts down for everyone', async ({ page }) => {
  const projector = await startShow(page);
  await page.getByRole('button', { name: 'Turn on microphone' }).click();
  await expect(page.getByRole('heading', { name: 'Say “Hey Favor”' })).toBeVisible();
  await hear(page, 'hey favor start a 5-minute timer');
  await expect(projector.locator('.countdown')).toHaveText(/^4:5\d$/);
  await expect(page.locator('.countdown')).toHaveText(/^4:5\d$/);
  await page.keyboard.press('ArrowRight');
  await expect(projector.locator('.countdown')).toBeVisible();
  await hear(page, 'hey favor stop the timer');
  await expect(projector.locator('.countdown')).toBeHidden();
});

test('a presentation moves to another laptop as a file', async ({ page, browser }) => {
  await page.goto('/');
  await page.getByLabel('Presentation file').setInputFiles(SAMPLE);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'to a file' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Network security basics.favor');
  const saved = test.info().outputPath('talk.favor');
  await file.saveAs(saved);

  const other = await browser.newPage();
  await other.goto('/');
  await other.getByLabel('Presentation file').setInputFiles(saved);
  await expect(other.getByRole('heading', { name: 'Network security basics' })).toBeVisible();
  await expect(other.getByText('6 slides, PDF')).toBeVisible();
  await other.close();
});
