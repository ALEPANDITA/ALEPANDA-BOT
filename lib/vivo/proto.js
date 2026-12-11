const { proto } = require('@whiskeysockets/baileys');
const PROTO_CONTEXT_TYPES = [
{ context: 'root', path: 'Message' }, { context: 'sticker', path: 'Message.StickerMessage' },
{ context: 'audio', path: 'Message.AudioMessage' }, { context: 'image', path: 'Message.ImageMessage' },
{ context: 'video', path: 'Message.VideoMessage' }, { context: 'document', path: 'Message.DocumentMessage' },
{ context: 'extendedText', path: 'Message.ExtendedTextMessage' }, { context: 'contextInfo', path: 'ContextInfo' }
];
const cache = new Map();
function ctorOf(p) { return String(p).split('.').reduce((o, k) => (o ? o[k] : undefined), proto); }
function parseDecode(fn) {
const byId = {}, byName = {};
const parts = String(fn).split(/case\s+(\d+)\s*:/);
for (let i = 1; i < parts.length; i += 2) {
const m = /message\.([A-Za-z_]\w*)/.exec(parts[i + 1] || '');
if (m && !(m[1] in byName)) { byId[Number(parts[i])] = m[1]; byName[m[1]] = Number(parts[i]); }
}
return { byId, byName };
}
function protoTags(context) {
if (cache.has(context)) return cache.get(context);
let res = { byId: {}, byName: {} };
try {
const def = PROTO_CONTEXT_TYPES.find((e) => e.context === context);
const C = def && ctorOf(def.path);
if (C && typeof C.decode === 'function') res = parseDecode(C.decode);
} catch (_) { /* sin mapa */ }
cache.set(context, res);
return res;
}
const tagsOf = (context) => protoTags(context).byId;
const KNOWN_ROOT_TAGS = tagsOf('root');
const KNOWN_STICKER_TAGS = tagsOf('sticker');
const KNOWN_AUDIO_TAGS = tagsOf('audio');
function isProtoMessageInstance(x) { try { return !!x && x instanceof proto.Message; } catch (_) { return false; } }
function formatVarintValue(v) {
if (v === null || v === undefined) return 'n/d';
if (typeof v === 'bigint') return v.toString();
if (typeof v === 'object' && typeof v.low === 'number' && typeof v.high === 'number') {
try { return (BigInt(v.high >>> 0) * 4294967296n + BigInt(v.low >>> 0)).toString(); } catch (_) { return String(v.low); }
}
return String(v);
}
function leerVarint(b, i) {
let r = 0n, s = 0n;
while (i < b.length) { const c = b[i++]; r |= BigInt(c & 127) << s; if (!(c & 128)) return [r, i]; s += 7n; if (s > 70n) break; }
return [null, i];
}
function asciiDe(b) { return Array.from(b).map((c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : '.')).join('').slice(0, 160); }
function parsearCrudo(b) {
const out = [];
let i = 0;
while (i < b.length) {
const [t, j] = leerVarint(b, i);
if (t === null || t < 8n) return null;
i = j;
const tag = Number(t >> 3n), wire = Number(t & 7n);
if (wire === 0) { const [v, k] = leerVarint(b, i); if (v === null) return null; i = k; out.push({ tag, wire, varint: v.toString() }); }
else if (wire === 1) { if (i + 8 > b.length) return null; out.push({ tag, wire, data: b.subarray(i, i + 8) }); i += 8; }
else if (wire === 5) { if (i + 4 > b.length) return null; out.push({ tag, wire, data: b.subarray(i, i + 4) }); i += 4; }
else if (wire === 2) { const [n, k] = leerVarint(b, i); if (n === null || k + Number(n) > b.length) return null; out.push({ tag, wire, data: b.subarray(k, k + Number(n)) }); i = k + Number(n); }
else return null;
}
return out;
}
function decodeRawProtobufTree(buf, indent = '', context = 'root', depth = 0) {
const lines = [];
const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf || []);
const campos = parsearCrudo(b);
if (!campos) { lines.push(indent + '(no es protobuf valido: ' + b.length + ' bytes) hex=' + b.toString('hex').slice(0, 96)); return lines; }
const mapa = protoTags(context).byId;
for (const c of campos) {
const nombre = mapa[c.tag] ? ' (' + mapa[c.tag] + ')' : '';
if (c.wire === 0) { lines.push(indent + '|- Tag ' + c.tag + nombre + ' [varint] = ' + c.varint); continue; }
if (c.wire !== 2) { lines.push(indent + '|- Tag ' + c.tag + nombre + ' [wire ' + c.wire + '] hex=' + c.data.toString('hex')); continue; }
lines.push(indent + '|- Tag ' + c.tag + nombre + ' [len ' + c.data.length + ']');
const sub = depth < 6 && c.data.length > 1 ? parsearCrudo(c.data) : null;
if (sub && sub.length && !/^[ -~]+$/.test(c.data.toString('latin1'))) lines.push(...decodeRawProtobufTree(c.data, indent + '|  ', 'none', depth + 1));
else lines.push(indent + '|  ascii="' + asciiDe(c.data) + '" hex=' + c.data.toString('hex').slice(0, 96));
}
return lines;
}
function collectUnknownGroups(obj, pathStr = 'target', stack = [], seen = new WeakSet(), depth = 0) {
const out = [];
if (!obj || typeof obj !== 'object' || depth > 18 || Buffer.isBuffer(obj) || obj instanceof Uint8Array) return out;
if (seen.has(obj)) return out;
seen.add(obj);
if (Array.isArray(obj)) { obj.forEach((x, i) => out.push(...collectUnknownGroups(x, pathStr + '[' + i + ']', stack, seen, depth + 1))); return out; }
if (Array.isArray(obj._unknown) && obj._unknown.length) {
const ctx = pathStr.split('.').pop().replace(/\[\d+\]$/, '') || 'root';
const tags = obj._unknown.map((e) => {
const raw = Buffer.isBuffer(e) || e instanceof Uint8Array ? Buffer.from(e) : null;
const data = raw || [e && e.data, e && e.value, e && e.bytes, e && e.buffer].map((x) => (x && (Buffer.isBuffer(x) || x instanceof Uint8Array) ? Buffer.from(x) : null)).find(Boolean) || null;
const wireType = raw ? 2 : (e && (e.wireType ?? e.type)) ?? null;
const tag = raw ? null : (e && (e.tag ?? e.fieldNumber ?? e.id)) ?? null;
const len = data ? data.length : (e && e.length) ?? null;
const varintValue = wireType === 0 ? formatVarintValue(e && e.value) : null;
const nested = data && data.length > 1 ? decodeRawProtobufTree(data, '      ', 'none', 1) : [];
return { tag: tag === null ? '?' : tag, name: tag !== null ? (protoTags('root').byId[tag] || '') : '', wireType, length: len, varintValue, hex: data ? data.toString('hex').slice(0, 512) : '', ascii: data ? asciiDe(data) : '', nestedProto: nested };
});
out.push({ path: pathStr, context: ctx, tags });
}
for (const [k, v] of Object.entries(obj)) if (k !== '_unknown' && v && typeof v === 'object') out.push(...collectUnknownGroups(v, pathStr + '.' + k, stack, seen, depth + 1));
return out;
}
module.exports = { PROTO_CONTEXT_TYPES, KNOWN_ROOT_TAGS, KNOWN_STICKER_TAGS, KNOWN_AUDIO_TAGS, tagsOf, protoTags, isProtoMessageInstance, formatVarintValue, decodeRawProtobufTree, collectUnknownGroups };
