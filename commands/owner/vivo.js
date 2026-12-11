"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.downloadMediaPayloadDetailed = exports.analyzeWebp = exports.WebpAnalysis = exports.unwrapMessageDeep = exports.runVivoSaveLadder = exports.extractContextInfoDeep = exports.deepFindMediaCandidates = exports.deepFindMedia = exports.WRAPPER_MESSAGE_KEYS = exports.tagsOf = exports.decodeRawProtobufTree = exports.KNOWN_STICKER_TAGS = exports.KNOWN_ROOT_TAGS = exports.KNOWN_AUDIO_TAGS = void 0;
exports.serializeRawBaileys = serializeRawBaileys;
exports.findSoundStickerInfo = findSoundStickerInfo;
exports.downloadMediaPayload = downloadMediaPayload;
exports.extractTextDeep = extractTextDeep;
exports.disassembleAnyMessage = disassembleAnyMessage;
exports.buildDeepReport = buildDeepReport;
const baileys_1 = require("@whiskeysockets/baileys");
const deco_1 = require("../../lib/vivo/deco");
const soundStickerCache_1 = require("../../lib/vivo/soundcache");
const sticker_1 = require("../../lib/vivo/sticker");
Object.defineProperty(exports, "WebpAnalysis", { enumerable: true, get: function () { return sticker_1.WebpAnalysis; } });
Object.defineProperty(exports, "analyzeWebp", { enumerable: true, get: function () { return sticker_1.analyzeWebp; } });
const vivoProto_1 = require("../../lib/vivo/proto");
const vivoSave_1 = require("../../lib/vivo/save");
var vivoProto_2 = require("../../lib/vivo/proto");
Object.defineProperty(exports, "KNOWN_AUDIO_TAGS", { enumerable: true, get: function () { return vivoProto_2.KNOWN_AUDIO_TAGS; } });
Object.defineProperty(exports, "KNOWN_ROOT_TAGS", { enumerable: true, get: function () { return vivoProto_2.KNOWN_ROOT_TAGS; } });
Object.defineProperty(exports, "KNOWN_STICKER_TAGS", { enumerable: true, get: function () { return vivoProto_2.KNOWN_STICKER_TAGS; } });
Object.defineProperty(exports, "decodeRawProtobufTree", { enumerable: true, get: function () { return vivoProto_2.decodeRawProtobufTree; } });
Object.defineProperty(exports, "tagsOf", { enumerable: true, get: function () { return vivoProto_2.tagsOf; } });
var vivoSave_2 = require("../../lib/vivo/save");
Object.defineProperty(exports, "WRAPPER_MESSAGE_KEYS", { enumerable: true, get: function () { return vivoSave_2.WRAPPER_MESSAGE_KEYS; } });
Object.defineProperty(exports, "deepFindMedia", { enumerable: true, get: function () { return vivoSave_2.deepFindMedia; } });
Object.defineProperty(exports, "deepFindMediaCandidates", { enumerable: true, get: function () { return vivoSave_2.deepFindMediaCandidates; } });
Object.defineProperty(exports, "extractContextInfoDeep", { enumerable: true, get: function () { return vivoSave_2.extractContextInfoDeep; } });
Object.defineProperty(exports, "runVivoSaveLadder", { enumerable: true, get: function () { return vivoSave_2.runVivoSaveLadder; } });
Object.defineProperty(exports, "unwrapMessageDeep", { enumerable: true, get: function () { return vivoSave_2.unwrapMessageDeep; } });
function serializeRawBaileys(obj) {
const seen = new WeakSet();
function clean(val, depth = 0) {
if (depth > 14)
return '[MaxDepth]';
if (val === null || val === undefined)
return val;
if (typeof val === 'bigint')
return val.toString();
if (typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean')
return val;
if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
const buf = Buffer.from(val);
if (buf.length <= 48) {
return `<Buffer ${buf.length}b: ${buf.toString('base64')}>`;
}
return `<Buffer ${buf.length} bytes>`;
}
if (typeof val === 'object') {
if (seen.has(val))
return '[Circular]';
seen.add(val);
if (typeof val.toNumber === 'function') {
try {
return val.toNumber();
}
catch (convErr) {
return `${String(val)} [toNumber error: ${convErr?.message || convErr}]`;
}
}
if (typeof val.low === 'number' && typeof val.high === 'number') {
return String(val);
}
if (Array.isArray(val)) {
return val.map((item) => clean(item, depth + 1));
}
const res = {};
for (const [k, v] of Object.entries(val)) {
res[k] = clean(v, depth + 1);
}
return res;
}
return String(val);
}
const cleaned = clean(obj);
return JSON.stringify(cleaned, null, 2);
}
function findSoundStickerInfo(obj, depth = 0) {
if (!obj || typeof obj !== 'object' || depth > 10)
return null;
for (const wrapperKey of ['soundStickerMessage', 'lottieStickerMessage']) {
const wrapped = obj[wrapperKey]?.message;
if (wrapped?.stickerMessage) {
const stk = wrapped.stickerMessage;
const aud = stk.audioMessage || wrapped.audioMessage;
if (aud) {
return { sticker: stk, audio: aud, path: `${wrapperKey}.message.stickerMessage` };
}
}
}
if (obj.stickerMessage?.audioMessage) {
return { sticker: obj.stickerMessage, audio: obj.stickerMessage.audioMessage, path: 'stickerMessage.audioMessage' };
}
if (obj.quotedMessage) {
const qSub = findSoundStickerInfo(obj.quotedMessage, depth + 1);
if (qSub)
return qSub;
}
for (const [k, v] of Object.entries(obj)) {
if (v && typeof v === 'object' && !Buffer.isBuffer(v) && !(v instanceof Uint8Array)) {
const sub = findSoundStickerInfo(v, depth + 1);
if (sub)
return sub;
}
}
return null;
}
function mediaUrlOf(payload) {
if (!payload || typeof payload !== 'object')
return null;
if (typeof payload.url === 'string' && payload.url.length > 0)
return payload.url;
if (typeof payload.directPath === 'string' && payload.directPath.startsWith('/')) {
return `https://mmg.whatsapp.net${payload.directPath}`;
}
return null;
}
async function downloadMediaPayload(payload, type, sock, msgKey) {
const attempts = [];
const errors = [];
if (!payload || typeof payload !== 'object') {
const cause = 'payload inválido o ausente';
attempts.push({
strategy: 'validación',
ok: false,
bytes: null,
httpStatus: null,
cause,
url: null,
durationMs: 0,
});
errors.push(`validación: ${cause}`);
return { buffer: null, attempts, errors };
}
const workingPayload = { ...payload };
if (!workingPayload.url && typeof workingPayload.directPath === 'string' && workingPayload.directPath.startsWith('/')) {
workingPayload.url = `https://mmg.whatsapp.net${workingPayload.directPath}`;
}
const mediaType = (type === 'sticker' || type === 'image' || type === 'video' || type === 'audio' || type === 'document')
? type
: 'sticker';
const url = mediaUrlOf(workingPayload);
let startedAt = Date.now();
try {
const buffer = await (0, vivoSave_1.withTimeout)((async () => {
const stream = await (0, baileys_1.downloadContentFromMessage)(workingPayload, mediaType);
let downloaded = Buffer.from([]);
for await (const chunk of stream) {
downloaded = Buffer.concat([downloaded, chunk]);
}
return downloaded;
})(), 30000, 'downloadContentFromMessage');
const ok = buffer.length > 0;
const cause = ok ? 'ok' : `stream vacío (fileLength declarado: ${workingPayload.fileLength ?? 'n/d'})`;
attempts.push({
strategy: 'downloadContentFromMessage (stream AES)',
ok,
bytes: buffer.length,
httpStatus: ok ? 200 : null,
cause,
url,
durationMs: Date.now() - startedAt,
});
if (ok)
return { buffer, attempts, errors };
errors.push(`downloadContentFromMessage: ${cause}`);
}
catch (err) {
const httpStatus = (0, vivoSave_1.extractHttpStatus)(err);
const cause = (0, vivoSave_1.describeError)(err);
attempts.push({
strategy: 'downloadContentFromMessage (stream AES)',
ok: false,
bytes: null,
httpStatus,
cause,
url,
durationMs: Date.now() - startedAt,
});
errors.push(`downloadContentFromMessage: ${cause}`);
}
startedAt = Date.now();
try {
const fakeMsg = { message: {} };
if (msgKey && typeof msgKey === 'object' && msgKey.id && msgKey.remoteJid) {
fakeMsg.key = msgKey;
}
if (mediaType === 'sticker')
fakeMsg.message.stickerMessage = workingPayload;
else if (mediaType === 'image')
fakeMsg.message.imageMessage = workingPayload;
else if (mediaType === 'video')
fakeMsg.message.videoMessage = workingPayload;
else if (mediaType === 'audio')
fakeMsg.message.audioMessage = workingPayload;
else
fakeMsg.message.documentMessage = workingPayload;
const dlCtx = fakeMsg.key && sock?.updateMediaMessage
? { reuploadRequest: sock.updateMediaMessage, logger: sock?.logger }
: undefined;
const rawBuffer = await (0, vivoSave_1.withTimeout)((0, baileys_1.downloadMediaMessage)(fakeMsg, 'buffer', {}, dlCtx), 30000, 'downloadMediaMessage');
const buffer = Buffer.isBuffer(rawBuffer)
? rawBuffer
: (rawBuffer ? Buffer.from(rawBuffer) : Buffer.from([]));
const ok = buffer.length > 0;
const cause = ok ? 'ok' : `buffer vacío (fileLength declarado: ${workingPayload.fileLength ?? 'n/d'})`;
attempts.push({
strategy: 'downloadMediaMessage (buffer Baileys)',
ok,
bytes: buffer.length,
httpStatus: ok ? 200 : null,
cause,
url,
durationMs: Date.now() - startedAt,
});
if (ok)
return { buffer, attempts, errors };
errors.push(`downloadMediaMessage: ${cause}`);
}
catch (err) {
const httpStatus = (0, vivoSave_1.extractHttpStatus)(err);
const cause = (0, vivoSave_1.describeError)(err);
attempts.push({
strategy: 'downloadMediaMessage (buffer Baileys)',
ok: false,
bytes: null,
httpStatus,
cause,
url,
durationMs: Date.now() - startedAt,
});
errors.push(`downloadMediaMessage: ${cause}`);
}
return { buffer: null, attempts, errors };
}
exports.downloadMediaPayloadDetailed = downloadMediaPayload;
function extractTextDeep(obj, depth = 0) {
if (!obj || depth > 8)
return null;
if (typeof obj === 'string')
return obj.trim() || null;
if (typeof obj !== 'object')
return null;
if (typeof obj.conversation === 'string' && obj.conversation.trim()) {
return obj.conversation.trim();
}
if (typeof obj.extendedTextMessage?.text === 'string' && obj.extendedTextMessage.text.trim()) {
return obj.extendedTextMessage.text.trim();
}
if (typeof obj.body?.text === 'string' && obj.body.text.trim()) {
return obj.body.text.trim();
}
if (typeof obj.caption === 'string' && obj.caption.trim()) {
return obj.caption.trim();
}
if (obj.protocolMessage?.editedMessage) {
const editedText = extractTextDeep(obj.protocolMessage.editedMessage, depth + 1);
if (editedText)
return editedText;
}
if (typeof obj.selectedDisplayText === 'string' && obj.selectedDisplayText.trim()) {
return obj.selectedDisplayText.trim();
}
if (typeof obj.selectedButtonId === 'string' && obj.selectedButtonId.trim()) {
return obj.selectedButtonId.trim();
}
if (typeof obj.title === 'string' && obj.title.trim()) {
return obj.title.trim();
}
for (const [k, v] of Object.entries(obj)) {
if (k === 'contextInfo')
continue;
if (v && typeof v === 'object' && !Buffer.isBuffer(v)) {
const res = extractTextDeep(v, depth + 1);
if (res)
return res;
}
}
return null;
}
function disassembleAnyMessage(target) {
if (!target || typeof target !== 'object')
return null;
const foundMedia = (0, vivoSave_1.deepFindMedia)(target);
if (foundMedia) {
return {
type: 'media',
mediaType: foundMedia.type,
mediaPayload: foundMedia.payload,
};
}
const unwrapped = (0, vivoSave_1.unwrapMessageDeep)(target);
if (unwrapped.contactMessage?.vcard || target.contactMessage?.vcard) {
return {
type: 'contact',
contactPayload: unwrapped.contactMessage || target.contactMessage,
};
}
if (unwrapped.contactsArrayMessage?.contacts || target.contactsArrayMessage?.contacts) {
return {
type: 'contact',
contactPayload: unwrapped.contactsArrayMessage || target.contactsArrayMessage,
};
}
if (unwrapped.locationMessage || unwrapped.liveLocationMessage || target.locationMessage || target.liveLocationMessage) {
return {
type: 'location',
locationPayload: unwrapped.locationMessage || unwrapped.liveLocationMessage || target.locationMessage || target.liveLocationMessage,
};
}
const poll = unwrapped.pollCreationMessage || unwrapped.pollCreationMessageV2 || unwrapped.pollCreationMessageV3 ||
target.pollCreationMessage || target.pollCreationMessageV2 || target.pollCreationMessageV3;
if (poll) {
return {
type: 'poll',
pollPayload: poll,
};
}
const text = extractTextDeep(unwrapped) || extractTextDeep(target);
if (text) {
return {
type: 'text',
text,
};
}
return null;
}
const WRAPPER_LIKE_KEYS = new Set([
...vivoSave_1.WRAPPER_MESSAGE_KEYS,
'messageContextInfo',
'protocolMessage',
'quotedMessage',
'futureProofMessage',
'sendPaymentMessage',
'requestPaymentMessage',
]);
function findTagIdForField(fieldName) {
for (const entry of vivoProto_1.PROTO_CONTEXT_TYPES) {
const id = (0, vivoProto_1.protoTags)(entry.context).byName[fieldName];
if (id !== undefined)
return { context: entry.context, id };
}
return null;
}
function messageContentTypeOf(obj) {
if (!obj || typeof obj !== 'object')
return '(n/d)';
try {
const contentType = (0, baileys_1.getContentType)(obj);
if (contentType)
return contentType;
}
catch (err) {
console.warn(`[Vivo] getContentType falló: ${err?.message || err}`);
}
if (typeof obj.conversation === 'string')
return 'conversation';
const keys = Object.keys(obj).filter((key) => key !== '_unknown');
const contentKey = keys.find((key) => key !== 'messageContextInfo' &&
key !== 'senderKeyDistributionMessage' &&
(key.endsWith('Message') || key === 'conversation'));
return contentKey || keys[0] || '(vacío)';
}
function collectWrapperChain(message) {
const steps = [];
let current = message;
let currentPath = 'message';
for (let depth = 0; depth < 20 && current && typeof current === 'object'; depth++) {
const keys = Object.keys(current).filter((key) => key !== '_unknown');
const next = (0, vivoSave_1.resolveNextWrapperChild)(current);
const wrapperKey = next?.wrapperKey || null;
const tagId = wrapperKey ? ((0, vivoProto_1.protoTags)('root').byName[wrapperKey] ?? null) : null;
const contentType = messageContentTypeOf(current);
const rawPropType = typeof current.type !== 'undefined' ? String(current.type) : null;
const mTypeLabel = rawPropType ? `${contentType} (.type=${rawPropType})` : contentType;
steps.push({
depth,
path: currentPath,
keys,
wrapperKey,
tagId,
contentType,
rawType: mTypeLabel,
hasChild: Boolean(next),
});
if (!next)
break;
current = next.child;
currentPath += `.${next.childSubpath}`;
}
return steps;
}
function findWrapperKeysDeep(obj, pathStr = 'message', out = [], seen = new WeakSet(), depth = 0) {
if (!obj || typeof obj !== 'object' || depth > 18)
return out;
if (seen.has(obj))
return out;
seen.add(obj);
if (Array.isArray(obj)) {
obj.forEach((item, index) => findWrapperKeysDeep(item, `${pathStr}[${index}]`, out, seen, depth + 1));
return out;
}
for (const [key, value] of Object.entries(obj)) {
if (WRAPPER_LIKE_KEYS.has(key) && value && typeof value === 'object') {
const tag = findTagIdForField(key);
out.push({
path: `${pathStr}.${key}`,
key,
hasMessage: Boolean(value.message || value.editedMessage || value.noteMessage),
tagId: tag?.id ?? null,
tagContext: tag?.context ?? null,
});
}
if (value && typeof value === 'object' && !Buffer.isBuffer(value) && !(value instanceof Uint8Array)) {
findWrapperKeysDeep(value, `${pathStr}.${key}`, out, seen, depth + 1);
}
}
return out;
}
function hasFieldAnywhere(obj, fieldName, seen = new WeakSet(), depth = 0) {
if (!obj || typeof obj !== 'object' || depth > 18)
return false;
if (seen.has(obj))
return false;
seen.add(obj);
const val = obj[fieldName];
if (val !== undefined && val !== null) {
if (typeof val === 'string' && val.length > 0)
return true;
if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
if (val.length > 0)
return true;
}
else if (typeof val === 'object' && Object.keys(val).length > 0) {
return true;
}
}
for (const [k, child] of Object.entries(obj)) {
if (k === '_unknown')
continue;
if (child && typeof child === 'object' && !Buffer.isBuffer(child) && !(child instanceof Uint8Array)) {
if (hasFieldAnywhere(child, fieldName, seen, depth + 1))
return true;
}
}
return false;
}
function formatPresence(field, value) {
if (value === undefined || value === null)
return 'AUSENTE';
if (typeof value === 'string') {
if (value.length === 0)
return 'AUSENTE';
if (field === 'caption') {
return `PRESENTE (${value.length} chars): ${JSON.stringify(value.slice(0, 300))}`;
}
if (field === 'url' || field === 'directPath' || field === 'thumbnailDirectPath' || field === 'staticUrl') {
return `PRESENTE (${value.length} chars): ${value.slice(0, 160)}`;
}
if (field === 'mediaKey' || field.includes('Sha')) {
return `PRESENTE (${value.length} chars): ${value}`;
}
return `PRESENTE (${value.length} chars): ${value.slice(0, 100)}`;
}
if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
const buffer = Buffer.from(value);
if (buffer.length === 0)
return 'AUSENTE';
if (field.includes('Sha') || field === 'mediaKey') {
return `PRESENTE (${buffer.length}b base64 ${buffer.toString('base64').slice(0, 32)}...)`;
}
return `PRESENTE (${buffer.length} bytes)`;
}
if (Array.isArray(value))
return value.length > 0 ? `PRESENTE (${value.length} items)` : 'AUSENTE';
if (typeof value === 'number' || typeof value === 'boolean')
return `PRESENTE: ${String(value)}`;
if (typeof value === 'object') {
if (typeof value.low === 'number' && typeof value.high === 'number') {
return `PRESENTE: ${(0, vivoProto_1.formatVarintValue)(value)}`;
}
const keys = Object.keys(value);
return keys.length > 0 ? `PRESENTE (objeto: ${keys.join(', ')})` : 'AUSENTE';
}
return `PRESENTE: ${String(value).slice(0, 100)}`;
}
const MEDIA_MATRIX_FIELDS = [
'url',
'directPath',
'mediaKey',
'fileSha256',
'fileEncSha256',
'mimetype',
'fileLength',
'viewOnce',
'caption',
'mediaKeyTimestamp',
'mediaKeyDomain',
'seconds',
'ptt',
'isAnimated',
'isAvatar',
'isAiSticker',
'isLottie',
'jpegThumbnail',
'pngThumbnail',
'firstFrameLength',
'firstFrameSidecar',
'waveform',
'streamingSidecar',
'thumbnailDirectPath',
'thumbnailSha256',
'thumbnailEncSha256',
];
async function probeMediaHttp(url, timeoutMs = 12000) {
if (!url)
return { status: null, cause: 'sin url ni directPath descargable', durationMs: 0 };
const startedAt = Date.now();
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), timeoutMs);
try {
const response = await fetch(url, { method: 'HEAD', signal: controller.signal });
return {
status: response.status,
cause: `HEAD ${response.status} ${response.statusText || ''}`.trim(),
durationMs: Date.now() - startedAt,
};
}
catch (err) {
return { status: (0, vivoSave_1.extractHttpStatus)(err), cause: (0, vivoSave_1.describeError)(err), durationMs: Date.now() - startedAt };
}
finally {
clearTimeout(timer);
}
}
async function buildDeepReport(ctx, msg, ctxInfo) {
const lines = [];
const stanzaId = ctxInfo?.stanzaId || ctxInfo?.quotedMessage?.key?.id || null;
const quoted = ctxInfo?.quotedMessage || null;
const target = quoted || msg?.message || msg;
const source = quoted ? 'contextInfo.quotedMessage (puede ser el placeholder de WhatsApp)' : 'mensaje propio / sin cita';
const allNodes = (0, vivoSave_1.collectMediaNodes)(target);
const quotedNodes = quoted && quoted !== target ? (0, vivoSave_1.collectMediaNodes)(quoted) : [];
const candidates = (0, vivoSave_1.deepFindMediaCandidates)(target);
const quotedCandidates = quoted && quoted !== target ? (0, vivoSave_1.deepFindMediaCandidates)(quoted) : [];
const chosen = candidates[0] || null;
const chosenPayload = chosen?.payload || allNodes[0]?.payload || null;
const chosenType = chosen?.type || allNodes[0]?.type || 'document';
const selectionReason = chosen
? (chosen.underQuoted
? 'primer candidato disponible; TODOS los candidatos están bajo contextInfo/quotedMessage'
: 'primer candidato fuera de contextInfo/quotedMessage (los del citado quedan después)')
: (allNodes.length > 0
? 'no hay candidatos con llaves ni metadatos completos; se usa el primer nodo media detectado'
: 'sin candidatos ni nodos media');
const wrapperChain = collectWrapperChain(target);
const wrapperHits = findWrapperKeysDeep(target);
const quotedWrapperChain = quoted && quoted !== target ? collectWrapperChain(quoted) : [];
const quotedWrapperHits = quoted && quoted !== target ? findWrapperKeysDeep(quoted) : [];
const targetWrapperKey = wrapperChain.find((step) => step.wrapperKey)?.wrapperKey || '(ninguna)';
const quotedWrapperKey = quotedWrapperChain.find((step) => step.wrapperKey)?.wrapperKey || '(ninguna)';
const hasAnyMediaKey = hasFieldAnywhere(target, 'mediaKey') ||
(quoted && quoted !== target ? hasFieldAnywhere(quoted, 'mediaKey') : false) ||
(msg ? hasFieldAnywhere(msg, 'mediaKey') : false);
const hasAnyDirectPath = hasFieldAnywhere(target, 'directPath') ||
(quoted && quoted !== target ? hasFieldAnywhere(quoted, 'directPath') : false) ||
(msg ? hasFieldAnywhere(msg, 'directPath') : false);
lines.push('════════════════════════════════════════════════════════════');
lines.push(' VIVO DEEP • INSPECCIÓN FORENSE DE MENSAJE VER-UNA-VEZ');
lines.push('════════════════════════════════════════════════════════════');
lines.push(`Generado:        ${new Date().toISOString()}`);
lines.push(`Bot:             ${ctx.botId}`);
lines.push(`Chat:            ${ctx.chatJid}`);
lines.push(`Remitente:       ${ctx.senderJid}`);
lines.push(`Prefijo:         ${ctx.prefix || '(n/d)'}`);
lines.push(`Stanza citado:   ${stanzaId || '(no detectado)'}`);
lines.push(`Fuente objetivo: ${source}`);
lines.push(`Wrapper key obj: ${targetWrapperKey}`);
if (quoted && quoted !== target)
lines.push(`Wrapper key cit: ${quotedWrapperKey}`);
lines.push(`Key isViewOnce:  ${msg?.key?.isViewOnce ? 'SÍ' : 'NO'} | stubType: ${msg?.messageStubType ?? '(n/d)'}`);
if (Array.isArray(msg?.messageStubParameters) && msg.messageStubParameters.length > 0) {
lines.push(`Stub params:     ${JSON.stringify(msg.messageStubParameters)}`);
}
lines.push(`Global keys:     mediaKey=${hasAnyMediaKey ? 'SÍ' : 'NO'} | directPath=${hasAnyDirectPath ? 'SÍ' : 'NO'} (en todos los niveles)`);
if (!hasAnyMediaKey && !hasAnyDirectPath) {
lines.push('ALERTA KEYS:     No se encontró mediaKey ni directPath en ningún nivel; revisar volcado completo de _unknown en sección 6.');
}
lines.push(`QuotedMessage:   ${quoted ? `SÍ (keys: ${Object.keys(quoted).join(', ')})` : 'NO'}`);
lines.push(`Objetivo keys:   ${target && typeof target === 'object' ? Object.keys(target).join(', ') : '(no es objeto)'}`);
lines.push('');
lines.push('── 1. TRAZA DE WRAPPERS ─────────────────────────────────────');
const printWrapperChain = (chain, label) => {
lines.push(`[${label}]`);
if (chain.length === 0) {
lines.push('  (sin cadena de wrappers)');
return;
}
for (const step of chain) {
lines.push(`  [paso ${step.depth}] ${step.path}`);
lines.push(`    keys: ${step.keys.join(', ') || '(vacío)'}`);
lines.push(`    tipo (m.type): ${step.rawType} | contenido: ${step.contentType}`);
lines.push(`    nodo hijo: ${step.hasChild ? `SÍ → \`${step.wrapperKey}\`.message` : 'NO (nivel final)'}`);
if (step.wrapperKey) {
lines.push(`    wrapper exacto: \`${step.wrapperKey}\`${step.tagId !== null ? ` (Message tag ${step.tagId})` : ''}`);
}
else {
lines.push('    wrapper exacto: (ninguno; el contenido final está en este nivel)');
}
}
};
printWrapperChain(wrapperChain, 'objetivo');
if (quotedWrapperChain.length > 0)
printWrapperChain(quotedWrapperChain, 'citado/placeholder');
const printWrapperHits = (hits, label) => {
if (hits.length === 0)
return;
lines.push(`  Claves tipo wrapper detectadas (${label}):`);
for (const hit of hits) {
lines.push(`  - \`${hit.key}\` en ${hit.path}${hit.tagId !== null ? ` (tag ${hit.tagId}${hit.tagContext ? ` / ${hit.tagContext}` : ''})` : ''} | .message=${hit.hasMessage ? 'SÍ' : 'NO'}`);
}
};
printWrapperHits(wrapperHits, 'objetivo');
printWrapperHits(quotedWrapperHits, 'citado/placeholder');
lines.push('');
lines.push('── 2. NODOS MEDIA DETECTADOS ────────────────────────────────');
if (allNodes.length === 0) {
lines.push('NO HAY NODO MEDIA en el objetivo. Se listan igualmente los wrappers de la sección 1.');
}
else {
allNodes.forEach((node, index) => {
lines.push(`[${index}] ${node.kind.toUpperCase()} path=${node.path} bajoQuoted=${node.underQuoted ? 'SÍ' : 'NO'}`);
lines.push(`    mediaKey=${node.payload?.mediaKey ? 'PRESENTE' : 'AUSENTE'} directPath=${node.payload?.directPath ? 'PRESENTE' : 'AUSENTE'} url=${node.payload?.url ? 'PRESENTE' : 'AUSENTE'} mimetype=${node.payload?.mimetype || '(n/d)'}`);
});
}
if (quotedNodes.length > 0) {
lines.push('[nodos en citado/placeholder]');
quotedNodes.forEach((node, index) => {
lines.push(`[q${index}] ${node.kind.toUpperCase()} path=${node.path} bajoQuoted=${node.underQuoted ? 'SÍ' : 'NO'}`);
lines.push(`    mediaKey=${node.payload?.mediaKey ? 'PRESENTE' : 'AUSENTE'} directPath=${node.payload?.directPath ? 'PRESENTE' : 'AUSENTE'} url=${node.payload?.url ? 'PRESENTE' : 'AUSENTE'} mimetype=${node.payload?.mimetype || '(n/d)'}`);
});
}
lines.push('');
lines.push('── 3. MATRIZ DEL NODO MEDIA FINAL (PRESENTE/AUSENTE) ────────');
if (!chosenPayload) {
lines.push('Sin nodo media final: no hay campos que matrixar.');
}
else {
lines.push(`Elegido: tipo=${chosenType} path=${chosen?.path || allNodes[0]?.path || '(n/d)'} bajoQuoted=${chosen?.underQuoted ? 'SÍ' : 'NO'}`);
lines.push(`Motivo de elección: ${selectionReason}`);
for (const field of MEDIA_MATRIX_FIELDS) {
lines.push(`  ${field.padEnd(20)} ${formatPresence(field, chosenPayload[field])}`);
}
const unkCount = Array.isArray(chosenPayload._unknown) ? chosenPayload._unknown.length : 0;
lines.push(`  ${'_unknown'.padEnd(20)} ${unkCount > 0 ? `PRESENTE (${unkCount} tags)` : 'AUSENTE'}`);
}
lines.push('');
lines.push('── 4. CANDIDATOS deepFindMedia (fuera de quoted primero) ────');
const printCandidates = (list, label) => {
if (list.length === 0) {
lines.push(`[${label}] (sin candidatos multimedia)`);
return;
}
list.forEach((candidate, index) => {
const isChosen = label === 'objetivo' && candidate === chosen;
const prefix = isChosen ? '[0] ELEGIDO' : `[${index}]`;
lines.push(`${prefix} origen=${label} tipo=${candidate.type} path=${candidate.path} bajoQuoted=${candidate.underQuoted ? 'SÍ' : 'NO'}`);
lines.push(`       mediaKey=${candidate.payload?.mediaKey ? 'PRESENTE' : 'AUSENTE'} directPath=${candidate.payload?.directPath ? 'PRESENTE' : 'AUSENTE'} url=${candidate.payload?.url ? 'PRESENTE' : 'AUSENTE'} mimetype=${candidate.payload?.mimetype || '(n/d)'}`);
});
};
printCandidates(candidates, 'objetivo');
if (quotedCandidates.length > 0)
printCandidates(quotedCandidates, 'citado');
if (candidates.length === 0 && quotedCandidates.length === 0) {
lines.push('(sin candidatos en objetivo ni en citado)');
}
lines.push('');
lines.push('── 5. INTENTOS DE DESCARGA ──────────────────────────────────');
if (!chosenPayload) {
lines.push('No se intentó descarga: no hay nodo media.');
}
else if (!chosenPayload.mediaKey && !chosenPayload.directPath && !chosenPayload.url) {
lines.push('No se intentó descarga: el nodo elegido NO tiene mediaKey, directPath ni url.');
lines.push('Se vuelca _unknown completo en la sección 6 para inspección manual.');
}
else {
const chosenMsgKey = stanzaId ? { remoteJid: ctx.chatJid, id: stanzaId, participant: ctxInfo?.participant } : msg?.key;
const download = await downloadMediaPayload(chosenPayload, chosenType, ctx.sock, chosenMsgKey);
download.attempts.forEach((attempt, index) => {
lines.push(`[${index + 1}] ${attempt.strategy}`);
lines.push(`    ok=${attempt.ok ? 'SÍ' : 'NO'} HTTP=${attempt.httpStatus ?? 'n/d'} bytes=${attempt.bytes ?? 'n/d'} duración=${attempt.durationMs}ms`);
lines.push(`    causa=${attempt.cause}`);
lines.push(`    url=${attempt.url || '(n/d)'}`);
});
lines.push(`Buffer final: ${download.buffer ? `${download.buffer.length} bytes` : 'null (ningún intento produjo bytes)'}`);
if (download.errors.length > 0) {
lines.push(`Errores acumulados: ${download.errors.join(' | ')}`);
}
const probe = await probeMediaHttp(mediaUrlOf(chosenPayload));
lines.push(`[HTTP] HEAD diagnóstico: status=${probe.status ?? 'n/d'} duración=${probe.durationMs}ms causa=${probe.cause}`);
}
lines.push('');
lines.push('── 6. _unknown (HEX TAG POR TAG) ────────────────────────────');
const unknownSeen = new WeakSet();
const unknownGroups = [
...(0, vivoProto_1.collectUnknownGroups)(target, 'target.message', [], unknownSeen),
...(quoted && quoted !== target ? (0, vivoProto_1.collectUnknownGroups)(quoted, 'quotedMessage', [], unknownSeen) : []),
...(msg && msg !== target && msg?.message !== target ? (0, vivoProto_1.collectUnknownGroups)(msg, 'rawMessage', [], unknownSeen) : []),
];
if (unknownGroups.length === 0) {
lines.push('(sin campos _unknown en objetivo, citado ni envoltorio)');
}
else {
unknownGroups.forEach((group, groupIndex) => {
lines.push(`[grupo ${groupIndex}] path=${group.path} contexto=${group.context} tags=${group.tags.length}`);
group.tags.forEach((tag) => {
lines.push(`  tag=${tag.tag}${tag.name ? ` (${tag.name})` : ''} wireType=${tag.wireType} length=${tag.length ?? 'n/d'}`);
if (tag.varintValue !== null)
lines.push(`    varint=${tag.varintValue}`);
lines.push(`    hex=${tag.hex}`);
if (tag.ascii.trim().length > 0)
lines.push(`    ascii="${tag.ascii}"`);
if (tag.nestedProto.length > 0) {
lines.push('    nestedProto:');
lines.push(...tag.nestedProto);
}
});
});
}
lines.push('');
lines.push('── 7. VOLCADO COMPLETO DEL OBJETIVO ─────────────────────────');
lines.push(serializeRawBaileys(target));
if (quoted && quoted !== target) {
lines.push('');
lines.push('── 8. VOLCADO COMPLETO DEL QUOTED (PLACEHOLDER) ─────────────');
lines.push(serializeRawBaileys(quoted));
}
if (ctxInfo && quoted !== target) {
const ctxMeta = { ...ctxInfo, quotedMessage: quoted ? '[ver sección 8]' : undefined };
lines.push('');
lines.push('── 9. CONTEXTINFO DEL MENSAJE CITANTE ───────────────────────');
lines.push(serializeRawBaileys(ctxMeta));
}
return lines.join('\n');
}
const vivoCommand = {
name: 'vivo',
aliases: [
'desbaratar',
'raw',
'proto',
'dump',
'msgcode',
'dsm',
],
category: 'tools',
description: 'Inspecciona y decodifica la estructura interna y tags Protobuf de cualquier mensaje de WhatsApp.',
execute: async (ctx) => {
const { sock, chatJid: from, rawMessage: msg, args } = ctx;
try {
const ctxInfo = (0, vivoSave_1.extractContextInfoDeep)(msg);
const mode = (args[0] || '').toLowerCase().trim();
const quoted = ctxInfo?.quotedMessage;
let targetData;
if (mode === 'full' || mode === 'raw' || mode === 'todo') {
targetData = msg;
}
else if (mode === 'q' || mode === 'quote' || mode === 'quoted') {
targetData = quoted || msg?.message || msg;
}
else if (quoted) {
targetData = quoted;
}
else if (msg?.message) {
targetData = msg.message;
}
else {
targetData = msg;
}
if (mode === 'save' || mode === 'bajar') {
return await (0, vivoSave_1.executeVivoSave)(ctx);
}
if (mode === 'deep' || mode === 'fondo' || mode === 'forense') {
const report = await buildDeepReport(ctx, msg, ctxInfo);
const rawId = String(ctxInfo?.stanzaId || msg?.key?.id || Date.now()).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'msg';
const fileName = `vivo_deep_${rawId}.txt`;
await sock.sendMessage(from, {
document: Buffer.from(report, 'utf8'),
mimetype: 'text/plain',
fileName,
caption: `🔎 *VIVO DEEP*\n📎 ${fileName}\n📄 ${report.length.toLocaleString()} caracteres`,
}, { quoted: msg });
return;
}
if (mode === 'audio' || mode === 'sound' || mode === 'extract' || mode === 'extraer') {
const stanzaId = ctxInfo?.stanzaId || ctxInfo?.quotedMessage?.key?.id || null;
let soundInfo = findSoundStickerInfo(targetData) || findSoundStickerInfo(msg);
let audioBuf = null;
let audioMime = 'audio/ogg; codecs=opus';
if (!soundInfo?.audio && stanzaId) {
const quotedStkSha = targetData?.stickerMessage?.fileSha256 || quoted?.stickerMessage?.fileSha256 || null;
const storedAudio = await (0, soundStickerCache_1.getSoundStickerAudioFromStore)(String(stanzaId), quotedStkSha, sock);
if (storedAudio?.audioBuffer?.length) {
audioBuf = storedAudio.audioBuffer;
}
}
if (!audioBuf) {
if (!soundInfo || !soundInfo.audio) {
return await ctx.reply(deco_1.Deco.header('VIVO • EXTRAER AUDIO') + '\n' +
deco_1.Deco.usageError('No se detectó ningún sticker con audio en el mensaje citado. Cita un Sound Sticker para extraer su audio.', ['vivo audio'], ctx.prefix));
}
const audioPayload = { ...soundInfo.audio };
if (!audioPayload.url && typeof audioPayload.directPath === 'string') {
audioPayload.url = `https://mmg.whatsapp.net${audioPayload.directPath}`;
}
if (audioPayload.mimetype)
audioMime = audioPayload.mimetype;
const dlAudio = await downloadMediaPayload(audioPayload, 'audio', sock, stanzaId ? { remoteJid: from, id: stanzaId } : undefined);
if (dlAudio.buffer && dlAudio.buffer.length > 0) {
audioBuf = dlAudio.buffer;
}
else if (stanzaId) {
const storedFallback = await (0, soundStickerCache_1.getSoundStickerAudioFromStore)(String(stanzaId), soundInfo.sticker?.fileSha256, sock);
if (storedFallback?.audioBuffer?.length)
audioBuf = storedFallback.audioBuffer;
}
}
if (!audioBuf || audioBuf.length === 0) {
return await ctx.reply(deco_1.Deco.header('VIVO • EXTRAER AUDIO') + '\n' +
deco_1.Deco.errorLine('No se pudo descargar la pista de audio del sticker desde los servidores de WhatsApp.'));
}
await sock.sendMessage(from, {
audio: audioBuf,
mimetype: audioMime,
ptt: true,
}, { quoted: msg });
return;
}
if (mode === 'proto' || mode === 'wire' || mode === 'bytes' || mode === 'bin') {
let wireBuf = null;
let encodeNote = '';
const candidate = targetData?.message || targetData;
const unknownGroups = (0, vivoProto_1.collectUnknownGroups)(candidate, 'target');
try {
if ((0, vivoProto_1.isProtoMessageInstance)(candidate)) {
const encoded = baileys_1.proto.Message.encode(candidate).finish();
wireBuf = encoded ? Buffer.from(encoded) : Buffer.alloc(0);
encodeNote = wireBuf.length > 0
? 'Codificación directa de proto.Message (sin fromObject, sin pérdida de campos).'
: 'proto.Message.encode devolvió 0 bytes.';
}
else {
const protoMsg = baileys_1.proto.Message.fromObject(candidate);
const encoded = baileys_1.proto.Message.encode(protoMsg).finish();
wireBuf = encoded ? Buffer.from(encoded) : Buffer.alloc(0);
encodeNote = wireBuf.length > 0
? 'Aviso: el objetivo no era instancia de proto.Message; se usó proto.Message.fromObject(...). Los campos no mapeados por Baileys (incluido _unknown) se pierden en la re-codificación.'
: 'proto.Message.fromObject(...) + encode devolvió 0 bytes.';
}
}
catch (err) {
encodeNote = `Error al codificar Protobuf: ${err?.message || err}`;
}
if ((!wireBuf || wireBuf.length === 0) && unknownGroups.length === 0) {
return await ctx.reply(deco_1.Deco.header('VIVO • PROTOBUF') + '\n' +
deco_1.Deco.errorLine('No se pudo convertir el mensaje en un buffer Protobuf binario para decodificar.') + '\n' +
deco_1.Deco.quote(encodeNote || 'Sin detalle de codificación.'));
}
const treeLines = wireBuf && wireBuf.length > 0 ? (0, vivoProto_1.decodeRawProtobufTree)(wireBuf, '', 'root') : [];
if (unknownGroups.length > 0) {
treeLines.push('');
treeLines.push('── _unknown capturados durante el decode (no re-serializados por WAProto.encode) ──');
for (const group of unknownGroups) {
treeLines.push(`[${group.path} | contexto=${group.context}]`);
for (const tag of group.tags) {
treeLines.push(`├─ Tag ${tag.tag}${tag.name ? ` (${tag.name})` : ''} [wireType=${tag.wireType}, len=${tag.length ?? 'n/d'}]`);
if (tag.varintValue !== null)
treeLines.push(`│  varint: ${tag.varintValue}`);
treeLines.push(`│  hex: 0x${tag.hex}`);
if (tag.ascii.trim().length > 0)
treeLines.push(`│  ascii: "${tag.ascii}"`);
if (tag.nestedProto.length > 0) {
treeLines.push('│  nestedProto:');
treeLines.push(...tag.nestedProto);
}
}
}
}
const treeText = treeLines.join('\n');
let replyText = deco_1.Deco.header('VIVO • DECODIFICADOR PROTOBUF') + '\n';
replyText += deco_1.Deco.item(`Longitud binaria: *${(wireBuf?.length || 0).toLocaleString()} bytes*`) + '\n';
replyText += deco_1.Deco.item(`Tags analizados: *${treeLines.length} líneas*`) + '\n';
if (encodeNote)
replyText += deco_1.Deco.quote(encodeNote) + '\n';
replyText += '\n';
if (treeText.length <= 3200) {
replyText += '```\n' + treeText + '\n```';
return await sock.sendMessage(from, { text: replyText }, { quoted: msg });
}
else {
replyText += '```\n' + treeText.slice(0, 2800) + '\n\n... [Truncado. Ver archivo adjunto]\n```';
await sock.sendMessage(from, { text: replyText }, { quoted: msg });
return await sock.sendMessage(from, {
document: Buffer.from(treeText, 'utf8'),
mimetype: 'text/plain',
fileName: 'protobuf_wire_tree.txt',
}, { quoted: msg });
}
}
const soundInfo = findSoundStickerInfo(targetData) || findSoundStickerInfo(msg);
let specialHeader = '';
if (soundInfo) {
const stk = soundInfo.sticker;
const aud = soundInfo.audio;
const stkKb = stk?.fileLength ? (Number(stk.fileLength) / 1024).toFixed(2) : 'Desc.';
const audKb = aud?.fileLength ? (Number(aud.fileLength) / 1024).toFixed(2) : 'Desc.';
const durSec = aud?.seconds ? Number(aud.seconds).toFixed(1) : 'Desc.';
specialHeader += deco_1.Deco.header('VIVO • SOUND STICKER DETECTADO') + '\n';
specialHeader += deco_1.Deco.item(`🎵 *WhatsApp Native Sound Sticker*`) + '\n';
specialHeader += deco_1.Deco.item(`📦 *Ubicación:* \`${soundInfo.path}\``) + '\n';
specialHeader += `\n> 🖼️ *Sticker WebP:*\n`;
specialHeader += `> ☐ *Mime:* ${stk.mimetype || 'image/webp'}\n`;
specialHeader += `> ☐ *Animado:* ${stk.isAnimated ? 'Sí' : 'No'}\n`;
if (stk.firstFrameLength)
specialHeader += `> ☐ *Primer Frame:* ${Number(stk.firstFrameLength).toLocaleString()} bytes\n`;
specialHeader += `> ☐ *Peso:* ${stkKb} KB\n`;
if (stk.directPath)
specialHeader += `> ☐ *DirectPath:* \`${stk.directPath.slice(0, 35)}...\`\n`;
specialHeader += `\n> 🔊 *Audio Opus Integrado (Tag 26):*\n`;
specialHeader += `> ☐ *Mime:* ${aud.mimetype || 'audio/ogg; codecs=opus'}\n`;
specialHeader += `> ☐ *Duración:* ${durSec} seg\n`;
specialHeader += `> ☐ *Peso Audio:* ${audKb} KB\n`;
if (aud.directPath)
specialHeader += `> ☐ *DirectPath:* \`${aud.directPath.slice(0, 35)}...\`\n`;
specialHeader += `\n> 💡 *Comandos disponibles:*\n`;
specialHeader += `> ☐ \`${ctx.prefix}vivo audio\` ➔ Extrae y reproduce el audio oculto\n`;
specialHeader += `> ☐ \`${ctx.prefix}vivo proto\` ➔ Inspecciona el árbol binario de Protobuf\n\n`;
}
else if (targetData?._unknown && Array.isArray(targetData._unknown) && targetData._unknown.length > 0) {
specialHeader += deco_1.Deco.header('VIVO • TAGS PROTOBUF DESCONOCIDOS') + '\n';
specialHeader += deco_1.Deco.item(`⚠️ *Tags Protobuf no mapeados oficialmente por Baileys:*`) + '\n';
for (const unk of targetData._unknown) {
specialHeader += `> ☐ *Tag:* ${unk.tag} (WireType ${unk.wireType}) ${unk.length ? `- ${unk.length} bytes` : ''}\n`;
}
specialHeader += `\n> 💡 *Usa* \`${ctx.prefix}vivo proto\` *para inspeccionar la estructura completa.*\n\n`;
}
const jsonStr = serializeRawBaileys(targetData);
const MAX_INLINE_LENGTH = 3800 - specialHeader.length;
if (jsonStr.length <= MAX_INLINE_LENGTH) {
await sock.sendMessage(from, { text: specialHeader + '```json\n' + jsonStr + '\n```' }, { quoted: msg });
}
else {
const preview = jsonStr.slice(0, Math.max(1500, MAX_INLINE_LENGTH - 300)) + '\n\n... [Truncado por límite de WhatsApp. Ver archivo JSON adjunto]';
await sock.sendMessage(from, { text: specialHeader + '```json\n' + preview + '\n```' }, { quoted: msg });
await sock.sendMessage(from, {
document: Buffer.from(jsonStr, 'utf8'),
mimetype: 'application/json',
fileName: 'mensaje_vivo.json',
}, { quoted: msg });
}
}
catch (err) {
console.error('[Vivo Error]', err);
await sock.sendMessage(from, { text: '```json\n{\n  "error": ' + JSON.stringify(err?.message || String(err)) + '\n}\n```' }, { quoted: msg }).catch((sendErr) => {
console.error('[Vivo Error Reply Failed]', sendErr?.message || sendErr);
});
}
},
};
exports.default = vivoCommand;
const { leerConfig } = require('../../lib/config');
const { esOwnerBot } = require('../../lib/permisos');
Object.assign(exports, {
name: vivoCommand.name,
aliases: [...vivoCommand.aliases, 'vivostick', 'estructura'],
category: 'owner',
description: vivoCommand.description + ' Solo owner.',
execute: async (sock, jid, msg, { texto, prefix } = {}) => {
if (!(await esOwnerBot(sock, leerConfig(), msg)))
return sock.sendMessage(jid, { text: 'Solo un owner del bot puede usar este comando.' }, { quoted: msg });
const args = String(texto || '').trim().split(/\s+/).slice(1).filter(Boolean);
const ctx = {
sock, chatJid: jid, rawMessage: msg, args, prefix: prefix || '.',
botId: (sock.user && sock.user.id) || '', senderJid: msg.key.participant || msg.key.remoteJid,
reply: (t) => sock.sendMessage(jid, { text: t }, { quoted: msg }),
};
return vivoCommand.execute(ctx);
},
});
