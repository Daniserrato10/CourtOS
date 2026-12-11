// Genera pruebas/vista_ranking.html: la pantalla "Mis torneos" de Court OS con Rankings y datos de ejemplo (sin iniciar sesión).
// Uso: node pruebas/vista_ranking.js  ->  abrir pruebas/vista_ranking.html en un servidor local.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let a = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
a = a.replace(/<script(?![^>]*data-keep)/g, '<script type="text/plain"');
const lista = fs.existsSync(path.join(root, 'ts-padel-tour-ranking.txt')) ? fs.readFileSync(path.join(root, 'ts-padel-tour-ranking.txt'), 'utf8') : 'Ana Gil; Tercera; 1200';
const css = '<style>body>*:not(#torneoScreen):not(#vr){display:none!important} #torneoScreen{display:flex!important;flex-direction:row!important;align-items:stretch} #torneoScreen,#torneoScreen *{animation:none!important}</style>';
const js = `<script data-keep>var module={exports:{}};</script><script data-keep src="fakefs.js"></script><script data-keep src="../ranking.js"></script><script data-keep>
(async function(){
  var F = module.exports.crear(), fire = F.firebase.firestore();
  var uid = 'u1', col = fire.collection('users').doc(uid).collection('rankings');
  var reglas = { campeon:1000, finalista:750, semifinal:500, cuartos:250, octavos:150, rrGana:100, rrNo:50, ascensoPct:35, clasifican:12, descarte:0 };
  var cats = ['Séptima','Sexta','Quinta','Cuarta','Tercera','Femenino D','Femenino C','Femenino B'];
  var r1 = await col.add({ nombre:'TS Padel Tour', organizacion:'TS Padel Tour', temporada:'2026', reglas:reglas, categorias:cats, creado:2 });
  await col.add({ nombre:'Liga Floridablanca', organizacion:'Club Los Pinos', temporada:'2026', reglas:reglas, categorias:['Cuarta','Quinta'], creado:1 });
  var txt = ${JSON.stringify(lista)};
  var norm = function(s){return s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/ /g,'_');};
  for (var l of txt.split('\\n')) { var p = l.split(';').map(function(x){return x.trim();}); if (p.length<3) continue; await r1.collection('jugadores').doc(norm(p[0])+'~'+norm(p[1])).set({ key:norm(p[0]), nombre:p[0], categoria:p[1], base:+p[2] }); }
  await r1.collection('paradas').doc('p1').set({ nombre:'Parada 1 · 4 Palas', fecha:'2026-04-21', resultados:new Array(119).fill({key:'x',categoria:'Sexta',puntos:0}) });
  await r1.collection('paradas').doc('p2').set({ nombre:'Parada 2 · Smash Club', fecha:'2026-05-21', resultados:new Array(166).fill({key:'x',categoria:'Sexta',puntos:0}) });
  await r1.collection('ascensos').doc('a1').set({ key:'vanessa_sanabria', nombre:'Vanessa Sanabria', de:'Femenino C', a:'Femenino B', fecha:'2026-11-24', pct:35, antes:1750, despues:613 });
  await r1.collection('ascensos').doc('a2').set({ key:'diego_balcarcel', nombre:'Diego Balcarcel', de:'Cuarta', a:'Tercera', fecha:'2026-11-08', pct:35, antes:2050, despues:718 });
  CourtRanking.conectar({ db:fire, esc:function(s){return String(s);}, confirmar:function(o,cb){cb();} });
  document.getElementById('torneoMain').classList.add('rk-on'); document.getElementById('btnRankings').classList.add('on');
  var q = new URLSearchParams(location.search); CourtRanking.abrir(uid);
  setTimeout(async function(){
    if (q.get('r')) { var b = document.querySelector('[data-rk=abrir][data-id="'+r1.id+'"]'); if (b) b.click(); }
    setTimeout(function(){ var t = q.get('tab'); if (t) { var x = document.querySelector('[data-rk=tab][data-t='+t+']'); if (x) x.click(); } if (q.get('cat')) { var c = [].slice.call(document.querySelectorAll('[data-rk=cat]')).filter(function(e){return e.dataset.c===q.get('cat');})[0]; if (c) c.click(); } }, 300);
  }, 300);
})();
</script>`;
a = a.replace(/<body[^>]*>/, m => m + css).replace('</body>', js + '</body>');
fs.writeFileSync(path.join(__dirname, 'vista_ranking.html'), a);
// vista del menú lateral dentro de un torneo
let b = fs.readFileSync(path.join(root, 'admin.html'), 'utf8').replace(/<script(?![^>]*data-keep)/g, '<script type="text/plain"');
const css2 = '<style>body>*:not(#appShell){display:none!important} #appShell{display:block!important} #appShell *{animation:none!important} .view[data-view=programacion]{display:block!important}</style><script data-keep>document.addEventListener("DOMContentLoaded",function(){var d=document.getElementById("viabWrap");if(d&&location.search.indexOf("open")>0)d.open=true;var n=document.querySelector(".navitem[data-view=programacion]");if(n)n.classList.add("active");document.getElementById("brandName").textContent="Santander Open 2026";});</script>';
b = b.replace(/<body[^>]*>/, m => m + css2);
fs.writeFileSync(path.join(__dirname, 'vista_app.html'), b);
console.log('ok');
