const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { advertencia, error: cajaError } = require('../../lib/estilo');
const SS = require('../../lib/stickersonido');
const { prepararSticker } = require('../../lib/sticker-audio');
const { addExif, PACKNAME_POR_DEFECTO, AUTOR_POR_DEFECTO } = require('../../lib/stickerlib');
const clip = require('../../lib/audioclip');

module.exports = {
  name: 'pegaraudio',
  aliases: ['ponerleaudio', 'pegarsonido'],
  category: 'fun',
  description: 'Le pone a un sticker el audio que copiaste antes con .copiaraudio. Puedes usarlo en varios stickers distintos.',
  execute: async (sock, jid, msg, { prefix }) => {
    const citado = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const st = citado?.stickerMessage || citado?.soundStickerMessage?.message?.stickerMessage; // PARCHE-SONIDO
    const remitente = msg.key.participant || msg.key.remoteJid;
    if (!st) {
      return sock.sendMessage(jid, { text: advertencia(`Responde a un *sticker* con ${prefix}pegaraudio para ponerle el audio que copiaste.\n¿No has copiado ninguno? Usa primero ${prefix}copiaraudio respondiendo a un sticker con sonido o a una nota de voz.`, { titulo: 'FALTA EL STICKER' }) }, { quoted: msg });
    }
    const guardado = clip.obtener(remitente);
    if (!guardado) {
      return sock.sendMessage(jid, { text: advertencia(`No tienes ningún audio copiado (o ya venció). Usa ${prefix}copiaraudio respondiendo a un sticker con sonido o a una nota de voz, y luego ${prefix}pegaraudio aquí.`, { titulo: 'NADA COPIADO' }) }, { quoted: msg });
    }
    if (!SS.parcheActivo()) return sock.sendMessage(jid, { text: cajaError('Falta activar el parche de la libreria para stickers con sonido (scripts/parche-sticker-sonido.js) y reiniciar el bot.') }, { quoted: msg });

    try {
      await sock.sendMessage(jid, { text: '🔊 Pegando el audio en el sticker...' }, { quoted: msg });
      const webpOriginal = await downloadMediaMessage({ message: { stickerMessage: st } }, 'buffer', {});
      const preparado = await prepararSticker(webpOriginal, guardado.segundos);
      const webp = await addExif(preparado, PACKNAME_POR_DEFECTO, AUTOR_POR_DEFECTO + ' ' + (msg.pushName || 'Usuario'));
      await SS.enviarSonoro(sock, jid, { webp, ogg: guardado.ogg, segundos: guardado.segundos }, { quoted: msg });
    } catch (err) {
      console.error('[pegaraudio]', err);
      let motivo = 'No pude ponerle el audio a ese sticker.';
      if (err.message === 'NO_WEBP') motivo = 'Ese sticker no se pudo leer. Prueba con otro.';
      await sock.sendMessage(jid, { text: cajaError(motivo) }, { quoted: msg });
    }
  }
};
