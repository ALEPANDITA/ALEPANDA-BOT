const U = require('../../lib/gata-util');
const { leerConfig } = require('../../lib/config');
const { exito } = require('../../lib/estilo');
module.exports = {
  name: 'creargc', aliases: ['newgc', 'gcnew', 'creargrupo'], category: 'owner',
  description: 'Crea un grupo nuevo: .creargc Nombre',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!(await U.exigirOwner(sock, jid, msg))) return;
    const n = U.args(texto);
    if (!n) return U.aviso(sock, jid, msg, `Escribe el nombre: *${prefix}creargc Mi grupo*`, 'FALTA EL NOMBRE');
    const yo = msg.key.participant || msg.key.remoteJid;
    const miembro = String(yo).endsWith('@s.whatsapp.net') ? yo : leerConfig().mainOwner;
    const g = await sock.groupCreate(n.slice(0, 100), [miembro]);
    let link = '';
    try { link = 'https://chat.whatsapp.com/' + (await sock.groupInviteCode(g.id)); } catch (_) { /* sin link */ }
    return sock.sendMessage(jid, { text: exito(`Grupo *${n}* creado.${link ? '\n🔗 ' + link : ''}`, { titulo: 'GRUPO NUEVO' }) }, { quoted: msg });
  }
};
