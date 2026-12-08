// SP-RANK: ordena packs de Sticker.ly: prioriza espanol y popularidad, baja portugues
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PT = /\b(mais|usadas|voce|nao|pra|uma|dos|das|seu|sua|figurinhas?|engracad[oa]s?|brasil)\b/;
const PTRAW = /[ãõç]|(^|\s)só(\s|$)/i;
const ES = /\b(de|el|la|los|las|con|para|que|mis|por|un|una|y)\b|ñ/;
function rankear(packs, consulta) {
  const words = norm(consulta).split(/\s+/).filter((w) => w.length > 1);
  const vistos = new Set();
  const out = [];
  for (const p of packs) {
    const id = p.packId || p.shareUrl || p.name;
    if (vistos.has(id)) continue;
    vistos.add(id);
    const n = norm(p.name);
    let s = Math.log10((p.exportCount || 0) + 1) + Math.log10((p.viewCount || 0) + 1) * 0.5;
    const hit = words.filter((w) => n.includes(w)).length;
    if (words.length) s += (3 * hit) / words.length + (hit === words.length ? 1 : 0);
    if (PTRAW.test(String(p.name)) || PT.test(n)) s -= 4;
    if (ES.test(n)) s += 1.5;
    out.push({ p, s });
  }
  return out.sort((a, b) => b.s - a.s).map((x) => x.p);
}
module.exports = { rankear };
