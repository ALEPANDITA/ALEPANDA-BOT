const fs = require('fs'), path = require('path');
const ARCH = path.join(__dirname, '..', 'database', 'stsonidos.json');
const B = (x) => x ? Buffer.from(x).toString('base64') : null;
const D = (x) => x ? Buffer.from(x, 'base64') : undefined;
const num = (x) => (x && typeof x.toNumber === 'function') ? x.toNumber() : Number(x || 0);
const aReg = (a) => ({ url: a.url, directPath: a.directPath, mimetype: a.mimetype, seconds: a.seconds, fileLength: num(a.fileLength), mediaKey: B(a.mediaKey), fileSha256: B(a.fileSha256), fileEncSha256: B(a.fileEncSha256) });
const deReg = (r) => ({ url: r.url, directPath: r.directPath, mimetype: r.mimetype, seconds: r.seconds, fileLength: r.fileLength, mediaKey: D(r.mediaKey), fileSha256: D(r.fileSha256), fileEncSha256: D(r.fileEncSha256) });
let mapa = new Map();
try { mapa = new Map(JSON.parse(fs.readFileSync(ARCH, 'utf8'))); } catch (_) {}
let pend = null;
const salvar = () => { if (pend) return; pend = setTimeout(() => { pend = null; try { fs.writeFileSync(ARCH, JSON.stringify([...mapa])); } catch (_) {} }, 2000); pend.unref && pend.unref(); };
function guardar(m) {
  try {
    const c = m && m.message; if (!c || !m.key || !m.key.id) return;
    const env = c.soundStickerMessage && c.soundStickerMessage.message;
    const nodo = (env && env.stickerMessage) || c.stickerMessage;
    const audio = (nodo && nodo.audioMessage) || (env && env.audioMessage);
    if (env) console.log('[stsonido] llego sticker con sonido', m.key.id, audio ? 'con audio' : 'SIN audio');
    if (!audio) return;
    mapa.set(m.key.id, { reg: aReg(audio), jid: m.key.remoteJid, t: Date.now() });
    for (const [k, v] of mapa) if (Date.now() - v.t > 24 * 3600e3) mapa.delete(k);
    salvar();
  } catch (_) {}
}
function buscar(id, jid) {
  let v = id && mapa.get(id);
  if (!v) for (const e of mapa.values()) if (e.jid === jid && Date.now() - e.t < 20 * 60e3 && (!v || e.t > v.t)) v = e;
  console.log('[stsonido] busco', id, v ? 'encontrado' : 'NO hay', 'guardados', mapa.size);
  return v ? deReg(v.reg) : null;
}
module.exports = { guardar, buscar };
