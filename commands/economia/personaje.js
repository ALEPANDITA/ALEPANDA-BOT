// .personaje -> crea personajes (hombre/mujer) que viven en tus casas y salen en tu perfil; viste con la ropa de la tienda.
// Subcomandos: crear, ver, editar, nombre, borrar, casa, tienda, comprar, vestir, desvestir, guardarropa, opciones, ayuda
const { leerDB, guardarDB, getUsuario } = require('../../lib/db');
const { llaveRemitente } = require('../../lib/economiaid');
const { caja, advertencia } = require('../../lib/estilo');
const { esOwnerBot } = require('../../lib/permisos');
const { leerConfig } = require('../../lib/config');
const D = require('../../lib/hogar-datos');
const PJ = require('../../lib/personajes');
const RP = require('../../lib/personajes-ropa');
const A = require('../../lib/personajes-arte');
const V = require('../../lib/personajes-vista');

const din = D.dinero; const norm = PJ.norm;
const HABS = ['sala', 'recamara', 'cocina', 'estudio', 'juegos', 'bano', 'terraza', 'garage', 'usos'];
const sexoDe = (t) => { t = norm(t); return /^(h|hombre|chico|varon|masculino|male)$/.test(t) ? 'h' : /^(m|mujer|chica|femenino|female)$/.test(t) ? 'm' : null; };
const tipoDe = (t) => { t = norm(t); return !t ? null : t[0] === 'z' ? 'zapatos' : t[0] === 'c' ? 'camisa' : t[0] === 'p' ? 'pantalon' : t[0] === 'g' ? 'gorra' : null; };
const sexoTxt = (s) => (s === 'h' ? 'Hombre' : 'Mujer');

function textoError(e, p) {
  switch (e.error) {
    case 'nombre': return `Ponle un nombre: *${p}personaje crear <hombre|mujer> <nombre>*.`;
    case 'sexo': return `Dime si es *hombre* o *mujer*: *${p}personaje crear mujer Luna*.`;
    case 'maximo': return `Solo puedes tener ${PJ.MAX} personajes. Borra uno con *${p}personaje borrar <n>*.`;
    case 'repetido': return 'Ya tienes un personaje con ese nombre.';
    case 'dinero': return `Te faltan *${din(e.falta)}* (mano + banco).`;
    case 'yaTienes': return 'Esa prenda ya es tuya.';
    default: return 'No se pudo hacer eso.';
  }
}

async function enviarImg(c, png, texto, titulo) { return c.sock.sendMessage(c.jid, { image: png, caption: caja(texto, { titulo, estilo: 'kawaii' }) }, { quoted: c.msg }); }
const listaPrendas = (p) => RP.TIPOS.map((t) => `• ${RP.TIPO_NOMBRE[t].replace(/s$/, '')}: ${p.ropa[t] && RP.POR_ID[p.ropa[t]] ? RP.POR_ID[p.ropa[t]].nombre : '_básica_'}`);

async function cmdLista(c) {
  const { u, prefix } = c; const lista = PJ.datos(u).lista;
  if (!lista.length) return c.enviar(caja([
    'Aún no tienes personajes. ¡Crea el primero gratis!',
    `*${prefix}personaje crear mujer Luna*  ·  *${prefix}personaje crear hombre Leo*`,
    `Después viste con ropa de *${prefix}tiendaropa* y míralos en tu *${prefix}hogar* y tu *${prefix}perfil*.`,
    `Siguiente personaje: ${din(PJ.COSTOS[1])} (máx. ${PJ.MAX}).`
  ], { titulo: 'PERSONAJES', estilo: 'kawaii' }));
  const png = await V.galeria(u, `PERSONAJES DE ${c.nombre.toUpperCase().slice(0, 14)}`);
  const l = lista.map((p, i) => `*${i + 1}.* ${p.nombre} (${sexoTxt(p.sexo)}) · vive en: ${p.fuera ? 'fuera de casa' : p.hab || 'automático'}`);
  l.push('', `*${prefix}personaje ver <n>* · *${prefix}vestir <n> <ropa>* · *${prefix}personaje casa <n> <cuarto>*`, `Nuevo personaje: *${din(PJ.costoNuevo(u))}* (${lista.length}/${PJ.MAX})`);
  return enviarImg(c, png, l, 'MIS PERSONAJES');
}

async function cmdCrear(c, arg) {
  const { u, prefix } = c; const t = arg.trim().split(/\s+/);
  const sexo = sexoDe(t[0]); const nombre = t.slice(1).join(' ');
  if (!sexo) return c.aviso(textoError({ error: 'sexo' }, prefix));
  const costo = PJ.costoNuevo(u);
  const r = PJ.crear(u, { nombre, sexo, esOwner: c.esOwner });
  if (r.error) return c.aviso(textoError(r, prefix));
  guardarDB(c.db);
  const png = await V.ficha(PJ.resolver(r.pj), r.pj.nombre);
  return enviarImg(c, png, [`🎉 Creaste a *${r.pj.nombre}* (${sexoTxt(sexo)})${r.costo ? ` por ${din(r.costo)}` : ' gratis'}.`, `Personaliza: *${prefix}personaje editar ${PJ.datos(u).lista.length} piel|pelo|ojos|peinado <n>* (mira *${prefix}personaje opciones*).`, `Vístelo con *${prefix}tiendaropa*.`], 'NUEVO PERSONAJE');
}

async function cmdVer(c, arg) {
  const { u, prefix } = c; const p = PJ.buscar(u, arg);
  if (!p) return arg ? c.aviso('No encontré ese personaje. Mira la lista con *' + prefix + 'personaje*.') : cmdLista(c);
  const png = await V.ficha(PJ.resolver(p), p.nombre);
  return enviarImg(c, png, [`*${p.nombre}* · ${sexoTxt(p.sexo)} · vive en: ${p.fuera ? 'fuera de casa' : p.hab || 'automático'}`, ...listaPrendas(p)], 'PERSONAJE');
}

async function cmdOpciones(c) {
  const l = ['*piel* 1-' + A.PIELES.length, '*ojos* 1-' + A.OJOS.length, '*pelo* (color): ' + A.PELOS.map(([n], i) => `${i + 1}=${n}`).join(', '), '*peinado*: ' + A.PEINADOS.map((k, i) => `${i + 1}=${A.PEINADO_NOMBRE[k]}`).join(', '), '', `Ej: *${c.prefix}personaje editar 1 peinado 7*`];
  return c.enviar(caja(l, { titulo: 'APARIENCIA', estilo: 'kawaii' }));
}

async function cmdEditar(c, arg) {
  const t = arg.trim().split(/\s+/); const p = PJ.buscar(c.u, t[0]);
  if (!p || !t[1]) return c.aviso(`Uso: *${c.prefix}personaje editar <n> <piel|pelo|ojos|peinado> <valor>*. Mira *${c.prefix}personaje opciones*.`);
  const r = PJ.editar(p, norm(t[1]), t.slice(2).join(' '));
  if (r.error) return c.aviso(r.error === 'rango' ? `Elige un valor de 1 a ${r.max}. Mira *${c.prefix}personaje opciones*.` : 'Campos: piel, pelo, ojos, peinado.');
  guardarDB(c.db);
  return enviarImg(c, await V.ficha(PJ.resolver(p), p.nombre), [`✅ Listo, así se ve *${p.nombre}* ahora.`], 'PERSONAJE');
}

async function cmdNombre(c, arg) {
  const t = arg.trim().split(/\s+/); const p = PJ.buscar(c.u, t[0]); const nuevo = PJ.limpiarNombre(t.slice(1).join(' '));
  if (!p || !nuevo) return c.aviso(`Uso: *${c.prefix}personaje nombre <n> <nuevo nombre>*.`);
  if (PJ.datos(c.u).lista.some((x) => x !== p && norm(x.nombre) === norm(nuevo))) return c.aviso(textoError({ error: 'repetido' }, c.prefix));
  p.nombre = nuevo; guardarDB(c.db);
  return c.enviar(caja([`Ahora se llama *${nuevo}*.`], { titulo: 'PERSONAJE', estilo: 'kawaii' }));
}

async function cmdBorrar(c, arg) {
  const t = arg.trim().split(/\s+/); const p = PJ.buscar(c.u, t[0]);
  if (!p) return c.aviso(`Dime cuál borrar: *${c.prefix}personaje borrar <n>*.`);
  if (!/\b(si|sí|confirmo)\b/i.test(t.slice(1).join(' '))) return c.aviso(`Borrarías a *${p.nombre}* (su ropa se queda en tu guardarropa). No se devuelve dinero.\nConfirma con *${c.prefix}personaje borrar ${t[0]} si*.`);
  PJ.borrar(c.u, p); guardarDB(c.db);
  return c.enviar(caja([`Borraste a *${p.nombre}*. Tu ropa sigue en el guardarropa.`], { titulo: 'PERSONAJE', estilo: 'kawaii' }));
}

async function cmdCasa(c, arg) {
  const t = arg.trim().split(/\s+/); const p = PJ.buscar(c.u, t[0]); const q = norm(t[1] || '');
  if (!p || !q) return c.aviso(`Uso: *${c.prefix}personaje casa <n> <cuarto|auto|fuera>*. Cuartos: ${HABS.join(', ')}.\nSi vives en una casa compartida, tus personajes también salen ahí (hasta ${PJ.CAP_CASA} personajes por casa, repartidos entre todos los que viven). Con *fuera* un personaje no sale en la casa.`);
  if (q === 'fuera' || q === 'afuera') { p.fuera = true; guardarDB(c.db); return c.enviar(caja([`🚪 *${p.nombre}* ya no sale en la casa (sigue en tu perfil).`, `Para que vuelva: *${c.prefix}personaje casa ${t[0]} auto*.`], { titulo: 'PERSONAJE', estilo: 'kawaii' })); }
  if (q === 'auto' || q === 'automatico') { p.hab = null; delete p.fuera; }
  else { const h = HABS.find((x) => x === q || x.startsWith(q)); if (!h) return c.aviso(`Cuartos: ${HABS.join(', ')}, *auto* o *fuera*.`); p.hab = h; delete p.fuera; }
  guardarDB(c.db);
  return c.enviar(caja([`🏡 *${p.nombre}* estará en: *${p.hab || 'automático'}* (si la casa no tiene ese cuarto, se acomoda en otro).`, `Se ve en tu casa y en la casa compartida donde vivas. Míralo con *${c.prefix}hogar*.`], { titulo: 'PERSONAJE', estilo: 'kawaii' }));
}

function sexoPorDefecto(u) { const l = PJ.datos(u).lista; return l.length ? l[0].sexo : 'h'; }

async function cmdTienda(c, arg) {
  const { u, prefix } = c; const t = arg.trim().split(/\s+/).filter(Boolean);
  let sexo = null; let tipo = null; let pagina = 1;
  for (const x of t) { sexo = sexo || sexoDe(x); tipo = tipo || tipoDe(x); if (/^\d{1,2}$/.test(x)) pagina = Number(x); }
  sexo = sexo || sexoPorDefecto(u);
  if (!tipo) {
    const l = [`Tienda de ropa para *${sexoTxt(sexo)}* (${RP.lista(sexo).length} prendas):`, ''];
    for (const tp of RP.TIPOS) { const li = RP.lista(sexo, tp); const pr = li.map((x) => x.precio); l.push(`▸ *${prefix}tiendaropa ${sexo === 'h' ? 'hombre' : 'mujer'} ${tp}* — ${RP.TIPO_NOMBRE[tp]} (${li.length}, ${Math.ceil(li.length / RP.PAGINA)} páginas) · ${din(Math.min(...pr))} a ${din(Math.max(...pr))}`); }
    l.push('', '🆕 Colección *calle*: cuernos dorados, hip hop, tácticas, deportivas y más (salen primero en cada tipo).', `Páginas: *${prefix}tiendaropa ${sexo === 'h' ? 'hombre' : 'mujer'} camisa 2*.`, `Cambia de sexo: *${prefix}tiendaropa ${sexo === 'h' ? 'mujer' : 'hombre'}*`, `Viste y compra con *${prefix}vestir <personaje> <${sexo}número>* (ej. *${prefix}vestir 1 ${sexo}12*).`);
    return c.enviar(caja(l, { titulo: 'TIENDA DE ROPA', estilo: 'kawaii' }));
  }
  const paginas = Math.ceil(RP.lista(sexo, tipo).length / RP.PAGINA); pagina = Math.min(Math.max(1, pagina), paginas);
  const png = await V.tienda(sexo, tipo, PJ.datos(u).ropa, pagina);
  return enviarImg(c, png, [`${RP.TIPO_NOMBRE[tipo]} · ${sexoTxt(sexo)} · página ${pagina} de ${paginas}. Cada pieza muestra su código (${sexo}12) y precio.`, paginas > 1 ? `Otra página: *${prefix}tiendaropa ${sexo === 'h' ? 'hombre' : 'mujer'} ${tipo} ${pagina % paginas + 1}*` : '', `Compra: *${prefix}comprarropa ${sexo}12* · Viste: *${prefix}vestir 1 ${sexo}12*`], 'TIENDA DE ROPA');
}

async function cmdComprar(c, arg) {
  const { u, prefix } = c; const it = PJ.buscarRopa(arg, sexoPorDefecto(u));
  if (!it) return c.aviso(`Dime qué prenda: *${prefix}comprarropa h12* o *m30* (mira *${prefix}tiendaropa*).`);
  const r = PJ.comprarRopa(u, it);
  if (r.error) return c.aviso(textoError(r, prefix));
  guardarDB(c.db);
  return c.enviar(caja([`🛍️ Compraste *${it.nombre}* (${sexoTxt(it.sexo)}) por ${din(it.precio)}.`, `Póntela con *${prefix}vestir <personaje> ${it.sexo}${it.num}*.`], { titulo: 'ROPA', estilo: 'kawaii' }));
}

async function cmdVestir(c, arg) {
  const { u, prefix } = c; const t = arg.trim().split(/\s+/); const p = PJ.buscar(u, t[0]);
  if (!p || !t[1]) return c.aviso(`Uso: *${prefix}vestir <personaje> <ropa>* (ej. *${prefix}vestir 1 ${sexoPorDefecto(u)}12*). Si no la tienes, se compra.`);
  const it = PJ.buscarRopa(t.slice(1).join(''), p.sexo);
  if (!it) return c.aviso(`No encontré esa prenda. Mira *${prefix}tiendaropa*.`);
  const r = PJ.vestir(u, p, it);
  if (r.error === 'sexo') return c.aviso(`*${it.nombre}* es ropa de ${sexoTxt(it.sexo).toLowerCase()} y *${p.nombre}* es ${sexoTxt(p.sexo).toLowerCase()}. Usa prendas con la letra *${p.sexo}* (ej. ${p.sexo}12).`);
  if (r.error) return c.aviso(textoError(r, prefix));
  guardarDB(c.db);
  return enviarImg(c, await V.ficha(PJ.resolver(p), p.nombre), [r.compro ? `🛍️ Compraste y le pusiste *${it.nombre}* a *${p.nombre}* (${din(it.precio)}).` : `👕 *${p.nombre}* ahora lleva *${it.nombre}*.`], 'VESTIR');
}

async function cmdDesvestir(c, arg) {
  const t = arg.trim().split(/\s+/); const p = PJ.buscar(c.u, t[0]); const tipo = tipoDe(t[1]);
  if (!p || !tipo) return c.aviso(`Uso: *${c.prefix}quitarropa <personaje> <zapatos|camisa|pantalon|gorra>*.`);
  const r = PJ.quitar(p, tipo); if (r.error) return c.aviso('No llevaba nada de eso.');
  guardarDB(c.db);
  return c.enviar(caja([`Le quitaste ${{ zapatos: 'los zapatos', camisa: 'la camisa', pantalon: 'el pantalón', gorra: 'la gorra' }[tipo]} a *${p.nombre}* (queda en tu guardarropa).`], { titulo: 'ROPA', estilo: 'kawaii' }));
}

async function cmdGuardarropa(c, arg) {
  const { u, prefix } = c; const sexo = sexoDe(arg.trim().split(/\s+/)[0]);
  const tengo = Object.keys(PJ.datos(u).ropa).map((id) => RP.POR_ID[id]).filter((x) => x && (!sexo || x.sexo === sexo));
  if (!tengo.length) return c.enviar(caja([`Tu guardarropa está vacío. Compra en *${prefix}tiendaropa*.`], { titulo: 'GUARDARROPA', estilo: 'kawaii' }));
  const l = [];
  for (const tp of RP.TIPOS) { const li = tengo.filter((x) => x.tipo === tp).sort((a, b) => a.sexo.localeCompare(b.sexo) || a.num - b.num); if (li.length) l.push(`*${RP.TIPO_NOMBRE[tp]}*`, ...li.map((x) => `  ${x.sexo}${x.num} · ${x.nombre}`)); }
  return c.enviar(caja(l.slice(0, 70), { titulo: `GUARDARROPA (${tengo.length})`, estilo: 'kawaii' }));
}

async function cmdAyuda(c) {
  const p = c.prefix;
  return c.enviar(caja([
    `*${p}personaje* — tus personajes · *${p}personaje crear <hombre|mujer> <nombre>* (el 1º gratis)`,
    `*${p}personaje ver <n>* · *editar <n> <piel|pelo|ojos|peinado> <valor>* · *opciones* · *nombre <n> <nuevo>* · *borrar <n>*`,
    `*${p}personaje casa <n> <cuarto|auto|fuera>* — dónde está en tu hogar o en la casa compartida donde vives`,
    `*${p}tiendaropa [hombre|mujer] [zapatos|camisa|pantalon|gorra]* — ${RP.CATALOGO.length} prendas`,
    `*${p}comprarropa <h12|m30>* · *${p}vestir <n> <ropa>* (compra si no la tienes) · *${p}quitarropa <n> <tipo>* · *${p}guardarropa*`,
    '', 'Tus personajes salen en tu *perfil* y viven en las habitaciones de tu *hogar*.'
  ], { titulo: 'AYUDA DE PERSONAJES', estilo: 'kawaii' }));
}

const SUBS = {
  lista: cmdLista, listar: cmdLista, mis: cmdLista, crear: cmdCrear, nuevo: cmdCrear, ver: cmdVer, ficha: cmdVer, opciones: cmdOpciones,
  editar: cmdEditar, apariencia: cmdEditar, nombre: cmdNombre, renombrar: cmdNombre, borrar: cmdBorrar, eliminar: cmdBorrar, casa: cmdCasa, cuarto: cmdCasa,
  tienda: cmdTienda, tiendaropa: cmdTienda, ropa: cmdTienda, comprar: cmdComprar, comprarropa: cmdComprar, vestir: cmdVestir, poner: cmdVestir,
  desvestir: cmdDesvestir, quitar: cmdDesvestir, guardarropa: cmdGuardarropa, armario: cmdGuardarropa, ayuda: cmdAyuda, help: cmdAyuda
};

module.exports = {
  name: 'personaje',
  aliases: ['personajes', 'pj'],
  category: 'economia',
  description: 'Crea personajes hombre/mujer, vístelos con 400+ prendas y míralos en tu perfil y casas (.personaje, .tiendaropa, .vestir)',
  execute: async (sock, jid, msg, ctx) => {
    const prefix = ctx.prefix || '.';
    const partes = String(ctx.texto || '').trim().split(/\s+/);
    const sub = norm(partes[1] || '');
    const resto = partes.slice(2).join(' ');
    const db = leerDB();
    const llave = await llaveRemitente(sock, jid, db, msg);
    const u = getUsuario(db, llave);
    const nombre = (u && (u.perfilNombre || u.nombre)) || msg.pushName || 'Tú';
    let esOwner = false;
    try { esOwner = !!(await esOwnerBot(sock, leerConfig(), msg)); } catch (_) { esOwner = false; }
    const aviso = (t) => sock.sendMessage(jid, { text: advertencia(t, { titulo: 'PERSONAJES', estilo: 'kawaii' }) }, { quoted: msg });
    const enviar = (t) => sock.sendMessage(jid, { text: t }, { quoted: msg });
    const c = { sock, jid, msg, db, u, llave, nombre, prefix, aviso, enviar, esOwner };
    try {
      if (!sub) return await cmdLista(c);
      const fn = SUBS[sub];
      if (!fn) return await cmdAyuda(c);
      return await fn(c, resto);
    } catch (err) {
      console.error('[personaje]', err);
      return aviso('Algo salió mal con tus personajes. Intenta otra vez en un momento.');
    }
  }
};
