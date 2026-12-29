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
  for (const route of ['/admin/finance', '/admin']) {
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
    await sleep(3000);
    const info = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label]');
      const out = { route: location.pathname, navRect: null, ancestors: [], docH: document.documentElement.scrollHeight, winH: window.innerHeight, bodyOverflow: getComputedStyle(document.body).overflow, htmlOverflow: getComputedStyle(document.documentElement).overflow };
      if (nav) {
        const r = nav.getBoundingClientRect();
        out.navRect = { top: Math.round(r.top), bottom: Math.round(r.bottom), pos: getComputedStyle(nav).position };
        let el = nav.parentElement;
        while (el) {
          const cs = getComputedStyle(el);
          const flags = ['transform','filter','backdropFilter','perspective','willChange','contain','translate','scale','rotate','overflow','position','height','containerType'].reduce((a,k)=>{ if(cs[k] && cs[k]!=='none' && cs[k]!=='normal' && cs[k]!=='auto') a[k]=cs[k]; return a; },{});
          out.ancestors.push({ tag: el.tagName, cls: (el.className||'').toString().slice(0,90), ...flags });
          el = el.parentElement;
        }
      }
      return out;
    });
    await page.evaluate(() => window.scrollTo(0, Math.round(document.documentElement.scrollHeight / 2)));
    await sleep(1200);
    const after = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label]');
      const r = nav ? nav.getBoundingClientRect() : null;
      return { scrollY: Math.round(window.scrollY), navTop: r ? Math.round(r.top) : null, navBottom: r ? Math.round(r.bottom) : null, winH: window.innerHeight };
    });
    console.log(JSON.stringify({ ...info, after }, null, 1));
    const shot = '/downloads/nav-' + route.replace(/\//g,'-').replace(/^-/,'') + '.png';
    await page.screenshot({ path: shot });
    console.log('shot', shot);
  }
  await browser.close();
})();
