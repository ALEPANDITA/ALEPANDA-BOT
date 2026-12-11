const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { advertencia, error: cajaError } = require('../../lib/estilo');
const { leerConfig } = require('../../lib/config');
const { esOwnerBot } = require('../../lib/permisos');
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

// PARCHE-SINMETA-DIAG: imprime en consola la forma real del sticker citado (sin el contenido, solo
// las banderas y tamaños) para poder ver por que un tipo de sticker en particular no se procesa bien.
function diagnostico(citado, st) {
  try {
    const campos = {};
    for (const k of Object.keys(st || {})) {
      const v = st[k];
      campos[k] = Buffer.isBuffer(v) ? `<buffer ${v.length}b>` : (v && typeof v === 'object' && !Array.isArray(v) ? '<objeto>' : v);
    }
    console.log('[sinmeta][diagnostico] tipo del mensaje citado:', Object.keys(citado || {}).join(', '));
    console.log('[sinmeta][diagnostico] campos de stickerMessage:', JSON.stringify(campos));
  } catch (e) { console.error('[sinmeta][diagnostico] fallo al inspeccionar:', e.message); }
}

// Antes solo se detectaba un sticker citado cuando se respondia con TEXTO o con una FOTO (".sinmeta" como
// texto, o una foto con ".sinmeta" de pie de foto). Si en vez de texto respondes al sticker con OTRO
// sticker (por ejemplo, reenviando ".sinmeta" como sticker, o cualquier respuesta tipo sticker), el
// mensaje llega como stickerMessage con su propio contextInfo, y antes no se revisaba ese caso.
function obtenerCitado(msg) {
  const m = msg.message || {};
  return m.extendedTextMessage?.contextInfo
    || m.imageMessage?.contextInfo
    || m.videoMessage?.contextInfo
    || m.stickerMessage?.contextInfo
    || m.buttonsResponseMessage?.contextInfo
    || m.templateButtonReplyMessage?.contextInfo
    || null;
}

module.exports = {
  name: 'sinmeta',
  aliases: ['limpiarsticker', 'stickernormal', 'sinexif', 'nometa'],
  category: 'owner',
  description: 'Le borra todos los metadatos (VIP, paquete, autor) a un sticker y lo manda como sticker normal. Responde al sticker.',
  execute: async (sock, jid, msg, { prefix, texto }) => {
    if (!(await esOwnerBot(sock, leerConfig(), msg))) return sock.sendMessage(jid, { text: 'Solo un owner del bot puede usar este comando.' }, { quoted: msg });
    const ctx = obtenerCitado(msg);
    const citado = ctx?.quotedMessage;
    const st = citado?.stickerMessage;
    if (!st) {
      // PARCHE-SINMETA-DIAG: si llego un mensaje citado pero sin stickerMessage, dejamos huella de que tipo era
      if (citado) console.log('[sinmeta][diagnostico] se cito algo, pero no es un sticker. Tipo citado:', Object.keys(citado).join(', '));
      return sock.sendMessage(jid, {
        text: advertencia(`Responde a un *sticker* con ${prefix}sinmeta y te lo mando como sticker normal, sin metadatos.\nSi tiene sonido lo conserva (${prefix}sinmeta sinaudio para dejarlo mudo).\nTambien: ${prefix}sinmeta Mi paquete | Mi nombre`, { titulo: 'FALTA EL STICKER' })
      }, { quoted: msg });
    }
    diagnostico(citado, st); // PARCHE-SINMETA-DIAG
    try {
      const resto = String(texto || '').trim().split(/\s+/).slice(1).join(' ').trim();
      const sinAudio = /^sinaudio\b|^mudo\b/i.test(resto);
      const textoMeta = sinAudio ? resto.replace(/^\S+\s*/, '') : resto;

      let original;
      try {
        original = await downloadMediaMessage({ message: citado }, 'buffer', {});
      } catch (e) {
        console.error('[sinmeta] no pude descargar el sticker original:', e.message);
        return sock.sendMessage(jid, { text: cajaError('No pude descargar ese sticker (puede que ya haya expirado o sea de "ver una vez").') }, { quoted: msg });
      }

      let webp;
      try {
        webp = await limpiarWebp(original);
      } catch (e) {
        // PARCHE-SINMETA-DIAG: aqui es donde fallarian los stickers "de pantalla completa" si no son un WebP normal
        console.error('[sinmeta] el sticker citado no se pudo leer como WebP normal:', e.message, '| primeros bytes:', original?.slice(0, 16).toString('hex'));
        return sock.sendMessage(jid, { text: cajaError('Ese sticker no es un WebP normal (puede ser uno de los nuevos stickers de avatar/IA de WhatsApp), así que no lo puedo limpiar todavía.') }, { quoted: msg });
      }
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
