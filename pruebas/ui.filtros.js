// Filtros compactos de Inscripciones y Movimientos.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const h = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const trozo = (a, b) => h.slice(h.indexOf(a), h.indexOf(b, h.indexOf(a)));
const vista = v => trozo('<section class="view" data-view="' + v + '">', '</section>') + '</section>';
const w = new JSDOM(vista('inscripciones') + vista('financiero'), { runScripts: 'outside-only' }).window, d = w.document;
w.eval(`var byId = i => document.getElementById(i), esc = String, insFilter = 'PENDIENTE', finFilter = 'TODOS', insCatFilter = 'c', insTarFilter = '',
  categoriaById = () => ({ nombre: 'Cuarta' }), renderInscripciones = () => insChips(false), renderFinanciero = () => finChips();
  document.querySelectorAll('.tabs .tab-btn').forEach(b => b.addEventListener('click', () => { if (b.closest('#finTabs')) { finFilter = b.dataset.filter; finChips(); } else { insFilter = b.dataset.filter; insChips(false); } }));
  byId('finCuenta').innerHTML = '<option value="">Todas</option><option value="n">Nequi</option>';` +
  trozo('  // Filtros compactos:', "  byId('insFiltroCat').addEventListener('change',") + 'insChips(false); finChips();');
const $ = s => d.querySelector(s), chips = p => [...d.querySelectorAll('#' + p + 'Chips button')].map(b => b.textContent);
assert.deepEqual(chips('ins'), ['Sin pagar ✕', 'Cuarta ✕']); assert.equal($('#insFiltrosN').textContent, '2');
$('#btnInsFiltros').click(); assert.equal($('#insFiltros').hidden, false); d.body.click(); assert.equal($('#insFiltros').hidden, true, 'clic fuera cierra');
$('#insChips button').click(); $('#insChips button').click(); assert.deepEqual(chips('ins'), []); assert.equal($('#insFiltrosN').style.display, 'none');
$('#btnFinFiltros').click(); $('#finTabs [data-filter=GASTO]').click(); $('#finCuenta').value = 'n'; w.eval('finChips()');
assert.deepEqual(chips('fin'), ['Gastos ✕', 'Nequi ✕']); assert.equal($('#finFiltros').hidden, false);
$('#finChips [data-quitar=cuenta]').click(); $('#finChips button').click(); assert.deepEqual(chips('fin'), []);
console.log('OK filtros');
