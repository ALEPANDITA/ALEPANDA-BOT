// Utilidades del comando .vivo (inspeccion de mensajes de WhatsApp): desenvolver mensajes, buscar medios,
// descargar con traza de intentos, leer tags de Protobuf y decodificar bytes. Hecho para ALEPANDA-BOT (CommonJS).
let _b = null;
function baileys() { if (!_b) { try { _b = require('@whiskeysockets/baileys'); } catch (_) { _b = {}; } } return _b; }

// ---------- Envoltorios de mensajes ----------
const WRAPPER_MESSAGE_KEYS = [
  'ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage',
  'editedMessage', 'botInvokeMessage', 'lottieStickerMessage', 'soundStickerMessage', 'groupMentionedMessage',
  'statusMentionMessage', 'associatedChildMessage', 'groupStatusMessage', 'groupStatusMessageV2', 'botForwardedMessage', 'questionMessage'
];

function esBuf(v) { return Buffer.isBuffer(v) || v instanceof Uint8Array; }

function resolveNextWrapperChild(obj) {
  if (!obj || typeof obj !== 'object') return null;
  for (const key of WRAPPER_MESSAGE_KEYS) {
    const v = obj[key];
    if (v && typeof v === 'object' && v.message && typeof v.message === 'object') return { wrapperKey: key, child: v.message, childSubpath: `${key}.message` };
  }
  const ed = obj.protocolMessage && obj.protocolMessage.editedMessage;
  if (ed && typeof ed === 'object') return { wrapperKey: 'protocolMessage', child: ed, childSubpath: 'protocolMessage.editedMessage' };
  return null;
}

function unwrapMessageDeep(m) {
  let cur = m;
  for (let i = 0; i < 20 && cur && typeof cur === 'object'; i++) {
    const next = resolveNextWrapperChild(cur);
    if (!next) break;
    cur = next.child;
  }
  return cur || {};
}

// ---------- Medios ----------
const MEDIA_KINDS = { imageMessage: 'image', videoMessage: 'video', ptvMessage: 'video', audioMessage: 'audio', stickerMessage: 'sticker', documentMessage: 'document' };

function collectMediaNodes(obj, path = 'message', out = [], seen = new WeakSet(), depth = 0, underQuoted = false) {
  if (!obj || typeof obj !== 'object' || esBuf(obj) || depth > 22 || seen.has(obj)) return out;
  seen.add(obj);
  if (Array.isArray(obj)) { obj.forEach((it, i) => collectMediaNodes(it, `${path}[${i}]`, out, seen, depth + 1, underQuoted)); return out; }
  for (const [k, v] of Object.entries(obj)) {
    if (k === '_unknown' || !v || typeof v !== 'object' || esBuf(v)) continue;
    const q = underQuoted || k === 'quotedMessage';
    if (MEDIA_KINDS[k]) out.push({ kind: MEDIA_KINDS[k], key: k, path: `${path}.${k}`, payload: v, underQuoted: q });
    collectMediaNodes(v, `${path}.${k}`, out, seen, depth + 1, q);
  }
  return out;
}

function deepFindMediaCandidates(target) {
  const nodos = collectMediaNodes(target).filter((n) => n.payload && (n.payload.mediaKey || n.payload.directPath || n.payload.url));
  const fuera = nodos.filter((n) => !n.underQuoted), dentro = nodos.filter((n) => n.underQuoted);
  return [...fuera, ...dentro].map((n) => ({ type: n.kind, payload: n.payload, path: n.path, underQuoted: n.underQuoted }));
}
function deepFindMedia(target) {
  const c = deepFindMediaCandidates(target)[0];
  return c ? { type: c.type, payload: c.payload } : null;
}

// ---------- contextInfo ----------
function extractContextInfoDeep(msg) {
  const raiz = (msg && msg.message) || msg;
  const hallados = [];
  const seen = new WeakSet();
  (function rec(o, d) {
    if (!o || typeof o !== 'object' || esBuf(o) || d > 10 || seen.has(o)) return;
    seen.add(o);
    for (const [k, v] of Object.entries(o)) {
      if (k === 'contextInfo' && v && typeof v === 'object') { hallados.push(v); continue; }
      if (k === 'quotedMessage' || k === '_unknown') continue;
      if (v && typeof v === 'object') rec(v, d + 1);
    }
  })(raiz, 0);
  return hallados.find((c) => c.quotedMessage) || hallados[0] || null;
}

// ---------- Errores y tiempos ----------
function withTimeout(promesa, ms, etiqueta) {
  let t;
  const limite = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${etiqueta} excedio ${ms} ms`)), ms); });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(t));
}
function extractHttpStatus(err) {
  const n = err && ((err.output && err.output.statusCode) || err.status || err.statusCode || (err.response && err.response.status));
  if (Number.isFinite(Number(n)) && Number(n) > 0) return Number(n);
  const m = String((err && err.message) || '').match(/\b([1-5]\d\d)\b/);
  return m ? Number(m[1]) : null;
}
function describeError(err) {
  if (!err) return 'error desconocido';
  const st = extractHttpStatus(err);
  return `${err.name || 'Error'}: ${err.message || String(err)}${st ? ` (HTTP ${st})` : ''}`;
}

// ---------- Descarga con traza ----------
function mediaUrlOf(p) {
  if (!p || typeof p !== 'object') return null;
  if (typeof p.url === 'string' && p.url) return p.url;
  if (typeof p.directPath === 'string' && p.directPath.startsWith('/')) return `https://mmg.whatsapp.net${p.directPath}`;
  return null;
}

async function downloadMediaPayload(payload, type, sock, msgKey) {
  const attempts = [], errors = [];
  if (!payload || typeof payload !== 'object') {
    attempts.push({ strategy: 'validación', ok: false, bytes: null, httpStatus: null, cause: 'payload inválido o ausente', url: null, durationMs: 0 });
    errors.push('validación: payload inválido o ausente');
    return { buffer: null, attempts, errors };
  }
  const B = baileys();
  const work = { ...payload };
  if (!work.url && typeof work.directPath === 'string' && work.directPath.startsWith('/')) work.url = `https://mmg.whatsapp.net${work.directPath}`;
  const mediaType = ['sticker', 'image', 'video', 'audio', 'document'].includes(type) ? type : 'sticker';
  const url = mediaUrlOf(work);

  let t0 = Date.now();
  try {
    if (!B.downloadContentFromMessage) throw new Error('esta versión de Baileys no tiene downloadContentFromMessage');
    const buffer = await withTimeout((async () => {
      const stream = await B.downloadContentFromMessage(work, mediaType);
      const partes = [];
      for await (const c of stream) partes.push(c);
      return Buffer.concat(partes);
    })(), 30000, 'downloadContentFromMessage');
    const ok = buffer.length > 0;
    const cause = ok ? 'ok' : `stream vacío (fileLength declarado: ${work.fileLength ?? 'n/d'})`;
    attempts.push({ strategy: 'downloadContentFromMessage (stream AES)', ok, bytes: buffer.length, httpStatus: ok ? 200 : null, cause, url, durationMs: Date.now() - t0 });
    if (ok) return { buffer, attempts, errors };
    errors.push(`downloadContentFromMessage: ${cause}`);
  } catch (err) {
    const cause = describeError(err);
    attempts.push({ strategy: 'downloadContentFromMessage (stream AES)', ok: false, bytes: null, httpStatus: extractHttpStatus(err), cause, url, durationMs: Date.now() - t0 });
    errors.push(`downloadContentFromMessage: ${cause}`);
  }

  t0 = Date.now();
  try {
    if (!B.downloadMediaMessage) throw new Error('esta versión de Baileys no tiene downloadMediaMessage');
    const fake = { message: {} };
    if (msgKey && typeof msgKey === 'object' && msgKey.id && msgKey.remoteJid) fake.key = msgKey;
    const campo = { sticker: 'stickerMessage', image: 'imageMessage', video: 'videoMessage', audio: 'audioMessage' }[mediaType] || 'documentMessage';
    fake.message[campo] = work;
    const ctxDl = fake.key && sock && sock.updateMediaMessage ? { reuploadRequest: sock.updateMediaMessage, logger: sock.logger } : undefined;
    const raw = await withTimeout(B.downloadMediaMessage(fake, 'buffer', {}, ctxDl), 30000, 'downloadMediaMessage');
    const buffer = Buffer.isBuffer(raw) ? raw : (raw ? Buffer.from(raw) : Buffer.alloc(0));
    const ok = buffer.length > 0;
    const cause = ok ? 'ok' : `buffer vacío (fileLength declarado: ${work.fileLength ?? 'n/d'})`;
    attempts.push({ strategy: 'downloadMediaMessage (buffer Baileys)', ok, bytes: buffer.length, httpStatus: ok ? 200 : null, cause, url, durationMs: Date.now() - t0 });
    if (ok) return { buffer, attempts, errors };
    errors.push(`downloadMediaMessage: ${cause}`);
  } catch (err) {
    const cause = describeError(err);
    attempts.push({ strategy: 'downloadMediaMessage (buffer Baileys)', ok: false, bytes: null, httpStatus: extractHttpStatus(err), cause, url, durationMs: Date.now() - t0 });
    errors.push(`downloadMediaMessage: ${cause}`);
  }
  return { buffer: null, attempts, errors };
}

// ---------- Protobuf: tags a partir del codigo generado de WAProto ----------
const PROTO_CONTEXT_TYPES = [
  { context: 'root', type: 'Message' }, { context: 'sticker', type: 'Message.StickerMessage' }, { context: 'audio', type: 'Message.AudioMessage' },
  { context: 'image', type: 'Message.ImageMessage' }, { context: 'video', type: 'Message.VideoMessage' }, { context: 'document', type: 'Message.DocumentMessage' },
  { context: 'contextInfo', type: 'ContextInfo' }
];
const cacheTags = new Map();

// Lee de proto.<Tipo>.encode.toString() el numero de cada campo y el tipo anidado (el codigo generado trae todo eso).
// Busca un tipo de WAProto por ruta con puntos ("Message.StickerMessage"); si no esta, prueba dentro de Message
function resolverTipo(P, ruta) {
  if (!P || !ruta) return null;
  const bajar = (base) => ruta.split('.').reduce((o, k) => (o && o[k] ? o[k] : null), base);
  return bajar(P) || (P.Message ? bajar(P.Message) : null);
}
function leerTags(tipo) {
  if (cacheTags.has(tipo)) return cacheTags.get(tipo);
  const res = { byName: {}, byTag: {}, nested: {} };
  try {
    const P = baileys().proto;
    const enc = resolverTipo(P, tipo) && resolverTipo(P, tipo).encode;
    const src = enc ? String(enc) : '';
    const partes = src.split(/\n\s*if \(m\.(\w+) != null/);
    for (let i = 1; i < partes.length; i += 2) {
      const nombre = partes[i], cuerpo = partes[i + 1] || '';
      const mt = cuerpo.match(/uint32\((\d+)\)/);
      if (!mt) continue;
      const num = Number(mt[1]) >> 3;
      res.byName[nombre] = num; res.byTag[num] = nombre;
      const nt = cuerpo.match(/\$root\.proto\.([\w.]+?)\.encode/);
      if (nt) res.nested[num] = nt[1];
    }
  } catch (_) { /* sin nombres de tags */ }
  cacheTags.set(tipo, res);
  return res;
}
function protoTags(contexto) {
  const e = PROTO_CONTEXT_TYPES.find((x) => x.context === contexto);
  return leerTags(e ? e.type : contexto);
}
function isProtoMessageInstance(x) {
  try { const P = baileys().proto; return !!(P && P.Message && x instanceof P.Message); } catch (_) { return false; }
}

function formatVarintValue(v) {
  if (v === null || v === undefined) return 'n/d';
  if (typeof v === 'bigint') return v.toString();
  if (typeof v === 'object' && typeof v.low === 'number' && typeof v.high === 'number') {
    try { return (BigInt(v.high >>> 0) << 32n | BigInt(v.low >>> 0)).toString(); } catch (_) { return String(v); }
  }
  return String(v);
}

function leerVarint(buf, pos) {
  let r = 0n, shift = 0n, i = pos;
  while (i < buf.length) {
    const b = buf[i++];
    r |= BigInt(b & 0x7f) << shift;
    if (!(b & 0x80)) return { valor: r, pos: i };
    shift += 7n;
    if (shift > 70n) break;
  }
  return null;
}
const imprimible = (b) => b.length > 0 && b.every((x) => (x >= 32 && x < 127) || x === 10 || x === 13 || x === 9);
const tipoDeNombre = (n) => (n ? n[0].toUpperCase() + n.slice(1) : '');

// Decodifica bytes de Protobuf "a pelo" y devuelve lineas de un arbol. Usa los nombres de WAProto cuando los conoce.
function decodeRawProtobufTree(buf, indent = '', ctx = 'root', depth = 0) {
  const lineas = [];
  if (!buf || !buf.length) return lineas;
  const ent = PROTO_CONTEXT_TYPES.find((x) => x.context === ctx);
  const info = leerTags(ent ? ent.type : ctx);
  let pos = 0;
  while (pos < buf.length) {
    const cab = leerVarint(buf, pos);
    if (!cab) { lineas.push(`${indent}[bytes truncados en offset ${pos}]`); break; }
    pos = cab.pos;
    const wire = Number(cab.valor & 7n), campo = Number(cab.valor >> 3n);
    const nombre = info.byTag[campo] ? ` (${info.byTag[campo]})` : '';
    const pre = `${indent}├─ Tag ${campo}${nombre} [wire=${wire}]`;
    if (wire === 0) {
      const v = leerVarint(buf, pos); if (!v) { lineas.push(`${pre} varint truncado`); break; }
      pos = v.pos; lineas.push(`${pre} varint: ${v.valor}`);
    } else if (wire === 1) {
      if (pos + 8 > buf.length) { lineas.push(`${pre} fixed64 truncado`); break; }
      lineas.push(`${pre} fixed64: 0x${buf.slice(pos, pos + 8).toString('hex')}`); pos += 8;
    } else if (wire === 5) {
      if (pos + 4 > buf.length) { lineas.push(`${pre} fixed32 truncado`); break; }
      lineas.push(`${pre} fixed32: 0x${buf.slice(pos, pos + 4).toString('hex')}`); pos += 4;
    } else if (wire === 2) {
      const l = leerVarint(buf, pos); if (!l) { lineas.push(`${pre} longitud truncada`); break; }
      pos = l.pos; const n = Number(l.valor);
      if (pos + n > buf.length) { lineas.push(`${pre} len=${n} (truncado)`); break; }
      const sub = buf.slice(pos, pos + n); pos += n;
      const tipoAnidado = info.nested[campo] || null; // solo tipos anidados que WAProto declara de verdad (adivinar por nombre confunde textos con mensajes)
      if (tipoAnidado && depth < 8) {
        lineas.push(`${pre} len=${n} (${tipoAnidado}):`);
        lineas.push(...decodeRawProtobufTree(sub, indent + '│  ', tipoAnidado, depth + 1));
      } else if (imprimible([...sub])) {
        lineas.push(`${pre} len=${n} texto: ${JSON.stringify(sub.toString('utf8').slice(0, 200))}`);
      } else {
        const hex = sub.slice(0, 64).toString('hex') + (n > 64 ? '…' : '');
        lineas.push(`${pre} len=${n} bytes: 0x${hex}`);
      }
    } else { lineas.push(`${pre} wire desconocido`); break; }
  }
  return lineas;
}

// ---------- Campos _unknown (si la libreria los conserva) ----------
function normalizarTag(u) {
  const dato = u && (u.data ?? u.bytes ?? u.buffer ?? u.raw ?? u.value);
  const buf = esBuf(dato) ? Buffer.from(dato) : null;
  const tag = u && (u.tag ?? u.field ?? u.id ?? '?');
  const wireType = u && (u.wireType ?? u.type ?? 'n/d');
  const varint = !buf && dato !== undefined && dato !== null ? formatVarintValue(dato) : null;
  const hex = buf ? buf.toString('hex') : '';
  const ascii = buf ? buf.toString('latin1').replace(/[^\x20-\x7e]/g, '.') : '';
  let nestedProto = [];
  if (buf && buf.length) { try { nestedProto = decodeRawProtobufTree(buf, '      ', 'root', 5); } catch (_) { nestedProto = []; } }
  return { tag, name: '', wireType, length: buf ? buf.length : (u && u.length) ?? null, varintValue: varint, hex, ascii, nestedProto };
}
function collectUnknownGroups(obj, path = 'target', out = [], seen = new WeakSet(), depth = 0) {
  if (!obj || typeof obj !== 'object' || esBuf(obj) || depth > 20 || seen.has(obj)) return out;
  seen.add(obj);
  if (Array.isArray(obj)) { obj.forEach((it, i) => collectUnknownGroups(it, `${path}[${i}]`, out, seen, depth + 1)); return out; }
  if (Array.isArray(obj._unknown) && obj._unknown.length) {
    const ult = path.split('.').pop() || '';
    const ctx = (PROTO_CONTEXT_TYPES.find((e) => tipoDeNombre(ult) === e.type || 'Message.' + tipoDeNombre(ult) === e.type) || {}).context || 'desconocido';
    out.push({ path, context: ctx, tags: obj._unknown.map(normalizarTag) });
  }
  for (const [k, v] of Object.entries(obj)) {
    if (k === '_unknown') continue;
    if (v && typeof v === 'object') collectUnknownGroups(v, `${path}.${k}`, out, seen, depth + 1);
  }
  return out;
}

module.exports = {
  WRAPPER_MESSAGE_KEYS, resolveNextWrapperChild, unwrapMessageDeep, collectMediaNodes, deepFindMediaCandidates, deepFindMedia,
  extractContextInfoDeep, withTimeout, extractHttpStatus, describeError, mediaUrlOf, downloadMediaPayload,
  PROTO_CONTEXT_TYPES, protoTags, isProtoMessageInstance, formatVarintValue, decodeRawProtobufTree, collectUnknownGroups, baileys
};
