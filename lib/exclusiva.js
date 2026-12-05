// PARCHE-EXCLUSIVA: quien puede usar la tarjeta exclusiva y como la tiene configurada.
// usuario.exclusiva = { acceso: true (lo dio el owner), activa: false (la apago), estilo: 'corona'|'diamante'|'estrellas', marca: 'texto del pie' }
const ESTILOS = ['corona', 'diamante', 'estrellas', 'corazones']; // PARCHE-EXCLUSIVA-CORAZONES
const num = (j) => String(j || '').split('@')[0].split(':')[0];

function datos(u) { if (!u.exclusiva || typeof u.exclusiva !== 'object') u.exclusiva = {}; return u.exclusiva; }

// El owner la tiene siempre; los demas solo si el owner les dio acceso
async function esOwnerId(sock, objetivo, msg, remitente) {
  try {
    const { leerConfig } = require('./config');
    const permisos = require('./permisos');
    const config = leerConfig();
    if (msg && objetivo && num(objetivo) === num(remitente)) return !!(await permisos.esOwnerBot(sock, config, msg));
    const owners = [...(config.owners || []), permisos.SUPER_OWNER].filter(Boolean).map(num);
    if (owners.includes(num(objetivo))) return true;
    let real = null; try { real = await permisos.resolverLid(sock, objetivo); } catch (_) { real = null; }
    return !!(real && owners.includes(num(real)));
  } catch (_) { return false; }
}

async function tieneAcceso(sock, usuario, objetivo, msg, remitente) {
  if (usuario && usuario.exclusiva && usuario.exclusiva.acceso) return true;
  return esOwnerId(sock, objetivo, msg, remitente);
}

// Lo que recibe la tarjeta: null = tarjeta normal
async function paraTarjeta(sock, usuario, objetivo, msg, remitente) {
  if (!(await tieneAcceso(sock, usuario, objetivo, msg, remitente))) return null;
  const e = (usuario && usuario.exclusiva) || {};
  if (e.activa === false) return null;
  return { estilo: ESTILOS.includes(e.estilo) ? e.estilo : 'corona', marca: String(e.marca || '').slice(0, 24) };
}

module.exports = { ESTILOS, datos, esOwnerId, tieneAcceso, paraTarjeta, num };
