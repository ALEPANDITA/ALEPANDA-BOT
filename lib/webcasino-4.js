'use strict';
// CASINO WEB - lote 4: raspadito, cofre y plinko. Mismas probabilidades y pagos que los comandos de WhatsApp.
module.exports = (H) => {
  const { apostar, crypto } = H;
  const R = {};
  const ent = (n) => crypto.randomInt(0, n);
  const mezclar = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ent(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sorteo = (lista) => { // "peso" son porcentajes (suman 100)
    const x = crypto.randomInt(0, 1000000) / 10000; let acc = 0;
    for (const o of lista) { acc += o.peso; if (x < acc) return o; }
    return lista[lista.length - 1];
  };

  // ---- RASPADITO: 3 simbolos iguales ----
  const SIMBOLOS = ['🍒', '⭐', '🍀', '💎', '🍋'];
  const PREMIOS = [
    { peso: 70, simbolo: null, retorno: 0 }, { peso: 18, simbolo: '🍒', retorno: 1.5 }, { peso: 8, simbolo: '⭐', retorno: 3 },
    { peso: 3, simbolo: '🍀', retorno: 6 }, { peso: 1, simbolo: '💎', retorno: 25 }
  ];
  R['/api/casino/raspadito'] = (q, b) => apostar(q, b.monto, (ap) => {
    const p = sorteo(PREMIOS);
    const tablero = p.simbolo
      ? mezclar([p.simbolo, p.simbolo, p.simbolo, ...mezclar(SIMBOLOS.filter((s) => s !== p.simbolo).flatMap((s) => [s, s])).slice(0, 6)])
      : mezclar(SIMBOLOS.flatMap((s) => [s, s])).slice(0, 9);
    return { tablero, simbolo: p.simbolo, retorno: p.retorno, gano: true, ganancia: p.simbolo ? Math.floor(ap * p.retorno) - ap : -ap };
  });

  // ---- COFRE MISTERIOSO ----
  const CONTENIDO = [
    { peso: 50, retorno: 0, emoji: '🕸️', nombre: 'Estaba vacío' }, { peso: 24, retorno: 0.5, emoji: '🪙', nombre: 'Unas monedas sueltas' },
    { peso: 16, retorno: 1.5, emoji: '💰', nombre: 'Una bolsa de oro' }, { peso: 7, retorno: 3, emoji: '💎', nombre: 'Un diamante' },
    { peso: 2.5, retorno: 8, emoji: '👑', nombre: 'La corona real' }, { peso: 0.5, retorno: 25, emoji: '🏆', nombre: '¡EL TESORO LEGENDARIO!' }
  ];
  R['/api/casino/cofre'] = (q, b) => apostar(q, b.monto, (ap) => {
    const c = sorteo(CONTENIDO);
    return { emoji: c.emoji, nombre: c.nombre, retorno: c.retorno, gano: true, ganancia: Math.floor(ap * c.retorno) - ap };
  });

  // ---- PLINKO: 6 filas, 7 casillas ----
  const FILAS = 6, PAGOS = [5, 2, 0.7, 0.3, 0.7, 2, 5];
  R['/api/casino/plinko'] = (q, b) => apostar(q, b.monto, (ap) => {
    let j = 0; const camino = [];
    for (let r = 0; r < FILAS; r++) { camino.push(j); j += ent(2); }
    const m = PAGOS[j];
    return { camino, casilla: j, retorno: m, gano: true, ganancia: Math.floor(ap * m) - ap };
  });
  return R;
};
