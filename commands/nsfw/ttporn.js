const { error: cajaError } = require('../../lib/estilo');

async function fetchConTimeout(url, opts = {}, tiempo = 6000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), tiempo);
  try {
    const res = await fetch(url, { ...opts, signal: controller.signal });
    clearTimeout(id);
    return res;
  } catch (e) {
    clearTimeout(id);
    throw e;
  }
}

async function obtenerFallback() {
  try {
    const r = await fetchConTimeout('https://nekos.best/api/v2/pussy', {}, 5000);
    const j = await r.json();
    if (j.results && j.results[0] && j.results[0].url) {
      return { url: j.results[0].url, titulo: 'Fallback NSFW' };
    }
  } catch (_) {}
  return null;
}

module.exports = {
  name: 'ttporn',
  aliases: ['fyptt', 'porn'],
  category: 'nsfw',
  description: 'Manda un video random NSFW. Uso: .ttporn',
  execute: async (sock, jid, msg, { prefix }) => {
    await sock.sendMessage(jid, {
      text: `> *_🔎 BUSCANDO TTPORN_*\n> ⏳ Por favor espera...`
    }, { quoted: msg });

    try {
      let elegido = await obtenerFallback();
      if (!elegido) {
        throw new Error('No se pudo obtener contenido');
      }

      await sock.sendMessage(jid, {
        video: { url: elegido.url },
        caption: `> *_📹 TTPORN_*\n> \`${elegido.titulo}\``,
        mimetype: 'video/mp4'
      }, { quoted: msg });
    } catch (e) {
      console.error('[ttporn] ERROR:', e);
      await sock.sendMessage(jid, { text: cajaError('No pude obtener un video, intenta de nuevo más tarde.') }, { quoted: msg });
    }
  }
};