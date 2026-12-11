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

// Reemplazar una pareja por otra: conserva horario y cancha, cambia solo la pareja
{
  const viejo = cu.grupos[0].regs[0];
  const [idm, mm] = Object.entries(DB.partidos).find(([, m]) => m.fase === 'grupo' && (m.regA === viejo || m.regB === viejo));
  { const bt = w.firebase.firestore().batch(); bt.update({ _c: 'partidos', id: idm }, { canchaId: 'k1', dia: '2026-12-12', hora: '10:00' }); bt.commit(); }
  click($(`[data-co=reemp][data-reg="${viejo}"]`)); t($$('[data-co=reemp-modo]').length === 4, 'ofrece pareja, jugador, bye y pendiente');
  click($('[data-co=reemp-modo][data-m=pareja]')); t($('#coRq'), 'abre el reemplazo');
  const cands = $$('[data-co=reemp-nuevo]'); t(cands.length === 1 && cands[0].dataset.reg === 'i9', 'solo ofrece la pareja que no está en el cuadro');
  click(cands[0]);
  const m2 = DB.partidos[idm];
  t(m2.regA !== viejo && m2.regB !== viejo && (m2.regA === 'i9' || m2.regB === 'i9'), 'la pareja nueva ocupa el lugar');
  t(m2.canchaId === 'k1' && m2.dia === '2026-12-12' && m2.hora === '10:00', 'el horario se conserva');
  t(!JSON.stringify(Object.values(DB.partidos)).includes('"' + viejo + '"'), 'la pareja vieja ya no aparece en ningún partido');
  t(Object.values(DB.cuadros)[0].grupos.every(g => !g.regs.includes(viejo)), 'tabla del grupo actualizada');
  { const bt = w.firebase.firestore().batch(); bt.update({ _c: 'partidos', id: idm }, { canchaId: null, dia: null, hora: null }); bt.commit(); }
}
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
