const { leerConfig } = require('../../lib/config');
const { esOwnerBot } = require('../../lib/permisos');
const os = require('os');
const { execSync } = require('child_process');

// Estado del servidor en TEXTO (ya no manda tarjeta). Muestra el nombre completo del procesador y todo lo demas.
const GB = (b) => (b / 1024 / 1024 / 1024).toFixed(2);
const MB = (b) => Math.round(b / 1024 / 1024);
const semaforo = (p) => (p >= 85 ? '🔴' : p >= 60 ? '🟡' : '🟢');
const barra = (p) => { const llenos = Math.max(0, Math.min(10, Math.round(p / 10))); return `${semaforo(p)} ${'▰'.repeat(llenos)}${'▱'.repeat(10 - llenos)} ${p.toFixed(0)}%`; };
function uptime(seg) {
  const d = Math.floor(seg / 86400), h = Math.floor((seg % 86400) / 3600), m = Math.floor((seg % 3600) / 60);
  return d > 0 ? `${d}d ${h}h ${m}m` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}
function disco() {
  try {
    const f = execSync('df -k / | tail -1', { timeout: 3000 }).toString().trim().split(/\s+/);
    const total = Number(f[1]) * 1024, usado = Number(f[2]) * 1024;
    return total ? { total, usado, p: (usado / total) * 100 } : null;
  } catch (_) { return null; }
}
// Uso de CPU: se mide el trabajo de los nucleos durante medio segundo
function usoCpu() {
  const foto = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return { idle: a.idle + c.times.idle, total: a.total + t }; }, { idle: 0, total: 0 });
  const a = foto();
  return new Promise((r) => setTimeout(() => { const b = foto(); const dt = b.total - a.total; r(dt > 0 ? (1 - (b.idle - a.idle) / dt) * 100 : 0); }, 500));
}

module.exports = {
  name: 'sbs',
  aliases: ['server', 'servidor'],
  category: 'owner',
  description: 'Muestra el estado del servidor en texto: procesador, RAM, disco, CPU, uptime (solo owners)',
  execute: async (sock, jid, msg) => {
    const config = leerConfig();
    const autorizado = await esOwnerBot(sock, config, msg);

    if (!autorizado) {
      return sock.sendMessage(jid, { text: 'Solo un owner del bot puede usar este comando.' }, { quoted: msg });
    }

    try {
      const cpus = os.cpus();
      const modelo = (cpus[0] && cpus[0].model ? cpus[0].model : 'Desconocido').replace(/\s+/g, ' ').trim();
      const mhz = cpus[0] && cpus[0].speed ? ` @ ${cpus[0].speed} MHz` : '';
      const memTotal = os.totalmem(), memUsada = memTotal - os.freemem();
      const pRam = (memUsada / memTotal) * 100;
      const [l1, l5, l15] = os.loadavg();
      const d = disco();
      const mem = process.memoryUsage();
      const cpuPct = await usoCpu();

      const texto = [
        '🖥️ *ESTADO DEL SERVIDOR*',
        '━━━━━━━━━━━━━━━━━━━━',
        `🐧 *Sistema:* ${os.type()} ${os.release()} (${os.arch()})`,
        `🏷️ *Host:* ${os.hostname()}`,
        `🧠 *Procesador:* ${modelo}`,
        `⚙️ *Núcleos:* ${cpus.length}${mhz}`,
        `🔥 *Uso de CPU:* ${barra(cpuPct)}`,
        `📈 *Carga (1m / 5m / 15m):* ${l1.toFixed(2)} / ${l5.toFixed(2)} / ${l15.toFixed(2)}`,
        '━━━━━━━━━━━━━━━━━━━━',
        `💾 *RAM:* ${GB(memUsada)} / ${GB(memTotal)} GB`,
        barra(pRam),
        d ? `💽 *Disco:* ${GB(d.usado)} / ${GB(d.total)} GB` : '💽 *Disco:* no disponible',
        d ? barra(d.p) : '',
        `🤖 *RAM del bot:* ${MB(mem.rss)} MB (heap ${MB(mem.heapUsed)} / ${MB(mem.heapTotal)} MB)`,
        '━━━━━━━━━━━━━━━━━━━━',
        `⏱️ *Uptime servidor:* ${uptime(os.uptime())}`,
        `⏱️ *Uptime bot:* ${uptime(process.uptime())}`,
        `🟩 *Node.js:* ${process.version}`
      ].filter(Boolean).join('\n');
      await sock.sendMessage(jid, { text: texto }, { quoted: msg });
    } catch (err) {
      console.error('Error mostrando el estado del servidor:', err);
      await sock.sendMessage(jid, { text: 'No pude leer el estado del servidor ahorita. Intenta de nuevo.' }, { quoted: msg });
    }
  }
};
