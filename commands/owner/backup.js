const fs = require('fs');
const path = require('path');
const U = require('../../lib/gata-util');
const { leerConfig } = require('../../lib/config');
module.exports = {
  name: 'backup', aliases: ['respaldo', 'copiadb'], category: 'owner',
  description: 'Te manda por privado una copia de la base de datos y la config',
  execute: async (sock, jid, msg) => {
    if (!(await U.exigirOwner(sock, jid, msg))) return;
    const dest = String(jid).endsWith('@g.us') ? leerConfig().mainOwner : jid;
    const fecha = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    let n = 0;
    for (const f of ['database.json', 'config.json']) {
      const ruta = path.join(__dirname, '..', '..', f);
      if (!fs.existsSync(ruta)) continue;
      await sock.sendMessage(dest, { document: fs.readFileSync(ruta), mimetype: 'application/json', fileName: `${f.replace('.json', '')}-${fecha}.json` });
      n++;
    }
    if (dest !== jid) await sock.sendMessage(jid, { text: `📦 Respaldo enviado a tu privado (${n} archivo(s)).` }, { quoted: msg });
    if (!n) await sock.sendMessage(jid, { text: 'No encontré archivos para respaldar.' }, { quoted: msg });
  }
};
