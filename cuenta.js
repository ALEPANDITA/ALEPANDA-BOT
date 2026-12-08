// PARCHE-CUENTAS: proceso que conecta UNA cuenta de WhatsApp (tipo "WhatsApp Web") y expone una API local
// que lib/cuentas.js usa de puente hacia la página. Cada cuenta corre en su propio proceso de PM2, igual
// que los subbots (ver subbot.js), con su propia sesion y carpeta: cuentas/<id>/.
'use strict';
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const _baileysMod = require('@whiskeysockets/baileys');
const _baileys = _baileysMod.makeWASocket ? _baileysMod : (_baileysMod.default || _baileysMod);
const { makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestWaWebVersion, Browsers, downloadMediaMessage, getContentType } = _baileys;
if (typeof makeWASocket !== 'function') { console.error('ERROR CRITICO: makeWASocket no se pudo importar de @whiskeysockets/baileys en cuenta.js.'); process.exit(1); }
const pino = require('pino');

const ID = process.argv[2];
const NUMERO = process.argv[3];
if (!ID) { console.error('Falta el ID de la cuenta. Uso: node cuenta.js <id> [numero]'); process.exit(1); }

const DIR = path.join(__dirname, 'cuentas', ID);
const CARPETA_AUTH = path.join(DIR, 'auth_info');
const CARPETA_CHATS = path.join(DIR, 'chats');
const CARPETA_MEDIA = path.join(DIR, 'media');
const RUTA_STATUS = path.join(DIR, 'status.json');
const RUTA_CHATS = path.join(DIR, 'chats.json');
for (const d of [CARPETA_AUTH, CARPETA_CHATS, CARPETA_MEDIA]) fs.mkdirSync(d, { recursive: true });

let CFG = {};
try { CFG = JSON.parse(fs.readFileSync(path.join(DIR, 'config.json'), 'utf8')); } catch (e) { console.error(`[cuenta ${ID}] no pude leer config.json:`, e.message); process.exit(1); }
const PUERTO = CFG.puerto, CLAVE = CFG.clave, CODIGO_PROPIO = /^[A-Z0-9]{8}$/.test(String(CFG.codigo || '').toUpperCase()) ? CFG.codigo.toUpperCase() : 'AP4ND4M3';

const MAX_POR_CHAT = 400, MAX_CHATS = 500, MINUTOS_PARA_VINCULAR = 5;
const MAX_MEDIA_MB = 45, MAX_TOTAL_MEDIA_MB = 3000, MAX_THUMB = 12000;

function escribirStatus(data) { try { fs.writeFileSync(RUTA_STATUS, JSON.stringify({ ...data, actualizado: Date.now() })); } catch (_) { /* no es critico */ } }
function leerJson(f, def) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return def; } }
function escribirJson(f, d) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d)); }
const rutaMsjs = (jid) => path.join(CARPETA_CHATS, jid.replace(/[^a-zA-Z0-9.@-]/g, '_') + '.jsonl');
const num = (j) => String(j || '').split('@')[0].split(':')[0];

// ---- nombres de contactos/grupos (lo que Baileys va mandando con el tiempo) ----
const nombres = new Map(); // jid -> nombre
const fotosCache = new Map(); // jid -> {url, t}

function limpiarMediaSiHaceFalta() {
  let archivos; try { archivos = fs.readdirSync(CARPETA_MEDIA).map((f) => { const p = path.join(CARPETA_MEDIA, f); return { p, t: fs.statSync(p) }; }); } catch (_) { return; }
  let total = archivos.reduce((a, x) => a + x.t.size, 0); if (total <= MAX_TOTAL_MEDIA_MB * 1048576) return;
  archivos.sort((a, b) => a.t.mtimeMs - b.t.mtimeMs);
  for (const a of archivos) { if (total <= MAX_TOTAL_MEDIA_MB * 1048576) break; try { fs.unlinkSync(a.p); total -= a.t.size; } catch (_) { /* ya no estaba */ } }
}

// ---- texto/tipo/adjunto de un mensaje de Baileys ----
function textoDe(m) {
  const c = m.message || {};
  return c.conversation || c.extendedTextMessage?.text || c.imageMessage?.caption || c.videoMessage?.caption || c.documentMessage?.caption || '';
}
function citaDe(m) {
  const ctx = m.message?.extendedTextMessage?.contextInfo || m.message?.imageMessage?.contextInfo || m.message?.videoMessage?.contextInfo;
  if (!ctx?.stanzaId || !ctx.quotedMessage) return null;
  const q = ctx.quotedMessage;
  return { id: ctx.stanzaId, de: num(ctx.participant || ''), texto: (q.conversation || q.extendedTextMessage?.text || '(adjunto)').slice(0, 120) };
}
function infoMedia(m) {
  const c = m.message || {}; const real = c.ephemeralMessage?.message || c.viewOnceMessage?.message || c.viewOnceMessageV2?.message || c;
  const verUnaVez = !!(c.viewOnceMessage || c.viewOnceMessageV2 || real.imageMessage?.viewOnce || real.videoMessage?.viewOnce);
  if (real.imageMessage) return { tipo: 'imagen', obj: real.imageMessage, verUnaVez };
  if (real.videoMessage) return { tipo: real.videoMessage.gifPlayback ? 'gif' : 'video', obj: real.videoMessage, verUnaVez };
  if (real.stickerMessage) return { tipo: 'sticker', obj: real.stickerMessage, verUnaVez: false };
  if (real.audioMessage) return { tipo: real.audioMessage.ptt ? 'nota' : 'audio', obj: real.audioMessage, verUnaVez: false };
  if (real.documentMessage) return { tipo: 'documento', obj: real.documentMessage, verUnaVez: false };
  if (real.locationMessage) return { tipo: 'ubicacion', obj: real.locationMessage, verUnaVez: false };
  if (real.contactMessage) return { tipo: 'contacto', obj: real.contactMessage, verUnaVez: false };
  if (real.pollCreationMessage || real.pollCreationMessageV3) return { tipo: 'encuesta', obj: real.pollCreationMessage || real.pollCreationMessageV3, verUnaVez: false };
  return { tipo: 'texto', obj: null, verUnaVez: false };
}

// ---- construir y guardar un registro de mensaje a partir de un evento de Baileys ----
async function guardarMensaje(sock, m, { actualizarChat = true, bufListo = null } = {}) {
  const jid = m.key.remoteJid; if (!jid || jid === 'status@broadcast' || !m.message) return null;
  const { tipo, obj, verUnaVez } = infoMedia(m);
  let media = null, nombreArchivo = null, thumb = null, dur = null, lat = null, lng = null;
  if (tipo === 'ubicacion') { lat = obj.degreesLatitude; lng = obj.degreesLongitude; }
  else if (tipo === 'contacto') { /* se muestra solo el texto */ }
  else if (obj && !verUnaVez) {
    nombreArchivo = obj.fileName || null;
    if (obj.jpegThumbnail) thumb = Buffer.from(obj.jpegThumbnail).slice(0, MAX_THUMB).toString('base64');
    if (obj.seconds) dur = obj.seconds;
    try {
      // Si ya tenemos el archivo (lo acabamos de mandar nosotros), lo guardamos directo: no hace falta
      // volver a bajarlo de WhatsApp.
      const buf = bufListo || await (async () => {
        const tam = Number(obj.fileLength?.low ?? obj.fileLength ?? 0);
        if (tam && tam > MAX_MEDIA_MB * 1048576) return null;
        return downloadMediaMessage(m, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage });
      })();
      if (buf) {
        const ext = { imagen: 'jpg', video: 'mp4', gif: 'mp4', sticker: 'webp', audio: 'ogg', nota: 'ogg', documento: (nombreArchivo || '').split('.').pop() || 'bin' }[tipo] || 'bin';
        media = `${m.key.id}.${ext}`;
        fs.writeFileSync(path.join(CARPETA_MEDIA, media), buf);
        limpiarMediaSiHaceFalta();
      }
    } catch (e) { console.error(`[cuenta ${ID}] no pude guardar el adjunto:`, e.message); }
  }
  const item = {
    id: m.key.id, de: num(m.key.participant || m.key.remoteJid), me: !!m.key.fromMe,
    ts: Number(m.messageTimestamp?.low ?? m.messageTimestamp ?? Math.floor(Date.now() / 1000)),
    texto: textoDe(m), tipo, media, nombreArchivo, thumb, dur, lat, lng, verUnaVez,
    cita: citaDe(m), nombre: m.pushName || '', est: m.key.fromMe ? 1 : 0, rx: {}, editado: false, borrado: false
  };
  const hist = leerJson(rutaMsjs(jid), []); hist.push(item); if (hist.length > MAX_POR_CHAT) hist.splice(0, hist.length - MAX_POR_CHAT);
  escribirJson(rutaMsjs(jid), hist);
  if (actualizarChat) {
    const chats = leerJson(RUTA_CHATS, {});
    const prev = tipo === 'texto' ? item.texto : ({ imagen: '📷 Foto', video: '🎥 Video', gif: '🎞️ GIF', sticker: 'Sticker', audio: '🎵 Audio', nota: '🎤 Nota de voz', documento: '📄 Documento', ubicacion: '📍 Ubicación', contacto: '👤 Contacto', encuesta: '📊 Encuesta' }[tipo] || tipo);
    chats[jid] = { id: jid, name: nombres.get(jid) || chats[jid]?.name || (jid.endsWith('@g.us') ? 'Grupo' : num(jid)), foto: chats[jid]?.foto || null, g: jid.endsWith('@g.us'), ts: item.ts, prev: (prev || '').slice(0, 90), prevMe: item.me, unread: item.me ? 0 : ((chats[jid]?.unread || 0) + 1) };
    const lista = Object.values(chats).sort((a, b) => b.ts - a.ts);
    if (lista.length > MAX_CHATS) for (const v of lista.slice(MAX_CHATS)) { delete chats[v.id]; try { fs.unlinkSync(rutaMsjs(v.id)); } catch (_) { /* ya no estaba */ } }
    escribirJson(RUTA_CHATS, chats);
  }
  return item;
}

function actualizarCampoMensaje(jid, id, cambios) {
  const f = rutaMsjs(jid), hist = leerJson(f, []); const i = hist.findIndex((x) => x.id === id); if (i < 0) return;
  Object.assign(hist[i], cambios); escribirJson(f, hist);
}

// ============== conexion ==============
let sockActual = null, vinculado = false, timerVinculacion = null, intentosReconexion = 0;
function programarReinicio(ms) { setTimeout(() => { iniciar().catch((e) => { console.error(`[cuenta ${ID}] error al reiniciar:`, e.message); programarReinicio(10000); }); }, ms); }

async function iniciar() {
  const { state, saveCreds } = await useMultiFileAuthState(CARPETA_AUTH);
  const necesitaVincular = !state.creds.registered;
  let version = null; try { version = (await fetchLatestWaWebVersion()).version; } catch (_) { /* usa la de la libreria */ }
  if (sockActual) { try { sockActual.ev.removeAllListeners(); } catch (_) { /* ya cerrado */ } try { sockActual.end(undefined); } catch (_) { /* ya cerrado */ } }

  const sock = makeWASocket({ auth: state, ...(version ? { version } : {}), printQRInTerminal: false, logger: pino({ level: 'silent' }), browser: Browsers.ubuntu('Chrome'), defaultQueryTimeoutMs: 60000, connectTimeoutMs: 60000, keepAliveIntervalMs: 10000, syncFullHistory: false });
  sockActual = sock;
  sock.ev.on('creds.update', saveCreds);

  let pidiendo = false, codigoListo = false;
  async function pedirCodigo() {
    if (pidiendo || codigoListo || vinculado || !NUMERO) return; pidiendo = true;
    let codigo = null, err = null;
    for (let i = 1; i <= 6 && !codigo; i++) {
      try { if (i > 1) await new Promise((r) => setTimeout(r, 2500 * i)); if (sockActual !== sock) { pidiendo = false; return; }
        codigo = i <= 3 ? await sock.requestPairingCode(NUMERO.trim(), CODIGO_PROPIO) : await sock.requestPairingCode(NUMERO.trim());
      } catch (e) { err = e; console.error(`[cuenta ${ID}] intento ${i} de pedir codigo fallo:`, e?.message || e); }
    }
    pidiendo = false;
    if (!codigo) { escribirStatus({ estado: 'error', error: err?.message || 'No se pudo obtener el código después de varios intentos.' }); return; }
    codigoListo = true;
    escribirStatus({ estado: 'esperando_codigo', codigo, numero: NUMERO, expira: Date.now() + MINUTOS_PARA_VINCULAR * 60000 });
    console.log(`[cuenta ${ID}] Código de vinculación: ${codigo}`);
    if (!timerVinculacion) timerVinculacion = setTimeout(() => { if (!vinculado) { escribirStatus({ estado: 'error', error: `No se vinculó dentro de ${MINUTOS_PARA_VINCULAR} minutos. Toca "Reintentar".` }); } }, MINUTOS_PARA_VINCULAR * 60000);
  }
  let arranco = false; const arrancar = () => { if (necesitaVincular && NUMERO && !arranco) { arranco = true; pedirCodigo(); } };
  if (necesitaVincular) setTimeout(() => { if (sockActual === sock) arrancar(); }, 8000);

  sock.ev.on('connection.update', (u) => {
    if (u.qr) arrancar();
    if (u.connection === 'open') {
      vinculado = true; intentosReconexion = 0; if (timerVinculacion) { clearTimeout(timerVinculacion); timerVinculacion = null; }
      escribirStatus({ estado: 'conectado', numero: sock.user?.id?.split(':')[0]?.split('@')[0] || NUMERO, nombre: sock.user?.name || '' });
      console.log(`[cuenta ${ID}] Conectada.`);
    }
    if (u.connection === 'close') {
      const cod = u.lastDisconnect?.error?.output?.statusCode;
      if (cod === DisconnectReason.loggedOut) { escribirStatus({ estado: 'cerrada', error: 'La sesión se cerró desde el teléfono.' }); return; }
      let previo = {}; try { previo = JSON.parse(fs.readFileSync(RUTA_STATUS, 'utf8')); } catch (_) { /* sin status previo */ }
      escribirStatus({ ...previo, estado: vinculado || !necesitaVincular ? 'reconectando' : 'esperando_codigo' });
      intentosReconexion++;
      programarReinicio(cod === DisconnectReason.restartRequired ? 500 : Math.min(30000, 1500 * 2 ** Math.min(intentosReconexion, 5)));
    }
  });

  sock.ev.on('contacts.upsert', (cs) => { for (const c of cs || []) if (c.name || c.notify) nombres.set(c.id, c.name || c.notify); });
  sock.ev.on('contacts.update', (cs) => { for (const c of cs || []) if (c.name || c.notify) nombres.set(c.id, c.name || c.notify); });
  sock.ev.on('groups.update', (gs) => { for (const g of gs || []) if (g.subject) nombres.set(g.id, g.subject); });
  sock.ev.on('messaging-history.set', ({ chats, contacts }) => {
    for (const c of contacts || []) if (c.name || c.notify) nombres.set(c.id, c.name || c.notify);
    const actuales = leerJson(RUTA_CHATS, {});
    for (const c of chats || []) { if (!actuales[c.id]) actuales[c.id] = { id: c.id, name: nombres.get(c.id) || (c.id.endsWith('@g.us') ? 'Grupo' : num(c.id)), foto: null, g: c.id.endsWith('@g.us'), ts: Number(c.conversationTimestamp?.low ?? c.conversationTimestamp ?? 0), prev: '', prevMe: false, unread: c.unreadCount || 0 }; }
    escribirJson(RUTA_CHATS, actuales);
  });
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    for (const m of messages || []) { try { await guardarMensaje(sock, m); } catch (e) { console.error(`[cuenta ${ID}] error guardando mensaje:`, e.message); } }
  });
  sock.ev.on('messages.update', (ups) => {
    for (const u2 of ups || []) {
      if (u2.update?.status != null) actualizarCampoMensaje(u2.key.remoteJid, u2.key.id, { est: u2.update.status });
      if (u2.update?.message === null) actualizarCampoMensaje(u2.key.remoteJid, u2.key.id, { borrado: true });
      if (u2.update?.message?.editedMessage) actualizarCampoMensaje(u2.key.remoteJid, u2.key.id, { editado: true, texto: textoDe({ message: u2.update.message.editedMessage.message.protocolMessage?.editedMessage || u2.update.message }) });
    }
  });
  sock.ev.on('messages.reaction', (rs) => {
    for (const r of rs || []) { const f = rutaMsjs(r.key.remoteJid), hist = leerJson(f, []); const i = hist.findIndex((x) => x.id === r.key.id); if (i < 0) continue; const quien = num(r.reaction?.key?.participant || r.key.participant || r.key.remoteJid); if (r.reaction?.text) hist[i].rx[quien] = r.reaction.text; else delete hist[i].rx[quien]; escribirJson(f, hist); }
  });
}

// ============== servidor local (lo usa lib/cuentas.js, nunca se expone directo a internet) ==============
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const leerBody = (req, max) => new Promise((ok) => { const p = []; let n = 0; req.on('data', (c) => { n += c.length; if (n > max) { req.destroy(); ok({}); } p.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(p).toString('utf8') || '{}')); } catch (_) { ok({}); } }); req.on('error', () => ok({})); });
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', ogg: 'audio/ogg', mp3: 'audio/mpeg', pdf: 'application/pdf' };

async function fotoDe(jid) {
  const c = fotosCache.get(jid); if (c && Date.now() - c.t < 3600e3) return c.url;
  let url = null; try { url = await sockActual.profilePictureUrl(jid, 'preview'); } catch (_) { /* sin foto */ }
  fotosCache.set(jid, { url, t: Date.now() }); return url;
}

// PARCHE-FOTOS: fotos de perfil en segundo plano (nunca bloquean la respuesta)
const colaFotos = new Set(); let sacandoFoto = false;
const fotoYa = (jid) => { const c = fotosCache.get(jid); return (c && c.url) || null; };
function pedirFoto(jid) { const c = fotosCache.get(jid); if ((c && Date.now() - c.t < 3600e3) || colaFotos.has(jid) || colaFotos.size > 300) return; colaFotos.add(jid); if (!sacandoFoto) vaciarFotos(); }
async function vaciarFotos() {
  sacandoFoto = true;
  while (colaFotos.size) {
    const jid = colaFotos.values().next().value; colaFotos.delete(jid);
    try { await Promise.race([fotoDe(jid), new Promise((_, no) => setTimeout(() => no(new Error('tiempo')), 8000))]); } catch (_) { fotosCache.set(jid, { url: null, t: Date.now() - 3000e3 }); }
    await new Promise((r) => setTimeout(r, 400));
  }
  sacandoFoto = false;
}

async function manejar(req, res) {
  if (req.headers['x-cuenta-key'] !== CLAVE) { json(res, 403, { error: 'No autorizado' }); return; }
  const u = new URL(req.url, 'http://x'), ruta = u.pathname;
  try {
    if (ruta === '/estado') return json(res, 200, { estado: vinculado ? 'conectado' : 'esperando', numero: sockActual?.user?.id?.split(':')[0]?.split('@')[0] || NUMERO });
    if (ruta === '/cerrar' && req.method === 'POST') { try { await sockActual.logout(); } catch (_) { /* ya estaba cerrada */ } return json(res, 200, { ok: true }); }
    if (!vinculado) return json(res, 503, { error: 'Esta cuenta todavía no está conectada.' });

    if (ruta === '/chats' && req.method === 'GET') {
      const qv = (u.searchParams.get('q') || '').toLowerCase().trim();
      let lista = Object.values(leerJson(RUTA_CHATS, {}));
      if (qv) lista = lista.filter((c) => (c.name || '').toLowerCase().includes(qv) || (c.prev || '').toLowerCase().includes(qv));
      lista.sort((a, b) => b.ts - a.ts); lista = lista.slice(0, 200);
      for (const c of lista) if (!c.foto) { c.foto = fotoYa(c.id); if (!c.foto) pedirFoto(c.id); }
      return json(res, 200, { chats: lista });
    }
    if (ruta === '/msgs' && req.method === 'GET') {
      const chat = u.searchParams.get('chat') || '', n = Math.min(+u.searchParams.get('n') || 80, 200), antes = +u.searchParams.get('antes') || Infinity;
      if (!chat) return json(res, 400, { error: 'Falta el chat.' });
      let hist = leerJson(rutaMsjs(chat), []).filter((m) => m.ts < antes);
      const hayMas = hist.length > n; hist = hist.slice(-n);
      const chatsReg = leerJson(RUTA_CHATS, {}); const ci = chatsReg[chat] || { id: chat, name: nombres.get(chat) || num(chat), g: chat.endsWith('@g.us') };
      const nombresChat = {}; if (ci.g) for (const m of hist) if (m.de && !m.me) nombresChat[m.de] = nombres.get(m.de + '@s.whatsapp.net') || m.nombre || m.de;
      return json(res, 200, { mensajes: hist.map((m) => ({ ...m, chat })), hayMas, chat: { id: chat, name: ci.name, foto: (pedirFoto(chat), fotoYa(chat)), g: ci.g }, nombres: nombresChat });
    }
    if (ruta === '/media' && req.method === 'GET') {
      const chat = u.searchParams.get('chat') || '', mid = u.searchParams.get('mid') || '';
      const m = leerJson(rutaMsjs(chat), []).find((x) => x.id === mid);
      if (!m || !m.media || !/^[A-Za-z0-9_.-]+$/.test(m.media)) return json(res, 404, { error: 'No encontrado.' });
      const f = path.join(CARPETA_MEDIA, m.media); if (!fs.existsSync(f)) return json(res, 404, { error: 'Ya no está disponible.' });
      const ext = m.media.split('.').pop();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'private, max-age=86400' });
      return fs.createReadStream(f).pipe(res);
    }
    if (ruta === '/leido' && req.method === 'POST') {
      const b = await leerBody(req, 2000), chat = b.chat || ''; if (!chat) return json(res, 400, { error: 'Falta el chat.' });
      const hist = leerJson(rutaMsjs(chat), []); const sinLeer = hist.filter((m) => !m.me).slice(-20);
      if (sinLeer.length) { try { await sockActual.readMessages(sinLeer.map((m) => ({ remoteJid: chat, id: m.id, participant: chat.endsWith('@g.us') ? m.de + '@s.whatsapp.net' : undefined }))); } catch (e) { return json(res, 400, { error: 'No se pudo marcar como leído: ' + e.message }); } }
      const chats = leerJson(RUTA_CHATS, {}); if (chats[chat]) { chats[chat].unread = 0; escribirJson(RUTA_CHATS, chats); }
      return json(res, 200, { ok: true });
    }
    if (ruta === '/enviar' && req.method === 'POST') {
      const b = await leerBody(req, 70000), chat = b.chat || '', texto = String(b.texto || '').slice(0, 4000).trim();
      if (!chat || !texto) return json(res, 400, { error: 'Falta el chat o el texto.' });
      const opts = b.cita ? { quoted: { key: { remoteJid: chat, id: b.cita, fromMe: false }, message: { conversation: '' } } } : undefined;
      const r = await sockActual.sendMessage(chat, { text: texto }, opts);
      const item = await guardarMensaje(sockActual, { key: { ...r.key, fromMe: true }, message: { conversation: texto }, messageTimestamp: Math.floor(Date.now() / 1000) });
      return json(res, 200, { ok: true, mensaje: item });
    }
    if (ruta === '/enviar-media' && req.method === 'POST') {
      const b = await leerBody(req, 58 * 1048576), chat = b.chat || ''; if (!chat || !b.datos) return json(res, 400, { error: 'Falta el chat o el archivo.' });
      const buf = Buffer.from(b.datos, 'base64'); if (buf.length > 45 * 1048576) return json(res, 400, { error: 'Máximo 45 MB.' });
      const pie = String(b.pie || '').slice(0, 1000);
      const contenido = b.tipo === 'image' ? { image: buf, caption: pie } : b.tipo === 'video' ? { video: buf, caption: pie } : b.tipo === 'audio' ? { audio: buf, mimetype: b.mime || 'audio/ogg; codecs=opus', ptt: !!b.ptt } : { document: buf, mimetype: b.mime || 'application/octet-stream', fileName: b.nombre || 'archivo', caption: pie };
      const r = await sockActual.sendMessage(chat, contenido);
      const item = await guardarMensaje(sockActual, { key: { ...r.key, fromMe: true }, message: r.message || { conversation: pie }, messageTimestamp: Math.floor(Date.now() / 1000) }, { bufListo: buf });
      return json(res, 200, { ok: true, mensaje: item });
    }
    return json(res, 404, { error: 'No encontrado' });
  } catch (e) { console.error(`[cuenta ${ID}] error en /` + ruta + ':', e.message); if (!res.headersSent) json(res, 500, { error: 'Error interno: ' + e.message }); }
}

http.createServer(manejar).listen(PUERTO, '127.0.0.1', () => console.log(`[cuenta ${ID}] API local en 127.0.0.1:${PUERTO}`));
iniciar().catch((e) => { console.error(`[cuenta ${ID}] error al iniciar:`, e.message); escribirStatus({ estado: 'error', error: e.message }); programarReinicio(5000); });
