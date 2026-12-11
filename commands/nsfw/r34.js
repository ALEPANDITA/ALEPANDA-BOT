const { advertencia, error: cajaError } = require('../../lib/estilo');
const { getApiKey } = require('../../lib/apikeys');

module.exports = {
  name: 'r34',
  aliases: ['rule34'],
  category: 'nsfw',
  description: 'Busca imágenes en Rule34 o Gelbooru. Uso: .r34 <tags>',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const input = texto.trim().split(/\s+/).slice(1).join(' ').trim();
    
    // Lista de etiquetas prohibidas para proteger el contenido
    const blacklist = ['-loli', '-shota', '-toddler', '-baby', '-child', '-young', '-underage', '-cub'];
    const userTags = input ? input.split(/\s+/).join(' ') : '1girl';
    const finalTags = `${userTags} ${blacklist.join(' ')}`;

    // Intentar leer la API key configurada por el owner para rule34
    const apiKeyRaw = getApiKey('rule34');
    let apiUrl = '';
    let isGelbooru = false;

    if (apiKeyRaw) {
      // Formato esperado: user_id:api_key o solo api_key dependiendo de cómo lo guarde el owner
      const parts = apiKeyRaw.split(':');
      const userId = parts.length > 1 ? parts[0] : '';
      const apiKey = parts.length > 1 ? parts[1] : parts[0];
      
      apiUrl = `https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&json=1&limit=50&tags=${encodeURIComponent(finalTags)}`;
      if (userId && apiKey) {
        apiUrl += `&user_id=${userId}&api_key=${apiKey}`;
      }
    } else {
      // Si no hay API key para rule34, usamos Gelbooru directamente como respaldo público y estable
      isGelbooru = true;
      apiUrl = `https://gelbooru.com/index.php?page=dapi&s=post&q=index&json=1&limit=50&tags=${encodeURIComponent(finalTags)}`;
    }

    try {
      let response = await fetch(apiUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36'
        }
      });

      let bodyText = await response.text();
      let data;
      try {
        data = JSON.parse(bodyText);
      } catch (parseErr) {
        data = null;
      }

      // Si falló rule34 por autenticación o error, intentamos respaldo con Gelbooru automáticamente
      if ((!data || (Array.isArray(data) && data.length === 0) || data.success === false) && !isGelbooru) {
        apiUrl = `https://gelbooru.com/index.php?page=dapi&s=post&q=index&json=1&limit=50&tags=${encodeURIComponent(finalTags)}`;
        response = await fetch(apiUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36'
          }
        });
        bodyText = await response.text();
        try {
          data = JSON.parse(bodyText);
        } catch (e) {
          data = [];
        }
      }

      const posts = Array.isArray(data) ? data : (data && data.post ? data.post : []);

      if (!Array.isArray(posts) || posts.length === 0) {
        return sock.sendMessage(jid, {
          text: advertencia(`No se encontraron resultados para: "${userTags}"`, { titulo: 'SIN RESULTADOS' })
        });
      }

      const validPosts = posts.filter(p => {
        const fileUrl = p && (p.file_url || p.sample_url);
        if (!fileUrl || typeof fileUrl !== 'string') return false;
        return !fileUrl.endsWith('.zip') && !fileUrl.endsWith('.swf');
      });

      if (validPosts.length === 0) {
        return sock.sendMessage(jid, {
          text: advertencia('No se encontraron imágenes válidas en los resultados.', { titulo: 'SIN RESULTADOS' })
        });
      }

      const randomPost = validPosts[Math.floor(Math.random() * validPosts.length)];
      const fileUrl = randomPost.file_url || randomPost.sample_url;
      const isVideo = fileUrl.endsWith('.mp4') || fileUrl.endsWith('.webm');

      const caption = `🔥 *Rule34 Search*\n📌 *Tags:* ${userTags}\n🆔 *ID:* ${randomPost.id || 'Desconocido'}`;

      if (isVideo) {
        await sock.sendMessage(jid, {
          video: { url: fileUrl },
          caption
        }, { quoted: msg });
      } else {
        await sock.sendMessage(jid, {
          image: { url: fileUrl },
          caption
        }, { quoted: msg });
      }

    } catch (err) {
      console.error('Error en comando r34:', err);
      await sock.sendMessage(jid, {
        text: cajaError('Ocurrió un error al conectar con el servidor: ' + err.message)
      });
    }
  }
};