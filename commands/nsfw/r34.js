const { advertencia, error: cajaError } = require('../../lib/estilo');
const { getApiKey } = require('../../lib/apikeys');

module.exports = {
  name: 'r34',
  aliases: ['rule34'],
  category: 'nsfw',
  description: 'Busca imágenes anime en Rule34 con filtros de seguridad. Uso: .r34 <tags>',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const input = texto.trim().split(/\s+/).slice(1).join(' ').trim();
    
    // Lista de etiquetas prohibidas para proteger el contenido
    const blacklist = ['-loli', '-shota', '-toddler', '-baby', '-child', '-young', '-underage', '-cub'];
    
    // Si el usuario da etiquetas las usamos, si no usamos '1girl' por defecto
    const userTags = input ? input.split(/\s+/).join(' ') : '1girl';
    const finalTags = `${userTags} ${blacklist.join(' ')}`;

    // Intentar obtener las credenciales si fueron guardadas por el owner
    let authParams = '';
    try {
      const apiKey = getApiKey('rule34');
      if (apiKey) {
        if (apiKey.includes(':')) {
          const [userId, key] = apiKey.split(':');
          authParams = `&user_id=${encodeURIComponent(userId.trim())}&api_key=${encodeURIComponent(key.trim())}`;
        } else {
          authParams = `&api_key=${encodeURIComponent(apiKey.trim())}`;
        }
      }
    } catch (e) {
      // Si la función getApiKey no existe o falla, se ignora
    }

    const apiUrl = `https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&json=1&limit=20&tags=${encodeURIComponent(finalTags)}${authParams}`;

    try {
      const response = await fetch(apiUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36'
        }
      });

      const bodyText = await response.text();

      // Verificar si la API devuelve error de autenticación
      if (bodyText.includes('Missing authentication')) {
        return sock.sendMessage(jid, {
          text: cajaError('La API de Rule34 requiere autenticación (user_id y api_key). Registra tu API key en el bot usando .setapikey rule34 user_id:api_key')
        });
      }

      let data;
      try {
        data = JSON.parse(bodyText);
      } catch (parseErr) {
        return sock.sendMessage(jid, {
          text: cajaError('La API no devolvió una respuesta JSON válida.')
        });
      }

      if (!Array.isArray(data) || data.length === 0) {
        return sock.sendMessage(jid, {
          text: advertencia(`No se encontraron resultados para: "${userTags}"`, { titulo: 'SIN RESULTADOS' })
        });
      }

      // Filtrar publicaciones que contengan file_url válido
      const validPosts = data.filter(p => p && typeof p.file_url === 'string' && p.file_url.trim().length > 0);

      if (validPosts.length === 0) {
        return sock.sendMessage(jid, {
          text: advertencia('No se encontraron imágenes válidas en los resultados.', { titulo: 'SIN RESULTADOS' })
        });
      }

      // Elegir una publicación aleatoria
      const randomPost = validPosts[Math.floor(Math.random() * validPosts.length)];
      const fileUrl = randomPost.file_url;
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
        text: cajaError('Ocurrió un error al conectar con Rule34: ' + err.message)
      });
    }
  }
};