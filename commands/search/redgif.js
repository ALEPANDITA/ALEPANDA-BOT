const { advertencia, error: cajaError } = require('../../lib/estilo');

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const REFERER = 'https://www.redgifs.com/';

function isVideoBuffer(buf) {
  // simple check: MP4 files start with 0x00 0x00 0x00 ?? and contain 'ftyp'
  if (!buf || buf.length < 12) return false;
  const header = buf.slice(4, 12).toString('utf8');
  return header.includes('ftyp');
}

module.exports = {
  name: 'rg',
  aliases: ['redgif', 'redgifs'],
  category: 'search',
  description: 'Busca y descarga GIFs/videos de RedGIFs. Uso: .rg <búsqueda>',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const input = texto.trim().split(/\s+/).slice(1).join(' ').trim();
    const query = input || 'trending';

    try {
      // 1️⃣ Obtener token temporal
      const authRes = await fetch('https://api.redgifs.com/v2/auth/temporary', {
        headers: { 'User-Agent': USER_AGENT }
      });

      if (!authRes.ok) {
        return sock.sendMessage(jid, { text: cajaError(`Error de autenticación en RedGIFs (HTTP ${authRes.status}).`) });
      }

      const { token } = await authRes.json();
      if (!token) {
        return sock.sendMessage(jid, { text: cajaError('No se obtuvo token de RedGIFs.') });
      }

      // 2️⃣ Búsqueda
      const searchUrl = `https://api.redgifs.com/v2/gifs/search?search_text=${encodeURIComponent(query)}&count=20&order=trending`;
      const searchRes = await fetch(searchUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'User-Agent': USER_AGENT,
          'Referer': REFERER,
          'Accept': 'application/json'
        }
      });

      if (!searchRes.ok) {
        return sock.sendMessage(jid, { text: cajaError(`Error en la búsqueda (HTTP ${searchRes.status}).`) });
      }

      const { gifs } = await searchRes.json();
      if (!Array.isArray(gifs) || gifs.length === 0) {
        return sock.sendMessage(jid, { text: advertencia(`No se encontraron resultados para: "${query}".`) });
      }

      // 3️⃣ Seleccionar aleatorio
      const selected = gifs[Math.floor(Math.random() * gifs.length)];
      const urls = selected?.urls;
      if (!urls) {
        return sock.sendMessage(jid, { text: cajaError('Resultado sin URLs válidas.') });
      }

      const candidates = [urls.hd, urls.sd, urls.gif].filter(Boolean);
      let videoBuffer = null;
      let chosenUrl = null;

      // 4️⃣ Intentar descargar (HD → SD → GIF)
      for (const url of candidates) {
        try {
          const res = await fetch(url, {
            headers: {
              'User-Agent': USER_AGENT,
              'Referer': REFERER
            }
          });

          if (!res.ok) continue;
          const ct = res.headers.get('content-type') || '';
          if (!ct.includes('video') && !ct.includes('application/octet-stream')) continue;

          const buf = Buffer.from(await res.arrayBuffer());
          if (!isVideoBuffer(buf)) continue; // evita HTML u otros contenidos

          videoBuffer = buf;
          chosenUrl = url;
          break;
        } catch (_) {
          // seguir con siguiente candidato
        }
      }

      if (!videoBuffer) {
        return sock.sendMessage(jid, { text: cajaError('No se pudo descargar un video válido.') });
      }

      // 5️⃣ Enviar video con mimetype y nombre
      await sock.sendMessage(jid, {
        video: videoBuffer,
        mimetype: 'video/mp4',
        fileName: 'redgif.mp4',
        caption: `🎥 *RedGIFs:* ${query}`
      }, { quoted: msg });

    } catch (err) {
      console.error(err);
      await sock.sendMessage(jid, { text: cajaError('Error al procesar el comando: ' + err.message) });
    }
  }
};