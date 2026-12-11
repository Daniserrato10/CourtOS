// Genera pruebas/vista.html con el cuadro y un formulario de marcador abierto, para mirarlo en un navegador.
const fs = require('fs'), path = require('path');
const H = require('./ui.test.js'); const { w, DB, $, $$, click, set } = H;
click($('[data-co=crear]'));
click($('[data-co=reglas]')); set('#coEdGSets', '3'); click($('[data-co=reglas-ok]'));
for (let k = 0; k < 5; k++) {
  const b = $$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[0]; if (!b) break; click(b);
  if (k % 2) H.rellenar(2, 0, [[6, 3], [6, 4]]); else H.rellenar(2, 0);
  click($('[data-co=guardar]'));
}
click($$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[0]);
H.rellenar(2, 1, [[6, 3], [4, 6]]);
const css = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/<style>([\s\S]*?)<\/style>/)[1];
const extra = fs.readFileSync(path.join(__dirname, '..', 'competencia.css'), 'utf8');
fs.writeFileSync(path.join(__dirname, 'vista.html'), '<!doctype html><meta charset="utf-8"><style>' + css + extra + '</style><body><div style="max-width:1200px;margin:0 auto;padding:24px"><section class="view active" style="display:block">' + w.document.getElementById('coCuadros').outerHTML + '</section></div>');
process.exit(0);
