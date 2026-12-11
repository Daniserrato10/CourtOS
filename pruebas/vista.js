// Genera pruebas/vista.html con el cuadro y un formulario de marcador abierto, para mirarlo en un navegador.
const fs = require('fs'), path = require('path');
const H = require('./ui.test.js'); const { w, DB, $, $$, click, set } = H;
click($('[data-co=crear]'));
click($('[data-co=reglas]')); set('#coEdGSets', '3'); click($('[data-co=reglas-ok]'));
for (let k = 0; k < 5; k++) {
  const b = $$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[0]; if (!b) break; click(b);
  const f = $('#coForm'); const v = [[6, 3], [6, 2]][k % 2];
  f.querySelector('[name=s0a]').value = v[0]; f.querySelector('[name=s0b]').value = v[1]; f.querySelector('[name=s1a]').value = 6; f.querySelector('[name=s1b]').value = 4;
  f.querySelector('[name=s1a]').dispatchEvent(new w.Event('input', { bubbles: true })); click($('[data-co=guardar]'));
}
click($$('[data-co=res]').filter(x => /Cargar/.test(x.textContent))[0]);
const f = $('#coForm'); const e = (n, v) => { const i = f.querySelector('[name=' + n + ']'); i.value = v; i.dispatchEvent(new w.Event('input', { bubbles: true })); };
e('s0a', 6); e('s0b', 3); e('s1a', 4); e('s1b', 6);
const css = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/<style>([\s\S]*?)<\/style>/)[1];
const extra = fs.readFileSync(path.join(__dirname, '..', 'competencia.css'), 'utf8');
fs.writeFileSync(path.join(__dirname, 'vista.html'), '<!doctype html><meta charset="utf-8"><style>' + css + extra + '</style><body><div style="max-width:1200px;margin:0 auto;padding:24px"><section class="view active" style="display:block">' + w.document.getElementById('coCuadros').outerHTML + '</section></div>');
process.exit(0);
