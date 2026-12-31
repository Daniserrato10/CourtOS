// Inscripción en línea: el jugador reporta su pago desde la web y el organizador lo acepta desde el admin.
const path = require('path'), fs = require('fs');
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const { crear } = require('./fakefs.js');
const root = path.join(__dirname, '..');
const F = crear(); let fallas = 0; const t = (c, m) => { if (!c) { fallas++; console.log('FALLA', m); } };
const esperar = ms => new Promise(r => setTimeout(r, ms));
const leer = f => fs.readFileSync(path.join(root, f), 'utf8');

(async () => {
  const cod = 'ABCD2345', TOR = 'users/own1/torneos/t1';
  F.DB['publico'] = { [cod]: { nombre: 'Copa Pago', activo: true, ownerUid: 'own1' } };
  F.DB['publico/' + cod + '/categorias'] = { c1: { nombre: 'Cuarta', orden: 0 }, c2: { nombre: 'Quinta', orden: 1 } };
  F.DB['publico/' + cod + '/config'] = { pago: { activo: true, qr: 'data:image/jpeg;base64,AAAA', datos: 'Nequi 300 123 4567', minimo: 100000, limite: '2026-12-20', tarifaId: 'preventa', tarifaNombre: 'Preventa', precios: { c1: 300000 } } };
  F.DB['jugadores'] = { u9: { nombre: 'Daniel Serrato', email: 'dan@ejemplo.com', consentimiento: { fecha: 1, version: 1 }, perfil: { nombre: 'Daniel Serrato', nivel: 2 } } };
  let user = { uid: 'u9', email: 'dan@ejemplo.com' }, oyentes = [];
  const auth = { onAuthStateChanged: cb => { oyentes.push(cb); cb(user); }, signOut: () => Promise.resolve() };
  const fb = F.firebase; fb.auth = () => auth;
  const jug = new JSDOM(leer('index.html').replace(/<script[^>]*src="https[^>]*><\/script>/g, '').replace(/<script src="[^"]*"><\/script>/g, ''), { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://ejemplo.github.io/CourtOS/?t=' + cod });
  const j = jug.window; j.firebase = fb; j.eval(leer('competencia-motor.js')); j.eval(leer('jugador.js')); await esperar(300);
  const J = s => j.document.querySelector(s), jc = el => el.dispatchEvent(new j.MouseEvent('click', { bubbles: true }));
  const escribe = (id, v, ev) => { const e = J('#' + id); e.value = v; e.dispatchEvent(new j.Event(ev || 'input', { bubbles: true })); };
  const E = j.CourtOSJugador.estado;

  // ----- jugador -----
  t(J('.in-cta [data-j=ins-nueva]'), 'con inscripción activa aparece el botón Inscribirme');
  jc(J('[data-j=ins-nueva]')); t(J('#in_cat') && J('#in_comp') && J('#in_monto') && J('#in_file'), 'se abre el formulario');
  t(!/Quinta/.test(J('#in_cat').innerHTML) && /Cuarta/.test(J('#in_cat').innerHTML), 'solo ofrece categorías con precio');
  t(/INS-\d{5}/.test(J('.in-ref').textContent) && J('.in-qr img') && /Nequi 300/.test(J('.in-qr').textContent), 'muestra QR, datos y referencia');
  escribe('in_cat', 'c1', 'change');
  t(/\$300\.000/.test(J('.in-pr').textContent) && J('#in_monto').value === '300000', 'precio de la pareja y monto sugerido');
  jc(J('[data-j=ins-ok]')); t(/compañero/.test(J('.au-e').textContent), 'pide el compañero');
  escribe('in_comp', 'Carlos Pérez'); escribe('in_monto', '150000');
  jc(J('[data-j=ins-ok]')); t(/comprobante/.test(J('.au-e').textContent), 'pide el comprobante');
  E.ins.img = 'data:image/jpeg;base64,BBBB'; jc(J('[data-j=ins-ok]')); await esperar(100);
  const ids = Object.keys(F.DB.solicitudes || {}); const s1 = F.DB.solicitudes && F.DB.solicitudes[ids[0]];
  t(ids.length === 1 && s1.estado === 'PENDIENTE' && s1.tipo === 'inscripcion' && s1.monto === 150000 && s1.total === 300000 && s1.j1Nombre === 'Daniel Serrato' && s1.j2Nombre === 'Carlos Pérez' && s1.ownerUid === 'own1' && s1.uid === 'u9' && s1.codigo === cod && s1.categoriaId === 'c1' && s1.tarifaNombre === 'Preventa', 'se guarda el reporte con todos los datos');
  t(!J('.modal') && /Por confirmar/.test(J('.in-it').textContent) && !J('.in-cta'), 'el jugador ve su inscripción por confirmar');
  t(!J('[data-j=ins-nueva]'), 'si ya está inscrito en todas las categorías no se ofrece inscribirse de nuevo');
  F.DB['publico/' + cod + '/config'].pago.precios = { c1: 300000, c2: 240000 }; F.fs.collection('publico/' + cod + '/config').doc('pago').set(F.DB['publico/' + cod + '/config'].pago); await esperar(50);
  t(J('.in-otra'), 'si quedan categorías aparece Inscribirme en otra categoría');
  // dos tarifas: el jugador elige
  F.fs.collection('publico/' + cod + '/config').doc('pago').set({ activo: true, datos: 'Nequi 300', minimo: 100000, tarifas: [{ id: 'regular', nombre: 'Con camiseta', precios: { c2: 340000 } }, { id: 'sin', nombre: 'Sin camiseta', precios: { c2: 300000 } }] }); await esperar(50);
  jc(J('.in-otra')); escribe('in_cat', 'c2', 'change');
  t(j.document.querySelectorAll('.in-tar').length === 2 && J('#in_monto').value === '', 'con dos tarifas se pide elegir');
  jc(J('[data-t=sin]')); t(J('#in_monto').value === '300000' && /\$150\.000 por jugador/.test(J('.in-pr').textContent), 'precio de la tarifa elegida');
  jc(J('[data-j=ins-monto]')); t(J('#in_monto').value === '100000', 'atajo de abono mínimo');
  escribe('in_comp', 'Luis Paz'); E.ins.img = 'data:image/jpeg;base64,BBBB'; jc(J('[data-j=ins-ok]')); await esperar(100);
  const sT = Object.values(F.DB.solicitudes).filter(x => x.categoriaId === 'c2')[0];
  t(sT && sT.total === 300000 && sT.valorJugador === 150000 && sT.tarifaNombre === 'Sin camiseta', 'la solicitud lleva la tarifa y el precio por pareja');
  for (const k of Object.keys(F.DB.solicitudes)) if (F.DB.solicitudes[k] === sT) await F.fs.collection('solicitudes').doc(k).delete(); await esperar(50);
  F.fs.collection('publico/' + cod + '/config').doc('pago').set({ activo: true, datos: 'Nequi 300', minimo: 100000, tarifas: [{ id: 'regular', nombre: 'Regular', precios: { c1: 300000, c2: 240000 } }] }); await esperar(50);
  jc(J('.in-otra')); t(!/Cuarta/.test(J('#in_cat').innerHTML) && /Quinta/.test(J('#in_cat').innerHTML), 'la lista ya no ofrece la categoría en la que está inscrito'); jc(J('[data-j=ins-x]'));

  // ----- organizador -----
  const adm = new JSDOM('<button id="btnPagoLinea"></button>', { runScripts: 'outside-only', url: 'https://ejemplo.github.io/CourtOS/admin' });
  const a = adm.window; a.firebase = fb; a.localStorage; a.eval(leer('inscripcion-linea.js'));
  const llamadas = [], datos = { publicoCodigo: cod, pagoLinea: { activo: true, minimo: 100000 } };
  const api = { torneo: () => ({ id: 't1', ownerUid: 'own1', data: datos }), esDueno: () => true, torneoRef: () => fb.firestore().collection('users/own1/torneos').doc('t1'),
    inscripciones: () => Object.keys(F.DB[TOR + '/inscripciones'] || {}).map(id => Object.assign({ id }, F.DB[TOR + '/inscripciones'][id])), cuentas: () => [{ id: 'k1', nombre: 'Nequi' }],
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), confirmar: (o, cb) => cb(), usuario: () => 'org@ejemplo.com', sincronizarJugador: (n, c) => { llamadas.push(n); return Promise.resolve(); } };
  a.InscripcionLinea.conectar(api); a.InscripcionLinea.iniciar(); await esperar(50);
  const A = s => a.document.querySelector(s), ac = el => el.dispatchEvent(new a.MouseEvent('click', { bubbles: true }));
  t(/1/.test(A('#btnPagoLinea').textContent), 'el botón avisa que hay un pago por confirmar');
  a.InscripcionLinea.abrir(); await esperar(20);
  t(/Daniel Serrato \/ Carlos Pérez/.test(A('#ilModal').textContent) && /Cubre el mínimo/.test(A('#ilModal').textContent), 'la bandeja muestra el pago y que cubre el mínimo');
  ac(A('[data-il=ok]')); await esperar(100);
  const iid = Object.keys(F.DB[TOR + '/inscripciones'] || {}), i1 = F.DB[TOR + '/inscripciones'][iid[0]];
  t(iid.length === 1 && i1.valor === 300000 && i1.pagadoJ1 === 150000 && i1.pagadoJ2 === 0 && i1.estadoPago === 'PARCIAL' && i1.reservada === true && i1.refLinea === s1.ref && i1.cuentaId === 'k1' && i1.j2Nombre === 'Carlos Pérez', 'aceptar crea la inscripción reservada');
  const mv = Object.values(F.DB[TOR + '/movimientos'] || {});
  t(mv.length === 1 && mv[0].tipo === 'INGRESO' && mv[0].valor === 150000 && mv[0].sourceId === iid[0] && mv[0].attribJ1 === 150000 && mv[0].cuentaId === 'k1', 'y el ingreso en Movimientos');
  t(F.DB.solicitudes[ids[0]].estado === 'ACEPTADA' && F.DB.solicitudes[ids[0]].aplicado === 150000, 'el reporte queda aceptado');
  t(llamadas.join() === 'Daniel Serrato,Carlos Pérez', 'los jugadores se agregan a la base');
  await esperar(50); t(!/1/.test(A('#btnPagoLinea').textContent.replace('Inscripción en línea', '')), 'el aviso se limpia');
  // el jugador ve Reservada y reporta el abono del saldo
  await esperar(50); t(/Reservada/.test(J('.in-it').textContent) && /\$150\.000\s*de \$300\.000/.test(J('.in-it').textContent), 'el jugador ve Reservada con 150.000 de 300.000');
  jc(J('[data-j=ins-abono]')); t(J('#in_monto').value === '150000' && !J('#in_cat'), 'el abono sugiere el saldo'); E.ins.img = 'data:image/jpeg;base64,CCCC'; jc(J('[data-j=ins-ok]')); await esperar(100);
  const s2 = Object.keys(F.DB.solicitudes).filter(k => k !== ids[0]), sd2 = F.DB.solicitudes[s2[0]];
  t(sd2 && sd2.tipo === 'abono' && sd2.ref === s1.ref && sd2.monto === 150000 && sd2.j2Nombre === 'Carlos Pérez', 'el abono usa la misma referencia');
  await esperar(50); t(/Aceptar/.test(A('#ilModal') ? A('#ilModal').textContent : ''), 'llega a la bandeja');
  ac(A('[data-il=ok]')); await esperar(100);
  const i2 = F.DB[TOR + '/inscripciones'][iid[0]];
  t(i2.pagadoJ1 === 150000 && i2.pagadoJ2 === 150000 && i2.estadoPago === 'APROBADO' && i2.estadoIns === 'CONFIRMADA', 'el abono completa y confirma la inscripción');
  await esperar(50); t(/Confirmada/.test(J('.in-it').textContent) && !J('[data-j=ins-abono]'), 'el jugador ve Confirmada');

  // ----- menos del mínimo y precio congelado -----
  const base = { codigo: cod, ownerUid: 'own1', uid: 'u7', categoriaId: 'c1', categoriaNombre: 'Cuarta', j1Nombre: 'Laura Ruiz', j2Nombre: 'Marta Díaz', minimo: 100000, creado: Date.now() };
  F.DB.solicitudes.sB1 = Object.assign({}, base, { ref: 'INS-22222', tipo: 'inscripcion', total: 300000, tarifaId: 'preventa', tarifaNombre: 'Preventa', monto: 80000, comprobante: 'x', estado: 'PENDIENTE' });
  F.fs.collection('solicitudes').doc('sB1').set(F.DB.solicitudes.sB1); await esperar(50);
  t(/Menos del mínimo/.test(A('#ilModal').textContent) && /Aceptar como abono/.test(A('#ilModal').textContent), 'bajo el mínimo se acepta como abono y avisa que no reserva');
  ac(A('[data-il=ok]')); await esperar(100);
  const iB = Object.keys(F.DB[TOR + '/inscripciones']).filter(k => k !== iid[0]), b1 = F.DB[TOR + '/inscripciones'][iB[0]];
  t(b1 && b1.reservada === false && b1.valor === 300000 && b1.pagadoJ1 === 80000, 'bajo el mínimo no queda reservada');
  F.fs.collection('solicitudes').doc('sB2').set(Object.assign({}, base, { ref: 'INS-22222', tipo: 'abono', total: 340000, tarifaId: 'regular', tarifaNombre: 'Regular', monto: 30000, comprobante: 'y', estado: 'PENDIENTE', creado: Date.now() + 5 })); await esperar(50);
  ac(A('[data-il=ok]')); await esperar(100);
  const b2 = F.DB[TOR + '/inscripciones'][iB[0]];
  t(b2.reservada === true && b2.valor === 340000 && b2.tarifaNombre === 'Regular' && b2.pagadoJ1 + b2.pagadoJ2 === 110000, 'al llegar al mínimo se congela la tarifa de ese día');
  // rechazar
  F.fs.collection('solicitudes').doc('sB3').set(Object.assign({}, base, { ref: 'INS-33333', tipo: 'inscripcion', total: 300000, monto: 100000, comprobante: 'z', estado: 'PENDIENTE', creado: Date.now() + 9 })); await esperar(50);
  ac(A('[data-il=no]')); await esperar(100);
  t(F.DB.solicitudes.sB3.estado === 'RECHAZADA' && Object.keys(F.DB[TOR + '/inscripciones']).length === 2, 'rechazar no crea inscripción ni ingreso');

  console.log(fallas ? 'HAY FALLAS ' + fallas : 'OK inscripción en línea'); process.exit(fallas ? 1 : 0);
})();
