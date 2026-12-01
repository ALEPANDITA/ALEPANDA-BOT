// Utilidades para los comandos traidos de GataBot (admin de grupo, owner y herramientas)
const { esAdminDelGrupo, esAdminDelBot, esOwnerBot } = require('./permisos');
const { leerConfig } = require('./config');
const { advertencia } = require('./estilo');

const args = (texto) => String(texto || '').trim().split(/\s+/).slice(1).join(' ').trim();
const aviso = (sock, jid, msg, t, titulo = 'AVISO') => sock.sendMessage(jid, { text: advertencia(t, { titulo }) }, { quoted: msg });

async function exigirAdmin(sock, jid, msg, { bot = true } = {}) {
  const r = await esAdminDelGrupo(sock, jid, msg.key.participant || msg.key.remoteJid, msg).catch(() => ({}));
  if (!r.esAdmin && !(await esOwnerBot(sock, leerConfig(), msg).catch(() => false))) { await aviso(sock, jid, msg, 'Solo un admin puede usar este comando.', 'SIN PERMISOS'); return false; }
  if (bot && !(await esAdminDelBot(sock, jid))) { await aviso(sock, jid, msg, 'Necesito ser admin del grupo para hacer esto.', 'ME FALTAN PERMISOS'); return false; }
  return true;
}
async function exigirOwner(sock, jid, msg) {
  if (await esOwnerBot(sock, leerConfig(), msg).catch(() => false)) return true;
  await aviso(sock, jid, msg, 'Solo un owner del bot puede usar este comando.', 'SIN PERMISOS');
  return false;
}
// a quien se menciona o se responde
const objetivo = (msg) => {
  const ci = (msg.message && (msg.message.extendedTextMessage || {}).contextInfo) || {};
  return (ci.mentionedJid && ci.mentionedJid[0]) || ci.participant || null;
};
const citado = (msg) => {
  const m = msg.message || {};
  for (const k of Object.keys(m)) { const ci = m[k] && m[k].contextInfo; if (ci && ci.quotedMessage) return ci.quotedMessage; }
  return null;
};
// imagen del mensaje (la propia con pie de foto, o la que se cita). Devuelve Buffer o null.
async function imagen(msg) {
  const { downloadMediaMessage } = require('@whiskeysockets/baileys');
  const m = msg.message || {};
  const q = citado(msg);
  try {
    if (m.imageMessage) return await downloadMediaMessage(msg, 'buffer', {});
    if (q && q.imageMessage) return await downloadMediaMessage({ message: q }, 'buffer', {});
    if (q && q.stickerMessage) return await downloadMediaMessage({ message: q }, 'buffer', {});
  } catch (_) { /* sin imagen */ }
  return null;
}
async function web(url, opc = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), opc.timeout || 25000);
  try { return await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ALEPANDA-BOT)', ...(opc.headers || {}) }, signal: ctl.signal, method: opc.method, body: opc.body }); }
  finally { clearTimeout(t); }
}
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = { args, aviso, exigirAdmin, exigirOwner, objetivo, citado, imagen, web, dormir };
