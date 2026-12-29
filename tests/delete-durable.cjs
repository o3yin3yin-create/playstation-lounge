/**
 * A delete must be durable: the row must not come back a moment later because
 * another open tab still had it and pushed it up again.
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
  await page.goto(BASE + '/admin/finance', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => !document.body.innerText.includes('بيتم جلب أحدث نسخة'), { timeout: 20000 });
  await sleep(1200);
}

async function state(page) {
  return page.evaluate(async () => (await fetch('/api/lounge', { cache: 'no-store' })).json());
}

async function addExpense(page, title, amount) {
  await page.evaluate(() => {
    [...document.querySelectorAll('button')].find((x) => x.textContent.includes('تسجيل مصروف')).click();
  });
  await page.waitForSelector('[data-modal-overlay]', { timeout: 8000 });
  await sleep(400);
  await page.evaluate(
    (t, a) => {
      const inputs = [...document.querySelectorAll('[data-modal-overlay] input')];
      const set = (el, v) => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      set(inputs[0], t);
      set(inputs[1], String(a));
    },
    title,
    amount
  );
  await sleep(300);
  await page.evaluate(() => {
    [...document.querySelectorAll('[data-modal-overlay] button')]
      .find((x) => x.textContent.includes('احفظ المصروف'))
      .click();
  });
  await sleep(2500);
}

async function deleteExpense(page, title) {
  const ok = await page.evaluate((t) => {
    const rows = [...document.querySelectorAll('div')].filter(
      (d) => String(d.className || '').includes('rounded-2xl') && d.textContent.includes(t)
    );
    rows.sort((a, b) => a.textContent.length - b.textContent.length);
    const btn = rows[0] && rows[0].querySelector('button[aria-label="مسح المصروف"]');
    if (!btn) return false;
    btn.click();
    return true;
  }, title);
  if (!ok) return 'no row';
  await sleep(600);
  await page.evaluate(() => {
    const c = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'امسح');
    if (c) c.click();
  });
  await sleep(2500);
  return 'deleted';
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
          report.posts.push({ tab: name, status: r.status(), version: body && body.version });
        }
      });
      await page.setViewport({ width: 390, height: 664 });
    }

    await signIn(A);
    await signIn(B);

    await addExpense(A, 'مصروف للحذف', 5);
    await sleep(13000); // let B's poll pick it up, so both tabs hold it
    report.bothSeeIt = {
      a: await A.evaluate(() => document.body.innerText.includes('مصروف للحذف')),
      b: await B.evaluate(() => document.body.innerText.includes('مصروف للحذف')),
      server: (await state(B)).expenses.map((e) => e.title),
    };

    report.deleteResult = await deleteExpense(A, 'مصروف للحذف');
    report.rightAfter = (await state(B)).expenses.map((e) => e.title);

    // Give the other tab a full poll cycle plus a push window to resurrect it.
    await sleep(16000);
    report.afterWait = {
      server: (await state(B)).expenses.map((e) => e.title),
      aShows: await A.evaluate(() => document.body.innerText.includes('مصروف للحذف')),
      bShows: await B.evaluate(() => document.body.innerText.includes('مصروف للحذف')),
      version: (await state(B)).version,
    };
    console.log(JSON.stringify(report, null, 2));
  } catch (err) {
    console.log(JSON.stringify({ ...report, error: String(err && err.message ? err.message : err) }, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
