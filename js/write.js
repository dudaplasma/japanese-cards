// Write mode: which characters exist, which comes next, and how well each is known. No DOM.
// An item is anything that can be practised: { id, prompt, cells, script, group, note?, words? }.
// Kanji can be added as items with script 'kanji' once their strokes are in data/strokes.js.
import { KANA } from './core.js';
import { FULL_OF } from './strokes.js';

const script = c => (/[ぁ-ゖ]/.test(c) ? 'hiragana' : 'katakana');
const item = (id, prompt, group, extra) => ({ id, prompt, cells: [...id], script: script(id), group, ...extra });
const NOTES = { を: 'the particle', ヲ: 'the particle', ぢ: 'chi with marks', ヂ: 'chi with marks', づ: 'tsu with marks', ヅ: 'tsu with marks',
  ウォ: 'u with small o', じ: 'shi with marks', ジ: 'shi with marks', ず: 'su with marks', ズ: 'su with marks' };
const GROUP = { plain: 'basic', dakuten: 'dakuten', handakuten: 'handakuten', combo: 'combo' };

// [word, romaji, meaning]; the character being practised is the one missing from the word.
const WORDS = {
  っ: [['きって', 'kitte', 'stamp'], ['ざっし', 'zasshi', 'magazine'], ['がっこう', 'gakkou', 'school'], ['きっぷ', 'kippu', 'ticket']],
  ッ: [['ベッド', 'beddo', 'bed'], ['カップ', 'kappu', 'cup'], ['サッカー', 'sakkaa', 'soccer'], ['ロボット', 'robotto', 'robot']],
  ー: [['ケーキ', 'keeki', 'cake'], ['ノート', 'nooto', 'notebook'], ['スープ', 'suupu', 'soup'], ['タクシー', 'takushii', 'taxi']],
};
const EXTENDED = { シェ: 'she', チェ: 'che', ツァ: 'tsa', ツェ: 'tse', ツォ: 'tso', ティ: 'ti', ファ: 'fa', フィ: 'fi', フェ: 'fe', フォ: 'fo', ジェ: 'je', ディ: 'di', デュ: 'dyu',
  イェ: 'ye', ウィ: 'wi', ウェ: 'we', ウォ: 'wo', クァ: 'kwa', クィ: 'kwi', クェ: 'kwe', クォ: 'kwo', ツィ: 'tsi', トゥ: 'tu', グァ: 'gwa', ドゥ: 'du',
  ヴァ: 'va', ヴィ: 'vi', ヴ: 'vu', ヴェ: 've', ヴォ: 'vo', テュ: 'tyu', フュ: 'fyu', ヴュ: 'vyu' };

const extra = [['ヲ', 'wo', 'basic'], ['ヂ', 'ji', 'dakuten'], ['ヅ', 'zu', 'dakuten']];
export const ITEMS = [
  ...KANA.map(k => item(k.char, k.romaji, GROUP[k.mark])),
  ...extra.map(([c, r, g]) => item(c, r, g)),
  item('っ', 'small tsu', 'tsu', { words: WORDS.っ }), item('ッ', 'small tsu', 'tsu', { words: WORDS.ッ }),
  item('ー', 'long vowel', 'long', { words: WORDS.ー }),
  ...Object.entries(EXTENDED).map(([c, r]) => item(c, r, 'extended')),
].map(i => (NOTES[i.id] ? { ...i, note: NOTES[i.id] } : i));
export const ITEM = new Map(ITEMS.map(i => [i.id, i]));

/* Dictionary order, for the chart and for practising in order. */
const ROWS = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもや ゆ よらりるれろわ   をん    ';
const hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const rank = i => {
  const [b, mark = ''] = hira(i.cells[0]).normalize('NFD');
  const small = i.cells[1] ? hira(i.cells[1]).codePointAt(0) : 0;
  return ROWS.indexOf(hira(FULL_OF[b] || b)) * 1000 + (mark === '\u3099' ? 1 : mark === '\u309a' ? 2 : 0) * 400 + (small ? small - 0x3040 : 0);
};
export const chartPlace = i => { const at = ROWS.indexOf(hira(i.id)); return { row: Math.floor(at / 5) + 1, col: (at % 5) + 1 }; };
const GROUP_ORDER = ['basic', 'dakuten', 'handakuten', 'combo', 'tsu', 'long', 'extended'];
export const GROUP_NAMES = { basic: 'Basic', dakuten: 'Dakuten ゛', handakuten: 'Handakuten ゜', combo: 'Combinations, small ya yu yo', tsu: 'Small tsu', long: 'Long vowel mark ー', extended: 'For foreign words, like ファ' };
export const SCRIPTS = { katakana: 'Katakana', hiragana: 'Hiragana' };
export const groupsOf = s => GROUP_ORDER.filter(g => ITEMS.some(i => i.script === s && i.group === g));
export const itemsIn = (s, g) => ITEMS.filter(i => i.script === s && i.group === g).sort((a, b) => rank(a) - rank(b));

/* ---------- settings ---------- */
export const LOOKALIKE_CHARS = [...'シツソンクケタヌスねれわはほるろ'];
export const ALL_GROUPS = [...Object.keys(SCRIPTS).flatMap(s => groupsOf(s).map(g => `${s}-${g}`)), 'lookalikes'];
export const DEFAULT_PREFS = { groups: groupsOf('katakana').map(g => `katakana-${g}`), shuffle: true, level: 'normal' };
export function cleanPrefs(p) {
  const groups = Array.isArray(p?.groups) ? ALL_GROUPS.filter(g => p.groups.includes(g)) : [];
  return { groups: groups.length ? groups : DEFAULT_PREFS.groups, shuffle: p?.shuffle !== false, level: ['relaxed', 'normal', 'strict'].includes(p?.level) ? p.level : 'normal' };
}
export function pool(prefs) {
  const on = new Set(prefs.groups);
  const chosen = Object.keys(SCRIPTS).flatMap(s => groupsOf(s).filter(g => on.has(`${s}-${g}`)).flatMap(g => itemsIn(s, g)));
  if (on.has('lookalikes')) for (const c of LOOKALIKE_CHARS) { const i = ITEM.get(c); if (!chosen.includes(i)) chosen.push(i); }
  return chosen;
}

/* ---------- tracking ---------- */
// Per character: totals (misses, hints, skips, rounds), `days` with a clean blank round, and `trouble`, which fades as things go well.
export const EMPTY = { rounds: 0, misses: 0, hints: 0, skips: 0, trouble: 0, days: [] };
const TROUBLE_MAX = 6, KNOWN_DAYS = 3;
const of = (stats, id) => ({ ...EMPTY, ...stats[id] });
const tenth = n => Math.round(n * 100) / 100;
export function recordRound(stats, id, { misses, hints, blank }, day) {
  const s = of(stats, id), clean = blank && !misses && !hints;
  const next = { ...s, rounds: s.rounds + 1, misses: s.misses + misses, hints: s.hints + hints };
  // Slips while tracing count less than slips from memory.
  next.trouble = tenth(clean ? s.trouble * 0.5 : Math.min(TROUBLE_MAX, s.trouble + (misses + hints * 2) * (blank ? 1 : 0.5)));
  if (clean && !s.days.includes(day)) next.days = [...s.days, day].slice(-KNOWN_DAYS);
  // Slipping on a known character from memory brings it back until it goes well on one more day.
  if (blank && !clean && s.days.length >= KNOWN_DAYS) next.days = s.days.slice(1);
  return { ...stats, [id]: next };
}
export function recordSkip(stats, id, { misses, hints }) {
  const s = of(stats, id);
  return { ...stats, [id]: { ...s, skips: s.skips + 1, misses: s.misses + misses, hints: s.hints + hints, trouble: tenth(Math.min(TROUBLE_MAX, s.trouble + 1.5 + misses * 0.5 + hints)) } };
}
export const isKnown = s => !!s && s.days?.length >= KNOWN_DAYS;
export function levelOf(s) {
  if (!s) return 'new';
  if (isKnown(s)) return 'known';
  if (s.trouble >= 2) return 'hard';
  return s.days.length ? 'nearly' : 'learning';
}
export const LEVEL_NAMES = { new: 'Not tried', hard: 'Tricky', learning: 'Learning', nearly: 'Going well', known: 'Known' };
export const weightOf = s => (isKnown(s) ? 0.25 : 1 + (s?.trouble || 0) * 0.75);

export function nextItem(prefs, stats, recent = [], rng = Math.random) {
  const all = pool(prefs), last = recent.at(-1);
  if (!prefs.shuffle) return all[(all.findIndex(i => i.id === last) + 1) % all.length];
  const avoid = new Set(recent.slice(-Math.min(5, all.length - 1)));
  const free = all.filter(i => !avoid.has(i.id));
  let at = rng() * free.reduce((n, i) => n + weightOf(stats[i.id]), 0);
  return free.find(i => (at -= weightOf(stats[i.id])) < 0) || free.at(-1);
}

/* ---------- backup ---------- */
export function cleanWrite(w) {
  if (!w || typeof w !== 'object') return null;
  const n = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0), chars = {};
  for (const [id, s] of Object.entries(w.chars || {})) if (s && typeof s === 'object') chars[id] = { rounds: n(s.rounds), misses: n(s.misses), hints: n(s.hints), skips: n(s.skips),
    trouble: Math.min(TROUBLE_MAX, n(s.trouble)), days: (Array.isArray(s.days) ? s.days : []).filter(d => /^\d{4}-\d\d-\d\d$/.test(d)).slice(-KNOWN_DAYS) };
  return { prefs: cleanPrefs(w.prefs), chars };
}
