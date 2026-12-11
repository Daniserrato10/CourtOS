// App de jugadores de Court OS. Solo lectura: lee la copia que el organizador publica en publico/{código}.
(function () {
  'use strict';
  var M = window.CompetenciaMotor;
  var firebaseConfig = {
    apiKey: "AIzaSyBdKlceeV0RMyIajOlvvkKjKjsVBOtcF0I", authDomain: "courtos-e6762.firebaseapp.com", projectId: "courtos-e6762",
    storageBucket: "courtos-e6762.firebasestorage.app", messagingSenderId: "31452491361", appId: "1:31452491361:web:8196fcf96b1caed8cbc420"
  };
  var COLORES = ['#0f5c63', '#3f4aa8', '#975a16', '#9b2c6f', '#2f855a', '#c05621', '#2b6cb0', '#6b46c1'];
  var db = null, app = null;
  var S = { codigo: '', torneo: null, estado: 'inicio', cats: [], parejas: {}, cuadros: {}, partidos: [], prog: null, tab: 'mis', cat: '', fase: 'grupos', dia: '', solo: false, yo: null, unsubs: [], cargo: {} };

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
  function colorCat(id) { var i = S.cats.map(function (c) { return c.id; }).indexOf(id); return COLORES[Math.max(i, 0) % COLORES.length]; }
  function catNombre(id) { var c = S.cats.filter(function (x) { return x.id === id; })[0]; return c ? c.nombre : ''; }
  function dosLineas(id) { var n = nombres(id); return '<span class="nom2"><b>' + esc(n[0]) + '</b>' + (n[1] ? '<span>' + esc(n[1]) + '</span>' : '') + '</span>'; }

  // ---------- fechas (hora de Colombia) ----------
  function hoy() { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }); }
  function ahoraMin() { var p = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit' }).split(':'); return (+p[0]) * 60 + (+p[1]); }
  function diaTxt(d, corto) { return new Date(d + 'T12:00:00Z').toLocaleDateString('es-CO', corto ? { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' } : { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); }
  function hora12(h) { var p = h.split(':'), n = +p[0]; return (n % 12 || 12) + ':' + p[1] + ' ' + (n < 12 ? 'a. m.' : 'p. m.'); }
  function clave(m) { return m.dia && m.hora ? m.dia + ' ' + m.hora : '9999'; }
  function canchaNombre(id) { var c = S.prog && (S.prog.canchas || []).filter(function (x) { return x.id === id; })[0]; return c ? c.nombre : ''; }
  function decidido(m) { return m.estado === 'JUGADO' || m.estado === 'WO' || m.estado === 'RETIRO'; }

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
      var g = ls('cj_torneos') || []; g = g.filter(function (x) { return x.codigo !== codigo; }); g.unshift({ codigo: codigo, nombre: S.torneo.nombre }); ls('cj_torneos', g.slice(0, 12));
      S.yo = ls('cj_yo_' + codigo); S.tab = 'mis';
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
  function setsTxt(m, i) {
    if (!(m.sets || []).length && m.resumen) return '<span>' + m.resumen[i] + '</span>';
    return (m.sets || []).map(function (s) { return '<span>' + (s[2] ? '[' + s[i] + ']' : s[i]) + '</span>'; }).join('');
  }
  function cuando(m) {
    if (!m.dia || !m.hora) return 'Horario por definir';
    return diaTxt(m.dia, true) + ' · ' + hora12(m.hora) + (m.canchaId ? ' · ' + esc(canchaNombre(m.canchaId)) : '');
  }
  function tarjeta(m, o) {
    o = o || {};
    var dec = decidido(m), vivo = !!m.vivo && !dec, mio = esMia(m.regA) || esMia(m.regB);
    var fila = function (l, i) {
      var id = m['reg' + l], gana = dec && m.ganador && m.ganador === id, vacio = !id || esBye(id) || esPend(id);
      var punto = vivo && m.vivo.puntos ? '<span class="pill vivo">' + esc(m.vivo.puntos[i === 0 ? 'a' : 'b']) + '</span>' : '';
      var vs = vivo && m.vivo.sets ? m.vivo.sets.map(function (x) { return '<span>' + (i === 0 ? x.a : x.b) + '</span>'; }).join('') : '';
      return '<div class="pt-lado' + (gana ? ' gana' : '') + (vacio ? ' vacio-l' : '') + '"><span class="n' + (esMia(id) ? ' yo' : '') + '">' + esc(lado(m, l)) + '</span><span class="pt-sets">' + (dec ? setsTxt(m, i) : vs) + punto + '</span></div>';
    };
    var est = m.estado === 'WO' ? '<span class="pill am">W.O.</span>' : m.estado === 'RETIRO' ? '<span class="pill am">Retiro</span>' : dec ? '<span class="pill ok">Finalizado</span>' : vivo ? '<span class="pill vivo">● En vivo</span>' : m.estado === 'BYE' ? '<span class="pill">Pasa libre</span>' : '<span class="pill az">Por jugar</span>';
    var fase = m.fase === 'grupo' ? 'Grupo ' + m.grupo : nombreRonda(m);
    var cab = '<div class="pt-cab"><span class="cat">' + (o.cat ? esc(catNombre(m.categoriaId)) : '') + '</span><span>' + esc(fase) + '</span></div>';
    return '<div class="pt' + (mio ? ' mio' : '') + '" style="--c:' + colorCat(m.categoriaId) + '">' + cab + fila('A', 0) + fila('B', 1) + '<div class="pt-pie">' + est + '<span>' + cuando(m) + '</span></div></div>';
  }
  function nombreRonda(m) { var f = (m.totalRondas || 1) - m.ronda; return f === 0 ? 'Final' : f === 1 ? 'Semifinal' : f === 2 ? 'Cuartos de final' : f === 3 ? 'Octavos de final' : 'Ronda ' + m.ronda; }

  // ---------- pantallas ----------
  function vistaInicio() {
    var g = ls('cj_torneos') || [];
    return '<div class="inicio"><div><div class="logo">C</div><h1>Tu torneo,<br><span>en tu bolsillo.</span></h1><p>Partidos, cuadros y marcadores en vivo.</p></div>' +
      instalar() +
      (S.error ? '<div class="aviso">' + esc(S.error) + '</div>' : '') +
      '<div><div class="sec" style="margin-top:0">Código del torneo</div><div class="campo"><input id="cod" maxlength="12" placeholder="Ej. K7M2QX4P" autocomplete="off" autocapitalize="characters"><button class="btn pri" data-j="abrir">Entrar</button></div></div>' +
      (g.length ? '<div><div class="sec" style="margin-top:0">Tus torneos</div><div class="lista-t">' + g.map(function (t) { return '<button data-j="abrir-g" data-c="' + esc(t.codigo) + '">' + esc(t.nombre) + '<span>' + esc(t.codigo) + '</span></button>'; }).join('') + '</div></div>' : '') + '</div>';
  }
  function icono(n) {
    var p = { mis: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>', cuadros: '<path d="M3 5h5v5H3zM3 14h5v5H3zM16 9.5h5v5h-5z"/><path d="M8 7.5h3v9H8M11 12h5"/>', horarios: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', vivo: '<circle cx="12" cy="12" r="3"/><path d="M6 6a8 8 0 0 0 0 12M18 6a8 8 0 0 1 0 12"/>' }[n];
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  }
  function faltaTxt(m) {
    if (!m.dia || !m.hora) return 'El organizador aún no lo programa';
    var h = hoy();
    if (m.dia === h) { var d = (+m.hora.slice(0, 2)) * 60 + (+m.hora.slice(3)) - ahoraMin(); if (d <= 0) return 'Hoy · ya te toca'; return 'Hoy · en ' + (d >= 60 ? Math.floor(d / 60) + ' h ' + (d % 60 ? d % 60 + ' min' : '') : d + ' min'); }
    var dias = Math.round((new Date(m.dia + 'T12:00:00Z') - new Date(h + 'T12:00:00Z')) / 86400000);
    return dias === 1 ? 'Mañana' : dias > 1 ? diaTxt(m.dia, true) : diaTxt(m.dia, true);
  }
  // Instalación: en Android usa el aviso del navegador; en iPhone explica cómo añadirla.
  var avisoInst = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); avisoInst = e; render(); });
  function instalada() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function instalar() {
    if (instalada() || ls('cj_noinst')) return '';
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!avisoInst && !ios) return '';
    return '<div class="instala"><span class="ic">C</span><span class="tx">Instala la app<small>' + (avisoInst ? 'Ábrela como una app, sin buscar el enlace' : 'Toca Compartir y luego "Añadir a pantalla de inicio"') + '</small></span>' + (avisoInst ? '<button class="btn pri" data-j="instalar">Instalar</button>' : '') + '<button class="x" data-j="noinst" aria-label="Cerrar">×</button></div>';
  }
  function hayVivo() { return S.partidos.some(function (m) { return m.vivo && !decidido(m); }); }
  function vistaTorneo() {
    var t = S.torneo, tabs = [['mis', 'Mis partidos'], ['cuadros', 'Cuadros'], ['horarios', 'Horarios'], ['vivo', 'En vivo']];
    var cuerpo = !S.cargo.partidos || !S.cargo.parejas ? '<div class="vacio">Cargando…</div>' : S.tab === 'mis' ? vistaMis() : S.tab === 'cuadros' ? vistaCuadros() : S.tab === 'horarios' ? vistaHorarios() : vistaVivo();
    return '<div class="top"><div class="fila"><span class="marca">Court OS</span><button data-j="salir">Mis torneos</button></div><h1>' + esc(t.nombre) + '</h1><small>' + (t.fechaInicio ? esc(diaTxt(t.fechaInicio, true)) + ' · ' : '') + 'Código ' + esc(S.codigo) + '</small></div>' + instalar() + '<div class="main">' + cuerpo + '</div>' +
      '<nav class="tabbar">' + tabs.map(function (x) { return '<button class="' + (S.tab === x[0] ? 'on' : '') + '" data-j="tab" data-t="' + x[0] + '">' + icono(x[0]) + x[1] + (x[0] === 'vivo' && hayVivo() ? '<i class="pto"></i>' : '') + '</button>'; }).join('') + '</nav>';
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
  function vistaMis() {
    if (!S.yo) return '<div class="yo-caja"><h2>¿Quién eres?</h2><p>Escribe tu nombre o apellido para ver solo tus partidos.</p><input id="yoq" autocomplete="off" placeholder="Tu nombre"><div class="sug" id="sug"></div></div>';
    var mios = S.partidos.filter(function (m) { return m.estado !== 'BYE' && (esMia(m.regA) || esMia(m.regB)); }).sort(function (a, b) { return clave(a) < clave(b) ? -1 : clave(a) > clave(b) ? 1 : 0; });
    var h = '<div class="quien"><b>' + esc(S.yo.nombre) + '</b><button data-j="yo-cambiar">No soy yo</button></div>';
    if (!mios.length) return h + '<div class="vacio"><b>Aún no tienes partidos</b>Cuando el organizador los programe, aparecerán aquí.</div>';
    var pend = mios.filter(function (m) { return !decidido(m); }), jug = mios.filter(decidido);
    var prox = pend.filter(function (m) { return m.regA && m.regB && !esBye(m.regA) && !esBye(m.regB) && !esPend(m.regA) && !esPend(m.regB); })[0] || pend[0];
    if (prox) {
      var rival = esMia(prox.regA) ? lado(prox, 'B') : lado(prox, 'A');
      h += '<div class="proximo"><small>Tu próximo partido</small><div class="cuando">' + (prox.dia && prox.hora ? esc(hora12(prox.hora)) : 'Por definir') + '</div><div class="falta">' + esc(faltaTxt(prox)) + '</div><div class="vs"><i>VS</i>' + esc(rival) + '</div>' + (prox.canchaId ? '<span class="donde">' + esc(canchaNombre(prox.canchaId)) + '</span>' : '') + '</div>';
    }
    if (pend.length) h += '<div class="sec">Por jugar</div>' + pend.map(function (m) { return tarjeta(m, { cat: true }); }).join('');
    if (jug.length) h += '<div class="sec">Jugados</div>' + jug.reverse().map(function (m) { return tarjeta(m, { cat: true }); }).join('');
    return h;
  }

  function entradasGrupo(g) { return g.regs.filter(function (id) { return !esBye(id); }).map(function (id, i) { return { id: id, orden: i }; }); }
  function vistaCuadros() {
    if (!S.cats.length) return '<div class="vacio"><b>Sin categorías todavía</b></div>';
    if (!S.cat || !S.cats.some(function (c) { return c.id === S.cat; })) S.cat = S.cats[0].id;
    var cu = S.cuadros[S.cat], h = '<div class="chips">' + S.cats.map(function (c) { return '<button class="chip' + (c.id === S.cat ? ' on' : '') + '" data-j="cat" data-c="' + c.id + '">' + esc(c.nombre) + '</button>'; }).join('') + '</div>';
    if (!cu) return h + '<div class="vacio"><b>El cuadro aún no está listo</b>El organizador lo publicará pronto.</div>';
    var mios = S.partidos.filter(function (p) { return p.categoriaId === S.cat; }), fase = cu.formato === 'GRUPOS' ? S.fase : 'elim';
    if (cu.formato === 'GRUPOS') h += '<div class="seg"><button class="' + (fase === 'grupos' ? 'on' : '') + '" data-j="fase" data-f="grupos">Fase de grupos</button><button class="' + (fase === 'elim' ? 'on' : '') + '" data-j="fase" data-f="elim">Eliminatoria</button></div>';
    if (fase === 'grupos') {
      return h + cu.grupos.map(function (g) {
        var pg = mios.filter(function (p) { return p.fase === 'grupo' && p.grupo === g.label; }), tabla = M.clasificar(entradasGrupo(g), pg);
        return '<div class="grupo"><h3>Grupo ' + esc(g.label) + '</h3><div class="pos"><div class="pos-cab"><span>#</span><span>Pareja</span><span>PJ</span><span>G-P</span><span>Sets</span></div>' +
          tabla.map(function (f) { return '<div class="pos-f' + (f.posicion <= cu.avanzan ? ' pasa' : '') + (esMia(f.id) ? ' yo' : '') + '"><span class="r">' + f.posicion + '</span>' + dosLineas(f.id) + '<span>' + f.pj + '</span><span>' + f.g + '-' + f.p + '</span><span>' + f.setsF + '-' + f.setsC + '</span></div>'; }).join('') +
          '</div><div class="grupo-partidos">' + pg.filter(function (m) { return m.estado !== 'BYE'; }).sort(function (a, b) { return clave(a) < clave(b) ? -1 : 1; }).map(function (m) { return tarjeta(m); }).join('') + '</div></div>';
      }).join('');
    }
    var elim = mios.filter(function (p) { return p.fase === 'elim'; }), rondas = {};
    elim.forEach(function (m) { (rondas[m.ronda] = rondas[m.ronda] || []).push(m); });
    if (!elim.length) return h + '<div class="vacio"><b>La eliminatoria aún no está lista</b></div>';
    return h + '<div class="llave">' + Object.keys(rondas).sort(function (a, b) { return a - b; }).map(function (r) {
      return '<div class="ronda"><h4>' + esc(nombreRonda(rondas[r][0])) + '</h4>' + rondas[r].sort(function (a, b) { return a.pos - b.pos; }).map(function (m) { return tarjeta(m); }).join('') + '</div>';
    }).join('') + '</div>';
  }

  function diasConPartidos() { var v = {}; S.partidos.forEach(function (m) { if (m.dia && m.canchaId) v[m.dia] = 1; }); return Object.keys(v).sort(); }
  function vistaHorarios() {
    var dias = diasConPartidos();
    if (!dias.length) return '<div class="vacio"><b>Aún no hay horarios</b>Cuando el organizador programe los partidos, aparecerán aquí.</div>';
    if (!S.dia || dias.indexOf(S.dia) < 0) S.dia = dias.indexOf(hoy()) >= 0 ? hoy() : dias[0];
    var h = '<div class="chips">' + dias.map(function (d) { return '<button class="chip' + (d === S.dia ? ' on' : '') + '" data-j="dia" data-d="' + d + '">' + esc(diaTxt(d, true)) + '</button>'; }).join('') + '</div>';
    h += '<div class="chips"><button class="chip' + (!S.cat || S.cat === '*' ? ' on' : '') + '" data-j="cat-h" data-c="*">Todas</button>' + S.cats.map(function (c) { return '<button class="chip' + (S.cat === c.id ? ' on' : '') + '" data-j="cat-h" data-c="' + c.id + '">' + esc(c.nombre) + '</button>'; }).join('') + '</div>';
    if (S.yo) h += '<div class="filtros"><label><input type="checkbox" data-j="solo"' + (S.solo ? ' checked' : '') + '> Solo mis partidos</label></div>';
    var l = S.partidos.filter(function (m) { return m.dia === S.dia && m.canchaId && m.estado !== 'BYE' && (!S.cat || S.cat === '*' || m.categoriaId === S.cat) && (!S.solo || esMia(m.regA) || esMia(m.regB)); }).sort(function (a, b) { return a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : canchaNombre(a.canchaId).localeCompare(canchaNombre(b.canchaId)); });
    if (!l.length) return h + '<div class="vacio"><b>No hay partidos este día</b></div>';
    var porHora = {}; l.forEach(function (m) { (porHora[m.hora] = porHora[m.hora] || []).push(m); });
    return h + Object.keys(porHora).sort().map(function (hr) {
      return '<div class="hora"><b>' + esc(hora12(hr)) + '</b><div>' + porHora[hr].map(function (m) { return tarjeta(m, { cat: true }); }).join('') + '</div></div>';
    }).join('');
  }

  function vistaVivo() {
    var v = S.partidos.filter(function (m) { return m.vivo && !decidido(m); });
    var h = '';
    if (v.length) h += '<div class="sec" style="margin-top:0">En juego ahora</div>' + v.map(function (m) { return tarjeta(m, { cat: true }); }).join('');
    else h += '<div class="vacio" style="padding:20px 10px"><b>No hay partidos en juego ahora</b>Aquí verás el marcador punto a punto.</div>';
    var hd = hoy(), min = ahoraMin();
    var sig = S.partidos.filter(function (m) { return m.dia === hd && m.canchaId && !decidido(m) && !m.vivo && m.estado === 'PENDIENTE' && (+m.hora.slice(0, 2)) * 60 + (+m.hora.slice(3)) >= min - 30; }).sort(function (a, b) { return a.hora < b.hora ? -1 : 1; }).slice(0, 6);
    if (sig.length) h += '<div class="sec">Próximos hoy</div>' + sig.map(function (m) { return tarjeta(m, { cat: true }); }).join('');
    var rec = S.partidos.filter(function (m) { return decidido(m) && m.dia === hd; }).sort(function (a, b) { return a.hora < b.hora ? 1 : -1; }).slice(0, 6);
    if (rec.length) h += '<div class="sec">Resultados de hoy</div>' + rec.map(function (m) { return tarjeta(m, { cat: true }); }).join('');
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
    else if (a === 'salir') { cerrar(); S.estado = 'inicio'; S.error = ''; try { history.replaceState(null, '', location.pathname); } catch (x) {} render(); }
    else if (a === 'tab') { S.tab = b.dataset.t; window.scrollTo(0, 0); render(); }
    else if (a === 'cat') { S.cat = b.dataset.c; render(); }
    else if (a === 'cat-h') { S.cat = b.dataset.c === '*' ? '*' : b.dataset.c; render(); }
    else if (a === 'fase') { S.fase = b.dataset.f; render(); }
    else if (a === 'dia') { S.dia = b.dataset.d; render(); }
    else if (a === 'solo') { S.solo = b.checked; render(); }
    else if (a === 'yo') { var j = jugadoresLista().filter(function (x) { return x.key === b.dataset.k; })[0]; if (j) { S.yo = { key: j.key, nombre: j.nombre }; ls('cj_yo_' + S.codigo, S.yo); render(); } }
    else if (a === 'yo-cambiar') { S.yo = null; ls('cj_yo_' + S.codigo, null); render(); }
  }
  function entrada(e) {
    if (e.target.id === 'yoq') { var s = $('#sug'); if (s) s.innerHTML = sugerencias(e.target.value); }
  }
  function teclas(e) { if (e.key === 'Enter' && e.target.id === 'cod') abrir(e.target.value); }

  function iniciar() {
    if (typeof firebase === 'undefined') { $('#app').innerHTML = '<div class="vacio" style="margin-top:30vh"><b>Sin conexión</b>Conéctate a internet para abrir el torneo.</div>'; return; }
    app = firebase.initializeApp(firebaseConfig); db = firebase.firestore();
    var root = $('#app'); root.addEventListener('click', click); root.addEventListener('input', entrada); root.addEventListener('keydown', teclas); root.addEventListener('change', function (e) { if (e.target.dataset && e.target.dataset.j === 'solo') click(e); });
    var t = (location.search.match(/[?&]t=([A-Za-z0-9]+)/) || [])[1];
    if (t) abrir(t); else render();
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  window.CourtOSJugador = { iniciar: iniciar, estado: S, abrir: abrir };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
