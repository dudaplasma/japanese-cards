// Backs up progress to one file in the user's own private repository.
const FILE = 'progress.json';
const api = 'https://api.github.com';

async function call(cfg, path, opts = {}) {
  let r;
  try {
    r = await fetch(api + path, { ...opts, cache: 'no-store',
      headers: { Authorization: `Bearer ${cfg.token}`, 'X-GitHub-Api-Version': '2022-11-28', Accept: opts.accept || 'application/vnd.github+json' } });
  } catch { throw new Error('GitHub can’t be reached. Your progress is safe on this phone.'); }
  if (r.status === 401) throw new Error('GitHub didn’t accept the key. It may have expired or been mistyped.');
  return r;
}
const explain = async r => {
  if (r.status === 403) return new Error('The key isn’t allowed to do this. Give it “Contents: Read and write” for the backup repository.');
  if (r.status === 404) return new Error('Repository not found. Check the name, and that the key has access to it.');
  return new Error(`GitHub answered with an error (${r.status}). Try again later.`);
};
export function parseRepo(s) {
  const m = s.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, '').match(/^([\w-]+)\/([\w.-]+)$/);
  return m ? `${m[1]}/${m[2]}` : null;
}
export async function checkRepo(cfg) {
  const r = await call(cfg, `/repos/${cfg.repo}`);
  if (!r.ok) throw await explain(r);
  if ((await r.json()).private !== true) throw new Error('That repository is public. Use a private one for your backup.');
}
export async function remoteSha(cfg) {
  const r = await call(cfg, `/repos/${cfg.repo}/contents/${FILE}`);
  if (r.status === 404) return null;
  if (!r.ok) throw await explain(r);
  return (await r.json()).sha;
}
export async function download(cfg) {
  const r = await call(cfg, `/repos/${cfg.repo}/contents/${FILE}`, { accept: 'application/vnd.github.raw+json' });
  if (r.status === 404) return null;
  if (!r.ok) throw await explain(r);
  return r.text();
}
const base64 = s => {
  const b = new TextEncoder().encode(s); let out = '';
  for (let i = 0; i < b.length; i += 8192) out += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(out);
};
// Never overwrites a backup this phone hasn't seen. Returns {conflict:true} instead.
export async function upload(cfg, text, { device, lastSha, force }) {
  const sha = await remoteSha(cfg);
  if (sha && sha !== lastSha && !force) {
    let mine = false;
    try { mine = JSON.parse(await download(cfg)).device === device; } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
    if (!mine) return { conflict: true };
  }
  const r = await call(cfg, `/repos/${cfg.repo}/contents/${FILE}`, { method: 'PUT',
    body: JSON.stringify({ message: 'Back up progress', content: base64(text), ...(sha ? { sha } : {}) }) });
  if (r.status === 409 || r.status === 422) throw new Error('The backup changed while saving. Try again.');
  if (!r.ok) throw await explain(r);
  return { sha: (await r.json()).content.sha };
}
