// Posiciones finales del torneo.
const assert = require('assert'), M = require('../competencia-motor.js');
const r = M.construir({ formato: 'GRUPOS', regs: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], grupos: 2, avanzan: 2, modo: 'cross' }), mapa = {}, ids = {};
r.partidos.forEach(p => { ids[p.key] = p.key; });
r.partidos.forEach(p => { mapa[p.key] = Object.assign({}, p, { id: p.key, sigKey: p.sigKey || null, sets: [], ganador: null }); });
const jugar = m => M.aplicarResultado(mapa, m.id, { tipo: 'normal', sets: [[6, 2], [6, 3]], ganador: m.regA }, {});
const lista = () => Object.values(mapa);
const grupo = lista().filter(m => m.fase === 'grupo'); grupo.forEach(jugar);
assert.equal(M.posiciones(lista()), null, 'sin final no hay posiciones');
const cg = M.cerrarGrupos({ grupos: r.grupos, avanzan: 2, modoReal: r.modoReal, tamano: r.tamano }, grupo); M.poblarEliminatoria(mapa, cg.clasificados, {});
lista().filter(m => m.fase === 'elim').sort((a, b) => a.ronda - b.ronda || a.pos - b.pos).forEach(jugar);
const p = M.posiciones(lista());
assert.deepEqual(p.map(x => x.titulo), ['Campeón', 'Finalista', 'Semifinal', 'Semifinal', 'Fase de grupos', 'Fase de grupos', 'Fase de grupos', 'Fase de grupos']);
assert.equal(new Set(p.map(x => x.id)).size, 8);
console.log('OK posiciones');
