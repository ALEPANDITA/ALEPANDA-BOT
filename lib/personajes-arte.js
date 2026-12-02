// lib/personajes-arte.js — dibuja un personaje (chibi) con su ropa, solo con formas (sin imagenes).
// dibujar(ctx, pj, x, y, tam): x,y = centro de los pies; tam = alto aproximado en pixeles.
const PIELES = ['#ffe0c4', '#f5c9a0', '#e0a877', '#c68a5a', '#9a6240', '#6b4228'];
const PELOS = [['negro', '#25201f'], ['castaño', '#5a3825'], ['castaño claro', '#8a5a30'], ['rubio', '#e8c860'], ['pelirrojo', '#c4502a'], ['rosa', '#f080b0'], ['azul', '#4a78e0'], ['blanco', '#e8e8f0']];
const OJOS = ['#2a1c14', '#3a6ad8', '#2a9a5a', '#7a4a2a', '#8a4ad0'];
const PEINADOS = ['corto', 'copete', 'rapado', 'picos', 'rizado', 'largo', 'coleta', 'chongo', 'trenzas', 'bob', 'ondulado'];
const PEINADO_NOMBRE = { corto: 'Corto', copete: 'Copete', rapado: 'Rapado', picos: 'De picos', rizado: 'Rizado', largo: 'Largo', coleta: 'Coleta', chongo: 'Chongo', trenzas: 'Trenzas', bob: 'Bob', ondulado: 'Ondulado' };
const BASICA = { camisa: { forma: 'playera', a: '#eceef2', b: '#cfd3dc' }, pantalon: { forma: 'jeans', a: '#4a6a9a', b: '#34507a' }, zapatos: { forma: 'tenis', a: '#2e2e36', b: '#f4f4f6' } };

// Colores: acepta #rrggbb, rgb() y rgba(); asi sombra() funciona con cualquier color que salga de ella misma
function parseCol(col) {
  if (typeof col !== 'string') return null;
  let m = col.match(/^#([0-9a-f]{6})$/i);
  if (m) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: 1 };
  m = col.match(/^rgba?\(([^)]+)\)$/i);
  if (m) { const q = m[1].split(',').map((v) => Number(v)); return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 }; }
  return null;
}
function sombra(col, f) {
  const k = parseCol(col); if (!k) return col;
  const m = (v) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${m(k.r)},${m(k.g)},${m(k.b)})`;
}
const opaco = (col) => { const k = parseCol(col); return !!k && k.a >= 0.95; };
const contorno = (fill) => sombra(fill, -0.5);
// Relleno con un poco de volumen: claro a la izquierda y mas oscuro a la derecha (luz de arriba-izquierda)
function volumen(c, fill, x0, y0, x1, y1) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, sombra(fill, 0.14)); g.addColorStop(0.5, fill); g.addColorStop(1, sombra(fill, -0.16));
  return g;
}
function R(c, x, y, w, h, r, fill, stroke, lw) {
  r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  const bonito = fill && opaco(fill) && Math.min(Math.abs(w), Math.abs(h)) >= 3;
  if (bonito && stroke === undefined) { stroke = contorno(fill); lw = 0.9; }
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  if (fill) { c.fillStyle = bonito ? volumen(c, fill, x, y, x + w, y + h * 0.35) : fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.lineJoin = 'round'; c.stroke(); }
}
function E(c, x, y, rx, ry, fill, stroke, lw) {
  const bonito = fill && opaco(fill) && Math.min(rx, ry) >= 2;
  if (bonito && stroke === undefined) { stroke = contorno(fill); lw = 0.9; }
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { c.fillStyle = bonito ? volumen(c, fill, x - rx, y - ry, x + rx, y + ry * 0.6) : fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); }
}
function P(c, pts, fill, stroke, lw) {
  const xs = pts.map((q) => q[0]); const ys = pts.map((q) => q[1]);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
  const bonito = fill && opaco(fill) && Math.min(x1 - x0, y1 - y0) >= 3;
  if (bonito && stroke === undefined) { stroke = contorno(fill); lw = 0.9; }
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
  if (fill) { c.fillStyle = bonito ? volumen(c, fill, x0, y0, x1, y0 + (y1 - y0) * 0.35) : fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.lineJoin = 'round'; c.stroke(); }
}
function L(c, x1, y1, x2, y2, col, w) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = col; c.lineWidth = w || 1; c.lineCap = 'round'; c.stroke(); }
const calle = require('./personajes-calle'); // ropa nueva: hip hop, cuernos, tactica, deportiva...
const OSC = '#1d1620';

// ---------------- pelo ----------------
// El pelo se dibuja como UNA sola silueta: primero todos los trazos con el contorno y luego el relleno, asi no quedan lineas por dentro.
const tE = (x, y, rx, ry) => (c) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };
const tR = (x, y, w, h, r) => (c) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
const tP = (pts) => (c) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
function unir(c, trazos, fill, caja = [-26, -104, 26, -58], modo = 'pelo') {
  c.lineJoin = 'round'; c.strokeStyle = contorno(fill); c.lineWidth = 1.9;
  for (const t of trazos) { t(c); c.stroke(); }
  // pelo estilo anime: raiz mas oscura y puntas mas claras; "diag" = luz de arriba a la izquierda (cuernos, etc.)
  const g = modo === 'pelo' ? c.createLinearGradient(0, caja[1], 0, caja[3]) : c.createLinearGradient(caja[0], caja[1], caja[2], caja[3]);
  if (modo === 'pelo') { g.addColorStop(0, sombra(fill, -0.16)); g.addColorStop(0.5, fill); g.addColorStop(1, sombra(fill, 0.16)); }
  else { g.addColorStop(0, sombra(fill, 0.18)); g.addColorStop(0.55, fill); g.addColorStop(1, sombra(fill, -0.16)); }
  c.fillStyle = g;
  for (const t of trazos) { t(c); c.fill(); }
}
// Gorro de pelo sobre la cabeza; "fleco" dibuja el borde de abajo (de derecha a izquierda)
const tGorro = (fleco) => (c) => {
  c.beginPath(); c.moveTo(-22.6, -66);
  c.bezierCurveTo(-25, -88, -11, -95, 0, -95); c.bezierCurveTo(11, -95, 25, -88, 22.6, -66);
  fleco(c); c.closePath();
};
// Flecos estilo anime: mechones con punta. Puntos de derecha a izquierda: [x, y]; las puntas bajan y los valles suben.
const mechones = (pts) => (c) => { for (const [x, y] of pts) c.lineTo(x, y); c.lineTo(-22.6, -66); };
const FLECO_LADO = mechones([[21.6, -59.5], [18.8, -73.5], [16, -66.5], [13, -77.5], [9, -75], [5, -80.4], [0.4, -76.4], [-4, -79.6], [-9, -75.4], [-12.6, -78], [-16, -68], [-19, -73.6], [-21.6, -59.5]]);
const FLECO_CORTINA = mechones([[21.6, -59.5], [18.8, -73.5], [16.2, -66], [13.4, -78], [9.6, -75.6], [6.2, -80.4], [2.4, -77], [0, -82], [-2.4, -77], [-6.2, -80.4], [-9.6, -75.6], [-13.4, -78], [-16.2, -66], [-18.8, -73.5], [-21.6, -59.5]]);
const FLECO_PUNTAS = mechones([[21.6, -62], [18.6, -76], [14.6, -72], [11, -78.4], [6, -76.6], [2, -79.4], [-2.6, -76.4], [-6.6, -79], [-11, -76.6], [-14.6, -77.8], [-18, -71], [-19.6, -75.6], [-21.6, -62]]);
const FLECO_RECTO = (c) => { c.lineTo(20.5, -75); c.bezierCurveTo(10, -79, -10, -79, -20.5, -75); c.lineTo(-22.6, -66); };
const LARGOS = ['largo', 'coleta', 'chongo', 'trenzas', 'bob', 'ondulado'];

function peloAtras(c, e, col) {
  if (e === 'largo') unir(c, [tR(-24.5, -86, 49, 58, 18)], col);
  else if (e === 'bob') unir(c, [tR(-25, -86, 50, 40, 16)], col);
  else if (e === 'ondulado') { const t = [tR(-24.5, -86, 49, 36, 14)]; for (let i = 0; i < 5; i++) t.push(tE(-19.5 + i * 9.75, -50 + (i % 2) * 3, 6.4, 13)); unir(c, t, col); }
  else if (e === 'coleta') { unir(c, [tE(24, -66, 6.2, 13), tE(27, -52, 5, 10)], col); R(c, 20.5, -73, 6, 4.5, 2, '#f06fa8'); }
  else if (e === 'chongo') unir(c, [tE(0, -99, 11.5, 9.5)], col);
  else if (e === 'trenzas') {
    for (const sg of [-1, 1]) {
      const t = []; for (let k = 0; k < 4; k++) t.push(tE(sg * 22.5, -62 + k * 9.5, 5.4, 5.8));
      unir(c, t, col);
      for (let k = 0; k < 3; k++) L(c, sg * 22.5 - 3.4, -60 + k * 9.5, sg * 22.5 + 3.4, -56 + k * 9.5, contorno(col), 0.8);
      E(c, sg * 22.5, -23.5, 3.2, 3.2, '#f06fa8');
    }
  }
}
function peloFrente(c, e, col) {
  if (e === 'rapado') { // casi sin pelo: solo una sombra del color del pelo sobre la cabeza
    const k = parseCol(sombra(col, -0.1)) || { r: 40, g: 30, b: 30 };
    c.save(); trazoCabeza(c); c.clip();
    c.beginPath(); c.ellipse(0, -80, 25, 13.5, 0, 0, Math.PI * 2); c.fillStyle = `rgba(${k.r},${k.g},${k.b},0.62)`; c.fill(); c.restore();
    return;
  }
  const trazos = [];
  if (e === 'corto') trazos.push(tGorro(FLECO_LADO));
  else if (e === 'copete') { trazos.push(tE(7, -95.5, 14, 8.5), tP([[-2, -95], [18, -101], [21, -92], [12, -88]]), tGorro(FLECO_LADO)); }
  else if (e === 'picos') { for (let i = 0; i < 5; i++) trazos.push(tP([[-18 + i * 9, -86], [-13.5 + i * 9, -108 + Math.abs(i - 2) * 3.5], [-9 + i * 9, -86]])); trazos.push(tGorro(FLECO_PUNTAS)); }
  else if (e === 'rizado') { for (let i = 0; i < 7; i++) trazos.push(tE(-18 + i * 6, -90 + Math.abs(i - 3) * 1.9, 7.4, 7.4)); trazos.push(tGorro(FLECO_LADO)); }
  else trazos.push(tGorro(FLECO_CORTINA));
  if (e === 'largo' || e === 'ondulado') for (const sg of [-1, 1]) trazos.push(tP(sg < 0 ? [[-22.5, -70], [-17.5, -70], [-18.2, -41], [-23, -39], [-26.4, -50]] : [[22.5, -70], [17.5, -70], [18.2, -41], [23, -39], [26.4, -50]]));
  if (e === 'bob') for (const sg of [-1, 1]) trazos.push(tP(sg < 0 ? [[-22.5, -70], [-17.5, -70], [-18.2, -52], [-23.5, -49.5], [-26, -58]] : [[22.5, -70], [17.5, -70], [18.2, -52], [23.5, -49.5], [26, -58]]));
  // sombra que el fleco deja sobre la frente
  c.save(); trazoCabeza(c); c.clip(); c.translate(0, 2.8); c.fillStyle = 'rgba(70,35,25,0.2)';
  for (const t of trazos) { t(c); c.fill(); }
  c.restore();
  unir(c, trazos, col);
  // anillo de brillo en la coronilla (brillo tipico del anime)
  c.save(); c.lineCap = 'round';
  c.beginPath(); c.ellipse(0, -79.5, 17.8, 9.6, 0, Math.PI * 1.1, Math.PI * 1.9); c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 3.4; c.stroke();
  c.beginPath(); c.ellipse(0, -79.5, 17.8, 9.6, 0, Math.PI * 1.17, Math.PI * 1.46); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.4; c.stroke();
  c.restore();
}
// mechon suelto que sube de la coronilla
const AHOGE = (c) => { c.beginPath(); c.moveTo(-1.8, -93.6); c.quadraticCurveTo(-8.4, -101, -3.6, -107); c.quadraticCurveTo(-4.4, -101, 1, -94.6); c.closePath(); };

// ---------------- ropa ----------------
function zapatos(c, z) {
  if (calle.FORMAS.zapatos.has(z.forma)) return calle.zapatos(c, z, H);
  const f = z.forma; const a = z.a; const b = z.b;
  for (const s of [-1, 1]) {
    const x = s * 7;
    if (f === 'tenis' || f === 'alto') { R(c, x - 7, f === 'alto' ? -13 : -8, 14, f === 'alto' ? 13 : 8, 4, a); R(c, x - 8, -3, 16, 4, 2, '#f4f4f6'); L(c, x - 3, -6, x + 3, -6, b, 1.4); }
    else if (f === 'bota') { R(c, x - 6, -17, 12, 17, 3, a); R(c, x - 7, -4, 15, 4, 2, sombra(a, -0.4)); R(c, x - 6, -17, 12, 3, 1, b); }
    else if (f === 'formal') { E(c, x + s * 1, -4, 8, 4.5, a); E(c, x + s * 2, -5.5, 3.5, 1.2, 'rgba(255,255,255,0.55)'); }
    else if (f === 'sandalia') { R(c, x - 7, -3, 14, 3.4, 1, a); L(c, x - 5, -3, x, -8, b, 1.6); L(c, x + 5, -3, x, -8, b, 1.6); E(c, x, -5, 3, 2, '#ffe0c4'); }
    else if (f === 'botin') { R(c, x - 6.5, -11, 13, 11, 3, a); R(c, x - 7.5, -3, 15, 3, 1, sombra(a, -0.4)); L(c, x - 3, -9, x + 3, -9, b, 1.4); }
    else if (f === 'pantufla') { E(c, x, -5, 8.5, 5.5, a); E(c, x, -8, 4, 2.5, b); }
    else if (f === 'tacon') { P(c, [[x - 6, -4], [x + 6, -4], [x + 8, -10], [x + 2, -9.5]], a); R(c, x - 5.5, -4, 11, 1.8, 1, a); P(c, [[x - 6, -4], [x - 4, -4], [x - 5, 0]], sombra(a, -0.4)); }
    else if (f === 'ballet') { E(c, x, -4, 7.5, 3.8, a); L(c, x - 4, -5, x - 1, -8, b, 1); L(c, x + 4, -5, x + 1, -8, b, 1); }
    else { E(c, x, -4, 8, 4, a); }
  }
}
function pantalon(c, p, sexo, piel) {
  if (calle.FORMAS.pantalon.has(p.forma)) return calle.pantalon(c, p, H, piel);
  const f = p.forma; const a = p.a; const b = p.b; const o = sombra(a, -0.28);
  const pierna = (largo, ancho) => { for (const s of [-1, 1]) R(c, s * 6.2 - ancho / 2, -30, ancho, largo, 2.5, a); R(c, -13, -32, 26, 8, 3, a); L(c, 0, -26, 0, -4 - (largo > 20 ? 0 : 20), o, 0.01); };
  if (f === 'jeans' || f === 'chino' || f === 'jogger' || f === 'cargo' || f === 'formal' || f === 'leggings') {
    const w = f === 'leggings' ? 7.6 : 9.2; pierna(26, w);
    L(c, 0, -26, 0, -4, o, 1);
    if (f === 'jeans') { for (const s of [-1, 1]) { L(c, s * 6.2 - 3.5, -27, s * 6.2 - 3.5, -5, b, 0.9); } R(c, -13, -32, 26, 3, 1, sombra(a, -0.2)); }
    if (f === 'chino' || f === 'formal') { R(c, -13, -32, 26, 3.4, 1, f === 'formal' ? '#222' : b); E(c, 0, -30.3, 2.2, 1.6, '#d4a62a'); if (f === 'formal') for (const s of [-1, 1]) L(c, s * 6.2, -28, s * 6.2, -5, 'rgba(0,0,0,0.25)', 0.8); }
    if (f === 'jogger') { for (const s of [-1, 1]) R(c, s * 6.2 - 5, -9, 10, 5, 2, b); L(c, -13, -29, 13, -29, b, 2); }
    if (f === 'cargo') { for (const s of [-1, 1]) R(c, s * 6.2 - 3.4, -20, 7, 8, 1.5, b, o, 0.7); }
  } else if (f === 'corto' || f === 'bermuda') {
    const lg = f === 'corto' ? 12 : 18; for (const s of [-1, 1]) R(c, s * 6.4 - 5, -31, 10, lg, 2, a); R(c, -13, -32, 26, 6, 3, a); L(c, 0, -26, 0, -31 + lg, o, 1);
    if (f === 'bermuda') for (const s of [-1, 1]) R(c, s * 6.4 - 5, -31 + lg - 2, 10, 2.5, 1, b);
  } else if (f === 'falda' || f === 'mini' || f === 'larga') {
    const bajo = f === 'larga' ? -5 : f === 'mini' ? -17 : -12; const ancho = f === 'larga' ? 19 : f === 'mini' ? 16 : 18;
    P(c, [[-12, -32], [12, -32], [ancho, bajo], [-ancho, bajo]], a, o, 0.8); R(c, -13, -33, 26, 4, 2, b);
    L(c, -4, -29, -7, bajo - 1, o, 0.8); L(c, 4, -29, 7, bajo - 1, o, 0.8); L(c, ancho - 1, bajo, -ancho + 1, bajo, b, 1.6);
  } else { pierna(26, 9); }
}
function brazos(c, camisa, piel, largo) {
  // largo: 'corto' (hasta -43), 'largo' (hasta -30), 'nada' (sin mangas)
  for (const s of [-1, 1]) {
    R(c, s * 16.5 - 3.5, -52, 7, 22, 3.5, piel);
    if (largo === 'largo') R(c, s * 16.5 - 4, -53, 8, 22, 3.5, camisa.a);
    else if (largo === 'corto') R(c, s * 16.5 - 4, -53, 8, 11, 3.5, camisa.a);
    E(c, s * 16.5, -29.5, 3.6, 3.6, piel);
  }
}
function camisa(c, k, piel) {
  if (calle.FORMAS.camisa.has(k.forma)) return calle.camisa(c, k, piel, H);
  const f = k.forma; const a = k.a; const b = k.b; const o = sombra(a, -0.25);
  const torso = (y0, y1, w) => R(c, -w, y0, w * 2, y1 - y0, 5, a);
  if (f === 'vestido') {
    brazos(c, k, piel, 'nada'); P(c, [[-13, -54], [13, -54], [14, -32], [20, -12], [-20, -12], [-14, -32]], a, o, 0.8); L(c, -8, -45, 8, -45, b, 2); L(c, -15, -13, 15, -13, b, 1.8);
    return 'cubre';
  }
  if (f === 'top') { brazos(c, k, piel, 'nada'); R(c, -13, -53, 26, 26, 5, piel); R(c, -12.5, -48, 25, 21, 4, a); for (const s of [-1, 1]) L(c, s * 8, -48, s * 8, -54, a, 3); return null; }
  if (f === 'crop') { brazos(c, k, piel, 'corto'); R(c, -13, -54, 26, 26, 5, piel); R(c, -13, -54, 26, 15, 5, a); E(c, 0, -41, 1.1, 1.1, 'rgba(0,0,0,0.25)'); return null; }
  if (f === 'chaleco') { brazos(c, k, piel, 'nada'); R(c, -13, -54, 26, 28, 5, '#f4f4f6'); P(c, [[-13, -54], [-3, -54], [0, -42], [-2, -27], [-13, -27]], a); P(c, [[13, -54], [3, -54], [0, -42], [2, -27], [13, -27]], a); L(c, 0, -42, 0, -27, b, 1.2); return null; }
  const largo = ['camisa', 'sudadera', 'chamarra'].includes(f) ? 'largo' : 'corto';
  brazos(c, k, piel, largo); torso(-54, -26, 13);
  if (f === 'blusa') { for (const s of [-1, 1]) { E(c, s * 16, -49, 5.5, 4.5, a); } L(c, 0, -52, 0, -28, o, 0.8); E(c, 0, -50, 4, 2, b); }
  if (f === 'polo') { P(c, [[-5, -54], [5, -54], [0, -46]], '#f4f4f6', o, 0.7); L(c, 0, -46, 0, -34, b, 1.3); E(c, 0, -42, 1, 1, '#222'); E(c, 0, -37, 1, 1, '#222'); }
  if (f === 'camisa') { P(c, [[-6, -54], [0, -48], [6, -54], [3, -45], [0, -44], [-3, -45]], '#f4f4f6', o, 0.7); L(c, 0, -46, 0, -27, o, 1); for (const y of [-42, -36, -30]) E(c, 0, y, 1, 1, b); R(c, 5, -44, 6, 6, 1, 'rgba(0,0,0,0.12)'); }
  if (f === 'sudadera') { R(c, -8, -56, 16, 7, 3, sombra(a, -0.15)); R(c, -9, -39, 18, 10, 3, sombra(a, -0.12)); L(c, -2, -53, -2, -46, b, 1); L(c, 2, -53, 2, -46, b, 1); for (const s of [-1, 1]) R(c, s * 16.5 - 4, -33, 8, 2.5, 1, sombra(a, -0.2)); }
  if (f === 'rayas') { c.save(); R(c, -13, -54, 26, 28, 5, null); c.clip(); for (let y = -52; y < -26; y += 7) R(c, -14, y, 28, 3.2, 0, b); c.restore(); for (const s of [-1, 1]) { R(c, s * 16.5 - 4, -49, 8, 2.5, 0, b); } }
  if (f === 'chamarra') { L(c, 0, -53, 0, -27, b, 1.6); R(c, -8, -56, 16, 6, 3, sombra(a, -0.2)); R(c, -11, -42, 6, 5, 1, sombra(a, -0.1)); R(c, 5, -42, 6, 5, 1, sombra(a, -0.1)); for (const s of [-1, 1]) R(c, s * 16.5 - 4, -33, 8, 2.5, 1, sombra(a, -0.25)); }
  if (f === 'playera') { R(c, -5, -55, 10, 4, 2, sombra(a, -0.2)); }
  return null;
}
function gorra(c, g) {
  // los sombreros de ala ancha se suben un poco para no tapar los ojos
  const alto = ['sombrero', 'vaquero', 'copa', 'boina'].includes(g.forma) ? -3 : 0; // (la ropa de calle va en su sitio)
  c.save(); c.translate(0, alto); gorraForma(c, g); c.restore();
}
function gorraForma(c, g) {
  if (calle.FORMAS.gorra.has(g.forma)) return calle.gorra(c, g, H);
  const f = g.forma; const a = g.a; const b = g.b; const o = sombra(a, -0.28);
  if (f === 'gorra') { c.beginPath(); c.ellipse(0, -76, 21.5, 17, 0, Math.PI, 0); c.closePath(); c.fillStyle = a; c.fill(); R(c, 2, -80, 26, 5, 2.5, o); E(c, 0, -92.5, 2, 2, b); }
  else if (f === 'visera') { R(c, -22, -82, 44, 5, 2.5, a); R(c, 4, -81, 26, 5, 2.5, o); }
  else if (f === 'sombrero') { E(c, 0, -80, 34, 8, a, o, 1); c.beginPath(); c.ellipse(0, -81, 17, 14, 0, Math.PI, 0); c.closePath(); c.fillStyle = sombra(a, 0.08); c.fill(); R(c, -17, -86, 34, 5, 0, b); }
  else if (f === 'vaquero') { P(c, [[-30, -76], [-18, -81], [18, -81], [30, -76], [24, -72], [-24, -72]], a, o, 1); c.beginPath(); c.ellipse(0, -81, 16, 15, 0, Math.PI, 0); c.closePath(); c.fillStyle = sombra(a, 0.06); c.fill(); R(c, -16, -85, 32, 4, 0, b); }
  else if (f === 'copa') { E(c, 0, -80, 27, 6, a, o, 1); R(c, -15, -108, 30, 28, 3, a, o, 1); R(c, -15, -88, 30, 6, 0, b); }
  else if (f === 'boina') { E(c, -2, -88, 23, 9, a, o, 1); E(c, -2, -96, 3, 3, o); E(c, 0, -80, 20, 5, a); }
  else if (f === 'gorro') { c.beginPath(); c.ellipse(0, -77, 21.5, 17, 0, Math.PI, 0); c.closePath(); c.fillStyle = a; c.fill(); R(c, -22, -83, 44, 8, 3, b); E(c, 0, -96, 5, 5, b); }
  else if (f === 'diadema') { c.beginPath(); c.arc(0, -73, 21, Math.PI * 1.1, Math.PI * 1.9); c.strokeStyle = a; c.lineWidth = 3; c.stroke(); P(c, [[12, -90], [22, -96], [22, -84]], b); P(c, [[12, -90], [2, -96], [2, -84]], b); E(c, 12, -90, 3, 3, a); }
  else if (f === 'mono') { P(c, [[0, -94], [-17, -104], [-17, -84]], a, o, 0.8); P(c, [[0, -94], [17, -104], [17, -84]], a, o, 0.8); E(c, 0, -94, 4.5, 4.5, b); }
  else if (f === 'corona') { P(c, [[-15, -90], [-15, -104], [-8, -97], [0, -107], [8, -97], [15, -104], [15, -90]], '#e9bf3a', '#8a6a10', 1.2); E(c, 0, -96, 2, 2, '#e04a6a'); E(c, -8, -94, 1.5, 1.5, '#4ac0e0'); E(c, 8, -94, 1.5, 1.5, '#4ac0e0'); }
}

// ---------------- cabeza y cara (estilo anime) ----------------
// Cabeza con barbilla mas fina; el hueco de arriba sigue en -91.5 y el de abajo en -52.7 para que sombreros y capuchas encajen igual.
const trazoCabeza = (c) => {
  c.beginPath(); c.moveTo(-21, -72);
  c.bezierCurveTo(-21, -84.5, -12, -91.5, 0, -91.5); c.bezierCurveTo(12, -91.5, 21, -84.5, 21, -72);
  c.bezierCurveTo(21, -62.5, 14.5, -55, 6, -52.7); c.quadraticCurveTo(0, -51.2, -6, -52.7); c.bezierCurveTo(-14.5, -55, -21, -62.5, -21, -72);
  c.closePath();
};
function cabeza(c, piel) {
  trazoCabeza(c);
  const g = c.createLinearGradient(-21, -92, 21, -52); g.addColorStop(0, sombra(piel, 0.07)); g.addColorStop(1, sombra(piel, -0.07)); c.fillStyle = g; c.fill();
  c.save(); trazoCabeza(c); c.clip(); // sombreado plano del lado derecho y de la barbilla
  c.beginPath(); c.ellipse(27, -70, 13, 28, 0, 0, Math.PI * 2); c.fillStyle = 'rgba(120,50,30,0.1)'; c.fill();
  c.beginPath(); c.ellipse(0, -48, 15, 5, 0, 0, Math.PI * 2); c.fillStyle = 'rgba(120,50,30,0.1)'; c.fill();
  c.restore();
  trazoCabeza(c); c.strokeStyle = sombra(piel, -0.45); c.lineWidth = 1; c.lineJoin = 'round'; c.stroke();
}
function ojo(c, x, y, sg, col, sexo) {
  const rx = 4.5; const ry = 5.7;
  E(c, x, y, rx, ry, '#ffffff', null);
  c.save(); c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.clip();
  const g = c.createLinearGradient(0, y - ry, 0, y + ry); g.addColorStop(0, sombra(col, -0.55)); g.addColorStop(0.45, col); g.addColorStop(1, sombra(col, 0.5));
  c.beginPath(); c.ellipse(x, y + 0.5, 3.8, 5.3, 0, 0, Math.PI * 2); c.fillStyle = g; c.fill();
  E(c, x, y + 0.2, 1.7, 2.9, '#14101a', null);
  E(c, x - 1.4, y - 2.3, 1.55, 1.55, '#ffffff', null); E(c, x + 1.5, y + 2.5, 0.85, 0.85, 'rgba(255,255,255,0.9)', null);
  c.beginPath(); c.ellipse(x, y + 3.2, 2.5, 1.3, 0, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,0.26)'; c.fill();
  c.restore();
  // parpado de arriba grueso, con colita hacia afuera
  c.beginPath(); c.moveTo(x - sg * 4.7, y - 0.8); c.quadraticCurveTo(x - sg * 0.8, y - 7.6, x + sg * 4.6, y - 3.4); c.lineTo(x + sg * (sexo === 'm' ? 7 : 6.3), y - (sexo === 'm' ? 5.6 : 4.4));
  c.strokeStyle = OSC; c.lineWidth = sexo === 'm' ? 2.1 : 1.8; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  if (sexo === 'm') { c.lineWidth = 1; c.beginPath(); c.moveTo(x + sg * 3.6, y - 4.2); c.lineTo(x + sg * 5.8, y - 7.2); c.moveTo(x + sg * 1.6, y - 5.8); c.lineTo(x + sg * 2.6, y - 8.4); c.stroke(); } // pestañas
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, Math.PI * 0.18, Math.PI * 0.82); c.strokeStyle = 'rgba(30,20,30,0.5)'; c.lineWidth = 0.8; c.stroke();
}
function cara(c, ojos, pelo, sexo, piel) {
  const cejas = sombra(pelo, -0.38);
  for (const sg of [-1, 1]) {
    ojo(c, sg * 8.4, -68.6, sg, ojos, sexo);
    c.beginPath(); c.moveTo(sg * 8.4 - sg * 3.8, -77.8 + 0.2); c.quadraticCurveTo(sg * 8.4, -79.4, sg * 8.4 + sg * 4, -77.4); c.strokeStyle = cejas; c.lineWidth = 1.3; c.lineCap = 'round'; c.stroke();
    // mejilla con rayitas
    E(c, sg * 13.3, -61.6, 3.9, 2.2, 'rgba(255,100,130,0.4)', null);
    c.strokeStyle = 'rgba(235,80,110,0.55)'; c.lineWidth = 0.7; for (const dx of [-1.6, 0.2, 2]) { c.beginPath(); c.moveTo(sg * 13.3 + dx - 0.5, -60.4); c.lineTo(sg * 13.3 + dx + 0.6, -62.8); c.stroke(); }
  }
  E(c, 0.2, -62.4, 0.8, 0.55, sombra(piel, -0.32), null); // nariz
  c.beginPath(); c.arc(0, -60.2, 2.5, 0.12 * Math.PI, 0.88 * Math.PI); c.strokeStyle = OSC; c.lineWidth = 1.2; c.lineCap = 'round'; c.stroke(); // boca
}

const CUBREN_PELO = ['gorra', 'gorro', 'boina', 'sombrero', 'vaquero', 'copa', 'snapback', 'bandana', 'capucha', 'casco'];

// ---------------- personaje completo ----------------
function dibujar(c, pj, x, y, tam) {
  const piel = PIELES[(pj.piel | 0) % PIELES.length]; const pelo = PELOS[(pj.color | 0) % PELOS.length][1]; const ojos = OJOS[(pj.ojos | 0) % OJOS.length];
  let peinado = PEINADOS.includes(pj.peinado) ? pj.peinado : 'corto';
  const ropa = pj.ropa || {};
  // bajo una gorra o capucha el pelo se compacta, para que no se asomen picos, copete o chongo por encima
  if (ropa.gorra && CUBREN_PELO.includes(ropa.gorra.forma)) peinado = peinado === 'chongo' ? 'largo' : ['picos', 'copete', 'rizado'].includes(peinado) ? 'corto' : peinado;
  const z = ropa.zapatos || BASICA.zapatos; const pa = ropa.pantalon || BASICA.pantalon; const ca = ropa.camisa || BASICA.camisa; const gr = ropa.gorra;
  c.save(); c.translate(x, y); const s = tam / 100; c.scale(s, s);
  E(c, 0, 0, 22, 4.2, 'rgba(0,0,0,0.22)');
  peloAtras(c, peinado, pelo);
  for (const sg of [-1, 1]) R(c, sg * 6.2 - 4, -28, 8, 26, 3, piel);
  zapatos(c, z);
  // la camisa decide si cubre las piernas (vestido); se dibuja primero el pantalon para que la camisa quede encima
  const cubre = ca.forma === 'vestido' || ca.forma === 'vestidojersey';
  if (!cubre) pantalon(c, pa, pj.sexo, piel);
  camisa(c, ca, piel);
  E(c, 0, -52.5, 12.5, 3.2, 'rgba(0,0,0,0.16)'); // sombra de la barbilla sobre la ropa
  // cabeza
  for (const sg of [-1, 1]) E(c, sg * 20.4, -70, 3.4, 4.4, piel);
  cabeza(c, piel);
  peloFrente(c, peinado, pelo);
  if (['corto', 'bob', 'coleta', 'trenzas'].includes(peinado) && (!gr || gr.forma === 'mascara')) unir(c, [AHOGE], pelo); // el mechon suelto solo sin gorra (la mascara no cubre el pelo)
  cara(c, ojos, pelo, pj.sexo, piel);
  if (gr) gorra(c, gr);
  c.restore();
}

// ayudantes para personajes-calle.js
const H = { R, E, P, L, sombra, contorno, unir, tGorro, FLECO_RECTO, brazos: (c, k, piel, largo) => brazos(c, k, piel, largo) };

module.exports = { dibujar, PIELES, PELOS, OJOS, PEINADOS, PEINADO_NOMBRE, BASICA };

// ---------------- franja del perfil ----------------
const SIN_PJ = 0;
const altoFranja = (n) => (n <= 0 ? SIN_PJ : 60 + 230 * Math.ceil(n / 6));
function dibujarFranja(ctx, lista, { pad, y, pw, F: fuente, PAN, T, nombreFn }) {
  const n = lista.length; const hh = altoFranja(n);
  R(ctx, pad, y, pw, hh, 24, PAN);
  ctx.textAlign = 'left'; ctx.font = `bold 21px ${fuente}`; ctx.fillStyle = '#fff'; ctx.fillText('PERSONAJES', pad + 20, y + 34);
  const lx = pad + 20 + ctx.measureText('PERSONAJES').width + 12;
  const lin = ctx.createLinearGradient(lx, 0, pad + pw - 20, 0); lin.addColorStop(0, T.acento); lin.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = lin; ctx.fillRect(lx, y + 26, pad + pw - 20 - lx, 3);
  const cols = Math.min(6, n); const cw = (pw - 40) / 6; const tam = Math.min(190, cw * 1.15);
  lista.forEach((p, i) => {
    const fila = Math.floor(i / 6); const enFila = Math.min(6, n - fila * 6);
    const x = pad + 20 + ((6 - enFila) * cw) / 2 + (i % 6) * cw + cw / 2;
    const base = y + 52 + fila * 230;
    dibujar(ctx, p, x, base + 188, tam);
    ctx.textAlign = 'center'; ctx.font = `bold 15px ${fuente}`; ctx.fillStyle = '#fff'; ctx.fillText(nombreFn(ctx, p.nombre, cw - 6), x, base + 214);
  });
}
module.exports.altoFranja = altoFranja; module.exports.dibujarFranja = dibujarFranja;
