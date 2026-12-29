/** End-to-end push: subscribe, close every tab, push, prove the worker received it. */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const BASE = 'http://localhost:3010';
const SECRET = fs.readFileSync('/tmp/cron_secret.txt', 'utf8').trim();
const OUT = '/tmp/push-e2e.json';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const save = (o) => fs.writeFileSync(OUT, JSON.stringify(o, null, 1));

(async () => {
  const out = {};
  save(out);
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    await browser.defaultBrowserContext().overridePermissions(BASE, ['notifications']);
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 2 });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    const login = await page.evaluate(async () => (await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ password: 'localtest123' }) })).json());
    await page.evaluate((t, r) => { localStorage.setItem('clash_auth_token', t); localStorage.setItem('clash_auth_role', r); }, login.token, login.role);
    await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' });
    await sleep(2500);
    await page.screenshot({ path: '/downloads/push-1-prompt.png' });
    out.promptVisible = await page.evaluate(() => document.body.innerText.includes('فعّل إشعارات انتهاء الوقت'));
    save(out);

    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('فعّل الإشعارات'));
      if (b) b.click();
    });
    for (let i = 0; i < 24; i += 1) {
      await sleep(2500);
      const state = await page.evaluate(async () => {
        try {
          const reg = await navigator.serviceWorker.ready;
          const sub = await reg.pushManager.getSubscription();
          return sub ? sub.endpoint : '';
        } catch (err) { return ''; }
      });
      if (state) { out.subscription = state; break; }
    }
    save(out);
    await page.screenshot({ path: '/downloads/push-2-enabled.png' });
    out.enabledText = await page.evaluate(() => document.body.innerText.split('\n').filter((l) => l.includes('إشعار')).slice(0, 4));

    await page.close();
    out.tabsAfterClose = (await browser.pages()).length;
    save(out);

    const probe = await fetch(BASE + '/api/cron/alarms?probe=probe-session-1', { headers: { 'x-cron-secret': SECRET } }).then((r) => r.json()).catch((e) => ({ error: String(e) }));
    out.probe = probe;
    save(out);
    await sleep(9000);

    const check = await browser.newPage();
    await check.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' });
    await sleep(3000);
    out.notifications = await check.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const list = await reg.getNotifications();
      return list.map((n) => ({ title: n.title, body: n.body, tag: n.tag }));
    });
    save(out);
  } catch (err) {
    out.error = String(err && err.message ? err.message : err);
    save(out);
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify(out, null, 1));
})();
