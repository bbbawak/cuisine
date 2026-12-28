import { expect, Page, test as base } from '@playwright/test';

const API = 'http://localhost:5577';
// The address the web app itself calls. A saved session only counts for this address.
const APP_API = 'http://localhost:5556';

// The web build calls the API on port 5555; tests send those calls to the isolated test backend,
// skip first-run onboarding unless a test asks for it, and fail on any uncaught page error.
export const test = base.extend<{ pageErrors: string[]; onboarded: boolean }>({
  onboarded: [true, { option: true }],
  // Automatic: every test gets the isolated backend routing, skips first-run onboarding unless asked, and fails on page errors.
  pageErrors: [async ({ page, onboarded }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (/validateDOMNesting|same key/.test(message.text())) errors.push(message.text());
    });
    await page.route(/^http:\/\/(?:localhost|127\.0\.0\.1):5556\//, async (route) => {
      try {
        // One retry covers a kept-alive connection that the server had just closed.
        const url = route.request().url().replace(/^http:\/\/[^/]+/, API);
        const response = await route.fetch({ url, maxRetries: 1 });
        await route.fulfill({ response });
      } catch (error) {
        // A test can end while the app is still loading something. Any other failure still counts.
        if (!page.isClosed() && !/has been closed|Test ended/.test(String(error))) throw error;
      }
    });
    // Private reel uploads go straight from the browser to storage. Tests send them to the local stand-in.
    await page.addInitScript((api) => {
      const send = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = String(input instanceof Request ? input.url : input);
        const upload = /^https:\/\/[a-z]+\.supabase\.co\/(storage\/v1\/object\/upload\/sign\/.+)$/.exec(url);
        return upload ? send(`${api}/e2e-storage/${upload[1]}`, init) : send(input, init);
      };
    }, API);
    if (onboarded) await page.addInitScript(() => localStorage.setItem('chefbuddy.onboarded', '1'));
    await use(errors);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    expect(errors, 'uncaught page errors or React warnings').toEqual([]);
  }, { auto: true }],
});

export { expect };

let counter = 0;
export async function signUp(page: Page, name = 'Test Cook') {
  const username = `e2e${Date.now().toString(36)}${counter++}`;
  const response = await page.request.post(`${API}/api/accounts/register`, { data: { name, username, password: 'kitchen-test-123' } });
  expect(response.ok()).toBeTruthy();
  const { account, sessionToken } = await response.json();
  expect(sessionToken, 'registering returns a session token').toBeTruthy();
  // The app only counts a person as signed in when a session token is saved for this API origin.
  await page.addInitScript(({ you, session }) => {
    localStorage.setItem('chefbuddy.studioYou', JSON.stringify(you));
    localStorage.setItem('cuisine.api.session', JSON.stringify(session));
  }, { you: { id: account.id, name: account.name, username: account.username }, session: { origin: APP_API, token: sessionToken } });
  return { ...account, sessionToken } as { id: string; name: string; username: string; sessionToken: string };
}

export async function stored<T>(page: Page, key: string): Promise<T> {
  return page.evaluate((name) => JSON.parse(localStorage.getItem(name) || 'null'), key);
}
