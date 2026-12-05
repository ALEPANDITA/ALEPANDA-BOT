// PARCHE-SINFONDO: detecta el color del fondo (esquinas del primer cuadro) para quitarlo con ffmpeg colorkey.
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { execFile } = require('child_process');
const COLORES = { verde: '0x00B140', azul: '0x0047BB', blanco: '0xFFFFFF', negro: '0x000000', rojo: '0xD00000' };
const PALABRAS = ['sinfondo', 'quitarfondo', 'fondo', 'nofondo'];

function lectura(texto) { // devuelve { activo, colorForzado, resto }
  const p = String(texto || '').trim().split(/\s+/);
  const cmd = p.shift();
  const i = p.findIndex((w) => PALABRAS.includes(w.toLowerCase()));
  if (i !== 0) return { activo: false, resto: [cmd, ...p].join(' ') };
  p.shift();
  let colorForzado = null;
  if (p.length && COLORES[p[0].toLowerCase()]) colorForzado = COLORES[p.shift().toLowerCase()];
  return { activo: true, colorForzado, resto: [cmd, ...p].join(' ') };
}

function primerCuadro(videoBuffer) {
  const f = path.join(os.tmpdir(), 'qf_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex') + '.mp4');
  fs.writeFileSync(f, videoBuffer);
  return new Promise((res, rej) => execFile('ffmpeg', ['-v', 'error', '-i', f, '-frames:v', '1', '-vf', 'scale=64:64', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1 << 20, timeout: 30000 }, (e, so) => { try { fs.unlinkSync(f); } catch (_) {} if (e || !so || so.length < 64 * 64 * 3) rej(e || new Error('sin cuadro')); else res(so); }));
}

// Devuelve '0xRRGGBB' o lanza Error('FONDO_NO_LISO')
async function detectarColorFondo(videoBuffer) {
  const raw = await primerCuadro(videoBuffer);
  const px = (x, y) => { const o = (y * 64 + x) * 3; return [raw[o], raw[o + 1], raw[o + 2]]; };
  const prom = (x0, y0) => { let r = 0, g = 0, b = 0, n = 0; for (let y = y0; y < y0 + 6; y++) for (let x = x0; x < x0 + 6; x++) { const c = px(x, y); r += c[0]; g += c[1]; b += c[2]; n++; } return [r / n, g / n, b / n]; };
  const esq = [prom(0, 0), prom(58, 0), prom(0, 58), prom(58, 58)];
  const m = [0, 1, 2].map((k) => esq.reduce((a, c) => a + c[k], 0) / 4);
  const maxDist = Math.max(...esq.map((c) => Math.hypot(c[0] - m[0], c[1] - m[1], c[2] - m[2])));
  if (maxDist > 60) throw new Error('FONDO_NO_LISO');
  return '0x' + m.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

module.exports = { lectura, detectarColorFondo, COLORES };
