const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { advertencia, error: cajaError } = require('../../lib/estilo');
const SS = require('../../lib/stickersonido');
const { aOgg, borrar } = require('../../lib/sticker-audio');
const clip = require('../../lib/audioclip');

const tmp = (ext) => path.join(os.tmpdir(), 'ca_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex') + '.' + ext);
const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

module.exports = {
  name: 'copiaraudio',
  aliases: ['copiarsonido', 'extraeraudio'],
  category: 'fun',
  description: 'Copia el audio de un sticker con sonido o de una nota de voz, para despues ponerselo a otro sticker con .pegaraudio.',
  execute: async (sock, jid, msg, { prefix }) => {
    const citado = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const sonoro = citado?.soundStickerMessage?.message; // PARCHE-SONIDO: sticker con sonido envuelto
    let stAudio = citado?.stickerMessage?.audioMessage || sonoro?.stickerMessage?.audioMessage || sonoro?.audioMessage;
    if (!stAudio) stAudio = require('../../lib/stsonidos').buscar(msg.message?.extendedTextMessage?.contextInfo?.stanzaId, jid);
    const audioMsg = citado?.audioMessage || msg.message?.audioMessage;
    const remitente = msg.key.participant || msg.key.remoteJid;
    if (!stAudio && !audioMsg) {
      return sock.sendMessage(jid, {
        text: advertencia(`Responde a un *sticker con sonido* o a una *nota de voz* con ${prefix}copiaraudio para guardarlo.\nLuego usa ${prefix}pegaraudio respondiendo a cualquier sticker mudo, las veces que quieras durante ${clip.MINUTOS_VIGENCIA} minutos.`, { titulo: 'FALTA EL AUDIO' })
      }, { quoted: msg });
    }
    if (!SS.parcheActivo()) return sock.sendMessage(jid, { text: cajaError('Falta activar el parche de la libreria para stickers con sonido (scripts/parche-sticker-sonido.js) y reiniciar el bot.') }, { quoted: msg });

    let archivoTmp = null;
    try {
      await sock.sendMessage(jid, { text: '🎧 Copiando el audio...' }, { quoted: msg });
      let ogg, segundos;
      if (stAudio) {
        const buf = await downloadMediaMessage({ message: { audioMessage: stAudio } }, 'buffer', {});
        const info = SS.leerOggOpus(buf);
        if (false && info) { ogg = buf; segundos = Math.max(1, Math.ceil(info.duracionMs / 1000)); }
      }
      if (!ogg) {
        const buf = await downloadMediaMessage({ message: { audioMessage: audioMsg || stAudio } }, 'buffer', {});
        archivoTmp = tmp('bin'); fs.writeFileSync(archivoTmp, buf);
        const r = await aOgg(archivoTmp, 0);
        ogg = r.ogg; segundos = Math.max(1, Math.ceil(r.dur));
      }
      clip.guardar(remitente, { ogg, segundos, origen: stAudio ? 'sticker' : 'nota de voz' });
      await sock.sendMessage(jid, { text: `✅ Audio copiado (${mmss(segundos)}). Ahora responde a cualquier sticker con ${prefix}pegaraudio para ponérselo. Se guarda por ${clip.MINUTOS_VIGENCIA} minutos y lo puedes usar varias veces.` }, { quoted: msg });
    } catch (err) {
      console.error('[copiaraudio]', err);
      let motivo = 'No pude copiar ese audio.';
      if (err.code === 'ENOENT') motivo = 'No encontre ffmpeg en el servidor.';
      await sock.sendMessage(jid, { text: cajaError(motivo) }, { quoted: msg });
    } finally { if (archivoTmp) borrar(archivoTmp); }
  }
};
