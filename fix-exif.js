const fs=require('fs');const f='lib/sticker-audio.js';let s=fs.readFileSync(f,'utf8');
if(s.includes('FIX-EXIF')){console.log('ya aplicado');process.exit(0);}
const a0="const SS = require('./stickersonido');\n";
const a1="    const webp = await prepararSticker(webpOriginal, dur);\n";
if(!s.includes(a0)||!s.includes(a1)) throw new Error('ancla no encontrada');
fs.copyFileSync(f,f+'.antes-fixexif');
s=s.replace(a0,()=>a0+"const { addExif, PACKNAME_POR_DEFECTO, AUTOR_POR_DEFECTO } = require('./stickerlib'); // FIX-EXIF\n");
s=s.replace(a1,()=>"    // FIX-EXIF: se quitan las credenciales del sticker original y se pone paquete/autor del bot (igual que .sa normal)\n    const webp = await addExif(await prepararSticker(webpOriginal, dur), PACKNAME_POR_DEFECTO, AUTOR_POR_DEFECTO + ' ' + (msg.pushName || 'Usuario'));\n");
fs.writeFileSync(f,s);console.log('ok exif');
