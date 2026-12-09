'use strict';
// BANCO WEB (ALEPANDA): mismo banco, mismos prestamos y mismas reglas que el comando .banco de WhatsApp.
module.exports = (H) => {
  const { usuario } = H;
  const P = require('./eco-prestamos'), N = require('./eco-negocios');
  const R = {};
  const nivel = (t) => (t >= 1e9 ? '🌌 Leyenda' : t >= 1e8 ? '🏰 Titán' : t >= 1e7 ? '👑 Magnate' : t >= 1e6 ? '💎 Millonario' : t >= 1e5 ? '🥇 Inversionista' : t >= 1e4 ? '🥈 Ahorrador' : t >= 1e3 ? '🥉 Cliente' : '🌱 Principiante');

  function posicion(db, total) {
    let mejores = 0, n = 0;
    for (const k of Object.keys(db.usuarios || {})) { const x = db.usuarios[k]; if (!x) continue; const t = (Number(x.saldo) || 0) + (Number(x.banco) || 0); if (t <= 0) continue; n++; if (t > total) mejores++; }
    return { puesto: mejores + 1, de: Math.max(n, 1) };
  }
  function vista(db, u, extra) {
    const t = Date.now(), L = P.limite(u), e = P.estado(u, t), r = N.resumen(u, db, t);
    u.banco = Number(u.banco) || 0;
    const total = u.saldo + u.banco, pos = posicion(db, total);
    return {
      mano: Math.floor(u.saldo), banco: Math.floor(u.banco), total: Math.floor(total), pct: total > 0 ? Math.round((u.banco / total) * 100) : 0,
      rango: nivel(total), puesto: pos.puesto, de: pos.de,
      negocios: { cantidad: L.cantidad, porHora: r.porHora, porCobrar: r.porCobrar },
      limite: L.limite, calificacion: P.calificacion(L.limite, L.moras),
      deuda: e ? { plan: e.plan, monto: e.monto, total: e.total, pagado: e.pagado || 0, debe: e.debe, atraso: e.atraso, dias: e.dias, mora: e.mora, restante: e.restante, vence: e.vence } : null,
      ofertas: e ? [] : P.ofertas(u).map((o) => ({ id: o.id, nombre: o.nombre, icono: o.icono, monto: o.monto, total: o.total, interes: o.total - o.monto, pct: Math.round(o.interes * 100), dias: o.dias })),
      embargos: P.embargosDe(u, t), ...(extra || {})
    };
  }
  // abre la cuenta y deja que el reloj avance el prestamo (avisos / embargos), igual que el comando
  function abrir(q) {
    const { D, db, u } = usuario(q), ev = P.procesar(db, u, Date.now());
    if (ev.length) D.guardarDB(db);
    return { D, db, u, avisos: ev.map((x) => x.tipo) };
  }
  const leer = (palabra, disponible) => {
    const p = String(palabra == null ? '' : palabra).toLowerCase().replace(/[,._$ ]/g, '');
    if (['all', 'todo', 'todos'].includes(p)) return disponible;
    if (['mitad', 'half'].includes(p)) return Math.floor(disponible / 2);
    return /^\d+$/.test(p) && parseInt(p, 10) > 0 ? parseInt(p, 10) : 0;
  };

  R['/api/casino/banco/cuenta'] = (q) => { const { db, u, avisos } = abrir(q); return vista(db, u, { avisos }); };

  const mover = (guardar) => (q, b) => {
    const { D, db, u } = abrir(q);
    const disponible = Math.floor(guardar ? u.saldo : (u.banco || 0)), monto = leer(b.monto, disponible);
    if (!monto) throw new Error(disponible > 0 ? 'Pon un monto válido (o todo / mitad).' : guardar ? 'No tienes dinero en mano para guardar.' : 'No tienes dinero guardado para sacar.');
    if (monto > disponible) throw new Error(guardar ? `No tienes suficiente en mano. Disponible: $${disponible}` : `No tienes suficiente guardado. Disponible: $${disponible}`);
    if (guardar) { u.saldo -= monto; u.banco = (u.banco || 0) + monto; } else { u.banco -= monto; u.saldo += monto; }
    D.guardarDB(db);
    return vista(db, u, { hecho: { tipo: guardar ? 'guardar' : 'sacar', monto } });
  };
  R['/api/casino/banco/guardar'] = mover(true);
  R['/api/casino/banco/sacar'] = mover(false);

  R['/api/casino/banco/prestamo'] = (q, b) => {
    const { D, db, u } = abrir(q);
    const r = P.pedir(u, b.plan, Date.now(), q.jid);
    if (r.error === 'deuda') throw new Error('Ya tienes un préstamo activo. Págalo primero.');
    if (r.error === 'poco') throw new Error('Ese plan no está disponible para ti todavía. Compra más negocios con .negocio');
    if (r.error === 'limite') throw new Error(`Pediste $${r.monto} y tu límite es $${r.lim}.`);
    if (r.error) throw new Error('Elige un plan o escribe un monto.');
    D.guardarDB(db);
    return vista(db, u, { hecho: { tipo: 'prestamo', monto: r.monto, total: r.total, plan: r.plan.nombre, dias: r.dias } });
  };

  R['/api/casino/banco/pagar'] = (q, b) => {
    const { D, db, u } = abrir(q);
    const r = P.pagar(u, b.monto, Date.now());
    if (r.error === 'sin') throw new Error('No debes nada. ¡Estás al corriente!');
    if (r.error === 'fondos') throw new Error(`No te alcanza. Mano: $${r.mano} · Banco: $${r.banco} · Querías pagar: $${r.monto}`);
    if (r.error) throw new Error('Pon un monto válido (o todo / mitad).');
    D.guardarDB(db);
    return vista(db, u, { hecho: { tipo: 'pagar', monto: r.monto, deMano: r.deMano, deBanco: r.deBanco, saldada: r.saldada, conMora: r.conMora, prorrogada: r.prorrogada } });
  };

  R['/api/casino/banco/recuperar'] = (q, b) => {
    const { D, db, u } = abrir(q);
    const r = P.recuperar(db, u, b.num, Date.now());
    if (r.error === 'nada') throw new Error('No tienes negocios embargados.');
    if (r.error === 'cual') throw new Error('Elige cuál negocio recuperar.');
    if (r.error === 'ya') { D.guardarDB(db); throw new Error(`Ya tienes ${r.sel.nombre} otra vez, quité el embargo de la lista.`); }
    if (r.error === 'fondos') throw new Error(`No te alcanza para recuperar ${r.sel.nombre}. Cuesta $${r.sel.costo} · Mano: $${r.mano} · Banco: $${r.banco}`);
    D.guardarDB(db);
    return vista(db, u, { hecho: { tipo: 'recuperar', nombre: r.sel.nombre, costo: r.sel.costo } });
  };
  return R;
};
