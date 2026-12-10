'use strict';
// Convierte texto normal a letras Unicode en negrita (no es una fuente de verdad, WhatsApp no soporta eso:
// son caracteres especiales que YA EXISTEN en Unicode y que WhatsApp muestra distinto). Sirve para titulos
// y pies de tarjetas (ej. .confesar) sin tocar el texto que escribe el usuario.
// Los acentos (á é í ó ú ñ) no tienen version en negrita en Unicode, se quedan normales; todo lo demas
// (espacios, emojis, signos) tambien se queda igual.
const MAYUS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', MINUS = 'abcdefghijklmnopqrstuvwxyz', DIG = '0123456789';
// Mathematical Sans-Serif Bold: mayusculas desde U+1D5D4, minusculas desde U+1D5EE, digitos desde U+1D7EC
const MAPA = new Map();
for (let i = 0; i < MAYUS.length; i++) MAPA.set(MAYUS[i], String.fromCodePoint(0x1D5D4 + i));
for (let i = 0; i < MINUS.length; i++) MAPA.set(MINUS[i], String.fromCodePoint(0x1D5EE + i));
for (let i = 0; i < DIG.length; i++) MAPA.set(DIG[i], String.fromCodePoint(0x1D7EC + i));

function negrita(texto) {
  return Array.from(String(texto == null ? '' : texto)).map((c) => MAPA.get(c) || c).join('');
}
module.exports = { negrita };
