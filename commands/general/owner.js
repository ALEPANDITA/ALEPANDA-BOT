const { SUPER_OWNER } = require('../../lib/superowner');

// PARCHE-DUENO: tarjeta del creador (texto bonito con mencion + link de GitHub) y despues su contacto para guardarlo.
const GITHUB = 'https://github.com/ALEPANDITA/ALEPANDA-BOT';

module.exports = {
  name: 'owner',
  aliases: ['creador', 'dev', 'dueño', 'dueno'],
  category: 'general',
  description: 'Muestra al dueño y creador del bot',
  execute: async (sock, jid, msg) => {
    const numero = SUPER_OWNER.split('@')[0];
    const texto = [
      '┏━━━━━ 🐼 *ALEPANDA BOT* 🐼 ━━━━━┓',
      '┃',
      '┃ 👑 *DUEÑO Y CREADOR DEL BOT*',
      '┃',
      `┃ 🤖 Bot: @alepandabot`,
      `┃ 🙋 Creador: @${numero}`,
      '┃',
      `┃ 📱 *Número:* +${numero}`,
      `┃ 💬 wa.me/${numero}`,
      '┃',
      '┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
      '┃ 💻 *GitHub del bot* (toca y copia):',
      `┃ ${GITHUB}`,
      '┃',
      '┃ ✨ Hecho con cariño en México 🇲🇽',
      '┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛'
    ].join('\n');
    await sock.sendMessage(jid, { text: texto, mentions: [SUPER_OWNER] }, { quoted: msg });

  }
};
