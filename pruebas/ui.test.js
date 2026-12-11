// Prueba de pantalla con jsdom y un Firestore falso que, como el real, rechaza listas dentro de listas y valores undefined.
const path = require('path'), fs = require('fs');
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const root = path.join(__dirname, '..');
const dom = new JSDOM('<body><div id="coCuadros"></div><div id="coProg"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window; let fallas = 0; const t = (c, m) => { if (!c) { fallas++; console.log('FALLA', m); } };
const alertas = []; w.alert = m => alertas.push(m);
const DB = {}, ESC = {}; let seq = 0;
function revisar(v, p) { if (v === undefined) throw new Error('undefined en ' + p); if (Array.isArray(v)) v.forEach(x => { if (Array.isArray(x)) throw new Error('lista anidada en ' + p); revisar(x, p); }); else if (v && typeof v === 'object') Object.keys(v).forEach(k => revisar(v[k], p + '.' + k)); }
const snap = n => ({ docs: Object.keys(DB[n] || {}).map(id => ({ id, data: () => JSON.parse(JSON.stringify(DB[n][id])) })) });
// Como el Firestore real: solo avisa a quien escucha la colección que cambió.
const avisar = (cols) => Object.keys(ESC).filter(n => !cols || cols.indexOf(n) >= 0).forEach(n => ESC[n].forEach(cb => cb(snap(n))));
const colec = n => ({ doc: id => { const r = { id: id || 'd' + (++seq), _c: n }; r.set = d => { revisar(d, n); (DB[n] = DB[n] || {})[r.id] = JSON.parse(JSON.stringify(d)); avisar([n]); return Promise.resolve(); }; r.update = d => { revisar(d, n); Object.assign(DB[n][r.id], d); avisar([n]); return Promise.resolve(); }; r.delete = () => { delete DB[n][r.id]; avisar([n]); return Promise.resolve(); }; return r; }, onSnapshot: cb => { (ESC[n] = ESC[n] || []).push(cb); cb(snap(n)); return () => {}; } });
w.firebase = { firestore: () => ({ batch: () => { const ops = [], tocadas = []; const marca = r => { if (tocadas.indexOf(r._c) < 0) tocadas.push(r._c); }; return {
  set: (r, d) => { marca(r); revisar(d, r._c); ops.push(() => { (DB[r._c] = DB[r._c] || {})[r.id] = JSON.parse(JSON.stringify(d)); }); },
  update: (r, d) => { marca(r); revisar(d, r._c); ops.push(() => Object.assign(DB[r._c][r.id], d)); },
  delete: r => marca(r) || ops.push(() => { delete DB[r._c][r.id]; }),
  commit: () => { ops.forEach(o => o()); avisar(tocadas); return Promise.resolve(); } }; } }) };
const cats = [{ id: 'c1', nombre: 'Tercera', viabGrupos: 2 }];
const nombres = 'Serrato/Díaz,Sarmiento/Toloza,Monsalve/Benavides,Galvis/Castiblanco,Pedraza/Saenz,Jaimes/Peña,Gil/Prada,Rueda/Linares,Molina/Ruidiaz,Herazo/Torres'.split(',');
const inscs = nombres.map((x, i) => ({ id: 'i' + i, categoriaId: 'c1', j1Nombre: x.split('/')[0], j2Nombre: x.split('/')[1], estadoIns: 'CONFIRMADA', fecha: i }));
const api = { torneoRef: () => ({ collection: colec }), categorias: () => cats, inscripciones: () => inscs, puedeVer: () => true, puedeEditar: () => true, esDueno: () => true, esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), confirmar: (o, fn) => fn() };
['competencia-motor.js', 'competencia-prog.js', 'competencia.js', 'programacion.js'].forEach(f => w.eval(fs.readFileSync(path.join(root, f), 'utf8')));
w.Competencia.conectar(api); w.CompetenciaProgUI.conectar(api, w.Competencia); w.Competencia.iniciar(); w.CompetenciaProgUI.iniciar(); w.Competencia.render(); w.CompetenciaProgUI.render();
const $ = s => w.document.querySelector(s), $$ = s => [].slice.call(w.document.querySelectorAll(s));
const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const set = (s, v) => { const e = $(s); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); e.dispatchEvent(new w.Event('change', { bubbles: true })); };
// Llena el formulario de resultado abierto: sets ganados y, si se dan, los games de cada set (puntuación detallada).
const rellenar = (a, b, juegos) => {
  const f = $('#coForm'), ev = (el, tipo) => el.dispatchEvent(new w.Event(tipo || 'input', { bubbles: true }));
  const sa = f.querySelector('[name=sa]'), sb = f.querySelector('[name=sb]'); sa.value = String(a); sb.value = String(b); ev(sa, 'change'); ev(sb, 'change');
  if (juegos) {
    const ck = f.querySelector('[name=detalle]'); ck.checked = true; ev(ck, 'change');
    juegos.forEach((j, i) => { const x = f.querySelector('[name=s' + i + 'a]'), y = f.querySelector('[name=s' + i + 'b]'); x.value = j[0]; y.value = j[1]; ev(x); ev(y); });
  }
};
module.exports = { rellenar, w, DB, alertas, t, $, $$, click, set, api, inscs, fin: () => { console.log(fallas ? 'HAY FALLAS ' + fallas : 'OK pantalla'); process.exit(fallas ? 1 : 0); } };
