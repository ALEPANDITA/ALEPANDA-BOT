const { FAMILIAS } = require('../../lib/menu-datos');
const { ejemplo, resumen } = require('../../lib/menu-ejemplo');
const { temaMenuActual, estiloMenu, bloque } = require('../../lib/menu-temas');
const { leerConfig } = require('../../lib/config');

module.exports = FAMILIAS.map((f) => ({
  name: f.info,
  category: f.visible ? (f.categoria || 'general') : 'general',
  ocultoMenu: !f.visible,
  ejemplo: `.${f.info}`,
  description: f.visible
    ? `${f.descripcion}. Ej: .${f.info}`
    : `Explica ${f.titulo.toLowerCase()} y los comandos que van con ${f.principal ? '.' + f.principal : 'ellos'}. Ej: .${f.info}`,
  execute: async (sock, jid, msg, { prefix, comandos }) => {
    const lista = [f.principal, ...f.hijos].filter(Boolean).map((n) => comandos.get(n)).filter(Boolean);
    const E = estiloMenu(temaMenuActual());
    const emojiComando = leerConfig().menuEmoji || '🪄';
    let texto = `${E.banner(`INFO ${f.titulo}`, f.principal ? `Todo lo que va con ${prefix}${f.principal}` : 'Lista rapida', false)}\n\n`;
    texto += bloque(E, f.emoji, f.titulo, lista, prefix, emojiComando, null, { modo: 'info' });
    texto += E.cierreCorto();
    await sock.sendMessage(jid, { text: texto }, { quoted: msg });
  }
}));
