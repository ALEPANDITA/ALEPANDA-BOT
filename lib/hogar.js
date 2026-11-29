// lib/hogar.js
// Reglas del sistema .hogar (sin WhatsApp ni dibujo): comprar casas, mudarse, decorar, cuadros, bodega, vender.
// Datos del usuario: u.hogar = { casa, casas: [n...], dis: { [n]: { m: [id|null...], c: [{ marco, foto }|null...] } }, bodega: { id: cantidad } }
const D = require('./hogar-datos');
const HB = require('./hogar-habitaciones'); // PARCHE-MUNECA

const REEMBOLSO_CASA = 0.6;   // al vender una casa
const REEMBOLSO_OBJETO = 0.5; // al vender un mueble o marco
const MAX_MIEMBROS = 4;       // PARCHE-COMPARTIR: dueño + invitados por casa (los owners del bot no tienen limite)
const MAX_CASAS_USUARIO = 1;  // casas que puede tener cada usuario (los owners del bot no tienen limite)
const MAX_CASAS_ADMIN = 2;    // PARCHE-ADMIN-CASAS: casas que puede tener un admin de grupo

function datos(u) {
  if (!u.hogar || typeof u.hogar !== 'object') u.hogar = { casa: 0, casas: [], dis: {}, bodega: {} };
  const h = u.hogar;
  if (!Array.isArray(h.casas)) h.casas = [];
  if (!h.dis || typeof h.dis !== 'object') h.dis = {};
  if (!h.bodega || typeof h.bodega !== 'object') h.bodega = {};
  if (!h.comp || typeof h.comp !== 'object') h.comp = {};
  if (h.vive && (typeof h.vive !== 'object' || !h.vive.dueno || !D.CASAS.some((c) => c.n === h.vive.n))) h.vive = null;
  if (!h.vive) h.modo = 'propia';
  h.casas = h.casas.filter((n) => D.CASAS.some((c) => c.n === n));
  if (h.casa && !h.casas.includes(h.casa)) h.casa = h.casas[0] || 0;
  for (const n of h.casas) disposicion(h, n);
  for (const k of Object.keys(h.comp)) if (!h.casas.includes(Number(k))) delete h.comp[k];
  return h;
}

// Distribucion de una casa (se acomoda al tamano de la casa)
function disposicion(h, n) {
  const casa = D.CASAS.find((c) => c.n === n);
  if (!h.dis[n]) h.dis[n] = { m: [], c: [] };
  const d = h.dis[n];
  while (d.m.length < casa.muebles) d.m.push(null);
  while (d.c.length < casa.cuadros) d.c.push(null);
  d.m.length = casa.muebles; d.c.length = casa.cuadros;
  return d;
}

// casaActual(u) = tu casa. casaActual(u, host) = la casa compartida (del dueño host) donde vives
const casaActual = (u, host) => { const h = datos(host || u); const n = host ? (datos(u).vive || {}).n : h.casa; return n ? D.CASAS.find((c) => c.n === n) : null; };

// ---- dinero: primero lo que traes en la mano, luego el banco ----------------------------------------------
const dineroTotal = (u) => (Number(u.saldo) || 0) + (Number(u.banco) || 0);
function cobrar(u, monto) {
  monto = Math.round(monto);
  if (u.infinito) return true; // banco infinito: se paga con el banco y no se mueve nada
  if (dineroTotal(u) < monto) return false;
  const mano = Number(u.saldo) || 0;
  const deMano = Math.min(mano, monto);
  u.saldo = mano - deMano;
  const resto = monto - deMano;
  if (resto > 0) u.banco = (Number(u.banco) || 0) - resto;
  return true;
}
function pagarTexto(u, monto) { // de donde saldria el dinero (para avisar)
  if (u.infinito) return 'con tu banco infinito ♾️';
  const mano = Number(u.saldo) || 0;
  return mano >= monto ? 'de tu mano' : 'de tu mano y tu banco';
}

// ---- casas ------------------------------------------------------------------------------------------------
function comprarCasa(u, n, esOwner, esAdmin) {
  const casa = D.CASAS.find((c) => c.n === n);
  if (!casa) return { error: 'noExiste' };
  const h = datos(u);
  if (h.casas.includes(n)) return { error: 'yaLaTienes', casa };
  if (casa.solo === 'owner' && !esOwner) return { error: 'soloOwner', casa };
  if (casa.solo === 'admin' && !esOwner && !esAdmin) return { error: 'soloAdmin', casa };
  const maxCasas = esAdmin ? MAX_CASAS_ADMIN : MAX_CASAS_USUARIO;
  if (!esOwner && h.casas.length >= maxCasas) return { error: 'limiteCasas', casa, max: maxCasas, admin: !!esAdmin };
  if (dineroTotal(u) < casa.precio) return { error: 'dinero', casa, falta: casa.precio - dineroTotal(u) };
  const desde = pagarTexto(u, casa.precio);
  cobrar(u, casa.precio);
  h.casas.push(n); h.casas.sort((a, b) => a - b);
  disposicion(h, n);
  const primera = !h.casa;
  if (primera) h.casa = n;
  return { ok: true, casa, primera, desde };
}

function mudarse(u, n) {
  const casa = D.CASAS.find((c) => c.n === n);
  const h = datos(u);
  if (!casa) return { error: 'noExiste' };
  if (!h.casas.includes(n)) return { error: 'noLaTienes', casa };
  h.casa = n; h.modo = 'propia';
  return { ok: true, casa };
}

// Vende una casa: devuelve 60% y manda a la bodega todo lo que tenia puesto. fotos = nombres de archivo a borrar
function venderCasa(u, n) {
  const casa = D.CASAS.find((c) => c.n === n);
  const h = datos(u);
  if (!casa) return { error: 'noExiste' };
  if (!h.casas.includes(n)) return { error: 'noLaTienes', casa };
  const d = disposicion(h, n);
  const fotos = [];
  let guardados = 0;
  for (const id of d.m) if (id) { h.bodega[id] = (h.bodega[id] || 0) + 1; guardados++; }
  for (const e of d.c) if (e) { h.bodega[e.marco] = (h.bodega[e.marco] || 0) + 1; guardados++; if (e.foto) fotos.push(e.foto); }
  delete h.dis[n];
  h.casas = h.casas.filter((x) => x !== n);
  if (h.casa === n) h.casa = h.casas[h.casas.length - 1] || 0;
  const reembolso = Math.round(casa.precio * REEMBOLSO_CASA);
  u.saldo = (Number(u.saldo) || 0) + reembolso;
  return { ok: true, casa, reembolso, guardados, fotos, nueva: h.casa ? D.CASAS.find((c) => c.n === h.casa) : null };
}

// ---- espacios: "m3" = mueble 3, "c2" = cuadro 2, "3" = el 3 del tipo del objeto ------------------------------
function leerEspacio(texto) {
  const m = String(texto || '').trim().toLowerCase().match(/^([mc])?\s*(\d{1,2})$/);
  return m ? { letra: m[1] || null, num: Number(m[2]) } : null;
}

// ---- decorar: pone un objeto (de la bodega si lo tienes; si no, lo compra) -------------------------------
function decorar(u, item, espacioTexto, host) {
  const hb = datos(u);          // dinero y bodega: de quien decora
  const h = datos(host || u);   // la casa: del dueño (si decoras una casa compartida)
  const casa = casaActual(u, host);
  if (!casa) return { error: 'sinCasa' };
  if (casa.n < item.casaMin) return { error: 'casaChica', casaMin: D.CASAS.find((c) => c.n === item.casaMin) };
  const d = disposicion(h, casa.n);
  const esMarco = item.tipo === 'marco';
  const lista = esMarco ? d.c : d.m;
  let idx = -1;
  if (espacioTexto && String(espacioTexto).trim()) {
    const e = leerEspacio(espacioTexto);
    if (!e) return { error: 'espacioInvalido' };
    if (e.letra && ((e.letra === 'c') !== esMarco)) return { error: 'tipoEspacio', esMarco };
    if (e.num < 1 || e.num > lista.length) return { error: 'noHayEspacio', max: lista.length, esMarco };
    idx = e.num - 1;
  } else if (esMarco) {
    idx = lista.findIndex((x) => !x);
    if (idx < 0) return { error: 'lleno', esMarco, max: lista.length };
  } else {
    idx = lista.findIndex((x, i) => !x && HB.encaja(casa.n, i, item.forma));
    if (idx < 0) {
      if (lista.some((x) => !x)) return { error: 'sinLugarLibre', item, lugares: HB.lugaresPara(casa.n, item.forma) };
      return { error: 'lleno', esMarco, max: lista.length };
    }
  }
  if (!esMarco && !HB.encaja(casa.n, idx, item.forma)) return { error: 'noEncaja', item, lugares: HB.lugaresPara(casa.n, item.forma), hab: HB.habitacionDe(casa.n, idx, 'm') };
  if (host && lista[idx]) return { error: 'ocupadoHuesped' };
  const delBodega = (hb.bodega[item.id] || 0) > 0;
  if (!delBodega && dineroTotal(u) < item.precio) return { error: 'dinero', falta: item.precio - dineroTotal(u) };
  const desde = delBodega ? null : pagarTexto(u, item.precio);
  if (delBodega) { hb.bodega[item.id] -= 1; if (hb.bodega[item.id] <= 0) delete hb.bodega[item.id]; } else cobrar(u, item.precio);
  // lo que habia en ese espacio se guarda en la bodega (el marco nuevo hereda la foto)
  let reemplazado = null;
  if (esMarco) {
    const viejo = lista[idx];
    if (viejo) { reemplazado = D.POR_ID[viejo.marco]; h.bodega[viejo.marco] = (h.bodega[viejo.marco] || 0) + 1; }
    lista[idx] = { marco: item.id, foto: viejo ? viejo.foto : null };
  } else {
    const viejo = lista[idx];
    if (viejo) { reemplazado = D.POR_ID[viejo]; h.bodega[viejo] = (h.bodega[viejo] || 0) + 1; }
    lista[idx] = item.id;
  }
  return { ok: true, item, casa, espacio: (esMarco ? 'C' : 'M') + (idx + 1), habitacion: HB.habitacionDe(casa.n, idx, esMarco ? 'c' : 'm'), compro: !delBodega, desde, reemplazado };
}

function leerEspacioCasa(u, espacioTexto, host) {
  const e = leerEspacio(espacioTexto);
  const casa = casaActual(u, host);
  if (!casa) return { error: 'sinCasa' };
  if (!e || !e.letra) return { error: 'espacioInvalido' };
  const d = disposicion(datos(host || u), casa.n);
  const lista = e.letra === 'c' ? d.c : d.m;
  if (e.num < 1 || e.num > lista.length) return { error: 'noHayEspacio', max: lista.length, esMarco: e.letra === 'c' };
  return { casa, d, lista, idx: e.num - 1, esMarco: e.letra === 'c', nombre: e.letra.toUpperCase() + e.num };
}

// ---- mejorar: cambia lo que hay en un espacio por la version mas cara del mismo tipo (mismo lugar) ----------
// Lo viejo se entrega como parte de pago (al mismo % que al venderlo) y pagas solo la diferencia. Los marcos conservan su foto.
function versiones(it) { return D.CATALOGO.filter((x) => x.forma === it.forma).sort((a, b) => a.nivel - b.nivel); } // PARCHE-MEJORAR
function planMejora(casa, it, hasta) {
  const sig = versiones(it).filter((x) => x.nivel > it.nivel);
  if (!sig.length) return { error: 'yaMaximo', item: it };
  let meta;
  if (hasta === 'max') { const ok = sig.filter((x) => casa.n >= x.casaMin); meta = ok[ok.length - 1]; } else meta = casa.n >= sig[0].casaMin ? sig[0] : null;
  if (!meta) return { error: 'casaChicaMejora', item: it, siguiente: sig[0], casaMin: D.CASAS.find((c) => c.n === sig[0].casaMin) };
  const credito = Math.round(it.precio * REEMBOLSO_OBJETO);
  return { ok: true, meta, credito, costo: Math.max(0, meta.precio - credito) };
}
function mejorar(u, espacioTexto, hasta) {
  const r = leerEspacioCasa(u, espacioTexto);
  if (r.error) return r;
  const actual = r.lista[r.idx];
  if (!actual) return { error: 'vacio', nombre: r.nombre };
  const it = D.POR_ID[r.esMarco ? actual.marco : actual];
  const p = planMejora(r.casa, it, hasta);
  if (p.error) return p;
  if (dineroTotal(u) < p.costo) return { error: 'dinero', falta: p.costo - dineroTotal(u), costo: p.costo, item: it, meta: p.meta };
  const desde = pagarTexto(u, p.costo);
  cobrar(u, p.costo);
  if (r.esMarco) r.lista[r.idx] = { ...actual, marco: p.meta.id }; else r.lista[r.idx] = p.meta.id;
  return { ok: true, nombre: r.nombre, antes: it, despues: p.meta, costo: p.costo, credito: p.credito, desde, habitacion: HB.habitacionDe(r.casa.n, r.idx, r.esMarco ? 'c' : 'm'), foto: !!(r.esMarco && actual.foto) };
}
// que se puede mejorar ahora mismo en tu casa
function opcionesMejora(u) {
  const casa = casaActual(u);
  if (!casa) return { error: 'sinCasa' };
  const d = disposicion(datos(u), casa.n);
  const lista = [];
  const ver = (arr, letra) => arr.forEach((x, i) => {
    if (!x) return;
    const it = D.POR_ID[letra === 'C' ? x.marco : x];
    const p = planMejora(casa, it, null);
    lista.push({ espacio: letra + (i + 1), item: it, ...(p.ok ? { siguiente: p.meta, costo: p.costo } : { bloqueo: p.error, siguiente: p.siguiente, casaMin: p.casaMin }) });
  });
  ver(d.m, 'M'); ver(d.c, 'C');
  return { casa, lista };
}

// Quita lo que hay en un espacio y lo manda a la bodega. fotos = archivos de foto a borrar
function quitar(u, espacioTexto) {
  const r = leerEspacioCasa(u, espacioTexto);
  if (r.error) return r;
  const h = datos(u);
  const actual = r.lista[r.idx];
  if (!actual) return { error: 'vacio', nombre: r.nombre };
  const id = r.esMarco ? actual.marco : actual;
  h.bodega[id] = (h.bodega[id] || 0) + 1;
  const fotos = r.esMarco && actual.foto ? [actual.foto] : [];
  r.lista[r.idx] = null;
  return { ok: true, item: D.POR_ID[id], nombre: r.nombre, fotos };
}

// Vende lo que hay en un espacio (50%)
function venderEspacio(u, espacioTexto) {
  const r = leerEspacioCasa(u, espacioTexto);
  if (r.error) return r;
  const actual = r.lista[r.idx];
  if (!actual) return { error: 'vacio', nombre: r.nombre };
  const id = r.esMarco ? actual.marco : actual;
  const item = D.POR_ID[id];
  const reembolso = Math.round(item.precio * REEMBOLSO_OBJETO);
  u.saldo = (Number(u.saldo) || 0) + reembolso;
  const fotos = r.esMarco && actual.foto ? [actual.foto] : [];
  r.lista[r.idx] = null;
  return { ok: true, item, reembolso, nombre: r.nombre, fotos };
}

// Vende algo de la bodega
function venderBodega(u, item, cantidad = 1) {
  const h = datos(u);
  const tiene = h.bodega[item.id] || 0;
  if (tiene <= 0) return { error: 'noTienes', item };
  const n = Math.max(1, Math.min(tiene, cantidad));
  h.bodega[item.id] = tiene - n; if (h.bodega[item.id] <= 0) delete h.bodega[item.id];
  const reembolso = Math.round(item.precio * REEMBOLSO_OBJETO) * n;
  u.saldo = (Number(u.saldo) || 0) + reembolso;
  return { ok: true, item, cantidad: n, reembolso };
}

// Pone una foto en un cuadro (el archivo ya esta guardado). Devuelve la foto anterior para borrarla
function ponerFoto(u, espacioTexto, archivo, host, llave) {
  const r = leerEspacioCasa(u, espacioTexto, host);
  if (r.error) return r;
  if (!r.esMarco) return { error: 'noEsCuadro', nombre: r.nombre };
  const actual = r.lista[r.idx];
  if (!actual) return { error: 'sinMarco', nombre: r.nombre };
  if (host && actual.foto && actual.por !== llave) return { error: 'fotoAjena', nombre: r.nombre };
  const vieja = actual.foto || null;
  actual.foto = archivo; actual.por = llave || null;
  return { ok: true, nombre: r.nombre, vieja, marco: D.POR_ID[actual.marco] };
}

// Quita solo la foto (el marco se queda con la pintura de adorno)
function quitarFoto(u, espacioTexto, host, llave) {
  const r = leerEspacioCasa(u, espacioTexto, host);
  if (r.error) return r;
  const actual = r.lista[r.idx];
  if (!r.esMarco || !actual) return { error: 'sinMarco', nombre: r.nombre };
  if (host && actual.foto && actual.por !== llave) return { error: 'fotoAjena', nombre: r.nombre };
  const vieja = actual.foto || null;
  actual.foto = null;
  return { ok: true, nombre: r.nombre, vieja };
}

// ---- valor y ranking ---------------------------------------------------------------------------------------
function resumen(u, host) {
  const h = datos(host || u);
  let casas = 0; let puesto = 0; let bodega = 0; let piezas = 0;
  for (const n of h.casas) {
    const casa = D.CASAS.find((c) => c.n === n); casas += casa.precio;
    const d = disposicion(h, n);
    for (const id of d.m) if (id) { puesto += D.POR_ID[id].precio; piezas++; }
    for (const e of d.c) if (e) { puesto += D.POR_ID[e.marco].precio; piezas++; }
  }
  for (const [id, n] of Object.entries(h.bodega)) if (D.POR_ID[id]) bodega += D.POR_ID[id].precio * n;
  const casa = casaActual(u, host);
  let ocupM = 0; let ocupC = 0;
  if (casa) { const d = disposicion(h, casa.n); ocupM = d.m.filter(Boolean).length; ocupC = d.c.filter(Boolean).length; }
  const fotos = casa ? disposicion(h, casa.n).c.filter((e) => e && e.foto).length : 0;
  return { casas, puesto, bodega, total: casas + puesto + bodega, piezas, casa, ocupM, ocupC, fotos, cantidadCasas: h.casas.length };
}

function ranking(db) {
  const lista = [];
  for (const [llave, u] of Object.entries(db.usuarios || {})) {
    if (!u || !u.hogar || !Array.isArray(u.hogar.casas) || !u.hogar.casas.length) continue;
    const r = resumen(u);
    lista.push({ llave, nombre: u.perfilNombre || u.nombre || null, total: r.total, casa: r.casa, piezas: r.piezas });
  }
  return lista.sort((a, b) => b.total - a.total);
}

// ---- casas compartidas -------------------------------------------------------------------------------------
// Quien vive en una casa compartida guarda h.vive = { dueno: llave del dueño, n: numero de casa }.
// El dueño guarda h.comp[n] = [llaves de los invitados]. h.modo = 'propia' | 'compartida' (cual casa estas viendo).
function ambiente(db, u, llave) {
  const h = datos(u);
  if (h.vive) {
    const dueno = db.usuarios && db.usuarios[h.vive.dueno];
    const lista = dueno && dueno.hogar && dueno.hogar.comp && dueno.hogar.comp[h.vive.n];
    if (!dueno || !Array.isArray(lista) || !lista.includes(llave) || !Array.isArray(dueno.hogar.casas) || !dueno.hogar.casas.includes(h.vive.n)) { h.vive = null; h.modo = 'propia'; }
  }
  if (h.vive && (!h.casa || h.modo === 'compartida')) {
    const host = db.usuarios[h.vive.dueno]; datos(host);
    return { host, dueno: h.vive.dueno, n: h.vive.n, huesped: true };
  }
  return { host: null, dueno: llave, n: h.casa, huesped: false };
}

function compartir(u, llave, invitadoLlave, invitado, n, esOwner) {
  const h = datos(u);
  n = n || h.casa;
  if (!n || !h.casas.includes(n)) return { error: 'sinCasa' };
  if (invitadoLlave === llave) return { error: 'tuMismo' };
  const lista = h.comp[n] || (h.comp[n] = []);
  if (lista.includes(invitadoLlave)) return { error: 'yaEsta' };
  if (!esOwner && lista.length + 1 >= MAX_MIEMBROS) return { error: 'casaLlena' };
  const hi = datos(invitado);
  if (hi.vive) return { error: 'yaVive' };
  lista.push(invitadoLlave);
  hi.vive = { dueno: llave, n };
  return { ok: true, casa: D.CASAS.find((c) => c.n === n), miembros: lista.length + 1, sinCasaPropia: !hi.casa };
}

function expulsar(db, u, invitadoLlave) {
  const h = datos(u);
  for (const k of Object.keys(h.comp)) {
    const i = h.comp[k].indexOf(invitadoLlave);
    if (i < 0) continue;
    h.comp[k].splice(i, 1);
    const inv = db.usuarios[invitadoLlave];
    if (inv && inv.hogar && inv.hogar.vive && inv.hogar.vive.n === Number(k)) { inv.hogar.vive = null; inv.hogar.modo = 'propia'; }
    return { ok: true, n: Number(k) };
  }
  return { error: 'noEsta' };
}

function salir(db, u, llave) {
  const h = datos(u);
  if (!h.vive) return { error: 'noVives' };
  const dueno = db.usuarios[h.vive.dueno];
  const casa = D.CASAS.find((c) => c.n === h.vive.n);
  if (dueno && dueno.hogar && dueno.hogar.comp && Array.isArray(dueno.hogar.comp[h.vive.n])) dueno.hogar.comp[h.vive.n] = dueno.hogar.comp[h.vive.n].filter((k) => k !== llave);
  h.vive = null; h.modo = 'propia';
  return { ok: true, casa };
}

// Antes de vender una casa: saca a quien viviera en ella
function liberarInvitados(db, u, n) {
  const h = datos(u);
  const lista = h.comp[n] || [];
  for (const k of lista) { const inv = db.usuarios[k]; if (inv && inv.hogar && inv.hogar.vive) { inv.hogar.vive = null; inv.hogar.modo = 'propia'; } }
  delete h.comp[n];
  return lista.length;
}

module.exports = {
  mejorar, opcionesMejora, MAX_MIEMBROS, MAX_CASAS_USUARIO, MAX_CASAS_ADMIN, ambiente, compartir, expulsar, salir, liberarInvitados,
  REEMBOLSO_CASA, REEMBOLSO_OBJETO, datos, disposicion, casaActual, dineroTotal, cobrar,
  comprarCasa, mudarse, venderCasa, leerEspacio, leerEspacioCasa, decorar, quitar, venderEspacio, venderBodega, ponerFoto, quitarFoto, resumen, ranking
};

// PARCHE-COMPARTIR

// PARCHE-MUNECA

// PARCHE-MEJORAR
