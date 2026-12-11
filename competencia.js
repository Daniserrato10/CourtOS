// Cuadros de Court OS: grupos, eliminatoria y resultados. Usa las inscripciones y categorías que ya existen.
// Firestore: users/{dueño}/torneos/{id}/cuadros/{categoriaId} y .../partidos/{id}. Los sets se guardan como [{a,b}] (Firestore no admite listas dentro de listas).
(function () {
  'use strict';
  var M = window.CompetenciaMotor, api = null;
  var cuadros = [], partidos = [], unsubs = [], catSel = '', abierto = null, creando = { formato: 'GRUPOS' };

  function esc(s) { return api.esc(s); }
  function byId(x) { return document.getElementById(x); }
  function col(n) { return api.torneoRef().collection(n); }
  function puedeEditar() { return api.puedeEditar('competencia'); }

  // ---------- datos ----------
  function iniciar() {
    limpiar();
    var ref = api.torneoRef();
    if (!ref || !api.puedeVer('competencia')) return;
    unsubs.push(ref.collection('cuadros').onSnapshot(function (s) { cuadros = s.docs.map(function (d) { var o = d.data(); o.id = d.id; return o; }); render(); }, function (e) { console.error('cuadros', e); }));
    unsubs.push(ref.collection('partidos').onSnapshot(function (s) { partidos = s.docs.map(leer); render(); }, function (e) { console.error('partidos', e); }));
  }
  function limpiar() { unsubs.forEach(function (u) { try { u(); } catch (e) {} }); unsubs = []; cuadros = []; partidos = []; abierto = null; }
  function leer(d) { var o = d.data(); o.id = d.id; o.sets = (o.sets || []).map(function (s) { return [s.a, s.b]; }); return o; }
  function guardable(m) {
    var o = {}; Object.keys(m).forEach(function (k) { if (k !== 'id' && k !== 'key' && m[k] !== undefined) o[k] = m[k]; });
    o.sets = (m.sets || []).map(function (s) { return { a: s[0], b: s[1] }; });
    return o;
  }
  function mapaDe(catId) { var o = {}; partidos.filter(function (p) { return p.categoriaId === catId; }).forEach(function (p) { o[p.id] = JSON.parse(JSON.stringify(p)); }); return o; }
  function escribir(catId, mapa, cambios, extraCuadro) {
    var b = firebase.firestore().batch(), ref = api.torneoRef();
    Object.keys(cambios).forEach(function (id) { b.set(ref.collection('partidos').doc(id), guardable(mapa[id])); });
    if (extraCuadro) b.update(ref.collection('cuadros').doc(catId), extraCuadro);
    return b.commit().catch(function (e) { console.error(e); alert('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.'); });
  }

  // ---------- nombres ----------
  function ins(id) { return api.inscripciones().filter(function (i) { return i.id === id; })[0]; }
  function nombre(id) { var i = ins(id); if (!i) return '—'; return i.j1Nombre + (i.individual || !i.j2Nombre ? '' : ' / ' + i.j2Nombre); }
  function lado(m, l) { var id = m['reg' + l]; if (id) return nombre(id); if (m['bye' + l]) return 'Libre'; return m['etiqueta' + l] || 'Por definir'; }

  // ---------- crear cuadro ----------
  function elegibles(catId) {
    return api.inscripciones().filter(function (i) { return i.categoriaId === catId && i.estadoIns !== 'CANCELADA'; }).sort(function (a, b) { return (a.fecha || 0) - (b.fecha || 0); });
  }
  function crearCuadro(cat) {
    var panel = byId('coCuadros'), q = function (s) { return panel.querySelector(s); };
    var regs = [].slice.call(panel.querySelectorAll('[data-co-ins]:checked')).map(function (c) { return c.dataset.coIns; });
    var formato = q('#coFormato').value, G = +(q('#coGrupos') || {}).value || 0, A = +(q('#coAvanzan') || {}).value || 0, modo = (q('#coModo') || {}).value || 'seeded';
    if (regs.length < 2) { alert('Se necesitan al menos 2 parejas.'); return; }
    if (formato === 'GRUPOS') {
      if (G < 1 || A < 1) { alert('Indica cuántos grupos y cuántas parejas avanzan por grupo.'); return; }
      if (regs.length < G * 2) { alert('Hay muy pocas parejas para ' + G + ' grupos.'); return; }
      if (A >= Math.floor(regs.length / G)) { alert('No pueden avanzar tantas parejas por grupo.'); return; }
    }
    var c = M.construir({ formato: formato, regs: regs, grupos: G, avanzan: A, modo: modo });
    var ref = api.torneoRef(), b = firebase.firestore().batch(), ids = {}, mapa = {};
    c.partidos.forEach(function (p) { ids[p.key] = ref.collection('partidos').doc().id; });
    c.partidos.forEach(function (p) {
      var m = JSON.parse(JSON.stringify(p)); m.id = ids[p.key]; m.sigKey = p.sigKey ? ids[p.sigKey] : null; delete m.key;
      m.categoriaId = cat.id; m.sets = []; m.ganador = null; mapa[m.id] = m;
    });
    if (formato !== 'GRUPOS') M.resolverByes(mapa, {});
    Object.keys(mapa).forEach(function (id) { b.set(ref.collection('partidos').doc(id), guardable(mapa[id])); });
    b.set(ref.collection('cuadros').doc(cat.id), { categoriaId: cat.id, categoriaNombre: cat.nombre, formato: formato, modoElegido: modo, modoReal: c.modoReal, avanzan: A, tamano: c.tamano,
      grupos: c.grupos, gruposCerrados: false, retirados: {}, creadoEn: Date.now() });
    b.commit().then(function () { abierto = null; }).catch(function (e) { console.error(e); alert('No se pudo crear el cuadro.'); });
  }

  // ---------- resultados ----------
  function leerForm(id) {
    var f = byId('coForm'), sets = [];
    [1, 2, 3].forEach(function (n) { var a = f.querySelector('[name=s' + n + 'a]').value, b = f.querySelector('[name=s' + n + 'b]').value; if (a !== '' && b !== '') sets.push([+a, +b]); });
    return { tipo: f.querySelector('[name=tipo]').value, sets: sets, ganador: f.querySelector('[name=ganador]').value };
  }
  function guardarResultado(id) {
    var p = partidos.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var cu = cuadroDe(p.categoriaId), mapa = mapaDe(p.categoriaId), ret = cu.retirados || {};
    var r = M.aplicarResultado(mapa, id, leerForm(id), ret);
    if (r.error) { alert(r.error); return; }
    var cambios = r.cambios, extra = null;
    if (p.fase === 'grupo') { var cierre = intentarCierre(cu, mapa, ret, cambios); extra = cierre.extra; if (cierre.aviso) setTimeout(function () { alert(cierre.aviso); }, 50); }
    abierto = null;
    escribir(p.categoriaId, mapa, cambios, extra);
  }
  function intentarCierre(cu, mapa, ret, cambios) {
    if (cu.formato !== 'GRUPOS' || cu.gruposCerrados) return {};
    var delGrupo = Object.keys(mapa).map(function (k) { return mapa[k]; }).filter(function (m) { return m.fase === 'grupo'; });
    var r = M.cerrarGrupos({ grupos: cu.grupos, avanzan: cu.avanzan, modoReal: cu.modoReal, tamano: cu.tamano }, delGrupo);
    if (r.espera) return {};
    if (r.error) return { aviso: r.error };
    var c2 = M.poblarEliminatoria(mapa, r.clasificados, ret);
    Object.keys(c2).forEach(function (k) { cambios[k] = true; });
    return { extra: { gruposCerrados: true }, aviso: '' };
  }
  function retirar(catId, regId) {
    var cu = cuadroDe(catId), mapa = mapaDe(catId), ret = JSON.parse(JSON.stringify(cu.retirados || {})); ret[regId] = true;
    var cambios = M.retirarPareja(mapa, regId, ret), extra = { retirados: ret };
    var cierre = intentarCierre(cu, mapa, ret, cambios); if (cierre.extra) Object.keys(cierre.extra).forEach(function (k) { extra[k] = cierre.extra[k]; });
    if (cierre.aviso) setTimeout(function () { alert(cierre.aviso); }, 50);
    escribir(catId, mapa, cambios, extra);
  }
  function reabrirGrupos(catId) {
    var cu = cuadroDe(catId), mapa = mapaDe(catId);
    var elim = Object.keys(mapa).map(function (k) { return mapa[k]; }).filter(function (m) { return m.fase === 'elim'; });
    if (elim.some(function (m) { return m.estado === 'JUGADO' || m.estado === 'WO' || m.estado === 'RETIRO'; })) { alert('Ya hay partidos de eliminatoria jugados; no se pueden reabrir los grupos.'); return; }
    var G = cu.grupos.length, regs = [];
    var c = M.construir({ formato: 'GRUPOS', regs: cu.grupos.reduce(function (a, g) { return a.concat(g.regs); }, []), grupos: G, avanzan: cu.avanzan, modo: cu.modoElegido });
    var ref = api.torneoRef(), b = firebase.firestore().batch(), ids = {};
    elim.forEach(function (m) { b.delete(ref.collection('partidos').doc(m.id)); });
    var nuevos = c.partidos.filter(function (p) { return p.fase === 'elim'; });
    nuevos.forEach(function (p) { ids[p.key] = ref.collection('partidos').doc().id; });
    nuevos.forEach(function (p) { var m = JSON.parse(JSON.stringify(p)); m.id = ids[p.key]; m.sigKey = p.sigKey ? ids[p.sigKey] : null; delete m.key; m.categoriaId = catId; m.sets = []; m.ganador = null; b.set(ref.collection('partidos').doc(m.id), guardable(m)); });
    b.update(ref.collection('cuadros').doc(catId), { gruposCerrados: false });
    b.commit().catch(function (e) { console.error(e); alert('No se pudo reabrir.'); });
  }
  function borrarCuadro(catId) {
    var ref = api.torneoRef(), b = firebase.firestore().batch();
    partidos.filter(function (p) { return p.categoriaId === catId; }).forEach(function (p) { b.delete(ref.collection('partidos').doc(p.id)); });
    b.delete(ref.collection('cuadros').doc(catId));
    b.commit().catch(function (e) { console.error(e); alert('No se pudo eliminar.'); });
  }
  function cuadroDe(catId) { return cuadros.filter(function (c) { return c.id === catId; })[0]; }

  // ---------- pantalla ----------
  function tarjeta(m, cu) {
    var dec = M.decidido(m), bye = m.estado === 'BYE', listo = !!m.regA && !!m.regB;
    var setsTxt = function (i) { return (m.sets || []).map(function (s) { return '<span>' + s[i] + '</span>'; }).join(''); };
    var fila = function (l, i) {
      var id = m['reg' + l], gana = dec && m.ganador && m.ganador === id, vacio = !id;
      return '<div class="cq-lado' + (gana ? ' gana' : '') + (vacio ? ' vacio' : '') + '"><span class="nom" title="' + esc(lado(m, l)) + '">' + esc(lado(m, l)) + '</span><span class="cq-sets">' + (dec ? setsTxt(i) : '') + '</span></div>';
    };
    var chip = m.estado === 'WO' ? '<span class="cq-chip am">W.O.</span>' : m.estado === 'RETIRO' ? '<span class="cq-chip am">Retiro</span>' : bye ? '<span class="cq-chip">Pasa libre</span>' : dec ? '<span class="cq-chip ok">Jugado</span>' : listo ? '<span class="cq-chip">Por jugar</span>' : '<span class="cq-chip">Esperando</span>';
    var cerrado = m.fase === 'grupo' && cu.gruposCerrados;
    var accion = (puedeEditar() && listo && !bye && !cerrado) ? '<button data-co="res" data-id="' + m.id + '">' + (dec ? 'Corregir' : 'Cargar resultado') + '</button>' : '<span></span>';
    var h = '<div class="cq-partido' + (listo && !dec ? ' listo' : '') + '">' + fila('A', 0) + fila('B', 1) + '<div class="cq-pie">' + chip + accion + '</div>';
    if (abierto === m.id) h += formulario(m);
    return h + '</div>';
  }
  function formulario(m) {
    var sets = m.sets || [];
    var filas = [1, 2, 3].map(function (n) { var s = sets[n - 1] || []; return '<span>' + (n === 3 ? 'Súper tie-break' : 'Set ' + n) + '</span><input name="s' + n + 'a" type="number" min="0" max="99" value="' + (s[0] != null ? s[0] : '') + '"><input name="s' + n + 'b" type="number" min="0" max="99" value="' + (s[1] != null ? s[1] : '') + '">'; }).join('');
    return '<div class="cq-form" id="coForm"><div class="cq-sc"><span></span><b style="text-align:center">A</b><b style="text-align:center">B</b>' + filas + '</div>' +
      '<div class="cq-grid" style="grid-template-columns:1fr 1fr;gap:8px;"><select name="tipo"><option value="normal">Jugado</option><option value="walkover">W.O.</option><option value="retiro">Retiro</option></select>' +
      '<select name="ganador"><option value="">Gana (W.O./retiro)</option><option value="' + m.regA + '">' + esc(nombre(m.regA)) + '</option><option value="' + m.regB + '">' + esc(nombre(m.regB)) + '</option></select></div>' +
      '<div class="cq-fila"><button class="btn btn-primary" data-co="guardar" data-id="' + m.id + '">Guardar</button><button class="btn" data-co="cancelar">Cancelar</button></div></div>';
  }
  function nombreRonda(r, total) { var f = total - r; return f === 0 ? 'Final' : f === 1 ? 'Semifinal' : f === 2 ? 'Cuartos de final' : f === 3 ? 'Octavos de final' : 'Ronda ' + r; }

  function vistaCuadro(cat, cu) {
    var mias = partidos.filter(function (p) { return p.categoriaId === cat.id; });
    var elim = mias.filter(function (p) { return p.fase === 'elim'; }), grup = mias.filter(function (p) { return p.fase === 'grupo'; });
    var jugados = mias.filter(function (p) { return M.decidido(p) || p.estado === 'BYE'; }).length;
    var ret = cu.retirados || {};
    var h = '<div class="cq-resumen"><b>' + (cu.formato === 'GRUPOS' ? 'Grupos y eliminatoria' : 'Eliminación directa') + '</b><span>·</span><span>' + jugados + ' de ' + mias.length + ' partidos</span>' +
      (cu.formato === 'GRUPOS' ? '<span>·</span><span>Avanzan ' + cu.avanzan + ' por grupo · ' + (cu.modoReal === 'cross' ? 'Por llaves' : 'Mejor primero') + '</span>' + (cu.gruposCerrados ? '<span class="cq-chip ok">Grupos cerrados</span>' : '') : '') +
      '<span style="margin-left:auto;display:flex;gap:8px;">' + (puedeEditar() && cu.gruposCerrados ? '<button class="btn" data-co="reabrir" data-id="' + cat.id + '">Reabrir grupos</button>' : '') +
      (api.esDueno() ? '<button class="btn btn-peligro" data-co="borrar" data-id="' + cat.id + '">Eliminar cuadro</button>' : '') + '</span></div>';
    if (cu.formato === 'GRUPOS') {
      h += '<div class="cq-sec">Fase de grupos</div><div class="cq-grupos">' + cu.grupos.map(function (g) {
        var tabla = M.clasificar(g.regs.map(function (id, i) { return { id: id, orden: i }; }), grup.filter(function (p) { return p.grupo === g.label; }));
        return '<div class="cq-grupo"><h3>Grupo ' + g.label + '</h3><table class="cq-tabla"><thead><tr><th>#</th><th>Pareja</th><th>PJ</th><th>G</th><th>P</th><th>Sets</th><th></th></tr></thead><tbody>' +
          tabla.map(function (f) {
            return '<tr class="' + (f.posicion <= cu.avanzan ? 'cla' : '') + (ret[f.id] ? ' ret' : '') + '"><td>' + f.posicion + '</td><td>' + esc(nombre(f.id)) + (f.empate && f.posicion <= cu.avanzan ? ' <span class="cq-chip am">empate</span>' : '') + '</td><td>' + f.pj + '</td><td>' + f.g + '</td><td>' + f.p + '</td><td>' + f.setsF + '-' + f.setsC + '</td><td>' +
              (puedeEditar() && !ret[f.id] ? '<button class="logout-btn" data-co="retirar" data-cat="' + cat.id + '" data-reg="' + f.id + '" title="Retirar pareja">Retirar</button>' : '') + '</td></tr>';
          }).join('') + '</tbody></table><div class="cq-lista">' +
          grup.filter(function (p) { return p.grupo === g.label; }).map(function (m) { return tarjeta(m, cu); }).join('') + '</div></div>';
      }).join('') + '</div>';
    }
    var total = elim.length ? elim[0].totalRondas : 0;
    if (elim.length) {
      var rondas = {}; elim.forEach(function (m) { (rondas[m.ronda] = rondas[m.ronda] || []).push(m); });
      h += '<div class="cq-sec">Eliminatoria</div><div class="cq-llave">' + Object.keys(rondas).sort(function (a, b) { return a - b; }).map(function (r) {
        return '<div class="cq-ronda"><h3>' + nombreRonda(+r, total) + '</h3>' + rondas[r].sort(function (a, b) { return a.pos - b.pos; }).map(function (m) { return tarjeta(m, cu); }).join('') + '</div>';
      }).join('') + '</div>';
    }
    if (cu.formato === 'GRUPOS' && !cu.gruposCerrados && elim.length) h += '';
    return h;
  }

  function formCrear(cat) {
    var lista = elegibles(cat.id), f = creando.formato || 'GRUPOS';
    if (lista.length < 2) return '<div class="cq-vacio"><b>Faltan parejas</b>Esta categoría necesita al menos 2 inscripciones para crear el cuadro.</div>';
    var g = cat.viabGrupos || Math.max(1, Math.round(lista.length / 4)), a = 2;
    return '<div class="cq-panel"><div class="panel-title">Crear cuadro de ' + esc(cat.nombre) + '</div><div class="cq-grid">' +
      '<div class="field"><label>Formato</label><select id="coFormato"><option value="GRUPOS"' + (f === 'GRUPOS' ? ' selected' : '') + '>Grupos y eliminatoria</option><option value="ELIMINACION"' + (f === 'ELIMINACION' ? ' selected' : '') + '>Eliminación directa</option></select></div>' +
      (f === 'GRUPOS' ? '<div class="field"><label>Grupos</label><input id="coGrupos" type="number" min="1" max="16" value="' + g + '"></div><div class="field"><label>Avanzan por grupo</label><input id="coAvanzan" type="number" min="1" max="4" value="' + a + '"></div>' +
        '<div class="field"><label>Eliminatoria</label><select id="coModo"><option value="seeded">Mejor primero</option><option value="cross">Por llaves (1.º contra 2.º del otro grupo)</option></select></div>' : '') +
      '</div><div><div class="cq-sec">Parejas (en orden de inscripción)</div><div class="cq-grid" style="gap:6px 14px;">' +
      lista.map(function (i, k) { return '<label class="cq-fila" style="font-size:13px;"><input type="checkbox" data-co-ins="' + i.id + '" checked> ' + (k + 1) + '. ' + esc(nombre(i.id)) + '</label>'; }).join('') + '</div></div>' +
      '<div class="cq-fila"><button class="btn btn-primary" data-co="crear">Crear cuadro</button></div></div>';
  }

  function render() {
    var root = byId('coCuadros'); if (!root || !api) return;
    var cats = api.categorias();
    if (!catSel || !cats.some(function (c) { return c.id === catSel; })) catSel = cats.length ? cats[0].id : '';
    var cat = cats.filter(function (c) { return c.id === catSel; })[0];
    var h = '<div class="page-head"><div><div class="page-title">Cuadros</div><div class="page-sub">Grupos, eliminatoria y resultados por categoría.</div></div></div>';
    if (!cats.length) { root.innerHTML = h + '<div class="cq-vacio"><b>Aún no hay categorías</b>Crea las categorías del torneo en Inscripciones.</div>'; return; }
    h += '<div class="tabs cq-cats">' + cats.map(function (c) { return '<button class="tab-btn' + (c.id === catSel ? ' active' : '') + '" data-co="cat" data-id="' + c.id + '">' + esc(c.nombre) + '</button>'; }).join('') + '</div>';
    var cu = cuadroDe(catSel);
    h += cu ? vistaCuadro(cat, cu) : (puedeEditar() ? formCrear(cat) : '<div class="cq-vacio"><b>Sin cuadro todavía</b>El organizador aún no lo ha creado.</div>');
    // Conserva lo que se está escribiendo en el formulario de resultado al refrescar por cambios de otros
    var f = byId('coForm'), vals = null;
    if (f) { vals = {}; [].slice.call(f.querySelectorAll('input,select')).forEach(function (e) { vals[e.name] = e.value; }); }
    root.innerHTML = h;
    var nf = byId('coForm'); if (nf && vals) [].slice.call(nf.querySelectorAll('input,select')).forEach(function (e) { if (vals[e.name] != null && vals[e.name] !== '') e.value = vals[e.name]; });
  }

  function click(e) {
    var b = e.target.closest('[data-co]'); if (!b) return;
    var a = b.dataset.co, cat = api.categorias().filter(function (c) { return c.id === catSel; })[0];
    if (a === 'cat') { catSel = b.dataset.id; abierto = null; render(); }
    else if (a === 'crear') crearCuadro(cat);
    else if (a === 'res') { abierto = b.dataset.id; render(); }
    else if (a === 'cancelar') { abierto = null; render(); }
    else if (a === 'guardar') guardarResultado(b.dataset.id);
    else if (a === 'retirar') api.confirmar({ titulo: 'Retirar pareja', texto: nombre(b.dataset.reg) + ' sale del torneo. Sus partidos pendientes se dan por ganados al rival y el cuadro no se regenera.', ok: 'Retirar', peligro: true }, function () { retirar(b.dataset.cat, b.dataset.reg); });
    else if (a === 'reabrir') api.confirmar({ titulo: 'Reabrir grupos', texto: 'Se vacía la eliminatoria y vuelve a llenarse al cerrar los grupos de nuevo.', ok: 'Reabrir' }, function () { reabrirGrupos(b.dataset.id); });
    else if (a === 'borrar') api.confirmar({ titulo: 'Eliminar cuadro', texto: 'Se borran el cuadro y todos sus resultados. Esto no se puede deshacer.', ok: 'Eliminar', peligro: true }, function () { borrarCuadro(b.dataset.id); });
  }
  function cambio(e) { if (e.target.id === 'coFormato') { creando.formato = e.target.value; render(); } }

  window.Competencia = {
    conectar: function (a) { api = a; var r = byId('coCuadros'); if (r && !r._co) { r._co = true; r.addEventListener('click', click); r.addEventListener('change', cambio); } },
    iniciar: iniciar, limpiar: limpiar, render: render,
    partidos: function () { return partidos; }, cuadros: function () { return cuadros; }, lado: lado
  };
})();
