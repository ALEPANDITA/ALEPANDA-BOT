const U = require('../../lib/gata-util');
const { exito } = require('../../lib/estilo');
module.exports = {
  name: 'nombregrupo', aliases: ['setnamegrupo', 'cambiarnombre', 'nuevonombregrupo'], category: 'admin', groupOnly: true,
  description: 'Cambia el nombre del grupo: .nombregrupo Mi grupo',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!(await U.exigirAdmin(sock, jid, msg))) return;
    const n = U.args(texto);
    if (!n) return U.aviso(sock, jid, msg, `Escribe el nombre nuevo: *${prefix}nombregrupo Mi grupo*`, 'FALTA EL NOMBRE');
    if (n.length > 100) return U.aviso(sock, jid, msg, 'WhatsApp permite máximo 100 letras.', 'MUY LARGO');
    await sock.groupUpdateSubject(jid, n);
    return sock.sendMessage(jid, { text: exito(`Nombre del grupo cambiado a *${n}*`, { titulo: 'NOMBRE' }) }, { quoted: msg });
  }
};
