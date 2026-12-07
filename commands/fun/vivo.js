module.exports = {
  name: 'vivo', aliases: ['vivostick'], category: 'fun', description: 'Datos de un sticker (responde al sticker)',
  execute: async (sock, jid, msg) => {
    const c = msg.message?.extendedTextMessage?.contextInfo;
    const st = c?.quotedMessage?.stickerMessage;
    if (!st) return sock.sendMessage(jid, { text: 'Responde a un sticker' }, { quoted: msg });
    const raw = (v) => (Buffer.isBuffer(v) || v instanceof Uint8Array) ? '<bytes>' : String(JSON.stringify(v)).slice(0, 60);
    const l = Object.keys(st).filter((k) => k !== 'contextInfo').map((k) => k === 'audioMessage' ? 'audioMessage: ' + Object.keys(st.audioMessage || {}).join(',') : k + ': ' + raw(st[k]));
    await sock.sendMessage(jid, { text: 'quotedMessage: ' + Object.keys(c.quotedMessage).join(',') + '\n' + l.join('\n') }, { quoted: msg });
  }
};
