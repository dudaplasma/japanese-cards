import * as C from './core.js';
import * as db from './db.js';
import * as gh from './github.js';
import { speak, stop, japaneseVoice } from './speech.js';
import { KATAKANA, TIPS } from '../data/katakana.js';
import { KANJI } from '../data/kanji.js';
import * as A from './answer.js';
import { createWrite } from './writeview.js';
import { cleanWrite, DEFAULT_PREFS } from './write.js';

const { Rating } = C;
const root = document.getElementById('app');
const DECKS = { katakana: 'Katakana', vocab: 'Vocabulary', kanji: 'Kanji' };
const DAY = 86400e3;
const THEMES = { lavender: 'Lavender', indigo: 'Indigo', black: 'Black', matcha: 'Matcha', sakura: 'Sakura', light: 'Light' };
function applyTheme(name) {
  if (!THEMES[name]) name = 'lavender';
  document.documentElement.dataset.theme = name;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  try { localStorage.setItem('theme', name); } catch { /* only used to avoid a flash at launch */ }
}
try { applyTheme(localStorage.getItem('theme')); } catch { /* the saved setting is applied once loaded */ }

const S = { cards: [], imported: [], progress: new Map(), day: C.emptyDay(Date.now()), settings: { ...C.DEFAULT_SETTINGS },
  drill: {}, write: { prefs: DEFAULT_PREFS, chars: {} }, disputes: [], github: null, meta: {}, device: '' };
let waiting = null;      // an app update that is ready to install
let backupState = '';    // '', 'saving', 'conflict' or an error message

/* ---------- small helpers ---------- */
function h(tag, attrs, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat(3).filter(x => x != null && x !== false && x !== ''));
  return el;
}
const ja = (tag, ...kids) => h(tag, { lang: 'ja' }, ...kids);
let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.textContent = ''; }, 4500);
}
function ask(title, text, yes, no = 'Cancel') {
  return new Promise(done => {
    const d = h('dialog', { onclose: () => { d.remove(); done(d.returnValue === 'yes'); } },
      h('h2', null, title), h('p.soft', null, text),
      h('div.row', null, h('button.grow', { onclick: () => d.close('no') }, no), h('button.main.grow', { onclick: () => d.close('yes') }, yes)));
    document.body.append(d); d.showModal();
  });
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const state = () => ({ cards: S.cards, progress: S.progress, day: S.day, settings: S.settings });
let screen = () => {};
function show(fn, ...args) {
  stop();
  screen = () => fn(...args);
  fn(...args);
  window.scrollTo(0, 0);
}
const page = (...args) => pageTo(() => show(home), ...args);
function pageTo(back, cls, title, ...body) {
  root.replaceChildren(h('main.page', null,
    h('div.top', null, h('h1', null, title), h('button.plain', { onclick: back }, 'Done')), h(`div.${cls}`, null, ...body)));
}
const persist = async what => {
  try { await db.save(what); return true; }
  catch (e) { console.error(e); toast('Couldn’t save on this phone. Free up some storage, then try again.'); return false; }
};
const setMeta = patch => { S.meta = { ...S.meta, ...patch }; return persist({ kv: { meta: S.meta } }); };
function rebuildCards() { S.cards = [...KATAKANA, ...S.imported, ...KANJI]; }
function setSettings(patch) { S.settings = { ...S.settings, ...patch }; S.meta = { ...S.meta, dirty: true }; return persist({ kv: { settings: S.settings, meta: S.meta } }); }

/* Text with furigana. Tapping it hides or shows the readings. */
function furigana(text, { focus, tap = true, cls = '' } = {}) {
  const kids = C.parseFurigana(text).map(({ t, r }) => {
    const base = focus && t.includes(focus) ? [...t].map(c => (c === focus ? h('span.focus', null, c) : c)) : [t];
    return r ? h('ruby', null, base, h('rt', null, r)) : h('span', null, base);
  });
  const has = kids.some(k => k.tagName === 'RUBY');
  const off = S.settings.furigana ? '' : ' nofuri';
  if (!has || !tap) return h('span', { lang: 'ja', className: cls + off }, kids);
  const b = h('button', { lang: 'ja', className: `furi ${cls}${off}`, onclick: e => {
    e.stopPropagation();
    b.setAttribute('aria-pressed', String(!b.classList.toggle('nofuri')));
  } }, kids);
  b.setAttribute('aria-pressed', String(!off)); b.title = 'Hide or show furigana';
  return b;
}
const listen = (text, label = 'Listen') => h('button', { onclick: () => { if (!speak(text)) toast('This browser has no built-in voice.'); } }, `▶ ${label}`);

/* ---------- home ---------- */
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function home() {
  const now = Date.now();
  S.day = C.today(S.day, now);
  const p = C.plan(state(), now);
  const next = C.nextCard(state(), now);
  const doneAny = S.day.new.length + S.day.reviews.length > 0;
  const parts = [p.fresh.length && `${p.fresh.length} new card${p.fresh.length === 1 ? '' : 's'}`, p.reviews.length && plural(p.reviews.length, 'review'), p.learning.length && `${p.learning.length} to repeat`].filter(Boolean);
  const stats = C.lessonStats(S.cards, S.progress);
  const L = S.settings.unlocked, cur = stats.get(L);
  const ready = C.readyToUnlock(S.cards, S.progress, L);
  const lastBackup = Math.max(S.meta.fileBackup || 0, S.meta.cloudBackup || 0, S.meta.started || now);
  const orphans = [...S.progress.keys()].filter(id => id.startsWith('tb:') && !S.imported.some(c => c.id === id)).length;

  root.replaceChildren(h('main.page', null,
    h('div.top', null, h('h1', null, 'Today'), h('button', { onclick: () => show(settings) }, 'Settings')),
    h('div.home.stack', null,
      h('div.stack', null,
        waiting && h('section.box.notice', null, h('p', null, 'An app update is ready.'), h('button', { onclick: () => waiting.postMessage('skipWaiting') }, 'Update now')),
        !standalone() && h('section.box.notice', null, h('h2', null, 'Add this to your Home Screen first'),
          h('p.soft', null, 'In Safari, tap Share, then “Add to Home Screen”, and study from there. Progress you make in Safari doesn’t move to the app.')),
        h('section.box.today', null,
          h('p.count', null, next ? parts.join(', ') : doneAny ? 'That’s everything for today' : 'Nothing due today'),
          next ? h('button.main', { onclick: startStudy }, doneAny ? 'Continue' : 'Start') : h('p.soft', null, p.fresh.length + p.reviews.length === 0 && !ready ? 'New cards arrive tomorrow.' : 'You can stop here, or unlock the next lesson.')),
        backupState && backupState !== 'saving' && h('section.box.notice', null, h('p', null, backupState === 'conflict' ? 'GitHub has a backup from another phone or an earlier install.' : `Backup didn’t finish. ${backupState}`),
          h('button', { onclick: () => (backupState === 'conflict' ? resolveConflict() : backUp().then(home)) }, backupState === 'conflict' ? 'Choose what to keep' : 'Try again')),
        orphans > 0 && h('section.box.notice', null, h('p', null, `Import your CSV to reconnect ${plural(orphans, 'textbook card')} with your saved progress.`), h('button', { onclick: () => show(importer) }, 'Import CSV')),
        S.progress.size > 0 && now - lastBackup > 14 * DAY && h('section.box.notice', null, h('p', null, 'It’s been two weeks since your last backup.'), h('button', { onclick: () => show(settings) }, 'Back up'))),
      h('div.lesson', null,
        h('section.box', null,
          h('div.row.spread', null, h('h2', null, `Lesson ${L}`), h('button.plain', { onclick: () => show(lessons) }, 'All lessons')),
          cur ? deckBars(cur) : h('p.soft', null, 'No cards yet. Import this lesson’s vocabulary to fill it.'),
          !S.imported.some(c => c.lesson === L) && cur && h('button', { onclick: () => show(importer) }, 'Import vocabulary'),
          !S.meta.checkDone && h('button', { onclick: () => startCheck() }, 'Check which katakana I know'),
          ready && L < C.LAST_LESSON && h('button.main', { onclick: () => unlock(L + 1) }, `Unlock Lesson ${L + 1}`))),
      h('div.practice', null,
        h('section.box', null,
          h('h2', null, 'Kana test'),
          h('p.soft', null, '10 random hiragana and katakana, including dakuten, handakuten and combinations like き\u2060ゃ. It doesn’t use up today’s cards.'),
          h('button', { onclick: startTest }, 'Start test')),
        h('section.box', null,
          h('h2', null, 'Write'),
          h('p.soft', null, 'Practice writing kana, stroke by stroke, for as long as you like. It doesn’t use up today’s cards.'),
          h('button', { onclick: () => write.start() }, 'Start writing'))))));
}
function deckBars(s) {
  return Object.keys(DECKS).filter(d => s.decks[d]).map(d => {
    const { started, total } = s.decks[d];
    const fill = h('i'); fill.style.width = `${(started / total) * 100}%`;
    return h('div.deck', null, h('div.row.spread', null, h('span', null, DECKS[d]), h('span.soft.small', null, `${started} of ${total} started`)), h('div.bar', null, fill));
  });
}
async function unlock(n) {
  if (await setSettings({ unlocked: n })) toast(`Lesson ${n} is unlocked`);
  screen();
}
function lessons() {
  const stats = C.lessonStats(S.cards, S.progress), L = S.settings.unlocked;
  page('lessons.stack', 'Lessons', Array.from({ length: C.LAST_LESSON }, (_, i) => i + 1).map(n => {
    const s = stats.get(n), kanji = KANJI.filter(k => k.lesson === n).map(k => k.kanji).join(' ');
    return h('section', { className: `box${n === L ? ' current' : ''}` },
      h('div.row.spread', null, h('h2', null, `Lesson ${n}`), h('span.soft.small', null, n <= L ? 'Unlocked' : 'Locked')),
      kanji && h('p.soft', { lang: 'ja' }, kanji),
      n <= L ? (s ? deckBars(s) : h('p.soft.small', null, 'No cards yet')) : null,
      n === L + 1 && h('button.main', { onclick: () => unlock(n) }, `Unlock Lesson ${n}`),
      n === L && n > 1 && h('button.plain', { onclick: () => unlock(n - 1) }, 'Lock again'));
  }), h('p.soft.small', null, 'Locking a lesson only stops its new cards. Cards you’ve started stay in your reviews.'));
}

/* ---------- study ---------- */
let study;
function startStudy() {
  navigator.storage?.persist?.().catch(() => {});
  study = { done: 0, card: null, shown: false, undo: null, busy: false, step: 0, taught: new Map() };
  if (!S.meta.started) setMeta({ started: Date.now() });
  advance();
}
function advance() {
  const now = Date.now();
  study.card = C.nextCard(state(), now, study.card?.id, waitingCards());
  askCard();
  if (!study.card) { backUp(); return show(finished); }
  show(studyView);
}
// Cards you asked to be shown come back after two others.
const waitingCards = (step = study.step) => new Set([...study.taught].filter(([, at]) => step - at < 3).map(([id]) => id));
function askCard() {
  Object.assign(study, { shown: false, options: null, result: null, asked: Date.now(), touched: 0,
    q: study.card && S.settings.check ? A.makeQuestion(study.card, S.progress.get(study.card.id), S.cards.filter(c => c.deck !== 'vocab' || c.lesson <= S.settings.unlocked)) : null });
}
// Time with the app in the background doesn't count as thinking.
document.addEventListener('visibilitychange', () => { if (!document.hidden && study && !study.shown) { study.asked = Date.now(); study.touched = 0; } });
function answered(result) {
  if (study.shown) return;
  const now = Date.now(), isNew = !S.progress.has(study.card.id);
  result.slow = !!result.right && !isNew && A.isSlow(study.q, (study.touched || now) - study.asked, now - study.asked);
  study.result = result;
  toast('');
  reveal();
  document.querySelector('.actions .main')?.focus({ preventScroll: true });
}
function submit(text) {
  if (!text.trim()) { root.querySelector('.type input').focus(); return toast('Type your answer first.'); }
  answered({ given: text.trim(), ...A.checkTyped(text, study.card, study.q.kind, S.cards) });
}
function teachLater() { // a new card that was only shown, so nothing is graded yet
  study.taught.set(study.card.id, study.step++); advance();
}
function wasRight() {
  const { card, q, result } = study;
  return grade(Rating.Good, { id: card.id, at: Date.now(), kind: q.kind, ...(q.kind === 'pick' ? { picked: result.id || result.text } : { given: result.given }) });
}
// iOS only opens the keyboard during a tap, and the next card appears just after one. This invisible field holds the keyboard open in between.
const holder = h('input', { type: 'text', id: 'hold', tabIndex: -1, ariaHidden: 'true', autocomplete: 'off' });
document.body.append(holder);
function holdKeyboard(r) {
  if (!S.settings.check) return;
  const { card, options } = study, progress = new Map(S.progress).set(card.id, options[r]);
  const day = C.recordAnswer(C.today(S.day, study.now), card.id, !S.progress.has(card.id));
  const next = C.nextCard({ ...state(), progress, day }, Date.now(), card.id, waitingCards(study.step + 1));
  if (next && A.makeQuestion(next, progress.get(next.id), S.cards).kind !== 'pick') holder.focus({ preventScroll: true });
}
const spoken = c => (c.deck === 'vocab' ? C.spokenVocab(c) : c.deck === 'kanji' ? C.readingOf(c.word) : /[ーッ]/.test(c.word) && c.word.length === 1 ? c.example : c.word);
function reveal() {
  if (study.shown) return;
  study.shown = true;
  study.now = Date.now();
  study.options = C.outcomes(study.card.id, S.progress.get(study.card.id), study.now);
  studyView();
  if (S.settings.autoplay) speak(spoken(study.card));
}
async function grade(r, dispute) {
  if (study.busy || !study.shown) return;
  study.busy = true;
  holdKeyboard(r);
  const { card, options } = study, prev = S.progress.get(card.id) || null, prevDay = C.today(S.day, study.now);
  const day = C.recordAnswer(prevDay, card.id, !prev), meta = { ...S.meta, dirty: true };
  const before = S.disputes, disputes = dispute ? A.addDispute(before, dispute) : before;
  const ok = await persist({ progress: [options[r]], kv: { day, meta, disputes } });
  study.busy = false;
  if (!ok) return;
  S.progress.set(card.id, options[r]); S.day = day; S.meta = meta; S.disputes = disputes;
  study.undo = { card, prev, day: prevDay, disputes: before }; study.done++; study.step++;
  advance();
}
async function undo() {
  const u = study.undo;
  if (!u || study.busy) return;
  study.busy = true;
  const ok = await persist({ ...(u.prev ? { progress: [u.prev] } : { dropProgress: [u.card.id] }), kv: { day: u.day, disputes: u.disputes } });
  study.busy = false;
  if (!ok) return;
  if (u.prev) S.progress.set(u.card.id, u.prev); else S.progress.delete(u.card.id);
  S.day = u.day; S.disputes = u.disputes; study.undo = null; study.done--; study.card = u.card; askCard();
  show(studyView);
}
function leaveStudy() { backUp(); show(home); }
function wordOf(c) {
  if (c.deck === 'katakana') return h('div', { lang: 'ja', className: `word ${c.word.length < 3 ? 'glyph' : ''}` }, c.word);
  const text = c.deck === 'kanji' ? (study.q && !study.shown ? A.withoutReading(c.word) : c.word) : C.vocabText(c, S.settings.unlocked);
  const n = C.textWidth(text), lines = C.phraseLines(text);
  const el = furigana(text, { focus: c.deck === 'kanji' && c.kanji, cls: `word${n > 13 ? ' wrap' : ''}` });
  if (lines.length > 1) {
    const halves = lines.map(l => furigana(l, { tap: false }));
    halves.forEach(x => { x.className = 'line'; });
    el.replaceChildren(...halves);
  }
  el.style.setProperty('--one', n);
  el.style.setProperty('--n', Math.max(...lines.map(C.textWidth)));
  return el;
}
const note = (title, ...body) => h('div.note', null, h('h2', null, title), ...body);
function notesOf(c) {
  const out = [];
  if (c.example && C.isEnglishNote(c.example)) out.push(note('When to use it', h('p', null, c.example)));
  else if (c.example) {
    const say = C.spokenSentence(c.example);
    out.push(note(c.deck === 'katakana' ? 'In a word' : 'Example', c.deck === 'katakana' ? ja('p.sentence', c.example) : h('p.sentence', null, furigana(c.example, { focus: c.deck === 'kanji' && c.kanji })),
      c.translation && h('p', null, c.translation), h('div.row', null, listen(say, 'Listen to example'))));
  }
  if (c.deck === 'kanji') {
    const m = c.also.match(/^(.*\]\S*) (.+)$/);
    out.push(note('This kanji', h('p.big', null, ja('span.focus', c.kanji), `  ${c.kanjiMeaning}`)),
      note('Also in', h('p.big', null, furigana(m[1], { focus: c.kanji }), `  ${m[2]}`)));
  }
  if (c.tip) out.push(note('Notes', h('p', null, c.tip)));
  if (c.deck === 'vocab') {
    if (!c.example) out.push(h('p.soft', null, 'This card has no example sentence.'));
    if (c.reading !== c.word) out.push(note('Reading', ja('p.big', c.reading)));
  }
  return out;
}
// What the person answered, and the buttons that go with it.
function answerBar(names) {
  const c = study.card, q = study.q, r = study.result, isNew = !S.progress.has(c.id);
  const label = x => h('small', null, C.intervalLabel(study.options[x].due - study.now));
  const button = (cls, x, text, fn = () => grade(x)) => h(`button.${cls}`, { onclick: fn }, text, label(x));
  if (!study.shown) {
    const skip = h('button.plain', { onclick: () => answered({ right: false, skipped: true }) }, isNew ? 'Show me' : 'I don’t know');
    if (q.kind === 'pick') return h('div.reply', null, h('div.choices', null, q.options.map(o => h('button', { onclick: () => answered(o.right ? { right: true } : { ...o }) }, o.text))), skip);
    const input = h('input', { type: 'text', ariaLabel: q.hint, placeholder: q.hint, autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: false, enterKeyHint: 'done', oninput: () => { study.touched ||= Date.now(); } });
    return h('form.reply', { onsubmit: e => { e.preventDefault(); submit(input.value); } }, h('div.type', null, input, h('button.main', { type: 'submit' }, 'Check')), (skip.type = 'button', skip));
  }
  if (r.skipped && isNew) return h('div.reply', null, h('p.verdict', { role: 'status' }, 'Take a moment to learn it. You’ll be asked again shortly.'), h('button.main', { onclick: teachLater }, 'Next'));
  if (r.right) {
    const g = r.slow ? Rating.Hard : Rating.Good, other = r.slow ? Rating.Good : Rating.Easy;
    return h('div.reply', null, h('p.verdict.right', { role: 'status' }, r.slow ? 'Right, but it took a while' : r.typo ? `Right, with a small typo: “${r.given}”` : 'Right'),
      h('div.after', null, button('main', g, 'Next'), button(`g${other}`, other, names[other])));
  }
  const from = r.id && S.cards.find(x => x.id === r.id);
  return h('div.reply', null, h('p.verdict.wrong', { role: 'status' }, r.skipped ? 'It’ll come back soon' : r.given ? `Not quite. You typed “${r.given}”` : ['Not quite. ', `“${r.text}”`, from ? [' is ', ja('span', C.plainText(from.deck === 'vocab' ? C.vocabText(from, S.settings.unlocked) : from.word))] : ' is something else']),
    h('div.after', null, button('main', Rating.Again, 'Next'), !r.skipped && button('ok', Rating.Good, 'I was right', wasRight)));
}
function studyView() {
  const c = study.card, p = C.plan(state(), Date.now());
  const left = p.learning.length + p.reviews.length + p.fresh.length;
  const fill = h('i.w'); fill.style.width = `${(study.done / (study.done + left || 1)) * 100}%`;
  const names = { [Rating.Again]: 'Again', [Rating.Hard]: 'Hard', [Rating.Good]: 'Good', [Rating.Easy]: 'Easy' };
  root.replaceChildren(h('main', { className: `study${study.shown ? ' shown' : ''}` },
    h('header', null, h('button.plain', { onclick: leaveStudy }, 'Close'), h('div.bar', null, fill), h('button.plain', { onclick: undo, disabled: !study.undo }, 'Undo')),
    h('div.panes', null,
      h('section.face', { onclick: () => { if (!study.q) reveal(); } },
        h('p.tag', null, `${DECKS[c.deck]}, Lesson ${c.lesson}${study.shown && c.section ? `, ${c.section}` : ''}${S.progress.has(c.id) ? '' : ' (new)'}`),
        wordOf(c),
        study.shown && [h('p.answer', null, c.meaning), c.hiragana && c.hiragana !== 'ー' && ja('p.soft', c.hiragana), listen(spoken(c))]),
      h('section.notes', null, study.shown ? notesOf(c) : h('p.empty', null, 'The example and notes appear here with the answer.'))),
    h('div.actions', null, study.q ? answerBar(names) : study.shown
      ? h('div.grades', null, [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy].map(r => h(`button.g${r}`, { onclick: () => grade(r) }, names[r], h('small', null, C.intervalLabel(study.options[r].due - study.now)))))
      : h('button.main', { onclick: reveal }, 'Show answer'))));
  if (study.q && !study.shown && study.q.kind !== 'pick') root.querySelector('.type input').focus({ preventScroll: true });
  else if (document.activeElement === holder) holder.blur();
}
function finished() {
  root.replaceChildren(h('main.page', null, h('div.quiz.stack', null, h('h1', null, 'Done for today'),
    h('p.soft', null, `You studied ${plural(S.day.new.length + S.day.reviews.length, 'card')}. The rest can wait.`),
    h('button.main', { onclick: () => show(home) }, 'Finish'),
    study.undo && h('button', { onclick: undo }, 'Undo last answer'),
    h('button', { onclick: startTest }, 'Take a kana test'))));
}

/* ---------- kana test ---------- */
let test;
// Katakana is never misread as a particle, so は is spoken as ハ and not "wa".
const kanaSound = c => (c === 'を' ? 'オ' : c.replace(/[ぁ-ゖ]/g, x => String.fromCharCode(x.charCodeAt(0) + 0x60)));
function startTest() {
  test = { queue: C.makeKanaTest(S.drill), missed: new Set(), picked: null };
  test.options = C.kanaOptions(test.queue[0].char);
  show(testView);
}
function testView() {
  const q = test.queue[0], total = C.TEST_LENGTH;
  if (!q) {
    const missed = [...test.missed];
    return page('quiz.stack', `${total - missed.length} of ${total} right`, missed.length ? h('section.box', null, h('h2', null, 'To practice'),
      h('ul.clean', null, missed.map(k => h('li.row', null, ja('span.sentence', k.char), k.romaji)))) : h('p', null, 'No mistakes.'),
      h('button.main', { onclick: startTest }, 'Test again'), h('button', { onclick: () => show(home) }, 'Finish'));
  }
  const fill = h('i.w'); fill.style.width = `${((total - test.queue.length) / total) * 100}%`;
  const picked = test.picked, wrong = picked && picked.char !== q.char;
  page('quiz.test', 'Kana test', h('div.bar', null, fill),
    h('section.box.ask', null, h('div', { className: 'word glyph', lang: 'ja', style: 'text-align:center' }, q.char)),
    h('div.answers', null, h('div.options', null, test.options.map(o =>
        h('button', { className: picked ? (o.char === q.char ? 'right' : o === picked ? 'wrong' : '') : '', disabled: !!picked, onclick: () => pick(o) }, o.romaji))),
    wrong && h('section.box', { role: 'status' }, h('div.compare', null, [q, picked].map(k => h('div', null, ja('b', k.char), h('span', null, TIPS[k.char] || k.romaji)))),
      h('button.main', { onclick: nextQuestion }, 'Next'))));
  if (wrong) document.querySelector('.compare').parentElement.scrollIntoView({ block: 'nearest' });
}
function pick(option) {
  if (test.picked) return;
  const q = test.queue[0], right = option.char === q.char;
  test.picked = option;
  S.drill = C.updateKanaStats(S.drill, q.char, right);
  S.meta = { ...S.meta, dirty: true };
  persist({ kv: { drill: S.drill, meta: S.meta } });
  if (!right) test.missed.add(q);
  if (S.settings.autoplay) speak(kanaSound(q.char));
  testView();
  if (right) { const t = test; setTimeout(() => { if (test === t && t.picked === option && document.querySelector('.options .right')) nextQuestion(); }, 700); }
}
function nextQuestion() {
  test.queue = C.answerTest(test.queue, test.picked.char === test.queue[0].char);
  test.picked = null;
  if (test.queue[0]) test.options = C.kanaOptions(test.queue[0].char); else backUp();
  show(testView);
}

/* ---------- write ---------- */
const write = createWrite({ h, ja, S, root, show, home, pageTo, toast, speak, kanaSound, backUp: () => backUp(), today: () => C.dayKey(Date.now()),
  save: next => { S.write = next; S.meta = { ...S.meta, dirty: true }; persist({ kv: { write: S.write, meta: S.meta } }); } });

/* ---------- katakana check ---------- */
let check;
function startCheck() {
  const core = KATAKANA.filter(c => c.core && !S.progress.has(c.id));
  check = { list: C.shuffle(core), i: 0, known: 0 };
  if (!core.length) { setMeta({ checkDone: true }); toast('You’ve already started every basic katakana.'); return show(home); }
  checkNext();
}
function checkNext() {
  const c = check.list[check.i];
  if (!c) return endCheck();
  check.options = C.kanaOptions(c.word).map(k => k.romaji);
  show(checkView);
}
function checkView() {
  const c = check.list[check.i];
  const fill = h('i.w'); fill.style.width = `${(check.i / check.list.length) * 100}%`;
  page('quiz.stack', 'Katakana check', h('p.soft', null, 'Ones you get right skip the “new card” line. Don’t guess: “Not sure” is more useful.'), h('div.bar', null, fill),
    h('section.box', null, h('div', { className: 'word glyph', lang: 'ja', style: 'text-align:center' }, c.word),
      h('div.options', null, check.options.map(o => h('button', { onclick: () => answerCheck(o === c.meaning) }, o))),
      h('button', { onclick: () => answerCheck(false) }, 'Not sure')),
    h('button.plain', { onclick: endCheck }, 'Stop here'));
}
async function answerCheck(right) {
  if (check.busy) return;
  check.busy = true;
  const c = check.list[check.i];
  if (right) {
    const p = C.markKnown(c.id, Date.now(), check.known);
    S.meta = { ...S.meta, dirty: true, started: S.meta.started || Date.now() };
    if (await persist({ progress: [p], kv: { meta: S.meta } })) { S.progress.set(c.id, p); check.known++; }
  }
  check.i++; check.busy = false;
  checkNext();
}
async function endCheck() {
  await setMeta({ checkDone: true });
  backUp();
  show(() => page('quiz.stack', 'Check finished', h('p', null, `You know ${check.known} of the ${check.i} you answered. They’ll come back as reviews over the next few weeks. The rest arrive as new cards.`),
    h('button.main', { onclick: () => show(home) }, 'OK')));
}

/* ---------- CSV import ---------- */
function filePicker(label, accept, use, cls = '') {
  const input = h('input', { type: 'file', accept, tabIndex: -1, ariaLabel: label, onchange: async () => { const f = input.files[0]; input.value = ''; if (f) use(f); } });
  return h('div', null, input, h(`button${cls}`, { onclick: () => input.click() }, label));
}
function importer(result) {
  const pickCsv = (label, cls = '') => filePicker(label, '.csv,.txt,text/csv,text/plain', async f => {
    try { const r = C.readCards(C.decodeCsv(await f.arrayBuffer())); show(importer, { ...r, name: f.name, plan: C.planImport(S.imported, r.cards) }); }
    catch (e) { show(importer, { error: e.message }); }
  }, cls);
  if (!result || result.error) return page('stack', 'Import vocabulary',
    result && h('section.box.notice', { role: 'alert' }, h('p', null, result.error)),
    h('section.box', null, h('p', null, 'Choose a CSV file whose first line is:'), h('p', null, 'japanese,reading,meaning,example,chapter'),
      h('p.soft', null, 'You can add two more columns: kanji and section. Chapter is the Genki I lesson, 1 to 12. The file is read on this phone and isn’t uploaded.'),
      h('p.soft', null, 'For furigana in examples, write ', ja('span', '学校[がっこう]に行[い]く'), '.'), pickCsv('Choose file', '.main')),
    S.imported.length > 0 && h('section.box', null, h('p', null, `You have ${plural(S.imported.length, 'imported card')}.`), h('button.danger', { onclick: removeImported }, 'Remove imported cards')));
  const { plan: p, problems, cards } = result, changes = p.added.length + p.updated.length;
  const byLesson = {}; cards.forEach(c => { byLesson[c.lesson] = (byLesson[c.lesson] || 0) + 1; });
  const bySection = {}; cards.forEach(c => { if (c.section) bySection[c.section] = (bySection[c.section] || 0) + 1; });
  page('stack', 'Check before importing',
    h('section.box', null, h('h2', null, result.name), h('p', null, `${p.added.length} new, ${p.updated.length} changed, ${p.same.length} unchanged`),
      h('p.soft', null, Object.entries(byLesson).map(([l, n]) => `Lesson ${l}: ${n}`).join(', ')),
      Object.keys(bySection).length > 0 && h('p.soft', null, Object.entries(bySection).map(([s, n]) => `${s}: ${n}`).join(', ')),
      cards.some(c => c.kanji) && S.settings.unlocked < C.KANJI_FROM_LESSON && h('p.soft', null, `Kanji spellings stay hidden until you unlock Lesson ${C.KANJI_FROM_LESSON}.`),
      changes ? h('button.main', { onclick: () => doImport(p) }, `Import ${plural(changes, 'card')}`) : h('p.soft', null, 'There’s nothing to import.'), pickCsv('Choose another file')),
    problems.length > 0 && h('section.box', null, h('h2', null, `${plural(problems.length, 'line')} will be skipped`),
      h('ul.clean', null, problems.slice(0, 50).map(x => h('li', null, `Line ${x.line}, `, ja('span', x.word), `: ${x.why}`))), problems.length > 50 && h('p.soft', null, `And ${problems.length - 50} more.`)),
    cards.length > 0 && h('section.box', null, h('h2', null, 'Preview'), h('ul.clean', null, cards.slice(0, 8).map(c => h('li', null, furigana(C.vocabText(c, S.settings.unlocked)), ` ${c.meaning}`)))));
}
async function doImport(p) {
  const put = [...p.added, ...p.updated], moved = [];
  for (const [from, to] of p.renamed) if (S.progress.has(from) && !S.progress.has(to)) moved.push({ ...S.progress.get(from), id: to });
  const gone = p.renamed.map(r => r[0]), rename = new Map(p.renamed);
  const day = { ...S.day, new: S.day.new.map(i => rename.get(i) || i), reviews: S.day.reviews.map(i => rename.get(i) || i) };
  if (!await persist({ cards: put, dropCards: gone, progress: moved, dropProgress: gone, kv: { day } })) return;
  const map = new Map(S.imported.map(c => [c.id, c]));
  gone.forEach(id => { map.delete(id); S.progress.delete(id); }); put.forEach(c => map.set(c.id, c)); moved.forEach(x => S.progress.set(x.id, x));
  S.imported = [...map.values()]; S.day = day; rebuildCards();
  toast(`Imported ${plural(put.length, 'card')}`); show(home);
}
async function removeImported() {
  if (!await ask('Remove imported cards?', 'The cards go, but your progress on them is kept and returns if you import them again.', 'Remove')) return;
  if (await persist({ clearCards: true })) { S.imported = []; rebuildCards(); show(home); }
}

/* ---------- backups ---------- */
const backupText = full => JSON.stringify(C.makeBackup(S, { full, device: S.device, now: Date.now() }));
let backing = null;
function backUp(opts = {}) {
  if (!S.github || (!S.meta.dirty && !opts.force && !opts.always) || (!navigator.onLine && !opts.always)) return Promise.resolve();
  return (backing ||= (async () => {
    backupState = 'saving';
    const text = backupText(false);
    S.meta = { ...S.meta, dirty: false };
    try {
      const r = await gh.upload(S.github, text, { device: S.device, lastSha: S.meta.sha, force: opts.force });
      if (r.conflict) { S.meta = { ...S.meta, dirty: true }; backupState = 'conflict'; }
      else { await setMeta({ sha: r.sha, cloudBackup: Date.now() }); backupState = ''; }
    } catch (e) { S.meta = { ...S.meta, dirty: true }; backupState = e.message; }
    backing = null;
  })());
}
async function applyBackup(b, meta) {
  const written = cleanWrite(b.write) || S.write; // older backups have no writing progress, so keep what's here
  const disputes = A.mergeDisputes(b.disputes, S.disputes);
  const m = { ...S.meta, ...meta, started: S.meta.started || Date.now(), checkDone: S.meta.checkDone || b.progress.length > 0 };
  if (!await persist({ clearProgress: true, progress: b.progress, ...(b.cards ? { clearCards: true, cards: b.cards } : {}), kv: { day: b.day, settings: b.settings, drill: b.drill, write: written, disputes, meta: m } })) return false;
  S.progress = new Map(b.progress.map(p => [p.id, p]));
  if (b.cards) S.imported = b.cards;
  Object.assign(S, { day: b.day, settings: b.settings, drill: b.drill, write: written, disputes, meta: m }); rebuildCards(); applyTheme(S.settings.theme);
  return true;
}
const describe = b => `It was saved ${new Date(b.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} and has progress on ${plural(b.progress.length, 'card')}. This phone has ${S.progress.size}.`;
async function restoreOnline() {
  try {
    const sha = await gh.remoteSha(S.github), text = sha && await gh.download(S.github);
    if (!text) return toast('There’s no backup in that repository yet.');
    const b = C.readBackup(text);
    if (await ask('Restore this backup?', `${describe(b)} Restoring replaces what’s on this phone.`, 'Restore') && await applyBackup(b, { sha, dirty: false, cloudBackup: Date.now() })) { backupState = ''; toast('Backup restored'); show(home); }
  } catch (e) { toast(e.message); }
}
async function resolveConflict() {
  try {
    const sha = await gh.remoteSha(S.github), text = await gh.download(S.github);
    if (!text) { await backUp({ force: true }); return screen(); }
    const b = C.readBackup(text);
    if (await ask('GitHub already has a backup', `${describe(b)} Which one do you want to keep?`, 'Use GitHub’s', 'Use this phone’s')) {
      if (await applyBackup(b, { sha, dirty: false, cloudBackup: Date.now() })) { backupState = ''; toast('Backup restored'); show(home); }
    } else if (await ask('Replace GitHub’s backup?', 'This phone’s progress will become the current backup. GitHub keeps the older version in its history.', 'Replace')) {
      await backUp({ force: true }); screen();
    }
  } catch (e) { toast(e.message); }
}
async function exportFile() {
  const name = `tsushi-backup-${C.dayKey(Date.now())}.json`;
  const file = new File([backupText(true)], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else { const a = h('a', { href: URL.createObjectURL(file), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3); }
    await setMeta({ fileBackup: Date.now() });
  } catch (e) { if (e.name !== 'AbortError') toast('The backup couldn’t be exported.'); }
}
async function importFile(f) {
  try {
    const b = C.readBackup(await f.text());
    if (await ask('Restore this backup?', `${describe(b)} Restoring replaces what’s on this phone.`, 'Restore') && await applyBackup(b, { dirty: true })) { toast('Backup restored'); show(home); }
  } catch (e) { toast(e.message); }
}
async function connect(repoText, token, btn) {
  const repo = gh.parseRepo(repoText);
  if (!repo) return toast('Enter the repository as username/name.');
  if (!token.trim()) return toast('Paste the GitHub key first.');
  btn.disabled = true;
  const cfg = { repo, token: token.trim() };
  try {
    await gh.checkRepo(cfg);
    const meta = { ...S.meta, sha: null, dirty: true };
    if (!await persist({ kv: { github: cfg, meta } })) return;
    S.github = cfg; S.meta = meta;
    await backUp({ always: true });
    show(settings);
    if (backupState === 'conflict') resolveConflict(); else toast(backupState || 'Connected and backed up');
  } catch (e) { toast(e.message); } finally { btn.disabled = false; }
}

/* ---------- answers marked "I was right" ---------- */
function disputesView() {
  const KIND = { pick: 'picked', sound: 'typed', reading: 'typed', meaning: 'typed' };
  const rows = [...S.disputes].reverse().map(d => {
    const c = S.cards.find(x => x.id === d.id), p = d.picked && S.cards.find(x => x.id === d.picked);
    return { word: c ? C.plainText(c.word) : 'A card that isn’t on this phone', said: d.given ?? (p ? p.meaning : d.picked) ?? 'not kept in the online backup', verb: KIND[d.kind] || 'answered',
      want: c ? (d.kind === 'reading' ? C.readingOf(c.word) : c.meaning) : '', day: C.dayKey(d.at) };
  });
  const copy = async () => {
    try { await navigator.clipboard.writeText(rows.map(r => `${r.day} | ${r.word} | I ${r.verb}: ${r.said} | app expected: ${r.want}`).join('\n')); toast('Copied. Paste it into your chat with Claude.'); }
    catch { toast('The list couldn’t be copied.'); }
  };
  pageTo(() => show(settings), 'quiz.stack', 'Answers to look at',
    h('p.soft', null, rows.length ? 'Answers you marked “I was right”.' : 'When the app marks you wrong and you tap “I was right”, the answer is listed here.'),
    rows.length > 0 && h('button.main', { onclick: copy }, 'Copy list'),
    rows.map(r => h('section.box.said', null, h('div.row.spread', null, ja('h2', r.word), h('span.soft.small', null, r.day)),
      h('p', null, `You ${r.verb}: ${r.said}`), r.want && h('p.soft', null, `Expected: ${r.want}`))),
    rows.length > 0 && h('button.plain.danger', { onclick: async () => { if (await ask('Clear this list?', 'Your progress on the cards stays as it is.', 'Clear') && await persist({ kv: { disputes: [] } })) { S.disputes = []; disputesView(); } } }, 'Clear list'));
}

/* ---------- keyboard ---------- */
// The keyboard covers the page on iOS. Fit the study screen into what's left, so the card stays in view while typing.
const view = window.visualViewport;
function fitView() {
  const open = view.scale === 1 && window.innerHeight - view.height > 120, css = document.documentElement;
  css.classList.toggle('typing', open);
  css.style.setProperty('--view', open ? `${view.height}px` : '100dvh'); css.style.setProperty('--view-top', open ? `${view.offsetTop}px` : '0px');
}
view?.addEventListener('resize', fitView); view?.addEventListener('scroll', fitView);

/* ---------- settings ---------- */
function settings() {
  const toggle = (key, label) => h('label.switch', null, label, h('input', { type: 'checkbox', checked: S.settings[key], onchange: e => setSettings({ [key]: e.target.checked }) }));
  const focus = h('select', { onchange: e => setSettings({ focus: e.target.value }) },
    [['auto', 'Automatic'], ['katakana', 'Mostly katakana'], ['vocab', 'Mostly vocabulary'], ['kanji', 'Mostly kanji']].map(([v, t]) => h('option', { value: v, selected: S.settings.focus === v }, t)));
  const repo = h('input', { type: 'text', placeholder: 'username/tsushi-backup', autocapitalize: 'off', autocomplete: 'off', spellcheck: false });
  const key = h('input', { type: 'password', autocomplete: 'off' });
  const online = S.github ? h('section.box', null, h('h2', null, 'GitHub backup'), h('p', null, S.github.repo),
    h('p.soft', null, backupState === 'conflict' ? 'GitHub has a different backup.' : backupState === 'saving' ? 'Saving…' : backupState || (S.meta.cloudBackup ? `Last saved ${new Date(S.meta.cloudBackup).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : 'Not saved yet')),
    h('p.soft', null, 'Saves your progress after each session. Textbook words and sentences are never included.'),
    h('div.row', null, h('button.main.grow', { onclick: async e => { e.target.disabled = true; await backUp({ always: true }); settings(); if (backupState === 'conflict') resolveConflict(); } }, 'Back up now'), h('button.grow', { onclick: restoreOnline }, 'Restore')),
    h('button.plain', { onclick: async () => { if (await ask('Disconnect GitHub?', 'The key is removed from this phone. Your backup stays on GitHub.', 'Disconnect') && await persist({ kv: { github: null } })) { S.github = null; backupState = ''; settings(); } } }, 'Disconnect'))
    : h('section.box', null, h('h2', null, 'GitHub backup'), h('p.soft', null, 'Saves your progress to your private repository after each session. Textbook words and sentences are never included.'),
      h('label.field', null, 'Private repository', repo), h('label.field', null, 'GitHub key', key), h('p.soft.small', null, 'The key stays on this phone.'),
      h('button.main', { onclick: e => connect(repo.value, key.value, e.target) }, 'Connect'));
  page('settings.stack', 'Settings',
    h('div.stack', null, online,
      h('section.box', null, h('h2', null, 'Backup file'), h('p.soft', null, 'Includes your imported cards, so it contains textbook text. Save it to “On My iPhone” to keep it offline.'),
        h('button', { onclick: exportFile }, 'Export backup file'), filePicker('Restore from file', '.json,application/json', importFile))),
    h('div.stack', null,
      h('section.box', null, h('h2', null, 'Theme'), h('div.themes', null, Object.entries(THEMES).map(([id, name]) => {
        const b = h('button', { 'data-theme': id, 'aria-pressed': String(document.documentElement.dataset.theme === id), onclick: () => {
          applyTheme(id); setSettings({ theme: id });
          b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        } }, h('i'), name);
        return b;
      }))),
      h('section.box', null, h('h2', null, 'Studying'), toggle('check', 'Check my answers'), h('button', { onclick: () => show(disputesView) }, `Answers to look at (${S.disputes.length})`), toggle('furigana', 'Show furigana at first'), toggle('autoplay', 'Play audio with the answer'), h('label.field', null, 'New card mix', focus),
        h('p.soft.small', null, '5 new cards a day, up to 50 reviews.')),
      h('section.box', null, h('h2', null, 'Cards'), h('button', { onclick: () => show(importer) }, 'Import vocabulary (CSV)'), h('button', { onclick: () => show(lessons) }, 'Lessons'), h('button', { onclick: startCheck }, 'Katakana check')),
      h('section.box', null, h('h2', null, 'Japanese voice'), listen('こんにちは。日本語の声です。', 'Test voice'),
        h('p.soft.small', null, `${japaneseVoice() ? `Using ${japaneseVoice().name}.` : 'The phone hasn’t listed a Japanese voice, but it may still speak.'} If it’s silent, turn off silent mode and turn up the volume.`)),
      h('section.box', null, h('h2', null, 'About'), h('p.soft.small', null, 'Card examples were written for this app. It isn’t affiliated with Genki. Scheduling uses ts-fsrs (MIT license).'),
        h('p.soft.small', null, 'Stroke data is from ', h('a', { href: 'https://kanjivg.tagaini.net', target: '_blank', rel: 'noopener' }, 'KanjiVG'), ', © Ulrich Apel, adapted under ', h('a', { href: 'https://creativecommons.org/licenses/by-sa/3.0/', target: '_blank', rel: 'noopener' }, 'CC BY-SA 3.0'), '.'))));
}

/* ---------- start ---------- */
async function start() {
  try {
    const d = await db.load();
    S.imported = d.cards; S.progress = new Map(d.progress.map(p => [p.id, p]));
    if (d.kv.day) S.day = d.kv.day;
    S.settings = { ...C.DEFAULT_SETTINGS, ...d.kv.settings };
    S.drill = d.kv.drill || {}; S.write = cleanWrite(d.kv.write) || S.write; S.disputes = A.cleanDisputes(d.kv.disputes); S.github = d.kv.github || null; S.meta = d.kv.meta || {}; S.device = d.kv.device || '';
    if (!S.device) { S.device = crypto.randomUUID(); await db.save({ kv: { device: S.device } }); }
  } catch (e) {
    console.error(e);
    return root.replaceChildren(h('main.page', null, h('div.quiz.stack', null, h('h1', null, 'Your cards couldn’t be opened'), h('p.soft', null, 'Close the app and open it again. Nothing has been deleted.'), h('button.main', { onclick: () => location.reload() }, 'Try again'))));
  }
  rebuildCards(); applyTheme(S.settings.theme); show(home);
  const atHome = () => document.querySelector('.home') && home();
  backUp().then(atHome);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { atHome(); reg?.update().catch(() => {}); } });
  addEventListener('online', () => backUp().then(atHome));
  let reg;
  if ('serviceWorker' in navigator) {
    try {
      reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      const found = () => { if (reg.waiting && reg.active) { waiting = reg.waiting; atHome(); } };
      found();
      reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', found));
      let had = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; });
    } catch (e) { console.error(e); }
  }
}
addEventListener('keydown', e => {
  if (study?.q) return; // checked answers have their own buttons and text field
  if (!document.querySelector('.study') || e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return;
  if (!study.shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); }
  else if (study.shown && '1234'.includes(e.key)) grade(+e.key);
});
start();
