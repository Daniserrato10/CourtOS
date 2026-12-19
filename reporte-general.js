// Reporte general: junta lo operativo y lo financiero de un torneo, o de varios torneos de una organización,
// en un solo archivo (Excel, PDF o CSV). Lee los datos directo de Firestore, así que sirve para cualquier torneo.
(function () {
  'use strict';
  var api = null, estado = null;

  function byId(x) { return document.getElementById(x); }
  function fire() { return firebase.firestore(); }
  function money(n) { return '$' + Math.round(n || 0).toLocaleString('es-CO'); }
  function pct(a, b) { return b ? Math.round(a * 100 / b) : 0; }
  function norm(x) { return String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function ordenaTxt(a, b) { return String(a).localeCompare(String(b), 'es'); }

  // ---------- reglas de cobro (las mismas del admin: exentos y cortesías) ----------
  function mitadDe(i, n) { if (!i.individual && n && typeof i['valorJ' + n] === 'number') return i['valorJ' + n]; return i.individual ? (i.valor || 0) : (i.valor || 0) / 2; }
  function exentoDe(i, n) { return n === 1 ? !!i.exentoJ1 : !!i.exentoJ2; }
  function cortesiaDe(i, n) { return exentoDe(i, n) ? 0 : Math.min(mitadDe(i, n), Math.max(0, Number(i['cortesiaMontoJ' + n]) || 0)); }
  function mitadJ(i, n) { return exentoDe(i, n) ? 0 : Math.max(0, mitadDe(i, n) - cortesiaDe(i, n)); }
  function cobrable(i) { return i.individual ? mitadJ(i, 1) : mitadJ(i, 1) + mitadJ(i, 2); }
  function pagado(i) { return (i.pagadoJ1 || 0) + (i.pagadoJ2 || 0); }
  function aparte(m) { return m.sourceType === 'TRANSFERENCIA' || m.sourceType === 'DIVIDENDO'; }
  function activo(m) { return m.estado !== 'ANULADO'; }
  function decidido(m) { return m.estado === 'JUGADO' || m.estado === 'WO' || m.estado === 'RETIRO'; }

  // ---------- lectura ----------
  var COLS = ['categorias', 'inscripciones', 'movimientos', 'cuentas', 'partidos', 'cuadros', 'programacion'];
  function cargar(uid, tid) {
    var tr = fire().collection('users').doc(uid).collection('torneos').doc(tid);
    var bd = fire().collection('users').doc(uid).collection('jugadores').get().catch(function () { return { docs: [] }; });
    return Promise.all([tr.get()].concat(COLS.map(function (c) { return tr.collection(c).get(); }), [bd])).then(function (r) {
      var o = { id: tid, uid: uid, data: r[0].exists ? r[0].data() : {} };
      o.telefonos = {}; r[r.length - 1].docs.forEach(function (d) { var x = d.data(); if (x.nombre && x.telefono) o.telefonos[norm(x.nombre)] = x.telefono; });
      COLS.forEach(function (c, k) { o[c] = r[k + 1].docs.map(function (d) { var x = d.data(); x.id = d.id; return x; }); });
      return o;
    });
  }

  // ---------- análisis de un torneo ----------
  function analizar(d, perm) {
    var D = d.data || {}, cats = d.categorias || [], ins = d.inscripciones || [], movs = (d.movimientos || []).filter(activo);
    var act = ins.filter(function (i) { return i.estadoIns !== 'CANCELADA'; });
    var catNombre = {}; cats.forEach(function (c) { catNombre[c.id] = c.nombre; });
    var nom = function (i) { return i.j1Nombre + (i.individual || !i.j2Nombre ? '' : ' / ' + i.j2Nombre); };
    var jug = {}; act.forEach(function (i) { [i.j1Nombre].concat(i.individual ? [] : [i.j2Nombre]).forEach(function (n) { if (n) jug[norm(n)] = n; }); });
    var T = { id: d.id, nombre: D.nombre || 'Torneo', ciudad: D.ciudad || '', club: D.club || '', inicio: D.fechaInicio || '', fin: D.fechaFin || '', estadoT: D.estado || '', cupos: D.cuposTotales || 0, perm: perm || { op: true, fin: true } };
    T.nombres = jug;
    T.parejas = act.length; T.jugadores = Object.keys(jug).length; T.categorias = cats.length;
    T.confirmadas = act.filter(function (i) { return i.estadoIns === 'CONFIRMADA'; }).length;
    T.canceladas = ins.length - act.length;
    T.conSaldo = act.filter(function (i) { return cobrable(i) - pagado(i) > 0; }).length;
    T.enLinea = act.filter(function (i) { return i.enLinea; }).length;
    T.valorIns = act.reduce(function (a, i) { return a + cobrable(i); }, 0);
    T.cobradoIns = act.reduce(function (a, i) { return a + pagado(i); }, 0);
    T.porCobrar = act.reduce(function (a, i) { return a + Math.max(0, cobrable(i) - pagado(i)); }, 0);
    T.ingresos = movs.filter(function (m) { return !aparte(m) && m.tipo === 'INGRESO'; }).reduce(function (a, m) { return a + (m.valor || 0); }, 0);
    T.gastos = movs.filter(function (m) { return !aparte(m) && m.tipo === 'GASTO'; }).reduce(function (a, m) { return a + (m.valor || 0); }, 0);
    T.resultado = T.ingresos - T.gastos;
    var par = (d.partidos || []).filter(function (m) { return m.estado !== 'BYE'; });
    T.partidos = par.length; T.jugados = par.filter(decidido).length; T.enVivo = par.filter(function (m) { return m.vivo && !decidido(m); }).length;
    T.programados = par.filter(function (m) { return m.dia && m.canchaId; }).length;
    var dias = {}, canchas = {}; par.forEach(function (m) { if (m.dia) dias[m.dia] = 1; if (m.canchaId) canchas[m.canchaId] = 1; });
    T.dias = Object.keys(dias).length; T.canchas = Object.keys(canchas).length;
    T.cuadros = (d.cuadros || []).length;
    T.cats = cats.map(function (c) {
      var ii = act.filter(function (i) { return i.categoriaId === c.id; }), pp = par.filter(function (m) { return m.categoriaId === c.id; });
      return { nombre: c.nombre, parejas: ii.length, confirmadas: ii.filter(function (i) { return i.estadoIns === 'CONFIRMADA'; }).length, valor: ii.reduce(function (a, i) { return a + cobrable(i); }, 0),
        cobrado: ii.reduce(function (a, i) { return a + pagado(i); }, 0), porCobrar: ii.reduce(function (a, i) { return a + Math.max(0, cobrable(i) - pagado(i)); }, 0), partidos: pp.length, jugados: pp.filter(decidido).length };
    });
    T.catMov = {}; movs.filter(function (m) { return !aparte(m); }).forEach(function (m) { var k = m.tipo + '|' + (m.categoria || 'Sin categoría'); T.catMov[k] = (T.catMov[k] || 0) + (m.valor || 0); });
    // detalle
    var jugo = {}; par.forEach(function (m) { if (m.estado === 'JUGADO' || m.estado === 'RETIRO') ['regA', 'regB'].forEach(function (l) { if (m[l]) jugo[m[l]] = (jugo[m[l]] || 0) + 1; }); });
    T.detIns = act.slice().sort(function (a, b) { return ordenaTxt(catNombre[a.categoriaId] || a.categoriaNombre || '', catNombre[b.categoriaId] || b.categoriaNombre || '') || ordenaTxt(nom(a), nom(b)); }).map(function (i) {
      return [nom(i), catNombre[i.categoriaId] || i.categoriaNombre || '', i.tarifaNombre || 'Regular', cobrable(i), pagado(i), Math.max(0, cobrable(i) - pagado(i)),
        i.estadoPago === 'APROBADO' ? 'Pagada' : (pagado(i) > 0 ? 'Abono' : 'Sin pago'), i.estadoIns === 'CONFIRMADA' ? 'Confirmada' : 'Pendiente', i.enLinea ? 'Sí' : '', jugo[i.id] ? 'Sí' : 'No', jugo[i.id] || 0];
    });
    var tel = function (n) { return (d.telefonos || {})[norm(n)] || ''; };
    var fila = function (i) { return [0, i.j1Nombre || '', tel(i.j1Nombre), i.individual ? '' : (i.j2Nombre || ''), i.individual ? '' : tel(i.j2Nombre), catNombre[i.categoriaId] || i.categoriaNombre || '']; };
    var ordP = function (a, b) { return ordenaTxt(a[5], b[5]) || ordenaTxt(a[1], b[1]); };
    var numerar = function (f) { return f.sort(ordP).map(function (r, k) { r[0] = k + 1; return r; }); };
    T.detJugadores = numerar(act.filter(function (i) { return jugo[i.id]; }).map(fila));
    T.detParejasTodas = numerar(act.map(fila));
    T.detCobrar = act.filter(function (i) { return cobrable(i) - pagado(i) > 0; }).map(function (i) { return [nom(i), catNombre[i.categoriaId] || i.categoriaNombre || '', cobrable(i), pagado(i), cobrable(i) - pagado(i)]; });
    T.jugPagos = {}; act.forEach(function (i) {
      [[i.j1Nombre, i.pagadoJ1], [i.individual ? null : i.j2Nombre, i.pagadoJ2]].forEach(function (p) { if (p[0]) { var k = norm(p[0]); T.jugPagos[k] = (T.jugPagos[k] || 0) + (p[1] || 0); } });
    });
    var cp = {}; (d.programacion || []).forEach(function (x) { (x.canchas || []).forEach(function (c) { cp[c.id] = c.nombre; }); });
    var porId = {}; ins.forEach(function (i) { porId[i.id] = i; });
    var lado = function (m, l) { var id = m['reg' + l]; if (id && porId[id]) return nom(porId[id]); if (m['bye' + l] || /^bye_/.test(id || '')) return 'Libre'; return m['etiqueta' + l] || 'Por definir'; };
    var ronda = function (m) { var f = (m.totalRondas || 1) - m.ronda; return f === 0 ? 'Final' : f === 1 ? 'Semifinal' : f === 2 ? 'Cuartos de final' : f === 3 ? 'Octavos de final' : 'Ronda ' + m.ronda; };
    T.detPartidos = par.slice().sort(function (a, b) { return String((a.dia || '9999') + (a.hora || '')).localeCompare(String((b.dia || '9999') + (b.hora || ''))); }).map(function (m) {
      return [m.dia || '', m.hora || '', cp[m.canchaId] || '', catNombre[m.categoriaId] || '', m.fase === 'grupo' ? 'Grupo ' + (m.grupo || '') : ronda(m), lado(m, 'A'), lado(m, 'B'),
        (m.sets || []).map(function (s) { return s.a + '-' + s.b; }).join('  '), m.estado === 'JUGADO' ? 'Jugado' : m.estado === 'WO' ? 'W.O.' : m.estado === 'RETIRO' ? 'Retiro' : (m.vivo ? 'En vivo' : 'Pendiente')];
    });
    var cu = {}; (d.cuentas || []).forEach(function (c) { cu[c.id] = { nombre: c.nombre, ing: 0, gas: 0 }; });
    movs.forEach(function (m) { var c = cu[m.cuentaId]; if (!c) return; if (m.tipo === 'INGRESO') c.ing += m.valor || 0; else c.gas += m.valor || 0; });
    T.cuentas = Object.keys(cu).map(function (k) { return [cu[k].nombre, cu[k].ing, cu[k].gas, cu[k].ing - cu[k].gas]; });
    var cn = {}; (d.cuentas || []).forEach(function (c) { cn[c.id] = c.nombre; });
    T.detMov = movs.slice().sort(function (a, b) { return (a.fecha || 0) - (b.fecha || 0); }).map(function (m) {
      return [new Date(m.fecha || 0).toISOString().slice(0, 10), m.sourceType === 'TRANSFERENCIA' ? (m.tipo === 'INGRESO' ? 'Transferencia (entrada)' : 'Transferencia (salida)') : m.sourceType === 'DIVIDENDO' ? 'Reparto a socios' : (m.tipo === 'INGRESO' ? 'Ingreso' : 'Gasto'), m.categoria || '', cn[m.cuentaId] || '', m.concepto || '', m.valor || 0];
    });
    return T;
  }

  // ---------- hojas ----------
  var FIN = function (T) { return T.perm.fin; }, OP = function (T) { return T.perm.op; };
  var CAB_PAREJAS = ['N°', 'Jugador 1', 'Teléfono 1', 'Jugador 2', 'Teléfono 2', 'Categoría'];
  function hojasUno(T) {
    var h = [], r = [['Concepto', 'Valor'], ['Torneo', T.nombre], ['Ciudad / sede', [T.ciudad, T.club].filter(Boolean).join(' · ')], ['Fechas', T.inicio + (T.fin && T.fin !== T.inicio ? ' a ' + T.fin : '')], ['Estado', T.estadoT]];
    if (OP(T)) {
      r.push(['OPERATIVO', ''], ['Parejas inscritas', T.parejas], ['Cupos del torneo', T.cupos || ''], ['Ocupación de cupos', T.cupos ? pct(T.parejas, T.cupos) + '%' : ''], ['Jugadores', T.jugadores], ['Categorías', T.categorias],
        ['Inscripciones confirmadas', T.confirmadas], ['Inscripciones con saldo pendiente', T.conSaldo], ['Inscripciones canceladas', T.canceladas], ['Inscripciones en línea', T.enLinea],
        ['Partidos en total', T.partidos], ['Partidos jugados', T.jugados], ['Partidos por jugar', T.partidos - T.jugados], ['Avance del torneo', pct(T.jugados, T.partidos) + '%'], ['Partidos programados', T.programados], ['Canchas usadas', T.canchas], ['Días de juego', T.dias]);
    }
    if (FIN(T)) {
      r.push(['FINANCIERO', ''], ['Valor de las inscripciones', T.valorIns], ['Cobrado en inscripciones', T.cobradoIns], ['Por cobrar', T.porCobrar], ['Cobrado sobre lo esperado', pct(T.cobradoIns, T.valorIns) + '%'],
        ['Ingresos totales', T.ingresos], ['Gastos totales', T.gastos], ['Resultado del torneo', T.resultado], ['Margen', pct(T.resultado, T.ingresos) + '%']);
    }
    h.push({ n: 'Resumen', f: r });
    if (OP(T)) {
      var c = [['Categoría', 'Parejas', 'Confirmadas', 'Valor inscripciones', 'Cobrado', 'Por cobrar', 'Partidos', 'Jugados']];
      T.cats.forEach(function (x) { c.push([x.nombre, x.parejas, x.confirmadas, x.valor, x.cobrado, x.porCobrar, x.partidos, x.jugados]); });
      c.push(['Total', T.parejas, T.confirmadas, T.valorIns, T.cobradoIns, T.porCobrar, T.partidos, T.jugados]);
      h.push({ n: 'Por categoría', f: c });
      h.push({ n: 'Inscripciones', f: [['Pareja', 'Categoría', 'Tarifa', 'Valor', 'Pagado', 'Saldo', 'Pago', 'Estado', 'En línea', 'Jugó', 'Partidos jugados']].concat(T.detIns) });
      h.push({ n: 'Parejas que jugaron', f: [CAB_PAREJAS].concat(T.detJugadores) });
      h.push({ n: 'Partidos', f: [['Día', 'Hora', 'Cancha', 'Categoría', 'Fase', 'Pareja A', 'Pareja B', 'Marcador', 'Estado']].concat(T.detPartidos) });
    }
    if (FIN(T)) {
      var g = [['Tipo', 'Categoría', 'Valor']];
      ['INGRESO', 'GASTO'].forEach(function (t) { Object.keys(T.catMov).filter(function (k) { return k.indexOf(t + '|') === 0; }).sort().forEach(function (k) { g.push([t === 'INGRESO' ? 'Ingreso' : 'Gasto', k.split('|')[1], T.catMov[k]]); }); });
      g.push(['Total ingresos', '', T.ingresos], ['Total gastos', '', T.gastos], ['Total resultado', '', T.resultado]);
      h.push({ n: 'Ingresos y gastos', f: g });
      h.push({ n: 'Cuentas', f: [['Cuenta', 'Entró', 'Salió', 'Saldo']].concat(T.cuentas) });
      h.push({ n: 'Por cobrar', f: [['Pareja', 'Categoría', 'Valor', 'Pagado', 'Saldo']].concat(T.detCobrar, [['Total', '', '', '', T.porCobrar]]) });
      h.push({ n: 'Movimientos', f: [['Fecha', 'Tipo', 'Categoría', 'Cuenta', 'Concepto', 'Valor']].concat(T.detMov) });
    }
    return h;
  }
  function hojasVarios(Ts) {
    var h = [], op = Ts.some(OP), fin = Ts.some(FIN), suma = function (k) { return Ts.reduce(function (a, T) { return a + (T[k] || 0); }, 0); };
    var unicos = {}, porJug = {}; Ts.forEach(function (T) { Object.keys(T.nombres).forEach(function (k) { unicos[k] = T.nombres[k]; (porJug[k] = porJug[k] || { n: T.nombres[k], t: [], p: 0 }).t.push(T.nombre); porJug[k].p += T.jugPagos[k] || 0; }); });
    var cab = ['Torneo', 'Ciudad', 'Inicio', 'Fin', 'Estado'], r = [cab.slice()];
    if (op) cab.push('Parejas', 'Jugadores', 'Confirmadas', 'Partidos jugados', 'Partidos en total'); if (fin) cab.push('Cobrado inscripciones', 'Por cobrar', 'Ingresos', 'Gastos', 'Resultado');
    r = [cab];
    Ts.forEach(function (T) {
      var f = [T.nombre, T.ciudad, T.inicio, T.fin, T.estadoT];
      if (op) f.push(T.parejas, T.jugadores, T.confirmadas, T.jugados, T.partidos); if (fin) f.push(T.cobradoIns, T.porCobrar, T.ingresos, T.gastos, T.resultado);
      r.push(f);
    });
    var tot = ['Total', '', '', '', Ts.length + ' torneos'];
    if (op) tot.push(suma('parejas'), Object.keys(unicos).length, suma('confirmadas'), suma('jugados'), suma('partidos')); if (fin) tot.push(suma('cobradoIns'), suma('porCobrar'), suma('ingresos'), suma('gastos'), suma('resultado'));
    r.push(tot); h.push({ n: 'Resumen general', f: r });
    if (op) {
      var o = [['Torneo', 'Parejas', 'Cupos', 'Ocupación', 'Jugadores', 'Categorías', 'Confirmadas', 'Con saldo', 'Canceladas', 'En línea', 'Partidos', 'Jugados', 'Avance', 'Canchas', 'Días']];
      Ts.forEach(function (T) { o.push([T.nombre, T.parejas, T.cupos || '', T.cupos ? pct(T.parejas, T.cupos) + '%' : '', T.jugadores, T.categorias, T.confirmadas, T.conSaldo, T.canceladas, T.enLinea, T.partidos, T.jugados, pct(T.jugados, T.partidos) + '%', T.canchas, T.dias]); });
      o.push(['Total', suma('parejas'), suma('cupos'), '', Object.keys(unicos).length, '', suma('confirmadas'), suma('conSaldo'), suma('canceladas'), suma('enLinea'), suma('partidos'), suma('jugados'), pct(suma('jugados'), suma('partidos')) + '%', '', '']);
      h.push({ n: 'Operativo', f: o });
      var cm = {}; Ts.forEach(function (T) { T.cats.forEach(function (c) { var k = norm(c.nombre), x = cm[k] = cm[k] || { n: c.nombre, t: 0, p: 0, c: 0, v: 0, co: 0, pc: 0, pj: 0, pp: 0 }; x.t++; x.p += c.parejas; x.c += c.confirmadas; x.v += c.valor; x.co += c.cobrado; x.pc += c.porCobrar; x.pp += c.partidos; x.pj += c.jugados; }); });
      var cc = [['Categoría', 'Torneos', 'Parejas', 'Confirmadas', 'Valor inscripciones', 'Cobrado', 'Por cobrar', 'Partidos', 'Jugados']];
      Object.keys(cm).sort().forEach(function (k) { var x = cm[k]; cc.push([x.n, x.t, x.p, x.c, x.v, x.co, x.pc, x.pp, x.pj]); });
      h.push({ n: 'Por categoría', f: cc });
      var jj = [['Jugador', 'Torneos', 'Cuáles'].concat(fin ? ['Pagado en inscripciones'] : [])];
      Object.keys(porJug).sort(function (a, b) { return porJug[b].t.length - porJug[a].t.length || ordenaTxt(porJug[a].n, porJug[b].n); }).forEach(function (k) { var x = porJug[k]; jj.push([x.n, x.t.length, x.t.join(', ')].concat(fin ? [x.p] : [])); });
      h.push({ n: 'Jugadores', f: jj });
    }
    if (fin) {
      var fi = [['Torneo', 'Valor inscripciones', 'Cobrado', 'Por cobrar', '% cobrado', 'Ingresos', 'Gastos', 'Resultado', 'Margen']];
      Ts.forEach(function (T) { fi.push([T.nombre, T.valorIns, T.cobradoIns, T.porCobrar, pct(T.cobradoIns, T.valorIns) + '%', T.ingresos, T.gastos, T.resultado, pct(T.resultado, T.ingresos) + '%']); });
      fi.push(['Total', suma('valorIns'), suma('cobradoIns'), suma('porCobrar'), pct(suma('cobradoIns'), suma('valorIns')) + '%', suma('ingresos'), suma('gastos'), suma('resultado'), pct(suma('resultado'), suma('ingresos')) + '%']);
      h.push({ n: 'Financiero', f: fi });
      var ks = {}; Ts.forEach(function (T) { Object.keys(T.catMov).forEach(function (k) { ks[k] = 1; }); });
      var ig = [['Tipo', 'Categoría'].concat(Ts.map(function (T) { return T.nombre; }), ['Total'])];
      ['INGRESO', 'GASTO'].forEach(function (t) { Object.keys(ks).filter(function (k) { return k.indexOf(t + '|') === 0; }).sort().forEach(function (k) { var v = Ts.map(function (T) { return T.catMov[k] || 0; }); ig.push([t === 'INGRESO' ? 'Ingreso' : 'Gasto', k.split('|')[1]].concat(v, [v.reduce(function (a, b) { return a + b; }, 0)])); }); });
      h.push({ n: 'Ingresos y gastos', f: ig });
      var pc = [['Torneo', 'Pareja', 'Categoría', 'Valor', 'Pagado', 'Saldo']];
      Ts.forEach(function (T) { T.detCobrar.forEach(function (x) { pc.push([T.nombre].concat(x)); }); }); pc.push(['Total', '', '', '', '', suma('porCobrar')]);
      h.push({ n: 'Por cobrar', f: pc });
    }
    return h;
  }
  function construir(datos, titulo, perm) {
    var Ts = datos.map(function (d) { return analizar(d, perm); });
    var hojas = Ts.length === 1 ? hojasUno(Ts[0]) : hojasVarios(Ts);
    if (!(perm || { fin: true }).fin) { // sin acceso a finanzas: fuera toda columna de dinero
      var plata = /^(Valor|Valor inscripciones|Cobrado|Pagado|Saldo|Por cobrar|Pago|Pagado en inscripciones|Cobrado inscripciones)$/;
      hojas = hojas.map(function (h) {
        var keep = (h.f[0] || []).map(function (c, k) { return plata.test(c) ? -1 : k; }).filter(function (k) { return k >= 0; });
        return { n: h.n, f: h.f.map(function (r) { return keep.map(function (k) { return r[k]; }); }) };
      });
    }
    return { titulo: titulo, torneos: Ts, hojas: hojas };
  }

  // ---------- pantalla ----------
  function permisos() {
    var v = function (k) { return !api.puedeVer || api.puedeVer(k); };
    return { op: v('inscripciones'), fin: v('financiero') };
  }
  function esc(s) { return api.esc(s); }
  function cerrar() { var m = byId('rgModal'); if (m) m.remove(); estado = null; }
  function pintar() {
    var m = byId('rgModal'); if (!m || !estado) return;
    var E = estado, cuerpo;
    var tit = 'font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--gray-500);margin:14px 0 8px;';
    var kpi = function (n, t) { return '<div style="flex:1;min-width:120px;background:#F4F3EF;border-radius:10px;padding:10px 12px;"><div style="font-size:19px;font-weight:700;">' + esc(n) + '</div><div style="font-size:12px;color:var(--gray-500);">' + esc(t) + '</div></div>'; };
    if (E.cargando) cuerpo = '<div style="padding:34px 0;text-align:center;color:var(--gray-500);">' + esc(E.avance || 'Preparando el reporte…') + '</div>';
    else if (E.error) cuerpo = '<div style="background:#F9E1DE;color:#B23B31;border-radius:8px;padding:10px 12px;font-size:13px;">' + esc(E.error) + '</div>';
    else {
      var Ts = E.rep.torneos, uno = Ts.length === 1, sum = function (k) { return Ts.reduce(function (a, T) { return a + (T[k] || 0); }, 0); }, p = E.perm;
      var uni = {}; Ts.forEach(function (T) { Object.keys(T.nombres).forEach(function (k) { uni[k] = 1; }); });
      cuerpo = (p.op ? '<div style="' + tit + '">Operativo</div><div style="display:flex;gap:8px;flex-wrap:wrap;">' + kpi(sum('parejas'), 'Parejas') + kpi(Object.keys(uni).length, 'Jugadores') + kpi(sum('jugados') + '/' + sum('partidos'), 'Partidos jugados') + kpi(sum('confirmadas'), 'Confirmadas') + '</div>' : '') +
        (p.fin ? '<div style="' + tit + '">Financiero</div><div style="display:flex;gap:8px;flex-wrap:wrap;">' + kpi(money(sum('cobradoIns')), 'Cobrado inscripciones') + kpi(money(sum('porCobrar')), 'Por cobrar') + kpi(money(sum('gastos')), 'Gastos') + kpi(money(sum('resultado')), 'Resultado') + '</div>' : '') +
        (!uno ? '<div style="' + tit + '">Torneos incluidos</div>' + Ts.map(function (T) { return '<div style="display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid var(--border);font-size:13px;"><b>' + esc(T.nombre) + '</b><span style="color:var(--gray-500);">' + (p.op ? T.parejas + ' parejas' : '') + (p.op && p.fin ? ' · ' : '') + (p.fin ? money(T.resultado) : '') + '</span></div>'; }).join('') : '') +
        '<div style="' + tit + '">Incluye</div><div style="font-size:13px;color:var(--gray-500);line-height:1.6;">' + E.rep.hojas.map(function (h) { return esc(h.n); }).join(' · ') + '</div>';
    }
    m.firstChild.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;"><div style="font-size:18px;font-weight:700;">Reporte general</div><button class="btn" data-rg="x" type="button">Cerrar</button></div>' +
      '<div style="font-size:13px;color:var(--gray-500);">' + esc(E.titulo) + '</div>' + cuerpo +
      (E.cargando || E.error ? '' : '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:18px;border-top:1px solid var(--border);padding-top:14px;"><button class="btn" data-rg="csv" type="button">CSV</button><button class="btn" data-rg="pdf" type="button">PDF</button><button class="btn btn-primary" data-rg="xlsx" type="button">Descargar Excel</button></div>');
  }
  function abrir(titulo, items, perm) {
    cerrar();
    var m = document.createElement('div'); m.id = 'rgModal';
    m.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(25,25,25,.5);display:flex;align-items:flex-start;justify-content:center;padding:24px 16px;overflow:auto;';
    m.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:620px;width:100%;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.25);"></div>';
    document.body.appendChild(m);
    var E = estado = { titulo: titulo, cargando: true, avance: 'Leyendo ' + items.length + (items.length === 1 ? ' torneo…' : ' torneos…'), perm: perm, rep: null, error: '' };
    m.addEventListener('click', function (e) {
      if (e.target === m) { cerrar(); return; }
      var b = e.target.closest('[data-rg]'); if (!b || !estado || estado.cargando) return;
      if (b.dataset.rg === 'x') { cerrar(); return; }
      var nombre = 'reporte-general-' + norm(estado.titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + new Date().toISOString().slice(0, 10);
      b.disabled = true;
      Promise.resolve(api.exportar(estado.rep.hojas, nombre, b.dataset.rg, estado.titulo)).catch(function (er) { alert(er && er.message || 'No se pudo crear el archivo.'); }).then(function () { b.disabled = false; });
    });
    pintar();
    Promise.all(items.map(function (it) { return cargar(it.uid, it.id); })).then(function (datos) {
      if (estado !== E) return;
      E.rep = construir(datos, titulo, perm); E.cargando = false; pintar();
    }).catch(function (e) { console.error('reporte', e); if (estado !== E) return; E.cargando = false; E.error = 'No se pudo leer el torneo (' + (e && e.code || e) + ').'; pintar(); });
  }

  window.ReporteGeneral = {
    conectar: function (a) { api = a; var b = byId('btnRepCompleto'); if (b && !b._rg) { b._rg = true; b.addEventListener('click', function () { window.ReporteGeneral.abrirTorneo(); }); } },
    abrirTorneo: function () {
      var t = api.torneo(), p = permisos();
      if (!p.op && !p.fin) { alert('Tu acceso a este torneo no incluye inscripciones ni finanzas.'); return; }
      abrir(t.data.nombre || 'Torneo', [{ uid: t.ownerUid, id: t.id }], p);
    },
    // Hojas operativas del torneo abierto, para el diálogo Exportar de Reportes. sel: {op_resumen, op_cats, op_ins, op_par, op_jug}
    hojasTorneo: function (sel) {
      var t = api.torneo(), nombres = { op_resumen: 'Resumen', op_cats: 'Por categoría', op_ins: 'Inscripciones', op_par: 'Partidos', op_jug: 'Parejas que jugaron' };
      return cargar(t.ownerUid, t.id).then(function (d) {
        var perm = permisos(), T = analizar(d, { op: perm.op, fin: perm.fin });
        var res = construir([d], T.nombre, { op: perm.op, fin: perm.fin }).hojas, out = [];
        Object.keys(nombres).forEach(function (k) {
          if (!sel[k]) return;
          var h = res.filter(function (x) { return x.n === nombres[k]; })[0];
          if (h) out.push({ n: k === 'op_resumen' ? 'Resumen del torneo' : h.n, f: h.f });
        });
        return out;
      });
    },
    exportarJugadores: function (formato) {
      var t = api.torneo();
      return cargar(t.ownerUid, t.id).then(function (d) {
        var T = analizar(d, { op: true, fin: false }), f = T.detJugadores.length ? T.detJugadores : T.detParejasTodas; // aún sin partidos: todas las inscritas
        if (!f.length) { alert('Este torneo todavía no tiene parejas.'); return; }
        var nombre = 'parejas-' + norm(T.nombre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + new Date().toISOString().slice(0, 10);
        return api.exportar([{ n: 'Parejas', f: [CAB_PAREJAS].concat(f) }], nombre, formato, T.nombre + ' · Parejas');
      }).catch(function (e) { alert((e && e.message) || 'No se pudo crear el archivo.'); });
    },
    abrirSeleccion: function (titulo, items) { if (!items.length) return; abrir(titulo, items, { op: true, fin: true }); },
    construir: construir
  };
})();
