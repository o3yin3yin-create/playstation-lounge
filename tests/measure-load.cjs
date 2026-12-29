/** Counts what one open tab costs: requests and bytes to /api/lounge*, over 45s. */
const puppeteer = require('puppeteer-core');
const BASE = process.env.BASE || 'http://localhost:3010';
const SECONDS = Number(process.env.SECONDS || 45);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 664 });
  const stats = { requests: 0, bytes: 0, sse: 0, byPath: {} };
  page.on('response', async (res) => {
    const u = new URL(res.url());
    if (!u.pathname.startsWith('/api/lounge')) return;
    stats.requests += 1;
    stats.byPath[u.pathname] = (stats.byPath[u.pathname] || 0) + 1;
    if (u.pathname === '/api/lounge/events') stats.sse += 1;
    try {
      const len = Number(res.headers()['content-length'] || 0);
      if (len) stats.bytes += len;
      else {
        const body = await res.buffer().catch(() => null);
        if (body) stats.bytes += body.length;
      }
    } catch {}
  });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  const login = await page.evaluate(async () => (await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ password: 'admin123' }) })).json());
  await page.evaluate((t, r) => { localStorage.setItem('clash_auth_token', t); localStorage.setItem('clash_auth_role', r); }, login.token, login.role);
  stats.requests = 0; stats.bytes = 0; stats.byPath = {}; stats.sse = 0;
  await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' });
  await sleep(SECONDS * 1000);
  // what a hidden tab does
  const hiddenBefore = { ...stats };
  console.log(JSON.stringify({ seconds: SECONDS, requests: stats.requests, kb: Math.round(stats.bytes / 1024), byPath: stats.byPath, sseConnections: stats.sse, perMinuteRequests: Math.round((stats.requests / SECONDS) * 60) }, null, 1));
  await browser.close();
})();
