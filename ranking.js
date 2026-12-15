// Rankings por puntos: cada organizador crea los suyos (circuito, organización o torneo independiente) con sus propias reglas.
// Datos: users/{uid}/rankings/{rid} (+ jugadores, paradas, ascensos). Los puntos se calculan desde los cuadros de un torneo y el organizador los confirma.
(function () {
  'use strict';
  var db = null, uid = null, host = null, api = null;
  var R = { lista: null, sel: null, d: null, tab: 'ranking', cat: '', q: '', msg: '', form: null, prev: null, torneos: null, rep: {} };
  var REGLAS0 = { campeon: 1000, finalista: 750, semifinal: 500, cuartos: 250, octavos: 150, rrGana: 100, rrNo: 50, ascensoPct: 35, descarte: 0 };
  var CAT0 = ['Sexta', 'Quinta', 'Cuarta', 'Tercera'];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function clave(n) { return norm(n).replace(/[^a-z0-9 ]/g, '').replace(/ /g, '_').slice(0, 90); }
  function hoyISO() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function num(v, d) { var n = parseInt(v, 10); return isNaN(n) ? d : n; }
  function fechaTxt(f) { if (!f) return '—'; var d = new Date(f + 'T12:00:00'); return isNaN(d) ? f : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }); }

  // ================= motor (sin pantalla) =================
  // T = { cats:[{id,nombre}], ins:[{id,categoriaId,j1Nombre,j2Nombre,individual}], cuadros:[{id,sustitutos}], partidos:[...] }
  // Devuelve [{ key, nombre, categoria, ronda, puntos }] con un resultado por jugador y categoría.
  function resultadosTorneo(T, reglas) {
    var rg = Object.assign({}, REGLAS0, reglas || {}), out = [];
    var catN = {}; T.cats.forEach(function (c) { catN[c.id] = c.nombre; });
    var ins = {}; T.ins.forEach(function (i) { ins[i.id] = i; });
    var cuad = {}; (T.cuadros || []).forEach(function (c) { cuad[c.id] = c; });
    function personas(id) {
      var i = ins[id]; if (!i) return [];
      var o = cuad[i.categoriaId] && cuad[i.categoriaId].sustitutos && cuad[i.categoriaId].sustitutos[id];
      var n = [i.j1Nombre].concat(i.individual || !i.j2Nombre ? [] : [i.j2Nombre]);
      if (o) n = n.map(function (x, k) { return o[k] || x; });
      return n.filter(Boolean);
    }
    function real(id) { return id && !/^bye_|^pend_/.test(id) && ins[id]; }
    function dar(id, cat, ronda, pts) { personas(id).forEach(function (n) { out.push({ key: clave(n), nombre: n, categoria: cat, ronda: ronda, puntos: pts }); }); }
    var porCat = {}; T.partidos.forEach(function (m) { (porCat[m.categoriaId] = porCat[m.categoriaId] || []).push(m); });
    Object.keys(porCat).forEach(function (cid) {
      var cat = catN[cid]; if (!cat) return;
      var ms = porCat[cid].filter(function (m) { return m.estado !== 'BYE'; });
      var elim = ms.filter(function (m) { return m.fase === 'elim'; }), grupo = ms.filter(function (m) { return m.fase === 'grupo'; });
      var total = 0; elim.forEach(function (m) { total = Math.max(total, m.totalRondas || m.ronda || 0); });
      var dado = {};
      // eliminatoria: cada pareja recibe los puntos de la última ronda que alcanzó
      var llego = {}; // id -> ronda más lejana
      elim.forEach(function (m) { [m.regA, m.regB].forEach(function (id) { if (real(id)) llego[id] = Math.max(llego[id] || 0, m.ronda); }); });
      elim.forEach(function (m) {
        if (!m.ganador || !real(m.ganador)) return;
        var perd = m.ganador === m.regA ? m.regB : m.regA, f = total - m.ronda;
        if (f === 0) { dar(m.ganador, cat, 'Campeón', rg.campeon); dado[m.ganador] = 1; if (real(perd)) { dar(perd, cat, 'Finalista', rg.finalista); dado[perd] = 1; } }
        else if (real(perd)) {
          var pts = f === 1 ? rg.semifinal : f === 2 ? rg.cuartos : f === 3 ? rg.octavos : 0;
          var nom = f === 1 ? 'Semifinal' : f === 2 ? 'Cuartos' : f === 3 ? 'Octavos' : 'Ronda ' + m.ronda;
          if (!dado[perd]) { dado[perd] = 1; if (pts) dar(perd, cat, nom, pts); }
        }
      });
      // grupos: quien no llegó a la eliminatoria recibe los puntos de round robin
      var gan = {}, estan = {};
      grupo.forEach(function (m) { [m.regA, m.regB].forEach(function (id) { if (real(id)) estan[id] = 1; }); if (m.ganador && real(m.ganador)) gan[m.ganador] = 1; });
      Object.keys(estan).forEach(function (id) { if (llego[id] || dado[id]) return; dar(id, cat, gan[id] ? 'Round robin · ganó' : 'Round robin', gan[id] ? rg.rrGana : rg.rrNo); });
    });
    return out;
  }
  // Puntos de un jugador: base + resultados de su categoría actual posteriores al último ascenso (con descarte opcional).
  function puntosDe(j, paradas, reglas) {
    var rs = [];
    paradas.forEach(function (p) {
      if (j.desde && !(p.fecha > j.desde)) return;
      (p.resultados || []).forEach(function (r) { if (r.key === j.key && norm(r.categoria) === norm(j.categoria)) rs.push({ pts: r.puntos, parada: p.nombre, fecha: p.fecha, ronda: r.ronda }); });
    });
    var usados = rs.slice().sort(function (a, b) { return b.pts - a.pts; });
    if (reglas.descarte > 0) usados = usados.slice(0, reglas.descarte);
    var suma = usados.reduce(function (s, r) { return s + r.pts; }, 0);
    return { total: (j.base || 0) + suma, paradas: rs.length, res: rs.sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; }), prom: rs.length ? Math.round(suma / rs.length) : 0 };
  }
  function tabla(d, cat) {
    var rg = Object.assign({}, REGLAS0, d.r.reglas || {});
    var filas = d.jugadores.filter(function (j) { return !cat || norm(j.categoria) === norm(cat); }).map(function (j) { var p = puntosDe(j, d.paradas, rg); return { j: j, total: p.total, paradas: p.paradas, prom: p.prom, res: p.res }; });
    filas.sort(function (a, b) { return b.total - a.total || b.paradas - a.paradas || (a.j.nombre < b.j.nombre ? -1 : 1); });
    filas.forEach(function (f, i) { f.pos = i && filas[i - 1].total === f.total ? filas[i - 1].pos : i + 1; });
    return filas;
  }

  // ================= datos =================
  function colRankings() { return db.collection('users').doc(uid).collection('rankings'); }
  function cargarLista() {
    return colRankings().get().then(function (s) { R.lista = s.docs.map(function (x) { var o = x.data(); o.id = x.id; return o; }).sort(function (a, b) { return (b.creado || 0) - (a.creado || 0); }); render(); });
  }
  function cargarRanking(id) {
    var ref = colRankings().doc(id);
    return Promise.all([ref.get(), ref.collection('jugadores').get(), ref.collection('paradas').get(), ref.collection('ascensos').get()]).then(function (a) {
      if (!a[0].exists) return;
      var r = a[0].data(); r.id = id;
      R.d = { r: r, jugadores: a[1].docs.map(function (x) { var o = x.data(); o.did = x.id; o.key = o.key || x.id; return o; }), paradas: a[2].docs.map(function (x) { var o = x.data(); o.id = x.id; return o; }).sort(function (p, q) { return p.fecha < q.fecha ? -1 : 1; }), ascensos: a[3].docs.map(function (x) { var o = x.data(); o.id = x.id; return o; }).sort(function (p, q) { return p.fecha < q.fecha ? 1 : -1; }) };
      R.sel = id; if (!R.cat || (R.d.r.categorias || []).indexOf(R.cat) < 0) R.cat = (R.d.r.categorias || [])[0] || '';
      render();
    });
  }
  function lotes(ops) {
    var out = [], i = 0; while (i < ops.length) { out.push(ops.slice(i, i + 400)); i += 400; }
    return out.reduce(function (p, g) { return p.then(function () { var b = db.batch(); g.forEach(function (o) { o(b); }); return b.commit(); }); }, Promise.resolve());
  }
  function fallo(e) { console.error(e); R.msg = 'No se pudo guardar (' + (e && e.code || e) + ').'; render(); }
  function ref() { return colRankings().doc(R.sel); }
  function jid(key, cat) { return key + '~' + clave(cat); }
  function recargar() { return cargarRanking(R.sel); }

  // ================= acciones =================
  function crear() {
    var n = (val('rkNombre') || '').trim(); if (!n) return;
    var datos = { nombre: n, temporada: (val('rkTemp') || '').trim(), organizacion: (val('rkOrg') || '').trim(), reglas: Object.assign({}, REGLAS0), categorias: CAT0.slice(), creado: Date.now() };
    colRankings().add(datos).then(function (r) { R.form = null; R.tab = 'ranking'; return cargarRanking(r.id); }).catch(fallo);
  }
  function guardarReglas() {
    var rg = {}; Object.keys(REGLAS0).forEach(function (k) { rg[k] = Math.max(0, num(val('rg_' + k), REGLAS0[k])); });
    var cats = (R.ce || R.d.r.categorias || []).slice(), pend = (val('rgCatNew') || '').trim(); if (pend && cats.map(norm).indexOf(norm(pend)) < 0) cats.push(pend);
    var upd = { reglas: rg, categorias: cats, nombre: (val('rgNombre') || '').trim() || R.d.r.nombre, temporada: (val('rgTemp') || '').trim() };
    ref().update(upd).then(function () { R.msg = 'Reglas guardadas.'; R.ce = null; R.rgv = null; return recargar(); }).catch(fallo);
  }
  function eliminarRanking() {
    api.confirmar({ titulo: 'Eliminar organización', texto: 'Se borran el ranking, jugadores, paradas y ascensos de "' + R.d.r.nombre + '". Los torneos no cambian.', ok: 'Eliminar', peligro: true }, function () {
      var r = ref();
      Promise.all(['jugadores', 'paradas', 'ascensos'].map(function (c) { return r.collection(c).get(); })).then(function (ss) {
        var ops = []; ss.forEach(function (s) { s.docs.forEach(function (d) { ops.push(function (b) { b.delete(d.ref); }); }); }); ops.push(function (b) { b.delete(r); }); return lotes(ops);
      }).then(function () { R.sel = null; R.d = null; return cargarLista(); }).catch(fallo);
    });
  }
  function cargarTorneos() {
    if (R.torneos) return Promise.resolve();
    return db.collection('users').doc(uid).collection('torneos').get().then(function (s) { R.torneos = s.docs.map(function (x) { var o = x.data(); o.id = x.id; return o; }).sort(function (a, b) { return (b.fechaInicio || '') < (a.fechaInicio || '') ? -1 : 1; }); });
  }
  function vincular(tid, si) {
    if (!si) { R.d.paradas.filter(function (p) { return p.torneoId === tid; }).forEach(function (p) { ref().collection('paradas').doc(p.id).delete(); }); }
    var tr = db.collection('users').doc(uid).collection('torneos').doc(tid);
    tr.update({ organizacionId: si ? R.sel : firebase.firestore.FieldValue.delete() }).then(function () { R.torneos = null; R.msg = si ? 'Torneo agregado a la organización.' : 'Torneo quitado: vuelve a ser independiente.'; return cargarTorneos(); }).then(render).catch(fallo);
  }
  function sumar(tid) {
    var tr = db.collection('users').doc(uid).collection('torneos').doc(tid), t = R.torneos.filter(function (x) { return x.id === tid; })[0];
    R.msg = 'Calculando…'; render();
    Promise.all(['categorias', 'inscripciones', 'cuadros', 'partidos'].map(function (c) { return tr.collection(c).get(); })).then(function (ss) {
      var arr = function (s) { return s.docs.map(function (x) { var o = x.data(); o.id = x.id; return o; }); };
      var T = { cats: arr(ss[0]), ins: arr(ss[1]).filter(function (i) { return i.estadoIns !== 'CANCELADA'; }), cuadros: arr(ss[2]), partidos: arr(ss[3]) };
      var res = resultadosTorneo(T, R.d.r.reglas);
      if (!res.length) { R.msg = 'Ese torneo todavía no tiene partidos terminados.'; render(); return; }
      return guardarParada({ torneoId: tid, nombre: (t && t.nombre) || 'Torneo', fecha: (t && (t.fechaFin || t.fechaInicio)) || hoyISO(), resultados: res });
    }).catch(fallo);
  }
  function restar(tid) {
    var ops = []; R.d.paradas.filter(function (p) { return p.torneoId === tid; }).forEach(function (p) { ops.push(function (b) { b.delete(ref().collection('paradas').doc(p.id)); }); });
    if (!ops.length) return;
    lotes(ops).then(function () { R.msg = 'El torneo ya no suma al ranking.'; return recargar(); }).catch(fallo);
  }
  function guardarParada(p) {
    var r = ref(), idp = p.torneoId + '_' + Date.now().toString(36), cats = (R.d.r.categorias || []).slice(), ops = [];
    p.resultados.forEach(function (x) { if (cats.map(norm).indexOf(norm(x.categoria)) < 0) cats.push(x.categoria); });
    var existe = {}, ids = {}; R.d.jugadores.forEach(function (j) { existe[j.key + '|' + norm(j.categoria)] = 1; ids[j.did] = 1; });
    p.resultados.forEach(function (x) {
      var k = x.key + '|' + norm(x.categoria); if (existe[k]) return; existe[k] = 1;
      var id = jid(x.key, x.categoria); if (ids[id]) id += '~' + Date.now().toString(36); ids[id] = 1;
      ops.push(function (b) { b.set(r.collection('jugadores').doc(id), { key: x.key, nombre: x.nombre, categoria: x.categoria, base: 0 }); });
    });
    R.d.paradas.filter(function (x) { return x.torneoId === p.torneoId; }).forEach(function (x) { ops.push(function (b) { b.delete(r.collection('paradas').doc(x.id)); }); });
    ops.push(function (b) { b.set(r.collection('paradas').doc(idp), { torneoId: p.torneoId, nombre: p.nombre, fecha: p.fecha, resultados: p.resultados, creado: Date.now() }); });
    ops.push(function (b) { b.update(r, { categorias: cats }); });
    return lotes(ops).then(function () { R.msg = p.resultados.length + ' resultados suman al ranking.'; return recargar(); });
  }
  function ascender() {
    var key = val('asJug'), a = val('asCat'), pct = Math.max(0, Math.min(100, num(val('asPct'), 35))), fecha = val('asFecha') || hoyISO();
    var j = R.d.jugadores.filter(function (x) { return x.did === key; })[0]; if (!j || !a || norm(a) === norm(j.categoria)) return;
    var antes = puntosDe(j, R.d.paradas, Object.assign({}, REGLAS0, R.d.r.reglas)).total, despues = Math.round(antes * pct / 100), r = ref();
    var ops = [function (b) { b.update(r.collection('jugadores').doc(j.did), { categoria: a, base: despues, desde: fecha }); }, function (b) { b.set(r.collection('ascensos').doc(), { key: j.key, nombre: j.nombre, de: j.categoria, a: a, fecha: fecha, pct: pct, antes: antes, despues: despues }); }];
    lotes(ops).then(function () { R.form = null; R.msg = j.nombre + ' asciende a ' + a + ' con ' + despues + ' pts.'; return recargar(); }).catch(fallo);
  }
  function guardarJugador() {
    var j = R.d.jugadores.filter(function (x) { return x.did === R.ej; })[0]; if (!j) return;
    var nom = (val('ejNom') || '').trim(); if (!nom) return;
    var p = puntosDe(j, R.d.paradas, Object.assign({}, REGLAS0, R.d.r.reglas)), suma = p.total - (j.base || 0), cat = val('ejCat') || j.categoria, pts = Math.max(0, num(val('ejPts'), p.total));
    var upd = { nombre: nom, categoria: cat, base: norm(cat) === norm(j.categoria) ? pts - suma : pts };
    if (norm(cat) !== norm(j.categoria)) upd.desde = hoyISO();
    ref().collection('jugadores').doc(j.did).update(upd).then(function () { R.form = null; R.msg = 'Jugador actualizado.'; return recargar(); }).catch(fallo);
  }
  function eliminarJugador() {
    var j = R.d.jugadores.filter(function (x) { return x.did === R.ej; })[0]; if (!j) return;
    api.confirmar({ titulo: 'Eliminar jugador', texto: j.nombre + ' sale del ranking de ' + j.categoria + '.', ok: 'Eliminar', peligro: true }, function () {
      ref().collection('jugadores').doc(j.did).delete().then(function () { R.form = null; return recargar(); }).catch(fallo);
    });
  }
  function editarTorneo(tid) {
    var t = R.torneos.filter(function (x) { return x.id === tid; })[0]; if (!t || !window.CompetenciaPublico || !CompetenciaPublico.editarTorneo) return;
    var tr = db.collection('users').doc(uid).collection('torneos').doc(tid);
    CompetenciaPublico.editarTorneo({ id: tid, ownerUid: uid, data: t }, tr, function () { R.torneos = null; R.msg = 'Torneo actualizado.'; render(); });
  }
  function importar() {
    var lineas = (val('imTxt') || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean), ops = [], r = ref(), cats = (R.d.r.categorias || []).slice(), n = 0;
    lineas.forEach(function (l) {
      var p = l.split(/[;\t,]/).map(function (x) { return x.trim(); }); if (p.length < 3) return;
      var pts = num(p[2].replace(/[.\s]/g, ''), NaN); if (!p[0] || !p[1] || isNaN(pts)) return;
      if (cats.map(norm).indexOf(norm(p[1])) < 0) cats.push(p[1]);
      ops.push(function (b) { b.set(r.collection('jugadores').doc(jid(clave(p[0]), p[1])), { key: clave(p[0]), nombre: p[0], categoria: p[1], base: pts }); }); n++;
    });
    if (!n) { R.msg = 'No se leyó ninguna línea. Usa: Nombre; Categoría; Puntos.'; render(); return; }
    var rep = document.getElementById('imRep') && document.getElementById('imRep').checked;
    if (rep) { var nuevos = {}; ops.forEach(function () {}); ops = R.d.jugadores.map(function (j) { return function (b) { b.delete(r.collection('jugadores').doc(j.did)); }; }).concat(ops); }
    ops.push(function (b) { b.update(r, { categorias: cats }); });
    var ir = function () { lotes(ops).then(function () { R.form = null; R.msg = n + ' jugadores importados.'; return recargar(); }).catch(fallo); };
    if (rep) api.confirmar({ titulo: 'Reemplazar jugadores', texto: 'Se borran los ' + R.d.jugadores.length + ' jugadores actuales y se cargan ' + n + '.', ok: 'Reemplazar', peligro: true }, ir); else ir();
  }

  // ================= pantalla =================
  function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  var TABS = [['ranking', 'Ranking'], ['ascensos', 'Ascensos'], ['torneos', 'Torneos'], ['reglas', 'Reglas']];
  function render() {
    if (!host || !api) return;
    var h = '<div class="rk">';
    if (R.msg) h += '<div class="rk-msg">' + esc(R.msg) + '</div>';
    if (!R.lista) h += '<div class="muted">Cargando…</div>';
    else if (!R.sel) h += vistaLista(); else if (R.d) h += vistaDetalle();
    host.innerHTML = h + '</div>';
  }
  function campo(id, et, v, ph, tipo) { return '<label class="rk-f">' + et + '<input id="' + id + '" ' + (tipo ? 'type="' + tipo + '" ' : '') + 'value="' + esc(v == null ? '' : v) + '" placeholder="' + esc(ph || '') + '"></label>'; }
  function vistaLista() {
    var h = '<div class="page-head"><div><div class="page-title">Organizaciones</div><div class="page-sub">Cada organización tiene sus torneos y su propio ranking.</div></div><button class="btn btn-primary" data-rk="nuevo">+ Nueva organización</button></div>';
    if (R.form === 'nuevo') h += '<div class="card rk-card"><div class="rk-g3">' + campo('rkNombre', 'Nombre de la organización', '', 'Circuito Santander') + campo('rkTemp', 'Temporada', '', '2026') + campo('rkOrg', 'Ciudad', '', 'Opcional') + '</div><div class="rk-act"><button class="btn" data-rk="cancelar">Cancelar</button><button class="btn btn-primary" data-rk="crear">Crear</button></div></div>';
    if (!R.lista.length && R.form !== 'nuevo') h += '<div class="card rk-card muted">Todavía no tienes organizaciones.</div>';
    h += '<div class="rk-grid">' + R.lista.map(function (r) { return '<button class="card rk-tarj" data-rk="abrir" data-id="' + esc(r.id) + '"><em class="rk-av">' + esc((r.nombre || '?').charAt(0).toUpperCase()) + '</em><b>' + esc(r.nombre) + '</b><span>' + esc([r.organizacion, r.temporada].filter(Boolean).join(' · ') || 'Organización') + '</span><i>' + (r.categorias || []).length + ' categorías →</i></button>'; }).join('') + '</div>';
    return h;
  }
  function vistaDetalle() {
    var d = R.d, r = d.r, h = '<div class="page-head"><div><button class="rk-back" data-rk="volver">‹ Organizaciones</button><div class="page-title">' + esc(r.nombre) + '</div><div class="page-sub">' + esc([r.organizacion, r.temporada].filter(Boolean).join(' · ')) + '</div></div></div>';
    var nj = d.jugadores.length;
    h += '<div class="rk-kpis"><div><b>' + nj.toLocaleString('es-CO') + '</b><small>Jugadores</small></div><div><b>' + (r.categorias || []).length + '</b><small>Categorías</small></div><div><b>' + d.paradas.length + '</b><small>Torneos</small></div><div><b>' + d.ascensos.length + '</b><small>Ascensos</small></div></div>';
    h += '<div class="rk-tabs">' + TABS.map(function (t) { return '<button class="' + (R.tab === t[0] ? 'on' : '') + '" data-rk="tab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    return h + (R.tab === 'ascensos' ? tabAscensos() : R.tab === 'torneos' ? tabTorneos() : R.tab === 'reglas' ? tabReglas() : tabRanking());
  }
  function tabRanking() {
    var d = R.d, cats = d.r.categorias || [], rg = Object.assign({}, REGLAS0, d.r.reglas), filas = tabla(d, R.cat), q = norm(R.q);
    var h = '<div class="rk-bar"><div class="rk-chips">' + cats.map(function (c) { var n = d.jugadores.filter(function (j) { return norm(j.categoria) === norm(c); }).length; return '<button class="' + (R.cat === c ? 'on' : '') + '" data-rk="cat" data-c="' + esc(c) + '">' + esc(c) + '<i>' + n + '</i></button>'; }).join('') + '</div><div style="display:flex;gap:8px"><input id="rkQ" class="rk-q" placeholder="Buscar jugador" value="' + esc(R.q) + '"><button class="btn" data-rk="importar">Importar</button></div></div>';
    if (R.form === 'importar') h += '<div class="card rk-card"><div class="muted" style="margin-bottom:6px">Una línea por jugador: Nombre; Categoría; Puntos</div><textarea id="imTxt" rows="7" placeholder="Wilson Nuñez; Sexta; 1350"></textarea><label class="rk-chk"><input type="checkbox" id="imRep"> Reemplazar los jugadores actuales</label><div class="rk-act"><button class="btn" data-rk="cancelar">Cancelar</button><button class="btn btn-primary" data-rk="importar-ok">Importar</button></div></div>';
    if (R.form === 'jug') { var ej = filas.filter(function (f) { return f.j.did === R.ej; })[0] || (function () { var jj = d.jugadores.filter(function (x) { return x.did === R.ej; })[0]; return jj ? { j: jj, total: puntosDe(jj, d.paradas, rg).total } : null; })();
      if (ej) h += '<div class="card rk-card"><div class="rk-g3">' + campo('ejNom', 'Jugador', ej.j.nombre) + '<label class="rk-f">Categoría<select id="ejCat">' + cats.map(function (c) { return '<option' + (norm(c) === norm(ej.j.categoria) ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' + campo('ejPts', 'Puntos', ej.total, '', 'number') + '</div><div class="rk-act"><button class="btn btn-peligro" data-rk="eliminar-j">Eliminar jugador</button><button class="btn" data-rk="cancelar">Cancelar</button><button class="btn btn-primary" data-rk="guardar-j">Guardar</button></div></div>'; }
    if (!filas.length) return h + '<div class="card rk-card muted">Sin jugadores en esta categoría. Suma un torneo o importa tu clasificación.</div>';
    h += '<div class="card rk-tabla"><div class="rk-th"><span>#</span><span>Jugador</span><span>Puntos</span><span>Torneos</span><span>Prom.</span></div>' + filas.filter(function (f) { return !q || norm(f.j.nombre).indexOf(q) >= 0; }).map(function (f) {
      return '<div class="rk-tr clic" data-rk="editj" data-id="' + esc(f.j.did) + '"><span class="n' + (f.pos <= 3 ? ' m' + f.pos : '') + '"><em>' + f.pos + '</em></span><span class="nm">' + esc(f.j.nombre) + '</span><span class="p">' + f.total.toLocaleString('es-CO') + '</span><span class="d">' + (f.paradas ? f.paradas : '—') + '</span><span class="d">' + (f.paradas ? f.prom.toLocaleString('es-CO') : '—') + '</span></div>';
    }).join('') + '</div>';
    return h;
  }
  function tabTorneos() {
    if (!R.torneos) { cargarTorneos().then(render); return '<div class="muted">Cargando torneos…</div>'; }
    var mios = R.torneos.filter(function (t) { return t.organizacionId === R.sel; }), libres = R.torneos.filter(function (t) { return !t.organizacionId; });
    var suman = {}; R.d.paradas.forEach(function (p) { suman[p.torneoId] = p; });
    var h = '<div class="rk-bar"><div class="muted">' + mios.length + (mios.length === 1 ? ' torneo' : ' torneos') + ' en la organización</div>' + (libres.length ? '<div style="display:flex;gap:8px"><select id="vcTorneo" class="rk-q" style="width:240px">' + libres.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.nombre || 'Torneo') + '</option>'; }).join('') + '</select><button class="btn btn-primary" data-rk="vincular">Agregar torneo</button></div>' : '') + '</div>';
    var marc = mios.filter(function (t) { return R.rep[t.id]; });
    if (mios.length) h += '<div class="rk-bar"><label class="rk-chk" style="margin:0"><input type="checkbox" data-rk="rep-todos"' + (marc.length === mios.length ? ' checked' : '') + '> Todos</label><button class="btn btn-primary" data-rk="rep-gen"' + (marc.length ? '' : ' disabled') + '>Reporte general' + (marc.length ? ' (' + marc.length + ')' : '') + '</button></div>';
    h += mios.length ? '<div class="card rk-tabla"><div class="rk-th rk-tt"><span>Torneo</span><span>Suma al ranking</span><span></span></div>' + mios.map(function (t) {
      var p = suman[t.id];
      return '<div class="rk-tr rk-tt"><span class="nm" style="display:flex;align-items:center;gap:10px"><input type="checkbox" data-rk="rep-uno" data-id="' + esc(t.id) + '"' + (R.rep[t.id] ? ' checked' : '') + '><span><b>' + esc(t.nombre || 'Torneo') + '</b><small>' + fechaTxt(t.fechaInicio) + (t.ciudad ? ' · ' + esc(t.ciudad) : '') + '</small></span></span>' +
        '<span class="rk-sw-w"><button class="rk-sw' + (p ? ' on' : '') + '" data-rk="' + (p ? 'restar' : 'sumar') + '" data-id="' + esc(t.id) + '" title="' + (p ? 'Dejar de sumar' : 'Sumar al ranking') + '"><i></i></button><small>' + (p ? (p.resultados || []).length + ' resultados' : 'No') + '</small>' + (p ? '<button class="rk-lk" data-rk="sumar" data-id="' + esc(t.id) + '">Actualizar</button>' : '') + '</span>' +
        '<span style="display:flex;gap:6px;justify-content:flex-end"><button class="btn" data-rk="editt" data-id="' + esc(t.id) + '">Editar</button><button class="btn" data-rk="desvincular" data-id="' + esc(t.id) + '">Quitar</button></span></div>';
    }).join('') + '</div>' : '<div class="card rk-card muted">Esta organización todavía no tiene torneos.</div>';
    return h + '<div class="muted" style="font-size:13px">Activa un torneo para que sus resultados sumen puntos. Los torneos sin organización son independientes y no tienen ranking.</div>';
  }
  function tabAscensos() {
    var d = R.d, cats = d.r.categorias || [], rg = Object.assign({}, REGLAS0, d.r.reglas);
    var h = '<div class="rk-bar"><div></div><button class="btn btn-primary" data-rk="nuevo-asc">+ Ascender jugador</button></div>';
    if (R.form === 'ascenso') h += '<div class="card rk-card"><div class="rk-g3"><label class="rk-f">Jugador<select id="asJug">' + d.jugadores.slice().sort(function (a, b) { return a.nombre < b.nombre ? -1 : 1; }).map(function (j) { return '<option value="' + esc(j.did) + '">' + esc(j.nombre) + ' · ' + esc(j.categoria) + '</option>'; }).join('') + '</select></label>' +
      '<label class="rk-f">Nueva categoría<select id="asCat">' + cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></label>' + campo('asPct', '% de puntos que conserva', rg.ascensoPct, '', 'number') + '</div><div class="rk-g3">' + campo('asFecha', 'Fecha', hoyISO(), '', 'date') + '</div><div class="rk-act"><button class="btn" data-rk="cancelar">Cancelar</button><button class="btn btn-primary" data-rk="ascender">Ascender</button></div></div>';
    h += d.ascensos.length ? '<div class="card rk-tabla">' + d.ascensos.map(function (a) { return '<div class="rk-tr asc"><span class="nm"><b>' + esc(a.nombre) + '</b><small>' + esc(a.de) + ' → ' + esc(a.a) + ' · ' + fechaTxt(a.fecha) + '</small></span><span class="p">' + a.antes.toLocaleString('es-CO') + ' → ' + a.despues.toLocaleString('es-CO') + '</span><span>' + a.pct + '%</span></div>'; }).join('') + '</div>' : (R.form === 'ascenso' ? '' : '<div class="card rk-card muted">Sin ascensos todavía.</div>');
    return h;
  }
  function guardaCampos() {
    R.rgv = R.rgv || {}; [].forEach.call(host.querySelectorAll('[id^=rg]'), function (e) { if (e.id !== 'rgCatNew') R.rgv[e.id] = e.value; });
  }
  function tabReglas() {
    var r = R.d.r, rg = Object.assign({}, REGLAS0, r.reglas); if (!R.ce) R.ce = (r.categorias || []).slice(); var V = function (id, d) { return R.rgv && R.rgv[id] != null ? R.rgv[id] : d; };
    var et = [['campeon', 'Campeón'], ['finalista', 'Finalista'], ['semifinal', 'Semifinal'], ['cuartos', 'Cuartos de final'], ['octavos', 'Octavos de final'], ['rrGana', 'Round robin · ganó un partido'], ['rrNo', 'Round robin · sin ganar']];
    return '<div class="card rk-card"><div class="rk-g3">' + campo('rgNombre', 'Nombre', V('rgNombre', r.nombre)) + campo('rgTemp', 'Temporada', V('rgTemp', r.temporada || '')) + '</div>' +
      '<div class="rk-sec">Puntos por posición</div><div class="rk-g4">' + et.map(function (e) { return campo('rg_' + e[0], e[1], V('rg_' + e[0], rg[e[0]]), '', 'number'); }).join('') + '</div>' +
      '<div class="rk-sec">Ascensos</div><div class="rk-g4">' + campo('rg_ascensoPct', '% que conserva al ascender', V('rg_ascensoPct', rg.ascensoPct), '', 'number') + campo('rg_descarte', 'Mejores resultados que cuentan', V('rg_descarte', rg.descarte), '0 = todos', 'number') + '</div>' +
      '<div class="rk-sec">Categorías</div><div class="rk-cc">' + R.ce.map(function (c, i) { return '<span class="rk-cc-i"><button data-rk="cat-izq" data-i="' + i + '" title="Mover">‹</button>' + esc(c) + '<button data-rk="cat-der" data-i="' + i + '" title="Mover">›</button><button data-rk="cat-del" data-i="' + i + '" title="Quitar">✕</button></span>'; }).join('') +
      '<span class="rk-cc-n"><input id="rgCatNew" placeholder="Nueva categoría" maxlength="30"><button class="btn" data-rk="cat-add">Agregar</button></span></div>' +
      '<div class="rk-act"><button class="btn btn-peligro" data-rk="eliminar">Eliminar organización</button><button class="btn btn-primary" data-rk="guardar-reglas">Guardar reglas</button></div></div>';
  }
  function catAccion(a, b) {
    guardaCampos(); var l = R.ce, i = +b.dataset.i;
    if (a === 'cat-add') { var inp = document.getElementById('rgCatNew'), v = (inp && inp.value || '').trim(); if (v && l.map(norm).indexOf(norm(v)) < 0) l.push(v); }
    else if (a === 'cat-del') l.splice(i, 1);
    else if (a === 'cat-izq' && i > 0) { var x = l[i]; l[i] = l[i - 1]; l[i - 1] = x; }
    else if (a === 'cat-der' && i < l.length - 1) { var y = l[i]; l[i] = l[i + 1]; l[i + 1] = y; }
    render(); var n = document.getElementById('rgCatNew'); if (n && a === 'cat-add') n.focus();
  }

  function click(e) {
    var b = e.target.closest('[data-rk]'); if (!b) return; var a = b.dataset.rk; R.msg = '';
    if (a === 'nuevo') R.form = 'nuevo'; else if (a === 'cancelar') { R.form = null; }
    else if (a === 'crear') { crear(); return; } else if (a === 'abrir') { cargarRanking(b.dataset.id); return; }
    else if (a === 'volver') { R.rep = {}; R.sel = null; R.d = null; R.form = null; cargarLista(); return; }
    else if (a === 'tab') { R.tab = b.dataset.t; R.form = null; R.ce = null; R.rgv = null; } else if (a === 'cat') R.cat = b.dataset.c;
    else if (a === 'importar') R.form = R.form === 'importar' ? null : 'importar'; else if (a === 'importar-ok') { importar(); return; }
    else if (a === 'vincular') { vincular(val('vcTorneo'), true); return; } else if (a === 'desvincular') { vincular(b.dataset.id, false); return; }
    else if (a === 'sumar') { sumar(b.dataset.id); return; } else if (a === 'restar') { restar(b.dataset.id); return; }
    else if (a === 'editj') { R.form = 'jug'; R.ej = b.dataset.id; } else if (a === 'guardar-j') { guardarJugador(); return; } else if (a === 'eliminar-j') { eliminarJugador(); return; }
    else if (a === 'editt') { editarTorneo(b.dataset.id); return; }
    else if (a === 'rep-uno') { R.rep[b.dataset.id] = b.checked; }
    else if (a === 'rep-todos') { R.torneos.filter(function (t) { return t.organizacionId === R.sel; }).forEach(function (t) { R.rep[t.id] = b.checked; }); }
    else if (a === 'rep-gen') {
      var its = R.torneos.filter(function (t) { return t.organizacionId === R.sel && R.rep[t.id]; }).map(function (t) { return { uid: uid, id: t.id }; });
      if (window.ReporteGeneral && its.length) ReporteGeneral.abrirSeleccion((R.d && R.d.r && R.d.r.nombre) || 'Organización', its); return;
    }
    else if (a === 'nuevo-asc') R.form = 'ascenso'; else if (a === 'ascender') { ascender(); return; }
    else if (/^cat-(add|del|izq|der)$/.test(a)) { catAccion(a, b); return; }
    else if (a === 'guardar-reglas') { guardarReglas(); return; } else if (a === 'eliminar') { eliminarRanking(); return; }
    render();
  }
  function entrada(e) {
    if (e.target.id !== 'rkQ') return; R.q = e.target.value;
    var pos = e.target.selectionStart; render(); var q = document.getElementById('rkQ'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} }
  }

  window.CourtRanking = {
    conectar: function (a) { api = a; db = a.db; host = document.getElementById('rkHost'); if (host && !host._rk) { host._rk = true; host.addEventListener('click', click); host.addEventListener('input', entrada); host.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'rgCatNew') { e.preventDefault(); catAccion('cat-add', e.target); } }); } },
    abrir: function (u) { uid = u; R.sel = null; R.d = null; R.form = null; R.msg = ''; R.torneos = null; R.lista = null; render(); cargarLista().catch(fallo); },
    cerrar: function () { R.lista = null; R.sel = null; R.d = null; if (host) host.innerHTML = ''; },
    _motor: { resultadosTorneo: resultadosTorneo, puntosDe: puntosDe, tabla: tabla, REGLAS0: REGLAS0, clave: clave }
  };
})();
