// Rankings por puntos: motor de puntos, ascensos y pantalla de administración.
const path = require('path'), fs = require('fs');
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const { crear } = require('./fakefs.js');
const root = path.join(__dirname, '..');
const F = crear(); let fallas = 0; const t = (c, m) => { if (!c) { fallas++; console.log('FALLA', m); } };
const esperar = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dom = new JSDOM('<body><div id="rkHost"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window; w.firebase = F.firebase; w.alert = m => console.log('alerta', m);
  w.eval(fs.readFileSync(path.join(root, 'ranking.js'), 'utf8'));
  const M = w.CourtRanking._motor;
  // Tercera: 4 parejas, grupos + semifinales + final. Cuarta: solo round robin.
  const ins = [['a', 'Ana Gil', 'Bea Paz'], ['b', 'Cris Mar', 'Dani Rey'], ['c', 'Eli Sol', 'Fer Luz'], ['d', 'Gus Pin', 'Hugo Zen']].map(x => ({ id: x[0], categoriaId: 'c3', j1Nombre: x[1], j2Nombre: x[2] }))
    .concat([{ id: 'e', categoriaId: 'c4', j1Nombre: 'Ivo Ruiz', j2Nombre: 'Jon Tapia' }, { id: 'f', categoriaId: 'c4', j1Nombre: 'Kai Vega', j2Nombre: 'Leo Mora' }]);
  const P = o => Object.assign({ estado: 'JUGADO', categoriaId: 'c3' }, o);
  const partidos = [
    P({ fase: 'grupo', ronda: 1, regA: 'a', regB: 'b', ganador: 'a' }),
    P({ fase: 'grupo', ronda: 1, regA: 'c', regB: 'd', ganador: 'c' }),
    P({ fase: 'elim', ronda: 1, totalRondas: 2, regA: 'a', regB: 'b', ganador: 'a' }),
    P({ fase: 'elim', ronda: 1, totalRondas: 2, regA: 'c', regB: 'd', ganador: 'c' }),
    P({ fase: 'elim', ronda: 2, totalRondas: 2, regA: 'a', regB: 'c', ganador: 'a' }),
    P({ categoriaId: 'c4', fase: 'grupo', ronda: 1, regA: 'e', regB: 'f', ganador: 'e' })
  ];
  const T = { cats: [{ id: 'c3', nombre: 'Tercera' }, { id: 'c4', nombre: 'Cuarta' }], ins, cuadros: [], partidos };
  const res = M.resultadosTorneo(T, {});
  const pts = n => (res.filter(r => r.nombre === n)[0] || {}).puntos;
  t(pts('Ana Gil') === 1000 && pts('Bea Paz') === 1000, 'campeón 1000');
  t(pts('Eli Sol') === 750, 'finalista 750');
  t(pts('Cris Mar') === 500 && pts('Gus Pin') === 500, 'semifinalistas 500');
  t(pts('Ivo Ruiz') === 100 && pts('Kai Vega') === 50, 'round robin: ganó 100 / sin ganar 50');
  t(M.resultadosTorneo(T, { campeon: 400 }).filter(r => r.nombre === 'Ana Gil')[0].puntos === 400, 'reglas personalizadas');

  // pantalla
  const fire = F.firebase.firestore();
  w.CourtRanking.conectar({ db: fire, esc: s => String(s), confirmar: (o, cb) => cb() });
  const torneoRef = fire.collection('users').doc('u1').collection('torneos').doc('t1');
  await torneoRef.set({ nombre: 'Parada 1', fechaFin: '2026-04-21' });
  for (const c of [['c3', 'Tercera'], ['c4', 'Cuarta']]) await torneoRef.collection('categorias').doc(c[0]).set({ nombre: c[1] });
  for (const i of ins) await torneoRef.collection('inscripciones').doc(i.id).set(i);
  let k = 0; for (const m of partidos) await torneoRef.collection('partidos').doc('m' + (k++)).set(m);
  const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], clk = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const set = (id, v) => { $('#' + id).value = v; };
  const cat = n => clk($$('[data-rk=cat]').filter(b => b.dataset.c === n)[0]);
  const fila = n => $$('.rk-tr').filter(r => r.textContent.indexOf(n) >= 0)[0];
  w.CourtRanking.abrir('u1'); await esperar(60);
  clk($('[data-rk=nuevo]')); set('rkNombre', 'Circuito Demo'); set('rkTemp', '2026'); clk($('[data-rk=crear]')); await esperar(100);
  t($('.page-title') && /Circuito Demo/.test($('.page-title').textContent), 'ranking creado y abierto');
  clk($('[data-rk=importar]')); set('imTxt', 'Wilson Nuñez; Sexta; 1.350\nAna Gil; Tercera; 500\nAna Gil; Sexta; 80'); clk($('[data-rk=importar-ok]')); await esperar(100);
  cat('Tercera'); t(/Ana Gil/.test($('.rk-tabla').textContent), 'jugador importado aparece en su categoría');
  clk($('[data-rk=tab][data-t=torneos]')); await esperar(100); t(/independientes/.test($('.rk').textContent), 'aviso de torneos independientes'); clk($('[data-rk=vincular]')); await esperar(120);
  t(/Parada 1/.test($('.rk-tabla').textContent) && $('.rk-sw') && !$('.rk-sw.on'), 'torneo agregado con interruptor apagado');
  clk($('.rk-sw')); await esperar(250);
  t($('.rk-sw.on') && /resultados/.test($('.rk-sw-w').textContent), 'interruptor activo: el torneo suma al ranking');
  clk($('[data-rk=tab][data-t=ranking]')); await esperar(60);
  cat('Tercera');
  t(fila('Ana Gil') && /1\.500/.test(fila('Ana Gil').querySelector('.p').textContent), 'puntos base + parada (500 + 1000)');
  t(!/clasifican|Final<\/u>/.test($('.rk').innerHTML), 'sin etiqueta de final ni regla de clasificados');
  clk(fila('Ana Gil')); await esperar(60); set('ejPts', '1800'); set('ejNom', 'Ana M. Gil'); clk($('[data-rk=guardar-j]')); await esperar(150);
  cat('Tercera'); t(fila('Ana M. Gil') && /1\.800/.test(fila('Ana M. Gil').querySelector('.p').textContent), 'jugador editado: nombre y puntos totales (base ajustada)');
  clk(fila('Ana M. Gil')); await esperar(60); set('ejNom', 'Ana Gil'); set('ejPts', '1500'); clk($('[data-rk=guardar-j]')); await esperar(150); cat('Tercera');
  clk($('[data-rk=tab][data-t=ascensos]')); clk($('[data-rk=nuevo-asc]'));
  set('asJug', 'ana_gil~tercera'); set('asCat', 'Sexta'); set('asPct', '35'); set('asFecha', '2026-05-01'); clk($('[data-rk=ascender]')); await esperar(150);
  t(/525/.test($('.rk-tabla').textContent), 'ascenso registrado 1500 → 525');
  clk($('[data-rk=tab][data-t=ranking]')); cat('Sexta');
  t(fila('Ana Gil') && /525/.test(fila('Ana Gil').querySelector('.p').textContent), 'puntos tras ascender 525 en la nueva categoría');
  clk($('[data-rk=tab][data-t=reglas]')); set('rgCatNew', 'Octava'); clk($('[data-rk=cat-add]')); t($$('.rk-cc-i').some(x => /Octava/.test(x.textContent)) && !$('#rgCats'), 'categorías como etiquetas'); set('rg_campeon', '2000'); clk($('[data-rk=guardar-reglas]')); await esperar(120);
  const rks = F.DB['users/u1/rankings'] || {};
  t(Object.values(rks)[0] && Object.values(rks)[0].reglas.campeon === 2000 && Object.values(rks)[0].categorias.indexOf('Octava') >= 0, 'reglas y categorías guardadas');
  console.log(fallas ? 'HAY FALLAS ' + fallas : 'OK ranking'); process.exit(fallas ? 1 : 0);
})();
