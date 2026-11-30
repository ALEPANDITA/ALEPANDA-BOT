// lib/personajes-arte.js — dibuja un personaje (chibi) con su ropa, solo con formas (sin imagenes).
// dibujar(ctx, pj, x, y, tam): x,y = centro de los pies; tam = alto aproximado en pixeles.
const PIELES = ['#ffe0c4', '#f5c9a0', '#e0a877', '#c68a5a', '#9a6240', '#6b4228'];
const PELOS = [['negro', '#25201f'], ['castaño', '#5a3825'], ['castaño claro', '#8a5a30'], ['rubio', '#e8c860'], ['pelirrojo', '#c4502a'], ['rosa', '#f080b0'], ['azul', '#4a78e0'], ['blanco', '#e8e8f0']];
const OJOS = ['#2a1c14', '#3a6ad8', '#2a9a5a', '#7a4a2a', '#8a4ad0'];
const PEINADOS = ['corto', 'copete', 'rapado', 'picos', 'rizado', 'largo', 'coleta', 'chongo', 'trenzas', 'bob', 'ondulado'];
const PEINADO_NOMBRE = { corto: 'Corto', copete: 'Copete', rapado: 'Rapado', picos: 'De picos', rizado: 'Rizado', largo: 'Largo', coleta: 'Coleta', chongo: 'Chongo', trenzas: 'Trenzas', bob: 'Bob', ondulado: 'Ondulado' };
const BASICA = { camisa: { forma: 'playera', a: '#eceef2', b: '#cfd3dc' }, pantalon: { forma: 'jeans', a: '#4a6a9a', b: '#34507a' }, zapatos: { forma: 'tenis', a: '#2e2e36', b: '#f4f4f6' } };

const hex = (h) => { const s = String(h).replace('#', ''); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };
function sombra(h, f) { const [r, g, b] = hex(h); const m = (v) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))); return `rgb(${m(r)},${m(g)},${m(b)})`; }
function R(c, x, y, w, h, r, fill, stroke, lw) { r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); } }
function E(c, x, y, rx, ry, fill, stroke, lw) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); } }
function P(c, pts, fill, stroke, lw) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); } }
function L(c, x1, y1, x2, y2, col, w) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = col; c.lineWidth = w || 1; c.lineCap = 'round'; c.stroke(); }
const OSC = '#1d1620';

// ---------------- pelo ----------------
function peloAtras(c, e, col) {
  const o = sombra(col, -0.25);
  if (e === 'largo') { R(c, -23, -78, 46, 56, 14, col); }
  else if (e === 'bob') { R(c, -24, -80, 48, 34, 14, col); }
  else if (e === 'ondulado') { for (let i = 0; i < 5; i++) E(c, -21 + i * 10.5, -50 + (i % 2) * 3, 8, 14, col); R(c, -22, -82, 44, 28, 10, col); }
  else if (e === 'coleta') { E(c, 22, -62, 6, 14, col, o, 1); E(c, 25, -50, 5, 9, col); }
  else if (e === 'chongo') { E(c, 0, -97, 11, 10, col, o, 1); }
  else if (e === 'trenzas') { for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) E(c, s * 22, -60 + k * 9, 5.5, 5.5, k % 2 ? sombra(col, -0.12) : col, o, 0.8); E(c, s * 22, -24, 3, 3, '#f06fa8'); } }
}
function peloFrente(c, e, col) {
  const o = sombra(col, -0.25);
  const base = () => { c.beginPath(); c.ellipse(0, -73, 21.5, 20, 0, Math.PI, 0); c.closePath(); c.fillStyle = col; c.fill(); };
  if (e === 'rapado') { c.beginPath(); c.ellipse(0, -75, 20, 14, 0, Math.PI, 0); c.closePath(); c.fillStyle = 'rgba(0,0,0,0.18)'; c.fill(); return; }
  base();
  if (e === 'copete') { E(c, 6, -92, 14, 9, col); P(c, [[-21, -74], [-4, -82], [14, -80], [21, -73]], col); }
  else if (e === 'picos') { for (let i = 0; i < 5; i++) P(c, [[-18 + i * 9, -84], [-13.5 + i * 9, -102 - (i % 2) * 5], [-9 + i * 9, -84]], col, o, 0.8); }
  else if (e === 'rizado') { for (let i = 0; i < 6; i++) E(c, -17 + i * 6.8, -90 + Math.abs(i - 2.5) * 1.5, 7.5, 7.5, col, o, 0.7); }
  else { P(c, [[-21, -72], [-14, -86], [4, -90], [21, -72], [10, -80], [-6, -78], [-16, -70]], col); }
  if (e === 'largo' || e === 'bob' || e === 'ondulado' || e === 'coleta' || e === 'chongo' || e === 'trenzas') { P(c, [[-21, -73], [-8, -86], [8, -86], [21, -73], [12, -77], [0, -81], [-12, -77]], col); }
}

// ---------------- ropa ----------------
function zapatos(c, z) {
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
function pantalon(c, p, sexo) {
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

// ---------------- personaje completo ----------------
function dibujar(c, pj, x, y, tam) {
  const piel = PIELES[(pj.piel | 0) % PIELES.length]; const pelo = PELOS[(pj.color | 0) % PELOS.length][1]; const ojos = OJOS[(pj.ojos | 0) % OJOS.length];
  const peinado = PEINADOS.includes(pj.peinado) ? pj.peinado : 'corto';
  const ropa = pj.ropa || {};
  const z = ropa.zapatos || BASICA.zapatos; const pa = ropa.pantalon || BASICA.pantalon; const ca = ropa.camisa || BASICA.camisa; const gr = ropa.gorra;
  c.save(); c.translate(x, y); const s = tam / 100; c.scale(s, s);
  E(c, 0, 0, 22, 4.2, 'rgba(0,0,0,0.22)');
  peloAtras(c, peinado, pelo);
  for (const sg of [-1, 1]) R(c, sg * 6.2 - 4, -28, 8, 26, 3, piel);
  zapatos(c, z);
  // la camisa decide si cubre las piernas (vestido); se dibuja primero el pantalon para que la camisa quede encima
  const cubre = ca.forma === 'vestido';
  if (!cubre) pantalon(c, pa, pj.sexo);
  camisa(c, ca, piel);
  if (cubre) { /* el vestido ya llega hasta las rodillas */ }
  // cabeza
  for (const sg of [-1, 1]) E(c, sg * 20.5, -70, 3.6, 4.6, piel);
  E(c, 0, -72, 21, 19.5, piel, sombra(piel, -0.18), 0.8);
  peloFrente(c, peinado, pelo);
  for (const sg of [-1, 1]) { E(c, sg * 8, -69, 2.9, 3.7, ojos); E(c, sg * 8 - 0.9, -70.4, 1, 1.2, '#ffffff'); E(c, sg * 12.5, -63, 3.6, 2.2, 'rgba(255,110,140,0.45)'); }
  c.beginPath(); c.arc(0, -64.5, 3, 0.15 * Math.PI, 0.85 * Math.PI); c.strokeStyle = OSC; c.lineWidth = 1.3; c.lineCap = 'round'; c.stroke();
  if (gr) gorra(c, gr);
  c.restore();
}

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
