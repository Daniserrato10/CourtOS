// Marcador: 1 set, mejor de 3 y mejor de 5; decisivo como set completo o súper tie-break; el ganador sale solo.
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
t(E([[6, 3], [4, 6], [6, 4]], R3).error, 'con súper tie-break no vale un set normal como decisivo');
t(E([[6, 3], [4, 6], [6, 4]], R3s).ganadorLado === 'A', 'con set completo decisivo, 6-4 gana');
t(E([[6, 3], [4, 6], [8, 6]], R3s).ganadorLado === 'A', 'set decisivo largo 8-6');
t(E([[6, 5]], R1).error, '6-5 no es un set válido');
t(E([[7, 6]], R1).ganadorLado === 'A', '1 set: 7-6 gana');
t(E([[6, 0], [6, 0], [6, 0]], R3).error, 'no se juega un tercer set si ya ganó 2-0');
t(E([[6, 3], [6, 4], [6, 2]], R5).ganadorLado === 'A', 'mejor de 5: 3-0');
t(E([[6, 3], [3, 6], [6, 3], [3, 6]], R5).pendiente === true, 'mejor de 5: 2-2 sigue');
t(E([[6, 3], [3, 6], [6, 3], [3, 6], [10, 8]], R5).ganadorLado === 'A', 'mejor de 5: súper tie-break decide');

// --- Pantalla: el ganador sale solo
click($('[data-co=crear]'));
const cu = () => Object.values(DB.cuadros)[0];
t(cu().reglas.grupo.mejorDe === 1 && cu().reglas.elim.mejorDe === 3, 'reglas por defecto: grupos 1 set, eliminatoria mejor de 3');
click($$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[0]);
let f = $('#coForm'); t(f.querySelectorAll('.cq-set[data-i]').length === 1, 'grupo a 1 set: una fila');
t(!f.querySelector('[name=ganador]') || f.querySelector('[name=ganador]').style.display === 'none', 'no pide elegir ganador');
const llenar = (i, a, b) => { f = $('#coForm'); const x = f.querySelector(`[name=s${i}a]`), y = f.querySelector(`[name=s${i}b]`); x.value = a; y.value = b; x.dispatchEvent(new w.Event('input', { bubbles: true })); y.dispatchEvent(new w.Event('input', { bubbles: true })); };
llenar(0, 6, 5); t(/inválido/.test($('#coRes').textContent) && $('[data-co=guardar]').disabled, '6-5 muestra error y bloquea');
llenar(0, 6, 3); t(/Gana/.test($('#coRes').textContent) && !$('[data-co=guardar]').disabled, '6-3 dice quién gana y permite guardar');
click($('[data-co=guardar]')); t(alertas.length === 0, 'guarda sin alertas: ' + alertas.join('|'));

// --- Cambiar el formato a mejor de 3 con súper tie-break y jugar un partido de grupo
click($('[data-co=reglas]')); set('#coEdGSets', '3'); click($('[data-co=reglas-ok]'));
t(cu().reglas.grupo.mejorDe === 3, 'se cambia el formato del cuadro');
click($$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[0]);
f = $('#coForm'); const filas = () => [].slice.call($('#coForm').querySelectorAll('.cq-set[data-i]')).filter(x => x.style.display !== 'none').length;
t(filas() === 1, 'al inicio solo se ve el primer set');
llenar(0, 6, 3); t(filas() === 2, 'aparece el segundo set');
llenar(1, 4, 6); t(filas() === 3 && /Súper tie-break/.test($('#coForm').textContent), 'con 1-1 aparece el súper tie-break');
llenar(2, 10, 7); t(/Gana/.test($('#coRes').textContent), 'gana con el súper tie-break');
click($('[data-co=guardar]')); t(alertas.length === 0, 'guarda 6-3 4-6 10-7: ' + alertas.join('|'));
const jugado = Object.values(DB.partidos).find(m => m.sets && m.sets.length === 3);
t(jugado && jugado.sets[2].tb === true && jugado.sets[2].a === 10 && jugado.estado === 'JUGADO', 'se guarda con la marca de súper tie-break');
t(/\[10-7\]/.test(w.document.body.textContent), 'el súper tie-break se ve entre corchetes');

// Otro partido: 2-0 y el tercer set ni aparece
click($$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[0]);
llenar(0, 6, 1); llenar(1, 6, 2); t(filas() === 2, '2-0: no aparece tercer set'); t(/Gana/.test($('#coRes').textContent), '2-0 decide');
// W.O.: sin sets, pide ganador
set('[name=tipo]', 'walkover'); t(filas() === 0 && $('[name=ganador]').style.display !== 'none', 'W.O.: oculta sets y pide ganador');
click($('[data-co=cancelar]'));
H.fin();
