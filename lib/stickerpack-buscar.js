// SP-BUSCAR: Sticker.ly oficial con sinonimos y orden
const { rankear } = require('./stickerpack-rank');
const SIN = require('./stickerpack-sinonimos');
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const idDe = (p) => p.packId || p.name;
async function api(kw) {
  const body = { keyword: String(kw).trim(), enableAutoSuggestion: true, size: 20, cursor: '0', opt: {},
    filter: { extendSearchResult: false, sortBy: 'RECOMMENDED', languages: ['ALL'], minStickerCount: 5, searchBy: 'ALL', stickerType: 'ALL' } };
  const r = await fetch('https://api.sticker.ly/v4/stickerPack/smartSearch', { method: 'POST',
    headers: { 'user-agent': 'androidapp.stickerly/1.17.0 (Redmi 7A; U; Android 29; es-MX; es;)', 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const j = await r.json();
  const l = (j && j.result && j.result.stickerPacks) || [];
  return l.filter((p) => p && !p.isPaid && p.resourceUrlPrefix && Array.isArray(p.resourceFiles) && p.resourceFiles.length);
}
async function buscar(consulta) {
  const words = norm(consulta).split(/\s+/).filter(Boolean);
  const extras = [];
  for (const w of words) {
    const lista = SIN[w] || SIN[w.replace(/(e?s)$/, '')] || [];
    for (const e of lista) if (!extras.includes(e)) extras.push(e);
  }
  const qs = extras.slice(0, 4);
  const [orig, ...rest] = await Promise.all([consulta, ...qs].map((k) => api(k).catch(() => [])));
  if (!qs.length) return rankear(orig, consulta);
  const cuenta = new Map();
  const ext = [];
  for (const lista of rest) for (const p of lista) {
    cuenta.set(idDe(p), (cuenta.get(idDe(p)) || 0) + 1);
    if (!ext.find((x) => idDe(x) === idDe(p))) ext.push(p);
  }
  const rk = rankear(ext, qs.join(' '));
  rk.sort((a, b) => (cuenta.get(idDe(b)) || 0) - (cuenta.get(idDe(a)) || 0));
  const ids = new Set(rk.map(idDe));
  return [...rk, ...rankear(orig, consulta).filter((p) => !ids.has(idDe(p)))];
}
module.exports = { buscar };
