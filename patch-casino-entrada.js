const fs = require('fs');
const f = 'web/app.js';
let s = fs.readFileSync(f, 'utf-8');
const A = '<button class="tile" data-cmd="casino"><span class="e">🎰</span><b>Casino</b><span class="m">Prueba tu suerte</span></button>';
const B = '<button class="tile" data-v="musica"><span class="e">🎵</span><b>Musica</b>';
for (const a of [A, B]) { const n = s.split(a).length - 1; if (n !== 1) { console.log(`ABORTADO: ancla encontrada ${n} veces:\n${a}\nNo se toco nada.`); process.exit(1); } }
fs.copyFileSync(f, f + '.antes-entrada');
s = s.replace(A, () => '<button class="tile" data-v="casino"><span class="e">🎰</span><b>Casino</b><span class="m">Ruleta, dados y más, animado</span></button>');
s = s.replace(B, () => '<button class="tile" data-v="casino"><span class="e">🎰</span><b>Casino</b><span class="m">Ruleta, dados, blackjack…</span></button>\n  ' + B);
fs.writeFileSync(f, s);
console.log('OK: entradas al casino agregadas (respaldo app.js.antes-entrada)');
