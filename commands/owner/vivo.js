const { leerConfig } = require('../../lib/config');
const { esOwnerBot } = require('../../lib/permisos');
function raro(k, v) {
  const o = this[k];
  if (Buffer.isBuffer(o) || o instanceof Uint8Array) {
    const b = Buffer.from(o);
    return `<Buffer ${b.length}b: ${b.toString('base64').slice(0, 64)}${b.length > 48 ? '...' : ''}>`;
  }
  if (o && typeof o === 'object' && typeof o.low === 'number' && 'high' in o) return Number(typeof o.toString === 'function' && o.toString !== Object.prototype.toString ? o.toString() : o.low);
  if (typeof o === 'bigint') return o.toString();
  return v;
}
function ctxDe(m) {
  let x = m;
  for (let i = 0; i < 6 && x; i++) {
    const k = Object.keys(x).find((n) => x[n] && typeof x[n] === 'object' && (x[n].contextInfo || x[n].message));
    if (!k) return null;
    if (x[k].contextInfo?.quotedMessage) return x[k].contextInfo;
    x = x[k].message || null;
  }
  return null;
}
function tipos(m) {
  const out = [];
  let x = m;
  for (let i = 0; i < 6 && x && typeof x === 'object'; i++) {
    const k = Object.keys(x).find((n) => n !== 'messageContextInfo' && n !== 'contextInfo');
    if (!k) break;
    out.push(k);
    x = x[k] && x[k].message ? x[k].message : null;
  }
  return out;
}
module.exports = {
  name: 'vivo', aliases: ['vivostick', 'estructura'], category: 'fun', description: 'Muestra como esta armado cualquier mensaje (responde a uno). .vivo = resumen, .vivo full = JSON completo. Solo owner.',
  execute: async (sock, jid, msg, { texto } = {}) => {
    if (!(await esOwnerBot(sock, leerConfig(), msg))) return sock.sendMessage(jid, { text: 'Solo un owner del bot puede usar este comando.' }, { quoted: msg });
    const full = /\bfull\b/i.test(texto || '');
    const c = ctxDe(msg.message);
    const q = c?.quotedMessage;
    let salida;
    if (full) salida = JSON.stringify(msg, raro, 2);
    else if (q) salida = 'Tipo: ' + tipos(q).join(' > ') + '\n\n' + JSON.stringify(q, raro, 2);
    else salida = 'Sin respuesta, este es el mensaje:\nTipo: ' + tipos(msg.message).join(' > ') + '\n\n' + JSON.stringify(msg.message, raro, 2);
    if (salida.length > 3500) {
      return sock.sendMessage(jid, { document: Buffer.from(salida), mimetype: 'application/json', fileName: 'vivo.json' }, { quoted: msg });
    }
    return sock.sendMessage(jid, { text: '```' + salida + '```' }, { quoted: msg });
  }
};
