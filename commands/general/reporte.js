const U = require('../../lib/gata-util');
const { leerConfig } = require('../../lib/config');
const { exito } = require('../../lib/estilo');
const ultimo = new Map();
module.exports = {
  name: 'reporte', aliases: ['report', 'bug', 'sugerencia', 'suggest', 'sug', 'idea'], category: 'general',
  description: 'Manda un reporte, bug o sugerencia a los owners: .reporte texto',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const t = U.args(texto);
    if (t.length < 10) return U.aviso(sock, jid, msg, `Cuéntame con más detalle (mínimo 10 letras): *${prefix}reporte el comando .play no responde*`, 'REPORTE');
    const quien = msg.key.participant || msg.key.remoteJid;
    if (Date.now() - (ultimo.get(quien) || 0) < 60000) return U.aviso(sock, jid, msg, 'Espera un minuto antes de mandar otro reporte.', 'CALMA');
    ultimo.set(quien, Date.now());
    const cfg = leerConfig();
    const aviso = `📬 *NUEVO REPORTE*\n\n👤 De: @${String(quien).split('@')[0].split(':')[0]}\n💬 Chat: ${jid}\n\n${t.slice(0, 1500)}`;
    let n = 0;
    const { SUPER_OWNER } = require('../../lib/superowner'); // PARCHE-REPORTE-SUPER
    for (const o of [...new Set([SUPER_OWNER, ...(cfg.superOwners || [])])].filter(Boolean)) { try { await sock.sendMessage(o, { text: aviso, mentions: [quien] }); n++; } catch (_) { /* owner inalcanzable */ } }
    return sock.sendMessage(jid, { text: exito(n ? 'Listo, mandé tu mensaje a los owners. ¡Gracias! 🐼' : 'No pude entregarlo ahora, intenta más tarde.', { titulo: 'REPORTE' }) }, { quoted: msg });
  }
};
