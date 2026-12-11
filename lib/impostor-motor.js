'use strict';
// EL IMPOSTOR — motor de la partida.
// Portado del impostorEngine de tu otro bot y adaptado a ALEPANDA-BOT:
//  - sin Redis ni cluster: las partidas viven en memoria (una por grupo)
//  - economia con lib/db (saldo) y la misma identidad unica de lib/economiaid
//  - tarjeta secreta con lib/ghostsend (dentro del grupo); si no se puede, la manda por privado
//  - el diseño de los mensajes usa lib/estilo (caja)
// Roles: civil, impostor, bufon (gana si lo votan), complice (gana con el impostor).
// Modos: clasico (el impostor no sabe la palabra) y undercover (el impostor cree que es civil pero tiene otra palabra).

const crypto = require('crypto');
const { caja } = require('./impostor-minimal'); // PARCHE-IMPOSTOR-MINIMAL
const { leerDB, guardarDB, getUsuario } = require('./db');
const { llavePersona } = require('./economiaid');
const { entregarSecreto } = require('./ghostsend');
const P = require('./impostor-palabras');

// ---- Ajustes del juego ----
const MIN_JUGADORES = 3;
const MAX_JUGADORES = 12;
const MAX_RONDAS = 10;
const MS_SALA = 90_000;            // la sala arranca sola (o se cancela si hay pocos)
const MS_TURNO = 40_000;           // tiempo para dar una pista
const MS_TURNO_AFK = 20_000;       // tiempo cuando ya se le paso un turno
const MAX_FALTAS = 2;              // turnos sin pista antes de expulsarlo por AFK
const MS_VOTACION = 55_000;
const MS_ULTIMO_INTENTO = 20_000;  // el impostor descubierto puede robar la victoria
const PREMIO_CIVILES = 180;        // premio por ganador cuando NO hay apuesta
const PREMIO_IMPOSTORES = 380;

const ENTREGA_RONDA1 = { ventana: 5000, minPaso: 450, maxPaso: 2000, inicial: 500, final: 500 };
const ENTREGA_RECORDATORIO = { ventana: 3000, minPaso: 350, maxPaso: 1200, inicial: 250, final: 250 };

// ---- Estado (global para que sobreviva a recargas del modulo) ----
const g = globalThis;
const primeraCarga = !g.__alepandaImpostorSesiones;
const sesiones = g.__alepandaImpostorSesiones || new Map();
g.__alepandaImpostorSesiones = sesiones;
const recientes = g.__alepandaImpostorRecientes || new Map();
g.__alepandaImpostorRecientes = recientes;
const colas = g.__alepandaImpostorColas || new Map();
g.__alepandaImpostorColas = colas;

// ---- Utilidades ----
const numDe = (j) => String(j || '').split('@')[0].split(':')[0];
const limpiarJid = (j) => { const [u, d] = String(j || '').split('@'); const base = String(u).split(':')[0]; return d ? `${base}@${d}` : base; };
const esLid = (j) => /@lid$/.test(String(j || ''));
const esperar = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
const mezclar = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const plata = (n) => `$${Number(n || 0).toLocaleString('es-MX')}`;
const aviso = (t) => `⚠️ ${t}`;
const idsDe = (msg) => { const k = (msg && msg.key) || {}; return [k.participant, k.participantPn, k.participantAlt].filter(Boolean); };
const REACCION_RISA = /^(?:x+d+|(?:j+[aeiou]+){2,}j*|(?:ha){2,}h?|lol+|nmms|we+y+|no+o+|a+h+)$/i; // jajaja, jeje, xd, lol...

// Un solo movimiento a la vez por grupo (hook de mensajes, temporizadores y comandos no se pisan)
async function conCandado(chat, fn) {
  const previo = colas.get(chat) || Promise.resolve();
  const sig = previo.catch(() => undefined).then(fn);
  const marca = sig.catch(() => undefined);
  colas.set(chat, marca);
  try { return await sig; } finally { if (colas.get(chat) === marca) colas.delete(chat); }
}

// ---- Dinero: el pozo de apuestas queda anotado en la base para devolverlo si el bot se reinicia a media partida ----
function procesoVivo(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e && e.code === 'EPERM'; } }
function devolverPozosHuerfanos() {
  try {
    const db = leerDB();
    const pozos = db.impostor_pozos || {};
    let n = 0;
    for (const id of Object.keys(pozos)) {
      const z = pozos[id];
      if (z && z.pid !== process.pid && procesoVivo(z.pid)) continue; // sigue en juego en el bot que esta corriendo
      for (const llave of (z && z.llaves) || []) getUsuario(db, llave).saldo += Number(z.apuesta) || 0;
      delete pozos[id]; n++;
    }
    if (n) { db.impostor_pozos = pozos; guardarDB(db); console.log(`[impostor] devueltas las apuestas de ${n} partida(s) que se cortaron al reiniciar el bot`); }
  } catch (e) { console.error('[impostor] no pude revisar pozos pendientes:', e.message); }
}
if (primeraCarga) devolverPozosHuerfanos();

async function asegurarLlave(sock, s, p) {
  if (p.llave) return p.llave;
  const db = leerDB();
  p.llave = await llavePersona(sock, s.chat, db, p.candidatos[0], p.candidatos.slice(1));
  return p.llave;
}
async function saldoDe(sock, s, p) {
  await asegurarLlave(sock, s, p);
  return Number(getUsuario(leerDB(), p.llave).saldo) || 0;
}

async function reservarPozo(sock, s) {
  if (s.apuesta <= 0) return { ok: true };
  for (const p of s.jugadores) await asegurarLlave(sock, s, p);
  const db = leerDB(); // desde aqui todo es sincrono: nadie mas puede tocar la base a la mitad
  const debe = new Map();
  for (const p of s.jugadores) debe.set(p.llave, (debe.get(p.llave) || 0) + s.apuesta);
  for (const p of s.jugadores) if ((Number(getUsuario(db, p.llave).saldo) || 0) < debe.get(p.llave)) return { ok: false, falta: p.nombre };
  for (const p of s.jugadores) getUsuario(db, p.llave).saldo -= s.apuesta;
  db.impostor_pozos = db.impostor_pozos || {};
  db.impostor_pozos[s.id] = { apuesta: s.apuesta, llaves: s.jugadores.map((p) => p.llave), chat: s.chat, pid: process.pid, t: Date.now() };
  guardarDB(db);
  s.pozo = true;
  return { ok: true };
}

function devolverPozo(s) {
  if (!s.pozo) return;
  s.pozo = false;
  const db = leerDB();
  for (const p of s.jugadores) if (p.llave) getUsuario(db, p.llave).saldo += s.apuesta;
  if (db.impostor_pozos) delete db.impostor_pozos[s.id];
  guardarDB(db);
}

// Reparte el pozo entre los ganadores (o el premio fijo si no hubo apuesta). Devuelve lo que gano cada uno.
async function pagarPremios(sock, s, ganadores, ganaronImpostores) {
  if (!ganadores.length) { devolverPozo(s); return 0; }
  for (const p of ganadores) await asegurarLlave(sock, s, p);
  const db = leerDB();
  if (s.apuesta > 0 && s.pozo) {
    s.pozo = false;
    const total = s.apuesta * s.jugadores.length;
    const parte = Math.floor(total / ganadores.length);
    const resto = total - parte * ganadores.length;
    ganadores.forEach((p, i) => { getUsuario(db, p.llave).saldo += parte + (i === 0 ? resto : 0); });
    if (db.impostor_pozos) delete db.impostor_pozos[s.id];
    guardarDB(db);
    return parte;
  }
  const premio = ganaronImpostores ? PREMIO_IMPOSTORES : PREMIO_CIVILES;
  const vistos = new Set();
  for (const p of ganadores) { if (vistos.has(p.llave)) continue; vistos.add(p.llave); getUsuario(db, p.llave).saldo += premio; }
  guardarDB(db);
  return premio;
}

// ---- Jugadores ----
async function identidad(sock, chat, ids, pushName) {
  const set = new Set(ids.filter(Boolean).map(limpiarJid));
  let pn = [...set].find((x) => x.endsWith('@s.whatsapp.net')) || null;
  let nombre = '';
  let dir;
  try {
    const meta = await require('./metacache').obtener(sock, chat);
    dir = meta && meta.addressingMode;
    const nums = new Set([...set].map(numDe));
    const ficha = ((meta && meta.participants) || []).find((p) => [p.id, p.lid, p.jid, p.phoneNumber].filter(Boolean).some((x) => nums.has(numDe(x))));
    if (ficha) {
      for (const x of [ficha.id, ficha.lid, ficha.jid, ficha.phoneNumber]) if (x) set.add(String(x).includes('@') ? limpiarJid(x) : `${x}@s.whatsapp.net`);
      pn = [...set].find((x) => x.endsWith('@s.whatsapp.net')) || pn;
      nombre = String(ficha.notify || ficha.name || ficha.verifiedName || '').trim();
    }
  } catch (_) { /* sin ficha del grupo: se usa lo que llego en el mensaje */ }
  const push = String(pushName || '').trim();
  const bueno = (x) => x && !/^\d{8,}$/.test(x);
  return {
    mencion: pn || [...set].find(esLid) || [...set][0],
    nombre: (bueno(nombre) ? nombre : '') || (bueno(push) ? push : '') || (pn ? numDe(pn) : 'Jugador'),
    candidatos: [...set].filter((x) => x && !x.endsWith('@g.us')),
    dir
  };
}

function buscar(s, ids) {
  const nums = new Set((ids || []).filter(Boolean).map(numDe));
  return s.jugadores.find((p) => p.candidatos.some((c) => nums.has(numDe(c))));
}

async function nuevoJugador(sock, chat, ids, pushName) {
  const id = await identidad(sock, chat, ids, pushName);
  return { jugador: { jid: limpiarJid(ids[0]), mencion: id.mencion, nombre: id.nombre, candidatos: id.candidatos, rol: 'civil', vivo: true, pistas: [], faltas: 0 }, dir: id.dir };
}

// Con @ si se puede mencionar (numero real); si solo hay @lid se escribe el nombre en negritas
function etiqueta(p, menciones) {
  if (p.mencion && !esLid(p.mencion)) { if (menciones) menciones.push(p.mencion); return `@${numDe(p.mencion)}`; }
  return `*${p.nombre}*`;
}

const rolDe = (p) => p.rol || 'civil';
const rolEs = (r) => ({ impostor: '*IMPOSTOR*', bufon: '*BUFÓN*', complice: '*CÓMPLICE*' }[r] || '*CIVIL*');
const ganadoresCiviles = (s) => s.jugadores.filter((p) => rolDe(p) === 'civil');
const ganadoresImpostores = (s) => s.jugadores.filter((p) => ['impostor', 'complice'].includes(rolDe(p)));
const vivos = (s) => s.jugadores.filter((p) => p.vivo);

function cuantosImpostores(s) {
  const tope = s.jugadores.length >= 7 ? 2 : 1;
  const meta = !s.impostoresExplicitos && s.jugadores.length >= 8 ? 2 : s.impostores;
  return Math.min(meta, tope);
}

// ---- Mensajes ----
async function enviar(sock, s, texto, menciones = [], extra = {}) {
  return sock.sendMessage(s.chat, { text: texto, mentions: [...new Set(menciones.filter(Boolean))], ...extra }).catch((e) => { console.error('[impostor] envio:', e && e.message); return undefined; });
}

// El tablero se edita en el mismo mensaje para no llenar el grupo
async function tablero(sock, s, texto, menciones = [], { nuevo = false, citado } = {}) {
  const m = [...new Set(menciones.filter(Boolean))];
  if (nuevo) s.tableroKey = undefined;
  if (s.tableroKey) {
    try { await sock.sendMessage(s.chat, { text: texto, edit: s.tableroKey, mentions: m }); return; } catch (_) { /* si no se puede editar, va uno nuevo */ }
  }
  const sent = await sock.sendMessage(s.chat, { text: texto, mentions: m }, citado ? { quoted: citado } : undefined).catch(() => undefined);
  if (sent && sent.key) s.tableroKey = sent.key;
}

async function borrarTurno(sock, s) {
  const key = s.turnoKey;
  if (!key || !key.id) return;
  s.turnoKey = undefined;
  await sock.sendMessage(s.chat, { delete: key }).catch(() => {});
}

function etiquetaModo(s) {
  const extra = s.bufon || s.complice;
  if (s.modo === 'undercover') return extra ? 'Undercover+Caos' : 'Undercover';
  return extra ? 'Caos' : 'Clásico';
}

function textoSala(s) {
  const m = [];
  const esperado = !s.impostoresExplicitos && s.jugadores.length >= 8 ? 2 : s.impostores;
  const extras = [s.bufon && 'Bufón', s.complice && 'Cómplice'].filter(Boolean).join('+');
  const lineas = [
    `Sala: *${s.jugadores.length}/${MAX_JUGADORES}* · ${s.categoria ? P.nombreCategoria(s.categoria) : 'categoría al azar'} · ${s.vueltas} pista${s.vueltas > 1 ? 's' : ''} por ronda${esperado > 1 ? ` · ${esperado} impostores` : ''}${extras ? ` · ${extras}` : ''}${s.apuesta > 0 ? ` · apuesta ${plata(s.apuesta)}` : ''}`,
    '',
    ...s.jugadores.map((p, i) => `${i + 1}. ${etiqueta(p, m)}`),
    '',
    'Escribe *yo* para entrar · *iniciar* para empezar',
    `Cancelar: ${s.prefix}impostor cancelar`
  ];
  return { texto: caja(lineas, { titulo: `🕵️ EL IMPOSTOR · ${etiquetaModo(s)}` }), menciones: m };
}

const casillaPista = (s) => Math.max(0, (s.ronda - 1) * s.vueltas + (s.vuelta - 1));

function resumenPistas(p, s) {
  const ini = (s.ronda - 1) * s.vueltas;
  const partes = [];
  for (let i = 0; i < s.vueltas; i++) if (p.pistas[ini + i] !== undefined) partes.push(p.pistas[ini + i]);
  return partes.length ? partes.join(' · ') : '—';
}

function textoPistas(s) {
  const slot = casillaPista(s);
  const m = [];
  const porJid = new Map(s.jugadores.map((p) => [p.jid, p]));
  const lineas = s.orden.map((jid, i) => {
    const p = porJid.get(jid);
    if (!p || !p.vivo) return null;
    const pista = p.pistas[slot];
    return `${i + 1}. ${etiqueta(p, m)}${pista !== undefined ? ` — _"${pista}"_` : ''}`;
  }).filter(Boolean);
  const vuelta = s.vueltas > 1 ? ` · VUELTA ${s.vuelta}/${s.vueltas}` : '';
  return { texto: caja([...(s.aviso ? [`ℹ️ ${s.aviso}`, ''] : []), ...lineas], { titulo: `🕵️ RONDA ${s.ronda} · ${String(s.entrada && s.entrada.category || 'General').toUpperCase()}${vuelta}` }), menciones: m };
}

function textoVotacion(s) {
  const m = [];
  const vs = vivos(s);
  const cuenta = new Map();
  let saltos = 0;
  for (const t of s.votos.values()) { if (t === 'SKIP') saltos++; else cuenta.set(t, (cuenta.get(t) || 0) + 1); }
  const lineas = vs.map((p, i) => {
    const v = cuenta.get(p.jid) || 0;
    return `*${i + 1}.* ${etiqueta(p, m)} — _"${resumenPistas(p, s)}"_${v ? ` · [${v}]` : ''}`;
  });
  return {
    texto: caja([...lineas, '', `Vota *1-${vs.length}* o *skip* (${s.votos.size}/${vs.length}${saltos ? ` · skip ${saltos}` : ''})`], { titulo: `🗳️ VOTACIÓN · RONDA ${s.ronda}` }),
    menciones: m
  };
}

function textoTarjeta(s, p) {
  const e = s.entrada;
  if (!e) return '';
  const rol = rolDe(p);
  let lineas;
  if (rol === 'impostor') {
    lineas = s.modo === 'undercover'
      ? ['Rol: *CIVIL*', `Palabra: *${e.undercover}*`, `Categoría: ${e.category}`]
      : ['Rol: *IMPOSTOR*', `Categoría: ${e.category}`, 'No conoces la palabra: escucha las pistas y disimula.'];
  } else if (rol === 'bufon') {
    lineas = ['Rol: *BUFÓN*', 'Meta: haz que te voten (y te expulsen)', `Categoría: ${e.category}`];
  } else if (rol === 'complice') {
    const nombres = s.jugadores.filter((x) => rolDe(x) === 'impostor').map((x) => `*${x.nombre}*`).join(', ');
    lineas = ['Rol: *CÓMPLICE*', `Impostor: ${nombres || '—'}`, `Categoría: ${e.category}`, 'Ayúdalo sin que se note.'];
  } else {
    lineas = ['Rol: *CIVIL*', `Palabra: *${e.word}*`, `Categoría: ${e.category}`, 'Da una pista de UNA palabra sin decirla.'];
  }
  return caja(lineas, { titulo: '🔒 TU ROL SECRETO' });
}

// Tarjeta secreta: primero dentro del grupo (solo la ve el jugador); si no se puede, por privado
async function entregarTarjeta(sock, s, p) {
  const tarjeta = textoTarjeta(s, p);
  if (!tarjeta) { p.via = 'failed'; return 'failed'; }
  const r = await entregarSecreto(sock, s.chat, p.candidatos, tarjeta, { addressingMode: s.dir });
  if (r.via === 'ghost') { p.via = 'ghost'; return 'ghost'; }
  const dm = p.candidatos.find((x) => x.endsWith('@s.whatsapp.net'));
  if (dm) {
    try { await sock.sendMessage(dm, { text: `${tarjeta}\n\n(No pude mandártela dentro del grupo; la partida sigue allá.)` }); p.via = 'dm'; return 'dm'; } catch (_) { /* sin privado */ }
  }
  p.via = 'failed';
  return 'failed';
}

function calendarioEntrega(n, t) {
  if (n <= 0) return { inicial: 0, paso: 0, final: 0 };
  if (n === 1) return { inicial: t.inicial, paso: 0, final: t.final };
  const presupuesto = Math.max(0, t.ventana - t.inicial - t.final);
  const paso = Math.min(t.maxPaso, Math.max(t.minPaso, Math.round(presupuesto / (n - 1))));
  return { inicial: t.inicial, paso, final: t.final };
}

async function entregarEscalonado(sock, s, jugadores, tiempos) {
  const orden = mezclar(jugadores);
  const cal = calendarioEntrega(orden.length, tiempos);
  await esperar(cal.inicial);
  const resultados = [];
  for (let i = 0; i < orden.length; i++) {
    if (!sesiones.has(s.chat) || sesiones.get(s.chat).id !== s.id) break;
    resultados.push({ jugador: orden[i], via: await entregarTarjeta(sock, s, orden[i]) });
    if (i < orden.length - 1) await esperar(cal.paso);
  }
  if (sesiones.get(s.chat) && sesiones.get(s.chat).id === s.id) await esperar(cal.final);
  return resultados;
}

// ---- Ciclo de vida ----
const activa = (s) => sesiones.get(s.chat) === s;

function terminarSesion(s) {
  if (s.timer) { clearTimeout(s.timer); s.timer = undefined; }
  if (sesiones.get(s.chat) === s) sesiones.delete(s.chat);
}

function plazo(fase) { return { sala: MS_SALA, pistas: MS_TURNO, votacion: MS_VOTACION, ultimo: MS_ULTIMO_INTENTO }[fase]; }

function programar(sock, s) {
  if (s.timer) clearTimeout(s.timer);
  s.limite = s.limite || Date.now() + plazo(s.fase);
  const espera = Math.max(500, s.limite - Date.now());
  const esperado = { id: s.id, fase: s.fase, ronda: s.ronda, vuelta: s.vuelta, turno: s.turno };
  s.timer = setTimeout(() => {
    conCandado(s.chat, async () => {
      const v = sesiones.get(s.chat);
      if (!v || v.id !== esperado.id || v.fase !== esperado.fase) return;
      if (esperado.fase === 'sala') return tiempoDeSala(sock, v);
      if (esperado.fase === 'pistas') {
        if (v.ronda !== esperado.ronda || v.vuelta !== esperado.vuelta || v.turno !== esperado.turno) return;
        const actual = v.jugadores.find((p) => p.jid === v.orden[v.turno]);
        if (actual) {
          actual.pistas[casillaPista(v)] = '(sin pista)';
          actual.faltas = (actual.faltas || 0) + 1;
          if (actual.faltas >= MAX_FALTAS) {
            actual.vivo = false;
            await borrarTurno(sock, v);
            const mm = [];
            const nombre = etiqueta(actual, mm);
            if (await revisarEliminacion(sock, v, actual, `${nombre} fue expulsado por AFK (${MAX_FALTAS} turnos sin pista).`, mm) === 'fin') return;
            v.aviso = `${nombre} quedó fuera por AFK (${rolEs(rolDe(actual))}).`;
            await enviar(sock, v, aviso(`${nombre} fue expulsado por AFK. Era ${rolEs(rolDe(actual))}.`), mm);
          }
        }
        v.turno += 1;
        return pedirTurno(sock, v);
      }
      if (esperado.fase === 'votacion') { if (v.ronda === esperado.ronda) await cerrarVotacion(sock, v); return; }
      if (esperado.fase === 'ultimo') return terminarPartida(sock, v, ganadoresCiviles(v), 'civiles', 'Se acabó el tiempo del último intento. Ganan los civiles.');
    }).catch((e) => console.error('[impostor] temporizador:', e));
  }, espera);
  if (s.timer.unref) s.timer.unref();
}

async function tiempoDeSala(sock, s) {
  if (s.jugadores.length < MIN_JUGADORES) {
    terminarSesion(s);
    await enviar(sock, s, caja([aviso(`Partida cancelada: hacen falta ${MIN_JUGADORES} jugadores (entraron ${s.jugadores.length}).`)], { titulo: '🕵️ EL IMPOSTOR' }));
    return;
  }
  await empezar(sock, s);
}

async function crearSala({ sock, chat, ids, nombre, msg, modo, impostores, impostoresExplicitos, bufon, complice, vueltas, categoria, apuesta, prefix }) {
  return conCandado(chat, async () => {
    if (sesiones.has(chat)) return { ok: false, error: 'Ya hay una partida de *El Impostor* activa en este grupo.' };
    const { jugador, dir } = await nuevoJugador(sock, chat, ids, nombre);
    const s = {
      id: `imp_${crypto.randomUUID()}`, chat, prefix: prefix || '.', creador: ids.map(limpiarJid), modo,
      impostores: Math.max(1, Math.min(2, impostores || 1)), impostoresExplicitos: !!impostoresExplicitos,
      bufon: !!bufon, complice: !!complice, vueltas: Math.max(1, Math.min(3, vueltas || 2)), categoria, apuesta: apuesta || 0,
      pozo: false, fase: 'sala', ronda: 0, vuelta: 1, usadas: new Set(), jugadores: [jugador], orden: [], turno: 0, votos: new Map(), dir, creadaEn: Date.now()
    };
    if (s.apuesta > 0) {
      const saldo = await saldoDe(sock, s, jugador);
      if (saldo < s.apuesta) return { ok: false, error: `No tienes saldo para apostar *${plata(s.apuesta)}* (tienes *${plata(saldo)}*).` };
    }
    s.limite = Date.now() + MS_SALA;
    sesiones.set(chat, s);
    programar(sock, s);
    const v = textoSala(s);
    await tablero(sock, s, v.texto, v.menciones, { nuevo: true, citado: msg });
    return { ok: true };
  });
}

async function empezar(sock, s) {
  if (s.fase !== 'sala') return;
  if (s.timer) { clearTimeout(s.timer); s.timer = undefined; }

  if (s.jugadores.length < MIN_JUGADORES) {
    await enviar(sock, s, aviso(`Faltan jugadores: mínimo ${MIN_JUGADORES} para empezar (hay ${s.jugadores.length}).`));
    s.limite = Date.now() + MS_SALA;
    programar(sock, s);
    return;
  }

  const reserva = await reservarPozo(sock, s);
  if (!reserva.ok) {
    terminarSesion(s);
    await enviar(sock, s, `❌ ${reserva.falta ? `No se pudo iniciar: *${reserva.falta}* ya no tiene saldo para la apuesta.` : 'No se pudo reservar el pozo de apuestas.'}`);
    return;
  }

  const reci = recientes.get(s.chat) || [];
  s.entrada = P.elegirPalabra(s.categoria, new Set(reci));
  reci.push(s.entrada.word); if (reci.length > 15) reci.shift(); recientes.set(s.chat, reci);
  s.usadas.clear();
  try { const meta = await require('./metacache').obtener(sock, s.chat); if (meta && meta.addressingMode) s.dir = meta.addressingMode; } catch (_) { /* se queda con el modo guardado */ }

  const nImp = cuantosImpostores(s);
  const barajados = mezclar(s.jugadores);
  const impostores = new Set(barajados.slice(0, nImp).map((p) => p.jid));
  const resto = barajados.slice(nImp);
  let complice; let bufon; let i = 0;
  if (s.complice && s.jugadores.length >= 6 && resto.length - i >= 3) { complice = resto[i].jid; i++; }
  if (s.bufon && s.jugadores.length >= 5 && resto.length - i >= 3) { bufon = resto[i].jid; i++; }
  for (const p of s.jugadores) {
    p.rol = impostores.has(p.jid) ? 'impostor' : p.jid === complice ? 'complice' : p.jid === bufon ? 'bufon' : 'civil';
    p.vivo = true; p.pistas = []; p.faltas = 0;
  }

  await tablero(sock, s, caja([
    `Jugadores: *${s.jugadores.length}*`,
    `Categoría: *${s.entrada.category}*`,
    '',
    'Repartiendo tarjetas secretas en el grupo (~5 s).',
    'Espera la tuya antes de dar pistas.'
  ], { titulo: '🕵️ EL IMPOSTOR · INICIANDO' }));

  const resultados = await entregarEscalonado(sock, s, s.jugadores, ENTREGA_RONDA1);
  if (!activa(s)) return;
  const fallaron = resultados.filter((r) => r.via === 'failed').map((r) => r.jugador);
  if (fallaron.length) {
    const mm = [];
    await enviar(sock, s, aviso(`No pude entregar el rol a ${fallaron.map((p) => etiqueta(p, mm)).join(', ')}. Que escriban *${s.prefix}impostor rol*.`), mm);
  }
  s.ronda = 0;
  await nuevaRonda(sock, s);
}

async function nuevaRonda(sock, s, aviso2, menciones = []) {
  if (s.timer) { clearTimeout(s.timer); s.timer = undefined; }
  await borrarTurno(sock, s);
  s.ronda += 1; s.vuelta = 1; s.fase = 'pistas'; s.votos.clear(); s.aviso = aviso2;
  const vs = mezclar(vivos(s));
  s.orden = vs.map((p) => p.jid);
  s.turno = 0;
  if (s.ronda > 1) {
    await entregarEscalonado(sock, s, vs, ENTREGA_RECORDATORIO); // recordatorio de rol/palabra en secreto
    if (!activa(s)) return;
  }
  const v = textoPistas(s);
  await tablero(sock, s, v.texto, [...v.menciones, ...menciones], { nuevo: true });
  await pedirTurno(sock, s);
}

async function pedirTurno(sock, s) {
  if (s.timer) { clearTimeout(s.timer); s.timer = undefined; }
  if (s.fase !== 'pistas') return;
  while (s.turno < s.orden.length) {
    if (s.jugadores.some((p) => p.jid === s.orden[s.turno] && p.vivo)) break;
    s.turno += 1;
  }
  if (s.turno >= s.orden.length) {
    if (s.vuelta < s.vueltas) { s.vuelta += 1; s.turno = 0; return pedirTurno(sock, s); }
    return abrirVotacion(sock, s);
  }
  const v = textoPistas(s);
  await tablero(sock, s, v.texto, v.menciones);
  const actual = s.jugadores.find((p) => p.jid === s.orden[s.turno]);
  const ms = actual && (actual.faltas || 0) >= 1 ? MS_TURNO_AFK : MS_TURNO;
  if (actual) {
    await borrarTurno(sock, s);
    const mm = [];
    const nombre = etiqueta(actual, mm);
    const sent = await enviar(sock, s, `👉 *Turno${s.vueltas > 1 ? ` (${s.vuelta}/${s.vueltas})` : ''}${(actual.faltas || 0) >= 1 ? ' [AFK 20s]' : ''}:* ${nombre} — escribe UNA palabra`, mm);
    if (sent && sent.key) s.turnoKey = sent.key;
  }
  s.limite = Date.now() + ms;
  programar(sock, s);
}

async function abrirVotacion(sock, s) {
  if (s.timer) { clearTimeout(s.timer); s.timer = undefined; }
  await borrarTurno(sock, s);
  s.fase = 'votacion'; s.votos.clear();
  const v = textoVotacion(s);
  await tablero(sock, s, v.texto, v.menciones, { nuevo: true });
  s.limite = Date.now() + MS_VOTACION;
  programar(sock, s);
}

// Despues de sacar a alguien: ¿ya gano algun bando?
async function revisarEliminacion(sock, s, eliminado, motivo, menciones) {
  const rol = rolDe(eliminado);
  const vs = vivos(s);
  const imps = vs.filter((p) => rolDe(p) === 'impostor');
  const civiles = vs.filter((p) => rolDe(p) === 'civil');
  const aldeanos = vs.filter((p) => ['civil', 'bufon'].includes(rolDe(p)));
  if (rol === 'impostor') {
    if (!imps.length) { await terminarPartida(sock, s, ganadoresCiviles(s), 'civiles', `${motivo} Era el *IMPOSTOR*.`, menciones); return 'fin'; }
    return 'sigue';
  }
  if (imps.length && (imps.length >= aldeanos.length || !civiles.length)) {
    await terminarPartida(sock, s, ganadoresImpostores(s), 'impostores', `${motivo} Era ${rolEs(rol)} y los impostores dominan la sala.`, menciones);
    return 'fin';
  }
  return 'sigue';
}

async function cerrarVotacion(sock, s) {
  if (s.fase !== 'votacion') return;
  if (s.timer) { clearTimeout(s.timer); s.timer = undefined; }
  const vs = vivos(s);
  const cuenta = new Map();
  let saltos = 0;
  for (const t of s.votos.values()) { if (t === 'SKIP') saltos++; else cuenta.set(t, (cuenta.get(t) || 0) + 1); }
  let top = null; let topVotos = 0; let empate = false;
  for (const [jid, n] of cuenta.entries()) {
    if (n > topVotos) { top = jid; topVotos = n; empate = false; } else if (n === topVotos && n > 0) empate = true;
  }

  if (!top || empate || saltos >= topVotos || topVotos === 0) {
    if (s.ronda >= MAX_RONDAS) return terminarPartida(sock, s, ganadoresImpostores(s), 'impostores', `Los civiles no atraparon al impostor en ${MAX_RONDAS} rondas.`);
    return nuevaRonda(sock, s, empate ? 'Empate en la votación — nadie fue expulsado.' : `Votación saltada (skip: ${saltos}, votos válidos: ${topVotos}).`);
  }

  const eliminado = vs.find((p) => p.jid === top);
  if (!eliminado) return nuevaRonda(sock, s);
  eliminado.vivo = false;
  const rol = rolDe(eliminado);
  const mm = [];
  const nombre = etiqueta(eliminado, mm);

  if (rol === 'bufon') {
    return terminarPartida(sock, s, [eliminado], 'bufon', `${nombre} era el *BUFÓN* (${topVotos} votos) y engañó al grupo para que lo expulsaran.`, mm);
  }

  const imps = s.jugadores.filter((p) => p.vivo && rolDe(p) === 'impostor');
  const civiles = s.jugadores.filter((p) => p.vivo && rolDe(p) === 'civil');
  const aldeanos = s.jugadores.filter((p) => p.vivo && ['civil', 'bufon'].includes(rolDe(p)));

  if (rol === 'impostor') {
    if (!imps.length) {
      if (s.modo === 'clasico' && s.entrada) {
        s.fase = 'ultimo'; s.impostorCaido = eliminado.jid; s.armaUltimo = Date.now() + 2500; s.limite = Date.now() + MS_ULTIMO_INTENTO;
        await tablero(sock, s, caja([
          aviso(`${nombre} era el *IMPOSTOR* (${topVotos} votos).`),
          '',
          `Último intento (${Math.round(MS_ULTIMO_INTENTO / 1000)} s): ${nombre}, escribe la palabra secreta para robar la victoria (o escribe *rendirse*).`
        ], { titulo: '🕵️ IMPOSTOR DESCUBIERTO' }), mm, { nuevo: true });
        programar(sock, s);
        return;
      }
      return terminarPartida(sock, s, ganadoresCiviles(s), 'civiles', `${nombre} era el *IMPOSTOR*.`, mm);
    }
    return nuevaRonda(sock, s, `${nombre} era *IMPOSTOR* (${topVotos} votos). Queda *${imps.length}* impostor.`, mm);
  }

  if (imps.length >= aldeanos.length || !civiles.length) {
    return terminarPartida(sock, s, ganadoresImpostores(s), 'impostores', `${nombre} era ${rolEs(rol)}. Los impostores igualaron a los civiles.`, mm);
  }
  return nuevaRonda(sock, s, `${nombre} era ${rolEs(rol)} (${topVotos} votos). El impostor sigue oculto.`, mm);
}

async function terminarPartida(sock, s, ganadores, bando, motivo, extraMenciones = []) {
  if (!activa(s)) return;
  await borrarTurno(sock, s);
  terminarSesion(s);
  let premio = 0;
  try { premio = await pagarPremios(sock, s, ganadores, bando !== 'civiles'); } catch (e) { console.error('[impostor] pago de premios:', e); }
  const m = [...extraMenciones];
  const lista = (rol) => s.jugadores.filter((p) => rolDe(p) === rol).map((p) => etiqueta(p, m)).join(', ');
  const complices = lista('complice'); const bufones = lista('bufon');
  const palabra = s.entrada ? s.entrada.word : '—';
  const parecida = s.modo === 'undercover' && s.entrada && s.entrada.undercover ? ` (Undercover: *${s.entrada.undercover}*)` : '';
  const titulo = bando === 'bufon' ? '🤡 VICTORIA DEL BUFÓN' : bando === 'impostores' ? '🕵️ VICTORIA DEL IMPOSTOR' : '✅ VICTORIA DE LOS CIVILES';
  const lineas = [
    motivo, '',
    `Impostor(es): ${lista('impostor')}`,
    ...(complices ? [`Cómplice: ${complices}`] : []),
    ...(bufones ? [`Bufón: ${bufones}`] : []),
    `Palabra secreta: *${palabra}*${parecida}`,
    ...(premio > 0 ? [`Premio c/u: *${plata(premio)}*`] : []),
    `Ganadores: ${ganadores.map((p) => etiqueta(p, m)).join(', ')}`
  ];
  await enviar(sock, s, caja(lineas, { titulo }), m);
}

// ---- Entradas publicas ----
async function iniciarPartida(sock, chat, ids, privilegiado) {
  return conCandado(chat, async () => {
    const s = sesiones.get(chat);
    if (!s || s.fase !== 'sala') return { ok: false, error: 'No hay sala en espera para iniciar. Crea una con *impostor*.' };
    const esCreador = ids.some((i) => s.creador.some((c) => numDe(c) === numDe(i)));
    if (!esCreador && !privilegiado) return { ok: false, error: 'Solo el anfitrión de la sala o un administrador puede iniciar la partida.' };
    await empezar(sock, s);
    return { ok: true };
  });
}

async function cancelarPartida(sock, chat, ids, privilegiado) {
  return conCandado(chat, async () => {
    const s = sesiones.get(chat);
    if (!s) return { ok: false, error: 'No hay ninguna partida de *El Impostor* activa en este grupo.' };
    const esCreador = ids.some((i) => s.creador.some((c) => numDe(c) === numDe(i)));
    if (!esCreador && !privilegiado) return { ok: false, error: 'Solo el anfitrión de la sala o un administrador puede cancelar la partida.' };
    await borrarTurno(sock, s);
    devolverPozo(s);
    terminarSesion(s);
    await enviar(sock, s, aviso(`Partida de *El Impostor* cancelada.${s.apuesta > 0 && s.fase !== 'sala' ? ' Se devolvieron las apuestas.' : ''}`));
    return { ok: true };
  });
}

// .impostor rol: vuelve a mandar tu tarjeta secreta
async function verRol(sock, chat, ids) {
  return conCandado(chat, async () => {
    const s = sesiones.get(chat);
    if (!s || s.fase === 'sala' || !s.entrada) return { ok: false, error: 'No hay una partida iniciada de *El Impostor* en este grupo.' };
    const p = buscar(s, ids);
    if (!p) return { ok: false, error: 'No estás jugando en la partida actual.' };
    const via = await entregarTarjeta(sock, s, p);
    if (via === 'failed') return { ok: false, error: `No pude entregarte tu rol todavía. Intenta de nuevo en unos segundos con ${s.prefix}impostor rol.` };
    return { ok: true };
  });
}

// .impostor palabra <intento>: el impostor arriesga la palabra en plena partida (si acierta roba la victoria; si falla cae)
async function arriesgarPalabra(sock, chat, ids, intento, msg) {
  const texto = String(intento || '').trim();
  if (!texto) return { ok: false, error: 'Escribe la palabra después del comando. Ej: `.impostor palabra pizza`.' };
  return conCandado(chat, async () => {
    const s = sesiones.get(chat);
    if (!s || s.fase === 'sala' || !s.entrada) return { ok: false, error: 'No hay una partida en curso de *El Impostor* en este grupo.' };
    if (s.modo !== 'clasico') return { ok: false, error: 'El robo de palabra solo aplica al modo Clásico.' };
    const p = buscar(s, ids);
    if (!p || !p.vivo) return { ok: false, error: 'No estás jugando o ya fuiste eliminado.' };
    if (rolDe(p) !== 'impostor') return { ok: false, error: 'Solo un impostor vivo puede arriesgar la palabra secreta.' };
    if (msg && msg.key && msg.key.id) await sock.sendMessage(chat, { delete: msg.key }).catch(() => {}); // que no se vea el intento

    const mm = [];
    const nombre = etiqueta(p, mm);
    if (P.coincidePalabra(texto, s.entrada)) {
      await terminarPartida(sock, s, ganadoresImpostores(s), 'impostores', `${nombre} arriesgó la palabra (*${s.entrada.word}*) y robó la victoria.`, mm);
      return { ok: true };
    }
    p.vivo = false;
    const quedan = s.jugadores.filter((x) => x.vivo && rolDe(x) === 'impostor');
    const motivo = `${nombre} arriesgó _"${texto}"_ y falló — era *IMPOSTOR*.`;
    if (!quedan.length) { await terminarPartida(sock, s, ganadoresCiviles(s), 'civiles', motivo, mm); return { ok: true }; }
    s.votos.delete(p.jid);
    if (s.fase === 'pistas') {
      const turnoJid = s.orden[s.turno];
      s.aviso = `${motivo} Queda *${quedan.length}* impostor.`;
      await enviar(sock, s, aviso(s.aviso), mm);
      if (turnoJid === p.jid) { s.turno += 1; await pedirTurno(sock, s); }
    } else if (s.fase === 'votacion') {
      await enviar(sock, s, aviso(`${motivo} Queda *${quedan.length}* impostor.`), mm);
      if (s.votos.size >= vivos(s).length) await cerrarVotacion(sock, s);
      else { const v = textoVotacion(s); await tablero(sock, s, v.texto, v.menciones); }
    } else {
      await terminarPartida(sock, s, ganadoresCiviles(s), 'civiles', motivo, mm);
    }
    return { ok: true };
  });
}

const hayPartida = (chat) => sesiones.has(chat);

// Gancho de mensajes SIN prefijo (index.js lo llama con cada texto de grupo): "yo", "salir", "iniciar", pistas, votos y ultimo intento.
// Devuelve true solo si el mensaje era una jugada de la partida (asi no se come otros mensajes).
async function manejarMensaje(sock, chat, msg, texto) {
  const limpio = String(texto || '').trim();
  if (!limpio || !String(chat).endsWith('@g.us') || !sesiones.has(chat)) return false;
  const ids = idsDe(msg);
  if (!ids.length) return false;

  return conCandado(chat, async () => {
    const s = sesiones.get(chat);
    if (!s) return false;
    const norm = P.normalizarTexto(limpio);
    const pushName = msg && msg.pushName;

    if (s.fase === 'sala') {
      if (norm === 'yo') {
        if (buscar(s, ids)) return true;
        if (s.jugadores.length >= MAX_JUGADORES) { await enviar(sock, s, aviso(`La sala ya está llena (${MAX_JUGADORES}/${MAX_JUGADORES}).`)); return true; }
        const { jugador } = await nuevoJugador(sock, chat, ids, pushName);
        if (buscar(s, jugador.candidatos)) return true; // misma persona con otro id
        if (s.apuesta > 0) {
          const saldo = await saldoDe(sock, s, jugador);
          if (saldo < s.apuesta) { await enviar(sock, s, aviso(`No tienes saldo para apostar *${plata(s.apuesta)}* (tienes *${plata(saldo)}*).`)); return true; }
        }
        s.jugadores.push(jugador);
        const v = textoSala(s);
        await tablero(sock, s, v.texto, v.menciones);
        return true;
      }
      if (['salir', 'salgo', 'leave'].includes(norm)) {
        const p = buscar(s, ids);
        if (!p) return false;
        if (ids.some((i) => s.creador.some((c) => numDe(c) === numDe(i)))) {
          terminarSesion(s);
          await tablero(sock, s, aviso('El anfitrión salió; la sala de *El Impostor* fue cerrada.'));
          return true;
        }
        s.jugadores = s.jugadores.filter((x) => x !== p);
        const v = textoSala(s);
        await tablero(sock, s, v.texto, v.menciones);
        return true;
      }
      if (['iniciar', 'empezar', 'start', 'ya'].includes(norm) && ids.some((i) => s.creador.some((c) => numDe(c) === numDe(i)))) {
        await empezar(sock, s);
        return true;
      }
      return false;
    }

    if (s.fase === 'pistas') {
      const turnoJid = s.orden[s.turno];
      const turnoJugador = s.jugadores.find((p) => p.jid === turnoJid);
      const p = buscar(s, ids);
      if (!turnoJugador || !p || p !== turnoJugador || !p.vivo) return false;
      if (limpio.length > 50) return false;
      const pista = limpio.replace(/^pista\s+/i, '').trim() || limpio;
      const normPista = P.normalizarTexto(pista);
      if (!normPista || REACCION_RISA.test(normPista)) return false; // risas y reacciones no gastan el turno
      const mm = [];
      const nombre = etiqueta(p, mm);
      if (/\s/.test(pista)) { await enviar(sock, s, aviso(`${nombre} solo 1 palabra.`), mm); return true; }
      if (s.usadas.has(normPista)) { await enviar(sock, s, aviso(`${nombre} ya usaron "${pista}".`), mm); return true; }
      if (s.modo === 'clasico' && s.entrada && rolDe(p) === 'civil' && P.coincidePalabra(pista, s.entrada)) {
        if (msg && msg.key && msg.key.id) await sock.sendMessage(chat, { delete: msg.key }).catch(() => {}); // borra la palabra secreta
        await enviar(sock, s, aviso(`${nombre} esa es la palabra secreta.`), mm);
        return true;
      }
      if (s.timer) { clearTimeout(s.timer); s.timer = undefined; }
      p.faltas = 0;
      s.usadas.add(normPista);
      p.pistas[casillaPista(s)] = pista;
      s.turno += 1;
      await pedirTurno(sock, s);
      return true;
    }

    if (s.fase === 'votacion') {
      const votante = buscar(s, ids);
      if (!votante || !votante.vivo) return false;
      const vs = vivos(s);
      let objetivo = null;
      if (['skip', 'saltar', 'votar skip', 'votar 0', '0'].includes(norm)) objetivo = 'SKIP';
      else {
        const num = norm.match(/^(?:votar\s+)?(\d{1,2})$/);
        if (num) {
          const n = parseInt(num[1], 10);
          if (n === 0) objetivo = 'SKIP';
          else if (n >= 1 && n <= vs.length) objetivo = vs[n - 1].jid;
        }
        const mencionado = msg && msg.message && msg.message.extendedTextMessage && msg.message.extendedTextMessage.contextInfo && msg.message.extendedTextMessage.contextInfo.mentionedJid && msg.message.extendedTextMessage.contextInfo.mentionedJid[0];
        if (!objetivo && mencionado && (norm.startsWith('votar') || limpio.startsWith('@'))) {
          const t = buscar(s, [mencionado]);
          if (t && t.vivo) objetivo = t.jid;
        }
      }
      if (!objetivo) return false;
      s.votos.set(votante.jid, objetivo);
      if (s.votos.size >= vs.length) await cerrarVotacion(sock, s);
      else { const v = textoVotacion(s); await tablero(sock, s, v.texto, v.menciones); }
      return true;
    }

    if (s.fase === 'ultimo') {
      if (!s.impostorCaido || !ids.some((i) => numDe(i) === numDe(s.impostorCaido) || s.jugadores.some((p) => p.jid === s.impostorCaido && p.candidatos.some((c) => numDe(c) === numDe(i))))) return false;
      if (s.armaUltimo && Date.now() < s.armaUltimo) return false; // evita que cuente lo que escribio justo antes
      if (REACCION_RISA.test(norm)) return false;
      const p = buscar(s, ids);
      if (!p) return false;
      const mm = [];
      const nombre = etiqueta(p, mm);
      if (['rendirse', 'me rindo', 'paso', 'no se'].includes(norm)) { await terminarPartida(sock, s, ganadoresCiviles(s), 'civiles', `${nombre} se rindió en su último intento.`, mm); return true; }
      if (s.entrada && P.coincidePalabra(limpio, s.entrada)) { await terminarPartida(sock, s, ganadoresImpostores(s), 'impostores', `${nombre} acertó la palabra secreta (*${s.entrada.word}*) y robó la victoria.`, mm); return true; }
      await terminarPartida(sock, s, ganadoresCiviles(s), 'civiles', `${nombre} falló su último intento (dijo _"${limpio}"_).`, mm);
      return true;
    }
    return false;
  });
}

module.exports = {
  crearSala, iniciarPartida, cancelarPartida, verRol, arriesgarPalabra, manejarMensaje, hayPartida,
  categoriasTexto: () => P.IMPOSTOR_CATEGORIES.join(', '),
  MIN_JUGADORES, MAX_JUGADORES,
  _sesiones: sesiones // solo para pruebas
};
