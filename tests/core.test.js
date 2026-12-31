import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import { KANJI } from '../data/kanji.js';
import { KATAKANA } from '../data/katakana.js';
import { parseRepo } from '../js/github.js';

const DAY = 86400e3;
const T = new Date(2027, 0, 10, 12).getTime();
const all = [...KATAKANA, ...KANJI];
const mk = (over = {}) => ({ cards: all, progress: new Map(), day: C.emptyDay(T), settings: { ...C.DEFAULT_SETTINGS }, ...over });
const learned = (id, due, last = due - 10 * DAY) => ({ id, due, stability: 10, difficulty: 5, elapsed_days: 0, scheduled_days: 10, learning_steps: 0, reps: 3, lapses: 0, state: 2, last_review: last });
function session(s, now, rate) {
  let n = 0, last, c;
  while ((c = C.nextCard(s, now, last))) {
    assert.ok(++n < 500, 'session ends');
    const p = s.progress.get(c.id);
    s.day = C.recordAnswer(C.today(s.day, now), c.id, !p);
    s.progress.set(c.id, C.outcomes(c.id, p, now)[rate(c, n)]);
    last = c.id; now += 10e3;
  }
  return n;
}

test('kanji follow Genki lessons 3-12 and card data is complete', () => {
  assert.equal(KANJI.length, 145);
  assert.equal(new Set(all.map(c => c.id)).size, all.length);
  const n = {}; KANJI.forEach(k => { n[k.lesson] = (n[k.lesson] || 0) + 1; });
  assert.deepEqual(n, { 3: 15, 4: 14, 5: 14, 6: 15, 7: 14, 8: 14, 9: 15, 10: 14, 11: 16, 12: 14 });
  const leftover = /[\u3400-\u9fff々]/;
  for (const k of KANJI) {
    assert.ok(/^(.*\]\S*) ([A-Za-z0-9].*)$/.test(k.also) && k.translation, k.kanji);
    assert.ok(C.plainText(k.word).includes(k.kanji), k.kanji);
    // every kanji shown must have furigana
    for (const f of [k.word, k.example, k.also]) for (const seg of C.parseFurigana(f)) {
      assert.ok(seg.r || !leftover.test(seg.t), `${k.kanji}: ${f}`);
      assert.ok(!/[\[\]]/.test(seg.t), `${k.kanji}: ${f}`);
    }
  }
  for (const k of KATAKANA) if (k.example) {
    assert.ok(k.example.includes(k.word), k.word);
    assert.equal(C.toHiragana(k.example), k.exampleReading, k.example);
  }
});
test('5 new cards a day, and tomorrow brings 5 more', () => {
  const s = mk();
  session(s, T, () => C.Rating.Good);
  assert.equal(s.progress.size, 5);
  assert.equal(C.nextCard(s, T + 3600e3), null);
  session(s, T + DAY, () => C.Rating.Good);
  assert.equal(s.progress.size, 10);
});
test('reviews stop at 50 and the most forgotten come first', () => {
  const cards = Array.from({ length: 200 }, (_, i) => ({ id: `tb:${i}`, deck: 'vocab', lesson: 1, order: i }));
  const progress = new Map(cards.map((c, i) => [c.id, learned(c.id, T - DAY, T - (i + 2) * DAY)]));
  const s = mk({ cards, progress });
  assert.equal(C.plan(s, T).reviews.length, 50);
  assert.equal(C.nextCard(s, T).id, 'tb:199');
  session(s, T, (c, n) => (n % 7 === 0 ? C.Rating.Again : C.Rating.Good));
  assert.equal(s.day.reviews.length, 50);
  assert.equal(C.plan(s, T + 3600e3).reviews.length, 0);
});
test('Again brings a card back in the same session', () => {
  const s = mk(); const c = C.nextCard(s, T);
  s.day = C.recordAnswer(s.day, c.id, true);
  s.progress.set(c.id, C.outcomes(c.id, null, T)[C.Rating.Again]);
  assert.notEqual(C.nextCard(s, T + 5e3, c.id).id, c.id);
  assert.equal(C.nextCard(s, T + 2 * 60e3, 'x').id, c.id);
});
test('locked lessons give no new cards, and reviews survive re-locking', () => {
  const known = new Map(KATAKANA.map(c => [c.id, learned(c.id, T + 30 * DAY)]));
  const s = mk({ progress: known });
  assert.equal(C.plan(s, T).fresh.length, 0);
  s.settings.unlocked = 3;
  assert.deepEqual(C.plan(s, T).fresh.map(c => c.kanji), ['一', '二', '三', '四', '五']);
  s.progress.set('kj:一', learned('kj:一', T - 1)); s.settings.unlocked = 2;
  assert.deepEqual(C.plan(s, T).reviews.map(c => c.id), ['kj:一']);
  assert.ok(C.readyToUnlock(all, known, 2));
  assert.ok(!C.readyToUnlock(all, new Map(), 2));
});
test('a day starts at 4 am', () => {
  assert.equal(C.dayKey(new Date(2027, 0, 11, 2)), '2027-01-10');
  assert.equal(C.dayKey(new Date(2027, 0, 11, 4)), '2027-01-11');
  assert.equal(C.endOfDay(new Date(2027, 0, 11, 2)), new Date(2027, 0, 11, 4).getTime());
  assert.equal(C.endOfDay(new Date(2027, 0, 31, 12)), new Date(2027, 1, 1, 4).getTime());
});
test('buttons get longer from Again to Easy', () => {
  const o = C.outcomes('x', learned('x', T), T);
  assert.ok(o[1].due < o[2].due && o[2].due <= o[3].due && o[3].due < o[4].due);
  assert.equal(C.intervalLabel(60e3), '1 min'); assert.equal(C.intervalLabel(DAY), '1 day');
});
test('furigana', () => {
  assert.deepEqual(C.parseFurigana('学校[がっこう]に行[い]く'), [{ t: '学校', r: 'がっこう' }, { t: 'に' }, { t: '行', r: 'い' }, { t: 'く' }]);
  assert.equal(C.alignReading('食べる', 'たべる'), '食[た]べる');
  assert.equal(C.readingOf(C.alignReading('食べ物', 'たべもの')), 'たべもの');
  assert.equal(C.alignReading('テレビ', 'てれび'), 'テレビ');
  assert.equal(C.alignReading('食べる', 'のむ'), null);
});
test('CSV: quotes, separators, encodings and bad rows', () => {
  const head = 'japanese,reading,meaning,example,chapter\r\n';
  const { cards, problems } = C.readCards('\uFEFF' + head +
    '猫,ねこ,"cat, ""kitty""",猫[ねこ]がいます。,Lesson 3\r\nテレビ,,TV,,第4課\r\n犬,,dog,,3\r\n鳥,とり,bird,,\r\n猫,ねこ,cat,,3\r\n鳥,とり,bird, extra, 3, oops\r\n');
  assert.deepEqual(cards.map(c => [c.word, c.reading, c.meaning, c.lesson]), [['猫', 'ねこ', 'cat, "kitty"', 3], ['テレビ', 'テレビ', 'TV', 4]]);
  assert.deepEqual(problems.map(p => p.line), [4, 5, 6, 7]);
  assert.equal(C.readCards('japanese;reading;meaning;example;chapter\n猫;ねこ;cat;;3').cards.length, 1);
  assert.throws(() => C.readCards('猫,ねこ,cat,,3'), /first line/);
  assert.throws(() => C.parseCsv('a,b\n"open,1'), /quotation/);
  assert.equal(C.decodeCsv(new Uint8Array([0x94, 0x4c]).buffer), '猫');
  for (const [s, n] of [['3', 3], ['L3', 3], ['Chapter 12', 12], ['Genki I 3', 3], ['13', null], ['0', null], ['x', null]]) assert.equal(C.lessonNumber(s), n, s);
});
test('re-import keeps ids, and a corrected reading carries progress over', () => {
  const read = t => C.readCards('japanese,reading,meaning,example,chapter\n' + t).cards;
  const old = read('猫,ねこ,cat,,3\n犬,いめ,dog,,3');
  const r = C.planImport(old, read('猫,ねこ,a cat,,3\n犬,いぬ,dog,,3\n鳥,とり,bird,,3'));
  assert.deepEqual([r.added.length, r.updated.length, r.renamed.length], [1, 2, 1]);
  const two = C.planImport(read('一日,いちにち,one day,,3'), read('一日,ついたち,first,,4'));
  assert.equal(two.added.length, 1);
});
test('kana test: 10 different kana, both scripts, every kind of mark', () => {
  assert.equal(C.KANA.length, 142 - 3 + 66); assert.equal(new Set(C.KANA.map(k => k.char)).size, C.KANA.length);
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const t = C.makeKanaTest(); t.forEach(k => seen.add(k.char));
    assert.equal(new Set(t.map(k => k.char)).size, 10);
    for (const s of ['hiragana', 'katakana']) assert.ok(t.filter(k => k.script === s).length >= 4);
    assert.equal(t.filter(k => k.mark === 'dakuten').length, 2); assert.equal(t.filter(k => k.mark === 'handakuten').length, 1); assert.equal(t.filter(k => k.mark === 'combo').length, 2);
  }
  assert.equal(seen.size, C.KANA.length);
  for (const k of C.KANA) for (let i = 0; i < 10; i++) {
    const o = C.kanaOptions(k.char);
    assert.equal(new Set(o.map(x => x.romaji)).size, 4); assert.equal(o.filter(x => x.char === k.char).length, 1);
  }
  assert.deepEqual(['しゃ', 'ジュ', 'ぴょ', 'チャ'].map(c => C.KANA.find(k => k.char === c).romaji), ['sha', 'ju', 'pyo', 'cha']);
  assert.ok(C.kanaOptions('きゃ').every(o => o.char.length === 2)); assert.ok(C.kanaOptions('き').every(o => o.char.length === 1));
  assert.ok(C.kanaOptions('シ').some(o => o.char === 'ツ')); assert.ok(C.kanaOptions('ぱ').some(o => o.char === 'ば'));
});
test('kana test: a miss comes back three questions later, and shows up more in later tests', () => {
  const q = C.makeKanaTest(), after = C.answerTest(q, false);
  assert.equal(after.length, 10); assert.equal(after[3], q[0]); assert.equal(C.answerTest(q, true).length, 9);
  const stats = C.updateKanaStats({}, 'ツ', false); assert.ok(stats.ツ.weak);
  const hits = s => { let n = 0; for (let i = 0; i < 3000; i++) n += C.makeKanaTest(s).some(k => k.char === 'ツ'); return n; };
  assert.ok(hits(stats) > hits({}) * 2);
});
test('GitHub backup has no textbook text; full backup round-trips', () => {
  const imported = C.readCards('japanese,reading,meaning,example,chapter\n猫,ねこ,secretmeaning,猫がいます。,3').cards;
  const progress = new Map([[imported[0].id, learned(imported[0].id, T)]]);
  const st = { progress, day: C.emptyDay(T), drill: {}, settings: C.DEFAULT_SETTINGS, imported };
  const online = JSON.stringify(C.makeBackup(st, { full: false, device: 'd', now: T }));
  for (const w of ['猫', 'ねこ', 'secretmeaning']) assert.ok(!online.includes(w));
  assert.equal(C.readBackup(online).cards, null);
  const back = C.readBackup(JSON.stringify(C.makeBackup(st, { full: true, device: 'd', now: T })));
  assert.deepEqual(back.cards, imported); assert.deepEqual(back.progress, [...progress.values()]);
  assert.throws(() => C.readBackup('{}')); assert.throws(() => C.readBackup(online.replace(/"due":\d+/, '"due":null')));
});
test('long set phrases split at the natural break', () => {
  assert.deepEqual(C.phraseLines('おはようございます'), ['おはよう', 'ございます']);
  assert.deepEqual(C.phraseLines('よろしくおねがいします'), ['よろしく', 'おねがいします']);
  assert.deepEqual(C.phraseLines(C.alignReading('よろしくお願いします', 'よろしくおねがいします')).map(C.plainText), ['よろしく', 'お願いします']);
  for (const w of ['おはよう', 'おやすみなさい', 'コンピューター', 'あいうえおかきくけこ']) assert.deepEqual(C.phraseLines(w), [w]);
});
test('repository names', () => {
  assert.equal(parseRepo('https://github.com/me/cards.git'), 'me/cards'); assert.equal(parseRepo('me/cards'), 'me/cards'); assert.equal(parseRepo('cards'), null);
});
test('kanji column stays hidden until Lesson 3, and English examples are notes', () => {
  const [c, k] = C.readCards('japanese,reading,meaning,example,chapter,kanji,section\nおちゃ,おちゃ,tea,Casual: ちゃ,L01,お茶,drinks\nケーキ,けえき,cake,ケーキ です。,L01,,food').cards;
  assert.deepEqual([c.kanji, c.section, c.lesson], ['お茶', 'drinks', 1]);
  assert.equal(C.vocabText(c, 2), 'おちゃ'); assert.deepEqual(C.parseFurigana(C.vocabText(c, 3)), [{ t: 'お' }, { t: '茶', r: 'ちゃ' }]);
  assert.equal(C.vocabText({ ...c, kanji: "食べる" }, 3), "おちゃ");
  assert.ok(C.isEnglishNote(c.example)); assert.ok(!C.isEnglishNote(k.example));
  assert.equal(C.spokenVocab(k), 'ケーキ'); assert.equal(C.spokenSentence(k.example), 'ケーキです。');
  const { kanji, section, ...old } = k;
  assert.equal(C.planImport([old], [k]).updated.length, 1);
  assert.equal(C.planImport([old], [{ ...k, section: '' }]).same.length, 1);
});
