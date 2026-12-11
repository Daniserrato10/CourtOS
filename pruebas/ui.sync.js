// Un grupo que ya estaba terminado antes de esta función se coloca solo al abrir la pantalla.
const H = require('./ui.test.js');
const { w, DB, t, $, click } = H;
click($('[data-co=crear]'));
const bt = w.firebase.firestore().batch();
Object.entries(DB.partidos).filter(([, m]) => m.fase === 'grupo' && m.grupo === 'A').forEach(([id, m]) => bt.update({ _c: 'partidos', id }, { estado: 'JUGADO', ganador: m.regA, sets: [{ a: 6, b: 3 }, { a: 6, b: 4 }] }));
const antes = Object.values(DB.partidos).filter(m => m.fase === 'elim' && m.ronda === 1).reduce((n, m) => n + (m.regA ? 1 : 0) + (m.regB ? 1 : 0), 0);
t(antes === 0, 'la eliminatoria empieza vacía');
bt.commit();
setTimeout(() => {
  const puestos = Object.values(DB.partidos).filter(m => m.fase === 'elim' && m.ronda === 1).reduce((n, m) => n + ['A', 'B'].filter(l => m['reg' + l] && /Grupo A$/.test(m['origen' + l] || '')).length, 0);
  t(puestos === 2, '1.º y 2.º del grupo A se colocaron solos al cargar: ' + puestos);
  H.fin();
}, 700);
