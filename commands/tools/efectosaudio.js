// Efectos de audio (estilo GataBot): responde a un audio / nota de voz / video con .bass, .nightcore, .robot, etc.
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const EFECTOS = {
  bass:      { alias: ['bajos'], desc: 'Graves potentes', af: 'equalizer=f=94:width_type=o:width=2:g=30' },
  blown:     { alias: ['saturado'], desc: 'Saturado / explotado', af: 'acrusher=.1:1:64:0:log' },
  deep:      { alias: ['grave', 'profundo'], desc: 'Voz profunda', af: 'asetrate=44100*0.75,aresample=44100,atempo=1.0' },
  earrape:   { alias: ['fuerte'], desc: 'Volumen destrozado', af: 'volume=12' },
  fast:      { alias: ['rapido'], desc: 'Más rápido', af: 'atempo=1.5' },
  fat:       { alias: ['gordo'], desc: 'Voz gruesa y lenta', af: 'asetrate=44100*0.8,aresample=44100,atempo=1.1' },
  nightcore: { alias: [], desc: 'Nightcore', af: 'asetrate=44100*1.25,aresample=44100,atempo=1.06' },
  reverse:   { alias: ['reversa', 'alreves'], desc: 'Al revés', af: 'areverse' },
  robot:     { alias: ['robotico'], desc: 'Voz de robot', af: "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75" },
  slow:      { alias: ['lento'], desc: 'Más lento', af: 'atempo=0.7' },
  smooth:    { alias: ['suave'], desc: 'Suave y cálido', af: 'lowpass=f=4000,atempo=0.95' },
  tupai:     { alias: ['ardilla', 'squirrel', 'chipmunk'], desc: 'Voz de ardilla', af: 'asetrate=44100*1.6,aresample=44100,atempo=1.0' },
  demon:     { alias: ['demonio'], desc: 'Voz demoníaca', af: 'asetrate=44100*0.6,aresample=44100,atempo=1.0,aecho=0.8:0.88:60:0.4' },
  eco:       { alias: ['echo'], desc: 'Eco', af: 'aecho=0.8:0.9:700|1000:0.4|0.3' },
  vibrato:   { alias: ['vibra'], desc: 'Vibrato', af: 'vibrato=f=6:d=0.7' },
  tremolo:   { alias: [], desc: 'Tremolo', af: 'tremolo=f=8:d=0.8' },
  audio8d:   { alias: ['8d'], desc: 'Efecto 8D (usa audífonos)', af: 'apulsator=hz=0.125:amount=1' },
  radio:     { alias: ['telefono'], desc: 'Sonido de radio / teléfono', af: 'highpass=f=300,lowpass=f=3400,volume=1.5' }
};

const MAX_SEG = 180;

function ffmpeg(args) {
  return new Promise((ok, mal) => execFile('ffmpeg', args, { timeout: 120000, maxBuffer: 1 << 24 }, (e, so, se) => (e ? mal(new Error(String(se || e.message).slice(-300))) : ok())));
}

function mensajeConAudio(msg) {
  const c = msg.message || {};
  const q = (c.extendedTextMessage && c.extendedTextMessage.contextInfo && c.extendedTextMessage.contextInfo.quotedMessage)
    || (c.videoMessage && c.videoMessage.contextInfo && c.videoMessage.contextInfo.quotedMessage) || null;
  const buscar = (m) => (m && (m.audioMessage || m.videoMessage || (m.documentMessage && /audio|video/.test(m.documentMessage.mimetype || ''))) ? { message: m } : null);
  return buscar(q) || buscar(c);
}

function hacer(nombre, e) {
  return {
    name: nombre,
    aliases: e.alias,
    category: 'tools',
    description: `Efecto de audio: ${e.desc}. Responde a un audio con .${nombre}`,
    execute: async (sock, jid, msg, ctx) => {
      const prefix = (ctx && ctx.prefix) || '.';
      const objetivo = mensajeConAudio(msg);
      if (!objetivo) return sock.sendMessage(jid, { text: `🎧 Responde a un *audio*, *nota de voz* o *video* con ${prefix}${nombre}\n\nEfecto: ${e.desc}` }, { quoted: msg });
      const base = path.join(os.tmpdir(), `efx_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const ent = base + '_in', sal = base + '_out.ogg';
      try {
        const buf = await downloadMediaMessage(objetivo, 'buffer', {});
        if (!buf || !buf.length) throw new Error('No pude descargar el audio.');
        fs.writeFileSync(ent, buf);
        await ffmpeg(['-y', '-i', ent, '-t', String(MAX_SEG), '-vn', '-ar', '44100', '-ac', '2', '-af', e.af, '-c:a', 'libopus', '-b:a', '96k', '-ar', '48000', sal]);
        const out = fs.readFileSync(sal);
        if (!out.length) throw new Error('El efecto no generó audio.');
        await sock.sendMessage(jid, { audio: out, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: msg });
      } catch (err) {
        console.error(`[${nombre}]`, err && err.message);
        await sock.sendMessage(jid, { text: `❌ No pude aplicar el efecto *${nombre}*. ${String((err && err.message) || '').slice(0, 120)}` }, { quoted: msg });
      } finally { for (const f of [ent, sal]) fs.unlink(f, () => {}); }
    }
  };
}

module.exports = Object.entries(EFECTOS).map(([n, e]) => hacer(n, e));
