/**
 * Stale tab recovery: a delete from a tab that is behind must be refused once,
 * resync, and then succeed on the retry without a page reload.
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
  if (!res.body || !res.body.token) throw new Error('login failed');
  await page.evaluate(
    (token, role) => {
      localStorage.setItem('clash_auth_token', token);
      localStorage.setItem('clash_auth_role', role);
    },
    res.body.token,
    res.body.role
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
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('تسجيل مصروف'));
    b.click();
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
      if (inputs[0]) set(inputs[0], t);
      if (inputs[1]) set(inputs[1], String(a));
    },
    title,
    amount
  );
  await sleep(300);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('[data-modal-overlay] button')].find((x) => x.textContent.includes('احفظ المصروف'));
    b.click();
  });
  await sleep(2500);
}

/** Click the trash button of the row whose title contains `title`, then confirm. */
async function deleteExpense(page, title) {
  const clicked = await page.evaluate((t) => {
    const rows = [...document.querySelectorAll('div')].filter(
      (d) => d.className && String(d.className).includes('rounded-2xl') && d.textContent.includes(t)
    );
    rows.sort((a, b) => a.textContent.length - b.textContent.length);
    const row = rows[0];
    if (!row) return 'no row';
    const btn = row.querySelector('button[aria-label="مسح المصروف"]');
    if (!btn) return 'no button';
    btn.click();
    return 'clicked';
  }, title);
  if (clicked !== 'clicked') return clicked;
  await sleep(600);
  const confirmed = await page.evaluate((t) => {
    const rows = [...document.querySelectorAll('div')].filter(
      (d) => d.className && String(d.className).includes('rounded-2xl') && d.textContent.includes(t)
    );
    rows.sort((a, b) => a.textContent.length - b.textContent.length);
    const btn = [...(rows[0] || document).querySelectorAll('button')].find((b) => b.textContent.trim() === 'امسح');
    if (!btn) return 'no confirm';
    btn.click();
    return 'confirmed';
  }, title);
  await sleep(2500);
  return confirmed;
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

    let freezeA = false;
    A.on('pageerror', (e) => report.posts.push({ pageerror: String(e && e.message ? e.message : e).slice(0, 200) }));
    A.on('console', (m) => {
      const t = String(m.text());
      if (t.includes('[dbg]')) report.posts.push({ dbg: t.slice(0, 300) });
      else if (m.type() === 'error' && !t.includes('ERR_FAILED')) report.posts.push({ console: t.slice(0, 200) });
    });
    await A.setRequestInterception(true);
    A.on('request', (req) => {
      const u = req.url();
      if (req.method() !== 'GET') report.posts.push({ req: req.method() + ' ' + u.replace(BASE, '') });
      if (req.method() === 'GET' && u.includes('/api/lounge/events')) return req.abort();
      if (freezeA && req.method() === 'GET' && u.includes('/api/lounge')) return req.abort();
      return req.continue();
    });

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

    await signIn(A);
    await signIn(B);
    report.start = { version: (await state(B)).version, expenses: (await state(B)).expenses.length };

    // Both tabs see this expense before tab A goes stale.
    await addExpense(B, 'مصروف للاختبار', 7);
    // Tab A learns about it on its own poll, which is once every 12 seconds.
    await sleep(13000);
    report.shared = { version: (await state(B)).version, aSeesIt: await A.evaluate(() => document.body.innerText.includes('مصروف للاختبار')) };

    // Tab A stops receiving updates, then tab B writes again.
    freezeA = true;
    await addExpense(B, 'مصروف تاني', 9);
    report.afterB = { version: (await state(B)).version, expenses: (await state(B)).expenses.length };

    // A deletes from its stale copy: first attempt is refused, then it resyncs.
    report.cacheBeforeDelete = await A.evaluate(() => {
      const p = JSON.parse(localStorage.getItem('playstation_lounge_state_prod_v1') || 'null');
      return p ? { expenses: (p.expenses || []).map((e) => e.title), devices: (p.devices || []).length, sessions: (p.sessions || []).length } : null;
    });
    report.beforeDeleteDom = await A.evaluate(() => document.body.innerText.includes('مصروف للاختبار'));
    report.firstDelete = await deleteExpense(A, 'مصروف للاختبار');
    report.afterDeleteDom = await A.evaluate(() => document.body.innerText.includes('مصروف للاختبار'));
    report.localCache = await A.evaluate(() => {
      const raw = localStorage.getItem('playstation_lounge_state_prod_v1');
      const p = raw ? JSON.parse(raw) : null;
      return p ? { expenses: (p.expenses || []).map((e) => e.title), updated: p._updatedAt } : null;
    });
    report.afterFirst = {
      version: (await state(B)).version,
      expenses: (await state(B)).expenses.map((e) => e.title),
      banner: await A.evaluate(() => document.body.innerText.includes('حد تاني حفظ نسخة أحدث')),
    };

    // The retry, with no reload in between.
    report.secondDelete = await deleteExpense(A, 'مصروف للاختبار');
    report.afterSecond = {
      version: (await state(B)).version,
      expenses: (await state(B)).expenses.map((e) => e.title),
    };
    await A.screenshot({ path: '/tmp/stale-delete-A.png' });
    console.log(JSON.stringify(report, null, 2));
  } catch (err) {
    console.log(JSON.stringify({ ...report, error: String(err && err.message ? err.message : err) }, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
