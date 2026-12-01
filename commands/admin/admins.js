const { caja } = require('../../lib/estilo');
module.exports = {
  name: 'admins', aliases: ['listadmins', 'adminlist', 'staff'], category: 'admin', groupOnly: true,
  description: 'Lista los admins del grupo',
  execute: async (sock, jid, msg) => {
    const m = await sock.groupMetadata(jid);
    const admins = m.participants.filter((p) => p.admin);
    const l = admins.map((a, i) => `${i + 1}. ${a.admin === 'superadmin' ? '👑' : '🛡️'} @${String(a.id).split('@')[0].split(':')[0]}`);
    return sock.sendMessage(jid, { text: caja([`Total: *${admins.length}*`, '', ...l], { titulo: 'ADMINS DEL GRUPO' }), mentions: admins.map((a) => a.id) }, { quoted: msg });
  }
};
