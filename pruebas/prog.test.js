const path = require('path'), M = require(path.join(__dirname, '..', 'competencia-motor.js')), P = require(path.join(__dirname, '..', 'competencia-prog.js'));
let ok = true; const t = (c, m) => { if (!c) { ok = false; console.log('FALLA', m); } };
// Dos categorías: 8 parejas con grupos (2 grupos de 4) y 6 con eliminación directa. Compartimos un jugador entre categorías.
const partidos = []; const jug = {}; let id = 0;
function categoria(cat, regs, op) {
  const c = M.construir(Object.assign({ regs }, op)); const ids = {};
  c.partidos.forEach(p => { ids[p.key] = 'p' + (++id); });
  c.partidos.forEach(p => { const m = JSON.parse(JSON.stringify(p)); m.id = ids[p.key]; m.sigKey = p.sigKey ? ids[p.sigKey] : null; delete m.key; m.categoriaId = cat; m.sets = []; partidos.push(m); });
  regs.forEach((r, i) => { jug[r] = [P.norm(r + 'a'), P.norm(r + 'b')]; });
}
categoria('c1', ['a1','a2','a3','a4','a5','a6','a7','a8'], { formato: 'GRUPOS', grupos: 2, avanzan: 2, modo: 'cross' });
categoria('c2', ['b1','b2','b3','b4','b5','b6'], { formato: 'ELIMINACION' });
jug['b1'] = ['a1a', 'b1b']; // jugador compartido entre categorías
const mapa = {}; partidos.forEach(m => { mapa[m.id] = m; }); M.resolverByes(mapa, {});
const ctx = { partidos, duracion: 60, descanso: 30, jugadores: jug, bloqueos: { 'b3a': [{ dia: null, desde: null, hasta: '11:00' }], 'a2b': [{ dia: '2026-12-12', desde: null, hasta: null }] }, orden: { c1: 0, c2: 1 } };
const r = P.autoprogramar(Object.assign({ alcance: null, canchas: ['k1','k2'], dias: ['2026-12-12','2026-12-13','2026-12-14'], inicio: '09:00', fin: '21:00', paso: 30 }, ctx));
console.log('colocados', r.colocados.length, 'sin lugar', r.sinLugar.length);
t(r.sinLugar.length === 0, 'todos caben en 3 días');
r.colocados.forEach(c => { const m = mapa[c.id]; m.canchaId = c.canchaId; m.dia = c.dia; m.hora = c.hora; });
// Verificar conflictos
const prog = partidos.filter(m => P.inicioDe(m) !== null);
prog.forEach(a => prog.forEach(b => {
  if (a.id >= b.id) return; const sa = P.inicioDe(a), sb = P.inicioDe(b);
  const solapa = sa < sb + 60 && sa + 60 > sb;
  if (solapa && a.canchaId === b.canchaId) t(false, 'cancha doble ' + a.id + ' ' + b.id);
  const pa = P.personasDe(ctx, a), pb = P.personasDe(ctx, b);
  if (solapa && pa.some(p => pb.indexOf(p) >= 0)) t(false, 'jugador doble');
  const cerca = sa < sb + 60 + 30 && sa + 60 + 30 > sb; if (cerca && pa.some(p => pb.indexOf(p) >= 0)) t(false, 'sin descanso ' + a.id + ' ' + b.id);
}));
prog.forEach(m => { if (m.sigKey) { const s = mapa[m.sigKey]; if (P.inicioDe(s) !== null) t(P.inicioDe(s) >= P.inicioDe(m) + 60, 'orden de ronda ' + m.id); } });
const gr = prog.filter(m => m.categoriaId === 'c1' && m.fase === 'grupo'), el = prog.filter(m => m.categoriaId === 'c1' && m.fase === 'elim' && m.ronda === 1);
if (gr.length && el.length) t(Math.max(...gr.map(m => P.inicioDe(m))) + 60 <= Math.min(...el.map(m => P.inicioDe(m))), 'grupos antes de eliminatoria');
prog.forEach(m => { const ps = P.personasDe(ctx, m); if (ps.indexOf('b3a') >= 0) t(P.aMin(m.hora) >= 11 * 60, 'bloqueo b3a antes de 11'); if (ps.indexOf('a2b') >= 0) t(m.dia !== '2026-12-12', 'bloqueo dia a2b'); });
// validar manual
const libre = partidos.find(m => m.estado === 'PENDIENTE' && P.inicioDe(m) === null && m.regA && m.regB);
if (libre) { const ocupado = prog[0]; const e = P.validar(ctx, libre, ocupado.canchaId, ocupado.dia, ocupado.hora); t(e, 'rechaza cancha ocupada: ' + e); }
console.log(ok ? 'OK programación' : 'HAY FALLAS');
