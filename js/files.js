// ФАЙЛЫ: читает ресурсы из папки assets. Если рядом лежит упаковка (tools/pack.mjs), модели и данные света берутся из неё.
const packed = {}; let man = null;
const bytes = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s).buffer; const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
// Запуск двойным щелчком: браузер не даёт читать соседние файлы, поэтому данные лежат в скриптах data/*.js (tools/offline.mjs)
const script = src => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => no(new Error('не загружен ' + src)); document.head.append(e); });
async function offline(onProgress) { const L = globalThis.BODYCAM_DATA; globalThis.bodycamPack = d => Object.assign(packed, d); let got = 0; for (const p of L.parts) { await script('data/' + p.name); got += p.size; onProgress?.(got / L.total); } man = { lazy: L.lazy }; return true; }
export async function initFiles(onProgress) {
  if (globalThis.BODYCAM_DATA) return offline(onProgress);
  try { const r = await fetch('assets/pack.json'); if (!r.ok) return false; man = await r.json(); } catch { return false; }
  let got = 0; await Promise.all(man.parts.map(async p => {
    const r = await fetch('assets/' + p.name); if (!r.ok) throw new Error('не загружен ' + p.name); const rd = r.body.getReader(), td = new TextDecoder(); let s = '';
    for (; ;) { const { done, value } = await rd.read(); if (done) break; s += td.decode(value, { stream: true }); got += value.length; onProgress?.(Math.min(1, got / man.total)); } Object.assign(packed, JSON.parse(s));
  })); return true;
}
export async function file(path) { // путь относительно assets/
  const z = man?.lazy?.find(q => path.startsWith(q.prefix)); if (z && !packed[path] && (globalThis.BODYCAM_DATA || /\.bin$/.test(path))) { z.wait ??= globalThis.BODYCAM_DATA ? script('data/' + z.name) : fetch('assets/' + z.name).then(r => { if (!r.ok) throw new Error('не загружен ' + z.name); return r.json(); }).then(d => { Object.assign(packed, d); }); try { await z.wait; } catch (e) { z.wait = null; throw e; } }
  if (packed[path]) { const b = bytes(packed[path]); delete packed[path]; return b; }
  if (globalThis.BODYCAM_DATA) throw new Error('в сборке нет файла ' + path);
  for (let i = 0; ; i++) { try { const r = await fetch('assets/' + path); if (r.ok) return await r.arrayBuffer(); if (r.status === 404 || i > 1) throw new Error('не найден файл assets/' + path); } catch (e) { if (i > 1 || /не найден/.test(e.message)) throw e; } await new Promise(r => setTimeout(r, 400 * (i + 1))); }
}
export const json = async p => JSON.parse(new TextDecoder().decode(await file(p)));
