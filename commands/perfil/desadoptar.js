const { leerDB, guardarDB, getUsuario, claveCanonica } = require('../../lib/db');
const { mismoNumero, resolverJidReal } = require('../../lib/identidad');

const num = (j) => String(j || '').split('@')[0].split(':')[0];
const tag = (j) => '@' + num(j);

// Rompe el vinculo del hijo con TODOS sus padres (y lo saca de la lista de hijos de cada uno)
function desvincular(db, hijo, padreExtra) {
  const perfilHijo = getUsuario(db, hijo);
  const padres = Array.isArray(perfilHijo.padres) ? [...perfilHijo.padres] : [];
  if (padreExtra) padres.push(padreExtra);
  for (const p of padres) {
    const perfil = getUsuario(db, p);
    perfil.hijos = (perfil.hijos || []).filter((h) => !mismoNumero(h, hijo));
  }
  perfilHijo.padres = [];
  return padres;
}

// Nombre guardado en la base (nombre de WhatsApp o registro), buscando a la persona por todas sus formas de id
function nombreConocido(db, id) {
  try {
    const n = num(id);
    const llaves = [claveCanonica(db, id), db.registroIndice && db.registroIndice[n], `${n}@s.whatsapp.net`, id, `${n}@lid`];
    for (const llave of llaves) {
      const u = llave && db.usuarios && db.usuarios[llave];
      const nombre = u && (u.nombre || (u.registro && u.registro.nombre));
      if (nombre) return nombre;
    }
  } catch (_) { /* sin nombre */ }
  return null;
}

// Como se ve cada hijo en la lista: nombre y numero real (sin etiquetarlo, asi se puede quitar aunque ya no este en el grupo)
async function etiquetas(sock, jid, db, ids) {
  let meta = null;
  if (String(jid).endsWith('@g.us')) {
    try { meta = await require('../../lib/metacache').obtener(sock, jid); } catch (_) { try { meta = await sock.groupMetadata(jid); } catch (_e) { meta = null; } }
  }
  return Promise.all(ids.map(async (id) => {
    const n = num(id);
    const ficha = meta && Array.isArray(meta.participants) ? meta.participants.find((p) => [p.id, p.lid, p.jid, p.phoneNumber].filter(Boolean).some((x) => num(x) === n)) : null;
    const nombre = nombreConocido(db, id) || (ficha && (ficha.name || ficha.notify)) || null;
    let real = String(id).endsWith('@s.whatsapp.net') ? n : (ficha && ficha.phoneNumber ? num(ficha.phoneNumber) : null);
    if (!real) { try { const r = await resolverJidReal(sock, id, meta); if (String(r).endsWith('@s.whatsapp.net')) real = num(r); } catch (_) { /* sin numero */ } }
    return nombre && real ? `*${nombre}* (+${real})` : nombre ? `*${nombre}*` : real ? `+${real}` : 'Usuario sin datos';
  }));
}

module.exports = {
  name: 'desadoptar',
  aliases: ['quitarhijo', 'eliminarhijo', 'abandonar'],
  category: 'perfil',
  description: 'Quita la adopcion de un hijo/a. Escribe .desadoptar para ver tus hijos numerados y luego .desadoptar 1 (o 1 3, o todos). También sirve mencionarlo o responder a su mensaje.',
  execute: async (sock, jid, msg, { prefix, texto }) => {
    const remitente = msg.key.participant || msg.key.remoteJid;
    const ctx = msg.message?.extendedTextMessage?.contextInfo;
    const objetivo = ctx?.mentionedJid?.[0] || ctx?.participant;
    const args = String(texto || '').trim().split(/\s+/).slice(1);
    const arg = args[0]?.toLowerCase();
    const db = leerDB();
    const yo = getUsuario(db, remitente);
    const responder = (t, menciones = []) => sock.sendMessage(jid, { text: t, mentions: menciones }, { quoted: msg });
    const hijos = Array.isArray(yo.hijos) ? yo.hijos : [];
    const padres = Array.isArray(yo.padres) ? [...yo.padres] : [];

    // Lista numerada de mis hijos + como quitarlos
    const mostrarLista = async (aviso) => {
      const nombres = await etiquetas(sock, jid, db, hijos);
      return responder(
        `👶 *¿A quién quieres desadoptar?*\n\n` +
        (aviso ? `${aviso}\n\n` : '') +
        nombres.map((t, i) => `*${i + 1}.* ${t}`).join('\n') +
        `\n\n• ${prefix}desadoptar 1 — quita al hijo/a número 1\n` +
        `• ${prefix}desadoptar 1 3 — quita a varios a la vez\n` +
        `• ${prefix}desadoptar todos — quita a todos` +
        (padres.length ? `\n• ${prefix}desadoptar padres — te desvinculas de tus padres` : '')
      );
    };

    // .desadoptar todos
    if (!objetivo && arg === 'todos') {
      if (!hijos.length) return responder('No tienes hijos para quitar.');
      const lista = [...hijos];
      const nombres = await etiquetas(sock, jid, db, lista);
      for (const h of lista) desvincular(db, h, remitente);
      yo.hijos = [];
      guardarDB(db);
      return responder(`💔 Quitaste la adopción de ${lista.length} hijo${lista.length === 1 ? '/a' : 's/as'}:\n${nombres.map((t) => `• ${t}`).join('\n')}`);
    }

    // .desadoptar padres  (si ademas tienes hijos, esta es la forma de salirte de tu familia)
    if (!objetivo && arg === 'padres') {
      if (!padres.length) return responder('No tienes padres registrados.');
      desvincular(db, remitente);
      guardarDB(db);
      return responder(`💔 ${tag(remitente)} se desvinculó de su familia (${padres.map(tag).join(' y ')}).`, [remitente, ...padres]);
    }

    // .desadoptar 1   /   .desadoptar 1 3   /   .desadoptar 1,3   /   .desadoptar 1 y 3  (numeros de la lista)
    const numeros = args.join(' ').replace(/\by\b/gi, ' ').split(/[\s,;]+/).filter(Boolean);
    if (!objetivo && numeros.length && numeros.every((x) => /^\d{1,3}$/.test(x))) {
      if (!hijos.length) return responder('No tienes hijos para quitar.');
      const elegidos = [...new Set(numeros.map(Number))];
      const malos = elegidos.filter((n) => n < 1 || n > hijos.length);
      if (malos.length) return mostrarLista(`❌ ${malos.length === 1 ? `El número ${malos[0]} no existe` : `Los números ${malos.join(', ')} no existen`}. Tienes ${hijos.length} hijo${hijos.length === 1 ? '/a' : 's/as'}.`);
      const lista = elegidos.sort((a, b) => a - b).map((n) => hijos[n - 1]);
      const nombres = await etiquetas(sock, jid, db, lista);
      for (const h of lista) desvincular(db, h, remitente);
      yo.hijos = (yo.hijos || []).filter((h) => !lista.some((x) => mismoNumero(x, h)));
      guardarDB(db);
      return responder(`💔 Quitaste la adopción de:\n${nombres.map((t) => `• ${t}`).join('\n')}\n\nYa no son familia.`);
    }

    // .desadoptar @hijo
    if (objetivo) {
      const esHijo = hijos.some((h) => mismoNumero(h, objetivo));
      if (!esHijo) return responder(`${tag(objetivo)} no es tu hijo/a.`, [objetivo]);
      desvincular(db, objetivo, remitente);
      yo.hijos = (yo.hijos || []).filter((h) => !mismoNumero(h, objetivo));
      guardarDB(db);
      return responder(`💔 ${tag(remitente)} quitó la adopción de ${tag(objetivo)}. Ya no son familia.`, [remitente, objetivo]);
    }

    // Sin argumentos: si tengo hijos, la lista numerada para elegir
    if (hijos.length) return mostrarLista(args.length ? '❌ No entendí eso. Escribe el número del hijo/a que quieres quitar.' : '');

    // Sin hijos pero soy hijo/a: me desvinculo de mis padres
    if (padres.length) {
      desvincular(db, remitente);
      guardarDB(db);
      return responder(`💔 ${tag(remitente)} se desvinculó de su familia (${padres.map(tag).join(' y ')}).`, [remitente, ...padres]);
    }

    return responder(
      `👶 *QUITAR ADOPCIÓN*\n\n` +
      `• ${prefix}desadoptar — muestra tus hijos numerados\n` +
      `• ${prefix}desadoptar 1 — quita al hijo/a número 1\n` +
      `• ${prefix}desadoptar todos — quita a todos tus hijos\n` +
      `• ${prefix}desadoptar @hijo — también sirve mencionarlo\n\n` +
      'Ahora mismo no tienes hijos ni padres registrados.'
    );
  }
};
