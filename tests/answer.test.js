import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as A from '../js/answer.js';
import { KATAKANA } from '../data/katakana.js';
import { KANJI } from '../data/kanji.js';

const kata = w => KATAKANA.find(c => c.word === w), V = (id, word, meaning, section = 'a', lesson = 1) => ({ id: `tb:${id}`, deck: 'vocab', word, reading: word, meaning, example: '', lesson, order: 1, section });
const vocab = [V(1, 'ねこ', 'cat'), V(2, 'いぬ', 'dog'), V(3, 'はは', 'mother'), V(4, 'しごと', 'task; work'), V(5, 'とり', 'bird', 'b'), V(6, 'しょくば', 'work place; work', 'a'), V(7, 'やあ', 'Hey (casual)'), V(8, 'もしもし', 'Hey (polite)')];
const sound = (g, w) => A.checkTyped(g, kata(w), 'sound', []).right;

test('every katakana accepts its own sound and no other basic sound', () => {
  const all = KATAKANA.filter(c => !/^[ーッ]$/.test(c.word));
  for (const c of all) { const r = c.meaning.split(' ')[0]; assert.ok(sound(r, c.word) && sound(` ${r.toUpperCase()} `, c.word), c.word);
    for (const o of all) { const x = o.meaning.split(' ')[0]; if (x !== r) assert.ok(!sound(x, c.word) || /[ヲヂヅ]/.test(c.word + o.word) || (c.word === 'チ' && x === 'ti') || (c.word === 'ジ' && x === 'di'), `${x} accepted for ${c.word}`); } }
  for (const [g, w] of [['si', 'シ'], ['tu', 'ツ'], ['hu', 'フ'], ['sya', 'シャ'], ['zyo', 'ジョ'], ['tya', 'チャ'], ['wo', 'ヲ'], ['nn', 'ン'], ['し', 'シ'], ['シ', 'シ']]) assert.ok(sound(g, w), `${g} ${w}`);
  for (const [g, w] of [['tsu', 'シ'], ['so', 'ン'], ['n', 'ソ'], ['chi', 'ティ'], ['fa', 'ハ'], ['kya', 'キ'], ['つ', 'シ']]) assert.ok(!sound(g, w), `${g} ${w}`);
});
test('kanji readings work in kana and romaji, and every kanji card accepts its own', () => {
  for (const c of KANJI) { const r = C.readingOf(c.word); for (const g of [r, A.toRomaji(r)]) assert.ok(A.checkTyped(g, c, 'reading', []).right, `${g} ${c.word}`); assert.match(A.toRomaji(r), /^[a-z]+$/, r); assert.doesNotMatch(A.withoutReading(c.word), /\[/); }
  const ok = [['gakkou', 'がっこう'], ['gakkō', 'がっこう'], ['toukyou', 'とうきょう'], ['ookii', 'おおきい'], ['ōkii', 'おおきい'], ['onna', 'おんな'], ['onnna', 'おんな'], ["kin'youbi", 'きんようび'], ['kinyoubi', 'きんようび'], ['honn', 'ほん'], ['shinbun', 'しんぶん'], ['shimbun', 'しんぶん'], ['matchi', 'まっち'], ['ジュウ', 'じゅう'], ['zyuu', 'じゅう']];
  for (const [g, k] of ok) assert.ok(A.sameReading(g, k), `${g} ${k}`);
  for (const [g, k] of [['gako', 'がっこう'], ['gakko', 'がっこう'], ['ona', 'おんな'], ['hito', 'ひとつ'], ['', 'ひと'], ['obasan', 'おばあさん']]) assert.ok(!A.sameReading(g, k), `${g} ${k}`);
});
test('meanings: any listed one, common synonyms and small typos, but not other words', () => {
  const ok = (g, m, o) => A.checkMeaning(g, m, o);
  for (const [g, m] of [['work', 'task; work'], ['task, work', 'task; work'], ['a student', 'student'], ['Yes', 'yes (informal うん)'], ['phone', 'telephone'], ['America', 'United States'], ["I’m hungry", "I'm hungry"], ['im hungry', "I'm hungry"], ['see', 'to see, to watch'], ['hi', 'Hello; hey there'], ['one', 'one (thing)'], ['one thing', 'one (thing)'], ['seven', 'seven (number なな)'], ['mom', 'mother'], ['oclock', "o'clock"]]) assert.deepEqual(ok(g, m), { right: true }, `${g} / ${m}`);
  assert.deepEqual(ok('aquaruim', 'aquarium'), { right: true, typo: true }); assert.deepEqual(ok('public libary card', 'public library card'), { right: true, typo: true });
  for (const [g, m] of [['dog', 'cat'], ['cat, dog', 'cat'], ['', 'cat'], ['!!', 'cat'], ['car', 'cat'], ['younger sister', 'older sister'], ['brother', 'mother']]) assert.equal(ok(g, m).right, false, `${g} / ${m}`);
  assert.equal(ok('mouth', 'month', new Set(['mouth'])).right, false);
});
test('the right question for each card', () => {
  const rv = s => ({ state: C.State.Review, stability: s }), q = (c, p) => A.makeQuestion(c, p, [...vocab, ...KANJI]);
  assert.equal(q(kata('ア')).kind, 'sound'); assert.equal(q(KANJI[0]).kind, 'reading');
  assert.equal(q(vocab[0]).kind, 'pick'); assert.equal(q(vocab[0], rv(3)).kind, 'pick'); assert.equal(q(vocab[0], rv(8)).kind, 'meaning');
  assert.equal(q(V(9, 'x', 'Said by shop staff'), rv(30)).kind, 'pick');
  for (const w of ['ー', 'ッ']) { const o = q(kata(w)).options; assert.equal(o.length, 4); assert.equal(o.filter(x => x.right).length, 1); }
  for (let i = 0; i < 200; i++) for (const c of vocab) { const o = q(c).options; assert.equal(o.length, 4); assert.equal(o.filter(x => x.right).length, 1); assert.equal(new Set(o.map(x => x.text)).size, 4);
    if (c.meaning === 'task; work') assert.ok(!o.some(x => x.text === 'work place; work'), 'two right answers'); }
  assert.equal(A.makeQuestion(vocab[0], null, [vocab[0], ...KANJI]).options.length, 4, 'fills up from the kanji cards');
});
test('slow answers', () => { const q = { slow: 8 }; assert.ok(!A.isSlow(q, 7e3, 12e3)); assert.ok(A.isSlow(q, 9e3, 10e3)); assert.ok(A.isSlow(q, 1e3, 25e3)); });
test('a shown new card waits for others, and is still asked when it is the only one', () => {
  const now = Date.now(), st = { cards: KATAKANA, progress: new Map(), day: C.emptyDay(now), settings: C.DEFAULT_SETTINGS }, first = C.nextCard(st, now);
  assert.notEqual(C.nextCard(st, now, first.id, new Set([first.id])).id, first.id);
  assert.equal(C.nextCard({ ...st, cards: [first] }, now, first.id, new Set([first.id])).id, first.id);
});
test('"I was right" answers: kept in backups, without textbook text online', () => {
  const disputes = [{ id: 'tb:1', at: 1, kind: 'meaning', given: 'kitty' }, { id: 'tb:2', at: 2, kind: 'pick', picked: 'tb:1' }, { id: KANJI[0].id, at: 3, kind: 'reading', given: 'ichi' }];
  const st = { progress: new Map(), day: C.emptyDay(0), drill: {}, settings: C.DEFAULT_SETTINGS, imported: [], write: null, disputes }, make = full => JSON.stringify(C.makeBackup(st, { full, device: 'd', now: 0 }));
  assert.deepEqual(C.readBackup(make(true)).disputes, disputes);
  assert.ok(!make(false).includes('kitty') && make(false).includes('ichi')); assert.equal(C.readBackup(make(false)).disputes.length, 3);
  assert.deepEqual(A.mergeDisputes(C.readBackup(make(false)).disputes, disputes), disputes, 'text on the phone survives a restore');
  const old = JSON.parse(make(true)); delete old.disputes; delete old.settings.check; const r = C.readBackup(JSON.stringify(old)); assert.deepEqual(r.disputes, []); assert.equal(r.settings.check, true);
});
