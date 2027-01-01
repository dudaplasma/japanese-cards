// Runs the real app in Chromium at both screen sizes, with GitHub faked. node tests/e2e.cjs [screenshot folder]
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const shots = process.argv[2]; const base = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]).replace('/app/', '/'); if (p === '/') p = '/index.html';
  fs.readFile(base + p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'text/plain' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/app/`;
  const b = await chromium.launch(); const CLOSED = { width: 382, height: 580 }, OPEN = { width: 890, height: 626 };
  const ctx = await b.newContext({ viewport: CLOSED, deviceScaleFactor: 1, hasTouch: true }); const errors = [];
  const gh = { files: {}, n: 0, private: true, puts: [] };
  const fake = c => c.route('https://api.github.com/**', async rt => { const q = rt.request(); const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (q.method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: H });
    if (!q.url().includes('/contents/')) return rt.fulfill({ json: { private: gh.private }, headers: H });
    if (q.method() === 'PUT') { const x = q.postDataJSON(); if ((gh.sha || undefined) !== x.sha) return rt.fulfill({ status: 409, json: {}, headers: H }); gh.text = Buffer.from(x.content, 'base64').toString(); gh.puts.push(gh.text); gh.sha = 's' + (++gh.n); return rt.fulfill({ json: { content: { sha: gh.sha } }, headers: H }); }
    if (!gh.sha) return rt.fulfill({ status: 404, json: {}, headers: H });
    return q.headers().accept.includes('raw') ? rt.fulfill({ body: gh.text, headers: H }) : rt.fulfill({ json: { sha: gh.sha }, headers: H }); });
  await fake(ctx);
  const watch = p => { p.on('pageerror', e => errors.push(String(e))); p.on('console', m => m.type() === 'error' && !/40[49]/.test(m.text()) && errors.push(m.text())); };
  let p = await ctx.newPage(); watch(p); p.setDefaultTimeout(5000);
  const tap = (n, o = {}) => p.getByRole('button', { name: n, exact: true, ...o }).first().click();
  const shot = async n => { if (shots) await p.screenshot({ path: `${shots}/${n}.png` }); };
  const noScroll = async n => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sideways scroll: ' + n);
  await p.goto(url); await p.getByText('5 new').waitFor(); await shot('home-closed'); await noScroll('home');
  // grading yourself (tests/answer-e2e.cjs covers checked answers)
  await tap('Settings'); await p.getByLabel('Check my answers').uncheck(); await tap('Done');
  // first session
  await tap('Start'); await shot('front-closed');
  assert.ok(!(await p.locator('.notes').isVisible()), 'closed: notes hidden before answer');
  await p.setViewportSize(OPEN); assert.ok(await p.locator('.notes').isVisible(), 'open: right side visible'); await shot('front-open');
  assert.equal(await p.locator('.notes').innerText(), 'The example and notes appear here with the answer.');
  await tap('Show answer'); const word = await p.locator('.word').innerText(); await shot('back-open');
  const f = await p.locator('.face').boundingBox(), n = await p.locator('.notes').boundingBox(); assert.ok(f.x + f.width <= n.x, 'card left, notes right');
  await p.setViewportSize(CLOSED); assert.equal(await p.locator('.word').innerText(), word, 'folding keeps place'); assert.ok(await p.locator('.grades').isVisible()); await shot('back-closed'); await noScroll('study');
  await p.getByRole('button', { name: /^Good/ }).click(); await tap('Undo'); await p.waitForFunction(w => document.querySelector('.word')?.innerText === w, word); assert.equal(await p.locator('.word').innerText(), word, 'undo'); await tap('Show answer'); await p.getByRole('button', { name: /^Good/ }).click();
  await p.waitForFunction(w => document.querySelector('.word')?.innerText !== w, word);
  // progress survives a restart
  await p.close(); p = await ctx.newPage(); watch(p); p.setDefaultTimeout(5000); await p.goto(url); await p.getByText('4 new').waitFor();
  // offline
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await ctx.setOffline(true); srv.closeAllConnections(); await p.reload(); await p.getByText('4 new').waitFor();
  await tap('Continue'); for (let i = 0; i < 60 && !(await p.getByText('Done for today').isVisible()); i++) { await tap('Show answer'); await p.getByRole('button', { name: /^(Good)/ }).click(); await p.waitForTimeout(15); }
  await p.getByText('Done for today').waitFor(); await tap('Finish'); await p.getByText('everything for today').waitFor(); await shot('done-closed'); await ctx.setOffline(false);
  // kana test: miss one, see the comparison, finish
  await tap('Start test'); await shot('kana'); assert.ok(await p.evaluate(() => { const g = document.querySelector('.glyph'), old = g.textContent; g.textContent = 'ミョ'; const r = document.createRange(); r.selectNodeContents(g); const x = r.getBoundingClientRect(), b = g.parentElement.getBoundingClientRect(); const ok = x.left >= b.left && x.right <= b.right && r.getClientRects().length === 1; g.textContent = old; return ok; }), 'combinations fit'); let missed = false, steps = 0;
  while (!(await p.getByRole('button', { name: 'Test again' }).isVisible()) && steps++ < 30) {
    const q = await p.evaluate(async () => { const { KANA } = await import('./js/core.js'); return KANA.find(k => k.char === document.querySelector('.glyph').textContent).romaji; });
    if (!missed) { missed = true; await p.locator('.options button').filter({ hasNotText: new RegExp(`^${q}$`) }).first().click(); await shot('kana-wrong'); await tap('Next'); }
    else { await p.locator('.options button').filter({ hasText: new RegExp(`^${q}$`) }).click(); await p.waitForTimeout(760); }
  }
  assert.equal(steps, 11, 'a miss is asked again'); await p.getByText('9 of 10 right').waitFor(); await shot('kana-done'); await tap('Finish');
  // check
  await tap('Check which katakana I know'); await shot('check'); await tap('Not sure'); await tap('Stop here'); await tap('OK');
  // CSV
  await tap('Settings'); await tap('Import vocabulary (CSV)'); const chooser = p.waitForEvent('filechooser'); await tap('Choose file');
  await (await chooser).setFiles({ name: 'genki.csv', mimeType: 'text/csv', buffer: Buffer.from('japanese,reading,meaning,example,chapter\n猫,ねこ,<b>cat</b>,うちに 猫[ねこ]がいます。,1\n食べ物,たべもの,food,,3\n犬,,dog,,3\n') });
  await p.getByText('2 new, 0 changed').waitFor(); await p.getByText('1 line will be skipped').waitFor(); await shot('import'); await tap('Import 2 cards');
  // unlock lesson 3
  await tap('All lessons'); await tap('Unlock Lesson 3'); await shot('lessons'); await tap('Done');
  // themes
  await tap('Settings'); await p.locator('.themes').scrollIntoViewIfNeeded(); await shot('themes');
  for (const t of ['Indigo', 'Black', 'Matcha', 'Sakura', 'Light', 'Lavender', 'Sakura']) { await tap(t); const low = await p.evaluate(() => {
    const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), full = x => x.length === 4 ? x.replace(/\w/g, '$&$&') : x;
    const L = x => { const c = full(x).slice(1).match(/../g).map(y => parseInt(y, 16) / 255).map(y => y <= .03928 ? y / 12.92 : ((y + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
    const R = (a, b) => { const [x, y] = [L(v(a)), L(v(b))].sort((m, n) => n - m); return (x + .05) / (y + .05); };
    return [['--on-accent', '--accent'], ['--accent', '--card'], ...['--text', '--soft', '--again', '--hard', '--good', '--easy'].flatMap(c => [[c, '--card'], [c, '--raised']])].filter(([a, b]) => R(a, b) < 4.5).map(x => x.join('/') + R(...x).toFixed(2)); });
    assert.deepEqual(low, [], t + ' contrast'); await shot('theme-' + t); }
  await p.waitForTimeout(100); await p.reload(); assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'sakura', 'theme is remembered');
  // GitHub
  await tap('Settings'); await p.getByLabel('Private repository').fill('me/backup'); await p.getByLabel('GitHub key').fill('test-key'); gh.private = false; await tap('Connect'); await p.getByText('is public').waitFor(); assert.equal(gh.puts.length, 0);
  gh.private = true; await tap('Connect'); await p.getByText('Last saved').waitFor(); await shot('settings');
  for (const t of gh.puts) for (const w of ['猫', 'ねこ', 'food', 'test-key']) assert.ok(!t.includes(w), 'online backup leaks ' + w);
  const dl = p.waitForEvent('download'); await p.evaluate(() => { navigator.canShare = undefined; }); await tap('Export backup file'); const file = await (await dl).path(); const full = fs.readFileSync(file, 'utf8'); assert.ok(full.includes('猫') && !full.includes('test-key'));
  const count = JSON.parse(gh.text).progress.length;
  // a new phone must not overwrite the old backup
  const ctx2 = await b.newContext({ viewport: OPEN }); await fake(ctx2); p = await ctx2.newPage(); watch(p); p.setDefaultTimeout(5000); await p.goto(url); const puts = gh.puts.length;
  await tap('Settings'); await p.getByLabel('Private repository').fill('me/backup'); await p.getByLabel('GitHub key').fill('k'); await tap('Connect'); await p.getByText('GitHub already has a backup').waitFor(); assert.equal(gh.puts.length, puts); await tap('Use GitHub’s'); await p.getByText('Backup restored').waitFor(); await p.getByText('Lesson 3', { exact: true }).waitFor();
  assert.equal(await p.evaluate(() => new Promise(r => { indexedDB.open('japanese-cards').onsuccess = e => { e.target.result.transaction('progress').objectStore('progress').count().onsuccess = x => r(x.target.result); }; })), count);
  await tap('Settings'); const fc = p.waitForEvent('filechooser'); await tap('Restore from file'); await (await fc).setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(full) }); await p.getByRole('dialog').getByRole('button', { name: 'Restore' }).click(); await p.locator('.home').waitFor(); await shot('home-open');
  // next day: kanji and vocabulary cards, open and closed
  await p.clock.install({ time: Date.now() + 86400e3 }); await p.goto(url); await p.evaluate(() => new Promise(r => { indexedDB.open('japanese-cards').onsuccess = e => { const t = e.target.result.transaction('kv', 'readwrite'); t.objectStore('kv').put({ unlocked: 5, focus: 'kanji', furigana: true, autoplay: true, check: false }, 'settings'); t.oncomplete = r; }; })); await p.reload();
  await p.getByRole('button', { name: 'Start', exact: true }).click(); const seen = {};
  for (let i = 0; i < 60 && !(seen.Kanji && seen.Vocabulary); i++) { const t = (await p.locator('.tag').innerText()).split(',')[0]; await tap('Show answer');
    if (t !== 'Katakana' && !seen[t]) { seen[t] = 1; await shot(`${t}-open`); await p.setViewportSize(CLOSED); await shot(`${t}-closed`);
      if (t === 'Kanji') { assert.equal(await p.locator('.face rt').first().isVisible(), true); await p.locator('.face .furi').click(); assert.equal(await p.locator('.face rt').first().isVisible(), false, 'tap hides furigana'); assert.equal(await p.locator('.grades').isVisible(), true); }
      await p.setViewportSize({ width: 678, height: 382 }); assert.ok(await p.locator('.grades').isVisible()); await shot(`${t}-side`); await p.setViewportSize(OPEN); }
    await p.getByRole('button', { name: /^Good/ }).click(); await p.waitForTimeout(20); }
  assert.ok(seen.Kanji && seen.Vocabulary, JSON.stringify(seen));
  assert.deepEqual(errors, []); console.log('browser tests passed'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
