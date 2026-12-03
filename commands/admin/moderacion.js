// Comandos de moderacion para admins. La logica automatica (filtros, anti-medios, modo lento, bans, horario) vive en lib/moderacion.js
const { leerDB, guardarDB, getGrupo } = require('../../lib/db');
const { esAdminDelGrupo, esAdminDelBot } = require('../../lib/permisos');
const { resolverJidReal } = require('../../lib/identidad');
const M = require('../../lib/moderacion');

const num = M.num;
const ci = (msg) => (msg.message && msg.message.extendedTextMessage && msg.message.extendedTextMessage.contextInfo) || {};
const objetivoDe = (msg) => ci(msg).mentionedJid && ci(msg).mentionedJid[0] || ci(msg).participant || null;
const responder = (sock, jid, msg, texto, mentions) => sock.sendMessage(jid, mentions ? { text: texto, mentions } : { text: texto }, { quoted: msg });
// 'texto' trae el mensaje completo (.warn @x spam): se quita el comando, las menciones (@numero) y deja lo que escribio el admin
const limpiarArgs = (texto) => String(texto || '').trim().split(/\s+/).slice(1).join(' ').replace(/@\d{5,}/g, ' ').replace(/\s+/g, ' ').trim();
const fecha = (t) => new Date(t).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

// Prepara todo lo comun: admin del que escribe (y del bot si hace falta), datos del grupo
async function preparar(sock, jid, msg, { bot = false, soloAdmin = true } = {}) {
  const remitente = msg.key.participant || msg.key.remoteJid;
  const info = await esAdminDelGrupo(sock, jid, remitente, msg);
  if (soloAdmin && !info.esAdmin) { await responder(sock, jid, msg, '🛡️ Solo un admin puede usar este comando.'); return null; }
  if (bot && !(await esAdminDelBot(sock, jid))) { await responder(sock, jid, msg, '🤖 Necesito ser admin del grupo para hacer esto.'); return null; }
  const db = leerDB();
  const grupo = getGrupo(db, jid);
  return { db, grupo, mod: M.getMod(grupo), metadata: info.metadata, remitente };
}

function def(name, aliases, description, fn, extra = {}) {
  return {
    name, aliases, category: 'admin', description, groupOnly: true, ...extra,
    execute: async (sock, jid, msg, ctx) => {
      try { await fn(sock, jid, msg, ctx || {}); }
      catch (e) { console.error(`[${name}]`, e); await responder(sock, jid, msg, `❌ No pude hacerlo. ${String(e.message || e).slice(0, 100)}`); }
    }
  };
}

const sinUsuario = (sock, jid, msg, uso) => responder(sock, jid, msg, `👤 Menciona a alguien o responde su mensaje.\nEjemplo: ${uso}`);

// ---------------- Advertencias ----------------
const warn = def('warn', ['advertir', 'advertencia'], 'Advierte a un usuario (al llegar al límite se expulsa). .warn @user motivo', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg, { bot: false }); if (!p) return;
  const obj = objetivoDe(msg); if (!obj) return sinUsuario(sock, jid, msg, `${prefix}warn @usuario spam`);
  const motivo = limpiarArgs(texto) || 'sin motivo';
  const r = await M.advertir(sock, jid, { objetivoCrudo: obj, motivo, por: num(p.remitente) });
  let t = `⚠️ *ADVERTENCIA* a @${num(obj)}\n📝 Motivo: ${motivo}\n🔢 Van *${r.n}/${r.limite}*`;
  if (r.expulsado) t += '\n🚪 Llegó al límite y fue *expulsado*.';
  else if (r.n >= r.limite) t += '\n⚠️ Llegó al límite pero no pude expulsarlo (¿soy admin?).';
  await responder(sock, jid, msg, t, [obj]);
});

const warns = def('warns', ['advertencias', 'misadvertencias'], 'Ve las advertencias de alguien (o las tuyas)', async (sock, jid, msg) => {
  const p = await preparar(sock, jid, msg, { soloAdmin: false }); if (!p) return;
  const obj = objetivoDe(msg) || p.remitente;
  const nums = await M.numerosDe(sock, obj, p.metadata);
  const llave = M.llaveEn(p.mod.warns, nums);
  const w = llave && p.mod.warns[llave];
  if (!w || !w.n) return responder(sock, jid, msg, `✅ @${num(obj)} no tiene advertencias.`, [obj]);
  const lista = w.motivos.slice(-5).map((x, i) => `${i + 1}. ${x.m} _(${fecha(x.t)})_`).join('\n');
  await responder(sock, jid, msg, `⚠️ *Advertencias de @${num(obj)}:* ${w.n}/${p.mod.limiteWarns}\n\n${lista}`, [obj]);
});

const unwarn = def('unwarn', ['delwarn', 'quitarwarn', 'quitaradvertencia'], 'Quita una advertencia', async (sock, jid, msg, { prefix }) => {
  const p = await preparar(sock, jid, msg); if (!p) return;
  const obj = objetivoDe(msg); if (!obj) return sinUsuario(sock, jid, msg, `${prefix}unwarn @usuario`);
  const nums = await M.numerosDe(sock, obj, p.metadata);
  const llave = M.llaveEn(p.mod.warns, nums);
  const w = llave && p.mod.warns[llave];
  if (!w || !w.n) return responder(sock, jid, msg, `✅ @${num(obj)} no tiene advertencias.`, [obj]);
  w.n -= 1; w.motivos.pop();
  if (w.n <= 0) delete p.mod.warns[llave];
  M.anotar(p.mod, `✅ ${num(obj)} perdió 1 warn (por ${num(p.remitente)})`);
  guardarDB(p.db);
  await responder(sock, jid, msg, `✅ Quité una advertencia a @${num(obj)}. Le quedan *${Math.max(w.n, 0)}*.`, [obj]);
});

const resetwarns = def('resetwarns', ['limpiarwarns', 'clearwarns'], 'Borra todas las advertencias de alguien', async (sock, jid, msg, { prefix }) => {
  const p = await preparar(sock, jid, msg); if (!p) return;
  const obj = objetivoDe(msg); if (!obj) return sinUsuario(sock, jid, msg, `${prefix}resetwarns @usuario`);
  const nums = await M.numerosDe(sock, obj, p.metadata);
  const llave = M.llaveEn(p.mod.warns, nums);
  if (llave) delete p.mod.warns[llave];
  M.anotar(p.mod, `🧹 warns de ${num(obj)} borrados (por ${num(p.remitente)})`);
  guardarDB(p.db);
  await responder(sock, jid, msg, `🧹 Advertencias de @${num(obj)} borradas.`, [obj]);
});

const setwarn = def('setwarn', ['limitewarns', 'maxwarns'], 'Cambia cuántas advertencias causan expulsión (1-10)', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg); if (!p) return;
  const n = parseInt(limpiarArgs(texto), 10);
  if (!(n >= 1 && n <= 10)) return responder(sock, jid, msg, `Uso: ${prefix}setwarn 3  (de 1 a 10). Ahora: *${p.mod.limiteWarns}*`);
  p.mod.limiteWarns = n; M.anotar(p.mod, `⚙️ límite de warns = ${n}`); guardarDB(p.db);
  await responder(sock, jid, msg, `✅ Ahora con *${n}* advertencias se expulsa.`);
});

// ---------------- Ban / lista negra ----------------
const ban = def('ban', ['banear', 'vetar'], 'Expulsa y mete a la lista negra (si vuelve, se saca solo). .ban @user motivo', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg, { bot: true }); if (!p) return;
  const obj = objetivoDe(msg); if (!obj) return sinUsuario(sock, jid, msg, `${prefix}ban @usuario motivo`);
  if (await M.esAdminQuien(sock, jid, obj, null)) return responder(sock, jid, msg, '🛡️ No puedo banear a un admin. Quítale el admin primero.');
  const nums = await M.numerosDe(sock, obj, p.metadata);
  const real = await resolverJidReal(sock, obj, p.metadata);
  const motivo = limpiarArgs(texto) || 'sin motivo';
  p.mod.ban[M.llaveEn(p.mod.ban, nums) || real || obj] = { motivo, t: Date.now(), por: num(p.remitente) };
  for (const n of nums) if (!M.llaveEn(p.mod.ban, new Set([n]))) p.mod.ban[`${n}@s.whatsapp.net`] = { motivo, t: Date.now(), por: num(p.remitente) };
  M.anotar(p.mod, `⛔ ban a ${num(obj)}: ${motivo}`); guardarDB(p.db);
  try { await sock.groupParticipantsUpdate(jid, [obj], 'remove'); } catch (_) { /* ya no estaba */ }
  await responder(sock, jid, msg, `⛔ @${num(obj)} fue *baneado*.\n📝 ${motivo}\nSi vuelve a entrar, lo saco.`, [obj]);
});

const unban = def('unban', ['desbanear', 'quitarban'], 'Quita a alguien de la lista negra. .unban @user o .unban 521234...', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg); if (!p) return;
  const obj = objetivoDe(msg);
  const dig = (String(texto || '').match(/\d{7,}/) || [])[0];
  if (!obj && !dig) return responder(sock, jid, msg, `Uso: ${prefix}unban @usuario  o  ${prefix}unban 5217712345678`);
  const nums = obj ? await M.numerosDe(sock, obj, p.metadata) : new Set([dig]);
  let quito = 0;
  for (const k of Object.keys(p.mod.ban)) if (nums.has(num(k))) { delete p.mod.ban[k]; quito++; }
  if (!quito) return responder(sock, jid, msg, '🤷 Esa persona no estaba en la lista negra.');
  M.anotar(p.mod, `✅ unban ${[...nums][0]}`); guardarDB(p.db);
  await responder(sock, jid, msg, '✅ Quitado de la lista negra. Ya puede volver a entrar.');
});

const banlist = def('banlist', ['listanegra', 'baneados'], 'Lista negra del grupo', async (sock, jid, msg) => {
  const p = await preparar(sock, jid, msg); if (!p) return;
  const vistos = new Map();
  for (const [k, v] of Object.entries(p.mod.ban)) if (!vistos.has(num(k))) vistos.set(num(k), v);
  if (!vistos.size) return responder(sock, jid, msg, '📭 La lista negra está vacía.');
  const l = [...vistos].slice(0, 30).map(([n, v], i) => `${i + 1}. +${n} — ${v.motivo || 'sin motivo'}`).join('\n');
  await responder(sock, jid, msg, `⛔ *Lista negra (${vistos.size})*\n\n${l}`);
});

// ---------------- Mute temporal ----------------
const tempmute = def('tempmute', ['mutetemp', 'silenciar'], 'Silencia por un tiempo. .tempmute 30 @user  (minutos; también 2h)', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg, { bot: true }); if (!p) return;
  const obj = objetivoDe(msg);
  const m = /(\d+(?:[.,]\d+)?)\s*(h|hr|hrs|horas?|m|min|mins|minutos?|d|dias?|días?)?\b/i.exec(limpiarArgs(texto));
  if (!obj || !m) return responder(sock, jid, msg, `Uso: ${prefix}tempmute 30 @usuario   (30 minutos)\n${prefix}tempmute 2h @usuario   (2 horas)`);
  const val = parseFloat(m[1].replace(',', '.'));
  const u = (m[2] || 'm').toLowerCase();
  const min = u.startsWith('h') ? val * 60 : u.startsWith('d') ? val * 1440 : val;
  if (!(min >= 1 && min <= 10080)) return responder(sock, jid, msg, '⏱️ El tiempo va de 1 minuto a 7 días.');
  if (await M.esAdminQuien(sock, jid, obj, null)) return responder(sock, jid, msg, '🛡️ No puedo silenciar a un admin.');
  const real = await resolverJidReal(sock, obj, p.metadata);
  if (!p.grupo.muteados) p.grupo.muteados = {};
  p.grupo.muteados[real] = true;
  p.mod.muteExp[real] = Date.now() + min * 60000;
  M.anotar(p.mod, `🔇 tempmute ${num(obj)} ${Math.round(min)} min`); guardarDB(p.db);
  await responder(sock, jid, msg, `🔇 @${num(obj)} silenciado *${min >= 60 ? (min / 60).toFixed(min % 60 ? 1 : 0) + ' h' : Math.round(min) + ' min'}*. Sus mensajes se borran y se desmutea solo.`, [obj]);
});

// ---------------- Modo lento ----------------
const slowmode = def('slowmode', ['modolento', 'lento'], 'Modo lento: un mensaje cada X segundos por persona. .slowmode 10 / .slowmode off', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg, { bot: true }); if (!p) return;
  const a = limpiarArgs(texto).toLowerCase();
  if (/^(off|no|apagar|0)$/.test(a)) { p.mod.lento = 0; if (global.__modLento) for (const k of [...global.__modLento.keys()]) if (k.startsWith(jid + '|')) global.__modLento.delete(k); M.anotar(p.mod, '🐢 modo lento OFF'); guardarDB(p.db); return responder(sock, jid, msg, '🐢 Modo lento *apagado*.'); }
  const n = parseInt(a, 10);
  if (!(n >= 2 && n <= 3600)) return responder(sock, jid, msg, `Uso: ${prefix}slowmode 10   (segundos entre mensajes, 2-3600)\n${prefix}slowmode off\nAhora: ${p.mod.lento ? p.mod.lento + ' s' : 'apagado'}`);
  p.mod.lento = n; M.anotar(p.mod, `🐢 modo lento ${n}s`); guardarDB(p.db);
  await responder(sock, jid, msg, `🐢 Modo lento: cada persona (menos admins) puede escribir *1 mensaje cada ${n} s*. Los mensajes seguidos se borran.`);
});

// ---------------- Filtro de palabras ----------------
const addfiltro = def('addfiltro', ['filtrar', 'prohibirpalabra'], 'Agrega una palabra prohibida. .addfiltro palabra', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg); if (!p) return;
  const w = limpiarArgs(texto).toLowerCase().slice(0, 40);
  if (!w) return responder(sock, jid, msg, `Uso: ${prefix}addfiltro palabra`);
  if (p.mod.filtros.includes(w)) return responder(sock, jid, msg, 'Esa palabra ya estaba en el filtro.');
  if (p.mod.filtros.length >= 100) return responder(sock, jid, msg, 'Ya hay 100 palabras; quita alguna con .delfiltro');
  p.mod.filtros.push(w); if (p.mod.antipalabras === undefined) p.mod.antipalabras = true;
  guardarDB(p.db);
  await responder(sock, jid, msg, `🚫 Agregué "*${w}*" al filtro. Filtro: *${p.mod.antipalabras ? 'ACTIVO' : 'apagado'}* (${prefix}antipalabras on/off). Quien la diga recibe warn.`);
});
const delfiltro = def('delfiltro', ['quitarfiltro', 'permitirpalabra'], 'Quita una palabra del filtro', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg); if (!p) return;
  const w = limpiarArgs(texto).toLowerCase();
  const i = p.mod.filtros.indexOf(w);
  if (i < 0) return responder(sock, jid, msg, `Esa palabra no está. Mira la lista con ${prefix}filtros`);
  p.mod.filtros.splice(i, 1); guardarDB(p.db);
  await responder(sock, jid, msg, `✅ Quité "*${w}*" del filtro.`);
});
const filtros = def('filtros', ['palabrasprohibidas', 'listafiltro'], 'Lista de palabras prohibidas', async (sock, jid, msg, { prefix }) => {
  const p = await preparar(sock, jid, msg); if (!p) return;
  await responder(sock, jid, msg, `🚫 *Filtro de palabras:* ${p.mod.antipalabras ? 'ACTIVO ✅' : 'apagado ❌'}\n\n${p.mod.filtros.length ? p.mod.filtros.map((x, i) => `${i + 1}. ${x}`).join('\n') : '(vacío)'}\n\n${prefix}addfiltro · ${prefix}delfiltro · ${prefix}antipalabras on/off`);
});
const antipalabras = def('antipalabras', ['filtroon'], 'Enciende o apaga el filtro de palabras. .antipalabras on/off', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg, { bot: true }); if (!p) return;
  const a = limpiarArgs(texto).toLowerCase();
  if (!/^(on|off|si|no|activar|desactivar|apagar|1|0)$/.test(a)) return responder(sock, jid, msg, `Uso: ${prefix}antipalabras on  /  off\nAhora: ${p.mod.antipalabras ? 'ACTIVO' : 'apagado'}`);
  p.mod.antipalabras = /^(on|si|activar|1)$/.test(a); guardarDB(p.db);
  await responder(sock, jid, msg, p.mod.antipalabras ? '✅ Filtro de palabras *activado*.' : '❌ Filtro de palabras *apagado*.');
});

// ---------------- Anti-medios ----------------
const TIPOS = { sticker: 'stickers', imagen: 'imágenes', video: 'videos', audio: 'audios', documento: 'documentos', contacto: 'contactos' };
const ALIAS_TIPO = { stickers: 'sticker', imagenes: 'imagen', fotos: 'imagen', foto: 'imagen', videos: 'video', audios: 'audio', docs: 'documento', doc: 'documento', documentos: 'documento', contactos: 'contacto' };
const antimedia = def('antimedia', ['antimedios', 'bloquearmedia'], 'Prohíbe stickers/imágenes/videos/audios/documentos/contactos. .antimedia sticker on', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg, { bot: true }); if (!p) return;
  const [t0, o0] = limpiarArgs(texto).toLowerCase().split(' ');
  const tipo = TIPOS[t0] ? t0 : ALIAS_TIPO[t0];
  if (!tipo || !/^(on|off|si|no)$/.test(o0 || '')) {
    const est = Object.entries(TIPOS).map(([k, v]) => `${p.mod.antimedia[k] ? '🚫' : '✅'} ${v} (${k})`).join('\n');
    return responder(sock, jid, msg, `📵 *Anti-medios*\n\n${est}\n\nUso: ${prefix}antimedia sticker on\n${prefix}antimedia video off\n🚫 = prohibido (se borra) · ✅ = permitido\nLos admins no se ven afectados.`);
  }
  p.mod.antimedia[tipo] = /^(on|si)$/.test(o0);
  M.anotar(p.mod, `📵 antimedia ${tipo} ${p.mod.antimedia[tipo] ? 'ON' : 'OFF'}`); guardarDB(p.db);
  await responder(sock, jid, msg, p.mod.antimedia[tipo] ? `🚫 Ya no se permiten *${TIPOS[tipo]}* (los borro).` : `✅ Ya se permiten *${TIPOS[tipo]}*.`);
});

// ---------------- Solicitudes de ingreso ----------------
const solicitudes = def('solicitudes', ['pendientes', 'solicitudesingreso'], 'Muestra quién pidió entrar al grupo', async (sock, jid, msg, { prefix }) => {
  const p = await preparar(sock, jid, msg, { bot: true }); if (!p) return;
  const lista = await sock.groupRequestParticipantsList(jid);
  if (!lista || !lista.length) return responder(sock, jid, msg, '📭 No hay solicitudes pendientes.');
  const l = lista.slice(0, 40).map((x, i) => `${i + 1}. +${num(x.phone_number || x.jid || x.id || '')}`).join('\n');
  await responder(sock, jid, msg, `📥 *Solicitudes (${lista.length})*\n\n${l}\n\n${prefix}aprobar todos · ${prefix}aprobar 1 · ${prefix}rechazar todos`);
});
function resolverSolicitud(modo) {
  return async (sock, jid, msg, { prefix, texto }) => {
    const p = await preparar(sock, jid, msg, { bot: true }); if (!p) return;
    const lista = await sock.groupRequestParticipantsList(jid);
    if (!lista || !lista.length) return responder(sock, jid, msg, '📭 No hay solicitudes pendientes.');
    const a = limpiarArgs(texto).toLowerCase();
    let elegidos = [];
    if (/^(todos|todas|all)$/.test(a)) elegidos = lista;
    else if (/^\d+$/.test(a) && lista[Number(a) - 1]) elegidos = [lista[Number(a) - 1]];
    else return responder(sock, jid, msg, `Uso: ${prefix}${modo === 'approve' ? 'aprobar' : 'rechazar'} todos   o   ${prefix}${modo === 'approve' ? 'aprobar' : 'rechazar'} 2\n(el número sale en ${prefix}solicitudes)`);
    const ids = elegidos.map((x) => x.jid || x.id || x.phone_number).filter(Boolean);
    await sock.groupRequestParticipantsUpdate(jid, ids, modo);
    M.anotar(p.mod, `${modo === 'approve' ? '✅ aprobadas' : '❌ rechazadas'} ${ids.length} solicitudes`); guardarDB(p.db);
    await responder(sock, jid, msg, `${modo === 'approve' ? '✅ Aprobé' : '❌ Rechacé'} *${ids.length}* solicitud(es).`);
  };
}
const aprobar = def('aprobar', ['aceptarsolicitud', 'aceptar'], 'Aprueba solicitudes de ingreso. .aprobar todos', resolverSolicitud('approve'));
const rechazar = def('rechazar', ['rechazarsolicitud'], 'Rechaza solicitudes de ingreso. .rechazar todos', resolverSolicitud('reject'));

// ---------------- Inactivos ----------------
function inactivosDe(grupo, metadata, dias) {
  const act = grupo.actividad || {};
  const limite = Date.now() - dias * 86400000;
  const ult = new Map();
  for (const [k, t] of Object.entries(act)) { const n = num(k); if (!ult.has(n) || t > ult.get(n)) ult.set(n, t); }
  const viejos = [], sinDato = [];
  for (const part of metadata.participants) {
    if (part.admin) continue;
    const ids = [part.id, part.lid, part.jid, part.phoneNumber].filter(Boolean).map(num);
    const t = Math.max(0, ...ids.map((n) => ult.get(n) || 0));
    if (!t) sinDato.push(part); else if (t < limite) viejos.push({ part, t });
  }
  return { viejos, sinDato };
}
const inactivos = def('inactivos', ['inactive', 'sinactividad'], 'Quiénes no han escrito en X días (default 7). .inactivos 14', async (sock, jid, msg, { texto }) => {
  const p = await preparar(sock, jid, msg); if (!p) return;
  const dias = Math.min(Math.max(parseInt(limpiarArgs(texto), 10) || 7, 1), 365);
  const { viejos, sinDato } = inactivosDe(p.grupo, p.metadata, dias);
  viejos.sort((a, b) => a.t - b.t);
  const mentions = viejos.slice(0, 40).map((x) => x.part.id);
  const l = viejos.slice(0, 40).map((x, i) => `${i + 1}. @${num(x.part.id)} — ${Math.floor((Date.now() - x.t) / 86400000)} d`).join('\n') || '(nadie)';
  await responder(sock, jid, msg, `😴 *Inactivos de más de ${dias} días:* ${viejos.length}\n\n${l}\n\n👻 Sin ningún mensaje registrado desde que el bot los vigila: ${sinDato.length} (esos no se tocan).`, mentions);
});
const kickinactivos = def('kickinactivos', ['limpiarinactivos'], 'Expulsa a quien lleva X días sin escribir. .kickinactivos 30 confirmar', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg, { bot: true }); if (!p) return;
  const a = limpiarArgs(texto).toLowerCase().split(' ');
  const dias = parseInt(a[0], 10);
  if (!(dias >= 3 && dias <= 365)) return responder(sock, jid, msg, `Uso: ${prefix}kickinactivos 30 confirmar\n(mínimo 3 días). Primero mira quiénes con ${prefix}inactivos 30`);
  const { viejos } = inactivosDe(p.grupo, p.metadata, dias);
  if (!viejos.length) return responder(sock, jid, msg, '✅ Nadie lleva tanto tiempo inactivo.');
  if (a[1] !== 'confirmar') return responder(sock, jid, msg, `⚠️ Voy a expulsar a *${viejos.length}* persona(s) con más de ${dias} días sin escribir.\nSi estás seguro: *${prefix}kickinactivos ${dias} confirmar*`);
  let fuera = 0;
  for (const x of viejos.slice(0, 50)) { try { await sock.groupParticipantsUpdate(jid, [x.part.id], 'remove'); fuera++; await new Promise((r) => setTimeout(r, 1200)); } catch (_) { /* sigue */ } }
  M.anotar(p.mod, `🧹 kickinactivos ${dias}d: ${fuera} expulsados`); guardarDB(p.db);
  await responder(sock, jid, msg, `🧹 Expulsé a *${fuera}* inactivo(s).`);
});

// ---------------- Info de usuario y bitácora ----------------
const infouser = def('infouser', ['whois', 'userinfo', 'perfilmod'], 'Ficha de moderación de alguien. .infouser @user', async (sock, jid, msg) => {
  const p = await preparar(sock, jid, msg); if (!p) return;
  const obj = objetivoDe(msg) || p.remitente;
  const nums = await M.numerosDe(sock, obj, p.metadata);
  const ficha = p.metadata.participants.find((x) => [x.id, x.lid, x.jid, x.phoneNumber].filter(Boolean).some((y) => nums.has(num(y))));
  const act = p.grupo.actividad || {}, men = p.grupo.mensajes || {};
  let ult = 0, total = 0;
  for (const [k, t] of Object.entries(act)) if (nums.has(num(k))) ult = Math.max(ult, t);
  for (const [k, n] of Object.entries(men)) if (nums.has(num(k))) total += Number(n) || 0;
  const w = p.mod.warns[M.llaveEn(p.mod.warns, nums)];
  const mute = !!M.llaveEn(p.grupo.muteados || {}, nums);
  const exp = p.mod.muteExp[M.llaveEn(p.mod.muteExp, nums)];
  const baneado = !!M.llaveEn(p.mod.ban, nums);
  const telefono = ficha && (ficha.phoneNumber || ficha.jid) ? num(ficha.phoneNumber || ficha.jid) : [...nums].find((n) => /^\d{8,15}$/.test(n) && n.length < 14) || num(obj);
  await responder(sock, jid, msg,
    `🔎 *Ficha de @${num(obj)}*\n\n📱 Número: +${telefono}\n👑 Rol: ${ficha ? (ficha.admin === 'superadmin' ? 'creador' : ficha.admin ? 'admin' : 'miembro') : 'no está en el grupo'}\n💬 Mensajes (desde que el bot vigila): ${total}\n🕒 Último mensaje: ${ult ? fecha(ult) : 'sin registro'}\n⚠️ Warns: ${w ? w.n : 0}/${p.mod.limiteWarns}\n🔇 Muteado: ${mute ? 'sí' + (exp ? ' hasta ' + fecha(exp) : '') : 'no'}\n⛔ Lista negra: ${baneado ? 'sí' : 'no'}`, [obj]);
});
const modlog = def('modlog', ['bitacora', 'historialmod'], 'Últimas acciones de moderación del grupo', async (sock, jid, msg) => {
  const p = await preparar(sock, jid, msg); if (!p) return;
  if (!p.mod.log.length) return responder(sock, jid, msg, '📭 Aún no hay acciones registradas.');
  await responder(sock, jid, msg, `📜 *Bitácora de moderación*\n\n${p.mod.log.slice(-15).reverse().map((x) => `• ${fecha(x.t)} — ${x.x}`).join('\n')}`);
});

// ---------------- Lockdown y horario ----------------
const lockdown = def('lockdown', ['bloqueototal', 'modoemergencia'], 'Emergencia: cierra el grupo y activa antilink/antiflood/antispam. .lockdown / .lockdown off', async (sock, jid, msg, { texto }) => {
  const p = await preparar(sock, jid, msg, { bot: true }); if (!p) return;
  const off = /^(off|no|quitar|desactivar)$/i.test(limpiarArgs(texto));
  if (!off) {
    if (!p.mod.lockPrev) p.mod.lockPrev = { antilink: !!p.grupo.antilink, antiflood: !!p.grupo.antiflood, antispam: !!p.grupo.antispam };
    p.grupo.antilink = p.grupo.antiflood = p.grupo.antispam = true;
    await sock.groupSettingUpdate(jid, 'announcement');
    M.anotar(p.mod, '🚨 LOCKDOWN activado'); guardarDB(p.db);
    return responder(sock, jid, msg, '🚨 *LOCKDOWN*: grupo cerrado y antilink + antiflood + antispam activados.\nPara terminar: *lockdown off*');
  }
  const prev = p.mod.lockPrev || {};
  p.grupo.antilink = !!prev.antilink; p.grupo.antiflood = !!prev.antiflood; p.grupo.antispam = !!prev.antispam;
  delete p.mod.lockPrev;
  await sock.groupSettingUpdate(jid, 'not_announcement');
  M.anotar(p.mod, '✅ lockdown terminado'); guardarDB(p.db);
  await responder(sock, jid, msg, '✅ Lockdown terminado: grupo abierto y protecciones como estaban antes.');
});

function horaValida(s) { const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(s || ''); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null; }
const horario = def('horario', ['cerrarhora', 'abrirhora', 'autocierre'], 'Cierra/abre el grupo solo a cierta hora. .horario cerrar 22:00 · abrir 07:00 · off · zona America/Tijuana', async (sock, jid, msg, { prefix, texto }) => {
  const p = await preparar(sock, jid, msg, { bot: true }); if (!p) return;
  const [acc, val] = limpiarArgs(texto).split(' ');
  const a = (acc || '').toLowerCase();
  const estado = () => `🕒 *Horario del grupo*\n🔒 Cierra: ${p.mod.cierre || 'no'}\n🔓 Abre: ${p.mod.apertura || 'no'}\n🌎 Zona: ${p.mod.tz} (ahora ${(M.horaEn(p.mod.tz) || {}).hhmm || '?'})`;
  if (/^(cerrar|cierre)$/.test(a)) { const h = horaValida(val); if (!h) return responder(sock, jid, msg, `Uso: ${prefix}horario cerrar 22:00 (24 h)`); p.mod.cierre = h; }
  else if (/^(abrir|apertura)$/.test(a)) { const h = horaValida(val); if (!h) return responder(sock, jid, msg, `Uso: ${prefix}horario abrir 07:00 (24 h)`); p.mod.apertura = h; }
  else if (/^(off|quitar|apagar)$/.test(a)) { delete p.mod.cierre; delete p.mod.apertura; }
  else if (/^(zona|tz)$/.test(a)) { if (!M.horaEn(val)) return responder(sock, jid, msg, 'Esa zona no existe. Ejemplos: America/Mexico_City, America/Tijuana, America/Bogota, Europe/Madrid'); p.mod.tz = val; }
  else return responder(sock, jid, msg, `${estado()}\n\n${prefix}horario cerrar 22:00\n${prefix}horario abrir 07:00\n${prefix}horario zona America/Tijuana\n${prefix}horario off`);
  M.anotar(p.mod, `🕒 horario: cierra ${p.mod.cierre || '-'} abre ${p.mod.apertura || '-'}`); guardarDB(p.db);
  await responder(sock, jid, msg, '✅ Listo.\n\n' + estado());
});

module.exports = [warn, warns, unwarn, resetwarns, setwarn, ban, unban, banlist, tempmute, slowmode, addfiltro, delfiltro, filtros, antipalabras, antimedia, solicitudes, aprobar, rechazar, inactivos, kickinactivos, infouser, modlog, lockdown, horario];
