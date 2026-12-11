const { analizarWebp } = require('../stickersonido');
function analyzeWebp(buf) {
const r = analizarWebp(buf);
return { isWebp: r.esWebp, animated: r.animado, width: r.ancho, height: r.alto, frames: r.cuadros, durationMs: r.duracionMs };
}
module.exports = { analyzeWebp };
