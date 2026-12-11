// Eliminación directa: reemplazar por Bye (el rival pasa), por Pendiente y asignar después.
const H = require('./ui.test.js');
const { w, DB, t, $, $$, click, set } = H;
set('#coFormato', 'ELIMINACION'); click($('[data-co=crear]'));
const cu = Object.values(DB.cuadros)[0]; t(cu && cu.formato === 'ELIMINACION', 'cuadro de eliminación directa');
const r1 = () => Object.entries(DB.partidos).filter(([, m]) => m.ronda === 1);
const conRival = r1().find(([, m]) => m.regA && m.regB);
const [id1, m1] = conRival, sale = m1.regA, queda = m1.regB;

click($('[data-co=reemp]')); click($(`[data-co=reemp-viejo][data-reg="${sale}"]`)); click($('[data-co=reemp-modo][data-m=bye]'));
const despues = DB.partidos[id1];
t(despues.estado === 'BYE' && despues.ganador === queda && despues.byeA === true && !despues.regA, 'el rival pasa libre al reemplazar por bye');
t(DB.partidos[despues.sigKey]['reg' + despues.sigLado] === queda, 'el rival aparece en la ronda siguiente');

const otro = r1().find(([id, m]) => id !== id1 && m.regA && m.regB && m.estado === 'PENDIENTE');
const [id2, m2] = otro, sale2 = m2.regA;
click($('[data-co=reemp]')); click($(`[data-co=reemp-viejo][data-reg="${sale2}"]`)); click($('[data-co=reemp-modo][data-m=pend]'));
t(DB.partidos[id2].regA === null && DB.partidos[id2].etiquetaA === 'Pendiente', 'queda Pendiente en la llave');
click($('[data-co=asignar]')); const cands = $$('[data-co=reemp-nuevo]'); t(cands.length >= 1, 'ofrece parejas para asignar');
const entra = cands[0].dataset.reg; click(cands[0]);
t(DB.partidos[id2].regA === entra && DB.partidos[id2].etiquetaA === null, 'la pareja asignada ocupa el lugar');
H.fin();
