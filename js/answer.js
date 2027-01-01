// Checks answers in the daily cards: what to ask, and whether the reply is right. No DOM.
import { State, parseFurigana, readingOf, toHiragana, shuffle } from './core.js';

/* ---------- romaji ---------- */
const TABLE = {};
const row = (kana, names) => { [...kana.matchAll(/[ぁ-ゔ][ぁぃぅぇぉゃゅょ]?/g)].forEach((m, i) => { TABLE[m[0]] = names.split(' ')[i]; }); };
row('あいうえおかきくけこさしすせそたちつてとなにぬねの', 'a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no');
row('はひふへほまみむめもやゆよらりるれろわをん', 'ha hi fu he ho ma mi mu me mo ya yu yo ra ri ru re ro wa o n');
row('がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽゔ', 'ga gi gu ge go za ji zu ze zo da ji zu de do ba bi bu be bo pa pi pu pe po vu');
for (const [k, r] of Object.entries({ き: 'ky', ぎ: 'gy', し: 'sh', じ: 'j', ち: 'ch', に: 'ny', ひ: 'hy', び: 'by', ぴ: 'py', み: 'my', り: 'ry' }))
  for (const [y, v] of [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o']]) TABLE[k + y] = r + v;
Object.assign(TABLE, { てぃ: 'ti', でぃ: 'di', ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo', うぃ: 'wi', うぇ: 'we', うぉ: 'wo', しぇ: 'she', じぇ: 'je', ちぇ: 'che' });
export function toRomaji(kana) {
  const s = toHiragana(kana); let out = '', double = false;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === 'っ') { double = true; continue; }
    if (s[i] === 'ー') { out += out.at(-1) || ''; continue; }
    let r = TABLE[s.slice(i, i + 2)];
    if (r && s.length > i + 1) i++; else r = TABLE[s[i]] ?? s[i];
    out += (double ? (r.startsWith('ch') ? 't' : r[0]) : '') + r; double = false;
  }
  return out;
}
// Other spellings people use, brought to one form: si/shi, tu/tsu, zya/jya/ja, matcha/maccha, hon'ya/honya.
const spell = s => s.replace(/['’\-\s]/g, '').replace(/cch/g, 'tch').replace(/[sz]y(?=[auo])/g, m => (m[0] === 's' ? 'sh' : 'j')).replace(/[tc]y(?=[auo])/g, 'ch').replace(/jy/g, 'j')
  .replace(/si/g, 'shi').replace(/ti/g, 'chi').replace(/tu/g, 'tsu').replace(/(^|[^sc])hu/g, '$1fu').replace(/zi|di/g, 'ji').replace(/dzu|du/g, 'zu').replace(/nn(?![aiueoy])/g, 'n').replace(/mb/g, 'nb').replace(/mp/g, 'np');
const LONG = { ā: ['aa'], ī: ['ii'], ū: ['uu'], ē: ['ei', 'ee'], ō: ['ou', 'oo'], â: ['aa'], î: ['ii'], û: ['uu'], ê: ['ei', 'ee'], ô: ['ou', 'oo'] };
const longForms = s => { const m = s.match(/[āīūēōâîûêô]/); return m ? LONG[m[0]].flatMap(v => longForms(s.replace(m[0], v))) : [s]; };
export function sameReading(given, kana) {
  const g = given.normalize('NFKC').toLowerCase().trim(), want = toRomaji(kana);
  if (!g) return false;
  if (/[ぁ-ヿ]/.test(g)) return toRomaji(g.replace(/\s/g, '')) === want;
  return longForms(g).some(x => x === want || spell(x) === spell(want));
}
function sameSound(given, card) { // one katakana: "ti" is ティ there, but also an accepted spelling of チ
  const g = given.normalize('NFKC').toLowerCase().trim(), want = card.meaning.split(' ')[0];
  if (/[ぁ-ヿ]/.test(g)) return toHiragana(g) === toHiragana(card.word);
  if (g === want) return true;
  return !/[ァィェォ]/.test(card.word) && (spell(g) === spell(want) || (card.word === 'ン' && g === 'nn') || (card.word === 'ヲ' && g === 'wo'));
}

/* ---------- meanings ---------- */
const SAME = [['hello', 'hi'], ['goodbye', 'bye', 'good bye'], ['thank you', 'thanks', 'thank you very much'], ['excuse me', 'pardon me'], ['im sorry', 'sorry'], ['telephone', 'phone'], ['university', 'college', 'uni'],
  ['usa', 'america', 'united states', 'us', 'united states of america'], ['britain', 'uk', 'united kingdom', 'great britain'], ['south korea', 'korea'], ['tv', 'television'],
  ['mother', 'mom', 'mum'], ['father', 'dad'], ['older sister', 'big sister', 'elder sister'], ['older brother', 'big brother', 'elder brother'], ['younger sister', 'little sister'], ['younger brother', 'little brother'],
  ['pm', 'afternoon'], ['am', 'morning'], ['thats right', 'that is right'], ['yes', 'yeah'], ['zero', '0'], ['one', '1'], ['two', '2'], ['three', '3'], ['four', '4'], ['five', '5'], ['six', '6'], ['seven', '7'], ['eight', '8'], ['nine', '9'], ['ten', '10'],
  ['one hundred', '100', 'hundred'], ['one thousand', '1000', 'thousand'], ['ten thousand', '10000']];
const plain = s => s.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f.'’‘`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(?:(?:a|an|the|to|be|my) )+(?=.)/, '');
const parts = s => s.split(/[;,\/、]| or /).map(plain).filter(Boolean);
const bare = s => s.replace(/\([^)]*\)/g, ' ');
export function meanings(text) {
  const out = new Set([...parts(bare(text)), plain(bare(text)), plain(text.replace(/[()]/g, ' '))].filter(Boolean));
  for (const m of [...out]) for (const g of SAME) if (g.includes(m)) g.forEach(x => out.add(x));
  return out;
}
function distance(a, b) { // letters added, missing, changed or swapped
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
// `others` are meanings of other cards: a word that means something else is a mistake, not a typo.
export function checkMeaning(given, text, others = new Set()) {
  const ok = meanings(text), said = parts(given);
  if (!said.length) return { right: false };
  if (ok.has(plain(given)) || said.every(x => ok.has(x))) return { right: true };
  const near = x => !others.has(x) && [...ok].some(m => distance(x, m) <= (m.length >= 9 ? 2 : m.length >= 5 ? 1 : 0));
  return said.every(x => ok.has(x) || near(x)) ? { right: true, typo: true } : { right: false };
}

/* ---------- questions ---------- */
const TYPE_FROM = 7; // days of memory strength before a word's meaning is typed instead of picked
const SIGNS = ['long vowel', 'small tsu (short pause)', 'n', 'no']; // ー and ッ have no sound to type
const typeable = text => parts(bare(text)).some(p => p.split(' ').length <= 3) && !/^said /i.test(text);
export function makeQuestion(card, progress, cards, rng = Math.random) {
  if (card.deck === 'kanji') return { kind: 'reading', slow: 12, hint: 'Reading, in kana or romaji' };
  if (card.deck === 'katakana') return /^[ーッ]$/.test(card.word) ? { kind: 'pick', slow: 12, options: shuffle(SIGNS.map(text => ({ text, right: text === card.meaning })), rng) }
    : { kind: 'sound', slow: 8, hint: 'Sound, like “ka”' };
  if (progress?.state === State.Review && progress.stability >= TYPE_FROM && typeable(card.meaning)) return { kind: 'meaning', slow: 12, hint: 'Meaning in English' };
  const mine = meanings(card.meaning), base = plain(bare(card.meaning));
  // Wrong answers from the same part of the book first, never ones that would also be right.
  const fair = c => c.id !== card.id && c.meaning !== card.meaning && (plain(bare(c.meaning)) === base ? /\(/.test(c.meaning) && /\(/.test(card.meaning) : ![...meanings(c.meaning)].some(m => mine.has(m)));
  const near = c => (c.deck !== 'vocab' ? 3 : c.section && c.section === card.section ? 0 : c.lesson === card.lesson ? 1 : 2);
  const options = [{ text: card.meaning, right: true }];
  for (const c of shuffle(cards.filter(c => c.deck !== 'katakana' && fair(c)), rng).sort((a, b) => near(a) - near(b))) {
    if (options.length >= 4) break;
    if (!options.some(o => o.text === c.meaning)) options.push({ text: c.meaning, id: c.id, right: false });
  }
  return { kind: 'pick', slow: 12, options: shuffle(options, rng) };
}
export function checkTyped(given, card, kind, cards) {
  if (kind === 'sound') return { right: sameSound(given, card) };
  if (kind === 'reading') return { right: sameReading(given, readingOf(card.word)) };
  const others = new Set(cards.filter(c => c.deck === 'vocab' && c.id !== card.id).flatMap(c => [...meanings(c.meaning)]));
  return checkMeaning(given, card.meaning, others);
}
export const isSlow = (q, firstTouch, total) => firstTouch > q.slow * 1000 || total > q.slow * 3000;
export const withoutReading = word => parseFurigana(word).map(s => s.t).join('');

/* ---------- "I was right" ---------- */
// { id, at, kind, given } or { id, at, kind: 'pick', picked }. The expected answer is looked up from the card.
const KEEP = 300;
export const addDispute = (list, d) => [...list, d].slice(-KEEP);
// For the online backup: what was typed for a textbook card could be textbook text, so it stays on the phone.
export const withoutText = list => list.map(({ given, ...d }) => (given != null && !d.id.startsWith('tb:') ? { ...d, given } : d));
export function cleanDisputes(list) {
  const s = v => (typeof v === 'string' ? v.slice(0, 200) : undefined);
  return (Array.isArray(list) ? list : []).filter(d => d && typeof d.id === 'string' && Number.isFinite(d.at))
    .map(d => JSON.parse(JSON.stringify({ id: d.id, at: d.at, kind: s(d.kind) || '', given: s(d.given), picked: s(d.picked) }))).slice(-KEEP);
}
export function mergeDisputes(a, b) {
  const m = new Map();
  for (const d of [...a, ...b]) { const k = `${d.id} ${d.at}`; m.set(k, { ...m.get(k), ...d }); }
  return [...m.values()].sort((x, y) => x.at - y.at).slice(-KEEP);
}
