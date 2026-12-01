'use strict';
// lib/personajes-vista.js — imagenes: galeria de personajes, ficha y tienda de ropa
const A = require('./personajes-arte');
const RP = require('./personajes-ropa');
const PJ = require('./personajes');
const HA = require('./hogar-art');
const FUENTE = 'HogarSans';

const abrev = (n) => { n = Number(n) || 0; for (const [v, s] of [[1e12, 'B'], [1e9, 'MM'], [1e6, 'M'], [1e3, 'K']]) if (n >= v) return '$' + (n / v).toFixed(n / v >= 100 ? 0 : 1).replace(/\.0$/, '') + s; return '$' + n; };
function rr(c, x, y, w, h, r, fill, stroke, lw) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); } }
function fondo(c, W, H, titulo, sub) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#b8e1ff'); g.addColorStop(1, '#f1fbff'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  rr(c, 18, 14, Math.min(W - 36, 560), sub ? 66 : 48, 14, 'rgba(10,10,30,0.72)');
  c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `bold 26px ${FUENTE}`; c.fillText(titulo, 38, sub ? 46 : 46);
  if (sub) { c.font = `16px ${FUENTE}`; c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillText(sub, 38, 68); }
}

async function galeria(u, titulo) {
  const lista = PJ.paraCasa(u); const n = Math.max(1, lista.length); const cols = Math.min(3, n); const filas = Math.ceil(n / cols);
  const cw = 260; const ch = 340; const W = Math.max(cols * cw + 40, 600); const H = 100 + filas * ch;
  const cv = HA.canvasLib().createCanvas(W, H); const c = cv.getContext('2d'); fondo(c, W, H, titulo || 'MIS PERSONAJES');
  lista.forEach((p, i) => {
    const x = 20 + (i % cols) * cw + cw / 2 + ((cols - Math.min(cols, n - Math.floor(i / cols) * cols)) * cw) / 2; const y = 100 + Math.floor(i / cols) * ch;
    rr(c, x - cw / 2 + 8, y, cw - 16, ch - 12, 20, 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0.9)', 2);
    A.dibujar(c, p, x, y + ch - 70, 220);
    c.textAlign = 'center'; c.fillStyle = '#1b1b2e'; c.font = `bold 20px ${FUENTE}`; c.fillText(`${i + 1}. ${p.nombre}`, x, y + ch - 36);
    c.font = `14px ${FUENTE}`; c.fillStyle = '#4a4a66'; c.fillText(p.sexo === 'h' ? 'Hombre' : 'Mujer', x, y + ch - 18);
  });
  return cv.toBuffer('image/png');
}

async function ficha(p, titulo) {
  const W = 700; const H = 700; const cv = HA.canvasLib().createCanvas(W, H); const c = cv.getContext('2d'); fondo(c, W, H, titulo || p.nombre, p.sexo === 'h' ? 'Hombre' : 'Mujer');
  rr(c, 160, 100, 380, 560, 30, 'rgba(255,255,255,0.5)');
  A.dibujar(c, p, W / 2, 630, 520);
  return cv.toBuffer('image/png');
}

// una pagina de la tienda: 28 piezas de un tipo, puestas en un maniqui. Las prendas nuevas (coleccion calle) salen primero.
async function tienda(sexo, tipo, poseidas, pagina = 1) {
  const todos = RP.lista(sexo, tipo); const orden = [...todos.filter((x) => x.coleccion), ...todos.filter((x) => !x.coleccion)];
  const paginas = Math.max(1, Math.ceil(orden.length / RP.PAGINA)); const pag = Math.min(paginas, Math.max(1, Math.floor(Number(pagina)) || 1));
  const items = orden.slice((pag - 1) * RP.PAGINA, pag * RP.PAGINA);
  const cols = 7; const filas = Math.ceil(items.length / cols); const cw = 168; const ch = 232;
  const W = cols * cw + 36; const H = 96 + filas * ch + 14;
  const cv = HA.canvasLib().createCanvas(W, H); const c = cv.getContext('2d');
  const nuevas = items.some((x) => x.coleccion);
  fondo(c, W, H, `TIENDA · ${RP.TIPO_NOMBRE[tipo].toUpperCase()} (${sexo === 'h' ? 'HOMBRE' : 'MUJER'}) · ${pag}/${paginas}`, `${nuevas ? 'Colección calle (nueva)' : 'Clásicos'} · compra y viste con .vestir <personaje> ${sexo}<número>`);
  const base = { sexo, piel: 1, color: 1, ojos: 0, peinado: sexo === 'h' ? 'corto' : 'largo', ropa: {} };
  items.forEach((it, i) => {
    const x = 18 + (i % cols) * cw; const y = 96 + Math.floor(i / cols) * ch;
    rr(c, x + 4, y, cw - 8, ch - 8, 16, 'rgba(255,255,255,0.62)', 'rgba(255,255,255,0.95)', 1.5);
    const p = { ...base, ropa: { [tipo]: it } };
    A.dibujar(c, p, x + cw / 2, y + ch - 66, 150);
    c.textAlign = 'center'; c.fillStyle = '#1b1b2e'; c.font = `bold 15px ${FUENTE}`; c.fillText(`${sexo}${it.num}`, x + cw / 2, y + ch - 44);
    c.font = `bold 14px ${FUENTE}`; c.fillStyle = poseidas && poseidas[it.id] ? '#1c8a4a' : '#7a3b10'; c.fillText(poseidas && poseidas[it.id] ? '✔ tuya' : abrev(it.precio), x + cw / 2, y + ch - 25);
    c.font = `11px ${FUENTE}`; c.fillStyle = '#4a4a66'; const nm = it.nombre.length > 26 ? it.nombre.slice(0, 25) + '…' : it.nombre; c.fillText(nm, x + cw / 2, y + ch - 11);
  });
  return cv.toBuffer('image/png');
}

module.exports = { galeria, ficha, tienda, abrev };
