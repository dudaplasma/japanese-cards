// Checked answers in the real app, on each screen. node tests/answer-e2e.cjs [screenshot folder]
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const assert = require('assert'), path = require('path');
const shots = process.argv[2], PORT = 8137;
const WORDS = [['おつかれさまです', 'Well done today'], ['おまたせいたしました', 'Here it is at last; sorry for the wait'], ['いらっしゃいませ', 'Said by shop staff'], ['おだいじに', 'Get better soon (to a person who is ill)'], ['ねこ', 'cat'], ['すいぞくかん', 'aquarium']];
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '-d', path.resolve(__dirname, '..')], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 900));
  const b = await chromium.launch(); const errors = [];
  const open = async (size, settings, progress = []) => {
    const c = await b.newContext({ viewport: size, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(String(e))); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await p.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true })); await p.goto(`http://localhost:${PORT}/`); await p.locator('.home').waitFor();
    await p.evaluate(([settings, words, progress]) => new Promise(r => { indexedDB.open('japanese-cards').onsuccess = e => { const t = e.target.result.transaction(['kv', 'cards', 'progress'], 'readwrite'); t.objectStore('kv').put({ autoplay: true, furigana: true, theme: 'lavender', ...settings }, 'settings');
      words.forEach(([w, m], i) => t.objectStore('cards').put({ id: `tb:${i}`, deck: 'vocab', lesson: 1, order: i, word: w, reading: w, meaning: m, example: '', kanji: '', section: 'a' })); progress.forEach(x => t.objectStore('progress').put(x)); t.oncomplete = r; }; }), [settings, WORDS, progress]);
    await p.reload(); await p.locator('.home').waitFor();
    p.tap1 = n => p.getByRole('button', { name: n, exact: typeof n === 'string' }).first().click(); p.word = () => p.evaluate(() => { const w = document.querySelector('.face .word').cloneNode(true); w.querySelectorAll('rt').forEach(x => x.remove()); return w.textContent; });
    p.read = (store, key) => p.evaluate(([s, k]) => new Promise(r => { indexedDB.open('japanese-cards').onsuccess = e => { const o = e.target.result.transaction(s).objectStore(s); (k ? o.get(k) : o.getAll()).onsuccess = x => r(x.target.result); }; }), [store, key]);
    p.verdict = () => p.locator('.verdict').innerText();
    p.shot = n => shots && p.screenshot({ path: `${shots}/${n}.png` }); return p;
  };
  const romaji = (p, w) => p.evaluate(async w => (await import('/data/katakana.js')).KATAKANA.find(c => c.word === w).meaning, w);
  const CLOSED = { width: 382, height: 580 };
  const flow = async () => { // katakana
    const p = await open(CLOSED, { unlocked: 2, focus: 'katakana' }); await p.tap1('Start');
    assert.ok(await p.evaluate(() => document.activeElement.matches('.type input')), 'ready to type'); await p.locator('.face').click(); assert.equal(await p.locator('.answer').count(), 0, 'tapping the card doesn’t give the answer away');
    // shown, not graded, asked again after others
    const a = await p.word(); await p.tap1('Show me'); assert.match(await p.verdict(), /learn it/); await p.shot('an-teach'); await p.tap1('Next'); assert.equal((await p.read('progress')).length, 0); const b1 = await p.word(); assert.notEqual(b1, a);
    // right, by keyboard only; no reaction to an empty answer
    await p.tap1('Check'); await p.getByText('Type your answer first.').waitFor(); assert.equal(await p.locator('.answer').count(), 0);
    await p.keyboard.type(await romaji(p, b1)); await p.keyboard.press('Enter'); assert.equal(await p.verdict(), 'Right'); await p.shot('an-right'); await p.keyboard.press('Enter'); await p.waitForFunction(w => document.querySelector('.type') && document.querySelector('.word').textContent !== w, b1);
    let pr = await p.read('progress'); assert.equal(pr.length, 1); const good = pr[0];
    assert.ok(await p.evaluate(() => document.activeElement.matches('.type input')), 'keyboard stays ready');
    // wrong
    const c1 = await p.word(); assert.notEqual(c1, b1); await p.keyboard.type('xx'); await p.keyboard.press('Enter'); assert.match(await p.verdict(), /You typed “xx”/); await p.shot('an-wrong'); await p.tap1(/^Next/); await p.locator('.verdict').waitFor({ state: 'detached' });
    pr = await p.read('progress'); const again = pr.find(x => x.id !== good.id); assert.ok(again.due < good.due && again.difficulty > good.difficulty, 'graded Again'); assert.ok(!(await p.read('kv', 'disputes'))?.length);
    // I was right: graded Good, listed; undo takes it back
    const seen = [a, b1, c1]; if (await p.locator('.type').count()) { const d = await p.word(); seen.push(d); await p.keyboard.type('oops'); await p.keyboard.press('Enter'); await p.tap1(/^I was right/); await p.locator('.verdict').waitFor({ state: 'detached' }); let l = await p.read('kv', 'disputes'); assert.equal(l.length, 1); assert.equal(l[0].given, 'oops');
      await p.tap1('Undo'); await p.waitForFunction(w => document.querySelector('.word').textContent === w, d); assert.equal((await p.read('kv', 'disputes')).length, 0); assert.equal((await p.read('progress')).length, 2);
      await p.locator('.type input').fill('oops'); await p.tap1('Check'); await p.tap1(/^I was right/); await p.locator('.verdict').waitFor({ state: 'detached' }); }
    await p.tap1('Close'); await p.tap1('Settings'); await p.tap1('Answers to look at (1)'); await p.getByText('You typed: oops').waitFor(); await p.shot('an-list'); await p.tap1('Copy list'); await p.getByText('Copied.').waitFor(); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /I typed: oops \| app expected: /);
    await p.reload(); await p.tap1('Settings'); await p.tap1('Answers to look at (1)'); await p.tap1('Clear list'); await p.getByRole('dialog').getByRole('button', { name: 'Clear' }).click(); await p.getByText('the answer is listed here').waitFor(); await p.tap1('Done'); await p.getByText('Answers to look at (0)').waitFor();
    // finish the day offline-style: answer everything right
    await p.tap1('Done'); await p.tap1('Continue');
    for (let i = 0; i < 40 && !(await p.getByText('Done for today').isVisible()); i++) { const w = await p.word(); if (await p.locator('.type').count()) { await p.locator('.type input').fill((await romaji(p, w)).split(' ')[0]); await p.tap1('Check'); } else await p.getByRole('button', { name: WORDS.find(x => x[0] === w)[1], exact: true }).click(); assert.match(await p.verdict(), /^Right/); await p.tap1(/^Next/); await p.locator('.verdict').waitFor({ state: 'detached' }); }
    await p.getByText('Done for today').waitFor(); assert.equal((await p.read('progress')).length, 5, 'still 5 new cards');
  };
  const words = async () => { // pick, then type once a word is known better; slow
    const now = Date.now(), old = (id, s) => ({ id, due: now - 1000, stability: s, difficulty: 5, elapsed_days: 0, scheduled_days: 9, learning_steps: 0, reps: 4, lapses: 0, state: 2, last_review: now - 9 * 86400e3 });
    const p = await open(CLOSED, { unlocked: 1, focus: 'vocab' }, [old('tb:4', 9), old('tb:5', 30)]); await p.tap1('Start'); const n = {};
    for (let i = 0; i < 6; i++) { const w = await p.word(), m = WORDS.find(x => x[0] === w)[1];
      if (await p.locator('.type').count()) { n.type = (n.type || 0) + 1; assert.ok(['ねこ', 'すいぞくかん'].includes(w)); if (n.type === 2) await p.evaluate(() => { const r = Date.now; Date.now = () => r() + 30e3; }); await p.locator('.type input').fill(m === 'aquarium' ? 'aquaruim' : m); await p.tap1('Check');
        assert.match(await p.verdict(), n.type === 2 ? /took a while/ : m === 'aquarium' ? /small typo/ : /^Right$/); if (n.type === 2) { await p.shot('an-slow'); assert.ok(await p.getByRole('button', { name: /^Good/ }).isVisible()); } }
      else { n.pick = (n.pick || 0) + 1; assert.equal(await p.locator('.choices button').count(), 4); if (n.pick === 1) { await p.shot('an-pick'); await p.locator('.choices button').filter({ hasNotText: m }).first().click(); assert.match(await p.verdict(), /Not quite. “.+” is /); await p.shot('an-pick-wrong'); } else await p.getByRole('button', { name: m, exact: true }).click(); }
      await p.tap1(/^Next/); await p.locator('.verdict').waitFor({ state: 'detached' }); }
    assert.equal(n.type, 2);
  };
  const kanji = async () => { const p = await open({ width: 890, height: 626 }, { unlocked: 3, focus: 'kanji' }); await p.tap1('Start');
    for (let i = 0; i < 8; i++) { if (/Kanji/.test(await p.locator('.tag').innerText())) break; await p.tap1('Show me'); await p.tap1('Next'); }
    assert.equal(await p.locator('.face rt').count(), 0, 'the reading is hidden'); await p.shot('an-kanji'); const r = await p.evaluate(async () => { const { KANJI } = await import('/data/kanji.js'), C = await import('/js/core.js'), A = await import('/js/answer.js'); const t = document.querySelector('.word').textContent; return A.toRomaji(C.readingOf(KANJI.find(k => A.withoutReading(k.word) === t).word)); });
    await p.locator('.type input').fill(r); await p.tap1('Check'); assert.equal(await p.verdict(), 'Right'); assert.ok(await p.locator('.face rt').count() > 0); await p.shot('an-kanji-right'); };
  const sizes = async () => { await Promise.all([[382, 580], [466, 678], [890, 626], [626, 890], [678, 382]].map(async ([width, height]) => { const n = `${width}x${height}`, p = await open({ width, height }, { unlocked: 2, focus: 'vocab' });
    const fits = async what => { const bad = await p.evaluate(() => { const r = e => e.getBoundingClientRect(), f = r(document.querySelector('.face')); const out = [...document.querySelectorAll('.study button, .study input, .verdict')].filter(e => !e.closest('.panes') && (r(e).left < 0 || r(e).right > innerWidth || r(e).bottom > innerHeight || r(e).top < f.top && !e.closest('header') || e.scrollWidth > e.clientWidth + 1)).map(e => e.textContent || e.tagName); const w = r(document.querySelector('.word')); if (w.left < f.left || w.right > f.right || (!document.querySelector('.answer') && (w.top < f.top - 1 || w.bottom > f.bottom + 1))) out.push('word'); if (document.documentElement.scrollHeight > innerHeight + 1) out.push('scrolls'); return out; }); assert.deepEqual(bad, [], `${what} ${n}`); };
    await p.tap1('Start'); const got = new Set();
    for (let i = 0; i < 6; i++) { const k = await p.locator('.type').count() ? 'type' : 'pick'; await fits(k); if (k === 'pick' && !got.has(k)) await p.shot(`an-size-${n}`); got.add(k);
      if (k === 'type') { // on-screen keyboard: Chromium has none, so shrink the view the way iOS reports it
        await p.evaluate(h => { const r = document.documentElement; r.classList.add('typing'); r.style.setProperty('--view', h + 'px'); r.style.setProperty('--view-top', '0px'); }, Math.max(210, height - 330)); await p.waitForTimeout(30);
        const o = await p.evaluate(() => { const v = parseFloat(document.documentElement.style.getPropertyValue('--view')), r = e => document.querySelector(e).getBoundingClientRect(); return [r('.type').bottom <= v, r('.word').bottom <= r('.face').bottom + 2, r('.word').top >= r('.face').top - 2]; }); if (height >= 540) assert.deepEqual(o, [true, true, true], `keyboard ${n}`); await p.shot(`an-keys-${n}`); await p.evaluate(() => { document.documentElement.classList.remove('typing'); });
        await p.locator('.type input').fill('wrong'); await p.tap1('Check'); } else await p.locator('.choices button').first().click();
      await fits('after ' + k); await p.tap1(/^Next/); await p.locator('.verdict').waitFor({ state: 'detached' }); }
    assert.equal(got.size, 2); })); };
  try { const r = await Promise.allSettled([flow(), words(), kanji(), sizes()]); const bad = r.filter(x => x.status === 'rejected'); bad.forEach(x => console.error(String(x.reason.stack).slice(0, 900))); assert.deepEqual(errors, []); if (bad.length) process.exitCode = 1; else console.log('answer tests passed'); }
  finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
