const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { advertencia, error: cajaError } = require('../../lib/estilo');
const { addExif } = require('../../lib/stickerlib');
const { enviarSonoro, parcheActivo, leerOggOpus } = require('../../lib/stickersonido');

async function limpiarWebp(buffer) {
  const m = require('node-webpmux');
  const lib = m.Image ? m : (m.default || m);
  const img = new lib.Image();
  await img.load(buffer);
  for (const campo of ['exif', 'xmp', 'iccp']) {
    try { img[campo] = null; } catch (_) { /* ese campo no existe en esta version */ }
  }
  return await img.save(null);
}

module.exports = {
  name: 'sinmeta',
  aliases: ['limpiarsticker', 'stickernormal', 'sinexif', 'nometa'],
  category: 'fun',
  description: 'Le borra todos los metadatos (VIP, paquete, autor) a un sticker y lo manda como sticker normal. Responde al sticker.',
  execute: async (sock, jid, msg, { prefix, texto }) => {
    const ctx = msg.message?.extendedTextMessage?.contextInfo || msg.message?.imageMessage?.contextInfo;
    const citado = ctx?.quotedMessage;
    const st = citado?.stickerMessage;
    if (!st) {
      return sock.sendMessage(jid, {
        text: advertencia(`Responde a un *sticker* con ${prefix}sinmeta y te lo mando como sticker normal, sin metadatos.\nSi tiene sonido lo conserva (${prefix}sinmeta sinaudio para dejarlo mudo).\nTambien: ${prefix}sinmeta Mi paquete | Mi nombre`, { titulo: 'FALTA EL STICKER' })
      }, { quoted: msg });
    }
    try {
      const resto = String(texto || '').trim().split(/\s+/).slice(1).join(' ').trim();
      const sinAudio = /^sinaudio\b|^mudo\b/i.test(resto);
      const textoMeta = sinAudio ? resto.replace(/^\S+\s*/, '') : resto;

      const original = await downloadMediaMessage({ message: citado }, 'buffer', {});
      let webp = await limpiarWebp(original);
      if (textoMeta) {
        const [p, ...a] = textoMeta.split('|');
        webp = await addExif(webp, p.trim().slice(0, 60), a.join('|').trim().slice(0, 60));
      }

      const audio = st.audioMessage;
      let avisoSinSonido = ''; // SINMETA-AVISO
      if (audio && !sinAudio && !parcheActivo()) avisoSinSonido = 'Ese sticker tenia sonido, pero falta el parche de la libreria para conservarlo.';
      if (audio && !sinAudio && parcheActivo()) {
        try {
          const ogg = await downloadMediaMessage({ message: { audioMessage: audio } }, 'buffer', {});
          const info = leerOggOpus(ogg);
          const segundos = Math.max(1, Math.ceil(info ? info.duracionMs / 1000 : Number(audio.seconds) || 1));
          await enviarSonoro(sock, jid, { webp, ogg, segundos }, { vip: false, quoted: msg });
          return;
        } catch (e) {
          console.error('[sinmeta] no pude conservar el audio, lo mando mudo:', e.message);
          avisoSinSonido = 'Ese sticker tenia sonido, pero no pude conservarlo y lo mande mudo.';
        }
      }
      await sock.sendMessage(jid, { sticker: webp }, { quoted: msg });
      if (avisoSinSonido) await sock.sendMessage(jid, { text: advertencia(avisoSinSonido, { titulo: 'SIN SONIDO' }) }, { quoted: msg });
    } catch (err) {
      console.error('[sinmeta]', err);
      await sock.sendMessage(jid, { text: cajaError('No pude limpiar ese sticker.') }, { quoted: msg });
    }
  }
};
