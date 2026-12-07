// PARCHE-PANEL-PRO: ejecuta comandos que manda el panel de owner DENTRO de un subbot (con su propia sesion/config).
// El panel deja un archivo en subbots/<id>/panel/<id>.req.json; el subbot lo ejecuta con un "sock" falso que CAPTURA lo que el comando
// mandaria a WhatsApp (no se manda nada a ningun chat real) y deja la respuesta en <id>.res.json (+ los archivos generados).
'use strict';
const fs = require('fs');
const path = require('path');
const { SUPER_OWNER } = require('./superowner');
const PELIGRO = /child_process|process\.exit|\beval\s*\(|new Function\(/;
const MAX_ARCHIVO = 25 * 1024 * 1024, TOPE_MS = 90000, JID_PANEL = 'panel@s.whatsapp.net';
const raiz = path.join(__dirname, '..');

function rutaDe(cmd) { // archivo del comando (para revisar que no sea peligroso)
  try {
    if (cmd._rutaArchivo) return cmd._rutaArchivo;
    const base = path.join(raiz, 'commands');
    for (const cat of fs.readdirSync(base)) { const f = path.join(base, cat, cmd.name + '.js'); if (fs.existsSync(f)) return f; }
  } catch (_) { /* sin ruta */ }
  return null;
}
function esPeligroso(cmd) {
  try { if (PELIGRO.test(String(cmd.execute))) return true; const f = rutaDe(cmd); if (f && PELIGRO.test(fs.readFileSync(f, 'utf8'))) return true; } catch (_) { /* se deja pasar */ }
  return false;
}
const extDe = (k, c) => {
  const mt = String(c.mimetype || '').toLowerCase();
  if (k === 'sticker') return 'webp';
  if (k === 'image') return /png/.test(mt) ? 'png' : /webp/.test(mt) ? 'webp' : /gif/.test(mt) ? 'gif' : 'jpg';
  if (k === 'video') return 'mp4';
  if (k === 'audio') return /ogg|opus/.test(mt) ? 'ogg' : /mp4|m4a|aac/.test(mt) ? 'm4a' : 'mp3';
  const e = String(c.fileName || '').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5);
  return e || 'bin';
};

async function ejecutar({ id, comandos, sock, config }, texto, rid, dir) {
  const prefix = (config && config.prefix) || '.';
  const t = String(texto || '').trim();
  if (!t) return { salida: [{ tipo: 'texto', texto: 'Escribe un comando.' }] };
  const sinP = t.startsWith(prefix) ? t.slice(prefix.length) : t.replace(/^[.!#/]/, '');
  const args = sinP.trim().split(/\s+/);
  const cmd = comandos.get((args[0] || '').toLowerCase());
  if (!cmd) return { salida: [{ tipo: 'texto', texto: 'El comando "' + args[0] + '" no existe en este subbot.' }] };
  if (cmd.groupOnly) return { salida: [{ tipo: 'texto', texto: 'Ese comando es solo para grupos; la consola del panel no es un grupo.' }] };
  if (esPeligroso(cmd)) return { salida: [{ tipo: 'texto', texto: 'Ese comando no se puede lanzar desde el panel (ejecuta código o procesos del servidor).' }] };

  const salida = []; let n = 0;
  const guardar = (k, c) => {
    const f = c[k]; let buf = Buffer.isBuffer(f) ? f : null, url = null;
    if (!buf && f && typeof f === 'object' && typeof f.url === 'string') {
      if (/^https?:\/\//i.test(f.url)) url = f.url;
      else { try { const s = fs.statSync(f.url); if (s.isFile() && s.size <= MAX_ARCHIVO) buf = fs.readFileSync(f.url); } catch (_) { /* sin archivo */ } }
    }
    const item = { tipo: k, texto: c.caption || c.fileName || '' };
    if (buf && buf.length <= MAX_ARCHIVO) { const nombre = rid + '-' + (++n) + '.' + extDe(k, c); fs.writeFileSync(path.join(dir, nombre), buf); item.archivo = nombre; }
    else if (url) item.url = url;
    else return;
    salida.push(item);
  };
  const capturar = async (c) => {
    if (!c) return { key: { id: 'PANEL' } };
    if (c.text != null) salida.push({ tipo: 'texto', texto: String(c.text) });
    for (const k of ['image', 'video', 'audio', 'sticker', 'document']) if (c[k]) guardar(k, c);
    if (salida.length > 30) salida.length = 30;
    return { key: { id: 'PANEL' + Date.now(), remoteJid: JID_PANEL, fromMe: true } };
  };
  const pasa = (nombre) => (typeof sock[nombre] === 'function' ? (...a) => sock[nombre](...a) : async () => undefined);
  const falso = new Proxy({
    sendMessage: (_j, c) => capturar(c), relayMessage: async () => { throw new Error('No disponible desde el panel'); },
    user: sock.user, onWhatsApp: pasa('onWhatsApp'), profilePictureUrl: pasa('profilePictureUrl'), fetchStatus: pasa('fetchStatus'),
    getBusinessProfile: pasa('getBusinessProfile'), updateMediaMessage: pasa('updateMediaMessage'), signalRepository: sock.signalRepository, authState: sock.authState
  }, { get: (o, p) => (p in o ? o[p] : async () => undefined) });
  const texto2 = prefix + sinP.trim();
  const msg = { key: { remoteJid: JID_PANEL, fromMe: true, id: 'PANEL' + rid, participant: SUPER_OWNER }, pushName: 'Panel owner', message: { conversation: texto2 }, messageTimestamp: Math.floor(Date.now() / 1000) };
  const t0 = Date.now();
  try {
    if (!(await require('./nsfw').permitirNsfw(falso, JID_PANEL, msg, cmd, { prefix }))) return { salida, ms: Date.now() - t0 };
    await Promise.race([cmd.execute(falso, JID_PANEL, msg, { prefix, texto: texto2, comandos, esSubbot: true, subbotId: id }), new Promise((_, no) => setTimeout(() => no(new Error('El comando tardó demasiado.')), TOPE_MS))]);
  } catch (e) { salida.push({ tipo: 'texto', texto: 'Error: ' + e.message }); }
  if (!salida.length) salida.push({ tipo: 'texto', texto: '(el comando no devolvió nada)' });
  return { salida, ms: Date.now() - t0 };
}

function arrancar({ id, comandos, getSock, getConfig }) {
  const dir = path.join(raiz, 'subbots', String(id), 'panel');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { return; }
  let ocupado = false;
  setInterval(async () => {
    if (ocupado) return; ocupado = true;
    try {
      const viejo = Date.now() - 15 * 60000;
      for (const n of fs.readdirSync(dir)) { const f = path.join(dir, n); try { if (fs.statSync(f).mtimeMs < viejo) fs.unlinkSync(f); } catch (_) { /* ya no esta */ } }
      for (const n of fs.readdirSync(dir).filter((x) => /^[a-f0-9]{16}\.req\.json$/.test(x)).sort()) {
        const rid = n.slice(0, 16), f = path.join(dir, n); let req = null;
        try { req = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { /* danado */ }
        try { fs.unlinkSync(f); } catch (_) { /* ya no esta */ }
        if (!req || Date.now() - req.t > 60000) continue;
        const sock = getSock();
        const res = sock ? await ejecutar({ id, comandos, sock, config: getConfig() }, req.texto, rid, dir).catch((e) => ({ salida: [{ tipo: 'texto', texto: 'Error: ' + e.message }] })) : { salida: [{ tipo: 'texto', texto: 'El subbot no tiene conexión ahora mismo.' }] };
        fs.writeFileSync(path.join(dir, rid + '.res.json'), JSON.stringify(res));
      }
    } catch (_) { /* nunca debe tumbar al subbot */ }
    ocupado = false;
  }, 1000);
}
module.exports = { arrancar, ejecutar };
