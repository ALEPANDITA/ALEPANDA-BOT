const U = require('../../lib/gata-util');
const { exito } = require('../../lib/estilo');
module.exports = {
  name: 'nombrebot', aliases: ['setnamebot', 'botname', 'setbotname'], category: 'owner',
  description: 'Cambia el nombre de perfil del bot: .nombrebot ALEPANDA',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!(await U.exigirOwner(sock, jid, msg))) return;
    const n = U.args(texto);
    if (!n) return U.aviso(sock, jid, msg, `Escribe el nombre: *${prefix}nombrebot ALEPANDA BOT*`, 'FALTA EL NOMBRE');
    await sock.updateProfileName(n.slice(0, 25));
    return sock.sendMessage(jid, { text: exito(`Nombre del bot: *${n.slice(0, 25)}*`, { titulo: 'NOMBRE DEL BOT' }) }, { quoted: msg });
  }
};
