// PARCHE-OWNERS: saca el NUMERO REAL de un owner aunque este guardado como @lid.
const espera = (p, ms) => new Promise((ok) => { const t = setTimeout(() => ok(null), ms); Promise.resolve(p).then((v) => { clearTimeout(t); ok(v); }, () => { clearTimeout(t); ok(null); }); });
const dig = (id) => String(id || '').split('@')[0].split(':')[0].replace(/\D/g, '');

async function numeroReal(sock, id, jid, config) {
  if (!id) return null;
  if (/@s\.whatsapp\.net$/.test(id)) return dig(id);
  if (config && config.numeros && config.numeros[id]) return config.numeros[id];
  try { const lm = sock.signalRepository && sock.signalRepository.lidMapping; if (lm && lm.getPNForLID) { const pn = await espera(lm.getPNForLID(id), 1500); if (pn) return dig(pn); } } catch (_) { /* sigue */ }
  const buscar = (g) => { const p = (g && g.participants || []).find((x) => [x.id, x.lid].some((v) => v && dig(v) === dig(id))); return p && p.phoneNumber ? dig(p.phoneNumber) : (p && /@s\.whatsapp\.net$/.test(p.id || '') ? dig(p.id) : null); };
  try { if (jid && jid.endsWith('@g.us')) { const r = buscar(await require('./metacache').obtener(sock, jid)); if (r) return r; } } catch (_) { /* sigue */ }
  try { const todos = await espera(sock.groupFetchAllParticipating(), 6000); for (const g of Object.values(todos || {})) { const r = buscar(g); if (r) return r; } } catch (_) { /* nada */ }
  return null;
}
module.exports = { numeroReal, dig };
