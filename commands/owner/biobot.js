const U = require('../../lib/gata-util');
const { exito } = require('../../lib/estilo');
module.exports = {
  name: 'biobot', aliases: ['setbiobot', 'botbio', 'estadobot'], category: 'owner',
  description: 'Cambia la bio (info) del bot: .biobot texto',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!(await U.exigirOwner(sock, jid, msg))) return;
    const n = U.args(texto);
    if (!n) return U.aviso(sock, jid, msg, `Escribe la bio: *${prefix}biobot Bot de WhatsApp 🐼*`, 'FALTA EL TEXTO');
    await sock.updateProfileStatus(n.slice(0, 139));
    return sock.sendMessage(jid, { text: exito('Bio del bot actualizada.', { titulo: 'BIO DEL BOT' }) }, { quoted: msg });
  }
};
