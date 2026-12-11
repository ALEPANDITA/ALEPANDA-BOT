const { leerDB, guardarDB, getUsuario } = require('../../lib/db');
const { llaveRemitente, llavePersona, objetivoDe } = require('../../lib/economiaid');
const hackeo = require('../../lib/hackeo');
const COOLDOWN = 10 * 60 * 1000; // pon 0 para quitar la espera entre hackeos
const E = (h) => String.fromCodePoint(h);
module.exports = {
  name: 'hackear',
  aliases: ['hack'],
  category: 'economia',
  description: 'Hackea el banco de alguien: responde bien la contrasena y le sacas el 5% de su banco (mencion o responde)',
  execute: async (sock, jid, msg, { prefix, texto }) => {
    const objetivo = objetivoDe(msg, texto);
    if (!objetivo) return sock.sendMessage(jid, { text: 'Menciona o responde a alguien: ' + prefix + 'hackear @usuario' }, { quoted: msg });
    const db = leerDB();
    const llaveYo = await llaveRemitente(sock, jid, db, msg);
    const llaveVictima = await llavePersona(sock, jid, db, objetivo);
    if (llaveYo === llaveVictima) return sock.sendMessage(jid, { text: 'No puedes hackear tu propio banco.' }, { quoted: msg });
    if (hackeo.activa(jid, llaveYo)) return sock.sendMessage(jid, { text: 'Ya tienes un hackeo en curso, responde la contrasena.' }, { quoted: msg });
    const yo = getUsuario(db, llaveYo);
    const victima = getUsuario(db, llaveVictima);
    const espera = (yo.lastHackeo || 0) + COOLDOWN - Date.now();
    if (espera > 0) { guardarDB(db); return sock.sendMessage(jid, { text: 'Espera ' + Math.ceil(espera / 60000) + ' minuto(s) para volver a hackear.' }, { quoted: msg }); }
    if (victima.infinito) return sock.sendMessage(jid, { text: E(0x1F6E1) + ' Ese banco esta blindado, no se puede hackear.' }, { quoted: msg });
    if ((Number(victima.banco) || 0) < 100) return sock.sendMessage(jid, { text: 'Ese banco casi esta vacio, no vale la pena hackearlo.' }, { quoted: msg });
    yo.lastHackeo = Date.now();
    guardarDB(db);
    const num = objetivo.split('@')[0].split(':')[0];
    const p = hackeo.iniciar({ sock, jid, llaveHacker: llaveYo, llaveVictima, idVictima: objetivo });
    await sock.sendMessage(jid, {
      text: E(0x1F4BB) + ' *HACKEANDO EL BANCO DE @' + num + '*\n\nPara entrar necesitas la *contrasena*: ' + p.q + '?\n\nResponde aqui en el chat, sin comando. Tienes ' + (hackeo.TIEMPO_MS / 1000) + ' segundos.',
      mentions: [objetivo]
    }, { quoted: msg });
  }
};
