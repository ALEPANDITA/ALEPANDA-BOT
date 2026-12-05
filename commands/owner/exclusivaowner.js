// PARCHE-EXCLUSIVA: el owner da o quita el acceso a la tarjeta exclusiva
const { leerConfig } = require('../../lib/config');
const { leerDB, guardarDB, getUsuario } = require('../../lib/db');
const { esOwnerBot } = require('../../lib/permisos');
const { resolverReceptor } = (() => { try { return { resolverReceptor: require('./darmoney')._resolverReceptor }; } catch (_) { return {}; } })();
const num = (j) => String(j || '').split('@')[0].split(':')[0];

async function soloOwner(sock, jid, msg) {
  if (await esOwnerBot(sock, leerConfig(), msg)) return true;
  await sock.sendMessage(jid, { text: 'Solo un owner del bot puede usar este comando.' }, { quoted: msg });
  return false;
}
async function objetivoDe(sock, jid, msg, db) {
  const ci = msg.message?.extendedTextMessage?.contextInfo;
  const objetivo = ci?.mentionedJid?.[0] || ci?.participant;
  if (!objetivo) return null;
  let clave = objetivo;
  if (resolverReceptor) { try { clave = (await resolverReceptor(sock, jid, objetivo, db)).clave || objetivo; } catch (_) { clave = objetivo; } }
  return { objetivo, clave };
}

module.exports = [
  {
    name: 'darexclusiva',
    aliases: ['daracceso', 'darvip'],
    category: 'owner',
    description: 'Da acceso a la tarjeta de perfil exclusiva a alguien (solo owner). Menciona o responde a la persona.',
    execute: async (sock, jid, msg, { prefix }) => {
      if (!(await soloOwner(sock, jid, msg))) return;
      const db = leerDB();
      const t = await objetivoDe(sock, jid, msg, db);
      if (!t) return sock.sendMessage(jid, { text: 'Menciona o responde a alguien: ' + prefix + 'darexclusiva @usuario' }, { quoted: msg });
      const u = getUsuario(db, t.clave);
      if (!u.exclusiva || typeof u.exclusiva !== 'object') u.exclusiva = {};
      u.exclusiva.acceso = true; u.exclusiva.activa = true;
      guardarDB(db);
      return sock.sendMessage(jid, {
        text: '👑 @' + num(t.objetivo) + ' ahora tiene la *tarjeta de perfil exclusiva* (normal y de casados). Que use ' + prefix + 'perfil y ' + prefix + 'exclusiva para personalizarla.',
        mentions: [t.objetivo]
      }, { quoted: msg });
    }
  },
  {
    name: 'quitarexclusiva',
    aliases: ['quitaracceso', 'quitarvip'],
    category: 'owner',
    description: 'Quita el acceso a la tarjeta de perfil exclusiva (solo owner). Menciona o responde a la persona.',
    execute: async (sock, jid, msg, { prefix }) => {
      if (!(await soloOwner(sock, jid, msg))) return;
      const db = leerDB();
      const t = await objetivoDe(sock, jid, msg, db);
      if (!t) return sock.sendMessage(jid, { text: 'Menciona o responde a alguien: ' + prefix + 'quitarexclusiva @usuario' }, { quoted: msg });
      const u = getUsuario(db, t.clave);
      if (u.exclusiva && typeof u.exclusiva === 'object') u.exclusiva.acceso = false;
      guardarDB(db);
      return sock.sendMessage(jid, { text: '@' + num(t.objetivo) + ' ya no tiene la tarjeta exclusiva (su perfil vuelve al diseño normal).', mentions: [t.objetivo] }, { quoted: msg });
    }
  },
  {
    name: 'exclusivas',
    aliases: ['listaexclusiva', 'listavip'],
    category: 'owner',
    description: 'Lista quienes tienen acceso a la tarjeta de perfil exclusiva (solo owner).',
    execute: async (sock, jid, msg) => {
      if (!(await soloOwner(sock, jid, msg))) return;
      const db = leerDB();
      const lista = Object.keys(db.usuarios || {}).filter((k) => db.usuarios[k] && db.usuarios[k].exclusiva && db.usuarios[k].exclusiva.acceso);
      if (!lista.length) return sock.sendMessage(jid, { text: 'Nadie tiene acceso todavía (tú, como owner, la tienes siempre).' }, { quoted: msg });
      const lineas = lista.map((k, i) => (i + 1) + '. ' + (db.usuarios[k].nombre || 'Sin nombre') + ' (+' + num(k) + ')');
      return sock.sendMessage(jid, { text: '👑 *Con tarjeta exclusiva* (' + lista.length + ')\n' + lineas.join('\n') }, { quoted: msg });
    }
  }
];
