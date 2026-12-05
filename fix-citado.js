const fs=require('fs');const f='lib/sticker-audio.js';let s=fs.readFileSync(f,'utf8');
if(s.includes('FIX-CITADO')){console.log('ya aplicado');process.exit(0);}
const a1="  const responder = (t) => sock.sendMessage(jid, { text: t }, { quoted: msg });\n  let partes";
const a2="    const citado = msg.message.extendedTextMessage.contextInfo.quotedMessage;\n";
if(!s.includes(a1)||!s.includes(a2)) throw new Error('ancla no encontrada');
fs.copyFileSync(f,f+'.antes-fixcitado');
s=s.replace(a1,()=>"  // FIX-CITADO: se guarda el sticker citado ANTES de cualquier await (despues msg ya no lo trae)\n  const citado = (msg.message && msg.message.extendedTextMessage && msg.message.extendedTextMessage.contextInfo && msg.message.extendedTextMessage.contextInfo.quotedMessage) || (stCitado ? { stickerMessage: stCitado } : null);\n"+a1);
s=s.replace(a2,()=>"    if (!citado) throw new Error('NO_WEBP');\n");
fs.writeFileSync(f,s);console.log('ok fix');
