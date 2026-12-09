'use strict';
// CASINO WEB (ALEPANDA): ruleta y dados con las MISMAS reglas y el MISMO saldo que los comandos de WhatsApp.
// El resultado lo decide SIEMPRE el servidor (crypto.randomInt); la pagina solo lo anima.
const crypto = require('crypto');
const MINIMO = 10;
const ROJOS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const colorDe = (n) => (n === 0 ? 'verde' : ROJOS.has(n) ? 'rojo' : 'negro');
const DADOS = { alto: { pago: 1, gana: (s) => s >= 8 }, bajo: { pago: 1, gana: (s) => s <= 6 }, siete: { pago: 4, gana: (s) => s === 7 } };

const ventanas = new Map();
function limite(clave, max, ms) {
  const ahora = Date.now(), l = (ventanas.get(clave) || []).filter((t) => ahora - t < ms);
  if (l.length >= max) { ventanas.set(clave, l); return false; }
  l.push(ahora); ventanas.set(clave, l); return true;
}
setInterval(() => { const a = Date.now(); for (const [k, v] of ventanas) { const f = v.filter((t) => a - t < 120000); if (f.length) ventanas.set(k, f); else ventanas.delete(k); } }, 60000).unref();

const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); return true; };

function apostar(q, monto, jugar, minimo = MINIMO) { // cobra/paga igual que los comandos: usuario.saldo += cambio; guardarDB
  const D = require('./db'), db = D.leerDB(), u = D.getUsuario(db, q.jid);
  const apuesta = Number(monto);
  if (!Number.isSafeInteger(apuesta) || apuesta <= 0) throw new Error('Pon un monto válido.');
  if (apuesta < minimo) throw new Error(`La apuesta mínima es $${minimo}.`);
  if (u.saldo < apuesta) throw new Error(`No tienes suficiente saldo. Tu saldo: $${u.saldo}`);
  const r = jugar(apuesta);
  const cambio = r.gano ? (r.ganancia != null ? r.ganancia : apuesta * r.pago) : -apuesta;
  u.saldo += cambio; D.guardarDB(db);
  return { ...r, apuesta, cambio, saldo: u.saldo };
}

async function manejar(req, res, ruta, ip, q, b) {
  if (!ruta.startsWith('/api/casino/')) return false;
  if (req.method === 'GET' && (ruta === '/api/casino/extra.js' || ruta === '/api/casino/extra.css')) { // juegos extra (web/casino-N.js y .css)
    const ext = ruta.endsWith('.js') ? 'js' : 'css', dir = path.join(__dirname, '..', 'web'); let out = '';
    try { for (const f of fs.readdirSync(dir).filter((x) => new RegExp('^casino-.+\\.' + ext + '$').test(x)).sort()) out += fs.readFileSync(path.join(dir, f), 'utf8') + '\n'; } catch (_) { /* sin extras */ }
    res.writeHead(200, { 'Content-Type': ext === 'js' ? 'text/javascript' : 'text/css', 'Cache-Control': 'no-cache' }); res.end(out); return true;
  }
  if (!q || !q.numero) return json(res, 401, { error: 'Entra con tu número para jugar en el casino.' });
  try {
    if (ruta === '/api/casino/saldo' && req.method === 'GET') {
      const D = require('./db'), u = D.getUsuario(D.leerDB(), q.jid);
      return json(res, 200, { saldo: u.saldo, minimo: MINIMO });
    }
    if (EXTRAS[ruta]) { if (!limite('cz:' + q.numero, 40, 60000) || !limite('czip:' + ip, 80, 60000)) return json(res, 429, { error: 'Más despacio, espera un momento.' }); return json(res, 200, await EXTRAS[ruta](q, b, req)); }
    if (req.method !== 'POST') return json(res, 404, { error: 'No encontrado' });
    if (!limite('cz:' + q.numero, 40, 60000) || !limite('czip:' + ip, 80, 60000)) return json(res, 429, { error: 'Más despacio, espera un momento.' });
    if (ruta === '/api/casino/ruleta') {
      const tipo = String(b.tipo || ''), valor = b.valor;
      if (tipo === 'color' ? !['rojo', 'negro'].includes(valor) : tipo === 'paridad' ? !['par', 'impar'].includes(valor) : !(tipo === 'numero' && Number.isInteger(valor) && valor >= 0 && valor <= 36)) return json(res, 400, { error: 'Apuesta inválida.' });
      const r = apostar(q, b.monto, () => {
        const numero = crypto.randomInt(0, 37), color = colorDe(numero);
        let gano, pago = 1;
        if (tipo === 'color') gano = color === valor;
        else if (tipo === 'paridad') gano = numero !== 0 && (numero % 2 === 0) === (valor === 'par');
        else { gano = numero === valor; pago = 35; }
        return { numero, color, gano, pago };
      });
      return json(res, 200, r);
    }
    if (ruta === '/api/casino/dados') {
      const eleccion = String(b.eleccion || '');
      if (!DADOS[eleccion]) return json(res, 400, { error: 'Apuesta inválida.' });
      const r = apostar(q, b.monto, () => {
        const d1 = crypto.randomInt(1, 7), d2 = crypto.randomInt(1, 7), suma = d1 + d2;
        return { d1, d2, suma, gano: DADOS[eleccion].gana(suma), pago: DADOS[eleccion].pago };
      });
      return json(res, 200, r);
    }
  } catch (e) { return json(res, 400, { error: e.message }); }
  return json(res, 404, { error: 'No encontrado' });
}

// juegos extra: cada lib/webcasino-N.js exporta (H) => ({ '/api/casino/juego': (q, b) => resultado })
const fs = require('fs'), path = require('path');
const EXTRAS = {};
try {
  for (const f of fs.readdirSync(__dirname).filter((x) => /^webcasino-.+\.js$/.test(x)).sort()) {
    try { Object.assign(EXTRAS, require('./' + f)({ apostar, crypto, colorDe, MINIMO, usuario: (q) => { const D = require('./db'), db = D.leerDB(); return { D, db, u: D.getUsuario(db, q.jid) }; } })); }
    catch (e) { console.error('[webcasino] no pude cargar', f, e.message); }
  }
} catch (_) { /* sin extras */ }

module.exports = { manejar };
