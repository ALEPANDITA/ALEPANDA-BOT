const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { leerConfig } = require('../../lib/config');
const { esOwnerBot } = require('../../lib/permisos');
const PY = `import zipfile,sys
z=zipfile.ZipFile(sys.argv[1])
for i in z.infolist():
    print(i.filename,i.file_size)
    if i.file_size<2500 and not i.is_dir():
        print('   ',z.read(i)[:600].decode('utf8','replace').replace(chr(10),' '))`;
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
  name: 'lottieinfo', aliases: ['wasinfo'], category: 'fun', description: 'Muestra lo que trae por dentro un sticker Lottie (responde al sticker). Solo owner.',
  execute: async (sock, jid, msg) => {
    if (!(await esOwnerBot(sock, leerConfig(), msg))) return sock.sendMessage(jid, { text: 'Solo un owner del bot puede usar este comando.' }, { quoted: msg });
    const ctx = Object.values(msg.message || {}).map((v) => v && v.contextInfo).find((c) => c && c.quotedMessage);
    const orig = ctx && buscar(ctx.quotedMessage);
    if (!orig) return sock.sendMessage(jid, { text: 'Responde a un sticker Lottie.' }, { quoted: msg });
    const chunks = [];
    for await (const c of await downloadContentFromMessage(orig, 'sticker')) chunks.push(c);
    const buf = Buffer.concat(chunks);
    const p = path.join(os.tmpdir(), 'wa_' + Date.now() + '.was');
    fs.writeFileSync(p, buf);
    let out;
    try { out = execFileSync('python3', ['-c', PY, p], { encoding: 'utf8' }); } catch (e) { out = 'No se pudo abrir como zip (' + buf.length + ' bytes). Primeros bytes: ' + buf.slice(0, 8).toString('hex'); }
    try { fs.unlinkSync(p); } catch (_) {}
    return sock.sendMessage(jid, { text: '```' + out.slice(0, 3000) + '```' }, { quoted: msg });
  }
};
