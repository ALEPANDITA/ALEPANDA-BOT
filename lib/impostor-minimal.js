// Diseno minimalista del Impostor: titulo en negrita, lineas limpias, sin adornos ni pie.
function caja(lineas = [], { titulo } = {}) {
  const partes = [];
  if (titulo) partes.push('*' + titulo + '*');
  for (const l of lineas) partes.push(l);
  while (partes.length && partes[partes.length - 1] === '') partes.pop();
  return partes.join('\n');
}
const advertencia = (mensaje) => '⚠️ ' + mensaje;
module.exports = { caja, advertencia };
