const U = require('../../lib/gata-util');
const { exito } = require('../../lib/estilo');
module.exports = {
  name: 'fotobot', aliases: ['setppbot', 'botpp', 'ppbot'], category: 'owner',
  description: 'Cambia la foto de perfil del bot (responde a una imagen)',
  execute: async (sock, jid, msg, { prefix }) => {
    if (!(await U.exigirOwner(sock, jid, msg))) return;
    const buf = await U.imagen(msg);
    if (!buf) return U.aviso(sock, jid, msg, `Responde a una imagen con *${prefix}fotobot* (o mándala con ese texto).`, 'FALTA LA IMAGEN');
    const yo = String((sock.user && sock.user.id) || '').replace(/:\d+@/, '@');
    await sock.updateProfilePicture(yo, buf);
    return sock.sendMessage(jid, { text: exito('Foto del bot actualizada.', { titulo: 'FOTO DEL BOT' }) }, { quoted: msg });
  }
};
