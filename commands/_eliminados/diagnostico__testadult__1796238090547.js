module.exports = {
  name: 'testadult',
  aliases: ['testadult'],
  category: 'diagnostico',
  description: 'Diagnóstico de la API adultembed (no descarga ni envía vídeos)',
  execute: async (sock, jid, msg, ctx) => {
    try {
      const url = 'https://adultembed.com/api/v1/search?tags=anal&max_duration=30&per_page=10&lang=es';
      const res = await fetch(url);

      if (!res.ok) {
        return await sock.sendMessage(jid, {
          text: `❌ Error al consultar la API. Código de estado: ${res.status} (${res.statusText})`
        });
      }

      const data = await res.json();
      const results = Array.isArray(data.results) ? data.results : [];
      const totalDevueltos = results.length;

      // Filtrar los resultados con duration_seconds <= 30
      const filtrados = results.filter((item) => {
        const duracion = item.duration_seconds !== undefined ? item.duration_seconds : 999;
        return duracion <= 30;
      });

      let tieneUrlDirecta = false;
      const itemsProcesados = filtrados.map((item) => {
        const embedUrl = item.embed && item.embed.url ? item.embed.url : (item.embed_url || null);
        
        // Buscar campos que tengan URLs directas a .mp4 o .gif
        let urlDirecta = null;
        for (const [key, val] of Object.entries(item)) {
          if (typeof val === 'string' && (val.endsWith('.mp4') || val.endsWith('.gif'))) {
            urlDirecta = val;
            tieneUrlDirecta = true;
            break;
          }
        }

        return {
          id: item.id || null,
          title: item.title || 'Sin título',
          duration: item.duration || null,
          duration_seconds: item.duration_seconds || null,
          embed_url: embedUrl,
          direct_media_url: urlDirecta
        };
      });

      const diagnostico = {
        total_devueltos: totalDevueltos,
        total_tras_filtro_max_30s: filtrados.length,
        permite_envio_directo_whatsapp: tieneUrlDirecta,
        explicacion: tieneUrlDirecta
          ? 'Se encontraron enlaces directos a archivos multimedia (.mp4/.gif).'
          : 'La API únicamente entrega reproductores web (embed.url). No proporciona URLs directas de descarga para enviar archivos por WhatsApp.',
        muestra_resultados: itemsProcesados.slice(0, 3) // Muestra de hasta 3 elementos resumidos
      };

      const respuesta = `🔍 *DIAGNÓSTICO API ADULTEMBED*\n\n` +
        `• Total recibidos: ${totalDevueltos}\n` +
        `• Válidos (≤30s): ${filtrados.length}\n` +
        `• Enlaces directos GIF/MP4: ${tieneUrlDirecta ? 'SÍ' : 'NO'}\n\n` +
        `📝 *Resumen JSON (Muestra):*\n\`\`\`${JSON.stringify(diagnostico, null, 2)}\`\`\`\n\n` +
        `ℹ️ *Conclusión:* ${diagnostico.explicacion}`;

      await sock.sendMessage(jid, { text: respuesta });

    } catch (err) {
      console.error('Error en testadult:', err);
      await sock.sendMessage(jid, { text: 'Ocurrió un error al procesar la solicitud: ' + err.message });
    }
  }
};