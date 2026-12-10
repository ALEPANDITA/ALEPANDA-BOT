const { resolverEntrada, obtenerDatosDescarga, descargarBuffer, limpiarTexto } = require('../../../lib/dvyerapi');
const { obtenerBusqueda } = require('../../../lib/busquedas');
const { advertencia, error: cajaError } = require('../../../lib/estilo');
const ytd = require('../../../lib/ytdirecto');
const waCache = require('../../../lib/wa-media-cache');

// PARCHE-YTMP3-NUEVO: tarjeta con portada e info antes del audio, .m4a como documento con portada, y respaldo EvoGB (en lib/dvyerapi.js).
const duracion = (s) => {
  s = Math.round(Number(s) || 0);
  if (s <= 0) return '';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
};
const peso = (b) => {
  b = Number(b) || 0;
  if (b <= 0) return '';
  return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
};
// Tarjeta sencilla: portada arriba y los datos de la cancion abajo
function leyenda(i, encabezado = 'DESCARGANDO AUDIO') {
  const l = [`🎧 *${encabezado}*`, '', `📌 *${i.title}*`];
  if (i.author) l.push(`👤 ${i.author}`);
  if (duracion(i.duration)) l.push(`⏱️ ${duracion(i.duration)}`);
  if (peso(i.size)) l.push(`💾 ${peso(i.size)}`);
  if (i.url) l.push(`🔗 ${i.url}`);
  return l.join('\n');
}
const portadaUrl = (i) => i.thumbnail || (ytd.idDeUrl(i.url) ? `https://i.ytimg.com/vi/${ytd.idDeUrl(i.url)}/hqdefault.jpg` : '');
async function enviarTarjeta(sock, jid, msg, info) {
  const texto = leyenda(info);
  const url = portadaUrl(info);
  if (url) {
    try { return await sock.sendMessage(jid, { image: { url }, caption: texto }, { quoted: msg }); } catch (_) { /* sin portada: va solo el texto */ }
  }
  return sock.sendMessage(jid, { text: texto }, { quoted: msg });
}
// Miniatura chiquita (JPEG) para que el documento salga con su portada
async function miniatura(url) {
  try {
    if (!url) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const Jimp = require('jimp');
    const img = await Jimp.read(Buffer.from(await res.arrayBuffer()));
    img.scaleToFit(300, 300).quality(70);
    return await img.getBufferAsync(Jimp.MIME_JPEG);
  } catch (_) { return null; }
}

module.exports = {
  name: 'ytmp3',
  aliases: ['yta', 'ytaudio', 'm4a'],
  category: 'download',
  description: 'Descarga el audio de YouTube con su portada e info. Uso: .ytmp3 <nombre, link o numero de .ytsearch>. Con .m4a lo manda como documento con portada.',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const input = limpiarTexto(texto.trim().split(/\s+/).slice(1).join(' '));
    // .m4a = el audio como documento (con portada y datos); lo demas = tarjeta con portada y el audio
    const usado = String(texto.trim().split(/\s+/)[0] || '').replace(/^[^a-z0-9]+/i, '').toLowerCase();
    const comoDocumento = usado === 'm4a';

    if (!input) {
      return sock.sendMessage(jid, {
        text: advertencia(`Uso: ${prefix}ytmp3 <link, nombre de la cancion, o numero de ${prefix}ytsearch>`, { titulo: 'FALTA INFORMACION' })
      });
    }

    try {
      let resuelto;

      if (/^\d+$/.test(input)) {
        const deLaBusqueda = obtenerBusqueda(jid, input);
        if (!deLaBusqueda) {
          return sock.sendMessage(jid, {
            text: advertencia(`No hay una busqueda reciente con ese numero. Usa ${prefix}ytsearch primero.`, { titulo: 'SIN RESULTADOS' })
          });
        }
        resuelto = deLaBusqueda;
      } else {
        resuelto = await resolverEntrada(input);
      }

      if (!resuelto?.url) {
        return sock.sendMessage(jid, { text: cajaError('No se pudo identificar un video.') });
      }

      // La tarjeta sale al mismo tiempo que se prepara la descarga (no la frena) y el audio siempre llega despues.
      // Con .m4a no hay tarjeta aparte: la portada y los datos van en el propio documento.
      let avisoP = Promise.resolve();
      const avisar = (info) => { if (!comoDocumento) avisoP = enviarTarjeta(sock, jid, msg, info).catch(() => {}); };
      if (resuelto.title) avisar({ title: resuelto.title, author: resuelto.author, duration: resuelto.duration, thumbnail: resuelto.thumbnail, url: resuelto.url });

      // Cancion ya enviada antes: se reenvia con el recibo de WhatsApp, al instante
      const idVideo = ytd.idDeUrl(resuelto.url);
      if (!comoDocumento && waCache.leer(idVideo)) {
        await avisoP;
        require('../../../lib/webmusica').guardarDeBot(sock, msg, resuelto); // PARCHE-MUSICA-BOT
        if (await waCache.reenviar(sock, jid, idVideo)) return;
      }

      // Si se pidio con un link no se sabe el nombre hasta bajarla: la tarjeta sale justo antes del audio.
      const datos = await obtenerDatosDescarga('ytmp3', resuelto.url);
      const buffer = await descargarBuffer(datos.remoteUrl);
      const titulo = datos.title || resuelto.title || 'YouTube MP3';
      const info = { title: titulo, author: datos.author || resuelto.author, duration: datos.duration || resuelto.duration, thumbnail: datos.thumbnail || resuelto.thumbnail, url: resuelto.url };
      if (!resuelto.title) avisar(info);
      await avisoP;

      if (comoDocumento) {
        const mini = await miniatura(portadaUrl(info));
        await sock.sendMessage(jid, {
          document: buffer,
          mimetype: 'audio/mpeg',
          fileName: `${titulo}.mp3`,
          ...(mini ? { jpegThumbnail: mini } : {}),
          caption: leyenda({ ...info, size: buffer.length }, 'TU AUDIO')
        }, { quoted: msg });
        require('../../../lib/webmusica').guardarDeBot(sock, msg, { ...resuelto, url: resuelto.url, title: titulo }, { buffer }); // PARCHE-MUSICA-BOT
        return;
      }

      const enviado = await sock.sendMessage(jid, {
        audio: buffer,
        // El archivo que entrega la descarga es MP3 real, asi que se etiqueta como audio/mpeg
        // (iPhone confia en la etiqueta; el audio en si NO se vuelve a codificar).
        mimetype: 'audio/mpeg',
        fileName: `${titulo}.mp3`
      });
      waCache.guardar(idVideo, enviado); // para reenviarla al instante la proxima vez
      require('../../../lib/webmusica').guardarDeBot(sock, msg, { ...resuelto, url: resuelto.url, title: titulo }, { buffer }); // PARCHE-MUSICA-BOT
    } catch (err) {
      console.error(err);
      const textoError = err.code === 'NO_API_KEY'
        ? err.message
        : `No se pudo descargar el audio: ${err.message}`;
      await sock.sendMessage(jid, { text: cajaError(textoError) });
    }
  }
};
