// lib/hogar-art.js
// Dibuja tu hogar como imagen PNG: pared, piso, cuadros con tus fotos y los muebles en su lugar.
// Todo son formas dibujadas (sin emojis, que en un VPS saldrian como cuadritos). Usa @napi-rs/canvas.
const path = require('path');
const fs = require('fs');

const CARPETA_FUENTES = path.join(__dirname, '..', 'assets', 'fonts');
const FUENTE = 'HogarSans';
let lib = null;
function canvasLib() {
  if (lib) return lib;
  lib = require('@napi-rs/canvas');
  for (const a of ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf']) {
    try { const r = path.join(CARPETA_FUENTES, a); if (fs.existsSync(r)) lib.GlobalFonts.registerFromPath(r, FUENTE); } catch (_) { /* usa la del sistema */ }
  }
  return lib;
}

// ---- utilidades de color y formas ---------------------------------------------------------------------
function hex(h) { const s = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); }
function shade(h, f) { // f -1..1 : oscurece o aclara
  const [r, g, b] = hex(h);
  const m = (v) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}
function rr(c, x, y, w, h, r, fill, stroke, lw) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); }
}
function ell(c, x, y, rx, ry, fill, stroke, lw) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); }
}
function poly(c, pts, fill, stroke, lw) {
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); }
}
function ln(c, x1, y1, x2, y2, col, lw) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = col; c.lineWidth = lw || 1; c.lineCap = 'round'; c.stroke(); }
function estrella(c, x, y, r, col) {
  c.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; const rad = i % 2 ? r * 0.28 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  c.closePath(); c.fillStyle = col; c.fill();
}
function azar(semilla) { let s = (semilla >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function hash(t) { let h = 2166136261; for (const ch of String(t)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---- dibujo de cada mueble en un cuadro de 100x100 (el piso queda en y = 96) ---------------------------
// a = color del cuerpo, b = adorno (dorado, plata...), t = nivel (0..4)
const FORMAS = {
  sofa(c, a, b, t) {
    rr(c, 8, 26, 84, 40, 10, shade(a, -0.15)); rr(c, 0, 42, 20, 44, 9, a); rr(c, 80, 42, 20, 44, 9, a); rr(c, 12, 52, 76, 32, 7, a);
    ln(c, 50, 54, 50, 82, shade(a, -0.3), 1.5);
    if (t >= 2) for (let i = 0; i < 4; i++) { ell(c, 22 + i * 19, 40, 1.8, 1.8, b); }
    if (t >= 1) { rr(c, 14, 46, 18, 14, 4, shade(a, 0.25)); rr(c, 68, 46, 18, 14, 4, shade(a, 0.25)); }
    ln(c, 8, 27, 92, 27, t >= 3 ? b : shade(a, 0.2), t >= 3 ? 3 : 1.5);
    rr(c, 6, 86, 6, 9, 2, t >= 2 ? b : '#3a2a1c'); rr(c, 88, 86, 6, 9, 2, t >= 2 ? b : '#3a2a1c');
  },
  cama(c, a, b, t) {
    rr(c, 4, 22, 8, 74, 3, t >= 2 ? shade(b, -0.1) : '#6b4423'); rr(c, 8, 62, 86, 30, 4, t >= 2 ? shade(b, -0.1) : '#8a5a2e');
    rr(c, 10, 46, 84, 24, 6, a); rr(c, 10, 46, 84, 10, 5, shade(a, 0.25));
    rr(c, 14, 36, 26, 14, 6, '#ffffff', '#dfe3ea', 1); if (t >= 1) rr(c, 44, 36, 26, 14, 6, '#ffffff', '#dfe3ea', 1);
    if (t >= 3) { ln(c, 8, 4, 8, 30, b, 3); ln(c, 94, 4, 94, 62, b, 3); poly(c, [[8, 4], [94, 4], [60, 24], [8, 24]], 'rgba(255,216,77,0.35)', b, 1.5); }
    if (t >= 2) rr(c, 56, 56, 34, 10, 3, shade(a, -0.25));
  },
  mesa(c, a, b, t) {
    const top = t === 2 ? 'rgba(190,230,245,0.85)' : a;
    rr(c, 8, 40, 84, 11, 4, top, shade(a, -0.3), 1.5);
    const pata = t >= 3 ? b : shade(a, -0.35);
    for (const x of [14, 82]) rr(c, x, 50, 5, 44, 2, pata);
    if (t >= 1) { ln(c, 18, 74, 82, 74, shade(a, -0.35), 2); }
    ell(c, 50, 38, 12, 3.5, shade(a, 0.1)); rr(c, 44, 22, 12, 15, 4, t >= 2 ? '#ff7aa8' : '#7fb5ff'); ln(c, 50, 22, 50, 12, '#3fbf6a', 2); ell(c, 50, 11, 5, 4, '#ff5c6c');
  },
  tv(c, a, b, t) {
    if (t === 0) {
      rr(c, 12, 22, 76, 56, 8, '#8c8c8c'); rr(c, 18, 28, 52, 44, 6, '#4a5a66'); rr(c, 74, 32, 8, 36, 3, '#5c5c5c');
      ln(c, 40, 22, 28, 6, '#444', 2); ln(c, 56, 22, 70, 6, '#444', 2); rr(c, 30, 78, 40, 6, 2, '#6a6a6a');
      return;
    }
    rr(c, 6, 14, 88, 58, 4, '#0c0c10', t >= 3 ? b : '#2a2a30', 2);
    const g = c.createLinearGradient(10, 18, 90, 68); g.addColorStop(0, t >= 3 ? '#ff7ac8' : '#2f8fff'); g.addColorStop(1, t >= 3 ? '#7df9ff' : '#7df9ff');
    rr(c, 10, 18, 80, 50, 2, g);
    ell(c, 30, 30, 8, 4, 'rgba(255,255,255,0.35)'); poly(c, [[10, 68], [40, 44], [58, 60], [74, 50], [90, 68]], 'rgba(0,40,90,0.55)');
    rr(c, 40, 72, 20, 8, 2, '#1a1a20'); rr(c, 28, 80, 44, 6, 3, '#1a1a20');
  },
  planta(c, a, b, t) {
    const verde = (t >= 3) ? '#3fbf6a' : a;
    if (t === 3) { // bonsai milenario
      rr(c, 24, 80, 52, 14, 4, '#7a4a2b'); ln(c, 50, 80, 48, 50, '#5e3a1c', 7); ln(c, 48, 60, 28, 44, '#5e3a1c', 4); ln(c, 49, 56, 72, 40, '#5e3a1c', 4);
      for (const [x, y, r] of [[28, 38, 14], [50, 30, 17], [74, 36, 14], [40, 48, 12], [62, 50, 12]]) ell(c, x, y, r, r * 0.75, verde);
      ell(c, 50, 24, 9, 6, shade(verde, 0.25)); return;
    }
    const k = t === 2 ? 1.0 : 0.82;
    poly(c, [[30, 70], [70, 70], [64, 95], [36, 95]], t >= 1 ? '#b5651d' : '#c9733a'); rr(c, 28, 66, 44, 8, 3, '#9c5516');
    const hojas = t === 0 ? 3 : t === 1 ? 6 : 9;
    for (let i = 0; i < hojas; i++) {
      const ang = -Math.PI / 2 + (i - (hojas - 1) / 2) * (t === 2 ? 0.38 : 0.5);
      const largo = (t === 2 ? 52 : 38) * k;
      c.save(); c.translate(50, 68); c.rotate(ang + Math.PI / 2);
      ell(c, 0, -largo / 2, 7 * k + 2, largo / 2, i % 2 ? shade(verde, -0.15) : verde); c.restore();
    }
    if (t === 2) { ln(c, 50, 68, 50, 30, '#7a4a2b', 4); }
  },
  lampara(c, a, b, t) {
    if (t === 0) { rr(c, 42, 60, 16, 32, 6, '#b5651d'); rr(c, 32, 90, 36, 6, 3, '#7a4a2b'); poly(c, [[34, 60], [66, 60], [58, 30], [42, 30]], a); ell(c, 50, 46, 22, 24, 'rgba(255,240,170,0.18)'); return; }
    if (t === 1) { rr(c, 47, 30, 6, 62, 2, '#444'); rr(c, 34, 90, 32, 6, 3, '#333'); poly(c, [[32, 36], [68, 36], [60, 8], [40, 8]], a); ell(c, 50, 30, 30, 30, 'rgba(255,240,170,0.16)'); return; }
    if (t === 2) { // candelabro
      ln(c, 50, 0, 50, 22, b, 3); ell(c, 50, 30, 18, 6, b); poly(c, [[34, 32], [66, 32], [58, 52], [42, 52]], 'rgba(190,230,255,0.7)', b, 1.5);
      for (const x of [26, 50, 74]) { ln(c, x, 36, x, 70, b, 2); rr(c, x - 3, 62, 6, 12, 2, '#fff7d0'); ell(c, x, 58, 3, 5, '#ffb84d'); }
      ln(c, 28, 34, 22, 70, b, 2); ln(c, 72, 34, 78, 70, b, 2); ell(c, 50, 60, 36, 30, 'rgba(255,230,150,0.15)'); return;
    }
    // lampara de diamante
    ell(c, 50, 50, 46, 46, 'rgba(125,249,255,0.18)'); rr(c, 44, 78, 12, 16, 3, b); rr(c, 32, 92, 36, 5, 2, shade(b, -0.2));
    poly(c, [[50, 12], [76, 36], [50, 78], [24, 36]], 'rgba(160,245,255,0.8)', '#ffffff', 1.5); ln(c, 24, 36, 76, 36, '#ffffff', 1); ln(c, 50, 12, 38, 36, '#ffffff', 1); ln(c, 50, 12, 62, 36, '#ffffff', 1); ln(c, 38, 36, 50, 78, '#ffffff', 1); ln(c, 62, 36, 50, 78, '#ffffff', 1);
  },
  librero(c, a, b, t) {
    rr(c, 10, 6, 80, 90, 4, shade(a, -0.25)); rr(c, 14, 10, 72, 82, 2, shade(a, -0.5));
    const col = ['#d94f4f', '#4f7fd9', '#e8c15a', '#4fb36a', '#9a5fd9', '#e8e8ec'];
    const r = azar(7 + t);
    for (let fila = 0; fila < 3; fila++) {
      const y = 12 + fila * 27;
      let x = 16;
      while (x < 82) { const w = 4 + Math.floor(r() * 4); const h = 16 + Math.floor(r() * 8); rr(c, x, y + 24 - h, w, h, 1, col[Math.floor(r() * col.length)]); x += w + 1; }
      rr(c, 12, y + 24, 76, 3, 1, a);
    }
    if (t >= 3) { rr(c, 8, 4, 84, 4, 2, b); rr(c, 8, 92, 84, 4, 2, b); }
  },
  tapete(c, a, b, t) {
    ell(c, 50, 78, 48, 16, shade(a, -0.2)); ell(c, 50, 76, 44, 13, a);
    ell(c, 50, 76, 32, 9, 'rgba(0,0,0,0)', b, 2.5); ell(c, 50, 76, 18, 5, b);
    if (t >= 2) { for (let i = 0; i < 8; i++) estrella(c, 12 + i * 11, 76, 2.5, b); }
  },
  refri(c, a, b, t) {
    const dos = t >= 2;
    rr(c, 24, 6, 52, 90, 5, a, shade(a, -0.3), 1.5);
    if (t === 0) { rr(c, 28, 40, 44, 52, 4, shade(a, 0.1)); ln(c, 28, 40, 72, 40, shade(a, -0.3), 1.5); rr(c, 64, 46, 3, 14, 1, '#666'); return; }
    ln(c, 24, 36, 76, 36, shade(a, -0.3), 1.5); if (dos) ln(c, 50, 6, 50, 96, shade(a, -0.3), 1.5);
    rr(c, dos ? 44 : 64, 16, 3, 14, 1, t >= 3 ? b : '#666'); rr(c, dos ? 53 : 64, 46, 3, 20, 1, t >= 3 ? b : '#666');
    if (t >= 3) rr(c, 32, 14, 16, 10, 2, '#1a3a5a');
  },
  piano(c, a, b, t) {
    const cuerpo = t >= 2 ? (t === 3 ? 'rgba(190,230,255,0.75)' : '#17171c') : a;
    if (t === 0) { rr(c, 4, 52, 92, 20, 4, '#3a3a40'); rr(c, 8, 58, 84, 12, 1, '#fff'); for (let i = 0; i < 12; i++) rr(c, 12 + i * 6.5, 58, 4, 7, 0.5, '#111'); rr(c, 10, 72, 6, 22, 2, '#444'); rr(c, 84, 72, 6, 22, 2, '#444'); return; }
    if (t === 1) { rr(c, 10, 18, 80, 70, 5, cuerpo, '#1a1208', 1.5); rr(c, 16, 24, 68, 22, 2, shade(cuerpo, -0.25)); rr(c, 14, 60, 72, 14, 2, '#fff'); for (let i = 0; i < 10; i++) rr(c, 20 + i * 6.4, 60, 4, 8, 0.5, '#111'); rr(c, 14, 88, 8, 8, 2, '#222'); rr(c, 78, 88, 8, 8, 2, '#222'); return; }
    // piano de cola
    poly(c, [[8, 48], [70, 28], [96, 40], [92, 62], [10, 62]], cuerpo, t === 3 ? '#ffffff' : '#000', 1.5); poly(c, [[16, 44], [70, 24], [90, 34], [30, 52]], shade(t === 3 ? '#9fd8ee' : '#2a2a32', 0), null);
    rr(c, 10, 62, 82, 9, 1, '#fff'); for (let i = 0; i < 11; i++) rr(c, 14 + i * 7, 62, 4, 6, 0.5, '#111');
    rr(c, 14, 71, 5, 24, 2, t === 3 ? b : '#222'); rr(c, 80, 71, 5, 24, 2, t === 3 ? b : '#222'); rr(c, 46, 71, 5, 22, 2, t === 3 ? b : '#222');
    if (t >= 3) { estrella(c, 80, 24, 5, '#fff'); estrella(c, 20, 38, 4, '#fff'); }
  },
  acuario(c, a, b, t) {
    rr(c, 6, 82, 88, 12, 3, t >= 3 ? b : '#3a3a40'); rr(c, 8, 22, 84, 60, 4, 'rgba(160,220,255,0.45)', '#e8f6ff', 2);
    const g = c.createLinearGradient(0, 26, 0, 80); g.addColorStop(0, 'rgba(120,200,255,0.55)'); g.addColorStop(1, 'rgba(30,110,200,0.65)'); rr(c, 10, 26, 80, 54, 2, g);
    const pez = t === 0 ? 2 : t === 1 ? 4 : 6; const r = azar(11 + t);
    for (let i = 0; i < pez; i++) { const x = 18 + r() * 60; const y = 32 + r() * 34; const col = ['#ff9f43', '#ff5c6c', '#ffe94d', '#9a5fd9'][i % 4]; ell(c, x, y, 6, 3.5, col); poly(c, [[x - 5, y], [x - 11, y - 4], [x - 11, y + 4]], col); ell(c, x + 3, y - 1, 0.9, 0.9, '#000'); }
    for (const x of [18, 38, 70]) { ln(c, x, 80, x - 2, 66, '#2fbf6a', 3); ln(c, x + 4, 80, x + 6, 62, '#2fbf6a', 3); }
    if (t >= 2) { ell(c, 54, 78, 9, 5, '#ff7aa8'); ell(c, 80, 76, 6, 5, '#ffb84d'); }
    if (t >= 3) for (let i = 0; i < 5; i++) ell(c, 20 + i * 15, 76, 6, 4, ['#ff5c6c', '#ff9f43', '#e879f9', '#7df9ff', '#ffe94d'][i]);
  },
  estatua(c, a, b, t) {
    rr(c, 26, 80, 48, 16, 2, '#8b8b93'); rr(c, 22, 76, 56, 6, 2, '#a8a8b0');
    if (t === 0) { poly(c, [[32, 76], [68, 76], [62, 52], [38, 52]], a); ell(c, 50, 38, 14, 16, a); ell(c, 44, 36, 2, 2, '#444'); ell(c, 56, 36, 2, 2, '#444'); return; }
    poly(c, [[34, 76], [66, 76], [62, 44], [38, 44]], a); ell(c, 50, 30, 12, 14, a); poly(c, [[38, 44], [28, 60], [34, 62], [40, 52]], shade(a, -0.1)); poly(c, [[62, 44], [74, 28], [70, 26], [58, 40]], shade(a, -0.1));
    ell(c, 46, 28, 2, 2, shade(a, -0.4)); ell(c, 55, 28, 2, 2, shade(a, -0.4));
    if (t >= 3) { ell(c, 50, 18, 18, 6, 'rgba(255,230,120,0.35)'); estrella(c, 78, 20, 5, '#fff'); }
  },
  trofeo(c, a, b, t) {
    rr(c, 30, 84, 40, 10, 2, '#3a2a1c'); rr(c, 40, 74, 20, 12, 2, shade(a, -0.2));
    poly(c, [[28, 20], [72, 20], [66, 50], [56, 62], [56, 74], [44, 74], [44, 62], [34, 50]], a, shade(a, -0.35), 1.5);
    c.beginPath(); c.arc(26, 34, 11, Math.PI / 2, Math.PI * 1.5); c.strokeStyle = shade(a, -0.1); c.lineWidth = 4; c.stroke();
    c.beginPath(); c.arc(74, 34, 11, -Math.PI / 2, Math.PI / 2); c.stroke();
    ln(c, 36, 24, 36, 42, 'rgba(255,255,255,0.55)', 3);
    if (t >= 3) { poly(c, [[50, 28], [58, 38], [50, 50], [42, 38]], '#bff3ff', '#fff', 1); }
  },
  fuente(c, a, b, t) {
    ell(c, 50, 86, 44, 10, shade(a, -0.2)); ell(c, 50, 82, 42, 9, a); ell(c, 50, 80, 36, 6, 'rgba(120,200,255,0.8)');
    rr(c, 44, 46, 12, 36, 3, shade(a, -0.1)); ell(c, 50, 46, 24, 6, a); ell(c, 50, 45, 20, 4, 'rgba(120,200,255,0.8)');
    rr(c, 47, 22, 6, 24, 2, shade(a, -0.1));
    for (const dx of [-16, -8, 0, 8, 16]) { c.beginPath(); c.moveTo(50, 22); c.quadraticCurveTo(50 + dx * 1.2, 6, 50 + dx * 1.7, 48); c.strokeStyle = 'rgba(160,225,255,0.85)'; c.lineWidth = 2; c.stroke(); }
    if (t >= 3) { ell(c, 50, 82, 44, 11, 'rgba(0,0,0,0)', b, 2.5); }
    if (t >= 4) { for (const [x, y] of [[30, 34], [70, 40], [50, 10]]) estrella(c, x, y, 5, '#fff7a8'); }
  },
  chimenea(c, a, b, t) {
    if (t === 0) { rr(c, 26, 28, 48, 62, 5, a, '#000', 1); rr(c, 32, 46, 36, 28, 3, '#111'); ell(c, 50, 62, 8, 9, '#ff9f43'); ell(c, 50, 64, 4, 5, '#ffe94d'); rr(c, 44, 8, 12, 22, 2, '#555'); return; }
    rr(c, 8, 12, 84, 84, 4, a, shade(a, -0.4), 1.5); rr(c, 4, 8, 92, 10, 3, shade(a, 0.15));
    c.beginPath(); c.moveTo(24, 96); c.lineTo(24, 54); c.quadraticCurveTo(50, 22, 76, 54); c.lineTo(76, 96); c.closePath(); c.fillStyle = '#120c0a'; c.fill();
    const g = c.createRadialGradient(50, 88, 4, 50, 80, 30); g.addColorStop(0, '#ffe94d'); g.addColorStop(0.5, '#ff9f43'); g.addColorStop(1, 'rgba(255,60,0,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(30, 96); c.quadraticCurveTo(34, 60, 50, 52); c.quadraticCurveTo(66, 60, 70, 96); c.closePath(); c.fill();
    ln(c, 32, 92, 68, 92, '#5e3a1c', 5);
    if (t >= 3) { rr(c, 6, 10, 88, 4, 2, b); ln(c, 20, 30, 80, 30, b, 2); }
  },
  arcade(c, a, b, t) {
    poly(c, [[26, 96], [74, 96], [74, 20], [64, 6], [36, 6], [26, 20]], a, shade(a, -0.4), 1.5);
    rr(c, 32, 16, 36, 28, 3, '#0a0a12'); const g = c.createLinearGradient(32, 16, 68, 44); g.addColorStop(0, '#7df9ff'); g.addColorStop(1, '#e879f9'); rr(c, 34, 18, 32, 24, 2, g);
    rr(c, 34, 22, 6, 3, 1, '#fff'); rr(c, 44, 30, 10, 3, 1, '#fff'); rr(c, 56, 24, 6, 3, 1, '#ffe94d');
    poly(c, [[28, 52], [72, 52], [78, 62], [22, 62]], shade(a, -0.25)); ln(c, 38, 56, 38, 50, '#ddd', 2); ell(c, 38, 48, 3.5, 3.5, '#ff3b3b');
    [52, 60, 68].forEach((x, k) => ell(c, x, 57, 2.5, 2.5, ['#ffe94d', '#4fb36a', '#4f7fd9'][k]));
    rr(c, 36, 70, 28, 6, 2, '#111'); if (t >= 3) { estrella(c, 20, 14, 5, '#7df9ff'); estrella(c, 82, 22, 4, '#e879f9'); }
  },
  telescopio(c, a, b, t) {
    if (t >= 4) { // observatorio
      c.beginPath(); c.arc(50, 66, 40, Math.PI, 0); c.closePath(); c.fillStyle = '#e8e8f0'; c.fill(); c.strokeStyle = b; c.lineWidth = 3; c.stroke();
      rr(c, 44, 28, 12, 38, 1, '#0a0a20'); rr(c, 8, 66, 84, 28, 3, '#cfd3dc', b, 2); estrella(c, 24, 24, 4, '#fff'); estrella(c, 76, 14, 5, '#fff7a8'); return;
    }
    ln(c, 50, 58, 22, 96, '#555', 3); ln(c, 50, 58, 78, 96, '#555', 3); ln(c, 50, 58, 50, 96, '#555', 3);
    c.save(); c.translate(50, 56); c.rotate(-0.6); rr(c, -34, -8, 68, 14, 4, a, shade(a, -0.4), 1.5); rr(c, 28, -11, 12, 20, 3, b); rr(c, -38, -5, 10, 8, 2, '#222'); c.restore();
    if (t >= 2) estrella(c, 80, 20, 5, '#fff7a8');
  },
  jacuzzi(c, a, b, t) {
    rr(c, 4, 48, 92, 46, 12, shade(a, -0.1), shade(a, -0.4), 1.5); rr(c, 10, 44, 80, 16, 8, a);
    ell(c, 50, 52, 38, 7, 'rgba(120,210,255,0.9)'); for (const [x, y] of [[30, 50], [44, 53], [58, 49], [70, 52]]) ell(c, x, y, 2.5, 2.5, 'rgba(255,255,255,0.8)');
    if (t >= 2) for (const x of [34, 50, 66]) { c.beginPath(); c.moveTo(x, 40); c.quadraticCurveTo(x + 6, 28, x - 2, 14); c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 3; c.stroke(); }
    if (t >= 3) ln(c, 8, 47, 92, 47, b, 3);
    if (t >= 4) { for (const [x, y] of [[20, 30], [80, 26], [50, 10]]) estrella(c, x, y, 5, '#fff7a8'); }
  },
  panda(c, a, b, t) {
    const cuerpo = a; const parches = t === 2 ? '#1f8f5f' : t >= 3 ? shade(b, -0.3) : '#1a1a1a';
    const e = t >= 3 ? b : a;
    ell(c, 24, 28, 10, 10, parches); ell(c, 76, 28, 10, 10, parches);
    ell(c, 50, 68, 28, 26, t >= 3 ? e : cuerpo, shade(cuerpo, -0.25), 1.5);
    ell(c, 50, 70, 16, 17, t >= 3 ? shade(e, 0.35) : shade(cuerpo, 0.15));
    ell(c, 22, 64, 8, 14, parches); ell(c, 78, 64, 8, 14, parches);
    ell(c, 34, 90, 9, 7, parches); ell(c, 66, 90, 9, 7, parches);
    ell(c, 50, 36, 25, 22, t >= 3 ? e : cuerpo, shade(cuerpo, -0.25), 1.5);
    ell(c, 39, 36, 6, 7.5, parches); ell(c, 61, 36, 6, 7.5, parches);
    ell(c, 39, 36, 2, 2.4, '#fff'); ell(c, 61, 36, 2, 2.4, '#fff');
    ell(c, 50, 45, 4.5, 3, '#222'); c.beginPath(); c.arc(50, 47, 4, 0.2, Math.PI - 0.2); c.strokeStyle = '#222'; c.lineWidth = 1.4; c.stroke();
    if (t >= 4 || t === 3) { estrella(c, 14, 10, 4, '#fff7a8'); estrella(c, 88, 14, 3, '#fff'); }
  },
  auto(c, a, b, t) {
    if (t === 0) { // bicicleta
      for (const x of [24, 76]) { ell(c, x, 74, 18, 18, 'rgba(0,0,0,0)', '#cfd3dc', 3); ell(c, x, 74, 2, 2, '#cfd3dc'); }
      ln(c, 24, 74, 44, 46, a, 3); ln(c, 44, 46, 68, 46, a, 3); ln(c, 68, 46, 76, 74, a, 3); ln(c, 44, 46, 56, 74, a, 3); ln(c, 56, 74, 24, 74, a, 3);
      ln(c, 42, 40, 48, 40, '#e8e8f0', 4); ln(c, 66, 46, 70, 34, '#e8e8f0', 3); ln(c, 66, 34, 76, 34, '#e8e8f0', 3); return;
    }
    if (t === 1) { // moto
      for (const x of [22, 78]) { ell(c, x, 76, 15, 15, 'rgba(0,0,0,0)', '#222', 4); ell(c, x, 76, 3, 3, '#999'); }
      poly(c, [[22, 76], [40, 52], [62, 52], [78, 76], [66, 76], [56, 62], [38, 66], [34, 76]], a); rr(c, 40, 42, 24, 12, 4, shade(a, -0.3)); ln(c, 66, 52, 74, 36, '#222', 4); ln(c, 70, 36, 82, 34, '#222', 3);
      ell(c, 86, 44, 4, 3, '#ffe94d'); rr(c, 44, 62, 14, 10, 2, '#333'); return;
    }
    if (t >= 4) { // nave
      ell(c, 50, 60, 46, 16, 'rgba(125,249,255,0.18)'); ell(c, 50, 62, 40, 12, '#c9ced6', '#fff', 1.5); c.beginPath(); c.arc(50, 56, 18, Math.PI, 0); c.fillStyle = 'rgba(125,249,255,0.7)'; c.fill();
      for (const x of [24, 38, 50, 62, 76]) ell(c, x, 64, 2.5, 2.5, '#ffe94d'); poly(c, [[34, 72], [28, 90], [40, 90]], 'rgba(255,200,80,0.7)'); poly(c, [[66, 72], [60, 90], [72, 90]], 'rgba(255,200,80,0.7)'); estrella(c, 14, 22, 4, '#fff'); estrella(c, 88, 18, 5, '#fff7a8'); return;
    }
    const alto = t >= 3;
    poly(c, alto ? [[2, 78], [8, 62], [34, 56], [50, 44], [74, 50], [94, 62], [98, 78]] : [[4, 78], [8, 60], [28, 54], [40, 38], [70, 38], [84, 54], [96, 60], [98, 78]], a, shade(a, -0.35), 1.5);
    poly(c, alto ? [[38, 56], [50, 47], [70, 52], [82, 60], [38, 60]] : [[32, 54], [42, 42], [52, 42], [52, 54]], 'rgba(160,225,255,0.85)'); if (!alto) poly(c, [[56, 54], [56, 42], [68, 42], [78, 54]], 'rgba(160,225,255,0.85)');
    for (const x of [26, 76]) { ell(c, x, 78, 12, 12, '#1a1a1a'); ell(c, x, 78, 6, 6, b); }
    ell(c, 94, 66, 3, 3, '#ffe94d'); if (alto) { rr(c, 6, 66, 88, 3, 1, b); }
  },
  boveda(c, a, b, t) {
    if (t === 0) { rr(c, 14, 48, 72, 44, 4, a, shade(a, -0.4), 1.5); c.beginPath(); c.moveTo(14, 48); c.quadraticCurveTo(50, 20, 86, 48); c.closePath(); c.fillStyle = shade(a, 0.1); c.fill(); c.strokeStyle = shade(a, -0.4); c.stroke(); rr(c, 14, 54, 72, 6, 1, '#6b7078'); rr(c, 44, 52, 12, 12, 2, '#ffd84d'); ell(c, 50, 58, 2, 2, '#333'); return; }
    if (t === 1) { rr(c, 18, 14, 64, 80, 5, a, '#333', 2); rr(c, 24, 20, 52, 68, 3, shade(a, -0.15)); ell(c, 50, 54, 14, 14, '#ddd', '#555', 2); ln(c, 50, 54, 50, 44, '#c33', 2); rr(c, 66, 50, 4, 14, 1, '#555'); return; }
    if (t === 2) { rr(c, 8, 8, 84, 88, 6, a, '#333', 2.5); ell(c, 50, 52, 30, 30, shade(a, -0.2), '#222', 3); ell(c, 50, 52, 18, 18, '#ccc', '#555', 2); for (let i = 0; i < 6; i++) { const ang = (i * Math.PI) / 3; ln(c, 50, 52, 50 + Math.cos(ang) * 26, 52 + Math.sin(ang) * 26, '#888', 3); } ell(c, 50, 52, 5, 5, '#333'); return; }
    if (t >= 4) { rr(c, 4, 4, 92, 92, 6, '#1a2a4a', '#7df9ff', 3); ell(c, 50, 50, 34, 34, '#0e1a30', '#7df9ff', 3); for (let i = 0; i < 8; i++) { const ang = (i * Math.PI) / 4; ln(c, 50, 50, 50 + Math.cos(ang) * 30, 50 + Math.sin(ang) * 30, '#bff3ff', 3); } ell(c, 50, 50, 9, 9, '#ffd84d'); estrella(c, 14, 14, 5, '#fff'); estrella(c, 86, 16, 4, '#fff7a8'); return; }
    for (let i = 0; i < 5; i++) for (let j = 0; j <= i; j++) { const x = 50 + (j - i / 2) * 20; const y = 88 - i * 14; ell(c, x, y, 11, 6.5, '#e0a82e', '#8a6a10', 1); ell(c, x, y - 1.5, 8, 4, '#ffd84d'); }
    rr(c, 12, 88, 24, 8, 1, '#ffd84d', '#8a6a10', 1); rr(c, 64, 88, 24, 8, 1, '#ffd84d', '#8a6a10', 1);
  }
};

// Dibuja un objeto del catalogo en un cuadro (x, y, tam) con el piso en la parte de abajo
function dibujarMueble(c, it, x, y, tam, opciones = {}) {
  c.save();
  // sombra en el piso
  ell(c, x + tam / 2, y + tam * 0.955, tam * 0.4, tam * 0.045, 'rgba(0,0,0,0.28)');
  if (it.nivel >= 3 && !opciones.sinBrillo) {
    const g = c.createRadialGradient(x + tam / 2, y + tam / 2, tam * 0.1, x + tam / 2, y + tam / 2, tam * 0.62);
    g.addColorStop(0, it.nivel >= 4 ? 'rgba(125,249,255,0.30)' : 'rgba(255,216,77,0.20)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(x - tam * 0.2, y - tam * 0.2, tam * 1.4, tam * 1.4);
  }
  c.translate(x, y); c.scale(tam / 100, tam / 100);
  const f = FORMAS[it.forma];
  if (f) f(c, it.color, it.adorno, it.nivel);
  c.restore();
}

// ---- marcos y cuadros ----------------------------------------------------------------------------------
function pinturaPorDefecto(c, x, y, w, h, semilla) {
  const r = azar(hash(semilla));
  const cielos = [['#ffb86b', '#ff6f91'], ['#7ec8ff', '#c3a6ff'], ['#2b1b5a', '#ff7ac8'], ['#8fe3c0', '#7ec8ff']];
  const [c1, c2] = cielos[Math.floor(r() * cielos.length)];
  const g = c.createLinearGradient(x, y, x, y + h); g.addColorStop(0, c1); g.addColorStop(1, c2); c.fillStyle = g; c.fillRect(x, y, w, h);
  ell(c, x + w * (0.25 + r() * 0.5), y + h * 0.35, w * 0.12, w * 0.12, 'rgba(255,255,220,0.9)');
  c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + h * 0.7); c.quadraticCurveTo(x + w * 0.3, y + h * 0.5, x + w * 0.55, y + h * 0.72); c.quadraticCurveTo(x + w * 0.8, y + h * 0.58, x + w, y + h * 0.75); c.lineTo(x + w, y + h); c.closePath(); c.fillStyle = 'rgba(30,20,60,0.55)'; c.fill();
}

// Marco (it) con foto (imagen cargada o null)
function dibujarCuadro(c, it, x, y, w, h, imagen, semilla) {
  const [c1, c2] = it.colores;
  const grosor = Math.max(6, Math.round(Math.min(w, h) * (0.07 + it.nivel * 0.008)));
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 14; c.shadowOffsetY = 6;
  const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, c1); g.addColorStop(0.5, shade(c1, -0.25)); g.addColorStop(1, c2);
  rr(c, x, y, w, h, 4, g); c.restore();
  rr(c, x + grosor - 2, y + grosor - 2, w - grosor * 2 + 4, h - grosor * 2 + 4, 2, '#f4efe6'); // paspartu
  const ix = x + grosor + 4; const iy = y + grosor + 4; const iw = w - (grosor + 4) * 2; const ih = h - (grosor + 4) * 2;
  c.save(); c.beginPath(); c.rect(ix, iy, iw, ih); c.clip();
  if (imagen) {
    const k = Math.max(iw / imagen.width, ih / imagen.height); const dw = imagen.width * k; const dh = imagen.height * k;
    c.drawImage(imagen, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh);
  } else pinturaPorDefecto(c, ix, iy, iw, ih, semilla);
  c.restore();
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.5; c.strokeRect(ix, iy, iw, ih);
  if (it.nivel >= 4) for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) estrella(c, px, py, 8, '#ffffff');
  if (it.nivel >= 5) for (const [px, py] of [[x + w / 2, y], [x + w / 2, y + h]]) estrella(c, px, py, 7, '#fff7a8');
  if (it.nivel >= 3) { c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 1.5; c.strokeRect(x + 2, y + 2, w - 4, h - 4); }
}

// ---- fondo de la casa ----------------------------------------------------------------------------------
const W = 1280;
const H = 820;
const LINEA_PISO = 560;

function fondo(c, casa) {
  const [p1, p2] = casa.pared; const [f1, f2] = casa.piso;
  const gp = c.createLinearGradient(0, 0, 0, LINEA_PISO); gp.addColorStop(0, p1); gp.addColorStop(1, p2); c.fillStyle = gp; c.fillRect(0, 0, W, LINEA_PISO);
  const r = azar(hash(casa.id));
  switch (casa.estilo) {
    case 'franjas': for (let x = 0; x < W; x += 80) { c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x, 0, 40, LINEA_PISO); } break;
    case 'azulejo': for (let y = LINEA_PISO - 150; y < LINEA_PISO; y += 50) for (let x = 0; x < W; x += 50) { c.fillStyle = ((x + y) / 50) % 2 ? 'rgba(40,90,160,0.35)' : 'rgba(255,255,255,0.35)'; c.fillRect(x, y, 50, 50); } break;
    case 'madera': for (let x = 0; x < W; x += 64) { ln(c, x, 0, x, LINEA_PISO, 'rgba(0,0,0,0.22)', 3); for (let k = 0; k < 6; k++) ln(c, x + 8 + r() * 44, r() * LINEA_PISO, x + 8 + r() * 44, r() * LINEA_PISO, 'rgba(0,0,0,0.08)', 2); } break;
    case 'playa': { const g = c.createLinearGradient(0, 330, 0, 420); g.addColorStop(0, 'rgba(60,170,220,0.0)'); g.addColorStop(1, 'rgba(60,170,220,0.55)'); c.fillStyle = g; c.fillRect(0, 330, W, 230); for (let x = 0; x < W; x += 90) { c.beginPath(); c.arc(x + 45, 470, 45, Math.PI, 0); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 3; c.stroke(); } ell(c, 1120, 70, 46, 46, 'rgba(255,240,160,0.9)'); break; }
    case 'ladrillo': for (let y = 0; y < LINEA_PISO; y += 36) for (let x = (y / 36) % 2 ? -50 : 0; x < W; x += 100) { c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 2; c.strokeRect(x, y, 100, 36); } for (let i = 0; i < 28; i++) { c.fillStyle = 'rgba(255,230,160,0.5)'; c.fillRect(30 + i * 45, 18, 2, 2); } break;
    case 'marmol': for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(r() * W, 0); c.bezierCurveTo(r() * W, 150, r() * W, 300, r() * W, LINEA_PISO); c.strokeStyle = 'rgba(120,130,150,0.18)'; c.lineWidth = 2; c.stroke(); } break;
    case 'lujo': for (let x = 90; x < W; x += 220) { rr(c, x, 30, 130, LINEA_PISO - 120, 8, null, 'rgba(201,162,39,0.8)', 4); rr(c, x + 12, 42, 106, LINEA_PISO - 144, 6, null, 'rgba(201,162,39,0.45)', 2); } break;
    case 'castillo': for (let y = 0; y < LINEA_PISO; y += 56) for (let x = (y / 56) % 2 ? -70 : 0; x < W; x += 140) { c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 3; c.strokeRect(x, y, 140, 56); } for (const x of [60, W - 60]) { rr(c, x - 7, 190, 14, 70, 3, '#5e3a1c'); ell(c, x, 180, 12, 20, '#ff9f43'); ell(c, x, 182, 6, 12, '#ffe94d'); ell(c, x, 180, 60, 60, 'rgba(255,170,60,0.12)'); } break;
    case 'estelar': { for (let i = 0; i < 160; i++) { const s = r() * 2 + 0.6; c.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.65})`; c.fillRect(r() * W, r() * LINEA_PISO, s, s); } const g = c.createRadialGradient(W * 0.75, 120, 10, W * 0.75, 120, 360); g.addColorStop(0, 'rgba(180,140,255,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, LINEA_PISO); ell(c, 100, 90, 40, 40, 'rgba(125,249,255,0.25)'); break; }
    case 'admin': { // PARCHE-ADMIN-CASAS
      for (let x = 0; x < W; x += 160) { c.fillStyle = 'rgba(125,249,255,0.06)'; c.fillRect(x, 0, 80, LINEA_PISO); }
      const cx = W / 2; const cy = 300;
      poly(c, [[cx - 130, cy - 160], [cx + 130, cy - 160], [cx + 130, cy + 20], [cx, cy + 170], [cx - 130, cy + 20]], 'rgba(255,216,77,0.09)', 'rgba(255,216,77,0.5)', 5);
      poly(c, [[cx - 100, cy - 130], [cx + 100, cy - 130], [cx + 100, cy + 10], [cx, cy + 135], [cx - 100, cy + 10]], null, 'rgba(255,216,77,0.3)', 2);
      estrella(c, cx, cy - 5, 64, 'rgba(255,216,77,0.22)');
      for (const x of [58, W - 58]) { rr(c, x - 26, 0, 52, LINEA_PISO - 26, 0, 'rgba(255,255,255,0.07)', 'rgba(255,216,77,0.65)', 3); for (let y = 60; y < LINEA_PISO - 60; y += 90) estrella(c, x, y, 9, 'rgba(255,216,77,0.8)'); }
      for (let i = 0; i < 70; i++) { c.fillStyle = 'rgba(190,245,255,' + (0.25 + r() * 0.5) + ')'; c.fillRect(r() * W, r() * LINEA_PISO, 2, 2); }
      break;
    }
    case 'owner': { // PARCHE-ADMIN-CASAS
      const cx = W / 2; const cy = 230;
      for (let k = 0; k < 28; k++) { const a1 = (k / 28) * Math.PI * 2; const a2 = a1 + 0.12; poly(c, [[cx, cy], [cx + Math.cos(a1) * 1500, cy + Math.sin(a1) * 1500], [cx + Math.cos(a2) * 1500, cy + Math.sin(a2) * 1500]], 'rgba(255,216,77,0.07)'); }
      // corona grande de fondo
      const co = 'rgba(255,216,77,0.22)'; const cb = 'rgba(255,216,77,0.55)';
      poly(c, [[cx - 150, cy + 120], [cx - 170, cy - 60], [cx - 85, cy + 20], [cx, cy - 110], [cx + 85, cy + 20], [cx + 170, cy - 60], [cx + 150, cy + 120]], co, cb, 4);
      rr(c, cx - 150, cy + 120, 300, 28, 6, co, cb, 4);
      for (const [px, py] of [[cx - 170, cy - 60], [cx, cy - 110], [cx + 170, cy - 60]]) { c.beginPath(); c.arc(px, py - 10, 14, 0, Math.PI * 2); c.fillStyle = 'rgba(255,216,77,0.7)'; c.fill(); }
      for (const [px, py, col] of [[cx - 80, cy + 134, 'rgba(255,90,110,0.8)'], [cx, cy + 134, 'rgba(125,249,255,0.8)'], [cx + 80, cy + 134, 'rgba(255,90,110,0.8)']]) { c.beginPath(); c.arc(px, py, 8, 0, Math.PI * 2); c.fillStyle = col; c.fill(); }
      // cortinas reales
      poly(c, [[0, 0], [150, 0], [110, LINEA_PISO - 40], [0, LINEA_PISO - 40]], 'rgba(150,20,40,0.75)', 'rgba(255,216,77,0.6)', 3);
      poly(c, [[W, 0], [W - 150, 0], [W - 110, LINEA_PISO - 40], [W, LINEA_PISO - 40]], 'rgba(150,20,40,0.75)', 'rgba(255,216,77,0.6)', 3);
      for (let i = 1; i < 5; i++) { ln(c, i * 28, 0, i * 20, LINEA_PISO - 40, 'rgba(0,0,0,0.25)', 3); ln(c, W - i * 28, 0, W - i * 20, LINEA_PISO - 40, 'rgba(0,0,0,0.25)', 3); }
      break;
    }
    default: break;
  }
  // cortinas / adornos laterales
  if (casa.estilo === 'castillo') { for (const x of [150, W - 150]) { poly(c, [[x - 24, 0], [x + 24, 0], [x + 24, 150], [x, 128], [x - 24, 150]], '#a31d2e', '#6b1019', 2); estrella(c, x, 54, 9, '#ffd84d'); } }
  if (casa.estilo === 'lujo') { poly(c, [[0, 0], [90, 0], [60, LINEA_PISO - 60], [0, LINEA_PISO - 60]], 'rgba(150,30,50,0.55)'); poly(c, [[W, 0], [W - 90, 0], [W - 60, LINEA_PISO - 60], [W, LINEA_PISO - 60]], 'rgba(150,30,50,0.55)'); }
  // zocalo
  c.fillStyle = casa.zocalo; c.fillRect(0, LINEA_PISO - 26, W, 26); c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(0, LINEA_PISO - 26, W, 3);
  // piso
  const gf = c.createLinearGradient(0, LINEA_PISO, 0, H); gf.addColorStop(0, f1); gf.addColorStop(1, f2); c.fillStyle = gf; c.fillRect(0, LINEA_PISO, W, H - LINEA_PISO);
  const tablon = ['liso', 'franjas', 'madera', 'barrio', 'lujo'].includes(casa.estilo) || casa.id === 'cuartito' || casa.id === 'campo' || casa.id === 'mansion';
  if (tablon) { for (let y = LINEA_PISO + 36; y < H; y += 46) ln(c, 0, y, W, y, 'rgba(0,0,0,0.2)', 2); for (let y = LINEA_PISO, f = 0; y < H; y += 46, f++) for (let x = (f % 2) * 90; x < W; x += 180) ln(c, x, y, x, Math.min(H, y + 46), 'rgba(0,0,0,0.16)', 2); }
  else { for (let x = 0; x <= W; x += 120) { c.beginPath(); c.moveTo(x, LINEA_PISO); c.lineTo(W / 2 + (x - W / 2) * 1.9, H); c.strokeStyle = 'rgba(0,0,0,0.14)'; c.lineWidth = 2; c.stroke(); } for (let y = LINEA_PISO + 40; y < H; y += 50) ln(c, 0, y, W, y, 'rgba(0,0,0,0.14)', 2); }
  if (casa.estilo === 'estelar') { const g = c.createLinearGradient(0, LINEA_PISO, 0, H); g.addColorStop(0, 'rgba(125,249,255,0.0)'); g.addColorStop(1, 'rgba(125,249,255,0.18)'); c.fillStyle = g; c.fillRect(0, LINEA_PISO, W, H - LINEA_PISO); }
  // luz y sombras suaves
  const lg = c.createRadialGradient(W / 2, 260, 40, W / 2, 260, 760); lg.addColorStop(0, 'rgba(255,255,255,0.10)'); lg.addColorStop(1, 'rgba(0,0,0,0.30)'); c.fillStyle = lg; c.fillRect(0, 0, W, H);
}

// ---- posiciones de los espacios ----------------------------------------------------------------------
function posicionesCuadros(n) {
  const filas = n > 5 ? 2 : 1; const porFila = Math.ceil(n / filas); const lista = [];
  const w = filas === 1 ? 190 : 150; const h = filas === 1 ? 230 : 160; const hueco = 36;
  for (let i = 0; i < n; i++) {
    const fila = Math.floor(i / porFila); const col = i % porFila; const enFila = fila === filas - 1 ? n - fila * porFila : porFila;
    const total = enFila * w + (enFila - 1) * hueco; const x0 = (W - total) / 2;
    const y = filas === 1 ? 110 : 84 + fila * (h + 28);
    lista.push({ x: x0 + col * (w + hueco), y, w, h });
  }
  return lista;
}
function posicionesMuebles(n) {
  const lista = [];
  if (n <= 6) {
    const celda = (W - 100) / n; const tam = Math.min(celda * 0.96, 200);
    for (let i = 0; i < n; i++) lista.push({ x: 50 + celda * i + (celda - tam) / 2, y: 735 - tam, tam, fila: 1 });
    return lista;
  }
  const atras = Math.ceil(n / 2); const delante = n - atras;
  for (let i = 0; i < atras; i++) { const celda = (W - 100) / atras; const tam = Math.min(celda * 0.92, 150); lista.push({ x: 50 + celda * i + (celda - tam) / 2, y: 640 - tam, tam, fila: 0 }); }
  for (let i = 0; i < delante; i++) { const celda = (W - 100) / delante; const tam = Math.min(celda * 0.92, 175); lista.push({ x: 50 + celda * i + (celda - tam) / 2, y: 790 - tam, tam, fila: 1 }); }
  return lista;
}

// ---- escena completa ---------------------------------------------------------------------------------
// datos = { casa, dueno, muebles: [item|null...], cuadros: [{ marco, foto: Buffer|null }|null...], mostrarVacios }
async function dibujarHogar(datos) {
  if (!datos.estiloAntiguo) return require('./hogar-casa-muneca').dibujar(datos, { canvasLib, rr, ell, poly, ln, estrella, azar, shade, dibujarMueble, dibujarCuadro, hash, FUENTE }); // PARCHE-MUNECA
  const L = canvasLib();
  const canvas = L.createCanvas(W, H); const c = canvas.getContext('2d');
  const { casa } = datos;
  fondo(c, casa);

  // cuadros
  const pc = posicionesCuadros(casa.cuadros);
  for (let i = 0; i < casa.cuadros; i++) {
    const p = pc[i]; const e = (datos.cuadros || [])[i];
    if (e && e.marco) {
      let img = null;
      if (e.foto) { try { img = await L.loadImage(e.foto); } catch (_) { img = null; } }
      dibujarCuadro(c, e.marco, p.x, p.y, p.w, p.h, img, `${casa.id}${i}`);
    } else if (datos.mostrarVacios) {
      c.setLineDash([10, 8]); c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 3; c.strokeRect(p.x, p.y, p.w, p.h); c.setLineDash([]);
      c.fillStyle = 'rgba(255,255,255,0.7)'; c.font = `bold 22px ${FUENTE}`; c.textAlign = 'center'; c.fillText(`C${i + 1}`, p.x + p.w / 2, p.y + p.h / 2 + 8);
    }
  }
  // muebles (los de atras primero)
  const pm = posicionesMuebles(casa.muebles);
  const orden = pm.map((p, i) => i).sort((a, b) => pm[a].fila - pm[b].fila);
  for (const i of orden) {
    const p = pm[i]; const it = (datos.muebles || [])[i];
    if (it) dibujarMueble(c, it, p.x, p.y, p.tam);
    else if (datos.mostrarVacios) {
      c.setLineDash([9, 7]); c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 3; c.strokeRect(p.x + p.tam * 0.15, p.y + p.tam * 0.3, p.tam * 0.7, p.tam * 0.66); c.setLineDash([]);
      c.fillStyle = 'rgba(255,255,255,0.7)'; c.font = `bold 20px ${FUENTE}`; c.textAlign = 'center'; c.fillText(`M${i + 1}`, p.x + p.tam / 2, p.y + p.tam * 0.7);
    }
  }
  // placa con el nombre
  const titulo = String(datos.titulo || casa.nombre); const sub = String(datos.subtitulo || '');
  c.font = `bold 26px ${FUENTE}`; const tw = Math.max(c.measureText(titulo).width, (c.font = `16px ${FUENTE}`, c.measureText(sub).width)) + 56;
  rr(c, 22, 18, tw, sub ? 62 : 44, 14, 'rgba(10,10,20,0.62)', 'rgba(255,255,255,0.35)', 2);
  c.textAlign = 'left'; c.fillStyle = '#ffffff'; c.font = `bold 26px ${FUENTE}`; c.fillText(titulo, 44, sub ? 48 : 48);
  if (sub) { c.font = `16px ${FUENTE}`; c.fillStyle = 'rgba(255,255,255,0.78)'; c.fillText(sub, 44, 68); }
  return canvas.toBuffer('image/png');
}

// Hoja con todos los objetos de un tipo (para la tienda)
async function dibujarTienda(items, titulo) {
  const L = canvasLib();
  const cols = Math.min(items.length, 5); const tam = 190; const filas = Math.ceil(items.length / cols);
  const canvas = L.createCanvas(cols * tam + 40, filas * (tam + 70) + 90); const c = canvas.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, canvas.height); g.addColorStop(0, '#2a1a45'); g.addColorStop(1, '#120a22'); c.fillStyle = g; c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = '#fff'; c.font = `bold 28px ${FUENTE}`; c.textAlign = 'left'; c.fillText(titulo, 24, 46);
  items.forEach((it, i) => {
    const x = 20 + (i % cols) * tam; const y = 70 + Math.floor(i / cols) * (tam + 70);
    rr(c, x + 6, y, tam - 12, tam + 56, 14, 'rgba(255,255,255,0.07)', 'rgba(255,255,255,0.18)', 1.5);
    if (it.tipo === 'marco') dibujarCuadro(c, it, x + 36, y + 20, tam - 72, tam - 50, null, it.id); else dibujarMueble(c, it, x + 20, y + 10, tam - 40);
    c.textAlign = 'center'; c.fillStyle = '#ffe9a8'; c.font = `bold 20px ${FUENTE}`; c.fillText(`#${it.num}`, x + tam / 2, y + tam + 26);
  });
  return canvas.toBuffer('image/png');
}

module.exports = { dibujarHogar, dibujarTienda, dibujarMueble, dibujarCuadro, canvasLib, W, H };

// PARCHE-MUNECA
