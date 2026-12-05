// lib/perfilcard.js
// Dibuja la tarjeta de .perfil como imagen PNG (foto, colores por tema, estadisticas, boda e hijos).
// Usa @napi-rs/canvas y las fuentes DejaVu de assets/fonts. No dibuja emojis (en un VPS sin fuente
// de emojis saldrian como cuadritos): los corazones y adornos se dibujan como formas.
const path = require('path');
const fs = require('fs');
const AR = require('./accesorioart'); // accesorios dibujados sobre la foto
const PJA = require('./personajes-arte');
const MA = require('./mascotart'); // mascotas (MASCOTAS-PERFIL)

const CARPETA_FUENTES = path.join(__dirname, '..', 'assets', 'fonts');
const F = 'PerfilSans';
let lib = null;
let hayEmoji = false;

function cargarCanvas() {
  if (lib) return lib;
  lib = require('@napi-rs/canvas');
  for (const archivo of ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf']) {
    const ruta = path.join(CARPETA_FUENTES, archivo);
    try { if (fs.existsSync(ruta)) lib.GlobalFonts.registerFromPath(ruta, F); } catch (_) { /* usa la del sistema */ }
  }
  try { hayEmoji = lib.GlobalFonts.families.some((f) => /emoji/i.test(f.family)); } catch (_) { hayEmoji = false; }
  return lib;
}

const TEMAS = {
  rosa:     { a: '#2a0f22', b: '#5a1b42', acento: '#ff6fa8', suave: '#ffc2dc' },
  azul:     { a: '#0b1a38', b: '#16396b', acento: '#5cb8ff', suave: '#b9e0ff' },
  morado:   { a: '#1c0f38', b: '#44207a', acento: '#b48cff', suave: '#dcc9ff' },
  verde:    { a: '#0a2a21', b: '#145a42', acento: '#4de3a0', suave: '#b6f5d9' },
  rojo:     { a: '#2d0b10', b: '#681624', acento: '#ff5c6c', suave: '#ffc0c6' },
  dorado:   { a: '#241b07', b: '#54400f', acento: '#ffd25a', suave: '#ffeab0' },
  negro:    { a: '#0a0a0d', b: '#22222c', acento: '#e8e8f0', suave: '#c9c9d6' },
  naranja:  { a: '#2e1305', b: '#65300b', acento: '#ff9a4d', suave: '#ffd3b0' },
  amarillo: { a: '#2a2506', b: '#585010', acento: '#ffe94d', suave: '#fff5a8' },
  real:     { a: '#0b0906', b: '#2a2010', acento: '#e8b923', suave: '#f6dc8a' } // PARCHE-EXCLUSIVA
};

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu;
const limpiar = (t) => { let s = String(t == null ? '' : t).replace(/\s+/g, ' '); if (!hayEmoji) s = s.replace(EMOJI, ''); return s.trim(); };

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  if (ctx.__excl) { ctx.save(); ctx.strokeStyle = 'rgba(232,185,35,0.85)'; ctx.lineWidth = 3; ctx.stroke(); ctx.restore(); } // PARCHE-EXCLUSIVA
}

function corazon(ctx, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s / 20, s / 20);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-14, -3, -8, -13, 0, -6);
  ctx.bezierCurveTo(8, -13, 14, -3, 0, 7);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function recortar(ctx, texto, maxAncho) {
  let t = limpiar(texto);
  if (ctx.measureText(t).width <= maxAncho) return t;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxAncho) t = t.slice(0, -1);
  return t + '…';
}

function envolver(ctx, texto, maxAncho, maxLineas) {
  const palabras = limpiar(texto).split(' ');
  const lineas = [];
  let actual = '';
  for (const p of palabras) {
    const c = actual ? actual + ' ' + p : p;
    if (ctx.measureText(c).width <= maxAncho) { actual = c; continue; }
    if (actual) lineas.push(actual);
    actual = p;
  }
  if (actual) lineas.push(actual);
  if (lineas.length > maxLineas) {
    const cortadas = lineas.slice(0, maxLineas);
    cortadas[maxLineas - 1] = recortar(ctx, cortadas[maxLineas - 1] + '…', maxAncho);
    return cortadas;
  }
  return lineas;
}


// Marcos disponibles para la foto del perfil
const MARCOS = ['circulo', 'cuadrado', 'hexagono', 'diamante', 'corazon', 'estrella'];
function trazarMarco(ctx, tipo, cx, cy, r) {
  ctx.beginPath();
  const poligono = (n, giro, rad) => {
    for (let i = 0; i < n; i++) {
      const a = giro + (i * 2 * Math.PI) / n;
      const x = cx + rad * Math.cos(a); const y = cy + rad * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  switch (tipo) {
    case 'cuadrado': rr(ctx, cx - r, cy - r, r * 2, r * 2, r * 0.28); break;
    case 'hexagono': poligono(6, Math.PI / 6, r * 1.05); break;
    case 'diamante': poligono(4, 0, r * 1.18); break;
    case 'estrella': {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? r * 1.2 : r * 0.55;
        const x = cx + rad * Math.cos(a); const y = cy + rad * Math.sin(a);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }
    case 'corazon': {
      const s = r / 10;
      ctx.moveTo(cx, cy + 9.2 * s);
      ctx.bezierCurveTo(cx - 17 * s, cy - 2 * s, cx - 10 * s, cy - 14 * s, cx, cy - 6 * s);
      ctx.bezierCurveTo(cx + 10 * s, cy - 14 * s, cx + 17 * s, cy - 2 * s, cx, cy + 9.2 * s);
      ctx.closePath();
      break;
    }
    default: ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
}

const dinero = (n) => Number(n || 0).toLocaleString('es-MX');
const mon = (n) => (Number(n || 0) >= 1e15 ? '∞' : '$' + dinero(n)); // PARCHE-INFINITO

// ----- Tamaño de la tarjeta -----
// La tarjeta se dibuja a lo ANCHO que dice "tamano" (mas angosta = letras mas grandes en el chat) y su alto nunca pasa de
// REL_MAX veces el ancho. WhatsApp recorta las imagenes muy altas en el chat (hay que tocarlas para verlas completas);
// con 1.3 (casi 3:4, como una foto vertical) se ve COMPLETA. Si el contenido no cabe, la tarjeta se ensancha un poco
// (las letras se achican lo justo) en vez de crecer hacia abajo. Si en tu WhatsApp aun se recorta, baja REL_MAX (ej. 1.2).
const TAMANOS = { normal: 600, grande: 520, enorme: 450 };
const REL_MAX = 1.3;
const ANCHO_MAX = 860;
const ESCALA_LETRAS = 1.3;  // PARCHE-ANCHO2: letras y numeros 30% mas grandes (sube o baja a tu gusto)
const FOTO_ESCALA = 1.25;   // la foto de perfil 25% mas grande
// PARCHE-EXCLUSIVA: ornamentos de la tarjeta exclusiva
function oroGrad(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#fff3b0'); g.addColorStop(0.5, '#f2c94c'); g.addColorStop(1, '#a8760a');
  return g;
}
function destello(ctx, x, y, s, col) {
  ctx.beginPath();
  ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s); ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s);
  ctx.closePath(); ctx.fillStyle = col; ctx.fill();
}
function ornamentoFoto(ctx, estilo, fx, fy, ar) {
  ctx.save();
  if (estilo === 'corazones') { // PARCHE-EXCLUSIVA-CORAZONES
    ctx.shadowColor = 'rgba(255,111,168,0.9)'; ctx.shadowBlur = 12;
    corazon(ctx, fx + ar * 0.8, fy - ar * 0.72, ar * 0.62, '#ff6fa8');
    corazon(ctx, fx + ar * 1.0, fy - ar * 0.3, ar * 0.34, '#ffc2dc');
    corazon(ctx, fx - ar * 0.84, fy - ar * 0.66, ar * 0.4, '#ff8fb8');
    ctx.restore(); return;
  }
  if (estilo === 'estrellas') {
    ctx.shadowColor = 'rgba(255,220,120,0.9)'; ctx.shadowBlur = 10;
    destello(ctx, fx + ar * 0.8, fy - ar * 0.72, ar * 0.3, oroGrad(ctx, fx, fy - ar, fx + ar, fy));
    destello(ctx, fx + ar * 1.0, fy - ar * 0.32, ar * 0.17, '#fff3b0');
    destello(ctx, fx - ar * 0.84, fy - ar * 0.66, ar * 0.2, '#fff3b0');
    ctx.restore(); return;
  }
  const s = ar * 0.5; // tamano del adorno
  ctx.translate(fx + ar * 0.72, fy - ar * 0.8); ctx.rotate(0.45);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  ctx.fillStyle = oroGrad(ctx, -s, -s, s, s); ctx.strokeStyle = '#7a5206'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (estilo === 'diamante') {
    ctx.moveTo(-s * 0.7, -s * 0.2); ctx.lineTo(-s * 0.35, -s * 0.7); ctx.lineTo(s * 0.35, -s * 0.7); ctx.lineTo(s * 0.7, -s * 0.2); ctx.lineTo(0, s * 0.8); ctx.closePath();
    ctx.fillStyle = '#bff3ff'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-s * 0.7, -s * 0.2); ctx.lineTo(s * 0.7, -s * 0.2); ctx.moveTo(-s * 0.35, -s * 0.7); ctx.lineTo(-s * 0.15, -s * 0.2); ctx.lineTo(0, s * 0.8); ctx.moveTo(s * 0.35, -s * 0.7); ctx.lineTo(s * 0.15, -s * 0.2); ctx.lineTo(0, s * 0.8);
    ctx.strokeStyle = 'rgba(40,120,150,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  } else { // corona
    ctx.moveTo(-s * 0.8, s * 0.45); ctx.lineTo(-s * 0.9, -s * 0.5); ctx.lineTo(-s * 0.4, -s * 0.05); ctx.lineTo(0, -s * 0.75); ctx.lineTo(s * 0.4, -s * 0.05); ctx.lineTo(s * 0.9, -s * 0.5); ctx.lineTo(s * 0.8, s * 0.45); ctx.closePath();
    ctx.fill(); ctx.shadowColor = 'transparent'; ctx.stroke();
    for (const [gx, gy, gc] of [[0, -0.1, '#ff5c6c'], [-0.45, 0.15, '#5cb8ff'], [0.45, 0.15, '#4de3a0']]) { ctx.beginPath(); ctx.arc(gx * s * 1.2, gy * s + s * 0.1, s * 0.11, 0, Math.PI * 2); ctx.fillStyle = gc; ctx.fill(); }
  }
  ctx.restore();
}
function decorFondoExclusivo(ctx, W, H) {
  ctx.save();
  ctx.globalAlpha = 0.05; ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 1;
  for (let k = -H; k < W + H; k += 46) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + H, H); ctx.stroke(); ctx.beginPath(); ctx.moveTo(k + H, 0); ctx.lineTo(k, H); ctx.stroke(); }
  ctx.globalAlpha = 1;
  const brillo = ctx.createLinearGradient(0, 0, W, H * 0.5); brillo.addColorStop(0, 'rgba(255,240,170,0)'); brillo.addColorStop(0.5, 'rgba(255,240,170,0.07)'); brillo.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = brillo; ctx.fillRect(0, 0, W, H);
  // marco doble dorado con rombos en las esquinas
  rr(ctx, 16, 16, W - 32, H - 32, 22); ctx.strokeStyle = oroGrad(ctx, 0, 0, W, H); ctx.lineWidth = 1.5; ctx.globalAlpha = 0.9; ctx.stroke(); ctx.globalAlpha = 1;
  for (const [ex, ey] of [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]]) {
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.PI / 4); ctx.fillStyle = oroGrad(ctx, -7, -7, 7, 7); ctx.fillRect(-6, -6, 12, 12); ctx.restore();
  }
  ctx.restore();
}

const ANCHO_CASADOS = 1.6; // la tarjeta de casados es 1.6 veces mas ancha (el alto casi no cambia)
const MAX_LINEAS_DESC = 5;
const MAX_HIJOS_VISTOS = 6;
const MAX_PADRES_VISTOS = 4;

// Acomoda los chips en filas (sirve para medir la altura y para dibujarlos igual)
function disponerChips(ctx, lista, ancho) {
  ctx.font = `21px ${F}`;
  const items = []; let x = 0; let fila = 0;
  for (const nombre of lista) {
    const t = recortar(ctx, nombre, Math.min(300, ancho - 48));
    const w = ctx.measureText(t).width + 48;
    if (x > 0 && x + w > ancho) { x = 0; fila++; }
    items.push({ t, x, fila, w });
    x += w + 8;
  }
  return { items, filas: lista.length ? fila + 1 : 0 };
}

// Fondo con la foto del usuario: se ve COMPLETA (sin recortarla). Si su forma se parece a la de la tarjeta la cubre; si no,
// va completa al centro sobre una copia borrosa de ella misma que rellena los lados. Encima va un velo oscuro para leer el texto.
function pintarBanner(L, ctx, img, W, H) {
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const rTarjeta = W / H; const rImg = img.width / img.height;
  if (Math.abs(rImg - rTarjeta) / rTarjeta <= 0.15) {
    const esc = Math.max(W / img.width, H / img.height);
    const dw = img.width * esc; const dh = img.height * esc;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } else {
    const mw = 28; const mh = Math.max(8, Math.round(28 * H / W));
    const mini = L.createCanvas(mw, mh); const mctx = mini.getContext('2d');
    mctx.imageSmoothingEnabled = true; mctx.imageSmoothingQuality = 'high';
    const em = Math.max(mw / img.width, mh / img.height);
    mctx.drawImage(img, (mw - img.width * em) / 2, (mh - img.height * em) / 2, img.width * em, img.height * em);
    ctx.drawImage(mini, 0, 0, W, H);                       // copia borrosa de relleno
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0, W, H);
    const esc = Math.min(W / img.width, H / img.height);   // la foto completa, sin cortar
    const dw = img.width * esc; const dh = img.height * esc;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }
  const velo = ctx.createLinearGradient(0, 0, 0, H);
  velo.addColorStop(0, 'rgba(0,0,0,0.35)'); velo.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = velo; ctx.fillRect(0, 0, W, H);
}

// d = { nombre, titulo, desc, genero, cumple, tema, tamano, marco, avatar(Buffer|null), banner(Buffer|null), saldo, banco, warns,
//       pareja: nombre|null, boda: { fecha, dias }|null, hijos: [nombres], padres: [nombres] }
async function dibujarPerfil(d) {
  const L = cargarCanvas();
  const T = TEMAS[d.tema] || TEMAS.rosa;
  const PAN = d.banner ? 'rgba(0,0,0,0.42)' : 'rgba(255,255,255,0.07)'; // recuadros mas oscuros sobre foto
  const hijosTodos = Array.isArray(d.hijos) ? d.hijos : [];
  const padresTodos = Array.isArray(d.padres) ? d.padres : [];
  const verHijos = hijosTodos.length > MAX_HIJOS_VISTOS ? [...hijosTodos.slice(0, MAX_HIJOS_VISTOS - 1), `+${hijosTodos.length - (MAX_HIJOS_VISTOS - 1)} más`] : hijosTodos;
  const verPadres = padresTodos.length > MAX_PADRES_VISTOS ? padresTodos.slice(0, MAX_PADRES_VISTOS) : padresTodos;

  let avatarImg = null; let bannerImg = null;
  if (d.avatar) { try { avatarImg = await L.loadImage(d.avatar); } catch (_) { avatarImg = null; } }
  if (d.banner) { try { bannerImg = await L.loadImage(d.banner); } catch (_) { bannerImg = null; } }
  // PARCHE-CASADOS: tarjeta ancha con la foto de tu pareja
  const dos = !!(d.casados && d.pareja);
  let parejaImg = null;
  if (dos && d.casados.avatar) { try { parejaImg = await L.loadImage(d.casados.avatar); } catch (_) { parejaImg = null; } }
  const nombre2 = dos ? (limpiar(d.casados.nombre) || 'Pareja') : '';

  // Dibuja toda la tarjeta de ancho W y devuelve el alto que ocupa. Se corre una vez para medir (real = false) y otra para dibujar.
  const EX = d.exclusiva || null; // PARCHE-EXCLUSIVA
  const pintar = (ctx, W, H, real) => {
    ctx.__excl = !!EX;
    const pad = Math.round(W * 0.045);
    const pw = W - pad * 2;      // ancho de cada recuadro
    const ix = pad + 20;         // x interior izquierdo
    const iw = pw - 40;          // ancho interior
    const gap = 12;

    // ----- fondo -----
    if (real) {
      const fondo = ctx.createLinearGradient(0, 0, W, H);
      fondo.addColorStop(0, T.a); fondo.addColorStop(1, T.b);
      ctx.fillStyle = fondo; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 0.10; ctx.fillStyle = T.acento;
      ctx.beginPath(); ctx.arc(W - 40, 40, W * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.07;
      ctx.beginPath(); ctx.arc(30, H - 20, W * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.05; ctx.fillStyle = '#ffffff';
      for (let yy = 16; yy < H; yy += 28) for (let xx = 16 + ((yy / 28) % 2) * 14; xx < W; xx += 28) { ctx.beginPath(); ctx.arc(xx, yy, 1.3, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
      if (bannerImg) pintarBanner(L, ctx, bannerImg, W, H);
      if (EX) decorFondoExclusivo(ctx, W, H);
      rr(ctx, 8, 8, W - 16, H - 16, 28);
      ctx.strokeStyle = T.acento; ctx.globalAlpha = 0.55; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
    }

    let y = pad;

    // ===== Cabecera: foto a la izquierda; nombre, titulo y datos a la derecha =====
    // fototam: chica = foto pequeña al lado del nombre; grande/enorme = foto grande centrada arriba (PARCHE-FOTO)
    const apilado = d.fotoTam !== 'chica' || dos;
    const Wb = W / ANCHO_CASADOS; // el tamano de las fotos es el de siempre aunque la tarjeta sea mas ancha
    const ar = apilado ? Math.round(Wb * FOTO_ESCALA * (d.fotoTam === 'enorme' ? 0.27 : 0.2)) : 54;
    const sep = Math.round(W * 0.24); const xA = W / 2 - sep; const xB = W / 2 + sep;
    const nombre = limpiar(d.nombre) || 'Sin nombre';
    // ACCESORIOS: espacio extra arriba/abajo de la foto para que gorros, coronas, mascotas y auras no se corten
    const accs = Array.isArray(d.accesorios) ? d.accesorios : [];
    const esp = AR.espacio(accs);
    const arriba = Math.round(ar * esp.arriba); const abajo = Math.round(ar * esp.abajo);
    const extraX = !apilado && accs.some((x) => AR.SLOT_DE[x] === 'mano') ? Math.round(ar * 0.6) : 0; // el objeto de la mano sobresale a la derecha de la foto chica
    const tx = apilado ? W / 2 : pad + 20 + (ar + 8) * 2 + 18 + extraX;   // x donde empieza el texto (o su centro)
    const tw = apilado ? pw - 40 : pad + pw - 18 - tx;           // ancho disponible para el texto
    let tam = 40; ctx.font = `bold ${tam}px ${F}`;
    const twNombre = dos ? 2 * sep - 24 : tw;
    while (tam > 22 && Math.max(ctx.measureText(nombre).width, dos ? ctx.measureText(nombre2).width : 0) > twNombre) { tam -= 2; ctx.font = `bold ${tam}px ${F}`; }
    const titulo = limpiar(d.titulo);
    const datos = [];
    if (d.genero) datos.push(limpiar(d.genero));
    if (d.cumple) datos.push('Cumple: ' + limpiar(d.cumple));
    ctx.font = `20px ${F}`;
    let lineasDatos = datos;
    const unidos = datos.join('  ·  ');
    if (datos.length > 1 && ctx.measureText(unidos).width <= tw) lineasDatos = [unidos];
    const bloqueTexto = (dos ? 10 : 0) + 18 + Math.round(tam * 1.15) + (titulo ? 10 + 36 : 0) + (lineasDatos.length ? 6 + lineasDatos.length * 28 : 0) + 14;
    const hh = apilado ? (22 + 2 * (ar + 8) - 4) + bloqueTexto + arriba + abajo : Math.max(2 * ar + 56 + arriba + abajo, bloqueTexto);
    rr(ctx, pad, y, pw, hh, 26); ctx.fillStyle = PAN; ctx.fill();

    // PARCHE-CASADOS: una foto (o dos, si es tarjeta de casados)
    const dibujarFoto = (fx, fy, img, nombreFoto, puestos) => {
      if (puestos && puestos.length) AR.dibujarFondo(ctx, puestos, fx, fy, ar, d.marco); // aura: va detras de la foto
      ctx.save();
      ctx.shadowColor = T.acento; ctx.shadowBlur = 24;
      trazarMarco(ctx, d.marco, fx, fy, ar + 8);
      const aro = ctx.createLinearGradient(fx - ar, fy - ar, fx + ar, fy + ar);
      aro.addColorStop(0, T.suave); aro.addColorStop(1, T.acento);
      ctx.fillStyle = aro; ctx.fill();
      ctx.restore();
      trazarMarco(ctx, d.marco, fx, fy, ar + 3); ctx.fillStyle = T.a; ctx.fill();
      ctx.save();
      trazarMarco(ctx, d.marco, fx, fy, ar); ctx.clip();
      if (img) {
        const lado = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, fx - ar, fy - ar, ar * 2, ar * 2);
      } else {
        const g = ctx.createLinearGradient(fx - ar, fy - ar, fx + ar, fy + ar);
        g.addColorStop(0, T.acento); g.addColorStop(1, T.b);
        ctx.fillStyle = g; ctx.fillRect(fx - ar, fy - ar, ar * 2, ar * 2);
        ctx.fillStyle = '#ffffff'; ctx.font = `bold ${Math.round(ar * 1.1)}px ${F}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText((String(nombreFoto).replace(/[^\p{L}\p{N}]/gu, '').charAt(0) || '?').toUpperCase(), fx, fy + 4);
      }
      ctx.restore();
      if (puestos && puestos.length) AR.dibujarFrente(ctx, puestos, fx, fy, ar + 4, d.marco); // gorros, lentes, collares, mano y mascota
      if (EX && real) ornamentoFoto(ctx, EX.estilo, fx, fy, ar);
    };
    const ay = apilado ? y + 22 + ar + 8 + arriba : y + hh / 2 + (arriba - abajo) / 2;
    if (dos) {
      dibujarFoto(xA, ay, avatarImg, nombre, accs);
      dibujarFoto(xB, ay, parejaImg, nombre2);
      ctx.save(); ctx.shadowColor = T.acento; ctx.shadowBlur = 22;
      corazon(ctx, W / 2, ay, 56, T.acento);
      ctx.restore();
    } else {
      dibujarFoto(apilado ? W / 2 : pad + 20 + ar + 8, ay, avatarImg, nombre, accs);
    }
    const masc = Array.isArray(d.mascotas) ? d.mascotas.slice(0, 12) : [];
    // PARCHE-MASCOTAS-VARIAR: mezcla el orden (el dibujo de medir y el real usan el mismo orden: se fija una vez por perfil)
    if (!d.__ordenMascotas) { const o = masc.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } d.__ordenMascotas = o; }
    const mascMezcladas = d.__ordenMascotas.map((i) => masc[i]).filter(Boolean);
    masc.splice(0, masc.length, ...mascMezcladas);
    const alcance = accs.some((x) => ['mano', 'mascota'].includes(AR.SLOT_DE[x])) ? 1.6 : 1.15;
    const enLado = masc.length > 0 && apilado && !dos && (pw / 2 - (ar + 8) * alcance) >= (masc.length > 4 ? 100 : 64);
    // PARCHE-MASCOTAS-ALREDEDOR: casados -> alrededor de los dos circulos (hasta 8); el resto, a la franja de abajo
    // PARCHE-MASCOTAS-ALREDEDOR-2: lugares libres a los lados del titulo y los datos (solo si caben sin agrandar nada)
    const extraPos = [];
    // PARCHE-MASCOTAS-ALREDEDOR-3: los lugares de los costados del titulo se usan desde la primera mascota
    if (dos && masc.length) {
      const yZona = y + (22 + 2 * (ar + 8) - 4) + arriba + abajo + 18 + Math.round(tam * 0.85) + Math.round(tam * 0.3) + 10; // donde empieza el titulo
      if (y + hh - yZona >= 74) {
        ctx.save();
        let medio = 0;
        if (titulo) { ctx.font = `bold 20px ${F}`; medio = Math.max(medio, Math.min(ctx.measureText(titulo).width + 36, tw)); }
        ctx.font = `20px ${F}`;
        for (const l of lineasDatos) medio = Math.max(medio, ctx.measureText(l).width);
        ctx.restore();
        const libre = W / 2 - (medio / 2 + 14) - (pad + 12);
        const porLado = Math.max(0, Math.min(2, Math.floor(libre / 74)));
        const paso = 74;
        for (let k = 0; k < porLado; k++) { extraPos.push([W / 2 - (medio / 2 + 14) - paso / 2 - k * paso, yZona + 26]); extraPos.push([W / 2 + (medio / 2 + 14) + paso / 2 + k * paso, yZona + 26]); }
      }
    }
    const mascFr = dos ? masc.slice(MA.MAX_ALREDEDOR + extraPos.length) : masc;
    if (real && dos && masc.length) MA.dibujarAlrededor(ctx, masc, { xA, xB, cy: ay, ar, F, nombreFn: (c2, t, mx) => recortar(c2, t, mx), extra: extraPos });
    if (real && enLado) MA.dibujarLados(ctx, masc, { cx: W / 2, cy: ay, ar, pad, pw, reach: alcance, F, nombreFn: (c2, t, mx) => recortar(c2, t, mx) });

    let cy = apilado ? y + (22 + 2 * (ar + 8) - 4) + arriba + abajo + 18 + Math.round(tam * 0.85) : y + (hh - bloqueTexto) / 2 + 18 + Math.round(tam * 0.85);
    ctx.textAlign = apilado ? 'center' : 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = `bold ${tam}px ${F}`; ctx.fillStyle = '#ffffff';
    if (EX) { const gn = ctx.createLinearGradient(W * 0.15, 0, W * 0.85, 0); gn.addColorStop(0, '#fff6c8'); gn.addColorStop(0.5, '#f6d35a'); gn.addColorStop(1, '#fff6c8'); ctx.fillStyle = gn; }
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    if (dos) { ctx.fillText(recortar(ctx, nombre, twNombre), xA, cy); ctx.fillText(recortar(ctx, nombre2, twNombre), xB, cy); } else ctx.fillText(recortar(ctx, nombre, tw), tx, cy);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    cy += Math.round(tam * 0.3) + (dos ? 10 : 0);
    if (titulo) {
      ctx.font = `bold 20px ${F}`;
      const w = Math.min(ctx.measureText(titulo).width + 36, tw);
      const px0 = apilado ? tx - w / 2 : tx;
      rr(ctx, px0, cy, w, 36, 18);
      const gp = ctx.createLinearGradient(px0, 0, px0 + w, 0); gp.addColorStop(0, T.acento); gp.addColorStop(1, T.suave);
      ctx.fillStyle = gp; ctx.fill();
      ctx.fillStyle = T.a; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText(recortar(ctx, titulo, w - 24), px0 + 18, cy + 19);
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = apilado ? 'center' : 'left';
      cy += 36 + 10;
    }
    if (lineasDatos.length) {
      ctx.font = `20px ${F}`; ctx.fillStyle = T.suave;
      for (const linea of lineasDatos) { cy += 28; ctx.fillText(recortar(ctx, linea, tw), tx, cy - 6); }
    }
    y += hh + gap;

    // ===== Estadisticas en una sola fila: saldo, banco y advertencias =====
    const libre = pw - gap * 2;
    const wDinero = Math.floor((pw - gap) / 2);
    const anchos = [wDinero, wDinero];
    const cajas = [['SALDO', mon(d.saldo)], ['BANCO', mon(d.banco)]];
    let sx = pad;
    cajas.forEach((s, i) => {
      const cw = anchos[i];
      rr(ctx, sx, y, cw, 96, 22); ctx.fillStyle = PAN; ctx.fill();
      ctx.strokeStyle = T.acento; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.5; ctx.stroke(); ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.font = `bold 17px ${F}`; ctx.fillStyle = T.suave; ctx.fillText(s[0], sx + cw / 2, y + 30);
      let vt = 46; ctx.font = `bold ${vt}px ${F}`;
      while (vt > 18 && ctx.measureText(s[1]).width > cw - 20) { vt -= 2; ctx.font = `bold ${vt}px ${F}`; } // se achica para que quepa el numero completo
      ctx.fillStyle = '#ffffff'; ctx.fillText(s[1], sx + cw / 2, y + 76);
      sx += cw + gap;
    });
    y += 96 + gap;

    // ===== Descripcion =====
    ctx.font = `24px ${F}`;
    const descTexto = limpiar(d.desc);
    const lineasDesc = descTexto ? envolver(ctx, descTexto, iw, MAX_LINEAS_DESC) : [];
    const dh = 50 + Math.max(1, lineasDesc.length) * 32;
    rr(ctx, pad, y, pw, dh, 24); ctx.fillStyle = PAN; ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = `bold 21px ${F}`; ctx.fillStyle = '#ffffff';
    ctx.fillText('SOBRE MÍ', ix, y + 34);
    const lx = ix + ctx.measureText('SOBRE MÍ').width + 12;
    const textoWarns = 'WARNS ' + String(d.warns || 0);
    ctx.font = `bold 18px ${F}`; const anchoWarns = ctx.measureText(textoWarns).width;
    const finLinea = ix + iw - anchoWarns - 14;
    const lind = ctx.createLinearGradient(lx, 0, finLinea, 0); lind.addColorStop(0, T.acento); lind.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lind; ctx.fillRect(lx, y + 26, Math.max(0, finLinea - lx), 3);
    ctx.textAlign = 'right'; ctx.fillStyle = (d.warns || 0) > 0 ? '#ffb4b4' : T.suave; ctx.fillText(textoWarns, ix + iw, y + 34); ctx.textAlign = 'left';
    ctx.font = `24px ${F}`;
    let ty = y + 72;
    if (lineasDesc.length) {
      ctx.fillStyle = 'rgba(255,255,255,0.93)';
      for (const l of lineasDesc) { ctx.fillText(l, ix, ty); ty += 32; }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillText('Sin descripción', ix, ty);
    }
    y += dh + gap;

    // ===== Familia =====
    const grupos = [];
    if (verHijos.length) grupos.push([`HIJOS (${hijosTodos.length})`, verHijos]);
    if (verPadres.length) grupos.push([`PADRES`, verPadres]);
    const dispuestos = grupos.map(([t, lista]) => ({ t, ...disponerChips(ctx, lista, iw) }));
    let fh = 58;
    fh += d.pareja ? 84 + 10 : 38;
    for (const g of dispuestos) fh += 32 + g.filas * 46 + 6;
    fh += 10;
    rr(ctx, pad, y, pw, fh, 24); ctx.fillStyle = PAN; ctx.fill();
    ctx.textAlign = 'left'; ctx.font = `bold 24px ${F}`; ctx.fillStyle = '#ffffff';
    ctx.fillText('FAMILIA', ix, y + 38);
    const fx = ix + ctx.measureText('FAMILIA').width + 12;
    const lin = ctx.createLinearGradient(fx, 0, ix + iw - 44, 0); lin.addColorStop(0, T.acento); lin.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lin; ctx.fillRect(fx, y + 29, ix + iw - 44 - fx, 3);
    corazon(ctx, ix + iw - 16, y + 28, 30, T.acento);
    let fy = y + 58;

    if (d.pareja) {
      const bx = pad + 12; const bw = pw - 24;
      rr(ctx, bx, fy, bw, 84, 20); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill();
      corazon(ctx, bx + 38, fy + 42, 46, T.acento);
      const nx = bx + 76;
      const anchoDias = d.boda ? 104 : 0;
      const anchoNombre = bw - 76 - anchoDias - 14;
      ctx.textAlign = 'left'; ctx.fillStyle = T.suave; ctx.font = `bold 15px ${F}`; ctx.fillText('CASADO/A CON', nx, fy + 25);
      let pt = 28; ctx.font = `bold ${pt}px ${F}`;
      while (pt > 18 && ctx.measureText(limpiar(d.pareja)).width > anchoNombre) { pt -= 2; ctx.font = `bold ${pt}px ${F}`; }
      ctx.fillStyle = '#ffffff'; ctx.fillText(recortar(ctx, d.pareja, anchoNombre), nx, fy + 54);
      const textoBoda = d.boda ? 'Boda: ' + limpiar(d.boda.fecha) : 'Fecha de boda no registrada';
      let bt = 17; ctx.font = `${bt}px ${F}`;
      while (bt > 12 && ctx.measureText(textoBoda).width > anchoNombre) { bt -= 1; ctx.font = `${bt}px ${F}`; }
      ctx.fillStyle = d.boda ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.6)'; ctx.fillText(recortar(ctx, textoBoda, anchoNombre), nx, fy + 76);
      if (d.boda) {
        const px = bx + bw - anchoDias - 8; const pyy = fy + 10;
        rr(ctx, px, pyy, anchoDias, 64, 18);
        const gb = ctx.createLinearGradient(px, pyy, px + anchoDias, pyy + 64); gb.addColorStop(0, T.acento); gb.addColorStop(1, T.suave);
        ctx.fillStyle = gb; ctx.fill();
        const numero = String(d.boda.dias);
        let nt = 34; ctx.font = `bold ${nt}px ${F}`;
        while (nt > 18 && ctx.measureText(numero).width > anchoDias - 16) { nt -= 2; ctx.font = `bold ${nt}px ${F}`; }
        ctx.textAlign = 'center'; ctx.fillStyle = T.a;
        ctx.fillText(numero, px + anchoDias / 2, pyy + 38);
        ctx.font = `bold 13px ${F}`; ctx.fillText(d.boda.dias === 1 ? 'DÍA' : 'DÍAS', px + anchoDias / 2, pyy + 56);
        ctx.textAlign = 'left';
      }
      fy += 84 + 10;
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = `24px ${F}`; ctx.textAlign = 'left';
      ctx.fillText('Estado: Soltero/a', ix, fy + 24);
      fy += 38;
    }
    for (const g of dispuestos) {
      ctx.fillStyle = T.suave; ctx.font = `bold 18px ${F}`; ctx.textAlign = 'left';
      ctx.fillText(g.t, ix, fy + 20);
      fy += 32;
      ctx.font = `21px ${F}`;
      for (const c of g.items) {
        const cx0 = ix + c.x; const cyy = fy + c.fila * 46;
        rr(ctx, cx0, cyy, c.w, 38, 19);
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
        ctx.strokeStyle = T.acento; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.5; ctx.stroke(); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(cx0 + 18, cyy + 19, 5, 0, Math.PI * 2); ctx.fillStyle = T.acento; ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle'; ctx.fillText(c.t, cx0 + 31, cyy + 20); ctx.textBaseline = 'alphabetic';
      }
      fy += g.filas * 46 + 6;
    }
    y += fh + 10;

    if (mascFr.length && !enLado) {
      if (real) MA.dibujarFranja(ctx, mascFr, { pad, y, pw, F, PAN, T, nombreFn: (c2, t, mx) => recortar(c2, t, mx) });
      y += MA.altoFranja(mascFr.length, pw) + 10;
    }
    const pjs = []; // PARCHE-PERFIL-COMPACTO: los personajes ya no salen en el perfil
    if (pjs.length) {
      if (real) PJA.dibujarFranja(ctx, pjs, { pad, y, pw, F, PAN, T, nombreFn: (c2, t, mx) => recortar(c2, t, mx) });
      y += PJA.altoFranja(pjs.length) + 10;
    }

    // Pie
    let pf = 16; const pie = EX ? ('\u25C6  ' + (EX.marca || 'PERFIL EXCLUSIVO').toUpperCase() + '  \u25C6') : 'ALEPANDA-BOT  ·  .editarperfil para personalizar';
    ctx.font = `${pf}px ${F}`;
    while (pf > 11 && ctx.measureText(pie).width > pw) { pf -= 1; ctx.font = `${pf}px ${F}`; }
    ctx.textAlign = 'center'; ctx.fillStyle = EX ? '#f2c94c' : 'rgba(255,255,255,0.45)';
    ctx.fillText(pie, W / 2, y + (EX ? 10 : 16));
    return y + 32;
  };

  // Mide con el ancho pedido; si queda mas alto que REL_MAX veces el ancho, se ensancha de a poco (las letras se achican lo justo)
  const medir = (ancho) => Math.ceil(pintar(L.createCanvas(ancho, 100).getContext('2d'), ancho, 100, false));
  let W = Math.round((TAMANOS[d.tamano] || TAMANOS.grande) * ANCHO_CASADOS / ESCALA_LETRAS);
  let alto = medir(W);
  // PARCHE-LETRAS: con foto grande/enorme no se ensancha, asi las letras quedan del mismo tamano que antes
  while (d.fotoTam === 'chica' && alto > W * REL_MAX && W < ANCHO_MAX) { W += 30; alto = medir(W); }

  const ESC = Math.min(3, 1200 / (W * ESCALA_LETRAS)) * ESCALA_LETRAS; // pixeles reales por unidad del dibujo (nitidez)
  const lienzo = L.createCanvas(Math.round(W * ESC), Math.round(alto * ESC));
  const ctx = lienzo.getContext('2d');
  ctx.scale(ESC, ESC);
  pintar(ctx, W, alto, true);
  return lienzo;
}

// PARCHE-PERFIL-RAPIDO
const _crypto = require('crypto');
const _recientes = new Map(); // huella de los datos -> { png, t }
function _huella(d) {
  const sha = (b) => _crypto.createHash('sha1').update(b).digest('hex');
  return sha(JSON.stringify(d, function (k, v) { const o = this[k]; return Buffer.isBuffer(o) ? 'buf:' + sha(o) : v; }));
}
async function crearPerfil(d) {
  let h = null;
  try { h = _huella(d); const r = _recientes.get(h); if (r && Date.now() - r.t < 90000) return r.png; } catch (_) { h = null; }
  const lienzo = await dibujarPerfil(d);
  let png;
  try { png = await lienzo.encode('png'); } catch (_) { png = lienzo.toBuffer('image/png'); } // encode() no bloquea el resto del bot
  if (h) {
    _recientes.set(h, { png, t: Date.now() });
    if (_recientes.size > 12) _recientes.delete(_recientes.keys().next().value);
  }
  return png;
}

module.exports = { crearPerfil, dibujarPerfil, TEMAS, MARCOS, TAMANOS };

// ACCESORIOS-FOTO

// MASCOTAS-PERFIL

// MASCOTAS-12

// MASCOTAS-LADOS

// PERSONAJES-PARCHE
