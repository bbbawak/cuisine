import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { expect, signUp, stored, test } from './fixtures';

// A real H.264 clip made with ffmpeg, so playback is tested with an actual video file.
function clip() {
  const file = path.join(os.tmpdir(), 'cuisine-e2e-clip.mp4');
  if (!fs.existsSync(file)) {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=360x640:rate=24:duration=20', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file]);
  }
  return file;
}

test('a reel links a catalog recipe, waits for review, plays in Cooking Reels, and keeps its place behind the recipe', async ({ page }) => {
  const you = await signUp(page, 'Ada Video');
  await page.goto('/challenges/feed');
  await page.getByLabel('Create post').click();
  await page.getByRole('button', { name: 'Create cooking reel' }).click();
  await expect(page.getByRole('heading', { name: 'Create a cooking reel' })).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose video' }).click();
  await (await chooser).setFiles(clip());
  await expect(page.getByText('Your private processed preview is ready.')).toBeVisible({ timeout: 60_000 });
  await page.getByPlaceholder('Tell us what you cooked').fill('Folding koki parcels');
  await page.getByRole('button', { name: 'Link a recipe (optional)' }).click();
  await page.getByPlaceholder('Search published recipes').fill('Koki');
  await page.getByRole('button', { name: /^Link recipe.*Koki/ }).first().click();
  await expect(page.getByText('Linked recipe: Koki', { exact: true })).toBeVisible();

  // Nothing is sent until the cook confirms both the rights and the public sharing.
  const submit = page.getByRole('button', { name: 'Submit public reel for review' });
  const rights = page.getByRole('checkbox', { name: /I have permission/ });
  await expect(submit).toBeDisabled();
  await rights.click();
  await expect(rights).toBeChecked();
  await expect(submit).toBeDisabled();
  await page.getByRole('checkbox', { name: /Share to Discover/ }).click();
  await submit.click();
  await expect(page.getByText('Awaiting moderation')).toBeVisible();

  // Before review nobody can see it. After approval it is public.
  const reels = async () => (await (await page.request.get('http://localhost:5577/api/reels')).json()).reels as { text: string; authorId: string }[];
  expect((await reels()).filter((reel) => reel.authorId === you.id)).toEqual([]);
  expect((await page.request.post(`http://localhost:5577/e2e-review?owner=${you.id}&decision=approved`)).ok()).toBeTruthy();
  await page.getByRole('button', { name: 'Check review status' }).click();
  await expect(page.getByText('Approved', { exact: true })).toBeVisible();
  expect((await reels()).filter((reel) => reel.authorId === you.id).map((reel) => reel.text)).toEqual(['Folding koki parcels']);

  await page.goto('/shorts');
  const video = page.locator('video').first();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(0.5);
  await page.getByLabel('Cook Koki').first().click();
  await expect(page.getByText('Open the recipe')).toBeVisible();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
  const held = await video.evaluate((el: HTMLVideoElement) => el.currentTime);
  await page.waitForTimeout(1500);
  expect(await video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeCloseTo(held, 1);
  await page.getByRole('button', { name: 'Close' }).last().click();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(held + 0.3);

  // Likes and comments are not stored for reviewed reels yet, so the buttons must not be offered.
  await expect(page.getByRole('button', { name: /^(?:Like|Comments) ·/ })).toHaveCount(0);
  await page.getByLabel('Save').first().click();
  await expect.poll(async () => ((await stored<string[]>(page, 'chefbuddy.savedPosts')) || []).length).toBe(1);
  await page.goto('/profile/saved');
  await page.getByRole('button', { name: 'Saved posts & reels' }).click();
  // The saved reel is listed under the recipe it links, with its cook's handle.
  await expect(page.getByRole('button', { name: /^Koki\b/ })).toBeVisible();
  await expect(page.getByText(/^@e2e/)).toBeVisible();
  await page.getByRole('button', { name: /^Koki\b/ }).click();
  await expect(page).toHaveURL(/\/shorts\?start=/);
  await expect.poll(() => page.locator('video').first().evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(0.3);

  // Withdrawing takes the reel away from everyone at once.
  await page.goto('/challenges/feed?compose=video');
  await page.getByRole('button', { name: 'Withdraw sharing' }).click();
  await expect(page.getByText('Sharing withdrawn', { exact: true })).toBeVisible();
  expect((await reels()).filter((reel) => reel.authorId === you.id)).toEqual([]);
});

test('the server refuses fake videos and recipes that are not in the catalog', async ({ page }) => {
  const you = await signUp(page, 'Ada Rules');
  const api = 'http://localhost:5577';
  const auth = { Authorization: `Bearer ${you.sessionToken}` };
  const fake = await page.request.post(`${api}/api/media/videos?personId=${you.id}`, { data: Buffer.from('not a video'), headers: { 'Content-Type': 'video/mp4', ...auth } });
  expect(fake.status()).toBe(400);
  const post = await page.request.post(`${api}/api/feed`, { data: { personId: you.id, text: 'Lunch', audience: 'public', recipeId: 'not-a-recipe' }, headers: auth });
  expect(post.status()).toBe(400);
  const spoof = await page.request.post(`${api}/api/feed`, { data: { personId: you.id, text: 'Lunch today', audience: 'public', recipeId: 'egusi', recipeTitle: 'Something else' }, headers: auth });
  expect((await spoof.json()).post.recipeTitle).toBe('Egusi Soup');
});

test('a bad room code explains itself and offers a way forward', async ({ page }) => {
  await page.goto('/challenges/feed?lane=live');
  await page.getByLabel('Room code').fill('zzzz99');
  await page.getByRole('button', { name: 'Join room', exact: true }).click();
  await expect(page).toHaveURL(/studio\/ZZZZ99/);
  await expect(page.getByText("This room isn't available")).toBeVisible();
  await page.getByRole('button', { name: 'Host a room' }).click();
  await expect(page.getByText('1. What are you cooking?')).toBeVisible();
});
