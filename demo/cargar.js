// Demo: carga la pantalla real, cambia Firebase por el de mentira y agrega la barra DEMO.
(function () {
  var esAdmin = location.pathname.indexOf('/demo/admin') === 0;
  // Se lee antes de que fb.js le ponga prefijo a lo guardado.
  var pedido = sessionStorage.getItem('demo:demo_ir'); sessionStorage.removeItem('demo:demo_ir');
  var barra = '<style>body:has(.modal) #demoBarra{display:none!important}</style><div id="demoBarra" style="position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:99999;display:flex;gap:4px;background:#191919;border-radius:99px;padding:5px;font:700 12px sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3)">' +
    '<b style="color:#E8A317;padding:6px 8px">DEMO</b><a href="/demo?t=DEMO2345" style="color:#fff;padding:6px 10px;text-decoration:none">Jugador</a><a href="/demo/admin" style="color:#fff;padding:6px 10px;text-decoration:none">Admin</a>' +
    '<a href="#" onclick="demoMenu();return false" style="color:#E8A317;padding:6px 10px;text-decoration:none">Situaciones</a>' +
    '<a href="#" onclick="demoReiniciar();return false" style="color:#bbb;padding:6px 10px;text-decoration:none">Reiniciar</a></div>';
  // [situación, texto, adónde ir, torneo y sección que se abren solos en el admin]
  var SIT = {
    Jugador: [['jugnuevo', '★ Primera vez', '/demo?t=DEMO2345'], ['sinsesion', 'Sin sesión', '/demo?t=DEMO2345'], ['', 'Nuevo, sin inscripción', '/demo?t=DEMO2345'], ['porconfirmar', 'Pago por confirmar', '/demo?t=DEMO2345'], ['abono', 'Abonó, debe saldo', '/demo?t=DEMO2345'], ['pagado', 'Pagó completo', '/demo?t=DEMO2345'], ['rechazado', 'Pago rechazado', '/demo?t=DEMO2345'],
      ['', 'Inscripciones cerradas', '/demo?t=DEMOJUEG'], ['', 'Torneo en juego', '/demo?t=DEMOJUEG'], ['', 'Torneo finalizado', '/demo?t=DEMOFINA']],
    Admin: [['adminnuevo', '★ Primera vez', '/demo/admin'], ['pendientes', 'Pagos por confirmar', '/demo/admin', 'Copa Demo', 'inscripciones'], ['', 'Inscripciones y cobros', '/demo/admin', 'Copa Demo', 'inscripciones'], ['', 'Plata del torneo', '/demo/admin', 'Copa Demo', 'financiero'], ['', 'Cuadros y resultados', '/demo/admin', 'Liga en Juego', 'cuadros'], ['', 'Programación', '/demo/admin', 'Liga en Juego', 'programacion'], ['', 'Torneo finalizado', '/demo/admin', 'Copa Finalizada', 'cuadros'], ['', 'Crear un torneo', '/demo/admin'], ['gratis', 'Plan gratis', '/demo/admin']]
  };
  window.demoMenu = function () {
    var m = document.getElementById('demoMenu'); if (m) { m.remove(); return; }
    m = document.createElement('div'); m.id = 'demoMenu';
    m.style.cssText = 'position:fixed;left:50%;bottom:56px;transform:translateX(-50%);z-index:99999;background:#fff;color:#191919;border-radius:14px;box-shadow:0 14px 50px rgba(0,0,0,.35);padding:12px;width:min(430px,calc(100vw - 20px));max-height:70vh;overflow:auto;display:grid;grid-template-columns:1fr 1fr;gap:10px;font:600 13px sans-serif';
    var AV = [['Programación', 'Ya salió la programación', 'Liga en Juego · mira la hora de tu partido'], ['Cambio de hora', 'Cambió la programación', 'Liga en Juego · revisa la hora de tu partido'], ['Cuadros', 'Ya están los cuadros', 'Liga en Juego · Cuarta'], ['Rival', 'Ya tienes rival', 'Juegas contra Óscar Cruz / Iván Ríos'], ['Pago aceptado', 'Tu pago fue aceptado', 'Copa Demo · Cuarta'], ['Pago rechazado', 'Tu pago no fue aceptado', 'Copa Demo · Cuarta'], ['Mensaje tuyo', 'Liga en Juego', 'Se suspende por lluvia'], ['Saldo', 'Tienes un saldo pendiente', 'Copa Demo · revisa tu inscripción'], ['Inscripciones', 'Inscripciones abiertas', 'Copa Demo']];
    m.innerHTML = '<div style="grid-column:1/-1;border-bottom:1px solid #eee;padding-bottom:10px"><div style="font-size:11px;font-weight:800;color:#888;text-transform:uppercase;padding:0 8px 6px">Ver aviso</div><div style="display:flex;flex-wrap:wrap;gap:6px">' + AV.map(function (a, i) { return '<button data-a="' + i + '" style="border:1px solid #ddd;background:#fff;border-radius:99px;padding:6px 11px;font:inherit;cursor:pointer;color:inherit">' + a[0] + '</button>'; }).join('') + '<button data-a="todos" style="border:0;background:#191919;color:#fff;border-radius:99px;padding:6px 11px;font:inherit;cursor:pointer">Todos</button></div></div>' + Object.keys(SIT).map(function (g) { return '<div><div style="font-size:11px;font-weight:800;color:#888;text-transform:uppercase;padding:0 8px 4px">' + g + '</div>' + SIT[g].map(function (x, i) { return '<button data-g="' + g + '" data-i="' + i + '" style="display:block;width:100%;text-align:left;border:0;background:none;padding:8px;border-radius:8px;font:inherit;cursor:pointer;color:inherit">' + x[1] + '</button>'; }).join('') + '</div>'; }).join('');
    m.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a) { m.remove(); (b.dataset.a === 'todos' ? AV : [AV[+b.dataset.a]]).forEach(function (a) { demoAviso(a[1], a[2]); }); return; }
      var x = SIT[b.dataset.g][+b.dataset.i];
      demoSituacion(x[0]);
      sessionStorage.setItem('demo_ir', JSON.stringify(x[3] ? [x[3], x[4]] : null));
      location.href = x[2];
    });
    document.body.appendChild(m);
  };
  // En el admin, abre solo el torneo y la sección de la situación elegida.
  function irA() {
    var ir = null; try { ir = JSON.parse(pedido); } catch (e) {}
    if (!esAdmin || !ir) return;
    var intentos = 0, t = setInterval(function () {
      var el = [].filter.call(document.querySelectorAll('#torneoScreen *'), function (x) { return !x.children.length && x.textContent === ir[0]; })[0];
      if (el) { clearInterval(t); el.click(); setTimeout(function () { var v = document.querySelector('[data-view="' + ir[1] + '"]:not(.view)'); if (v) v.click(); }, 900); }
      else if (++intentos > 40) clearInterval(t);
    }, 200);
  }
  fetch(esAdmin ? '/admin' : '/', { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (html) {
    var n = 0;
    html = html.replace(/<script src="https:\/\/www\.gstatic\.com\/firebasejs[^"]*"><\/script>/g, function () { return n++ ? '' : '<script src="/competencia-motor.js"><\/script><script src="/demo/fb.js"><\/script>'; })
      .replace(/<link rel="manifest"[^>]*>/g, '')
      .replace(/<script src="(?!https?:|\/)/g, '<script src="/').replace(/(<link rel="stylesheet" href=")(?!https?:|\/)/g, '$1/');
    if (!n) { document.body.textContent = 'No se pudo abrir el demo.'; return; }  // sin el Firebase de mentira no se carga nada
    var i = html.lastIndexOf('</body>'); html = html.slice(0, i) + barra + html.slice(i);
    document.open(); document.write(html); document.close();
    irA();
  });
})();
