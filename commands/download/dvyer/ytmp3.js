const { resolverEntrada, obtenerDatosDescarga, descargarBuffer, limpiarTexto } = require('../../../lib/dvyerapi');
const { obtenerBusqueda } = require('../../../lib/busquedas');
const { advertencia, error: cajaError } = require('../../../lib/estilo');
const ytd = require('../../../lib/ytdirecto');
const waCache = require('../../../lib/wa-media-cache');

module.exports = {
  name: 'ytmp3',
  aliases: ['yta', 'ytaudio'],
  category: 'download',
  description: 'Descarga el audio de YouTube, como .play pero solo con un texto simple. Uso: .ytmp3 <nombre de la cancion, link o numero de .ytsearch>',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const input = limpiarTexto(texto.trim().split(/\s+/).slice(1).join(' '));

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

      // Un texto simple con el nombre de la cancion. Sale al mismo tiempo que se prepara la descarga
      // (no la frena) y el audio siempre llega despues de el. Sin imagenes, GIF ni cajas.
      let avisoP = Promise.resolve();
      const avisar = (titulo) => { avisoP = sock.sendMessage(jid, { text: `🎵 *${titulo}*` }).catch(() => {}); };
      if (resuelto.title) avisar(resuelto.title);

      // Cancion ya enviada antes: se reenvia con el recibo de WhatsApp, al instante
      const idVideo = ytd.idDeUrl(resuelto.url);
      if (waCache.leer(idVideo)) {
        await avisoP;
        require('../../../lib/webmusica').guardarDeBot(sock, msg, resuelto); // PARCHE-MUSICA-BOT
        if (await waCache.reenviar(sock, jid, idVideo)) return;
      }

      // Si se pidio con un link no se sabe el nombre hasta bajarla: el texto sale justo antes del audio.
      const datos = await obtenerDatosDescarga('ytmp3', resuelto.url);
      const buffer = await descargarBuffer(datos.remoteUrl);
      const titulo = datos.title || resuelto.title || 'YouTube MP3';
      if (!resuelto.title) avisar(titulo);
      await avisoP;

      const enviado = await sock.sendMessage(jid, {
        audio: buffer,
        // El archivo que entrega la API de descarga es MP3 real (confirmado con
        // ffprobe: 'Input #0, mp3'), aunque antes se etiquetaba como audio/mp4/.m4a.
        // Android ignora la etiqueta y lo reproduce igual; iPhone SI confia en la
        // etiqueta declarada y fallaba al recibir MP3 disfrazado de MP4. Aqui solo
        // se corrige la etiqueta para que diga la verdad -- el audio en si NO se
        // vuelve a codificar (eso fue lo que rompio las cosas la vez anterior).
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
