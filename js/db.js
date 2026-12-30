// IndexedDB. Everything that belongs together is written in one transaction,
// so closing the app halfway can't leave a half-saved answer.
let dbp;
function open() {
  return (dbp ||= new Promise((ok, fail) => {
    const r = indexedDB.open('japanese-cards', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('cards', { keyPath: 'id' });
      r.result.createObjectStore('progress', { keyPath: 'id' });
      r.result.createObjectStore('kv');
    };
    r.onsuccess = () => { r.result.onclose = () => { dbp = null; }; ok(r.result); };
    r.onerror = () => { dbp = null; fail(r.error); };
  }));
}
export async function load() {
  const db = await open();
  return new Promise((ok, fail) => {
    const t = db.transaction(['cards', 'progress', 'kv']);
    const cards = t.objectStore('cards').getAll(), progress = t.objectStore('progress').getAll();
    const keys = t.objectStore('kv').getAllKeys(), vals = t.objectStore('kv').getAll();
    t.oncomplete = () => ok({ cards: cards.result, progress: progress.result, kv: Object.fromEntries(keys.result.map((k, i) => [k, vals.result[i]])) });
    t.onerror = t.onabort = () => fail(t.error);
  });
}
export async function save({ cards, progress, kv, dropCards, dropProgress, clearCards, clearProgress }) {
  const db = await open();
  return new Promise((ok, fail) => {
    const t = db.transaction(['cards', 'progress', 'kv'], 'readwrite', { durability: 'strict' });
    const C = t.objectStore('cards'), P = t.objectStore('progress'), K = t.objectStore('kv');
    if (clearCards) C.clear();
    if (clearProgress) P.clear();
    dropCards?.forEach(id => C.delete(id)); dropProgress?.forEach(id => P.delete(id));
    cards?.forEach(c => C.put(c)); progress?.forEach(p => P.put(p));
    for (const k in kv || {}) K.put(kv[k], k);
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => fail(t.error || new Error('Could not save'));
  });
}
