const { caja, advertencia } = require('../../lib/impostor-minimal'); // PARCHE-IMPOSTOR-MINIMAL
const { esAdminDelGrupo, esOwnerBot } = require('../../lib/permisos');
const { leerConfig } = require('../../lib/config');
const motor = require('../../lib/impostor-motor');
const { IMPOSTOR_CATEGORIES, normalizarTexto } = require('../../lib/impostor-palabras');

// "500", "5k", "1m", "$500", "apuesta=500". Un numero suelto de 1 o 2 es la cantidad de impostores, no una apuesta.
function leerApuesta(crudo) {
  const limpio = String(crudo).trim().toLowerCase().replace(/^\$/, '').replace(/^apuesta[:=]?/, '').replace(/^bet[:=]?/, '');
  const m = limpio.match(/^(\d+(?:[.,]\d+)?)([km])?$/);
  if (!m) return null;
  const n = parseFloat(m[1].replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return null;
  const total = Math.floor(n * (m[2] === 'k' ? 1_000 : m[2] === 'm' ? 1_000_000 : 1));
  if (!m[2] && total <= 2) return null;
  return Math.min(total, 1_000_000_000);
}

function leerVueltas(norm) {
  const m = norm.match(/^(?:([1-3])r|r([1-3])|rondas?[:=]?([1-3]))$/);
  const v = m && (m[1] || m[2] || m[3]);
  return v ? parseInt(v, 10) : null;
}

function leerCategoria(norm) {
  if (!norm || norm.length < 4) return undefined;
  return IMPOSTOR_CATEGORIES.find((c) => c === norm || c.startsWith(norm));
}

function leerArgumentos(args) {
  const r = { modo: 'clasico', impostores: 1, impostoresExplicitos: false, bufon: false, complice: false, vueltas: 2, categoria: undefined, apuesta: 0 };
  for (const crudo of args) {
    const norm = normalizarTexto(crudo);
    if (!norm) continue;
    if (['undercover', 'infiltrado', 'uc'].includes(norm)) { r.modo = 'undercover'; continue; }
    if (['clasico', 'normal', 'classic'].includes(norm)) { r.modo = 'clasico'; continue; }
    if (['caos', 'chaos', 'loco', 'roles'].includes(norm)) { r.bufon = true; r.complice = true; continue; }
    if (['bufon', 'jester', 'payaso'].includes(norm)) { r.bufon = true; continue; }
    if (['complice', 'traidor'].includes(norm)) { r.complice = true; continue; }
    if (['1', '2', '1imp', '2imp', '1impostor', '2impostores'].includes(norm)) { r.impostores = norm.startsWith('2') ? 2 : 1; r.impostoresExplicitos = true; continue; }
    const v = leerVueltas(norm);
    if (v !== null) { r.vueltas = v; continue; }
    const a = leerApuesta(crudo);
    if (a !== null) { r.apuesta = a; continue; }
    const c = leerCategoria(norm);
    if (c) { r.categoria = c; continue; }
    r.desconocido = crudo;
    break;
  }
  return r;
}

function ayuda(prefix) {
  return caja([
    `*${prefix}impostor* → abrir una sala (se une con *yo*, y el anfitrión escribe *iniciar*)`,
    '',
    '*Opciones al abrir:*',
    `• Vueltas de pistas: *1r* / *2r* / *3r*  (ej: ${prefix}impostor 3r)`,
    `• Modo: *undercover* (el impostor cree que es civil) o *caos* (suma Bufón y Cómplice)`,
    `• Categoría: ${motor.categoriasTexto()}`,
    `• Impostores: *1* o *2*  ·  Apuesta: un monto (ej: ${prefix}impostor 500)`,
    '',
    '*Durante la partida:*',
    `• *${prefix}impostor rol* → te vuelve a mandar tu tarjeta secreta`,
    `• *${prefix}imp palabra <intento>* → si eres impostor, arriesgas la palabra (si aciertas robas la victoria; si fallas caes)`,
    `• *${prefix}impostor cancelar* → cancela la partida (anfitrión o admin)`,
    '',
    'Pistas: UNA sola palabra por turno, sin repetir. 2 turnos sin pista = expulsión por AFK.',
    'Bufón: gana si logra que lo voten. Cómplice: conoce al impostor y gana con él.',
    `Mínimo ${motor.MIN_JUGADORES} jugadores, máximo ${motor.MAX_JUGADORES}. Desde 8 jugadores hay 2 impostores automáticos.`
  ], { titulo: '🕵️ EL IMPOSTOR · REGLAS Y USO' });
}

// ¿Puede iniciar/cancelar aunque no sea el anfitrión? (admin del grupo u owner del bot)
async function esPrivilegiado(sock, jid, msg, ids) {
  try { if ((await esAdminDelGrupo(sock, jid, ids[0], msg)).esAdmin) return true; } catch (_) { /* sin metadata */ }
  try { if (await esOwnerBot(sock, leerConfig(), msg)) return true; } catch (_) { /* sin config */ }
  return false;
}

const idsDe = (msg) => { const k = (msg && msg.key) || {}; return [k.participant, k.participantPn, k.participantAlt].filter(Boolean); };

module.exports = {
  name: 'impostor',
  aliases: ['elimpostor', 'imp', 'impostores'],
  category: 'juegos',
  description: 'El Impostor: todos reciben una palabra secreta menos uno. Roles, undercover, apuestas y más. Uso: .impostor ayuda',
  groupOnly: true,
  // index.js lo llama con cada mensaje de grupo SIN prefijo: "yo", "salir", "iniciar", pistas, votos y último intento.
  manejarMensaje: (sock, jid, msg, texto) => motor.manejarMensaje(sock, jid, msg, texto),
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!jid.endsWith('@g.us')) return sock.sendMessage(jid, { text: advertencia('Este juego solo funciona en grupos.', { titulo: 'GRUPO REQUERIDO' }) });
    const args = String(texto || '').trim().split(/\s+/).slice(1);
    const primero = normalizarTexto(args[0] || '');
    const ids = idsDe(msg);
    if (!ids.length) return;
    const avisar = (t) => sock.sendMessage(jid, { text: `⚠️ ${t}` }, { quoted: msg });

    try {
      if (['ayuda', 'help', 'info', 'reglas', 'categorias'].includes(primero)) return await sock.sendMessage(jid, { text: ayuda(prefix) });

      if (['cancelar', 'cancel', 'stop', 'cerrar', 'terminar'].includes(primero)) {
        const r = await motor.cancelarPartida(sock, jid, ids, await esPrivilegiado(sock, jid, msg, ids));
        return r.ok ? undefined : await avisar(r.error);
      }

      if (['palabra', 'adivinar', 'guess'].includes(primero) && args.length >= 2) {
        const r = await motor.arriesgarPalabra(sock, jid, ids, args.slice(1).join(' '), msg);
        return r.ok ? undefined : await avisar(r.error);
      }

      if (['rol', 'secreto', 'palabra', 'tarjeta', 'mirol'].includes(primero)) {
        const r = await motor.verRol(sock, jid, ids);
        return r.ok ? undefined : await avisar(r.error);
      }

      if (['yo', 'unir', 'unirme', 'entrar', 'join'].includes(primero)) {
        if (!motor.hayPartida(jid)) return await avisar(`No hay sala abierta de *El Impostor* en este grupo. Crea una con ${prefix}impostor.`);
        await motor.manejarMensaje(sock, jid, msg, 'yo');
        return;
      }

      if (['salir', 'leave', 'irme'].includes(primero)) {
        const dentro = await motor.manejarMensaje(sock, jid, msg, 'salir');
        if (!dentro) await avisar('No estás en una sala abierta de *El Impostor* o la partida ya comenzó.');
        return;
      }

      if (['iniciar', 'empezar', 'start', 'ya'].includes(primero)) {
        const r = await motor.iniciarPartida(sock, jid, ids, await esPrivilegiado(sock, jid, msg, ids));
        return r.ok ? undefined : await avisar(r.error.replace('*impostor*', `*${prefix}impostor*`));
      }

      const a = leerArgumentos(args);
      if (a.desconocido) {
        return await sock.sendMessage(jid, {
          text: caja([
            `No reconocí *"${a.desconocido}"*.`,
            `Categorías válidas: ${motor.categoriasTexto()}`,
            `Usa *${prefix}impostor ayuda* para ver ejemplos y elegir vueltas (1r, 2r, 3r).`
          ], { titulo: '🕵️ EL IMPOSTOR' })
        }, { quoted: msg });
      }

      const r = await motor.crearSala({ sock, chat: jid, ids, nombre: msg.pushName, msg, prefix, ...a });
      if (!r.ok && r.error) await avisar(r.error);
    } catch (e) {
      console.error('[impostor]', e);
      await sock.sendMessage(jid, { text: `❌ Algo falló en el juego: ${e.message}` });
    }
  }
};
