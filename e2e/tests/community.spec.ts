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

test('a video post links a catalog recipe, plays in Cooking Reels, and keeps its place behind the recipe', async ({ page }) => {
  await signUp(page, 'Ada Video');
  await page.goto('/challenges/feed');
  await page.getByLabel('Create post').click();
  await page.getByLabel('Post text').fill('Folding koki parcels');
  await page.getByLabel('Add a recipe').fill('Koki');
  await page.getByRole('button', { name: 'Post' }).last().click();
  await expect(page.getByText('Pick the recipe from the list')).toBeVisible();
  await page.getByLabel('Add recipe Koki', { exact: true }).first().click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByLabel('Add a video').click();
  await (await chooser).setFiles(clip());
  await expect(page.getByText('Video ready')).toBeVisible({ timeout: 30_000 });
  // Posting a video asks the cook to confirm they have the rights to it.
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Post' }).last().click();
  await expect(page.getByText('Your video is in Cooking Reels')).toBeVisible();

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

  await page.getByRole('button', { name: 'Like · 0', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Unlike · 1', exact: true }).first()).toBeVisible();
  await page.getByLabel('Save').first().click();
  await expect.poll(async () => ((await stored<string[]>(page, 'chefbuddy.savedPosts')) || []).length).toBe(1);
  await page.goto('/profile/saved');
  await page.getByRole('button', { name: 'Saved posts & reels' }).click();
  // The saved reel is listed under the recipe it links, with its cook's handle.
  await expect(page.getByRole('button', { name: 'Koki', exact: true })).toBeVisible();
  await expect(page.getByText(/^@e2e/)).toBeVisible();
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
