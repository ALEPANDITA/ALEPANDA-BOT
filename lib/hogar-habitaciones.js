// lib/hogar-habitaciones.js
// Casas de muñeca: cada casa tiene pisos y habitaciones. Cada habitacion tiene sus espacios de muebles (M) y cuadros (C).
// Los muebles solo entran en las habitaciones donde tienen sentido (la cama en la recamara, el refri en la cocina...).
const D = require('./hogar-datos');

// que formas (tipos de mueble) acepta cada tipo de habitacion
const ACEPTA = {
  sala: ['sofa', 'mesa', 'tv', 'planta', 'lampara', 'librero', 'tapete', 'piano', 'acuario', 'estatua', 'trofeo', 'chimenea', 'panda', 'arcade', 'fuente'],
  recamara: ['cama', 'tv', 'planta', 'lampara', 'librero', 'tapete', 'panda', 'boveda', 'trofeo'],
  cocina: ['refri', 'mesa', 'planta', 'lampara', 'tapete', 'panda', 'trofeo'],
  estudio: ['librero', 'mesa', 'lampara', 'planta', 'trofeo', 'telescopio', 'boveda', 'acuario', 'estatua', 'tapete', 'panda', 'tv'],
  juegos: ['arcade', 'tv', 'sofa', 'panda', 'planta', 'lampara', 'tapete', 'mesa', 'trofeo', 'piano'],
  bano: ['jacuzzi', 'planta', 'lampara', 'tapete', 'panda'],
  terraza: ['jacuzzi', 'telescopio', 'planta', 'lampara', 'fuente', 'mesa', 'estatua', 'sofa', 'auto', 'panda'],
  garage: ['auto', 'boveda', 'lampara', 'planta', 'trofeo', 'panda'],
  usos: null // cuarto de usos multiples: acepta todo
};
const NOMBRES = { sala: 'Sala', recamara: 'Recámara', cocina: 'Cocina', estudio: 'Estudio', juegos: 'Cuarto de juegos', bano: 'Baño', terraza: 'Terraza', garage: 'Garaje', usos: 'Cuarto de usos', cuarto: 'Cuarto' };
const ICONOS = { sala: '🛋️', recamara: '🛏️', cocina: '🍳', estudio: '📚', juegos: '🎮', bano: '🛁', terraza: '🌇', garage: '🚗', usos: '📦', cuarto: '🏠' };

// planos: pisos de abajo hacia arriba; cada habitacion = [tipo, ancho relativo, # muebles, # cuadros]
const PLANOS = {
  1: [[['usos', 6, 3, 1]]],
  2: [[['sala', 2, 2, 1], ['recamara', 2, 2, 1], ['usos', 2, 1, 0]]],
  3: [[['sala', 3, 2, 1], ['cocina', 3, 1, 1]], [['recamara', 3, 2, 1], ['usos', 3, 1, 0]]],
  4: [[['sala', 3, 2, 1], ['cocina', 3, 1, 1]], [['recamara', 3, 2, 1], ['usos', 3, 2, 1]]],
  5: [[['sala', 3, 3, 1], ['cocina', 3, 1, 1]], [['recamara', 3, 2, 1], ['terraza', 3, 2, 1]]],
  6: [[['sala', 2, 2, 1], ['cocina', 2, 1, 1], ['juegos', 2, 1, 1]], [['recamara', 2, 2, 1], ['estudio', 2, 1, 1], ['usos', 2, 1, 0]]],
  7: [[['sala', 3, 2, 2], ['cocina', 2, 1, 1], ['garage', 2, 1, 0]], [['recamara', 3, 2, 1], ['estudio', 2, 2, 1], ['bano', 2, 1, 1]]],
  8: [[['sala', 3, 3, 2], ['cocina', 2, 1, 1], ['garage', 2, 1, 0]], [['recamara', 3, 2, 2], ['estudio', 2, 2, 1], ['bano', 2, 1, 1]]],
  9: [[['sala', 3, 3, 2], ['cocina', 2, 1, 1], ['garage', 2, 1, 0]], [['recamara', 3, 2, 1], ['estudio', 2, 2, 1], ['bano', 2, 1, 1]], [['terraza', 7, 1, 2]]],
  10: [[['sala', 3, 3, 2], ['cocina', 2, 1, 1], ['garage', 2, 2, 0]], [['recamara', 3, 2, 2], ['estudio', 2, 1, 1], ['bano', 2, 1, 1]], [['terraza', 7, 2, 3]]],
  11: [[['sala', 3, 4, 3], ['cocina', 2, 1, 1], ['garage', 2, 1, 0]], [['recamara', 3, 2, 1], ['estudio', 2, 1, 1], ['bano', 2, 1, 1]], [['terraza', 7, 2, 2]]],
  12: [[['sala', 3, 4, 3], ['cocina', 2, 1, 1], ['garage', 2, 2, 0]], [['recamara', 3, 2, 2], ['estudio', 2, 2, 1], ['bano', 2, 1, 1]], [['terraza', 7, 2, 4]]]
};

const cache = {};
// plano(n) -> { pisos: [ [ { tipo, nombre, icono, w, m: [indices 0..], c: [indices 0..] } ] ] }  (piso 0 = planta baja)
function plano(n) {
  if (cache[n]) return cache[n];
  const casa = D.CASAS.find((x) => x.n === n);
  const def = PLANOS[n];
  let mi = 0; let ci = 0;
  let pisos;
  if (def) {
    pisos = def.map((piso) => piso.map(([tipo, w, m, c]) => {
      const hab = { tipo, nombre: NOMBRES[tipo] || tipo, icono: ICONOS[tipo] || '🏠', w, m: [], c: [] };
      for (let i = 0; i < m; i++) hab.m.push(mi++);
      for (let i = 0; i < c; i++) hab.c.push(ci++);
      return hab;
    }));
  } else { // casa sin plano: un solo cuarto con todo
    pisos = [[{ tipo: 'usos', nombre: NOMBRES.usos, icono: ICONOS.usos, w: 6, m: [], c: [] }]];
  }
  // por si el plano no cuadra con la casa: lo que sobre o falte se ajusta en la ultima habitacion
  const ult = pisos[pisos.length - 1][pisos[pisos.length - 1].length - 1];
  if (casa) {
    while (mi < casa.muebles) ult.m.push(mi++);
    while (ci < casa.cuadros) ult.c.push(ci++);
  }
  cache[n] = { pisos };
  return cache[n];
}

function habitaciones(n) { return plano(n).pisos.flat(); }
function habitacionDe(n, idx, letra) {
  const k = letra === 'c' ? 'c' : 'm';
  return habitaciones(n).find((h) => h[k].includes(idx)) || null;
}
function aceptaForma(tipo, forma) { const a = ACEPTA[tipo]; return a === undefined || a === null ? true : a.includes(forma); }
function encaja(n, idx, forma) { const h = habitacionDe(n, idx, 'm'); return h ? aceptaForma(h.tipo, forma) : true; }
// habitaciones de la casa donde cabe ese tipo de mueble: [{ nombre, espacios: ['M1','M2'] }]
function lugaresPara(n, forma) {
  return habitaciones(n).filter((h) => h.m.length && aceptaForma(h.tipo, forma)).map((h) => ({ nombre: h.nombre, icono: h.icono, espacios: h.m.map((i) => 'M' + (i + 1)) }));
}
// lineas de texto con las habitaciones y sus espacios
function resumenTexto(n) {
  return habitaciones(n).map((h) => {
    const e = [...h.m.map((i) => 'M' + (i + 1)), ...h.c.map((i) => 'C' + (i + 1))];
    return `${h.icono} ${h.nombre}: ${e.join(' ') || '—'}`;
  });
}

module.exports = { ACEPTA, NOMBRES, ICONOS, PLANOS, plano, habitaciones, habitacionDe, aceptaForma, encaja, lugaresPara, resumenTexto };
