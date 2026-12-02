'use strict';
// lib/personajes-calle.js — dibujo de la ropa "calle": hip hop, cuernos dorados, tactica, deportiva, etc.
// Cada funcion recibe el contexto del canvas, la prenda ({forma, a, b}) y H = ayudantes de personajes-arte.js.
// Coordenadas: pies en (0,0), cabeza centrada en (0,-72), torso de -54 a -26 (como el resto de la ropa).

const ORO = '#e9bf3a'; const ORO_OSC = '#8a6a10';
const FORMAS = {
  zapatos: new Set(['chunky', 'tactica', 'retro', 'slides', 'plataforma', 'botaalta']),
  pantalon: new Set(['baggy', 'camuflaje', 'track', 'basket', 'rotos', 'cargotac', 'faldacargo', 'faldatenis', 'leggingsdep', 'shortjean']),
  camisa: new Set(['jersey', 'oversize', 'hiphop', 'bomber', 'tactico', 'cuero', 'deportiva', 'hoodiecrop', 'topdep', 'bombercorta', 'vestidojersey', 'cuerocorto', 'anudada', 'hiphopcrop']),
  gorra: new Set(['cuernos', 'bandana', 'snapback', 'mascara', 'capucha', 'auriculares', 'casco', 'orejas'])
};

function estrella(c, x, y, r, fill) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.42 : r; const an = -Math.PI / 2 + (i * Math.PI) / 5; c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); }
  c.closePath(); c.fillStyle = fill; c.fill();
}
function brillo4(c, x, y, r, col) { // destello de 4 puntas
  c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.closePath(); c.fillStyle = col; c.fill();
}
// recorta al rectangulo (para dibujar manchas de camuflaje solo dentro de una pierna)
function conRecorte(c, x, y, w, h, fn) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); fn(); c.restore(); }
function camuflaje(c, x, y, w, h, base, mancha, mancha2) {
  const pts = [[0.2, 0.15, 3.4, 2.2], [0.75, 0.3, 3, 2.4], [0.35, 0.5, 3.6, 2], [0.85, 0.7, 2.8, 2.2], [0.15, 0.82, 3, 2], [0.55, 0.9, 3.2, 2.2], [0.6, 0.06, 2.4, 1.8]];
  conRecorte(c, x, y, w, h, () => pts.forEach(([fx, fy, rx, ry], i) => { c.beginPath(); c.ellipse(x + fx * w, y + fy * h, rx, ry, (i % 3) * 0.6, 0, Math.PI * 2); c.fillStyle = i % 2 ? mancha2 : mancha; c.fill(); }));
}

// ------------------------------------------------------------------ zapatos
function zapatos(c, z, H) {
  const { R, E, P, L, sombra } = H; const f = z.forma; const a = z.a; const b = z.b;
  for (const s of [-1, 1]) {
    const x = s * 7;
    if (f === 'chunky') {
      R(c, x - 8.5, -11, 17, 11, 5, a); R(c, x - 9.8, -5, 19.6, 5.4, 2.7, b); R(c, x - 3.2, -14, 6.4, 5.5, 2.4, sombra(a, 0.1));
      L(c, x - 3, -10, x + 3, -10, b, 1.2); L(c, x - 3, -7.6, x + 3, -7.6, b, 1.2); P(c, [[x - 7.5, -9.5], [x - 1, -6], [x - 7.5, -6.2]], b);
    } else if (f === 'tactica') {
      R(c, x - 6.8, -19, 13.6, 19, 3, a); R(c, x - 8, -3.4, 16, 3.4, 1.5, '#15151a'); E(c, x + s * 2.2, -6, 6, 4.4, sombra(a, -0.15));
      for (const y of [-16, -12.5, -9]) L(c, x - 3.8, y, x + 3.8, y, b, 1.1);
      R(c, x - 6.8, -19, 13.6, 3, 1.2, sombra(a, -0.25)); E(c, x, -17.6, 1.5, 1.5, b);
    } else if (f === 'retro') {
      R(c, x - 7.2, -15.5, 14.4, 15.5, 4, a); E(c, x + s * 2.4, -4.3, 5.8, 4, '#f4f4f6'); R(c, x - 8.4, -3.6, 16.8, 3.6, 1.8, '#f4f4f6');
      P(c, [[x - 6.5, -9], [x + 6.5, -13.2], [x + 6.5, -8.6], [x - 3.8, -5.4]], b); R(c, x - 7.2, -15.5, 14.4, 2.6, 1.2, sombra(a, -0.22));
      for (const y of [-13, -10.6]) L(c, x - 2.6, y, x + 2.6, y, '#f4f4f6', 0.9);
    } else if (f === 'slides') { // chanclas con calcetines
      R(c, x - 5.6, -10.5, 11.2, 10.5, 3, '#f4f4f6'); L(c, x - 5.4, -8, x + 5.4, -8, b, 1.2); L(c, x - 5.4, -5.6, x + 5.4, -5.6, b, 1.2);
      R(c, x - 8, -4.4, 16, 4.4, 2.2, a); R(c, x - 6.6, -8.6, 13.2, 4.6, 2.3, a); L(c, x - 3, -6.3, x + 3, -6.3, b, 1);
    } else if (f === 'plataforma') {
      R(c, x - 6.2, -18, 12.4, 18, 3, a); R(c, x - 8.4, -7, 16.8, 7, 2.5, '#17171c'); R(c, x - 8.4, -7, 16.8, 2, 1, b);
      for (const y of [-14.5, -11]) L(c, x - 4, y, x + 4, y, b, 1.1); R(c, x - 6.2, -18, 12.4, 2.6, 1.2, sombra(a, -0.22));
    } else if (f === 'botaalta') {
      R(c, x - 6.4, -25, 12.8, 25, 3.2, a); R(c, x - 7.2, -4, 14.4, 4, 1.6, sombra(a, -0.4)); R(c, x - 7, -25, 14, 3.4, 1.4, b);
      L(c, x, -21, x, -6, sombra(a, 0.18), 1.2); E(c, x, -12, 1.5, 1.5, b);
    }
  }
}

// ------------------------------------------------------------------ pantalones y faldas
function piernas(c, H, a, ancho, y0, largo, sep = 6.2) {
  const { R } = H;
  for (const s of [-1, 1]) R(c, s * sep - ancho / 2, y0, ancho, largo, 2.5, a);
  R(c, -13, -32, 26, 8, 3, a);
}
function pantalon(c, p, H, piel) {
  const { R, E, P, L, sombra } = H; const f = p.forma; const a = p.a; const b = p.b; const o = sombra(a, -0.3);
  if (f === 'baggy') {
    piernas(c, H, a, 12.6, -30, 29.5, 6.8); L(c, 0, -26, 0, -2, o, 1); R(c, -13, -33, 26, 3, 1, b);
    for (const s of [-1, 1]) { L(c, s * 6.8 - 3, -24, s * 6.8 - 3, -4, sombra(a, 0.12), 1); R(c, s * 6.8 - 6.4, -6, 12.8, 2.4, 1, o); E(c, s * 6.8 + s * 1.4, -22, 2.6, 1.8, o); }
  } else if (f === 'camuflaje') {
    piernas(c, H, a, 9.6, -30, 26);
    for (const s of [-1, 1]) camuflaje(c, s * 6.2 - 4.8, -30, 9.6, 26, a, b, sombra(a, -0.32));
    camuflaje(c, -13, -32, 26, 8, a, b, sombra(a, -0.32)); L(c, 0, -26, 0, -4, o, 1);
    for (const s of [-1, 1]) { R(c, s * 6.2 - 3.4, -21, 7, 8, 1.5, null, o, 0.8); R(c, s * 6.2 - 3.4, -21, 7, 3, 1.2, o); }
    R(c, -13, -32, 26, 2.6, 1, sombra(a, -0.4));
  } else if (f === 'track') {
    piernas(c, H, a, 9, -30, 26); L(c, 0, -26, 0, -4, o, 1);
    for (const s of [-1, 1]) { L(c, s * 6.2 + s * 3.4, -29, s * 6.2 + s * 3.4, -5, b, 1.7); R(c, s * 6.2 - 4.8, -8, 9.6, 4.6, 2, sombra(a, -0.15)); }
    R(c, -13, -32, 26, 3.4, 1.4, b); L(c, -2, -29, -3, -23, '#f4f4f6', 0.9); L(c, 2, -29, 3, -23, '#f4f4f6', 0.9);
  } else if (f === 'basket') {
    for (const s of [-1, 1]) R(c, s * 6.4 - 5.8, -31, 11.6, 20, 2.2, a);
    R(c, -13.5, -32, 27, 6, 3, a); L(c, 0, -26, 0, -12, o, 1);
    for (const s of [-1, 1]) { L(c, s * 6.4 + s * 5.4, -30, s * 6.4 + s * 5.4, -12.6, b, 1.9); R(c, s * 6.4 - 5.8, -13, 11.6, 2.4, 1, b); }
    R(c, -13.5, -32, 27, 3.2, 1.4, b);
  } else if (f === 'rotos') {
    piernas(c, H, a, 9.2, -30, 26); L(c, 0, -26, 0, -4, o, 1); R(c, -13, -32, 26, 3, 1, sombra(a, -0.2));
    for (const s of [-1, 1]) {
      const cx = s * 6.2;
      R(c, cx - 3.4, -19.5, 6.6, 4.2, 1.5, piel); for (const dx of [-2, 0.2, 2.2]) L(c, cx + dx, -19.4, cx + dx + 0.5, -15.4, '#f4f4f6', 0.7);
      R(c, cx - 3.6, -11.2, 5.6, 2.6, 1.2, piel); L(c, cx - 2.4, -11, cx - 1.8, -8.6, '#f4f4f6', 0.7);
      L(c, cx - 3.5, -27, cx - 3.5, -5, sombra(a, 0.14), 0.9);
    }
  } else if (f === 'cargotac') {
    piernas(c, H, a, 9.8, -30, 26); L(c, 0, -26, 0, -4, o, 1);
    for (const s of [-1, 1]) {
      const cx = s * 6.2;
      R(c, cx - 4, -24, 8, 7.6, 1.6, sombra(a, 0.12), o, 0.8); L(c, cx - 4, -21.4, cx + 4, -21.4, b, 1);
      R(c, cx - 3.6, -14.6, 7.2, 5.4, 2.4, b); L(c, cx, -30, cx, -25, b, 1.2); R(c, cx - 4.8, -6, 9.6, 3, 1, '#15151a');
    }
    R(c, -13, -32, 26, 4, 1.4, '#15151a'); R(c, -2.6, -32, 5.2, 4, 1, b); L(c, -13, -29.5, 13, -29.5, b, 0.9);
  } else if (f === 'faldacargo') {
    P(c, [[-12, -32], [12, -32], [16.5, -16], [-16.5, -16]], a, o, 0.9); R(c, -13, -33, 26, 4.2, 2, b);
    for (const s of [-1, 1]) { R(c, s * 8.6 - 3.9, -27, 7.8, 7.4, 1.5, sombra(a, 0.13), o, 0.8); L(c, s * 8.6 - 3.9, -24.6, s * 8.6 + 3.9, -24.6, o, 0.8); }
    R(c, -2.6, -33, 5.2, 4.2, 1, '#f1d56a', ORO_OSC, 0.7); L(c, -16.2, -16.6, 16.2, -16.6, sombra(a, -0.3), 1.2);
  } else if (f === 'faldatenis') {
    P(c, [[-12, -32], [12, -32], [17.5, -18], [-17.5, -18]], a, o, 0.9); R(c, -13, -33, 26, 4, 2, b);
    for (let i = -3; i <= 3; i++) L(c, i * 3.4, -29, i * 5.2, -18.4, sombra(a, -0.25), 0.8);
    R(c, -17.5, -20, 35, 2.4, 0, b); // ribete
  } else if (f === 'leggingsdep') {
    piernas(c, H, a, 7.8, -30, 26); L(c, 0, -26, 0, -4, o, 0.8);
    for (const s of [-1, 1]) L(c, s * 6.2 + s * 3.4, -29, s * 6.2 + s * 3.4, -5, b, 1.5);
    R(c, -13, -32, 26, 4.2, 1.6, b);
  } else if (f === 'shortjean') {
    for (const s of [-1, 1]) R(c, s * 6.4 - 5.2, -31, 10.4, 12.5, 2, a);
    R(c, -13, -32, 26, 6, 3, a); L(c, 0, -26, 0, -19, o, 1); R(c, -13, -32, 26, 3, 1, b);
    for (const s of [-1, 1]) { for (let k = -3; k <= 3; k++) L(c, s * 6.4 + k * 1.4, -19.3, s * 6.4 + k * 1.4 + 0.3, -17.8, '#f4f4f6', 0.7); R(c, s * 9.4 - 2, -27, 4, 4.6, 1, sombra(a, 0.14), o, 0.6); }
  }
}

// ------------------------------------------------------------------ camisas, chamarras y vestidos
function cadena(c, H, y0 = -55) {
  const { E } = H;
  c.save();
  c.beginPath(); c.moveTo(-6.2, y0); c.quadraticCurveTo(0, y0 + 17, 6.2, y0); c.strokeStyle = ORO_OSC; c.lineWidth = 2.6; c.lineCap = 'round'; c.stroke();
  c.beginPath(); c.moveTo(-6.2, y0); c.quadraticCurveTo(0, y0 + 17, 6.2, y0); c.strokeStyle = ORO; c.lineWidth = 1.7; c.setLineDash([1.7, 1.1]); c.stroke(); c.setLineDash([]);
  c.restore();
  E(c, 0, y0 + 14, 3.8, 3.8, ORO, ORO_OSC, 0.9); E(c, 0, y0 + 14, 1.7, 1.7, ORO_OSC); E(c, -1.1, y0 + 12.9, 0.8, 0.8, 'rgba(255,255,255,0.85)');
}
function calavera(c, H, x, y, col, fondo) {
  const { E, R } = H;
  E(c, x, y, 5.2, 4.6, col); R(c, x - 2.7, y + 2.6, 5.4, 4, 1.2, col);
  E(c, x - 2, y - 0.4, 1.3, 1.5, fondo); E(c, x + 2, y - 0.4, 1.3, 1.5, fondo);
  for (const dx of [-1.4, 0, 1.4]) { c.beginPath(); c.moveTo(x + dx, y + 3.2); c.lineTo(x + dx, y + 6.2); c.strokeStyle = fondo; c.lineWidth = 0.5; c.stroke(); }
}
function solapas(c, H, col, y0 = -54) {
  const { P, sombra } = H; const cl = sombra(col, 0.16);
  P(c, [[-13, y0], [-3.4, y0], [0.6, y0 + 8.5], [-4.6, y0 + 15]], cl); P(c, [[13, y0], [3.4, y0], [-0.6, y0 + 8.5], [4.6, y0 + 15]], cl);
}
function camisa(c, k, piel, H) {
  const { R, E, P, L, sombra, brazos } = H; const f = k.forma; const a = k.a; const b = k.b; const o = sombra(a, -0.28);
  if (f === 'jersey' || f === 'vestidojersey') {
    brazos(c, k, piel, 'nada');
    const largo = f === 'vestidojersey';
    const cuerpo = largo ? [[-9.5, -55], [-3.4, -55], [0, -50], [3.4, -55], [9.5, -55], [9.5, -47], [13, -42], [14, -32], [18.5, -14], [-18.5, -14], [-14, -32], [-13, -42], [-9.5, -47]]
      : [[-9.5, -55], [-3.4, -55], [0, -50], [3.4, -55], [9.5, -55], [9.5, -47], [13, -42], [13, -26], [-13, -26], [-13, -42], [-9.5, -47]];
    P(c, cuerpo, a, o, 0.9);
    L(c, -9.5, -55, -9.5, -47, b, 1.6); L(c, 9.5, -55, 9.5, -47, b, 1.6); L(c, -9.5, -47, -13, -42, b, 1.6); L(c, 9.5, -47, 13, -42, b, 1.6);
    c.beginPath(); c.moveTo(-3.4, -55); c.lineTo(0, -50); c.lineTo(3.4, -55); c.strokeStyle = b; c.lineWidth = 1.5; c.lineJoin = 'round'; c.stroke();
    L(c, largo ? -18.5 : -13, largo ? -14.6 : -26.6, largo ? 18.5 : 13, largo ? -14.6 : -26.6, b, 2);
    c.fillStyle = b; c.font = 'bold 12px HogarSans, sans-serif'; c.textAlign = 'center'; c.fillText('23', 0, -35.2);
    return largo ? 'cubre' : null;
  }
  if (f === 'oversize' || f === 'hiphop') {
    brazos(c, k, piel, 'nada');
    P(c, [[-15.5, -54], [-7, -55.5], [0, -52], [7, -55.5], [15.5, -54], [16.4, -24.5], [-16.4, -24.5]], a, o, 0.9);
    for (const s of [-1, 1]) { P(c, [[s * 13.5, -54], [s * 21.8, -50], [s * 22.5, -39], [s * 14.5, -41]], a, o, 0.9); L(c, s * 14.2, -40.6, s * 22.2, -38.6, o, 1); }
    R(c, -5, -55.6, 10, 3.4, 1.6, sombra(a, -0.18));
    if (f === 'oversize') calavera(c, H, 0, -42, b, a); else { R(c, -16.2, -29.5, 32.4, 3.2, 0, b); L(c, -15, -27.6, 15, -27.6, o, 0.6); cadena(c, H); }
    return null;
  }
  if (f === 'bomber' || f === 'bombercorta') {
    brazos(c, k, piel, 'largo'); const crop = f === 'bombercorta';
    if (crop) R(c, -12.5, -42, 25, 16, 4, piel);
    R(c, -13, -54, 26, crop ? 17 : 28, 5, a);
    R(c, -7.6, -56.4, 15.2, 5.2, 2.6, b); L(c, 0, -52, 0, crop ? -37.6 : -29, sombra(a, -0.3), 1.1);
    R(c, -13, crop ? -40.4 : -30, 26, 3.8, 2, b); for (const s of [-1, 1]) { R(c, s * 16.5 - 4.4, -33, 8.8, 3.6, 1.4, b); L(c, s * 19.4, -50, s * 19.4, -36, b, 1.2); }
    if (!crop) { R(c, -11, -41, 5.6, 1.6, 0.8, sombra(a, -0.35)); R(c, 5.4, -41, 5.6, 1.6, 0.8, sombra(a, -0.35)); }
    return null;
  }
  if (f === 'tactico') {
    brazos(c, { a: b }, piel, 'largo'); R(c, -13, -54, 26, 28, 5, b);
    P(c, [[-13, -53], [-4.4, -53], [-3.4, -26.6], [-13, -26.6]], a, sombra(a, -0.4), 0.9); P(c, [[13, -53], [4.4, -53], [3.4, -26.6], [13, -26.6]], a, sombra(a, -0.4), 0.9);
    for (const s of [-1, 1]) { R(c, s * 8.4 - 3.4, -43, 6.8, 7.4, 1.4, sombra(a, -0.2), sombra(a, -0.5), 0.8); L(c, s * 8.4 - 3.4, -40.6, s * 8.4 + 3.4, -40.6, sombra(a, -0.5), 0.8); R(c, s * 8.4 - 3.2, -33.4, 6.4, 5.4, 1.2, sombra(a, -0.2), sombra(a, -0.5), 0.8); L(c, s * 11, -53, s * 11, -46, sombra(a, -0.5), 1.4); }
    L(c, 0, -54, 0, -26.6, sombra(b, 0.35), 1); R(c, -13, -30.6, 26, 3.6, 1.4, '#15151a');
    return null;
  }
  if (f === 'cuero' || f === 'cuerocorto') {
    brazos(c, k, piel, 'largo'); const crop = f === 'cuerocorto';
    if (crop) { R(c, -12.5, -42, 25, 16, 4, piel); }
    R(c, -13, -54, 26, crop ? 19 : 28, 5, a);
    P(c, [[-4.2, -54], [4.2, -54], [0, -46]], '#f4f4f6', sombra(a, -0.2), 0.7);
    solapas(c, H, a); L(c, 2.4, -46, 5.4, crop ? -36 : -27, b, 1.2); E(c, 5.4, crop ? -36 : -27, 1, 1, b);
    for (const s of [-1, 1]) { E(c, s * 11, -52, 0.9, 0.9, b); E(c, s * 14.6, -51.4, 0.9, 0.9, b); L(c, s * 16.5 - s * 4, -43, s * 16.5 + s * 4, -43, sombra(a, 0.2), 0.8); R(c, s * 16.5 - 4.4, -33, 8.8, 3, 1.2, sombra(a, -0.2)); }
    if (!crop) { R(c, -13, -30.6, 26, 3.2, 1.2, sombra(a, -0.15)); R(c, -2.4, -30.6, 4.8, 3.2, 0.8, b); }
    return null;
  }
  if (f === 'deportiva') {
    brazos(c, k, piel, 'largo'); R(c, -13, -54, 26, 28, 5, a);
    R(c, -7.2, -56.6, 14.4, 5.6, 2.8, sombra(a, -0.12)); L(c, 0, -52, 0, -27, sombra(a, -0.35), 1.2);
    for (const s of [-1, 1]) { L(c, s * 19.3, -51, s * 19.3, -34, b, 1.9); L(c, s * 12.6, -52, s * 12.6, -27, b, 1.4); R(c, s * 16.5 - 4.2, -33, 8.4, 2.8, 1, sombra(a, -0.2)); }
    R(c, -13, -29.6, 26, 3, 1.2, b); E(c, 1.6, -49.5, 0.8, 0.8, sombra(a, -0.4));
    return null;
  }
  if (f === 'hoodiecrop') {
    brazos(c, k, piel, 'largo'); R(c, -12.5, -42, 25, 16, 4, piel); R(c, -13, -54, 26, 17, 5, a);
    R(c, -10, -57.4, 20, 8.4, 4.2, sombra(a, -0.13)); L(c, -2.4, -52, -2.4, -45, b, 1.1); L(c, 2.4, -52, 2.4, -45, b, 1.1); E(c, -2.4, -44.6, 1, 1, b); E(c, 2.4, -44.6, 1, 1, b);
    R(c, -13, -40.4, 26, 3.6, 2, sombra(a, -0.2)); for (const s of [-1, 1]) R(c, s * 16.5 - 4.4, -33, 8.8, 3, 1.2, sombra(a, -0.2));
    return null;
  }
  if (f === 'topdep') {
    brazos(c, k, piel, 'nada'); R(c, -13, -54, 26, 26, 5, piel);
    P(c, [[-9.6, -47.6], [9.6, -47.6], [10.6, -41], [-10.6, -41]], a, o, 0.9);
    for (const s of [-1, 1]) { L(c, s * 6.4, -47.6, s * 7.6, -54.6, a, 3); L(c, s * 6.4, -47.6, s * 7.6, -54.6, o, 0.5); }
    R(c, -10.8, -42.2, 21.6, 2.4, 1.1, b); E(c, 0, -45, 1.1, 1.1, b);
    return null;
  }
  if (f === 'anudada' || f === 'hiphopcrop') {
    brazos(c, k, piel, 'corto'); R(c, -12.5, -42, 25, 16, 4, piel); R(c, -13, -54, 26, 17, 5, a);
    if (f === 'anudada') { P(c, [[3.4, -38], [10.4, -33.4], [8.2, -31], [2.4, -34.8]], a, o, 0.8); E(c, 4.6, -36.4, 2.6, 2.2, sombra(a, -0.2)); R(c, -13, -38.4, 26, 1.6, 1, o); E(c, -5, -46, 2, 2, b); E(c, 5, -44.6, 1.4, 1.4, b); }
    else { R(c, -13, -40, 26, 2.8, 0, b); cadena(c, H); }
    return null;
  }
  return null;
}

// ------------------------------------------------------------------ gorras, cuernos y mascaras
const horn = (sg) => (c) => {
  c.beginPath(); c.moveTo(sg * 5.4, -90.5); c.bezierCurveTo(sg * 6.6, -101, sg * 12, -108.4, sg * 23.6, -112.4);
  c.bezierCurveTo(sg * 18.6, -103.8, sg * 17.6, -97, sg * 17.4, -88.4); c.closePath();
};
function gorra(c, g, H) {
  const { R, E, P, L, sombra, unir, tGorro, FLECO_RECTO, contorno } = H; const f = g.forma; const a = g.a; const b = g.b; const o = sombra(a, -0.3);
  if (f === 'cuernos') {
    unir(c, [horn(-1), horn(1)], a, [-24, -112, 24, -88], 'diag');
    for (const s of [-1, 1]) {
      for (const [t, w] of [[0.28, 5.4], [0.52, 4.4], [0.76, 3.2]]) { // aros de los cuernos
        const px = s * (6 + 15.6 * t); const py = -90.5 - 21 * t;
        L(c, px - s * 0.6, py + 1, px + s * (w - 1.4), py - 2.4, b, 1.2);
      }
    }
    if (g.a === '#e9bf3a') { brillo4(c, -19.4, -106, 3.4, 'rgba(255,255,255,0.9)'); brillo4(c, 21, -100.6, 2.2, 'rgba(255,255,255,0.8)'); }
    return;
  }
  if (f === 'bandana') {
    unir(c, [tGorro((cx) => { cx.lineTo(21.4, -74); cx.bezierCurveTo(10, -79.4, -10, -79.4, -21.4, -74); cx.lineTo(-22.6, -66); })], a);
    unir(c, [(cx) => { cx.beginPath(); cx.moveTo(19, -77); cx.lineTo(30.4, -70.6); cx.lineTo(27.6, -66.6); cx.lineTo(22, -73); cx.closePath(); }, (cx) => { cx.beginPath(); cx.moveTo(19.6, -78); cx.lineTo(29, -78.4); cx.lineTo(29.6, -73.6); cx.lineTo(22, -75); cx.closePath(); }], a);
    for (const [x, y] of [[-12, -86], [-4, -90], [5, -88], [13, -83], [-16, -79], [0, -82]]) E(c, x, y, 1.5, 1.5, b);
    L(c, -21.4, -74, 21.4, -74, b, 1.2); return;
  }
  if (f === 'snapback') {
    unir(c, [tGorro(FLECO_RECTO)], a);
    P(c, [[-5, -79.6], [27, -81], [32.4, -76.2], [-5, -75.2]], b, sombra(b, -0.5), 0.9);
    L(c, 0, -94.4, 0, -80, o, 0.9); L(c, -14, -91, -16, -80, o, 0.7); L(c, 14, -91, 16, -80, o, 0.7); E(c, 0, -95, 1.7, 1.7, b);
    estrella(c, -7.4, -86.4, 3.2, ORO); return;
  }
  if (f === 'mascara') {
    c.beginPath(); c.moveTo(-19.6, -62.6); c.quadraticCurveTo(0, -65.6, 19.6, -62.6); c.lineTo(15.6, -52); c.quadraticCurveTo(0, -44, -15.6, -52); c.closePath();
    c.fillStyle = a; c.fill(); c.strokeStyle = contorno(a); c.lineWidth = 1; c.lineJoin = 'round'; c.stroke();
    P(c, [[-1.5, -61.4], [1.5, -61.4], [0, -58.8]], b); R(c, -8.6, -57.4, 17.2, 3.4, 1, b);
    for (let i = -3; i <= 3; i++) L(c, i * 2.4, -57.4, i * 2.4, -54, a, 0.7);
    R(c, -7, -53.6, 14, 2.4, 1, b); for (let i = -2; i <= 2; i++) L(c, i * 2.8, -53.6, i * 2.8, -51.2, a, 0.7);
    return;
  }
  if (f === 'capucha') {
    c.beginPath(); c.ellipse(0, -74, 26.4, 25.4, 0, 0, Math.PI * 2); c.ellipse(0, -70.4, 18.8, 17.6, 0, 0, Math.PI * 2);
    const gr = c.createLinearGradient(-26, -98, 26, -50); gr.addColorStop(0, sombra(a, 0.16)); gr.addColorStop(0.55, a); gr.addColorStop(1, sombra(a, -0.16));
    c.fillStyle = gr; c.fill('evenodd'); c.strokeStyle = contorno(a); c.lineWidth = 1; c.stroke();
    c.beginPath(); c.ellipse(0, -70.4, 18.8, 17.6, 0, Math.PI * 0.04, Math.PI * 0.96); c.strokeStyle = sombra(a, -0.3); c.lineWidth = 1.2; c.stroke();
    L(c, -17, -57, -18, -48, b, 1.2); L(c, 17, -57, 18, -48, b, 1.2); E(c, -18, -47, 1.3, 1.3, b); E(c, 18, -47, 1.3, 1.3, b); return;
  }
  if (f === 'auriculares') {
    c.beginPath(); c.arc(0, -73, 23.6, Math.PI * 1.06, Math.PI * 1.94); c.strokeStyle = sombra(a, -0.5); c.lineWidth = 5.4; c.lineCap = 'round'; c.stroke();
    c.beginPath(); c.arc(0, -73, 23.6, Math.PI * 1.06, Math.PI * 1.94); c.strokeStyle = a; c.lineWidth = 3.4; c.stroke();
    for (const s of [-1, 1]) { R(c, s * 23.4 - 4.6, -78, 9.2, 15.6, 4.2, b); E(c, s * 24, -70.2, 2.4, 4.6, a); }
    return;
  }
  if (f === 'casco') {
    c.beginPath(); c.ellipse(0, -77, 23.8, 19.6, 0, Math.PI, 0); c.closePath();
    const gr = c.createLinearGradient(-24, -96, 24, -76); gr.addColorStop(0, sombra(a, 0.16)); gr.addColorStop(0.55, a); gr.addColorStop(1, sombra(a, -0.18)); c.fillStyle = gr; c.fill(); c.strokeStyle = contorno(a); c.lineWidth = 1; c.stroke();
    R(c, -24.8, -80.4, 49.6, 4.6, 2.2, sombra(a, -0.22)); L(c, 0, -96.4, 0, -80.6, sombra(a, -0.3), 1);
    R(c, -23.6, -88, 47.2, 3.2, 1.2, '#1b1b20'); R(c, -11, -94, 22, 9, 4.4, '#23262e', '#0e0f12', 0.9);
    c.save(); c.globalAlpha = 0.85; R(c, -9, -92.4, 18, 6, 3, b); c.restore(); L(c, -6, -91.6, -2, -91.6, 'rgba(255,255,255,0.7)', 1.1); return;
  }
  if (f === 'orejas') {
    c.beginPath(); c.arc(0, -73, 21.8, Math.PI * 1.08, Math.PI * 1.92); c.strokeStyle = sombra(a, -0.5); c.lineWidth = 3.8; c.lineCap = 'round'; c.stroke();
    c.beginPath(); c.arc(0, -73, 21.8, Math.PI * 1.08, Math.PI * 1.92); c.strokeStyle = a; c.lineWidth = 2.2; c.stroke();
    for (const s of [-1, 1]) { P(c, [[s * 20, -83.6], [s * 17, -106], [s * 5, -92.4]], a); P(c, [[s * 17.4, -88], [s * 15.8, -100.4], [s * 8.6, -92.8]], b, null); }
  }
}

module.exports = { FORMAS, zapatos, pantalon, camisa, gorra };
