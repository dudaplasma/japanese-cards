import test from 'node:test';
import assert from 'node:assert/strict';
import { STROKES as T } from '../data/strokes.js';
import { checkStroke, glyph, FULL_OF } from '../js/strokes.js';
import * as W from '../js/write.js';
import * as C from '../js/core.js';
import { write, reverse, shift, random } from './hand.js';

const check = (strokes, char, level) => strokes.map((s, i) => checkStroke(s, char, i, T, level).ok);
const passes = (strokes, char, level) => strokes.length === glyph(char, T).length && check(strokes, char, level).every(Boolean);
const chars = [...new Set(W.ITEMS.flatMap(i => i.cells))];

test('every item has strokes, and the requested groups are there', () => {
  assert.equal(W.ITEMS.length, 244); assert.equal(new Set(W.ITEMS.map(i => i.id)).size, 244);
  for (const i of W.ITEMS) for (const c of i.cells) assert.ok(T[c], c);
  for (const c of ['ファ', 'ティ', 'ドゥ', 'きゃ', 'ぴょ', 'っ', 'ッ', 'ー', 'ヲ']) assert.ok(W.ITEM.has(c), c);
  for (const i of W.ITEMS) for (const [word] of i.words || []) assert.equal([...word].filter(c => c === i.id).length, 1, word);
  assert.deepEqual(W.pool({ groups: ['lookalikes'] }).map(i => i.id), W.LOOKALIKE_CHARS);
  assert.ok(W.pool(W.DEFAULT_PREFS).every(i => i.script === 'katakana') && W.DEFAULT_PREFS.shuffle);
});
test('clean writing passes for every character at every strictness', () => {
  for (const c of chars) for (const l of ['relaxed', 'normal', 'strict']) assert.ok(passes(write(c), c, l), `${c} ${l}`);
});
test('reversed strokes never pass (the handakuten ring may go either way)', () => {
  const r = random(5);
  for (const c of chars) for (let n = 0; n < 5; n++) write(c, n ? 1 : 0, r).forEach((s, i) => { if (glyph(c, T)[i].features.straight > 0.12) assert.ok(!checkStroke(reverse(s), c, i, T, 'relaxed').ok, `${c} ${i + 1}`); });
});
test('normal quick writing passes, and strictness changes how much is forgiven', () => {
  const rate = (k, l) => { const r = random(3); let ok = 0, n = 0; for (const c of chars) for (let i = 0; i < 12; i++) for (const o of check(write(c, k, r), c, l)) { n++; ok += o; } return ok / n; };
  assert.ok(rate(1, 'normal') > 0.99); assert.ok(rate(1.6, 'normal') > 0.88);
  assert.ok(rate(1.6, 'relaxed') > rate(1.6, 'normal') && rate(1.6, 'normal') > rate(1.6, 'strict') + 0.1);
});
test('lookalikes are told apart at every strictness', () => {
  const groups = ['シツ', 'ソン', 'クケ', 'ヌス', 'ねれわ', 'はほ', 'るろ', ...Object.entries(FULL_OF).map(p => p.join(''))];
  for (const l of ['relaxed', 'normal', 'strict']) for (const g of groups) for (const want of g) for (const got of g) if (want !== got) {
    assert.ok(!passes(write(got), want, l), `${got} accepted as ${want} (${l})`);
    const r = random(9); let n = 0; for (let i = 0; i < 100; i++) n += passes(write(got, 1, r), want, l);
    assert.ok(n <= 8, `${got} accepted as ${want} ${n}% (${l})`);
  }
});
test('small kana must be small and in the lower left', () => {
  const small = write('ゃ');
  assert.ok(passes(small, 'ゃ')); assert.ok(!passes(write('や'), 'ゃ')); assert.ok(!passes(small, 'や'));
  assert.ok(!passes(shift(small, 25, -40), 'ゃ')); assert.ok(passes(shift(small, 5, -5), 'ゃ'));
});
test('a tap is not a miss', () => assert.equal(checkStroke([[50, 50], [50.5, 50]], 'シ', 0, T).why, 'tap'));
test('known after 3 clean blank rounds on different days, then shown less', () => {
  const clean = { misses: 0, hints: 0, blank: true }; let s = {};
  for (const d of ['2027-01-01', '2027-01-01', '2027-01-01', '2027-01-02']) s = W.recordRound(s, 'シ', clean, d);
  assert.equal(W.levelOf(s.シ), 'nearly');
  s = W.recordRound(s, 'シ', { ...clean, blank: false }, '2027-01-03'); assert.ok(!W.isKnown(s.シ));
  s = W.recordRound(s, 'シ', { ...clean, hints: 1 }, '2027-01-03'); assert.ok(!W.isKnown(s.シ));
  s = W.recordRound(s, 'シ', clean, '2027-01-03'); assert.equal(W.levelOf(s.シ), 'known');
  s = W.recordRound(s, 'ツ', { misses: 4, hints: 2, blank: true }, '2027-01-03'); assert.equal(W.levelOf(s.ツ), 'hard');
  s = W.recordSkip(s, 'ソ', { misses: 1, hints: 0 }); assert.deepEqual([s.ソ.skips, s.ソ.misses], [1, 1]);
  const prefs = { groups: ['lookalikes'], shuffle: true }, n = {}; let recent = []; const r = random(4);
  for (let i = 0; i < 8000; i++) { const it = W.nextItem(prefs, s, recent, r); assert.ok(!recent.slice(-5).includes(it.id)); recent = [...recent, it.id].slice(-6); n[it.id] = (n[it.id] || 0) + 1; }
  assert.ok(n.ツ > n.ヌ * 1.5 && n.シ < n.ヌ * 0.5, JSON.stringify(n));
  assert.ok(!W.isKnown(W.recordRound(s, 'シ', { misses: 1, hints: 0, blank: true }, '2027-01-09').シ));
});
test('in-order practice walks through the whole pool', () => {
  const prefs = { groups: ['katakana-basic'], shuffle: false }; let recent = []; const got = [];
  for (let i = 0; i < 47; i++) { const it = W.nextItem(prefs, {}, recent); recent = [it.id]; got.push(it.id); }
  assert.equal(got.slice(0, 6).join(''), 'アイウエオカ'); assert.equal(got[46], 'ア');
});
test('writing progress is in the backup, and old backups still open', () => {
  const st = { progress: new Map(), day: C.emptyDay(0), drill: {}, settings: C.DEFAULT_SETTINGS, imported: [], write: { prefs: W.DEFAULT_PREFS, chars: W.recordSkip({}, 'シ', { misses: 2, hints: 1 }) } };
  const b = JSON.parse(JSON.stringify(C.makeBackup(st, { full: false, device: 'd', now: 0 })));
  assert.deepEqual(W.cleanWrite(C.readBackup(JSON.stringify(b)).write), st.write);
  delete b.write; assert.equal(W.cleanWrite(C.readBackup(JSON.stringify(b)).write), null);
  assert.deepEqual(W.cleanWrite({ prefs: { groups: ['x'], level: 'y' }, chars: { シ: { misses: 'a', days: [1] } } }).prefs, W.DEFAULT_PREFS);
});
