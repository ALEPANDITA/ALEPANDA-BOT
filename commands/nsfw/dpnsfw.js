const U = require('../../lib/usuario-objetivo');
const { error: cajaError } = require('../../lib/estilo');

module.exports = {
  name: 'dp',
  aliases: ['dpnsfw', 'nsfwdp'],
  category: 'nsfw',
  description: 'Obtiene una imagen de DP NSFW e interactúa con hasta 3 usuarios etiquetados. Uso: .dp [@usuario1 @usuario2 @usuario3]',
  execute: async (sock, jid, msg) => {
    try {
      const apis = [
        'https://nekos.best/api/v2/neko',
        'https://api.waifu.pics/sfw/waifu',
        'https://nekos.life/api/v2/img/nsfw_neko_gif'
      ];

      let imageUrl = null;
      for (const api of apis) {
        try {
          const res = await fetch(api);
          if (res.ok) {
            const data = await res.json();
            imageUrl = data.url || data.results?.[0]?.url;
            if (imageUrl) break;
          }
        } catch {
          continue;
        }
      }

      if (!imageUrl) {
        throw new Error('Todas las APIs alternas fallaron o no respondieron.');
      }

      const response = await fetch(imageUrl);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const buffer = Buffer.from(await response.arrayBuffer());

      const yo = await U.remitente(sock, jid, msg);
      const extra = await U.etiquetados(sock, jid, msg);
      const extraLimitados = extra.slice(0, 3);

      const allMentions = [yo.jid, ...extraLimitados.map(e => e.jid)].filter(Boolean);

      let caption = '';
      if (extraLimitados.length > 0) {
        const extraTags = extraLimitados.map(e => e.etiqueta).join(', ');
        caption = `${yo.etiqueta} está compartiendo un momento DP con ${extraTags} 🔥`;
      } else {
        caption = `${yo.etiqueta} está disfrutando de una imagen DP 🔥`;
      }

      await sock.sendMessage(jid, {
        image: buffer,
        caption: caption,
        mentions: allMentions
      });

    } catch (err) {
      console.error(err);
      await sock.sendMessage(jid, { text: cajaError('Ocurrió un error al obtener la imagen de la API: ' + err.message) });
    }
  }
};