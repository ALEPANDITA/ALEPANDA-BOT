const { leerConfig, guardarConfig } = require('../../lib/config');
const { esOwnerBot } = require('../../lib/permisos');
const { exito, advertencia, refrescarHalloween, navidadActivo } = require('../../lib/estilo');

module.exports = {
  name: 'navidad',
  aliases: ['modonavidad'],
  category: 'owner',
  description: 'Activa o quita el estilo Navidad del menu y de las cajas de texto. Uso: .navidad on / off (solo owner)',
  execute: async (sock, jid, msg, { prefix, texto }) => {
    const config = leerConfig();
    if (!(await esOwnerBot(sock, config, msg))) {
      return sock.sendMessage(jid, { text: advertencia('Solo un owner del bot puede usar este comando.', { titulo: 'SIN PERMISOS', estilo: 'neon' }) }, { quoted: msg });
    }

    const arg = texto.trim().split(/\s+/)[1]?.toLowerCase();
    const prender = ['on', 'si', 'activar', 'prender'].includes(arg);
    const apagar = ['off', 'no', 'quitar', 'apagar'].includes(arg);

    if (!prender && !apagar) {
      return sock.sendMessage(jid, {
        text: `🎄 Navidad esta *${navidadActivo() ? 'ACTIVADA' : 'DESACTIVADA'}*.\nUso: ${prefix}navidad on  |  ${prefix}navidad off`
      }, { quoted: msg });
    }

    config.navidad = prender;
    if (prender) config.halloween = false; // Navidad y Halloween no van juntos
    guardarConfig(config);
    refrescarHalloween(); // limpia el cache de los dos estilos

    await sock.sendMessage(jid, {
      text: exito(prender ? 'Navidad activada 🎄 Escribe .menu para verla.' : 'Navidad desactivada. Vuelve el diseño de siempre.', { titulo: prender ? 'NAVIDAD' : 'DISEÑO NORMAL', estilo: 'neon' })
    }, { quoted: msg });
  }
};
