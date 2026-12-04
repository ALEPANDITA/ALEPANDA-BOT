const { error: cajaError } = require('../../lib/estilo');
const { enviarReaccion } = require('../../lib/animereact');

module.exports = {
  name: 'nekogif',
  category: 'nsfw',
  description: 'Envía un GIF anime NSFW de neko. Uso: .nekogif',
  execute: async (sock, jid, msg) => {
    return enviarReaccion(sock, jid, msg, {
      tipo: 'nekogif',
      emoji: '🔥',
      obtener: async () => {
        const response = await fetch('https://nekos.best/api/v2/nekos?amount=1');
        if (!response.ok) {
          throw new Error(`Error HTTP: ${response.status}`);
        }
        const data = await response.json();
        const item = data && data.results && data.results[0];
        if (!item || !item.url) {
          throw new Error('La API de nekos.best no devolvió un link válido.');
        }
        return { url: item.url };
      }
    });
  }
};