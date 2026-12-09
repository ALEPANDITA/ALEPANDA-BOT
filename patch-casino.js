const fs=require('fs');
const lee=f=>fs.readFileSync(f,'utf-8');
const uno=(s,a,f)=>{const n=s.split(a).length-1;if(n!==1){console.log(`ABORTADO: en ${f} el ancla aparece ${n} veces:\n${a}\nNo se toco nada.`);process.exit(1);}};
const P={
 'lib/webpanel.js':[
  ["  if (ruta.startsWith('/api/global/')) return await require('./webchat')", "  if (ruta.startsWith('/api/casino/')) return await require('./webcasino').manejar(req, res, ruta, ip, quien(req, res), b); // PARCHE-CASINO-WEB\n"],
  ["'/owner.css': ['owner.css', 'text/css'],", "'/owner.css': ['owner.css', 'text/css'], '/casino.js': ['casino.js', 'text/javascript'], '/casino.css': ['casino.css', 'text/css'],"]],
 'web/app.js':[
  ["['musica', '🎵', 'Musica'],", "['musica', '🎵', 'Musica'], ['casino', '🎰', 'Casino'],"],
  ["musica: vMusica, juegos: vJuegos,", "musica: vMusica, casino: () => (window.vCasino ? window.vCasino() : marco('<div class=\"m\">Casino no disponible.</div>')), juegos: vJuegos,"]],
 'web/index.html':[['<script src="/cuentas.js"></script>','<script src="/cuentas.js"></script><link rel="stylesheet" href="/casino.css"><script src="/casino.js"></script> <!-- PARCHE-CASINO-WEB -->']]
};
for(const f in P){const t=lee(f);for(const [a] of P[f])uno(t,a,f);}
for(const f in P){let s=lee(f);fs.copyFileSync(f,f+'.antes-casino');for(const [a,b] of P[f]){ if(f==='lib/webpanel.js'&&a.startsWith("  if (ruta.startsWith('/api/global/')")){s=s.replace(a,()=>b+a);} else s=s.replace(a,()=>b);} fs.writeFileSync(f,s);}
console.log('OK: parche del casino aplicado (respaldos *.antes-casino)');
