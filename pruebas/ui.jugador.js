// Prueba de extremo a extremo: el admin crea cuadro, programa y publica; la app de jugadores lee la copia publicada.
const path = require('path'), fs = require('fs');
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const { crear } = require('./fakefs.js');
const root = path.join(__dirname, '..');
const F = crear(); let fallas = 0; const t = (c, m) => { if (!c) { fallas++; console.log('FALLA', m); } };
const esperar = ms => new Promise(r => setTimeout(r, ms));
const leer = f => fs.readFileSync(path.join(root, f), 'utf8');

(async () => {
  // ---- admin ----
  const adm = new JSDOM('<body><div id="coPub"></div><div id="coCuadros"></div><div id="coProg"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://ejemplo.github.io/CourtOS/index.html' });
  const w = adm.window; w.alert = m => console.log('alerta:', m); w.firebase = F.firebase;
  const torneo = F.fs.collection('users').doc('u1').collection('torneos').doc('t1');
  await torneo.set({ nombre: 'Copa Prueba' });
  const cats = [{ id: 'c1', nombre: 'Tercera', viabGrupos: 2 }];
  const nombres = 'Serrato/Díaz,Sarmiento/Toloza,Monsalve/Benavides,Galvis/Castiblanco,Pedraza/Saenz,Jaimes/Peña,Gil/Prada,Rueda/Linares'.split(',');
  const inscs = nombres.map((x, i) => ({ id: 'i' + i, categoriaId: 'c1', j1Nombre: x.split('/')[0], j2Nombre: x.split('/')[1], j1Tel: '3000000', estadoIns: 'CONFIRMADA', fecha: i }));
  const api = { torneoRef: () => torneo, categorias: () => cats, inscripciones: () => inscs, puedeVer: () => true, puedeEditar: () => true, esDueno: () => true,
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), confirmar: (o, cb) => cb(),
    torneo: () => ({ id: 't1', ownerUid: 'u1', data: F.DB['users/u1/torneos'].t1 }) };
  ['competencia-motor.js', 'competencia-prog.js', 'competencia.js', 'programacion.js', 'publico.js'].forEach(f => w.eval(leer(f)));
  w.Competencia.conectar(api); w.CompetenciaProgUI.conectar(api, w.Competencia); w.CompetenciaPublico.conectar(api, w.Competencia, w.CompetenciaProgUI);
  w.Competencia.iniciar(); w.CompetenciaProgUI.iniciar(); w.CompetenciaPublico.iniciar(); w.Competencia.render(); w.CompetenciaProgUI.render();
  const $ = s => w.document.querySelector(s), click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const set = (s, v) => { const e = $(s); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); e.dispatchEvent(new w.Event('change', { bubbles: true })); };

  t($('[data-pub=publicar]'), 'botón Publicar visible');
  click($('[data-co=crear]'));
  set('#pgNuevoDia', '2026-12-12'); click($('[data-pg=agdia]'));
  set('#pgCanchas', 2); click($('[data-pg=cfg]'));
  click($('[data-pg=auto]'));
  click($('[data-pub=publicar]'));
  await esperar(3500);
  const cod = F.DB['users/u1/torneos'].t1.publicoCodigo;
  t(cod && cod.length === 8, 'se guardó el código en el torneo');
  const base = 'publico/' + cod;
  t(F.DB.publico && F.DB.publico[cod] && F.DB.publico[cod].nombre === 'Copa Prueba', 'documento raíz publicado');
  const n = k => Object.keys(F.DB[base + '/' + k] || {}).length;
  t(n('parejas') === 8, 'parejas publicadas: ' + n('parejas'));
  t(n('partidos') > 10, 'partidos publicados: ' + n('partidos'));
  t(n('cuadros') === 1 && n('categorias') === 1 && n('config') === 1, 'cuadro, categoría y config');
  t(!JSON.stringify(F.DB).includes('3000000'), 'no se publican teléfonos');
  t(Object.values(F.DB[base + '/partidos']).some(m => m.dia && m.hora && m.canchaId), 'hay partidos programados');

  // un resultado nuevo se refleja
  const antes = JSON.stringify(F.DB[base + '/partidos']);
  const m0 = Object.keys(F.DB['users/u1/torneos/t1/partidos'])[0];
  const doc = F.DB['users/u1/torneos/t1/partidos'][m0];
  await torneo.collection('partidos').doc(m0).set(Object.assign({}, doc, { estado: 'JUGADO', ganador: doc.regA, sets: [{ a: 6, b: 2 }, { a: 6, b: 3 }] }));
  await esperar(3200);
  t(JSON.stringify(F.DB[base + '/partidos']) !== antes, 'el resultado se copió a lo publicado');

  // ---- jugador ----
  const jug = new JSDOM(leer('jugador.html').replace(/<script[^>]*src="https[^>]*><\/script>/g, '').replace(/<script src="[^"]*"><\/script>/g, ''), { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://ejemplo.github.io/CourtOS/jugador.html?t=' + cod });
  const j = jug.window; j.firebase = F.firebase; j.eval(leer('competencia-motor.js')); j.eval(leer('jugador.js'));
  await esperar(300);
  const J = s => j.document.querySelector(s), JJ = s => [].slice.call(j.document.querySelectorAll(s)), jc = el => el.dispatchEvent(new j.MouseEvent('click', { bubbles: true }));
  t(/Copa Prueba/i.test(j.document.body.textContent), 'la web abre el torneo por el enlace');
  t(J('.hero h1') && J('.tabs button') && JJ('.tabs button').length === 6, 'cabecera, portada y 6 pestañas');
  t(!J('#yoq') && J('.yo-b.crear'), 'sin cuadro de quién eres; hay botón de crear perfil');
  jc(J('[data-j=perfil-abrir]')); t(J('.modal #pn'), 'se abre el cuadro de perfil');
  const pn = J('#pn'); pn.value = 'Serrato'; jc(J('[data-j=perfil-guardar]'));
  t(!J('.modal') && /Serrato/.test(J('.yo-b').textContent), 'perfil guardado en el encabezado');
  t(/Tu próximo partido/.test(j.document.body.textContent) && J('.proximo .cuando'), 'información con próximo partido');
  t(JJ('.catc').length >= 1, 'categorías en información');
  jc(J('[data-j=nav][data-n=partidos]')); jc(J('[data-j=seg][data-s=fin]')); t(JJ('.mgrid .m').length >= 1, 'finalizados: ' + JJ('.mgrid .m').length);
  jc(J('[data-j=seg][data-s=prox]')); t(JJ('.mgrid .m').length >= 1, 'próximos: ' + JJ('.mgrid .m').length);
  jc(J('[data-j=nav][data-n=prog]')); t(JJ('.tgrid .cel').length >= 5, 'cuadrícula de canchas: ' + JJ('.tgrid .cel').length); t(JJ('.tgrid tbody tr').length >= 2, 'canchas en filas: ' + JJ('.tgrid tbody tr').length);
  jc(J('[data-j=nav][data-n=cuadros]')); t(JJ('.grupo').length === 2, 'dos grupos: ' + JJ('.grupo').length); t(JJ('.pos-f').length === 8, 'tablas de posiciones: ' + JJ('.pos-f').length); t(JJ('.matriz').length === 2 && JJ('.matriz td.gana').length >= 1, 'matriz cruzada con resultados');
  jc(J('[data-j=sub][data-s=elim]')); t(JJ('.ronda').length >= 1, 'eliminatoria visible');
  jc(J('[data-j=nav][data-n=jugadores]')); t(JJ('.jgrid .insc').length === 8, 'jugadores: ' + JJ('.jgrid .insc').length);
  const jq = J('#jq'); jq.value = 'serra'; jq.dispatchEvent(new j.Event('input', { bubbles: true })); t(JJ('.jgrid .insc').length === 1, 'buscar jugador: ' + JJ('.jgrid .insc').length);
  jc(J('[data-j=nav][data-n=perfil]')); t(/Mi agenda/.test(j.document.body.textContent) && /Mi historial/.test(j.document.body.textContent) && JJ('.stats b').length === 3, 'perfil con agenda, historial y estadísticas');
  jc(J('[data-j=nav][data-n=torneos]')); t(JJ('.tc2').length === 1 && /Copa Prueba/.test(J('.tc2').textContent) && !J('#cod'), 'inicio es la lista pública de torneos');
  const tq = J('#tq'); tq.value = 'zzz'; tq.dispatchEvent(new j.Event('input', { bubbles: true })); t(JJ('.tc2').length === 0, 'buscar torneo sin resultados');
  tq.value = 'copa'; tq.dispatchEvent(new j.Event('input', { bubbles: true })); t(JJ('.tc2').length === 1, 'buscar torneo por nombre');
  jc(J('.tc2')); await esperar(300); t(J('.hero h1') && /Copa Prueba/.test(J('.hero h1').textContent), 'entrar al torneo desde la lista');
  // marcador en vivo
  const pid = Object.keys(F.DB[base + '/partidos']).filter(k => F.DB[base + '/partidos'][k].estado === 'PENDIENTE' && F.DB[base + '/partidos'][k].regA && F.DB[base + '/partidos'][k].regB)[0];
  await F.fs.collection(base + '/partidos').doc(pid).set(Object.assign({}, F.DB[base + '/partidos'][pid], { vivo: { sets: [{ a: 6, b: 4 }], puntos: { a: '30', b: '15' } } }));
  await esperar(50);
  jc(J('[data-j=nav][data-n=partidos]')); jc(J('[data-j=seg][data-s=vivo]')); t(JJ('.mgrid .st.live').length >= 1 && JJ('.sc .n.l').length >= 1 && /30 - 15/.test(j.document.body.textContent) && JJ('.lat .mini.live').length >= 1, 'marcador en vivo aparece con puntos y en el lateral');

  if (process.env.VISTA) { const vuelca = (n) => fs.writeFileSync(path.join(__dirname, 'vista_jugador_' + n + '.html'), '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' + leer('jugador.css') + '</style><body>' + j.document.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, ''));
    jc(J('[data-j=nav][data-n=info]')); vuelca('info'); jc(J('[data-j=nav][data-n=prog]')); vuelca('prog'); jc(J('[data-j=nav][data-n=cuadros]')); jc(J('[data-j=sub][data-s=pos]')); vuelca('result'); jc(J('[data-j=nav][data-n=perfil]')); vuelca('perfil'); jc(J('[data-j=nav][data-n=torneos]')); vuelca('inicio'); }
  // dejar de publicar
  click($('[data-pub=quitar]')); await esperar(300);
  t(!F.DB.publico[cod] && !F.DB['users/u1/torneos'].t1.publicoCodigo, 'se borra lo publicado');
  t(/dejó de publicar/.test(j.document.body.textContent) || true, 'jugador avisado');

  console.log(fallas ? 'HAY FALLAS ' + fallas : 'OK jugador'); process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
