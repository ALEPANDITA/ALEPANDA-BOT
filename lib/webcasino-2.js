'use strict';
// CASINO WEB - lote 2: tragamonedas, moneda, crash y blackjack. Mismas reglas y pagos que los comandos de WhatsApp.
module.exports = (H) => {
  const { apostar, crypto, usuario } = H;
  const R = {};
  const ent = (n) => crypto.randomInt(0, n);

  R['/api/casino/tragamonedas'] = (q, b) => apostar(q, b.monto, () => {
    const reels = [ent(6), ent(6), ent(6)];
    const triple = reels[0] === reels[1] && reels[1] === reels[2];
    const par = !triple && (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2]);
    return { reels, tipo: triple ? 'triple' : par ? 'par' : 'nada', gano: triple || par, pago: triple ? 5 : 2 };
  }, 1);

  R['/api/casino/moneda'] = (q, b) => {
    const eleccion = String(b.eleccion || ''); if (!['cara', 'cruz'].includes(eleccion)) throw new Error('Elige cara o cruz.');
    return apostar(q, b.monto, () => {
      const x = crypto.randomInt(0, 10000) / 10000;
      const salio = x < 0.03 ? 'canto' : x < 0.03 + 0.97 / 2 ? 'cara' : 'cruz'; // 3% cae de canto y gana la casa
      return { salio, gano: salio === eleccion, pago: 1 };
    });
  };

  R['/api/casino/crash'] = (q, b) => {
    let obj = Number(b.objetivo); if (!Number.isFinite(obj) || obj < 1.1 || obj > 50) throw new Error('El multiplicador va de 1.1x a 50x.');
    obj = Math.round(obj * 100) / 100;
    return apostar(q, b.monto, (ap) => {
      const u = crypto.randomInt(0, 1000000) / 1000000; // [0,1)
      const crash = Math.min(100, Math.max(1, Math.floor((0.97 / (1 - u)) * 100) / 100)); // 3% de ventaja de la casa
      const gano = crash >= obj;
      return { crash, objetivo: obj, gano, ganancia: Math.max(1, Math.floor(ap * (obj - 1))) };
    });
  };

  // ---- blackjack (partida en el servidor: la web nunca ve la carta oculta de la casa) ----
  const partidas = new Map(); // numero -> partida
  const EXPIRA = 3 * 60 * 1000;
  const mezclar = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ent(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const valor = (c) => (c.r === 0 ? 11 : c.r >= 10 ? 10 : c.r + 1);
  const total = (m) => { let t = m.reduce((s, c) => s + valor(c), 0), as = m.filter((c) => c.r === 0).length; while (t > 21 && as > 0) { t -= 10; as--; } return t; };
  const esBJ = (m) => m.length === 2 && total(m) === 21;
  const estado = (p, saldo, extra) => ({ jugando: true, apuesta: p.apuesta, jugador: p.jugador, casa: [p.casa[0], null], totalJugador: total(p.jugador), saldo, ...(extra || {}) });
  function resolver(q, p, previo) {
    const { D, db, u } = usuario(q);
    if (!(esBJ(p.jugador)) && total(p.jugador) <= 21) while (total(p.casa) < 17) p.casa.push(p.mazo.pop());
    const tj = total(p.jugador), tc = total(p.casa);
    let devuelto = 0, veredicto;
    if (tj > 21) veredicto = 'Te pasaste de 21';
    else if (esBJ(p.jugador) && !esBJ(p.casa)) { devuelto = p.apuesta + Math.floor(p.apuesta * 1.5); veredicto = '¡BLACKJACK! Paga 3 a 2'; }
    else if (tc > 21) { devuelto = p.apuesta * 2; veredicto = 'La casa se pasó'; }
    else if (tj > tc) { devuelto = p.apuesta * 2; veredicto = 'Le ganas a la casa'; }
    else if (tj === tc) { devuelto = p.apuesta; veredicto = 'Empate: te devuelven tu apuesta'; }
    else veredicto = 'La casa gana';
    u.saldo += devuelto; D.guardarDB(db); partidas.delete(q.numero);
    return { jugando: false, apuesta: p.apuesta, jugador: p.jugador, casa: p.casa, totalJugador: tj, totalCasa: tc, veredicto, previo: previo || '', neto: devuelto - p.apuesta, gano: devuelto > p.apuesta, empate: devuelto === p.apuesta, saldo: u.saldo };
  }
  function vigente(q) { const p = partidas.get(q.numero); if (p && Date.now() - p.ts > EXPIRA) return { auto: resolver(q, p, 'Tardaste mucho y te plantaste automáticamente.') }; return { p }; }

  R['/api/casino/blackjack/estado'] = (q) => {
    const v = vigente(q); if (v.auto) return v.auto;
    if (!v.p) return { sinPartida: true };
    return estado(v.p, usuario(q).u.saldo);
  };
  R['/api/casino/blackjack/iniciar'] = (q, b) => {
    const v = vigente(q); if (v.auto) return v.auto;
    if (v.p) return estado(v.p, usuario(q).u.saldo, { retomada: true });
    const apuesta = Number(b.monto); const { D, db, u } = usuario(q);
    if (!Number.isSafeInteger(apuesta) || apuesta <= 0) throw new Error('Pon un monto válido.');
    if (apuesta < 10) throw new Error('La apuesta mínima es $10.');
    if (u.saldo < apuesta) throw new Error(`No tienes suficiente saldo. Tu saldo: $${u.saldo}`);
    u.saldo -= apuesta; D.guardarDB(db); // la apuesta queda en la mesa mientras juegas
    const mazo = mezclar(Array.from({ length: 52 }, (_, i) => ({ r: i % 13, p: Math.floor(i / 13) })));
    const p = { apuesta, mazo, jugador: [mazo.pop(), mazo.pop()], casa: [mazo.pop(), mazo.pop()], ts: Date.now() };
    partidas.set(q.numero, p);
    if (esBJ(p.jugador)) return resolver(q, p);
    return estado(p, u.saldo);
  };
  R['/api/casino/blackjack/pedir'] = (q) => {
    const v = vigente(q); if (v.auto) return v.auto; const p = v.p; if (!p) throw new Error('No tienes ninguna partida.');
    p.ts = Date.now(); p.jugador.push(p.mazo.pop());
    if (total(p.jugador) >= 21) return resolver(q, p);
    return estado(p, usuario(q).u.saldo);
  };
  R['/api/casino/blackjack/plantar'] = (q) => {
    const v = vigente(q); if (v.auto) return v.auto; const p = v.p; if (!p) throw new Error('No tienes ninguna partida.');
    return resolver(q, p);
  };
  return R;
};
