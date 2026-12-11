// Programación: al colocar un partido en la grilla, el tablero debe actualizarse solo (sin depender de otros cambios).
const H = require('./ui.test.js');
const { w, DB, alertas, t, $, $$, click, set } = H;
click($('[data-co=crear]'));
set('#pgNuevoDia', '2026-12-12'); click($('[data-pg=agdia]'));
set('#pgCanchas', 2); click($('[data-pg=cfg]'));
t($$('[data-pg=item]').length > 0, 'hay partidos por programar');
const antes = $$('[data-pg=item]').length;
// Tocar un partido y luego una celda libre
click($$('[data-pg=item]')[0]); t($('.pg-item.sel'), 'el partido queda seleccionado');
const celda = $$('td.libre')[3]; click(celda);
t(alertas.length === 0, 'sin alertas al colocar: ' + alertas.join('|'));
t($$('.pg-card').length === 1, 'la tarjeta aparece en la grilla al instante: ' + $$('.pg-card').length);
t($$('[data-pg=item]').length === antes - 1, 'sale de la lista de pendientes');
const c = $('.pg-card'); t(c.closest('td').dataset.hora === celda.dataset.hora && c.closest('td').dataset.cancha === celda.dataset.cancha, 'queda en la celda elegida');
// Quitarlo
click($('[data-pg=quitar]')); t($$('.pg-card').length === 0 && $$('[data-pg=item]').length === antes, 'al quitarlo vuelve a pendientes y la grilla se actualiza');
// Arrastrar y soltar
const it = $$('[data-pg=item]')[1], destino = $$('td.libre')[5];
const dt = { _d: {}, setData(k, v) { this._d[k] = v; }, getData(k) { return this._d[k]; }, setDragImage() {}, effectAllowed: '' };
const ev = (el, tipo) => { const e = new w.Event(tipo, { bubbles: true, cancelable: true }); e.dataTransfer = dt; el.dispatchEvent(e); };
ev(it, 'dragstart'); ev(destino, 'dragover'); ev(destino, 'drop');
t($$('.pg-card').length === 1, 'arrastrar y soltar coloca la tarjeta: ' + $$('.pg-card').length);
t(alertas.length === 0, 'sin alertas al arrastrar: ' + alertas.join('|'));
H.fin();
