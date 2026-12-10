const { leerConfig } = require('../../lib/config');
const { leerDB, guardarDB, getUsuario, unirIdentidad } = require('../../lib/db');
const { resolverLid, esOwnerBot } = require('../../lib/permisos');
const { exito, advertencia } = require('../../lib/estilo');

const numeroDe = (id) => String(id || '').split('@')[0].split(':')[0];

// Encuentra a quien recibe el dinero y con QUE llave guardarlo. Las demas economias (saldo, casino, trabajar...) usan el id
// con el que el usuario escribe en el grupo (msg.key.participant = el "id" de su ficha del grupo: @lid o numero segun el grupo).
// Aqui se juntan todas las formas de la misma persona (@lid, numero real, lo que vino en la mencion) y se usa ese mismo id.
async function resolverReceptor(sock, jid, objetivo, db) {
  const variantes = new Set([objetivo]);
  try { const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(objetivo); if (pn) variantes.add(pn); } catch (_) { /* este fork no lo soporta */ }
  try { const lid = await sock.signalRepository?.lidMapping?.getLIDForPN?.(objetivo); if (lid) variantes.add(lid); } catch (_) { /* idem */ }

  let ficha = null;
  if (String(jid).endsWith('@g.us')) {
    let meta = null;
    try { meta = await sock.groupMetadata(jid); } catch (_) { meta = null; }
    const nums = new Set([...variantes].map(numeroDe));
    ficha = meta?.participants?.find((p) => [p.id, p.lid, p.jid, p.phoneNumber].filter(Boolean).some((x) => nums.has(numeroDe(x)))) || null;
  }

  // Numero real: de la ficha del grupo, de la mencion o del mapeo
  let numeroReal = null;
  if (ficha?.phoneNumber) numeroReal = numeroDe(ficha.phoneNumber);
  if (!numeroReal) { const pn = [...variantes].find((v) => String(v).endsWith('@s.whatsapp.net')); if (pn) numeroReal = numeroDe(pn); }

  // Llave: la ficha del grupo; si no esta en el grupo, una llave que ya exista en la base para esa persona; y si no, el metodo de antes
  if (ficha) return { clave: ficha.id, numeroReal, origen: 'grupo' };
  const nums = new Set([...variantes].map(numeroDe));
  const existentes = Object.keys(db.usuarios || {}).filter((k) => nums.has(numeroDe(k)));
  if (existentes.length) return { clave: existentes.includes(objetivo) ? objetivo : existentes[0], numeroReal, origen: 'base de datos' };
  let clave = objetivo;
  try { clave = await resolverLid(sock, objetivo); } catch (_) { /* seguimos con el id tal cual */ }
  return { clave, numeroReal, origen: 'respaldo' };
}

// PARCHE-DARMONEY-GRANDE: lee cantidades como 1000000, 1.000.000, 10 millones, 100m, 5 mil millones, 1 trillon (trillon = 10^18). Devuelve BigInt o null.
function leerCantidadGrande(t) {
  const x = String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[$\s]+/g, ' ').trim();
  const m = x.match(/^(\d[\d.,]*)\s*(mil millones|millones|millon|mil|k|m|billones|billon|trillones|trillon)?$/);
  if (!m) return null;
  const U = { 'mil millones': 10n ** 9n, millones: 10n ** 6n, millon: 10n ** 6n, mil: 10n ** 3n, k: 10n ** 3n, m: 10n ** 6n, billones: 10n ** 12n, billon: 10n ** 12n, trillones: 10n ** 18n, trillon: 10n ** 18n };
  const num = m[1].replace(/[.,]+$/, '');
  let v;
  if (m[2]) {
    const dec = num.match(/^(\d+)[.,](\d{1,2})$/); // 1.5 millones / 2,25 millones
    const unidad = U[m[2]];
    if (dec) v = ((BigInt(dec[1]) * 100n + BigInt(dec[2].padEnd(2, '0'))) * unidad) / 100n;
    else v = BigInt(num.replace(/[.,]/g, '')) * unidad;
  } else v = BigInt(num.replace(/[.,]/g, ''));
  if (v <= 0n || v > 10n ** 30n) return null;
  return v;
}

module.exports = {
  name: 'darmoney',
  category: 'owner',
  description: 'Dar dinero a un usuario (solo owner)',
  _resolverReceptor: resolverReceptor,
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const config = leerConfig();
    const autorizado = await esOwnerBot(sock, config, msg);

    if (!autorizado) {
      return sock.sendMessage(jid, { text: advertencia('Solo un owner del bot puede usar este comando.', { titulo: 'SIN PERMISOS', estilo: 'neon' }) });
    }

    // PARCHE-DARMONEY-TODOS + PARCHE-DARMONEY-GRANDE: ".darmoney todos 10 millones" -> reparte ese total entre todos los miembros
    {
      const ctx0 = msg.message?.extendedTextMessage?.contextInfo || {};
      const p0 = (texto || '').trim().split(/\s+/).filter(Boolean);
      const palabra = String(p0[1] || '').toLowerCase().replace(/^@/, '');
      const esReparto = ['todos', 'todas', 'all', 'everyone', 'grupo', 'repartir'].includes(palabra);
      if (esReparto && !(ctx0.mentionedJid && ctx0.mentionedJid.length) && !ctx0.participant) {
        if (!String(jid).endsWith('@g.us')) return sock.sendMessage(jid, { text: advertencia('Esto solo funciona dentro de un grupo.', { titulo: 'REPARTO', estilo: 'neon' }) });
        const total = leerCantidadGrande(p0.slice(2).join(' '));
        if (!total) {
          return sock.sendMessage(jid, { text: advertencia(`Uso: ${prefix}darmoney todos <monto>\nEj: ${prefix}darmoney todos 1000000\nTambien: 10 millones · 100m · 5 mil millones · 1 trillon\nEse monto se REPARTE entre todos los del grupo.`, { titulo: 'FALTA EL MONTO', estilo: 'neon' }) });
        }
        let meta;
        try { meta = await sock.groupMetadata(jid); } catch (e) { return sock.sendMessage(jid, { text: advertencia('No pude leer los miembros del grupo, intenta de nuevo.', { titulo: 'REPARTO', estilo: 'neon' }) }); }
        const yoBot = [sock.user && sock.user.id, sock.user && sock.user.lid].filter(Boolean).map(numeroDe);
        const miembros = (meta.participants || []).filter((p) => ![p.id, p.lid, p.jid, p.phoneNumber].filter(Boolean).some((x) => yoBot.includes(numeroDe(x))));
        if (!miembros.length) return sock.sendMessage(jid, { text: advertencia('No hay miembros a quienes repartir.', { titulo: 'REPARTO', estilo: 'neon' }) });
        const n = BigInt(miembros.length);
        const cadaUno = total / n;
        if (cadaUno < 1n) return sock.sendMessage(jid, { text: advertencia(`Son ${miembros.length} personas y solo ${total.toLocaleString('es-MX')} de dinero: no alcanza ni para $1 cada uno. Pon un monto mayor.`, { titulo: 'REPARTO', estilo: 'neon' }) });
        const resto = Number(total - cadaUno * n);
        // el sobrante que no divide exacto se reparte de a $1 al azar, asi se reparte EXACTO el total
        const orden = miembros.map((_, k) => k).sort(() => Math.random() - 0.5);
        const extra = new Set(orden.slice(0, resto));
        const cadaNum = Number(cadaUno);
        const db0 = leerDB();
        miembros.forEach((p, k) => {
          const pn = p.phoneNumber ? `${numeroDe(p.phoneNumber)}@s.whatsapp.net` : (String(p.id).endsWith('@s.whatsapp.net') ? p.id : null);
          const canon = unirIdentidad(db0, [p.id, p.lid, pn]) || p.id;
          getUsuario(db0, canon).saldo += cadaNum + (extra.has(k) ? 1 : 0);
        });
        guardarDB(db0);
        const fmt = (v) => v.toLocaleString('es-MX');
        return sock.sendMessage(jid, { text: exito(`*${miembros.length}* usuarios recibieron *$${fmt(cadaUno)}* cada uno\n💰 Total repartido: $${fmt(total)}\n🏦 Usa *${prefix}depositar* para guardarlo en tu banco`, { titulo: 'DINERO REPARTIDO', estilo: 'neon' }) });
      }
    }
    const mencionado = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
    const citado = msg.message?.extendedTextMessage?.contextInfo?.participant;

    let objetivo = mencionado || citado;

    if (!objetivo) {
      return sock.sendMessage(jid, {
        text: advertencia(`Menciona o responde a alguien: ${prefix}darmoney <monto>`, { titulo: 'FALTA EL USUARIO', estilo: 'neon' })
      });
    }

    const partes = (texto || '').trim().split(/\s+/).filter(Boolean);
    const monto = parseInt(partes[partes.length - 1], 10);

    if (!monto || monto <= 0) {
      return sock.sendMessage(jid, {
        text: advertencia(`Uso: ${prefix}darmoney <monto> (mencionando o respondiendo a alguien)`, { titulo: 'FALTA EL MONTO', estilo: 'neon' })
      });
    }

    const db = leerDB();
    const { clave, numeroReal } = await resolverReceptor(sock, jid, objetivo, db);
    unirIdentidad(db, [objetivo, clave, numeroReal && `${numeroReal}@s.whatsapp.net`]);
    const receptor = getUsuario(db, clave);
    receptor.saldo += monto;
    guardarDB(db);

    await sock.sendMessage(jid, {
      text: exito(`Le diste *$${monto}* al usuario.\nSu saldo actual: *$${receptor.saldo}*\n🆔 Id: ${clave}${numeroReal ? ` · 📱 +${numeroReal}` : ''}`, { titulo: 'DINERO ENVIADO', estilo: 'neon' })
    });
  }
};
