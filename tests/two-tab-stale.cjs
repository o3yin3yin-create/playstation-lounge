/**
 * Two-tab proof for the stale-write gate.
 *
 * Two independent browser contexts = two devices with their own caches. One
 * saves, then its live feed is cut (a phone on a bad connection, an old tab that
 * never refreshed) while the other saves again. The stale tab's next write must
 * be refused and it must resync instead of writing its older rows over the
 * newer ones.
 */
const puppeteer = require('puppeteer-core');

const BASE = 'http://localhost:3010';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signIn(page) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  const res = await page.evaluate(async () => {
    const r = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ password: 'admin123' }),
    });
    return { status: r.status, body: await r.json().catch(() => null) };
  });
  if (!res.body || !res.body.token) throw new Error('login failed: ' + JSON.stringify(res));
  await page.evaluate(
    (token, role) => {
      localStorage.setItem('clash_auth_token', token);
      localStorage.setItem('clash_auth_role', role);
    },
    res.body.token,
    res.body.role
  );
  await page.goto(BASE + '/admin', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => !document.body.innerText.includes('بيتم جلب أحدث نسخة'), { timeout: 20000 });
  await sleep(1500);
}

async function state(page) {
  return page.evaluate(async () => (await fetch('/api/lounge', { cache: 'no-store' })).json());
}

async function startSession(page, deviceName) {
  await page.evaluate((name) => {
    const all = [...document.querySelectorAll('button, div, a')].filter(
      (e) => e.offsetParent && e.textContent.replace(/\s+/g, ' ').trim().startsWith(name)
    );
    all.sort((a, b) => a.textContent.length - b.textContent.length);
    if (!all[0]) throw new Error('device card not found: ' + name);
    all[0].click();
  }, deviceName);
  await page.waitForSelector('[data-modal-overlay]', { timeout: 10000 });
  await sleep(300);
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('ابدأ الجلسة'));
    if (!btn) throw new Error('start button not found');
    btn.click();
  });
  await sleep(2500);
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const report = { posts: [] };
  try {
    const ctxA = await browser.createBrowserContext();
    const ctxB = await browser.createBrowserContext();
    const A = await ctxA.newPage();
    const B = await ctxB.newPage();
    for (const [name, page] of [['A', A], ['B', B]]) {
      page.on('response', async (r) => {
        if (r.url().includes('/api/lounge') && r.request().method() === 'POST') {
          let body = null;
          try {
            body = await r.json();
          } catch {}
          report.posts.push({ tab: name, status: r.status(), code: body && body.code, version: body && body.version });
        }
      });
      await page.setViewport({ width: 390, height: 664 });
    }

    // Tab A never receives the live stream, and after it has hydrated it cannot
    // refresh either: this is a phone whose sync never came back.
    let freezeA = false;
    await A.setRequestInterception(true);
    A.on('request', (req) => {
      const u = req.url();
      if (req.method() === 'GET' && u.includes('/api/lounge/events')) return req.abort();
      if (freezeA && req.method() === 'GET' && u.includes('/api/lounge')) return req.abort();
      return req.continue();
    });

    await signIn(A);
    await signIn(B);
    report.afterLogin = { version: (await state(B)).version };
    freezeA = true;

    // Tab A saves once, so it is up to date.
    await startSession(A, 'جهاز 1');
    report.afterAFirst = { version: (await state(B)).version };

    // A is still on the version it wrote with; the poll cannot refresh it fast
    // enough to matter, and the live stream never reached it.

    // Tab B saves: the store moves past what A knows.
    await startSession(B, 'جهاز 2');
    report.afterB = { version: (await state(B)).version };

    // A writes again while holding the older version. It must be refused.
    await startSession(A, 'جهاز 3');
    await sleep(1000);

    report.bannerShown = await A.evaluate(() => document.body.innerText.includes('حد تاني حفظ نسخة أحدث'));
    const final = await state(B);
    report.final = {
      version: final.version,
      devices: final.devices.length,
      deviceNames: final.devices.map((d) => d.name),
      activeDevices: final.sessions.filter((s) => s.status === 'active').map((s) => s.deviceName),
    };
    await A.screenshot({ path: '/tmp/two-tab-stale-A.png' });
    console.log(JSON.stringify(report, null, 2));
  } catch (err) {
    console.log(JSON.stringify({ ...report, error: String(err && err.message ? err.message : err) }, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
