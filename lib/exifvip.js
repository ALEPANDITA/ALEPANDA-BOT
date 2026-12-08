const crypto = require('crypto');
const { addExif } = require('./stickerlib');

async function addExifVip(webpBuffer, packname, author) {
  try {
    const m = require('node-webpmux');
    const webp = m.Image ? m : (m.default || m);
    const img = new webp.Image();
    const json = { 'sticker-pack-id': crypto.randomBytes(32).toString('hex'), 'sticker-pack-name': packname, 'sticker-pack-publisher': author, emojis: [''], premium: 1, 'is-avatar-sticker': 1 };
    const cab = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]);
    const cuerpo = Buffer.from(JSON.stringify(json), 'utf-8');
    const exif = Buffer.concat([cab, cuerpo]);
    exif.writeUIntLE(cuerpo.length, 14, 4);
    await img.load(webpBuffer);
    img.exif = exif;
    return await img.save(null);
  } catch (err) {
    console.error('[exifvip] fallo, uso el EXIF normal:', err.message);
    return addExif(webpBuffer, packname, author);
  }
}

module.exports = { addExifVip };
