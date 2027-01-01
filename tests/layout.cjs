// Closed, open sideways and open upright: nothing cut off or overlapping. node tests/layout.cjs [screenshot folder]
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os');
const shots = process.argv[2], PORT = 8136;
const csv = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tsushi-')), 'v.csv');
fs.writeFileSync(csv, 'japanese,reading,meaning,example,chapter\nねこ,ねこ,cat,ねこがいます。,1\n');
const SIZES = { closed: [382, 580], closedTall: [466, 678], side: [890, 626], upright: [626, 890] };
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '-d', path.resolve(__dirname, '..')], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 900));
  const b = await chromium.launch(); const errors = [];
  try {
    await Promise.all(Object.entries(SIZES).map(async ([n, [width, height]]) => {
      const p = await (await b.newContext({ viewport: { width, height } })).newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(String(e)));
      await p.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
      const tap = x => p.getByRole('button', { name: x, exact: true }).first().click(), open = width >= 600, at = s => p.locator(s).first().boundingBox();
      const shot = s => shots && p.screenshot({ path: `${shots}/l-${s}-${n}.png` });
      const fits = async (what, tall) => { const r = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight, [...document.querySelectorAll('button, .word, .answer, .romaji, h1, h2')].filter(e => e.offsetParent && (() => { const r = e.getBoundingClientRect(); return r.left < -0.5 || r.right > innerWidth + 0.5; })()).length]);
        assert.ok(r[0] <= 0 && !r[2], `${what} too wide, ${n}`); if (tall) assert.ok(r[1] <= 1, `${what} scrolls by ${r[1]}, ${n}`); };
      const inside = async (a, box, what) => { const [x, y] = [await at(a), await at(box)]; assert.ok(x.x >= y.x - 1 && x.y >= y.y - 1 && x.x + x.width <= y.x + y.width + 1 && x.y + x.height <= y.y + y.height + 1, `${what} sticks out, ${n}`); };
      await p.goto(`http://localhost:${PORT}/`); await tap('Settings'); await tap('Import vocabulary (CSV)'); const fc = p.waitForEvent('filechooser'); await tap('Choose file'); await (await fc).setFiles(csv); await p.getByRole('button', { name: /^Import 1 card/ }).click(); await p.locator('.home').waitFor();
      await p.evaluate(() => { document.getElementById('toast').style.visibility = 'hidden'; });
      // all three modes are on the home screen without scrolling
      await fits('home', open); for (const m of ['Start', 'Start test', 'Start writing']) { const r = await p.getByRole('button', { name: m, exact: true }).boundingBox(); assert.ok(r.y + r.height <= height, `${m} is off the screen, ${n}`); } await shot('home');
      await tap('Settings'); await p.getByLabel('Check my answers').uncheck(); await tap('Done'); await tap('Start'); await fits('card', true); await inside('.face .word', '.face', 'word'); await tap('Show answer'); await fits('answer', true);
      if (open) { const [f, g] = [await at('.face'), await at('.notes')]; assert.ok(n === 'side' ? g.x > f.x + f.width - 1 : g.y > f.y + f.height - 1, `notes place, ${n}`); await inside('.face button:last-of-type', '.face', 'Listen'); }
      await shot('answer'); await tap('Close');
      // kana test, with the widest kind of character and a wrong answer, then unfolding in the middle of it
      await tap('Start test');
      for (let i = 0; i < 40; i++) { const c = await p.locator('.ask .word').innerText(); if ([...c].length === 2) break; await tap('Done'); await tap('Start test'); }
      await p.evaluate(async () => { const { KANA } = await import('/js/core.js'); const c = document.querySelector('.ask .word').textContent, r = KANA.find(k => k.char === c).romaji; [...document.querySelectorAll('.options button')].find(x => x.textContent !== r).click(); });
      await p.getByRole('button', { name: 'Next', exact: true }).waitFor(); await fits('test', open); await shot('test');
      const glyph = await p.evaluate(() => { const w = document.querySelector('.ask .word'), r = document.createRange(); r.selectNodeContents(w); const x = r.getBoundingClientRect(), y = document.querySelector('.ask').getBoundingClientRect(); return x.left >= y.left && x.right <= y.right; }); assert.ok(glyph, `pair sticks out, ${n}`);
      if (open) for (const s of ['.options', '.compare']) await inside(s, '.answers', s);
      const c = await p.locator('.ask .word').innerText(); await p.setViewportSize(open ? { width: 382, height: 580 } : { width: 890, height: 626 }); await fits('after folding'); assert.equal(await p.locator('.ask .word').innerText(), c); await p.setViewportSize({ width, height });
      await tap('Done'); await tap('Start writing'); await fits('write', true); await shot('write'); await tap('Close'); await tap('All lessons'); await fits('lessons'); await tap('Done'); await tap('Settings'); await fits('settings');
    }));
    assert.deepEqual(errors, []); console.log('layout tests passed');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(String(e.stack).slice(0, 600)); process.exit(1); });
