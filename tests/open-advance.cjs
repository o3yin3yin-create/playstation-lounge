const puppeteer = require('puppeteer-core');
const BASE = 'http://localhost:3010';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clickDevice = async (p, name) => {
  await p.evaluate((n) => {
    const cards = [...document.querySelectorAll('div, button')].filter((e) => e.offsetParent && e.textContent.replace(/\s+/g, ' ').trim().startsWith(n));
    cards.sort((a, b) => a.textContent.length - b.textContent.length);
    cards[0].click();
  }, name);
  await p.waitForSelector('[data-modal-overlay]', { timeout: 8000 });
  await sleep(700);
};
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 664, deviceScaleFactor: 2 });
  const out = {};
  try {
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    const login = await p.evaluate(async () => (await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ password: 'admin123' }) })).json());
    await p.evaluate((t, r) => { localStorage.setItem('clash_auth_token', t); localStorage.setItem('clash_auth_role', r); }, login.token, login.role);
    await p.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' });
    await sleep(2500);

    // Grace period to zero so the close has a real charge to deduct from.
    await p.goto(BASE + '/admin/finance', { waitUntil: 'domcontentloaded' });
    await sleep(2200);
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('قواعد الحساب'))?.click());
    await p.waitForSelector('[data-modal-overlay]', { timeout: 8000 });
    await sleep(500);
    await p.evaluate(() => {
      const inputs = [...document.querySelectorAll('[data-modal-overlay] input')];
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      const set = (el, v) => { setter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
      if (inputs[0]) set(inputs[0], '0');
      if (inputs[1]) set(inputs[1], '15');
    });
    await sleep(400);
    await p.evaluate(() => [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.trim() === 'حفظ' || x.textContent.includes('احفظ'))?.click());
    await sleep(2000);
    await p.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' });
    await sleep(2200);

    await clickDevice(p, 'جهاز 1');
    await p.evaluate(() => [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('مدفوع مقدم')).click());
    await sleep(500);
    await p.screenshot({ path: '/downloads/open-1-toggle-on.png' });
    out.toggleText = await p.evaluate(() => [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('مدفوع مقدم')).innerText.replace(/\n/g, ' | '));

    await p.evaluate(() => [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('ابدأ الجلسة')).click());
    await sleep(2500);
    await clickDevice(p, 'جهاز 1');
    await p.screenshot({ path: '/downloads/open-2-card.png' });
    out.card = await p.evaluate(() => document.querySelector('[data-modal-overlay]').innerText.split('\n').filter((l) => l.includes('مدفوع') || l.includes('الباقي')).join(' | '));

    await p.evaluate(() => [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('الحساب وإغلاق الجلسة')).click());
    await sleep(2000);
    await p.screenshot({ path: '/downloads/open-3-checkout.png' });
    out.checkout = await p.evaluate(() => document.querySelector('[data-modal-overlay]').innerText.split('\n').filter((l) => l.includes('مدفوع') || l.includes('اتحصّل') || l.includes('الإجمالي')).join(' | '));
    await p.evaluate(() => [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('إتمام ودفع'))?.click());
    await sleep(2500);

    await p.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' });
    await sleep(2000);
    await clickDevice(p, 'جهاز 2');
    await p.evaluate(() => [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('ابدأ الجلسة')).click());
    await sleep(2500);
    await clickDevice(p, 'جهاز 2');
    out.runningButton = await p.evaluate(() => {
      const btn = [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('سجّل'));
      return btn ? btn.innerText : null;
    });
    await p.evaluate(() => [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('سجّل'))?.click());
    await sleep(1200);
    await p.screenshot({ path: '/downloads/open-4-running-deposit.png' });
    out.afterRecord = await p.evaluate(() => document.querySelector('[data-modal-overlay]').innerText.split('\n').filter((l) => l.includes('مدفوع')).join(' | '));
  } catch (err) {
    out.error = String(err && err.message ? err.message : err);
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
