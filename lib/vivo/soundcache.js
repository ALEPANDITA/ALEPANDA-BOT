const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
async function getSoundStickerAudioFromStore(stanzaId, stickerSha, sock) {
try {
if (!stanzaId) return null;
const ref = require('../stsonidos').buscar(String(stanzaId));
if (!ref) return null;
const payload = { ...ref };
if (!payload.url && typeof payload.directPath === 'string') payload.url = 'https://mmg.whatsapp.net' + payload.directPath;
const chunks = [];
for await (const c of await downloadContentFromMessage(payload, 'audio')) chunks.push(c);
const audioBuffer = Buffer.concat(chunks);
return audioBuffer.length ? { audioBuffer, mimetype: ref.mimetype } : null;
} catch (_) { return null; }
}
module.exports = { getSoundStickerAudioFromStore };
