// The Write screens: writing, its settings and the kana chart. Logic lives in write.js and strokes.js.
import { STROKES } from '../data/strokes.js';
import { BOX, glyph, checkStroke, pathOf, bounds, isSmall } from './strokes.js';
import * as W from './write.js';

const GAP = 7, ROUNDS = 3, BLANK = 2, PEN_PAUSE = 5000;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const svg = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids); return el;
};
const wait = ms => new Promise(r => setTimeout(r, ms));

export function createWrite({ h, ja, S, root, show, home, pageTo, toast, speak, kanaSound, save, backUp, today }) {
  let w = null, recent = [], el = {}, ink = null, lastPen = -Infinity, playing = null;

  /* ---------- choosing ---------- */
  function start() { recent = w ? [w.item.id] : []; next(); show(view); }
  function next() {
    const item = W.nextItem(S.write.prefs, S.write.chars, recent);
    recent = [...recent, item.id].slice(-6);
    const cells = item.cells.map(char => ({ char, strokes: glyph(char, STROKES) }));
    w = { item, cells, word: item.words && item.words[Math.floor(Math.random() * item.words.length)],
      flat: cells.flatMap((c, cell) => c.strokes.map((s, i) => ({ cell, i, char: c.char, s }))), round: 0 };
    startRound();
  }
  function startRound() { Object.assign(w, { at: 0, missHere: 0, misses: 0, hints: 0, busy: false }); }

  /* ---------- writing screen ---------- */
  function view() {
    const button = (label, onclick) => h('button', { onclick }, label);
    el = { prompt: h('section.prompt'), pad: h('div.pad'), undo: button('Undo', undo) };
    root.replaceChildren(h('main.write', { oncontextmenu: e => e.preventDefault() },
      h('header', null, h('button.plain', { onclick: () => { cancel(); backUp(); show(home); } }, 'Close'),
        h('button.plain.gear', { ariaLabel: 'Writing settings', onclick: () => { cancel(); show(settings); } }, '⚙\uFE0E')),
      el.prompt, el.pad, h('div.tools', null, el.undo, button('Stroke order', replay), button('Skip', skip))));
    // iOS would otherwise show its magnifier or start a scroll.
    el.pad.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    el.pad.addEventListener('pointerdown', down); el.pad.addEventListener('pointermove', move);
    el.pad.addEventListener('pointerup', up); el.pad.addEventListener('pointercancel', drop);
    draw();
  }
  const left = f => f.cell * (BOX + GAP);
  function draw() {
    cancel();
    const { item, word, cells, round } = w, width = cells.length * BOX + (cells.length - 1) * GAP;
    el.prompt.replaceChildren(...[h('p.tag', null, [W.SCRIPTS[item.script], item.note].filter(Boolean).join(', ')),
      h('p.romaji', null, word ? word[1] : item.prompt),
      word && h('div.strip', { lang: 'ja', ariaLabel: `${item.prompt} in ${word[1]}, ${word[2]}` }, [...word[0]].map(c => (c === item.id ? h('b', null, round < BLANK || w.at === w.flat.length ? c : '') : h('span', null, c)))),
      word && h('p.soft', null, `${word[2]} (write the ${item.prompt})`)].filter(Boolean));
    const grid = svg('g', { class: 'grid' }), guide = svg('g', { class: `guide r${round}` });
    cells.forEach((c, i) => {
      const x = i * (BOX + GAP);
      grid.append(svg('rect', { x: x + 0.5, y: 0.5, width: BOX - 1, height: BOX - 1, rx: 5 }), svg('path', { d: `M${x + BOX / 2} 3V${BOX - 3}M${x + 3} ${BOX / 2}H${x + BOX - 3}` }));
      if (round === BLANK) return;
      if (isSmall(c.char)) { const b = bounds(c.strokes); guide.append(svg('rect', { class: 'small', x: x + b.x - 5, y: b.y - 5, width: b.w + 10, height: b.h + 10, rx: 3 })); }
      for (const s of c.strokes) guide.append(svg('path', { d: pathOf(s.points), transform: `translate(${x})` }));
      if (round === 0) c.strokes.forEach((s, n) => {
        const t = svg('text', { x: x + Math.max(3, s.number[0]), y: Math.max(9, s.number[1]) }); t.textContent = n + 1; guide.append(t);
      });
    });
    el.done = svg('g', { class: 'done' }); el.ghost = svg('g', { class: 'ghost' }); el.ink = svg('g', { class: 'ink' });
    el.svg = svg('svg', { viewBox: `0 0 ${width} ${BOX}`, role: 'img', 'aria-label': `Write ${word ? word[1] : item.prompt}` }, grid, guide, el.done, el.ghost, el.ink);
    el.svg.style.setProperty('--ratio', width / BOX);
    el.pad.replaceChildren(el.svg);
    w.flat.slice(0, w.at).forEach(addDone);
    el.undo.disabled = !w.at;
  }
  function addDone(f) { const p = svg('path', { d: pathOf(f.s.points), transform: `translate(${left(f)})` }); el.done.append(p); return p; }

  /* ---------- pen and finger ---------- */
  const point = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(el.svg.getScreenCTM().inverse()); return [p.x, p.y]; };
  const isPalm = e => e.pointerType === 'touch' && (ink?.type === 'pen' || performance.now() - lastPen < PEN_PAUSE);
  function down(e) {
    if (e.pointerType === 'pen') { lastPen = performance.now(); if (ink?.type === 'touch') drop(); }
    if (ink || w.busy || isPalm(e) || e.button > 0) return;
    e.preventDefault(); stopPlaying();
    try { el.pad.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    const p = point(e);
    ink = { id: e.pointerId, type: e.pointerType, points: [p], path: svg('path', { d: pathOf([p, p]) }) };
    el.ink.append(ink.path);
  }
  function move(e) {
    if (e.pointerType === 'pen') lastPen = performance.now();
    if (ink?.id !== e.pointerId) return;
    const more = e.getCoalescedEvents?.() || [];
    for (const x of more.length ? more : [e]) ink.points.push(point(x));
    ink.path.setAttribute('d', pathOf(ink.points));
  }
  function drop(e) { if (!ink || (e && e.pointerId !== ink.id)) return; ink.path.remove(); ink = null; }
  function up(e) {
    if (e.pointerType === 'pen') lastPen = performance.now();
    if (ink?.id !== e.pointerId) return;
    ink.points.push(point(e));
    const { points, path } = ink, f = w.flat[w.at]; ink = null;
    const r = checkStroke(points.map(([x, y]) => [x - left(f), y]), f.char, f.i, STROKES, S.write.prefs.level);
    if (r.ok) {
      path.remove();
      const p = addDone(f); if (!calm()) p.animate([{ opacity: 0.4 }, { opacity: 1 }], 140);
      w.at++; w.missHere = 0; el.undo.disabled = false;
      if (w.at === w.flat.length) finishRound();
      return;
    }
    if (r.why === 'tap') return path.remove();
    path.classList.add('wrong');
    path.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' }).finished.then(() => path.remove(), () => path.remove());
    w.misses++; w.missHere++;
    if (w.missHere % 2 === 0) { w.hints++; play([f]); }
  }

  /* ---------- stroke order ---------- */
  function stopPlaying() { playing = null; el.ghost?.replaceChildren(); }
  function cancel() { drop(); stopPlaying(); }
  async function play(strokes) {
    stopPlaying();
    const me = playing = {};
    for (const f of strokes) {
      const p = svg('path', { d: pathOf(f.s.points), transform: `translate(${left(f)})` });
      el.ghost.append(p);
      if (calm()) await wait(500);
      else {
        const n = p.getTotalLength();
        p.style.strokeDasharray = `${n} ${n + 10}`;
        await p.animate([{ strokeDashoffset: n }, { strokeDashoffset: 0 }], { duration: 280 + n * 5, easing: 'ease-in-out', fill: 'both' }).finished.catch(() => {});
        await wait(110);
      }
      if (playing !== me) return;
    }
    await wait(450);
    if (playing === me) stopPlaying();
  }

  /* ---------- the three buttons ---------- */
  function undo() { if (!w.at || w.busy) return; cancel(); w.at--; w.missHere = 0; el.done.lastChild.remove(); el.undo.disabled = !w.at; }
  function replay() { if (w.busy) return; cancel(); if (w.round === BLANK) w.hints++; play(w.flat); }
  function skip() {
    if (w.busy) return;
    save({ ...S.write, chars: W.recordSkip(S.write.chars, w.item.id, w) });
    next(); draw();
  }
  async function finishRound() {
    const me = w, last = w.round === ROUNDS - 1;
    w.busy = true;
    save({ ...S.write, chars: W.recordRound(S.write.chars, w.item.id, { misses: w.misses, hints: w.hints, blank: w.round === BLANK }, today()) });
    if (last) {
      el.svg.classList.add('finished');
      const b = el.prompt.querySelector('.strip b'); if (b) b.textContent = w.item.id;
      if (S.settings.autoplay) speak(w.word ? w.word[0] : kanaSound(w.item.id));
    }
    await wait(last ? 1100 : 450);
    if (w !== me) return;
    if (last) next(); else { w.round++; startRound(); }
    if (el.svg.isConnected) draw();
  }

  /* ---------- settings ---------- */
  const back = () => { if (!W.pool(S.write.prefs).includes(w.item)) next(); show(view); };
  function setPrefs(patch) { save({ ...S.write, prefs: { ...S.write.prefs, ...patch } }); }
  function settings() {
    const prefs = S.write.prefs;
    const toggle = (id, label) => h('label.switch', null, h('span', null, label), h('input', { type: 'checkbox', checked: prefs.groups.includes(id), onchange: e => {
      const on = S.write.prefs.groups.filter(g => g !== id);
      if (e.target.checked) on.push(id);
      if (!on.length) { e.target.checked = true; return toast('Keep at least one group on.'); }
      setPrefs({ groups: on });
    } }));
    const select = (label, value, options, set) => h('label.field', null, label, h('select', { onchange: e => set(e.target.value) }, options.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));
    pageTo(back, 'settings.stack', 'Writing settings',
      h('div.stack', null,
        h('section.box', null, h('h2', null, 'Progress'), h('button', { onclick: () => show(chart) }, 'Kana chart')),
        h('section.box', null, h('h2', null, 'Writing'),
          select('Order', prefs.shuffle ? 'shuffle' : 'order', [['shuffle', 'Shuffled'], ['order', 'In dictionary order']], v => setPrefs({ shuffle: v === 'shuffle' })),
          select('Strictness', prefs.level, [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['strict', 'Strict']], v => setPrefs({ level: v }))),
        h('section.box', null, h('h2', null, 'Lookalikes'), toggle('lookalikes', ja('span.pairs', 'シ/ツ ソ/ン ク/ケ/タ ヌ/ス ね/れ/わ は/ほ る/ろ'.split(' ').map(t => h('span', null, t)))))),
      h('div.stack', null, Object.entries(W.SCRIPTS).map(([s, name]) => h('section.box', null, h('h2', null, name), W.groupsOf(s).map(g => toggle(`${s}-${g}`, W.GROUP_NAMES[g]))))));
  }

  /* ---------- kana chart ---------- */
  function chart() {
    const cell = i => {
      const level = W.levelOf(S.write.chars[i.id]);
      const c = h('li', { lang: 'ja', className: level, title: W.LEVEL_NAMES[level], ariaLabel: `${i.id}, ${W.LEVEL_NAMES[level]}` }, i.id);
      if (i.group === 'basic') { const at = W.chartPlace(i); c.style.gridArea = `${at.row} / ${at.col}`; }
      return c;
    };
    pageTo(() => show(settings), 'stack', 'Kana chart',
      h('ul.legend', null, Object.entries(W.LEVEL_NAMES).map(([k, t]) => h('li', null, h('i', { className: k }), t))),
      h('div.settings.stack', null, Object.entries(W.SCRIPTS).map(([s, name]) => h('section.box', null, h('h2', null, name),
        W.groupsOf(s).map(g => [h('p.soft.small', null, W.GROUP_NAMES[g]), h('ul', { className: `chart ${g}` }, W.itemsIn(s, g).map(cell))])))),
      h('p.soft.small', null, 'A character is known after three days with no mistakes from memory.'));
  }
  return { start };
}
