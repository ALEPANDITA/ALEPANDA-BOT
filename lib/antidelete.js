// PARCHE-ANTIDELETE: recupera mensajes borrados para todos (solo en los grupos donde un admin lo activo con .antidelete on)
const fs = require('fs');
const path = require('path');

const ARCHIVO = path.join(__dirname, '..', 'database', 'antidelete.json');
const TTL_MS = 3 * 60 * 60 * 1000;        // se recuerdan 3 horas
const MAX_MENSAJES = 2500;
const MAX_MEDIO_MB = 12;                  // no baja archivos mas grandes
const MAX_MEMORIA_MB = 150;               // tope de archivos guardados en memoria
const TIPOS_MEDIO = { imageMessage: 'image', videoMessage: 'video', audioMessage: 'audio', stickerMessage: 'sticker', documentMessage: 'document' };

let dcm = null;
try { dcm = require('@whiskeysockets/baileys').downloadContentFromMessage; } catch (_) { /* sin baileys (pruebas) */ }
let descargador = null; // para pruebas
function ponerDescargador(fn) { descargador = fn; }

let activos = null; // Set de grupos con antidelete
function cargar() {
  if (activos) return activos;
  activos = new Set();
  try { const d = JSON.parse(fs.readFileSync(ARCHIVO, 'utf8')); for (const g of d.grupos || []) activos.add(g); } catch (_) { /* aun no hay */ }
  return activos;
}
function guardar() {
  try { fs.mkdirSync(path.dirname(ARCHIVO), { recursive: true }); fs.writeFileSync(ARCHIVO, JSON.stringify({ grupos: [...cargar()] })); } catch (e) { console.error('[antidelete] no pude guardar:', e.message); }
}
const estaActivo = (jid) => cargar().has(jid);
function activar(jid) { cargar().add(jid); guardar(); }
function desactivar(jid) { cargar().delete(jid); guardar(); for (const [k, v] of memoria) if (v.jid === jid) { memoria.delete(k); } }

const memoria = new Map(); // id del mensaje -> { jid, msg, t, buf, promesa, tipoMedio }
let bytesMedios = 0;
function limpiar() {
  const ahora = Date.now();
  for (const [k, v] of memoria) {
    if (ahora - v.t > TTL_MS || memoria.size > MAX_MENSAJES) { if (v.buf) bytesMedios -= v.buf.length; memoria.delete(k); }
  }
}

// Saca el contenido real del mensaje (sin envolturas de ephemeral / viewOnce)
function contenido(m, prof = 0) {
  if (!m || typeof m !== 'object' || prof > 5) return null;
  for (const k of ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage', 'editedMessage', 'soundStickerMessage']) {
    if (m[k] && m[k].message) return contenido(m[k].message, prof + 1);
  }
  return m;
}
function tipoDe(c) { return c ? Object.keys(c).find((k) => k !== 'messageContextInfo' && k !== 'senderKeyDistributionMessage') : null; }
const textoDe = (c) => (c && (c.conversation || (c.extendedTextMessage && c.extendedTextMessage.text) || '')) || '';

async function bajar(c, tipo) {
  const nodo = c[tipo]; const t = TIPOS_MEDIO[tipo];
  if (descargador) return descargador(nodo, t);
  if (!dcm) throw new Error('sin downloadContentFromMessage');
  const stream = await dcm(nodo, t);
  const partes = []; let total = 0;
  for await (const p of stream) { total += p.length; if (total > MAX_MEDIO_MB * 1024 * 1024) throw new Error('archivo grande'); partes.push(p); }
  return Buffer.concat(partes);
}

// PARCHE-ANTIDELETE-3: el audio de un sticker con sonido viene dentro del sticker (stickerMessage.audioMessage)
async function bajarAudioDeSticker(nodoAudio) {
  if (descargador) return descargador(nodoAudio, 'audio');
  if (!dcm) throw new Error('sin downloadContentFromMessage');
  const stream = await dcm(nodoAudio, 'audio');
  const partes = []; let total = 0;
  for await (const p of stream) { total += p.length; if (total > 4 * 1024 * 1024) throw new Error('audio grande'); partes.push(p); }
  return Buffer.concat(partes);
}
const aNumero = (v) => (v && typeof v === 'object' && typeof v.toNumber === 'function') ? v.toNumber() : Number(v);

function recordar(msg) {
  try {
    const jid = msg.key && msg.key.remoteJid;
    if (!jid || !jid.endsWith('@g.us') || !estaActivo(jid) || !msg.message || msg.key.fromMe) return;
    const c = contenido(msg.message); const tipo = tipoDe(c);
    if (!tipo || tipo === 'protocolMessage' || tipo === 'reactionMessage') return;
    const e = { jid, msg, c, tipo, t: Date.now(), buf: null, promesa: null };
    if (TIPOS_MEDIO[tipo]) {
      const tam = Number(c[tipo].fileLength || 0);
      if (!tam || tam <= MAX_MEDIO_MB * 1024 * 1024) {
        const pBase = bajar(c, tipo).then((b) => { if (b && bytesMedios + b.length <= MAX_MEMORIA_MB * 1024 * 1024) { e.buf = b; bytesMedios += b.length; } }).catch(() => {});
        const pAudio = (tipo === 'stickerMessage' && c.stickerMessage && c.stickerMessage.audioMessage)
          ? bajarAudioDeSticker(c.stickerMessage.audioMessage).then((b) => { e.bufAudio = b; }).catch(() => {}) : null;
        e.promesa = Promise.all([pBase, pAudio]);
      }
    }
    memoria.set(msg.key.id, e);
    if (memoria.size % 50 === 0 || memoria.size > MAX_MENSAJES) limpiar();
  } catch (_) { /* no estorba */ }
}

const yaRecuperados = new Set();
// PARCHE-ANTIDELETE-2: ids de mensajes que borro el propio bot (castigos de mute, antilink, etc.): esos no se recuperan
const borradosPorBot = new Set();
function marcarBorradoPorBot(id) { borradosPorBot.add(id); if (borradosPorBot.size > 1000) borradosPorBot.delete(borradosPorBot.values().next().value); }
const num = (j) => String(j || '').split('@')[0].split(':')[0];

async function recuperar(sock, jid, idBorrado, quienBorro) {
  if (!estaActivo(jid) || yaRecuperados.has(idBorrado) || borradosPorBot.has(idBorrado)) return false;
  const e = memoria.get(idBorrado);
  if (!e) return false;
  yaRecuperados.add(idBorrado); if (yaRecuperados.size > 500) yaRecuperados.delete(yaRecuperados.values().next().value);
  const autor = e.msg.key.participant || e.msg.participant;
  const menciones = [autor];
  let cab = '🗑️ *Mensaje eliminado*\n👤 @' + num(autor);
  if (quienBorro && num(quienBorro) !== num(autor)) { cab += '\n🛡️ Eliminado por @' + num(quienBorro); menciones.push(quienBorro); }
  const quoted = undefined;
  if (e.promesa) { try { await Promise.race([e.promesa, new Promise((r) => setTimeout(r, 8000))]); } catch (_) { /* sigue */ } }
  const c = e.c; const tipo = e.tipo;
  if (tipo === 'conversation' || tipo === 'extendedTextMessage') {
    await sock.sendMessage(jid, { text: cab + '\n\n' + textoDe(c), mentions: menciones }, quoted ? { quoted } : undefined);
    return true;
  }
  if (TIPOS_MEDIO[tipo] && e.buf) {
    const n = c[tipo]; const pie = (n.caption ? cab + '\n\n' + n.caption : cab);
    if (tipo === 'imageMessage') await sock.sendMessage(jid, { image: e.buf, caption: pie, mentions: menciones });
    else if (tipo === 'videoMessage') await sock.sendMessage(jid, { video: e.buf, caption: pie, mimetype: n.mimetype || 'video/mp4', mentions: menciones });
    else if (tipo === 'documentMessage') await sock.sendMessage(jid, { document: e.buf, mimetype: n.mimetype || 'application/octet-stream', fileName: n.fileName || 'archivo', caption: pie, mentions: menciones });
    else if (tipo === 'audioMessage') { await sock.sendMessage(jid, { text: cab + '\n(nota de voz / audio)', mentions: menciones }); await sock.sendMessage(jid, { audio: e.buf, mimetype: n.mimetype || 'audio/ogg; codecs=opus', ptt: !!n.ptt }); }
    else if (tipo === 'stickerMessage') {
      const audioSt = n.audioMessage; // sticker con sonido
      await sock.sendMessage(jid, { text: cab + '\n(sticker' + (audioSt ? ' con sonido' : '') + ')', mentions: menciones });
      let enviado = false;
      if (audioSt && e.bufAudio) {
        try { await require('./stickersonido').enviarSonoro(sock, jid, { webp: e.buf, ogg: e.bufAudio, segundos: aNumero(audioSt.seconds) || 1 }); enviado = true; }
        catch (err) { console.error('[antidelete] sticker con sonido:', err.message); }
      }
      if (!enviado) {
        await sock.sendMessage(jid, { sticker: e.buf });
        if (audioSt && e.bufAudio) await sock.sendMessage(jid, { audio: e.bufAudio, mimetype: 'audio/ogg; codecs=opus', ptt: false });
      }
    }
    return true;
  }
  const NOMBRES = { locationMessage: 'una ubicacion', contactMessage: 'un contacto', contactsArrayMessage: 'contactos', pollCreationMessage: 'una encuesta', pollCreationMessageV3: 'una encuesta' };
  await sock.sendMessage(jid, { text: cab + '\n\n(' + (NOMBRES[tipo] ? 'era ' + NOMBRES[tipo] : 'no se pudo recuperar el archivo: ya no estaba disponible') + ')', mentions: menciones });
  return true;
}

const enganchados = new WeakSet();
function enganchar(sock) {
  if (!sock || !sock.ev || enganchados.has(sock)) return;
  enganchados.add(sock);
  // PARCHE-ANTIDELETE-2: se anota todo mensaje que el bot manda a borrar (antes de que llegue el aviso de borrado)
  const enviarOriginal = sock.sendMessage.bind(sock);
  sock.sendMessage = (jid, contenido, ...resto) => {
    try { if (contenido && contenido.delete && contenido.delete.id) marcarBorradoPorBot(contenido.delete.id); } catch (_) { /* no estorba */ }
    return enviarOriginal(jid, contenido, ...resto);
  };
  sock.ev.on('messages.upsert', ({ messages }) => {
    for (const m of messages || []) {
      try {
        const pm = m.message && m.message.protocolMessage;
        if (pm && m.key && m.key.fromMe) continue; // borrados hechos desde la cuenta del bot
        if (pm && (pm.type === 0 || pm.type === 'REVOKE') && pm.key) {
          const jid = pm.key.remoteJid || m.key.remoteJid;
          recuperar(sock, jid, pm.key.id, m.key.participant || null).catch((e) => console.error('[antidelete]', e.message));
        } else recordar(m);
      } catch (_) { /* no estorba */ }
    }
  });
  // Segunda via: algunas versiones avisan el borrado solo como "messages.update"
  sock.ev.on('messages.update', (lista) => {
    for (const u of lista || []) {
      try {
        const up = u.update || {};
        if (up.messageStubType === 1 || up.messageStubType === 'REVOKE' || (up.message === null && u.key && u.key.id)) {
          recuperar(sock, u.key.remoteJid, u.key.id, null).catch((e) => console.error('[antidelete]', e.message));
        }
      } catch (_) { /* no estorba */ }
    }
  });
}

module.exports = { estaActivo, activar, desactivar, enganchar, recordar, recuperar, ponerDescargador, _memoria: memoria };
