const { advertencia, error: cajaError } = require('../../lib/estilo');

const COMANDOS = [
  { name: 'anal2', alias: 'a2', search: 'anal' },
  { name: 'cum2', alias: 'c2', search: 'cum' },
  { name: 'blow2', alias: 'b2', search: 'blowjob' },
  { name: 'hand2', alias: 'h2', search: 'handjob' },
  { name: 'les2', alias: 'l2', search: 'lesbian' }
];

module.exports = COMANDOS.map(cmd => ({
  name: cmd.name,
  aliases: [cmd.alias],
  category: 'nsfw',
  description: `Envía un GIF NSFW de ${cmd.search}. Uso: .${cmd.name}`,
  execute: async (sock, jid, msg, { prefix }) => {
    // Paso 1: obtener token temporal y User-Agent
    let token, userAgent;
    try {
      const authRes = await fetch('https://api.redgifs.com/v2/auth/temporary', {
        method: 'GET',
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36' }
      });
      if (!authRes.ok) throw new Error('Respuesta no OK');
      const authJson = await authRes.json();
      token = authJson.token;
      userAgent = authJson.agent || 'Mozilla/5.0';
    } catch (e) {
      console.error(e);
      return sock.sendMessage(jid, { text: advertencia('No se pudo obtener token de RedGIFs.', { titulo: 'ERROR' }) });
    }

    // Paso 2: buscar GIFs
    const searchUrl = `https://api.redgifs.com/v2/gifs/search?search_text=${encodeURIComponent(cmd.search)}&count=30&order=trending`;
    let gifUrl;
    try {
      const searchRes = await fetch(searchUrl, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Referer': 'https://www.redgifs.com/',
          'Origin': 'https://www.redgifs.com/',
          'Accept': 'application/json',
          'User-Agent': userAgent
        }
      });
      if (!searchRes.ok) {
        const errJson = await searchRes.json().catch(() => ({}));
        throw new Error(errJson.error?.message || `HTTP ${searchRes.status}`);
      }
      const data = await searchRes.json();
      if (!Array.isArray(data.results) || data.results.length === 0) {
        throw new Error('No se encontraron resultados.');
      }
      // Filtrar por duración <=30 y obtener url válida
      const valid = data.results.find(v => v.duration <= 30 && (v.urls?.hd || v.urls?.sd));
      if (!valid) throw new Error('No hay clips válidos (≤30s).');
      gifUrl = valid.urls.hd || valid.urls.sd;
    } catch (e) {
      console.error(e);
      return sock.sendMessage(jid, { text: advertencia(`No se pudo obtener contenido: ${e.message}`, { titulo: 'ERROR' }) });
    }

    // Paso 3: descargar video
    try {
      const vidRes = await fetch(gifUrl, {
        headers: { 'User-Agent': userAgent }
      });
      if (!vidRes.ok) throw new Error('Falló la descarga del video.');
      const buffer = Buffer.from(await vidRes.arrayBuffer());

      await sock.sendMessage(jid, {
        video: buffer,
        mimetype: 'video/mp4',
        gifPlayback: true,
        caption: `✨ ${cmd.name}`
      });
    } catch (e) {
      console.error(e);
      await sock.sendMessage(jid, { text: cajaError('Error al enviar el GIF: ' + e.message) });
    }
  }
}));