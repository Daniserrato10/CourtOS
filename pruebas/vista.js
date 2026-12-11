// Genera pruebas/vista.html con el cuadro de grupos ya creado y algunos resultados, para mirarlo en un navegador.
const fs = require('fs'), path = require('path');
const H = require('./ui.test.js'); const { w, DB, $, $$, click } = H;
click($('[data-co=crear]'));
for (let k = 0; k < 7; k++) {
  const b = $$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[k % 2 ? 0 : 1] || $$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[0];
  if (!b) break; click(b); const f = $('#coForm');
  const v = [[6, 3, 6, 4], [3, 6, 6, 7], [7, 5, 6, 0]][k % 3];
  f.querySelector('[name=s1a]').value = v[0]; f.querySelector('[name=s1b]').value = v[1]; f.querySelector('[name=s2a]').value = v[2]; f.querySelector('[name=s2b]').value = v[3];
  click($('[data-co=guardar]'));
}
const css = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/<style>([\s\S]*?)<\/style>/)[1];
const extra = fs.readFileSync(path.join(__dirname, '..', 'competencia.css'), 'utf8');
fs.writeFileSync(path.join(__dirname, 'vista.html'), '<!doctype html><meta charset="utf-8"><style>' + css + extra + '</style><body><div style="max-width:1200px;margin:0 auto;padding:24px"><section class="view active" style="display:block">' + w.document.getElementById('coCuadros').outerHTML + '</section></div>');
process.exit(0);
