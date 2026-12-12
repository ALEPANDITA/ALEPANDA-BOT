// Memoria corta de los mensajes de "ver una vez" que le llegan al bot, para que .ver funcione.
//
// Por que hace falta: cuando alguien RESPONDE a un "ver una vez", WhatsApp no manda adentro de la respuesta la llave del
// archivo (mediaKey), asi que el bot no puede descargarlo desde la cita. En cambio, cuando el mensaje LLEGA al bot si trae
// todo. Aqui se guarda solo la referencia (llave + direccion del archivo, unos KB) en la memoria del proceso; el archivo NO
// se descarga ni se guarda: solo se baja cuando alguien usa .ver. Dura 3 horas, maximo 300 mensajes, y se borra al reiniciar.
const medios = require('./ia-medios');

const MAX_REFERENCIAS = 300;
const TTL_MS = 3 * 60 * 60 * 1000;
const referencias = new Map(); // id del mensaje -> { key, message (contenido real), tipo, ts }

const ENVOLTORIOS_VISTA_UNICA = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension'];

// Quita envoltorios (temporales, ver una vez...) y dice que hay dentro: { contenido, tipo: 'imagen'|'video'|'audio', nodo, vistaUnica } o null
function analizar(mensaje) {
  let actual = mensaje || {};
  let vistaUnica = false;
  for (let i = 0; i < 6; i++) {
    const envoltorio = ENVOLTORIOS_VISTA_UNICA.find((k) => actual[k] && actual[k].message);
    if (envoltorio) { vistaUnica = true; actual = actual[envoltorio].message; continue; }
    const otro = (actual.ephemeralMessage || actual.documentWithCaptionMessage || {}).message;
    if (otro) { actual = otro; continue; }
    break;
  }
  const par = actual.imageMessage ? ['imagen', actual.imageMessage]
    : actual.videoMessage ? ['video', actual.videoMessage]
    : actual.audioMessage ? ['audio', actual.audioMessage] : null;
  if (!par) return null;
  return { contenido: actual, tipo: par[0], nodo: par[1], vistaUnica: vistaUnica || par[1].viewOnce === true };
}

function limpiar() {
  const ahora = Date.now();
  for (const [id, r] of referencias) if (ahora - r.ts > TTL_MS) referencias.delete(id);
  while (referencias.size > MAX_REFERENCIAS) referencias.delete(referencias.keys().next().value);
}

// Se llama con cada mensaje nuevo (index.js). Solo guarda los de "ver una vez".
function recordar(msg) {
  try {
    if (!msg || !msg.message || !msg.key || !msg.key.id) return false;
    const a = analizar(msg.message);
    if (!a || !a.vistaUnica) return false;
    const previa = referencias.get(msg.key.id), llave = (n) => !!(n && n.mediaKey);
    if (previa && llave((analizar(previa.message) || {}).nodo) && !llave(a.nodo)) return false;
    referencias.set(msg.key.id, { key: msg.key, message: a.contenido, tipo: a.tipo, ts: Date.now() });
    limpiar();
    return true;
  } catch (_) { return false; }
}

function buscar(id) {
  const r = id ? referencias.get(id) : null;
  if (!r) return null;
  if (Date.now() - r.ts > TTL_MS) { referencias.delete(id); return null; }
  return r;
}

// PARCHE-VU-AVISO: WhatsApp ya no entrega el contenido de los "ver una vez" a bots vinculados como web.
// Llegan como aviso vacio (key.isViewOnce y sin mensaje). Pedir reenvio al telefono no sirve, asi que solo se anota y se avisa.
const AVISAR_EN_CHAT = true;      // false = no escribir nada en el chat, solo anotar
const COOLDOWN_AVISO_MS = 120000; // maximo un aviso por chat cada 2 minutos
const vacios = new Map();         // id del mensaje -> ts
const avisosChat = new Map();     // chat -> ts del ultimo aviso
function esVacio(id) { return !!(id && vacios.has(id)); }
function vacioVistaUnica(sock, msg) {
  try {
    const ahora = Date.now();
    for (const [id, t] of vacios) if (ahora - t > TTL_MS) vacios.delete(id);
    while (vacios.size > MAX_REFERENCIAS) vacios.delete(vacios.keys().next().value);
    if (vacios.has(msg.key.id)) return;
    vacios.set(msg.key.id, ahora);
    console.log('[vistaunica] llego un "ver una vez" vacio (WhatsApp no entrego el contenido):', msg.key.id);
    const jid = msg.key.remoteJid;
    if (!AVISAR_EN_CHAT || !jid || jid === 'status@broadcast' || /@newsletter$/.test(jid)) return;
    if (ahora - (avisosChat.get(jid) || 0) < COOLDOWN_AVISO_MS) return;
    avisosChat.set(jid, ahora);
    Promise.resolve(sock.sendMessage(jid, { text: '⚠️ Llegó un "ver una vez", pero WhatsApp no entregó su contenido a este bot.' })).catch(() => {});
  } catch (_) { /* sin aviso */ }
}

const pedidos = new Map();
function pedir(sock, msg) {
  try {
    if (!msg || !msg.key || !msg.key.id || msg.key.fromMe) return false;
    const a = msg.message ? analizar(msg.message) : null;
    const sinLlave = !!(a && a.vistaUnica && !(a.nodo.mediaKey && (a.nodo.directPath || a.nodo.url)));
    const vacio = !msg.message && (msg.messageStubType === 2 || msg.messageStubType == null);
    if (msg.key.isViewOnce === true && !msg.message) { vacioVistaUnica(sock, msg); return false; } // PARCHE-VU-AVISO
    if (!sinLlave && !vacio) return false;
    const ahora = Date.now();
    for (const [id, t] of pedidos) if (ahora - t > 600000) pedidos.delete(id);
    if (pedidos.has(msg.key.id) || pedidos.size >= 40) return false;
    pedidos.set(msg.key.id, ahora);
    console.log('[vistaunica] llego sin contenido o sin llave, pido reenvio al telefono:', msg.key.id, vacio ? '(vacio)' : '(sin llave)');
    if (typeof sock.requestPlaceholderResend !== 'function') { console.log('[vistaunica] este baileys no tiene requestPlaceholderResend'); return false; }
    Promise.resolve(sock.requestPlaceholderResend(msg.key)).catch((e) => console.error('[vistaunica] el reenvio fallo:', (e && e.message) || e));
    return true;
  } catch (_) { return false; }
}

let diagN = 0;
function diag(m) {
  try {
    if (!m || !m.key || m.key.fromMe || diagN >= 80) return;
    const x = m.message;
    if (x && (x.conversation || x.extendedTextMessage || x.reactionMessage)) return;
    const t = [];
    const walk = (o, p, d) => { if (!o || typeof o !== 'object' || d > 5) return; for (const k of Object.keys(o)) { const v = o[k]; if (v && typeof v === 'object' && !(v instanceof Uint8Array)) { t.push(p + k); walk(v, p + k + '.', d + 1); } else if (/mediaKey|directPath|^url$|viewOnce/.test(k)) t.push(p + k + '=' + (typeof v === 'boolean' ? v : 'si')); } };
    walk(x, '', 0); diagN++;
    console.log('[vu-diag]', m.key.id, 'stub=' + m.messageStubType, 'msg=' + (x ? 'si' : 'no'), t.join(' ').slice(0, 600));
  } catch (_) { /* sin diagnostico */ }
}

module.exports = { esVacio, diag, pedir, recordar, buscar, analizar, TTL_MS, MAX_REFERENCIAS, _vaciar: () => referencias.clear(), _tamano: () => referencias.size };
