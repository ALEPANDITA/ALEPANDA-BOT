const fs = require('fs');
const os = require('os');

function formatearUptime(segundos) {
  const d = Math.floor(segundos / 86400);
  const h = Math.floor((segundos % 86400) / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = Math.floor(segundos % 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const gb = (bytes) => `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;

// RAM del servidor: en Linux se usa MemAvailable (lo que de verdad queda libre, contando la cache).
function ramServidor() {
  const total = os.totalmem();
  let libre = os.freemem();
  try {
    const m = fs.readFileSync('/proc/meminfo', 'utf8').match(/MemAvailable:\s+(\d+)\s*kB/);
    if (m) libre = Number(m[1]) * 1024;
  } catch (_) { /* sin /proc: se queda con freemem */ }
  const usada = total - libre;
  return `${gb(usada)} / ${gb(total)} (${Math.round((usada / total) * 100)}%)`;
}

module.exports = {
  name: 'ping',
  category: 'general',
  description: 'Muestra el ping en ms y el estado del bot (RAM y tiempo activo)',
  execute: async (sock, jid, msg) => {
    // Primero se manda el mensaje al instante y se mide cuanto tardo en enviarse.
    const inicio = Date.now();
    const enviado = await sock.sendMessage(jid, { text: '🏓 *Pong!*' }, { quoted: msg });
    const ping = Date.now() - inicio;

    const mem = process.memoryUsage();
    const texto = [
      '🏓 *Pong!*',
      '',
      `⚡ *Ping:* ${ping} ms`,
      `⏱️ *Activo:* ${formatearUptime(process.uptime())}`,
      `🧠 *RAM del bot:* ${mb(mem.rss)}`,
      `📦 *Heap:* ${mb(mem.heapUsed)}`,
      `💾 *RAM del servidor:* ${ramServidor()}`
    ].join('\n');

    // Despues se edita ese mismo mensaje con los datos (si no se puede editar, se manda aparte).
    try {
      if (!enviado || !enviado.key) throw new Error('sin clave del mensaje');
      await sock.sendMessage(jid, { text: texto, edit: enviado.key });
    } catch (err) {
      await sock.sendMessage(jid, { text: texto }, { quoted: msg });
    }
  }
};
