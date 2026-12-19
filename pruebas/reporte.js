// Reporte general: números operativos y financieros de uno y de varios torneos.
var fs = require('fs'), assert = require('assert'), vm = require('vm');
var w = { document: { getElementById: function () { return null; } } };
vm.runInNewContext(fs.readFileSync(__dirname + '/../reporte-general.js', 'utf8'), { window: w, document: w.document });
var RG = w.ReporteGeneral;
function T(nombre, k) {
  return { id: nombre, uid: 'u', data: { nombre: nombre, ciudad: 'Bucaramanga', fechaInicio: '2026-05-01', cuposTotales: 10 }, cuentas: [{ id: 'c1', nombre: 'Nequi' }],
    categorias: [{ id: 'a', nombre: 'Cuarta' }, { id: 'b', nombre: 'Quinta' }],
    inscripciones: [
      { id: 'i1', categoriaId: 'a', j1Nombre: 'Ana Ruiz', j2Nombre: 'Luis Paz', valor: 300000, pagadoJ1: 150000, pagadoJ2: 150000, estadoPago: 'APROBADO', estadoIns: 'CONFIRMADA' },
      { id: 'i2', categoriaId: 'b', j1Nombre: 'Ana Ruiz', j2Nombre: 'Eva Gil', valor: 300000, pagadoJ1: 100000, pagadoJ2: 0, estadoIns: 'PENDIENTE', enLinea: true },
      { id: 'i3', categoriaId: 'b', j1Nombre: 'Zed', j2Nombre: 'Yan', valor: 300000, estadoIns: 'CANCELADA' },
      { id: 'i4', categoriaId: 'a', j1Nombre: 'Bo', j2Nombre: 'Cy', valor: 300000, exentoJ1: true, pagadoJ2: 150000, estadoIns: 'CONFIRMADA' }],
    movimientos: [{ id: 'm1', tipo: 'INGRESO', valor: 400000 + k, cuentaId: 'c1', categoria: 'Inscripciones', fecha: 1 }, { id: 'm2', tipo: 'GASTO', valor: 100000, cuentaId: 'c1', categoria: 'Jueces', fecha: 2 },
      { id: 'm3', tipo: 'GASTO', valor: 999, estado: 'ANULADO', fecha: 3 }, { id: 'm4', tipo: 'GASTO', valor: 5000, sourceType: 'TRANSFERENCIA', fecha: 4 }],
    partidos: [{ id: 'p1', categoriaId: 'a', fase: 'elim', ronda: 1, totalRondas: 1, estado: 'JUGADO', regA: 'i1', regB: 'i4', sets: [{ a: 6, b: 3 }], dia: '2026-05-02', hora: '09:00', canchaId: 'x' },
      { id: 'p2', categoriaId: 'b', fase: 'elim', ronda: 1, totalRondas: 2, estado: 'PENDIENTE' }, { id: 'p3', categoriaId: 'b', estado: 'BYE' }], cuadros: [{ id: 'a' }], programacion: [{ id: 'config', canchas: [{ id: 'x', nombre: 'Cancha 1' }] }] };
}
var P = { op: true, fin: true };
var uno = RG.construir([T('Open', 0)], 'Open', P), t = uno.torneos[0];
assert.equal(t.parejas, 3, 'sin canceladas'); assert.equal(t.jugadores, 5); assert.equal(t.confirmadas, 2); assert.equal(t.conSaldo, 1); assert.equal(t.enLinea, 1);
assert.equal(t.valorIns, 300000 + 300000 + 150000, 'el exento no se cobra'); assert.equal(t.cobradoIns, 300000 + 100000 + 150000);
assert.equal(t.porCobrar, 200000); assert.equal(t.ingresos, 400000); assert.equal(t.gastos, 100000, 'sin anulados ni transferencias'); assert.equal(t.resultado, 300000);
assert.equal(t.partidos, 2); assert.equal(t.jugados, 1); assert.equal(t.canchas, 1);
var n = uno.hojas.map(function (h) { return h.n; }); ['Resumen', 'Por categoría', 'Inscripciones', 'Partidos', 'Ingresos y gastos', 'Cuentas', 'Por cobrar', 'Movimientos'].forEach(function (x) { assert(n.indexOf(x) >= 0, x); });
var ps = uno.hojas.filter(function (h) { return h.n === 'Partidos'; })[0].f[1]; assert.equal(ps[2], 'Cancha 1'); assert.equal(ps[4], 'Final'); assert.equal(ps[5], 'Ana Ruiz / Luis Paz'); assert.equal(ps[7], '6-3');
var multi = RG.construir([T('Open', 0), T('Final', 50000)], 'Org', P), h = multi.hojas, tot = h[0].f[h[0].f.length - 1];
assert.equal(h[0].f.length, 4); assert.equal(tot[0], 'Total'); assert.equal(tot[5], 6, 'parejas sumadas'); assert.equal(tot[6], 5, 'jugadores únicos');
var jug = h.filter(function (x) { return x.n === 'Jugadores'; })[0].f; assert.equal(jug[1][0], 'Ana Ruiz'); assert.equal(jug[1][1], 2); assert.equal(jug.length, 1 + 5, 'jugadores únicos');
assert.equal(tot[tot.length - 1], 300000 + 350000, 'resultado total');
// permisos: solo operativo / solo financiero
var so = RG.construir([T('Open', 0)], 'Open', { op: true, fin: false }).hojas.map(function (x) { return x.n; }); assert(so.indexOf('Movimientos') < 0 && so.indexOf('Inscripciones') >= 0);
var sf = RG.construir([T('Open', 0)], 'Open', { op: false, fin: true }).hojas.map(function (x) { return x.n; }); assert(sf.indexOf('Movimientos') >= 0 && sf.indexOf('Partidos') < 0);
assert(!JSON.stringify(RG.construir([T('Open', 0), T('Final', 1)], 'x', { op: true, fin: false }).hojas).match(/Resultado|Cobrado/), 'sin finanzas no sale dinero');
console.log('reporte general OK');

// Pantalla: abre el diálogo, lee los torneos de Firestore y descarga con el formato pedido.
(function () {
  var JSDOM = require(process.env.JSDOM_PATH).JSDOM, win = new JSDOM('<body><button id="btnRepCompleto"></button></body>', { runScripts: 'outside-only' }).window;
  var datos = { Open: T('Open', 0), Final: T('Final', 50000) };
  function ref(d) { var o = { get: function () { return Promise.resolve({ exists: true, data: function () { return d.data; } }); }, collection: function (c) { return { get: function () { return Promise.resolve({ docs: (d[c] || []).map(function (x) { return { id: x.id, data: function () { var y = Object.assign({}, x); delete y.id; return y; } }; }) }); } }; } }; return o; }
  win.firebase = { firestore: function () { return { collection: function () { return { doc: function () { return { collection: function () { return { doc: function (id) { return ref(datos[id]); }, get: function () { return Promise.resolve({ docs: [{ data: function () { return { nombre: 'Ana Ruiz', telefono: '3001112233' }; } }] }); } }; } }; } }; } }; } };
  win.eval(fs.readFileSync(__dirname + '/../reporte-general.js', 'utf8'));
  var bajado = null;
  win.ReporteGeneral.conectar({ esc: function (s) { return String(s); }, puedeVer: function () { return true; }, torneo: function () { return { id: 'Open', ownerUid: 'u', data: { nombre: 'Open' } }; }, exportar: function (h, n, f) { bajado = { h: h, n: n, f: f }; return Promise.resolve(); } });
  win.document.getElementById('btnRepCompleto').click();
  setTimeout(function () {
    var m = win.document.getElementById('rgModal'); assert(m, 'diálogo abierto'); assert(/Parejas/.test(m.textContent) && /Resultado/.test(m.textContent), 'muestra operativo y financiero');
    m.querySelector('[data-rg=xlsx]').click();
    setTimeout(function () { assert.equal(bajado.f, 'xlsx'); assert(/^reporte-general-open-/.test(bajado.n), bajado.n); win.ReporteGeneral.abrirSeleccion('Org', [{ uid: 'u', id: 'Open' }, { uid: 'u', id: 'Final' }]);
      setTimeout(function () { var t = win.document.getElementById('rgModal').textContent; assert(/Torneos incluidos/.test(t) && /Final/.test(t), 'lista los torneos'); console.log('pantalla reporte OK'); }, 50); }, 50);
  }, 50);
})();
(function () { var f = RG.construir([T('Open', 0)], 'Open', { op: true, fin: false }).hojas.filter(function (h) { return h.n === 'Inscripciones'; })[0].f;
  assert.deepEqual(f[0].slice(-2), ['Jugó', 'Partidos jugados']); var por = {}; f.slice(1).forEach(function (r) { por[r[0]] = r.slice(-2); });
  assert.deepEqual(por['Ana Ruiz / Luis Paz'], ['Sí', 1]); assert.deepEqual(por['Ana Ruiz / Eva Gil'], ['No', 0]); console.log('jugó OK'); })();
(function () { var f = RG.construir([T('Open', 0)], 'Open', P).hojas.filter(function (h) { return h.n === 'Parejas que jugaron'; })[0].f;
  assert.equal(f.length, 1 + 2, 'solo las parejas que jugaron'); assert.deepEqual(f[0], ['N°', 'Jugador 1', 'Teléfono 1', 'Jugador 2', 'Teléfono 2', 'Categoría']); assert.deepEqual(f[1], [1, 'Ana Ruiz', '', 'Luis Paz', '', 'Cuarta']); assert.deepEqual(f[2], [2, 'Bo', '', 'Cy', '', 'Cuarta']); console.log('lista jugadores OK'); })();
(function () {
  var JSDOM = require(process.env.JSDOM_PATH).JSDOM, win = new JSDOM('<body></body>', { runScripts: 'outside-only' }).window, d = T('Open', 0);
  function ref(d) { return { get: function () { return Promise.resolve({ exists: true, data: function () { return d.data; } }); }, collection: function (c) { return { get: function () { return Promise.resolve({ docs: (d[c] || []).map(function (x) { return { id: x.id, data: function () { var y = Object.assign({}, x); delete y.id; return y; } }; }) }); } }; } }; }
  win.firebase = { firestore: function () { return { collection: function () { return { doc: function () { return { collection: function () { return { doc: function () { return ref(d); }, get: function () { return Promise.resolve({ docs: [{ data: function () { return { nombre: 'Ana Ruiz', telefono: '300' }; } }] }); } }; } }; } }; } }; } };
  win.eval(fs.readFileSync(__dirname + '/../reporte-general.js', 'utf8'));
  var got = null; win.ReporteGeneral.conectar({ esc: String, puedeVer: function () { return true; }, torneo: function () { return { id: 'Open', ownerUid: 'u', data: {} }; }, exportar: function (h, n, f) { got = { h: h, n: n, f: f }; return Promise.resolve(); } });
  win.ReporteGeneral.exportarJugadores('csv').then(function () {
    assert.equal(got.f, 'csv'); assert.equal(got.h.length, 1); var f = got.h[0].f; assert.equal(f.length, 3); assert.deepEqual(f[1], [1, 'Ana Ruiz', '300', 'Luis Paz', '', 'Cuarta']);
    d.partidos = []; return win.ReporteGeneral.exportarJugadores('xlsx');
  }).then(function () { assert.equal(got.h[0].f.length, 1 + 3, 'sin partidos: todas las parejas inscritas'); console.log('exportar jugadores OK'); });
})();
(function () {
  var JSDOM = require(process.env.JSDOM_PATH).JSDOM, win = new JSDOM('<body></body>', { runScripts: 'outside-only' }).window, d = T('Open', 0);
  function ref(d) { return { get: function () { return Promise.resolve({ exists: true, data: function () { return d.data; } }); }, collection: function (c) { return { get: function () { return Promise.resolve({ docs: (d[c] || []).map(function (x) { return { id: x.id, data: function () { var y = Object.assign({}, x); delete y.id; return y; } }; }) }); } }; } }; }
  win.firebase = { firestore: function () { return { collection: function () { return { doc: function () { return { collection: function () { return { doc: function () { return ref(d); }, get: function () { return Promise.resolve({ docs: [] }); } }; } }; } }; } }; } };
  win.eval(fs.readFileSync(__dirname + '/../reporte-general.js', 'utf8'));
  win.ReporteGeneral.conectar({ esc: String, puedeVer: function () { return true; }, torneo: function () { return { id: 'Open', ownerUid: 'u', data: {} }; } });
  win.ReporteGeneral.hojasTorneo({ op_resumen: 1, op_ins: 1, op_jug: 1 }).then(function (h) {
    assert.deepEqual(h.map(function (x) { return x.n; }), ['Resumen del torneo', 'Inscripciones', 'Parejas que jugaron']); console.log('hojas del diálogo OK'); });
})();
