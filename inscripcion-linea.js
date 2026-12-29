// Inscripción en línea: el jugador reporta su pago (QR + comprobante) y el organizador lo acepta o rechaza.
// Los reportes viven en la colección `solicitudes` (no dentro de publico/, que es de lectura abierta).
// Al aceptar se crea (o se abona) la inscripción y el ingreso en Movimientos, igual que un cobro manual.
(function () {
  'use strict';
  var api = null, S = { sol: [], code: '', unsub: null, abierto: false, ocupado: {}, qr: null, activo: false, msg: '' };

  function byId(x) { return document.getElementById(x); }
  function fire() { return firebase.firestore(); }
  function info() { return api.torneo(); }
  function codigo() { var t = info(); return t && t.data && t.data.publicoCodigo || ''; }
  function cfg() { var t = info(); return t && t.data && t.data.pagoLinea || {}; }
  function money(n) { return '$' + Math.round(n || 0).toLocaleString('es-CO'); }
  function limpio(o) { var r = {}; Object.keys(o).forEach(function (k) { if (o[k] !== undefined && o[k] !== null && o[k] !== '') r[k] = o[k]; }); return r; }
  function pendientes() { return S.sol.filter(function (s) { return s.estado === 'PENDIENTE'; }); }
  function aceptado(ref) { return S.sol.filter(function (s) { return s.ref === ref && s.estado === 'ACEPTADA'; }).reduce(function (a, s) { return a + (s.aplicado || 0); }, 0); }

  // ---------- reportes de los jugadores ----------
  function escuchar() {
    var c = codigo();
    if (!api || !api.esDueno() || !c) { if (S.unsub) { S.unsub(); S.unsub = null; } S.code = ''; S.sol = []; barra(); return; }
    if (S.code === c && S.unsub) return;
    if (S.unsub) S.unsub();
    S.code = c; S.sol = [];
    S.unsub = fire().collection('solicitudes').where('ownerUid', '==', info().ownerUid).where('codigo', '==', c).onSnapshot(function (s) {
      S.sol = s.docs.map(function (d) { var o = d.data(); o.id = d.id; return o; }).sort(function (a, b) { return (a.creado || 0) - (b.creado || 0); });
      barra(); if (S.abierto) pintar();
    }, function (e) {
      console.error('solicitudes', e);
      // Si falló (por ejemplo, reglas recién publicadas), se vuelve a intentar solo y también al abrir el panel.
      if (S.unsub) { try { S.unsub(); } catch (x) {} } S.unsub = null; S.code = '';
      setTimeout(escuchar, 20000);
    });
  }
  function barra() {
    var b = byId('btnPagoLinea'); if (!b || !api) return;
    b.style.display = api.esDueno() ? '' : 'none';
    var n = pendientes().length;
    b.innerHTML = 'Inscripción en línea' + (n ? ' <span style="background:#C4554D;color:#fff;border-radius:99px;padding:1px 8px;font-size:11.5px;font-weight:700;margin-left:4px;">' + n + '</span>' : '');
    if (api.resumen) api.resumen();
  }

  // ---------- aceptar / rechazar ----------
  function aceptar(id) {
    var s = S.sol.filter(function (x) { return x.id === id; })[0]; if (!s || S.ocupado[id]) return;
    var cuentaId = (byId('ilCuenta') || {}).value;
    if (!cuentaId) { alert('Primero crea una cuenta en Financiero para recibir el pago.'); return; }
    var ins = api.inscripciones().filter(function (i) { return i.refLinea === s.ref; })[0];
    if (ins && ins.estadoIns === 'CANCELADA') { alert('Esta inscripción fue cancelada. Rechaza el pago o reactívala primero.'); return; }
    var min = cfg().minimo || s.minimo || 0, now = Date.now(), tr = api.torneoRef(), b = fire().batch();
    var nuevo = !ins, insRef = nuevo ? tr.collection('inscripciones').doc() : tr.collection('inscripciones').doc(ins.id);
    var pJ1 = ins ? ins.pagadoJ1 || 0 : 0, pJ2 = ins ? ins.pagadoJ2 || 0 : 0, valor = ins ? ins.valor : s.total, upd = {};
    // El precio se congela cuando el pago acumulado llega al mínimo; antes de eso vale el de la fecha del reporte.
    if (ins && !ins.reservada && pJ1 + pJ2 + s.monto >= min && s.total && s.total !== valor) { valor = s.total; upd.valor = valor; upd.valorLista = s.total; upd.tarifaId = s.tarifaId || null; upd.tarifaNombre = s.tarifaNombre || null; }
    var saldo = Math.max(0, valor - pJ1 - pJ2), aplicado = Math.min(s.monto, saldo);
    if (aplicado <= 0) { alert('Esta inscripción ya está pagada completa.'); return; }
    var mit = valor / 2, d1 = Math.min(aplicado, Math.max(0, mit - pJ1)), d2 = aplicado - d1;
    var n1 = pJ1 + d1, n2 = pJ2 + d2, total = n1 + n2, completo = total >= valor - 1, reservada = completo || total >= min;
    var estadoPago = completo ? 'APROBADO' : 'PARCIAL', estadoIns = completo ? 'CONFIRMADA' : (ins ? ins.estadoIns : 'PENDIENTE');
    if (nuevo) {
      b.set(insRef, limpio({ categoriaId: s.categoriaId, categoriaNombre: s.categoriaNombre, j1Nombre: s.j1Nombre, j2Nombre: s.j2Nombre, individual: false, valor: valor, pagadoJ1: n1, pagadoJ2: n2, exentoJ1: false, exentoJ2: false, motivoExencion: '',
        tarifaId: s.tarifaId, tarifaNombre: s.tarifaNombre, valorLista: s.total, precioAjustado: false, estadoPago: estadoPago, estadoIns: estadoIns, reservada: reservada, refLinea: s.ref, enLinea: true, uidJugador: s.uid, cuentaId: cuentaId, metodoPago: 'Transferencia', fecha: now }));
    } else {
      upd.pagadoJ1 = n1; upd.pagadoJ2 = n2; upd.estadoPago = estadoPago; upd.estadoIns = estadoIns; upd.reservada = reservada;
      b.update(insRef, upd);
    }
    b.set(tr.collection('movimientos').doc(), { tipo: 'INGRESO', concepto: 'Pago inscripción — ' + s.j1Nombre + ' / ' + s.j2Nombre, categoria: 'Inscripciones', valor: aplicado, cuentaId: cuentaId, metodoPago: 'Transferencia',
      sourceType: 'INSCRIPCION', sourceId: insRef.id, observacion: 'En línea · ' + s.ref, attribJ1: d1, attribJ2: d2, estado: 'ACTIVO', fecha: now, creadoEn: now, registradoPor: api.usuario() });
    b.update(fire().collection('solicitudes').doc(id), { estado: 'ACEPTADA', insId: insRef.id, aplicado: aplicado, valorIns: valor, procesado: now });
    try { localStorage.setItem('courtos_ultCobro', JSON.stringify({ cuenta: cuentaId, metodo: 'Transferencia' })); } catch (e) {}
    S.ocupado[id] = 1; pintar();
    b.commit().then(function () {
      if (window.Avisos) window.Avisos.pago(s, true);
      if (!nuevo || !api.sincronizarJugador) return null;
      return api.sincronizarJugador(s.j1Nombre, s.categoriaNombre, insRef.id, true).then(function () { return api.sincronizarJugador(s.j2Nombre, s.categoriaNombre, insRef.id, true); }).catch(function () {});
    }).then(function () {
      delete S.ocupado[id];
      S.msg = aplicado < s.monto ? 'Se registró ' + money(aplicado) + ' (el saldo era menor al monto reportado).' : 'Pago aceptado.';
      if (window.CompetenciaPublico) CompetenciaPublico.cambio();
      pintar();
    }).catch(function (e) { console.error(e); delete S.ocupado[id]; alert('No se pudo aceptar el pago. (' + (e && e.code || e) + ')'); pintar(); });
  }
  function rechazar(id) {
    var s = S.sol.filter(function (x) { return x.id === id; })[0]; if (!s || S.ocupado[id]) return;
    api.confirmar({ titulo: 'Rechazar pago', texto: 'El jugador verá que el pago no fue aceptado. No se registra ningún ingreso.', ok: 'Rechazar', peligro: true }, function () {
      S.ocupado[id] = 1; pintar();
      fire().collection('solicitudes').doc(id).update({ estado: 'RECHAZADA', procesado: Date.now() })
        .then(function () { if (window.Avisos) window.Avisos.pago(s, false); delete S.ocupado[id]; pintar(); })
        .catch(function (e) { console.error(e); delete S.ocupado[id]; alert('No se pudo rechazar. (' + (e && e.code || e) + ')'); pintar(); });
    });
  }
  function ver(id) {
    var s = S.sol.filter(function (x) { return x.id === id; })[0]; if (!s || !s.comprobante) return;
    var o = document.createElement('div'); o.id = 'ilFoto';
    o.style.cssText = 'position:fixed;inset:0;z-index:10001;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;padding:16px;cursor:zoom-out;';
    var im = document.createElement('img'); im.src = s.comprobante; im.style.cssText = 'max-width:100%;max-height:100%;border-radius:8px;background:#fff;';
    o.appendChild(im); o.addEventListener('click', function () { o.remove(); }); document.body.appendChild(o);
  }

  // ---------- configuración ----------
  function redim(file, max, q, cb) {
    var fr = new FileReader();
    fr.onload = function () {
      var im = new Image();
      im.onload = function () {
        var k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); cb(c.toDataURL('image/jpeg', q));
      };
      im.onerror = function () { cb(null); }; im.src = fr.result;
    };
    fr.onerror = function () { cb(null); }; fr.readAsDataURL(file);
  }
  function guardarCfg() {
    var n = function (id) { return byId(id).value; };
    var o = limpio({ activo: !!byId('ilActivo').checked, qr: S.qr || null, datos: n('ilDatos').trim().slice(0, 120), minimo: Math.max(0, Math.round(+n('ilMin') || 0)), limite: n('ilLimite') });
    o.activo = !!byId('ilActivo').checked;
    if (o.activo && !codigo()) { alert('Primero publica el torneo desde la pestaña Cuadros.'); return; }
    if (o.activo && !o.qr && !o.datos) { alert('Sube tu QR o escribe los datos de pago.'); return; }
    var b = byId('ilGuardar'), abre = o.activo && !cfg().activo; b.disabled = true;
    api.torneoRef().update({ pagoLinea: o }).then(function () {
      if (abre && window.Avisos) window.Avisos.inscripciones();
      S.msg = 'Guardado.'; S.activo = o.activo; if (window.CompetenciaPublico) CompetenciaPublico.cambio(); b.disabled = false; pintar();
    }).catch(function (e) { console.error(e); b.disabled = false; alert('No se pudo guardar. (' + (e && e.code || e) + ')'); });
  }

  // ---------- pantalla ----------
  function tarjeta(s) {
    var esc = api.esc, acum = aceptado(s.ref), ins = api.inscripciones().filter(function (i) { return i.refLinea === s.ref; })[0];
    var min = cfg().minimo || s.minimo || 0, total = ins ? ins.valor : s.total, ya = ins ? (ins.pagadoJ1 || 0) + (ins.pagadoJ2 || 0) : acum;
    var cubre = ya + s.monto >= min, reservada = ins && ins.reservada, ocupado = S.ocupado[s.id];
    var hace = Math.round((Date.now() - (s.creado || 0)) / 3600000), vence = hace >= 48 && !ya;
    var estado = reservada ? '<span style="color:#2F7C31;">Abono · ya tiene el cupo reservado</span>' : cubre ? '<span style="color:#2F7C31;">Cubre el mínimo, reserva el cupo</span>' : '<span style="color:#B23B31;">Menos del mínimo (' + money(min) + '), no reserva el cupo</span>';
    return '<div style="border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:10px;background:#fff;">' +
      '<div style="display:flex;justify-content:space-between;gap:10px;"><b>' + esc(s.j1Nombre) + ' / ' + esc(s.j2Nombre) + '</b><b>' + money(s.monto) + '</b></div>' +
      '<div style="font-size:12.5px;color:var(--gray-500);margin:2px 0 10px;">' + esc(s.categoriaNombre) + ' · ' + esc(s.ref) + ' · ' + (s.tipo === 'abono' ? 'abono · ' : '') + esc(s.tarifaNombre || '') + ' · ' + new Date(s.creado).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + (vence ? ' · <b style="color:#B23B31;">+48 h sin confirmar</b>' : '') + '</div>' +
      '<div style="display:flex;gap:12px;align-items:center;">' +
      '<button type="button" data-il="ver" data-id="' + s.id + '" style="border:1px solid var(--border);border-radius:8px;padding:0;width:56px;height:68px;overflow:hidden;background:#f3f1ec;cursor:zoom-in;flex:none;"><img alt="Comprobante" src="' + esc(s.comprobante || '') + '" style="width:100%;height:100%;object-fit:cover;"></button>' +
      '<div style="font-size:13px;line-height:1.5;">Pagado antes ' + money(ya) + ' de ' + money(total) + '<br>' + estado + '</div></div>' +
      '<div style="display:flex;gap:8px;margin-top:12px;"><button class="btn btn-primary" data-il="ok" data-id="' + s.id + '"' + (ocupado ? ' disabled' : '') + '>' + (cubre || reservada ? 'Aceptar' : 'Aceptar como abono') + '</button><button class="btn" data-il="no" data-id="' + s.id + '"' + (ocupado ? ' disabled' : '') + '>Rechazar</button></div></div>';
  }
  function pintar() {
    var m = byId('ilModal'); if (!m || !api) return;
    var esc = api.esc, c = cfg(), cuentas = api.cuentas(), pend = pendientes().sort(function (a, b) { return (a.creado || 0) - (b.creado || 0); }), cod = codigo();
    var ult = null; try { ult = JSON.parse(localStorage.getItem('courtos_ultCobro')); } catch (e) {}
    var sel = (byId('ilCuenta') || {}).value || (ult && ult.cuenta) || (cuentas[0] && cuentas[0].id) || '';
    var camp = 'display:block;width:100%;margin-top:4px;padding:10px 12px;border:1px solid var(--border);border-radius:8px;font:inherit;font-size:14px;color:var(--ink);';
    var lab = 'display:block;margin-bottom:12px;font-size:12px;font-weight:600;color:var(--gray-500);';
    var tit = 'font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--gray-500);margin:0 0 8px;';
    m.firstChild.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;"><div style="font-size:18px;font-weight:700;">Inscripción en línea</div><button class="btn" data-il="x" type="button">Cerrar</button></div>' +
      (S.msg ? '<div style="background:#E4F2E5;color:#2F7C31;border-radius:8px;padding:8px 12px;font-size:13px;font-weight:600;margin-bottom:12px;">' + esc(S.msg) + '</div>' : '') +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;"><div style="' + tit + 'margin:0;">Por confirmar (' + pend.length + ')</div>' +
      '<label style="font-size:12px;color:var(--gray-500);display:flex;align-items:center;gap:6px;">Ingresa a<select id="ilCuenta" style="padding:6px 8px;border:1px solid var(--border);border-radius:8px;font:inherit;font-size:13px;">' + cuentas.map(function (k) { return '<option value="' + esc(k.id) + '"' + (k.id === sel ? ' selected' : '') + '>' + esc(k.nombre) + '</option>'; }).join('') + '</select></label></div>' +
      (pend.length ? pend.map(tarjeta).join('') : '<div style="border:1px dashed var(--border);border-radius:10px;padding:16px;text-align:center;color:var(--gray-500);font-size:13px;margin-bottom:10px;">No hay pagos por confirmar</div>') +
      '<div style="border-top:1px solid var(--border);margin:16px 0;"></div>' +
      '<div style="' + tit + '">Configuración</div>' +
      (cod ? '' : '<div style="background:#FDF0D5;color:#8A5A0A;border-radius:8px;padding:8px 12px;font-size:13px;margin-bottom:12px;">Publica el torneo en Cuadros para recibir inscripciones.</div>') +
      '<label style="display:flex;align-items:center;gap:8px;font-weight:600;margin-bottom:14px;"><input id="ilActivo" type="checkbox"' + (c.activo ? ' checked' : '') + '> Recibir inscripciones en línea</label>' +
      '<div style="display:flex;gap:12px;align-items:center;margin-bottom:14px;"><div id="ilQr" style="width:96px;height:96px;border:1px solid var(--border);border-radius:8px;background:#f3f1ec center/contain no-repeat;' + (S.qr ? 'background-image:url(' + S.qr + ');' : '') + 'flex:none;"></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;"><label class="btn" style="cursor:pointer;">Subir QR de pago<input id="ilQrFile" type="file" accept="image/*" style="display:none;"></label>' + (S.qr ? '<button class="btn" data-il="quitarqr" type="button">Quitar</button>' : '') + '</div></div>' +
      '<label style="' + lab + '">Datos de pago<input id="ilDatos" maxlength="120" value="' + esc(c.datos || '') + '" placeholder="Nequi 300 123 4567 · a nombre de" style="' + camp + '"></label>' +
      '<div style="display:flex;gap:10px;"><label style="' + lab + 'flex:1;">Mínimo para reservar (por pareja)<input id="ilMin" type="number" min="0" step="1000" value="' + esc(c.minimo == null ? '' : c.minimo) + '" placeholder="100000" style="' + camp + '"></label>' +
      '<label style="' + lab + 'flex:1;">Saldo hasta<input id="ilLimite" type="date" value="' + esc(c.limite || '') + '" style="' + camp + '"></label></div>' +
      '<div style="display:flex;justify-content:flex-end;"><button class="btn btn-primary" id="ilGuardar" data-il="guardar" type="button">Guardar</button></div>';
    var f = byId('ilQrFile');
    if (f) f.addEventListener('change', function (e) { var a = e.target.files && e.target.files[0]; if (!a) return; redim(a, 480, .9, function (g) { if (!g) { alert('No se pudo leer esa imagen.'); return; } S.qr = g; pintar(); }); });
  }
  function abrir() {
    if (!api || !api.esDueno()) return;
    var c = cfg(); S.qr = c.qr || null; S.msg = ''; S.abierto = true; escuchar();
    var m = byId('ilModal'); if (m) m.remove();
    m = document.createElement('div'); m.id = 'ilModal';
    m.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(25,25,25,.5);display:flex;align-items:flex-start;justify-content:center;padding:24px 16px;overflow:auto;';
    m.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:600px;width:100%;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.25);"></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      if (e.target === m) { cerrar(); return; }
      var b = e.target.closest('[data-il]'); if (!b) return; var a = b.dataset.il;
      if (a === 'x') cerrar(); else if (a === 'ok') aceptar(b.dataset.id); else if (a === 'no') rechazar(b.dataset.id); else if (a === 'ver') ver(b.dataset.id);
      else if (a === 'quitarqr') { S.qr = null; pintar(); } else if (a === 'guardar') guardarCfg();
    });
    pintar();
  }
  function cerrar() { S.abierto = false; var m = byId('ilModal'); if (m) m.remove(); }

  window.InscripcionLinea = {
    conectar: function (a) { api = a; var b = byId('btnPagoLinea'); if (b && !b._il) { b._il = true; b.addEventListener('click', abrir); } },
    pendientes: pendientes,
    iniciar: function () { escuchar(); barra(); },
    render: function () { escuchar(); barra(); },
    limpiar: function () { if (S.unsub) { S.unsub(); S.unsub = null; } S.code = ''; S.sol = []; S.abierto = false; cerrar(); barra(); },
    abrir: abrir,
    estado: S
  };
})();
