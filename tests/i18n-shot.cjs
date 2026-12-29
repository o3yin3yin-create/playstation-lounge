/**
 * Finishes the close so the Arabic receipt and the Arabic close button can be checked on screen.
 */
const puppeteer = require('puppeteer-core');

const BASE = 'http://localhost:3010';
const OUT = '/downloads';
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
    return await r.json().catch(() => null);
  });
  await page.evaluate(
    (token, role) => {
      localStorage.setItem('clash_auth_token', token);
      localStorage.setItem('clash_auth_role', role);
    },
    res.token,
    res.role
  );
  await page.goto(BASE + '/admin', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => !document.body.innerText.includes('بيتم جلب أحدث نسخة'), { timeout: 20000 });
  await sleep(1200);
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const out = {};
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 664 });
    await signIn(page);

    // Grace period to zero, so the close charges the minimum and the deposit has
    // something to be deducted from.
    await page.goto(BASE + '/admin/finance', { waitUntil: 'networkidle2' });
    await page.waitForFunction(() => !document.body.innerText.includes('بيتم جلب أحدث نسخة'), { timeout: 20000 });
    await sleep(1000);
    await page.evaluate(() => {
      [...document.querySelectorAll('button')].find((b) => b.textContent.includes('قواعد الحساب')).click();
    });
    await page.waitForSelector('[data-modal-overlay]', { timeout: 8000 });
    await sleep(500);
    await page.evaluate(() => {
      const inputs = [...document.querySelectorAll('[data-modal-overlay] input')];
      const set = (el, v) => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      if (inputs[0]) set(inputs[0], '0');
      if (inputs[1]) set(inputs[1], '15');
    });
    await sleep(400);
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.trim() === 'حفظ' || x.textContent.includes('احفظ'));
      if (b) b.click();
    });
    await sleep(2000);

    // Open a free console and fill the start form.
    await page.goto(BASE + '/admin', { waitUntil: 'networkidle2' });
    await sleep(1500);
    await page.evaluate(() => {
      const cards = [...document.querySelectorAll('div, button')].filter(
        (e) => e.offsetParent && e.textContent.replace(/\s+/g, ' ').trim().startsWith('جهاز 1')
      );
      cards.sort((a, b) => a.textContent.length - b.textContent.length);
      cards[0].click();
    });
    await page.waitForSelector('[data-modal-overlay]', { timeout: 8000 });
    await sleep(600);

    // Fixed 30 minutes, then turn the paid toggle on.
    await page.evaluate(() => {
      const fixed = [...document.querySelectorAll('[data-modal-overlay] button')].find((b) => b.textContent.trim() === 'وقت محدد');
      if (fixed) fixed.click();
    });
    await sleep(400);
    await page.evaluate(() => {
      const toggle = [...document.querySelectorAll('[data-modal-overlay] button')].find((b) => b.textContent.includes('مدفوع مقدم'));
      toggle.click();
      toggle.scrollIntoView({ block: 'center' });
    });
    await sleep(600);
    out.paidForm = OUT + '/advance-1-open-form.png';
    await page.screenshot({ path: out.paidForm });

    // Start the session.
    await page.evaluate(() => {
      [...document.querySelectorAll('[data-modal-overlay] button')].find((b) => b.textContent.includes('ابدأ الجلسة')).click();
    });
    await sleep(2500);

    // The open session card shows what was paid.
    await page.evaluate(() => {
      const cards = [...document.querySelectorAll('div, button')].filter(
        (e) => e.offsetParent && e.textContent.replace(/\s+/g, ' ').trim().startsWith('جهاز 1')
      );
      cards.sort((a, b) => a.textContent.length - b.textContent.length);
      cards[0].click();
    });
    await page.waitForSelector('[data-modal-overlay]', { timeout: 8000 });
    await sleep(800);
    out.openCard = OUT + '/advance-2-open-card.png';
    await page.screenshot({ path: out.openCard });

    // Close it: the deposit is deducted from the total.
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('الحساب وإغلاق الجلسة'));
      if (b) b.click();
    });
    await sleep(2000);
    out.checkout = OUT + '/advance-3-checkout.png';
    await page.screenshot({ path: out.checkout });


    // The close button must read Arabic.
    const btnText = await page.evaluate(() => {
      const b = [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('دفع') || x.textContent.includes('Pay'));
      return b ? b.textContent.trim() : null;
    });
    out.closeButton = btnText;
    out.latinInCheckout = await page.evaluate(() => {
      const t = document.querySelector('[data-modal-overlay]').innerText;
      return (t.match(/[A-Za-z][A-Za-z'&-]{1,}/g) || []).filter((w) => !['CLASH','PlayStation','VIP','IT','TV','4K','EA','FC'].includes(w));
    });

    // Complete the payment; the same modal turns into the receipt.
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('إتمام ودفع'));
      if (b) b.click();
    });
    await sleep(3000);
    await page.goto(BASE + '/admin/finance', { waitUntil: 'networkidle2' });
    await page.waitForFunction(() => !document.body.innerText.includes('بيتم جلب أحدث نسخة'), { timeout: 20000 });
    await sleep(1500);
    await page.evaluate(() => {
      const rows = [...document.querySelectorAll('div')].filter((e) => e.offsetParent && e.textContent.includes('لعب:') && e.textContent.includes('جهاز 1'));
      rows.sort((a, b) => a.textContent.length - b.textContent.length);
      if (rows[0]) rows[0].click();
    });
    await page.waitForSelector('[data-modal-overlay]', { timeout: 8000 });
    await sleep(1200);
    out.receipt = OUT + '/i18n-4-receipt.png';
    await page.screenshot({ path: out.receipt });
    out.latinInReceipt = await page.evaluate(() => {
      const el = document.querySelector('[data-modal-overlay]');
      const t = el ? el.innerText : '';
      return (t.match(/[A-Za-z][A-Za-z'&-]{1,}/g) || []);
    });
    out.receiptText = await page.evaluate(() => {
      const el = document.querySelector('[data-modal-overlay]');
      return el ? el.innerText.replace(/\n+/g, ' | ').slice(0, 700) : '';
    });
    const server = await page.evaluate(async () => (await fetch('/api/lounge', { cache: 'no-store' })).json());
    const sess = server.sessions.find((s) => s.deviceName === 'جهاز 1');
    out.session = sess ? { id: sess.id, paidInAdvance: sess.paidInAdvance, grandTotal: sess.grandTotal, status: sess.status } : null;
    console.log(JSON.stringify(out, null, 2));
  } catch (err) {
    console.log(JSON.stringify({ ...out, error: String(err && err.message ? err.message : err) }, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
