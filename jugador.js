// App de jugadores de Court OS. Solo lectura: lee la copia que el organizador publica en publico/{código}.
(function () {
  'use strict';
  var M = window.CompetenciaMotor;
  var firebaseConfig = {
    apiKey: "AIzaSyBdKlceeV0RMyIajOlvvkKjKjsVBOtcF0I", authDomain: "courtos-e6762.firebaseapp.com", projectId: "courtos-e6762",
    storageBucket: "courtos-e6762.firebasestorage.app", messagingSenderId: "31452491361", appId: "1:31452491361:web:8196fcf96b1caed8cbc420"
  };
  var TONOS = ['#2A5D95', '#191919', '#C4554D', '#2F7C31', '#9F6702', '#43413C', '#4F86C6', '#787569'];
  var db = null, app = null, auth = null;
  var S = { codigo: '', torneo: null, estado: 'inicio', lista: null, q: '', f: '*', modal: false, perfil: ls('cj_perfil'), cats: [], parejas: {}, cuadros: {}, partidos: [], prog: null, web: null,
    nav: 'info', seg: 'vivo', sub: 'pos', catR: '', catP: '*', catI: '', dia: '', solo: false, yo: null, unsubs: [], cargo: {}, error: '', user: null, cuenta: null, vinc: null, am: null, pago: null, sol: [], unSol: null, ins: null };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(x) { return String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function $(s) { return document.querySelector(s); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }

  // ---------- nombres ----------
  function esBye(id) { return /^bye_/.test(id || ''); }
  function esPend(id) { return /^pend_/.test(id || ''); }
  function nombres(id) { if (esBye(id)) return ['Bye']; if (esPend(id)) return ['Pendiente']; var p = S.parejas[id]; return p ? p.nombres : ['—']; }
  function nombre(id) { return nombres(id).join(' / '); }
  function lado(m, l) { var id = m['reg' + l]; if (id) return nombre(id); if (m['bye' + l]) return 'Libre'; return m['etiqueta' + l] || 'Por definir'; }
  function esMia(id) { if (!S.yo || !id) return false; return nombres(id).some(function (n) { return norm(n) === S.yo.key; }); }
  function catNombre(id) { var c = S.cats.filter(function (x) { return x.id === id; })[0]; return c ? c.nombre : ''; }
  function tono(t) { var h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return TONOS[h % TONOS.length]; }
  // Círculos con la inicial de cada jugador de la pareja.
  function circulos(m, l) {
    var id = m['reg' + l];
    if (!id || esBye(id) || esPend(id)) return '<div class="pa"><span class="vac">?</span></div>';
    return '<div class="pa">' + nombres(id).map(function (n) { return '<span style="background:' + tono(norm(n)) + '">' + esc(String(n).charAt(0).toUpperCase()) + '</span>'; }).join('') + '</div>';
  }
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
  function reprog(m) { return !!m.reprog && !decidido(m); }
  function chipRep(m) { return reprog(m) ? '<span class="rep">Reprogramado</span>' : ''; }
  function faltaTxt(m) {
    if (!m.dia || !m.hora) return 'Aún sin horario';
    var h = hoy();
    if (m.dia === h) { var d = (+m.hora.slice(0, 2)) * 60 + (+m.hora.slice(3)) - ahoraMin(); if (d <= 0) return 'Hoy'; return 'Hoy · en ' + (d >= 60 ? Math.floor(d / 60) + ' h ' + (d % 60 ? d % 60 + ' min' : '') : d + ' min'); }
    var dias = Math.round((new Date(m.dia + 'T12:00:00Z') - new Date(h + 'T12:00:00Z')) / 86400000);
    return dias === 1 ? 'Mañana' : diaTxt(m.dia, true);
  }

  // ---------- datos ----------
  function leer(d) {
    var o = d.data(); o.id = d.id;
    if (o.sets) o.sets = o.sets.map(function (s) { return s.tb ? [s.a, s.b, 1] : [s.a, s.b]; });
    return o;
  }
  function cerrar() { S.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); S.unsubs = []; S.cargo = {}; if (S.unSol) { S.unSol(); S.unSol = null; } S.sol = []; S.pago = null; S.ins = null; }
  function abrir(codigo) {
    codigo = String(codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (codigo.length < 6) { S.error = 'Escribe el código completo del torneo.'; return render(); }
    cerrar(); S.codigo = codigo; S.estado = 'cargando'; S.error = ''; S.torneo = null; S.web = null; S.pago = null; render();
    var r = db.collection('publico').doc(codigo);
    r.get().then(function (d) {
      if (!d.exists || d.data().activo === false) { S.estado = 'inicio'; S.error = 'No encontramos ese torneo. Revisa el código con el organizador.'; return render(); }
      S.torneo = d.data(); S.estado = 'torneo';
      var g = ls('cj_torneos') || []; g = g.filter(function (x) { return x.codigo !== codigo; }); g.unshift({ codigo: codigo, nombre: S.torneo.nombre, fechaInicio: S.torneo.fechaInicio || null, fechaFin: S.torneo.fechaFin || null }); ls('cj_torneos', g.slice(0, 12));
      S.yo = S.user ? (S.vinc || {})[codigo] || null : ls('cj_yo_' + codigo); S.vincPend = false; S.nav = 'info'; S.seg = 'vivo'; S.sub = 'pos'; S.catR = ''; S.catP = '*'; S.dia = ''; S.solo = false; escucharSol();
      try { history.replaceState(null, '', '?t=' + codigo); } catch (e) {}
      S.unsubs.push(r.onSnapshot(function (x) { if (x.exists) { S.torneo = x.data(); } else { S.estado = 'inicio'; S.error = 'El organizador dejó de publicar este torneo.'; cerrar(); } render(); }));
      var sub = function (nom, fn) { S.unsubs.push(r.collection(nom).onSnapshot(function (s) { fn(s); S.cargo[nom] = true; render(); }, function (e) { console.error(nom, e); })); };
      sub('categorias', function (s) { S.cats = s.docs.map(function (x) { var o = x.data(); o.id = x.id; return o; }).sort(function (a, b) { return a.orden - b.orden; }); });
      sub('parejas', function (s) { S.parejas = {}; s.docs.forEach(function (x) { S.parejas[x.id] = x.data(); }); });
      sub('cuadros', function (s) { S.cuadros = {}; s.docs.forEach(function (x) { var o = x.data(); o.id = x.id; S.cuadros[x.id] = o; }); });
      sub('partidos', function (s) { S.partidos = s.docs.map(leer); });
      sub('config', function (s) { S.prog = null; S.web = null; S.pago = null; s.docs.forEach(function (x) { if (x.id === 'prog') S.prog = x.data(); if (x.id === 'web') S.web = x.data(); if (x.id === 'pago') S.pago = x.data(); }); });
    }).catch(function (e) { console.error(e); S.estado = 'inicio'; S.error = 'No se pudo cargar. Revisa tu conexión e inténtalo de nuevo.'; render(); });
  }

  // ---------- componentes ----------
  function setsGanados(m) {
    if (!(m.sets || []).length && m.resumen) return [m.resumen[0], m.resumen[1]];
    var a = 0, b = 0; (m.sets || []).forEach(function (s) { if (s[0] > s[1]) a++; else if (s[1] > s[0]) b++; }); return [a, b];
  }
  function detalle(m) { return (m.sets || []).map(function (s) { return s[0] + '-' + s[1]; }).join('  '); }
  function centro(m) {
    if (enVivo(m)) {
      var v = m.vivo || {}, sets = (v.sets || []).map(function (x) { return x.a + '-' + x.b; }).join('  ');
      return '<div class="n l">' + esc(sets || '0-0') + '</div>' + (v.puntos ? '<small>' + esc(v.puntos.a + ' - ' + v.puntos.b) + '</small>' : '');
    }
    if (decidido(m)) { var g = setsGanados(m); return '<div class="n">' + g[0] + ' - ' + g[1] + '</div><small>' + esc(m.estado === 'WO' ? 'W.O.' : m.estado === 'RETIRO' ? 'Retiro' : detalle(m)) + '</small>'; }
    return '<div class="vs">VS</div>';
  }
  function estadoTxt(m) { return enVivo(m) ? '<span class="st live">EN VIVO</span>' : decidido(m) ? '<span class="st">FINALIZADO</span>' : '<span class="st por">POR JUGAR</span>'; }
  function tMatch(m, o) {
    var dec = decidido(m), gA = dec && m.ganador && m.ganador === m.regA, gB = dec && m.ganador && m.ganador === m.regB;
    var cuando = m.dia && m.hora ? esc(diaTxt(m.dia, true)) + ' · ' + esc(hora12(m.hora)) : 'Horario por definir';
    var lado2 = function (l, g) { return '<div class="eq' + (g ? ' w' : '') + (esMia(m['reg' + l]) ? ' yo' : '') + '">' + circulos(m, l) + '<b>' + esc(lado(m, l)) + '</b></div>'; };
    return '<div class="m' + (mia(m) ? ' mine' : '') + (enVivo(m) ? ' live' : '') + '"><div class="mh"><span>' + cuando + '</span>' + estadoTxt(m) + '</div>' +
      '<div class="mb">' + lado2('A', gA) + '<div class="sc">' + centro(m) + '</div>' + lado2('B', gB) + '</div>' +
      '<div class="mf">' + (m.canchaId ? '<span class="cn"><i></i>' + esc(canchaNombre(m.canchaId)) + '</span>' : '<span class="cn off">Sin cancha</span>') + '<span class="tags"><em>' + esc(catNombre(m.categoriaId)) + '</em><em>' + esc(faseTxt(m)) + '</em></span></div></div>';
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
  // ---------- lista pública de torneos ----------
  function cargarLista() {
    if (S.unL) return;
    S.unL = db.collection('publico').onSnapshot(function (sn) {
      S.lista = sn.docs.map(function (d) { var o = d.data(); o.codigo = d.id; return o; }).filter(function (o) { return o.activo !== false; });
      if (S.estado === 'inicio') render();
    }, function (e) { console.error('publico', e); S.lista = []; S.error = S.error || 'No se pudo cargar la lista de torneos.'; if (S.estado === 'inicio') render(); });
  }
  function fase(t) { var h = hoy(); if (t.fechaFin && t.fechaFin < h) return 2; if (t.fechaInicio && t.fechaInicio > h) return 1; return t.fechaInicio ? 0 : 1; }
  var PALETAS = [['#2A5D95', '#4F86C6'], ['#191919', '#43413C'], ['#2F7C31', '#5DA05E'], ['#9F6702', '#E8A317'], ['#C4554D', '#E07B5F'], ['#2A5D95', '#191919']];
  function paleta(n) { var h = 0; for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; return PALETAS[h % PALETAS.length]; }
  var LINEAS = '<svg class="lin" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="14" y="10" width="172" height="100" rx="3"/><path d="M100 10v100M14 60h172M44 10v100M156 10v100"/><circle cx="150" cy="34" r="9" fill="currentColor" stroke="none"/></svg>';
  function etq(t) { var f = fase(t); return '<span class="fb f' + f + '">' + (f === 0 ? '<i></i>' : '') + ['En curso', 'Próximo', 'Finalizado'][f] + '</span>'; }
  function nombreL(t) { return t.titulo || t.nombre; }
  function fondoT(t, fuerte) {
    var par = t.color != null && PALETAS[t.color] ? PALETAS[t.color] : paleta(t.nombre);
    return t.miniatura ? 'linear-gradient(rgba(0,0,0,' + (fuerte ? '.35' : '.12') + '),rgba(0,0,0,' + (fuerte ? '.65' : '.3') + ')),url(' + t.miniatura + ')' : 'linear-gradient(135deg,' + par[0] + ',' + par[1] + ')';
  }
  function tarjetaT(t) {
    return '<button class="tc2" data-j="abrir-g" data-c="' + esc(t.codigo) + '"><span class="cov" style="background:' + fondoT(t) + ';background-size:cover;background-position:center">' + (t.miniatura ? '' : LINEAS) + etq(t) + '</span><span class="tb"><b>' + esc(nombreL(t)) + '</b><small>' + (t.fechaInicio ? esc(fechasTxt(t)) : 'Fecha por definir') + (t.ciudad ? ' · ' + esc(t.ciudad) : '') + '</small><span class="go">Ver torneo <em>→</em></span></span></button>';
  }
  function destacado(t) {
    return '<button class="dest" data-j="abrir-g" data-c="' + esc(t.codigo) + '" style="' + (t.miniatura ? 'background:' + fondoT(t, true) + ';background-size:cover;background-position:center' : '') + '">' + (t.miniatura ? '' : LINEAS) + '<span class="di"><span class="fb f0 on"><i></i>En curso ahora</span><b>' + esc(nombreL(t)) + '</b><small>' + esc(fechasTxt(t)) + (t.ciudad ? ' · ' + esc(t.ciudad) : '') + '</small><span class="cta">Ver cuadros y marcadores <em>→</em></span></span></button>';
  }
  function listaT() {
    if (!S.lista) return '<div class="vacio">Cargando torneos…</div>';
    var q = norm(S.q || ''), l = S.lista.filter(function (t) { return (!q || norm(nombreL(t)).indexOf(q) >= 0) && (S.f === '*' || fase(t) === +S.f); });
    if (!l.length) return '<div class="vacio"><b>' + (S.lista.length ? 'No encontramos ese torneo' : 'Aún no hay torneos publicados') + '</b></div>';
    var ord = function (x, f) { return x.sort(function (a, b) { var A = a.fechaInicio || '9', B = b.fechaInicio || '9'; return f === 2 ? (A < B ? 1 : -1) : (A < B ? -1 : 1); }); };
    var h = '', vivos = ord(l.filter(function (t) { return fase(t) === 0; }), 0);
    var sg = ls('cj_sigo') || [], mios2 = !q && S.f === '*' ? S.lista.filter(function (t) { return sg.indexOf(t.codigo) >= 0; }) : [];
    if (mios2.length) h += '<div class="vt" style="margin-top:30px">Siguiendo <span class="n">' + mios2.length + '</span></div><div class="tgrid2">' + mios2.map(tarjetaT).join('') + '</div>';
    if (S.f === '*' && !q && vivos.length) h += destacado(vivos[0]);
    [['En curso', 0], ['Próximos', 1], ['Finalizados', 2]].forEach(function (g) {
      var x = ord(l.filter(function (t) { return fase(t) === g[1]; }), g[1]);
      if (g[1] === 0 && S.f === '*' && !q && vivos.length) x = x.slice(1);
      if (x.length) h += '<div class="vt">' + g[0] + ' <span class="n">' + l.filter(function (t) { return fase(t) === g[1]; }).length + '</span></div><div class="tgrid2">' + x.map(tarjetaT).join('') + '</div>';
    });
    return h;
  }
  var LUPA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
  function vistaEntrada() {
    var fil = [['*', 'Todos'], ['0', 'En curso'], ['1', 'Próximos'], ['2', 'Finalizados']];
    return '<header class="site"><div class="wrap"><span class="marca"><span class="wm">Court<span class="os">OS</span></span></span><span class="sp"></span>' + acciones() + '</div></header>' +
      '<section class="hh"><div class="wrap hh-in"><div class="hh-t"><div class="fch">Pádel</div><h1>Todos los torneos.<br><span>En vivo.</span></h1><p class="sub">Cuadros, horarios y marcadores de cada torneo.</p>' +
      '<label class="busca">' + LUPA + '<input id="tq" autocomplete="off" placeholder="Buscar torneo" value="' + esc(S.q || '') + '"></label>' +
      '<div class="fil">' + fil.map(function (x) { return '<button class="chip' + (S.f === x[0] ? ' on' : '') + '" data-j="ftor" data-c="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="hh-art" aria-hidden="true">' + LINEAS + '<span class="bola b1"></span><span class="bola b2"></span></div></div></section>' +
      '<main class="wrap" style="padding-bottom:60px">' + instalar() + (S.error ? '<div class="aviso">' + esc(S.error) + '</div>' : '') + '<div id="tl">' + listaT() + '</div></main>' +
      '<footer class="foot"><div class="wrap"><span class="marca"><span class="wm">Court<span class="os">OS</span></span></span><span>Resultados de torneos de pádel · <a href="/admin">Administrar torneos</a></span></div></footer>';
  }
  function icono(n) {
    var p = { inicio: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', partidos: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>', cuadros: '<path d="M3 5h5v5H3zM3 14h5v5H3zM16 9.5h5v5h-5z"/><path d="M8 7.5h3v9H8M11 12h5"/>', perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>' }[n];
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  }
  function hayVivo() { return S.partidos.some(enVivo); }
  function tituloT(t) { return (S.web && S.web.titulo) || (t && (t.titulo || t.nombre)) || ''; }
  function fechasTxt(t) { if (!t.fechaInicio) return ''; return t.fechaFin && t.fechaFin !== t.fechaInicio ? fechaCorta(t.fechaInicio) + ' – ' + fechaCorta(t.fechaFin) : fechaCorta(t.fechaInicio); }
  function stat(n, t) { return '<div><b>' + n + '</b><small>' + t + '</small></div>'; }
  function sigo(c) { return (ls('cj_sigo') || []).indexOf(c) >= 0; }
  function vistaTorneo() {
    var t = S.torneo, listo = S.cargo.partidos && S.cargo.parejas, cuerpo;
    if (listo && !S.yo && S.perfil) vincular();
    if (listo && S.yo) guardarStats();
    var reales = S.partidos.filter(function (m) { return m.estado !== 'BYE'; });
    if (!listo) cuerpo = '<div class="vacio">Cargando…</div>';
    else cuerpo = ({ info: vistaInfo, cuadros: vistaCuadros, prog: vistaProg, partidos: vistaPartidos, jugadores: vistaJugadores, perfil: vistaPerfil }[S.nav] || vistaInfo)();
    var tabs = [['info', 'Información'], ['cuadros', 'Cuadros'], ['prog', 'Programación'], ['partidos', 'Partidos'], ['jugadores', 'Jugadores'], ['perfil', 'Mis partidos']];
    var vivos = S.partidos.filter(enVivo).length, conLat = ['info', 'jugadores', 'perfil'].indexOf(S.nav) >= 0;
    var portada = S.web && S.web.portada, par = paleta(t.nombre), col = S.web && S.web.color != null ? PALETAS[S.web.color] || par : par;
    return '<header class="site"><div class="wrap"><button class="marca" data-j="nav" data-n="torneos"><span class="wm">Court<span class="os">OS</span></span></button><span class="sp"></span>' +
      acciones() + '</div></header>' +
      '<section class="hero cover" style="background-image:' + (portada ? 'linear-gradient(rgba(0,0,0,.4),rgba(0,0,0,.7)),url(' + portada + ')' : 'linear-gradient(135deg,' + col[0] + ',' + col[1] + ')') + '"><div class="wrap"><div class="fch">' + esc(fechasTxt(t)) + (S.web && S.web.ciudad ? ' · ' + esc(S.web.ciudad) : '') + '</div><h1>' + esc(tituloT(t)) + '</h1>' +
      '<div class="hacts"><button class="hbtn' + (sigo(S.codigo) ? ' on' : '') + '" data-j="seguir">' + (sigo(S.codigo) ? '★ Siguiendo' : '☆ Seguir') + '</button><button class="hbtn" data-j="compartir">' + (S.copiado ? 'Enlace copiado' : 'Compartir') + '</button></div>' +
      '<div class="hstats">' + stat(Object.keys(S.parejas).length, 'Parejas') + stat(S.cats.length, 'Categorías') + stat(reales.filter(decidido).length + '/' + reales.length, 'Partidos jugados') + (vivos ? stat(vivos, 'En vivo') : '') + '</div></div></section>' +
      '<nav class="tabs"><div class="wrap">' + tabs.map(function (x) { return '<button class="' + (S.nav === x[0] ? 'on' : '') + '" data-j="nav" data-n="' + x[0] + '">' + x[1] + (x[0] === 'partidos' && vivos ? '<i></i>' : '') + '</button>'; }).join('') + '</div></nav>' +
      '<main class="wrap cols' + (conLat ? '' : ' solo') + '"><div class="cmain">' + cuerpo + '</div>' + (listo && conLat ? '<aside class="cside">' + lateral() + '</aside>' : '') + '</main>';
  }
  function cabecera(titulo) { return '<h2 class="vt">' + titulo + '</h2>'; }

  function acciones() { return '<a class="adm-b" href="/admin"><span class="l">Administrar</span><span class="c">Admin</span></a>' + botonPerfil(); }
  // ---------- estadísticas del jugador ----------
  var sigStats = {};
  function statsTorneo() {
    var jug = mios().filter(decidido).sort(function (a, b) { return clave(a) < clave(b) ? -1 : 1; });
    var r = { codigo: S.codigo, nombre: tituloT(S.torneo), fechaInicio: S.torneo.fechaInicio || null, fechaFin: S.torneo.fechaFin || null, jugados: jug.length, ganados: 0, setsG: 0, setsP: 0, gamesG: 0, gamesP: 0, res: [] };
    jug.forEach(function (m) {
      var yoA = esMia(m.regA), gan = !!(m.ganador && (m.ganador === m.regA ? yoA : !yoA)), txt = [], gG = 0, gP = 0;
      if (gan) r.ganados++;
      (m.sets || []).forEach(function (x) { var a = yoA ? x[0] : x[1], b = yoA ? x[1] : x[0]; txt.push(a + '-' + b); if (a > b) r.setsG++; else if (b > a) r.setsP++; if (!x[2]) { r.gamesG += a; r.gamesP += b; gG += a; gP += b; } });
      r.res.push({ k: clave(m), rival: lado(m, yoA ? 'B' : 'A'), gano: gan, sets: m.estado === 'WO' ? 'W.O.' : m.estado === 'RETIRO' ? 'Retiro' : txt.join(' '), cat: catNombre(m.categoriaId), gG: gG, gP: gP });
    });
    return r;
  }
  function guardarStats() {
    var r = statsTorneo(), j = JSON.stringify(r);
    if (sigStats[S.codigo] === j) return; sigStats[S.codigo] = j; ls('cj_stats_' + S.codigo, r);
    if (S.user && S.cuenta) { var u = {}; u['stats.' + S.codigo] = r; ref().update(u).catch(function () { var v = {}; v[S.codigo] = r; ref().set({ stats: v }, { merge: true }).catch(function () {}); }); }
  }
  function statsGlobal() {
    var g = { torneos: [], jugados: 0, ganados: 0, setsG: 0, setsP: 0, res: [], racha: 0 };
    var lista = S.user && S.cuenta ? Object.keys(S.cuenta.stats || {}).map(function (c) { return { codigo: c, nube: S.cuenta.stats[c] }; }) : (ls('cj_torneos') || []);
    lista.forEach(function (t) {
      var x = t.nube || ls('cj_stats_' + t.codigo); if (!x || !x.jugados) return;
      g.torneos.push(x); g.jugados += x.jugados; g.ganados += x.ganados; g.setsG += x.setsG; g.setsP += x.setsP;
      x.res.forEach(function (m) { g.res.push({ k: m.k, rival: m.rival, gano: m.gano, sets: m.sets, torneo: x.nombre, codigo: x.codigo, cat: m.cat, gG: m.gG, gP: m.gP }); });
    });
    g.res.sort(function (a, b) { return a.k < b.k ? 1 : -1; });
    g.gamesG = 0; g.gamesP = 0; g.torneos.forEach(function (x) { g.gamesG += x.gamesG; g.gamesP += x.gamesP; });
    for (var i = 0; i < g.res.length; i++) { if (g.res[i].gano) g.racha++; else break; }
    return g;
  }
  function vistaPerfilG() {
    var p = S.perfil, g = statsGlobal(), ef = g.jugados ? Math.round(g.ganados * 100 / g.jugados) : 0;
    var h = '<header class="site"><div class="wrap"><button class="marca" data-j="nav" data-n="torneos"><span class="wm">Court<span class="os">OS</span></span></button><span class="sp"></span>' + (S.torneo && S.codigo ? '<button class="adm-b" data-j="volver-torneo">Volver al torneo</button>' : '') + '<a class="adm-b" href="/admin"><span class="l">Administrar</span><span class="c">Admin</span></a></div></header>';
    h += '<section class="hero pj"><div class="wrap"><div class="av-g">' + esc(p.nombre.charAt(0).toUpperCase()) + '</div><div class="pj-t"><div class="fch">Mi perfil</div><h1>' + esc(p.nombre) + '</h1>' +
      '<div class="pj-chips">' + [p.ciudad, p.deporte === 'padel' ? 'Pádel' : p.deporte === 'tenis' ? 'Tenis' : p.deporte === 'ambos' ? 'Pádel y tenis' : '', p.pos, p.mano].filter(Boolean).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '<button data-j="perfil-editar">Editar perfil</button></div></div></div></section>';
    h += '<main class="wrap" style="padding:26px 24px 70px">';
    var rk = ranking(g, p);
    h += '<div class="nvl"><div class="nvl-a"><small>Nivel estadístico</small><b>' + rk.nombre + '</b><span class="nvl-i">' + (rk.prov ? 'Provisional · ' + rk.n + (rk.n === 1 ? ' partido' : ' partidos') + ' de 5' : 'Índice ' + rk.r) + '</span></div>' +
      '<div class="nvl-b"><div class="nvl-bar"><i style="width:' + Math.round(rk.frac * 100) + '%"></i></div><div class="nvl-l"><span>' + (rk.idx > 0 ? CATS6[rk.idx - 1] : '') + '</span><span>' + (rk.idx < 5 ? CATS6[rk.idx + 1] : '') + '</span></div>' +
      '<div class="nvl-n">Declarado: <b>' + rk.decl + '</b>' + (rk.cambio > 0 ? ' · <em class="up">subiste ' + rk.cambio + (rk.cambio === 1 ? ' categoría' : ' categorías') + '</em>' : rk.cambio < 0 ? ' · <em class="dn">bajaste ' + (-rk.cambio) + (rk.cambio === -1 ? ' categoría' : ' categorías') + '</em>' : '') + '</div></div>' + (rk.n > 1 ? '<div class="nvl-c">' + sparkline(rk.hist) + '</div>' : '') + '</div>';
    h += '<div class="kpis">' + [[g.torneos.length, 'Torneos'], [g.jugados, 'Partidos'], [g.ganados, 'Victorias'], [ef + '%', 'Efectividad'], [g.racha, 'Racha actual'], [g.setsG + '-' + g.setsP, 'Sets'], [g.gamesG + '-' + g.gamesP, 'Games']].map(function (k) { return '<div><b>' + k[0] + '</b><small>' + k[1] + '</small></div>'; }).join('') + '</div>';
    if (!g.jugados) h += '<div class="vacio vacio-b" style="margin-top:22px">Entra a un torneo donde juegues y tus estadísticas aparecen aquí.</div>';
    else {
      h += '<div class="vt" style="margin-top:34px">Mis torneos</div><div class="tgrid2">' + g.torneos.map(function (x) {
        var pr = paleta(x.nombre);
        return '<button class="tc2" data-j="abrir-g" data-c="' + esc(x.codigo) + '"><span class="cov" style="height:78px;background:linear-gradient(135deg,' + pr[0] + ',' + pr[1] + ')">' + LINEAS + '</span><span class="tb"><b>' + esc(x.nombre) + '</b><small>' + x.ganados + ' victorias de ' + x.jugados + ' partidos</small><span class="go">Ver torneo <em>→</em></span></span></button>';
      }).join('') + '</div>';
      h += '<div class="vt" style="margin-top:34px">Últimos resultados</div><div class="rl">' + g.res.slice(0, 10).map(function (m) {
        return '<div class="rr ' + (m.gano ? 'g' : 'p') + '"><span class="rb">' + (m.gano ? 'G' : 'P') + '</span><span class="rt"><b>' + esc(m.rival) + '</b><small>' + esc(m.torneo) + '</small></span><span class="rs">' + esc(m.sets) + '</span></div>';
      }).join('') + '</div>';
    }
    return h + '</main>' + piePag();
  }
  function piePag() { return '<footer class="foot"><div class="wrap"><span class="marca"><span class="wm">Court<span class="os">OS</span></span></span><span>Resultados de torneos de pádel · <a href="/admin">Administrar torneos</a></span></div></footer>'; }
  function botonPerfil() {
    return S.perfil ? '<button class="yo-b" data-j="perfil-abrir"><span>' + esc(S.perfil.nombre.charAt(0).toUpperCase()) + '</span>' + esc(S.perfil.nombre.split(' ')[0]) + '</button>' : '<button class="yo-b crear" data-j="perfil-abrir">' + (conCuenta() ? 'Entrar' : 'Crear perfil') + '</button>';
  }
  // ---------- avisos al celular ----------
  function puedeAvisos() { return !!(window.AVISOS_LLAVE && navigator.serviceWorker && window.PushManager && window.Notification); }
  function iphoneSinInstalar() { return /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone; }
  function botonAvisos() {
    if (!S.torneo || !conCuenta() || (!puedeAvisos() && !iphoneSinInstalar())) return '';
    if (S.user && ls('cj_avisos_' + S.codigo) === S.user.uid && (window.demoAviso || (window.Notification && Notification.permission === 'granted'))) return '<div class="avisos on">Avisos activados ✓</div>';
    return '<button class="avisos" data-j="avisos">Activar avisos</button>' + (S.avisoErr ? '<p class="mut">' + esc(S.avisoErr) + '</p>' : '');
  }
  function bytes(b64) { var t = atob((b64 + '==='.slice((b64.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; }
  function activarAvisos() {
    if (window.demoAviso) { ls('cj_avisos_' + S.codigo, S.user ? S.user.uid : 'demo'); window.demoAviso('Avisos activados', 'Así te van a llegar.'); return render(); }
    if (!puedeAvisos()) { S.avisoErr = 'En iPhone, primero agrega la app a tu pantalla de inicio.'; return render(); }
    if (!S.user) return abrirAuth('crear');
    var codigo = S.codigo, duenio = S.torneo.ownerUid;
    Notification.requestPermission().then(function (p) {
      if (p !== 'granted') throw new Error('permiso');
      return navigator.serviceWorker.ready;
    }).then(function (reg) {
      return reg.pushManager.getSubscription().then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(window.AVISOS_LLAVE) }); });
    }).then(function (s) {
      var id = codigo + '_' + S.user.uid + '_' + s.endpoint.slice(-24).replace(/[^A-Za-z0-9]/g, '');
      return db.collection('avisos').doc(id).set({ codigo: codigo, ownerUid: duenio, uid: S.user.uid, nombre: norm(nombreYo()), vinc: (S.yo && S.yo.key) || '', sub: JSON.stringify(s), creado: Date.now() });
    }).then(function () { ls('cj_avisos_' + codigo, S.user.uid); S.avisoErr = ''; render(); })
      .catch(function (e) { console.warn(e); S.avisoErr = e && e.message === 'permiso' ? 'Permite las notificaciones en tu navegador.' : 'No se pudieron activar.'; render(); });
  }

  // ---------- cuenta del jugador (correo y clave) ----------
  var unCuenta = null;
  function conCuenta() { return !!auth; }
  function ref() { return db.collection('jugadores').doc(S.user.uid); }
  function errAuth(e) {
    var c = e && e.code || '';
    return /email-already-in-use/.test(c) ? 'Ese correo ya tiene cuenta. Entra con tu clave.' : /weak-password/.test(c) ? 'La clave debe tener mínimo 6 caracteres.' : /invalid-email/.test(c) ? 'Escribe un correo válido.' :
      /invalid-credential|wrong-password|user-not-found|invalid-login/.test(c) ? 'Correo o clave incorrectos.' : /too-many/.test(c) ? 'Demasiados intentos. Espera unos minutos.' : /operation-not-allowed|configuration-not-found/.test(c) ? 'El registro con correo todavía no está activado.' : /network/.test(c) ? 'Sin conexión. Inténtalo de nuevo.' : 'No se pudo completar. Inténtalo de nuevo.';
  }
  function enCuenta(u) {
    if (unCuenta) { unCuenta(); unCuenta = null; }
    S.user = u; S.cuenta = null; S.vinc = null; escucharSol();
    if (!u) { S.perfil = ls('cj_perfil'); S.yo = S.codigo ? ls('cj_yo_' + S.codigo) : null; return render(); }
    unCuenta = db.collection('jugadores').doc(u.uid).onSnapshot(function (d) {
      S.cuenta = d.exists ? d.data() : {}; S.vinc = S.cuenta.vinculos || {};
      S.perfil = S.cuenta.perfil ? Object.assign({ nombre: S.cuenta.nombre }, S.cuenta.perfil) : null;
      if (S.codigo) S.yo = S.vinc[S.codigo] || null;
      render();
    }, function (e) { console.error('jugadores', e); });
  }
  function guardarPerfilNube(d) {
    var o = { nombre: d.nombre, perfil: d, email: S.user.email || null, actualizado: Date.now() };
    return ref().set(o, { merge: true });
  }
  function fijarYo(j) {
    S.yo = { key: j.key, nombre: j.nombre };
    if (S.user) { var u = {}; u['vinculos.' + S.codigo] = S.yo; ref().update(u).catch(function () { var v = {}; v[S.codigo] = S.yo; ref().set({ vinculos: v }, { merge: true }); }); }
    else ls('cj_yo_' + S.codigo, S.yo);
  }
  function soltarYo() {
    S.yo = null;
    if (S.user) { var u = {}; u['vinculos.' + S.codigo] = firebase.firestore.FieldValue.delete(); ref().update(u).catch(function () {}); } else ls('cj_yo_' + S.codigo, null);
  }
  // Autorización de datos (Ley 1581): se pide al crear la cuenta, o al inscribirse si la cuenta es anterior.
  function autorizo(id, v) { return '<label class="au-datos"><input id="' + id + '" type="checkbox"' + (v ? ' checked' : '') + '><span>Autorizo el <a href="/datos" target="_blank" rel="noopener">tratamiento de mis datos</a></span></label>'; }
  function consentimiento() { return { fecha: Date.now(), version: 1 }; }
  function abrirAuth(modo) { S.am = { modo: modo || 'crear', nombre: '', correo: '', clave: '', err: '', ok: '', ocupado: false }; render(); var f = $(modo === 'entrar' ? '#au_mail' : '#au_nom'); if (f) f.focus(); }
  function enviarAuth() {
    var a = S.am; if (!a || a.ocupado) return;
    var nom = (a.nombre || '').trim().replace(/\s+/g, ' '), mail = (a.correo || '').trim(), clave = a.clave || '';
    if (a.modo === 'crear' && !nom) { a.err = 'Escribe tu nombre y apellido.'; return render(); }
    if (!mail || !clave) { a.err = 'Escribe tu correo y tu clave.'; return render(); }
    if (a.modo === 'crear' && !a.acepta) { a.err = 'Falta autorizar el uso de tus datos.'; return render(); }
    a.ocupado = true; a.err = ''; render();
    var p = a.modo === 'crear' ? auth.createUserWithEmailAndPassword(mail, clave).then(function (c) { S.user = c.user; return db.collection('jugadores').doc(c.user.uid).set({ nombre: nom, email: mail, creado: Date.now(), consentimiento: consentimiento() }, { merge: true }).then(function () { S.am = null; S.wz = null; abrirWz(nom); }); })
      : auth.signInWithEmailAndPassword(mail, clave).then(function () { S.am = null; render(); });
    p.catch(function (e) { a.ocupado = false; a.err = errAuth(e); render(); });
  }
  function olvidoClave() {
    var a = S.am; if (!a || !(a.correo || '').trim()) { a.err = 'Escribe tu correo para enviarte el enlace.'; return render(); }
    auth.sendPasswordResetEmail(a.correo.trim()).then(function () { a.err = ''; a.ok = 'Te enviamos un correo para crear una clave nueva.'; render(); }, function (e) { a.err = errAuth(e); render(); });
  }
  function modalCuenta() {
    var a = S.am, cr = a.modo === 'crear';
    return '<div class="modal wzm"><div class="wz"><div class="wz-top"><span></span><button class="wz-x" data-j="au-x" aria-label="Cerrar">×</button></div><div class="wz-c">' +
      '<div class="fch">' + (cr ? 'Crea tu cuenta' : 'Bienvenido de nuevo') + '</div><h2>' + (cr ? 'Tu perfil de jugador' : 'Entra a tu perfil') + '</h2>' +
      (cr ? '<label class="mf1">Nombre y apellido<input id="au_nom" class="inp" autocomplete="name" placeholder="Como apareces inscrito" value="' + esc(a.nombre) + '"></label>' : '') +
      '<label class="mf1">Correo<input id="au_mail" class="inp" type="email" autocomplete="email" value="' + esc(a.correo) + '"></label>' +
      '<label class="mf1">Clave<input id="au_pass" class="inp" type="password" autocomplete="' + (cr ? 'new-password' : 'current-password') + '" placeholder="' + (cr ? 'Mínimo 6 caracteres' : '') + '" value="' + esc(a.clave) + '"></label>' + (cr ? autorizo('au_ok', a.acepta) : '') +
      (a.err ? '<div class="au-e">' + esc(a.err) + '</div>' : '') + (a.ok ? '<div class="au-o">' + esc(a.ok) + '</div>' : '') +
      '</div><div class="wz-pie"><button class="btn" data-j="' + (cr ? 'au-entrar' : 'au-crear') + '">' + (cr ? 'Ya tengo cuenta' : 'Crear cuenta') + '</button><button class="btn pri" data-j="au-ok"' + (a.ocupado ? ' disabled' : '') + '>' + (a.ocupado ? 'Un momento…' : cr ? 'Crear cuenta' : 'Entrar') + '</button></div>' +
      (cr ? '' : '<button class="wz-q" data-j="au-olvido">Olvidé mi clave</button>') + '</div></div>';
  }

  // ---------- inscripción y pago ----------
  function pesos(n) { return '$' + Math.round(n || 0).toLocaleString('es-CO'); }
  function escucharSol() {
    if (S.unSol) { S.unSol(); S.unSol = null; }
    S.sol = [];
    if (!db || !S.user || !S.codigo) return;
    S.unSol = db.collection('solicitudes').where('uid', '==', S.user.uid).where('codigo', '==', S.codigo).onSnapshot(function (s) {
      S.sol = s.docs.map(function (d) { var o = d.data(); o.id = d.id; return o; }).sort(function (a, b) { return (a.creado || 0) - (b.creado || 0); }); render();
    }, function (e) { console.error('solicitudes', e); });
  }
  function misIns() {
    var g = {}, ord = [];
    S.sol.forEach(function (s) { var x = g[s.ref]; if (!x) { x = g[s.ref] = { ref: s.ref, base: s, pagos: [] }; ord.push(x); } x.pagos.push(s); if (s.tipo === 'inscripcion') x.base = s; });
    return ord.map(function (x) {
      var ok = x.pagos.filter(function (e) { return e.estado === 'ACEPTADA'; }), pen = x.pagos.filter(function (e) { return e.estado === 'PENDIENTE'; });
      x.pagado = ok.reduce(function (a, e) { return a + (e.aplicado || 0); }, 0);
      x.total = ok.length ? ok[ok.length - 1].valorIns || x.base.total : x.base.total;
      x.min = x.base.minimo || 0; x.pend = pen.length;
      x.estado = !ok.length ? (pen.length ? 'Por confirmar' : 'Rechazada') : x.pagado >= x.total - 1 ? 'Confirmada' : x.pagado >= x.min ? 'Reservada' : 'Abono recibido';
      return x;
    });
  }
  function nombreYo() { return (S.perfil && S.perfil.nombre) || (S.cuenta && S.cuenta.nombre) || ''; }
  function abrirIns(ref) {
    if (!S.user) { if (conCuenta()) abrirAuth('crear'); return; }
    var base = ref ? misIns().filter(function (x) { return x.ref === ref; })[0] : null;
    var ids = catsLibres();
    S.ins = { modo: base ? 'abono' : 'nueva', ref: base ? base.ref : 'INS-' + (10000 + Math.floor(Math.random() * 90000)), base: base ? base.base : null, cat: base ? base.base.categoriaId : (ids.length === 1 ? ids[0].id : ''), comp: '', monto: '', manual: false, img: null, err: '', ocupado: false };
    fijarMonto(); render();
  }
  // Tarifas activas. El precio es el de la inscripción completa (la pareja).
  function tarifas() { var p = S.pago || {}; return p.tarifas || (p.precios ? [{ id: p.tarifaId, nombre: p.tarifaNombre, precios: p.precios }] : []); }
  function tarifasDe(cat) { return tarifas().filter(function (t) { return t.precios && t.precios[cat] > 0; }); }
  function tarifaElegida() { var m = S.ins, l = tarifasDe(m.cat); return l.filter(function (t) { return t.id === m.tar; })[0] || (l.length === 1 ? l[0] : null); }
  function totalIns() { var t = tarifaElegida(); return t ? t.precios[S.ins.cat] : 0; }
  function fijarMonto() {
    var m = S.ins; if (!m || m.manual) return;
    if (m.modo === 'nueva') m.monto = totalIns() ? String(totalIns()) : '';
    else { var x = misIns().filter(function (y) { return y.ref === m.ref; })[0]; m.monto = x ? String(Math.max(0, x.total - x.pagado)) : ''; }
  }
  function foto(file, max, q, cb) {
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
  function enviarIns() {
    var m = S.ins, p = S.pago; if (!m || m.ocupado || !p) return;
    var err = function (t) { m.err = t; render(); };
    var yo = nombreYo(), comp = (m.comp || '').trim().replace(/\s+/g, ' '), monto = Math.round(+m.monto || 0), cat = S.cats.filter(function (c) { return c.id === m.cat; })[0], b = m.base, tf = m.modo === 'nueva' ? tarifaElegida() : null, total = tf ? tf.precios[m.cat] : (b && b.total) || 0;
    if (!yo) return err('Completa tu perfil antes de inscribirte.');
    if (!(S.cuenta && S.cuenta.consentimiento)) {
      if (!m.acepta) return err('Falta autorizar el uso de tus datos.');
      ref().set({ consentimiento: consentimiento() }, { merge: true }).catch(function (e) { console.warn('consentimiento', e); });
    }
    if (m.modo === 'nueva') {
      if (!cat || !tarifasDe(m.cat).length) return err('Elige la categoría.');
      if (!tf) return err('Elige la tarifa.');
      if (comp.length < 3) return err('Escribe el nombre de tu compañero.');
      if (norm(comp) === norm(yo)) return err('Tu compañero debe ser otra persona.');
      if (misIns().some(function (x) { return x.base.categoriaId === m.cat && x.estado !== 'Rechazada'; })) return err('Ya tienes una inscripción en esta categoría.');
    }
    if (!(monto >= 1000)) return err('Escribe el monto que pagaste.');
    if (!m.img) return err('Adjunta la foto del comprobante.');
    var d = {
      codigo: S.codigo, ownerUid: S.torneo.ownerUid, uid: S.user.uid, ref: m.ref, tipo: m.modo === 'nueva' ? 'inscripcion' : 'abono',
      categoriaId: m.modo === 'nueva' ? cat.id : b.categoriaId, categoriaNombre: m.modo === 'nueva' ? cat.nombre : b.categoriaNombre,
      j1Nombre: m.modo === 'nueva' ? yo : b.j1Nombre, j2Nombre: m.modo === 'nueva' ? comp : b.j2Nombre,
      valorJugador: total / 2, total: total, tarifaId: (tf ? tf.id : b.tarifaId) || null, tarifaNombre: (tf ? tf.nombre : b.tarifaNombre) || null, minimo: p.minimo || 0,
      monto: monto, comprobante: m.img, estado: 'PENDIENTE', creado: Date.now()
    };
    m.ocupado = true; m.err = ''; render();
    db.collection('solicitudes').add(d).then(function () { S.ins = null; render(); })
      .catch(function (e) { console.error(e); m.ocupado = false; m.err = /permission/.test(e && e.code || '') ? 'No tienes permiso para enviar. Avisa al organizador.' : 'No se pudo enviar. Inténtalo de nuevo.'; render(); });
  }
  function modalIns() {
    var m = S.ins, p = S.pago || {}, total = m.modo === 'nueva' ? totalIns() : 0, opc = m.cat ? tarifasDe(m.cat) : [], nueva = m.modo === 'nueva', x = !nueva && misIns().filter(function (y) { return y.ref === m.ref; })[0];
    return '<div class="modal wzm"><div class="wz"><div class="wz-top"><span></span><button class="wz-x" data-j="ins-x" aria-label="Cerrar">×</button></div><div class="wz-c">' +
      '<div class="fch">' + (nueva ? 'Inscripción' : 'Abono · ' + esc(m.ref)) + '</div><h2>' + (nueva ? esc(tituloT(S.torneo)) : esc(m.base.categoriaNombre)) + '</h2>' +
      (nueva ? '<label class="mf1">Categoría<select id="in_cat" class="inp"><option value="">Elige</option>' + catsLibres().map(function (c) { return '<option value="' + esc(c.id) + '"' + (m.cat === c.id ? ' selected' : '') + '>' + esc(c.nombre) + '</option>'; }).join('') + '</select></label>' +
        '<label class="mf1">Tu compañero<input id="in_comp" class="inp" autocomplete="off" placeholder="Nombre y apellido" value="' + esc(m.comp) + '"></label>' +
        (opc.length > 1 ? '<div class="mf1">Tarifa<div class="in-tars">' + opc.map(function (t) { return '<button type="button" class="in-tar' + (m.tar === t.id ? ' on' : '') + '" data-j="ins-tar" data-t="' + esc(t.id) + '"><span>' + esc(t.nombre) + '</span><b>' + pesos(t.precios[m.cat]) + '</b></button>'; }).join('') + '</div></div>' : '') +
        (total ? '<div class="in-pr"><span>' + esc(tarifaElegida().nombre || 'Precio') + ' · ' + pesos(total / 2) + ' por jugador</span><b>' + pesos(total) + '</b></div>' : '') : (x ? '<div class="in-pr"><span>Pagado ' + pesos(x.pagado) + ' de ' + pesos(x.total) + '</span><b>Saldo ' + pesos(Math.max(0, x.total - x.pagado)) + '</b></div>' : '')) +
      '<div class="in-qr">' + (p.qr ? '<img alt="QR de pago" src="' + esc(p.qr) + '">' : '') + '<div>' + (p.datos ? '<b>' + esc(p.datos) + '</b><button type="button" class="in-cp" data-j="ins-copiar">' + (m.copiado ? 'Copiado' : 'Copiar') + '</button>' : '') + '<small>Escribe esta referencia en el mensaje</small><b class="in-ref">' + esc(m.ref) + '</b></div></div>' +
      (p.minimo ? '<div class="in-mn">Mínimo para reservar: ' + pesos(p.minimo) + ' por pareja</div>' : '') +
      atajos() +
      '<label class="mf1">Monto pagado<input id="in_monto" class="inp" inputmode="numeric" autocomplete="off" placeholder="150000" value="' + esc(m.monto) + '"></label>' +
      '<div class="mf1">Comprobante<div class="in-f"><label class="btn">' + (m.img ? 'Cambiar foto' : 'Adjuntar foto') + '<input id="in_file" type="file" accept="image/*" hidden></label>' + (m.img ? '<img alt="Comprobante" src="' + m.img + '">' : '') + '</div></div>' +
      (S.cuenta && S.cuenta.consentimiento ? '' : autorizo('in_ok', m.acepta)) +
      (m.err ? '<div class="au-e">' + esc(m.err) + '</div>' : '') +
      '</div><div class="wz-pie"><button class="btn" data-j="ins-x">Cancelar</button><button class="btn pri" data-j="ins-ok"' + (m.ocupado ? ' disabled' : '') + '>' + (m.ocupado ? 'Enviando…' : 'Reportar pago') + '</button></div></div></div>';
  }
  function atajos() {
    var m = S.ins, p = S.pago || {}, x = m.modo !== 'nueva' && misIns().filter(function (y) { return y.ref === m.ref; })[0];
    var todo = x ? Math.max(0, x.total - x.pagado) : totalIns(), min = x ? 0 : p.minimo || 0;
    if (!todo || !min || min >= todo) return '';
    return '<div class="in-at">' + [['Abono mínimo', min], ['Todo', todo]].map(function (a) { return '<button type="button" class="' + (+m.monto === a[1] ? 'on' : '') + '" data-j="ins-monto" data-v="' + a[1] + '">' + a[0] + ' ' + pesos(a[1]) + '</button>'; }).join('') + '</div>';
  }
  function catsLibres() {
    var ya = misIns().filter(function (x) { return x.estado !== 'Rechazada'; }).map(function (x) { return x.base.categoriaId; });
    return S.cats.filter(function (c) { return tarifasDe(c.id).length && ya.indexOf(c.id) < 0; });
  }
  function tarjetaIns() {
    var p = S.pago; if (!p || !p.activo) return '';
    var lista = misIns(), libres = catsLibres(), cls = { 'Por confirmar': 'wa', 'Abono recibido': 'wa', Reservada: 'ac', Confirmada: 'ok', Rechazada: 'no' };
    var h = '';
    if (!lista.length) {
      var nota = [p.limite ? 'Saldo hasta el ' + esc(fechaCorta(p.limite)) : '', p.minimo ? 'Reserva con ' + pesos(p.minimo) : ''].filter(Boolean).join(' · ');
      return '<div class="in-cta"><button class="in-bt" data-j="ins-nueva">Inscribirme</button>' + (nota ? '<span>' + nota + '</span>' : '') + '</div>';
    }
    h += cabecera('Mis inscripciones') + '<div class="in-ls">';
    h += lista.map(function (x) {
      var pc = x.total ? Math.min(100, Math.round(x.pagado * 100 / x.total)) : 0, base = x.base, ok = x.pagos.filter(function (e) { return e.estado === 'ACEPTADA'; }).length;
      var pen = x.pagos.filter(function (e) { return e.estado === 'PENDIENTE'; }).length, rech = x.pagos.filter(function (e) { return e.estado === 'RECHAZADA'; }).length;
      var notas = [ok ? ok + (ok === 1 ? ' pago aceptado' : ' pagos aceptados') : '', pen ? pen + (pen === 1 ? ' por confirmar' : ' por confirmar') : '', rech ? rech + (rech === 1 ? ' rechazado' : ' rechazados') : ''].filter(Boolean).join(' · ');
      var falta = Math.max(0, x.total - x.pagado);
      return '<div class="in-it"><div class="in-t"><div><b>' + esc(base.categoriaNombre) + '</b><small>' + esc(base.j1Nombre) + ' y ' + esc(base.j2Nombre) + '</small></div><span class="in-p ' + (cls[x.estado] || '') + '">' + x.estado + '</span></div>' +
        '<div class="in-mt"><b>' + pesos(x.pagado) + '</b><span>de ' + pesos(x.total) + '</span></div><div class="in-bar"><i style="width:' + pc + '%"></i></div>' +
        '<div class="in-sd"><span>' + esc(notas) + '</span><span>' + esc(x.ref) + '</span></div>' +
        (x.estado !== 'Confirmada' && x.estado !== 'Rechazada' ? '<div class="in-ac"><button class="in-bt2" data-j="ins-abono" data-r="' + esc(x.ref) + '">Pagar saldo · ' + pesos(falta) + '</button></div>' : '') + '</div>';
    }).join('') + '</div>';
    if (libres.length) h += '<button class="in-otra" data-j="ins-nueva">+ Inscribirme en otra categoría</button>';
    return h;
  }
  function vincular() {
    var nm = norm(S.perfil.nombre), t = nm.split(' ').filter(Boolean); if (!t.length) return;
    var todos = jugadoresLista(), ex = todos.filter(function (j) { return j.key === nm; });
    var c = ex.length ? ex : todos.filter(function (j) { return t.every(function (x) { return j.key.split(' ').indexOf(x) >= 0; }); });
    if (c.length === 1 && !S.vincPend) { S.vincPend = true; fijarYo(c[0]); }
  }
  // ---------- nivel estadístico personal ----------
  var CATS6 = ['Sexta', 'Quinta', 'Cuarta', 'Tercera', 'Segunda', 'Primera'];
  var NIVELES = [
    { i: 0, t: 'Estoy empezando', d: 'Aprendiendo reglas y golpes' },
    { i: 1, t: 'Básico', d: 'Mantengo el peloteo y juego mis primeros torneos' },
    { i: 2, t: 'Intermedio', d: 'Juego con regularidad y uso paredes y voleas' },
    { i: 3, t: 'Avanzado', d: 'Competo con buena táctica y constancia' },
    { i: 4, t: 'Competitivo', d: 'Torneos fuertes y juego de alto nivel' },
    { i: 5, t: 'Élite', d: 'Primera categoría o profesional' }
  ];
  function catIdx(nombre) {
    var n = norm(nombre || ''), k = [['sexta', 0], ['quinta', 1], ['cuarta', 2], ['tercera', 3], ['segunda', 4], ['primera', 5]];
    for (var i = 0; i < k.length; i++) if (n.indexOf(k[i][0]) >= 0) return k[i][1];
    var m = n.match(/(?:^|[^0-9])([1-6])(?:[^0-9]|$)/); return m ? 6 - +m[1] : -1;
  }
  function ranking(g, p) {
    var base = p && p.nivel != null ? 1000 + 200 * p.nivel : 1300, r = base, hist = [r];
    var res = g.res.slice().sort(function (a, b) { return a.k < b.k ? -1 : 1; });
    res.forEach(function (m) {
      var ci = catIdx(m.cat), opp = ci >= 0 ? 1000 + 200 * ci : r, E = 1 / (1 + Math.pow(10, (opp - r) / 400)), S1 = m.gano ? 1 : 0;
      var tg = (m.gG || 0) + (m.gP || 0), s = tg ? 0.8 * S1 + 0.2 * (m.gG / tg) : S1;
      r = Math.max(800, Math.min(2300, r + 32 * (s - E))); hist.push(r);
    });
    var ix = Math.max(0, Math.min(5, Math.round((r - 1000) / 200))), base_ix = Math.max(0, Math.min(5, Math.round((base - 1000) / 200)));
    var lo = 1000 + 200 * ix - 100, fr = Math.max(0, Math.min(1, (r - lo) / 200));
    return { r: Math.round(r), idx: ix, nombre: CATS6[ix], decl: CATS6[base_ix], declIdx: base_ix, frac: fr, n: res.length, prov: res.length < 5, hist: hist, cambio: ix - base_ix };
  }
  function sparkline(h) {
    if (h.length < 2) return '';
    var w = 260, hh = 56, mn = Math.min.apply(null, h), mx = Math.max.apply(null, h), d = Math.max(40, mx - mn);
    var pts = h.map(function (v, i) { return (i * w / (h.length - 1)).toFixed(1) + ',' + (hh - 6 - (v - mn) / d * (hh - 12)).toFixed(1); }).join(' ');
    return '<svg class="spk" viewBox="0 0 ' + w + ' ' + hh + '" preserveAspectRatio="none"><polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  }
  // ---------- asistente de perfil ----------
  var PASOS = ['Tú', 'Tu juego', 'Tu nivel', 'Listo'];
  function opts(k, lista, v) { return '<div class="opts">' + lista.map(function (x) { var val = typeof x === 'string' ? x : x[0], et = typeof x === 'string' ? x : x[1]; return '<button type="button" class="opt' + (v === val ? ' on' : '') + '" data-j="wz-set" data-k="' + k + '" data-v="' + esc(val) + '">' + esc(et) + '</button>'; }).join('') + '</div>'; }
  function modalPerfil() {
    var w = S.wz, d = w.d, h = '<div class="modal wzm"><div class="wz"><div class="wz-top"><div class="wz-pasos">' + PASOS.map(function (x, i) { return '<span class="' + (i < w.paso ? 'ok' : i === w.paso ? 'on' : '') + '"></span>'; }).join('') + '</div><button class="wz-x" data-j="wz-x" aria-label="Cerrar">×</button></div><div class="wz-c">';
    if (w.paso === 0) {
      h += '<div class="fch">Paso 1 de 4</div><h2>Empecemos</h2>' +
        '<label class="mf1">Nombre y apellido<input id="wn" class="inp" autocomplete="off" placeholder="Como apareces inscrito" value="' + esc(d.nombre || '') + '"></label>' +
        '<label class="mf1">Ciudad<input id="wc" class="inp" autocomplete="off" placeholder="Bucaramanga" value="' + esc(d.ciudad || '') + '"></label>' +
        '<div class="mf1">Año de nacimiento <span class="opc">opcional</span><input id="wa" class="inp" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="1995" value="' + esc(d.anio || '') + '"></div>';
    } else if (w.paso === 1) {
      h += '<div class="fch">Paso 2 de 4</div><h2>¿Qué juegas?</h2>' + opts('deporte', [['padel', 'Pádel'], ['tenis', 'Tenis'], ['ambos', 'Ambos']], d.deporte) +
        '<div class="mf1">Mano dominante</div>' + opts('mano', [['Diestro', 'Diestro'], ['Zurdo', 'Zurdo']], d.mano);
      if (d.deporte !== 'tenis') h += '<div class="mf1">Posición en la cancha</div>' + opts('pos', [['Drive', 'Drive'], ['Revés', 'Revés'], ['Ambos', 'Me adapto']], d.pos);
      h += '<div class="mf1">¿Hace cuánto juegas?</div>' + opts('exp', [['<1', 'Menos de 1 año'], ['1-3', '1 a 3 años'], ['3-5', '3 a 5 años'], ['5+', 'Más de 5']], d.exp) +
        '<div class="mf1">¿Cuántas veces a la semana?</div>' + opts('frec', [['1', '1'], ['2-3', '2 o 3'], ['4+', '4 o más']], d.frec);
    } else if (w.paso === 2) {
      h += '<div class="fch">Paso 3 de 4</div><h2>¿Cuál es tu nivel?</h2><div class="nivs">' + NIVELES.map(function (n) { return '<button type="button" class="niv' + (d.nivel === n.i ? ' on' : '') + '" data-j="wz-set" data-k="nivel" data-v="' + n.i + '"><b>' + n.t + '</b><small>' + n.d + '</small><i>' + CATS6[n.i] + '</i></button>'; }).join('') + '</div>' +
        '<div class="mf1">¿Qué buscas?</div>' + opts('meta', [['Divertirme', 'Divertirme'], ['Competir', 'Competir'], ['Subir de categoría', 'Subir de categoría']], d.meta);
    } else {
      var cat = d.nivel != null ? CATS6[d.nivel] : '';
      h += '<div class="fch">Paso 4 de 4</div><h2>Todo listo, ' + esc((d.nombre || '').split(' ')[0]) + '</h2><div class="resu"><div class="av-g sm">' + esc((d.nombre || '?').charAt(0).toUpperCase()) + '</div><div><b>' + esc(d.nombre || '') + '</b><small>' + [d.ciudad, d.deporte === 'padel' ? 'Pádel' : d.deporte === 'tenis' ? 'Tenis' : d.deporte === 'ambos' ? 'Pádel y tenis' : '', d.pos, d.mano].filter(Boolean).map(esc).join(' · ') + '</small></div></div>' +
        '<div class="nv0"><span>Tu nivel inicial</span><b>' + (cat || 'Sin definir') + '</b><small>Sube o baja según tus resultados en torneos.</small></div>';
    }
    var ult = w.paso === 3, ok = w.paso === 0 ? !!(d.nombre || '').trim() : w.paso === 2 ? d.nivel != null : true;
    h += '</div><div class="wz-pie">' + (w.paso > 0 ? '<button class="btn" data-j="wz-atras">Atrás</button>' : '<span></span>') + '<button class="btn pri" data-j="' + (ult ? 'wz-fin' : 'wz-sig') + '"' + (ok ? '' : ' disabled') + '>' + (ult ? (S.perfil ? 'Guardar cambios' : 'Crear mi perfil') : 'Continuar') + '</button></div>' + (ult && S.perfil ? '<button class="wz-q" data-j="perfil-quitar">' + (S.user ? 'Cerrar sesión' : 'Eliminar mi perfil') + '</button>' : '') + '</div></div>';
    return h;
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
  function mios() { return S.partidos.filter(function (m) { return m.estado !== 'BYE' && mia(m); }).sort(function (a, b) { return clave(a) < clave(b) ? -1 : clave(a) > clave(b) ? 1 : 0; }); }

  var CANCHA = '<svg class="cancha" viewBox="0 0 120 90" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="6" width="108" height="78" rx="4"/><path d="M60 6v78M6 45h108M30 6v78M90 6v78"/><circle cx="88" cy="26" r="7" fill="currentColor" stroke="none"/></svg>';
  function ptsLado(m, i) {
    if (enVivo(m)) return ((m.vivo.sets || []).map(function (x) { return i ? x.b : x.a; })).join(' ');
    if (decidido(m)) return (m.sets || []).map(function (x) { return x[i]; }).join(' ');
    return '';
  }
  function mini(m) {
    return '<div class="mini' + (enVivo(m) ? ' live' : '') + (mia(m) ? ' mine' : '') + '"><div class="mt"><span>' + (m.hora ? esc(hora12(m.hora)) : '—') + '</span><span>' + esc(canchaNombre(m.canchaId)) + '</span></div>' + chipRep(m) +
      '<div class="ml"><b>' + esc(lado(m, 'A')) + '</b><em>' + esc(ptsLado(m, 0)) + '</em></div><div class="ml"><b>' + esc(lado(m, 'B')) + '</b><em>' + esc(ptsLado(m, 1)) + '</em></div></div>';
  }
  function proxLista() { return S.partidos.filter(function (m) { return !decidido(m) && !enVivo(m) && m.estado === 'PENDIENTE' && m.dia && m.canchaId; }).sort(function (a, b) { return clave(a) < clave(b) ? -1 : 1; }); }
  function lateral() {
    var vivos = S.partidos.filter(enVivo), prox = proxLista().slice(0, 6);
    return '<div class="lat"><h3>En vivo' + (vivos.length ? ' <i>' + vivos.length + '</i>' : '') + '</h3>' + (vivos.map(mini).join('') || '<p class="mut">Nada en juego ahora</p>') + '<h3>Próximos</h3>' + (prox.map(mini).join('') || '<p class="mut">Sin partidos próximos</p>') + '</div>';
  }
  function vistaInfo() {
    var t = S.torneo, h = instalar(), lista = mios(), pend = lista.filter(function (m) { return !decidido(m); });
    var prox = pend.filter(function (m) { return m.regA && m.regB && !esBye(m.regA) && !esBye(m.regB) && !esPend(m.regA) && !esPend(m.regB); })[0];
    if (!S.yo) h += '';
    else if (prox) {
      var rival = esMia(prox.regA) ? 'B' : 'A';
      h += '<div class="proximo">' + CANCHA + '<small>Tu próximo partido</small><div class="cuando">' + (prox.hora ? esc(hora12(prox.hora)) : 'Por definir') + '</div><div class="falta">' + esc(faltaTxt(prox)) + '</div>' + chipRep(prox) + '<div class="rival">' + circulos(prox, rival) + '<span><small>contra</small><b>' + esc(lado(prox, rival)) + '</b></span></div>' + (prox.canchaId ? '<span class="cn2">' + esc(canchaNombre(prox.canchaId)) + '</span>' : '') + '</div>';
    } else h += '<div class="proximo vac"><small>Tu próximo partido</small><div class="falta">' + (lista.length ? 'No tienes más partidos por ahora' : 'Aún no tienes partidos programados') + '</div></div>';
    h += tarjetaIns();
    h += botonAvisos();
    if (S.web && (S.web.descripcion || S.web.sede)) h += '<div class="sobre">' + (S.web.sede || S.web.ciudad ? '<div class="sd">' + (S.web.sede ? '<span>' + esc(S.web.sede) + '</span>' : '') + (S.web.ciudad ? '<span>' + esc(S.web.ciudad) + '</span>' : '') + '</div>' : '') + (S.web.descripcion ? '<p>' + esc(S.web.descripcion).replace(/\n/g, '<br>') + '</p>' : '') + '</div>';
    var podios = S.cats.map(function (c) {
      var pos = M.posiciones(S.partidos.filter(function (m) { return m.categoriaId === c.id; }));
      return pos ? '<div class="podio"><b>' + esc(c.nombre) + '</b>' + pos.filter(function (p) { return p.puesto < 5 || esMia(p.id); }).map(function (p) { return '<div class="pd p' + p.puesto + (esMia(p.id) ? ' yo' : '') + '"><span>' + p.titulo + '</span><em>' + esc(nombre(p.id)) + '</em></div>'; }).join('') + '</div>' : '';
    }).join('');
    if (podios) h += cabecera('Posiciones') + '<div class="podios">' + podios + '</div>';
    h += cabecera('Categorías') + '<div class="catgrid">' + S.cats.map(function (c) {
      var n = Object.keys(S.parejas).filter(function (id) { return S.parejas[id].categoriaId === c.id; }).length;
      return '<button class="catc" data-j="ir-cat" data-c="' + esc(c.id) + '"><b>' + esc(c.nombre) + '</b><small>' + n + ' parejas</small></button>';
    }).join('') + '</div>';
    h += '<div class="mov">' + lateral() + '</div>';
    return h;
  }

  function diasConPartidos() { var v = {}; S.partidos.forEach(function (m) { if (m.dia && m.canchaId) v[m.dia] = 1; }); return Object.keys(v).sort(); }
  function cel(m) {
    return '<div class="cel' + (mia(m) ? ' mine' : '') + (enVivo(m) ? ' live' : '') + (decidido(m) ? ' fin' : '') + '"><small>' + esc(catNombre(m.categoriaId)) + ' · ' + esc(faseTxt(m)) + '</small>' + chipRep(m) + '<div><b>' + esc(lado(m, 'A')) + '</b><em>' + esc(ptsLado(m, 0)) + '</em></div><div><b>' + esc(lado(m, 'B')) + '</b><em>' + esc(ptsLado(m, 1)) + '</em></div></div>';
  }
  function vistaProg() {
    var h = cabecera('Programación'), dias = diasConPartidos();
    if (!dias.length) return h + '<div class="vacio"><b>Aún no hay horarios</b>Cuando el organizador programe los partidos, aparecerán aquí.</div>';
    if (!S.dia || dias.indexOf(S.dia) < 0) S.dia = dias.indexOf(hoy()) >= 0 ? hoy() : dias[0];
    // El aviso es solo para quien le movieron su partido.
    S.partidos.filter(function (m) { return reprog(m) && mia(m); }).forEach(function (m) {
      h += '<div class="rep-aviso"><b>Reprogramaron tu partido</b><span>' + esc(m.dia && m.hora ? [diaTxt(m.dia, true), hora12(m.hora), canchaNombre(m.canchaId)].filter(Boolean).join(' · ') : 'Hora por definir') + '</span></div>';
    });
    h += chips(dias.map(function (d) { return [d, diaTxt(d, true)]; }), S.dia, 'dia') + catsChips(S.catP, 'cat-p', true);
    if (S.yo) h += '<div class="chips"><button class="chip' + (S.solo ? ' on' : '') + '" data-j="solo">Solo mis partidos</button></div>';
    var l = S.partidos.filter(function (m) { return m.dia === S.dia && m.canchaId && m.estado !== 'BYE' && (S.catP === '*' || m.categoriaId === S.catP) && (!S.solo || mia(m)); })
      .sort(function (a, b) { return a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : canchaNombre(a.canchaId).localeCompare(canchaNombre(b.canchaId)); });
    h += '<div class="diah"><b>' + esc(diaTxt(S.dia)) + (S.dia === hoy() ? ' · Hoy' : '') + '</b><span>' + l.length + ' partidos</span></div>';
    if (!l.length) return h + '<div class="vacio"><b>No hay partidos</b></div>';
    var cfg = S.prog || {}, dur = cfg.duracion || 60, paso = cfg.intervalo || 30, span = Math.max(1, Math.ceil(dur / paso));
    var mins = function (x) { return (+x.slice(0, 2)) * 60 + (+x.slice(3, 5)); };
    var delDia = S.partidos.filter(function (m) { return m.dia === S.dia && m.canchaId && m.hora && m.estado !== 'BYE'; });
    var ini = Math.min.apply(null, delDia.map(function (m) { return mins(m.hora); }).concat([cfg.inicio ? mins(cfg.inicio) : 1440])), fin = Math.max.apply(null, delDia.map(function (m) { return mins(m.hora) + dur; }).concat([cfg.fin ? mins(cfg.fin) : 0]));
    ini = Math.floor(ini / paso) * paso;
    var slots = []; for (var t = ini; t < fin; t += paso) slots.push(t);
    var canchas = (cfg.canchas || []).map(function (c) { return c.id; });
    l.forEach(function (m) { if (canchas.indexOf(m.canchaId) < 0) canchas.push(m.canchaId); });
    var hh = function (t) { var x = ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2); return hora12(x).replace(' a. m.', ' am').replace(' p. m.', ' pm'); };
    h += '<div class="anc tgrid"><table><thead><tr><th class="cn-h"></th>' + slots.map(function (t) { return '<th>' + hh(t) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      canchas.map(function (id) {
        var fila = '', i = 0;
        while (i < slots.length) {
          var m = l.filter(function (x) { return x.canchaId === id && x.hora && mins(x.hora) >= slots[i] && mins(x.hora) < slots[i] + paso; })[0];
          if (m) { var n = Math.min(span, slots.length - i); fila += '<td colspan="' + n + '">' + cel(m) + '</td>'; i += n; } else { fila += '<td class="lib"></td>'; i++; }
        }
        return '<tr><th class="cn-h">' + esc(canchaNombre(id)) + '</th>' + fila + '</tr>';
      }).join('') + '</tbody></table></div>';
    return h + '<div class="mov p">' + l.map(tMatch).join('') + '</div>';
  }

  function vistaPartidos() {
    var h = cabecera('Partidos'), vivos = S.partidos.filter(enVivo), prox = proxLista(), fin = S.partidos.filter(decidido).sort(function (a, b) { return clave(a) < clave(b) ? 1 : -1; });
    var segs = [['vivo', 'En vivo', vivos.length], ['prox', 'Próximos', 0], ['fin', 'Finalizados', 0]];
    h += '<div class="seg">' + segs.map(function (x) { return '<button class="' + (S.seg === x[0] ? 'on' : '') + '" data-j="seg" data-s="' + x[0] + '">' + x[1] + (x[2] ? ' <i>' + x[2] + '</i>' : '') + '</button>'; }).join('') + '</div>' + catsChips(S.catP, 'cat-p', true);
    var l = (S.seg === 'vivo' ? vivos : S.seg === 'prox' ? prox : fin).filter(function (m) { return S.catP === '*' || m.categoriaId === S.catP; });
    return h + (l.length ? '<div class="mgrid">' + l.map(tMatch).join('') + '</div>' : '<div class="vacio vacio-b">' + (S.seg === 'vivo' ? 'No hay partidos en juego ahora' : S.seg === 'prox' ? 'No hay partidos próximos' : 'Aún no hay resultados') + '</div>');
  }

  function listaJ() {
    var q = norm(S.jq || ''), cat = S.catI && S.catI !== '*' ? S.catI : null;
    var l = Object.keys(S.parejas).filter(function (id) { return (!cat || S.parejas[id].categoriaId === cat) && (!q || norm(nombre(id)).indexOf(q) >= 0); }).sort(function (a, b) { return nombre(a).localeCompare(nombre(b)); });
    return '<div class="cuenta">' + l.length + ' parejas</div><div class="jgrid">' + (l.map(function (id) {
      return '<div class="insc' + (esMia(id) ? ' mio' : '') + '"><div class="pa">' + nombres(id).map(function (n) { return '<span style="background:' + tono(norm(n)) + '">' + esc(String(n).charAt(0).toUpperCase()) + '</span>'; }).join('') + '</div>' + dosLineas(id) + '<small class="ct">' + esc(catNombre(S.parejas[id].categoriaId)) + '</small></div>';
    }).join('') || '<div class="vacio"><b>Sin resultados</b></div>') + '</div>';
  }
  function vistaJugadores() {
    return cabecera('Jugadores') + catsChips(S.catI || '*', 'cat-i', true) + '<input id="jq" class="inp" autocomplete="off" placeholder="Buscar jugador" value="' + esc(S.jq || '') + '"><div id="jl">' + listaJ() + '</div>';
  }

  function entradasGrupo(g) { return g.regs.filter(function (id) { return !esBye(id); }).map(function (id, i) { return { id: id, orden: i }; }); }
  function vistaCuadros() {
    var h = cabecera('Cuadros');
    if (!S.cats.length) return h + '<div class="vacio"><b>Sin categorías todavía</b></div>';
    if (!S.catR || !S.cats.some(function (c) { return c.id === S.catR; })) S.catR = S.cats[0].id;
    var subs = [['pos', '<span class="v-pc">Grupos</span><span class="v-cel">Posiciones</span>'], ['part', 'Partidos'], ['elim', 'Eliminatoria']];
    h += catsChips(S.catR, 'cat') + '<div class="seg">' + subs.map(function (x) { return '<button class="' + (S.sub === x[0] ? 'on' : '') + (x[0] === 'part' ? ' v-cel' : '') + '" data-j="sub" data-s="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
    var delCat = S.partidos.filter(function (p) { return p.categoriaId === S.catR && p.estado !== 'BYE'; });
    var cu = S.cuadros[S.catR];
    if (!cu) return h + '<div class="vacio"><b>El cuadro aún no está listo</b>El organizador lo publicará pronto.</div>';
    if (S.sub === 'pos' || S.sub === 'part') {
      if (cu.formato !== 'GRUPOS') return h + '<div class="vacio"><b>Esta categoría es eliminatoria directa</b>Mira la pestaña Eliminatoria.</div>';
      return h + cu.grupos.map(function (g) {
        var pg = delCat.filter(function (p) { return p.fase === 'grupo' && p.grupo === g.label; }), tabla = M.clasificar(entradasGrupo(g), pg), ids = entradasGrupo(g).map(function (e) { return e.id; });
        var res = function (r, c) {
          if (r === c) return '<td class="dg"></td>';
          var m = pg.filter(function (x) { return (x.regA === r && x.regB === c) || (x.regA === c && x.regB === r); })[0];
          if (!m) return '<td></td>';
          if (!decidido(m)) return '<td class="pdte">' + (m.dia && m.hora ? '<b>' + esc(new Date(m.dia + 'T12:00:00Z').toLocaleDateString('es-CO', { weekday: 'short', timeZone: 'UTC' }) + ' ' + hora12(m.hora).replace(' a. m.', ' am').replace(' p. m.', ' pm')) + '</b><small>' + esc(canchaNombre(m.canchaId)) + '</small>' : 'Por programar') + '</td>';
          var inv = m.regA !== r, gs = setsGanados(m), a2 = inv ? gs[1] : gs[0], b2 = inv ? gs[0] : gs[1];
          var det = (m.sets || []).map(function (x) { return inv ? x[1] + '-' + x[0] : x[0] + '-' + x[1]; }).join(' ');
          return '<td class="' + (a2 > b2 ? 'gana' : 'pierde') + '"><b>' + a2 + '-' + b2 + '</b><small>' + esc(m.estado === 'WO' ? 'W.O.' : det) + '</small></td>';
        };
        // En el celular la cuadrícula no cabe: los mismos partidos en lista.
        var lista = '<div class="ml">' + pg.filter(function (x) { return x.estado !== 'BYE'; }).sort(function (a, b) { return String(a.dia || '9') + (a.hora || '') < String(b.dia || '9') + (b.hora || '') ? -1 : 1; }).map(function (x) {
          var cuando = x.dia && x.hora ? '<b>' + esc(hora12(x.hora).replace(' a. m.', ' am').replace(' p. m.', ' pm')) + '</b>' + esc(new Date(x.dia + 'T12:00:00Z').toLocaleDateString('es-CO', { weekday: 'short', timeZone: 'UTC' })) + '<br>' + esc(canchaNombre(x.canchaId)) : 'Por<br>programar';
          var lado = function (reg, i) { return '<div class="ml-l' + (decidido(x) && x.ganador === reg ? ' g' : '') + '"><span>' + esc(nombre(reg)) + '</span><b>' + (x.sets || []).map(function (st) { return '<i>' + esc(st[i]) + '</i>'; }).join('') + '</b></div>'; };
          return '<div class="ml-it' + (mia(x) ? ' yo' : '') + '"><small>' + cuando + (x.estado === 'WO' ? '<br>W.O.' : x.estado === 'RETIRO' ? '<br>Retiro' : '') + '</small>' + lado(x.regA, 0) + lado(x.regB, 1) + '</div>';
        }).join('') + '</div>';
        return '<div class="grupo' + (S.sub === 'part' ? ' ver-part' : '') + '"><h3>Grupo ' + esc(g.label) + '</h3><div class="matriz"><table><thead><tr><th></th>' + ids.map(function (id) { return '<th>' + dosLineas(id) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          ids.map(function (r, i) { return '<tr' + (esMia(r) ? ' class="yo"' : '') + '><th><span class="nx">' + (i + 1) + '</span>' + dosLineas(r) + '</th>' + ids.map(function (c) { return res(r, c); }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' + lista +
          '<div class="pos"><div class="pos-cab"><span>#</span><span>Pareja</span><span>PJ</span><span>G-P</span><span>Sets</span><span>Games</span></div>' +
          tabla.map(function (f) { return '<div class="pos-f' + (f.posicion <= cu.avanzan ? ' pasa' : '') + (esMia(f.id) ? ' yo' : '') + '"><span class="r">' + f.posicion + '</span>' + dosLineas(f.id) + '<span>' + f.pj + '</span><span>' + f.g + '-' + f.p + '</span><span>' + f.setsF + '-' + f.setsC + '</span><span>' + f.gamesF + '-' + f.gamesC + '</span></div>'; }).join('') + '<p class="leyenda">PJ: partidos jugados · G-P: ganados y perdidos · Sets y Games: a favor y en contra</p></div></div>';
      }).join('');
    }
    var elim = delCat.filter(function (p) { return p.fase === 'elim'; }), rondas = {};
    elim.forEach(function (m) { (rondas[m.ronda] = rondas[m.ronda] || []).push(m); });
    if (!elim.length) return h + '<div class="vacio"><b>La eliminatoria aún no está lista</b></div>';
    return h + '<div class="llave">' + Object.keys(rondas).sort(function (a, b) { return a - b; }).map(function (r) {
      return '<div class="ronda"><h4>' + esc(nombreRonda(rondas[r][0])) + '</h4>' + rondas[r].sort(function (a, b) { return a.pos - b.pos; }).map(function (m) { return tMatch(m); }).join('') + '</div>';
    }).join('') + '</div>';
  }

  function vistaPerfil() {
    var h = cabecera(S.yo ? esc(S.yo.nombre) : 'Mi perfil');
    if (!S.yo) {
      if (!S.perfil) return h + '<div class="caja"><h2>Crea tu perfil</h2><p class="mut">Crea tu cuenta una vez y verás tus partidos en cada torneo, en cualquier celular.</p><button class="btn pri" data-j="perfil-abrir">' + (conCuenta() ? 'Crear cuenta o entrar' : 'Crear perfil') + '</button></div>';
      var sg = sugerencias(S.perfil.nombre.split(' ')[0]);
      return h + '<div class="caja"><h2>' + esc(S.perfil.nombre) + '</h2><p class="mut">Elige tu pareja en este torneo.</p><div class="sug">' + (sg || '') + '</div></div>';
    }
    var lista = mios(), jug = lista.filter(decidido).sort(function (a, b) { return clave(a) < clave(b) ? 1 : -1; }), gana = function (m) { return m.ganador && (m.ganador === m.regA ? esMia(m.regA) : esMia(m.regB)); };
    var gan = jug.filter(gana).length, racha = 0; for (var i = 0; i < jug.length; i++) { if (gana(jug[i])) racha++; else break; }
    h += '<div class="pf"><div class="avatar">' + esc(S.yo.nombre.charAt(0)) + '</div><div class="stats"><div><b>' + jug.length + '</b><small>Jugados</small></div><div><b>' + gan + '</b><small>Ganados</small></div><div><b>' + racha + '</b><small>Racha</small></div></div><button class="link" data-j="yo-cambiar">No soy yo</button></div>';
    var pend = lista.filter(function (m) { return !decidido(m); });
    h += '<div class="et sep">Mi agenda</div>' + (pend.length ? pend.map(tMatch).join('') : '<div class="vacio vacio-b">No tienes partidos programados por ahora.</div>');
    h += '<div class="et sep">Mi historial</div>' + (jug.length ? jug.map(tMatch).join('') : '<div class="vacio vacio-b">Aún no has jugado partidos.</div>');
    return h;
  }

  // ---------- render y eventos ----------
  function render() {
    var el = $('#app'); if (!el) return;
    var y = window.pageYOffset, foco = document.activeElement && document.activeElement.id;
    var val = foco ? document.activeElement.value : null, pos = foco && document.activeElement.selectionStart;
    el.innerHTML = S.estado === 'cargando' ? '<div class="vacio" style="margin-top:30vh">Cargando torneo…</div>' : S.estado === 'torneo' ? vistaTorneo() : S.estado === 'perfil' ? vistaPerfilG() : vistaEntrada();
    document.title = S.estado === 'torneo' && S.torneo ? tituloT(S.torneo) + ' · Court OS' : S.estado === 'perfil' ? 'Mi perfil · Court OS' : 'Court OS · Torneos';
    if (S.modal) el.insertAdjacentHTML('beforeend', modalPerfil());
    if (S.am) el.insertAdjacentHTML('beforeend', modalCuenta());
    if (S.ins && S.pago) el.insertAdjacentHTML('beforeend', modalIns());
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
    else if (a === 'seg') { S.seg = b.dataset.s; render(); }
    else if (a === 'sub') { S.sub = b.dataset.s; render(); }
    else if (a === 'cat') { S.catR = b.dataset.c; render(); }
    else if (a === 'cat-p') { S.catP = b.dataset.c; render(); }
    else if (a === 'cat-i') { S.catI = b.dataset.c; render(); }
    else if (a === 'ir-cat') { S.catR = b.dataset.c; S.nav = 'cuadros'; window.scrollTo(0, 0); render(); }
    else if (a === 'dia') { S.dia = b.dataset.c; render(); }
    else if (a === 'solo') { S.solo = !S.solo; render(); }
    else if (a === 'yo') { var j = jugadoresLista().filter(function (x) { return x.key === b.dataset.k; })[0]; if (j) { fijarYo(j); render(); } }
    else if (a === 'perfil-abrir') { if (S.perfil) { if (S.estado !== 'perfil') S.antes = S.estado; S.estado = 'perfil'; window.scrollTo(0, 0); render(); } else if (conCuenta() && !S.user) abrirAuth('crear'); else abrirWz(); }
    else if (a === 'perfil-editar') abrirWz();
    else if (a === 'ins-nueva') abrirIns(); else if (a === 'ins-abono') abrirIns(b.dataset.r); else if (a === 'ins-x') { S.ins = null; render(); } else if (a === 'ins-ok') enviarIns();
    else if (a === 'ins-tar' && S.ins) { S.ins.tar = b.dataset.t; S.ins.manual = false; fijarMonto(); render(); }
    else if (a === 'ins-monto' && S.ins) { S.ins.monto = b.dataset.v; S.ins.manual = true; render(); }
    else if (a === 'ins-copiar' && S.ins) { var dt = (S.pago && S.pago.datos) || ''; if (navigator.clipboard) navigator.clipboard.writeText(dt).catch(function () {}); S.ins.copiado = true; render(); }
    else if (a === 'au-x') { S.am = null; render(); } else if (a === 'au-ok') enviarAuth(); else if (a === 'au-entrar') { S.am.modo = 'entrar'; S.am.err = ''; render(); } else if (a === 'au-crear') { S.am.modo = 'crear'; S.am.err = ''; render(); } else if (a === 'au-olvido') olvidoClave();
    else if (a === 'salir') { auth.signOut().then(function () { if (S.estado === 'perfil') S.estado = S.antes || 'inicio'; S.vincPend = false; render(); }); }
    else if (a === 'wz-x') { S.modal = false; S.wz = null; render(); }
    else if (a === 'wz-set') { var wk = b.dataset.k, wv = b.dataset.v; S.wz.d[wk] = wk === 'nivel' ? +wv : (S.wz.d[wk] === wv ? '' : wv); render(); }
    else if (a === 'wz-sig') { S.wz.paso++; render(); }
    else if (a === 'wz-atras') { S.wz.paso--; render(); }
    else if (a === 'wz-fin') { var d = S.wz.d; d.nombre = (d.nombre || '').trim().replace(/\s+/g, ' '); if (d.nombre) { S.perfil = d; if (S.user) { S.vincPend = false; guardarPerfilNube(d).catch(function (e) { console.error(e); alert('No se pudo guardar tu perfil. Inténtalo de nuevo.'); }); } else { ls('cj_perfil', d); S.yo = null; if (S.codigo) ls('cj_yo_' + S.codigo, null); } } S.modal = false; S.wz = null; render(); }
    else if (a === 'volver-torneo') { S.estado = 'torneo'; window.scrollTo(0, 0); render(); }
    else if (a === 'avisos') activarAvisos();
    else if (a === 'seguir') { var sg = ls('cj_sigo') || []; var ix = sg.indexOf(S.codigo); if (ix >= 0) sg.splice(ix, 1); else sg.unshift(S.codigo); ls('cj_sigo', sg); render(); }
    else if (a === 'compartir') { var url = location.origin + '/?t=' + S.codigo; var listo = function () { S.copiado = true; render(); setTimeout(function () { S.copiado = false; render(); }, 2200); }; if (navigator.share) navigator.share({ title: tituloT(S.torneo), url: url }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(url).then(listo, function () {}); }
    else if (a === 'modal-x') { if (e.target === b) { S.modal = false; render(); } }
    else if (a === 'modal-cerrar') { S.modal = false; render(); }
    else if (a === 'perfil-quitar' && S.user) { S.modal = false; S.wz = null; auth.signOut().then(function () { if (S.estado === 'perfil') S.estado = S.antes || 'inicio'; S.vincPend = false; render(); }); }
    else if (a === 'perfil-quitar') { if (S.estado === 'perfil') S.estado = S.antes || 'inicio'; S.perfil = null; ls('cj_perfil', null); S.yo = null; if (S.codigo) ls('cj_yo_' + S.codigo, null); S.modal = false; render(); }
    else if (a === 'ftor') { S.f = b.dataset.c; render(); }
    else if (a === 'yo-cambiar') { S.vincPend = true; soltarYo(); render(); }
  }
  function entrada(e) { if (e.target.id === 'au_ok') { if (S.am) S.am.acepta = e.target.checked; return; } if (e.target.id === 'in_ok') { if (S.ins) S.ins.acepta = e.target.checked; return; } if (S.ins && /^in_/.test(e.target.id)) { var im = { in_comp: 'comp', in_monto: 'monto', in_cat: 'cat' }, k = im[e.target.id]; if (k) { var v = e.target.value; if (k === 'monto') { v = v.replace(/\D/g, ''); S.ins.manual = true; } S.ins[k] = v; if (k === 'cat') { S.ins.manual = false; fijarMonto(); render(); } } return; } if (S.am && /^au_/.test(e.target.id)) { var am = { au_nom: 'nombre', au_mail: 'correo', au_pass: 'clave' }; S.am[am[e.target.id]] = e.target.value; return; } var wm = { wn: 'nombre', wc: 'ciudad', wa: 'anio' }; if (wm[e.target.id] && S.wz) { S.wz.d[wm[e.target.id]] = e.target.value; var sg = $('[data-j=wz-sig]'); if (sg && e.target.id === 'wn') sg.disabled = !e.target.value.trim(); } if (e.target.id === 'tq') { S.q = e.target.value; var tl = $('#tl'); if (tl) tl.innerHTML = listaT(); } if (e.target.id === 'jq') { S.jq = e.target.value; var l = $('#jl'); if (l) l.innerHTML = listaJ(); } if (e.target.id === 'yoq') { var s = $('#sug'); if (s) s.innerHTML = sugerencias(e.target.value); } }
  function teclas(e) { if (e.key === 'Enter' && /^au_/.test(e.target.id)) { e.preventDefault(); enviarAuth(); return; } if (e.key === 'Enter' && /^w[nca]$/.test(e.target.id)) { var g = $('[data-j=wz-sig]'); if (g && !g.disabled) g.click(); } }
  function abrirWz(nom) { var p = S.perfil || {}; S.wz = { paso: 0, d: { nombre: p.nombre || nom || '', ciudad: p.ciudad || '', anio: p.anio || '', deporte: p.deporte || 'padel', mano: p.mano || '', pos: p.pos || '', exp: p.exp || '', frec: p.frec || '', nivel: p.nivel == null ? null : p.nivel, meta: p.meta || '' } }; S.modal = true; render(); var wn = $('#wn'); if (wn) wn.focus(); }

  function iniciar() {
    if (typeof firebase === 'undefined') { $('#app').innerHTML = '<div class="vacio" style="margin-top:30vh"><b>Sin conexión</b>Conéctate a internet para abrir el torneo.</div>'; return; }
    // La misma app que /admin: se inicia sesión una sola vez para las dos.
    app = firebase.initializeApp(firebaseConfig); db = app.firestore(); auth = firebase.auth ? app.auth() : null; if (auth) auth.languageCode = 'es'; cargarLista();
    if (auth) auth.onAuthStateChanged(function (u) { enCuenta(u); });
    var root = $('#app'); root.addEventListener('click', click); root.addEventListener('input', entrada); root.addEventListener('change', function (e) { if (e.target.id === 'in_file' && S.ins) { var f = e.target.files && e.target.files[0]; if (!f) return; foto(f, 1000, .62, function (g) { if (!g) { S.ins.err = 'No se pudo leer esa imagen.'; } else { S.ins.img = g; S.ins.err = ''; } render(); }); } else if (e.target.id === 'in_cat') entrada(e); }); root.addEventListener('keydown', teclas);
    var t = (location.search.match(/[?&]t=([A-Za-z0-9]+)/) || [])[1];
    if (t) abrir(t); else render();
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  window.CourtOSJugador = { iniciar: iniciar, estado: S, abrir: abrir };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
