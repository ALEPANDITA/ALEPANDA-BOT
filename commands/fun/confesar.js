const { downloadMediaMessage, generateWAMessageFromContent } = require('@whiskeysockets/baileys');
const { caja, exito, advertencia, error: cajaError } = require('../../lib/estilo');
const { guardarConfesion } = require('../../lib/confesiones');
const { negrita } = require('../../lib/texto-estilizado');

function extraerCodigoInvitacion(texto) {
  const match = texto.match(/chat\.whatsapp\.com\/([a-zA-Z0-9]+)/i);
  return match ? match[1] : null;
}

function extraerMensajeConMedia(msg) {
  const citado = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;

  if (citado?.imageMessage) return { message: citado, tipo: 'imagen' };
  if (citado?.videoMessage) return { message: citado, tipo: 'video' };
  if (msg.message?.imageMessage) return { message: msg, tipo: 'imagen' };
  if (msg.message?.videoMessage) return { message: msg, tipo: 'video' };

  return null;
}

module.exports = {
  name: 'confesar',
  category: 'fun',
  description: 'Envia una confesion anonima a un grupo usando su link de invitacion. Puedes adjuntar o responder una imagen o video. Uso: .confesar <link> <confesion> [numero para etiquetar]',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const contenido = texto.slice((prefix + 'confesar').length).trim();
    const codigo = extraerCodigoInvitacion(contenido);

    if (!codigo) {
      return sock.sendMessage(jid, {
        text: advertencia(
          `Uso: ${prefix}confesar <link del grupo> <tu confesion> [numero]\nEjemplo: ${prefix}confesar https://chat.whatsapp.com/ABC123 me gusta alguien 525662708347\n\nTambien puedes responder a una imagen o video (o mandarlo junto al comando) para incluirlo.`,
          { titulo: 'FALTA EL LINK', estilo: 'kawaii' }
        )
      });
    }

    let confesion = contenido.replace(/https?:\/\/chat\.whatsapp\.com\/[a-zA-Z0-9]+(\?\S*)?/i, '').trim();

    let numeroEtiquetado = null;
    const matchNumero = confesion.match(/(\d{8,15})\s*$/);
    if (matchNumero) {
      numeroEtiquetado = matchNumero[1];
      confesion = confesion.slice(0, matchNumero.index).trim();
    }

    let todos = false;
    if (/@todos\b/i.test(confesion)) {
      todos = true;
      confesion = confesion.replace(/@todos\b/gi, '').replace(/\s{2,}/g, ' ').trim();
    }

    const mensajeConMedia = extraerMensajeConMedia(msg);

    if (!confesion && !mensajeConMedia) {
      return sock.sendMessage(jid, {
        text: advertencia('Escribe tu confesion despues del link (o adjunta una imagen/video).', { titulo: 'FALTA LA CONFESION', estilo: 'kawaii' })
      });
    }

    try {
      const infoInvitacion = await sock.groupGetInviteInfo(codigo);
      const grupoDestino = infoInvitacion.id;

      const gruposDelBot = await sock.groupFetchAllParticipating();

      if (!gruposDelBot[grupoDestino]) {
        return sock.sendMessage(jid, {
          text: cajaError('El bot no esta en ese grupo, no puedo enviar la confesion ahi.', { estilo: 'kawaii' })
        });
      }

      const metadata = await sock.groupMetadata(grupoDestino);

      let jidEtiquetado = null;
      if (numeroEtiquetado) {
        const digitos = (x) => String(x || '').split('@')[0].split(':')[0];
        const buscar = (num) => metadata.participants.find((p) => [p.id, p.lid, p.jid, p.phoneNumber].some((x) => digitos(x) === num));
        let participante = buscar(numeroEtiquetado);
        if (!participante) {
          // Si el grupo muestra a la gente como @lid, traducimos el numero a su @lid y buscamos de nuevo
          try {
            const pnJid = numeroEtiquetado + '@s.whatsapp.net';
            let lid = null;
            try { lid = await sock.signalRepository?.lidMapping?.getLIDForPN?.(pnJid); } catch (_) { /* este fork no lo soporta */ }
            if (!lid) lid = await require('../../lib/permisos').resolverLid(sock, pnJid);
            if (lid && digitos(lid) !== numeroEtiquetado) participante = buscar(digitos(lid));
          } catch (_) { /* seguimos sin etiqueta */ }
        }
        // Se etiqueta con el numero real (igual que las despedidas del bot), asi sale como @usuario azul
        if (participante) jidEtiquetado = numeroEtiquetado + '@s.whatsapp.net';
        else console.log('[confesar] no encontre a ' + numeroEtiquetado + ' en el grupo. Ejemplo de participante:', JSON.stringify(metadata.participants[0]));
      }

      const lineas = confesion ? [`"${confesion}"`] : [];
      if (jidEtiquetado) {
        lineas.push('', `💌 Dedicada para @${numeroEtiquetado}`);
      } else if (numeroEtiquetado) {
        lineas.push('', `⚠️ (la persona etiquetada ya no esta en el grupo)`);
      }

      const partesConfesion = ['— 💌 ' + negrita('CONFESIÓN ANÓNIMA') + ' —'];
      if (lineas.length) partesConfesion.push('', ...lineas);
      partesConfesion.push('', '— 🤫 ' + negrita('Enviada de forma anónima') + ' —');
      const textoConfesion = partesConfesion.join('\n');

      const mentions = todos
        ? metadata.participants.map(p => p.id)
        : (jidEtiquetado ? [jidEtiquetado] : []);

      if (mensajeConMedia) {
        // Video: se reenvia directo (sin descargarlo ni volverlo a subir) con el texto de la confesion
        let reenviado = false;
        if (mensajeConMedia.tipo === 'video') {
          try {
            const raiz = mensajeConMedia.message.message || mensajeConMedia.message;
            const contenidoVideo = { videoMessage: { ...raiz.videoMessage, caption: textoConfesion, contextInfo: { mentionedJid: mentions } } };
            const reenvio = generateWAMessageFromContent(grupoDestino, contenidoVideo, { userJid: sock.user && sock.user.id });
            await sock.relayMessage(grupoDestino, reenvio.message, { messageId: reenvio.key.id });
            reenviado = true;
          } catch (errReenvio) {
            console.error('[confesar] no pude reenviar el video directo, lo descargo y lo mando:', errReenvio.message);
          }
        }
        if (!reenviado) {
          const buffer = await downloadMediaMessage(mensajeConMedia.message, 'buffer', {});
          const campoMedia = mensajeConMedia.tipo === 'video' ? 'video' : 'image';
          await sock.sendMessage(grupoDestino, {
            [campoMedia]: buffer,
            caption: textoConfesion,
            mentions
          });
        }
      } else {
        await sock.sendMessage(grupoDestino, {
          text: textoConfesion,
          mentions
        });
      }

      guardarConfesion({
        remitente: (msg.key.participant || msg.key.remoteJid).split('@')[0],
        confesion,
        etiquetado: numeroEtiquetado || null,
        conMedia: mensajeConMedia ? mensajeConMedia.tipo : null,
        aTodos: todos,
        grupoId: grupoDestino,
        grupoNombre: infoInvitacion.subject,
        fecha: new Date().toISOString()
      });

      if (jid !== grupoDestino) {
        await sock.sendMessage(jid, {
          text: exito(`Tu confesion fue enviada de forma anonima a *${infoInvitacion.subject}*`, { titulo: 'ENVIADA', estilo: 'kawaii' })
        });
      }
    } catch (err) {
      console.error('[confesar]', err);
      await sock.sendMessage(jid, {
        text: cajaError('No se pudo enviar la confesion. Revisa que el link sea valido y que el bot este en ese grupo.', { estilo: 'kawaii' })
      });
    }
  }
};
