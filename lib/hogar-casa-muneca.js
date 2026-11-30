// lib/hogar-casa-muneca.js
// Dibuja la casa como casa de muñecas: corte transversal con pisos, techo y habitaciones separadas.
const HB = require('./hogar-habitaciones');

function hex(h) { const s = String(h).replace('#', ''); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); }
function mezcla(a, b, t) { const A = hex(a); const B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; }

const ESTILOS_OSCUROS = new Set(['estelar', 'castillo', 'ladrillo', 'admin', 'owner']);
const TINTE = { cocina: '#f2e6c8', bano: '#bfe3f0', recamara: '#e8d0e8', estudio: '#c9b08a', juegos: '#ffd0a0', terraza: '#9fd6ff', garage: '#b8bcc4' };

async function dibujar(datos, A) {
  const { canvasLib, rr, ell, poly, ln, estrella, azar, shade, dibujarMueble, dibujarCuadro, hash, FUENTE } = A;
  const L = canvasLib();
  const casa = datos.casa;
  const solo = !!datos.soloHab; // PARCHE-ZOOM: dibuja una sola habitacion en grande
  const plan = solo ? { pisos: [[{ ...datos.soloHab, w: 1 }]] } : HB.plano(casa.n);
  const F = plan.pisos.length;
  const hF = solo ? 1000 : F === 1 ? 500 : F === 2 ? 430 : 380;           // alto de cada piso
  const CW = solo ? 1600 : 1800; const TECHO = solo ? 0 : (casa.estilo === 'castillo' || casa.estilo === 'owner') ? 340 : 200; const BASE = solo ? 0 : 130; const ARRIBA = solo ? 0 : casa.estilo === 'owner' ? 150 : 40;
  const CH = ARRIBA + TECHO + hF * F + BASE;
  const canvas = L.createCanvas(CW, CH); const c = canvas.getContext('2d');
  const oscuro = ESTILOS_OSCUROS.has(casa.estilo);
  const r = azar(hash(casa.id));

  const bx = solo ? 0 : 130; const bw = CW - bx * 2;                      // cuerpo de la casa
  const byBase = CH - BASE; const byTop = byBase - hF * F;       // y del suelo y del techo del ultimo piso

  // ---------- exterior: cielo y suelo
  const cielo = c.createLinearGradient(0, 0, 0, CH);
  if (oscuro) { cielo.addColorStop(0, '#0a0620'); cielo.addColorStop(1, '#2a1a58'); } else { cielo.addColorStop(0, '#8fd0ff'); cielo.addColorStop(1, '#e8f6ff'); }
  c.fillStyle = cielo; c.fillRect(0, 0, CW, CH);
  if (oscuro) { for (let i = 0; i < 140; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; const s = r() * 2.2 + 0.6; c.fillRect(r() * CW, r() * (CH - BASE), s, s); } ell(c, CW - 170, 110, 46, 46, 'rgba(255,250,220,0.9)'); ell(c, CW - 156, 100, 40, 40, '#1b1244'); }
  else { ell(c, CW - 150, 100, 44, 44, '#fff3a0'); for (const [x, y, s] of [[240, 90, 1], [820, 60, 1.3], [1150, 140, 0.9]]) { for (const [dx, dy, rad] of [[0, 0, 30], [32, 6, 24], [-30, 8, 22]]) ell(c, x + dx * s, y + dy * s, rad * s, rad * 0.7 * s, 'rgba(255,255,255,0.85)'); } }
  const sueloCol = casa.estilo === 'playa' ? ['#f0dca4', '#dcc48a'] : casa.estilo === 'castillo' ? ['#6c7a52', '#55633f'] : oscuro ? ['#2b2060', '#1a1240'] : ['#5fbf6a', '#3f9a4b'];
  const gs = c.createLinearGradient(0, byBase, 0, CH); gs.addColorStop(0, sueloCol[0]); gs.addColorStop(1, sueloCol[1]); c.fillStyle = gs; c.fillRect(0, byBase, CW, BASE);
  if (casa.estilo === 'playa') { c.fillStyle = 'rgba(70,170,225,0.9)'; c.fillRect(0, byBase + 62, CW, BASE - 62); }
  // arbustos y adornos a los lados
  if (!oscuro) for (const x of [45, CW - 45, 80, CW - 85]) { ell(c, x, byBase - 4, 38, 30, '#2f8f48'); ell(c, x - 10, byBase - 14, 22, 18, '#3fb25b'); }
  if (casa.estilo === 'playa') for (const x of [52, CW - 52]) { ln(c, x, byBase + 6, x + 8, byBase - 250, '#8a5a2e', 12); for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k - 2.5) * 0.55; poly(c, [[x + 8, byBase - 250], [x + 8 + Math.cos(a - 0.12) * 90, byBase - 250 + Math.sin(a - 0.12) * 60 + 20], [x + 8 + Math.cos(a) * 120, byBase - 250 + Math.sin(a) * 80 + 40], [x + 8 + Math.cos(a + 0.12) * 90, byBase - 250 + Math.sin(a + 0.12) * 60 + 20]], '#2f9a50'); } }
  if (casa.estilo === 'castillo') for (const x of [40, CW - 40]) { rr(c, x - 30, byBase - 150, 60, 150, 0, '#7a7782', '#3e3b42', 3); for (let k = 0; k < 3; k++) rr(c, x - 30 + k * 22, byBase - 168, 16, 20, 0, '#7a7782', '#3e3b42', 2); }

  // ---------- paredes exteriores
  const paredExt = mezcla(casa.zocalo, '#000000', 0.35);
  const grosor = solo ? 0 : 16;
  rr(c, bx - grosor, byTop - grosor, bw + grosor * 2, hF * F + grosor * 2, 6, paredExt);

  // ---------- habitaciones
  const marcos = datos.cuadros || []; const muebles = datos.muebles || [];
  const rects = [];
  for (let p = 0; p < F; p++) {
    const piso = plan.pisos[p]; const totalW = piso.reduce((a, h) => a + h.w, 0);
    const y = byBase - (p + 1) * hF; let x = bx;
    for (let k = 0; k < piso.length; k++) {
      const hab = piso[k]; const w = (hab.w / totalW) * bw;
      rects.push({ hab, x, y, w, h: hF, p, k });
      x += w;
    }
  }
  let nHab = 0;
  for (const R of rects) {
    const { hab, x, y, w, h } = R; const i = nHab++;
    const claro = !oscuro && TINTE[hab.tipo] && hab.tipo !== 'terraza';
    const base0 = claro ? mezcla(casa.pared[0], TINTE[hab.tipo], 0.4) : shade(casa.pared[0], ((i % 3) - 1) * 0.07);
    const base1 = claro ? mezcla(casa.pared[1], TINTE[hab.tipo], 0.4) : shade(casa.pared[1], ((i % 3) - 1) * 0.07);
    const suelo = solo ? 90 : 36; const yPiso = y + h - suelo;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    if (hab.tipo === 'terraza') {
      const gc = c.createLinearGradient(0, y, 0, yPiso); if (oscuro) { gc.addColorStop(0, '#120a2e'); gc.addColorStop(1, '#3a2478'); } else { gc.addColorStop(0, '#9fd6ff'); gc.addColorStop(1, '#e8f6ff'); }
      c.fillStyle = gc; c.fillRect(x, y, w, yPiso - y);
      if (oscuro) for (let s = 0; s < 40; s++) { c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; c.fillRect(x + r() * w, y + r() * (yPiso - y), 2, 2); }
    } else {
      const g = c.createLinearGradient(0, y, 0, yPiso); g.addColorStop(0, base0); g.addColorStop(1, base1); c.fillStyle = g; c.fillRect(x, y, w, yPiso - y);
      // detalle de pared segun la habitacion
      if (hab.tipo === 'cocina' || hab.tipo === 'bano') { for (let yy = yPiso - 110; yy < yPiso; yy += 36) for (let xx = x; xx < x + w; xx += 36) { c.fillStyle = (((xx - x) / 36 + (yy - (yPiso - 110)) / 36) % 2 < 1) ? 'rgba(255,255,255,0.35)' : 'rgba(60,110,170,0.22)'; c.fillRect(xx, yy, 36, 36); } }
      else if (hab.tipo === 'garage') { for (let yy = y + 20; yy < yPiso; yy += 26) ln(c, x + 12, yy, x + w - 12, yy, 'rgba(0,0,0,0.2)', 3); }
      else if (hab.tipo === 'juegos') { for (let s = 0; s < 30; s++) { c.fillStyle = ['rgba(255,90,140,0.5)', 'rgba(90,180,255,0.5)', 'rgba(255,220,90,0.5)'][s % 3]; c.fillRect(x + r() * w, y + r() * (yPiso - y - 20), 8, 8); } }
      else if (hab.tipo === 'estudio') { c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(x, yPiso - 90, w, 90); ln(c, x, yPiso - 90, x + w, yPiso - 90, 'rgba(255,255,255,0.25)', 2); }
      else { for (let xx = x + 16; xx < x + w; xx += 64) { c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(xx, y, 28, yPiso - y); } }
      // estilos especiales en la pared
      if (casa.estilo === 'castillo') for (let yy = y; yy < yPiso; yy += 50) for (let xx = x + ((yy - y) / 50 % 2 ? -50 : 0); xx < x + w; xx += 100) { c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2; c.strokeRect(xx, yy, 100, 50); }
      if (casa.estilo === 'ladrillo') for (let yy = y; yy < yPiso; yy += 30) for (let xx = x + ((yy - y) / 30 % 2 ? -40 : 0); xx < x + w; xx += 80) { c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2; c.strokeRect(xx, yy, 80, 30); }
      if (casa.estilo === 'estelar') for (let s = 0; s < 36; s++) { c.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.6})`; c.fillRect(x + r() * w, y + r() * (yPiso - y), 2, 2); }
      if (casa.estilo === 'owner') { ln(c, x, y + 34, x + w, y + 34, 'rgba(255,216,77,0.55)', 4); }
      if (casa.estilo === 'admin') { ln(c, x, y + 34, x + w, y + 34, 'rgba(255,216,77,0.5)', 3); }
      if (casa.estilo === 'lujo') { ln(c, x, y + 30, x + w, y + 30, 'rgba(201,162,39,0.8)', 4); }
    }
    // zocalo y piso
    c.fillStyle = casa.zocalo; c.fillRect(x, yPiso - 14, w, 14); c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(x, yPiso - 14, w, 2);
    const gf = c.createLinearGradient(0, yPiso, 0, y + h); gf.addColorStop(0, casa.piso[0]); gf.addColorStop(1, casa.piso[1]); c.fillStyle = gf; c.fillRect(x, yPiso, w, suelo);
    for (let xx = x + ((i % 2) * 50); xx < x + w; xx += 100) ln(c, xx, yPiso, xx, y + h, 'rgba(0,0,0,0.18)', 2);
    ln(c, x, yPiso + 16, x + w, yPiso + 16, 'rgba(0,0,0,0.16)', 2);
    if (hab.tipo === 'terraza') { // baranda
      c.fillStyle = 'rgba(255,255,255,0.0)'; ln(c, x, yPiso - 60, x + w, yPiso - 60, casa.zocalo, 5);
      for (let xx = x + 10; xx < x + w; xx += 34) ln(c, xx, yPiso - 60, xx, yPiso - 14, casa.zocalo, 4);
    }
    c.restore();
    R.yPiso = yPiso;
  }

  // ---------- paredes divisorias y losas entre pisos
  for (const R of rects) {
    if (R.k > 0) rr(c, R.x - 6, R.y, 12, R.h, 0, paredExt);
    if (R.p < F - 1 || true) rr(c, R.x - (R.k === 0 ? grosor : 0), R.y - 7, R.w + (R.k === 0 ? grosor : 0) + (R.k === plan.pisos[R.p].length - 1 ? grosor : 0), 14, 0, paredExt);
  }

  // ---------- cuadros y muebles por habitacion
  for (const R of rects) {
    const { hab, x, y, w, h, yPiso } = R;
    // cuadros
    const nc = hab.c.length;
    if (nc) {
      const fh = Math.round(h * 0.40); const hueco = solo ? 40 : 22;
      const fw = Math.min(Math.round(fh * 0.82), Math.floor((w - 40 - hueco * (nc - 1)) / nc));
      const fhh = Math.round(fw / 0.82);
      const total = nc * fw + (nc - 1) * hueco; let cx = x + (w - total) / 2;
      for (const idx of hab.c) {
        const e = marcos[idx]; const cy = y + (solo ? 70 : 38);
        if (e && e.marco) {
          let img = null; if (e.foto) { try { img = await L.loadImage(e.foto); } catch (_) { img = null; } }
          dibujarCuadro(c, e.marco, cx, cy, fw, fhh, img, `${casa.id}${idx}`);
        } else if (datos.mostrarVacios) {
          c.setLineDash([9, 7]); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 3; c.strokeRect(cx, cy, fw, fhh); c.setLineDash([]);
          c.fillStyle = 'rgba(255,255,255,0.8)'; c.font = `bold 20px ${FUENTE}`; c.textAlign = 'center'; c.fillText(`C${idx + 1}`, cx + fw / 2, cy + fhh / 2 + 7);
        }
        cx += fw + hueco;
      }
    }
    // muebles
    const nm = hab.m.length;
    if (nm) {
      const slot = (w - 36) / nm; const tam = Math.min(slot * 0.98, Math.round(h * 0.42)); let mx = x + 18;
      for (const idx of hab.m) {
        const it = muebles[idx]; const px = mx + (slot - tam) / 2; const py = yPiso + 22 - tam * 0.96;
        if (it) dibujarMueble(c, it, px, py, tam);
        else if (datos.mostrarVacios) {
          c.setLineDash([8, 6]); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 3; c.strokeRect(px + tam * 0.12, py + tam * 0.3, tam * 0.76, tam * 0.66); c.setLineDash([]);
          c.fillStyle = 'rgba(255,255,255,0.85)'; c.font = `bold 18px ${FUENTE}`; c.textAlign = 'center'; c.fillText(`M${idx + 1}`, px + tam / 2, py + tam * 0.7);
        }
        mx += slot;
      }
    }
    // rotulo de la habitacion sobre el piso
    c.font = `bold 15px ${FUENTE}`; c.textAlign = 'left'; const tx = hab.nombre.toUpperCase(); const tw = c.measureText(tx).width + 18;
    if (!solo) { rr(c, x + 12, y + 8, tw, 22, 8, 'rgba(10,10,20,0.55)'); c.fillStyle = '#ffffff'; c.fillText(tx, x + 21, y + 24); }
  }

  // ---------- personajes: viven en las habitaciones
  const pjs = Array.isArray(datos.personajes) ? datos.personajes : [];
  if (pjs.length) {
    const PA = require('./personajes-arte');
    const full = HB.habitaciones(casa.n);
    const pref = ['sala', 'usos', 'cuarto', 'recamara', 'cocina', 'estudio', 'juegos', 'terraza', 'bano', 'garage'];
    const ordenados = full.slice().sort((a, b) => pref.indexOf(a.tipo) - pref.indexOf(b.tipo));
    const buenos = ordenados.filter((h) => !['bano', 'garage'].includes(h.tipo));
    const lugares = buenos.length ? buenos : ordenados;
    const mismo = (a, b) => a.tipo === b.tipo && a.nombre === b.nombre && JSON.stringify(a.m) === JSON.stringify(b.m);
    const grupos = new Map();
    pjs.forEach((pj, i) => {
      const asig = (pj.hab && full.find((h) => h.tipo === pj.hab)) || lugares[i % lugares.length];
      const Rc = rects.find((r) => mismo(r.hab, asig));
      if (!Rc) return;
      if (!grupos.has(Rc)) grupos.set(Rc, []);
      grupos.get(Rc).push(pj);
    });
    for (const [Rc, lista] of grupos) {
      const n = lista.length; const tam = solo ? 330 : Math.min(185, Math.round(Rc.h * 0.42));
      const paso = Math.min(tam * 0.85, (Rc.w - 80) / n); const cx0 = Rc.x + Rc.w * 0.58 - ((n - 1) * paso) / 2;
      const yPies = Rc.yPiso + (solo ? 70 : 28);
      lista.forEach((pj, i) => {
        const px = cx0 + i * paso;
        PA.dibujar(c, pj, px, yPies, tam);
        c.font = `bold ${solo ? 20 : 13}px ${FUENTE}`; c.textAlign = 'center';
        const tw = c.measureText(pj.nombre).width + 14; const ty = yPies - tam * 1.14 - 4;
        rr(c, px - tw / 2, ty - (solo ? 20 : 13), tw, solo ? 28 : 19, 8, 'rgba(10,10,20,0.6)'); c.fillStyle = '#fff'; c.fillText(pj.nombre, px, ty + (solo ? 1 : 0));
      });
    }
  }

  // ---------- techo
  if (!solo) {
  const tx0 = bx - 50; const tx1 = bx + bw + 50; const cxm = CW / 2;
  const colTecho = casa.estilo === 'owner' ? '#7a1224' : casa.estilo === 'admin' ? '#143a54' : casa.estilo === 'playa' ? '#c9a15a' : casa.estilo === 'estelar' ? '#2a1260' : casa.estilo === 'castillo' ? '#a31d2e' : mezcla(casa.zocalo, '#7a2e22', 0.55);
  const yBase = byTop - grosor; const yPico = yBase - TECHO + 10;
  const plano_ = ['ladrillo', 'marmol'].includes(casa.estilo);
  if (casa.estilo === 'castillo') {
    rr(c, bx - 30, yBase - 34, bw + 60, 34, 0, '#6d6a72', '#2e2c34', 3);
    for (let xx = bx - 30; xx < bx + bw + 30; xx += 60) rr(c, xx, yBase - 62, 34, 30, 0, '#6d6a72', '#2e2c34', 3);
    for (const xx of [bx + 20, bx + bw - 20]) { rr(c, xx - 40, yBase - 150, 80, 120, 0, '#7a7782', '#2e2c34', 3); poly(c, [[xx - 52, yBase - 148], [xx + 52, yBase - 148], [xx, yBase - 238]], '#a31d2e', '#5c0f1a', 3); ln(c, xx, yBase - 238, xx, yBase - 268, '#3e3b42', 4); poly(c, [[xx, yBase - 268], [xx + 36, yBase - 256], [xx, yBase - 244]], '#ffd84d'); }
  } else if (casa.estilo === 'estelar') {
    c.beginPath(); c.moveTo(bx - 40, yBase); c.bezierCurveTo(bx + 60, yBase - 230, bx + bw - 60, yBase - 230, bx + bw + 40, yBase); c.closePath();
    const gd = c.createLinearGradient(0, yBase - 170, 0, yBase); gd.addColorStop(0, '#5b2fd0'); gd.addColorStop(1, '#241060'); c.fillStyle = gd; c.fill(); c.strokeStyle = '#7df9ff'; c.lineWidth = 4; c.stroke();
    for (let s = 0; s < 14; s++) estrella(c, bx + 80 + r() * (bw - 160), yBase - 20 - r() * 120, 6 + r() * 6, 'rgba(255,255,255,0.9)');
  } else if (plano_) {
    rr(c, bx - 40, yBase - 28, bw + 80, 28, 0, casa.estilo === 'marmol' ? '#aeb4c0' : '#2f3138', '#00000055', 2);
    rr(c, bx + bw - 190, yBase - 90, 70, 62, 0, '#4a4e59', '#222', 2); rr(c, bx + 70, yBase - 70, 120, 42, 6, '#7a8190', '#222', 2);
  } else {
    poly(c, [[tx0, yBase], [cxm, yPico], [tx1, yBase]], colTecho, mezcla(colTecho, '#000000', 0.5), 5);
    c.save(); c.beginPath(); c.moveTo(tx0, yBase); c.lineTo(cxm, yPico); c.lineTo(tx1, yBase); c.closePath(); c.clip();
    for (let yy = yPico + 14; yy < yBase; yy += 18) { ln(c, 0, yy, CW, yy, 'rgba(0,0,0,0.16)', 2); for (let xx = ((yy / 18) % 2) * 28; xx < CW; xx += 56) ln(c, xx, yy, xx, yy + 18, 'rgba(0,0,0,0.12)', 2); }
    c.restore();
    ln(c, tx0, yBase, cxm, yPico, casa.estilo === 'lujo' || casa.estilo === 'admin' || casa.estilo === 'owner' ? '#ffd84d' : 'rgba(255,255,255,0.35)', 6); ln(c, tx1, yBase, cxm, yPico, casa.estilo === 'lujo' || casa.estilo === 'admin' || casa.estilo === 'owner' ? '#ffd84d' : 'rgba(255,255,255,0.35)', 6);
    rr(c, bx + 90, yPico + 60, 50, 80, 0, '#8a5a40', '#3a2418', 3); rr(c, bx + 84, yPico + 52, 62, 14, 0, '#5a3a28'); // chimenea
    if (casa.estilo === 'admin') { const sx = cxm; const sy = yPico + 100; poly(c, [[sx - 46, sy - 50], [sx + 46, sy - 50], [sx + 46, sy + 6], [sx, sy + 56], [sx - 46, sy + 6]], '#0e2a3a', '#ffd84d', 5); estrella(c, sx, sy - 6, 26, '#ffd84d'); }
    if (casa.estilo === 'owner') { const kx = cxm; const ky = yPico - 6; poly(c, [[kx - 62, ky], [kx - 72, ky - 62], [kx - 34, ky - 28], [kx, ky - 84], [kx + 34, ky - 28], [kx + 72, ky - 62], [kx + 62, ky]], '#ffd84d', '#8a6a10', 4); rr(c, kx - 62, ky, 124, 14, 4, '#ffd84d', '#8a6a10', 3); for (const [px, col] of [[-36, '#ff5a6e'], [0, '#7df9ff'], [36, '#ff5a6e']]) { c.beginPath(); c.arc(kx + px, ky + 7, 5, 0, Math.PI * 2); c.fillStyle = col; c.fill(); } for (const px of [-72, 0, 72]) { c.beginPath(); c.arc(kx + px, ky - (px === 0 ? 92 : 70), 8, 0, Math.PI * 2); c.fillStyle = '#fff7a8'; c.fill(); } }
  }
  }

  // ---------- placa con el nombre
  const titulo = String(datos.titulo || casa.nombre); const sub = String(datos.subtitulo || '');
  c.font = `bold 28px ${FUENTE}`; const tw2 = Math.max(c.measureText(titulo).width, (c.font = `17px ${FUENTE}`, c.measureText(sub).width)) + 56;
  rr(c, 22, 18, tw2, sub ? 66 : 46, 14, 'rgba(10,10,20,0.68)', 'rgba(255,255,255,0.4)', 2);
  c.textAlign = 'left'; c.fillStyle = '#ffffff'; c.font = `bold 28px ${FUENTE}`; c.fillText(titulo, 44, 50);
  if (sub) { c.font = `17px ${FUENTE}`; c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillText(sub, 44, 72); }
  return canvas.toBuffer('image/png');
}

module.exports = { dibujar };

// PARCHE-ZOOM

// PERSONAJES-PARCHE
