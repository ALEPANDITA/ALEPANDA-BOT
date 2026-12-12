// .ver -> responde a un mensaje de "ver una vez" (foto, video o nota de voz) y el bot lo reenvia como normal.
// Logica del .ver de GataBot (readviewonce.js) portada a este bot: baja el contenido de la cita con
// downloadContentFromMessage. Si eso no alcanza, usa lo que el bot guardo cuando el mensaje LLEGO (lib/vistaunica.js).
const medios = require('../../lib/ia-medios');
const vistaunica = require('../../lib/vistaunica');
const { leerConfig } = require('../../lib/config');
const { esOwnerBot } = require('../../lib/permisos');

let dcm = null;
try { dcm = require('@whiskeysockets/baileys').downloadContentFromMessage; } catch (_) { /* sin baileys */ }

const TIPOS = ['imageMessage', 'videoMessage', 'audioMessage'];
const NOMBRE_TIPO = { imageMessage: 'imagen', videoMessage: 'video', audioMessage: 'nota de voz' };

// Busca el nodo imagen/video/audio dentro de la cita (con o sin envoltorio viewOnce)
function nodoDe(m, prof = 0) {
  if (!m || typeof m !== 'object' || prof > 6) return null;
  for (const t of TIPOS) if (m[t]) return { tipo: t, nodo: m[t] };
  for (const k of Object.keys(m)) {
    const v = m[k];
    if (v && typeof v === 'object' && v.message) { const r = nodoDe(v.message, prof + 1); if (r) return r; }
  }
  return null;
}

async function bajar(nodo, tipo) {
  if (!dcm) throw new Error('baileys sin downloadContentFromMessage');
  const stream = await dcm(nodo, tipo.replace('Message', ''));
  if (!stream) throw new Error('sin stream');
  const partes = [];
  for await (const c of stream) partes.push(c);
  const b = Buffer.concat(partes);
  if (!b.length) throw new Error('vacio');
  return b;
}

module.exports = {
  name: 'ver',
  aliases: ['readviewonce', 'read', 'viewonce'],
  category: 'fun',
  description: 'Responde a un mensaje "ver una vez" con .ver para reenviarlo como normal',
  execute: async (sock, jid, msg) => {
    const responder = (t) => sock.sendMessage(jid, { text: t }, { quoted: msg });
    const ctx = medios.contextoDe(medios.desenvolver(msg.message));
    const citado = ctx.quotedMessage;
    if (!citado) return responder('*Responde a un mensaje de una sola vez "ViewOnce" para ver su contenido.*');

    const detalles = [];
    let buffer = null, tipo = null, nodo = null;

    // 1) Como GataBot: bajar directo el nodo de la cita
    const deCita = nodoDe(citado);
    if (deCita) {
      tipo = deCita.tipo; nodo = deCita.nodo;
      try { buffer = await bajar(nodo, tipo); } catch (e) { detalles.push('cita: ' + String((e && e.message) || e).slice(0, 160)); }
    }

    // 2) Respaldo: lo que el bot vio llegar (trae la llave completa)
    if (!buffer) {
      try {
        const guardado = vistaunica.buscar(ctx.stanzaId);
        const g = guardado && nodoDe(guardado.message);
        if (g) {
          tipo = g.tipo; nodo = g.nodo;
          try { buffer = await bajar(g.nodo, g.tipo); }
          catch (e) {
            const a = vistaunica.analizar(guardado.message);
            if (a) buffer = await medios.descargar(sock, { key: guardado.key, message: guardado.message }, { tipo: a.tipo, nodo: a.nodo });
          }
        } else detalles.push('el bot no lo vio llegar');
      } catch (e) { detalles.push('guardado: ' + String((e && e.message) || e).slice(0, 160)); }
    }

    if (!tipo) return responder('*❌ No es un mensaje de imagen, video o audio ViewOnce.*');
    if (!buffer || !buffer.length) {
      console.error('[ver] no se pudo recuperar:', detalles.join(' | '));
      await responder(vistaunica.esVacio(ctx.stanzaId)
        ? '*⚠️ Ese "ver una vez" llegó vacío:* WhatsApp ya no entrega su contenido a bots vinculados como este.' // PARCHE-VU-AVISO
        : '*❌ No se pudo descargar el contenido.* WhatsApp ya no entrega los "ver una vez" a bots vinculados, o nunca llegó con su llave.');
      try {
        if (await esOwnerBot(sock, leerConfig(), msg)) await sock.sendMessage(jid, { text: `🔧 (owner) ${NOMBRE_TIPO[tipo]} · ${detalles.join(' | ')}`.slice(0, 600) }, { quoted: msg });
      } catch (_) { /* sin detalle */ }
      return;
    }

    const caption = (nodo.caption || '').toString();
    if (tipo === 'imageMessage') await sock.sendMessage(jid, { image: buffer, caption }, { quoted: msg });
    else if (tipo === 'videoMessage') await sock.sendMessage(jid, { video: buffer, caption, mimetype: 'video/mp4' }, { quoted: msg });
    else await sock.sendMessage(jid, { audio: buffer, mimetype: 'audio/ogg; codecs=opus', ptt: !!nodo.ptt }, { quoted: msg });
  }
};
