// lib/bienvenidaFija.js
// Dibuja la tarjeta de bienvenida/despedida sobre la plantilla fija (assets/bienvenida/fija.img).
// Nombre del grupo, usuarios y nombre de la persona en dorado 3D; foto de la persona dentro del circulo
// (si no hay foto, se queda el pandita de la plantilla). Si algo falla devuelve null.
const fs = require('fs');
const path = require('path');

const RUTA_PLANTILLA = path.join(__dirname, '..', 'assets', 'bienvenida', 'fija.img');
const RUTA_FUENTE = path.join(__dirname, '..', 'assets', 'fonts', 'alepanda-bi.ttf');
const FUENTE = 'AlepandaGold';

// Circulo de la foto (elipse medida sobre la plantilla de 1651x953)
const CIRCULO = { cx: 578.4, cy: 427.2, rx: 172.2, ry: 149.2, rot: 2.811 };
const ANG = 0.054; // inclinacion de la placa

let lib = null, plantilla = { mtime: 0, img: null };

function cargar() {
  if (lib) return lib;
  lib = require('@napi-rs/canvas');
  try { if (fs.existsSync(RUTA_FUENTE)) lib.GlobalFonts.registerFromPath(RUTA_FUENTE, FUENTE); } catch (_) { /* fuente del sistema */ }
  return lib;
}

async function imagenPlantilla() {
  const st = fs.statSync(RUTA_PLANTILLA);
  if (plantilla.img && plantilla.mtime === st.mtimeMs) return plantilla.img;
  // por ruta (con el buffer, esta libreria falla con PNG grandes)
  const img = await cargar().loadImage(RUTA_PLANTILLA);
  plantilla = { mtime: st.mtimeMs, img };
  return img;
}

// deja solo caracteres que la fuente dibuja (sin emojis, que saldrian como cuadritos)
function limpio(t, vacio) {
  const s = String(t || '').replace(/[^\u0020-\u007E\u00A0-\u017F\u2013\u2014\u2018-\u201D\u2022\u2026\u20AC]/g, '').replace(/\s+/g, ' ').trim();
  return s || vacio;
}

// Texto dorado con relieve. alinear: 'center' | 'left'
function dorado(ctx, texto, x, y, { ang = ANG, ancho, tam, min = 18, alinear = 'center', relieve = 6, peso = 'italic 700' }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.textAlign = alinear;
  ctx.textBaseline = 'middle';
  let t = tam;
  ctx.font = `${peso} ${t}px ${FUENTE}, sans-serif`;
  while (ctx.measureText(texto).width > ancho && t > min) { t -= 2; ctx.font = `${peso} ${t}px ${FUENTE}, sans-serif`; }
  let s = texto;
  while (ctx.measureText(s).width > ancho && s.length > 3) s = s.slice(0, -1);
  if (s !== texto) s = s.trimEnd() + '\u2026';
  // relieve (profundidad)
  for (let i = relieve; i >= 1; i--) {
    ctx.fillStyle = i > relieve / 2 ? '#4a3006' : '#7a5410';
    ctx.fillText(s, i * 0.8, i * 1.0);
  }
  // sombra suave
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#b8801c';
  ctx.fillText(s, 0, 0);
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  // cara con degradado dorado
  const g = ctx.createLinearGradient(0, -t * 0.55, 0, t * 0.55);
  g.addColorStop(0, '#fff6c2'); g.addColorStop(0.35, '#ffd86a'); g.addColorStop(0.7, '#e2a52e'); g.addColorStop(1, '#a87118');
  ctx.fillStyle = g;
  ctx.fillText(s, 0, 0);
  ctx.restore();
}

// Plantilla nueva (1671x941): circulo de foto + 3 barras con etiqueta (Nombre / Fecha de ingreso / Usuario).
// Cada barra tiene el texto de la etiqueta ya dibujado; el valor va a la derecha, sin inclinar.
const NUEVA = {
  ancho: 1671,
  circulo: { cx: 417.5, cy: 411.5, rx: 173, ry: 167, rot: 0 },
  filas: {
    nombre: { x: 1030, y: 484, ancho: 375 },
    fecha: { x: 1185, y: 588, ancho: 225 },
    usuario: { x: 1040, y: 692, ancho: 365 }
  }
};

function fechaHoy() {
  try {
    const d = new Date();
    const f = d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Tijuana' });
    const h = d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Tijuana' });
    return f + ' ' + h;
  } catch (_) { return new Date().toISOString().slice(0, 10); }
}

function fotoEnCirculo(ctx, L, foto, c) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(c.cx, c.cy, c.rx, c.ry, c.rot || 0, 0, Math.PI * 2);
  ctx.clip();
  const lado = Math.max(c.rx, c.ry) * 2;
  const esc = lado / Math.min(foto.width, foto.height);
  const w = foto.width * esc, h = foto.height * esc;
  ctx.drawImage(foto, c.cx - w / 2, c.cy - h / 2, w, h);
  ctx.restore();
}

async function generarTarjetaFija({ tipo, fotoBuffer, nombreGrupo, totalMiembros, numero, nombreConocido }) {
  try {
    const L = cargar();
    const base = await imagenPlantilla();
    const W = base.width, H = base.height;
    const nueva = Math.abs(W / H - 1.7758) < 0.02; // proporcion de la plantilla nueva (aunque WhatsApp la haya reducido)
    // la plantilla nueva ya trae "Bienvenido a nuestro grupo": no sirve para despedidas
    if (nueva && tipo === 'bye') return undefined;
    const canvas = L.createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(base, 0, 0);
    if (nueva) ctx.scale(W / NUEVA.ancho, W / NUEVA.ancho);

    const nombre = limpio(nombreConocido, '') || (numero ? '+' + String(numero).replace(/\D/g, '') : 'Nuevo miembro');
    // foto de la persona dentro del circulo (si no hay, queda el pandita)
    let fotoOk = false;
    if (fotoBuffer) {
      try {
        const foto = await L.loadImage(fotoBuffer);
        fotoOk = true;
        if (nueva) fotoEnCirculo(ctx, L, foto, NUEVA.circulo);
        else {
          const c = CIRCULO;
          fotoEnCirculo(ctx, L, foto, c);
        }
      } catch (_) { /* foto ilegible: se queda el pandita */ }
    }

    if (nueva) {
      const F = NUEVA.filas;
      const total = Number.isFinite(Number(totalMiembros)) ? ' (' + Number(totalMiembros).toLocaleString('es-MX') + ')' : '';
      let gname = limpio(nombreGrupo, 'Grupo');
      if (gname.length > 22) gname = gname.slice(0, 21).trimEnd() + '\u2026';
      const grupo = gname + total;
      if (!fotoOk) {
        // sin foto: circulo morado con la inicial en dorado (el hueco de la plantilla es negro)
        const c = NUEVA.circulo;
        ctx.save();
        ctx.beginPath(); ctx.ellipse(c.cx, c.cy, c.rx, c.ry, 0, 0, Math.PI * 2); ctx.clip();
        const g = ctx.createRadialGradient(c.cx, c.cy - 40, 20, c.cx, c.cy, c.rx);
        g.addColorStop(0, '#6d2bd1'); g.addColorStop(1, '#1b0838');
        ctx.fillStyle = g; ctx.fillRect(c.cx - c.rx, c.cy - c.ry, c.rx * 2, c.ry * 2);
        ctx.restore();
        const ini = (nombre.replace(/[^A-Za-z\u00C0-\u017F]/g, '')[0] || '+').toUpperCase();
        dorado(ctx, ini, c.cx, c.cy, { ang: 0, ancho: 300, tam: 190, min: 60, relieve: 8 });
      }
      const o = { ang: 0, alinear: 'left', tam: 40, min: 20, relieve: 2 };
      dorado(ctx, grupo, F.nombre.x, F.nombre.y, { ...o, ancho: F.nombre.ancho });
      dorado(ctx, fechaHoy(), F.fecha.x, F.fecha.y, { ...o, ancho: F.fecha.ancho });
      dorado(ctx, nombre, F.usuario.x, F.usuario.y, { ...o, ancho: F.usuario.ancho });
      return await canvas.encode('jpeg', 92);
    }

    const grupo = limpio(nombreGrupo, 'GRUPO').toUpperCase();
    dorado(ctx, grupo, 1105, 372, { ancho: 625, tam: 76, min: 30, relieve: 7 });

    dorado(ctx, tipo === 'bye' ? 'HASTA PRONTO' : 'BIENVENIDO/A', 1050, 453, { ancho: 420, tam: 28, relieve: 2, ang: 0.05 });

    if (Number.isFinite(Number(totalMiembros))) {
      dorado(ctx, Number(totalMiembros).toLocaleString('es-MX'), 1165, 530, { ancho: 230, tam: 44, relieve: 3, alinear: 'left', ang: 0.04 });
    }

    dorado(ctx, nombre, 930, 587, { ancho: 330, tam: 30, min: 16, relieve: 2, ang: 0.055 });

    return await canvas.encode('jpeg', 92);
  } catch (e) {
    console.error('[bienvenidaFija]', e.message);
    return null;
  }
}

module.exports = { generarTarjetaFija };
