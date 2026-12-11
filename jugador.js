// App de jugadores de Court OS. Solo lectura: lee la copia que el organizador publica en publico/{código}.
(function () {
  'use strict';
  var M = window.CompetenciaMotor;
  var firebaseConfig = {
    apiKey: "AIzaSyBdKlceeV0RMyIajOlvvkKjKjsVBOtcF0I", authDomain: "courtos-e6762.firebaseapp.com", projectId: "courtos-e6762",
    storageBucket: "courtos-e6762.firebasestorage.app", messagingSenderId: "31452491361", appId: "1:31452491361:web:8196fcf96b1caed8cbc420"
  };
  var db = null, app = null;
  var S = { codigo: '', torneo: null, estado: 'inicio', cats: [], parejas: {}, cuadros: {}, partidos: [], prog: null,
    nav: 'torneo', tab: 'info', sub: 'partidos', catR: '', catP: '*', catI: '', dia: '', solo: false, yo: null, unsubs: [], cargo: {}, error: '' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(x) { return String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function $(s) { return document.querySelector(s); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }

  // ---------- nombres ----------
  function esBye(id) { return /^bye_/.test(id || ''); }
  function esPend(id) { return /^pend_/.test(id || ''); }
  function nombres(id) { if (esBye(id)) return ['Bye']; if (esPend(id)) return ['Pendiente']; var p = S.parejas[id]; return p ? p.nombres : ['—']; }
  function nombre(id) { return nombres(id).join(' + '); }
  function lado(m, l) { var id = m['reg' + l]; if (id) return nombre(id); if (m['bye' + l]) return 'Libre'; return m['etiqueta' + l] || 'Por definir'; }
  function esMia(id) { if (!S.yo || !id) return false; return nombres(id).some(function (n) { return norm(n) === S.yo.key; }); }
  function catNombre(id) { var c = S.cats.filter(function (x) { return x.id === id; })[0]; return c ? c.nombre : ''; }
  function dosLineas(id) { var n = nombres(id); return '<span class="nom2"><b>' + esc(n[0]) + '</b>' + (n[1] ? '<span>' + esc(n[1]) + '</span>' : '') + '</span>'; }

  // ---------- fechas (hora de Colombia) ----------
  function hoy() { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }); }
  function ahoraMin() { var p = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit' }).split(':'); return (+p[0]) * 60 + (+p[1]); }
  function diaTxt(d, corto) { return new Date(d + 'T12:00:00Z').toLocaleDateString('es-CO', corto ? { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' } : { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); }
  function fechaCorta(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }
  function hora12(h) { var p = h.split(':'), n = +p[0]; return (n % 12 || 12) + ':' + p[1] + ' ' + (n < 12 ? 'a. m.' : 'p. m.'); }
  function clave(m) { return m.dia && m.hora ? m.dia + ' ' + m.hora : '9999'; }
  function canchaNombre(id) { var c = S.prog && (S.prog.canchas || []).filter(function (x) { return x.id === id; })[0]; return c ? c.nombre : ''; }
  function decidido(m) { return m.estado === 'JUGADO' || m.estado === 'WO' || m.estado === 'RETIRO'; }
  function enVivo(m) { return !!m.vivo && !decidido(m); }
  function mia(m) { return esMia(m.regA) || esMia(m.regB); }
  function nombreRonda(m) { var f = (m.totalRondas || 1) - m.ronda; return f === 0 ? 'Final' : f === 1 ? 'Semifinal' : f === 2 ? 'Cuartos de final' : f === 3 ? 'Octavos de final' : 'Ronda ' + m.ronda; }
  function faseTxt(m) { return m.fase === 'grupo' ? 'Grupo ' + m.grupo : nombreRonda(m); }
  function faltaTxt(m) {
    if (!m.dia || !m.hora) return 'Aún sin horario';
    var h = hoy();
    if (m.dia === h) { var d = (+m.hora.slice(0, 2)) * 60 + (+m.hora.slice(3)) - ahoraMin(); if (d <= 0) return 'Hoy · ya te toca'; return 'Hoy · en ' + (d >= 60 ? Math.floor(d / 60) + ' h ' + (d % 60 ? d % 60 + ' min' : '') : d + ' min'); }
    var dias = Math.round((new Date(m.dia + 'T12:00:00Z') - new Date(h + 'T12:00:00Z')) / 86400000);
    return dias === 1 ? 'Mañana' : diaTxt(m.dia, true);
  }

  // ---------- datos ----------
  function leer(d) {
    var o = d.data(); o.id = d.id;
    if (o.sets) o.sets = o.sets.map(function (s) { return s.tb ? [s.a, s.b, 1] : [s.a, s.b]; });
    return o;
  }
  function cerrar() { S.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); S.unsubs = []; S.cargo = {}; }
  function abrir(codigo) {
    codigo = String(codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (codigo.length < 6) { S.error = 'Escribe el código completo del torneo.'; return render(); }
    cerrar(); S.codigo = codigo; S.estado = 'cargando'; S.error = ''; S.torneo = null; render();
    var r = db.collection('publico').doc(codigo);
    r.get().then(function (d) {
      if (!d.exists || d.data().activo === false) { S.estado = 'inicio'; S.error = 'No encontramos ese torneo. Revisa el código con el organizador.'; return render(); }
      S.torneo = d.data(); S.estado = 'torneo';
      var g = ls('cj_torneos') || []; g = g.filter(function (x) { return x.codigo !== codigo; }); g.unshift({ codigo: codigo, nombre: S.torneo.nombre, fechaInicio: S.torneo.fechaInicio || null, fechaFin: S.torneo.fechaFin || null }); ls('cj_torneos', g.slice(0, 12));
      S.yo = ls('cj_yo_' + codigo); S.nav = 'torneo'; S.tab = 'info'; S.sub = 'partidos'; S.catR = ''; S.catP = '*'; S.dia = ''; S.solo = false;
      try { history.replaceState(null, '', '?t=' + codigo); } catch (e) {}
      S.unsubs.push(r.onSnapshot(function (x) { if (x.exists) { S.torneo = x.data(); } else { S.estado = 'inicio'; S.error = 'El organizador dejó de publicar este torneo.'; cerrar(); } render(); }));
      var sub = function (nom, fn) { S.unsubs.push(r.collection(nom).onSnapshot(function (s) { fn(s); S.cargo[nom] = true; render(); }, function (e) { console.error(nom, e); })); };
      sub('categorias', function (s) { S.cats = s.docs.map(function (x) { var o = x.data(); o.id = x.id; return o; }).sort(function (a, b) { return a.orden - b.orden; }); });
      sub('parejas', function (s) { S.parejas = {}; s.docs.forEach(function (x) { S.parejas[x.id] = x.data(); }); });
      sub('cuadros', function (s) { S.cuadros = {}; s.docs.forEach(function (x) { var o = x.data(); o.id = x.id; S.cuadros[x.id] = o; }); });
      sub('partidos', function (s) { S.partidos = s.docs.map(leer); });
      sub('config', function (s) { S.prog = null; s.docs.forEach(function (x) { if (x.id === 'prog') S.prog = x.data(); }); });
    }).catch(function (e) { console.error(e); S.estado = 'inicio'; S.error = 'No se pudo cargar. Revisa tu conexión e inténtalo de nuevo.'; render(); });
  }

  // ---------- componentes ----------
  function setsStr(m) {
    if (!(m.sets || []).length && m.resumen) return m.resumen[0] + '-' + m.resumen[1];
    return (m.sets || []).map(function (s) { return s[0] + '-' + s[1]; }).join('  ');
  }
  function vivoStr(m) {
    var v = m.vivo || {}, s = (v.sets || []).map(function (x) { return x.a + '-' + x.b; }).join('  ');
    return s + (v.puntos ? (s ? '  ·  ' : '') + v.puntos.a + '-' + v.puntos.b : '');
  }
  function equipos(m) {
    var dec = decidido(m), gA = dec && m.ganador && m.ganador === m.regA, gB = dec && m.ganador && m.ganador === m.regB;
    var c = function (l, g) { var id = m['reg' + l]; return '<span class="' + (g ? 'gana ' : '') + (esMia(id) ? 'yo ' : '') + (!id || esBye(id) || esPend(id) ? 'vac' : '') + '">' + esc(lado(m, l)) + '</span>'; };
    return '<div class="eq">' + c('A', gA) + '<i>vs</i>' + c('B', gB) + '</div>';
  }
  function pie(m) {
    if (enVivo(m)) return '<div class="pie"><span class="pil vivo">EN VIVO</span><b>' + esc(vivoStr(m)) + '</b></div>';
    if (decidido(m)) return '<div class="pie"><span class="pil fin">' + (m.estado === 'WO' ? 'W.O.' : m.estado === 'RETIRO' ? 'RETIRO' : 'FINALIZADO') + '</span><b>' + esc(setsStr(m)) + '</b></div>';
    return '';
  }
  // Tarjeta de programación: cancha, hora grande, categoría y ronda, parejas.
  function tProg(m) {
    return '<div class="pg' + (mia(m) ? ' mio' : '') + (enVivo(m) ? ' live' : '') + '"><div class="pg-top">' + (m.canchaId ? '<span class="cch">' + esc(canchaNombre(m.canchaId)) + '</span>' : '<span class="cch off">Sin cancha</span>') + '<b class="hr">' + (m.hora ? esc(hora12(m.hora)) : 'Por definir') + '</b></div>' +
      '<div class="pg-cat">' + esc(catNombre(m.categoriaId)) + ' · ' + esc(faseTxt(m)) + '</div>' + equipos(m) + pie(m) + '</div>';
  }
  // Tarjeta de resultado: barra azul, parejas enfrentadas, estado y marcador.
  function tRes(m, o) {
    return '<div class="rs' + (mia(m) ? ' mio' : '') + (enVivo(m) ? ' live' : '') + '">' + (o && o.cat ? '<div class="pg-cat">' + esc(catNombre(m.categoriaId)) + ' · ' + esc(faseTxt(m)) + '</div>' : '') + equipos(m) + (pie(m) || '<div class="pie"><span class="pil por">' + (m.dia && m.hora ? esc(diaTxt(m.dia, true)) + ' · ' + esc(hora12(m.hora)) : 'POR JUGAR') + '</span></div>') + '</div>';
  }
  function chips(lista, activo, acc) {
    return '<div class="chips">' + lista.map(function (c) { return '<button class="chip' + (c[0] === activo ? ' on' : '') + '" data-j="' + acc + '" data-c="' + esc(c[0]) + '">' + esc(c[1]) + '</button>'; }).join('') + '</div>';
  }
  function catsChips(activo, acc, conTodas) { return chips((conTodas ? [['*', 'Todas']] : []).concat(S.cats.map(function (c) { return [c.id, c.nombre]; })), activo, acc); }

  // ---------- instalar ----------
  var avisoInst = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); avisoInst = e; render(); });
  function instalada() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function instalar() {
    if (instalada() || ls('cj_noinst')) return '';
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!avisoInst && !ios) return '';
    return '<div class="instala"><span class="ic">C</span><span class="tx">Instala la app<small>' + (avisoInst ? 'Ábrela como una app, sin buscar el enlace' : 'Toca Compartir y luego "Añadir a pantalla de inicio"') + '</small></span>' + (avisoInst ? '<button class="btn pri" data-j="instalar">Instalar</button>' : '') + '<button class="x" data-j="noinst" aria-label="Cerrar">×</button></div>';
  }

  // ---------- pantallas ----------
  function vistaInicio() {
    var g = ls('cj_torneos') || [];
    return '<div class="lista"><div class="hero"><img src="ts-logo.png" alt="TS Padel Tour"><h1>Tus torneos</h1><p>Partidos, horarios y resultados en tu celular.</p></div><div class="cuerpo">' + instalar() +
      (S.error ? '<div class="aviso">' + esc(S.error) + '</div>' : '') +
      '<div class="caja"><div class="et">Código del torneo</div><div class="campo"><input id="cod" maxlength="12" placeholder="K7M2QX4P" autocomplete="off" autocapitalize="characters"><button class="btn pri" data-j="abrir">Entrar</button></div></div>' +
      (g.length ? '<div class="et sep">Mis torneos</div>' + g.map(function (t) {
        return '<div class="tcard"><div class="pills"><span class="tag">Torneo</span></div><h2>' + esc(t.nombre) + '</h2>' + (t.fechaInicio ? '<div class="fecha">' + esc(fechaCorta(t.fechaInicio)) + (t.fechaFin && t.fechaFin !== t.fechaInicio ? ' - ' + esc(fechaCorta(t.fechaFin)) : '') + '</div>' : '') + '<div class="fila2"><span class="cod">' + esc(t.codigo) + '</span><button class="btn pri" data-j="abrir-g" data-c="' + esc(t.codigo) + '">Ver torneo</button></div></div>';
      }).join('') : '<div class="vacio"><b>Aún no has entrado a ningún torneo</b>Pide el código al organizador.</div>') + '</div></div>';
  }
  function icono(n) {
    var p = { torneos: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>', torneo: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>', perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>' }[n];
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  }
  function hayVivo() { return S.partidos.some(enVivo); }
  function vistaTorneo() {
    var t = S.torneo, tabs = [['info', 'Información'], ['inscritos', 'Inscritos'], ['prog', 'Programación'], ['result', 'Resultados']];
    var listo = S.cargo.partidos && S.cargo.parejas, cuerpo;
    if (!listo) cuerpo = '<div class="vacio">Cargando…</div>';
    else if (S.nav === 'perfil') cuerpo = vistaPerfil();
    else cuerpo = (S.tab === 'info' ? vistaInfo() : S.tab === 'inscritos' ? vistaInscritos() : S.tab === 'prog' ? vistaProg() : vistaResultados());
    return '<header class="bar"><button class="atras" data-j="nav" data-n="torneos" aria-label="Volver">' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 5l-7 7 7 7"/></svg></button><h1>' + esc(t.nombre) + '</h1><img src="ts-logo.png" alt=""></header>' +
      (S.nav === 'torneo' ? '<div class="pilltabs">' + tabs.map(function (x) { return '<button class="' + (S.tab === x[0] ? 'on' : '') + '" data-j="tab" data-t="' + x[0] + '">' + x[1] + (x[0] === 'result' && hayVivo() ? '<i class="pto"></i>' : '') + '</button>'; }).join('') + '</div>' : '') +
      '<div class="main">' + cuerpo + '</div>' +
      '<nav class="tabbar">' + [['torneos', 'Torneos'], ['torneo', 'Torneo'], ['perfil', 'Perfil']].map(function (x) { return '<button class="' + (S.nav === x[0] ? 'on' : '') + '" data-j="nav" data-n="' + x[0] + '">' + icono(x[0]) + x[1] + '</button>'; }).join('') + '</nav>';
  }

  function jugadoresLista() {
    var v = {}, r = [];
    Object.keys(S.parejas).forEach(function (id) { var p = S.parejas[id]; p.nombres.forEach(function (n) { var k = norm(n); if (!v[k]) { v[k] = { key: k, nombre: n, cats: {} }; r.push(v[k]); } v[k].cats[catNombre(p.categoriaId)] = 1; }); });
    return r.sort(function (a, b) { return a.nombre.localeCompare(b.nombre); });
  }
  function sugerencias(q) {
    var n = norm(q); if (!n) return '';
    var l = jugadoresLista().filter(function (j) { return j.key.indexOf(n) >= 0; }).slice(0, 8);
    return l.length ? l.map(function (j) { return '<button data-j="yo" data-k="' + esc(j.key) + '">' + esc(j.nombre) + '<small>' + esc(Object.keys(j.cats).join(', ')) + '</small></button>'; }).join('') : '<div class="vacio" style="padding:14px">No encontramos ese nombre.</div>';
  }

  function vistaInfo() {
    var t = S.torneo, vivos = S.partidos.filter(enVivo), np = Object.keys(S.parejas).length;
    var estado = vivos.length ? 'En juego' : S.partidos.length && S.partidos.every(function (m) { return decidido(m) || m.estado === 'BYE'; }) ? 'Finalizado' : 'En progreso';
    var h = '<div class="poster"><span class="tag">' + estado + '</span><h2>' + esc(t.nombre) + '</h2>' + (t.fechaInicio ? '<div class="fecha">' + esc(fechaCorta(t.fechaInicio)) + (t.fechaFin && t.fechaFin !== t.fechaInicio ? ' - ' + esc(fechaCorta(t.fechaFin)) : '') + '</div>' : '') + '<div class="datos"><span><b>' + np + '</b> parejas</span><span><b>' + S.cats.length + '</b> categorías</span></div></div>';
    var cats = S.yo ? jugadoresLista().filter(function (j) { return j.key === S.yo.key; })[0] : null;
    h += '<div class="estado"><div class="et2">Mi estado</div>' + (S.yo ? (cats ? 'Participas en ' + esc(Object.keys(cats.cats).join(', ')) + '.' : 'No apareces en este torneo.') : 'Entra a Perfil y escribe tu nombre para ver solo tus partidos.') + '</div>';
    if (vivos.length) h += '<div class="et sep">En juego ahora</div>' + vivos.map(function (m) { return tProg(m); }).join('');
    return h;
  }
  function vistaInscritos() {
    if (!S.cats.length) return '<div class="vacio"><b>Sin categorías todavía</b></div>';
    if (!S.catI || !S.cats.some(function (c) { return c.id === S.catI; })) S.catI = S.cats[0].id;
    var l = Object.keys(S.parejas).filter(function (id) { return S.parejas[id].categoriaId === S.catI; }).sort(function (a, b) { return nombre(a).localeCompare(nombre(b)); });
    return catsChips(S.catI, 'cat-i') + '<div class="cuenta">' + l.length + ' parejas</div>' + (l.map(function (id) { return '<div class="insc' + (esMia(id) ? ' mio' : '') + '">' + dosLineas(id) + '</div>'; }).join('') || '<div class="vacio"><b>Sin parejas</b></div>');
  }

  function diasConPartidos() { var v = {}; S.partidos.forEach(function (m) { if (m.dia && m.canchaId) v[m.dia] = 1; }); return Object.keys(v).sort(); }
  function vistaProg() {
    var dias = diasConPartidos();
    if (!dias.length) return '<div class="vacio"><b>Aún no hay horarios</b>Cuando el organizador programe los partidos, aparecerán aquí.</div>';
    if (!S.dia || dias.indexOf(S.dia) < 0) S.dia = dias.indexOf(hoy()) >= 0 ? hoy() : dias[0];
    var h = chips(dias.map(function (d) { return [d, diaTxt(d, true)]; }), S.dia, 'dia') + catsChips(S.catP, 'cat-p', true);
    if (S.yo) h += '<div class="chips"><button class="chip' + (S.solo ? ' on' : '') + '" data-j="solo">Solo mis partidos</button></div>';
    var l = S.partidos.filter(function (m) { return m.dia === S.dia && m.canchaId && m.estado !== 'BYE' && (S.catP === '*' || m.categoriaId === S.catP) && (!S.solo || mia(m)); })
      .sort(function (a, b) { return a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : canchaNombre(a.canchaId).localeCompare(canchaNombre(b.canchaId)); });
    h += '<div class="diah"><span class="pto2"></span><b>' + esc(diaTxt(S.dia)) + (S.dia === hoy() ? ' · Hoy' : '') + '</b><span>' + l.length + ' partidos</span></div>';
    return h + (l.map(tProg).join('') || '<div class="vacio"><b>No hay partidos</b></div>');
  }

  function entradasGrupo(g) { return g.regs.filter(function (id) { return !esBye(id); }).map(function (id, i) { return { id: id, orden: i }; }); }
  function vistaResultados() {
    if (!S.cats.length) return '<div class="vacio"><b>Sin categorías todavía</b></div>';
    if (!S.catR || !S.cats.some(function (c) { return c.id === S.catR; })) S.catR = S.cats[0].id;
    var subs = [['partidos', 'Partidos'], ['pos', 'Posiciones'], ['elim', 'Eliminatorias']];
    var h = '<div class="subtabs">' + subs.map(function (x) { return '<button class="' + (S.sub === x[0] ? 'on' : '') + '" data-j="sub" data-s="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' + catsChips(S.catR, 'cat');
    var delCat = S.partidos.filter(function (p) { return p.categoriaId === S.catR && p.estado !== 'BYE'; });
    if (S.sub === 'partidos') {
      var l = delCat.filter(function (m) { return decidido(m) || enVivo(m); }).sort(function (a, b) { return enVivo(a) !== enVivo(b) ? (enVivo(a) ? -1 : 1) : clave(a) < clave(b) ? 1 : -1; });
      return h + (l.map(function (m) { return tRes(m, { cat: true }); }).join('') || '<div class="vacio"><b>Aún no hay resultados</b>Aparecerán cuando se jueguen los partidos.</div>');
    }
    var cu = S.cuadros[S.catR];
    if (!cu) return h + '<div class="vacio"><b>El cuadro aún no está listo</b>El organizador lo publicará pronto.</div>';
    if (S.sub === 'pos') {
      if (cu.formato !== 'GRUPOS') return h + '<div class="vacio"><b>Esta categoría es eliminatoria directa</b>Mira la pestaña Eliminatorias.</div>';
      return h + cu.grupos.map(function (g) {
        var pg = delCat.filter(function (p) { return p.fase === 'grupo' && p.grupo === g.label; }), tabla = M.clasificar(entradasGrupo(g), pg);
        return '<div class="grupo"><h3>Grupo ' + esc(g.label) + '</h3><div class="pos"><div class="pos-cab"><span>#</span><span>Pareja</span><span>PJ</span><span>G-P</span><span>Sets</span></div>' +
          tabla.map(function (f) { return '<div class="pos-f' + (f.posicion <= cu.avanzan ? ' pasa' : '') + (esMia(f.id) ? ' yo' : '') + '"><span class="r">' + f.posicion + '</span>' + dosLineas(f.id) + '<span>' + f.pj + '</span><span>' + f.g + '-' + f.p + '</span><span>' + f.setsF + '-' + f.setsC + '</span></div>'; }).join('') + '</div></div>';
      }).join('');
    }
    var elim = delCat.filter(function (p) { return p.fase === 'elim'; }), rondas = {};
    elim.forEach(function (m) { (rondas[m.ronda] = rondas[m.ronda] || []).push(m); });
    if (!elim.length) return h + '<div class="vacio"><b>La eliminatoria aún no está lista</b></div>';
    return h + '<div class="llave">' + Object.keys(rondas).sort(function (a, b) { return a - b; }).map(function (r) {
      return '<div class="ronda"><h4>' + esc(nombreRonda(rondas[r][0])) + '</h4>' + rondas[r].sort(function (a, b) { return a.pos - b.pos; }).map(function (m) { return tRes(m); }).join('') + '</div>';
    }).join('') + '</div>';
  }

  function vistaPerfil() {
    if (!S.yo) return '<div class="caja"><div class="et2">¿Quién eres?</div><p class="mut">Escribe tu nombre o apellido para ver tu agenda.</p><input id="yoq" class="inp" autocomplete="off" placeholder="Tu nombre"><div class="sug" id="sug"></div></div>';
    var mios = S.partidos.filter(function (m) { return m.estado !== 'BYE' && mia(m); }).sort(function (a, b) { return clave(a) < clave(b) ? -1 : clave(a) > clave(b) ? 1 : 0; });
    var pend = mios.filter(function (m) { return !decidido(m); }), jug = mios.filter(decidido);
    var h = '<div class="perfil"><div class="avatar">' + esc(S.yo.nombre.charAt(0)) + '</div><div><h2>' + esc(S.yo.nombre) + '</h2><button class="link" data-j="yo-cambiar">No soy yo</button></div></div>';
    h += '<h3 class="h3">Mi agenda</h3>';
    var prox = pend.filter(function (m) { return m.regA && m.regB && !esBye(m.regA) && !esBye(m.regB) && !esPend(m.regA) && !esPend(m.regB); })[0];
    if (prox) h += '<div class="falta">' + esc(faltaTxt(prox)) + '</div>';
    h += pend.length ? pend.map(tProg).join('') : '<div class="vacio vacio-b">No tienes partidos programados por ahora.</div>';
    h += '<h3 class="h3">Mi historial</h3>';
    h += jug.length ? jug.reverse().map(function (m) { return tRes(m, { cat: true }); }).join('') : '<div class="vacio vacio-b">Aún no has jugado partidos.</div>';
    return h;
  }

  // ---------- render y eventos ----------
  function render() {
    var el = $('#app'); if (!el) return;
    var y = window.pageYOffset, foco = document.activeElement && document.activeElement.id;
    var val = foco ? document.activeElement.value : null, pos = foco && document.activeElement.selectionStart;
    el.innerHTML = S.estado === 'cargando' ? '<div class="vacio" style="margin-top:30vh">Cargando torneo…</div>' : S.estado === 'torneo' ? vistaTorneo() : vistaInicio();
    if (foco && $('#' + foco)) { var n = $('#' + foco); if (val != null) n.value = val; n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} }
    if (y) window.scrollTo(0, y);
  }
  function click(e) {
    var b = e.target.closest('[data-j]'); if (!b) return; var a = b.dataset.j;
    if (a === 'instalar') { if (avisoInst) { avisoInst.prompt(); avisoInst = null; render(); } }
    else if (a === 'noinst') { ls('cj_noinst', 1); render(); }
    else if (a === 'abrir') abrir(($('#cod') || {}).value);
    else if (a === 'abrir-g') abrir(b.dataset.c);
    else if (a === 'nav') {
      if (b.dataset.n === 'torneos') { cerrar(); S.estado = 'inicio'; S.error = ''; try { history.replaceState(null, '', location.pathname); } catch (x) {} }
      else S.nav = b.dataset.n;
      window.scrollTo(0, 0); render();
    }
    else if (a === 'tab') { S.tab = b.dataset.t; S.nav = 'torneo'; window.scrollTo(0, 0); render(); }
    else if (a === 'sub') { S.sub = b.dataset.s; render(); }
    else if (a === 'cat') { S.catR = b.dataset.c; render(); }
    else if (a === 'cat-p') { S.catP = b.dataset.c; render(); }
    else if (a === 'cat-i') { S.catI = b.dataset.c; render(); }
    else if (a === 'dia') { S.dia = b.dataset.c; render(); }
    else if (a === 'solo') { S.solo = !S.solo; render(); }
    else if (a === 'yo') { var j = jugadoresLista().filter(function (x) { return x.key === b.dataset.k; })[0]; if (j) { S.yo = { key: j.key, nombre: j.nombre }; ls('cj_yo_' + S.codigo, S.yo); render(); } }
    else if (a === 'yo-cambiar') { S.yo = null; ls('cj_yo_' + S.codigo, null); render(); }
  }
  function entrada(e) { if (e.target.id === 'yoq') { var s = $('#sug'); if (s) s.innerHTML = sugerencias(e.target.value); } }
  function teclas(e) { if (e.key === 'Enter' && e.target.id === 'cod') abrir(e.target.value); }

  function iniciar() {
    if (typeof firebase === 'undefined') { $('#app').innerHTML = '<div class="vacio" style="margin-top:30vh"><b>Sin conexión</b>Conéctate a internet para abrir el torneo.</div>'; return; }
    app = firebase.initializeApp(firebaseConfig); db = firebase.firestore();
    var root = $('#app'); root.addEventListener('click', click); root.addEventListener('input', entrada); root.addEventListener('keydown', teclas);
    var t = (location.search.match(/[?&]t=([A-Za-z0-9]+)/) || [])[1];
    if (t) abrir(t); else render();
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  window.CourtOSJugador = { iniciar: iniciar, estado: S, abrir: abrir };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
