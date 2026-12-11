const M = require(require('path').join(__dirname, '..', 'competencia-motor.js'));
let ok = true; const t = (c, m) => { if (!c) { ok = false; console.log('FALLA', m); } };
const mapa = (c) => { const o = {}; c.partidos.forEach(p => { o[p.key] = p; }); return o; };
// Eliminación directa de 6 parejas: tamano 8, 2 byes
let c = M.construir({ formato: 'ELIMINACION', regs: ['r1','r2','r3','r4','r5','r6'] }); let mp = mapa(c);
t(c.tamano === 8 && c.partidos.length === 7, 'eliminacion 6 -> 7 partidos');
M.resolverByes(mp, {});
t(mp['k1_1'].estado === 'BYE' && mp['k2_1'].regA === 'r1', 'semilla 1 pasa con bye');
t(mp['k1_3'].estado === 'BYE' && mp['k2_2'].regA === 'r2', 'semilla 2 pasa con bye');
let r = M.aplicarResultado(mp, 'k1_2', { tipo: 'normal', sets: [[6,3],[6,4]] }, {}); t(!r.error && mp['k1_2'].ganador, 'resultado normal');
t(mp['k2_1'].regB === mp['k1_2'].ganador, 'ganador avanza');
r = M.aplicarResultado(mp, 'k1_2', { tipo: 'normal', sets: [[6,3],[4,6]] }, {}); t(r.error, 'empatado en sets rechazado');
// Retiro sin regenerar
const ret = { r3: true }; const cam = M.retirarPareja(mp, 'r3', ret);
// Grupos: 8 parejas, 2 grupos de 4, avanzan 2, modo cross
c = M.construir({ formato: 'GRUPOS', regs: ['a1','a2','a3','a4','a5','a6','a7','a8'], grupos: 2, avanzan: 2, modo: 'cross' }); mp = mapa(c);
t(c.partidos.filter(p => p.fase === 'grupo').length === 12, '12 partidos de grupo');
t(c.tamano === 4 && c.modoReal === 'cross', 'llave de 4 en modo llaves');
t(mp['k1_1'].etiquetaA === '1.º Grupo A' && mp['k1_1'].etiquetaB === '2.º Grupo B', 'etiquetas cross 1A-2B ' + mp['k1_1'].etiquetaA + ' ' + mp['k1_1'].etiquetaB);
t(mp['k1_2'].etiquetaA === '1.º Grupo B' && mp['k1_2'].etiquetaB === '2.º Grupo A', 'etiquetas cross 1B-2A');
// Jugar todos los partidos de grupo: gana siempre la pareja de menor orden
c.partidos.filter(p => p.fase === 'grupo').forEach(p => { const gan = p.regA < p.regB ? p.regA : p.regB; const rr = M.aplicarResultado(mp, p.key, { tipo: 'normal', sets: p.regA === gan ? [[6,0],[6,0]] : [[0,6],[0,6]] }, {}); t(!rr.error, 'resultado grupo'); });
const cierre = M.cerrarGrupos({ grupos: c.grupos, avanzan: 2, modoReal: c.modoReal, tamano: c.tamano }, c.partidos.filter(p => p.fase === 'grupo'));
t(cierre.clasificados && cierre.clasificados.length === 4, 'cierre da 4 clasificados ' + JSON.stringify(cierre));
M.poblarEliminatoria(mp, cierre.clasificados, {});
t(mp['k1_1'].regA && mp['k1_1'].regB && mp['k1_2'].regA, 'eliminatoria poblada');
// Empate sin resolver bloquea
const c2 = M.construir({ formato: 'GRUPOS', regs: ['x1','x2','x3'], grupos: 1, avanzan: 1, modo: 'seeded' }); const m2 = mapa(c2);
M.aplicarResultado(m2, 'gA0_1', { tipo: 'normal', sets: [[6,0],[6,0]] }, {}); M.aplicarResultado(m2, 'gA0_2', { tipo: 'normal', sets: [[0,6],[0,6]] }, {}); M.aplicarResultado(m2, 'gA1_2', { tipo: 'normal', sets: [[6,0],[6,0]] }, {});
const ci2 = M.cerrarGrupos({ grupos: c2.grupos, avanzan: 1, modoReal: 'seeded', tamano: c2.tamano }, c2.partidos.filter(p => p.fase === 'grupo'));
t(ci2.error, 'empate triple bloquea: ' + JSON.stringify(ci2).slice(0,80));
console.log(ok ? 'OK motor' : 'HAY FALLAS');
