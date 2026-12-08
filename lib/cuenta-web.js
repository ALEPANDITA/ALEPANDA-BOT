// PARCHE-CUENTAS: complemento de subbot.js para TUS cuentas personales ("Mis cuentas").
// La cuenta funciona como un subbot normal (comandos incluidos) y ademas guarda tus chats/mensajes en el servidor
// y los ofrece, por una API local protegida (127.0.0.1 + clave), a la pagina del panel de owner (WhatsApp Web propio).
// Solo se activa si existe subbots/<id>/personal.json. Uso interno: lo carga subbot.js.
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');
const pino = require('pino');

function arrancar({ id: ID, dir: DIR }) {
const _mod = require('@whiskeysockets/baileys');
const B = _mod.makeWASocket ? _mod : (_mod.default || _mod);
const { downloadMediaMessage } = B;
const RUTA_STORE = path.join(DIR, 'chats-store.json'), MEDIA = path.join(DIR, 'media');
fs.mkdirSync(MEDIA, { recursive: true });
let CFG = {};
try { CFG = JSON.parse(fs.readFileSync(path.join(DIR, 'personal.json'), 'utf8')); } catch (e) { throw new Error('No pude leer personal.json: ' + e.message); }
const MAX_MSGS = 400, MAX_CHATS = 600, MAX_CRUDOS = 1500, MAX_CACHE = 300 * 1024 * 1024, MAX_ARCHIVO = 40 * 1024 * 1024;
const silencio = pino({ level: 'silent' });
const NUMERO = String(CFG.numero || '').replace(/\D/g, '');

// ---------------- JSON que conserva Buffers (llaves de media) ----------------
const replacer = (k, v) => (v && v.type === 'Buffer' && Array.isArray(v.data) ? { __b: Buffer.from(v.data).toString('base64') } : (v instanceof Uint8Array ? { __b: Buffer.from(v).toString('base64') } : v));
const reviver = (k, v) => (v && typeof v === 'object' && typeof v.__b === 'string' && Object.keys(v).length === 1 ? Buffer.from(v.__b, 'base64') : v);
const num = (x) => { if (x == null) return 0; if (typeof x === 'number') return x; if (typeof x === 'object') return Number(x.low != null ? x.low : (x.toNumber ? x.toNumber() : 0)) || 0; return Number(x) || 0; };
const jidNum = (j) => String(j || '').split('@')[0].split(':')[0];

// ---------------- almacen ----------------
const chats = new Map();   // jid -> { id, name, g, ts, unread, prev, prevTipo, prevMe }
const msgs = new Map();    // jid -> [mensaje normalizado] (por ts)
const nombres = new Map(); // jid -> nombre conocido
const crudos = new Map();  // chat|id -> { key, message } solo de media (para descargarla despues)
const fotos = new Map();   // jid -> url | ''
let sucio = false, tGuardar = null;

function cargarStore() {
  try {
    const s = JSON.parse(fs.readFileSync(RUTA_STORE, 'utf8'), reviver);
    for (const c of s.chats || []) chats.set(c.id, c);
    for (const [j, l] of Object.entries(s.msgs || {})) msgs.set(j, l);
    for (const [j, n] of Object.entries(s.nombres || {})) nombres.set(j, n);
    for (const [k, v] of Object.entries(s.crudos || {})) crudos.set(k, v);
    console.log('[cuenta ' + ID + '] almacen cargado: ' + chats.size + ' chats');
  } catch (_) { /* primera vez */ }
}
function volcar() {
  if (!sucio) return; sucio = false;
  {
    try {
      const top = [...chats.values()].sort((a, b) => b.ts - a.ts).slice(0, MAX_CHATS);
      const ids = new Set(top.map((c) => c.id)), m = {};
      for (const [j, l] of msgs) if (ids.has(j)) m[j] = l.slice(-MAX_MSGS);
      const cr = {}; const claves = [...crudos.keys()].slice(-MAX_CRUDOS); for (const k of claves) cr[k] = crudos.get(k);
      const t = RUTA_STORE + '.tmp'; fs.writeFileSync(t, JSON.stringify({ chats: top, msgs: m, nombres: Object.fromEntries(nombres), crudos: cr }, replacer)); fs.renameSync(t, RUTA_STORE);
    } catch (e) { console.error('[cuenta ' + ID + '] no pude guardar el almacen:', e.message); }
  }
}
function guardarStore() {
  sucio = true; if (tGuardar) return;
  tGuardar = setTimeout(() => { tGuardar = null; volcar(); }, 4000);
  if (tGuardar.unref) tGuardar.unref();
}

// ---------------- normalizar mensajes ----------------
function desenvolver(m) {
  let x = m;
  for (let i = 0; i < 6 && x; i++) {
    const n = (x.ephemeralMessage && x.ephemeralMessage.message) || (x.viewOnceMessage && x.viewOnceMessage.message) || (x.viewOnceMessageV2 && x.viewOnceMessageV2.message) || (x.viewOnceMessageV2Extension && x.viewOnceMessageV2Extension.message) || (x.documentWithCaptionMessage && x.documentWithCaptionMessage.message) || (x.deviceSentMessage && x.deviceSentMessage.message) || (x.editedMessage && x.editedMessage.message);
    if (!n) break; x = n;
  }
  return x || {};
}
function b64(t, max) { try { if (t && t.length && t.length <= max) return Buffer.from(t).toString('base64'); } catch (_) { /* sin miniatura */ } return null; }
function resumenCita(q) {
  if (!q) return '';
  const m = desenvolver(q);
  return m.conversation || (m.extendedTextMessage && m.extendedTextMessage.text) || (m.imageMessage && (m.imageMessage.caption || '📷 Foto')) || (m.videoMessage && (m.videoMessage.caption || '🎥 Video')) || (m.audioMessage && (m.audioMessage.ptt ? '🎤 Nota de voz' : '🎵 Audio')) || (m.stickerMessage && 'Sticker') || (m.documentMessage && ('📄 ' + (m.documentMessage.fileName || 'Documento'))) || (m.locationMessage && '📍 Ubicación') || (m.contactMessage && ('👤 ' + (m.contactMessage.displayName || 'Contacto'))) || 'Mensaje';
}
function normalizar(wm) {
  const k = (wm && wm.key) || {};
  if (!k.id || !k.remoteJid || !wm.message) return null;
  if (k.remoteJid === 'status@broadcast' || /@(broadcast|newsletter)$/.test(k.remoteJid)) return null;
  const raw = wm.message;
  const vo = !!(raw.viewOnceMessage || raw.viewOnceMessageV2 || raw.viewOnceMessageV2Extension);
  const m = desenvolver(raw);
  const base = { id: k.id, chat: k.remoteJid, me: !!k.fromMe, de: k.fromMe ? 'yo' : (k.participant || k.remoteJid), nombre: wm.pushName || '', ts: num(wm.messageTimestamp) || Math.floor(Date.now() / 1000) };
  if (m.reactionMessage) return Object.assign(base, { tipo: 'reaccion', objetivo: m.reactionMessage.key && m.reactionMessage.key.id, emoji: m.reactionMessage.text || '' });
  if (m.protocolMessage) {
    const p = m.protocolMessage;
    if (p.type === 0 || p.type === 'REVOKE') return Object.assign(base, { tipo: 'borrado', objetivo: p.key && p.key.id });
    if (p.editedMessage) { const e = desenvolver(p.editedMessage); return Object.assign(base, { tipo: 'edicion', objetivo: p.key && p.key.id, texto: e.conversation || (e.extendedTextMessage && e.extendedTextMessage.text) || (e.imageMessage && e.imageMessage.caption) || '' }); }
    return null;
  }
  const ctx = (m.extendedTextMessage && m.extendedTextMessage.contextInfo) || (m.imageMessage && m.imageMessage.contextInfo) || (m.videoMessage && m.videoMessage.contextInfo) || (m.audioMessage && m.audioMessage.contextInfo) || (m.documentMessage && m.documentMessage.contextInfo) || (m.stickerMessage && m.stickerMessage.contextInfo) || null;
  const out = Object.assign(base, { tipo: 'otro', texto: '' });
  if (ctx && ctx.quotedMessage) out.cita = { id: ctx.stanzaId, de: ctx.participant || '', texto: String(resumenCita(ctx.quotedMessage)).slice(0, 160) };
  if (m.conversation != null) { out.tipo = 'texto'; out.texto = m.conversation; }
  else if (m.extendedTextMessage) { out.tipo = 'texto'; out.texto = m.extendedTextMessage.text || ''; }
  else if (m.imageMessage) { out.tipo = 'imagen'; out.texto = m.imageMessage.caption || ''; out.mime = m.imageMessage.mimetype; out.thumb = b64(m.imageMessage.jpegThumbnail, 9000); }
  else if (m.videoMessage) { out.tipo = m.videoMessage.gifPlayback ? 'gif' : 'video'; out.texto = m.videoMessage.caption || ''; out.mime = m.videoMessage.mimetype; out.dur = num(m.videoMessage.seconds); out.thumb = b64(m.videoMessage.jpegThumbnail, 9000); }
  else if (m.audioMessage) { out.tipo = m.audioMessage.ptt ? 'nota' : 'audio'; out.mime = m.audioMessage.mimetype; out.dur = num(m.audioMessage.seconds); }
  else if (m.stickerMessage) { out.tipo = 'sticker'; out.mime = m.stickerMessage.mimetype; }
  else if (m.documentMessage) { out.tipo = 'documento'; out.texto = m.documentMessage.caption || ''; out.nombreArchivo = m.documentMessage.fileName || 'Documento'; out.mime = m.documentMessage.mimetype; }
  else if (m.locationMessage || m.liveLocationMessage) { const l = m.locationMessage || m.liveLocationMessage; out.tipo = 'ubicacion'; out.texto = l.name || l.address || ''; out.lat = l.degreesLatitude; out.lng = l.degreesLongitude; }
  else if (m.contactMessage) { out.tipo = 'contacto'; out.texto = m.contactMessage.displayName || ''; }
  else if (m.contactsArrayMessage) { out.tipo = 'contacto'; out.texto = (m.contactsArrayMessage.contacts || []).map((c) => c.displayName).join(', '); }
  else if (m.pollCreationMessage || m.pollCreationMessageV2 || m.pollCreationMessageV3) { const p = m.pollCreationMessage || m.pollCreationMessageV2 || m.pollCreationMessageV3; out.tipo = 'encuesta'; out.texto = p.name + ' — ' + (p.options || []).map((o) => o.optionName).join(' · '); }
  else if (m.buttonsResponseMessage) { out.tipo = 'texto'; out.texto = m.buttonsResponseMessage.selectedDisplayText || ''; }
  else if (m.listResponseMessage) { out.tipo = 'texto'; out.texto = m.listResponseMessage.title || ''; }
  else if (m.templateButtonReplyMessage) { out.tipo = 'texto'; out.texto = m.templateButtonReplyMessage.selectedDisplayText || ''; }
  else if (m.pollUpdateMessage || m.senderKeyDistributionMessage || m.messageContextInfo && Object.keys(m).length === 1) return null;
  if (vo && ['imagen', 'video', 'nota', 'audio'].includes(out.tipo)) { out.verUnaVez = true; out.thumb = null; }
  const media = ['imagen', 'video', 'gif', 'audio', 'nota', 'sticker', 'documento'].includes(out.tipo);
  out.media = media && !out.verUnaVez;
  if (out.media) {
    const sub = m.imageMessage || m.videoMessage || m.audioMessage || m.stickerMessage || m.documentMessage;
    out.tam = num(sub.fileLength);
    out._crudo = { key: k, message: { [Object.keys(m).find((x) => m[x] === sub)]: { url: sub.url, directPath: sub.directPath, mediaKey: sub.mediaKey, mimetype: sub.mimetype, fileLength: sub.fileLength, fileSha256: sub.fileSha256, fileEncSha256: sub.fileEncSha256, seconds: sub.seconds, ptt: sub.ptt, fileName: sub.fileName } } };
  }
  return out;
}
const vistaPrevia = (m) => m.tipo === 'texto' ? m.texto : ({ imagen: '📷 ' + (m.texto || 'Foto'), video: '🎥 ' + (m.texto || 'Video'), gif: 'GIF', nota: '🎤 Nota de voz', audio: '🎵 Audio', sticker: 'Sticker', documento: '📄 ' + (m.nombreArchivo || 'Documento'), ubicacion: '📍 Ubicación', contacto: '👤 ' + m.texto, encuesta: '📊 ' + m.texto, otro: 'Mensaje' }[m.tipo] || m.texto || '');

function chatDe(jid) {
  let c = chats.get(jid);
  if (!c) { c = { id: jid, name: '', g: /@g\.us$/.test(jid), ts: 0, unread: 0, prev: '', prevTipo: '', prevMe: false }; chats.set(jid, c); }
  return c;
}
function anadir(n, vivo) {
  if (!n) return;
  const lista = msgs.get(n.chat) || []; msgs.set(n.chat, lista);
  if (n.tipo === 'reaccion') { const t = lista.find((x) => x.id === n.objetivo); if (t) { t.rx = t.rx || {}; if (n.emoji) t.rx[n.de === 'yo' ? 'yo' : jidNum(n.de)] = n.emoji; else delete t.rx[n.de === 'yo' ? 'yo' : jidNum(n.de)]; guardarStore(); } return; }
  if (n.tipo === 'borrado') { const t = lista.find((x) => x.id === n.objetivo); if (t) { t.borrado = true; t.texto = ''; t.media = false; t.thumb = null; guardarStore(); } return; }
  if (n.tipo === 'edicion') { const t = lista.find((x) => x.id === n.objetivo); if (t) { t.texto = n.texto; t.editado = true; guardarStore(); } return; }
  if (lista.some((x) => x.id === n.id)) return;
  const crudo = n._crudo; delete n._crudo;
  if (crudo) { crudos.set(n.chat + '|' + n.id, crudo); if (crudos.size > MAX_CRUDOS * 1.2) for (const k of [...crudos.keys()].slice(0, crudos.size - MAX_CRUDOS)) crudos.delete(k); }
  let i = lista.length; while (i > 0 && lista[i - 1].ts > n.ts) i--; lista.splice(i, 0, n);
  if (lista.length > MAX_MSGS) lista.splice(0, lista.length - MAX_MSGS);
  const c = chatDe(n.chat);
  if (!n.me && n.nombre && !c.g) nombres.set(n.chat, n.nombre);
  if (n.ts >= (c.prevTs || 0)) { c.prevTs = n.ts; if (n.ts > c.ts) c.ts = n.ts; c.prev = String(vistaPrevia(n)).slice(0, 140); c.prevTipo = n.tipo; c.prevMe = n.me; }
  if (vivo && !n.me) c.unread = (c.unread || 0) + 1;
  guardarStore();
}

// ---------------- WhatsApp (se engancha al socket que ya crea subbot.js) ----------------
let sock = null, estadoWA = 'iniciando', yo = { numero: NUMERO, nombre: '' };

function enganchar(s) {
  sock = s; estadoWA = 'iniciando';
  s.ev.on('connection.update', (u) => {
    if (sock !== s) return;
    if (u.connection === 'open') { estadoWA = 'conectado'; yo = { numero: jidNum(s.user && s.user.id) || NUMERO, nombre: (s.user && (s.user.name || s.user.notify)) || '' }; }
    if (u.connection === 'close') estadoWA = 'reconectando';
  });
  s.ev.on('messaging-history.set', (h) => {
    try {
      for (const c of h.chats || []) { const x = chatDe(c.id); if (c.name || c.displayName) x.name = c.name || c.displayName; const t = num(c.conversationTimestamp); if (t > x.ts) x.ts = t; if (c.unreadCount != null && c.unreadCount >= 0) x.unread = c.unreadCount; }
      for (const c of h.contacts || []) { const nm = c.name || c.notify || c.verifiedName; if (nm) { nombres.set(c.id, nm); if (c.lid) nombres.set(c.lid, nm); if (c.phoneNumber) nombres.set(c.phoneNumber, nm); } }
      for (const m of h.messages || []) anadir(normalizar(m), false);
      guardarStore(); console.log('[cuenta ' + ID + '] historial: ' + (h.chats || []).length + ' chats, ' + (h.messages || []).length + ' mensajes');
    } catch (e) { console.error('[cuenta ' + ID + '] historial:', e.message); }
  });
  s.ev.on('messages.upsert', ({ messages, type }) => { for (const m of messages || []) { try { anadir(normalizar(m), type === 'notify'); } catch (e) { console.error('[cuenta ' + ID + '] mensaje:', e.message); } } });
  s.ev.on('messages.update', (ups) => {
    for (const u of ups || []) {
      try {
        const k = u.key || {}; const t = (msgs.get(k.remoteJid) || []).find((x) => x.id === k.id); if (!t) continue;
        if (u.update && u.update.status != null) t.est = Math.max(t.est || 0, Number(u.update.status) || 0);
        if (u.update && u.update.message) { const n = normalizar({ key: k, message: u.update.message, messageTimestamp: t.ts }); if (n && n.tipo === 'texto') { t.texto = n.texto; t.editado = true; } }
        guardarStore();
      } catch (_) { /* sin actualizar */ }
    }
  });
  s.ev.on('chats.upsert', (cs) => { for (const c of cs || []) { const x = chatDe(c.id); if (c.name) x.name = c.name; const t = num(c.conversationTimestamp); if (t > x.ts) x.ts = t; if (c.unreadCount != null) x.unread = Math.max(0, c.unreadCount); } guardarStore(); });
  s.ev.on('chats.update', (cs) => { for (const c of cs || []) { if (!c.id) continue; const x = chatDe(c.id); if (c.name) x.name = c.name; if (c.unreadCount != null) x.unread = Math.max(0, c.unreadCount); const t = num(c.conversationTimestamp); if (t > x.ts) x.ts = t; } guardarStore(); });
  s.ev.on('contacts.upsert', (cs) => { for (const c of cs || []) { const nm = c.name || c.notify || c.verifiedName; if (nm) { nombres.set(c.id, nm); if (c.lid) nombres.set(c.lid, nm); } } guardarStore(); });
  s.ev.on('contacts.update', (cs) => { for (const c of cs || []) { const nm = c.name || c.notify || c.verifiedName; if (nm && c.id) nombres.set(c.id, nm); } });
  s.ev.on('groups.update', (gs) => { for (const g of gs || []) if (g.id && g.subject) chatDe(g.id).name = g.subject; });
}

// ---------------- nombres y fotos ----------------
const nombreDe = (jid) => { const c = chats.get(jid); return (c && c.name) || nombres.get(jid) || ((/@g\.us$/.test(jid)) ? 'Grupo' : (/@lid$/.test(jid) ? 'Contacto' : '+' + jidNum(jid))); };
const subjetos = new Set();
async function nombrarGrupos() {
  if (!sock || estadoWA !== 'conectado') return;
  for (const c of chats.values()) {
    if (!c.g || c.name || subjetos.has(c.id)) continue; subjetos.add(c.id);
    try { const md = await sock.groupMetadata(c.id); if (md && md.subject) c.name = md.subject; } catch (_) { /* sin acceso */ }
    await new Promise((r) => setTimeout(r, 1200)); break;
  }
}
async function cargarFoto() {
  if (!sock || estadoWA !== 'conectado') return;
  const c = [...chats.values()].sort((a, b) => b.ts - a.ts).slice(0, 40).find((x) => !fotos.has(x.id)); if (!c) return;
  try { fotos.set(c.id, (await sock.profilePictureUrl(c.id, 'preview')) || ''); } catch (_) { fotos.set(c.id, ''); }
}
setInterval(() => { nombrarGrupos().catch(() => {}); cargarFoto().catch(() => {}); }, 2500).unref();

// ---------------- API local ----------------
const leerJson = (req, max) => new Promise((ok, no) => { const p = []; let n = 0; req.on('data', (c) => { n += c.length; if (n > max) { req.destroy(); no(new Error('Archivo demasiado grande')); return; } p.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(p).toString('utf8') || '{}')); } catch (e) { no(new Error('JSON inválido')); } }); req.on('error', no); });
const responder = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const jidValido = (j) => /^[\w.\-]+(:\d+)?@(s\.whatsapp\.net|g\.us|lid)$/.test(String(j || ''));

function ffmpeg(entrada, args, ext) {
  return new Promise((ok, no) => {
    const base = path.join(os.tmpdir(), 'cta-' + crypto.randomBytes(6).toString('hex')), fin = base + '.in', fout = base + '.' + ext;
    fs.writeFileSync(fin, entrada);
    const p = spawn('ffmpeg', ['-v', 'error', '-y', '-i', fin, ...args, fout], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = ''; p.stderr.on('data', (d) => { err += d; });
    const t = setTimeout(() => p.kill('SIGKILL'), 120000);
    p.on('close', (c) => { clearTimeout(t); try { if (c !== 0) throw new Error('ffmpeg: ' + err.slice(0, 200)); const r = fs.readFileSync(fout); ok(r); } catch (e) { no(e); } finally { for (const f of [fin, fout]) try { fs.unlinkSync(f); } catch (_) { /* limpio */ } } });
    p.on('error', (e) => { clearTimeout(t); no(e); });
  });
}
function limpiarCache() {
  try { const l = fs.readdirSync(MEDIA).map((n) => { const s = fs.statSync(path.join(MEDIA, n)); return { n, t: s.mtimeMs, z: s.size }; }).sort((a, b) => a.t - b.t); let total = l.reduce((a, x) => a + x.z, 0); for (const x of l) { if (total <= MAX_CACHE) break; try { fs.unlinkSync(path.join(MEDIA, x.n)); total -= x.z; } catch (_) { /* ya no */ } } } catch (_) { /* sin cache */ }
}

async function atender(req, res) {
  const u = new URL(req.url, 'http://x'), ruta = u.pathname, q = u.searchParams;
  const k = Buffer.from(String(req.headers['x-cuenta-key'] || '')), c = Buffer.from(String(CFG.clave || ''));
  if (!c.length || k.length !== c.length || !crypto.timingSafeEqual(k, c)) return responder(res, 401, { error: 'No autorizado' });
  try {
    if (ruta === '/estado') return responder(res, 200, { estado: estadoWA, numero: yo.numero, nombre: yo.nombre, chats: chats.size });
    if (ruta === '/chats') {
      const ql = String(q.get('q') || '').toLowerCase().trim();
      let l = [...chats.values()].filter((x) => x.ts || (msgs.get(x.id) || []).length).map((x) => ({ id: x.id, name: nombreDe(x.id), g: x.g, ts: x.ts, unread: x.unread || 0, prev: x.prev, prevTipo: x.prevTipo, prevMe: x.prevMe, foto: fotos.get(x.id) || '' }));
      if (ql) l = l.filter((x) => x.name.toLowerCase().includes(ql) || x.id.includes(ql) || String(x.prev).toLowerCase().includes(ql));
      l.sort((a, b) => b.ts - a.ts); return responder(res, 200, { chats: l.slice(0, 300), total: l.length });
    }
    if (ruta === '/msgs') {
      const chat = q.get('chat'); if (!jidValido(chat)) return responder(res, 400, { error: 'Chat inválido' });
      const antes = Number(q.get('antes')) || Infinity, n = Math.min(Number(q.get('n')) || 60, 200);
      const todos = msgs.get(chat) || []; const pre = todos.filter((m) => m.ts < antes); const l = pre.slice(-n);
      const nombresG = {}; for (const m of l) if (!m.me && m.de && !nombresG[m.de]) nombresG[m.de] = nombres.get(m.de) || m.nombre || '+' + jidNum(m.de);
      return responder(res, 200, { mensajes: l, hayMas: pre.length > l.length, nombres: nombresG, chat: { id: chat, name: nombreDe(chat), g: /@g\.us$/.test(chat), foto: fotos.get(chat) || '' } });
    }
    if (ruta === '/media') {
      const chat = q.get('chat'), mid = String(q.get('mid') || '');
      if (!jidValido(chat) || !/^[\w.\-]+$/.test(mid)) return responder(res, 400, { error: 'Datos inválidos' });
      const cr = crudos.get(chat + '|' + mid), m = (msgs.get(chat) || []).find((x) => x.id === mid);
      if (!cr || !m || !m.media) return responder(res, 404, { error: 'Ese archivo ya no está disponible' });
      if (m.tam > MAX_ARCHIVO) return responder(res, 413, { error: 'Archivo demasiado grande' });
      const f = path.join(MEDIA, crypto.createHash('sha1').update(chat + '|' + mid).digest('hex'));
      if (!fs.existsSync(f)) {
        if (!sock || estadoWA !== 'conectado') return responder(res, 503, { error: 'La cuenta no está conectada ahora mismo' });
        const buf = await downloadMediaMessage(cr, 'buffer', {}, { logger: silencio, reuploadRequest: sock.updateMediaMessage });
        fs.writeFileSync(f, buf); limpiarCache();
      }
      const st = fs.statSync(f);
      res.writeHead(200, { 'Content-Type': m.mime || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'private, max-age=3600', 'Content-Disposition': (m.tipo === 'documento' ? 'attachment; filename="' + encodeURIComponent(m.nombreArchivo || 'archivo') + '"' : 'inline') });
      return fs.createReadStream(f).pipe(res);
    }
    if (req.method !== 'POST') return responder(res, 404, { error: 'No encontrado' });
    if (ruta === '/enviar' || ruta === '/enviar-media') {
      const b = await leerJson(req, ruta === '/enviar' ? 50000 : 55 * 1024 * 1024);
      if (!sock || estadoWA !== 'conectado') return responder(res, 503, { error: 'La cuenta no está conectada ahora mismo' });
      if (!jidValido(b.chat)) return responder(res, 400, { error: 'Chat inválido' });
      let cont;
      if (ruta === '/enviar') { const t = String(b.texto || '').slice(0, 20000); if (!t.trim()) return responder(res, 400, { error: 'Mensaje vacío' }); cont = { text: t }; }
      else {
        const buf = Buffer.from(String(b.datos || ''), 'base64'); if (!buf.length) return responder(res, 400, { error: 'Archivo vacío' }); if (buf.length > MAX_ARCHIVO) return responder(res, 413, { error: 'Archivo demasiado grande (máx. 40 MB)' });
        const mime = String(b.mime || '').slice(0, 100), pie = String(b.pie || '').slice(0, 1000);
        if (b.tipo === 'audio') cont = b.ptt ? { audio: await ffmpeg(buf, ['-vn', '-c:a', 'libopus', '-b:a', '32k', '-ar', '48000', '-ac', '1', '-f', 'ogg'], 'ogg'), mimetype: 'audio/ogg; codecs=opus', ptt: true } : { audio: buf, mimetype: mime || 'audio/mpeg' };
        else if (b.tipo === 'image') cont = { image: buf, caption: pie || undefined };
        else if (b.tipo === 'video') cont = { video: /mp4/.test(mime) ? buf : await ffmpeg(buf, ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart'], 'mp4'), mimetype: 'video/mp4', caption: pie || undefined };
        else cont = { document: buf, mimetype: mime || 'application/octet-stream', fileName: String(b.nombre || 'archivo').replace(/[\\/:*?"<>|]/g, '_').slice(0, 120), caption: pie || undefined };
      }
      const opts = {}; if (b.cita) { const o = (msgs.get(b.chat) || []).find((x) => x.id === b.cita); if (o) opts.quoted = { key: { remoteJid: b.chat, id: o.id, fromMe: o.me, participant: o.me ? undefined : o.de }, message: { conversation: o.texto || '' } }; }
      const enviado = await sock.sendMessage(b.chat, cont, opts);
      if (enviado) { const n = normalizar(enviado); if (n) { n.me = true; n.de = 'yo'; n.est = 1; anadir(n, false); } }
      return responder(res, 200, { ok: true, id: enviado && enviado.key && enviado.key.id });
    }
    if (ruta === '/leido') {
      const b = await leerJson(req, 5000); if (!jidValido(b.chat)) return responder(res, 400, { error: 'Chat inválido' });
      const claves = (msgs.get(b.chat) || []).filter((m) => !m.me).slice(-20).map((m) => ({ remoteJid: b.chat, id: m.id, fromMe: false, participant: /@g\.us$/.test(b.chat) ? m.de : undefined }));
      if (claves.length && sock && estadoWA === 'conectado') await sock.readMessages(claves);
      chatDe(b.chat).unread = 0; guardarStore(); return responder(res, 200, { ok: true });
    }
    if (ruta === '/cerrar') { responder(res, 200, { ok: true }); setTimeout(async () => { try { await sock.logout(); } catch (_) { /* ya cerrada */ } }, 300); return; }
    return responder(res, 404, { error: 'No encontrado' });
  } catch (e) { console.error('[cuenta ' + ID + '] API ' + ruta + ':', e && e.message || e); return responder(res, 500, { error: (e && e.message) || 'Error' }); }
}

cargarStore();
http.createServer((req, res) => { atender(req, res); }).listen(Number(CFG.puerto), '127.0.0.1', () => console.log('[cuenta-web ' + ID + '] API local en 127.0.0.1:' + CFG.puerto));
process.on('SIGTERM', () => { sucio = true; try { volcar(); } catch (_) { /* nada */ } process.exit(0); });
return { enganchar };
}
module.exports = { arrancar };
