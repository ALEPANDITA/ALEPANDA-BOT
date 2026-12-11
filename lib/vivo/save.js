const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const WRAPPER_MESSAGE_KEYS = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage', 'editedMessage', 'deviceSentMessage', 'soundStickerMessage', 'lottieStickerMessage', 'futureProofMessage', 'botInvokeMessage', 'groupMentionedMessage', 'statusMentionMessage', 'associatedChildMessage', 'limitSharingMessage', 'botForwardedMessage', 'questionMessage', 'keepInChatMessage', 'eventCoverImage'];
const MEDIA_KEYS = { imageMessage: 'image', videoMessage: 'video', audioMessage: 'audio', stickerMessage: 'sticker', documentMessage: 'document', ptvMessage: 'video' };
const esObj = (v) => v && typeof v === 'object' && !Buffer.isBuffer(v) && !(v instanceof Uint8Array);
function withTimeout(p, ms, label = 'operacion') {
let t;
return Promise.race([Promise.resolve(p), new Promise((_, rej) => { t = setTimeout(() => rej(new Error(label + ': timeout ' + ms + 'ms')), ms); })]).finally(() => clearTimeout(t));
}
function extractHttpStatus(err) {
if (!err) return null;
const n = err.output && err.output.statusCode || err.status || err.statusCode || err.response && err.response.status;
if (Number.isInteger(n)) return n;
const m = /(?:status(?: code)?|HTTP)\D{0,3}(\d{3})/i.exec(String(err.message || err)) || /\b(4\d\d|5\d\d)\b/.exec(String(err.message || err));
return m ? Number(m[1]) : null;
}
function describeError(err) {
if (!err) return 'error desconocido';
const base = String(err.message || err);
const code = err.code ? ' [' + err.code + ']' : '';
const st = extractHttpStatus(err);
return base.slice(0, 220) + code + (st && !base.includes(String(st)) ? ' (HTTP ' + st + ')' : '');
}
function resolveNextWrapperChild(cur) {
if (!esObj(cur)) return null;
for (const k of WRAPPER_MESSAGE_KEYS) if (esObj(cur[k]) && esObj(cur[k].message)) return { wrapperKey: k, child: cur[k].message, childSubpath: k + '.message' };
if (esObj(cur.protocolMessage) && esObj(cur.protocolMessage.editedMessage)) return { wrapperKey: 'protocolMessage', child: cur.protocolMessage.editedMessage, childSubpath: 'protocolMessage.editedMessage' };
return null;
}
function unwrapMessageDeep(m) {
let cur = m;
for (let i = 0; i < 20 && esObj(cur); i++) { const n = resolveNextWrapperChild(cur); if (!n) break; cur = n.child; }
return esObj(cur) ? cur : {};
}
function collectMediaNodes(target) {
const out = [], seen = new WeakSet();
const walk = (o, p, q, d) => {
if (!esObj(o) || d > 18 || seen.has(o)) return;
seen.add(o);
if (Array.isArray(o)) { o.forEach((x, i) => walk(x, p + '[' + i + ']', q, d + 1)); return; }
for (const [k, v] of Object.entries(o)) {
if (!esObj(v) || k === '_unknown') continue;
const np = p + '.' + k, nq = q || k === 'quotedMessage';
if (MEDIA_KEYS[k]) out.push({ kind: MEDIA_KEYS[k], type: MEDIA_KEYS[k], path: np, payload: v, underQuoted: nq });
walk(v, np, nq, d + 1);
}
};
walk(target, 'message', false, 0);
return out;
}
const completo = (n) => !!(n.payload && n.payload.mediaKey && (n.payload.directPath || n.payload.url));
function deepFindMediaCandidates(target) {
const nodos = collectMediaNodes(target).filter(completo).map((n) => ({ type: n.kind, path: n.path, payload: n.payload, underQuoted: n.underQuoted }));
return [...nodos.filter((n) => !n.underQuoted), ...nodos.filter((n) => n.underQuoted)];
}
function deepFindMedia(target) {
const c = deepFindMediaCandidates(target)[0];
return c ? { type: c.type, payload: c.payload, path: c.path } : null;
}
function extractContextInfoDeep(msg) {
const raiz = esObj(msg) && msg.message ? msg.message : msg;
let primero = null, conCita = null;
const seen = new WeakSet();
const walk = (o, d) => {
if (!esObj(o) || d > 10 || seen.has(o) || conCita) return;
seen.add(o);
for (const [k, v] of Object.entries(o)) {
if (!esObj(v) || k === 'quotedMessage') continue;
if (k === 'contextInfo') { if (!primero) primero = v; if (v.quotedMessage) { conCita = v; return; } }
walk(v, d + 1);
}
};
walk(raiz, 0);
return conCita || primero || null;
}
function detectarTipo(b) {
const h = (i, n) => b.subarray(i, i + n).toString('latin1');
if (b.length > 12 && h(4, 4) === 'ftyp') return { etiqueta: 'MP4 (ftyp ' + h(8, 4) + ')', mime: 'video/mp4', ext: 'mp4' };
if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { etiqueta: 'JPEG', mime: 'image/jpeg', ext: 'jpg' };
if (h(1, 3) === 'PNG') return { etiqueta: 'PNG', mime: 'image/png', ext: 'png' };
if (h(0, 4) === 'RIFF' && h(8, 4) === 'WEBP') return { etiqueta: 'WEBP', mime: 'image/webp', ext: 'webp' };
if (h(0, 4) === 'OggS') return { etiqueta: 'OGG', mime: 'audio/ogg', ext: 'ogg' };
if (h(0, 4) === '%PDF') return { etiqueta: 'PDF', mime: 'application/pdf', ext: 'pdf' };
if (h(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { etiqueta: 'MP3', mime: 'audio/mpeg', ext: 'mp3' };
return { etiqueta: 'desconocido', mime: 'application/octet-stream', ext: 'bin' };
}
function sonda(file) {
return new Promise((res) => execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=format_name:stream=codec_name', '-of', 'default=nw=1:nk=1', file], { timeout: 15000 }, (e, so) => {
if (e) return res('ffprobe fallo (' + String(e.message).split('\n')[0].slice(0, 80) + ')');
const l = String(so).trim().split('\n').filter(Boolean);
res('ffprobe OK (' + (l.find((x) => x.includes(',')) || l[l.length - 1] || '?') + ', ' + l.filter((x) => !x.includes(',')).join('/') + ')');
}));
}
async function runVivoSaveLadder(ctx) {
const { sock, chatJid, rawMessage: msg } = ctx;
const steps = [];
const ctxInfo = extractContextInfoDeep(msg);
const stanzaId = ctxInfo && ctxInfo.stanzaId || null;
const quoted = ctxInfo && ctxInfo.quotedMessage || null;
let nodo = null, origen = null;
let ref = null;
try { ref = stanzaId ? require('../vistaunica').buscar(stanzaId) : null; } catch (_) { ref = null; }
if (ref) {
const f = deepFindMediaCandidates(ref.message)[0] || collectMediaNodes(ref.message).map((n) => ({ type: n.kind, payload: n.payload }))[0] || null;
const p = f && f.payload;
steps.push({ n: 1, nombre: 'Cache local (view_once_messages)', estado: 'HIT', detalle: 'msg_id=' + stanzaId + ' tipo=' + (f ? f.type : '?') + ' url=' + !!(p && p.url) + ' directPath=' + !!(p && p.directPath) + ' mediaKey=' + !!(p && p.mediaKey) });
if (p && p.mediaKey) { nodo = f; origen = 'cache'; }
} else steps.push({ n: 1, nombre: 'Cache local (view_once_messages)', estado: 'MISS', detalle: stanzaId ? 'sin referencia para ' + stanzaId : 'no hay mensaje citado' });
if (nodo) steps.push({ n: 2, nombre: 'Extraccion viva (<=6 wrappers + getContentType)', estado: 'SKIP', detalle: 'omitido porque escalon 1 entrego nodo persistido de cache' });
else {
const objetivo = quoted || msg.message || msg;
const c = deepFindMediaCandidates(objetivo)[0] || null;
const todos = collectMediaNodes(objetivo);
steps.push({ n: 2, nombre: 'Extraccion viva (<=6 wrappers + getContentType)', estado: c ? 'HIT' : 'MISS', detalle: c ? 'tipo=' + c.type + ' path=' + c.path : todos.length ? 'hay ' + todos.length + ' nodo(s) media pero SIN mediaKey/directPath (placeholder de WhatsApp)' : 'no hay nodo media' });
if (c) { nodo = c; origen = 'viva'; }
}
if (!nodo) { steps.push({ n: 3, nombre: 'downloadContentFromMessage (URL nodo)', estado: 'SKIP', detalle: 'sin nodo con llaves para descargar' }); return { ok: false, steps, saved: null, stanzaId }; }
const payload = { ...nodo.payload };
if (!payload.url && typeof payload.directPath === 'string') payload.url = 'https://mmg.whatsapp.net' + payload.directPath;
const tipoDl = ['image', 'video', 'audio', 'document', 'sticker'].includes(nodo.type) ? nodo.type : 'document';
let buf = null;
try {
const chunks = [];
await withTimeout((async () => { for await (const c of await downloadContentFromMessage(payload, tipoDl)) chunks.push(c); })(), 40000, 'downloadContentFromMessage');
buf = Buffer.concat(chunks);
} catch (e) {
steps.push({ n: 3, nombre: 'downloadContentFromMessage (URL nodo)', estado: 'FAIL', detalle: describeError(e) });
return { ok: false, steps, saved: null, stanzaId };
}
if (!buf.length) { steps.push({ n: 3, nombre: 'downloadContentFromMessage (URL nodo)', estado: 'FAIL', detalle: 'stream vacio' }); return { ok: false, steps, saved: null, stanzaId }; }
const t = detectarTipo(buf);
const file = path.join(os.tmpdir(), 'vivo_save_' + String(stanzaId || Date.now()).replace(/[^A-Za-z0-9_-]/g, '') + '_' + Date.now() + '.' + t.ext);
fs.writeFileSync(file, buf);
const abre = await sonda(file);
steps.push({ n: 3, nombre: 'downloadContentFromMessage (URL nodo)', estado: 'OK HTTP=200', detalle: buf.length + ' bytes | ' + t.etiqueta + ' | ' + abre });
return { ok: true, steps, saved: { file, buffer: buf, bytes: buf.length, magic: t.etiqueta, mime: t.mime, declarado: payload.mimetype || '(n/d)', hex: buf.subarray(0, 16).toString('hex').match(/../g).join(' ').toUpperCase(), apertura: abre, tipo: nodo.type }, stanzaId };
}
async function executeVivoSave(ctx) {
const { sock, chatJid, rawMessage: msg } = ctx;
const r = await runVivoSaveLadder(ctx);
const L = [];
L.push('VIVO SAVE ' + String.fromCodePoint(0x2022) + ' ' + (r.ok ? 'RESCATE EXITOSO' : 'RESCATE FALLIDO'));
if (r.saved) {
const s = r.saved;
L.push('Archivo /tmp: ' + s.file, 'Tamano:       ' + s.bytes + ' bytes', 'Magic bytes:  ' + s.magic, 'MIME:         ' + s.mime + ' (declarado: ' + s.declarado + ')', 'Hex (16b):    ' + s.hex, 'Apertura:     ' + s.apertura);
}
L.push('', 'Escalera:');
for (const p of r.steps) L.push('[' + p.n + '] ' + p.nombre + ' => ' + p.estado, '    ' + p.detalle);
if (!r.ok) L.push('', 'Si el escalon 2 dice "SIN mediaKey/directPath", WhatsApp no entrego el contenido a este dispositivo (mensaje ver-una-vez): no hay nada que descargar.');
await sock.sendMessage(chatJid, { text: '```' + L.join('\n') + '```' }, { quoted: msg });
if (r.ok) {
const s = r.saved;
const c = s.tipo === 'image' ? { image: s.buffer } : s.tipo === 'video' ? { video: s.buffer } : s.tipo === 'audio' ? { audio: s.buffer, mimetype: s.mime } : s.tipo === 'sticker' ? { sticker: s.buffer } : { document: s.buffer, mimetype: s.mime, fileName: 'vivo_save.' + path.extname(s.file).slice(1) };
await sock.sendMessage(chatJid, c, { quoted: msg });
}
return r;
}
module.exports = { WRAPPER_MESSAGE_KEYS, collectMediaNodes, deepFindMedia, deepFindMediaCandidates, describeError, executeVivoSave, extractContextInfoDeep, extractHttpStatus, resolveNextWrapperChild, runVivoSaveLadder, unwrapMessageDeep, withTimeout };
