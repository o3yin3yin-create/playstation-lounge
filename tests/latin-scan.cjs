/** Scans every route for visible Latin-script words, so nothing English hides in an Arabic screen. */
const puppeteer = require('puppeteer-core');
const BASE = process.env.BASE || 'https://playstation-lounge-ten.vercel.app';
const PW = process.env.PW || 'admin123';
const ALLOW = new Set(['CLASH','Clash','clash','PlayStation','playstation','Xbox','XBOX','VIP','IT','FIFA','EA','FC','PES','GT','USB','LED','TV','4K','HD','WiFi','Wi-Fi','CSV','Excel','PDF','JSON','GB','MB','PS','PS4','PS5','Instagram','TikTok','Facebook','WhatsApp','Google','Apple','iOS','Android']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 664 });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  const res = await page.evaluate(async (pw) => {
    const r = await fetch('/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, credentials:'include', body: JSON.stringify({ password: pw }) });
    return await r.json().catch(() => null);
  }, PW);
  if (!res || !res.token) { console.log('LOGIN FAILED', JSON.stringify(res)); await browser.close(); return; }
  await page.evaluate((t, r) => { localStorage.setItem('clash_auth_token', t); localStorage.setItem('clash_auth_role', r); }, res.token, res.role);
  const routes = ['/admin','/admin/cafe','/admin/finance','/admin/games','/admin/customers','/admin/maintenance','/admin/tournaments','/customer','/customer/menu','/customer/games','/customer/tournaments','/login'];
  const hits = {};
  for (const r of routes) {
    await page.goto(BASE + r, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.body.innerText.includes('بيتم جلب أحدث نسخة'), { timeout: 20000 }).catch(() => {});
    await sleep(1200);
    const txt = await page.evaluate(() => document.body.innerText);
    const words = (txt.match(/[A-Za-z][A-Za-z'&-]{1,}/g) || []);
    for (const w of words) if (!ALLOW.has(w)) hits[w] = (hits[w] || 0) + 1;
    // attribute text that people read: placeholders, titles, option labels
    const attrs = await page.evaluate(() => [...document.querySelectorAll('[placeholder],[title],[aria-label]')].flatMap(el => [el.getAttribute('placeholder'), el.getAttribute('title'), el.getAttribute('aria-label')]).filter(Boolean));
    for (const a of attrs) for (const w of (a.match(/[A-Za-z][A-Za-z'&-]{1,}/g) || [])) if (!ALLOW.has(w)) hits['attr:' + w] = (hits['attr:' + w] || 0) + 1;
  }
  console.log(JSON.stringify(hits, null, 1));
  await browser.close();
})();
