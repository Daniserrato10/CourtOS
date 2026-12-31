// Cuadros de Court OS: grupos, eliminatoria y resultados. Usa las inscripciones y categorías que ya existen.
// Firestore: users/{dueño}/torneos/{id}/cuadros/{categoriaId} y .../partidos/{id}. Los sets se guardan como [{a,b}] (Firestore no admite listas dentro de listas).
(function () {
  'use strict';
  var M = window.CompetenciaMotor, api = null;
  var cuadros = [], partidos = [], unsubs = [], catSel = '', faseSel = {}, editReglas = null, reemp = null, abierto = null, creando = null;

  function esc(s) { return api.esc(s); }
  function byId(x) { return document.getElementById(x); }
  function col(n) { return api.torneoRef().collection(n); }
  function puedeEditar() { return api.puedeEditar('competencia'); }

  // ---------- datos ----------
  function iniciar() {
    limpiar();
    var ref = api.torneoRef();
    if (!ref || !api.puedeVer('competencia')) return;
    unsubs.push(ref.collection('cuadros').onSnapshot(function (s) { cuadros = s.docs.map(function (d) { var o = d.data(); o.id = d.id; return o; }); render(); if (window.CompetenciaProgUI) CompetenciaProgUI.render(); if (window.CompetenciaPublico) CompetenciaPublico.cambio(); sincronizar(); }, function (e) { console.error('cuadros', e); }));
    unsubs.push(ref.collection('partidos').onSnapshot(function (s) { partidos = s.docs.map(leer); render(); if (window.CompetenciaProgUI) CompetenciaProgUI.render(); if (window.CompetenciaPublico) CompetenciaPublico.cambio(); sincronizar(); }, function (e) { console.error('partidos', e); }));
  }
  function limpiar() { creando = null; reemp = null; unsubs.forEach(function (u) { try { u(); } catch (e) {} }); unsubs = []; cuadros = []; partidos = []; abierto = null; }
  function leer(d) { var o = d.data(); o.id = d.id; o.sets = (o.sets || []).map(function (s) { return s.tb ? [s.a, s.b, 1] : [s.a, s.b]; }); return o; }
  function guardable(m) {
    var o = {}; Object.keys(m).forEach(function (k) { if (k !== 'id' && k !== 'key' && m[k] !== undefined) o[k] = m[k]; });
    o.sets = (m.sets || []).map(function (s) { var x = { a: s[0], b: s[1] }; if (s[2]) x.tb = true; return x; });
    return o;
  }
  function mapaDe(catId) { var o = {}; partidos.filter(function (p) { return p.categoriaId === catId; }).forEach(function (p) { o[p.id] = JSON.parse(JSON.stringify(p)); }); return o; }
  function escribir(catId, mapa, cambios, extraCuadro) {
    var b = firebase.firestore().batch(), ref = api.torneoRef();
    Object.keys(cambios).forEach(function (id) { b.set(ref.collection('partidos').doc(id), guardable(mapa[id])); });
    if (window.Avisos) window.Avisos.rivales(partidos.slice(), mapa, cambios);
    if (extraCuadro) b.update(ref.collection('cuadros').doc(catId), extraCuadro);
    return b.commit().catch(function (e) { console.error(e); alert('No se pudo guardar. (' + (e && e.code || e) + ')'); });
  }

  // ---------- nombres ----------
  function ins(id) { return api.inscripciones().filter(function (i) { return i.id === id; })[0]; }
  function esBye(id) { return /^bye_/.test(id || ''); }
  function esPend(id) { return /^pend_/.test(id || ''); }
  function esLugar(id) { return esBye(id) || esPend(id); }
  // Nombres de los jugadores de una pareja; un jugador sustituido en el cuadro reemplaza al de la inscripción.
  function personas(id) {
    if (esBye(id)) return [];
    if (esPend(id)) return [];
    var i = ins(id); if (!i) return [];
    var cu = cuadroDe(i.categoriaId), o = cu && cu.sustitutos && cu.sustitutos[id];
    var n = [i.j1Nombre].concat(i.individual || !i.j2Nombre ? [] : [i.j2Nombre]);
    if (o) n = n.map(function (x, k) { return o[k] || x; });
    return n;
  }
  function nombre(id) { if (esBye(id)) return 'Bye'; if (esPend(id)) return 'Pendiente'; var i = ins(id); if (!i) return '—'; return personas(id).join(' / '); }
  function lado(m, l) { var id = m['reg' + l]; if (id) return nombre(id); if (m['bye' + l]) return 'Libre'; return m['etiqueta' + l] || 'Por definir'; }

  // ---------- crear cuadro ----------
  function elegibles(catId) {
    return api.inscripciones().filter(function (i) { return i.categoriaId === catId && i.estadoIns !== 'CANCELADA'; }).sort(function (a, b) { return (a.fecha || 0) - (b.fecha || 0); });
  }
  // Estado del formulario de creación (se rehace al cambiar de categoría).
  var REGLA0 = { mejorDe: 3, decisivo: 'supertb' };
  function reglasDe(cu, fase) { var r = cu && cu.reglas && cu.reglas[fase === 'grupo' ? 'grupo' : 'elim']; return { mejorDe: (r && r.mejorDe) || REGLA0.mejorDe, decisivo: (r && r.decisivo) || REGLA0.decisivo }; }
  function reglaTxt(r) { return r.mejorDe === 1 ? '1 set' : 'Mejor de ' + r.mejorDe + ' sets · ' + (r.decisivo === 'set' ? 'set completo' : 'súper tie-break') + ' si empatan'; }
  function selReglas(pref, r) {
    return '<div class="field"><label>Sets por partido</label><select id="' + pref + 'Sets"><option value="1"' + (r.mejorDe === 1 ? ' selected' : '') + '>1 set</option><option value="3"' + (r.mejorDe === 3 ? ' selected' : '') + '>Mejor de 3 (gana 2)</option><option value="5"' + (r.mejorDe === 5 ? ' selected' : '') + '>Mejor de 5 (gana 3)</option></select></div>' +
      (r.mejorDe > 1 ? '<div class="field"><label>Si empatan en sets, el decisivo es</label><select id="' + pref + 'Dec"><option value="supertb"' + (r.decisivo === 'supertb' ? ' selected' : '') + '>Súper tie-break (a 10)</option><option value="set"' + (r.decisivo === 'set' ? ' selected' : '') + '>Set completo</option></select></div>' : '<div></div>');
  }
  function iniciarForm(cat) {
    var lista = elegibles(cat.id), n = lista.length, G = cat.viabGrupos || Math.max(1, Math.round(n / 4));
    creando = { cat: cat.id, formato: 'GRUPOS', G: G, pp: Math.ceil(n / G), avanzan: 2, modo: 'cross', rg: { mejorDe: 1, decisivo: 'supertb' }, re: { mejorDe: 3, decisivo: 'supertb' }, orden: lista.map(function (i) { return i.id; }), excl: {} };
  }
  function regsForm() { return creando.orden.filter(function (id) { return !creando.excl[id]; }); }
  function problema(c, regs) {
    var n = regs.length;
    if (n < 2) return 'Se necesitan al menos 2 parejas.';
    if (c.formato !== 'GRUPOS') return '';
    if (c.G < 1) return 'Indica cuántos grupos.';
    if (n < c.G * 2) return 'Hay muy pocas parejas para ' + c.G + ' grupos (mínimo 2 por grupo).';
    var minimo = Math.floor(n / c.G);
    if (c.avanzan < 1) return 'Indica cuántas parejas avanzan por grupo.';
    if (c.avanzan >= minimo) return 'Avanzan demasiadas: el grupo más chico tiene ' + minimo + ' parejas y deben quedar eliminadas al menos una.';
    return '';
  }
  function crearCuadro(cat) {
    var c = creando, regs = regsForm(), err = problema(c, regs);
    if (err) { alert(err); return; }
    var G = c.formato === 'GRUPOS' ? c.G : 0, A = c.formato === 'GRUPOS' ? c.avanzan : 0;
    var r = M.construir({ formato: c.formato, regs: regs, grupos: G, avanzan: A, modo: c.modo });
    var ref = api.torneoRef(), b = firebase.firestore().batch(), ids = {}, mapa = {};
    r.partidos.forEach(function (p) { ids[p.key] = ref.collection('partidos').doc().id; });
    r.partidos.forEach(function (p) {
      var m = JSON.parse(JSON.stringify(p)); m.id = ids[p.key]; m.sigKey = p.sigKey ? ids[p.sigKey] : null; delete m.key;
      m.categoriaId = cat.id; m.sets = []; m.ganador = null; mapa[m.id] = m;
    });
    if (c.formato !== 'GRUPOS') M.resolverByes(mapa, {});
    Object.keys(mapa).forEach(function (id) { b.set(ref.collection('partidos').doc(id), guardable(mapa[id])); });
    b.set(ref.collection('cuadros').doc(cat.id), { categoriaId: cat.id, categoriaNombre: cat.nombre, formato: c.formato, modoElegido: c.modo, modoReal: r.modoReal, avanzan: A, tamano: r.tamano,
      grupos: r.grupos, gruposCerrados: false, retirados: {}, reglas: { grupo: c.rg, elim: c.re }, creadoEn: Date.now() });
    b.commit().then(function () { if (window.Avisos) window.Avisos.cuadro(cat.nombre, regs); abierto = null; creando = null; }).catch(function (e) { console.error(e); alert('No se pudo crear el cuadro. (' + (e && e.code || e) + ')'); });
  }

  // ---------- resultados ----------
  function leerForm(id) {
    var f = byId('coForm'), sets = [], p = partidos.filter(function (x) { return x.id === id; })[0], r = reglasDe(cuadroDe(p.categoriaId), p.fase), tipo = f.querySelector('[name=tipo]').value;
    var detalle = f.querySelector('[name=detalle]').checked;
    if (tipo !== 'walkover' && detalle) [].slice.call(f.querySelectorAll('.cq-set[data-i]')).forEach(function (fila, i) {
      var a = fila.querySelector('input[name$=a]').value, b = fila.querySelector('input[name$=b]').value;
      if (fila.style.display !== 'none' && a !== '' && b !== '') { var st = [+a, +b]; if (tipo !== 'normal' && r.mejorDe > 1 && i === r.mejorDe - 1 && r.decisivo !== 'set') st.push(1); sets.push(st); }
    });
    var sa = f.querySelector('[name=sa]').value, sb = f.querySelector('[name=sb]').value;
    return { tipo: tipo, sets: sets, setsGanados: tipo === 'normal' && sa !== '' && sb !== '' ? { a: +sa, b: +sb } : null, ganador: f.querySelector('[name=ganador]').value, reglas: r };
  }
  function guardarResultado(id) {
    var p = partidos.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var cu = cuadroDe(p.categoriaId), mapa = mapaDe(p.categoriaId), ret = cu.retirados || {};
    var r = M.aplicarResultado(mapa, id, leerForm(id), ret);
    if (r.error) { alert(r.error); return false; }
    var cambios = r.cambios, extra = null;
    if (p.fase === 'grupo') { var cierre = intentarCierre(cu, mapa, ret, cambios); extra = cierre.extra; if (cierre.aviso) setTimeout(function () { alert(cierre.aviso); }, 50); }
    abierto = null;
    escribir(p.categoriaId, mapa, cambios, extra);
    return true;
  }
  // Cargar un resultado sin salir de Programación: el mismo formulario de Cuadros, en una ventana.
  function resultado(id) {
    var m = partidos.filter(function (x) { return x.id === id; })[0]; if (!m || !puedeEditar()) return;
    if (abierto) { abierto = null; render(); }
    var f = document.createElement('div'); f.id = 'coResModal';
    f.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(25,25,25,.5);display:flex;align-items:center;justify-content:center;padding:16px;';
    f.innerHTML = '<div style="background:#fff;border-radius:14px;width:100%;max-width:440px;max-height:90vh;overflow:auto;padding:16px;">' + formulario(m) + '</div>';
    document.body.appendChild(f);
    f.addEventListener('change', actualizarForm); f.addEventListener('input', actualizarForm);
    f.addEventListener('click', function (e) {
      var b = e.target.closest('[data-co]');
      if (e.target === f || (b && b.dataset.co === 'cancelar')) f.remove();
      else if (b && b.dataset.co === 'guardar' && guardarResultado(id)) f.remove();
    });
    actualizarForm();
  }
  // Por llaves: apenas termina un grupo, sus clasificados ocupan su lugar en la eliminatoria, sin esperar a los demás.
  function colocarGruposTerminados(cu, mapa, ret, cambios, delGrupo) {
    var aviso = '';
    cu.grupos.forEach(function (g) {
      var mios = delGrupo.filter(function (m) { return m.grupo === g.label; });
      if (!mios.length || mios.some(function (m) { return !M.decidido(m) && m.estado !== 'BYE'; })) return;
      var tabla = M.clasificar(g.regs.filter(function (id) { return !/^bye_/.test(id); }).map(function (id, i) { return { id: id, orden: i }; }), mios);
      if (tabla.some(function (f) { return f.posicion <= cu.avanzan && f.empate; })) { aviso = 'Grupo ' + g.label + ': hay un empate sin resolver entre parejas que clasifican.'; return; }
      Object.keys(mapa).forEach(function (k) {
        var m = mapa[k]; if (m.fase !== 'elim' || m.ronda !== 1 || m.estado !== 'PENDIENTE') return;
        ['A', 'B'].forEach(function (l) {
          var origen = m['origen' + l] || m['etiqueta' + l], mt = origen && /^(\d+)\.º Grupo (.+)$/.exec(origen);
          if (!mt || mt[2] !== g.label || m['bye' + l]) return;
          var f = tabla[+mt[1] - 1]; if (!f || m['reg' + l] === f.id) return;
          m['reg' + l] = f.id; m['etiqueta' + l] = null; m['origen' + l] = origen; cambios[m.id] = true;
        });
      });
    });
    var extra = M.resolverByes(mapa, ret); Object.keys(extra).forEach(function (k) { cambios[k] = true; });
    return aviso;
  }
  // Al cargar: si un grupo ya terminó (por ejemplo, antes de esta función) y su lugar en la eliminatoria sigue vacío, se completa solo.
  var sincTimer = null, sincUltimo = {};
  function sincronizar() {
    if (sincTimer) clearTimeout(sincTimer);
    sincTimer = setTimeout(function () {
      sincTimer = null;
      if (!api || !puedeEditar()) return;
      cuadros.forEach(function (cu) {
        if (cu.formato !== 'GRUPOS' || cu.gruposCerrados) return;
        if (Date.now() - (sincUltimo[cu.id] || 0) < 8000) return;
        var mapa = mapaDe(cu.id), cambios = {}, ret = cu.retirados || {};
        if (!Object.keys(mapa).length) return;
        var r = intentarCierre(cu, mapa, ret, cambios);
        if (!Object.keys(cambios).length && !(r && r.extra)) return;
        sincUltimo[cu.id] = Date.now();
        escribir(cu.id, mapa, cambios, r && r.extra ? r.extra : null);
      });
    }, 350);
  }
  function intentarCierre(cu, mapa, ret, cambios) {
    if (cu.formato !== 'GRUPOS' || cu.gruposCerrados) return {};
    var delGrupo = Object.keys(mapa).map(function (k) { return mapa[k]; }).filter(function (m) { return m.fase === 'grupo'; });
    var avisoGrupo = cu.modoReal === 'cross' ? colocarGruposTerminados(cu, mapa, ret, cambios, delGrupo) : '';
    var r = M.cerrarGrupos({ grupos: cu.grupos, avanzan: cu.avanzan, modoReal: cu.modoReal, tamano: cu.tamano }, delGrupo);
    if (r.espera) return { aviso: avisoGrupo };
    if (r.error) return { aviso: r.error };
    var c2 = M.poblarEliminatoria(mapa, r.clasificados, ret);
    Object.keys(c2).forEach(function (k) { cambios[k] = true; });
    faseSel[cu.id] = 'elim';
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

  // ---------- reemplazar una pareja por otra (el horario y los cruces se quedan) ----------
  function norm(x) { return String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  function enCuadro(catId) {
    var cu = cuadroDe(catId), set = {};
    (cu ? cu.grupos : []).forEach(function (g) { g.regs.forEach(function (id) { set[id] = true; }); });
    partidos.filter(function (p) { return p.categoriaId === catId; }).forEach(function (p) { if (p.regA) set[p.regA] = true; if (p.regB) set[p.regB] = true; });
    return set;
  }
  function jugoAlgo(catId, regId) {
    return partidos.some(function (p) { return p.categoriaId === catId && (p.regA === regId || p.regB === regId) && M.decidido(p); });
  }
  function contador() { return Date.now().toString(36) + Math.floor(Math.random() * 1000); }
  // Cambia una pareja por otra, por Bye o por Pendiente. El horario y los cruces se quedan.
  function reemplazarPareja(catId, viejo, nuevo, como) {
    var cu = cuadroDe(catId), mapa = mapaDe(catId), cambios = {}, ret = JSON.parse(JSON.stringify(cu.retirados || {}));
    var destino = como === 'bye' ? 'bye_' + contador() : como === 'pend' ? 'pend_' + contador() : nuevo;
    delete ret[viejo];
    Object.keys(mapa).forEach(function (id) {
      var m = mapa[id], lados = ['A', 'B'].filter(function (l) { return m['reg' + l] === viejo; });
      if (!lados.length) return;
      cambios[id] = true;
      lados.forEach(function (l) {
        if (m.fase === 'grupo') { m['reg' + l] = destino; if (como === 'bye') { m.estado = 'BYE'; m.ganador = null; m.sets = []; } else if (esBye(viejo)) { m.estado = 'PENDIENTE'; } }
        else if (como === 'bye') { m['reg' + l] = null; m['bye' + l] = true; m['etiqueta' + l] = null; }
        else if (como === 'pend') { m['reg' + l] = null; m['etiqueta' + l] = 'Pendiente'; }
        else { m['reg' + l] = destino; m['etiqueta' + l] = null; }
      });
    });
    if (como === 'bye') { var extra = M.resolverByes(mapa, ret); Object.keys(extra).forEach(function (k) { cambios[k] = true; }); }
    var grupos = (cu.grupos || []).map(function (g) { return { label: g.label, regs: g.regs.map(function (id) { return id === viejo ? destino : id; }) }; });
    reemp = null;
    escribir(catId, mapa, cambios, { grupos: grupos, retirados: ret });
  }
  function asignarLado(catId, id, lado, nuevo) {
    var mapa = mapaDe(catId), m = mapa[id]; if (!m) return;
    m['reg' + lado] = nuevo; m['etiqueta' + lado] = null; reemp = null;
    var cu = cuadroDe(catId), cambios = {}; cambios[id] = true;
    escribir(catId, mapa, cambios, null);
  }
  function cambiarJugador(catId, regId, quien, nombreNuevo) {
    var cu = cuadroDe(catId), sus = JSON.parse(JSON.stringify(cu.sustitutos || {})), arr = personas(regId).slice();
    var orig = (ins(regId) ? [ins(regId).j1Nombre, ins(regId).individual ? '' : ins(regId).j2Nombre] : []);
    arr[quien] = nombreNuevo; sus[regId] = [arr[0] || orig[0] || '', arr[1] || orig[1] || ''];
    reemp = null;
    escribir(catId, mapaDe(catId), {}, { sustitutos: sus });
  }
  function jugadoresDisponibles(pareja) {
    var vistos = {}, r = [], actuales = personas(pareja).map(norm);
    var base = (api.jugadores ? api.jugadores() : []).map(function (j) { return j.nombre; }).concat(api.inscripciones().reduce(function (a, i) { return a.concat([i.j1Nombre], i.individual ? [] : [i.j2Nombre]); }, []));
    base.forEach(function (n) { var k = norm(n); if (n && !vistos[k] && actuales.indexOf(k) < 0) { vistos[k] = 1; r.push(n); } });
    return r.sort(function (x, y) { return x.localeCompare(y); });
  }
  function panelReemplazo(cat, cu) {
    var q = norm(reemp.q), h = '<div class="cq-panel" style="margin-bottom:18px;"><div class="cq-fila" style="justify-content:space-between;"><div class="panel-title">' + (reemp.slot ? 'Asignar pareja' : 'Reemplazar') + '</div><button class="btn" data-co="reemp-x">Cancelar</button></div>';
    var dentro = enCuadro(cat.id), buscador = function (txt) { return '<div class="field"><label>' + txt + '</label><input id="coRq" autocomplete="off" placeholder="Escribe el nombre o apellido" value="' + esc(reemp.q) + '"></div>'; };
    var resumen = function (txt) { return '<div class="cq-resumen" style="margin:0;"><span>' + txt + '</span><button class="logout-btn" data-co="reemp-cambiar">Cambiar</button></div>'; };
    var parejas = function () {
      var cand = api.inscripciones().filter(function (i) { return i.categoriaId === cat.id && i.estadoIns !== 'CANCELADA' && !dentro[i.id] && (!q || norm(nombre(i.id)).indexOf(q) >= 0); }).slice(0, 8);
      return buscador('Pareja que entra (inscrita en esta categoría)') + '<div class="cq-lista" style="padding:0;">' + cand.map(function (i) { return '<button class="btn" style="justify-content:flex-start;" data-co="reemp-nuevo" data-reg="' + i.id + '">' + esc(nombre(i.id)) + '</button>'; }).join('') + (cand.length ? '' : '<div class="cq-vacio" style="padding:12px;">No hay otras parejas inscritas. Primero inscribe la pareja en Inscripciones.</div>') + '</div>';
    };
    if (reemp.slot) return h + parejas() + '</div>';
    if (!reemp.viejo) {
      var lista = Object.keys(dentro).filter(function (id) { return !esLugar(id) && (!q || norm(nombre(id)).indexOf(q) >= 0); }).slice(0, 8);
      return h + buscador('Pareja que sale o cambia') + '<div class="cq-lista" style="padding:0;">' + lista.map(function (id) { return '<button class="btn" style="justify-content:flex-start;" data-co="reemp-viejo" data-reg="' + id + '">' + esc(nombre(id)) + '</button>'; }).join('') + '</div></div>';
    }
    if (esPend(reemp.viejo)) return h + resumen('Lugar pendiente') + parejas() + '</div>';
    var jugo = jugoAlgo(cat.id, reemp.viejo), dis = jugo ? ' disabled title="Esta pareja ya jugó"' : '';
    if (!reemp.modo) {
      return h + resumen('Cambiar a <b>' + esc(nombre(reemp.viejo)) + '</b>') + '<div class="cq-grid">' +
        '<button class="btn"' + dis + ' data-co="reemp-modo" data-m="pareja">Por otra pareja inscrita</button><button class="btn" data-co="reemp-modo" data-m="jugador">Cambiar un jugador</button>' +
        '<button class="btn"' + dis + ' data-co="reemp-modo" data-m="bye">Dejar en Bye</button><button class="btn"' + dis + ' data-co="reemp-modo" data-m="pend">Dejar en Pendiente</button></div>' +
        (jugo ? '<div class="cq-chip am" style="align-self:flex-start;">Ya jugó: solo se puede cambiar un jugador.</div>' : '') + '</div>';
    }
    if (reemp.modo === 'pareja') return h + resumen('Sale: <b>' + esc(nombre(reemp.viejo)) + '</b>') + parejas() + '</div>';
    // cambiar un jugador de la pareja por otro ya creado
    var pp = personas(reemp.viejo);
    if (reemp.quien == null) return h + resumen('Pareja: <b>' + esc(nombre(reemp.viejo)) + '</b>') + '<div class="cq-sec">¿Qué jugador sale?</div><div class="cq-grid">' + pp.map(function (n, k) { return '<button class="btn" data-co="reemp-quien" data-k="' + k + '">' + esc(n) + '</button>'; }).join('') + '</div></div>';
    var cand = jugadoresDisponibles(reemp.viejo).filter(function (n) { return !q || norm(n).indexOf(q) >= 0; }).slice(0, 8);
    return h + resumen('Sale: <b>' + esc(pp[reemp.quien]) + '</b> (pareja ' + esc(nombre(reemp.viejo)) + ')') + buscador('Jugador que entra (ya creado en Jugadores o inscrito)') + '<div class="cq-lista" style="padding:0;">' +
      cand.map(function (n) { return '<button class="btn" style="justify-content:flex-start;" data-co="reemp-jug" data-n="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + (cand.length ? '' : '<div class="cq-vacio" style="padding:12px;">No hay otros jugadores creados. Créalo primero en Jugadores o en Inscripciones.</div>') + '</div></div>';
  }

  // ---------- pantalla ----------
  function tarjeta(m, cu) {
    var dec = M.decidido(m), bye = m.estado === 'BYE', listo = !!m.regA && !!m.regB && !esLugar(m.regA) && !esLugar(m.regB);
    var setsTxt = function (i) { if (!(m.sets || []).length && m.resumen) return '<span>' + m.resumen[i] + '</span>'; return (m.sets || []).map(function (s) { return '<span>' + (s[2] ? '[' + s[i] + ']' : s[i]) + '</span>'; }).join(''); };
    var fila = function (l, i) {
      var id = m['reg' + l], gana = dec && m.ganador && m.ganador === id, vacio = !id || esLugar(id);
      var asignar = puedeEditar() && m.fase === 'elim' && !id && m['etiqueta' + l] === 'Pendiente' && m.estado === 'PENDIENTE' ? '<button class="logout-btn" data-co="asignar" data-id="' + m.id + '" data-lado="' + l + '">Asignar</button>' : '';
      return '<div class="cq-lado' + (gana ? ' gana' : '') + (vacio ? ' vacio' : '') + '"><span class="nom" title="' + esc(lado(m, l)) + '">' + esc(lado(m, l)) + '</span>' + asignar + '<span class="cq-sets">' + (dec ? setsTxt(i) : '') + '</span></div>';
    };
    var chip = m.estado === 'WO' ? '<span class="cq-chip am">W.O.</span>' : m.estado === 'RETIRO' ? '<span class="cq-chip am">Retiro</span>' : bye ? '<span class="cq-chip">Pasa libre</span>' : dec ? '<span class="cq-chip ok">Jugado</span>' : listo ? '<span class="cq-chip">Por jugar</span>' : '<span class="cq-chip">Esperando</span>';
    var cerrado = m.fase === 'grupo' && cu.gruposCerrados;
    var accion = (puedeEditar() && listo && !bye && !cerrado) ? '<button data-co="res" data-id="' + m.id + '">' + (dec ? 'Corregir' : 'Cargar resultado') + '</button>' : '<span></span>';
    var h = '<div class="cq-partido' + (listo && !dec ? ' listo' : '') + '">' + fila('A', 0) + fila('B', 1) + '<div class="cq-pie">' + chip + accion + '</div>';
    if (abierto === m.id) h += formulario(m);
    return h + '</div>';
  }
  function setsDe(m) {
    if ((m.sets || []).length) { var ev = M.evaluarSets(m.sets, { mejorDe: 5, decisivo: 'set' }); var a = 0, b = 0; m.sets.forEach(function (x) { if (x[0] > x[1]) a++; else b++; }); return [a, b]; }
    return m.resumen || ['', ''];
  }
  function formulario(m) {
    var cu = cuadroDe(m.categoriaId), r = reglasDe(cu, m.fase), N = r.mejorDe, W = Math.ceil(N / 2), sets = m.sets || [], sg = setsDe(m);
    var op = function (v) { var o = '<option value="">–</option>'; for (var k = 0; k <= W; k++) o += '<option value="' + k + '"' + (String(v) === String(k) ? ' selected' : '') + '>' + k + '</option>'; return o; };
    var filas = '';
    for (var i = 0; i < N; i++) {
      var st = sets[i] || [];
      filas += '<div class="cq-set" data-i="' + i + '" style="display:none"><span>Set ' + (i + 1) + '</span><input name="s' + i + 'a" type="number" inputmode="numeric" min="0" max="99" value="' + (st[0] != null ? st[0] : '') + '"><input name="s' + i + 'b" type="number" inputmode="numeric" min="0" max="99" value="' + (st[1] != null ? st[1] : '') + '"></div>';
    }
    var tipo = m.estado === 'WO' ? 'walkover' : m.estado === 'RETIRO' ? 'retiro' : 'normal';
    return '<div class="cq-form" id="coForm" data-id="' + m.id + '"><div class="cq-set cq-set-cab"><span></span><span class="cq-set-nom">' + esc(nombre(m.regA)) + '</span><span class="cq-set-nom">' + esc(nombre(m.regB)) + '</span></div>' +
      '<div class="cq-set cq-sets-g"><span>Sets ganados</span><select name="sa">' + op(sg[0]) + '</select><select name="sb">' + op(sg[1]) + '</select></div>' +
      '<label class="cq-detalle"><input type="checkbox" name="detalle"' + (sets.length ? ' checked' : '') + '> Puntuación detallada</label>' + filas +
      '<div class="cq-set-res" id="coRes"></div>' +
      '<div class="cq-grid" style="grid-template-columns:1fr 1fr;gap:8px;"><select name="tipo"><option value="normal"' + (tipo === 'normal' ? ' selected' : '') + '>Partido jugado</option><option value="walkover"' + (tipo === 'walkover' ? ' selected' : '') + '>W.O. (no se presentó)</option><option value="retiro"' + (tipo === 'retiro' ? ' selected' : '') + '>Retiro durante el partido</option></select>' +
      '<select name="ganador" style="display:none"><option value="">¿Quién gana?</option><option value="' + m.regA + '"' + (m.ganador === m.regA ? ' selected' : '') + '>' + esc(nombre(m.regA)) + '</option><option value="' + m.regB + '"' + (m.ganador === m.regB ? ' selected' : '') + '>' + esc(nombre(m.regB)) + '</option></select></div>' +
      '<div class="cq-fila"><button class="btn btn-primary" data-co="guardar" data-id="' + m.id + '">Guardar</button><button class="btn" data-co="cancelar">Cancelar</button></div></div>';
  }
  // Primero los sets ganados; con "puntuación detallada" aparecen los games de cada set.
  function actualizarForm() {
    var f = byId('coForm'); if (!f) return;
    var m = partidos.filter(function (x) { return x.id === f.dataset.id; })[0]; if (!m) return;
    var r = reglasDe(cuadroDe(m.categoriaId), m.fase), N = r.mejorDe, W = Math.ceil(N / 2), tipo = f.querySelector('[name=tipo]').value, res = byId('coRes'), guardar = f.querySelector('[data-co=guardar]');
    var q = function (n) { return f.querySelector('[name=' + n + ']'); }, detalle = q('detalle').checked, filas = [].slice.call(f.querySelectorAll('.cq-set[data-i]'));
    var msg = function (t, cls, ok) { res.textContent = t; res.className = 'cq-set-res' + (cls ? ' ' + cls : ''); guardar.disabled = !ok; };
    var mostrar = function (n) { filas.forEach(function (x, i) { var v = i < n; x.style.display = v ? '' : 'none'; if (!v) { x.querySelector('input[name$=a]').value = ''; x.querySelector('input[name$=b]').value = ''; } }); };
    q('ganador').style.display = tipo === 'normal' ? 'none' : '';
    f.querySelector('.cq-sets-g').style.display = tipo === 'normal' ? '' : 'none';
    f.querySelector('.cq-detalle').style.display = tipo === 'walkover' ? 'none' : '';
    if (tipo === 'walkover') { mostrar(0); return msg('Elige quién gana.', '', true); }
    if (tipo === 'retiro') { mostrar(detalle ? N : 0); return msg('Elige quién gana' + (detalle ? ' y anota los games hasta donde llegaron.' : '.'), '', true); }
    var sa = q('sa').value, sb = q('sb').value;
    if (sa === '' || sb === '') { mostrar(0); return msg('Indica cuántos sets ganó cada pareja.', '', false); }
    var A = +sa, B = +sb;
    if (!((A === W && B < W) || (B === W && A < W))) { mostrar(0); return msg('Para ganar hay que ganar ' + W + ' set' + (W > 1 ? 's' : '') + ' y el otro menos.', 'mal', false); }
    var ganaTxt = 'Gana <b>' + esc(nombre(A > B ? m.regA : m.regB)) + '</b> · ' + A + '-' + B + ' en sets';
    if (!detalle) { mostrar(0); res.innerHTML = ganaTxt; res.className = 'cq-set-res ok'; guardar.disabled = false; return; }
    var total = A + B; mostrar(total);
    filas.forEach(function (x, i) { if (i < total) x.querySelector('span').textContent = (i === N - 1 && N > 1 && total === N) ? (r.decisivo === 'set' ? 'Set ' + (i + 1) + ' (decisivo)' : 'Súper tie-break') : 'Set ' + (i + 1); });
    var sets = [], faltan = false;
    filas.slice(0, total).forEach(function (x) { var a = x.querySelector('input[name$=a]').value, b = x.querySelector('input[name$=b]').value; if (a === '' || b === '') faltan = true; else sets.push([+a, +b]); });
    if (faltan) return msg('Escribe los games de cada set.', '', false);
    var ev = M.evaluarSets(sets, r);
    if (ev.error) return msg(ev.error, 'mal', false);
    if (ev.pendiente || ev.setsA !== A || ev.setsB !== B) return msg('Los games dicen ' + ev.setsA + '-' + ev.setsB + ' en sets y marcaste ' + A + '-' + B + '.', 'mal', false);
    res.innerHTML = ganaTxt; res.className = 'cq-set-res ok'; guardar.disabled = false;
  }
  function nombreRonda(r, total) { var f = total - r; return f === 0 ? 'Final' : f === 1 ? 'Semifinal' : f === 2 ? 'Cuartos de final' : f === 3 ? 'Octavos de final' : 'Ronda ' + r; }

  function nombre2(id) { if (esBye(id)) return ['Bye', '']; if (esPend(id)) return ['Pendiente', '']; if (!ins(id)) return ['—', '']; var p = personas(id); return [p[0] || '', p[1] || '']; }
  function dosLineas(id) { var n = nombre2(id); return '<span class="cq-dos"><b>' + esc(n[0]) + '</b>' + (n[1] ? '<span>' + esc(n[1]) + '</span>' : '') + '</span>'; }
  // Cuadro de grupo al estilo Rankedin: matriz de cruces + tabla de posiciones.
  function celda(m, fila, col, cu) {
    if (!m) return '<td class="vac"></td>';
    if (m.estado === 'BYE') return '<td><span class="cq-pend">Bye</span></td>';
    var dec = M.decidido(m), propio = m.regA === fila;
    if (!dec) {
      var puede = puedeEditar() && !cu.gruposCerrados && m.regA && m.regB && !esLugar(m.regA) && !esLugar(m.regB);
      return '<td>' + (puede ? '<button class="cq-celda-btn" data-co="res" data-id="' + m.id + '">+ Cargar</button>' : '<span class="cq-pend">—</span>') + '</td>';
    }
    var gane = m.ganador === fila, sf = 0, sc = 0, juegos = [];
    if (!(m.sets || []).length && m.resumen) { sf = propio ? m.resumen[0] : m.resumen[1]; sc = propio ? m.resumen[1] : m.resumen[0]; }
    (m.sets || []).forEach(function (st) { var x = propio ? st[0] : st[1], y = propio ? st[1] : st[0]; if (x > y) sf++; else sc++; juegos.push(st[2] ? '[' + x + '-' + y + ']' : x + '-' + y); });
    var pill = m.estado === 'WO' ? 'W.O.' : m.estado === 'RETIRO' ? 'Retiro' : sf + '-' + sc;
    var cuerpo = '<span class="cq-pill ' + (gane ? 'g' : 'p') + '">' + pill + '</span><span class="cq-juegos">' + juegos.join(' ') + '</span>';
    var corr = puedeEditar() && !cu.gruposCerrados;
    return '<td>' + (corr ? '<button class="cq-celda-btn dec" data-co="res" data-id="' + m.id + '" title="Corregir">' + cuerpo + '</button>' : cuerpo) + '</td>';
  }
  function vistaGrupo(cat, cu, g, grup, ret) {
    var mios = grup.filter(function (p) { return p.grupo === g.label; });
    var buscar = function (a, b) { return mios.filter(function (m) { return (m.regA === a && m.regB === b) || (m.regA === b && m.regB === a); })[0]; };
    var tabla = M.clasificar(g.regs.filter(function (id) { return !esBye(id); }).map(function (id, i) { return { id: id, orden: i }; }), mios);
    var reales = mios.filter(function (m) { return m.estado !== 'BYE'; });
    var jug = reales.filter(function (m) { return M.decidido(m); }).length;
    var sel = mios.filter(function (m) { return m.id === abierto; })[0];
    var h = '<div class="cq-gv' + (faseSel[catSel] === 'part' ? ' ver-part' : '') + '"><div class="cq-gv-cab"><h3>Grupo ' + g.label + '</h3><span>' + jug + ' de ' + reales.length + ' partidos</span></div><div class="cq-mx-wrap"><table class="cq-mx"><thead><tr><th class="cab">Grupo ' + g.label + '</th>' +
      g.regs.map(function (id) { return '<th>' + dosLineas(id) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      g.regs.map(function (fila, i) {
        return '<tr><th class="fila"><span class="cq-n">' + (i + 1) + '</span>' + dosLineas(fila) + '</th>' + g.regs.map(function (col) { return col === fila ? '<td class="diag"></td>' : celda(buscar(fila, col), fila, col, cu); }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
    // En el celular la cuadrícula no cabe: los mismos partidos en lista.
    h += '<div class="cq-ml">' + reales.map(function (m) {
      var dec = M.decidido(m), puede = puedeEditar() && !cu.gruposCerrados && m.regA && m.regB && !esLugar(m.regA) && !esLugar(m.regB);
      var lado = function (reg, i) { return '<span class="ml-l' + (dec && m.ganador === reg ? ' g' : '') + '"><span>' + esc(nombre(reg)) + '</span><b>' + (m.sets || []).map(function (st) { return '<i>' + esc(st[i]) + '</i>'; }).join('') + '</b></span>'; };
      var nota = m.estado === 'WO' ? 'W.O.' : m.estado === 'RETIRO' ? 'Retiro' : '';
      var cuerpo = (nota ? '<small>' + nota + '</small>' : '') + lado(m.regA, 0) + lado(m.regB, 1) + (!dec && puede ? '<em>+ Cargar resultado</em>' : '');
      return puede ? '<button class="ml-it" data-co="res" data-id="' + m.id + '">' + cuerpo + '</button>' : '<div class="ml-it">' + cuerpo + '</div>';
    }).join('') + '</div>';
    if (sel) h += '<div class="cq-sel">' + tarjeta(sel, cu) + '</div>';
    h += '<div class="cq-pos"><div class="cq-pos-tit">Posiciones</div><div class="cq-pos-cab"><span>Pareja</span><span>PJ</span><span>G-P</span><span>Sets</span><span>Games</span><span></span></div>' +
      tabla.map(function (f) {
        var dsets = f.setsF - f.setsC, dg = f.gamesF - f.gamesC;
        return '<div class="cq-pos-fila' + (f.posicion <= cu.avanzan ? ' cla' : '') + (ret[f.id] ? ' ret' : '') + '"><span class="cq-pos-n">' + f.posicion + '</span><span class="cq-pos-nom">' + dosLineas(f.id) + (f.empate && f.posicion <= cu.avanzan ? ' <span class="cq-chip am">empate</span>' : '') + '</span><span>' + f.pj + '</span><span>' + f.g + '-' + f.p + '</span><span>' + f.setsF + '-' + f.setsC + ' (' + (dsets > 0 ? '+' : '') + dsets + ')</span><span>' + f.gamesF + '-' + f.gamesC + ' (' + (dg > 0 ? '+' : '') + dg + ')</span><span class="cq-pos-acc">' +
          (puedeEditar() && esPend(f.id) ? '<button class="logout-btn" data-co="reemp" data-reg="' + f.id + '">Asignar</button>' : '') +
          (puedeEditar() && !ret[f.id] && !esLugar(f.id) ? '<button class="logout-btn" data-co="reemp" data-reg="' + f.id + '">Reemplazar</button>' : '') +
          (puedeEditar() && !ret[f.id] && !esLugar(f.id) ? '<button class="logout-btn" data-co="retirar" data-cat="' + cat.id + '" data-reg="' + f.id + '">Retirar</button>' : '') + '</span></div>';
      }).join('') + '<p class="cq-leyenda">PJ: partidos jugados · G-P: ganados y perdidos · Sets y Games: a favor y en contra</p></div></div>';
    return h;
  }

  function panelReglas(cat, cu) {
    var g = reglasDe(cu, 'grupo'), e = reglasDe(cu, 'elim');
    if (!editReglas) return '<div class="cq-resumen"><span>' + (cu.formato === 'GRUPOS' ? 'Grupos: <b>' + esc(reglaTxt(g)) + '</b> · ' : '') + 'Eliminatoria: <b>' + esc(reglaTxt(e)) + '</b></span>' + (puedeEditar() ? '<button class="logout-btn" data-co="reglas">Cambiar formato</button>' : '') + '</div>';
    var d = editReglas, sel = function (p, r) { return selReglas(p, r).replace(/id="coRg/g, 'id="' + p).replace(/id="coRe/g, 'id="' + p); };
    return '<div class="cq-panel" style="margin-bottom:16px;"><div class="panel-title">Formato de los partidos</div><div class="cq-grid">' +
      (cu.formato === 'GRUPOS' ? '<div class="cq-sec" style="grid-column:1/-1;margin:0;">Fase de grupos</div>' + selReglas('coEdG', d.grupo) : '') +
      '<div class="cq-sec" style="grid-column:1/-1;margin:0;">' + (cu.formato === 'GRUPOS' ? 'Fase eliminatoria' : 'Eliminación directa') + '</div>' + selReglas('coEdE', d.elim) + '</div>' +
      '<div class="cq-fila"><button class="btn btn-primary" data-co="reglas-ok">Guardar</button><button class="btn" data-co="reglas-x">Cancelar</button></div></div>';
  }
  function vistaCuadro(cat, cu) {
    var mias = partidos.filter(function (p) { return p.categoriaId === cat.id; });
    var elim = mias.filter(function (p) { return p.fase === 'elim'; }), grup = mias.filter(function (p) { return p.fase === 'grupo'; });
    var jugados = mias.filter(function (p) { return M.decidido(p) || p.estado === 'BYE'; }).length;
    var ret = cu.retirados || {};
    var h = '<div class="cq-resumen"><b>' + (cu.formato === 'GRUPOS' ? 'Grupos y eliminatoria' : 'Eliminación directa') + '</b><span>·</span><span>' + jugados + ' de ' + mias.length + ' partidos</span>' +
      (cu.formato === 'GRUPOS' ? '<span>·</span><span>Avanzan ' + cu.avanzan + ' por grupo · ' + (cu.modoReal === 'cross' ? 'Por llaves' : 'Mejor primero') + '</span>' + (cu.gruposCerrados ? '<span class="cq-chip ok">Grupos cerrados</span>' : '') : '') +
      '<span style="margin-left:auto;display:flex;gap:8px;">' + (puedeEditar() ? '<button class="btn" data-co="reemp">Reemplazar pareja</button>' : '') + (puedeEditar() && cu.gruposCerrados ? '<button class="btn" data-co="reabrir" data-id="' + cat.id + '">Reabrir grupos</button>' : '') +
      (api.esDueno() ? '<button class="btn btn-peligro" data-co="borrar" data-id="' + cat.id + '">Eliminar cuadro</button>' : '') + '</span></div>';
    var pos = M.posiciones(mias);
    if (pos) h += '<div class="cq-panel" style="margin-bottom:16px;"><div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;"><div class="panel-title" style="margin:0;">Posiciones finales</div><button class="btn" data-co="copiar-pos" data-id="' + cat.id + '" style="margin-left:auto;">Copiar</button></div>' +
      pos.map(function (p) { return '<div style="display:flex;gap:12px;padding:7px 0;border-top:1px solid var(--border);"><b style="width:110px;flex:none;">' + p.titulo + '</b><span>' + api.esc(nombre(p.id)) + '</span></div>'; }).join('') + '</div>';
    h += panelReglas(cat, cu);
    if (reemp && reemp.cat === cat.id) h += panelReemplazo(cat, cu);
    var fase = cu.formato === 'GRUPOS' ? (faseSel[cat.id] || 'grupos') : 'elim';
    if (cu.formato === 'GRUPOS') {
      h += '<div class="tabs cq-fases"><button class="tab-btn' + (fase === 'grupos' ? ' active' : '') + '" data-co="fase" data-f="grupos"><span class="v-pc">Fase de grupos</span><span class="v-cel">Posiciones</span></button><button class="tab-btn v-cel' + (fase === 'part' ? ' active' : '') + '" data-co="fase" data-f="part">Partidos</button><button class="tab-btn' + (fase === 'elim' ? ' active' : '') + '" data-co="fase" data-f="elim">Fase eliminatoria</button></div>';
    }
    if (fase === 'grupos' || fase === 'part') {
      h += '<div class="cq-gv-lista">' + cu.grupos.map(function (g) { return vistaGrupo(cat, cu, g, grup, ret); }).join('') + '</div>';
    } else {
      var total = elim.length ? elim[0].totalRondas : 0;
      if (cu.formato === 'GRUPOS' && !cu.gruposCerrados) h += '<div class="cq-resumen"><span class="cq-chip am">' + (cu.modoReal === 'cross' ? 'Cada grupo coloca a sus clasificados apenas termina.' : 'Los cruces se arman al terminar todos los grupos (mejor primero).') + '</span></div>';
      var rondas = {}; elim.forEach(function (m) { (rondas[m.ronda] = rondas[m.ronda] || []).push(m); });
      h += '<div class="cq-llave">' + Object.keys(rondas).sort(function (a, b) { return a - b; }).map(function (r) {
        return '<div class="cq-ronda"><h3>' + nombreRonda(+r, total) + '</h3><div class="cq-ronda-lista">' + rondas[r].sort(function (a, b) { return a.pos - b.pos; }).map(function (m) { return tarjeta(m, cu); }).join('') + '</div></div>';
      }).join('') + '</div>';
    }
    return h;
  }

  function formCrear(cat) {
    var lista = elegibles(cat.id);
    if (lista.length < 2) return '<div class="cq-vacio"><b>Faltan parejas</b>Esta categoría necesita al menos 2 inscripciones para crear el cuadro.</div>';
    if (!creando || creando.cat !== cat.id) iniciarForm(cat);
    var c = creando, regs = regsForm(), n = regs.length, grupos = c.formato === 'GRUPOS', err = problema(c, regs), prev = '';
    if (!err) {
      var r = M.construir({ formato: c.formato, regs: regs, grupos: grupos ? c.G : 0, avanzan: grupos ? c.avanzan : 0, modo: c.modo });
      if (grupos) {
        prev = '<div class="cq-sec">Así quedarían los grupos</div><div class="cq-grupos" style="margin-bottom:6px;">' + r.grupos.map(function (g) {
          return '<div class="cq-grupo"><h3>Grupo ' + g.label + ' · ' + g.regs.length + ' parejas</h3><div class="cq-lista">' + g.regs.map(function (id, k) { return '<div class="cq-lado" style="font-size:13px;"><span class="nom">' + esc(nombre(id)) + '</span><span class="cq-chip">' + (regs.indexOf(id) + 1) + '</span></div>'; }).join('') + '</div></div>';
        }).join('') + '</div><div class="cq-resumen"><span>Pasan <b>' + r.clasifican + '</b> parejas a una eliminatoria de <b>' + r.tamano + '</b>' + (r.tamano > r.clasifican ? ' (' + (r.tamano - r.clasifican) + ' pasan libres)' : '') + '</span><span>·</span><span>' + (r.modoReal === 'cross' ? 'Por llaves' : 'Mejor primero') + '</span>' +
          (c.modo === 'cross' && r.modoReal !== 'cross' ? '<span class="cq-chip am">Por llaves necesita grupos pares, 2 que avanzan y eliminatoria sin libres; se usa mejor primero</span>' : '') + '</div>';
      } else prev = '<div class="cq-resumen"><span>Eliminatoria de <b>' + r.tamano + '</b> con <b>' + n + '</b> parejas' + (r.tamano > n ? ' · ' + (r.tamano - n) + ' pasan libres a la siguiente ronda' : '') + '</span></div>';
    }
    var num = function (id, v, min, max) { return '<input id="' + id + '" type="number" min="' + min + '" max="' + max + '" value="' + v + '">'; };
    return '<div class="cq-panel"><div class="panel-title">Crear cuadro de ' + esc(cat.nombre) + '</div><div class="cq-grid">' +
      '<div class="field"><label>Formato</label><select id="coFormato"><option value="GRUPOS"' + (grupos ? ' selected' : '') + '>Grupos y eliminatoria</option><option value="ELIMINACION"' + (!grupos ? ' selected' : '') + '>Eliminación directa</option></select></div>' +
      (grupos ? '<div class="field"><label>Cantidad de grupos</label>' + num('coGrupos', c.G, 1, 16) + '</div><div class="field"><label>Parejas por grupo</label>' + num('coPP', c.pp, 2, 12) + '</div><div class="field"><label>Avanzan por grupo</label>' + num('coAvanzan', c.avanzan, 1, 8) + '</div>' +
        '<div class="field"><label>Eliminatoria</label><select id="coModo"><option value="seeded"' + (c.modo === 'seeded' ? ' selected' : '') + '>Mejor primero</option><option value="cross"' + (c.modo === 'cross' ? ' selected' : '') + '>Por llaves (1.º contra 2.º del otro grupo)</option></select></div>' : '') +
      '</div><div class="cq-sec" style="margin:0">Formato de los partidos</div><div class="cq-grid">' + (grupos ? '<div class="cq-sec" style="grid-column:1/-1;margin:0;">Fase de grupos</div>' + selReglas('coRg', c.rg) : '') + '<div class="cq-sec" style="grid-column:1/-1;margin:0;">' + (grupos ? 'Fase eliminatoria' : 'Eliminación directa') + '</div>' + selReglas('coRe', c.re) + '</div>' + (err ? '<div class="cq-chip am" style="align-self:flex-start;font-size:12px;padding:6px 10px;">' + esc(err) + '</div>' : '') + prev +
      '<div><div class="cq-fila" style="justify-content:space-between;margin-bottom:8px;"><div class="cq-sec" style="margin:0">Parejas y orden de siembra (' + n + ')</div><span class="cq-fila"><button class="btn" data-co="sorteo">Sortear orden</button><button class="btn" data-co="porfecha">Orden de inscripción</button></span></div>' +
      '<div class="cq-lista" style="padding:0;">' + c.orden.map(function (id, k) {
        var out = !!c.excl[id], pos = out ? '–' : (regs.indexOf(id) + 1);
        return '<div class="cq-lado" style="border:1px solid var(--border);border-radius:8px;' + (out ? 'opacity:.5;' : '') + '"><span class="cq-fila" style="gap:8px;min-width:0;"><input type="checkbox" data-co-ins="' + id + '"' + (out ? '' : ' checked') + '><span class="cq-chip">' + pos + '</span><span class="nom">' + esc(nombre(id)) + '</span></span>' +
          '<span class="cq-fila" style="gap:2px;"><button class="logout-btn" data-co="subir" data-id="' + id + '"' + (k === 0 ? ' disabled' : '') + ' title="Subir">↑</button><button class="logout-btn" data-co="bajar" data-id="' + id + '"' + (k === c.orden.length - 1 ? ' disabled' : '') + ' title="Bajar">↓</button></span></div>';
      }).join('') + '</div></div>' +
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
    if (nf) actualizarForm();
  }

  function click(e) {
    var b = e.target.closest('[data-co]'); if (!b) return;
    var a = b.dataset.co, cat = api.categorias().filter(function (c) { return c.id === catSel; })[0];
    if (a === 'cat') { catSel = b.dataset.id; abierto = null; render(); }
    else if (a === 'fase') { faseSel[catSel] = b.dataset.f; abierto = null; render(); }
    else if (a === 'copiar-pos') {
      var txt = (M.posiciones(partidos.filter(function (p) { return p.categoriaId === b.dataset.id; })) || []).map(function (p) { return p.titulo + ': ' + nombre(p.id); }).join('\n');
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { b.textContent = 'Copiado'; });
    }
    else if (a === 'reemp') { reemp = { cat: catSel, viejo: b.dataset.reg || null, modo: b.dataset.reg && esPend(b.dataset.reg) ? 'pareja' : null, quien: null, q: '' }; render(); }
    else if (a === 'asignar') { reemp = { cat: catSel, slot: { id: b.dataset.id, lado: b.dataset.lado }, q: '' }; render(); }
    else if (a === 'reemp-x') { reemp = null; render(); }
    else if (a === 'reemp-viejo') { reemp.viejo = b.dataset.reg; reemp.q = ''; render(); }
    else if (a === 'reemp-cambiar') { reemp.viejo = reemp.slot ? null : null; reemp.modo = null; reemp.quien = null; reemp.q = ''; if (reemp.slot) reemp = null; render(); }
    else if (a === 'reemp-modo') {
      var md = b.dataset.m, vj0 = reemp.viejo, cc0 = catSel;
      if (md === 'bye' || md === 'pend') api.confirmar({ titulo: md === 'bye' ? 'Dejar en Bye' : 'Dejar en Pendiente', texto: nombre(vj0) + ' sale y su lugar queda en ' + (md === 'bye' ? 'Bye: el rival pasa libre.' : 'Pendiente: podrás asignar otra pareja después.') + ' El horario no cambia.', ok: 'Confirmar' }, function () { reemplazarPareja(cc0, vj0, null, md); });
      else { reemp.modo = md; reemp.q = ''; render(); }
    }
    else if (a === 'reemp-quien') { reemp.quien = +b.dataset.k; reemp.q = ''; render(); }
    else if (a === 'reemp-jug') { var vj1 = reemp.viejo, qn = reemp.quien, nn = b.dataset.n, cc1 = catSel; api.confirmar({ titulo: 'Cambiar jugador', texto: personas(vj1)[qn] + ' sale y entra ' + nn + '. La inscripción y los pagos no cambian; solo el cuadro. Los horarios se quedan igual.', ok: 'Cambiar' }, function () { cambiarJugador(cc1, vj1, qn, nn); }); }
    else if (a === 'reemp-nuevo') {
      var nv = b.dataset.reg, cc = catSel;
      if (reemp.slot) { var sl = reemp.slot; api.confirmar({ titulo: 'Asignar pareja', texto: nombre(nv) + ' ocupa el lugar pendiente.', ok: 'Asignar' }, function () { asignarLado(cc, sl.id, sl.lado, nv); }); }
      else { var vj = reemp.viejo; api.confirmar({ titulo: esPend(vj) ? 'Asignar pareja' : 'Reemplazar pareja', texto: (esPend(vj) ? '' : nombre(vj) + ' sale y entra ') + nombre(nv) + (esPend(vj) ? ' ocupa el lugar pendiente.' : '. Los partidos, horarios y canchas se quedan igual.'), ok: 'Confirmar' }, function () { reemplazarPareja(cc, vj, nv, 'pareja'); }); }
    }
    else if (a === 'reglas') { var cu0 = cuadroDe(catSel); editReglas = { grupo: reglasDe(cu0, 'grupo'), elim: reglasDe(cu0, 'elim') }; render(); }
    else if (a === 'reglas-x') { editReglas = null; render(); }
    else if (a === 'reglas-ok') { var nr = { grupo: editReglas.grupo, elim: editReglas.elim }; editReglas = null; escribir(catSel, mapaDe(catSel), {}, { reglas: nr }); }
    else if (a === 'crear') crearCuadro(cat);
    else if (a === 'sorteo') { var o = creando.orden.slice(); for (var i = o.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = o[i]; o[i] = o[j]; o[j] = x; } creando.orden = o; render(); }
    else if (a === 'porfecha') { creando.orden = elegibles(creando.cat).map(function (i) { return i.id; }); render(); }
    else if (a === 'subir' || a === 'bajar') { var k = creando.orden.indexOf(b.dataset.id), d = a === 'subir' ? -1 : 1, z = k + d; if (z >= 0 && z < creando.orden.length) { var t = creando.orden[k]; creando.orden[k] = creando.orden[z]; creando.orden[z] = t; render(); } }
    else if (a === 'res') { abierto = b.dataset.id; render(); }
    else if (a === 'cancelar') { abierto = null; render(); }
    else if (a === 'guardar') guardarResultado(b.dataset.id);
    else if (a === 'retirar') api.confirmar({ titulo: 'Retirar pareja', texto: nombre(b.dataset.reg) + ' sale del torneo. Sus partidos pendientes se dan por ganados al rival y el cuadro no se regenera.', ok: 'Retirar', peligro: true }, function () { retirar(b.dataset.cat, b.dataset.reg); });
    else if (a === 'reabrir') api.confirmar({ titulo: 'Reabrir grupos', texto: 'Se vacía la eliminatoria y vuelve a llenarse al cerrar los grupos de nuevo.', ok: 'Reabrir' }, function () { reabrirGrupos(b.dataset.id); });
    else if (a === 'borrar') api.confirmar({ titulo: 'Eliminar cuadro', texto: 'Se borran el cuadro y todos sus resultados. Esto no se puede deshacer.', ok: 'Eliminar', peligro: true }, function () { borrarCuadro(b.dataset.id); });
  }
  function entrada(e) {
    if (e.target.closest && e.target.closest('#coForm')) { actualizarForm(); return; }
    if (e.target.id !== 'coRq' || !reemp) return;
    var pos = e.target.selectionStart; reemp.q = e.target.value; render();
    var n = byId('coRq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
  }
  function cambio(e) {
    if (e.target.closest && e.target.closest('#coForm')) { actualizarForm(); return; }
    if (editReglas && /^coEd/.test(e.target.id)) {
      var k = e.target.id, d = editReglas;
      if (k === 'coEdGSets') d.grupo.mejorDe = +e.target.value; else if (k === 'coEdGDec') d.grupo.decisivo = e.target.value;
      else if (k === 'coEdESets') d.elim.mejorDe = +e.target.value; else if (k === 'coEdEDec') d.elim.decisivo = e.target.value;
      render(); return;
    }
    var c = creando, id = e.target.id; if (!c) return;
    var n = regsForm().length, v = Math.max(+e.target.value || 0, 0);
    if (id === 'coFormato') c.formato = e.target.value;
    else if (id === 'coGrupos') { c.G = Math.max(v, 1); c.pp = Math.ceil(n / c.G); }
    else if (id === 'coPP') { c.pp = Math.max(v, 2); c.G = Math.max(1, Math.ceil(n / c.pp)); }
    else if (id === 'coAvanzan') c.avanzan = v;
    else if (id === 'coModo') c.modo = e.target.value;
    else if (id === 'coRgSets') { c.rg.mejorDe = +e.target.value; }
    else if (id === 'coRgDec') c.rg.decisivo = e.target.value;
    else if (id === 'coReSets') { c.re.mejorDe = +e.target.value; }
    else if (id === 'coReDec') c.re.decisivo = e.target.value;
    else if (e.target.dataset.coIns) { c.excl[e.target.dataset.coIns] = !e.target.checked; var m = regsForm().length; c.G = Math.max(1, Math.min(c.G, Math.floor(m / 2))); c.pp = Math.ceil(m / c.G); }
    else return;
    render();
  }

  window.Competencia = {
    conectar: function (a) { api = a; var r = byId('coCuadros'); if (r && !r._co) { r._co = true; r.addEventListener('click', click); r.addEventListener('change', cambio); r.addEventListener('input', entrada); } },
    iniciar: iniciar, limpiar: limpiar, render: render,
    resultado: resultado,
    partidos: function () { return partidos; }, cuadros: function () { return cuadros; }, lado: lado, personas: personas, guardable: guardable
  };
})();
