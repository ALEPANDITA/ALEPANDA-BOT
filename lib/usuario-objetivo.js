// lib/usuario-objetivo.js
// Para comandos que trabajan con PERSONAS (hechos a mano o con .crearcmd): a quien se ETIQUETA (@), a quien se RESPONDE
// (cita) o un numero escrito en el texto, y quien escribio el comando.
//
// Por que existe: WhatsApp casi nunca da el telefono. En los grupos las menciones y las respuestas llegan como "@lid"
// (un id interno que NO es un numero de telefono). Para sacar el NUMERO REAL hay que buscarlo en la ficha del grupo y en el
// mapeo lid<->numero de Baileys, que es lo que hace esto. Asi un comando no tiene que adivinar con split('@')[0].
//
// Cada resultado trae:
//   jid            id tal cual lo dio WhatsApp (el que se pasa en mentions: [..])
//   etiqueta       "@xxxx" para escribir en el texto y que WhatsApp lo muestre como etiqueta azul (con mentions: [jid])
//   numero         telefono real, solo digitos (ej. "527771234567"), o null si WhatsApp no lo revela
//   numeroTexto    "+527771234567" o null
//   tieneNumeroReal  true/false
//   jidReal        "numero@s.whatsapp.net" o null (sirve para enviarle mensajes privados)
//   lid            su @lid si se conoce, o null
//   mentions       [jid]  (listo para sock.sendMessage(jid, { text, mentions }))
//   fuente         'mencion' | 'respuesta' | 'numero' | 'remitente'
const { idsDePersona } = require('./economiaid');

const numeroDe = (id) => String(id || '').split('@')[0].split(':')[0];
// MX-NORMALIZAR: Mexico es +52 + 10 digitos. El "1" de 521... es formato viejo y ya NO se usa:
// 527771234567 -> 527771234567 ; 7771234567 (10 digitos) -> 527771234567
const normMx = (n) => { n = String(n || '').replace(/\D/g, ''); if (/^521\d{10}$/.test(n)) return '52' + n.slice(3); if (/^\d{10}$/.test(n)) return '52' + n; return n; };
const legacyMx = (n) => (/^52\d{10}$/.test(n) ? '521' + n.slice(2) : null);
const esReal = (id) => /@s\.whatsapp\.net$/.test(String(id || ''));
const esLid = (id) => /@lid$/.test(String(id || ''));

async function describir(sock, jid, idCrudo, extra = [], fuente = '') {
  let ids = [idCrudo, ...extra].filter(Boolean);
  try { ids = await idsDePersona(sock, jid, idCrudo, extra); } catch (_) { /* con lo que haya */ }
  const real = ids.find(esReal) || null;
  const lid = ids.find(esLid) || null;
  const numero = real ? normMx(numeroDe(real)) : null;
  return {
    jid: idCrudo,
    etiqueta: '@' + numeroDe(idCrudo),
    numero,
    numeroTexto: numero ? '+' + numero : null,
    tieneNumeroReal: !!numero,
    jidReal: numero ? numero + '@s.whatsapp.net' : null,
    lid,
    mentions: [idCrudo],
    fuente
  };
}

// Busca en el mensaje (texto, imagen con pie, etc.): primero a quien se etiqueta, luego a quien se responde
function _idDelMensaje(msg) {
  const m = (msg && msg.message) || {};
  for (const tipo of Object.keys(m)) {
    const ci = m[tipo] && m[tipo].contextInfo;
    if (!ci) continue;
    if (ci.mentionedJid && ci.mentionedJid[0]) return { id: ci.mentionedJid[0], fuente: 'mencion', todos: ci.mentionedJid };
    if (ci.participant) return { id: ci.participant, fuente: 'respuesta', todos: [ci.participant] };
  }
  return null;
}

// A quien apunta el comando: etiqueta, respuesta, o un numero escrito ("el 527771234567"). null si no hay nadie.
async function objetivo(sock, jid, msg, texto = '') {
  const hallado = _idDelMensaje(msg);
  if (hallado) return describir(sock, jid, hallado.id, [], hallado.fuente);
  const tel = String(texto || '').replace(/[+\s()-]/g, ' ').match(/(?:^|\s)(\d{8,15})(?=\s|$)/);
  if (tel) { const n = normMx(tel[1]); const lg = legacyMx(n); return describir(sock, jid, `${n}@s.whatsapp.net`, lg ? [`${lg}@s.whatsapp.net`] : [], 'numero'); }
  return null;
}

// Todos los etiquetados (para comandos con varias personas)
async function etiquetados(sock, jid, msg) {
  const hallado = _idDelMensaje(msg);
  if (!hallado || hallado.fuente !== 'mencion') return [];
  const salida = [];
  for (const id of [...new Set(hallado.todos)]) salida.push(await describir(sock, jid, id, [], 'mencion'));
  return salida;
}

// Quien escribio el comando
async function remitente(sock, jid, msg) {
  const k = (msg && msg.key) || {};
  const id = k.participant || k.remoteJid;
  return describir(sock, jid, id, [k.participantPn, k.participantAlt], 'remitente');
}

// Texto listo para mandar. Por defecto "@etiqueta (+numero)": la etiqueta Y el numero real al mismo tiempo.
//   linea(p)                          -> "@1234 (+527771234567)"
//   linea(p, { numero: false })       -> "@1234"
//   linea(p, { etiqueta: false })     -> "+527771234567"
// Si no se conoce el numero real lo dice, para no inventarlo. Devuelve { texto, mentions }.
function linea(p, { etiqueta = true, numero = true } = {}) {
  if (!p) return { texto: '', mentions: [] };
  const partes = [];
  if (etiqueta) partes.push(p.etiqueta);
  if (numero) {
    const n = p.numeroTexto || 'numero no disponible';
    partes.push(etiqueta ? `(${n})` : n);
  }
  return { texto: partes.join(' '), mentions: etiqueta ? p.mentions : [] };
}

module.exports = { objetivo, etiquetados, remitente, describir, linea };
