const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '/Users/waziri/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');

(async () => {
  const root = path.resolve(__dirname, '..');
  const pages = JSON.parse(fs.readFileSync(path.join(root, 'content/pages.json')));
  const base = process.env.BOOK_URL || 'http://127.0.0.1:8766/';
  const results = [];
  for (const factor of [1, 2, 4]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'health-zoom-'));
    const context = await chromium.launchPersistentContext(dir, {
      executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      headless: true, viewport: null, serviceWorkers: 'block', args: ['--window-size=1440,1000'],
    });
    try {
      const page = context.pages()[0];
      // Change actual Chrome page zoom in this disposable profile, not CSS zoom.
      await page.goto('chrome://settings/appearance');
      await page.evaluate(factor => new Promise(resolve => chrome.settingsPrivate.setDefaultZoom(factor, resolve)), factor);
      for (const entry of pages) {
        await page.goto(new URL(entry.href, base).href);
        await page.waitForSelector('html[data-reader-ready=true]');
        const result = await page.evaluate(() => ({ innerWidth, outerWidth, dpr: devicePixelRatio, scroll: document.documentElement.scrollWidth }));
        results.push({ factor, page: entry.href, ...result });
        assert(result.scroll <= result.innerWidth + 1, `Zoom overflow ${factor}: ${entry.href}`);
      }
      console.log('Zoom', factor, results.at(-1));
    } finally {
      await context.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  const initial = results.find(r => r.factor === 1), double = results.find(r => r.factor === 2), quad = results.find(r => r.factor === 4);
  assert(Math.abs(initial.innerWidth / double.innerWidth - 2) < .03, 'Browser did not apply 200% page zoom');
  assert(Math.abs(initial.innerWidth / quad.innerWidth - 4) < .03, 'Browser did not apply 400% page zoom');
  fs.writeFileSync(path.join(root, 'qa/zoom-report.json'), JSON.stringify({ actualBrowserZoom: true, pages: pages.length, results }, null, 2));
})().catch(error => { console.error(error); process.exit(1); });
