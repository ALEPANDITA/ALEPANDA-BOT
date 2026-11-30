const fs = require('fs'); const { execSync } = require('child_process');
const ts = Date.now();
function cambiar(archivo, viejo, nuevo, marca) {
  let t = fs.readFileSync(archivo, 'utf8');
  if (t.includes(marca)) { console.log('ya estaba: ' + archivo); return; }
  const n = t.split(viejo).length - 1;
  if (n !== 1) throw new Error(archivo + ': esperaba 1 coincidencia y hay ' + n);
  fs.copyFileSync(archivo, archivo + '.bak-bajomundo-' + ts);
  fs.writeFileSync(archivo, t.replace(viejo, () => nuevo));
  console.log('ok: ' + archivo);
}
cambiar('lib/negocios-extra.js',
  "  { id: 'ciencia', emoji: '🔬', nombre: 'Ciencia y Salud', color: '#22d3ee' }\n];",
  "  { id: 'ciencia', emoji: '🔬', nombre: 'Ciencia y Salud', color: '#22d3ee' }\n];\nconst TURBIOS = require('./negocios-turbios'); // BAJOMUNDO-PARCHE\nCATEGORIAS.push(TURBIOS.CATEGORIA);",
  'BAJOMUNDO-PARCHE');
cambiar('lib/negocios-extra.js',
  '  return [...normales, ...comunes, ...supers];',
  "  const turbios = TURBIOS.DATOS.map((d, i) => armar({ id: d[0], cat: 'bajomundo', emoji: d[1], nombres: [d[2], ...(d[4] ? d[4].split('|') : [])], precio: d[3], horaFija: TURBIOS.hora(d[3]), tipo: 'normal', par: i % 5 === 0 || i % 5 === 2 }));\n  return [...normales, ...comunes, ...supers, ...turbios];",
  'turbios = TURBIOS');
cambiar('lib/mapa-mundo.js',
  "['comercio', 'diversion', 'capital', 'deportes']", "['comercio', 'diversion', 'capital', 'deportes', 'bajomundo']", "'deportes', 'bajomundo'");
const marcaE = 'BAJOMUNDO-MAPA';
let e = fs.readFileSync('lib/mapa-edificios.js', 'utf8');
if (!e.includes(marcaE)) {
  fs.copyFileSync('lib/mapa-edificios.js', 'lib/mapa-edificios.js.bak-bajomundo-' + ts);
  const bloque = `\n// ${marcaE}\nObject.assign(ASIGNACION, {\n  barclandestino: ['restaurante', { sim: 'gota' }], dvdpirata: ['puesto', { col: '#7c3aed', comida: '#c4b5fd' }], fayuca: ['fabrica', {}], motelcarretera: ['hotel', {}],\n  cabaret: ['neon', {}], softpirata: ['oficina', {}], tragamonedas: ['neon', {}], casacitas: ['teatro', {}], streamingpirata: ['oficina', {}],\n  carreras: ['campo', {}], desmanchadora: ['taller', {}], contrabando: ['puerto', {}], casinosub: ['mall', {}], lavadora: ['banco', { bolsa: true }]\n});\nObject.assign(ICONO, {\n  barclandestino: 'gota', dvdpirata: 'estrella', fayuca: 'llave', motelcarretera: 'corazon', cabaret: 'estrella', softpirata: 'chip', tragamonedas: 'dado',\n  casacitas: 'corazon', streamingpirata: 'chip', carreras: 'taxi', desmanchadora: 'engranaje', contrabando: 'llave', casinosub: 'dado', lavadora: 'corona'\n});\n`;
  const i = e.indexOf('const API = {');
  if (i < 0) throw new Error('mapa-edificios: no encontre API');
  fs.writeFileSync('lib/mapa-edificios.js', e.slice(0, i) + bloque.trimStart() + '\n' + e.slice(i));
  console.log('ok: lib/mapa-edificios.js');
} else console.log('ya estaba: lib/mapa-edificios.js');
try {
  const min = 'assets/mapa/mapa-panel.min.js';
  if (fs.existsSync(min) && !fs.existsSync('assets/mapa/.regenerado-bajomundo')) {
    fs.copyFileSync(min, min + '.bak-bajomundo-' + ts);
    try {
      execSync('cat lib/mapa-edificios.js lib/mapa-mundo.js assets/mapa/cliente.js | npx --yes esbuild --minify --target=es2018 > ' + min + '.nuevo', { stdio: 'pipe', timeout: 120000, shell: '/bin/bash' });
      if (fs.statSync(min + '.nuevo').size > 1000) { fs.renameSync(min + '.nuevo', min); console.log('panel del mapa: regenerado'); }
      else throw new Error('salida vacia');
    } catch (er) {
      try { fs.unlinkSync(min + '.nuevo'); } catch (_) {}
      fs.unlinkSync(min); console.log('panel del mapa: se usan los archivos tal cual (' + String(er.message).slice(0, 60) + ')');
    }
    fs.writeFileSync('assets/mapa/.regenerado-bajomundo', String(ts));
  }
} catch (er) { console.log('aviso panel: ' + er.message); }
