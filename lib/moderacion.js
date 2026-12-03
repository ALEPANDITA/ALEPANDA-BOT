// Moderacion de grupos: advertencias con limite, ban/lista negra, mute temporal, modo lento, filtro de palabras,
// anti-medios, horario de abrir/cerrar y bitacora. Los datos viven en db.grupos[jid].mod
const { leerDB, guardarDB, getGrupo } = require('./db');
const { resolverJidReal } = require('./identidad');
const permisos = require('./permisos');

const num = (id) => String(id || '').split('@')[0].split(':')[0];
const quitarAcentos = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function getMod(grupo) {
  if (!grupo.mod || typeof grupo.mod !== 'object') grupo.mod = {};
  const m = grupo.mod;
  if (!Number.isFinite(m.limiteWarns)) m.limiteWarns = 3;
  if (!m.warns) m.warns = {};
  if (!m.ban) m.ban = {};
  if (!Array.isArray(m.filtros)) m.filtros = [];
  if (!m.antimedia) m.antimedia = {};
  if (!m.muteExp) m.muteExp = {};
  if (!Array.isArray(m.log)) m.log = [];
  if (!m.tz) m.tz = 'America/Mexico_City';
  return m;
}

function anotar(mod, texto) {
  mod.log.push({ t: Date.now(), x: String(texto).slice(0, 200) });
  if (mod.log.length > 60) mod.log.splice(0, mod.log.length - 60);
}

// Todos los numeros con los que se conoce a una persona en este grupo (numero real, @lid, ficha del grupo)
async function numerosDe(sock, crudo, metadata) {
  const set = new Set();
  if (crudo) set.add(num(crudo));
  try {
    const real = await resolverJidReal(sock, crudo, metadata);
    if (real) set.add(num(real));
  } catch (_) { /* sigue */ }
  const ficha = ((metadata && metadata.participants) || []).find((p) => [p.id, p.lid, p.jid, p.phoneNumber].filter(Boolean).some((x) => set.has(num(x))));
  if (ficha) for (const x of [ficha.id, ficha.lid, ficha.jid, ficha.phoneNumber]) if (x) set.add(num(x));
  set.delete('');
  return set;
}

function llaveEn(obj, numeros) {
  return Object.keys(obj || {}).find((k) => numeros.has(num(k)));
}

async function esAdminQuien(sock, jid, crudo, msg) {
  try { return (await permisos.esAdminDelGrupo(sock, jid, crudo, msg)).esAdmin; } catch (_) { return false; }
}

// ---- Advertencias ----
// Suma una advertencia. Si llega al limite, expulsa. Devuelve { n, limite, expulsado }
async function advertir(sock, jid, { objetivoCrudo, motivo, por }) {
  const db = leerDB();
  const grupo = getGrupo(db, jid);
  const mod = getMod(grupo);
  let metadata = null;
  try { metadata = await sock.groupMetadata(jid); } catch (_) { /* sin ficha */ }
  const numeros = await numerosDe(sock, objetivoCrudo, metadata);
  const llave = llaveEn(mod.warns, numeros) || [...numeros].map((n) => `${n}@s.whatsapp.net`)[0] || objetivoCrudo;
  const w = mod.warns[llave] || (mod.warns[llave] = { n: 0, motivos: [] });
  w.n += 1;
  w.motivos.push({ m: String(motivo || 'sin motivo').slice(0, 120), t: Date.now(), por: por || '' });
  if (w.motivos.length > 10) w.motivos.shift();
  anotar(mod, `⚠️ warn a ${num(llave)} (${w.n}/${mod.limiteWarns}): ${motivo || 'sin motivo'}`);
  let expulsado = false;
  const n = w.n;
  if (n >= mod.limiteWarns) {
    try { await sock.groupParticipantsUpdate(jid, [objetivoCrudo], 'remove'); expulsado = true; } catch (_) { expulsado = false; }
    if (expulsado) { delete mod.warns[llave]; anotar(mod, `🚪 ${num(llave)} expulsado por llegar a ${mod.limiteWarns} warns`); }
  }
  // El perfil muestra usuario.warns: se mantiene al dia
  try { const { getUsuario } = require('./db'); const u = getUsuario(db, llave); u.warns = expulsado ? 0 : n; } catch (_) { /* opcional */ }
  guardarDB(db);
  return { n, limite: mod.limiteWarns, expulsado, llave };
}

// ---- Revision de cada mensaje de grupo ----
// Devuelve true si el mensaje se borro (y el handler debe parar)
async function revisar({ sock, jid, msg, texto, grupo, remitente }) {
  if (!grupo || !grupo.mod || msg.key.fromMe) return false;
  const mod = getMod(grupo);
  const crudo = msg.key.participant || msg.key.remoteJid;
  const c = require('./ia-medios').desenvolver(msg.message || {});

  // 1) Anti-medios
  const AM = mod.antimedia;
  const prohibido = (AM.sticker && c.stickerMessage && 'stickers')
    || (AM.imagen && c.imageMessage && 'imágenes')
    || (AM.video && c.videoMessage && 'videos')
    || (AM.audio && c.audioMessage && 'audios')
    || (AM.documento && c.documentMessage && 'documentos')
    || (AM.contacto && (c.contactMessage || c.contactsArrayMessage) && 'contactos');
  // 2) Filtro de palabras
  let palabra = null;
  if (!prohibido && mod.antipalabras && mod.filtros.length && texto) {
    const t = ' ' + quitarAcentos(texto).replace(/[^a-z0-9ñ]+/g, ' ') + ' ';
    palabra = mod.filtros.find((f) => t.includes(' ' + quitarAcentos(f).replace(/[^a-z0-9ñ]+/g, ' ').trim() + ' '));
  }
  // 3) Modo lento
  let lento = false;
  if (!prohibido && !palabra && mod.lento > 0) {
    // La marca de tiempo vive en memoria (no en el disco): se pierde al reiniciar y no importa
    global.__modLento = global.__modLento || new Map();
    const k = jid + '|' + num(remitente || crudo);
    const ahora = Date.now();
    const ult = global.__modLento.get(k);
    if (ult && ahora - ult < mod.lento * 1000) lento = true;
    else global.__modLento.set(k, ahora);
  }
  if (!prohibido && !palabra && !lento) return false;

  if (await esAdminQuien(sock, jid, crudo, msg)) return false; // a los admins no se les aplica
  try { await sock.sendMessage(jid, { delete: msg.key }); } catch (_) { /* sin permiso */ }
  const quien = num(crudo);
  if (palabra) {
    const r = await advertir(sock, jid, { objetivoCrudo: crudo, motivo: 'palabra prohibida', por: 'auto' });
    await sock.sendMessage(jid, { text: `🚫 @${quien} usó una palabra prohibida.\n⚠️ Advertencia ${r.n}/${r.limite}${r.expulsado ? '\n🚪 Fue expulsado.' : ''}`, mentions: [crudo] });
  } else if (prohibido) {
    await sock.sendMessage(jid, { text: `🚫 @${quien}, aquí no se permiten ${prohibido}.`, mentions: [crudo] });
  }
  return true;
}

// ---- Alguien entra al grupo: si esta baneado, se saca ----
async function alEntrar(sock, jid, participants, action) {
  if (action !== 'add') return;
  const db = leerDB();
  const grupo = getGrupo(db, jid);
  const mod = grupo.mod && getMod(grupo);
  if (!mod || !Object.keys(mod.ban).length) return;
  for (const p of participants) {
    const ids = typeof p === 'string' ? [p] : [p.id, p.lid, p.jid, p.phoneNumber].filter(Boolean);
    const baneado = ids.some((x) => Object.keys(mod.ban).some((k) => num(k) === num(x)));
    if (baneado) {
      try {
        await sock.groupParticipantsUpdate(jid, [ids[0]], 'remove');
        await sock.sendMessage(jid, { text: `🚫 @${num(ids[0])} está en la lista negra de este grupo y fue sacado.`, mentions: [ids[0]] });
      } catch (_) { /* el bot no es admin */ }
    }
  }
}

// ---- Temporizadores: fin de mutes temporales y horario de abrir/cerrar ----
function horaEn(tz) {
  try {
    const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' });
    const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { hhmm: `${p.hour === '24' ? '00' : p.hour}:${p.minute}`, dia: `${p.year}-${p.month}-${p.day}` };
  } catch (_) { return null; }
}

async function tic(sock) {
  const db = leerDB();
  let cambio = false;
  for (const [jid, g] of Object.entries(db.grupos || {})) {
    if (!g || !g.mod || !jid.endsWith('@g.us')) continue;
    const mod = getMod(g);
    const ahora = Date.now();
    for (const [k, hasta] of Object.entries(mod.muteExp)) {
      if (ahora >= hasta) {
        if (g.muteados) for (const m of Object.keys(g.muteados)) if (num(m) === num(k)) delete g.muteados[m];
        delete mod.muteExp[k]; cambio = true;
        try { await sock.sendMessage(jid, { text: `🔊 @${num(k)} ya puede escribir otra vez (terminó su mute).`, mentions: [k] }); } catch (_) { /* grupo no disponible */ }
      }
    }
    const h = horaEn(mod.tz);
    if (h) {
      for (const [campo, modo, txt] of [['cierre', 'announcement', '🔒 Es la hora: el grupo se cerró. Solo escriben admins.'], ['apertura', 'not_announcement', '🔓 Es la hora: el grupo se abrió. ¡Ya pueden escribir!']]) {
        if (mod[campo] === h.hhmm && mod[campo + 'Ult'] !== h.dia + h.hhmm) {
          mod[campo + 'Ult'] = h.dia + h.hhmm; cambio = true;
          try { await sock.groupSettingUpdate(jid, modo); await sock.sendMessage(jid, { text: txt }); } catch (_) { /* el bot no es admin */ }
        }
      }
    }
  }
  if (cambio) guardarDB(db);
}

function iniciar(sock) {
  if (global.__modTimer) clearInterval(global.__modTimer);
  global.__modTimer = setInterval(() => tic(sock).catch((e) => console.error('[moderacion]', e.message)), 30000);
}

module.exports = { getMod, anotar, numerosDe, llaveEn, esAdminQuien, advertir, revisar, alEntrar, iniciar, tic, num, horaEn };
