const fs = require('fs');
const lee = (f) => fs.readFileSync(f, 'utf-8');
const uno = (s, a, f) => { const n = s.split(a).length - 1; if (n !== 1) { console.log(`ABORTADO: en ${f} el ancla aparece ${n} veces:\n${a}\nNo se toco nada.`); process.exit(1); } };
const P = {
  'lib/webcasino.js': [
    ['function apostar(q, monto, jugar) {', 'function apostar(q, monto, jugar, minimo = MINIMO) {'],
    ['if (apuesta < MINIMO) throw new Error(`La apuesta mínima es $${MINIMO}.`);', 'if (apuesta < minimo) throw new Error(`La apuesta mínima es $${minimo}.`);'],
    ['const r = jugar();', 'const r = jugar(apuesta);'],
    ['const cambio = r.gano ? apuesta * r.pago : -apuesta;', 'const cambio = r.gano ? (r.ganancia != null ? r.ganancia : apuesta * r.pago) : -apuesta;'],
    ["  if (!ruta.startsWith('/api/casino/')) return false;\n", `  if (!ruta.startsWith('/api/casino/')) return false;
  if (req.method === 'GET' && (ruta === '/api/casino/extra.js' || ruta === '/api/casino/extra.css')) { // juegos extra (web/casino-N.js y .css)
    const ext = ruta.endsWith('.js') ? 'js' : 'css', dir = path.join(__dirname, '..', 'web'); let out = '';
    try { for (const f of fs.readdirSync(dir).filter((x) => new RegExp('^casino-.+\\\\.' + ext + '$').test(x)).sort()) out += fs.readFileSync(path.join(dir, f), 'utf8') + '\\n'; } catch (_) { /* sin extras */ }
    res.writeHead(200, { 'Content-Type': ext === 'js' ? 'text/javascript' : 'text/css', 'Cache-Control': 'no-cache' }); res.end(out); return true;
  }
`],
    ["    if (req.method !== 'POST') return json(res, 404, { error: 'No encontrado' });\n", "    if (EXTRAS[ruta]) { if (!limite('cz:' + q.numero, 40, 60000) || !limite('czip:' + ip, 80, 60000)) return json(res, 429, { error: 'Más despacio, espera un momento.' }); return json(res, 200, await EXTRAS[ruta](q, b, req)); }\n    if (req.method !== 'POST') return json(res, 404, { error: 'No encontrado' });\n"],
    ['module.exports = { manejar };', `// juegos extra: cada lib/webcasino-N.js exporta (H) => ({ '/api/casino/juego': (q, b) => resultado })
const fs = require('fs'), path = require('path');
const EXTRAS = {};
try {
  for (const f of fs.readdirSync(__dirname).filter((x) => /^webcasino-.+\\.js$/.test(x)).sort()) {
    try { Object.assign(EXTRAS, require('./' + f)({ apostar, crypto, colorDe, MINIMO, usuario: (q) => { const D = require('./db'), db = D.leerDB(); return { D, db, u: D.getUsuario(db, q.jid) }; } })); }
    catch (e) { console.error('[webcasino] no pude cargar', f, e.message); }
  }
} catch (_) { /* sin extras */ }

module.exports = { manejar };`]
  ],
  'web/casino.js': [
    ["'<div class=\"cz-juego pronto\"><span class=\"e\">🃏</span><b>Más juegos</b><span class=\"m\">Próximamente: tragamonedas, blackjack, crash…</span></div></div>' +", "extraTiles() + '<div class=\"cz-juego pronto\"><span class=\"e\">🃏</span><b>Más juegos</b><span class=\"m\">Muy pronto…</span></div></div>' +"],
    ["else if (d === 'dados') dados();", "else if (d === 'dados') dados(); else if (window.CZ.extra[d]) window.CZ.extra[d]();"],
    ['  window.vCasino = lobby;', `  function extraTiles() { return window.CZ.extraInfo.map(function (g) { return '<button class="cz-juego ' + g.id + '" data-cz="' + g.id + '"><span class="e">' + g.emoji + '</span><b>' + g.nombre + '</b><span class="m">' + g.desc + '</span></button>'; }).join(''); }
  window.CZ = { fmt: fmt, q$: q$, cabecera: cabecera, filaFichas: filaFichas, enlazarFichas: enlazarFichas, montoActual: montoActual, banner: banner, confeti: confeti, parar: parar, pintarSaldo: pintarSaldo, cargarSaldo: cargarSaldo, enlazar: enlazar, lobby: lobby, colorDe: colorDe, lerp: lerp, easeCubic: easeCubic,
    marco: function (h) { return marco(h); }, api: function (u, b) { return api(u, b); }, extra: {}, extraInfo: [],
    get saldo() { return saldo; }, set saldo(v) { saldo = v; }, get monto() { return monto; }, get minimo() { return minimo; },
    registrar: function (g, f) { this.extraInfo.push(g); this.extra[g.id] = f; if (q$('.cz-juegos')) lobby(); } };
  (function () { try { var s = document.createElement('script'); s.src = '/api/casino/extra.js'; document.head.appendChild(s); var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/api/casino/extra.css'; document.head.appendChild(l); } catch (_) { /* sin extras */ } })();
  window.vCasino = lobby;`]
  ]
};
for (const f in P) { const t = lee(f); for (const [a] of P[f]) uno(t, a, f); }
for (const f in P) { let s = lee(f); fs.copyFileSync(f, f + '.antes-ganchos'); for (const [a, b] of P[f]) s = s.replace(a, () => b); fs.writeFileSync(f, s); }
console.log('OK: ganchos del casino aplicados (respaldos *.antes-ganchos)');
