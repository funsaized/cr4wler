import { after } from 'node:test';
import { chromium } from 'playwright';
import { serve, serverOrigin } from '../scripts/serve.mjs';

// Each test file owns its browser and a free port. The dev server can stay open.
export async function testSite() {
  const browser = await chromium.launch({ channel: 'chromium' });
  after(() => browser.close());
  const server = await serve();
  after(() => server.close());
  return { browser, base: serverOrigin(server) };
}
