const U = require('../../lib/gata-util');
const { exito } = require('../../lib/estilo');
module.exports = {
  name: 'unirse', aliases: ['joingrupo', 'unete', 'entrargrupo'], category: 'owner',
  description: 'Hace que el bot entre a un grupo: .unirse https://chat.whatsapp.com/...',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!(await U.exigirOwner(sock, jid, msg))) return;
    const m = U.args(texto).match(/chat\.whatsapp\.com\/([A-Za-z0-9]{10,})/);
    if (!m) return U.aviso(sock, jid, msg, `Pon el link del grupo: *${prefix}unirse https://chat.whatsapp.com/XXXX*`, 'FALTA EL LINK');
    try { await sock.groupAcceptInvite(m[1]); } catch (e) { return U.aviso(sock, jid, msg, 'No pude entrar (link vencido, grupo lleno o el bot fue sacado).', 'NO SE PUDO'); }
    return sock.sendMessage(jid, { text: exito('Ya entré al grupo 🐼', { titulo: 'UNIRSE' }) }, { quoted: msg });
  }
};
