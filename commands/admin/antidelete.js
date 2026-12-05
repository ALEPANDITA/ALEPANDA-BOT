// PARCHE-ANTIDELETE: .antidelete on | off  (solo admins). El bot recupera los mensajes que borren para todos.
const { esAdminDelGrupo } = require('../../lib/permisos');
const AD = require('../../lib/antidelete');

module.exports = {
  name: 'antidelete',
  aliases: ['antieliminar', 'antiborrar'],
  category: 'admin',
  groupOnly: true,
  description: 'El bot recupera los mensajes que borren para todos. Uso: .antidelete on | off (solo admins)',
  execute: async (sock, jid, msg, { prefix, texto }) => {
    if (!jid.endsWith('@g.us')) return sock.sendMessage(jid, { text: 'Este comando solo funciona en grupos.' }, { quoted: msg });
    const remitente = msg.key.participant || msg.key.remoteJid;
    const { esAdmin } = await esAdminDelGrupo(sock, jid, remitente, msg);
    if (!esAdmin) return sock.sendMessage(jid, { text: 'Solo los admins del grupo pueden usar este comando.' }, { quoted: msg });
    const op = String(texto || '').trim().split(/\s+/)[1];
    const o = (op || '').toLowerCase();
    if (o === 'on' || o === 'activar') {
      AD.activar(jid);
      return sock.sendMessage(jid, { text: '🗑️ *Anti-delete activado.* Desde ahora el bot guarda un rato los mensajes del grupo y, si alguien borra uno para todos, lo vuelve a mostrar.\nPara apagarlo: ' + prefix + 'antidelete off' }, { quoted: msg });
    }
    if (o === 'off' || o === 'desactivar') {
      AD.desactivar(jid);
      return sock.sendMessage(jid, { text: 'Anti-delete apagado. El bot ya no guarda ni recupera mensajes de este grupo.' }, { quoted: msg });
    }
    return sock.sendMessage(jid, { text: 'Anti-delete: ' + (AD.estaActivo(jid) ? 'ACTIVADO' : 'apagado') + '\nUso: ' + prefix + 'antidelete on | off' }, { quoted: msg });
  }
};
