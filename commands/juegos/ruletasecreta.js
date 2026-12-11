const { entregarSecreto } = require('../../lib/ghostsend');
const { iniciarJuego, obtenerJuego, terminarJuego } = require('../../lib/juegos');
const { mismoNumero, idsDeRemitente } = require('../../lib/identidad');
const { esAdminDelGrupo } = require('../../lib/permisos');

// Ruleta secreta: el tambor tiene 4 casillas (colores) y la bala esta en una. Cada ronda TODOS reciben una tarjeta secreta
// con una pista verdadera ("este color esta vacio") y los 4 colores en un orden distinto para cada quien.
// Eligen un numero; los que escojan el color de la bala quedan eliminados. Pueden hablar y mentir en el grupo.
const MIN = 3, MAX = 12;
const COLORES = ['🔴', '🟢', '🔵', '🟡'];
const AJ = { segRonda: 40, pausaTarjeta: 450, pausaRonda: 2500, rondasMax: 5, salaMin: 10 };

const salas = new Map();

const azar = (a) => a[Math.floor(Math.random() * a.length)];
const mezclar = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const numDe = (j) => String(j || '').split('@')[0].split(':')[0];
const tag = (j) => '@' + numDe(j.mencion);

function limpiar(p) {
  clearTimeout(p.timer); clearTimeout(p.inactiva);
  if (salas.get(p.grupo) === p) salas.delete(p.grupo);
  const g = obtenerJuego(p.grupo);
  if (g && g.tipo === 'ruletasecreta') terminarJuego(p.grupo);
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
  if (salas.has(jid)) return sock.sendMessage(jid, { text: '⚠️ Ya hay una sala de Ruleta secreta en este chat.' });
  if (obtenerJuego(jid)) return sock.sendMessage(jid, { text: '⚠️ Ya hay otro juego activo en este chat.' });
  let hayImpostor = false;
  try { hayImpostor = require('../../lib/impostor-motor').hayPartida(jid); } catch (_) { /* sin impostor */ }
  if (hayImpostor) return sock.sendMessage(jid, { text: '⚠️ Hay una partida del Impostor en este chat.' });
  const yo = { ids, mencion: ids[0], nombre: msg.pushName || numDe(ids[0]), vivo: true };
  const p = { grupo: jid, fase: 'sala', anfitrion: ids, jugadores: [yo], prefix, ronda: 0 };
  salas.set(jid, p); vigilar(p);
  iniciarJuego(jid, { tipo: 'ruletasecreta', datos: { creado: Date.now() }, manejarRespuesta: (s, j, m, t) => respuesta(s, p, m, t) });
  await decir(sock, p, `🔫 *RULETA SECRETA*\n${tag(yo)} abrió una sala (1/${MAX}).\nEscribe *yo* para entrar · *iniciar* para empezar (mínimo ${MIN}).\nCancelar: ${prefix}ruletasecreta cancelar`, [yo]);
}
async function unir(sock, p, msg, ids) {
  if (p.fase !== 'sala' || buscar(p, ids)) return;
  if (p.jugadores.length >= MAX) return sock.sendMessage(p.grupo, { text: `⚠️ Sala llena (máximo ${MAX}).` });
  const yo = { ids, mencion: ids[0], nombre: msg.pushName || numDe(ids[0]), vivo: true };
  p.jugadores.push(yo); vigilar(p);
  await decir(sock, p, `🔫 ${tag(yo)} entró (${p.jugadores.length}/${MAX}).`, [yo]);
}
async function cancelar(sock, jid, ids) {
  const p = salas.get(jid);
  if (!p) return sock.sendMessage(jid, { text: '⚠️ No hay partida que cancelar.' });
  let ok = mismoNumero(p.anfitrion, ids);
  if (!ok) { try { ok = !!(await esAdminDelGrupo(sock, jid, ids[0])).esAdmin; } catch (_) { /* no admin */ } }
  if (!ok) return sock.sendMessage(jid, { text: '⚠️ Solo quien abrió la sala o un admin puede cancelarla.' });
  limpiar(p);
  await sock.sendMessage(jid, { text: '🔫 Partida cancelada.' });
}

// ---- Partida ----
async function iniciar(sock, p, ids) {
  if (p.fase !== 'sala') return;
  if (!mismoNumero(p.anfitrion, ids)) return sock.sendMessage(p.grupo, { text: '⚠️ Solo quien abrió la sala puede iniciar.' });
  if (p.jugadores.length < MIN) return sock.sendMessage(p.grupo, { text: `⚠️ Faltan jugadores: hay ${p.jugadores.length} y el mínimo es ${MIN}.` });
  p.fase = 'ronda';
  clearTimeout(p.inactiva);
  await decir(sock, p, `🔫 *RULETA SECRETA* · ${p.jugadores.length} jugadores\nEl tambor tiene 4 colores (${COLORES.join('')}) y la bala está en uno. Cada ronda recibes una tarjeta secreta con una pista verdadera y eliges un número. Quien elija el color de la bala sale. Pueden hablar… y mentir.`);
  await ronda(sock, p);
}

async function ronda(sock, p) {
  if (salas.get(p.grupo) !== p) return;
  const lista = vivos(p);
  p.ronda++; p.fase = 'ronda'; p.resp = new Map(); p.listas = new Map();
  p.bala = azar(COLORES);
  const seguros = mezclar(COLORES.filter((c) => c !== p.bala));
  let modo; try { modo = (await sock.groupMetadata(p.grupo)).addressingMode; } catch (_) { /* sin modo */ }
  const fallaron = [];
  for (let i = 0; i < lista.length; i++) {
    const j = lista[i];
    const orden = mezclar(COLORES);
    p.listas.set(j, orden);
    const pista = seguros[i % seguros.length];
    const tarjeta = `🔫 *Tu tarjeta (ronda ${p.ronda})*\nPista verdadera: ${pista} está VACÍO.\n\nElige tu casilla:\n${orden.map((c, k) => `${k + 1}. ${c}`).join('\n')}\n\nResponde en el grupo con el número.`;
    const r = await entregarSecreto(sock, p.grupo, await idsParaEntrega(sock, j.ids), tarjeta, { addressingMode: modo });
    if (r.via !== 'ghost') fallaron.push(j);
    await esperar(AJ.pausaTarjeta);
    if (salas.get(p.grupo) !== p) return;
  }
  if (fallaron.length && p.ronda === 1) {
    await decir(sock, p, `⚠️ No pude mandar la tarjeta secreta a ${fallaron.map(tag).join(', ')}. Partida cancelada; prueben de nuevo (o que esas personas salgan).`, fallaron);
    return limpiar(p);
  }
  if (fallaron.length) await decir(sock, p, `⚠️ No pude mandar la tarjeta a ${fallaron.map(tag).join(', ')}; elegirán al azar.`, fallaron);
  await decir(sock, p, `🔫 Ronda ${p.ronda}/${AJ.rondasMax} · ${lista.length} vivos · elijan con un número (${AJ.segRonda} s)`);
  clearTimeout(p.timer);
  p.timer = setTimeout(() => { resolver(sock, p).catch((e) => console.error('[ruletasecreta]', e)); }, AJ.segRonda * 1000);
  if (p.timer.unref) p.timer.unref();
}

async function respuesta(sock, p, msg, texto) {
  const w = String(texto || '').trim().toLowerCase();
  if (p.fase === 'sala') {
    const ids = idsDeRemitente(msg);
    if (!ids.length) return;
    if (w === 'yo') return unir(sock, p, msg, ids);
    if (w === 'iniciar' || w === 'empezar') return iniciar(sock, p, ids);
    return;
  }
  if (p.fase !== 'ronda' || !p.resp) return;
  if (!/^\d$/.test(w)) return;
  const yo = buscar(p, idsDeRemitente(msg));
  if (!yo || !yo.vivo || p.resp.has(yo)) return;
  const orden = p.listas.get(yo);
  const n = Number(w);
  if (!orden || n < 1 || n > orden.length) return;
  p.resp.set(yo, orden[n - 1]);
  try { await sock.sendMessage(p.grupo, { react: { text: '✅', key: msg.key } }); } catch (_) { /* sin reaccion */ }
  if (p.resp.size >= vivos(p).length) { clearTimeout(p.timer); await resolver(sock, p); }
}

async function resolver(sock, p) {
  if (salas.get(p.grupo) !== p || p.fase !== 'ronda') return;
  p.fase = 'resolviendo';
  clearTimeout(p.timer);
  const lista = vivos(p);
  for (const j of lista) if (!p.resp.has(j)) p.resp.set(j, azar(COLORES)); // quien no responde elige al azar
  let caen = lista.filter((j) => p.resp.get(j) === p.bala);
  let extra = '';
  if (caen.length === lista.length) { caen = []; extra = ' Todos eligieron la bala: se salvan por esta vez.'; }
  caen.forEach((j) => { j.vivo = false; });
  const quedan = vivos(p);
  const parte = caen.length ? `💥 Cayó en ${p.bala}. Salen: ${caen.map(tag).join(', ')}.` : `🔫 La bala estaba en ${p.bala}. Nadie eligió ese color.${extra}`;
  if (quedan.length === 1) {
    await decir(sock, p, `${parte}\n🏆 Ganó ${tag(quedan[0])}`, [...caen, quedan[0]]);
    return limpiar(p);
  }
  if (p.ronda >= AJ.rondasMax) {
    await decir(sock, p, `${parte}\n🏆 Sobrevivieron: ${quedan.map(tag).join(', ')}`, [...caen, ...quedan]);
    return limpiar(p);
  }
  await decir(sock, p, `${parte} Quedan ${quedan.length}.`, caen);
  await esperar(AJ.pausaRonda);
  await ronda(sock, p);
}

module.exports = {
  name: 'ruletasecreta',
  aliases: ['tambor', 'tamborsecreto'],
  category: 'juegos',
  description: 'Ruleta secreta: pistas privadas y elecciones ocultas, ¿dónde está la bala? Uso: .ruletasecreta',
  _aj: AJ,
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!jid.endsWith('@g.us')) return sock.sendMessage(jid, { text: '⚠️ Este juego solo funciona en grupos.' });
    const ids = idsDeRemitente(msg);
    if (!ids.length) return;
    const sub = String((String(texto || '').trim().split(/\s+/)[1]) || '').toLowerCase();
    try {
      if (!sub) return await abrir(sock, jid, msg, ids, prefix);
      if (['cancelar', 'terminar'].includes(sub)) return await cancelar(sock, jid, ids);
      return sock.sendMessage(jid, { text: `🔫 *RULETA SECRETA*\n*${prefix}ruletasecreta* abre una sala · luego escribe *yo* para entrar e *iniciar* para empezar.\nEl tambor tiene 4 colores y la bala está en uno. Cada ronda recibes una pista verdadera y eliges un número; el que elija el color de la bala sale. Último en pie gana.` });
    } catch (e) {
      console.error('[ruletasecreta]', e);
      await sock.sendMessage(jid, { text: '⚠️ Algo falló en el juego: ' + e.message });
    }
  }
};
