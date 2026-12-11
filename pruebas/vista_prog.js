// Genera pruebas/vista_prog.html: la pantalla Programación de Court OS con cuadros de ejemplo (sin iniciar sesión).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let a = fs.readFileSync(path.join(root, 'admin.html'), 'utf8').replace(/<script(?![^>]*data-keep)/g, '<script type="text/plain"');
const css = '<link rel="stylesheet" href="../competencia.css"><style>body>*:not(#appShell){display:none!important} #appShell{display:flex!important} #appShell *{animation:none!important} #sidebar{position:sticky!important;top:0;height:100vh} .view[data-view=programacion]{display:block!important} #content{flex:1;min-width:0;padding:28px 36px}</style>';
const js = `<script data-keep>var module={exports:{}};</script><script data-keep src="fakefs.js"></script><script data-keep>var crearFs=module.exports.crear; module=undefined;</script>
<script data-keep src="../competencia-motor.js"></script><script data-keep src="../competencia-prog.js"></script><script data-keep src="../competencia.js"></script><script data-keep src="../programacion.js"></script>
<script data-keep>
(async function(){
  var F = crearFs(); window.firebase = F.firebase; var fire = F.firebase.firestore();
  var torneo = fire.collection('users').doc('u1').collection('torneos').doc('t1'); await torneo.set({ nombre: 'TS Finals' });
  var cats = [{ id:'c1', nombre:'Tercera', viabGrupos:3 }, { id:'c2', nombre:'Cuarta', viabGrupos:4 }, { id:'c3', nombre:'Quinta', viabGrupos:4 }];
  var N = { c1: 12, c2: 16, c3: 16 }, apellidos = 'Serrato Díaz Sarmiento Toloza Monsalve Benavides Galvis Castiblanco Pedraza Saenz Jaimes Peña Gil Prada Rueda Linares Mora Vega Ruiz Tapia Pinto Zen Luz Rey'.split(' ');
  var inscs = [], k = 0; cats.forEach(function(c){ for (var i = 0; i < N[c.id]; i++, k++) inscs.push({ id: 'i' + k, categoriaId: c.id, j1Nombre: 'Jugador ' + apellidos[k % 24], j2Nombre: 'Socio ' + apellidos[(k * 7 + 3) % 24], estadoIns: 'CONFIRMADA', fecha: k }); });
  var api = { torneoRef: function(){ return torneo; }, categorias: function(){ return cats; }, inscripciones: function(){ return inscs; }, puedeVer: function(){ return true; }, puedeEditar: function(){ return true; }, esDueno: function(){ return true; },
    esc: function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]; }); }, confirmar: function(o, cb){ cb(); },
    torneo: function(){ return { id:'t1', ownerUid:'u1', data:{ nombre:'TS Finals' } }; } };
  // cuadros de ejemplo: grupos de 4 todos contra todos
  var pos = 0, P0 = [];
  for (var c of cats) {
    var mine = inscs.filter(function(i){ return i.categoriaId === c.id; }), G = Math.ceil(mine.length / 4);
    await torneo.collection('cuadros').doc(c.id).set({ categoriaId: c.id, formato: 'GRUPOS', avanzan: 2, grupos: [] });
    for (var g = 0; g < G; g++) {
      var ids = mine.filter(function(x, i){ return i % G === g; }).map(function(x){ return x.id; });
      for (var i = 0; i < ids.length; i++) for (var j = i + 1; j < ids.length; j++) { pos++; await torneo.collection('partidos').doc('m' + pos).set({ categoriaId: c.id, fase: 'grupo', grupo: String.fromCharCode(65 + g), ronda: 1, pos: pos, regA: ids[i], regB: ids[j], estado: 'PENDIENTE', sets: [], ganador: null }); }
    }
  }
  Competencia.conectar(api); CompetenciaProgUI.conectar(api, Competencia); Competencia.iniciar(); CompetenciaProgUI.iniciar();
  await new Promise(function(r){ setTimeout(r, 200); });
  var hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }), man = new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  await torneo.collection('programacion').doc('config').set({ canchas: [1,2,3,4,5].map(function(i){ return { id:'k'+i, nombre:'Cancha '+i }; }), dias: [hoy, man], duracion: 60, intervalo: 60, descanso: 0, inicio: '08:00', fin: '21:00' });
  CompetenciaProgUI.render();
  document.getElementById('content').style.display = 'block';
})();
</script>`;
a = a.replace(/<body[^>]*>/, m => m + css).replace('</body>', js + '</body>');
fs.writeFileSync(path.join(__dirname, 'vista_prog.html'), a);
console.log('ok');
