const fs = require('fs');
const path = require('path');
const U = require('../../lib/gata-util');
const { exito } = require('../../lib/estilo');
const RUTA = path.join(__dirname, '..', '..', 'assets', 'bienvenida', 'fija.img');

// Imagen (normal o enviada como documento, sin comprimir), propia o citada
function mensajeImagen(msg) {
  const fuentes = [msg.message || {}, U.citado(msg) || {}];
  for (const m of fuentes) {
    const x = m.ephemeralMessage?.message || m.viewOnceMessage?.message || m.documentWithCaptionMessage?.message || m;
    if (x.imageMessage) return x;
    if (x.documentMessage && /^image\//.test(x.documentMessage.mimetype || '')) return x;
  }
  return null;
}

module.exports = {
  name: 'fijarbienvenida', aliases: ['bienvenidafija', 'fijabienvenida'], category: 'owner',
  description: 'Guarda la imagen de bienvenida fija (responde a la imagen; mejor enviada como documento). "quitar" la borra',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!(await U.exigirOwner(sock, jid, msg))) return;
    const arg = String(texto || '').trim().split(/\s+/).slice(1).join(' ').toLowerCase();
    if (arg === 'quitar') {
      try { fs.unlinkSync(RUTA); } catch (e) {}
      return sock.sendMessage(jid, { text: exito('Imagen fija quitada. Vuelve la tarjeta automatica.', { titulo: 'BIENVENIDA FIJA' }) }, { quoted: msg });
    }
    const m = mensajeImagen(msg);
    if (!m) return U.aviso(sock, jid, msg, 'Responde a la imagen (mejor enviada como documento) con *' + prefix + 'fijarbienvenida*.', 'FALTA LA IMAGEN');
    try {
      const { downloadMediaMessage } = require('@whiskeysockets/baileys');
      const buf = await downloadMediaMessage({ message: m }, 'buffer', {});
      if (!buf || buf.length < 1000) throw new Error('vacia');
      fs.mkdirSync(path.dirname(RUTA), { recursive: true });
      fs.writeFileSync(RUTA, buf);
      return sock.sendMessage(jid, { text: exito('Guardada (' + Math.round(buf.length / 1024) + ' KB). Ya es la bienvenida de los grupos sin imagen propia.', { titulo: 'BIENVENIDA FIJA' }) }, { quoted: msg });
    } catch (e) {
      console.error('[fijarbienvenida]', e.message);
      return U.aviso(sock, jid, msg, 'No pude guardar la imagen. Intenta de nuevo.', 'ERROR');
    }
  }
};
