const puppeteer = require('puppeteer-core');
const BASE = 'http://localhost:3010';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const race = (p, ms, label) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout:' + label)), ms))]);
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const log = [];
  try {
    await browser.defaultBrowserContext().overridePermissions(BASE, ['notifications']);
    const page = await browser.newPage();
    await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' });
    log.push('page loaded');
    const reg = await race(page.evaluate(async () => {
      const r = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      return { scope: r.scope, state: r.active ? r.active.state : 'none' };
    }), 20000, 'register');
    log.push('registered ' + JSON.stringify(reg));
    const key = await page.evaluate(async () => (await (await fetch('/api/push/key')).json()));
    log.push('key len ' + (key.publicKey || '').length);
    const sub = await race(page.evaluate(async (pub) => {
      const pad = '='.repeat((4 - (pub.length % 4)) % 4);
      const b64 = (pub + pad).replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(b64); const out = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
      const r = await navigator.serviceWorker.ready;
      const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: out });
      return s.endpoint;
    }, key.publicKey), 30000, 'subscribe');
    log.push('subscribed ' + sub.slice(0, 60));
  } catch (err) {
    log.push('ERR ' + err.message);
  }
  console.log(log.join('\n'));
  await browser.close();
})();
