const U = require('../../lib/gata-util');
const { exito } = require('../../lib/estilo');
module.exports = {
  name: 'descgrupo', aliases: ['setdescgrupo', 'newdesc', 'cambiardesc', 'descripciongrupo'], category: 'admin', groupOnly: true,
  description: 'Cambia la descripción del grupo: .descgrupo texto',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!(await U.exigirAdmin(sock, jid, msg))) return;
    const n = U.args(texto);
    if (!n) return U.aviso(sock, jid, msg, `Escribe la descripción nueva: *${prefix}descgrupo Reglas: respeto*`, 'FALTA EL TEXTO');
    await sock.groupUpdateDescription(jid, n.slice(0, 2048));
    return sock.sendMessage(jid, { text: exito('Descripción del grupo actualizada.', { titulo: 'DESCRIPCIÓN' }) }, { quoted: msg });
  }
};
