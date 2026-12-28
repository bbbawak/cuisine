import assert from 'node:assert/strict';
import { startApi } from './live-server.js';

describe('Server without an OpenAI key', function () {
  this.timeout(100000);
  let api;
  // The key is absent, not blank, and backend/.env is not read. This is how a new computer or CI starts.
  before(async () => { api = await startApi({ OPENAI_API_KEY: undefined, DOTENV_CONFIG_PATH: '/no-settings-file' }); });
  after(() => api?.stop());

  it('starts and keeps recipe search working', async () => {
    const found = await api.call('GET', '/api/catalog/search?q=rice&limit=3');
    assert.equal(found.status, 200);
  });
  it('says live voice is not set up instead of failing', async () => {
    const status = await api.call('GET', '/api/services/status');
    assert.equal(status.body.voice.configured, false);
  });
});
