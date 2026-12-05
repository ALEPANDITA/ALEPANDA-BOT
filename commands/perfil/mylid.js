const { resolverLid } = require('../../lib/permisos');

// LID-MENCION: sin menciones muestra TU JID y LID (como siempre); si mencionas a alguien con @ (o respondes a su mensaje)
// muestra el JID y el LID de esa persona. Se pueden mencionar varias.
function esLid(id) {
  return !!id && String(id).endsWith('@lid');
}
const solo = (id) => String(id || '').split('@')[0].split(':')[0];

async function fichaDelGrupo(sock, jidChat) {
  if (!String(jidChat).endsWith('@g.us')) return null;
  try { return await require('../../lib/metacache').obtener(sock, jidChat); } catch (_) { /* sin cache: se pide normal */ }
  try { return await sock.groupMetadata(jidChat); } catch (_) { return null; }
}

// En grupos, WhatsApp a veces solo manda el LID (por privacidad), pero la metadata del grupo trae el numero real junto al LID de cada participante.
function buscarPar(metadata, id) {
  if (!metadata || !Array.isArray(metadata.participants)) return null;
  const n = solo(id);
  const p = metadata.participants.find((x) => [x.id, x.lid, x.jid, x.phoneNumber].filter(Boolean).some((v) => solo(v) === n));
  if (!p) return null;
  const todos = [p.id, p.lid, p.jid, p.phoneNumber].filter(Boolean);
  return {
    lid: todos.find((v) => esLid(v)) || null,
    numero: todos.find((v) => !esLid(v)) || null
  };
}

async function datosDe(sock, metadata, id, alterno) {
  let numeroJid = esLid(id) ? (alterno || null) : id;
  let lid = esLid(id) ? id : (alterno && esLid(alterno) ? alterno : null);
  if (!numeroJid || !lid) {
    const par = buscarPar(metadata, id);
    if (par) { lid = lid || par.lid; numeroJid = numeroJid || par.numero; }
  }
  if (!numeroJid || !lid) {
    try {
      const mapa = sock.signalRepository && sock.signalRepository.lidMapping;
      if (mapa) {
        if (!lid && numeroJid && mapa.getLIDForPN) lid = (await mapa.getLIDForPN(numeroJid)) || null;
        if (!numeroJid && lid && mapa.getPNForLID) numeroJid = (await mapa.getPNForLID(lid)) || null;
      }
    } catch (_) { /* este fork no lo soporta */ }
  }
  if (!numeroJid || !lid) {
    try {
      const resuelto = await resolverLid(sock, id);
      if (esLid(resuelto)) lid = lid || resuelto; else if (resuelto) numeroJid = numeroJid || resuelto;
    } catch (_) { /* sigue */ }
  }
  if (numeroJid && esLid(numeroJid)) numeroJid = null;
  if (lid && !esLid(lid)) lid = null;
  return { numeroJid, lid };
}

module.exports = {
  name: 'mylid',
  aliases: ['midlid', 'mijid', 'lid'],
  category: 'perfil',
  description: 'Muestra tu JID y LID de WhatsApp. Si mencionas con @ a alguien (o respondes su mensaje) muestra los de esa persona',
  execute: async (sock, jid, msg) => {
    const ci = msg.message?.extendedTextMessage?.contextInfo || {};
    const menciones = [...new Set(ci.mentionedJid || [])];
    const citado = ci.participant;
    const objetivos = menciones.length ? menciones : (citado ? [citado] : []);
    const metadata = await fichaDelGrupo(sock, jid);

    if (!objetivos.length) {
      const remitente = msg.key.participant || msg.key.remoteJid;
      const alterno = msg.key.participantAlt || msg.key.remoteJidAlt || null;
      const { numeroJid, lid } = await datosDe(sock, metadata, remitente, alterno);
      const lineas = ['🪪 *Tu identificacion en WhatsApp*', ''];
      lineas.push(`📱 JID (numero): ${numeroJid ? `\`${numeroJid}\`` : 'no se pudo obtener (tu privacidad en WhatsApp puede estar ocultando tu numero incluso para el bot)'}`);
      lineas.push(`🆔 LID: ${lid ? `\`${lid}\`` : 'no se pudo obtener'}`);
      lineas.push('', '💡 Menciona a alguien con @ para ver el suyo.');
      return sock.sendMessage(jid, { text: lineas.join('\n') }, { quoted: msg });
    }

    const lineas = ['🪪 *Identificacion en WhatsApp*'];
    for (const id of objetivos.slice(0, 10)) {
      const { numeroJid, lid } = await datosDe(sock, metadata, id, null);
      lineas.push('', `👤 @${solo(id)}`);
      lineas.push(`📱 JID (numero): ${numeroJid ? `\`${numeroJid}\`` : 'no se pudo obtener (su privacidad lo oculta)'}`);
      lineas.push(`🆔 LID: ${lid ? `\`${lid}\`` : 'no se pudo obtener'}`);
    }
    await sock.sendMessage(jid, { text: lineas.join('\n'), mentions: objetivos.slice(0, 10) }, { quoted: msg });
  }
};
