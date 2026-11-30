// .hogar  -> tu casa: compra casas (10), decórala con muebles y pon tus fotos en cuadros.
// Subcomandos: casas, comprar, mudarse, vendercasa, tienda, decorar, quitar, vender, bodega, cuadro, visitar, top
// Atajos: .casas .comprarcasa .mudarse .tiendadeco .decorar .quitardeco .bodega .cuadro .visitar .tophogar
const fs = require('fs');
const path = require('path');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { leerDB, guardarDB, getUsuario } = require('../../lib/db');
const { llaveRemitente, llavePersona, objetivoDe } = require('../../lib/economiaid');
const { caja, advertencia } = require('../../lib/estilo');
const { leerConfig } = require('../../lib/config');
const { esOwnerBot, esAdminDelGrupo } = require('../../lib/permisos');
const D = require('../../lib/hogar-datos');
const H = require('../../lib/hogar');

const CARPETA_FOTOS = path.join(__dirname, '..', '..', 'database', 'hogar-fotos');
const MAX_FOTO_BYTES = 15 * 1024 * 1024;
const din = D.dinero;
const norm = D.sinAcentos;

const borrarFotos = (lista) => { for (const f of lista || []) { try { if (f) fs.unlinkSync(path.join(CARPETA_FOTOS, path.basename(f))); } catch (_) { /* ya no estaba */ } } };
const leerFoto = (f) => { try { return f ? fs.readFileSync(path.join(CARPETA_FOTOS, path.basename(f))) : null; } catch (_) { return null; } };

function nombreDe(u, llave, respaldo) {
  return (u && (u.perfilNombre || u.nombre)) || respaldo || ('+' + String(llave || '').split('@')[0].split(':')[0]);
}

// PARCHE-COMPARTIR: vuelve a calcular en que casa estas (propia o compartida) despues de cambiar algo
const reamb = (ctx) => { const amb = H.ambiente(ctx.db, ctx.u, ctx.llave); return { ...ctx, amb, host: amb.host, huesped: amb.huesped }; };

// ---- imagen del hogar ----------------------------------------------------------------------------------
async function imagenHogar(u, { titulo, subtitulo, mostrarVacios }, host) {
  const Art = require('../../lib/hogar-art');
  const casa = H.casaActual(u, host);
  const d = H.disposicion(H.datos(host || u), casa.n);
  return Art.dibujarHogar({
    casa, titulo, subtitulo, mostrarVacios, personajes: require('../../lib/personajes').paraCasa(host || u, casa.n),
    muebles: d.m.map((id) => (id ? D.POR_ID[id] : null)),
    cuadros: d.c.map((e) => (e ? { marco: D.POR_ID[e.marco], foto: leerFoto(e.foto) } : null))
  });
}

const HB = require('../../lib/hogar-habitaciones'); // PARCHE-MUNECA
const lugaresTxt = (l) => (l && l.length ? 'Va en: ' + l.map((x) => `${x.icono} ${x.nombre} (${x.espacios.join(', ')})`).join(' · ') : 'Esta casa no tiene una habitación para eso.');

function lineasMiembros(ctx) {
  const dueno = ctx.host || ctx.u; const dk = ctx.host ? ctx.amb.dueno : ctx.llave;
  const casa = H.casaActual(ctx.u, ctx.host);
  const inv = ((H.datos(dueno).comp || {})[casa.n]) || [];
  if (!inv.length) return [];
  const nom = (k) => nombreDe(ctx.db.usuarios[k], k);
  return [`👥 Viven aquí (${inv.length + 1}): ${[nom(dk), ...inv.map(nom)].join(', ')}`];
}

function lineaResumen(u, host) {
  const r = H.resumen(u, host);
  return [
    `🏡 *${r.casa.nombre}* (casa #${r.casa.n} de ${D.CASAS.length})`,
    `🛋️ Muebles: *${r.ocupM}/${r.casa.muebles}* · 🖼️ Cuadros: *${r.ocupC}/${r.casa.cuadros}* · 📷 Fotos: *${r.fotos}*`,
    `💎 Valor de tu hogar: *${din(r.total)}*`
  ];
}

function textoError(e, prefix) {
  switch (e.error) {
    case 'sinCasa': return `Todavía no tienes casa. Mira las ${D.CASAS.length} con *${prefix}casas* y compra la primera con *${prefix}comprarcasa 1*.`;
    case 'casaChica': return `Ese objeto pide una casa más grande: necesitas al menos la *#${e.casaMin.n} ${e.casaMin.nombre}*.`;
    case 'dinero': return `Te faltan *${din(e.falta)}* (cuenta lo que traes en mano más tu banco).`;
    case 'noEncaja': return `*${e.item.nombre}* no va ${e.hab ? 'en ' + e.hab.icono + ' ' + e.hab.nombre : 'ahí'}. ${lugaresTxt(e.lugares)}`;
    case 'sinLugarLibre': return `No te queda un espacio libre donde quepa *${e.item.nombre}*. ${lugaresTxt(e.lugares)}\nPuedes reemplazar uno de esos espacios (lo que haya pasa a tu bodega).`;
    case 'lleno': return `Ya no tienes espacios libres de ${e.esMarco ? 'cuadros' : 'muebles'} (${e.max}). Elige uno para reemplazar, por ejemplo: *${prefix}decorar <objeto> ${e.esMarco ? 'C1' : 'M1'}*.`;
    case 'noHayEspacio': return `Tu casa solo tiene ${e.max} espacios de ${e.esMarco ? 'cuadros (C1-C' + e.max + ')' : 'muebles (M1-M' + e.max + ')'}.`;
    case 'tipoEspacio': return e.esMarco ? 'Los marcos van en espacios de cuadro (C1, C2...), no en los de muebles.' : 'Los muebles van en espacios de mueble (M1, M2...), no en los de cuadros.';
    case 'espacioInvalido': return 'No entendí el espacio. Usa *M1, M2...* para muebles o *C1, C2...* para cuadros.';
    case 'vacio': return `El espacio *${e.nombre}* está vacío.`;
    case 'noEsCuadro': return `*${e.nombre}* es un espacio de muebles. Las fotos van en cuadros (C1, C2...).`;
    case 'sinMarco': return `En *${e.nombre}* no hay un marco. Compra uno en *${prefix}tiendadeco marcos* y colócalo con *${prefix}decorar <marco> ${e.nombre}*.`;
    case 'noTienes': return `No tienes *${e.item.nombre}* en la bodega.`;
    case 'noLaTienes': return `Todavía no tienes la casa *#${e.casa.n} ${e.casa.nombre}*.`;
    case 'yaLaTienes': return `Ya tienes la casa *#${e.casa.n} ${e.casa.nombre}*.`;
    case 'noExiste': return 'Esa casa no existe. Son del 1 al ' + D.CASAS.length + ' (mira *' + prefix + 'casas*).';
    case 'limiteCasas': return `${e.admin ? `Como admin puedes tener hasta ${e.max} casas y ya tienes ${e.max}.` : `Solo puedes tener ${e.max || H.MAX_CASAS_USUARIO} casa (los admins de grupo pueden tener ${H.MAX_CASAS_ADMIN}).`} Vende una con *${prefix}hogar vendercasa <n>*, o comparte la tuya con amigos con *${prefix}compartircasa @amigo*.`;
    case 'soloOwner': return `*${e.casa.nombre}* es exclusiva de los owners del bot 👑`;
    case 'soloAdmin': return `*${e.casa.nombre}* es exclusiva para admins de grupo 🛡️ (cómprala escribiendo el comando dentro de un grupo donde seas admin).`;
    case 'ocupadoHuesped': return 'Ese espacio ya está ocupado. En una casa compartida solo puedes poner cosas en espacios libres; el dueño puede quitar o cambiar lo que hay.';
    case 'fotoAjena': return 'Ese cuadro ya tiene la foto de otra persona. Elige un cuadro libre.';
    default: return 'No se pudo hacer eso.';
  }
}

// ---- subcomandos ---------------------------------------------------------------------------------------
async function cmdVer(ctx) {
  const { sock, jid, msg, u, prefix, nombre } = ctx;
  if (!H.casaActual(u, ctx.host)) {
    return ctx.enviar(caja([
      'Aquí vive tu historia: compra una casa, llénala de muebles y cuelga tus fotos en cuadros.',
      '',
      `🏡 *${prefix}casas* — las ${D.CASAS.length} casas (desde ${din(D.CASAS[0].precio)})`,
      `🛒 *${prefix}comprarcasa 1* — compra la primera`,
      `🛋️ *${prefix}tiendadeco* — muebles, autos, pandas y más`,
      `🖼️ *${prefix}cuadro* — pon tus fotos en las paredes`
    ], { titulo: 'MI HOGAR', estilo: 'kawaii' }));
  }
  const r = H.resumen(u, ctx.host);
  const dueno = ctx.host ? nombreDe(ctx.host, ctx.amb.dueno) : nombre;
  const png = await imagenHogar(u, { titulo: ctx.host ? `Casa compartida de ${dueno}` : `Hogar de ${nombre}`, subtitulo: r.casa.nombre, mostrarVacios: true }, ctx.host);
  const lineas = [...lineaResumen(u, ctx.host), ...lineasMiembros(ctx), '🚪 *Habitaciones* (M = muebles, C = cuadros):', ...HB.resumenTexto(r.casa.n), `🔍 Para ver una habitación en grande: *${prefix}habitacion sala*`, '',
    `🛒 *${prefix}tiendadeco* · 🛋️ *${prefix}decorar* · 🖼️ *${prefix}cuadro* · 📦 *${prefix}bodega*`,
    `🏡 *${prefix}casas* · 🚪 *${prefix}mudarse* · 👀 *${prefix}visitar @amigo* · 🏆 *${prefix}tophogar*`];
  await sock.sendMessage(jid, { image: png, caption: caja(lineas, { titulo: 'MI HOGAR', estilo: 'kawaii' }) }, { quoted: msg });
}

async function cmdCasas(ctx) {
  const { u, prefix } = ctx;
  const h = H.datos(u);
  const lineas = ['Compra con *' + prefix + 'comprarcasa <número>* y cambia de casa con *' + prefix + 'mudarse <número>*.', ''];
  for (const c of D.CASAS) {
    const estado = (h.casa === c.n ? ' 🏠 (vives aquí)' : h.casas.includes(c.n) ? ' ✅ (tuya)' : '') + (c.solo === 'owner' ? ' 👑 solo owners' : c.solo === 'admin' ? ' 🛡️ solo admins' : '');
    lineas.push(`*#${c.n} ${c.nombre}*${estado}`, `   ${din(c.precio)} · 🛋️ ${c.muebles} muebles · 🖼️ ${c.cuadros} cuadros`, `   _${c.desc}_`);
  }
  lineas.push('', `Casas por persona: *${H.MAX_CASAS_USUARIO}* (admins de grupo: *${H.MAX_CASAS_ADMIN}*, owners del bot: sin límite). Cada casa admite hasta ${H.MAX_MIEMBROS} personas.`, `Vender una casa devuelve el ${Math.round(H.REEMBOLSO_CASA * 100)}% y lo que tenía puesto pasa a tu bodega.`);
  return ctx.enviar(caja(lineas, { titulo: 'LAS CASAS', estilo: 'kawaii' }));
}

async function cmdComprarCasa(ctx, arg) {
  const { u, prefix } = ctx;
  const casa = D.buscarCasa(String(arg).trim().split(/\s+/)[0]) || D.buscarCasa(arg);
  if (!casa) return ctx.aviso(`Dime qué casa: *${prefix}comprarcasa <número>* (mira la lista con *${prefix}casas*).`);
  const r = H.comprarCasa(u, casa.n, ctx.esOwner, ctx.esAdmin);
  if (r.error) return ctx.aviso(r.error === 'dinero' ? `La *${casa.nombre}* cuesta ${din(casa.precio)} y te faltan *${din(r.falta)}* (mano + banco).` : textoError(r, prefix));
  guardarDB(ctx.db);
  const lineas = [`🎉 Compraste la *${casa.nombre}* por ${din(casa.precio)} (${r.desde}).`, `🛋️ ${casa.muebles} espacios de muebles · 🖼️ ${casa.cuadros} para cuadros`];
  lineas.push(r.primera ? `Ya vives ahí. Mírala con *${prefix}hogar* y decórala con *${prefix}tiendadeco*.` : `Para vivir en ella usa *${prefix}mudarse ${casa.n}*.`);
  return ctx.enviar(caja(lineas, { titulo: 'CASA NUEVA', estilo: 'kawaii' }));
}

async function cmdMudarse(ctx, arg) {
  const { u, prefix } = ctx;
  const q = norm(arg);
  if (/^(compartida|compartido|invitado|amigos)$/.test(q)) {
    const hv = H.datos(u);
    if (!hv.vive) return ctx.aviso(`No vives en ninguna casa compartida. Pídele a un amigo que use *${prefix}compartircasa @tú*.`);
    hv.modo = 'compartida'; guardarDB(ctx.db);
    return cmdVer(reamb(ctx));
  }
  if (/^(mia|mio|propia|propio)$/.test(q)) {
    const hv = H.datos(u);
    if (!hv.casa) return ctx.aviso(`Todavía no tienes casa propia. Mira las ${D.CASAS.length} con *${prefix}casas*.`);
    hv.modo = 'propia'; guardarDB(ctx.db);
    return cmdVer(reamb(ctx));
  }
  const casa = D.buscarCasa(String(arg).trim().split(/\s+/)[0]) || D.buscarCasa(arg);
  if (!casa) return ctx.aviso(`Dime a qué casa: *${prefix}mudarse <número>*.`);
  const r = H.mudarse(u, casa.n);
  if (r.error) return ctx.aviso(textoError(r, prefix));
  guardarDB(ctx.db);
  return cmdVer(reamb(ctx));
}

async function cmdVenderCasa(ctx, arg) {
  const { u, prefix } = ctx;
  const toks = arg.trim().split(/\s+/);
  const casa = D.buscarCasa(toks[0]);
  if (!casa) return ctx.aviso(`Dime qué casa vender: *${prefix}hogar vendercasa <número>*.`);
  const confirmado = /\b(si|sí|confirmo|confirmar)\b/i.test(toks.slice(1).join(' '));
  if (!H.datos(u).casas.includes(casa.n)) return ctx.aviso(textoError({ error: 'noLaTienes', casa }, prefix));
  const reembolso = Math.round(casa.precio * H.REEMBOLSO_CASA);
  if (!confirmado) return ctx.aviso(`Venderías la *${casa.nombre}* por ${din(reembolso)} (${Math.round(H.REEMBOLSO_CASA * 100)}%). Lo que tenga puesto pasa a tu bodega y se borran sus fotos.\nConfirma con *${prefix}hogar vendercasa ${casa.n} si*.`);
  H.liberarInvitados(ctx.db, u, casa.n);
  const r = H.venderCasa(u, casa.n);
  if (r.error) return ctx.aviso(textoError(r, prefix));
  borrarFotos(r.fotos);
  guardarDB(ctx.db);
  return ctx.enviar(caja([`Vendiste la *${casa.nombre}* y recibiste *${din(r.reembolso)}*.`, `📦 ${r.guardados} objetos pasaron a tu bodega.`, r.nueva ? `Ahora vives en la *${r.nueva.nombre}*.` : 'Ya no tienes casa.'], { titulo: 'CASA VENDIDA', estilo: 'kawaii' }));
}

function indiceTienda(prefix) {
  const lineas = ['Compra y coloca con *' + prefix + 'decorar <número o nombre> [espacio]*.', ''];
  for (const [forma, nombre, , lista] of D.TIPOS) {
    const precios = lista.map((x) => x[1]);
    lineas.push(`▸ *${prefix}tiendadeco ${norm(forma)}* — ${nombre} (${lista.length}) · ${din(Math.min(...precios))} a ${din(Math.max(...precios))}`);
  }
  lineas.push(`▸ *${prefix}tiendadeco marcos* — Marcos para cuadros (6) · ${din(D.MARCOS[0].precio)} a ${din(D.MARCOS[5].precio)}`);
  lineas.push('', 'Las cosas grandes y caras piden casas más grandes. Revisa la columna "casa" de cada objeto.');
  return lineas;
}

async function cmdTienda(ctx, arg) {
  const { sock, jid, msg, prefix } = ctx;
  const q = norm(arg);
  if (!q) return ctx.enviar(caja(indiceTienda(prefix), { titulo: 'TIENDA DE DECORACIÓN', estilo: 'kawaii' }));
  let lista = [];
  if (/^marco/.test(q) || /^cuadro/.test(q)) lista = D.MARCOS;
  else {
    const forma = D.TIPOS.find(([f, n]) => norm(f) === q || norm(n) === q || norm(n).startsWith(q) || norm(f).startsWith(q) || norm(n).includes(q));
    if (forma) lista = D.MUEBLES.filter((x) => x.forma === forma[0]);
  }
  if (!lista.length) return ctx.aviso(`No encontré "${arg}". Mira las categorías con *${prefix}tiendadeco*.`);
  const Art = require('../../lib/hogar-art');
  const png = await Art.dibujarTienda(lista, lista[0].tipoNombre);
  const lineas = lista.map((it) => `*#${it.num}* ${it.nombre} — ${din(it.precio)} · casa ${it.casaMin}+`);
  lineas.push('', `Compra con *${prefix}decorar <número> [espacio]*, por ejemplo *${prefix}decorar ${lista[0].num}*.`);
  await sock.sendMessage(jid, { image: png, caption: caja(lineas, { titulo: lista[0].tipoNombre.toUpperCase(), estilo: 'kawaii' }) }, { quoted: msg });
}

async function cmdDecorar(ctx, arg) {
  const { u, prefix } = ctx;
  const partes = arg.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return ctx.aviso(`Uso: *${prefix}decorar <número o nombre> [espacio]*\nEjemplos: *${prefix}decorar 4*, *${prefix}decorar piano de cola M2*, *${prefix}decorar 93 C1*\nMira los números en *${prefix}tiendadeco*.`);
  let espacio = '';
  if (partes.length > 1 && /^[mcMC]?\d{1,2}$/.test(partes[partes.length - 1])) espacio = partes.pop();
  const busca = D.buscarObjeto(partes.join(' '));
  if (!busca) return ctx.aviso(`No encontré ese objeto. Mira la tienda con *${prefix}tiendadeco*.`);
  if (busca.varios) return ctx.aviso('Hay varios parecidos, usa el número:\n' + busca.varios.map((x) => `#${x.num} ${x.nombre} (${din(x.precio)})`).join('\n'));
  const r = H.decorar(u, busca.item, espacio, ctx.host);
  if (r.error) return ctx.aviso(textoError(r, prefix));
  guardarDB(ctx.db);
  const lineas = [`Colocaste *${r.item.nombre}* en *${r.espacio}*${r.habitacion ? ' (' + r.habitacion.icono + ' ' + r.habitacion.nombre + ')' : ''} de la ${r.casa.nombre}.`];
  lineas.push(r.compro ? `💸 Costó ${din(r.item.precio)} (${r.desde}).` : '📦 Salió de tu bodega, sin costo.');
  if (r.reemplazado) lineas.push(`📦 *${r.reemplazado.nombre}* pasó a tu bodega.`);
  if (r.item.tipo === 'marco') lineas.push(`🖼️ Ponle una foto: responde a una imagen con *${prefix}cuadro ${r.espacio}*.`);
  lineas.push(`Mira cómo quedó con *${prefix}hogar*.`);
  return ctx.enviar(caja(lineas, { titulo: 'DECORADO', estilo: 'kawaii' }));
}

async function cmdQuitar(ctx, arg) {
  const { u, prefix } = ctx;
  if (ctx.huesped) return ctx.aviso('Solo el dueño de la casa puede quitar o vender cosas. Tú puedes agregar decoración en espacios libres y poner tus propias fotos.');
  if (!arg.trim()) return ctx.aviso(`Uso: *${prefix}quitardeco <espacio>*  (M1, M2... o C1, C2...). Lo que quites pasa a tu bodega.`);
  const r = H.quitar(u, arg);
  if (r.error) return ctx.aviso(textoError(r, prefix));
  borrarFotos(r.fotos);
  guardarDB(ctx.db);
  return ctx.enviar(caja([`Quitaste *${r.item.nombre}* de *${r.nombre}* y lo guardaste en tu bodega.${r.fotos.length ? '\n📷 La foto de ese cuadro se borró.' : ''}`], { titulo: 'QUITADO', estilo: 'kawaii' }));
}

async function cmdVender(ctx, arg) {
  const { u, prefix } = ctx;
  if (ctx.huesped) return ctx.aviso('Solo el dueño de la casa puede quitar o vender cosas.');
  const t = arg.trim();
  if (!t) return ctx.aviso(`Uso: *${prefix}hogar vender <espacio>* (ej. M3, C1) o *${prefix}hogar vender <objeto de la bodega> [cantidad]*. Se paga el ${Math.round(H.REEMBOLSO_OBJETO * 100)}% de su precio.`);
  let r;
  if (/^[mc]\d{1,2}$/i.test(t)) r = H.venderEspacio(u, t);
  else {
    const partes = t.split(/\s+/);
    let cantidad = 1;
    if (partes.length > 1 && /^\d+$/.test(partes[partes.length - 1]) && D.buscarObjeto(partes.slice(0, -1).join(' '))) cantidad = Number(partes.pop());
    const b = D.buscarObjeto(partes.join(' '));
    if (!b) return ctx.aviso('No encontré ese objeto.');
    if (b.varios) return ctx.aviso('Hay varios parecidos, usa el número:\n' + b.varios.map((x) => `#${x.num} ${x.nombre}`).join('\n'));
    r = H.venderBodega(u, b.item, cantidad);
  }
  if (r.error) return ctx.aviso(textoError(r, prefix));
  borrarFotos(r.fotos);
  guardarDB(ctx.db);
  return ctx.enviar(caja([`Vendiste ${r.cantidad && r.cantidad > 1 ? r.cantidad + ' × ' : ''}*${r.item.nombre}* y recibiste *${din(r.reembolso)}*.`], { titulo: 'VENDIDO', estilo: 'kawaii' }));
}

async function cmdBodega(ctx) {
  const { u, prefix } = ctx;
  const h = H.datos(u);
  const ids = Object.keys(h.bodega).filter((id) => D.POR_ID[id]);
  if (!ids.length) return ctx.enviar(caja(['Tu bodega está vacía.', `Lo que quites con *${prefix}quitardeco* o al vender una casa llega aquí, y lo puedes volver a poner gratis con *${prefix}decorar*.`], { titulo: 'BODEGA', estilo: 'kawaii' }));
  const lineas = ids.map((id) => D.POR_ID[id]).sort((a, b) => a.num - b.num).map((it) => `*#${it.num}* ${it.nombre} × ${h.bodega[it.id]} — ${din(it.precio)} c/u`);
  lineas.push('', `Colócalos gratis con *${prefix}decorar <número>*.`);
  return ctx.enviar(caja(lineas, { titulo: 'BODEGA', estilo: 'kawaii' }));
}

// foto de un mensaje con imagen o de la imagen a la que respondes
function encontrarImagen(msg) {
  const citado = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  if (msg.message?.imageMessage) return { message: msg.message };
  if (citado?.imageMessage) return { message: citado };
  if (msg.message?.documentWithCaptionMessage?.message?.imageMessage) return { message: msg.message.documentWithCaptionMessage.message };
  return null;
}

async function guardarFotoComprimida(buffer) {
  const { canvasLib } = require('../../lib/hogar-art');
  const L = canvasLib();
  const img = await L.loadImage(buffer);
  const k = Math.min(1, 900 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k)); const h = Math.max(1, Math.round(img.height * k));
  const cv = L.createCanvas(w, h); cv.getContext('2d').drawImage(img, 0, 0, w, h);
  fs.mkdirSync(CARPETA_FOTOS, { recursive: true });
  const archivo = `${Date.now().toString(36)}_${require('crypto').randomBytes(4).toString('hex')}.jpg`;
  fs.writeFileSync(path.join(CARPETA_FOTOS, archivo), cv.toBuffer('image/jpeg', 85));
  return archivo;
}

async function cmdCuadro(ctx, arg) {
  const { u, msg, prefix } = ctx;
  const t = arg.trim();
  const quitar = /^(quitar|borrar|sacar)\b/i.test(t);
  const espacioTxt = t.replace(/^(quitar|borrar|sacar)\s*/i, '').trim();
  if (!H.casaActual(u, ctx.host)) return ctx.aviso(textoError({ error: 'sinCasa' }, prefix));
  const e = /^\d{1,2}$/.test(espacioTxt) ? 'c' + espacioTxt : espacioTxt;
  if (!e) return ctx.aviso(`Uso: responde a una *imagen* con *${prefix}cuadro C1* (o manda la imagen con ese texto de pie).\nPara quitar la foto: *${prefix}cuadro quitar C1*.\nPrimero necesitas un marco: *${prefix}tiendadeco marcos*.`);
  if (quitar) {
    const r = H.quitarFoto(u, e, ctx.host, ctx.llave);
    if (r.error) return ctx.aviso(textoError(r, prefix));
    borrarFotos([r.vieja]); guardarDB(ctx.db);
    return ctx.enviar(caja([`Quité la foto de *${r.nombre}*. El marco se quedó con una pintura de adorno.`], { titulo: 'CUADRO', estilo: 'kawaii' }));
  }
  const dest = H.leerEspacioCasa(u, e, ctx.host);
  if (dest.error) return ctx.aviso(textoError(dest, prefix));
  if (!dest.esMarco) return ctx.aviso(textoError({ error: 'noEsCuadro', nombre: dest.nombre }, prefix));
  if (!dest.lista[dest.idx]) return ctx.aviso(textoError({ error: 'sinMarco', nombre: dest.nombre }, prefix));
  const fuente = encontrarImagen(msg);
  if (!fuente) return ctx.aviso(`Responde a una *imagen* (o mándala con ese texto de pie): *${prefix}cuadro ${dest.nombre}*.`);
  let archivo;
  try {
    const buffer = await downloadMediaMessage(fuente, 'buffer', {});
    if (!buffer || buffer.length > MAX_FOTO_BYTES) return ctx.aviso('Esa imagen pesa demasiado. Usa una de menos de 15 MB.');
    archivo = await guardarFotoComprimida(buffer);
  } catch (err) {
    console.error('[hogar] foto:', err && err.message ? err.message : err);
    return ctx.aviso('No pude leer esa imagen. Prueba con otra foto (jpg o png).');
  }
  const r = H.ponerFoto(u, e, archivo, ctx.host, ctx.llave);
  if (r.error) { borrarFotos([archivo]); return ctx.aviso(textoError(r, prefix)); }
  borrarFotos([r.vieja]);
  guardarDB(ctx.db);
  return cmdVer({ ...ctx, nombre: ctx.nombre });
}

async function cmdVisitar(ctx) {
  const { sock, jid, msg, db, prefix } = ctx;
  const objetivo = objetivoDe(msg, ctx.texto);
  if (!objetivo) return ctx.aviso(`Menciona a alguien o responde a su mensaje: *${prefix}visitar @amigo*.`);
  const llave = await llavePersona(sock, jid, db, objetivo);
  const v = getUsuario(db, llave);
  const av = H.ambiente(db, v, llave);
  if (!H.casaActual(v, av.host)) return ctx.aviso('Esa persona todavía no tiene casa 🏚️');
  const nombre = nombreDe(v, llave);
  const r = H.resumen(v, av.host);
  const png = await imagenHogar(v, { titulo: `Hogar de ${nombre}`, subtitulo: r.casa.nombre, mostrarVacios: false }, av.host);
  const lineas = [...lineaResumen(v, av.host)];
  await sock.sendMessage(jid, { image: png, caption: caja(['Visitaste el hogar de @' + String(objetivo).split('@')[0], '', ...lineas], { titulo: 'VISITA', estilo: 'kawaii' }), mentions: [objetivo] }, { quoted: msg });
}

async function cmdTop(ctx) {
  const lista = H.ranking(ctx.db).slice(0, 10);
  if (!lista.length) return ctx.aviso('Todavía nadie tiene casa. ¡Sé el primero!');
  const medallas = ['🥇', '🥈', '🥉'];
  const lineas = lista.map((x, i) => `${medallas[i] || `*${i + 1}.*`} ${nombreDe(null, x.llave, x.nombre)} — ${din(x.total)}\n   🏡 ${x.casa ? x.casa.nombre : '—'} · ${x.piezas} piezas`);
  lineas.push('', 'El valor suma tus casas, lo puesto y tu bodega.');
  return ctx.enviar(caja(lineas, { titulo: 'TOP HOGARES', estilo: 'kawaii' }));
}

async function cmdCompartir(ctx, arg) {
  const { sock, jid, msg, db, u, prefix, llave } = ctx;
  if (ctx.huesped) return ctx.aviso('Solo el dueño de la casa puede invitar a más gente.');
  const objetivo = objetivoDe(msg, ctx.texto);
  if (!objetivo) return ctx.aviso(`Menciona a alguien o responde a su mensaje: *${prefix}compartircasa @amigo* (en tu casa actual) o *${prefix}compartircasa @amigo 3* (en la casa #3).`);
  const num = (String(arg).replace(/@\d+/g, ' ').match(/(?:^|\s)(\d{1,2})(?=\s|$)/) || [])[1];
  const invitadoLlave = await llavePersona(sock, jid, db, objetivo);
  const invitado = getUsuario(db, invitadoLlave);
  const r = H.compartir(u, llave, invitadoLlave, invitado, num ? Number(num) : 0, ctx.esOwner);
  if (r.error) {
    const t = {
      sinCasa: `No tienes esa casa. Compra una con *${prefix}comprarcasa 1*.`,
      tuMismo: 'Ya vives en tu propia casa 😅',
      yaEsta: 'Esa persona ya vive en tu casa.',
      casaLlena: `Tu casa ya está llena: pueden vivir ${H.MAX_MIEMBROS} personas en total (tú incluido).`,
      yaVive: `Esa persona ya vive en otra casa compartida. Primero debe salir con *${prefix}salirdecasa*.`
    }[r.error];
    return ctx.aviso(t || 'No se pudo compartir.');
  }
  guardarDB(db);
  return sock.sendMessage(jid, {
    text: caja([
      `@${String(objetivo).split('@')[0]} ahora vive contigo en la *${r.casa.nombre}* 🏡`,
      `👥 Ya son ${r.miembros}${ctx.esOwner ? '' : ' de ' + H.MAX_MIEMBROS}.`, '',
      `Puede decorar los espacios libres con *${prefix}decorar* y poner sus fotos con *${prefix}cuadro*. Solo tú puedes quitar o vender cosas.`,
      r.sinCasaPropia ? `Para verla: *${prefix}hogar*.` : `Para verla: *${prefix}mudarse compartida* (y *${prefix}mudarse mia* para volver a la suya).`
    ], { titulo: 'CASA COMPARTIDA', estilo: 'kawaii' }),
    mentions: [objetivo]
  }, { quoted: msg });
}

async function cmdExpulsar(ctx) {
  const { sock, jid, msg, db, u, prefix } = ctx;
  const objetivo = objetivoDe(msg, ctx.texto);
  if (!objetivo) return ctx.aviso(`Menciona a quien quieres sacar de tu casa: *${prefix}expulsarcasa @amigo*.`);
  const k = await llavePersona(sock, jid, db, objetivo);
  const r = H.expulsar(db, u, k);
  if (r.error) return ctx.aviso('Esa persona no vive en tus casas.');
  guardarDB(db);
  return sock.sendMessage(jid, { text: caja([`@${String(objetivo).split('@')[0]} ya no vive en tu casa.`, 'Lo que puso en la casa se queda ahí.'], { titulo: 'CASA COMPARTIDA', estilo: 'kawaii' }), mentions: [objetivo] }, { quoted: msg });
}

async function cmdSalir(ctx) {
  const { db, u, llave } = ctx;
  const r = H.salir(db, u, llave);
  if (r.error) return ctx.aviso('No vives en ninguna casa compartida.');
  guardarDB(db);
  return ctx.enviar(caja([`Saliste de la casa compartida (*${r.casa.nombre}*). Lo que pusiste ahí se queda en la casa.`], { titulo: 'CASA COMPARTIDA', estilo: 'kawaii' }));
}

async function cmdMejorar(ctx, arg) { // PARCHE-MEJORAR
  const { u, prefix } = ctx;
  if (ctx.huesped) return ctx.aviso('Solo el dueño de la casa puede mejorar lo que hay en ella.');
  const partes = String(arg || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) {
    const o = H.opcionesMejora(u);
    if (o.error) return ctx.aviso(textoError(o, prefix));
    if (!o.lista.length) return ctx.aviso(`Todavía no tienes nada puesto para mejorar. Decora con *${prefix}decorar* y luego usa *${prefix}mejorar M1*.`);
    const lineas = [`Sube de nivel lo que ya tienes, en el mismo lugar. Lo viejo cuenta como parte de pago (${Math.round(H.REEMBOLSO_OBJETO * 100)}%).`, ''];
    for (const x of o.lista.slice(0, 20)) {
      lineas.push(x.bloqueo === 'yaMaximo' ? `*${x.espacio}* ${x.item.nombre} ✨ (ya es el máximo)`
        : x.bloqueo ? `*${x.espacio}* ${x.item.nombre} → ${x.siguiente.nombre} 🔒 pide la casa #${x.casaMin.n}`
        : `*${x.espacio}* ${x.item.nombre} → ${x.siguiente.nombre} · ${din(x.costo)}`);
    }
    lineas.push('', `Usa *${prefix}mejorar M1* (un nivel) o *${prefix}mejorar M1 max* (hasta el más caro que permita tu casa).`);
    return ctx.enviar(caja(lineas, { titulo: 'MEJORAR', estilo: 'kawaii' }));
  }
  const espacio = partes[0];
  const hasta = /^(max|maximo|máximo|todo)$/i.test(partes[1] || '') ? 'max' : null;
  const r = H.mejorar(u, espacio, hasta);
  if (r.error) {
    const t = {
      yaMaximo: `*${(r.item || {}).nombre}* ya es la versión más cara de su tipo ✨`,
      casaChicaMejora: r.siguiente ? `Para tener *${r.siguiente.nombre}* necesitas al menos la casa *#${r.casaMin.n} ${r.casaMin.nombre}*.` : ''
    }[r.error];
    if (r.error === 'dinero') return ctx.aviso(`Mejorar *${r.item.nombre}* a *${r.meta.nombre}* cuesta ${din(r.costo)} y te faltan *${din(r.falta)}* (mano + banco).`);
    return ctx.aviso(t || textoError(r, prefix));
  }
  guardarDB(ctx.db);
  const lineas = [`⬆️ *${r.nombre}*${r.habitacion ? ' (' + r.habitacion.icono + ' ' + r.habitacion.nombre + ')' : ''}: *${r.antes.nombre}* → *${r.despues.nombre}*`,
    `💸 Pagaste ${din(r.costo)} (${r.desde}); lo viejo te dio ${din(r.credito)} de descuento.`];
  if (r.foto) lineas.push('📷 Tu foto se quedó en el marco.');
  lineas.push(`Mira cómo quedó con *${prefix}hogar*.`);
  return ctx.enviar(caja(lineas, { titulo: 'MEJORADO', estilo: 'kawaii' }));
}

// PARCHE-ZOOM: acercamiento a una habitacion (cuadros y muebles en grande)
async function cmdHabitacion(ctx, arg) {
  const { sock, jid, msg, u, prefix, nombre } = ctx;
  const casa = H.casaActual(u, ctx.host);
  if (!casa) return ctx.aviso(textoError({ error: 'sinCasa' }, prefix));
  const habs = HB.habitaciones(casa.n);
  const q = D.sinAcentos(arg);
  const lista = () => habs.map((h, i) => `*${i + 1}.* ${h.icono} ${h.nombre}`).join('\n');
  if (!q) return ctx.aviso(`Dime qué habitación quieres ver en grande: *${prefix}habitacion sala* o *${prefix}habitacion 2*.\n\n${lista()}`);
  const hab = /^\d{1,2}$/.test(q) ? habs[Number(q) - 1] : (habs.find((h) => D.sinAcentos(h.nombre) === q) || habs.find((h) => D.sinAcentos(h.nombre).includes(q) || h.tipo === q));
  if (!hab) return ctx.aviso(`No encontré esa habitación en tu casa. Estas son:\n\n${lista()}`);
  const d = H.disposicion(H.datos(ctx.host || u), casa.n);
  const dueno = ctx.host ? nombreDe(ctx.host, ctx.amb.dueno) : nombre;
  const Art = require('../../lib/hogar-art');
  const png = await Art.dibujarHogar({
    casa, soloHab: hab, personajes: require('../../lib/personajes').paraCasa(ctx.host || u, casa.n), titulo: `${hab.nombre} · ${ctx.host ? 'Casa de ' + dueno : 'Hogar de ' + nombre}`, subtitulo: casa.nombre, mostrarVacios: true,
    muebles: d.m.map((id) => (id ? D.POR_ID[id] : null)),
    cuadros: d.c.map((e) => (e ? { marco: D.POR_ID[e.marco], foto: leerFoto(e.foto) } : null))
  });
  const lineas = [];
  for (const i of hab.m) lineas.push(`*M${i + 1}* ${d.m[i] ? D.POR_ID[d.m[i]].nombre : '— libre —'}`);
  for (const i of hab.c) lineas.push(`*C${i + 1}* ${d.c[i] ? D.POR_ID[d.c[i].marco].nombre + (d.c[i].foto ? ' 📷' : '') : '— libre —'}`);
  lineas.push('', `🔍 Otras: ${habs.map((h) => h.nombre.toLowerCase()).join(', ')} (*${prefix}habitacion <nombre>*)`);
  await sock.sendMessage(jid, { image: png, caption: caja(lineas, { titulo: hab.nombre.toUpperCase(), estilo: 'kawaii' }) }, { quoted: msg });
}

function cmdAyuda(ctx) {
  const p = ctx.prefix;
  return ctx.enviar(caja([
    `*${p}hogar* — mira tu casa`,
    `*${p}casas* — las ${D.CASAS.length} casas · *${p}comprarcasa <n>* · *${p}mudarse <n>*`,
    `*${p}tiendadeco [tipo]* — muebles, autos, pandas, marcos`,
    `*${p}decorar <objeto> [M1/C1]* — compra y coloca`,
    `*${p}cuadro C1* — responde a una imagen para ponerla en el cuadro`,
    `*${p}quitardeco <M1/C1>* — lo guarda en la *${p}bodega*`,
    `*${p}hogar vender <M1/C1/objeto>* — recibes el ${Math.round(H.REEMBOLSO_OBJETO * 100)}%`,
    `*${p}hogar vendercasa <n>* — recibes el ${Math.round(H.REEMBOLSO_CASA * 100)}%`,
    `*${p}visitar @amigo* · *${p}tophogar*`,
    `*${p}compartircasa @amigo* — vive contigo (hasta ${H.MAX_MIEMBROS} personas) · *${p}expulsarcasa @amigo* · *${p}salirdecasa*`,
    `*${p}mudarse compartida* / *${p}mudarse mia* — cambia entre tu casa y la compartida`,
    `🛋️ Cada mueble va en su habitación (la cama en la recámara, el refri en la cocina…). Mira cuál es cuál con *${p}hogar*.`,
    `🔍 *${p}habitacion <nombre>* — acércate a una habitación (cuadros y muebles en grande)`,
    `⬆️ *${p}mejorar* — lista lo que puedes subir de nivel · *${p}mejorar M1* · *${p}mejorar M1 max*`,
    '',
    'Se paga primero con el dinero en mano y luego con el banco.'
  ], { titulo: 'AYUDA DEL HOGAR', estilo: 'kawaii' }));
}

const SUBS = {
  ver: cmdVer, mi: cmdVer, mio: cmdVer,
  casas: cmdCasas, lista: cmdCasas,
  comprar: cmdComprarCasa, comprarcasa: cmdComprarCasa,
  mudarse: cmdMudarse, ir: cmdMudarse,
  vendercasa: cmdVenderCasa,
  tienda: cmdTienda, tiendadeco: cmdTienda, catalogo: cmdTienda, muebles: cmdTienda,
  decorar: cmdDecorar, poner: cmdDecorar, deco: cmdDecorar,
  quitar: cmdQuitar, quitardeco: cmdQuitar,
  vender: cmdVender,
  bodega: cmdBodega,
  cuadro: cmdCuadro, foto: cmdCuadro,
  visitar: cmdVisitar, visita: cmdVisitar,
  top: cmdTop, tophogar: cmdTop,
  compartir: cmdCompartir, compartircasa: cmdCompartir, invitar: cmdCompartir,
  expulsar: cmdExpulsar, expulsarcasa: cmdExpulsar,
  salir: cmdSalir, salirdecasa: cmdSalir,
  mejorar: cmdMejorar, upgrade: cmdMejorar, mejora: cmdMejorar,
  habitacion: cmdHabitacion, cuarto: cmdHabitacion, zoom: cmdHabitacion, vercuarto: cmdHabitacion, habitaciones: cmdHabitacion,
  ayuda: cmdAyuda, help: cmdAyuda
};

module.exports = {
  name: 'hogar',
  aliases: ['hogares', 'home', 'micasa'],
  category: 'economia',
  description: 'Tu hogar: casas, muebles, decoración y cuadros con tus fotos (.hogar, .casas, .decorar, .cuadro)',
  execute: async (sock, jid, msg, ctx) => {
    const prefix = ctx.prefix || '.';
    const partes = String(ctx.texto || '').trim().split(/\s+/);
    const sub = norm(partes[1] || '');
    const resto = partes.slice(2).join(' ');
    const db = leerDB();
    const llave = await llaveRemitente(sock, jid, db, msg);
    const u = getUsuario(db, llave);
    const nombre = nombreDe(u, llave, msg.pushName);
    let esOwner = false;
    try { esOwner = !!(await esOwnerBot(sock, leerConfig(), msg)); } catch (_) { esOwner = false; }
    let esAdmin = false;
    if (String(jid).endsWith('@g.us') && /^(comprar|comprarcasa|casas|lista)$/.test(sub)) {
      try { const a = await esAdminDelGrupo(sock, jid, msg.key.participant || msg.key.remoteJid, msg); esAdmin = !!a.esAdminReal; } catch (_) { esAdmin = false; }
    }
    const amb = H.ambiente(db, u, llave);
    const aviso = (t) => sock.sendMessage(jid, { text: advertencia(t, { titulo: 'HOGAR', estilo: 'kawaii' }) }, { quoted: msg });
    const enviar = (t) => sock.sendMessage(jid, { text: t }, { quoted: msg });
    const c = { sock, jid, msg, db, u, llave, nombre, prefix, texto: ctx.texto, aviso, enviar, esOwner, esAdmin, amb, host: amb.host, huesped: amb.huesped };
    try {
      const fn = SUBS[sub];
      if (!sub) return await cmdVer(c);
      if (!fn) return await cmdAyuda(c);
      return await fn(c, resto);
    } catch (err) {
      console.error('[hogar]', err);
      return aviso('Algo salió mal con tu hogar. Intenta otra vez en un momento.');
    }
  }
};

// PARCHE-COMPARTIR

// PARCHE-ADMIN-CASAS

// PARCHE-MUNECA

// PARCHE-MEJORAR

// PARCHE-ZOOM

// PERSONAJES-PARCHE

// PERSONAJES-PARCHE-2
