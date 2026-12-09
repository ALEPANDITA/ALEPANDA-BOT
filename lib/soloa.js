let B = null;
try { B = require('@whiskeysockets/baileys'); } catch (_) { /* sin baileys */ }

async function soloA(sock, grupo, destino, contenido) {
  if (!B || typeof B.generateWAMessageFromContent !== 'function' || typeof sock.relayMessage !== 'function') throw new Error('este baileys no permite mensajes dirigidos');
  const m = B.generateWAMessageFromContent(grupo, contenido, { userJid: sock.user && sock.user.id });
  await sock.relayMessage(grupo, m.message, { messageId: m.key.id, participant: { jid: destino, count: 0 } });
  return m.key;
}

module.exports = { soloA };
