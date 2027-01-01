// Pure logic: no DOM, storage or network, so all of it can be tested in Node.
import { fsrs, createEmptyCard, Rating, State } from '../vendor/ts-fsrs.mjs';
import { KATAKANA, LOOKALIKES } from '../data/katakana.js';
import { withoutText, cleanDisputes } from './answer.js';

export { Rating, State };
export const NEW_PER_DAY = 5;
export const REVIEWS_PER_DAY = 50;
export const LAST_LESSON = 12;
const MIN = 60e3, DAY = 86400e3;
const LEARN_AHEAD = 20 * MIN;

const scheduler = fsrs({ request_retention: 0.9, enable_fuzz: true, enable_short_term: true });

export const DEFAULT_SETTINGS = { unlocked: 2, focus: 'auto', furigana: true, autoplay: true, check: true, theme: 'lavender' };

/* ---------- days ---------- */
// A study day runs from 4 am to 4 am, so late-night sessions count as one day.
export function dayKey(now) {
  const d = new Date(now); d.setHours(d.getHours() - 4);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function endOfDay(now) {
  const d = new Date(now); d.setHours(d.getHours() - 4);
  d.setDate(d.getDate() + 1); d.setHours(4, 0, 0, 0);
  return d.getTime();
}
export const emptyDay = now => ({ key: dayKey(now), new: [], reviews: [] });
export const today = (day, now) => (day && day.key === dayKey(now) ? day : emptyDay(now));

/* ---------- FSRS ---------- */
const pack = (id, c) => ({
  id, due: +new Date(c.due), stability: c.stability, difficulty: c.difficulty,
  elapsed_days: c.elapsed_days || 0, scheduled_days: c.scheduled_days, learning_steps: c.learning_steps || 0,
  reps: c.reps, lapses: c.lapses, state: c.state, last_review: c.last_review ? +new Date(c.last_review) : null,
});
const unpack = (p, now) => p
  ? { ...p, due: new Date(p.due), last_review: p.last_review ? new Date(p.last_review) : undefined }
  : createEmptyCard(new Date(now));

// All four outcomes at once. The one shown on the button is the one that gets saved.
export function outcomes(id, progress, now) {
  const all = scheduler.repeat(unpack(progress, now), new Date(now));
  const out = {};
  for (const r of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]) out[r] = pack(id, all[r].card);
  return out;
}
export function recordAnswer(day, id, wasNew) {
  if (day.new.includes(id) || day.reviews.includes(id)) return day;
  return wasNew ? { ...day, new: [...day.new, id] } : { ...day, reviews: [...day.reviews, id] };
}
// Used by the katakana check. Dates are spread out so known cards don't all return on one day.
export function markKnown(id, now, index) {
  const p = outcomes(id, null, now)[Rating.Easy];
  const days = 4 + (index * 5) % 14;
  return { ...p, due: now + days * DAY, scheduled_days: days };
}
export function intervalLabel(ms) {
  if (ms < 60 * MIN) return `${Math.max(1, Math.round(ms / MIN))} min`;
  if (ms < DAY * 0.9) return `${Math.round(ms / 3600e3)} h`;
  const d = Math.max(1, Math.round(ms / DAY));
  if (d < 31) return `${d} day${d === 1 ? '' : 's'}`;
  if (d < 365) return `${Math.round(d / 30.4)} mo`;
  return `${(d / 365).toFixed(1)} yr`;
}

/* ---------- daily queue ---------- */
const byLesson = (a, b) => a.lesson - b.lesson || a.order - b.order;

export function newSlots(focus, coreLeft, kanaLeft) {
  if (focus === 'katakana') return { katakana: 3, vocab: 1, kanji: 1 };
  if (focus === 'vocab') return { katakana: 1, vocab: 3, kanji: 1 };
  if (focus === 'kanji') return { katakana: 1, vocab: 1, kanji: 3 };
  if (coreLeft > 15) return { katakana: 3, vocab: 2, kanji: 0 };
  if (coreLeft > 0) return { katakana: 2, vocab: 2, kanji: 1 };
  if (kanaLeft > 0) return { katakana: 1, vocab: 2, kanji: 2 };
  return { katakana: 0, vocab: 3, kanji: 2 };
}
export function pickNew({ cards, progress, day, settings }) {
  let room = NEW_PER_DAY - day.new.length;
  if (room <= 0) return [];
  const pool = { katakana: [], vocab: [], kanji: [] };
  const deckOf = new Map();
  for (const c of cards) {
    deckOf.set(c.id, c.deck);
    if (!progress.has(c.id) && c.lesson <= settings.unlocked) pool[c.deck].push(c);
  }
  for (const k in pool) pool[k].sort(byLesson);
  const slots = newSlots(settings.focus, pool.katakana.filter(c => c.core).length, pool.katakana.length);
  for (const id of day.new) if (deckOf.has(id)) slots[deckOf.get(id)]--;
  const picked = [];
  for (const deck of ['katakana', 'vocab', 'kanji'])
    for (let n = slots[deck]; n > 0 && room > 0 && pool[deck].length; n--, room--) picked.push(pool[deck].shift());
  // Slots a deck can't fill go to the others.
  for (const deck of ['katakana', 'vocab', 'kanji'])
    while (room > 0 && pool[deck].length) { picked.push(pool[deck].shift()); room--; }
  return picked;
}
export function plan({ cards, progress, day, settings }, now) {
  day = today(day, now);
  const seenToday = new Set([...day.new, ...day.reviews]);
  const eod = endOfDay(now);
  const learning = [], reviews = [];
  for (const c of cards) {
    const p = progress.get(c.id);
    if (!p) continue;
    if (seenToday.has(c.id)) {
      if (p.state !== State.Review && p.due < eod) learning.push(c);
    } else if (p.due < eod) reviews.push(c);
  }
  learning.sort((a, b) => progress.get(a.id).due - progress.get(b.id).due);
  // Most likely to be forgotten first. Anything over the cap waits, and the app never counts it.
  const recall = new Map(reviews.map(c => [c.id, scheduler.get_retrievability(unpack(progress.get(c.id)), new Date(now), false)]));
  reviews.sort((a, b) => recall.get(a.id) - recall.get(b.id));
  return {
    day, learning,
    reviews: reviews.slice(0, Math.max(0, REVIEWS_PER_DAY - day.reviews.length)),
    fresh: pickNew({ cards, progress, day, settings }),
  };
}
// `waiting` holds new cards that were just shown to you: they're asked a little later.
export function nextCard(state, now, lastId, waiting = new Set()) {
  const { day, learning, reviews, fresh: allNew } = plan(state, now), fresh = allNew.filter(c => !waiting.has(c.id));
  const dueNow = learning.filter(c => state.progress.get(c.id).due <= now);
  const ready = dueNow.find(c => c.id !== lastId);
  if (ready) return ready;
  if (reviews.length || fresh.length) {
    if (!reviews.length) return fresh[0];
    if (!fresh.length) return reviews[0];
    const share = (done, left) => done / (done + left);
    return share(day.new.length, fresh.length) < share(day.reviews.length, reviews.length) ? fresh[0] : reviews[0];
  }
  const soon = [...allNew, ...learning.filter(c => state.progress.get(c.id).due <= now + LEARN_AHEAD)];
  return soon.find(c => c.id !== lastId) || soon[0] || null;
}

/* ---------- lessons ---------- */
export function lessonStats(cards, progress) {
  const out = new Map();
  for (const c of cards) {
    const s = out.get(c.lesson) || out.set(c.lesson, { total: 0, started: 0, learned: 0, decks: {} }).get(c.lesson);
    const d = (s.decks[c.deck] ||= { total: 0, started: 0 });
    const p = progress.get(c.id);
    s.total++; d.total++;
    if (p) { s.started++; d.started++; if (p.state === State.Review) s.learned++; }
  }
  return out;
}
// A suggestion only. You decide when to unlock.
export function readyToUnlock(cards, progress, unlocked) {
  const s = lessonStats(cards, progress).get(unlocked);
  return !!s && s.started === s.total && s.learned >= s.total * 0.8;
}

/* ---------- furigana ---------- */
const KANJI = '\\u3400-\\u9fff々〆ヶ';
// "学校[がっこう]に行[い]く" -> [{t:'学校',r:'がっこう'},{t:'に'},...]. A space before a word marks where its reading starts.
export function parseFurigana(text) {
  const out = [], re = new RegExp(`[ \\u3000]?([${KANJI}0-9０-９]+)\\[([^\\]]+)\\]`, 'g');
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ t: text.slice(last, m.index) });
    out.push({ t: m[1], r: m[2] });
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ t: text.slice(last) });
  return out;
}
export const plainText = text => parseFurigana(text).map(s => s.t).join('');
export const readingOf = text => parseFurigana(text).map(s => s.r || s.t).join('');
// Width in characters. A long reading can be wider than its kanji (furigana is .42 of the size).
export const textWidth = text => parseFurigana(text).reduce((n, s) => n + Math.max([...s.t].length, s.r ? s.r.length * 0.42 : 0), 0);
// Long set phrases read better, and larger, as two lines: おはよう / ございます
const ENDING = /^(.+?)[ \u3000]?((?:ござい(?:ます|ました)|お[ \u3000]?(?:ねが|願\[ねが\])いします|(?:で|ま)した|なさい|ください))$/;
export function phraseLines(text) {
  const m = textWidth(text) > 7 && text.match(ENDING);
  return m ? [m[1], m[2]] : [text];
}
export const toHiragana = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

// Puts a whole-word reading over the kanji only: 食べる + たべる -> 食[た]べる
export function alignReading(word, reading) {
  if (!new RegExp(`[${KANJI}]`).test(word)) return word;
  const parts = word.match(new RegExp(`[${KANJI}0-9０-９]+|[^${KANJI}0-9０-９]+`, 'g'));
  const isKanji = p => new RegExp(`^[${KANJI}0-9０-９]`).test(p);
  const esc = s => toHiragana(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = toHiragana(reading).match(new RegExp('^' + parts.map(p => (isKanji(p) ? '(.+?)' : esc(p))).join('') + '$'));
  if (!m) return null;
  let i = 1;
  return parts.map(p => (isKanji(p) ? ` ${p}[${m[i++]}]` : p)).join('').trim();
}

// Genki starts teaching kanji in Lesson 3, so the CSV's kanji spelling stays hidden until that lesson is unlocked.
export const KANJI_FROM_LESSON = 3;
export function vocabText(card, unlocked) {
  const spelling = unlocked >= KANJI_FROM_LESSON && card.kanji ? alignReading(card.kanji, card.reading) : null;
  return spelling ?? alignReading(card.word, card.reading) ?? card.word;
}
// The example column may hold an English usage note. That is shown as a note and not read aloud.
export function isEnglishNote(text) {
  const latin = (text.match(/[A-Za-z]/g) || []).length, japanese = (plainText(text).match(/[ぁ-ゖァ-ヺ\u3400-\u9fff]/g) || []).length;
  return latin > japanese;
}
// Kana words are spoken as written. Spaces between words would sound like pauses.
export const spokenVocab = c => (KANA_ONLY.test(c.word) ? c.word : c.reading).split(/[\/、]/)[0].replace(/[〜～~（）()\s]/g, '');
export const spokenSentence = text => plainText(text).replace(/[ \u3000]+/g, '');

/* ---------- CSV ---------- */
// Excel on Windows often saves Japanese text as Shift-JIS, so fall back to that.
export function decodeCsv(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('shift_jis').decode(bytes); }
}
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [];
  let row = [], cell = '', quoted = false, line = 1, start = 1;
  const endRow = () => { row.push(cell); if (row.some(c => c.trim())) rows.push({ line: start, cells: row.map(c => c.trim()) }); row = []; cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else { cell += ch; if (ch === '\n') line++; }
    } else if (ch === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n') { if (cell.endsWith('\r')) cell = cell.slice(0, -1); endRow(); start = ++line; }
    else cell += ch;
  }
  endRow();
  if (quoted) throw new Error('A quotation mark is opened but never closed, so the file can’t be read reliably.');
  return rows;
}
// 53-bit hash, so backups can refer to a textbook card without containing its text.
export function hashId(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `tb:${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}
export function lessonNumber(s) {
  const m = s.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .match(/^(?:第\s*)?(?:genki\s*(?:i\b|1\b)?\s*)?(?:lesson|chapter|ch\.?|l)?\s*(\d{1,2})\s*課?$/i);
  const n = m ? +m[1] : NaN;
  return n >= 1 && n <= LAST_LESSON ? n : null;
}
const COLUMNS = ['japanese', 'reading', 'meaning', 'example', 'chapter'];
const KANA_ONLY = /^[ぁ-ゖァ-ヺー・〜～~（）()\/、。\s]+$/;

export function readCards(text) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error('The file is empty.');
  const head = rows[0].cells.map(c => c.toLowerCase());
  const missing = ['japanese', 'meaning', 'chapter'].filter(c => !head.includes(c));
  if (missing.length) throw new Error(`The first line must name the columns: ${COLUMNS.join(', ')}. Missing: ${missing.join(', ')}.`);
  const cards = [], problems = [], seen = new Map();
  rows.slice(1).forEach(({ line, cells }, i) => {
    const get = name => cells[head.indexOf(name)] || '';
    const word = get('japanese'), meaning = get('meaning'), example = get('example');
    let reading = get('reading');
    const bad = why => problems.push({ line, word: word || '(blank)', why });
    if (cells.length > head.length) return bad('Too many columns. Put quotation marks around any text that contains a comma.');
    if (!word) return bad('No Japanese word.');
    if (/\uFFFD|\?{2,}/.test(word + reading)) return bad('The Japanese text is damaged. In Excel, save as “CSV UTF-8”.');
    if (!meaning) return bad('No meaning.');
    const lesson = lessonNumber(get('chapter'));
    if (!lesson) return bad(`Chapter must be a Genki I lesson from 1 to ${LAST_LESSON}.`);
    if (!reading && KANA_ONLY.test(word)) reading = word;
    if (!reading) return bad('No reading for a word with kanji.');
    if (!KANA_ONLY.test(reading)) return bad('The reading should be in kana only.');
    const id = hashId(`${word}|${reading}`);
    if (seen.has(id)) return bad(`Same word as line ${seen.get(id)}.`);
    seen.set(id, line);
    cards.push({ id, deck: 'vocab', lesson, order: i, word, reading, meaning, example, kanji: get('kanji'), section: get('section') });
  });
  return { cards, problems };
}
// Re-importing updates text and keeps progress, even if a reading was corrected.
export function planImport(existing, incoming) {
  const old = new Map(existing.map(c => [c.id, c]));
  const incomingIds = new Set(incoming.map(c => c.id));
  const fields = ['lesson', 'word', 'reading', 'meaning', 'example', 'kanji', 'section'];
  const res = { added: [], updated: [], same: [], renamed: [] };
  for (const c of incoming) {
    const prev = old.get(c.id);
    if (prev) { (fields.every(f => (prev[f] ?? '') === c[f]) ? res.same : res.updated).push(c); continue; }
    const match = existing.filter(o => o.word === c.word && o.lesson === c.lesson && !incomingIds.has(o.id));
    if (match.length === 1 && incoming.filter(o => o.word === c.word && o.lesson === c.lesson).length === 1) {
      res.updated.push(c); res.renamed.push([match[0].id, c.id]);
    } else res.added.push(c);
  }
  return res;
}

/* ---------- kana test ---------- */
export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const markOf = char => { if (char.length > 1) return 'combo'; const m = char.normalize('NFD')[1]; return m === '\u3099' ? 'dakuten' : m === '\u309a' ? 'handakuten' : 'plain'; };
const toKatakana = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
const COMBOS = Object.entries({ き: 'ky', し: 'sh', ち: 'ch', に: 'ny', ひ: 'hy', み: 'my', り: 'ry', ぎ: 'gy', じ: 'j', び: 'by', ぴ: 'py' })
  .flatMap(([k, r]) => [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o']].flatMap(([y, v]) => [
    { char: k + y, romaji: r + v, script: 'hiragana' }, { char: toKatakana(k + y), romaji: r + v, script: 'katakana' }]));
// All the basic hiragana and katakana, and the combinations with small ya, yu and yo. ヲ, ヂ and ヅ are left out because they are almost never used.
export const KANA = [
  ...KATAKANA.filter(c => c.core).flatMap(c => [
    { char: c.hiragana, romaji: c.meaning, script: 'hiragana' }, { char: c.word, romaji: c.meaning, script: 'katakana' }]),
  { char: 'を', romaji: 'wo', script: 'hiragana' }, { char: 'ぢ', romaji: 'ji', script: 'hiragana' }, { char: 'づ', romaji: 'zu', script: 'hiragana' }, ...COMBOS,
].map(k => ({ ...k, mark: markOf(k.char) }));
const kanaByChar = new Map(KANA.map(k => [k.char, k]));

export const TEST_LENGTH = 10;
// 10 random kana. Every test has both scripts, dakuten, handakuten and combinations. Ones missed lately are more likely.
export function makeKanaTest(stats = {}, rng = Math.random) {
  const H = 'hiragana', K = 'katakana', any = () => (rng() < 0.5 ? H : K);
  const slots = [[H, 'plain'], [H, 'plain'], [K, 'plain'], [K, 'plain'], [any(), 'plain'],
    [H, 'dakuten'], [K, 'dakuten'], [any(), 'handakuten'], [H, 'combo'], [K, 'combo']];
  const used = new Set();
  return shuffle(slots.map(([script, mark]) => {
    const pool = KANA.filter(k => k.script === script && k.mark === mark && !used.has(k.char));
    const weight = k => (stats[k.char]?.weak ? 4 : 1);
    let at = rng() * pool.reduce((n, k) => n + weight(k), 0);
    const kana = pool.find(k => (at -= weight(k)) < 0) || pool.at(-1);
    used.add(kana.char);
    return kana;
  }), rng);
}
// Four answers. Wrong ones are kana that are easy to confuse: lookalikes and the same kana with other marks.
export function kanaOptions(char, rng = Math.random) {
  const k = kanaByChar.get(char), base = c => c.normalize('NFD')[0];
  const same = shuffle(KANA.filter(o => o.script === k.script && o.char.length === char.length), rng);
  const alike = LOOKALIKES.filter(g => g.includes(base(char))).join('');
  const ranked = [...same.filter(o => alike.includes(base(o.char)) && o.mark === k.mark).slice(0, 2), ...same.filter(o => base(o.char) === base(char)), ...same];
  const out = new Map([[k.romaji, k]]);
  for (const o of ranked) { if (out.size >= 4) break; if (!out.has(o.romaji)) out.set(o.romaji, o); }
  return shuffle([...out.values()], rng);
}
// A miss comes back three questions later, until it's right.
export function answerTest(queue, right) {
  const [q, ...rest] = queue;
  if (!right) rest.splice(Math.min(3, rest.length), 0, q);
  return rest;
}
export function updateKanaStats(stats, char, right) {
  const s = stats[char] || { missed: 0, streak: 0 };
  const streak = right ? s.streak + 1 : 0, missed = s.missed + (right ? 0 : 1);
  return { ...stats, [char]: { missed, streak, weak: missed > 0 && streak < 4 } };
}

/* ---------- backups ---------- */
// `full` adds the textbook cards. Only use it for a file that stays with the user.
export function makeBackup({ progress, day, drill, settings, imported, write, disputes = [] }, { full, device, now }) {
  const b = { app: 'japanese-cards', version: 1, kind: full ? 'full' : 'progress', savedAt: new Date(now).toISOString(), device,
    progress: [...progress.values()], day, drill, settings, write, disputes: full ? disputes : withoutText(disputes) };
  if (full) b.cards = imported;
  return b;
}
export function readBackup(text) {
  let b;
  try { b = JSON.parse(text); } catch { throw new Error('This file isn’t a backup from this app.'); }
  if (b?.app !== 'japanese-cards' || !Array.isArray(b.progress)) throw new Error('This file isn’t a backup from this app.');
  if (b.version !== 1) throw new Error('This backup was made by a newer version of the app. Update the app first.');
  const num = v => typeof v === 'number' && Number.isFinite(v);
  const okP = p => p && typeof p.id === 'string' && ['due', 'stability', 'difficulty', 'scheduled_days', 'reps', 'lapses', 'state'].every(k => num(p[k]))
    && (p.last_review === null || num(p.last_review));
  if (!b.progress.every(okP)) throw new Error('This backup is damaged, so nothing was changed.');
  const okC = c => c && ['id', 'word', 'reading', 'meaning', 'example'].every(k => typeof c[k] === 'string') && num(c.lesson) && num(c.order);
  if (b.kind === 'full' && !(Array.isArray(b.cards) && b.cards.every(okC))) throw new Error('This backup is damaged, so nothing was changed.');
  const s = { ...DEFAULT_SETTINGS };
  for (const k in s) if (typeof b.settings?.[k] === typeof s[k]) s[k] = b.settings[k];
  s.unlocked = Math.min(LAST_LESSON, Math.max(1, Math.round(s.unlocked)));
  const list = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string') : []);
  return {
    kind: b.kind, savedAt: b.savedAt, progress: b.progress, settings: s,
    day: { key: String(b.day?.key || ''), new: list(b.day?.new), reviews: list(b.day?.reviews) },
    drill: b.drill && typeof b.drill === 'object' ? b.drill : {},
    disputes: cleanDisputes(b.disputes),
    write: b.write || null, // absent in backups made before Write mode; checked by cleanWrite()
    cards: b.kind === 'full' ? b.cards.map(c => ({ ...c, deck: 'vocab', kanji: String(c.kanji ?? ''), section: String(c.section ?? '') })) : null,
  };
}
