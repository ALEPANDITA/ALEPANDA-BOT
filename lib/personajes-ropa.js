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
// ---- COLECCION CALLE: ropa nueva (cuernos dorados, hip hop, tactica, deportiva, calle...). Ids nuevos desde el 29 de cada tipo
// (hz29, hc29, mp33...): las 224 prendas anteriores no cambian de id ni de numero. Dibujo en lib/personajes-calle.js.
const K = {
  negro: '#2a2a30', blanco: '#f4f4f6', rojo: '#d9363e', azul: '#2f6fd6', verde: '#2f9e57', rosa: '#f06fa8', morado: '#8a4fd6', amarillo: '#f2c230', naranja: '#f0832a',
  gris: '#8a8f9a', cafe: '#8a5a36', oro: '#e9bf3a', plata: '#c9ced8', oliva: '#5b6b3a', camo: '#6a7a48', arena: '#c8b27a', celeste: '#7fc4f0', lima: '#7dff4a',
  jAzul: '#3f6aa8', jNegro: '#2c2c34', jGris: '#7c828e', azulOsc: '#2c4a7a'
};
// forma: [forma, precio base, [[nombre, a, b, multiplicador opcional] x4]]
const EXTRA = {
  h: {
    zapatos: [
      ['chunky', 900e3, [['Tenis chunky blancos', K.blanco, K.gris], ['Tenis chunky negros', K.negro, K.blanco], ['Tenis chunky rojos', K.rojo, K.blanco], ['Tenis chunky azules', K.azul, K.blanco]]],
      ['tactica', 1.6e6, [['Botas tácticas negras', K.negro, K.gris], ['Botas tácticas verde militar', K.oliva, '#222222'], ['Botas tácticas arena', K.arena, '#6a5a38'], ['Botas tácticas de camuflaje', K.camo, '#2a3320']]],
      ['retro', 2.8e6, [['Tenis retro rojo y negro', K.rojo, K.negro], ['Tenis retro azul y blanco', K.azul, K.blanco], ['Tenis retro dorados', K.oro, K.negro, 2.4], ['Tenis retro morados', K.morado, K.amarillo]]],
      ['slides', 350e3, [['Chanclas con calcetas negras', K.negro, K.rojo], ['Chanclas con calcetas blancas', K.blanco, K.negro], ['Chanclas con calcetas azules', K.azul, K.blanco], ['Chanclas con calcetas rojas', K.rojo, K.blanco]]]
    ],
    camisa: [
      ['jersey', 600e3, [['Jersey de basquet rojo', K.rojo, K.blanco], ['Jersey de basquet azul', K.azul, K.amarillo], ['Jersey de basquet negro', K.negro, K.oro], ['Jersey de basquet blanco', K.blanco, K.rojo]]],
      ['oversize', 900e3, [['Playera oversize negra', K.negro, K.blanco], ['Playera oversize blanca', K.blanco, K.negro], ['Playera oversize roja', K.rojo, K.negro], ['Playera oversize amarilla', K.amarillo, K.negro]]],
      ['hiphop', 3e6, [['Playera hip hop con cadena negra', K.negro, K.blanco], ['Playera hip hop con cadena blanca', K.blanco, K.rojo], ['Playera hip hop con cadena roja', K.rojo, K.negro], ['Playera hip hop con cadena azul', K.azul, K.amarillo]]],
      ['bomber', 1.8e6, [['Bomber negra', K.negro, K.rojo], ['Bomber verde militar', K.oliva, K.naranja], ['Bomber azul', K.azul, K.blanco], ['Bomber roja', K.rojo, K.blanco]]],
      ['tactico', 4e6, [['Chaleco táctico verde', K.oliva, K.negro], ['Chaleco táctico negro', K.negro, K.gris], ['Chaleco táctico arena', K.arena, '#4a4f58'], ['Chaleco táctico de camuflaje', K.camo, K.negro]]],
      ['cuero', 7e6, [['Chamarra de cuero negra', K.negro, K.plata], ['Chamarra de cuero café', K.cafe, K.oro], ['Chamarra de cuero roja', K.rojo, K.plata], ['Chamarra de cuero blanca', K.blanco, K.plata]]],
      ['deportiva', 2.5e6, [['Chamarra deportiva roja', K.rojo, K.blanco], ['Chamarra deportiva azul', K.azul, K.amarillo], ['Chamarra deportiva negra', K.negro, K.lima], ['Chamarra deportiva blanca', K.blanco, K.azul]]]
    ],
    pantalon: [
      ['baggy', 700e3, [['Jeans baggy azules', K.jAzul, K.blanco], ['Jeans baggy negros', K.jNegro, K.rojo], ['Jeans baggy grises', K.jGris, K.blanco], ['Jeans baggy claros', '#9ec3ea', K.blanco]]],
      ['camuflaje', 1.2e6, [['Pantalón camuflaje verde', K.camo, '#3e4a28'], ['Pantalón camuflaje arena', K.arena, '#8a7440'], ['Pantalón camuflaje gris', K.gris, '#4a4f58'], ['Pantalón camuflaje azul', K.azul, '#1b2f5a']]],
      ['track', 900e3, [['Pants negros con rayas', K.negro, K.blanco], ['Pants rojos con rayas', K.rojo, K.blanco], ['Pants azules con rayas', K.azul, K.amarillo], ['Pants verdes con rayas', K.verde, K.blanco]]],
      ['basket', 500e3, [['Short de basquet rojo', K.rojo, K.blanco], ['Short de basquet azul', K.azul, K.amarillo], ['Short de basquet negro', K.negro, K.oro], ['Short de basquet blanco', K.blanco, K.rojo]]],
      ['rotos', 1.5e6, [['Jeans rotos azules', K.jAzul, K.azulOsc], ['Jeans rotos negros', K.jNegro, '#555555'], ['Jeans rotos grises', K.jGris, '#555a64'], ['Jeans rotos blancos', K.blanco, '#cfd3dc']]],
      ['cargotac', 3.5e6, [['Pantalón táctico negro', K.negro, K.gris], ['Pantalón táctico verde militar', K.oliva, '#2a3320'], ['Pantalón táctico arena', K.arena, '#6a5a38'], ['Pantalón táctico gris', K.gris, K.negro]]]
    ],
    gorra: [
      ['cuernos', 9e6, [['Cuernos dorados', K.oro, '#8a6a10', 2.4], ['Cuernos de plata', K.plata, '#6d7480'], ['Cuernos rojos', K.rojo, '#7a1218', 1.2], ['Cuernos negros', K.negro, K.gris, 1.1]]],
      ['bandana', 60e3, [['Bandana roja', K.rojo, K.blanco], ['Bandana negra', K.negro, K.blanco], ['Bandana azul', K.azul, K.blanco], ['Bandana de camuflaje', K.camo, '#3e4a28']]],
      ['snapback', 400e3, [['Gorra plana negra y dorada', K.negro, K.oro], ['Gorra plana roja', K.rojo, K.blanco], ['Gorra plana blanca', K.blanco, K.negro], ['Gorra plana azul', K.azul, K.amarillo]]],
      ['mascara', 3e6, [['Máscara de calavera negra', K.negro, K.blanco], ['Máscara de calavera roja', K.rojo, K.negro], ['Máscara de calavera blanca', K.blanco, K.negro], ['Máscara táctica verde', K.oliva, K.arena]]],
      ['capucha', 800e3, [['Capucha negra', K.negro, K.blanco], ['Capucha gris', K.gris, K.blanco], ['Capucha roja', K.rojo, K.blanco], ['Capucha verde militar', K.oliva, K.arena]]],
      ['auriculares', 1.5e6, [['Audífonos negros', K.negro, K.rojo], ['Audífonos blancos', K.blanco, K.gris], ['Audífonos azules', K.azul, K.negro], ['Audífonos gamer verdes', K.negro, K.lima]]],
      ['casco', 5e6, [['Casco táctico verde', K.oliva, K.celeste], ['Casco táctico negro', K.negro, '#ff6a3d'], ['Casco táctico arena', K.arena, K.celeste], ['Casco táctico de camuflaje', K.camo, K.amarillo]]]
    ]
  },
  m: {
    zapatos: [
      ['chunky', 900e3, [['Tenis chunky blancos y rosa', K.blanco, K.rosa], ['Tenis chunky rosas', K.rosa, K.blanco], ['Tenis chunky morados', K.morado, K.blanco], ['Tenis chunky negros', K.negro, K.rosa]]],
      ['tactica', 1.6e6, [['Botas tácticas negras', K.negro, K.gris], ['Botas tácticas verde militar', K.oliva, '#222222'], ['Botas tácticas arena', K.arena, '#6a5a38'], ['Botas tácticas rosas', K.rosa, K.negro]]],
      ['retro', 2.8e6, [['Tenis retro rosa y blanco', K.rosa, K.blanco], ['Tenis retro azul y blanco', K.azul, K.blanco], ['Tenis retro dorados', K.oro, K.negro, 2.4], ['Tenis retro morados', K.morado, K.amarillo]]],
      ['slides', 350e3, [['Chanclas con calcetas rosas', K.rosa, K.blanco], ['Chanclas con calcetas blancas', K.blanco, K.rosa], ['Chanclas con calcetas negras', K.negro, K.rosa], ['Chanclas con calcetas moradas', K.morado, K.blanco]]],
      ['plataforma', 2e6, [['Botas de plataforma negras', K.negro, K.plata], ['Botas de plataforma rosas', K.rosa, K.blanco], ['Botas de plataforma blancas', K.blanco, K.rosa], ['Botas de plataforma moradas', K.morado, K.negro]]],
      ['botaalta', 3e6, [['Botas altas negras', K.negro, K.plata], ['Botas altas blancas', K.blanco, K.oro], ['Botas altas café', K.cafe, K.oro], ['Botas altas rojas', K.rojo, K.negro]]]
    ],
    camisa: [
      ['hoodiecrop', 1.2e6, [['Hoodie corta rosa', K.rosa, K.blanco], ['Hoodie corta negra', K.negro, K.rosa], ['Hoodie corta blanca', K.blanco, K.morado], ['Hoodie corta morada', K.morado, K.blanco]]],
      ['topdep', 500e3, [['Top deportivo negro', K.negro, K.rosa], ['Top deportivo rosa', K.rosa, K.blanco], ['Top deportivo azul', K.azul, K.blanco], ['Top deportivo blanco', K.blanco, K.negro]]],
      ['bombercorta', 2e6, [['Bomber corta rosa', K.rosa, K.blanco], ['Bomber corta negra', K.negro, K.rosa], ['Bomber corta blanca', K.blanco, K.negro], ['Bomber corta verde militar', K.oliva, K.naranja]]],
      ['vestidojersey', 1.4e6, [['Vestido jersey rojo', K.rojo, K.blanco], ['Vestido jersey azul', K.azul, K.amarillo], ['Vestido jersey negro', K.negro, K.oro], ['Vestido jersey rosa', K.rosa, K.blanco]]],
      ['cuerocorto', 7e6, [['Chamarra de cuero corta negra', K.negro, K.plata], ['Chamarra de cuero corta café', K.cafe, K.oro], ['Chamarra de cuero corta roja', K.rojo, K.plata], ['Chamarra de cuero corta blanca', K.blanco, K.plata]]],
      ['anudada', 700e3, [['Playera anudada blanca', K.blanco, K.rosa], ['Playera anudada negra', K.negro, K.blanco], ['Playera anudada rosa', K.rosa, K.blanco], ['Playera anudada amarilla', K.amarillo, K.negro]]],
      ['hiphopcrop', 3e6, [['Crop top hip hop con cadena negro', K.negro, K.blanco], ['Crop top hip hop con cadena blanco', K.blanco, K.rojo], ['Crop top hip hop con cadena rosa', K.rosa, K.negro], ['Crop top hip hop con cadena rojo', K.rojo, K.blanco]]],
      ['deportiva', 2.5e6, [['Chamarra deportiva rosa', K.rosa, K.blanco], ['Chamarra deportiva negra', K.negro, K.rosa], ['Chamarra deportiva morada', K.morado, K.lima], ['Chamarra deportiva blanca', K.blanco, K.azul]]]
    ],
    pantalon: [
      ['baggy', 700e3, [['Jeans baggy azules', K.jAzul, K.blanco], ['Jeans baggy negros', K.jNegro, K.rosa], ['Jeans baggy grises', K.jGris, K.blanco], ['Jeans baggy claros', '#9ec3ea', K.blanco]]],
      ['camuflaje', 1.2e6, [['Pantalón camuflaje verde', K.camo, '#3e4a28'], ['Pantalón camuflaje arena', K.arena, '#8a7440'], ['Pantalón camuflaje rosa', K.rosa, '#a03a6a'], ['Pantalón camuflaje gris', K.gris, '#4a4f58']]],
      ['rotos', 1.5e6, [['Jeans rotos azules', K.jAzul, K.azulOsc], ['Jeans rotos negros', K.jNegro, '#555555'], ['Jeans rotos grises', K.jGris, '#555a64'], ['Jeans rotos blancos', K.blanco, '#cfd3dc']]],
      ['faldacargo', 900e3, [['Falda cargo negra', K.negro, K.plata], ['Falda cargo verde militar', K.oliva, '#2a3320'], ['Falda cargo arena', K.arena, '#6a5a38'], ['Falda cargo rosa', K.rosa, K.negro]]],
      ['faldatenis', 700e3, [['Falda tenis blanca', K.blanco, K.azul], ['Falda tenis rosa', K.rosa, K.blanco], ['Falda tenis negra', K.negro, K.rojo], ['Falda tenis roja', K.rojo, K.blanco]]],
      ['leggingsdep', 600e3, [['Leggins deportivos negros', K.negro, K.rosa], ['Leggins deportivos morados', K.morado, K.negro], ['Leggins deportivos azules', K.azul, K.blanco], ['Leggins deportivos rosas', K.rosa, K.blanco]]],
      ['shortjean', 500e3, [['Short de mezclilla azul', K.jAzul, K.azulOsc], ['Short de mezclilla negro', K.jNegro, '#555555'], ['Short de mezclilla blanco', K.blanco, '#cfd3dc'], ['Short de mezclilla gris', K.jGris, '#555a64']]]
    ],
    gorra: [
      ['cuernos', 9e6, [['Cuernos dorados', K.oro, '#8a6a10', 2.4], ['Cuernos de plata', K.plata, '#6d7480'], ['Cuernos rosas', K.rosa, '#a03a6a', 1.2], ['Cuernos morados', K.morado, '#4a2a8a', 1.1]]],
      ['bandana', 60e3, [['Bandana rosa', K.rosa, K.blanco], ['Bandana negra', K.negro, K.rosa], ['Bandana blanca', K.blanco, K.rosa], ['Bandana morada', K.morado, K.blanco]]],
      ['orejas', 120e3, [['Orejas de gato negras', K.negro, K.rosa], ['Orejas de gato blancas', K.blanco, K.rosa], ['Orejas de gato rosas', K.rosa, K.blanco], ['Orejas de gato celestes', K.celeste, K.blanco]]],
      ['snapback', 400e3, [['Gorra plana rosa', K.rosa, K.blanco], ['Gorra plana negra', K.negro, K.rosa], ['Gorra plana blanca', K.blanco, K.rosa], ['Gorra plana morada', K.morado, K.amarillo]]],
      ['capucha', 800e3, [['Capucha rosa', K.rosa, K.blanco], ['Capucha negra', K.negro, K.rosa], ['Capucha lila', K.morado, K.blanco], ['Capucha blanca', K.blanco, K.rosa]]],
      ['auriculares', 1.5e6, [['Audífonos rosas', K.rosa, K.blanco], ['Audífonos blancos', K.blanco, K.rosa], ['Audífonos negros', K.negro, K.rosa], ['Audífonos celestes', K.celeste, K.blanco]]],
      ['mascara', 3e6, [['Máscara de calavera negra', K.negro, K.blanco], ['Máscara de calavera rosa', K.rosa, K.negro], ['Máscara de calavera blanca', K.blanco, K.negro], ['Máscara de calavera roja', K.rojo, K.negro]]]
    ]
  }
};
const MULT_VAR = [1, 1.2, 1.45, 1.75];
for (const sexo of ['h', 'm']) {
  let num = CATALOGO.filter((x) => x.sexo === sexo).length;
  for (const tipo of TIPOS) {
    let idx = CATALOGO.filter((x) => x.sexo === sexo && x.tipo === tipo).length;
    for (const [forma, base, vars] of EXTRA[sexo][tipo]) {
      if (vars.length !== 4) throw new Error(`ropa nueva ${sexo}/${tipo}/${forma}: deben ser 4 colores`);
      vars.forEach(([nombre, a, b, mult], v) => {
        idx++; num++;
        const id = sexo + tipo[0] + String(idx).padStart(2, '0');
        if (POR_ID[id]) throw new Error('id de ropa repetido: ' + id);
        const item = { id, num, sexo, tipo, forma, nombre, a, b, precio: redondea(base * MULT_VAR[v] * (mult || 1)), nivel: 5, coleccion: 'calle' };
        CATALOGO.push(item); POR_ID[id] = item;
      });
    }
  }
}
const PAGINA = 28; // prendas por pagina de la tienda

const lista = (sexo, tipo) => CATALOGO.filter((x) => x.sexo === sexo && (!tipo || x.tipo === tipo));
const porNum = (sexo, n) => CATALOGO.find((x) => x.sexo === sexo && x.num === n) || null;

module.exports = { PAL, FORMAS, EXTRA, TIPOS, TIPO_NOMBRE, CATALOGO, POR_ID, PAGINA, lista, porNum };
