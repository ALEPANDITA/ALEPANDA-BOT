const { advertencia, error: cajaError } = require('../../lib/estilo');

// Palabras clave prohibidas en etiquetas para descartar contenido inapropiado con menores o edades ambiguas
const PALABRAS_PROHIBIDAS = ['loli', 'shota', 'underage', 'child', 'toddler', 'kid', 'young', 'cub', 'baby', 'lolicon', 'shotacon'];

function contieneEtiquetaProhibida(tags) {
  if (!Array.isArray(tags)) return false;
  return tags.some(tag => {
    const nombre = (tag.name || '').toLowerCase();
    const slug = (tag.slug || '').toLowerCase();
    return PALABRAS_PROHIBIDAS.some(bad => nombre.includes(bad) || slug.includes(bad));
  });
}

module.exports = {
  name: 'nsfwwaifu',
  aliases: ['waifunsfw'],
  category: 'adultos',
  description: 'Obtén una imagen anime NSFW aleatoria de Waifu API.',
  execute: async (sock, jid, msg) => {
    try {
      const res = await fetch('https://api.waifu.best/images?IsNsfw=True&PageSize=10');
      
      if (!res.ok) {
        throw new Error(`Respuesta HTTP no válida: ${res.status}`);
      }

      const data = await res.json();
      const items = (data && Array.isArray(data.items)) ? data.items : [];

      // Filtrar elementos seguros y válidos según requerimientos
      const validos = items.filter(item => {
        if (!item || !item.url || typeof item.url !== 'string') return false;
        if (item.isNsfw !== true) return false;
        if (contieneEtiquetaProhibida(item.tags)) return false;
        return true;
      });

      if (validos.length === 0) {
        return sock.sendMessage(jid, {
          text: advertencia('No se encontraron imágenes NSFW disponibles en este momento.', { titulo: 'SIN RESULTADOS' })
        });
      }

      // Seleccionar una imagen aleatoria de la lista filtrada
      const seleccionado = validos[Math.floor(Math.random() * validos.length)];

      const listaEtiquetas = Array.isArray(seleccionado.tags)
        ? seleccionado.tags.map(t => t.name).filter(Boolean).join(', ')
        : '';

      const caption = `🔞 *NSFW Waifu*\n` + (listaEtiquetas ? `📌 *Etiquetas:* ${listaEtiquetas}` : '');

      await sock.sendMessage(jid, {
        image: { url: seleccionado.url },
        caption
      });

    } catch (err) {
      console.error(err);
      await sock.sendMessage(jid, {
        text: cajaError('Ocurrió un error al obtener la imagen NSFW.')
      });
    }
  }
};