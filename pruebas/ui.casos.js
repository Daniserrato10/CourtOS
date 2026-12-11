// Casos de pantalla: se ejecutan sobre el arnés de ui.test.js
const H = require('./ui.test.js');
const { w, DB, alertas, t, $, $$, click, set } = H;
const grupos = () => $$('.cq-grupo h3').map(h => h.textContent);

t($('#coGrupos') && $('#coPP') && $('#coAvanzan'), 'campos grupos / por grupo / avanzan');
t(grupos().length === 2 && /5 parejas/.test(grupos()[0]), 'vista previa 2 grupos de 5: ' + grupos());
set('#coPP', 3); t($('#coGrupos').value === '4', 'por grupo 3 => 4 grupos, fue ' + $('#coGrupos').value);
t(/Avanzan demasiadas/.test(w.document.body.textContent), '4 grupos de 10 parejas con 2 avanzan es inválido');
set('#coAvanzan', 1); t(grupos().length === 4, 'preview 4 grupos: ' + grupos()); set('#coAvanzan', 2);
set('#coGrupos', 3); t($('#coPP').value === '4', 'grupos 3 => 4 por grupo');
set('#coAvanzan', 4); t(/Avanzan demasiadas/.test(w.document.body.textContent), 'avisa demasiados avanzan');
click($('[data-co=crear]')); t(alertas.length === 1 && !DB.cuadros, 'no crea si hay error');
alertas.length = 0; set('#coAvanzan', 2);

const cb = $('[data-co-ins=i9]'); cb.checked = false; cb.dispatchEvent(new w.Event('change', { bubbles: true }));
click($('[data-co=bajar][data-id=i0]')); t($$('[data-co-ins]')[1].dataset.coIns === 'i0', 'bajar mueve la pareja');
click($('[data-co=sorteo]')); t($$('[data-co-ins]').length === 10, 'sorteo conserva las parejas');
click($('[data-co=porfecha]'));
set('#coGrupos', 2); set('#coModo', 'cross');
click($('[data-co=crear]'));
t(alertas.length === 0, 'sin alertas al crear: ' + alertas.join('|'));
const cu = Object.values(DB.cuadros || {})[0];
t(cu && cu.grupos.length === 2 && cu.grupos[0].regs.length + cu.grupos[1].regs.length === 9, 'cuadro con 9 parejas');
const ps = Object.values(DB.partidos || {});
t(ps.filter(m => m.fase === 'grupo').length === 10 + 6, 'partidos de grupo 10+6: ' + ps.filter(m => m.fase === 'grupo').length);
t($$('.cq-gv').length === 2 && $$('.cq-fases .tab-btn').length === 2, 'se ven los grupos y las dos fases');
click($$('[data-co=fase]')[1]); t($$('.cq-ronda').length >= 2 && $$('.cq-gv').length === 0, 'pestaña eliminatoria');
click($$('[data-co=fase]')[0]); t($$('.cq-gv').length === 2, 'vuelve a grupos');

let guardados = 0;
for (let k = 0; k < 16; k++) {
  const b = $$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[0]; if (!b) break; click(b); const f = $('#coForm');
  f.querySelector('[name=s1a]').value = 6; f.querySelector('[name=s1b]').value = 3; f.querySelector('[name=s2a]').value = 6; f.querySelector('[name=s2b]').value = 4;
  click($('[data-co=guardar]')); guardados++; if (alertas.length) break;
}
t(guardados === 16, 'resultados cargados ' + guardados + ' alertas ' + alertas.join('|'));
setTimeout(() => { console.log('avisos tras grupos:', alertas);
t(Object.values(DB.cuadros)[0].gruposCerrados === true, 'grupos cerrados solos');
t($$('.cq-ronda').length >= 2, 'al cerrar grupos pasa a la eliminatoria');

alertas.length = 0;
set('#pgNuevoDia', '2026-12-12'); click($('[data-pg=agdia]')); set('#pgNuevoDia', '2026-12-13'); click($('[data-pg=agdia]'));
set('#pgCanchas', 2); click($('[data-pg=cfg]'));
const conf = DB.programacion && DB.programacion.config;
t(conf && conf.dias.length === 2 && conf.canchas.length === 2, 'config guardada ' + JSON.stringify(DB.programacion));
click($('[data-pg=auto]'));
const prog = Object.values(DB.partidos).filter(m => m.canchaId);
t(prog.length > 0, 'auto-programó ' + prog.length + ' alertas ' + alertas.join('|'));
t($$('.pg-card').length === prog.length, 'tarjetas en el tablero ' + $$('.pg-card').length);
click($('[data-pg=deshacer]')); t(Object.values(DB.partidos).every(m => !m.canchaId), 'deshacer auto');
console.log('alertas:', alertas);
H.fin(); }, 120);
