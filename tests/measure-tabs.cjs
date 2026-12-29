/** Three open tabs on one device: how many requests reach the server in total? */
const puppeteer = require('puppeteer-core');
const BASE = 'http://localhost:3010';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const pages = [];
  let requests = 0, bytes = 0, byPath = {};
  for (let i = 0; i < 3; i += 1) {
    const p = await b.newPage();
    await p.setViewport({ width: 390, height: 664 });
    p.on('response', async (res) => {
      const u = new URL(res.url());
      if (!u.pathname.startsWith('/api/lounge')) return;
      requests += 1;
      byPath[u.pathname] = (byPath[u.pathname] || 0) + 1;
      try { const buf = await res.buffer(); bytes += buf.length; } catch {}
    });
    pages.push(p);
  }
  const first = pages[0];
  await first.goto(BASE, { waitUntil: 'domcontentloaded' });
  const login = await first.evaluate(async () => (await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ password: 'admin123' }) })).json());
  for (const p of pages) {
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await p.evaluate((t, r) => { localStorage.setItem('clash_auth_token', t); localStorage.setItem('clash_auth_role', r); }, login.token, login.role);
  }
  requests = 0; bytes = 0; byPath = {};
  for (const p of pages) { await p.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' }); }
  await sleep(50000);
  console.log(JSON.stringify({ tabs: 3, seconds: 50, requests, kb: Math.round(bytes / 1024), byPath, perMinute: Math.round((requests / 50) * 60) }, null, 1));
  await b.close();
})();
