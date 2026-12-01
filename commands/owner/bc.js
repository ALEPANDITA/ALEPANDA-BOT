const U = require('../../lib/gata-util');
const { exito } = require('../../lib/estilo');
module.exports = {
  name: 'bc', aliases: ['difusion', 'broadcast', 'bcgrupos'], category: 'owner',
  description: 'Manda un mensaje a TODOS los grupos del bot: .bc texto (o responde a un texto/imagen)',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!(await U.exigirOwner(sock, jid, msg))) return;
    const q = U.citado(msg);
    const propio = U.args(texto);
    const textoQ = q && (q.conversation || (q.extendedTextMessage || {}).text || (q.imageMessage || {}).caption || '');
    const cuerpo = propio || textoQ;
    const img = (q && q.imageMessage) || (msg.message && msg.message.imageMessage) ? await U.imagen(msg) : null;
    if (!cuerpo && !img) return U.aviso(sock, jid, msg, `Escribe el mensaje: *${prefix}bc Hola a todos* (o responde a un texto o imagen con *${prefix}bc*).`, 'FALTA EL MENSAJE');
    const grupos = Object.keys(await sock.groupFetchAllParticipating());
    await sock.sendMessage(jid, { text: `📢 Enviando a ${grupos.length} grupo(s)...` }, { quoted: msg });
    let ok = 0, mal = 0;
    for (const g of grupos) {
      try { await sock.sendMessage(g, img ? { image: img, caption: `📢 *AVISO DEL BOT*\n\n${cuerpo}` } : { text: `📢 *AVISO DEL BOT*\n\n${cuerpo}` }); ok++; } catch (_) { mal++; }
      await U.dormir(1500);
    }
    return sock.sendMessage(jid, { text: exito(`Enviado a ${ok} grupo(s)${mal ? `, falló en ${mal}` : ''}.`, { titulo: 'DIFUSIÓN' }) }, { quoted: msg });
  }
};
