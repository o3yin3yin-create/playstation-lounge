const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 900, deviceScaleFactor: 2, isMobile: true });
  await p.goto(process.env.URL, { waitUntil: 'networkidle2', timeout: 45000 });
  await new Promise(r => setTimeout(r, 3000));
  const dims = await p.evaluate(() => {
    const f = document.querySelector('iframe');
    const r = f ? f.getBoundingClientRect() : null;
    return { frame: r && { w: Math.round(r.width), h: Math.round(r.height) }, inner: window.innerWidth };
  });
  console.log(JSON.stringify(dims));
  await p.evaluate(() => window.scrollTo(0, 0));
  await new Promise(r => setTimeout(r, 500));
  await p.screenshot({ path: '/downloads/capacity-preview.png' });
  await p.evaluate(() => window.scrollTo(0, 900));
  await new Promise(r => setTimeout(r, 500));
  await p.screenshot({ path: '/downloads/capacity-preview-2.png' });
  await b.close();
})();
