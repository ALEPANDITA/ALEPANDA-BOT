const U = require('../../lib/gata-util');
const { exito, error: cajaError } = require('../../lib/estilo');

const COLORES = { rojo:'#F44336', red:'#F44336', azul:'#2196F3', blue:'#2196F3', azuloscuro:'#0D47A1', celeste:'#03A9F4', cian:'#00BCD4', cyan:'#00BCD4', turquesa:'#009688', verde:'#25D366', green:'#25D366', verdeoscuro:'#1B5E20', morado:'#9C27B0', purple:'#9C27B0', violeta:'#673AB7', indigo:'#3F51B5', rosa:'#E91E63', pink:'#E91E63', naranja:'#FF5722', orange:'#FF5722', amarillo:'#FFC107', yellow:'#FFC107', dorado:'#FFB300', vino:'#880E4F', cafe:'#795548', gris:'#607D8B', negro:'#121212', black:'#121212', blanco:'#FFFFFF', white:'#FFFFFF' };
const ALEATORIOS = Object.values(COLORES);
const TEMAS = { azul:'Royal-Blue@Tonal', 'royal-blue':'Royal-Blue@Tonal', royalblue:'Royal-Blue@Tonal', rojo:'Crimson@Tonal', crimson:'Crimson@Tonal', verde:'Emerald@Tonal', emerald:'Emerald@Tonal', morado:'Violet@Tonal', violet:'Violet@Tonal', rosa:'Rose@Tonal', rose:'Rose@Tonal', naranja:'Sunset@Tonal', sunset:'Sunset@Tonal', negro:'Graphite@Tonal', graphite:'Graphite@Tonal' };
const SIN_IMAGEN = new Set(['tema','theme','temas','themes','colores','colors','ayuda','help','reset','clear','quitar','default','predeterminado']);
const AYUDA = new Set(['temas','themes','colores','colors','ayuda','help']);

const limpiar = (t) => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function temaDirecto(tok) {
  const t = String(tok || '').trim();
  if (!t) return null;
  if (t.includes('@')) return t;
  const n = limpiar(t).replace(/@.*$/, '');
  return TEMAS[n] || TEMAS[n.replace(/\s+/g, '')] || null;
}
function colorHex(tok) {
  const c = limpiar(tok);
  if (!c) return null;
  if (c === 'random' || c === 'aleatorio') return ALEATORIOS[Math.floor(Math.random() * ALEATORIOS.length)];
  if (COLORES[c]) return COLORES[c];
  const m = c.match(/^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return null;
  let h = m[1].toUpperCase();
  if (h.length === 3) h = [...h].map((x) => x + x).join('');
  else if (h.length === 8) h = h.slice(2);
  return '#' + h;
}
const argb = (hex, a = 255) => { const c = hex.replace('#', ''); return (((a & 255) << 24) | (parseInt(c.slice(0, 2), 16) << 16) | (parseInt(c.slice(2, 4), 16) << 8) | parseInt(c.slice(4, 6), 16)) >>> 0; };
const oscurecer = (hex, f) => { const c = hex.replace('#', ''); const k = (v) => Math.max(0, Math.min(255, Math.round(v))); return (((255) << 24) | (k(parseInt(c.slice(0, 2), 16) * f) << 16) | (k(parseInt(c.slice(2, 4), 16) * f) << 8) | k(parseInt(c.slice(4, 6), 16) * f)) >>> 0; };
const esquema = (raw) => { const t = String(raw).trim(); const m = TEMAS[t.replace(/@.*$/, '').toLowerCase()]; return m || (t.includes('@') ? t : `${t}@Tonal`); };
const valorFlag = (args, flags) => { const i = args.findIndex((a) => flags.includes(a.toLowerCase())); return i === -1 || !args[i + 1] ? undefined : args[i + 1]; };
const bytes = (v) => (v instanceof Uint8Array ? v : typeof v === 'string' ? Buffer.from(v, 'base64') : new Uint8Array());

async function mandarTema(sock, jid, ajuste) {
  const baileys = require('@whiskeysockets/baileys');
  const proto = baileys.proto;
  if (!proto || !proto.Message || !proto.Message.ChatThemeSetting) {
    throw new Error('Tu version de Baileys no soporta temas de chat (falta ChatThemeSetting).');
  }
  const tipo = (proto.Message.ProtocolMessage && proto.Message.ProtocolMessage.Type && proto.Message.ProtocolMessage.Type.CHAT_THEME_SETTING) || 34;
  const yo = (sock.user && sock.user.id) || jid;
  const wa = baileys.generateWAMessageFromContent(jid, { protocolMessage: { type: tipo, chatThemeSetting: { settingTimestampMs: Date.now(), ...ajuste } } }, { userJid: yo });
  if (!wa.message || !wa.key || !wa.key.id) throw new Error('No se pudo construir el mensaje del tema.');
  await sock.relayMessage(jid, wa.message, { messageId: wa.key.id, additionalAttributes: { type: 'media' } });
}

module.exports = {
  name: 'fondo',
  aliases: ['fondogrupo', 'wallpaper', 'chattheme', 'setfondo'],
  category: 'admin',
  groupOnly: false, // FONDO-PRIVADO: tambien en chats privados (ahi no se pide admin)
  description: 'Cambia el fondo y tema del chat (grupo para todos, o tu chat privado con el bot). Foto, color, tema, default o reset',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (String(jid).endsWith('@g.us') && !(await U.exigirAdmin(sock, jid, msg, { bot: false }))) return;
    const args = String(texto || '').trim().split(/\s+/).slice(1).filter(Boolean);
    const sub = (args[0] || '').toLowerCase();
    const responder = (t) => sock.sendMessage(jid, { text: t }, { quoted: msg });
    const ok = (t) => responder(exito(t, { titulo: 'FONDO DE GRUPO' }));
    const reaccion = (e) => sock.sendMessage(jid, { react: { text: e, key: msg.key } }).catch(() => {});

    const propia = !!(msg.message && msg.message.imageMessage);
    const q = U.citado(msg);
    const citada = !!(q && q.imageMessage);
    const usaImagen = !SIN_IMAGEN.has(sub) && (propia || (citada && (!sub || (!colorHex(sub) && !temaDirecto(sub)))));

    try {
      if (usaImagen) {
        await reaccion('⏳');
        const buf = await U.imagen(msg);
        if (!buf || !buf.length) throw new Error('No se pudo descargar la imagen.');
        // FONDO-SUBIDA: igual que el fork Toxic-Baileys (tipo de media chat-wallpaper-image)
        const { encryptedStream } = require('@whiskeysockets/baileys');
        if (typeof encryptedStream !== 'function') throw new Error('Tu Baileys no exporta encryptedStream.');
        const { mediaKey, encFilePath, fileSha256, fileEncSha256 } = await encryptedStream(buf, 'chat-wallpaper-image', { logger: sock.logger });
        let directPath;
        try {
          const sube = await sock.waUploadToServer(encFilePath, { mediaType: 'chat-wallpaper-image', fileEncSha256B64: fileEncSha256.toString('base64'), timeoutMs: 60000 });
          directPath = sube && sube.directPath;
        } finally { require('fs').promises.unlink(encFilePath).catch(() => {}); }
        if (!directPath) throw new Error('La subida del fondo no devolvio directPath.');
        const img = { directPath, mediaKey, fileEncSha256, fileSha256 };
        const dim = args.find((a) => /^0?\.\d+$|^1(\.0+)?$|^0$/.test(a));
        const dimLevel = dim ? Math.max(0, Math.min(1, parseFloat(dim))) : 0;
        const t = valorFlag(args, ['-t', '--tema']);
        const ajuste = { customImage: { directPath: img.directPath, mediaKey: bytes(img.mediaKey), fileEncSha256: bytes(img.fileEncSha256), fileSha256: bytes(img.fileSha256), dimLevel } };
        if (t) ajuste.colorSchemeId = esquema(t);
        await mandarTema(sock, jid, ajuste);
        await reaccion('✅');
        return ok('Fondo personalizado aplicado para todo el grupo.' + (t ? `\nTema: ${esquema(t)}` : ''));
      }

      if (!args.length || AYUDA.has(sub)) {
        return responder([
          '🎨 *FONDO Y TEMA DE GRUPO*', '',
          `• Foto propia: manda o responde a una foto con *${prefix}fondo* (opcional: oscuridad 0 a 1, y *-t <tema>*)`,
          `• Color sólido: *${prefix}fondo rojo*, *${prefix}fondo #1A1A2E -nodoodle* o *${prefix}fondo random*`,
          `• Tema tonal: *${prefix}fondo tema Royal-Blue* o directo *${prefix}fondo violet*`,
          '• Temas: Royal-Blue, Crimson, Emerald, Violet, Rose, Sunset, Graphite',
          `• Predeterminado: *${prefix}fondo default*`,
          `• Quitar fondo: *${prefix}fondo reset*`
        ].join('\n'));
      }

      await reaccion('⏳');

      if (['reset', 'clear', 'quitar'].includes(sub)) {
        await mandarTema(sock, jid, { clearTheme: true });
        await reaccion('✅');
        return ok('Fondo y tema restablecidos para todo el grupo.');
      }
      if (['default', 'predeterminado'].includes(sub)) {
        const doodle = !args.some((a) => ['-nodoodle', '--nodoodle', 'sindoodle'].includes(a.toLowerCase()));
        await mandarTema(sock, jid, { defaultWallpaper: { isDoodleEnabled: doodle } });
        await reaccion('✅');
        return ok('Fondo predeterminado aplicado al grupo.');
      }
      if (sub === 'tema' || sub === 'theme') {
        const raw = args.slice(1).join(' ').trim();
        if (!raw) { await reaccion('❓'); return responder(`Indica el tema. Ejemplo: ${prefix}fondo tema Royal-Blue\nTemas: Royal-Blue, Crimson, Emerald, Violet, Rose, Sunset, Graphite`); }
        const id = esquema(raw);
        await mandarTema(sock, jid, { colorSchemeId: id });
        await reaccion('✅');
        return ok(`Tema aplicado: ${id}`);
      }

      const claro = colorHex(args[0] || '');
      if (!claro) {
        const directo = temaDirecto(args[0]) || temaDirecto(args.join(' '));
        if (directo) {
          await mandarTema(sock, jid, { colorSchemeId: directo });
          await reaccion('✅');
          return ok(`Tema aplicado: ${directo}`);
        }
        await reaccion('❓');
        return responder(cajaError(`Color u opción no reconocida: ${args[0]}.\nUsa una imagen, un color (rojo, #1A1A2E, random), un tema (violet, royal-blue), default o reset.`));
      }
      const doodle = !args.some((a) => ['-nodoodle', '--nodoodle', 'sindoodle'].includes(a.toLowerCase()));
      const oscuroArg = valorFlag(args, ['-dark', '--dark']);
      const oscuro = oscuroArg ? colorHex(oscuroArg) : null;
      const t = valorFlag(args, ['-t', '--tema']);
      const ajuste = { solidColor: {
        backgroundLightArgb: argb(claro),
        backgroundDarkArgb: oscuro ? argb(oscuro) : oscurecer(claro, 0.35),
        isDoodleEnabled: doodle,
        doodleLightArgb: oscurecer(claro, 0.82),
        doodleDarkArgb: oscuro ? oscurecer(oscuro, 1.35) : oscurecer(claro, 0.55)
      } };
      if (t) ajuste.colorSchemeId = esquema(t);
      await mandarTema(sock, jid, ajuste);
      await reaccion('✅');
      return ok(`Fondo sólido ${claro} aplicado para todo el grupo.` + (t ? `\nTema: ${esquema(t)}` : ''));
    } catch (e) {
      console.error('[fondo]', e);
      await reaccion('❌');
      return responder(cajaError(`Error al aplicar el fondo:\n${e.message}`));
    }
  }
};
