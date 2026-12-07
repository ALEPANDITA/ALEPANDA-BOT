// PARCHE-ACTIVIDAD + PARCHE-IMAGENES: registro de lo que pasa A TRAVES DEL BOT en cada subbot.
// Guarda: texto de comandos, respuestas del bot, y miniaturas de las IMAGENES/STICKERS que pasan por el bot
// (las que el bot manda y las que un usuario le da a un comando). No guarda chats personales, videos, audios ni mensajes de "ver una vez".
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const MAX_BYTES = 1500000, CONSERVAR = 1200, TXT = 400, VENTANA = 1500;
const MEDIA_MAX = 150, MEDIA_DIAS = 7, ORIGINAL_MAX = 8 * 1024 * 1024, STICKER_MAX = 200 * 1024;
const carpeta = (id) => path.join(__dirname, '..', 'subbots', String(id));
const rutaAct = (id) => path.join(carpeta(id), 'actividad.jsonl');
const rutaMarcas = (id) => path.join(carpeta(id), 'marcas.json');
const carpetaMedia = (id) => path.join(carpeta(id), 'media');
const num = (j) => String(j || '').split('@')[0].split(':')[0];
const cuenta = {};
let ultimoT = 0; const ahora = () => { ultimoT = Math.max(Date.now(), ultimoT + 1); return ultimoT; }; // cada mensaje con marca de tiempo unica

function anotar(id, obj) {
  try {
    const f = rutaAct(id);
    fs.appendFileSync(f, JSON.stringify(obj) + '\n');
    cuenta[id] = (cuenta[id] || 0) + 1;
    if (cuenta[id] % 100 === 0 && fs.statSync(f).size > MAX_BYTES) {
      const l = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean);
      fs.writeFileSync(f, l.slice(-CONSERVAR).join('\n') + '\n');
    }
  } catch (_) { /* nunca debe tumbar al subbot */ }
}

// ---- miniaturas ----
function miniatura(buf) {
  return new Promise((ok) => {
    let fin = false; const out = [];
    const fff = spawn('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-vf', "scale='min(480,iw)':-2", '-frames:v', '1', '-q:v', '7', '-f', 'image2', '-c:v', 'mjpeg', 'pipe:1'], { stdio: ['pipe', 'pipe', 'ignore'] });
    const cerrar = (r) => { if (fin) return; fin = true; clearTimeout(t); try { fff.kill('SIGKILL'); } catch (_) { /* ya cerrado */ } ok(r); };
    const t = setTimeout(() => cerrar(null), 12000);
    fff.stdout.on('data', (d) => out.push(d));
    fff.on('error', () => cerrar(null));
    fff.on('close', () => cerrar(out.length ? Buffer.concat(out) : null));
    fff.stdin.on('error', () => { /* ffmpeg cerro antes de leer todo */ });
    fff.stdin.end(buf);
  });
}
function limpiarMedia(id) {
  try {
    const d = carpetaMedia(id), lim = Date.now() - MEDIA_DIAS * 86400000;
    const l = fs.readdirSync(d).map((n) => ({ n, t: (fs.statSync(path.join(d, n)).mtimeMs) })).sort((a, b) => b.t - a.t);
    l.forEach((x, i) => { if (i >= MEDIA_MAX || x.t < lim) try { fs.unlinkSync(path.join(d, x.n)); } catch (_) { /* ya no esta */ } });
  } catch (_) { /* sin carpeta */ }
}
async function guardarMedia(id, t, tipo, buf) {
  try {
    if (!buf || !buf.length || buf.length > ORIGINAL_MAX) return;
    let nombre, datos;
    if (tipo === 'sticker') { if (buf.length > STICKER_MAX) return; nombre = t + '.webp'; datos = buf; }
    else { datos = await miniatura(buf); nombre = t + '.jpg'; }
    if (!datos) return;
    fs.mkdirSync(carpetaMedia(id), { recursive: true });
    fs.writeFileSync(path.join(carpetaMedia(id), nombre), datos);
    anotar(id, { d: 'm', ref: t, m: nombre, mt: tipo });
    if ((cuenta[id] || 0) % 20 === 0) limpiarMedia(id);
  } catch (_) { /* sin imagen */ }
}
async function bufferDe(fuente) { // Buffer, ruta local o URL http(s) (con tope de tamano y tiempo)
  if (!fuente) return null;
  if (Buffer.isBuffer(fuente)) return fuente;
  const u = typeof fuente === 'string' ? fuente : fuente.url;
  if (!u || typeof u !== 'string') return null;
  if (/^https?:\/\//i.test(u)) {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 8000);
    try { const r = await fetch(u, { signal: ac.signal }); if (!r.ok) return null; const b = Buffer.from(await r.arrayBuffer()); return b.length <= ORIGINAL_MAX ? b : null; } catch (_) { return null; } finally { clearTimeout(t); }
  }
  try { const s = fs.statSync(u); return s.isFile() && s.size <= ORIGINAL_MAX ? fs.readFileSync(u) : null; } catch (_) { return null; }
}

// ---- entrada: un comando que le escribieron al subbot ----
function descargarDeBaileys() { const B = require('@whiskeysockets/baileys'); return B.downloadMediaMessage || (B.default && B.default.downloadMediaMessage); }
async function mediaEntrante(id, msg, t, sock, descargar) {
  try {
    const m = msg && msg.message; if (!m) return;
    let objetivo = null, tipo = 'img';
    if (m.imageMessage) objetivo = msg;
    else if (m.stickerMessage) { objetivo = msg; tipo = 'sticker'; }
    else {
      const ctx = (m.extendedTextMessage || m.imageMessage || m.videoMessage || {}).contextInfo || (m.extendedTextMessage && m.extendedTextMessage.contextInfo);
      const q = ctx && ctx.quotedMessage;
      if (q && (q.imageMessage || q.stickerMessage) && ctx.stanzaId) { objetivo = { key: { remoteJid: msg.key.remoteJid, id: ctx.stanzaId, participant: ctx.participant, fromMe: false }, message: q }; if (q.stickerMessage) tipo = 'sticker'; }
    }
    if (!objetivo) return;
    const inf = objetivo.message.imageMessage || objetivo.message.stickerMessage;
    if (inf && Number(inf.fileLength) > ORIGINAL_MAX) return;
    const dl = descargar || descargarDeBaileys();
    const buf = await dl(objetivo, 'buffer', {}, { logger: { info() {}, warn() {}, error() {}, debug() {}, trace() {}, child() { return this; } }, reuploadRequest: sock && sock.updateMediaMessage });
    await guardarMedia(id, t, tipo, buf);
  } catch (_) { /* sin imagen */ }
}
function entrada(id, msg, jid, texto, extra) {
  const k = (msg && msg.key) || {}; const t = ahora();
  anotar(id, { t, d: 'in', chat: jid, g: String(jid).endsWith('@g.us'), de: k.fromMe ? 'dueno' : num(k.participant || k.participantPn || jid), nombre: (msg && msg.pushName) || '', x: String(texto || '').slice(0, TXT) });
  mediaEntrante(id, msg, t, extra && extra.sock, extra && extra.descargar); // en segundo plano
}

// ---- salida: lo que el bot manda ----
function tipoSaliente(c) {
  if (c.text != null) return ['texto', c.text];
  if (c.image) return ['imagen', c.caption || ''];
  if (c.video) return [c.gifPlayback ? 'gif' : 'video', c.caption || ''];
  if (c.audio) return ['audio', ''];
  if (c.sticker) return ['sticker', ''];
  if (c.document) return ['documento', (c.fileName || '') + (c.caption ? ' · ' + c.caption : '')];
  if (c.location) return ['ubicacion', ''];
  if (c.contacts) return ['contacto', ''];
  if (c.poll) return ['encuesta', (c.poll && c.poll.name) || ''];
  return ['otro', ''];
}
function envolver(sock, id) {
  if (!sock || sock.__actividad) return;
  const orig = sock.sendMessage.bind(sock);
  sock.sendMessage = async function (jid, contenido, opciones) {
    try {
      if (contenido && !contenido.react && !contenido.delete && !contenido.forward && !contenido.disappearingMessagesInChat) {
        const [tipo, x] = tipoSaliente(contenido); const t = ahora();
        anotar(id, { t, d: 'out', chat: jid, g: String(jid).endsWith('@g.us'), tipo, x: String(x || '').slice(0, TXT) });
        if (!contenido.viewOnce && (contenido.image || contenido.sticker)) {
          const esSt = !!contenido.sticker, fuente = esSt ? contenido.sticker : contenido.image;
          setImmediate(() => bufferDe(fuente).then((b) => guardarMedia(id, t, esSt ? 'sticker' : 'img', b)).catch(() => {}));
        }
      }
    } catch (_) { /* sin registro */ }
    return orig(jid, contenido, opciones);
  };
  sock.__actividad = true;
}

// ---- lectura ----
function marcas(id) { try { return JSON.parse(fs.readFileSync(rutaMarcas(id), 'utf8')); } catch (_) { return {}; } }
function marcar(id, t, si) {
  const m = marcas(id); if (si) m[t] = 1; else delete m[t];
  fs.writeFileSync(rutaMarcas(id), JSON.stringify(m));
}
function resumen(id) {
  let ultima = 0, tam = 0;
  try { const s = fs.statSync(rutaAct(id)); ultima = s.mtimeMs; tam = s.size; } catch (_) { /* sin actividad */ }
  return { ultima, tam, marcas: Object.keys(marcas(id)).length };
}
function leerActividad(id, { q = '', chat = '', marcados = false, limite = 300 } = {}) {
  let lineas = [];
  try { lineas = fs.readFileSync(rutaAct(id), 'utf8').split('\n').filter(Boolean).slice(-VENTANA); } catch (_) { /* vacio */ }
  const mk = marcas(id), todos = [], media = new Map();
  for (const l of lineas) { try { const o = JSON.parse(l); if (o.d === 'm') { media.set(o.ref, o); continue; } o.marca = !!mk[o.t]; todos.push(o); } catch (_) { /* linea danada */ } }
  const dirM = carpetaMedia(id);
  for (const o of todos) { const mm = media.get(o.t); if (mm && fs.existsSync(path.join(dirM, mm.m))) { o.img = mm.m; o.imgt = mm.mt; } }
  const chats = new Map();
  for (const o of todos) { const c = chats.get(o.chat) || { chat: o.chat, g: !!o.g, n: 0, ultimo: 0, quien: '' }; c.n++; c.ultimo = o.t; if (o.d === 'in' && o.de && o.de !== 'dueno') c.quien = o.nombre ? o.nombre + ' (+' + o.de + ')' : '+' + o.de; chats.set(o.chat, c); }
  const ql = String(q).toLowerCase().trim();
  let lista = todos.filter((o) => (!chat || o.chat === chat) && (!marcados || o.marca) && (!ql || [o.x, o.de, o.nombre].some((v) => String(v || '').toLowerCase().includes(ql))));
  const total = lista.length;
  lista = lista.slice(-Math.min(Math.max(limite, 10), 1000));
  return { total, mensajes: lista, chats: [...chats.values()].sort((a, b) => b.ultimo - a.ultimo).slice(0, 60) };
}
// Ruta absoluta de una imagen guardada (o null). Solo nombres del tipo 123456.jpg / 123456.webp
function rutaMedia(id, nombre) {
  if (!/^\d{10,16}\.(jpg|webp)$/.test(String(nombre || ''))) return null;
  const f = path.join(carpetaMedia(id), nombre);
  return fs.existsSync(f) ? f : null;
}
module.exports = { entrada, envolver, anotar, marcar, resumen, rutaMedia, leer: leerActividad };
