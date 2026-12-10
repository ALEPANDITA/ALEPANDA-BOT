const { caja, advertencia, error: cajaError } = require('../../lib/estilo');
const { esAdminDelGrupo } = require('../../lib/permisos');
const { entregarSecreto } = require('../../lib/ghostsend');

// ---- Ajustes del juego ----
const MIN_JUGADORES = 3;
const MAX_JUGADORES = 12;
const SEG_PISTAS = 180;      // tiempo para dar pistas antes de la votacion
const SEG_VOTACION = 90;     // tiempo para votar
const SEG_ADIVINAR = 60;     // tiempo que tiene el impostor para adivinar si lo descubren
const MIN_SALA_INACTIVA = 30; // la sala se borra sola si nadie la usa

const PALABRAS = {
  'Comida': ['Pizza', 'Tacos', 'Hamburguesa', 'Sushi', 'Helado', 'Pozole', 'Tamales', 'Spaghetti', 'Palomitas', 'Chocolate', 'Quesadilla', 'Hot dog', 'Pastel', 'Elote', 'Ceviche'],
  'Animales': ['Perro', 'Gato', 'Elefante', 'Jirafa', 'Delfín', 'Pingüino', 'León', 'Tortuga', 'Mono', 'Águila', 'Cocodrilo', 'Conejo', 'Murciélago', 'Pulpo', 'Panda'],
  'Lugares': ['Playa', 'Escuela', 'Hospital', 'Aeropuerto', 'Cine', 'Panadería', 'Gimnasio', 'Biblioteca', 'Estadio', 'Iglesia', 'Zoológico', 'Mercado', 'Banco', 'Parque', 'Casino'],
  'Objetos': ['Celular', 'Paraguas', 'Espejo', 'Llave', 'Reloj', 'Mochila', 'Lentes', 'Cuchara', 'Control remoto', 'Cobija', 'Escoba', 'Tijeras', 'Cargador', 'Almohada', 'Vela'],
  'Profesiones': ['Doctor', 'Bombero', 'Maestro', 'Policía', 'Cocinero', 'Piloto', 'Plomero', 'Cantante', 'Mecánico', 'Veterinario', 'Astronauta', 'Panadero', 'Youtuber', 'Abogado', 'Payaso'],
  'Deportes': ['Fútbol', 'Box', 'Natación', 'Basquetbol', 'Tenis', 'Lucha libre', 'Ciclismo', 'Voleibol', 'Béisbol', 'Skate', 'Golf', 'Karate', 'Ajedrez', 'Surf', 'Atletismo']
};

// Partidas en memoria: una por grupo
const partidas = new Map();

const numDe = (j) => String(j || '').split('@')[0].split(':')[0];
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]/g, '').replace(/\s+/g, ' ').trim();
const azar = (a) => a[Math.floor(Math.random() * a.length)];
const mezclar = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function idsDelRemitente(msg) {
  const k = msg.key || {};
  return [k.participant, k.participantPn, k.participantAlt].filter(Boolean);
}
function mismoJugador(j, ids) {
  const nums = new Set(ids.map(numDe));
  return j.ids.some((x) => nums.has(numDe(x)));
}
function buscarJugador(p, ids) { return p.jugadores.find((j) => mismoJugador(j, ids)); }

function limpiar(p) {
  clearTimeout(p.timer); clearTimeout(p.inactivo);
  partidas.delete(p.grupo);
}
function vigilarInactividad(p) {
  clearTimeout(p.inactivo);
  p.inactivo = setTimeout(() => { if (partidas.get(p.grupo) === p) limpiar(p); }, MIN_SALA_INACTIVA * 60 * 1000);
  if (p.inactivo.unref) p.inactivo.unref();
}
function programar(p, seg, fn) {
  clearTimeout(p.timer);
  p.timer = setTimeout(() => { fn().catch((e) => console.error('[impostor]', e)); }, seg * 1000);
  if (p.timer.unref) p.timer.unref();
}

const etiqueta = (j) => `@${numDe(j.mencion)}`;
const menciones = (p) => p.jugadores.map((j) => j.mencion);
function listaJugadores(p, soloVivos) {
  return p.jugadores.map((j, i) => `${i + 1}. ${etiqueta(j)}`).join('\n');
}

async function decir(sock, p, lineas, titulo, extra = {}) {
  await sock.sendMessage(p.grupo, { text: caja(lineas, { titulo }), mentions: menciones(p), ...extra });
}

function ayuda(prefix) {
  return caja([
    `*${prefix}impostor* → abrir una sala`,
    `*${prefix}impostor unir* → entrar a la sala`,
    `*${prefix}impostor salir* → salirte de la sala`,
    `*${prefix}impostor iniciar* → empezar (quien abrió la sala)`,
    `*${prefix}impostor votar <número>* → votar a alguien`,
    `*${prefix}impostor adivinar <palabra>* → si eres el impostor y te descubren`,
    `*${prefix}impostor estado* → ver cómo va la partida`,
    `*${prefix}impostor cancelar* → cancelar la partida`,
    '',
    `Mínimo ${MIN_JUGADORES} jugadores. Cada quien recibe su palabra en secreto dentro del grupo; el impostor no la recibe.`
  ], { titulo: '🕵️ EL IMPOSTOR' });
}

async function abrir(sock, jid, msg, ids, prefix) {
  if (partidas.has(jid)) return sock.sendMessage(jid, { text: advertencia(`Ya hay una sala abierta. Entra con *${prefix}impostor unir*.`, { titulo: 'SALA ABIERTA' }) });
  const nombre = msg.pushName || numDe(ids[0]);
  const p = { grupo: jid, fase: 'sala', anfitrion: ids, jugadores: [{ ids, mencion: ids[0], nombre }], votos: new Map(), timer: null, inactivo: null };
  partidas.set(jid, p);
  vigilarInactividad(p);
  await decir(sock, p, [
    `${etiqueta(p.jugadores[0])} abrió una sala del Impostor.`,
    '',
    `Para entrar: *${prefix}impostor unir*`,
    `Cuando estén listos (mínimo ${MIN_JUGADORES}): *${prefix}impostor iniciar*`
  ], '🕵️ SALA ABIERTA');
}

async function unir(sock, jid, msg, ids, prefix) {
  const p = partidas.get(jid);
  if (!p) return sock.sendMessage(jid, { text: advertencia(`No hay sala. Abre una con *${prefix}impostor*.`, { titulo: 'SIN SALA' }) });
  if (p.fase !== 'sala') return sock.sendMessage(jid, { text: advertencia('La partida ya empezó, espera a la siguiente.', { titulo: 'YA EMPEZÓ' }) });
  if (buscarJugador(p, ids)) return sock.sendMessage(jid, { text: advertencia('Ya estás en la sala.', { titulo: 'YA ESTÁS' }) });
  if (p.jugadores.length >= MAX_JUGADORES) return sock.sendMessage(jid, { text: advertencia(`La sala está llena (máximo ${MAX_JUGADORES}).`, { titulo: 'SALA LLENA' }) });
  p.jugadores.push({ ids, mencion: ids[0], nombre: msg.pushName || numDe(ids[0]) });
  vigilarInactividad(p);
  await decir(sock, p, [`${etiqueta(p.jugadores[p.jugadores.length - 1])} entró.`, '', `Jugadores (${p.jugadores.length}):`, listaJugadores(p)], '🕵️ SALA');
}

async function salir(sock, jid, ids) {
  const p = partidas.get(jid);
  if (!p || p.fase !== 'sala') return sock.sendMessage(jid, { text: advertencia('No hay una sala donde puedas salir.', { titulo: 'SIN SALA' }) });
  const j = buscarJugador(p, ids);
  if (!j) return sock.sendMessage(jid, { text: advertencia('No estás en la sala.', { titulo: 'NO ESTÁS' }) });
  p.jugadores = p.jugadores.filter((x) => x !== j);
  if (!p.jugadores.length) { limpiar(p); return sock.sendMessage(jid, { text: caja(['La sala se cerró porque ya no quedó nadie.'], { titulo: '🕵️ SALA' }) }); }
  if (mismoJugador({ ids: p.anfitrion }, ids)) p.anfitrion = p.jugadores[0].ids;
  await decir(sock, p, [`${etiqueta(j)} salió.`, '', `Jugadores (${p.jugadores.length}):`, listaJugadores(p)], '🕵️ SALA');
}

async function modoDireccion(sock, grupo) {
  try { const m = await sock.groupMetadata(grupo); return { modo: m.addressingMode, miembros: m.participants || [] }; } catch (_) { return { modo: undefined, miembros: null }; }
}

async function iniciar(sock, jid, ids, prefix, categoriaPedida) {
  const p = partidas.get(jid);
  if (!p) return sock.sendMessage(jid, { text: advertencia(`No hay sala. Abre una con *${prefix}impostor*.`, { titulo: 'SIN SALA' }) });
  if (p.fase !== 'sala') return sock.sendMessage(jid, { text: advertencia('La partida ya está en marcha.', { titulo: 'EN CURSO' }) });
  if (!mismoJugador({ ids: p.anfitrion }, ids)) return sock.sendMessage(jid, { text: advertencia('Solo quien abrió la sala puede iniciar.', { titulo: 'SOLO EL ANFITRIÓN' }) });
  if (p.jugadores.length < MIN_JUGADORES) return sock.sendMessage(jid, { text: advertencia(`Faltan jugadores: hay ${p.jugadores.length} y el mínimo es ${MIN_JUGADORES}.`, { titulo: 'POCOS JUGADORES' }) });

  let categoria = azar(Object.keys(PALABRAS));
  if (categoriaPedida) {
    const c = Object.keys(PALABRAS).find((k) => norm(k) === norm(categoriaPedida));
    if (!c) return sock.sendMessage(jid, { text: advertencia(`Esa categoría no existe. Categorías: ${Object.keys(PALABRAS).join(', ')}.`, { titulo: 'CATEGORÍA' }) });
    categoria = c;
  }
  const palabra = azar(PALABRAS[categoria]);
  const impostor = azar(p.jugadores);

  p.fase = 'entrega';
  await sock.sendMessage(jid, { text: caja(['Repartiendo los roles en secreto dentro del grupo…', 'Solo cada jugador ve su propia tarjeta.'], { titulo: '🕵️ REPARTIENDO' }) });

  const { modo, miembros } = await modoDireccion(sock, jid);
  const fallaron = [];
  for (const j of p.jugadores) {
    // si el jugador ya no esta en el grupo, no se le puede entregar
    if (miembros) {
      const nums = new Set(miembros.flatMap((m) => [m.id, m.lid, m.jid, m.phoneNumber].filter(Boolean).map(numDe)));
      if (!j.ids.some((x) => nums.has(numDe(x)))) { fallaron.push(j); continue; }
    }
    const tarjeta = j === impostor
      ? caja([`Eres el *IMPOSTOR* 🕵️`, `Categoría: *${categoria}*`, '', 'No conoces la palabra. Escucha las pistas de los demás y disimula.'], { titulo: 'TU ROL SECRETO' })
      : caja([`Eres *TRIPULANTE* ✅`, `Categoría: *${categoria}*`, `Tu palabra: *${palabra}*`, '', 'Da una pista sin decir la palabra. Cuidado: el impostor escucha.'], { titulo: 'TU ROL SECRETO' });
    const r = await entregarSecreto(sock, jid, j.ids, tarjeta, { addressingMode: modo });
    if (r.via !== 'ghost') fallaron.push(j);
    await esperar(700);
  }

  if (fallaron.length) {
    p.fase = 'sala';
    return sock.sendMessage(jid, {
      text: caja([
        'No pude entregar la tarjeta secreta a:',
        ...fallaron.map((j) => `• ${etiqueta(j)}`),
        '',
        'La partida no empezó (nadie quedó con rol). Intenta de nuevo con *' + prefix + 'impostor iniciar*,',
        'o que esas personas salgan con *' + prefix + 'impostor salir*.'
      ], { titulo: '⚠️ ENTREGA FALLIDA' }),
      mentions: fallaron.map((j) => j.mencion)
    });
  }

  p.categoria = categoria; p.palabra = palabra; p.impostor = impostor;
  p.orden = mezclar(p.jugadores);
  p.fase = 'pistas';
  p.votos = new Map();
  vigilarInactividad(p);

  await sock.sendMessage(jid, {
    text: caja([
      'Todos recibieron su tarjeta (revisen el grupo: solo ven la suya).',
      `Categoría: *${categoria}*`,
      '',
      '*Orden para dar pistas:*',
      ...p.orden.map((j, i) => `${i + 1}. ${etiqueta(j)}`),
      '',
      'En su turno escriban UNA pista corta en el grupo (sin decir la palabra).',
      `En ${Math.round(SEG_PISTAS / 60)} min empieza la votación, o antes con *${prefix}impostor votacion*.`
    ], { titulo: '🕵️ ¡COMIENZA!' }),
    mentions: menciones(p)
  });
  p.prefix = prefix;
  programar(p, SEG_PISTAS, () => abrirVotacion(sock, p));
}

async function abrirVotacion(sock, p) {
  if (partidas.get(p.grupo) !== p || p.fase !== 'pistas') return;
  p.fase = 'votacion';
  p.votos = new Map();
  await decir(sock, p, [
    '¿Quién es el impostor?',
    '',
    listaJugadores(p),
    '',
    `Voten con *${p.prefix}impostor votar <número>*`,
    `Tienen ${SEG_VOTACION} segundos.`
  ], '🗳️ VOTACIÓN');
  programar(p, SEG_VOTACION, () => cerrarVotacion(sock, p));
}

async function votar(sock, jid, msg, ids, prefix, arg) {
  const p = partidas.get(jid);
  if (!p || p.fase !== 'votacion') return sock.sendMessage(jid, { text: advertencia('Ahora no hay votación abierta.', { titulo: 'SIN VOTACIÓN' }) });
  const yo = buscarJugador(p, ids);
  if (!yo) return sock.sendMessage(jid, { text: advertencia('No estás jugando esta partida.', { titulo: 'NO JUEGAS' }) });
  let objetivo = null;
  const mencion = msg.message && msg.message.extendedTextMessage && msg.message.extendedTextMessage.contextInfo && msg.message.extendedTextMessage.contextInfo.mentionedJid;
  if (mencion && mencion[0]) objetivo = p.jugadores.find((j) => j.ids.some((x) => numDe(x) === numDe(mencion[0])));
  else if (/^\d+$/.test(arg || '')) objetivo = p.jugadores[Number(arg) - 1];
  if (!objetivo) return sock.sendMessage(jid, { text: advertencia(`Escribe el número del jugador: *${prefix}impostor votar 2*`, { titulo: 'VOTO INVÁLIDO' }) });
  if (objetivo === yo) return sock.sendMessage(jid, { text: advertencia('No puedes votarte a ti mismo.', { titulo: 'VOTO INVÁLIDO' }) });
  const cambio = p.votos.has(yo);
  p.votos.set(yo, objetivo);
  await sock.sendMessage(jid, { text: caja([`${etiqueta(yo)} ${cambio ? 'cambió su voto' : 'ya votó'} (${p.votos.size}/${p.jugadores.length}).`], { titulo: '🗳️ VOTO' }), mentions: [yo.mencion] });
  if (p.votos.size >= p.jugadores.length) { clearTimeout(p.timer); await cerrarVotacion(sock, p); }
}

async function cerrarVotacion(sock, p) {
  if (partidas.get(p.grupo) !== p || p.fase !== 'votacion') return;
  const cuenta = new Map();
  for (const t of p.votos.values()) cuenta.set(t, (cuenta.get(t) || 0) + 1);
  const detalle = p.jugadores.map((j) => `${etiqueta(j)}: ${cuenta.get(j) || 0} voto(s)`);
  let max = 0; for (const n of cuenta.values()) if (n > max) max = n;
  const punteros = [...cuenta.entries()].filter(([, n]) => n === max).map(([j]) => j);

  if (!max || punteros.length !== 1) {
    // empate o nadie voto: el impostor se salva
    return terminar(sock, p, 'impostor', [...detalle, '', max ? 'Hubo empate: nadie fue expulsado.' : 'Nadie votó.']);
  }
  const expulsado = punteros[0];
  if (expulsado !== p.impostor) {
    return terminar(sock, p, 'impostor', [...detalle, '', `Expulsaron a ${etiqueta(expulsado)}, pero era inocente.`]);
  }
  // descubrieron al impostor: tiene una oportunidad de adivinar la palabra
  p.fase = 'adivinar';
  await decir(sock, p, [
    ...detalle, '',
    `¡Descubrieron a ${etiqueta(p.impostor)}!`,
    `Pero tiene una oportunidad: si adivina la palabra, gana.`,
    `${etiqueta(p.impostor)}, escribe *${p.prefix}impostor adivinar <palabra>* (${SEG_ADIVINAR} s).`,
    `Pista: la categoría era *${p.categoria}*.`
  ], '🕵️ ÚLTIMA OPORTUNIDAD');
  programar(p, SEG_ADIVINAR, () => terminar(sock, p, 'tripulacion', ['El impostor no adivinó a tiempo.']));
}

async function adivinar(sock, jid, ids, prefix, intento) {
  const p = partidas.get(jid);
  if (!p || p.fase !== 'adivinar') return sock.sendMessage(jid, { text: advertencia('Ahora nadie puede adivinar.', { titulo: 'SIN ADIVINANZA' }) });
  if (!mismoJugador(p.impostor, ids)) return sock.sendMessage(jid, { text: advertencia('Solo el impostor descubierto puede adivinar.', { titulo: 'NO ERES TÚ' }) });
  if (!norm(intento)) return sock.sendMessage(jid, { text: advertencia(`Escribe la palabra: *${prefix}impostor adivinar pizza*`, { titulo: 'FALTA LA PALABRA' }) });
  clearTimeout(p.timer);
  if (norm(intento) === norm(p.palabra)) return terminar(sock, p, 'impostor', [`${etiqueta(p.impostor)} adivinó la palabra: *${p.palabra}*.`]);
  return terminar(sock, p, 'tripulacion', [`${etiqueta(p.impostor)} dijo "${String(intento).trim().slice(0, 40)}" y falló.`]);
}

async function terminar(sock, p, ganador, lineas) {
  if (partidas.get(p.grupo) !== p) return;
  const gana = ganador === 'impostor' ? '🕵️ ¡GANA EL IMPOSTOR!' : '✅ ¡GANA LA TRIPULACIÓN!';
  await decir(sock, p, [
    ...lineas, '',
    `El impostor era ${etiqueta(p.impostor)}.`,
    `La palabra era *${p.palabra}* (${p.categoria}).`
  ], gana);
  limpiar(p);
}

async function estado(sock, jid) {
  const p = partidas.get(jid);
  if (!p) return sock.sendMessage(jid, { text: caja(['No hay ninguna sala abierta.'], { titulo: '🕵️ IMPOSTOR' }) });
  const fases = { sala: 'Esperando jugadores', entrega: 'Repartiendo roles', pistas: 'Dando pistas', votacion: 'Votando', adivinar: 'El impostor intenta adivinar' };
  const lineas = [`Fase: *${fases[p.fase]}*`, '', 'Jugadores:', listaJugadores(p)];
  if (p.categoria && p.fase !== 'sala') lineas.splice(1, 0, `Categoría: *${p.categoria}*`);
  await decir(sock, p, lineas, '🕵️ IMPOSTOR');
}

async function cancelar(sock, jid, ids) {
  const p = partidas.get(jid);
  if (!p) return sock.sendMessage(jid, { text: advertencia('No hay partida que cancelar.', { titulo: 'SIN PARTIDA' }) });
  let permitido = mismoJugador({ ids: p.anfitrion }, ids);
  if (!permitido) { try { permitido = !!(await esAdminDelGrupo(sock, jid, ids[0])).esAdmin; } catch (_) { /* no admin */ } }
  if (!permitido) return sock.sendMessage(jid, { text: advertencia('Solo quien abrió la sala o un admin puede cancelarla.', { titulo: 'SIN PERMISOS' }) });
  limpiar(p);
  await sock.sendMessage(jid, { text: caja(['La partida fue cancelada.'], { titulo: '🕵️ IMPOSTOR' }) });
}

module.exports = {
  name: 'impostor',
  aliases: ['elimpostor'],
  category: 'juegos',
  description: 'El Impostor: todos reciben una palabra secreta menos uno. Uso: .impostor',
  groupOnly: true,
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!jid.endsWith('@g.us')) return sock.sendMessage(jid, { text: advertencia('Este juego solo funciona en grupos.', { titulo: 'GRUPO REQUERIDO' }) });
    const partes = String(texto || '').trim().split(/\s+/).slice(1);
    const sub = norm(partes[0] || '');
    const resto = partes.slice(1).join(' ');
    const ids = idsDelRemitente(msg);
    if (!ids.length) return;
    try {
      if (!sub) return await abrir(sock, jid, msg, ids, prefix);
      if (['unir', 'unirme', 'entrar', 'join'].includes(sub)) return await unir(sock, jid, msg, ids, prefix);
      if (['salir', 'irme'].includes(sub)) return await salir(sock, jid, ids);
      if (['iniciar', 'empezar', 'start'].includes(sub)) return await iniciar(sock, jid, ids, prefix, resto);
      if (['votacion', 'votar ya'].includes(sub)) {
        const p = partidas.get(jid);
        if (p && p.fase === 'pistas' && buscarJugador(p, ids)) { clearTimeout(p.timer); return await abrirVotacion(sock, p); }
        return sock.sendMessage(jid, { text: advertencia('Ahora no se puede abrir la votación.', { titulo: 'VOTACIÓN' }) });
      }
      if (['votar', 'voto'].includes(sub)) return await votar(sock, jid, msg, ids, prefix, partes[1]);
      if (['adivinar', 'adivino'].includes(sub)) return await adivinar(sock, jid, ids, prefix, resto);
      if (['estado', 'sala', 'info'].includes(sub)) return await estado(sock, jid);
      if (['cancelar', 'terminar'].includes(sub)) return await cancelar(sock, jid, ids);
      return sock.sendMessage(jid, { text: ayuda(prefix) });
    } catch (e) {
      console.error('[impostor]', e);
      await sock.sendMessage(jid, { text: cajaError('Algo falló en el juego: ' + e.message) });
    }
  }
};
