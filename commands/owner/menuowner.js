const { leerConfig } = require('../../lib/config');
const { esOwnerBot } = require('../../lib/permisos');
const { temaMenuActual, estiloMenu, bloque } = require('../../lib/menu-temas');
const { seccionesOwner } = require('../../lib/menuowner');

// En el menu owner "(solo owner)" sobra: todo lo de aqui es solo para owners.
function limpiarDescripcion(texto = '') {
  const limpio = String(texto)
    .replace(/\s*\(solo owners?\)/gi, '')
    .replace(/^solo owners?:\s*/i, '')
    .replace(/\s*solo owners?\.?$/i, '')
    .trim();
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

module.exports = {
  name: 'menuowner',
  aliases: ['ownermenu'],
  category: 'owner',
  description: 'Menu con todos los comandos de owner',
  // index.js: si quien lo escribe no es owner, ni reacciona ni responde (silencio total).
  silencioNoOwner: true,
  execute: async (sock, jid, msg, { prefix, comandos }) => {
    // Doble seguro (index.js ya filtra): quien no sea owner no recibe NADA.
    if (!(await esOwnerBot(sock, leerConfig(), msg))) return;

    const emojiComando = leerConfig().menuEmoji || null; // null = el emoji por defecto de cada tema
    const secciones = seccionesOwner(comandos);
    const total = secciones.reduce((n, s) => n + s.lista.length, 0);
    const E = estiloMenu(temaMenuActual(), true);

    let texto = `${E.banner('MENU OWNER', 'Solo para el Alfa del clan', false)}\n\n`;
    texto += `${E.caja(E.tituloDatos, [
      `${E.ic.prefijo} Prefijo: [ ${prefix} ]`,
      `${E.ic.tecnicas} Comandos de owner: ${total}`
    ])}\n\n`;

    for (const sec of secciones) texto += bloque(E, sec.emoji, sec.titulo, sec.lista, prefix, emojiComando, limpiarDescripcion, { modo: 'owner' });

    texto += E.cierreCorto();

    await sock.sendMessage(jid, { text: texto }, { quoted: msg });
  }
};
