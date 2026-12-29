/** Every tab, scrolled to the middle: the bar must still sit at the bottom of the screen. */
const puppeteer = require('puppeteer-core');
const BASE = process.env.BASE || 'http://localhost:3010';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  const res = await page.evaluate(async () => (await fetch('/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, credentials:'include', body: JSON.stringify({ password: 'admin123' }) })).json());
  await page.evaluate((t, r) => { localStorage.setItem('clash_auth_token', t); localStorage.setItem('clash_auth_role', r); }, res.token, res.role);
  const routes = ['/admin','/admin/menu','/admin/devices','/admin/finance','/admin/games','/admin/cafe','/admin/tv','/admin/customers','/admin/maintenance','/admin/tournaments'];
  const rows = [];
  for (const r of routes) {
    await page.goto(BASE + r, { waitUntil: 'domcontentloaded' });
    await sleep(2200);
    const info = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label]');
      if (!nav) return { missing: true };
      const b = nav.getBoundingClientRect();
      return { parent: nav.parentElement.tagName, pos: getComputedStyle(nav).position, bottomGap: Math.round(window.innerHeight - b.bottom), docH: document.documentElement.scrollHeight, winH: window.innerHeight };
    });
    // scroll deep, then measure again
    await page.evaluate(() => window.scrollTo(0, Math.round(document.documentElement.scrollHeight * 0.75)));
    await sleep(900);
    const after = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label]');
      const b = nav.getBoundingClientRect();
      return { scrollY: Math.round(window.scrollY), bottomGap: Math.round(window.innerHeight - b.bottom) };
    });
    rows.push({ route: r, ...info, ...after });
  }
  console.log(JSON.stringify(rows, null, 1));
  // mid-scroll shot on the finance page, the one in the report
  await page.goto(BASE + '/admin/finance', { waitUntil: 'domcontentloaded' });
  await sleep(2500);
  await page.evaluate(() => window.scrollTo(0, Math.round(document.documentElement.scrollHeight * 0.45)));
  await sleep(1000);
  await page.screenshot({ path: '/downloads/nav-fixed-midscroll.png' });
  console.log('shot /downloads/nav-fixed-midscroll.png');
  await browser.close();
})();
