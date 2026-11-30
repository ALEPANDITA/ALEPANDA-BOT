'use strict';
// lib/personajes.js — personajes que viven en tus casas y salen en tu perfil. Datos en u.pj:
// { seq, lista: [{ id, nombre, sexo:'h'|'m', piel, color, ojos, peinado, ropa:{zapatos,camisa,pantalon,gorra: idRopa}, hab: tipoDeHabitacion|null }], ropa: { idRopa: true } }
const A = require('./personajes-arte');
const RP = require('./personajes-ropa');
const H = require('./hogar');

const MAX = 6;
const COSTOS = [0, 50000, 250000, 1000000, 5000000, 20000000]; // el 1ro es gratis
const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const limpiarNombre = (t) => String(t || '').replace(/[\u0000-\u001f*_~`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);

function datos(u) {
  if (!u.pj || typeof u.pj !== 'object') u.pj = { seq: 0, lista: [], ropa: {} };
  const p = u.pj;
  if (!Array.isArray(p.lista)) p.lista = [];
  if (!p.ropa || typeof p.ropa !== 'object') p.ropa = {};
  p.seq = Number(p.seq) || p.lista.length;
  return p;
}
const aleat = (n) => Math.floor(Math.random() * n);

function costoNuevo(u) { return COSTOS[Math.min(datos(u).lista.length, COSTOS.length - 1)]; }

function crear(u, { nombre, sexo, esOwner }) {
  const p = datos(u);
  nombre = limpiarNombre(nombre);
  if (!nombre) return { error: 'nombre' };
  if (!['h', 'm'].includes(sexo)) return { error: 'sexo' };
  if (!esOwner && p.lista.length >= MAX) return { error: 'maximo' };
  if (p.lista.some((x) => norm(x.nombre) === norm(nombre))) return { error: 'repetido' };
  const costo = esOwner ? 0 : costoNuevo(u);
  if (costo && H.dineroTotal(u) < costo) return { error: 'dinero', costo, falta: costo - H.dineroTotal(u) };
  if (costo) H.cobrar(u, costo);
  p.seq += 1;
  const peinados = sexo === 'h' ? ['corto', 'copete', 'rapado', 'picos', 'rizado'] : ['largo', 'coleta', 'chongo', 'trenzas', 'bob', 'ondulado'];
  const pj = { id: 'p' + p.seq, nombre, sexo, piel: aleat(A.PIELES.length), color: aleat(4), ojos: aleat(A.OJOS.length), peinado: peinados[aleat(peinados.length)], ropa: {}, hab: null };
  p.lista.push(pj);
  return { ok: true, pj, costo };
}

function buscar(u, txt) {
  const p = datos(u); const t = norm(txt);
  if (!t) return null;
  if (/^\d+$/.test(t)) return p.lista[Number(t) - 1] || null;
  return p.lista.find((x) => norm(x.nombre) === t) || p.lista.find((x) => norm(x.nombre).startsWith(t)) || null;
}

// "m12", "h5", "12", o un id "mc05"
function buscarRopa(txt, sexoDefecto) {
  const t = norm(txt).replace(/\s+/g, '');
  if (!t) return null;
  if (RP.POR_ID[t]) return RP.POR_ID[t];
  const m = t.match(/^([hm])?#?(\d{1,3})$/);
  if (!m) return null;
  return RP.porNum(m[1] || sexoDefecto || 'h', Number(m[2]));
}

function comprarRopa(u, item) {
  const p = datos(u);
  if (p.ropa[item.id]) return { error: 'yaTienes' };
  if (H.dineroTotal(u) < item.precio) return { error: 'dinero', falta: item.precio - H.dineroTotal(u) };
  H.cobrar(u, item.precio);
  p.ropa[item.id] = true;
  return { ok: true, item };
}

// pone la prenda (si no la tienes, la compra). Devuelve { ok, item, compro, precio }
function vestir(u, pj, item) {
  const p = datos(u);
  if (item.sexo !== pj.sexo) return { error: 'sexo', item };
  let compro = false;
  if (!p.ropa[item.id]) { const r = comprarRopa(u, item); if (r.error) return r; compro = true; }
  pj.ropa[item.tipo] = item.id;
  return { ok: true, item, compro };
}
function quitar(pj, tipo) { if (!pj.ropa[tipo]) return { error: 'nada' }; delete pj.ropa[tipo]; return { ok: true }; }

// ---- apariencia
function editar(pj, campo, valor) {
  const v = norm(valor);
  if (campo === 'piel') { const n = Number(v); if (!(n >= 1 && n <= A.PIELES.length)) return { error: 'rango', max: A.PIELES.length }; pj.piel = n - 1; return { ok: true }; }
  if (campo === 'ojos') { const n = Number(v); if (!(n >= 1 && n <= A.OJOS.length)) return { error: 'rango', max: A.OJOS.length }; pj.ojos = n - 1; return { ok: true }; }
  if (campo === 'pelo' || campo === 'color') {
    let i = /^\d+$/.test(v) ? Number(v) - 1 : A.PELOS.findIndex(([n]) => norm(n) === v || norm(n).startsWith(v));
    if (!(i >= 0 && i < A.PELOS.length)) return { error: 'rango', max: A.PELOS.length }; pj.color = i; return { ok: true };
  }
  if (campo === 'peinado') {
    let i = /^\d+$/.test(v) ? Number(v) - 1 : A.PEINADOS.findIndex((k) => norm(A.PEINADO_NOMBRE[k]) === v || k.startsWith(v));
    if (!(i >= 0 && i < A.PEINADOS.length)) return { error: 'rango', max: A.PEINADOS.length }; pj.peinado = A.PEINADOS[i]; return { ok: true };
  }
  return { error: 'campo' };
}

function borrar(u, pj) { const p = datos(u); p.lista = p.lista.filter((x) => x !== pj); return { ok: true }; }

// ---- para dibujar: personaje con su ropa resuelta
function resolver(pj) {
  const ropa = {};
  for (const [t, id] of Object.entries(pj.ropa || {})) if (RP.POR_ID[id] && RP.POR_ID[id].tipo === t && RP.POR_ID[id].sexo === pj.sexo) ropa[t] = RP.POR_ID[id];
  return { id: pj.id, nombre: pj.nombre, sexo: pj.sexo, piel: pj.piel, color: pj.color, ojos: pj.ojos, peinado: pj.peinado, hab: pj.hab || null, ropa };
}
const paraPerfil = (u) => datos(u).lista.slice(0, MAX).map(resolver);
// Personajes que se ven en una casa: los del dueño (si vive ahi) y los de cada invitado. Los que estan "fuera" no salen.
// Si caben todos (CAP_CASA) salen todos; si no, se reparte de uno en uno por persona para que nadie se quede sin salir.
const CAP_CASA = 12;
const dibujablesDe = (u) => datos(u).lista.slice(0, MAX).filter((p) => !p.fuera).map(resolver);
const paraCasa = (u, casaN) => {
  const grupos = [];
  const h = H.datos(u);
  if (casaN == null || h.casa === casaN) grupos.push(dibujablesDe(u));
  const invitados = (casaN != null && h.comp && h.comp[casaN]) || [];
  if (invitados.length) {
    let db = null; try { db = require('./db').leerDB(); } catch (_) { db = null; }
    for (const k of invitados) { const g = db && db.usuarios && db.usuarios[k]; if (g) grupos.push(dibujablesDe(g)); }
  }
  const total = grupos.reduce((n, g) => n + g.length, 0);
  if (total <= CAP_CASA) return grupos.flat();
  const res = [];
  for (let i = 0; res.length < CAP_CASA; i++) {
    let alguno = false;
    for (const g of grupos) if (g[i]) { alguno = true; if (res.length < CAP_CASA) res.push(g[i]); }
    if (!alguno) break;
  }
  return res;
};

module.exports = { MAX, CAP_CASA, COSTOS, datos, costoNuevo, crear, buscar, buscarRopa, comprarRopa, vestir, quitar, editar, borrar, resolver, paraPerfil, paraCasa, limpiarNombre, norm };

// PERSONAJES-PARCHE-2
