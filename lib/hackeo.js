// Sesiones de .hackear: una por (chat + hacker). La respuesta se detecta con manejarRespuesta() desde index.js.
const { leerDB, guardarDB, getUsuario } = require('./db');
const { llaveRemitente } = require('./economiaid');
const sesiones = new Map();
const TIEMPO_MS = 20000;
const PORCENTAJE = 0.05;
const E = (h) => String.fromCodePoint(h);
const norm = (t) => String(t || '').normalize('NFD').replace(new RegExp('[' + String.fromCharCode(768) + '-' + String.fromCharCode(879) + ']', 'g'), '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const azar = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const TRIVIA = [
  ['Cual es la capital de Francia', ['paris']], ['Cual es el planeta rojo', ['marte']],
  ['Cuantas patas tiene una arana', ['8', 'ocho']], ['Cuantos lados tiene un triangulo', ['3', 'tres']],
  ['Cuantos meses tiene un ano', ['12', 'doce']], ['Que gas respiramos para vivir', ['oxigeno']],
  ['Cual es la raiz cuadrada de 81', ['9', 'nueve']], ['Cual es el animal mas grande del mundo', ['ballena azul', 'ballena']],
  ['Cuantos dias tiene una semana', ['7', 'siete']], ['Cual es la capital de Mexico', ['ciudad de mexico', 'cdmx', 'mexico']],
  ['Cual es el oceano mas grande', ['pacifico']], ['Cuantos jugadores hay en un equipo de futbol en la cancha', ['11', 'once']]
];
function pregunta() {
  const t = azar(1, 4);
  if (t === 1) { const a = azar(2, 12), b = azar(2, 12); return { q: `cuanto es ${a} x ${b}`, r: [String(a * b)] }; }
  if (t === 2) { const a = azar(10, 90), b = azar(10, 90); return { q: `cuanto es ${a} + ${b}`, r: [String(a + b)] }; }
  if (t === 3) { const a = azar(30, 99), b = azar(5, 29); return { q: `cuanto es ${a} - ${b}`, r: [String(a - b)] }; }
  const x = TRIVIA[azar(0, TRIVIA.length - 1)];
  return { q: x[0].charAt(0).toLowerCase() + x[0].slice(1), r: x[1] };
}
function iniciar({ sock, jid, llaveHacker, llaveVictima, idVictima, nombreVictima }) {
  const clave = jid + '|' + llaveHacker;
  const p = pregunta();
  const timer = setTimeout(() => {
    if (sesiones.get(clave)) {
      sesiones.delete(clave);
      sock.sendMessage(jid, { text: E(0x23F0) + ' Se acabo el tiempo, el hackeo fallo. La contrasena era: ' + p.r[0] }).catch(() => {});
    }
  }, TIEMPO_MS);
  sesiones.set(clave, { llaveHacker, llaveVictima, idVictima, p, timer, jid });
  return p;
}
function hayEn(jid) { for (const s of sesiones.values()) if (s.jid === jid) return true; return false; }
function activa(jid, llaveHacker) { return sesiones.has(jid + '|' + llaveHacker); }
async function manejarRespuesta({ sock, jid, msg, texto }) {
  if (!hayEn(jid) || String(texto).length > 60) return false;
  let db = leerDB();
  const llave = await llaveRemitente(sock, jid, db, msg);
  const clave = jid + '|' + llave;
  const s = sesiones.get(clave);
  if (!s) return false;
  clearTimeout(s.timer);
  sesiones.delete(clave);
  const resp = norm(texto);
  const ok = s.p.r.some((x) => norm(x) === resp);
  if (!ok) {
    await sock.sendMessage(jid, { text: E(0x1F6A8) + ' Contrasena incorrecta, salto la alarma y el hackeo fallo.' }, { quoted: msg });
    return true;
  }
  db = leerDB();
  const hacker = getUsuario(db, s.llaveHacker);
  const victima = getUsuario(db, s.llaveVictima);
  const monto = Math.floor((Number(victima.banco) || 0) * PORCENTAJE);
  if (victima.infinito || monto < 1) {
    await sock.sendMessage(jid, { text: E(0x1F6E1) + ' Contrasena correcta, pero el banco ya no tiene nada que robar.' }, { quoted: msg });
    return true;
  }
  victima.banco -= monto;
  hacker.saldo += monto;
  guardarDB(db);
  const num = String(s.idVictima).split('@')[0].split(':')[0];
  await sock.sendMessage(jid, {
    text: E(0x1F4BB) + ' *HACKEO EXITOSO*\nContrasena correcta. Le sacaste el 5% del banco a @' + num + ': *$' + monto + '*\nTu saldo en mano: *$' + hacker.saldo + '*',
    mentions: [s.idVictima]
  }, { quoted: msg });
  return true;
}
module.exports = { iniciar, activa, manejarRespuesta, TIEMPO_MS };
