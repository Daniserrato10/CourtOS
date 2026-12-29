// Programación de Court OS: canchas, tablero para arrastrar partidos, auto-programar y disponibilidad de jugadores.
// Firestore: .../programacion/config (ajustes) y .../programacion/{id} con tipo 'bloqueo' (disponibilidad). Los partidos guardan canchaId, dia, hora, auto.
(function () {
  'use strict';
  var P = window.CompetenciaProg, M = window.CompetenciaMotor, api = null, CO = null;
  var COLORES = ['#0f5c63', '#3f4aa8', '#975a16', '#9b2c6f', '#2f855a', '#c05621', '#2b6cb0', '#6b46c1'];
  var cfg = null, bloqueos = [], unsubs = [], filtro = '', sel = null, dragId = null, pantalla = false, bl = { persona: null, consulta: '', filas: [{}] }, abrirDisp = false;

  function esc(s) { return api.esc(s); }
  function byId(x) { return document.getElementById(x); }
  function puedeEditar() { return api.puedeEditar('competencia'); }
  function col() { return api.torneoRef().collection('programacion'); }
  function fire() { return firebase.firestore(); }

  function iniciar() {
    limpiar();
    var ref = api.torneoRef(); if (!ref || !api.puedeVer('competencia')) return;
    unsubs.push(ref.collection('programacion').onSnapshot(function (s) {
      cfg = null; bloqueos = [];
      s.docs.forEach(function (d) { var o = d.data(); o.id = d.id; if (d.id === 'config') cfg = o; else if (o.tipo === 'bloqueo') bloqueos.push(o); });
      render();
      if (window.CompetenciaPublico) CompetenciaPublico.cambio();
    }, function (e) { console.error('programacion', e); }));
  }
  function limpiar() { unsubs.forEach(function (u) { try { u(); } catch (e) {} }); unsubs = []; cfg = null; bloqueos = []; sel = null; }

  function conf() { return Object.assign({ canchas: [], duracion: 60, intervalo: 30, descanso: 30, inicio: '08:00', fin: '21:00', dias: [] }, cfg || {}); }
  function cats() { return api.categorias(); }
  function colorCat(id) { var i = cats().map(function (c) { return c.id; }).indexOf(id); return COLORES[Math.max(i, 0) % COLORES.length]; }
  function catNombre(id) { var c = cats().filter(function (x) { return x.id === id; })[0]; return c ? c.nombre : ''; }
  function partidos() { return CO.partidos(); }
  function jugadoresMapa() {
    var o = {}; api.inscripciones().forEach(function (i) { o[i.id] = CO.personas(i.id).map(P.norm); }); return o;
  }
  function bloqueosMapa() {
    var o = {}; bloqueos.forEach(function (b) { (o[b.persona] = o[b.persona] || []).push({ dia: b.dia || null, desde: b.desde || null, hasta: b.hasta || null }); }); return o;
  }
  function ctx() { var c = conf(); return { partidos: partidos(), duracion: c.duracion, descanso: c.descanso, jugadores: jugadoresMapa(), bloqueos: bloqueosMapa() }; }
  var diaSel = null, popF = false, busca = '';
  var vista = (function () { try { return localStorage.getItem('pg_vista') || 'horario'; } catch (e) { return 'horario'; } })();
  function hoyCO() { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }); }
  function diaActivo(c) {
    if (diaSel && c.dias.indexOf(diaSel) >= 0) return diaSel;
    var h = hoyCO(); return c.dias.filter(function (d) { return d >= h; })[0] || c.dias[c.dias.length - 1];
  }
  function etiquetaDia(d) {
    return new Date(d + 'T12:00:00Z').toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '').replace('.', '');
  }
  function fechaLarga(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); }
  function faseTxt(m) {
    if (m.fase === 'grupo') return 'Grupo ' + m.grupo;
    var cu = CO.cuadros().filter(function (c) { return c.id === m.categoriaId; })[0]; var total = m.totalRondas || 1, f = total - m.ronda;
    return f === 0 ? 'Final' : f === 1 ? 'Semifinal' : f === 2 ? 'Cuartos' : 'Ronda ' + m.ronda;
  }
  function corto(m) { return CO.lado(m, 'A') + ' vs ' + CO.lado(m, 'B'); }

  // ---------- acciones ----------
  function guardarConfig() {
    var c = conf(), g = function (id) { return byId(id).value; };
    var n = Math.max(0, Math.min(30, +g('pgCanchas') || 0));
    var canchas = []; for (var i = 0; i < n; i++) canchas.push(c.canchas[i] || { id: 'cancha' + (i + 1) + '_' + Date.now().toString(36), nombre: 'Cancha ' + (i + 1) });
    var quitadas = c.canchas.slice(n).map(function (x) { return x.id; });
    if (partidos().some(function (m) { return quitadas.indexOf(m.canchaId) >= 0; })) { alert('Hay partidos programados en las canchas que quieres quitar. Muévelos antes.'); return; }
    var d = { canchas: canchas, duracion: Math.max(15, +g('pgDur') || 60), intervalo: +g('pgInt') || 30, descanso: Math.max(0, +g('pgDes') || 0), inicio: g('pgIni') || '08:00', fin: g('pgFin') || '21:00', dias: c.dias };
    col().doc('config').set(d).catch(function (e) { console.error(e); alert('No se pudo guardar. (' + (e && e.code || e) + ')'); });
  }
  function agregarDia() {
    var v = byId('pgNuevoDia').value; if (!v) { alert('Elige primero la fecha.'); return; } var c = conf(); if (c.dias.indexOf(v) >= 0) return;
    col().doc('config').set(Object.assign(c, { dias: c.dias.concat(v).sort() })).catch(function (e) { console.error(e); alert('No se pudo guardar. (' + (e && e.code || e) + ')'); });
  }
  function quitarDia(dia) {
    if (partidos().some(function (m) { return m.dia === dia && m.canchaId; })) { alert('Ese día tiene partidos programados. Muévelos antes.'); return; }
    var c = conf(); col().doc('config').set(Object.assign(c, { dias: c.dias.filter(function (x) { return x !== dia; }) })).catch(function (e) { alert('No se pudo guardar. (' + (e && e.code || e) + ')'); });
  }
  function programar(id, canchaId, dia, hora) {
    var m = partidos().filter(function (x) { return x.id === id; })[0]; if (!m) return;
    var err = P.validar(ctx(), m, canchaId, dia, hora); if (err) { alert(err); return; }
    api.torneoRef().collection('partidos').doc(id).update(cambio(m, { canchaId: canchaId, dia: dia, hora: hora, auto: false })).catch(function (e) { console.error(e); alert('No se pudo guardar. (' + (e && e.code || e) + ')'); });
    sel = null;
  }
  // Si el torneo ya está publicado y el partido tenía horario, queda marcado como reprogramado para los jugadores.
  function cambio(m, d) {
    var t = api.torneo && api.torneo();
    if (t && t.data && t.data.publicoCodigo && m && m.dia && m.hora && (m.dia !== d.dia || m.hora !== d.hora || m.canchaId !== d.canchaId)) { d.reprog = Date.now(); if (window.Avisos) window.Avisos.reprogramado(m); }
    else if (t && t.data && t.data.publicoCodigo && m && !(m.dia && m.hora) && d.dia && window.Avisos) window.Avisos[m.reprog ? 'reprogramado' : 'programado'](m);
    return d;
  }
  function desprogramar(id) { var m = partidos().filter(function (x) { return x.id === id; })[0]; api.torneoRef().collection('partidos').doc(id).update(cambio(m, { canchaId: null, dia: null, hora: null, auto: false })); }
  function auto() {
    var c = conf(); if (!c.canchas.length || !c.dias.length) { alert('Primero configura las canchas y agrega los días del torneo.'); return; }
    var orden = {}; cats().forEach(function (x, i) { orden[x.id] = i; });
    var cx = ctx();
    var r = P.autoprogramar({ partidos: cx.partidos, alcance: filtro || null, canchas: c.canchas.map(function (x) { return x.id; }), dias: c.dias, inicio: c.inicio, fin: c.fin, paso: c.intervalo, duracion: c.duracion, descanso: c.descanso, jugadores: cx.jugadores, bloqueos: cx.bloqueos, orden: orden });
    if (!r.colocados.length) { alert(r.sinLugar.length ? 'No hay lugar disponible con las canchas, días y restricciones actuales.' : 'No hay partidos por programar.'); return; }
    var b = fire().batch(), ref = api.torneoRef();
    r.colocados.forEach(function (x) { var m = partidos().filter(function (p) { return p.id === x.id; })[0]; b.update(ref.collection('partidos').doc(x.id), cambio(m, { canchaId: x.canchaId, dia: x.dia, hora: x.hora, auto: true })); });
    b.commit().then(function () { if (r.sinLugar.length) setTimeout(function () { alert(r.colocados.length + ' partidos programados · ' + r.sinLugar.length + ' sin lugar.'); }, 50); }).catch(function (e) { console.error(e); alert('No se pudo guardar. (' + (e && e.code || e) + ')'); });
  }
  function deshacerAuto() {
    var lista = partidos().filter(function (m) { return m.auto && m.canchaId && !M.decidido(m) && (!filtro || m.categoriaId === filtro); });
    if (!lista.length) { alert('No hay partidos programados automáticamente.'); return; }
    api.confirmar({ titulo: 'Deshacer la auto-programación', texto: 'Se quitan ' + lista.length + ' partidos programados automáticamente. Los que moviste a mano se quedan.', ok: 'Deshacer', peligro: true }, function () {
      var b = fire().batch(), ref = api.torneoRef(); lista.forEach(function (m) { b.update(ref.collection('partidos').doc(m.id), cambio(m, { canchaId: null, dia: null, hora: null, auto: false })); }); b.commit();
    });
  }

  // ---------- disponibilidad ----------
  function jugadoresLista() {
    var vistos = {}, r = [];
    api.inscripciones().filter(function (i) { return i.estadoIns !== 'CANCELADA'; }).forEach(function (i) {
      [i.j1Nombre].concat(i.individual ? [] : [i.j2Nombre]).forEach(function (n) { if (n && !vistos[P.norm(n)]) { vistos[P.norm(n)] = 1; r.push({ key: P.norm(n), nombre: n }); } });
    });
    return r.sort(function (a, b) { return a.nombre.localeCompare(b.nombre); });
  }
  function guardarBloqueos() {
    if (!bl.persona) { alert('Elige un jugador.'); return; }
    var filas = [].slice.call(document.querySelectorAll('#coProg [data-bl-fila]')).map(function (f) { return { dia: f.querySelector('[name=dia]').value || null, desde: f.querySelector('[name=desde]').value || null, hasta: f.querySelector('[name=hasta]').value || null }; });
    for (var i = 0; i < filas.length; i++) if (filas[i].desde && filas[i].hasta && filas[i].desde >= filas[i].hasta) { alert('En cada restricción, "desde" debe ser antes que "hasta".'); return; }
    var b = fire().batch();
    filas.forEach(function (f) { b.set(col().doc(), { tipo: 'bloqueo', persona: bl.persona.key, nombre: bl.persona.nombre, dia: f.dia, desde: f.desde, hasta: f.hasta }); });
    b.commit().then(function () { bl = { persona: null, consulta: '', filas: [{}] }; abrirDisp = true; render(); }).catch(function (e) { console.error(e); alert('No se pudo guardar. (' + (e && e.code || e) + ')'); });
  }
  function textoBloqueo(b) {
    var rango = b.desde && b.hasta ? b.desde + ' a ' + b.hasta : b.hasta ? 'antes de las ' + b.hasta : b.desde ? 'desde las ' + b.desde : 'todo el día';
    return (b.dia ? fechaLarga(b.dia) : 'Todos los días') + ' · ' + rango;
  }

  // ---------- pantalla ----------
  function item(m) {
    return '<div class="pg-item' + (sel === m.id ? ' sel' : '') + '" draggable="' + (puedeEditar() && !M.decidido(m)) + '" data-pg="item" data-id="' + m.id + '" style="--c:' + colorCat(m.categoriaId) + '"><span class="cat">' + esc(catNombre(m.categoriaId)) + '</span><span class="fase">' + esc(faseTxt(m)) + '</span><span>' + esc(corto(m)) + '</span></div>';
  }
  function tablero(c) {
    var hs = []; for (var t = P.aMin(c.inicio); t + c.duracion <= P.aMin(c.fin); t += c.intervalo) hs.push(t);
    var vis = function (m) { return !filtro || m.categoriaId === filtro; };
    var puestos = {}; partidos().forEach(function (m) { if (m.canchaId && m.dia && m.hora && vis(m)) puestos[m.canchaId + '|' + m.dia + '|' + m.hora] = m; });
    var d = diaActivo(c);
    var tabs = '<div class="pg-dtabs">' + c.dias.map(function (x) { var n = partidos().filter(function (m) { return m.dia === x && m.canchaId && vis(m); }).length; return '<button class="' + (x === d ? 'on' : '') + '" data-pg="verdia" data-dia="' + x + '">' + esc(etiquetaDia(x)) + '<i>' + n + '</i></button>'; }).join('') + '</div>';
    var mios = partidos().filter(function (m) { return m.dia === d && m.canchaId && vis(m); }).length;
    return tabs + '<div class="pg-dia"><div class="pg-dia-h">' + esc(fechaLarga(d)) + ' · ' + mios + (mios === 1 ? ' partido' : ' partidos') + '</div><div class="pg-scroll"><table class="pg-grid"><thead><tr><th></th>' + hs.map(function (t) { return '<th>' + P.hhmm(t) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      c.canchas.map(function (k) {
        return '<tr><td class="h">' + esc(k.nombre) + '</td>' + hs.map(function (t) {
          var h = P.hhmm(t), m = puestos[k.id + '|' + d + '|' + h];
          if (m) return '<td data-pg="celda" data-cancha="' + k.id + '" data-dia="' + d + '" data-hora="' + h + '"><div class="pg-card" draggable="' + (puedeEditar() && !M.decidido(m)) + '" data-pg="puesto" data-id="' + m.id + '" style="--c:' + colorCat(m.categoriaId) + '"><b>' + esc(catNombre(m.categoriaId)) + ' · ' + esc(faseTxt(m)) + '</b><span class="eq">' + esc(CO.lado(m, 'A')) + '</span><span class="vs">vs</span><span class="eq">' + esc(CO.lado(m, 'B')) + '</span>' + (puedeEditar() ? '<button class="x" data-pg="quitar" data-id="' + m.id + '" title="Quitar">✕</button>' : '') + '</div></td>';
          return '<td class="libre" data-pg="celda" data-cancha="' + k.id + '" data-dia="' + d + '" data-hora="' + h + '"></td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  // ---------- vistas para el día del torneo ----------
  function pareja(m, l) { return CO.lado(m, l).split(' / ').map(esc); }
  function marcador(m) { return (m.sets || []).length ? m.sets.map(function (x) { return x[0] + '-' + x[1]; }).join(' ') : m.resumen ? m.resumen.join('-') : ''; }
  function catFase(m) { return catNombre(m.categoriaId) + ' · ' + faseTxt(m); }
  function btnRes(m, principal) {
    return puedeEditar() && m.estado === 'PENDIENTE' && m.regA && m.regB && CO.personas(m.regA).length && CO.personas(m.regB).length ? '<button class="btn' + (principal ? ' btn-primary' : '') + '" data-pg="res" data-id="' + m.id + '">Resultado</button>' : '';
  }
  function delDia(c, d) {
    var ids = c.canchas.map(function (k) { return k.id; });
    return partidos().filter(function (m) { return m.dia === d && m.hora && ids.indexOf(m.canchaId) >= 0 && m.estado !== 'BYE' && (!filtro || m.categoriaId === filtro); })
      .sort(function (a, b) { return a.hora.localeCompare(b.hora) || ids.indexOf(a.canchaId) - ids.indexOf(b.canchaId); });
  }
  // En cada cancha "sigue" el primer partido sin resultado.
  function siguientes(lista) { var o = {}, v = {}; lista.forEach(function (m) { if (!M.decidido(m) && !v[m.canchaId]) { v[m.canchaId] = 1; o[m.id] = 1; } }); return o; }
  function nomCancha(c, id) { var k = c.canchas.filter(function (x) { return x.id === id; })[0]; return k ? k.nombre : ''; }
  function estadoChip(m, sig) {
    return M.decidido(m) ? '<span class="pg-es f">' + (m.estado === 'WO' ? 'W.O. ' : 'Jugado ') + marcador(m) + '</span>' : sig ? '<span class="pg-es s">Sigue</span>' : '<span class="pg-es">Por jugar</span>';
  }
  // El mismo botón "Filtros" con fichas de Inscripciones y Movimientos.
  function filtros(c, d) {
    var ref = byId('insFiltroCat'), est = ref ? ' style="' + esc(ref.getAttribute('style')) + '"' : '';
    var lista = function (lab, id, ops) { return '<label><div class="ins-lab">' + lab + '</div><select id="' + id + '" aria-label="' + lab + '"' + est + '>' + ops + '</select></label>'; };
    var op = function (v, t, s) { return '<option value="' + esc(v) + '"' + (s ? ' selected' : '') + '>' + esc(t) + '</option>'; };
    return '<div class="ins-chips">' + (filtro ? '<button type="button" data-pg="filtro" data-id="">' + esc(catNombre(filtro)) + ' ✕</button>' : '') + '</div>' +
      '<div class="ins-fwrap"><button type="button" class="btn ins-fbtn" data-pg="filtros" aria-haspopup="true" aria-expanded="' + popF + '"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>Filtros' + (filtro ? '<span id="pgFiltrosN">1</span>' : '') + '</button>' +
      '<div class="ins-fpop"' + (popF ? '' : ' hidden') + '>' + (d ? lista('Día', 'pgFDia', c.dias.map(function (x) { return op(x, fechaLarga(x), x === d); }).join('')) : '') +
      lista('Categoría', 'pgFCat', op('', 'Todas las categorías', !filtro) + cats().map(function (x) { return op(x.id, x.nombre, filtro === x.id); }).join('')) + '</div></div>';
  }
  function vistaLista(c, d) {
    var l = delDia(c, d), sig = siguientes(l), p = l.filter(function (m) { return sig[m.id]; })[0], q = P.norm(busca);
    var ver = q ? l.filter(function (m) { return P.norm(CO.lado(m, 'A') + ' ' + CO.lado(m, 'B')).indexOf(q) >= 0; }) : l;
    var h = p ? '<div class="pg-sigue"><div><small>Sigue · ' + esc(nomCancha(c, p.canchaId)) + ' · ' + p.hora + ' · ' + esc(catFase(p)) + '</small><div class="n">' + pareja(p, 'A').join(' y ') + '<span>contra</span>' + pareja(p, 'B').join(' y ') + '</div></div>' + btnRes(p) + '</div>' : '';
    h += '<div class="card pg-card-lista"><div class="ins-bar tc-bar"><b class="pg-fecha">' + esc(fechaLarga(d)) + '</b><div class="tc-bus" style="position:relative"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="pgBuscar" type="text" autocomplete="off" placeholder="Buscar jugador o pareja" aria-label="Buscar por nombre" value="' + esc(busca) + '"></div>' + filtros(c, d) + '</div>';
    if (!ver.length) return h + '<div class="cq-vacio"><b>' + (q ? 'Sin resultados' : 'Sin partidos este día') + '</b></div></div>';
    return h + '<div class="pg-tl-caja"><table class="pg-tl"><thead><tr><th>Hora</th><th>Categoría</th><th>Pareja 1</th><th>Pareja 2</th><th>Estado</th><th></th></tr></thead><tbody>' + ver.map(function (m) {
      return '<tr class="' + (M.decidido(m) ? 'hecho' : '') + '"><td>' + m.hora + '<small>' + esc(nomCancha(c, m.canchaId)) + '</small></td><td>' + esc(catNombre(m.categoriaId)) + '<small>' + esc(faseTxt(m)) + '</small></td><td>' + pareja(m, 'A').join('<br>') + '</td><td>' + pareja(m, 'B').join('<br>') + '</td><td>' + estadoChip(m, sig[m.id]) + '</td><td>' + btnRes(m) + '</td></tr>';
    }).join('') + '</tbody></table></div></div>';
  }
  // ¿Alcanzan las canchas y el tiempo? Cuenta los partidos reales de los cuadros contra los turnos disponibles.
  function viabilidad(c) {
    var reales = partidos().filter(function (m) { return m.estado !== 'BYE'; }), por = {};
    reales.forEach(function (m) { por[m.categoriaId] = (por[m.categoriaId] || 0) + 1; });
    var total = reales.length;
    if (!total) return '<div class="pg-viab vacia"><b>Viabilidad</b><span>Crea los cuadros para saber si alcanzan las canchas.</span></div>';
    if (!c.canchas.length || !c.dias.length) return '<div class="pg-viab vacia"><b>Viabilidad</b><span>Define las canchas y los días del torneo. Hay ' + total + ' partidos por jugar.</span></div>';
    var turnos = Math.max(0, Math.floor((P.aMin(c.fin) - P.aMin(c.inicio)) / c.duracion)), porDia = c.canchas.length * turnos, cap = porDia * c.dias.length;
    var uso = cap ? total / cap : 9, est = uso <= 0.85 ? 'ok' : uso <= 1 ? 'justo' : 'no';
    var falta = Math.max(0, total - cap), msg = est === 'ok' ? 'Viable' : est === 'justo' ? 'Ajustado' : 'No alcanza';
    var sub = est === 'ok' ? 'Sobran ' + (cap - total) + ' turnos' : est === 'justo' ? 'Casi sin margen: sobran ' + (cap - total) + ' turnos' :
      'Faltan ' + falta + ' turnos: agrega ' + (porDia ? Math.ceil(falta / porDia) + (Math.ceil(falta / porDia) === 1 ? ' día' : ' días') : 'horario') + ' o ' + (turnos * c.dias.length ? Math.ceil(falta / (turnos * c.dias.length)) + ' cancha' + (Math.ceil(falta / (turnos * c.dias.length)) === 1 ? '' : 's') : 'más canchas');
    var chips = cats().filter(function (x) { return por[x.id]; }).map(function (x) { return '<span class="pg-vc"><i style="background:' + colorCat(x.id) + '"></i>' + esc(x.nombre) + '<b>' + por[x.id] + '</b></span>'; }).join('');
    return '<div class="pg-viab ' + est + '"><div class="pg-vh"><span class="pg-vb">' + msg + '</span><span class="pg-vs">' + esc(sub) + '</span></div>' +
      '<div class="pg-vk"><div><b>' + total + '</b><small>Partidos</small></div><div><b>' + c.canchas.length + '</b><small>Canchas</small></div><div><b>' + c.dias.length + '</b><small>' + (c.dias.length === 1 ? 'Día' : 'Días') + '</small></div><div><b>' + cap + '</b><small>Turnos</small></div></div>' +
      '<div class="pg-vbar"><i style="width:' + Math.min(100, Math.round(uso * 100)) + '%"></i></div><div class="pg-vcs">' + chips + '</div></div>';
  }

  function render() {
    var root = byId('coProg'); if (!root || !api) return;
    var c = conf(), editar = puedeEditar();
    var pend = partidos().filter(function (m) { return !m.canchaId && m.estado === 'PENDIENTE' && (!filtro || m.categoriaId === filtro); })
      .sort(function (a, b) { return (a.fase === b.fase ? 0 : a.fase === 'grupo' ? -1 : 1) || a.ronda - b.ronda || catNombre(a.categoriaId).localeCompare(catNombre(b.categoriaId)) || a.pos - b.pos; });
    var h = '<div class="page-head"><div><div class="page-title">Programación</div></div>' +
      '<div class="actions">' + (editar && (vista === 'horario' || !c.canchas.length || !c.dias.length) ? '<button class="btn btn-primary" data-pg="auto">Auto-programar</button><button class="btn" data-pg="deshacer">Deshacer auto</button>' : '') + '' + (window.Avisos && window.Avisos.puede() ? '<button class="btn" data-pg="mensaje">Enviar mensaje</button>' : '') + '<button class="btn" data-pg="pantalla">' + (pantalla ? 'Salir de pantalla completa' : 'Pantalla completa') + '</button></div></div>';
    var listo = c.canchas.length && c.dias.length, ver = listo && vista !== 'horario' ? 'lista' : 'horario';
    if (listo) h += '<div class="tabs pg-vistas">' + [['horario', 'Horario'], ['lista', 'Lista']].map(function (v) { return '<button class="tab-btn' + (ver === v[0] ? ' active' : '') + '" data-pg="vista" data-v="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div>';
    if (ver === 'horario') {
    h += '<div style="margin-top:16px">' + viabilidad(c) + '</div>';
    h += '<div class="pg-barra" style="margin-top:16px;">';
    if (editar) {
      h += '<details class="pg-det"' + (c.canchas.length === 0 ? ' open' : '') + '><summary>Configuración de la programación</summary><div><div class="pg-cfg">' +
        '<div class="field"><label>Canchas</label><input id="pgCanchas" type="number" min="0" max="30" value="' + (c.canchas.length || 4) + '"></div>' +
        '<div class="field"><label>Duración de un partido (min)</label><input id="pgDur" type="number" min="15" max="240" step="5" value="' + c.duracion + '"></div>' +
        '<div class="field"><label>Intervalo de la grilla</label><select id="pgInt">' + [15, 30, 60].map(function (n) { return '<option value="' + n + '"' + (c.intervalo === n ? ' selected' : '') + '>' + n + ' min</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>Descanso entre partidos (min)</label><input id="pgDes" type="number" min="0" max="240" step="5" value="' + c.descanso + '"></div>' +
        '<div class="field"><label>Primer horario</label><input id="pgIni" type="time" value="' + c.inicio + '"></div>' +
        '<div class="field"><label>Último horario</label><input id="pgFin" type="time" value="' + c.fin + '"></div></div>' +
        '<div class="cq-fila"><button class="btn btn-primary" data-pg="cfg">Guardar</button></div>' +
        '<div><div class="cq-sec">Días del torneo</div><div class="pg-dias">' + c.dias.map(function (d) { return '<span class="pg-dia-chip">' + esc(fechaLarga(d)) + '<button data-pg="quitardia" data-dia="' + d + '" title="Quitar">✕</button></span>'; }).join('') +
        '<input id="pgNuevoDia" type="date" style="border:1px solid var(--border);border-radius:8px;padding:6px 8px;font:inherit;font-size:13px;"><button class="btn" data-pg="agdia">+ Día</button></div></div></div></details>';
      h += disponibilidad();
    }
    h += '</div>';
    }
    if (ver === 'horario') h += '<div class="ins-bar pg-fbar">' + filtros(c, null) + '</div>';
    if (!c.canchas.length || !c.dias.length) { h += '<div class="cq-vacio"><b>Falta configurar</b>Define las canchas y agrega los días del torneo para usar el tablero.</div>'; }
    else if (ver !== 'horario') {
      h += vistaLista(c, diaActivo(c));
    }
    else {
      h += '<div class="pg-pend"><h3><span>Por programar (' + pend.length + ')</span><span style="text-transform:none;letter-spacing:0;font-weight:500">' + (sel ? 'Toca una celda libre para colocarlo' : 'Arrástralos o tócalos para elegir') + '</span></h3><div class="pg-pend-lista" data-pg="lista">' + (pend.length ? pend.map(item).join('') : '<div class="cq-vacio" style="padding:18px"><b>No hay partidos por programar</b></div>') + '</div></div>';
      h += tablero(c);
    }
    // Al refrescar se conserva dónde estaba el usuario: scroll de la lista, de cada día y los días plegados.
    var guarda = { lista: 0, dias: [], abiertos: [], ventana: window.pageYOffset };
    var l0 = root.querySelector('.pg-pend-lista'); if (l0) guarda.lista = l0.scrollTop;
    [].forEach.call(root.querySelectorAll('.pg-dia'), function (d) { var sc = d.querySelector('.pg-scroll'); guarda.dias.push(sc ? [sc.scrollLeft, sc.scrollTop] : [0, 0]); guarda.abiertos.push(d.open); });
    var det0 = [].map.call(root.querySelectorAll('.pg-det'), function (d) { return d.open; });
    root.innerHTML = h;
    root.classList.toggle('pg-pant', pantalla);
    var l1 = root.querySelector('.pg-pend-lista'); if (l1) l1.scrollTop = guarda.lista;
    [].forEach.call(root.querySelectorAll('.pg-dia'), function (d, i) { var sc = d.querySelector('.pg-scroll'); if (sc && guarda.dias[i]) { sc.scrollLeft = guarda.dias[i][0]; sc.scrollTop = guarda.dias[i][1]; } });
    [].forEach.call(root.querySelectorAll('.pg-det'), function (d, i) { if (det0[i]) d.open = true; });
    if (guarda.ventana && window.pageYOffset !== guarda.ventana) window.scrollTo(0, guarda.ventana);
  }
  function disponibilidad() {
    var c = conf(), grupos = {};
    bloqueos.forEach(function (b) { (grupos[b.persona] = grupos[b.persona] || { nombre: b.nombre, lista: [] }).lista.push(b); });
    var q = P.norm(bl.consulta), sug = !bl.persona && q ? jugadoresLista().filter(function (j) { return j.key.indexOf(q) >= 0; }).slice(0, 8) : [];
    return '<details class="pg-det"' + (abrirDisp ? ' open' : '') + '><summary>Disponibilidad de jugadores (' + bloqueos.length + ')</summary><div>' +
      Object.keys(grupos).sort().map(function (k) { var g = grupos[k]; return '<div class="pg-blq"><b>' + esc(g.nombre) + '</b><ul>' + g.lista.map(function (b) { return '<li><span>' + esc(textoBloqueo(b)) + '</span><button data-pg="quitarbl" data-id="' + b.id + '">Quitar</button></li>'; }).join('') + '</ul></div>'; }).join('') +
      '<div class="pg-buscar field"><label>Jugador</label>' + (bl.persona ? '<div class="cq-fila" style="justify-content:space-between;border:1px solid var(--border);border-radius:8px;padding:8px 10px;background:#fff"><b>' + esc(bl.persona.nombre) + '</b><button class="logout-btn" data-pg="cambiarjug">Cambiar</button></div>'
        : '<input id="pgJug" autocomplete="off" placeholder="Escribe el nombre o apellido" value="' + esc(bl.consulta) + '">' + (q ? '<div class="pg-sug">' + (sug.length ? sug.map(function (j) { return '<button data-pg="elegirjug" data-key="' + esc(j.key) + '">' + esc(j.nombre) + '</button>'; }).join('') : '<button disabled>Sin resultados</button>') + '</div>' : '')) + '</div>' +
      bl.filas.map(function (f, i) {
        return '<div class="pg-bl" data-bl-fila="' + i + '"><div class="field"><label>No puede el día</label><select name="dia"><option value="">Todos los días</option>' + c.dias.map(function (d) { return '<option value="' + d + '"' + (f.dia === d ? ' selected' : '') + '>' + esc(fechaLarga(d)) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label>Desde</label><input name="desde" type="time" value="' + (f.desde || '') + '"></div><div class="field"><label>Hasta</label><input name="hasta" type="time" value="' + (f.hasta || '') + '"></div>' +
          (bl.filas.length > 1 ? '<button class="btn" data-pg="quitarfila" data-i="' + i + '">Quitar</button>' : '<span></span>') + '</div>';
      }).join('') +
      '<div class="cq-fila"><button class="btn" data-pg="otrafila">+ Otra restricción</button><button class="btn btn-primary" data-pg="guardarbl">Guardar</button></div></div></details>';
  }
  function leerFilas() { bl.filas = [].slice.call(document.querySelectorAll('#coProg [data-bl-fila]')).map(function (f) { return { dia: f.querySelector('[name=dia]').value, desde: f.querySelector('[name=desde]').value, hasta: f.querySelector('[name=hasta]').value }; }); }

  function click(e) {
    var b = e.target.closest('[data-pg]'); if (!b) return; var a = b.dataset.pg;
    if (a === 'item') { if (!puedeEditar()) return; sel = sel === b.dataset.id ? null : b.dataset.id; render(); }
    else if (a === 'celda') { if (sel && !e.target.closest('.pg-card')) programar(sel, b.dataset.cancha, b.dataset.dia, b.dataset.hora); }
    else if (a === 'quitar') { e.stopPropagation(); desprogramar(b.dataset.id); }
    else if (a === 'filtro') { filtro = b.dataset.id; sel = null; render(); }
    else if (a === 'verdia') { diaSel = b.dataset.dia; render(); }
    else if (a === 'filtros') { popF = !popF; render(); }
    else if (a === 'vista') { popF = false; vista = b.dataset.v; sel = null; try { localStorage.setItem('pg_vista', vista); } catch (e2) {} render(); }
    else if (a === 'res') CO.resultado(b.dataset.id);
    else if (a === 'mensaje') window.Avisos.mensaje();
    else if (a === 'auto') auto();
    else if (a === 'deshacer') deshacerAuto();
    else if (a === 'cfg') guardarConfig();
    else if (a === 'agdia') agregarDia();
    else if (a === 'quitardia') quitarDia(b.dataset.dia);
    else if (a === 'pantalla') { pantalla = !pantalla; render(); }
    else if (a === 'elegirjug') { var j = jugadoresLista().filter(function (x) { return x.key === b.dataset.key; })[0]; leerFilas(); bl.persona = j; abrirDisp = true; render(); }
    else if (a === 'cambiarjug') { leerFilas(); bl.persona = null; abrirDisp = true; render(); }
    else if (a === 'otrafila') { leerFilas(); bl.filas.push({}); abrirDisp = true; render(); }
    else if (a === 'quitarfila') { leerFilas(); bl.filas.splice(+b.dataset.i, 1); abrirDisp = true; render(); }
    else if (a === 'guardarbl') guardarBloqueos();
    else if (a === 'quitarbl') col().doc(b.dataset.id).delete();
  }
  function entrada(e) {
    if (e.target.id === 'pgFDia') { if (diaSel !== e.target.value) { diaSel = e.target.value; render(); } return; }
    if (e.target.id === 'pgFCat') { if (filtro !== e.target.value) { filtro = e.target.value; sel = null; render(); } return; }
    if (e.target.id === 'pgBuscar') { busca = e.target.value; var c0 = e.target.selectionStart; render(); var i = byId('pgBuscar'); if (i) { i.focus(); i.setSelectionRange(c0, c0); } return; }
    if (e.target.id === 'pgJug') { leerFilas(); bl.consulta = e.target.value; abrirDisp = true; var pos = e.target.selectionStart; render(); var n = byId('pgJug'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } } }
  function dragstart(e) {
    var it = e.target.closest('[data-pg=item],[data-pg=puesto]'); if (!it || !puedeEditar()) return;
    dragId = it.dataset.id; e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move';
    var m = partidos().filter(function (x) { return x.id === dragId; })[0], g = document.createElement('div');
    g.textContent = catNombre(m.categoriaId) + ' · ' + corto(m); g.style.cssText = 'position:absolute;top:-999px;padding:6px 10px;background:' + colorCat(m.categoriaId) + ';color:#fff;border-radius:7px;font:600 12px sans-serif;white-space:nowrap';
    document.body.appendChild(g); e.dataTransfer.setDragImage(g, 10, 10); setTimeout(function () { g.remove(); }, 0);
  }
  function dragover(e) { var c = e.target.closest('[data-pg=celda],[data-pg=lista]'); if (!c || !dragId) return; e.preventDefault(); c.classList.add('sobre'); }
  function dragleave(e) { var c = e.target.closest('[data-pg=celda],[data-pg=lista]'); if (c) c.classList.remove('sobre'); }
  function drop(e) {
    var c = e.target.closest('[data-pg=celda],[data-pg=lista]'); if (!c || !dragId) return; e.preventDefault(); c.classList.remove('sobre');
    var id = dragId; dragId = null;
    if (c.dataset.pg === 'lista') desprogramar(id); else programar(id, c.dataset.cancha, c.dataset.dia, c.dataset.hora);
  }

  window.CompetenciaProgUI = {
    conectar: function (a, co) { api = a; CO = co; var r = byId('coProg'); if (r && !r._pg) { r._pg = true; r.addEventListener('click', click); r.addEventListener('input', entrada); r.addEventListener('change', entrada); document.addEventListener('click', function (e) { if (popF && e.target.isConnected && !e.target.closest('#coProg .ins-fwrap')) { popF = false; render(); } }); r.addEventListener('dragstart', dragstart); r.addEventListener('dragover', dragover); r.addEventListener('dragleave', dragleave); r.addEventListener('drop', drop); } },
    iniciar: iniciar, limpiar: limpiar, render: render, config: function () { return cfg ? conf() : null; }
  };
})();
