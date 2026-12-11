// Marcador: primero los sets ganados (2-0), después, si se quiere, la puntuación detallada (6-2 6-2).
const H = require('./ui.test.js');
const { w, DB, alertas, t, $, $$, click, set } = H;
const M = w.CompetenciaMotor;

// --- Reglas puras
const E = (sets, r) => M.evaluarSets(sets, r);
const R3 = { mejorDe: 3, decisivo: 'supertb' }, R3s = { mejorDe: 3, decisivo: 'set' }, R5 = { mejorDe: 5, decisivo: 'supertb' }, R1 = { mejorDe: 1, decisivo: 'supertb' };
t(E([[6, 3], [6, 4]], R3).ganadorLado === 'A', '2-0 gana A');
t(E([[6, 3], [4, 6]], R3).pendiente === true, '1-1 sigue');
t(E([[6, 3], [4, 6], [10, 7]], R3).ganadorLado === 'A' && E([[6, 3], [4, 6], [10, 7]], R3).sets[2][2] === 1, 'súper tie-break 10-7 gana A y queda marcado');
t(E([[6, 3], [4, 6], [10, 9]], R3).error, 'súper tie-break 10-9 es inválido');
t(E([[6, 3], [4, 6], [6, 4]], R3s).ganadorLado === 'A', 'set completo decisivo');
t(E([[6, 5]], R1).error, '6-5 no es un set válido');
t(E([[6, 0], [6, 0], [6, 0]], R3).error, 'no hay tercer set si ya ganó 2-0');
t(E([[6, 3], [3, 6], [6, 3], [3, 6], [10, 8]], R5).ganadorLado === 'A', 'mejor de 5 con súper tie-break');
// Motor: sin detalle, solo sets ganados
const mapa = { p1: { id: 'p1', regA: 'a', regB: 'b', estado: 'PENDIENTE', fase: 'grupo', sets: [] } };
let r = M.aplicarResultado(mapa, 'p1', { tipo: 'normal', sets: [], setsGanados: { a: 2, b: 0 }, reglas: R3 }, {});
t(!r.error && mapa.p1.ganador === 'a' && mapa.p1.resumen[0] === 2 && mapa.p1.sets.length === 0, 'guarda solo los sets ganados');
r = M.aplicarResultado(mapa, 'p1', { tipo: 'normal', sets: [], setsGanados: { a: 1, b: 1 }, reglas: R3 }, {});
t(r.error, '1-1 no decide un mejor de 3');
r = M.aplicarResultado(mapa, 'p1', { tipo: 'normal', sets: [[6, 2], [6, 2]], setsGanados: { a: 0, b: 2 }, reglas: R3 }, {});
t(r.error && /dicen 2-0/.test(r.error), 'los games no coinciden con los sets marcados: ' + r.error);
r = M.aplicarResultado(mapa, 'p1', { tipo: 'normal', sets: [[6, 2], [6, 2]], setsGanados: { a: 2, b: 0 }, reglas: R3 }, {});
t(!r.error && mapa.p1.sets.length === 2 && mapa.p1.resumen === null, 'con detalle guarda los games');

// --- Pantalla
click($('[data-co=crear]'));
const cu = () => Object.values(DB.cuadros)[0];
click($('[data-co=reglas]')); set('#coEdGSets', '3'); click($('[data-co=reglas-ok]'));
const abrir = () => click($$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[0]);
const filas = () => [].slice.call($('#coForm').querySelectorAll('.cq-set[data-i]')).filter(x => x.style.display !== 'none').length;
const q = n => $('#coForm').querySelector(`[name=${n}]`);
const ev = (el, tipo) => el.dispatchEvent(new w.Event(tipo || 'input', { bubbles: true }));

abrir();
t(q('sa') && q('sb') && q('detalle') && !q('detalle').checked, 'hay selectores de sets y casilla de puntuación detallada');
t(filas() === 0 && /Indica cuántos sets/.test($('#coRes').textContent) && $('[data-co=guardar]').disabled, 'al inicio no hay games y no deja guardar');
H.rellenar(1, 1); t(/ganar 2 sets/.test($('#coRes').textContent) && $('[data-co=guardar]').disabled, '1-1 no sirve en mejor de 3');
H.rellenar(2, 0); t(/Gana/.test($('#coRes').textContent) && !$('[data-co=guardar]').disabled && filas() === 0, '2-0 ya dice quién gana sin pedir games');
// Detalle
q('detalle').checked = true; ev(q('detalle'), 'change'); t(filas() === 2, 'con detalle aparecen 2 sets');
t($('[data-co=guardar]').disabled, 'con detalle faltan los games');
const llenar = (i, a, b) => { const x = q(`s${i}a`), y = q(`s${i}b`); x.value = a; y.value = b; ev(x); ev(y); };
llenar(0, 6, 2); llenar(1, 6, 5); t(/inválido/.test($('#coRes').textContent), '6-5 se rechaza');
llenar(1, 6, 2); t(/Gana/.test($('#coRes').textContent) && !$('[data-co=guardar]').disabled, '6-2 6-2 queda bien');
click($('[data-co=guardar]')); t(alertas.length === 0, 'guarda: ' + alertas.join('|'));
let j = Object.values(DB.partidos).find(m => m.sets && m.sets.length === 2);
t(j && j.sets[0].a === 6 && j.sets[1].b === 2 && j.estado === 'JUGADO', 'se guardaron los games');

// Sin detalle: solo 2-0
abrir(); H.rellenar(2, 0); click($('[data-co=guardar]'));
j = Object.values(DB.partidos).find(m => m.resumen && m.resumen[0] === 2);
t(j && j.sets.length === 0 && j.estado === 'JUGADO' && j.ganador === j.regA, 'se guardó solo 2-0');
t(/2-0/.test($$('.cq-pill').map(x => x.textContent).join(' ')), 'la matriz muestra 2-0');

// 2-1 con súper tie-break
abrir(); H.rellenar(2, 1, [[6, 3], [4, 6], [10, 7]]);
t(/Súper tie-break/.test($('#coForm').textContent) && /Gana/.test($('#coRes').textContent), 'con 2-1 aparece el súper tie-break');
click($('[data-co=guardar]'));
j = Object.values(DB.partidos).find(m => m.sets && m.sets.length === 3);
t(j && j.sets[2].tb === true, 'se guarda marcado como súper tie-break');
t(/\[10-7\]/.test(w.document.body.textContent), 'el súper tie-break se ve entre corchetes');

// W.O.
abrir(); set('[name=tipo]', 'walkover'); t(filas() === 0 && q('ganador').style.display !== 'none' && q('sa').closest('.cq-sets-g').style.display === 'none', 'W.O.: pide solo ganador');
click($('[data-co=cancelar]'));
H.fin();
