// Firebase de mentira para el demo: los datos viven en localStorage y se comparten entre pestañas.
(function () {
  // El demo no comparte nada guardado con la app real, ni se instala.
  ['getItem', 'setItem', 'removeItem'].forEach(function (m) { var real = Storage.prototype[m]; Storage.prototype[m] = function (k, v) { return real.call(this, 'demo:' + k, v); }; });
  if (navigator.serviceWorker) navigator.serviceWorker.register = function () { return Promise.resolve(); };
  // Los enlaces a la app real se quedan dentro del demo.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href="/"], a[href="/admin"]');
    if (a) { e.preventDefault(); location.href = a.getAttribute('href') === '/' ? '/demo' : '/demo/admin'; }
  }, true);
  var LLAVE = 'courtos_demo_v4', ADMIN = 'demo-admin', JUG = 'demo-jugador', COD = 'DEMO2345';
  var clon = function (x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); };
  var DB, oyentes = [], seq = 0;
  function dia(n) { var d = new Date(Date.now() + n * 86400000); return d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }); }
  function semilla(sit) {
    var db = {}, ahora = Date.now(), T = 'users/' + ADMIN + '/torneos/t1';
    function put(p, id, d) { (db[p] = db[p] || {})[id] = d; }
    var pago = { activo: true, datos: 'Nequi 300 000 0000 (demo)', minimo: 100000, limite: dia(20) };
    var cats = [['c1', 'Tercera', 380000, 340000], ['c2', 'Cuarta', 340000, 300000], ['c3', 'Quinta', 320000, 280000]];
    put('users', ADMIN, { email: 'admin@demo.test', plan: 'PRO', planHasta: ahora + 3e10, creadoEn: ahora, terminosAceptadosEn: ahora, introVista: true });
    put('users/' + ADMIN + '/torneos', 't1', { nombre: 'Copa Demo', deporte: 'PADEL', modalidad: 'PAREJAS', ciudad: 'Bucaramanga', fechaInicio: dia(30), fechaFin: dia(32), creadoEn: ahora, ownerPro: true, introVista: true,
      publicoCodigo: COD, pagoLinea: pago, tarifaBaseNombre: 'Con camiseta', tarifas: [{ id: 'sin', nombre: 'Sin camiseta' }], tarifaActiva: 'regular', tarifasActivas: ['regular', 'sin'] });
    cats.forEach(function (c, i) { put(T + '/categorias', c[0], { nombre: c[1], orden: i, valorInscripcion: c[2], modalidad: 'PAREJAS', precios: { sin: c[3] } }); });
    [['cta-nequi', 'Nequi'], ['cta-efectivo', 'Efectivo']].forEach(function (c) { put(T + '/cuentas', c[0], { nombre: c[1] }); });
    var nombres = [['Andrés Rueda', 'Felipe Gil'], ['Mateo Prada', 'Juan Jaimes'], ['Camilo Peña', 'Santiago León'], ['Nicolás Rojas', 'Julián Galvis'], ['Esteban Díaz', 'Carlos Saenz'], ['Pablo Toloza', 'Iván Linares']];
    nombres.forEach(function (n, k) {
      var c = cats[k % 3], sin = k % 2, valor = sin ? c[3] : c[2], pagado = [valor, 150000, 0][k % 3], m = valor / 2, p1 = Math.min(pagado, m), p2 = pagado - p1;
      put(T + '/inscripciones', 'i' + k, { categoriaId: c[0], categoriaNombre: c[1], j1Nombre: n[0], j2Nombre: n[1], individual: false, valor: valor, valorLista: valor, mitadJ1: m, mitadJ2: m, pagadoJ1: p1, pagadoJ2: p2,
        tarifaId: sin ? 'sin' : 'regular', tarifaNombre: sin ? 'Sin camiseta' : 'Con camiseta', estadoPago: pagado >= valor ? 'APROBADO' : pagado ? 'PARCIAL' : 'PENDIENTE', estadoIns: pagado >= valor ? 'CONFIRMADA' : 'PENDIENTE', fecha: ahora - k * 3600000 });
      if (pagado) put(T + '/movimientos', 'm' + k, { tipo: 'INGRESO', concepto: 'Inscripción ' + n[0] + ' / ' + n[1], categoria: 'Inscripciones', valor: pagado, cuentaId: 'cta-nequi', fecha: ahora - k * 3600000, estado: 'ACTIVO' });
    });
    put(T + '/movimientos', 'g1', { tipo: 'GASTO', concepto: 'Arriendo de canchas', categoria: 'Canchas', valor: 400000, cuentaId: 'cta-efectivo', fecha: ahora - 86400000, estado: 'ACTIVO' });
    put('publico', COD, { ownerUid: ADMIN, torneoId: 't1', nombre: 'Copa Demo', ciudad: 'Bucaramanga', fechaInicio: dia(30), fechaFin: dia(32), activo: true, actualizado: ahora });
    cats.forEach(function (c, i) { put('publico/' + COD + '/categorias', c[0], { nombre: c[1], orden: i }); });
    var precios = function (k) { var o = {}; cats.forEach(function (c) { o[c[0]] = c[k]; }); return o; };
    put('publico/' + COD + '/config', 'pago', Object.assign({ tarifas: [{ id: 'regular', nombre: 'Con camiseta', precios: precios(2) }, { id: 'sin', nombre: 'Sin camiseta', precios: precios(3) }] }, pago));
    put('jugadores', JUG, { nombre: 'Jugador Demo', email: 'jugador@demo.test', perfil: { nombre: 'Jugador Demo', nivel: 3 } });
    presupuesto(put, T);
    torneoJugado(put, 't2', 'DEMOJUEG', 'Liga en Juego', 0, false);
    torneoJugado(put, 't3', 'DEMOFINA', 'Copa Finalizada', -20, true);
    situacion(put, db, sit || '', T);
    return db;
  }
  var FOTO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="320"><rect width="240" height="320" fill="#EEEDE7"/><text x="120" y="160" font-family="sans-serif" font-size="18" font-weight="700" text-anchor="middle">Comprobante demo</text></svg>');
  function presupuesto(put, T) {
    [['INGRESO', 'Inscripciones', 4000000], ['INGRESO', 'Patrocinios', 1500000], ['GASTO', 'Canchas', 1200000], ['GASTO', 'Premios', 900000], ['GASTO', 'Bolas', 300000]].forEach(function (l, i) {
      put(T + '/presupuesto', 'pl' + i, { tipo: l[0], concepto: l[1], orden: i + 1, valor: l[2], presupuestado: l[2] });
    });
  }
  // Torneo con cuadros y horarios: a medias (con un partido en vivo) o terminado.
  function torneoJugado(put, tid, cod, nombre, desfase, terminado) {
    var M = window.CompetenciaMotor, ahora = Date.now(), T = 'users/' + ADMIN + '/torneos/' + tid, P = 'publico/' + cod;
    var canchas = [1, 2, 3].map(function (n) { return { id: 'k' + n, nombre: 'Cancha ' + n }; }), dias = [dia(desfase), dia(desfase + 1)];
    var prog = { canchas: canchas, duracion: 60, intervalo: 30, descanso: 30, inicio: '08:00', fin: '21:00', dias: dias };
    var info = { nombre: nombre, ciudad: 'Bucaramanga', fechaInicio: dias[0], fechaFin: dias[1] };
    put('users/' + ADMIN + '/torneos', tid, Object.assign({ deporte: 'PADEL', modalidad: 'PAREJAS', creadoEn: ahora - 1000, ownerPro: true, introVista: true, publicoCodigo: cod, estado: terminado ? 'FINALIZADA' : 'ACTIVA' }, info));
    put('publico', cod, Object.assign({ ownerUid: ADMIN, torneoId: tid, activo: true, actualizado: ahora }, info));
    put(T + '/programacion', 'config', prog); put(P + '/config', 'prog', prog);
    put(T + '/cuentas', 'cta-nequi', { nombre: 'Nequi' });
    var gente = ['Daniel Ortiz', 'Luis Mora', 'Sergio Niño', 'Óscar Cruz', 'Iván Ríos', 'Jorge Vera', 'Pedro Lara', 'Hugo Sierra', 'Tomás Ayala', 'Martín Ruiz', 'David Pinto', 'Álvaro Cano', 'Raúl Duarte', 'Simón Vega', 'Marcos Silva', 'Elías Nova', 'Bruno Parra', 'Samuel Ortiz', 'Gabriel Luna', 'Emilio Paz', 'Lucas Roa', 'Adrián Mesa', 'Cristian Gómez'];
    var k = 0, turno = 0, n = 0, vivo = !terminado;
    [['q', 'Cuarta', 8, 'GRUPOS'], ['t', 'Tercera', 4, 'ELIM']].forEach(function (c, ci) {
      var cid = c[0], regs = [];
      put(T + '/categorias', cid, { nombre: c[1], orden: ci, valorInscripcion: 300000, modalidad: 'PAREJAS' }); put(P + '/categorias', cid, { nombre: c[1], orden: ci });
      for (var i = 0; i < c[2]; i++) {
        var id = tid + cid + i, a = (ci === 0 && i === 0) ? 'Jugador Demo' : gente[k++ % gente.length], b = gente[k++ % gente.length];
        regs.push(id);
        put(T + '/inscripciones', id, { categoriaId: cid, categoriaNombre: c[1], j1Nombre: a, j2Nombre: b, individual: false, valor: 300000, valorLista: 300000, mitadJ1: 150000, mitadJ2: 150000, pagadoJ1: 150000, pagadoJ2: 150000, estadoPago: 'APROBADO', estadoIns: 'CONFIRMADA', fecha: ahora - i });
        put(P + '/parejas', id, { categoriaId: cid, nombres: [a, b] });
        put(T + '/movimientos', 'p' + id, { tipo: 'INGRESO', concepto: 'Inscripción ' + a + ' / ' + b, categoria: 'Inscripciones', valor: 300000, cuentaId: 'cta-nequi', fecha: ahora - i, estado: 'ACTIVO' });
      }
      var r = M.construir({ formato: c[3], regs: regs, grupos: c[3] === 'GRUPOS' ? 2 : 0, avanzan: c[3] === 'GRUPOS' ? 2 : 0, modo: 'cross' }), ids = {}, mapa = {};
      r.partidos.forEach(function (p) { ids[p.key] = cid + '-' + p.key; });
      r.partidos.forEach(function (p) { var m = clon(p); m.id = ids[p.key]; m.sigKey = p.sigKey ? ids[p.sigKey] : null; delete m.key; m.categoriaId = cid; m.sets = []; m.ganador = null; mapa[m.id] = m; });
      function jugar(m) {
        var gana = turno % 3 !== 0 ? m.regA : m.regB, A = gana === m.regA;
        M.aplicarResultado(mapa, m.id, { tipo: 'normal', sets: A ? [[6, 3], [6, 4]] : [[4, 6], [2, 6]], ganador: gana, reglas: { mejorDe: 3, decisivo: 'supertb' } }, {});
      }
      var lista = Object.keys(mapa).map(function (x) { return mapa[x]; });
      var grupo = lista.filter(function (m) { return m.fase === 'grupo'; });
      grupo.forEach(function (m, n) { turno++; if (terminado || (n < 9 && n !== 1 && n !== 2)) jugar(m); });
      var cerrado = false;
      if (terminado && grupo.length) { var cg = M.cerrarGrupos({ grupos: r.grupos, avanzan: 2, modoReal: r.modoReal, tamano: r.tamano }, grupo); if (cg.clasificados) { M.poblarEliminatoria(mapa, cg.clasificados, {}); cerrado = true; } }
      var elim = lista.filter(function (m) { return m.fase === 'elim'; }).sort(function (x, y) { return x.ronda - y.ronda || x.pos - y.pos; });
      elim.forEach(function (m) { turno++; if (m.regA && m.regB && (terminado || (c[3] === 'ELIM' && m.ronda === 1 && m.pos === 1))) jugar(m); });
      lista.filter(function (m) { return m.regA && m.regB; }).concat(lista.filter(function (m) { return !m.regA || !m.regB; })).forEach(function (m) {
        var h = 8 + Math.floor(n / 3), d = Math.floor((h - 8) / 6);
        m.dia = dias[Math.min(d, 1)]; m.hora = ('0' + (8 + (h - 8) % 6)).slice(-2) + ':00'; m.canchaId = canchas[n % 3].id; n++;
        var o = clon(m); delete o.id; o.sets = (m.sets || []).map(function (x) { var y = { a: x[0], b: x[1] }; if (x[2]) y.tb = true; return y; });
        if (vivo && o.estado === 'PENDIENTE' && m.regA && m.regB) { vivo = false; o.vivo = { sets: [{ a: 6, b: 4 }, { a: 2, b: 3 }], puntos: { a: '30', b: '15' } }; }
        if (!terminado && o.estado === 'PENDIENTE' && !o.vivo && m.regA === tid + 'q0') o.reprog = ahora;
        put(T + '/partidos', m.id, o); put(P + '/partidos', m.id, o);
      });
      put(T + '/cuadros', cid, { categoriaId: cid, categoriaNombre: c[1], formato: c[3], modoElegido: 'cross', modoReal: r.modoReal, avanzan: c[3] === 'GRUPOS' ? 2 : 0, tamano: r.tamano, grupos: r.grupos, gruposCerrados: cerrado, retirados: {}, reglas: { grupo: { mejorDe: 1, decisivo: 'supertb' }, elim: { mejorDe: 3, decisivo: 'supertb' } }, creadoEn: ahora });
      put(P + '/cuadros', cid, { categoriaId: cid, formato: c[3], avanzan: 2, modoReal: r.modoReal, tamano: r.tamano, grupos: r.grupos, gruposCerrados: cerrado });
    });
  }
  function situacion(put, db, sit, T) {
    var ahora = Date.now(), ins = db[T + '/inscripciones'];
    function reporte(id, o) {
      put('solicitudes', id, Object.assign({ codigo: COD, ownerUid: ADMIN, uid: JUG, ref: 'INS-10001', tipo: 'inscripcion', categoriaId: 'c2', categoriaNombre: 'Cuarta', j1Nombre: 'Jugador Demo', j2Nombre: 'Carlos Prueba', valorJugador: 150000, total: 300000, tarifaId: 'sin', tarifaNombre: 'Sin camiseta', minimo: 100000, monto: 150000, comprobante: FOTO, estado: 'PENDIENTE', creado: ahora - 60000 }, o));
    }
    function aceptada(monto) {
      reporte('s1', { estado: 'ACEPTADA', monto: monto, aplicado: monto, valorIns: 300000 });
      var m = Math.min(monto, 150000);
      put(T + '/inscripciones', 'yo', { categoriaId: 'c2', categoriaNombre: 'Cuarta', j1Nombre: 'Jugador Demo', j2Nombre: 'Carlos Prueba', individual: false, valor: 300000, valorLista: 300000, mitadJ1: 150000, mitadJ2: 150000, pagadoJ1: m, pagadoJ2: monto - m, tarifaId: 'sin', tarifaNombre: 'Sin camiseta', estadoPago: monto >= 300000 ? 'APROBADO' : 'PARCIAL', estadoIns: monto >= 300000 ? 'CONFIRMADA' : 'PENDIENTE', reservada: true, refLinea: 'INS-10001', enLinea: true, uidJugador: JUG, fecha: ahora });
      put(T + '/movimientos', 'yo', { tipo: 'INGRESO', concepto: 'Inscripción Jugador Demo / Carlos Prueba', categoria: 'Inscripciones', valor: monto, cuentaId: 'cta-nequi', fecha: ahora, estado: 'ACTIVO' });
    }
    if (sit === 'porconfirmar') reporte('s1', {});
    if (sit === 'abono') aceptada(150000);
    if (sit === 'pagado') aceptada(300000);
    if (sit === 'rechazado') reporte('s1', { estado: 'RECHAZADA' });
    if (sit === 'pendientes') {
      reporte('s2', { uid: 'otro1', ref: 'INS-20002', j1Nombre: 'Laura Niño', j2Nombre: 'Sara Vera', categoriaId: 'c1', categoriaNombre: 'Tercera', total: 380000, valorJugador: 190000, tarifaId: 'regular', tarifaNombre: 'Con camiseta', monto: 380000 });
      reporte('s3', { uid: 'otro2', ref: 'INS-20003', j1Nombre: 'Pablo Mora', j2Nombre: 'Luis Cano', monto: 50000 });
      ins.i1.refLinea = 'INS-20004';
      reporte('s4', { uid: 'otro3', ref: 'INS-20004', tipo: 'abono', j1Nombre: ins.i1.j1Nombre, j2Nombre: ins.i1.j2Nombre, total: ins.i1.valor, monto: 150000 });
    }
    if (sit === 'gratis') { db.users[ADMIN].plan = 'FREE'; delete db.users[ADMIN].planHasta; }
    Object.keys(db[T + '/inscripciones']).forEach(function (id) { var i = db[T + '/inscripciones'][id]; put('publico/' + COD + '/parejas', id, { categoriaId: i.categoriaId, nombres: [i.j1Nombre, i.j2Nombre] }); });
    // Primera vez: sin cuenta creada todavía.
    if (sit === 'jugnuevo') { delete db.jugadores[JUG]; return; }
    if (sit === 'adminnuevo') { delete db.users[ADMIN]; delete db['users/' + ADMIN + '/torneos']; }
    put('jugadores', JUG, { nombre: 'Jugador Demo', email: 'jugador@demo.test', perfil: { nombre: 'Jugador Demo', nivel: 3 }, vinculos: { DEMOJUEG: { key: 'jugador demo', nombre: 'Jugador Demo' }, DEMOFINA: { key: 'jugador demo', nombre: 'Jugador Demo' } } });
  }
  function leer() { try { return JSON.parse(localStorage.getItem(LLAVE)); } catch (e) { return null; } }
  function guardar() { try { localStorage.setItem(LLAVE, JSON.stringify(DB)); } catch (e) { console.warn('demo sin espacio', e); } }
  DB = leer() || semilla(); guardar();
  // Cambia a una situación: datos nuevos y, si hace falta, sesión cerrada.
  window.demoSituacion = function (sit) { DB = semilla(sit); guardar(); sessionStorage.removeItem(LLAVE + '_fuera_' + JUG); sessionStorage.removeItem(LLAVE + '_fuera_' + ADMIN); if (sit === 'sinsesion' || sit === 'jugnuevo') sessionStorage.setItem(LLAVE + '_fuera_' + JUG, '1');
    if (sit === 'adminnuevo') sessionStorage.setItem(LLAVE + '_fuera_' + ADMIN, '1');
    // Primera vez: se olvida también lo que este navegador ya había visto en el demo.
    if (/nuevo$/.test(sit)) Object.keys(localStorage).forEach(function (k) { if (k.indexOf('demo:') === 0 && k !== 'demo:' + LLAVE) delete localStorage[k]; }); };

  function avisar(rutas) { oyentes.slice().forEach(function (o) { if (!rutas || rutas.indexOf(o.p) >= 0) o.f(); }); }
  window.addEventListener('storage', function (e) { if (e.key === 'demo:' + LLAVE) { DB = leer() || semilla(); avisar(); } });
  // Cómo se vería el aviso en el celular.
  window.demoAviso = function (titulo, texto) {
    var c = document.getElementById('demoAvisos');
    if (!c) { c = document.createElement('div'); c.id = 'demoAvisos'; c.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:100000;width:min(370px,calc(100vw - 20px));max-height:calc(100vh - 80px);overflow:auto;display:flex;flex-direction:column;gap:8px;font-family:-apple-system,sans-serif'; document.body.appendChild(c); }
    var n = document.createElement('div');
    n.style.cssText = 'display:flex;gap:10px;align-items:flex-start;background:rgba(246,246,246,.97);color:#111;border-radius:18px;padding:11px 13px;box-shadow:0 10px 30px rgba(0,0,0,.28);cursor:pointer;flex:none';
    n.innerHTML = '<img src="/icon-192.png" alt="" style="width:36px;height:36px;border-radius:9px;flex:none"><div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:14px"></b><span style="font-size:11.5px;color:#888">ahora</span></div><div style="font-size:13.5px;line-height:1.35"></div></div>';
    n.querySelector('b').textContent = titulo; n.querySelector('b').parentNode.nextSibling.textContent = texto;
    n.onclick = function () { n.remove(); };
    c.appendChild(n);
    setTimeout(function () { n.remove(); }, 12000);
  };
  window.demoReiniciar = function () { localStorage.removeItem(LLAVE); location.reload(); };

  function valorNuevo(prev, v) {
    if (v && v.__op === 'inc') return (Number(prev) || 0) + v.n;
    if (v && v.__op === 'union') { var a = (prev || []).slice(); v.v.forEach(function (x) { if (!a.some(function (y) { return JSON.stringify(y) === JSON.stringify(x); })) a.push(x); }); return a; }
    if (v && v.__op === 'quitar') return (prev || []).filter(function (y) { return !v.v.some(function (x) { return JSON.stringify(y) === JSON.stringify(x); }); });
    return clon(v);
  }
  function poner(o, k, v) { if (v === undefined) return; if (v && v.__op === 'del') delete o[k]; else o[k] = valorNuevo(o[k], v); }
  function mezclar(o, d) { Object.keys(d).forEach(function (k) { var v = d[k]; if (v && typeof v === 'object' && !Array.isArray(v) && !v.__op) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; mezclar(o[k], v); } else poner(o, k, v); }); }
  function escribir(r, tipo, d, op) {
    var c = DB[r._p] = DB[r._p] || {};
    if (tipo === 'delete') delete c[r.id];
    else if (tipo === 'set') { if (op && op.merge) mezclar(c[r.id] = c[r.id] || {}, d); else { var n = {}; Object.keys(d).forEach(function (k) { poner(n, k, d[k]); }); c[r.id] = n; } }
    else { var o = c[r.id] = c[r.id] || {}; Object.keys(d).forEach(function (k) { var ps = k.split('.'), t = o; for (var i = 0; i < ps.length - 1; i++) t = t[ps[i]] = t[ps[i]] || {}; poner(t, ps[ps.length - 1], d[k]); }); }
  }
  function hecho(rutas) { guardar(); avisar(rutas); return Promise.resolve(); }
  function docSnap(r) { var v = (DB[r._p] || {})[r.id]; return { id: r.id, ref: r, exists: !!v, metadata: { fromCache: false, hasPendingWrites: false }, data: function () { return clon(v); } }; }
  function suscribir(p, f) { var o = { p: p, f: f }; oyentes.push(o); setTimeout(f, 0); return function () { var i = oyentes.indexOf(o); if (i >= 0) oyentes.splice(i, 1); }; }
  function doc(p, id) {
    var r = { id: id, _p: p, path: p + '/' + id };
    r.set = function (d, op) { escribir(r, 'set', d, op); return hecho([p]); };
    r.update = function (d) { escribir(r, 'update', d); return hecho([p]); };
    r.delete = function () { escribir(r, 'delete'); return hecho([p]); };
    r.get = function () { return Promise.resolve(docSnap(r)); };
    r.onSnapshot = function (cb) { var antes; return suscribir(p, function () { var s = docSnap(r), j = JSON.stringify([s.exists, s.data()]); if (j === antes) return; antes = j; cb(s); }); };
    r.collection = function (n) { return col(p + '/' + id + '/' + n); };
    return r;
  }
  function col(p, filtros) {
    filtros = filtros || [];
    function vista() {
      var docs = Object.keys(DB[p] || {}).map(function (id) { return docSnap(doc(p, id)); }).filter(function (s) { var d = s.data(); return filtros.every(function (f) { return d[f[0]] === f[2]; }); });
      return { docs: docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false }, forEach: function (f) { docs.forEach(f); }, docChanges: function () { return docs.map(function (d) { return { type: 'added', doc: d }; }); } };
    }
    var q = { doc: function (id) { return doc(p, id || 'x' + Date.now().toString(36) + (++seq)); },
      add: function (d) { var r = q.doc(); return r.set(d).then(function () { return r; }); },
      where: function (c, op, v) { return col(p, filtros.concat([[c, op, v]])); }, orderBy: function () { return q; }, limit: function () { return q; },
      get: function () { return Promise.resolve(vista()); },
      onSnapshot: function (cb) { var antes; return suscribir(p, function () { var s = vista(), j = JSON.stringify(s.docs.map(function (d) { return [d.id, d.data()]; })); if (j === antes) return; antes = j; cb(s); }); } };
    return q;
  }
  var fsdb = { collection: function (p) { return col(p); }, enablePersistence: function () { return Promise.resolve(); }, settings: function () {},
    batch: function () { var ops = [];
      var b = { set: function (r, d, o) { ops.push([r, 'set', d, o]); return b; }, update: function (r, d) { ops.push([r, 'update', d]); return b; }, delete: function (r) { ops.push([r, 'delete']); return b; },
        commit: function () { ops.forEach(function (o) { escribir(o[0], o[1], o[2], o[3]); }); return hecho(ops.map(function (o) { return o[0]._p; })); } };
      return b; } };

  function crearAuth(uid, email) {
    var cbs = [], k = LLAVE + '_fuera_' + uid;
    var a = { currentUser: sessionStorage.getItem(k) ? null : { uid: uid, email: email } };
    function cambiar(u) { a.currentUser = u; cbs.forEach(function (c) { c(u); }); }
    function entrar() { sessionStorage.removeItem(k); var u = { uid: uid, email: email }; cambiar(u); return Promise.resolve({ user: u }); }
    a.onAuthStateChanged = function (c) { cbs.push(c); setTimeout(function () { c(a.currentUser); }, 0); return function () {}; };
    a.signInWithEmailAndPassword = entrar; a.createUserWithEmailAndPassword = entrar;
    a.signOut = function () { sessionStorage.setItem(k, '1'); cambiar(null); return Promise.resolve(); };
    a.sendPasswordResetEmail = function () { return Promise.resolve(); };
    return a;
  }
  var admin = crearAuth(ADMIN, 'admin@demo.test'), jugador = crearAuth(JUG, 'jugador@demo.test');
  var firestore = function () { return fsdb; };
  firestore.FieldValue = { delete: function () { return { __op: 'del' }; }, increment: function (n) { return { __op: 'inc', n: n }; },
    arrayUnion: function () { return { __op: 'union', v: [].slice.call(arguments) }; }, arrayRemove: function () { return { __op: 'quitar', v: [].slice.call(arguments) }; }, serverTimestamp: function () { return Date.now(); } };
  var apps = [];
  window.firebase = { apps: apps, firestore: firestore, auth: function () { return admin; },
    initializeApp: function (cfg, nombre) { var app = { name: nombre || '[DEFAULT]', firestore: firestore, auth: function () { return nombre || !/admin/.test(location.pathname) ? jugador : admin; } }; apps.push(app); return app; },
    app: function () { return apps[0]; } };
})();
