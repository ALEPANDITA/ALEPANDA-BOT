const U = require('../../lib/gata-util');
const { caja } = require('../../lib/estilo');
module.exports = {
  name: 'infogrupo', aliases: ['groupinfo', 'gpinfo', 'infogp'], category: 'admin', groupOnly: true,
  description: 'Información del grupo',
  execute: async (sock, jid, msg) => {
    const m = await sock.groupMetadata(jid);
    const admins = m.participants.filter((p) => p.admin);
    const fecha = m.creation ? new Date(m.creation * 1000).toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' }) : 'desconocida';
    const dueno = m.owner || (admins.find((a) => a.admin === 'superadmin') || {}).id;
    const l = [
      `📛 *Nombre:* ${m.subject}`, `🆔 *ID:* ${jid}`, `📅 *Creado:* ${fecha}`,
      dueno ? `👑 *Creador:* @${String(dueno).split('@')[0].split(':')[0]}` : '👑 *Creador:* desconocido',
      `👥 *Miembros:* ${m.participants.length}`, `🛡️ *Admins:* ${admins.length}`,
      `💬 *Quién escribe:* ${m.announce ? 'solo admins' : 'todos'}`, `⚙️ *Quién edita el grupo:* ${m.restrict ? 'solo admins' : 'todos'}`,
      m.ephemeralDuration ? `⏳ *Mensajes temporales:* ${Math.round(m.ephemeralDuration / 86400)} día(s)` : '',
      '', `📝 *Descripción:*\n${(m.desc || 'sin descripción').slice(0, 600)}`
    ].filter((x) => x !== '');
    const texto = caja(l, { titulo: 'INFO DEL GRUPO' });
    let foto = null; try { foto = await sock.profilePictureUrl(jid, 'image'); } catch (_) { foto = null; }
    const mentions = dueno ? [dueno] : [];
    if (foto) return sock.sendMessage(jid, { image: { url: foto }, caption: texto, mentions }, { quoted: msg });
    return sock.sendMessage(jid, { text: texto, mentions }, { quoted: msg });
  }
};
