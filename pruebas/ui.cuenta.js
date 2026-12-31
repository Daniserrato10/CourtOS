// Cuenta del jugador: registro con correo, perfil en la nube, vínculo con el torneo y estadísticas.
const path = require('path'), fs = require('fs');
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const { crear } = require('./fakefs.js');
const root = path.join(__dirname, '..');
const F = crear(); let fallas = 0; const t = (c, m) => { if (!c) { fallas++; console.log('FALLA', m); } };
const esperar = ms => new Promise(r => setTimeout(r, ms));
const leer = f => fs.readFileSync(path.join(root, f), 'utf8');

(async () => {
  const cod = 'ABCD2345';
  F.DB['publico'] = { [cod]: { nombre: 'Copa Cuenta', activo: true, ownerUid: 'x' } };
  F.DB['publico/' + cod + '/categorias'] = { c1: { nombre: 'Tercera', orden: 0 } };
  F.DB['publico/' + cod + '/parejas'] = { p1: { categoriaId: 'c1', nombres: ['Daniel Serrato', 'Ana Gil'] }, p2: { categoriaId: 'c1', nombres: ['Beto Ruiz', 'Cris Mar'] } };
  F.DB['publico/' + cod + '/partidos'] = { m1: { categoriaId: 'c1', fase: 'grupo', ronda: 1, pos: 1, regA: 'p1', regB: 'p2', estado: 'JUGADO', ganador: 'p1', sets: [[6, 3], [6, 4]] } };
  // autenticación simulada
  let user = null, oyentes = [];
  const emitir = () => oyentes.forEach(cb => cb(user));
  const auth = { onAuthStateChanged: cb => { oyentes.push(cb); cb(user); }, signOut: () => { user = null; emitir(); return Promise.resolve(); },
    createUserWithEmailAndPassword: (m, c) => c.length < 6 ? Promise.reject({ code: 'auth/weak-password' }) : (user = { uid: 'u9', email: m }, emitir(), Promise.resolve({ user })),
    signInWithEmailAndPassword: (m, c) => { if (c !== 'secreto1') return Promise.reject({ code: 'auth/invalid-credential' }); user = { uid: 'u9', email: m }; emitir(); return Promise.resolve({ user }); },
    sendPasswordResetEmail: () => Promise.resolve() };
  const fb = F.firebase; fb.auth = () => auth;
  const jug = new (require(process.env.JSDOM_PATH || 'jsdom').JSDOM)(leer('index.html').replace(/<script[^>]*src="https[^>]*><\/script>/g, '').replace(/<script src="[^"]*"><\/script>/g, ''), { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://ejemplo.github.io/CourtOS/?t=' + cod });
  const j = jug.window; j.firebase = fb; j.eval(leer('competencia-motor.js')); j.eval(leer('jugador.js')); await esperar(300);
  const J = s => j.document.querySelector(s), jc = el => el.dispatchEvent(new j.MouseEvent('click', { bubbles: true }));
  const escribe = (id, v) => { const e = J('#' + id); e.value = v; e.dispatchEvent(new j.Event('input', { bubbles: true })); };
  t(/Entrar/.test(J('.yo-b').textContent), 'sin sesión el botón dice Entrar');
  jc(J('[data-j=perfil-abrir]')); t(J('#au_nom') && J('#au_mail') && J('#au_pass'), 'se abre el registro con correo y clave');
  escribe('au_nom', 'Daniel Serrato'); escribe('au_mail', 'dan@ejemplo.com'); escribe('au_pass', '123'); jc(J('[data-j=au-ok]')); await esperar(50);
  t(/autorizar/.test(J('.au-e').textContent), 'sin autorizar los datos no se crea la cuenta');
  jc(J('#au_ok')); jc(J('[data-j=au-ok]')); await esperar(100);
  t(/mínimo 6/.test(J('.au-e').textContent), 'clave corta rechazada');
  escribe('au_pass', 'secreto1'); jc(J('[data-j=au-ok]')); await esperar(250);
  t(J('#wn') && J('#wn').value === 'Daniel Serrato', 'tras registrarse abre el asistente con el nombre');
  jc(J('[data-j=wz-sig]')); jc(J('[data-j=wz-sig]')); jc(J('[data-j=wz-set][data-k=nivel][data-v="2"]')); jc(J('[data-j=wz-sig]')); jc(J('[data-j=wz-fin]')); await esperar(300);
  const cu = F.DB['jugadores'] && F.DB['jugadores'].u9;
  t(cu && cu.email === 'dan@ejemplo.com' && cu.perfil && cu.perfil.nivel === 2, 'perfil guardado en la nube');
  t(cu && cu.vinculos && cu.vinculos[cod] && cu.vinculos[cod].key === 'daniel serrato', 'se reconoce solo como jugador del torneo y se guarda');
  t(cu && cu.stats && cu.stats[cod] && cu.stats[cod].jugados === 1 && cu.stats[cod].ganados === 1, 'estadísticas guardadas en la cuenta');
  // otro celular: sin datos locales, misma cuenta
  user = null; emitir(); await esperar(50); t(/Entrar/.test(J('.yo-b').textContent), 'al salir vuelve a Entrar');
  jc(J('[data-j=perfil-abrir]')); jc(J('[data-j=au-entrar]')); escribe('au_mail', 'dan@ejemplo.com'); escribe('au_pass', 'mala'); jc(J('[data-j=au-ok]')); await esperar(100);
  t(/incorrectos/.test(J('.au-e').textContent), 'clave incorrecta avisa');
  escribe('au_pass', 'secreto1'); jc(J('[data-j=au-ok]')); await esperar(300);
  t(!J('.modal') && /Daniel/.test(J('.yo-b').textContent), 'entra y recupera su perfil');
  console.log(fallas ? 'HAY FALLAS ' + fallas : 'OK cuenta'); process.exit(fallas ? 1 : 0);
})();
