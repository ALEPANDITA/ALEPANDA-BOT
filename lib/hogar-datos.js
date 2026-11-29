// lib/hogar-datos.js
// Catalogo del sistema .hogar: 10 casas, muebles/decoracion (21 tipos x 4-5 niveles) y marcos para cuadros.
// Los precios van de lo barato (para empezar) hasta miles de millones, igual que la economia de los negocios.

// ---- Casas ----------------------------------------------------------------------------------------------
// muebles = espacios en el piso, cuadros = espacios en la pared. pared/piso: [color1, color2]. estilo: tipo de dibujo.
const CASAS = [
  { n: 1, id: 'cuartito', nombre: 'Cuartito de Bambú', precio: 25000, muebles: 3, cuadros: 1,
    desc: 'Un cuarto sencillo para empezar.', estilo: 'liso', pared: ['#d8c6a0', '#c5b08a'], piso: ['#8a6a47', '#74573a'], zocalo: '#5e452c' },
  { n: 2, id: 'depa', nombre: 'Departamento Panda', precio: 150000, muebles: 5, cuadros: 2,
    desc: 'Chiquito, pero ya es tuyo.', estilo: 'franjas', pared: ['#cfe3d4', '#b6d1bd'], piso: ['#9b7a55', '#836344'], zocalo: '#ffffff' },
  { n: 3, id: 'barrio', nombre: 'Casita de Barrio', precio: 750000, muebles: 6, cuadros: 3,
    desc: 'Colorida, con vecinos y todo.', estilo: 'azulejo', pared: ['#f3c98b', '#e8b26a'], piso: ['#b5651d', '#9c5516'], zocalo: '#7a3f10' },
  { n: 4, id: 'campo', nombre: 'Casa de Campo', precio: 3500000, muebles: 7, cuadros: 4,
    desc: 'Madera, aire limpio y chimenea.', estilo: 'madera', pared: ['#a9794d', '#946540'], piso: ['#6f4a2a', '#5c3b20'], zocalo: '#3f2915' },
  { n: 5, id: 'playa', nombre: 'Casa de Playa', precio: 15000000, muebles: 8, cuadros: 4,
    desc: 'Frente al mar, sin zapatos.', estilo: 'playa', pared: ['#bfeaf0', '#8fd3e0'], piso: ['#e8d3a2', '#d9c18a'], zocalo: '#ffffff' },
  { n: 6, id: 'loft', nombre: 'Loft Urbano', precio: 60000000, muebles: 8, cuadros: 5,
    desc: 'Concreto, luces y vista a la ciudad.', estilo: 'ladrillo', pared: ['#5b5f6b', '#4a4e59'], piso: ['#2f3138', '#25272d'], zocalo: '#17181c' },
  { n: 7, id: 'residencia', nombre: 'Residencia Moderna', precio: 400000000, muebles: 9, cuadros: 6,
    desc: 'Mármol, cristal y mucho espacio.', estilo: 'marmol', pared: ['#eceff3', '#d9dee6'], piso: ['#f4f4f6', '#dcdce2'], zocalo: '#b8bcc6' },
  { n: 8, id: 'mansion', nombre: 'Mansión Dorada', precio: 3000000000, muebles: 10, cuadros: 7,
    desc: 'Molduras doradas y salones enormes.', estilo: 'lujo', pared: ['#f1e4c3', '#e2d0a2'], piso: ['#6b3a1e', '#552d17'], zocalo: '#c9a227' },
  { n: 9, id: 'castillo', nombre: 'Castillo Panda', precio: 25000000000, muebles: 11, cuadros: 8,
    desc: 'Piedra, antorchas y estandartes reales.', estilo: 'castillo', pared: ['#6d6a72', '#5a5760'], piso: ['#3e3b42', '#322f37'], zocalo: '#242227' },
  { n: 10, id: 'palacio', nombre: 'Palacio Estelar', precio: 200000000000, muebles: 12, cuadros: 10,
    desc: 'Entre las estrellas. Lo máximo.', estilo: 'estelar', pared: ['#120a2e', '#2a1260'], piso: ['#1b1440', '#120d30'], zocalo: '#7df9ff' },
  // PARCHE-ADMIN-CASAS: casas exclusivas (solo: 'admin' = admins de grupo y owners; solo: 'owner' = owners del bot)
  { n: 11, id: 'santuario', nombre: 'Santuario del Admin', precio: 300000000000, muebles: 12, cuadros: 9, solo: 'admin',
    desc: 'Exclusiva para admins: pilares, escudo dorado y guardia eterna.', estilo: 'admin', pared: ['#0e2a3a', '#14435a'], piso: ['#0b1c28', '#08141d'], zocalo: '#ffd84d' },
  { n: 12, id: 'trono', nombre: 'Trono del Owner', precio: 1000000000000, muebles: 14, cuadros: 12, solo: 'owner',
    desc: 'Solo para los owners del bot: corona, cortinas reales y rayos de oro.', estilo: 'owner', pared: ['#3a0a14', '#5c1424'], piso: ['#1a0a0e', '#12070a'], zocalo: '#ffd84d' }
];

// ---- Muebles y decoracion -------------------------------------------------------------------------------
// [forma, nombre del tipo, colores del cuerpo por nivel, [[nombre, precio], ...]]
// Nivel 0..3 normales y nivel 4 (solo algunos) = legendario.
const TIPOS = [
  ['sofa', 'Sofás', ['#8a8f99', '#7a4a2b', '#8b1e3f', '#5b1e8f'], [['Sofá de tela', 2500], ['Sofá de cuero', 28000], ['Sofá Chesterfield', 450000], ['Sofá imperial de terciopelo', 9000000]]],
  ['cama', 'Camas', ['#7aa7d9', '#5b8fd1', '#c0394f', '#4b2a8a'], [['Colchón con sábana', 3000], ['Cama individual', 35000], ['Cama matrimonial', 600000], ['Cama real con dosel', 15000000]]],
  ['mesa', 'Mesas', ['#a8794a', '#8a5a2e', '#bcd9e6', '#f2f2f5'], [['Mesita de madera', 1800], ['Comedor familiar', 22000], ['Mesa de cristal', 380000], ['Mesa de mármol y oro', 7500000]]],
  ['tv', 'Pantallas', ['#6b6b6b', '#2a2a30', '#111116', '#0a0a10'], [['TV de tubo', 4000], ['Pantalla plana', 45000], ['Pantalla gigante 8K', 900000], ['Pantalla de cine privado', 30000000]]],
  ['planta', 'Plantas', ['#4caf50', '#2e9c4a', '#1f8f3a', '#3fbf6a'], [['Maceta con planta', 400], ['Helecho grande', 6000], ['Palmera de interior', 90000], ['Bonsái milenario', 2500000]]],
  ['lampara', 'Lámparas', ['#f2d98a', '#e8c15a', '#ffe9a8', '#bff3ff'], [['Lámpara de mesa', 600], ['Lámpara de pie', 9000], ['Candelabro de cristal', 250000], ['Lámpara de diamante', 12000000]]],
  ['librero', 'Libreros', ['#a8794a', '#8a5a2e', '#5e3a1c', '#3a2412'], [['Repisa con libros', 1500], ['Librero de madera', 18000], ['Biblioteca', 320000], ['Biblioteca antigua real', 6000000]]],
  ['tapete', 'Tapetes', ['#c46a6a', '#6a8fc4', '#8a2f4f', '#c9a227'], [['Tapete básico', 900], ['Tapete persa', 15000], ['Alfombra de seda', 280000], ['Alfombra real dorada', 8000000]]],
  ['refri', 'Refrigeradores', ['#d9dde3', '#c8ccd4', '#a9aeb8', '#e8c15a'], [['Frigobar', 3500], ['Refrigerador', 30000], ['Refri de doble puerta', 500000], ['Refri de oro con pantalla', 10000000]]],
  ['piano', 'Pianos', ['#e8e8ec', '#3a2a22', '#121216', '#f4f4f8'], [['Teclado musical', 12000], ['Piano vertical', 120000], ['Piano de cola', 4000000], ['Piano de cola de cristal', 150000000]]],
  ['acuario', 'Acuarios', ['#7fd0ff', '#5fb8f0', '#3fa0e0', '#2f88d8'], [['Pecera', 2200], ['Acuario mediano', 40000], ['Acuario gigante', 1200000], ['Mega acuario de coral', 60000000]]],
  ['estatua', 'Estatuas', ['#d8d8dc', '#e8e8f0', '#a8743a', '#ffd84d'], [['Busto de yeso', 5000], ['Estatua de mármol', 80000], ['Estatua de bronce', 2500000], ['Estatua de oro macizo', 250000000]]],
  ['trofeo', 'Trofeos', ['#b08d57', '#c9ced6', '#ffd84d', '#7df9ff'], [['Copa de barro', 2000], ['Trofeo plateado', 50000], ['Trofeo dorado', 1500000], ['Gran copa de diamantes', 120000000]]],
  ['fuente', 'Fuentes', ['#bfc3ca', '#c9ced6', '#e8e8f0', '#ffd84d'], [['Fuentecita', 6000], ['Fuente de jardín', 90000], ['Fuente de mármol', 3000000], ['Fuente de cristal y oro', 200000000], ['Cascada de oro', 8000000000]]],
  ['chimenea', 'Chimeneas', ['#2a2a2e', '#8a6a55', '#6f6f78', '#e8e0d0'], [['Estufa de leña', 8000], ['Chimenea de ladrillo', 70000], ['Chimenea de piedra', 1800000], ['Chimenea de mármol real', 80000000]]],
  ['arcade', 'Arcades', ['#d94f4f', '#4f7fd9', '#8f4fd9', '#e8c15a'], [['Maquinita arcade', 5500], ['Arcade retro doble', 60000], ['Máquina de pinball', 1000000], ['Sala arcade holográfica', 40000000]]],
  ['telescopio', 'Telescopios', ['#c9ced6', '#8fa0b8', '#e8e8f0', '#ffd84d'], [['Telescopio chico', 7000], ['Telescopio profesional', 110000], ['Telescopio de observatorio', 3500000], ['Telescopio espacial', 300000000], ['Observatorio estelar', 12000000000]]],
  ['jacuzzi', 'Jacuzzis', ['#d9dde3', '#bfe3f0', '#a9d8ea', '#e8c15a'], [['Tina de baño', 20000], ['Jacuzzi', 250000], ['Jacuzzi de spa', 8000000], ['Alberca privada', 500000000], ['Alberca de oro', 15000000000]]],
  ['panda', 'Pandas', ['#ffffff', '#f4f4f4', '#6fe0a8', '#ffd84d'], [['Peluche de panda', 800], ['Panda gigante de felpa', 20000], ['Panda de jade', 700000], ['Panda de oro macizo', 25000000]]],
  ['auto', 'Vehículos', ['#c0c4cc', '#d94f4f', '#2f6fd9', '#ffd84d'], [['Bicicleta', 6000], ['Motocicleta', 90000], ['Auto deportivo', 5000000], ['Hiperauto dorado', 1500000000], ['Nave espacial personal', 40000000000]]],
  ['boveda', 'Cofres y bóvedas', ['#8a5a2e', '#6b7078', '#9aa0aa', '#ffd84d'], [['Cofre de madera', 10000], ['Caja fuerte', 150000], ['Bóveda personal', 12000000], ['Tesoro de oro', 5000000000], ['Bóveda del Banco Mundial', 20000000000]]]
];

// Que casa hace falta como minimo segun el nivel del objeto (las cosas grandes piden casas mas grandes)
const CASA_MIN_NIVEL = [1, 2, 4, 6, 9];
const GRANDES = new Set(['auto', 'piano', 'jacuzzi', 'fuente', 'acuario', 'telescopio']);

const ADORNO_NIVEL = ['#9a8f84', '#c0c0c8', '#e0c872', '#ffd84d', '#7df9ff'];

const MUEBLES = [];
for (const [forma, tipoNombre, colores, lista] of TIPOS) {
  lista.forEach(([nombre, precio], nivel) => {
    MUEBLES.push({
      tipo: 'mueble', forma, tipoNombre, nivel, nombre, precio,
      color: colores[Math.min(nivel, colores.length - 1)],
      adorno: ADORNO_NIVEL[nivel],
      casaMin: Math.min(10, CASA_MIN_NIVEL[nivel] + (GRANDES.has(forma) && nivel > 0 ? 1 : 0))
    });
  });
}

// ---- Marcos para cuadros (llevan tus fotos) --------------------------------------------------------------
const MARCOS_DATOS = [
  ['Marco de plástico', 300, ['#e8e8ec', '#c8c8d0'], 1],
  ['Marco de madera', 4000, ['#8a5a2e', '#6b4423'], 1],
  ['Marco plateado', 60000, ['#d6dae2', '#aab0bc'], 2],
  ['Marco dorado', 1500000, ['#ffd84d', '#c9a227'], 4],
  ['Marco de diamantes', 80000000, ['#bff3ff', '#7df9ff'], 6],
  ['Marco galáctico', 3000000000, ['#b48cff', '#5cb8ff'], 8]
];
const MARCOS = MARCOS_DATOS.map(([nombre, precio, colores, casaMin], nivel) => ({
  tipo: 'marco', forma: 'marco', tipoNombre: 'Marcos para cuadros', nivel, nombre, precio, colores, color: colores[0], adorno: colores[1], casaMin
}));

// Catalogo completo con numero fijo (1, 2, 3...) y un id estable ("sofa1", "marco3")
const CATALOGO = [...MUEBLES, ...MARCOS];
CATALOGO.forEach((it, i) => { it.num = i + 1; it.id = `${it.forma}${it.nivel}`; });
const POR_ID = Object.fromEntries(CATALOGO.map((it) => [it.id, it]));

// ---- Utilidades ------------------------------------------------------------------------------------------
const sinAcentos = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const dinero = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');

// Busca una casa por numero, id o nombre
function buscarCasa(q) {
  const t = sinAcentos(q);
  if (!t) return null;
  if (/^\d+$/.test(t)) return CASAS.find((c) => c.n === Number(t)) || null;
  return CASAS.find((c) => c.id === t || sinAcentos(c.nombre) === t) || CASAS.find((c) => sinAcentos(c.nombre).includes(t)) || null;
}

// Busca un objeto por numero, id o nombre (parcial). Devuelve { item } | { varios: [...] } | null
function buscarObjeto(q) {
  const t = sinAcentos(q);
  if (!t) return null;
  if (/^\d+$/.test(t)) { const it = CATALOGO.find((x) => x.num === Number(t)); return it ? { item: it } : null; }
  const exacto = CATALOGO.find((x) => x.id === t || sinAcentos(x.nombre) === t);
  if (exacto) return { item: exacto };
  const parecidos = CATALOGO.filter((x) => sinAcentos(x.nombre).includes(t));
  if (parecidos.length === 1) return { item: parecidos[0] };
  if (parecidos.length > 1) return { varios: parecidos.slice(0, 8) };
  return null;
}

module.exports = { CASAS, MUEBLES, MARCOS, CATALOGO, POR_ID, TIPOS, buscarCasa, buscarObjeto, sinAcentos, dinero };
