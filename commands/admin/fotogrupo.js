const U = require('../../lib/gata-util');
const { exito } = require('../../lib/estilo');
module.exports = {
  name: 'fotogrupo', aliases: ['setppgrupo', 'ppgrupo', 'cambiarfotogrupo'], category: 'admin', groupOnly: true,
  description: 'Cambia la foto del grupo (responde a una imagen o mándala con .fotogrupo)',
  execute: async (sock, jid, msg, { prefix }) => {
    if (!(await U.exigirAdmin(sock, jid, msg))) return;
    const buf = await U.imagen(msg);
    if (!buf) return U.aviso(sock, jid, msg, `Responde a una imagen con *${prefix}fotogrupo* (o manda la imagen con ese texto).`, 'FALTA LA IMAGEN');
    await sock.updateProfilePicture(jid, buf);
    return sock.sendMessage(jid, { text: exito('Foto del grupo actualizada.', { titulo: 'FOTO' }) }, { quoted: msg });
  }
};
