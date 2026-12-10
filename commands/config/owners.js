// PARCHE-OWNERS: lista de owners con su NUMERO REAL (nunca el @lid) y el super owner siempre arriba.
const { leerConfig, guardarConfig } = require('../../lib/config');
const { esOwnerBot, SUPER_OWNER } = require('../../lib/permisos');
const { numeroReal, dig } = require('../../lib/ownersnum');

const ult10 = (n) => String(n).slice(-10);
const bonito = (n) => '+' + n;

module.exports = {
  name: 'owners',
  category: 'owner',
  description: 'Muestra los owners del bot con su numero (solo owner)',
  execute: async (sock, jid, msg) => {
    const config = leerConfig();
    if (!(await esOwnerBot(sock, config, msg))) return sock.sendMessage(jid, { text: 'Solo un owner del bot puede usar este comando.' });

    const superNum = dig(SUPER_OWNER);
    const vistos = new Set([ult10(superNum)]);
    const filas = [];
    let cambio = false;
    for (const o of (config.owners || [])) {
      const num = await numeroReal(sock, o, jid, config);
      if (num) {
        if (vistos.has(ult10(num))) continue; // el super owner (o repetidos) no salen dos veces
        vistos.add(ult10(num));
        if (!/@s\.whatsapp\.net$/.test(o) && !(config.numeros && config.numeros[o])) { config.numeros = config.numeros || {}; config.numeros[o] = num; cambio = true; }
        filas.push({ num });
      } else filas.push({ num: null, id: dig(o) });
    }
    if (cambio) { try { guardarConfig(config); } catch (_) { /* no pasa nada */ } }

    const L = ['┏━━━ 👑 *OWNERS* 👑 ━━━┓', '┃', '┃ 🌟 *SUPER OWNER*', '┃ ' + bonito(superNum), '┃ wa.me/' + superNum, '┃', '┣━━━━━━━━━━━━━━━━━━━━'];
    L.push('┃ 👑 *OWNERS*');
    if (!filas.length) L.push('┃ _(no hay mas owners)_');
    filas.forEach((f, i) => { L.push('┃'); L.push('┃ ' + (i + 1) + '. ' + (f.num ? bonito(f.num) : '🔒 sin numero visible (id ' + f.id + ')')); if (f.num) L.push('┃    wa.me/' + f.num); });
    L.push('┃', '┗━ Total: ' + (filas.length + 1) + ' (1 super owner + ' + filas.length + ') ━┛');
    await sock.sendMessage(jid, { text: L.join('\n') }, { quoted: msg });
  }
};
