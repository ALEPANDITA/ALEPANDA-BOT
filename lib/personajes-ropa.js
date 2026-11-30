// lib/personajes-ropa.js — catalogo de ropa: 4 tipos (zapatos, camisa, pantalon, gorra) x 28 piezas x 2 (hombre y mujer) = 224
// [femenino, masculino, color]
const PAL = [['roja', 'rojo', '#d9363e'], ['azul', 'azul', '#2f6fd6'], ['negra', 'negro', '#2a2a30'], ['blanca', 'blanco', '#f4f4f6'], ['verde', 'verde', '#2f9e57'], ['rosa', 'rosa', '#f06fa8'], ['morada', 'morado', '#8a4fd6'], ['amarilla', 'amarillo', '#f2c230'],
  ['naranja', 'naranja', '#f0832a'], ['gris', 'gris', '#8a8f9a'], ['café', 'café', '#8a5a36'], ['turquesa', 'turquesa', '#25b8b0'], ['dorada', 'dorado', '#d4a62a'], ['vino', 'vino', '#7a1f3d'], ['celeste', 'celeste', '#7fc4f0'], ['menta', 'menta', '#8fe0b8']];
const FEM = /^(Playera|Camisa|Blusa|Falda|Minifalda|Sudadera|Chamarra|Gorra|Boina|Diadema|Corona|Visera|Botas|Sandalias|Pantuflas|Zapatillas)/;
// 7 formas por tipo y sexo: [forma, nombre]
const FORMAS = {
  h: {
    zapatos: [['tenis', 'Tenis'], ['bota', 'Botas'], ['formal', 'Zapatos de vestir'], ['sandalia', 'Sandalias'], ['botin', 'Botines'], ['pantufla', 'Pantuflas'], ['alto', 'Tenis altos']],
    camisa: [['playera', 'Playera'], ['polo', 'Polo'], ['camisa', 'Camisa'], ['sudadera', 'Sudadera'], ['chaleco', 'Chaleco'], ['rayas', 'Playera de rayas'], ['chamarra', 'Chamarra']],
    pantalon: [['jeans', 'Jeans'], ['corto', 'Short'], ['chino', 'Pantalón chino'], ['jogger', 'Jogger'], ['bermuda', 'Bermuda'], ['cargo', 'Pantalón cargo'], ['formal', 'Pantalón de vestir']],
    gorra: [['gorra', 'Gorra'], ['sombrero', 'Sombrero'], ['boina', 'Boina'], ['gorro', 'Gorro'], ['vaquero', 'Sombrero vaquero'], ['copa', 'Sombrero de copa'], ['visera', 'Visera']]
  },
  m: {
    zapatos: [['tenis', 'Tenis'], ['bota', 'Botas'], ['tacon', 'Tacones'], ['sandalia', 'Sandalias'], ['botin', 'Botines'], ['pantufla', 'Pantuflas'], ['ballet', 'Zapatillas de ballet']],
    camisa: [['blusa', 'Blusa'], ['top', 'Top de tirantes'], ['crop', 'Crop top'], ['vestido', 'Vestido'], ['sudadera', 'Sudadera'], ['rayas', 'Playera de rayas'], ['chamarra', 'Chamarra']],
    pantalon: [['falda', 'Falda'], ['corto', 'Short'], ['jeans', 'Jeans'], ['leggings', 'Leggings'], ['larga', 'Falda larga'], ['mini', 'Minifalda'], ['formal', 'Pantalón de vestir']],
    gorra: [['gorra', 'Gorra'], ['sombrero', 'Sombrero'], ['boina', 'Boina'], ['gorro', 'Gorro'], ['diadema', 'Diadema con moño'], ['mono', 'Moño grande'], ['corona', 'Corona']]
  }
};
const PLURAL = /^(Tenis|Botas|Botines|Tacones|Sandalias|Pantuflas|Zapatillas|Leggings|Jeans|Zapatos)/;
const plural = (c, pl) => { if (!pl || ['vino', 'menta'].includes(c)) return c; if (c === 'azul') return 'azules'; if (c === 'gris') return 'grises'; return c + 's'; };
const TIPOS = ['zapatos', 'camisa', 'pantalon', 'gorra'];
const TIPO_NOMBRE = { zapatos: 'Zapatos', camisa: 'Camisas', pantalon: 'Pantalones', gorra: 'Gorras' };
const PRECIO_BASE = 800; const CRECE = 1.45;
const redondea = (n) => { const m = 10 ** Math.max(0, String(Math.round(n)).length - 2); return Math.round(n / m) * m; };

const CATALOGO = []; const POR_ID = {};
for (const sexo of ['h', 'm']) {
  let num = 0;
  for (const tipo of TIPOS) {
    FORMAS[sexo][tipo].forEach(([forma, nombre], fi) => {
      for (let v = 0; v < 4; v++) {
        const i = fi * 4 + v; num++;
        const ci = (fi * 3 + v * 4 + (sexo === 'm' ? 5 : 0)) % PAL.length; const c2 = (ci + 7) % PAL.length;
        const colTxt = plural(FEM.test(nombre) ? PAL[ci][0] : PAL[ci][1], PLURAL.test(nombre));
        const id = sexo + tipo[0] + String(i + 1).padStart(2, '0');
        const item = { id, num, sexo, tipo, forma, nombre: `${nombre} ${colTxt}`, a: PAL[ci][2], b: PAL[c2][2], precio: redondea(PRECIO_BASE * CRECE ** i), nivel: Math.floor(i / 7) };
        CATALOGO.push(item); POR_ID[id] = item;
      }
    });
  }
}
const lista = (sexo, tipo) => CATALOGO.filter((x) => x.sexo === sexo && (!tipo || x.tipo === tipo));
const porNum = (sexo, n) => CATALOGO.find((x) => x.sexo === sexo && x.num === n) || null;

module.exports = { PAL, FORMAS, TIPOS, TIPO_NOMBRE, CATALOGO, POR_ID, lista, porNum };
