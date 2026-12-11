// Por llaves: al terminar un grupo, sus clasificados entran de inmediato a la eliminatoria. Mejor primero: se espera a todos.
const H = require('./ui.test.js');
const { w, DB, alertas, t, $, $$, click, set } = H;
const modo = process.argv[2] || 'cross';
set('#coModo', modo); click($('[data-co=crear]'));
let cu = Object.values(DB.cuadros)[0]; t(cu.modoReal === modo, 'modo ' + modo);
const jugarGrupo = (label) => {
  for (let k = 0; k < 12; k++) {
    const caja = $$('.cq-gv').find(x => x.querySelector('h3').textContent === 'Grupo ' + label); if (!caja) break;
    const b = caja.querySelectorAll('[data-co=res]');
    const pen = [].slice.call(b).filter(x => /Cargar/.test(x.textContent))[0]; if (!pen) break;
    click(pen); const f = $('#coForm'); f.querySelector('[name=s1a]').value = 6; f.querySelector('[name=s1b]').value = 3; f.querySelector('[name=s2a]').value = 6; f.querySelector('[name=s2b]').value = 4; click($('[data-co=guardar]'));
  }
};
const r1 = () => Object.values(DB.partidos).filter(m => m.fase === 'elim' && m.ronda === 1);
const colocadosDe = (g) => r1().reduce((n, m) => n + ['A', 'B'].filter(l => m['reg' + l] && [m['origen' + l]].join('').endsWith('Grupo ' + g)).length, 0);
jugarGrupo('A');setTimeout(() => {
  if (modo === 'cross') {
    t(colocadosDe('A') === 2, '1.º y 2.º del grupo A ya están en la eliminatoria: ' + colocadosDe('A'));
    t(colocadosDe('B') === 0, 'el grupo B aún no');
    t(Object.values(DB.cuadros)[0].gruposCerrados === false, 'los grupos siguen abiertos');
    jugarGrupo('B');
    setTimeout(() => {
      t(colocadosDe('B') === 2 && Object.values(DB.cuadros)[0].gruposCerrados === true, 'al terminar B se cierran y B queda colocado');
      H.fin();
    }, 80);
  } else {
    t(r1().every(m => !m.regA && !m.regB) || r1().filter(m => m.regA || m.regB).length === 0, 'mejor primero: nada se coloca hasta terminar todos');
    jugarGrupo('B');
    setTimeout(() => { t(Object.values(DB.cuadros)[0].gruposCerrados === true && r1().some(m => m.regA), 'al terminar todos se arma la llave'); H.fin(); }, 80);
  }
}, 80);
