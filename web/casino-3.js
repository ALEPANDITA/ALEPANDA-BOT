/* CASINO WEB - lote 3: BANCO (guardar, sacar, prestamos, embargos). Mismas reglas que .banco en WhatsApp */
(function () {
  'use strict';
  var C = window.CZ; if (!C) return;
  var q$ = C.q$, fmt = C.fmt, V = null, tab = 'cuenta', chip = 'todo';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var FECHA = function (t) { try { return new Date(t).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  var HORA = function (n) { return fmt(n) + '/h'; };

  async function llamar(ruta, cuerpo) {
    var r = await api('/api/casino/banco/' + ruta, cuerpo);
    if (!r || r.error) { aviso((r && r.error) || 'No se pudo completar', 'err'); return null; }
    return r;
  }
  function contar(el, a, b) {
    if (!el) return; var t0 = performance.now();
    (function paso(t) { var k = Math.min(1, (t - t0) / 800); el.textContent = fmt(Math.round(C.lerp(a, b, C.easeCubic(k)))); if (k < 1 && document.body.contains(el)) requestAnimationFrame(paso); })(t0);
  }
  function pintar(nuevo, hecho) {
    var ant = V; V = nuevo;
    if (hecho) {
      var m = { guardar: '🏦 Guardaste ' + fmt(hecho.monto), sacar: '👛 Sacaste ' + fmt(hecho.monto), prestamo: '💸 Préstamo ' + hecho.plan + ': recibiste ' + fmt(hecho.monto) + ' · devuelves ' + fmt(hecho.total),
        pagar: hecho.saldada ? '✅ ¡Deuda saldada!' : '💳 Abonaste ' + fmt(hecho.monto), recuperar: '🔓 Recuperaste ' + hecho.nombre }[hecho.tipo];
      aviso(m || 'Listo', 'ok');
    }
    render(ant);
  }
  function barra(p) { return '<div class="bk-barra"><i style="width:' + Math.max(0, Math.min(100, p)) + '%"></i></div>'; }

  function vCuenta(v) {
    return '<div class="bk-tarj"><div class="bk-fila2"><div class="bk-caja"><small>👛 En mano</small><b id="bkm">' + fmt(v.mano) + '</b></div><div class="bk-caja"><small>🏦 En el banco</small><b id="bkb">' + fmt(v.banco) + '</b></div></div>' +
      '<div class="bk-total"><small>💰 Total</small><b id="bkt">' + fmt(v.total) + '</b></div>' +
      '<div class="bk-prot"><span>🛡️ Protegido ' + v.pct + '%</span>' + barra(v.pct) + '</div>' +
      '<div class="bk-pie"><span>' + esc(v.rango) + '</span><span>🏆 Puesto #' + v.puesto + ' de ' + v.de + '</span></div></div>' +
      '<div class="bk-tarj"><h3>Mover dinero</h3>' +
      '<div class="cz-fichas bk-chips">' + [['100', '100'], ['500', '500'], ['1000', '1000'], ['mitad', '½'], ['todo', 'TODO']].map(function (c) { return '<button class="cz-ficha' + (chip === c[0] ? ' on' : '') + (c[0] === 'todo' ? ' todo' : '') + '" data-bkc="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '</div>' +
      '<label class="cz-monto bk-monto">Monto <input id="bkmonto" inputmode="numeric" placeholder="número, todo o mitad" value="' + (chip === 'todo' || chip === 'mitad' ? chip : chip) + '"></label>' +
      '<div class="bk-fila2"><button class="bk-btn verde" data-bk="guardar">⬇️ Guardar</button><button class="bk-btn oro" data-bk="sacar">⬆️ Sacar</button></div>' +
      '<p class="bk-nota">Lo que guardas no se arriesga en el casino ni se pierde en robos.</p></div>' +
      '<div class="bk-tarj"><h3>🏪 Negocios</h3><p class="bk-nota" style="margin:0">' + (v.negocios.cantidad ? v.negocios.cantidad + ' negocio(s) · produce ' + HORA(v.negocios.porHora) + ' · por cobrar ' + fmt(v.negocios.porCobrar) : 'Aún no tienes negocios. Con negocios subes tu límite de préstamo.') + '</p></div>';
  }
  function vPrestamo(v) {
    var d = v.deuda;
    if (d) {
      var atr = d.atraso > 0;
      return '<div class="bk-tarj ' + (atr ? 'bk-mal' : '') + '"><h3>' + (atr ? '⚠️ Préstamo en atraso' : '💳 Tu préstamo') + '</h3>' +
        '<div class="bk-debe"><small>Debes</small><b>' + fmt(d.debe) + '</b></div>' +
        '<p class="bk-nota">Plan ' + esc(d.plan) + ' · pediste ' + fmt(d.monto) + ' · total ' + fmt(d.total) + ' · pagado ' + fmt(d.pagado) + '</p>' +
        '<p class="bk-nota">' + (atr ? '🔥 Mora acumulada: ' + fmt(d.mora) + ' (' + d.dias + ' día(s) de atraso). ¡Págalo antes de que te embarguen un negocio!' : '⏳ Vence: ' + esc(FECHA(d.vence))) + '</p>' +
        '<div class="cz-fichas bk-chips"><button class="cz-ficha" data-bkp="mitad">½ Mitad</button><button class="cz-ficha todo" data-bkp="todo">Pagar TODO</button></div>' +
        '<label class="cz-monto bk-monto">Abonar <input id="bkpago" inputmode="numeric" placeholder="monto"></label>' +
        '<button class="bk-btn verde" data-bk="pagar">💳 Abonar</button>' +
        '<p class="bk-nota">Se paga primero de tu mano y luego de tu banco. Pagar la mitad te da +2 días (una vez).</p></div>';
    }
    return '<div class="bk-tarj"><h3>📈 Tu límite: ' + fmt(v.limite) + '</h3><p class="bk-nota" style="margin:0">Calificación: ' + esc(v.calificacion && v.calificacion.texto ? v.calificacion.texto : v.calificacion || '') + '</p></div>' +
      (v.ofertas.length ? '<div class="bk-ofs">' + v.ofertas.map(function (o) {
        return '<div class="bk-of"><div class="bk-of-t">' + esc(o.icono || '💸') + ' <b>' + esc(o.nombre) + '</b></div><div class="bk-of-m">' + fmt(o.monto) + '</div><small>Devuelves ' + fmt(o.total) + ' (+' + o.pct + '%) en ' + o.dias + ' días</small><button class="bk-btn oro" data-bkplan="' + esc(o.id) + '">Pedir</button></div>';
      }).join('') + '</div>' : '<div class="bk-tarj"><p class="bk-nota" style="margin:0">Todavía no tienes préstamos disponibles. Consigue negocios con <b>.negocio</b> para subir tu límite.</p></div>') +
      '<p class="bk-nota">Si no pagas a tiempo se acumula mora y pueden embargarte un negocio.</p>';
  }
  function vEmbargos(v) {
    if (!v.embargos.length) return '<div class="bk-tarj"><p class="bk-nota" style="margin:0">✅ No tienes negocios embargados.</p></div>';
    return v.embargos.map(function (e) {
      return '<div class="bk-tarj bk-emb"><div class="bk-emb-i"><span class="e">' + esc(e.emoji || '🏪') + '</span><div><b>' + esc(e.nombre) + '</b><small>Nivel ' + esc(e.nivel) + '</small></div></div><div class="bk-emb-c">Rescate <b>' + fmt(e.costo) + '</b></div><button class="bk-btn oro" data-bkr="' + esc(e.num) + '">🔓 Recuperar</button></div>';
    }).join('') + '<p class="bk-nota">El rescate sale de tu mano y, si falta, de tu banco.</p>';
  }
  function render(ant) {
    var v = V, nE = v.embargos.length;
    var tabs = [['cuenta', '🏦 Cuenta'], ['prestamo', '💸 Préstamo' + (v.deuda ? ' ●' : '')], ['embargos', '🔒 Embargos' + (nE ? ' (' + nE + ')' : '')]];
    C.marco('<div class="cz bk">' + C.cabecera('🏦 Banco', true) + '<div class="bk-tabs">' + tabs.map(function (t) { return '<button class="bk-tab' + (tab === t[0] ? ' on' : '') + '" data-bkt="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div class="bk-cuerpo">' + (tab === 'cuenta' ? vCuenta(v) : tab === 'prestamo' ? vPrestamo(v) : vEmbargos(v)) + '</div></div>');
    C.pintarSaldo(v.mano, false); C.enlazar();
    if (ant && tab === 'cuenta') { contar(q$('#bkm'), ant.mano, v.mano); contar(q$('#bkb'), ant.banco, v.banco); contar(q$('#bkt'), ant.total, v.total); C.pintarSaldo(v.mano, false); }
    var m = q$('#bkmonto'); if (m) m.addEventListener('input', function () { document.querySelectorAll('[data-bkc]').forEach(function (b) { b.classList.remove('on'); }); });
  }

  document.addEventListener('click', async function (e) {
    if (!V || !q$('.bk')) return;
    var t = e.target.closest('[data-bkt],[data-bkc],[data-bk],[data-bkp],[data-bkplan],[data-bkr]'); if (!t) return;
    if (t.dataset.bkt) { tab = t.dataset.bkt; return render(null); }
    if (t.dataset.bkc) { chip = t.dataset.bkc; q$('#bkmonto').value = chip; document.querySelectorAll('[data-bkc]').forEach(function (b) { b.classList.toggle('on', b === t); }); return; }
    if (t.dataset.bkp) { q$('#bkpago').value = t.dataset.bkp; return enviar('pagar', t); }
    if (t.dataset.bk === 'guardar' || t.dataset.bk === 'sacar') return enviar(t.dataset.bk, t);
    if (t.dataset.bk === 'pagar') return enviar('pagar', t);
    if (t.dataset.bkplan) return enviar('prestamo', t, { plan: t.dataset.bkplan });
    if (t.dataset.bkr) return enviar('recuperar', t, { num: t.dataset.bkr });
  });
  var ocupado = false;
  async function enviar(que, btn, cuerpo) {
    if (ocupado) return; ocupado = true; btn.disabled = true;
    try {
      if (!cuerpo) cuerpo = { monto: (q$(que === 'pagar' ? '#bkpago' : '#bkmonto') || {}).value };
      var r = await llamar(que === 'prestamo' ? 'prestamo' : que, cuerpo);
      if (r) pintar(r, r.hecho);
    } finally { ocupado = false; if (document.body.contains(btn)) btn.disabled = false; }
  }

  C.registrar({ id: 'banco', emoji: '🏦', nombre: 'Banco', desc: 'Guarda, saca, pide préstamos y recupera negocios' }, async function () {
    C.parar(); await C.cargarSaldo(); tab = 'cuenta';
    var r = await llamar('cuenta'); if (!r) return C.lobby();
    V = r; render(null);
    if (r.avisos && r.avisos.length) aviso('Tu préstamo tuvo movimientos. Revisa tu cuenta.', 'err');
  });
})();
