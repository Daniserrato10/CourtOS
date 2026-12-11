// Genera pruebas/vista_grilla.html: la grilla de programación con partidos colocados, para mirarla en un navegador.
const fs = require('fs'), path = require('path');
const H = require('./ui.test.js'); const { w, $, $$, click, set } = H;
click($('[data-co=crear]'));
set('#pgNuevoDia', '2026-12-12'); click($('[data-pg=agdia]'));
set('#pgCanchas', 3); click($('[data-pg=cfg]'));
click($('[data-pg=auto]'));
const css = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8').match(/<style>([\s\S]*?)<\/style>/)[1];
const extra = fs.readFileSync(path.join(__dirname, '..', 'competencia.css'), 'utf8');
fs.writeFileSync(path.join(__dirname, 'vista_grilla.html'), '<!doctype html><meta charset="utf-8"><style>' + css + extra + '</style><body><div style="max-width:1200px;margin:0 auto;padding:24px"><section class="view active" style="display:block">' + w.document.getElementById('coProg').outerHTML + '</section></div>');
process.exit(0);
