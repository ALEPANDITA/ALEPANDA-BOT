const { entregarSecreto } = require('../../lib/ghostsend');
const { iniciarJuego, obtenerJuego, terminarJuego } = require('../../lib/juegos');
const { mismoNumero, idsDeRemitente } = require('../../lib/identidad');
const { esAdminDelGrupo } = require('../../lib/permisos');

// Bomba pasada: cada ronda TODOS reciben una tarjeta secreta con una lista de numeros.
// Quien tiene la bomba elige a quien se la pasa; los demas responden cualquier numero para disimular.
// Nadie sabe quien la tiene hasta que explota.
const MIN = 3, MAX = 12;
const AJ = { segRonda: 40, pausaTarjeta: 450, pausaRonda: 2500, mechaMin: 2, mechaMax: 4, salaMin: 10 };

const salas = new Map(); // grupo -> partida

const azar = (a) => a[Math.floor(Math.random() * a.length)];
const entre = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const mezclar = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const numDe = (j) => String(j || '').split('@')[0].split(':')[0];
const tag = (j) => '@' + numDe(j.mencion);

function limpiar(p) {
  clearTimeout(p.timer); clearTimeout(p.inactiva);
  if (salas.get(p.grupo) === p) salas.delete(p.grupo);
  const g = obtenerJuego(p.grupo);
  if (g && g.tipo === 'bomba') terminarJuego(p.grupo);
}
function vigilar(p) {
  clearTimeout(p.inactiva);
  p.inactiva = setTimeout(() => { if (salas.get(p.grupo) === p && p.fase === 'sala') limpiar(p); }, AJ.salaMin * 60 * 1000);
  if (p.inactiva.unref) p.inactiva.unref();
}
const buscar = (p, ids) => p.jugadores.find((j) => mismoNumero(j.ids, ids));
const vivos = (p) => p.jugadores.filter((j) => j.vivo);
const decir = (sock, p, texto, extra = []) => sock.sendMessage(p.grupo, { text: texto, mentions: extra.map((j) => j.mencion) });

async function idsParaEntrega(sock, base) {
  const ids = new Set(base.filter(Boolean));
  try {
    const lm = sock.signalRepository && sock.signalRepository.lidMapping;
    for (const id of [...ids]) if (lm && String(id).endsWith('@s.whatsapp.net')) { const l = await lm.getLIDForPN(id); if (l) ids.add(l); }
  } catch (_) { /* con lo que haya */ }
  return [...ids];
}

// ---- Sala ----
async function abrir(sock, jid, msg, ids, prefix) {
  if (salas.has(jid)) return sock.sendMessage(jid, { text: `⚠️ Ya hay una sala de Bomba. Entra con *${prefix}bombapasada unir*.` });
  if (obtenerJuego(jid)) return sock.sendMessage(jid, { text: '⚠️ Ya hay otro juego activo en este chat.' });
  let hayImpostor = false;
  try { hayImpostor = require('../../lib/impostor-motor').hayPartida(jid); } catch (_) { /* sin impostor */ }
  if (hayImpostor) return sock.sendMessage(jid, { text: '⚠️ Hay una partida del Impostor en este chat.' });
  const yo = { ids, mencion: ids[0], nombre: msg.pushName || numDe(ids[0]), vivo: true };
  const p = { grupo: jid, fase: 'sala', anfitrion: ids, jugadores: [yo], prefix, ronda: 0 };
  salas.set(jid, p); vigilar(p);
  // PARCHE-BOMBA-PALABRAS: la sala escucha "yo" / "iniciar" sin comando
  iniciarJuego(jid, { tipo: 'bomba', datos: { creado: Date.now() }, manejarRespuesta: (s, j, m, t) => respuesta(s, p, m, t) });
  await decir(sock, p, `💣 *BOMBA PASADA*\n${tag(yo)} abrió una sala (1/${MAX}).\nEscribe *yo* para entrar · *iniciar* para empezar (mínimo ${MIN}).\nCancelar: ${prefix}bombapasada cancelar`, [yo]);
}
async function unir(sock, jid, msg, ids, prefix) {
  const p = salas.get(jid);
  if (!p) return sock.sendMessage(jid, { text: `⚠️ No hay sala. Abre una con *${prefix}bombapasada*.` });
  if (p.fase !== 'sala') return sock.sendMessage(jid, { text: '⚠️ La partida ya empezó.' });
  if (buscar(p, ids)) return sock.sendMessage(jid, { text: '⚠️ Ya estás en la sala.' });
  if (p.jugadores.length >= MAX) return sock.sendMessage(jid, { text: `⚠️ Sala llena (máximo ${MAX}).` });
  const yo = { ids, mencion: ids[0], nombre: msg.pushName || numDe(ids[0]), vivo: true };
  p.jugadores.push(yo); vigilar(p);
  await decir(sock, p, `💣 ${tag(yo)} entró (${p.jugadores.length}/${MAX}).`, [yo]);
}
async function salir(sock, jid, ids) {
  const p = salas.get(jid);
  const yo = p && p.fase === 'sala' && buscar(p, ids);
  if (!yo) return sock.sendMessage(jid, { text: '⚠️ No estás en una sala abierta.' });
  p.jugadores = p.jugadores.filter((j) => j !== yo);
  if (!p.jugadores.length) { limpiar(p); return sock.sendMessage(jid, { text: '💣 Sala cerrada: ya no quedó nadie.' }); }
  if (mismoNumero(p.anfitrion, ids)) p.anfitrion = p.jugadores[0].ids;
  await decir(sock, p, `💣 ${tag(yo)} salió (${p.jugadores.length}/${MAX}).`, [yo]);
}
async function cancelar(sock, jid, ids) {
  const p = salas.get(jid);
  if (!p) return sock.sendMessage(jid, { text: '⚠️ No hay partida que cancelar.' });
  let ok = mismoNumero(p.anfitrion, ids);
  if (!ok) { try { ok = !!(await esAdminDelGrupo(sock, jid, ids[0])).esAdmin; } catch (_) { /* no admin */ } }
  if (!ok) return sock.sendMessage(jid, { text: '⚠️ Solo quien abrió la sala o un admin puede cancelarla.' });
  limpiar(p);
  await sock.sendMessage(jid, { text: '💣 Partida cancelada.' });
}

// ---- Partida ----
async function iniciar(sock, jid, ids, prefix) {
  const p = salas.get(jid);
  if (!p) return sock.sendMessage(jid, { text: `⚠️ No hay sala. Abre una con *${prefix}bombapasada*.` });
  if (p.fase !== 'sala') return sock.sendMessage(jid, { text: '⚠️ La partida ya está en marcha.' });
  if (!mismoNumero(p.anfitrion, ids)) return sock.sendMessage(jid, { text: '⚠️ Solo quien abrió la sala puede iniciar.' });
  if (p.jugadores.length < MIN) return sock.sendMessage(jid, { text: `⚠️ Faltan jugadores: hay ${p.jugadores.length} y el mínimo es ${MIN}.` });

  p.fase = 'ronda';
  clearTimeout(p.inactiva);
  p.titular = azar(p.jugadores);
  p.mecha = entre(AJ.mechaMin, AJ.mechaMax);
  await decir(sock, p, `💣 *BOMBA PASADA* · ${p.jugadores.length} jugadores\nCada ronda les llega una tarjeta secreta. Respondan con un número. Nadie sabe quién tiene la bomba… hasta que explota.`);
  await ronda(sock, p);
}

async function ronda(sock, p) {
  if (salas.get(p.grupo) !== p) return;
  const lista = vivos(p);
  p.ronda++; p.fase = 'ronda'; p.resp = new Map(); p.listas = new Map();
  let modo; try { modo = (await sock.groupMetadata(p.grupo)).addressingMode; } catch (_) { /* sin modo */ }
  const fallaron = [];
  for (const j of lista) {
    const otros = mezclar(lista.filter((x) => x !== j));
    p.listas.set(j, otros);
    const nombres = otros.map((o, i) => `${i + 1}. ${o.nombre}`).join('\n');
    const tarjeta = j === p.titular
      ? `💣 *TIENES LA BOMBA*\nElige a quién se la pasas:\n${nombres}\n\nResponde en el grupo con el número.`
      : `✅ *Sin bomba por ahora*\nResponde con cualquier número para disimular:\n${nombres}\n\nResponde en el grupo con el número.`;
    const r = await entregarSecreto(sock, p.grupo, await idsParaEntrega(sock, j.ids), tarjeta, { addressingMode: modo });
    if (r.via !== 'ghost') fallaron.push(j);
    await esperar(AJ.pausaTarjeta);
    if (salas.get(p.grupo) !== p) return;
  }
  if (fallaron.length && p.ronda === 1) {
    await decir(sock, p, `⚠️ No pude mandar la tarjeta secreta a ${fallaron.map(tag).join(', ')}. Partida cancelada; prueben de nuevo (o que esas personas salgan).`, fallaron);
    return limpiar(p);
  }
  if (fallaron.length) await decir(sock, p, `⚠️ No pude mandar la tarjeta a ${fallaron.map(tag).join(', ')}; esta ronda juegan sin ella.`, fallaron);
  await decir(sock, p, `💣 Ronda ${p.ronda} · ${lista.length} vivos · respondan con un número (${AJ.segRonda} s)`);
  clearTimeout(p.timer);
  p.timer = setTimeout(() => { resolver(sock, p).catch((e) => console.error('[bomba]', e)); }, AJ.segRonda * 1000);
  if (p.timer.unref) p.timer.unref();
}

async function respuesta(sock, p, msg, texto) {
  if (p.fase === 'sala') {
    const w = String(texto || '').trim().toLowerCase();
    const ids = idsDeRemitente(msg);
    if (!ids.length) return;
    if (w === 'yo') { if (buscar(p, ids)) return; return unir(sock, p.grupo, msg, ids, p.prefix); }
    if (w === 'iniciar' || w === 'empezar') return iniciar(sock, p.grupo, ids, p.prefix);
    return;
  }
  if (p.fase !== 'ronda' || !p.resp) return;
  const t = String(texto || '').trim();
  if (!/^\d{1,2}$/.test(t)) return;
  const yo = buscar(p, idsDeRemitente(msg));
  if (!yo || !yo.vivo || p.resp.has(yo)) return;
  const n = Number(t);
  const otros = p.listas.get(yo);
  if (!otros || n < 1 || n > otros.length) return;
  p.resp.set(yo, n);
  try { await sock.sendMessage(p.grupo, { react: { text: '✅', key: msg.key } }); } catch (_) { /* sin reaccion */ }
  if (p.resp.size >= vivos(p).length) { clearTimeout(p.timer); await resolver(sock, p); }
}

async function resolver(sock, p) {
  if (salas.get(p.grupo) !== p || p.fase !== 'ronda') return;
  p.fase = 'resolviendo';
  clearTimeout(p.timer);
  const otros = p.listas.get(p.titular) || [];
  const n = p.resp.get(p.titular);
  const destino = (n && otros[n - 1]) || azar(otros);
  p.titular = destino;
  p.mecha--;
  if (p.mecha <= 0) {
    const muerto = p.titular;
    muerto.vivo = false;
    const quedan = vivos(p);
    if (quedan.length <= 1) {
      const g = quedan[0];
      await decir(sock, p, `💥 *${muerto.nombre}* tenía la bomba y explotó.\n🏆 Ganó ${tag(g)}`, [g]);
      return limpiar(p);
    }
    p.titular = azar(quedan);
    p.mecha = entre(AJ.mechaMin, AJ.mechaMax);
    await decir(sock, p, `💥 *${muerto.nombre}* tenía la bomba y explotó. Quedan ${quedan.length}. Hay una bomba nueva…`);
  }
  await esperar(AJ.pausaRonda);
  await ronda(sock, p);
}

module.exports = {
  name: 'bombapasada',
  aliases: ['bombita', 'patatacaliente'],
  category: 'juegos',
  description: 'Bomba pasada: tarjetas secretas, nadie sabe quién tiene la bomba. Uso: .bombapasada',
  _aj: AJ,
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!jid.endsWith('@g.us')) return sock.sendMessage(jid, { text: '⚠️ Este juego solo funciona en grupos.' });
    const ids = idsDeRemitente(msg);
    if (!ids.length) return;
    const sub = String((String(texto || '').trim().split(/\s+/)[1]) || '').toLowerCase();
    try {
      if (!sub) return await abrir(sock, jid, msg, ids, prefix);
      if (['unir', 'unirme', 'entrar'].includes(sub)) return await unir(sock, jid, msg, ids, prefix);
      if (['salir', 'irme'].includes(sub)) return await salir(sock, jid, ids);
      if (['iniciar', 'empezar'].includes(sub)) return await iniciar(sock, jid, ids, prefix);
      if (['cancelar', 'terminar'].includes(sub)) return await cancelar(sock, jid, ids);
      return sock.sendMessage(jid, { text: `💣 *BOMBA PASADA*\n*${prefix}bombapasada* abrir sala · *unir* · *salir* · *iniciar* · *cancelar*\nCada ronda recibes una tarjeta secreta; quien tenga la bomba la pasa eligiendo un número. Cae en manos de alguien y explota.` });
    } catch (e) {
      console.error('[bomba]', e);
      await sock.sendMessage(jid, { text: '⚠️ Algo falló en el juego: ' + e.message });
    }
  }
};
