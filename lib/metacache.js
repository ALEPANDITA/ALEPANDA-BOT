// Cache de la ficha de cada grupo (participantes, admins...). Se borra sola cuando el grupo cambia (eventos de baileys).
const TTL_MS = 10 * 60 * 1000;      // para consultas del bot
const TTL_ENVIO_MS = 30 * 60 * 1000; // para que baileys no la pida por red al enviar
const mapa = new Map();

async function obtener(sock, jid, forzar = false) {
  const e = mapa.get(jid);
  if (!forzar && e && Date.now() - e.t < TTL_MS) return e.d;
  const d = await sock.groupMetadata(jid);
  mapa.set(jid, { d, t: Date.now() });
  return d;
}
// Para la opcion cachedGroupMetadata de makeWASocket (sin red). Si no hay nada devuelve undefined y baileys la pide como antes.
function paraEnvio(jid) {
  const e = mapa.get(jid);
  return e && Date.now() - e.t < TTL_ENVIO_MS ? e.d : undefined;
}
function borrar(jid) { mapa.delete(jid); }
function poner(jid, d) { if (jid && d) mapa.set(jid, { d, t: Date.now() }); }
async function precargar(sock) {
  const todos = await sock.groupFetchAllParticipating();
  let n = 0;
  for (const [jid, d] of Object.entries(todos || {})) { poner(jid, d); n++; }
  return n;
}
function enganchar(sock) {
  const invalidar = (u) => { for (const x of [].concat(u || [])) { const id = x && (x.id || x.jid); if (id) borrar(id); } };
  sock.ev.on('groups.update', invalidar);
  sock.ev.on('group-participants.update', invalidar);
  sock.ev.on('groups.upsert', (gs) => { for (const g of [].concat(gs || [])) if (g && g.id) poner(g.id, g); });
}
module.exports = { obtener, paraEnvio, borrar, poner, precargar, enganchar };
