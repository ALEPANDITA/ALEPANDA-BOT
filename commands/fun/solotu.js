const { soloA } = require('../../lib/soloa');

module.exports = {
  name: 'solotu',
  aliases: ['mensajesecreto'],
  category: 'fun',
  description: 'Prueba: el bot te manda un mensaje en este grupo que solo tu puedes ver',
  execute: async (sock, jid, msg) => {
    if (!jid.endsWith('@g.us')) return sock.sendMessage(jid, { text: 'Usalo dentro de un grupo.' }, { quoted: msg });
    const destino = msg.key.participant;
    if (!destino) return sock.sendMessage(jid, { text: 'No pude saber quien eres.' }, { quoted: msg });
    try {
      await soloA(sock, jid, destino, { conversation: 'SECRETO: este mensaje solo lo ves tu en este grupo. Si alguien mas lo ve, avisale al dueno.' });
      await sock.sendMessage(jid, { text: 'Listo, te mande un mensaje solo a ti aqui en el grupo. Si no lo ves o lo ve alguien mas, no sirve.' }, { quoted: msg });
    } catch (e) {
      console.error('[solotu]', e && e.message);
      await sock.sendMessage(jid, { text: 'No se pudo: ' + String((e && e.message) || e).slice(0, 150) }, { quoted: msg });
    }
  }
};
