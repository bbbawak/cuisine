import { expect, test } from './fixtures';

// The timer is the app's own code. Only the clock and the browser's Notification object are controlled here,
// because a headless browser cannot show an operating-system notification.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const shown: { title: string; body?: string }[] = [];
    (window as unknown as { __notified: typeof shown }).__notified = shown;
    class FakeNotification {
      static permission = 'granted';
      static requestPermission = async () => 'granted';
      constructor(title: string, options?: { body?: string }) { shown.push({ title, body: options?.body }); }
    }
    (window as unknown as { Notification: unknown }).Notification = FakeNotification;
  });
  await page.clock.install({ time: new Date('2026-11-10T12:00:00Z') });
});

// The step shows its timer controls once in the step and once in the timer strip, so the first one is used.
const control = (page: import('@playwright/test').Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const readout = (page: import('@playwright/test').Page) => page.getByText(/^\d{1,3}:\d{2}(:\d{2})?$/).first();

test('a step timer pauses, holds its time, resumes, and resets to the full time', async ({ page }) => {
  await page.goto('/cook/koki');
  await page.getByText('Start timer').first().click();
  await expect(control(page, 'Pause')).toBeVisible();

  await page.clock.fastForward('00:10');
  await control(page, 'Pause').click();
  await expect(control(page, 'Resume')).toBeVisible();
  const held = await readout(page).innerText();

  await page.clock.fastForward('01:00');
  expect(await readout(page).innerText(), 'a paused timer does not move').toBe(held);

  await control(page, 'Resume').click();
  await page.clock.fastForward('00:30');
  await expect.poll(() => readout(page).innerText()).not.toBe(held);

  // Reset puts the step back to not started, showing the full time.
  await control(page, 'Reset').click();
  await expect(control(page, 'Start timer')).toBeVisible();
  await expect(page.getByText('2 h', { exact: true }).first()).toBeVisible();
});

test('a finished timer says so, raises an alert, notifies once, and can be extended or dismissed', async ({ page }) => {
  await page.goto('/cook/koki');
  await page.getByText('Start timer').first().click();
  await expect(control(page, 'Pause')).toBeVisible();

  // The first Koki cue is 2 hours.
  await page.clock.fastForward('02:00:30');
  await expect(page.getByText('Timer finished').first()).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Timer finished' }).first()).toBeVisible();
  const notified = await page.evaluate(() => (window as unknown as { __notified: { title: string }[] }).__notified);
  expect(notified.length, 'one notification for one finished timer').toBe(1);

  await page.clock.fastForward('00:30');
  expect((await page.evaluate(() => (window as unknown as { __notified: unknown[] }).__notified)).length, 'it does not repeat').toBe(1);

  await control(page, '1 more minute').click();
  await expect(control(page, 'Pause')).toBeVisible();
  await page.clock.fastForward('01:05');
  await expect(page.getByText('Timer finished').first()).toBeVisible();
  await control(page, 'Dismiss').click();
  await expect(page.getByText('Timer finished')).toHaveCount(0);
});

test('a running timer survives a reload', async ({ page }) => {
  await page.goto('/cook/koki');
  await page.getByText('Start timer').first().click();
  await expect(control(page, 'Pause')).toBeVisible();
  await page.clock.fastForward('00:20');
  await page.reload();
  await expect(page.getByRole('button', { name: /Pause|Resume/ }).first()).toBeVisible();
  await expect(readout(page)).toBeVisible();
});
