// Reemplazos: por Bye, por Pendiente (y asignar después) y cambio de un jugador. Cuadro de grupos y de eliminación directa.
const H = require('./ui.test.js');
const { w, DB, alertas, t, $, $$, click, set, inscs, api } = H;
const mover = (id, d) => { const bt = w.firebase.firestore().batch(); bt.update({ _c: 'partidos', id }, d); bt.commit(); };
const elegirModo = (reg, m) => { click($(`[data-co=reemp][data-reg="${reg}"]`)); click($(`[data-co=reemp-modo][data-m=${m}]`)); };

// --- Grupos (8 parejas, 2 grupos de 4, la 9.ª y 10.ª quedan fuera de la lista para tener jugadores sueltos)
click($('[data-co=crear]'));
let cu = Object.values(DB.cuadros)[0];
const g0 = cu.grupos[0].regs, a = g0[0], b = g0[1];
const partidosDe = id => Object.entries(DB.partidos).filter(([, m]) => m.regA === id || m.regB === id);

// Pendiente
const [idm] = partidosDe(a)[0];
mover(idm, { canchaId: 'k1', dia: '2026-12-12', hora: '09:00' });
click($(`[data-co=reemp][data-reg="${a}"]`)); click($('[data-co=reemp-modo][data-m=pend]'));
cu = Object.values(DB.cuadros)[0];
const pend = cu.grupos[0].regs[0];
t(/^pend_/.test(pend), 'queda un lugar pendiente: ' + pend);
t(partidosDe(pend).length === 4 && partidosDe(a).length === 0, 'los partidos pasan al lugar pendiente');
t(DB.partidos[idm].canchaId === 'k1' && DB.partidos[idm].hora === '09:00', 'el horario se conserva con pendiente');
t(/Pendiente/.test(w.document.body.textContent), 'se ve "Pendiente"');
t(!$$('[data-co=res]').some(x => x.dataset.id && partidosDe(pend).some(([id]) => id === x.dataset.id)), 'no deja cargar resultado contra un lugar pendiente');
// Asignar otra pareja al lugar pendiente
click($(`[data-co=reemp][data-reg="${pend}"]`));
const nuevo = $$('[data-co=reemp-nuevo]'); t(nuevo.length >= 1, 'ofrece parejas inscritas para asignar');
const entra = nuevo[0].dataset.reg; click(nuevo[0]);
cu = Object.values(DB.cuadros)[0];
t(cu.grupos[0].regs[0] === entra && partidosDe(entra).length === 4, 'la pareja asignada ocupa el lugar pendiente');
t(DB.partidos[idm].canchaId === 'k1', 'el horario sigue');

// Bye
const [idb] = partidosDe(b)[0];
elegirModo(b, 'bye');
cu = Object.values(DB.cuadros)[0];
const bye = cu.grupos[0].regs[1];
t(/^bye_/.test(bye), 'queda un bye: ' + bye);
t(partidosDe(bye).every(([, m]) => m.estado === 'BYE'), 'los partidos contra bye quedan como BYE');
t(/Bye/.test(w.document.body.textContent), 'se ve "Bye"');
t(!$$('.cq-pos-fila').some(f => /^Bye/.test(f.textContent.replace(/^\d+/, '').trim())), 'el bye no sale en posiciones');

// Cambiar un jugador (la inscripción no se toca)
const c = cu.grupos[0].regs[2], antes = JSON.stringify(inscs.find(i => i.id === c));
click($(`[data-co=reemp][data-reg="${c}"]`)); click($('[data-co=reemp-modo][data-m=jugador]'));
click($$('[data-co=reemp-quien]')[1]);
const jug = $$('[data-co=reemp-jug]'); t(jug.length > 0, 'ofrece jugadores ya creados');
const nombreNuevo = jug.find(x => /Torres/.test(x.dataset.n)) ? jug.find(x => /Torres/.test(x.dataset.n)).dataset.n : jug[0].dataset.n;
click(jug.find(x => x.dataset.n === nombreNuevo));
cu = Object.values(DB.cuadros)[0];
t(cu.sustitutos && cu.sustitutos[c] && cu.sustitutos[c][1] === nombreNuevo, 'se guarda el jugador sustituto');
t(JSON.stringify(inscs.find(i => i.id === c)) === antes, 'la inscripción no cambia');
t(w.Competencia.personas(c)[1] === nombreNuevo, 'la pareja usa el jugador nuevo');
t(partidosDe(c).length === 4, 'sus partidos siguen igual');

// Programación usa el jugador nuevo
const P = w.CompetenciaProg; t(P.norm(w.Competencia.personas(c)[1]) === P.norm(nombreNuevo), 'disponibilidad usa el jugador nuevo');

// Cierre de grupos con bye y asignado: jugar todo lo que se pueda
let n = 0;
for (let k = 0; k < 20; k++) { const bt = $$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[0]; if (!bt) break; click(bt); const f = $('#coForm'); f.querySelector('[name=s1a]').value = 6; f.querySelector('[name=s1b]').value = 3; f.querySelector('[name=s2a]').value = 6; f.querySelector('[name=s2b]').value = 4; click($('[data-co=guardar]')); n++; }
t(n > 0, 'se pueden cargar resultados con un bye en el grupo: ' + n);
setTimeout(() => {
  t(Object.values(DB.cuadros)[0].gruposCerrados === true, 'los grupos cierran aunque haya un bye');
  // Eliminatoria: asignar pendiente
  H.fin();
}, 120);
