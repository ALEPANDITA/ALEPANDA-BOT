const U = require('../../lib/gata-util');
const { caja } = require('../../lib/estilo');
module.exports = {
  name: 'bin', aliases: ['binlookup', 'infobin'], category: 'tools',
  description: 'Información de un BIN (primeros 6-8 dígitos de una tarjeta): .bin 457173',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const b = (U.args(texto).match(/\d{6,8}/) || [])[0];
    if (!b) return U.aviso(sock, jid, msg, `Escribe los primeros 6 dígitos: *${prefix}bin 457173*\n(Solo el BIN, nunca el número completo de una tarjeta.)`, 'FALTA EL BIN');
    try {
      const r = await U.web('https://lookup.binlist.net/' + b, { headers: { 'Accept-Version': '3' } });
      if (r.status === 404) return U.aviso(sock, jid, msg, 'No encontré ese BIN.', 'NO ENCONTRADO');
      if (r.status === 429) return U.aviso(sock, jid, msg, 'Demasiadas consultas, espera un rato.', 'LÍMITE');
      const d = await r.json();
      const l = [`💳 *BIN:* ${b}`, `🏷️ *Marca:* ${d.scheme || '—'}`, `🔖 *Tipo:* ${d.type || '—'}`, `⭐ *Categoría:* ${d.brand || '—'}`, `🏦 *Banco:* ${(d.bank && d.bank.name) || '—'}`, `🌎 *País:* ${(d.country && `${d.country.emoji || ''} ${d.country.name}`) || '—'}`];
      return sock.sendMessage(jid, { text: caja(l, { titulo: 'BIN' }) }, { quoted: msg });
    } catch (_) { return U.aviso(sock, jid, msg, 'No pude consultar el BIN ahora.', 'ERROR'); }
  }
};
