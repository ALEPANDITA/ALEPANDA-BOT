// .vivo (alias desbaratar / raw / proto / dump / msgcode / dsm): inspecciona y "desarma" cualquier mensaje de WhatsApp.
// Modos: (nada) JSON | full | q | save | deep | audio | proto.  Portado del vivo.ts de otro bot, sin quitarle modos.
const U = require('../../lib/vivo-util');
let vistaunica = null;
try { vistaunica = require('../../lib/vistaunica'); } catch (_) { /* sin respaldo de lo que llego */ }

const Deco = {
  header: (t) => `*${t}*`,
  item: (t) => `• ${t}`,
  quote: (t) => `> ${t}`,
  errorLine: (t) => `❌ ${t}`,
  usageError: (m, cmds, prefix) => `⚠️ ${m}\nUso: ${(cmds || []).map((c) => '`' + (prefix || '.') + c + '`').join(' · ')}`
};

// ---------- Serializacion segura ----------
function serializeRawBaileys(obj) {
  const seen = new WeakSet();
  function clean(val, depth = 0) {
    if (depth > 14) return '[MaxDepth]';
    if (val === null || val === undefined) return val;
    if (typeof val === 'bigint') return val.toString();
    if (typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean') return val;
    if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
      const buf = Buffer.from(val);
      return buf.length <= 48 ? `<Buffer ${buf.length}b: ${buf.toString('base64')}>` : `<Buffer ${buf.length} bytes>`;
    }
    if (typeof val === 'object') {
      if (seen.has(val)) return '[Circular]';
      seen.add(val);
      if (typeof val.toNumber === 'function') {
        try { return val.toNumber(); } catch (e) { return `${String(val)} [toNumber error: ${(e && e.message) || e}]`; }
      }
      if (typeof val.low === 'number' && typeof val.high === 'number') return String(val);
      if (Array.isArray(val)) return val.map((it) => clean(it, depth + 1));
      const res = {};
      for (const [k, v] of Object.entries(val)) res[k] = clean(v, depth + 1);
      return res;
    }
    return String(val);
  }
  return JSON.stringify(clean(obj), null, 2);
}

// ---------- Sound sticker ----------
function findSoundStickerInfo(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 10) return null;
  for (const wk of ['soundStickerMessage', 'lottieStickerMessage']) {
    const wrapped = obj[wk] && obj[wk].message;
    if (wrapped && wrapped.stickerMessage) {
      const stk = wrapped.stickerMessage;
      const aud = stk.audioMessage || wrapped.audioMessage;
      if (aud) return { sticker: stk, audio: aud, path: `${wk}.message.stickerMessage` };
    }
  }
  if (obj.stickerMessage && obj.stickerMessage.audioMessage) return { sticker: obj.stickerMessage, audio: obj.stickerMessage.audioMessage, path: 'stickerMessage.audioMessage' };
  if (obj.quotedMessage) { const q = findSoundStickerInfo(obj.quotedMessage, depth + 1); if (q) return q; }
  for (const v of Object.values(obj)) {
    if (v && typeof v === 'object' && !Buffer.isBuffer(v) && !(v instanceof Uint8Array)) {
      const sub = findSoundStickerInfo(v, depth + 1);
      if (sub) return sub;
    }
  }
  return null;
}

// Respaldo: si el bot vio llegar el mensaje, lo tiene guardado (lib/vistaunica) con su llave completa.
async function getSoundStickerAudioFromStore(stanzaId, sock) {
  try {
    const g = vistaunica && vistaunica.buscar(stanzaId);
    const info = g && findSoundStickerInfo(g.message);
    if (!info || !info.audio) return null;
    const dl = await U.downloadMediaPayload({ ...info.audio }, 'audio', sock, g.key);
    return dl.buffer && dl.buffer.length ? { audioBuffer: dl.buffer } : null;
  } catch (_) { return null; }
}

// ---------- Texto y desarme de mensajes ----------
function extractTextDeep(obj, depth = 0) {
  if (!obj || depth > 8) return null;
  if (typeof obj === 'string') return obj.trim() || null;
  if (typeof obj !== 'object') return null;
  if (typeof obj.conversation === 'string' && obj.conversation.trim()) return obj.conversation.trim();
  if (obj.extendedTextMessage && typeof obj.extendedTextMessage.text === 'string' && obj.extendedTextMessage.text.trim()) return obj.extendedTextMessage.text.trim();
  if (obj.body && typeof obj.body.text === 'string' && obj.body.text.trim()) return obj.body.text.trim();
  if (typeof obj.caption === 'string' && obj.caption.trim()) return obj.caption.trim();
  if (obj.protocolMessage && obj.protocolMessage.editedMessage) { const t = extractTextDeep(obj.protocolMessage.editedMessage, depth + 1); if (t) return t; }
  for (const k of ['selectedDisplayText', 'selectedButtonId', 'title']) if (typeof obj[k] === 'string' && obj[k].trim()) return obj[k].trim();
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'contextInfo') continue;
    if (v && typeof v === 'object' && !Buffer.isBuffer(v)) { const r = extractTextDeep(v, depth + 1); if (r) return r; }
  }
  return null;
}

// ---------- Informe forense (.vivo deep) ----------
const WRAPPER_LIKE_KEYS = new Set([...U.WRAPPER_MESSAGE_KEYS, 'messageContextInfo', 'protocolMessage', 'quotedMessage', 'futureProofMessage', 'sendPaymentMessage', 'requestPaymentMessage']);

function findTagIdForField(fieldName) {
  for (const e of U.PROTO_CONTEXT_TYPES) {
    const id = U.protoTags(e.context).byName[fieldName];
    if (id !== undefined) return { context: e.context, id };
  }
  return null;
}

function messageContentTypeOf(obj) {
  if (!obj || typeof obj !== 'object') return '(n/d)';
  try { const gct = U.baileys().getContentType; const c = gct && gct(obj); if (c) return c; } catch (err) { console.warn(`[Vivo] getContentType falló: ${(err && err.message) || err}`); }
  if (typeof obj.conversation === 'string') return 'conversation';
  const keys = Object.keys(obj).filter((k) => k !== '_unknown');
  const k = keys.find((x) => x !== 'messageContextInfo' && x !== 'senderKeyDistributionMessage' && (x.endsWith('Message') || x === 'conversation'));
  return k || keys[0] || '(vacío)';
}

function collectWrapperChain(message) {
  const steps = [];
  let current = message, currentPath = 'message';
  for (let depth = 0; depth < 20 && current && typeof current === 'object'; depth++) {
    const keys = Object.keys(current).filter((k) => k !== '_unknown');
    const next = U.resolveNextWrapperChild(current);
    const wrapperKey = next ? next.wrapperKey : null;
    const tagId = wrapperKey ? (U.protoTags('root').byName[wrapperKey] ?? null) : null;
    const contentType = messageContentTypeOf(current);
    const rawPropType = typeof current.type !== 'undefined' ? String(current.type) : null;
    steps.push({ depth, path: currentPath, keys, wrapperKey, tagId, contentType, rawType: rawPropType ? `${contentType} (.type=${rawPropType})` : contentType, hasChild: Boolean(next) });
    if (!next) break;
    current = next.child;
    currentPath += `.${next.childSubpath}`;
  }
  return steps;
}

function findWrapperKeysDeep(obj, pathStr = 'message', out = [], seen = new WeakSet(), depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 18 || seen.has(obj)) return out;
  seen.add(obj);
  if (Array.isArray(obj)) { obj.forEach((it, i) => findWrapperKeysDeep(it, `${pathStr}[${i}]`, out, seen, depth + 1)); return out; }
  for (const [key, value] of Object.entries(obj)) {
    if (WRAPPER_LIKE_KEYS.has(key) && value && typeof value === 'object') {
      const tag = findTagIdForField(key);
      out.push({ path: `${pathStr}.${key}`, key, hasMessage: Boolean(value.message || value.editedMessage || value.noteMessage), tagId: tag ? tag.id : null, tagContext: tag ? tag.context : null });
    }
    if (value && typeof value === 'object' && !Buffer.isBuffer(value) && !(value instanceof Uint8Array)) findWrapperKeysDeep(value, `${pathStr}.${key}`, out, seen, depth + 1);
  }
  return out;
}

function hasFieldAnywhere(obj, fieldName, seen = new WeakSet(), depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 18 || seen.has(obj)) return false;
  seen.add(obj);
  const val = obj[fieldName];
  if (val !== undefined && val !== null) {
    if (typeof val === 'string' && val.length > 0) return true;
    if (Buffer.isBuffer(val) || val instanceof Uint8Array) { if (val.length > 0) return true; }
    else if (typeof val === 'object' && Object.keys(val).length > 0) return true;
  }
  for (const [k, c] of Object.entries(obj)) {
    if (k === '_unknown') continue;
    if (c && typeof c === 'object' && !Buffer.isBuffer(c) && !(c instanceof Uint8Array) && hasFieldAnywhere(c, fieldName, seen, depth + 1)) return true;
  }
  return false;
}

function formatPresence(field, value) {
  if (value === undefined || value === null) return 'AUSENTE';
  if (typeof value === 'string') {
    if (value.length === 0) return 'AUSENTE';
    if (field === 'caption') return `PRESENTE (${value.length} chars): ${JSON.stringify(value.slice(0, 300))}`;
    if (['url', 'directPath', 'thumbnailDirectPath', 'staticUrl'].includes(field)) return `PRESENTE (${value.length} chars): ${value.slice(0, 160)}`;
    if (field === 'mediaKey' || field.includes('Sha')) return `PRESENTE (${value.length} chars): ${value}`;
    return `PRESENTE (${value.length} chars): ${value.slice(0, 100)}`;
  }
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    const b = Buffer.from(value);
    if (b.length === 0) return 'AUSENTE';
    if (field.includes('Sha') || field === 'mediaKey') return `PRESENTE (${b.length}b base64 ${b.toString('base64').slice(0, 32)}...)`;
    return `PRESENTE (${b.length} bytes)`;
  }
  if (Array.isArray(value)) return value.length > 0 ? `PRESENTE (${value.length} items)` : 'AUSENTE';
  if (typeof value === 'number' || typeof value === 'boolean') return `PRESENTE: ${String(value)}`;
  if (typeof value === 'object') {
    if (typeof value.low === 'number' && typeof value.high === 'number') return `PRESENTE: ${U.formatVarintValue(value)}`;
    const keys = Object.keys(value);
    return keys.length > 0 ? `PRESENTE (objeto: ${keys.join(', ')})` : 'AUSENTE';
  }
  return `PRESENTE: ${String(value).slice(0, 100)}`;
}

const MEDIA_MATRIX_FIELDS = ['url', 'directPath', 'mediaKey', 'fileSha256', 'fileEncSha256', 'mimetype', 'fileLength', 'viewOnce', 'caption',
  'mediaKeyTimestamp', 'mediaKeyDomain', 'seconds', 'ptt', 'isAnimated', 'isAvatar', 'isAiSticker', 'isLottie', 'jpegThumbnail', 'pngThumbnail',
  'firstFrameLength', 'firstFrameSidecar', 'waveform', 'streamingSidecar', 'thumbnailDirectPath', 'thumbnailSha256', 'thumbnailEncSha256'];

async function probeMediaHttp(url, timeoutMs = 12000) {
  if (!url) return { status: null, cause: 'sin url ni directPath descargable', durationMs: 0 };
  const t0 = Date.now(), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { method: 'HEAD', signal: ctl.signal });
    return { status: r.status, cause: `HEAD ${r.status} ${r.statusText || ''}`.trim(), durationMs: Date.now() - t0 };
  } catch (err) { return { status: U.extractHttpStatus(err), cause: U.describeError(err), durationMs: Date.now() - t0 }; }
  finally { clearTimeout(t); }
}

async function buildDeepReport(ctx, msg, ctxInfo) {
  const lines = [];
  const stanzaId = (ctxInfo && ctxInfo.stanzaId) || (ctxInfo && ctxInfo.quotedMessage && ctxInfo.quotedMessage.key && ctxInfo.quotedMessage.key.id) || null;
  const quoted = (ctxInfo && ctxInfo.quotedMessage) || null;
  const target = quoted || (msg && msg.message) || msg;
  const source = quoted ? 'contextInfo.quotedMessage (puede ser el placeholder de WhatsApp)' : 'mensaje propio / sin cita';
  const hayQ = quoted && quoted !== target;

  const allNodes = U.collectMediaNodes(target);
  const quotedNodes = hayQ ? U.collectMediaNodes(quoted) : [];
  const candidates = U.deepFindMediaCandidates(target);
  const quotedCandidates = hayQ ? U.deepFindMediaCandidates(quoted) : [];
  const chosen = candidates[0] || null;
  const chosenPayload = (chosen && chosen.payload) || (allNodes[0] && allNodes[0].payload) || null;
  const chosenType = (chosen && chosen.type) || (allNodes[0] && allNodes[0].kind) || 'document';
  const selectionReason = chosen
    ? (chosen.underQuoted ? 'primer candidato disponible; TODOS los candidatos están bajo contextInfo/quotedMessage' : 'primer candidato fuera de contextInfo/quotedMessage (los del citado quedan después)')
    : (allNodes.length > 0 ? 'no hay candidatos con llaves ni metadatos completos; se usa el primer nodo media detectado' : 'sin candidatos ni nodos media');
  const wrapperChain = collectWrapperChain(target);
  const wrapperHits = findWrapperKeysDeep(target);
  const quotedWrapperChain = hayQ ? collectWrapperChain(quoted) : [];
  const quotedWrapperHits = hayQ ? findWrapperKeysDeep(quoted) : [];
  const targetWrapperKey = (wrapperChain.find((s) => s.wrapperKey) || {}).wrapperKey || '(ninguna)';
  const quotedWrapperKey = (quotedWrapperChain.find((s) => s.wrapperKey) || {}).wrapperKey || '(ninguna)';

  const hasAnyMediaKey = hasFieldAnywhere(target, 'mediaKey') || (hayQ ? hasFieldAnywhere(quoted, 'mediaKey') : false) || (msg ? hasFieldAnywhere(msg, 'mediaKey') : false);
  const hasAnyDirectPath = hasFieldAnywhere(target, 'directPath') || (hayQ ? hasFieldAnywhere(quoted, 'directPath') : false) || (msg ? hasFieldAnywhere(msg, 'directPath') : false);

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
  if (hayQ) lines.push(`Wrapper key cit: ${quotedWrapperKey}`);
  lines.push(`Key isViewOnce:  ${msg && msg.key && msg.key.isViewOnce ? 'SÍ' : 'NO'} | stubType: ${msg && msg.messageStubType != null ? msg.messageStubType : '(n/d)'}`);
  if (msg && Array.isArray(msg.messageStubParameters) && msg.messageStubParameters.length > 0) lines.push(`Stub params:     ${JSON.stringify(msg.messageStubParameters)}`);
  lines.push(`Global keys:     mediaKey=${hasAnyMediaKey ? 'SÍ' : 'NO'} | directPath=${hasAnyDirectPath ? 'SÍ' : 'NO'} (en todos los niveles)`);
  if (!hasAnyMediaKey && !hasAnyDirectPath) lines.push('ALERTA KEYS:     No se encontró mediaKey ni directPath en ningún nivel; revisar volcado completo de _unknown en sección 6.');
  lines.push(`QuotedMessage:   ${quoted ? `SÍ (keys: ${Object.keys(quoted).join(', ')})` : 'NO'}`);
  lines.push(`Objetivo keys:   ${target && typeof target === 'object' ? Object.keys(target).join(', ') : '(no es objeto)'}`);

  lines.push('', '── 1. TRAZA DE WRAPPERS ─────────────────────────────────────');
  const printChain = (chain, label) => {
    lines.push(`[${label}]`);
    if (chain.length === 0) { lines.push('  (sin cadena de wrappers)'); return; }
    for (const s of chain) {
      lines.push(`  [paso ${s.depth}] ${s.path}`);
      lines.push(`    keys: ${s.keys.join(', ') || '(vacío)'}`);
      lines.push(`    tipo (m.type): ${s.rawType} | contenido: ${s.contentType}`);
      lines.push(`    nodo hijo: ${s.hasChild ? `SÍ → \`${s.wrapperKey}\`.message` : 'NO (nivel final)'}`);
      lines.push(s.wrapperKey ? `    wrapper exacto: \`${s.wrapperKey}\`${s.tagId !== null ? ` (Message tag ${s.tagId})` : ''}` : '    wrapper exacto: (ninguno; el contenido final está en este nivel)');
    }
  };
  printChain(wrapperChain, 'objetivo');
  if (quotedWrapperChain.length > 0) printChain(quotedWrapperChain, 'citado/placeholder');
  const printHits = (hits, label) => {
    if (hits.length === 0) return;
    lines.push(`  Claves tipo wrapper detectadas (${label}):`);
    for (const h of hits) lines.push(`  - \`${h.key}\` en ${h.path}${h.tagId !== null ? ` (tag ${h.tagId}${h.tagContext ? ` / ${h.tagContext}` : ''})` : ''} | .message=${h.hasMessage ? 'SÍ' : 'NO'}`);
  };
  printHits(wrapperHits, 'objetivo');
  printHits(quotedWrapperHits, 'citado/placeholder');

  lines.push('', '── 2. NODOS MEDIA DETECTADOS ────────────────────────────────');
  const lineaNodo = (n) => `    mediaKey=${n.payload && n.payload.mediaKey ? 'PRESENTE' : 'AUSENTE'} directPath=${n.payload && n.payload.directPath ? 'PRESENTE' : 'AUSENTE'} url=${n.payload && n.payload.url ? 'PRESENTE' : 'AUSENTE'} mimetype=${(n.payload && n.payload.mimetype) || '(n/d)'}`;
  if (allNodes.length === 0) lines.push('NO HAY NODO MEDIA en el objetivo. Se listan igualmente los wrappers de la sección 1.');
  else allNodes.forEach((n, i) => { lines.push(`[${i}] ${n.kind.toUpperCase()} path=${n.path} bajoQuoted=${n.underQuoted ? 'SÍ' : 'NO'}`); lines.push(lineaNodo(n)); });
  if (quotedNodes.length > 0) {
    lines.push('[nodos en citado/placeholder]');
    quotedNodes.forEach((n, i) => { lines.push(`[q${i}] ${n.kind.toUpperCase()} path=${n.path} bajoQuoted=${n.underQuoted ? 'SÍ' : 'NO'}`); lines.push(lineaNodo(n)); });
  }

  lines.push('', '── 3. MATRIZ DEL NODO MEDIA FINAL (PRESENTE/AUSENTE) ────────');
  if (!chosenPayload) lines.push('Sin nodo media final: no hay campos que matrixar.');
  else {
    lines.push(`Elegido: tipo=${chosenType} path=${(chosen && chosen.path) || (allNodes[0] && allNodes[0].path) || '(n/d)'} bajoQuoted=${chosen && chosen.underQuoted ? 'SÍ' : 'NO'}`);
    lines.push(`Motivo de elección: ${selectionReason}`);
    for (const f of MEDIA_MATRIX_FIELDS) lines.push(`  ${f.padEnd(20)} ${formatPresence(f, chosenPayload[f])}`);
    const unk = Array.isArray(chosenPayload._unknown) ? chosenPayload._unknown.length : 0;
    lines.push(`  ${'_unknown'.padEnd(20)} ${unk > 0 ? `PRESENTE (${unk} tags)` : 'AUSENTE'}`);
  }

  lines.push('', '── 4. CANDIDATOS deepFindMedia (fuera de quoted primero) ────');
  const printCands = (list, label) => {
    if (list.length === 0) { lines.push(`[${label}] (sin candidatos multimedia)`); return; }
    list.forEach((c, i) => {
      const esElegido = label === 'objetivo' && c === chosen;
      lines.push(`${esElegido ? '[0] ELEGIDO' : `[${i}]`} origen=${label} tipo=${c.type} path=${c.path} bajoQuoted=${c.underQuoted ? 'SÍ' : 'NO'}`);
      lines.push(`       mediaKey=${c.payload && c.payload.mediaKey ? 'PRESENTE' : 'AUSENTE'} directPath=${c.payload && c.payload.directPath ? 'PRESENTE' : 'AUSENTE'} url=${c.payload && c.payload.url ? 'PRESENTE' : 'AUSENTE'} mimetype=${(c.payload && c.payload.mimetype) || '(n/d)'}`);
    });
  };
  printCands(candidates, 'objetivo');
  if (quotedCandidates.length > 0) printCands(quotedCandidates, 'citado');
  if (candidates.length === 0 && quotedCandidates.length === 0) lines.push('(sin candidatos en objetivo ni en citado)');

  lines.push('', '── 5. INTENTOS DE DESCARGA ──────────────────────────────────');
  if (!chosenPayload) lines.push('No se intentó descarga: no hay nodo media.');
  else if (!chosenPayload.mediaKey && !chosenPayload.directPath && !chosenPayload.url) {
    lines.push('No se intentó descarga: el nodo elegido NO tiene mediaKey, directPath ni url.');
    lines.push('Se vuelca _unknown completo en la sección 6 para inspección manual.');
  } else {
    const key = stanzaId ? { remoteJid: ctx.chatJid, id: stanzaId, participant: ctxInfo && ctxInfo.participant } : (msg && msg.key);
    const dl = await U.downloadMediaPayload(chosenPayload, chosenType, ctx.sock, key);
    dl.attempts.forEach((a, i) => {
      lines.push(`[${i + 1}] ${a.strategy}`);
      lines.push(`    ok=${a.ok ? 'SÍ' : 'NO'} HTTP=${a.httpStatus ?? 'n/d'} bytes=${a.bytes ?? 'n/d'} duración=${a.durationMs}ms`);
      lines.push(`    causa=${a.cause}`);
      lines.push(`    url=${a.url || '(n/d)'}`);
    });
    lines.push(`Buffer final: ${dl.buffer ? `${dl.buffer.length} bytes` : 'null (ningún intento produjo bytes)'}`);
    if (dl.errors.length > 0) lines.push(`Errores acumulados: ${dl.errors.join(' | ')}`);
    const probe = await probeMediaHttp(U.mediaUrlOf(chosenPayload));
    lines.push(`[HTTP] HEAD diagnóstico: status=${probe.status ?? 'n/d'} duración=${probe.durationMs}ms causa=${probe.cause}`);
  }

  lines.push('', '── 6. _unknown (HEX TAG POR TAG) ────────────────────────────');
  const unkSeen = new WeakSet();
  const grupos = [
    ...U.collectUnknownGroups(target, 'target.message', [], unkSeen),
    ...(hayQ ? U.collectUnknownGroups(quoted, 'quotedMessage', [], unkSeen) : []),
    ...(msg && msg !== target && msg.message !== target ? U.collectUnknownGroups(msg, 'rawMessage', [], unkSeen) : [])
  ];
  if (grupos.length === 0) lines.push('(sin campos _unknown en objetivo, citado ni envoltorio)');
  else grupos.forEach((g, gi) => {
    lines.push(`[grupo ${gi}] path=${g.path} contexto=${g.context} tags=${g.tags.length}`);
    g.tags.forEach((t) => {
      lines.push(`  tag=${t.tag}${t.name ? ` (${t.name})` : ''} wireType=${t.wireType} length=${t.length ?? 'n/d'}`);
      if (t.varintValue !== null) lines.push(`    varint=${t.varintValue}`);
      lines.push(`    hex=${t.hex}`);
      if (t.ascii.trim().length > 0) lines.push(`    ascii="${t.ascii}"`);
      if (t.nestedProto.length > 0) { lines.push('    nestedProto:'); lines.push(...t.nestedProto); }
    });
  });

  lines.push('', '── 7. VOLCADO COMPLETO DEL OBJETIVO ─────────────────────────', serializeRawBaileys(target));
  if (hayQ) lines.push('', '── 8. VOLCADO COMPLETO DEL QUOTED (PLACEHOLDER) ─────────────', serializeRawBaileys(quoted));
  if (ctxInfo && quoted !== target) {
    const ctxMeta = { ...ctxInfo, quotedMessage: quoted ? '[ver sección 8]' : undefined };
    lines.push('', '── 9. CONTEXTINFO DEL MENSAJE CITANTE ───────────────────────', serializeRawBaileys(ctxMeta));
  }
  return lines.join('\n');
}

// ---------- Guardar / bajar el contenido citado (.vivo save) ----------
async function enviarMedio(sock, jid, msg, tipo, payload, buffer) {
  const caption = typeof payload.caption === 'string' ? payload.caption : '';
  if (tipo === 'image') return sock.sendMessage(jid, { image: buffer, caption }, { quoted: msg });
  if (tipo === 'video') return sock.sendMessage(jid, { video: buffer, caption, mimetype: payload.mimetype || 'video/mp4' }, { quoted: msg });
  if (tipo === 'audio') return sock.sendMessage(jid, { audio: buffer, mimetype: payload.mimetype || 'audio/ogg; codecs=opus', ptt: !!payload.ptt }, { quoted: msg });
  if (tipo === 'sticker') return sock.sendMessage(jid, { sticker: buffer }, { quoted: msg });
  return sock.sendMessage(jid, { document: buffer, mimetype: payload.mimetype || 'application/octet-stream', fileName: payload.fileName || 'archivo', caption }, { quoted: msg });
}

async function executeVivoSave(ctx) {
  const { sock, chatJid: jid, rawMessage: msg } = ctx;
  const ctxInfo = U.extractContextInfoDeep(msg);
  const quoted = ctxInfo && ctxInfo.quotedMessage;
  if (!quoted) return ctx.reply(Deco.header('VIVO • GUARDAR') + '\n' + Deco.usageError('Responde al mensaje con foto, video, audio, sticker o documento que quieres guardar.', ['vivo save'], ctx.prefix));
  const stanzaId = ctxInfo.stanzaId || null;
  const pasos = [];
  const fuentes = [{ etiqueta: 'cita', cands: U.deepFindMediaCandidates(quoted), key: stanzaId ? { remoteJid: jid, id: stanzaId, participant: ctxInfo.participant } : undefined }];
  const guardado = vistaunica && stanzaId ? vistaunica.buscar(stanzaId) : null;
  if (guardado) fuentes.push({ etiqueta: 'guardado por el bot', cands: U.deepFindMediaCandidates(guardado.message), key: guardado.key });

  for (const f of fuentes) {
    if (!f.cands.length) { pasos.push(`${f.etiqueta}: sin medios con llave`); continue; }
    for (const c of f.cands.slice(0, 4)) {
      const dl = await U.downloadMediaPayload(c.payload, c.type, sock, f.key);
      if (dl.buffer && dl.buffer.length) { await enviarMedio(sock, jid, msg, c.type, c.payload, dl.buffer); return; }
      pasos.push(`${f.etiqueta}/${c.type}: ${dl.errors.join(' | ').slice(0, 140)}`);
    }
  }
  await ctx.reply(Deco.header('VIVO • GUARDAR') + '\n' + Deco.errorLine('No pude bajar el contenido. Ya no está disponible en WhatsApp o nunca llegó con su llave.') + '\n' + Deco.quote(pasos.join('\n> ').slice(0, 900) || 'sin detalle'));
}

// Desarma cualquier mensaje y dice que contenido tiene dentro (media, texto, contacto, ubicacion o encuesta)
function disassembleAnyMessage(target) {
  if (!target || typeof target !== 'object') return null;
  const media = U.deepFindMedia(target);
  if (media) return { type: 'media', mediaType: media.type, mediaPayload: media.payload };
  const un = U.unwrapMessageDeep(target);
  if ((un.contactMessage && un.contactMessage.vcard) || (target.contactMessage && target.contactMessage.vcard)) return { type: 'contact', contactPayload: un.contactMessage || target.contactMessage };
  if ((un.contactsArrayMessage && un.contactsArrayMessage.contacts) || (target.contactsArrayMessage && target.contactsArrayMessage.contacts)) return { type: 'contact', contactPayload: un.contactsArrayMessage || target.contactsArrayMessage };
  const loc = un.locationMessage || un.liveLocationMessage || target.locationMessage || target.liveLocationMessage;
  if (loc) return { type: 'location', locationPayload: loc };
  const poll = un.pollCreationMessage || un.pollCreationMessageV2 || un.pollCreationMessageV3 || target.pollCreationMessage || target.pollCreationMessageV2 || target.pollCreationMessageV3;
  if (poll) return { type: 'poll', pollPayload: poll };
  const text = extractTextDeep(un) || extractTextDeep(target);
  return text ? { type: 'text', text } : null;
}

// ---------- Comando ----------
module.exports = {
  name: 'vivo',
  aliases: ['vivostick', 'desbaratar', 'raw', 'proto', 'dump', 'msgcode', 'dsm'],
  category: 'fun',
  description: 'Inspecciona y decodifica la estructura interna de cualquier mensaje (responde a un mensaje). Modos: full, q, save, deep, audio, proto',
  execute: async (sock, jid, msg, { texto, prefix } = {}) => {
    const args = String(texto || '').trim().split(/\s+/).slice(1);
    const from = jid;
    const ctx = {
      sock, chatJid: jid, rawMessage: msg, args, prefix: prefix || '.', botId: (sock.user && sock.user.id) || '(n/d)',
      senderJid: (msg.key && (msg.key.participant || msg.key.remoteJid)) || '(n/d)',
      reply: (t) => sock.sendMessage(jid, { text: t }, { quoted: msg })
    };
    try {
      const ctxInfo = U.extractContextInfoDeep(msg);
      const mode = (args[0] || '').toLowerCase().trim();
      const quoted = ctxInfo && ctxInfo.quotedMessage;
      let targetData;
      if (mode === 'full' || mode === 'raw' || mode === 'todo') targetData = msg;
      else if (mode === 'q' || mode === 'quote' || mode === 'quoted') targetData = quoted || (msg && msg.message) || msg;
      else if (quoted) targetData = quoted;
      else if (msg && msg.message) targetData = msg.message;
      else targetData = msg;

      if (mode === 'save' || mode === 'bajar') return await executeVivoSave(ctx);

      if (mode === 'deep' || mode === 'fondo' || mode === 'forense') {
        const report = await buildDeepReport(ctx, msg, ctxInfo);
        const rawId = String((ctxInfo && ctxInfo.stanzaId) || (msg.key && msg.key.id) || Date.now()).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'msg';
        const fileName = `vivo_deep_${rawId}.txt`;
        await sock.sendMessage(from, { document: Buffer.from(report, 'utf8'), mimetype: 'text/plain', fileName, caption: `🔎 *VIVO DEEP*\n📎 ${fileName}\n📄 ${report.length.toLocaleString()} caracteres` }, { quoted: msg });
        return;
      }

      if (mode === 'audio' || mode === 'sound' || mode === 'extract' || mode === 'extraer') {
        const stanzaId = (ctxInfo && ctxInfo.stanzaId) || null;
        const soundInfo = findSoundStickerInfo(targetData) || findSoundStickerInfo(msg);
        let audioBuf = null, audioMime = 'audio/ogg; codecs=opus';
        if (!soundInfo || !soundInfo.audio) {
          const guardado = stanzaId ? await getSoundStickerAudioFromStore(stanzaId, sock) : null;
          if (guardado) audioBuf = guardado.audioBuffer;
        }
        if (!audioBuf) {
          if (!soundInfo || !soundInfo.audio) {
            return await ctx.reply(Deco.header('VIVO • EXTRAER AUDIO') + '\n' + Deco.usageError('No se detectó ningún sticker con audio en el mensaje citado. Cita un Sound Sticker para extraer su audio.', ['vivo audio'], ctx.prefix));
          }
          const audioPayload = { ...soundInfo.audio };
          if (!audioPayload.url && typeof audioPayload.directPath === 'string') audioPayload.url = `https://mmg.whatsapp.net${audioPayload.directPath}`;
          if (audioPayload.mimetype) audioMime = audioPayload.mimetype;
          const dl = await U.downloadMediaPayload(audioPayload, 'audio', sock, stanzaId ? { remoteJid: from, id: stanzaId } : undefined);
          if (dl.buffer && dl.buffer.length > 0) audioBuf = dl.buffer;
          else if (stanzaId) { const g = await getSoundStickerAudioFromStore(stanzaId, sock); if (g) audioBuf = g.audioBuffer; }
        }
        if (!audioBuf || audioBuf.length === 0) {
          return await ctx.reply(Deco.header('VIVO • EXTRAER AUDIO') + '\n' + Deco.errorLine('No se pudo descargar la pista de audio del sticker desde los servidores de WhatsApp.'));
        }
        await sock.sendMessage(from, { audio: audioBuf, mimetype: audioMime, ptt: true }, { quoted: msg });
        return;
      }

      if (mode === 'proto' || mode === 'wire' || mode === 'bytes' || mode === 'bin') {
        let wireBuf = null, encodeNote = '';
        const candidate = (targetData && targetData.message) || targetData;
        const unknownGroups = U.collectUnknownGroups(candidate, 'target');
        try {
          const P = U.baileys().proto;
          if (!P || !P.Message) throw new Error('esta versión de Baileys no expone proto.Message');
          if (U.isProtoMessageInstance(candidate)) {
            const enc = P.Message.encode(candidate).finish();
            wireBuf = enc ? Buffer.from(enc) : Buffer.alloc(0);
            encodeNote = wireBuf.length > 0 ? 'Codificación directa de proto.Message (sin fromObject, sin pérdida de campos).' : 'proto.Message.encode devolvió 0 bytes.';
          } else {
            const enc = P.Message.encode(P.Message.fromObject(candidate)).finish();
            wireBuf = enc ? Buffer.from(enc) : Buffer.alloc(0);
            encodeNote = wireBuf.length > 0
              ? 'Aviso: el objetivo no era instancia de proto.Message; se usó proto.Message.fromObject(...). Los campos no mapeados por Baileys (incluido _unknown) se pierden en la re-codificación.'
              : 'proto.Message.fromObject(...) + encode devolvió 0 bytes.';
          }
        } catch (err) { encodeNote = `Error al codificar Protobuf: ${(err && err.message) || err}`; }

        if ((!wireBuf || wireBuf.length === 0) && unknownGroups.length === 0) {
          return await ctx.reply(Deco.header('VIVO • PROTOBUF') + '\n' + Deco.errorLine('No se pudo convertir el mensaje en un buffer Protobuf binario para decodificar.') + '\n' + Deco.quote(encodeNote || 'Sin detalle de codificación.'));
        }
        const treeLines = wireBuf && wireBuf.length > 0 ? U.decodeRawProtobufTree(wireBuf, '', 'root') : [];
        if (unknownGroups.length > 0) {
          treeLines.push('', '── _unknown capturados durante el decode (no re-serializados por WAProto.encode) ──');
          for (const g of unknownGroups) {
            treeLines.push(`[${g.path} | contexto=${g.context}]`);
            for (const t of g.tags) {
              treeLines.push(`├─ Tag ${t.tag}${t.name ? ` (${t.name})` : ''} [wireType=${t.wireType}, len=${t.length ?? 'n/d'}]`);
              if (t.varintValue !== null) treeLines.push(`│  varint: ${t.varintValue}`);
              treeLines.push(`│  hex: 0x${t.hex}`);
              if (t.ascii.trim().length > 0) treeLines.push(`│  ascii: "${t.ascii}"`);
              if (t.nestedProto.length > 0) { treeLines.push('│  nestedProto:'); treeLines.push(...t.nestedProto); }
            }
          }
        }
        const treeText = treeLines.join('\n');
        let replyText = Deco.header('VIVO • DECODIFICADOR PROTOBUF') + '\n';
        replyText += Deco.item(`Longitud binaria: *${((wireBuf && wireBuf.length) || 0).toLocaleString()} bytes*`) + '\n';
        replyText += Deco.item(`Tags analizados: *${treeLines.length} líneas*`) + '\n';
        if (encodeNote) replyText += Deco.quote(encodeNote) + '\n';
        replyText += '\n';
        if (treeText.length <= 3200) return await sock.sendMessage(from, { text: replyText + '```\n' + treeText + '\n```' }, { quoted: msg });
        await sock.sendMessage(from, { text: replyText + '```\n' + treeText.slice(0, 2800) + '\n\n... [Truncado. Ver archivo adjunto]\n```' }, { quoted: msg });
        return await sock.sendMessage(from, { document: Buffer.from(treeText, 'utf8'), mimetype: 'text/plain', fileName: 'protobuf_wire_tree.txt' }, { quoted: msg });
      }

      // ── Modo por defecto: análisis + JSON ──
      const soundInfo = findSoundStickerInfo(targetData) || findSoundStickerInfo(msg);
      let specialHeader = '';
      if (soundInfo) {
        const stk = soundInfo.sticker, aud = soundInfo.audio;
        const stkKb = stk && stk.fileLength ? (Number(stk.fileLength) / 1024).toFixed(2) : 'Desc.';
        const audKb = aud && aud.fileLength ? (Number(aud.fileLength) / 1024).toFixed(2) : 'Desc.';
        const durSec = aud && aud.seconds ? Number(aud.seconds).toFixed(1) : 'Desc.';
        specialHeader += Deco.header('VIVO • SOUND STICKER DETECTADO') + '\n';
        specialHeader += Deco.item('🎵 *WhatsApp Native Sound Sticker*') + '\n';
        specialHeader += Deco.item(`📦 *Ubicación:* \`${soundInfo.path}\``) + '\n';
        specialHeader += '\n> 🖼️ *Sticker WebP:*\n';
        specialHeader += `> ☐ *Mime:* ${stk.mimetype || 'image/webp'}\n`;
        specialHeader += `> ☐ *Animado:* ${stk.isAnimated ? 'Sí' : 'No'}\n`;
        if (stk.firstFrameLength) specialHeader += `> ☐ *Primer Frame:* ${Number(stk.firstFrameLength).toLocaleString()} bytes\n`;
        specialHeader += `> ☐ *Peso:* ${stkKb} KB\n`;
        if (stk.directPath) specialHeader += `> ☐ *DirectPath:* \`${stk.directPath.slice(0, 35)}...\`\n`;
        specialHeader += '\n> 🔊 *Audio Opus Integrado (Tag 26):*\n';
        specialHeader += `> ☐ *Mime:* ${aud.mimetype || 'audio/ogg; codecs=opus'}\n`;
        specialHeader += `> ☐ *Duración:* ${durSec} seg\n`;
        specialHeader += `> ☐ *Peso Audio:* ${audKb} KB\n`;
        if (aud.directPath) specialHeader += `> ☐ *DirectPath:* \`${aud.directPath.slice(0, 35)}...\`\n`;
        specialHeader += '\n> 💡 *Comandos disponibles:*\n';
        specialHeader += `> ☐ \`${ctx.prefix}vivo audio\` ➔ Extrae y reproduce el audio oculto\n`;
        specialHeader += `> ☐ \`${ctx.prefix}vivo proto\` ➔ Inspecciona el árbol binario de Protobuf\n\n`;
      } else if (targetData && Array.isArray(targetData._unknown) && targetData._unknown.length > 0) {
        specialHeader += Deco.header('VIVO • TAGS PROTOBUF DESCONOCIDOS') + '\n';
        specialHeader += Deco.item('⚠️ *Tags Protobuf no mapeados oficialmente por Baileys:*') + '\n';
        for (const unk of targetData._unknown) specialHeader += `> ☐ *Tag:* ${unk.tag} (WireType ${unk.wireType}) ${unk.length ? `- ${unk.length} bytes` : ''}\n`;
        specialHeader += `\n> 💡 *Usa* \`${ctx.prefix}vivo proto\` *para inspeccionar la estructura completa.*\n\n`;
      }
      const jsonStr = serializeRawBaileys(targetData);
      const MAX_INLINE = 3800 - specialHeader.length;
      if (jsonStr.length <= MAX_INLINE) {
        await sock.sendMessage(from, { text: specialHeader + '```json\n' + jsonStr + '\n```' }, { quoted: msg });
      } else {
        const preview = jsonStr.slice(0, Math.max(1500, MAX_INLINE - 300)) + '\n\n... [Truncado por límite de WhatsApp. Ver archivo JSON adjunto]';
        await sock.sendMessage(from, { text: specialHeader + '```json\n' + preview + '\n```' }, { quoted: msg });
        await sock.sendMessage(from, { document: Buffer.from(jsonStr, 'utf8'), mimetype: 'application/json', fileName: 'mensaje_vivo.json' }, { quoted: msg });
      }
    } catch (err) {
      console.error('[Vivo Error]', err);
      await sock.sendMessage(from, { text: '```json\n{\n  "error": ' + JSON.stringify((err && err.message) || String(err)) + '\n}\n```' }, { quoted: msg })
        .catch((e) => console.error('[Vivo Error Reply Failed]', (e && e.message) || e));
    }
  }
};
// extras para otros modulos (mismas utilidades que exportaba el .ts)
module.exports.serializeRawBaileys = serializeRawBaileys;
module.exports.findSoundStickerInfo = findSoundStickerInfo;
module.exports.extractTextDeep = extractTextDeep;
module.exports.buildDeepReport = buildDeepReport;
module.exports.disassembleAnyMessage = disassembleAnyMessage;
