// Writes in the real app with mouse, finger and pen. node tests/write-e2e.cjs [screenshot folder]
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const path = require('path'), assert = require('assert');
const shots = process.argv[2], PORT = 8131;
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '-d', path.resolve(__dirname, '..')], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 800));
  const b = await chromium.launch(); const errors = [];
  try {
    const p = await b.newPage({ viewport: { width: 382, height: 580 }, hasTouch: true }); p.setDefaultTimeout(5000);
    p.on('pageerror', e => errors.push(String(e))); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
    const tap = n => p.getByRole('button', { name: n, exact: true }).click(); const shot = async n => { if (shots) await p.screenshot({ path: `${shots}/${n}.png` }); };
    const kv = k => p.evaluate(k => new Promise(r => { indexedDB.open('japanese-cards').onsuccess = e => { e.target.result.transaction('kv').objectStore('kv').get(k).onsuccess = x => r(x.target.result); }; }), k);
    const put = (k, v) => p.evaluate(([k, v]) => new Promise(r => { indexedDB.open('japanese-cards').onsuccess = e => { const t = e.target.result.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = r; }; }), [k, v]);
    const only = async (groups, chars = {}) => { await put('write', { prefs: { groups, shuffle: false, level: 'normal' }, chars }); await p.reload(); await tap('Start writing'); };
    // points on screen for one stroke of one square
    const line = (char, i, cell = 0, opt = {}) => p.evaluate(async ([char, i, cell, opt]) => { const H = await import('/tests/hand.js'); let s = H.write(char, opt.k || 0, H.random(opt.seed || 1))[i]; if (opt.reverse) s = H.reverse(s);
      const m = document.querySelector('.pad svg').getScreenCTM(); return s.map(([x, y]) => { const q = new DOMPoint(x + cell * 116, y).matrixTransform(m); return [q.x, q.y]; }); }, [char, i, cell, opt]);
    const mouse = async pts => { await p.mouse.move(...pts[0]); await p.mouse.down(); for (const q of pts.slice(1)) await p.mouse.move(...q); await p.mouse.up(); };
    const pointer = (type, id, pts, steps = 'down move up') => p.evaluate(([type, id, pts, steps]) => { const pad = document.querySelector('.pad'); const f = (t, q) => pad.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: type, clientX: q[0], clientY: q[1], bubbles: true, cancelable: true, isPrimary: true }));
      if (steps.includes('down')) f('pointerdown', pts[0]); if (steps.includes('move')) pts.slice(1).forEach(q => f('pointermove', q)); if (steps.includes('up')) f('pointerup', pts.at(-1)); }, [type, id, pts, steps]);
    const done = () => p.locator('.done path').count(), round = async n => p.waitForFunction(n => document.querySelector(`.guide.r${n}`) && !document.querySelector('.done path'), n);
    const n = c => p.evaluate(async c => (await import('/data/strokes.js')).STROKES[c].s.length, c);
    const write = async (char, cell = 0, opt = {}) => { for (let i = 0; i < await n(char); i++) await mouse(await line(char, i, cell, opt)); };
    await p.goto(`http://localhost:${PORT}/`);

    // opens straight on a character, default settings are katakana, shuffled; three buttons
    await tap('Start writing'); await p.locator('.write .tag', { hasText: 'Katakana' }).waitFor(); assert.equal(await p.locator('.tools button').count(), 3);
    assert.ok(await p.locator('.guide text').count() > 0);
    assert.ok(!/\d+ of|score|streak/i.test(await p.locator('.write').innerText()));

    // three rounds of ア, then イ
    await only(['katakana-basic']); await shot('write-1'); await write('ア'); assert.equal(await done(), 2); await round(1); assert.equal(await p.locator('.guide text').count(), 0); await shot('write-2');
    await write('ア', 0, { k: 0.8 }); await round(2); assert.equal(await p.locator('.guide path').count(), 0); await shot('write-3');
    // wrong stroke fades and can be retried; second miss shows a hint
    await mouse(await line('ア', 0, 0, { reverse: true })); assert.equal(await p.locator('.ink .wrong').count(), 1); assert.equal(await done(), 0); assert.equal(await p.locator('.ghost path').count(), 0); await p.waitForFunction(() => !document.querySelector('.ink path'));
    await mouse(await line('ア', 1)); await p.locator('.ghost path').waitFor(); await shot('write-hint');
    await mouse(await line('ア', 0)); assert.equal(await done(), 1); assert.equal(await p.locator('.ghost path').count(), 0, 'writing stops the hint');
    await tap('Undo'); assert.equal(await done(), 0); await write('ア'); await p.locator('.finished').waitFor(); await shot('write-done'); await p.getByText('i', { exact: true }).waitFor();
    let w = await kv('write'); assert.deepEqual([w.chars.ア.rounds, w.chars.ア.misses, w.chars.ア.hints, w.chars.ア.days.length], [3, 2, 1, 0]);
    // a clean blank round counts; looking at the stroke order in it doesn't
    for (let r = 0; r < 3; r++) { await round(r); await write('イ'); } await p.getByText('u', { exact: true }).waitFor(); assert.equal((await kv('write')).chars.イ.days.length, 1);
    for (let r = 0; r < 3; r++) { await round(r); if (r === 2) await tap('Stroke order'); await write('ウ'); } await p.getByText('e', { exact: true }).waitFor(); w = await kv('write'); assert.equal(w.chars.ウ.days.length, 0); assert.equal(w.chars.ウ.hints, 1);
    await tap('Skip'); await p.getByText('o', { exact: true }).waitFor(); assert.equal((await kv('write')).chars.エ.skips, 1);

    // pen: finger and palm touches are ignored while it is in use, and a palm that lands first is dropped
    await only(['katakana-basic']); const s0 = await line('ア', 0), s1 = await line('ア', 1), palm = [[300, 480], [305, 470], [290, 460]];
    await pointer('touch', 5, palm, 'down move'); assert.equal(await p.locator('.ink path').count(), 1);
    await pointer('pen', 9, s0, 'down move'); assert.equal(await p.locator('.ink path').count(), 1, 'palm ink dropped');
    await pointer('touch', 6, palm); await pointer('touch', 5, palm, 'up'); await pointer('pen', 9, s0, 'up'); assert.equal(await done(), 1);
    await pointer('touch', 7, palm); assert.equal(await p.locator('.ink path').count(), 0); await pointer('pen', 9, s1); assert.equal(await done(), 2); await round(1); assert.equal((await kv('write')).chars.ア.misses, 0);
    // finger, with a second finger ignored
    await p.reload(); await tap('Start writing'); await pointer('touch', 1, s0, 'down move'); await pointer('touch', 2, palm); await pointer('touch', 1, s0, 'up'); assert.equal(await done(), 1);
    // folding while writing keeps the place
    await p.setViewportSize({ width: 890, height: 626 }); assert.equal(await done(), 1); await mouse(await line('ア', 1)); assert.equal(await done(), 2); await shot('write-open');
    const css = await p.evaluate(() => { const g = getComputedStyle(document.querySelector('.write')), q = getComputedStyle(document.querySelector('.pad')); const e = new Event('touchstart', { bubbles: true, cancelable: true }); document.querySelector('.pad').dispatchEvent(e); return [g.touchAction, q.touchAction, g.userSelect || g.webkitUserSelect, g.position, e.defaultPrevented]; });
    assert.deepEqual(css, ['none', 'none', 'none', 'fixed', true]);

    // combination: two squares, a full-size ya is refused
    await only(['hiragana-combo']); assert.equal(await p.locator('.grid rect').count(), 2); await write('き', 0); assert.equal(await done(), 4);
    await mouse(await line('や', 0, 1)); assert.equal(await done(), 4, 'full-size や refused'); await write('ゃ', 1); await round(1); await shot('write-combo');
    // small tsu and long vowel inside words
    await only(['katakana-tsu']); await p.locator('.strip b').waitFor(); await write('ッ'); await round(1); await only(['katakana-long']); for (let r = 0; r < 3; r++) { await round(r); if (r === 2) assert.equal(await p.locator('.strip b').innerText(), ''); await write('ー'); }

    // every size: all inside the screen
    await only(['katakana-tsu']); for (const [width, height] of [[320, 500], [382, 580], [466, 678], [678, 382], [580, 382], [626, 890], [890, 626], [951, 543]]) { await p.setViewportSize({ width, height });
      const bad = await p.evaluate(() => [...document.querySelectorAll('.write button, .pad svg, .prompt > *')].filter(e => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5; }).length + (document.querySelector('.prompt').getBoundingClientRect().bottom > document.querySelector('.pad').getBoundingClientRect().top + 1 && innerWidth < innerHeight ? 100 : 0));
      const side = await p.evaluate(() => document.querySelector('.pad svg').getBoundingClientRect().height); assert.equal(bad, 0, `${width}x${height}`); assert.ok(side >= 150, `square ${side} at ${width}x${height}`);
      const over = await p.evaluate(() => { const a = [...document.querySelectorAll('.prompt > *, .tools button, header')].map(e => e.getBoundingClientRect()); return a.some((x, i) => a.some((y, j) => j > i && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1)); }); assert.ok(!over, `overlap at ${width}x${height}`); }
    // settings and chart
    await p.setViewportSize({ width: 382, height: 580 }); await tap('Writing settings'); await p.getByLabel('Small tsu').first().click(); await p.getByText('Keep at least one group on.').waitFor(); await p.locator('.pairs').click(); await p.getByLabel('Small tsu').first().uncheck(); await p.getByLabel('Strictness').selectOption('strict'); await shot('write-settings');
    await tap('Kana chart'); assert.equal(await p.locator('.chart li').count(), 244); await shot('write-chart'); await tap('Done'); await tap('Done'); await p.getByText('shi', { exact: true }).waitFor();
    assert.deepEqual((await kv('write')).prefs, { groups: ['lookalikes'], shuffle: false, level: 'strict' }); await tap('Close'); await p.locator('.home').waitFor();
    assert.deepEqual(errors, []); console.log('write tests passed');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
