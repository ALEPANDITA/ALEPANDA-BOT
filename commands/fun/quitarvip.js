// .quitarvip  (alias .qv, .novip)
// Responde a un sticker VIP y te lo manda de nuevo como sticker NORMAL: le borra las marcas VIP del EXIF
// (premium, is-avatar-sticker) y lo reenvia sin isAvatar, para que lo puedas guardar y usar como cualquiera.
// Si el sticker traia sonido, se conserva el sonido (usa  .quitarvip sinaudio  para dejarlo mudo).
//   .quitarvip                  -> mantiene el paquete y el autor que tenia
//   .quitarvip Mi paquete | Yo  -> ademas le cambia el paquete y el autor
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { advertencia, error: cajaError } = require('../../lib/estilo');
const { addExif, PACKNAME_POR_DEFECTO, AUTOR_POR_DEFECTO } = require('../../lib/stickerlib');
const { enviarSonoro, parcheActivo, leerOggOpus } = require('../../lib/stickersonido');

// Lee el paquete y el autor que ya traia el sticker (si se puede)
async function leerMeta(webp) {
  try {
    const m = require('node-webpmux');
    const lib = m.Image ? m : (m.default || m);
    const img = new lib.Image();
    await img.load(webp);
    const t = img.exif ? img.exif.toString('utf8') : '';
    const json = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
    return { packname: json['sticker-pack-name'] || '', author: json['sticker-pack-publisher'] || '', vip: !!(json.premium || json['is-avatar-sticker']) };
  } catch (_) { return { packname: '', author: '', vip: false }; }
}

module.exports = {
  name: 'quitarvip',
  aliases: ['qv', 'novip'],
  category: 'fun',
  description: 'Quita lo VIP a un sticker (responde al sticker). Conserva el sonido si lo tiene.',
  execute: async (sock, jid, msg, { prefix, texto }) => {
    const ctx = msg.message?.extendedTextMessage?.contextInfo || msg.message?.imageMessage?.contextInfo;
    const citado = ctx?.quotedMessage;
    const st = citado?.stickerMessage;
    if (!st) {
      return sock.sendMessage(jid, { text: advertencia(`Responde a un *sticker VIP* con ${prefix}quitarvip y te lo mando como sticker normal.\nSi tiene sonido, lo conserva (${prefix}quitarvip sinaudio para dejarlo mudo).\nTambien: ${prefix}quitarvip Mi paquete | Mi nombre`, { titulo: 'FALTA EL STICKER', estilo: 'kawaii' }) }, { quoted: msg });
    }
    try {
      const resto = String(texto || '').trim().split(/\s+/).slice(1).join(' ').trim();
      const sinAudio = /^sinaudio\b|^mudo\b/i.test(resto);
      const textoMeta = sinAudio ? resto.replace(/^\S+\s*/, '') : resto;

      const webpOriginal = await downloadMediaMessage({ message: citado }, 'buffer', {});
      const meta = await leerMeta(webpOriginal);
      let packname = meta.packname || PACKNAME_POR_DEFECTO;
      let author = meta.author || `${AUTOR_POR_DEFECTO} ${msg.pushName || 'Usuario'}`;
      if (textoMeta) {
        const [p, ...a] = textoMeta.split('|');
        packname = p.trim().slice(0, 60) || packname;
        author = a.join('|').trim().slice(0, 60) || author;
      }
      // EXIF nuevo y limpio: sin premium ni is-avatar-sticker
      const webp = await addExif(webpOriginal, packname, author);

      const audio = st.audioMessage;
      if (audio && !sinAudio && parcheActivo()) {
        try {
          const ogg = await downloadMediaMessage({ message: { audioMessage: audio } }, 'buffer', {});
          const info = leerOggOpus(ogg);
          const segundos = Math.max(1, Math.ceil(info ? info.duracionMs / 1000 : Number(audio.seconds) || 1));
          await enviarSonoro(sock, jid, { webp, ogg, segundos }, { vip: false, quoted: msg });
          return;
        } catch (e) {
          console.error('[quitarvip] no pude conservar el audio, lo mando mudo:', e.message);
        }
      }
      await sock.sendMessage(jid, { sticker: webp }, { quoted: msg });
    } catch (err) {
      console.error('[quitarvip]', err);
      await sock.sendMessage(jid, { text: cajaError('No pude quitarle lo VIP a ese sticker.') }, { quoted: msg });
    }
  }
};
