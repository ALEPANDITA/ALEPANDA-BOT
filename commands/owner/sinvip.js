const { generateWAMessageFromContent } = require('@whiskeysockets/baileys');
const { leerConfig } = require('../../lib/config');
const { esOwnerBot } = require('../../lib/permisos');
function buscar(m) {
  let x = m;
  for (let i = 0; i < 5 && x; i++) {
    if (x.lottieStickerMessage?.message?.stickerMessage) return x.lottieStickerMessage.message.stickerMessage;
    if (x.stickerMessage && x.stickerMessage.isLottie) return x.stickerMessage;
    const k = Object.keys(x).find((n) => x[n] && x[n].message);
    x = k ? x[k].message : null;
  }
  return null;
}
module.exports = {
  name: 'sinvip', aliases: ['quitarvip'], category: 'owner', // PARCHE-REORGANIZAR: se quito el alias 'sinmeta', chocaba con el comando sinmeta.js (otro comando distinto) description: 'Reenvia un sticker Lottie (pantalla completa) sin la marca premium. Responde al sticker. ".sinvip igual" lo reenvia sin cambios.',
  execute: async (sock, jid, msg, { texto } = {}) => {
    if (!(await esOwnerBot(sock, leerConfig(), msg))) return sock.sendMessage(jid, { text: 'Solo un owner del bot puede usar este comando.' }, { quoted: msg });
    const ctx = Object.values(msg.message || {}).map((v) => v && v.contextInfo).find((c) => c && c.quotedMessage);
    const orig = ctx && buscar(ctx.quotedMessage);
    if (!orig) return sock.sendMessage(jid, { text: 'Responde a un sticker Lottie (los de pantalla completa).' }, { quoted: msg });
    const st = { ...orig };
    if (!/\bigual\b/i.test(texto || '')) delete st.premium;
    const md = orig.contextInfo && orig.contextInfo.mediaDomainInfo;
    st.contextInfo = md ? { mediaDomainInfo: md } : undefined;
    if (!st.contextInfo) delete st.contextInfo;
    const m = generateWAMessageFromContent(jid, { lottieStickerMessage: { message: { stickerMessage: st } } }, { userJid: sock.user.id });
    await sock.relayMessage(jid, m.message, { messageId: m.key.id });
  }
};
