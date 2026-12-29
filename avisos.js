// Avisos al celular. La parte pública de la llave va aquí; la privada solo vive en Vercel (VAPID_PRIVADA).
window.AVISOS_LLAVE = 'BJh6PSCyT-ctZAQVjYbaT0x9kJvO1JIsQECO5ApwTYTlL-Lx-X9O0fyG3cpbKFK4BFJoF79didy9qvAxGR4GFzk';
(function () {
  'use strict';
  var api = null, CO = null, cola = {}, reloj = null;
  function info() { return api && api.torneo(); }
  function norm(x) { return String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  // Jugadores que activaron los avisos de este torneo.
  function suscritos() {
    var t = info(), c = t && t.data && t.data.publicoCodigo;
    if (!c) return Promise.resolve([]);
    return firebase.firestore().collection('avisos').where('ownerUid', '==', t.ownerUid).where('codigo', '==', c).get().then(function (s) { return s.docs.map(function (d) { return d.data(); }); });
  }
  function enviar(lista, titulo, texto, codigo) {
    var u = firebase.auth().currentUser, t = info(), vistos = {};
    var subs = lista.map(function (x) { if (vistos[x.sub]) return null; vistos[x.sub] = 1; try { return JSON.parse(x.sub); } catch (e) { return null; } }).filter(Boolean);
    if (window.demoAviso) window.demoAviso(titulo, texto);
    if (!subs.length) return Promise.resolve({ total: 0 });
    if (!u || !u.getIdToken) return Promise.resolve({ total: subs.length, demo: true });  // en el demo no hay envío
    return u.getIdToken().then(function (tk) {
      return fetch('/api/avisar', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify({ subs: subs, titulo: titulo, texto: texto, url: '/?t=' + (codigo || t.data.publicoCodigo) }) });
    }).then(function (r) { if (!r.ok) throw new Error(r.status === 503 ? 'config' : r.status); return r.json(); });
  }
  function fallo(e) { console.warn('avisos', e); }
  function torneo() { var t = info(); return t && t.data && t.data.nombre || 'Torneo'; }
  function personas(ids) { var n = {}; ids.forEach(function (id) { if (id) CO.personas(id).forEach(function (p) { n[norm(p)] = 1; }); }); return n; }
  function de(lista, nombres) { return lista.filter(function (x) { return nombres[x.vinc] || nombres[x.nombre]; }); }
  // Avisa a quienes juegan los partidos o parejas indicados.
  function aParejas(ids, titulo, texto) {
    var n = personas(ids);
    if (!Object.keys(n).length) return;
    suscritos().then(function (l) { return enviar(de(l, n), titulo, texto); }).catch(fallo);
  }
  // Junta los cambios de unos segundos para mandar un solo aviso a cada jugador.
  function juntar(tipo, m) {
    cola[m.id] = { tipo: tipo, regA: m.regA, regB: m.regB }; clearTimeout(reloj);
    reloj = setTimeout(function () {
      var l = Object.keys(cola).map(function (k) { return cola[k]; }); cola = {};
      var ids = function (t) { return l.filter(function (x) { return x.tipo === t; }).reduce(function (a, x) { return a.concat([x.regA, x.regB]); }, []); };
      aParejas(ids('cambio'), 'Cambió la programación', torneo() + ' · revisa la hora de tu partido');
      var cambiados = personas(ids('cambio'));
      var nuevos = ids('nuevo').filter(function (id) { return id && !CO.personas(id).some(function (p) { return cambiados[norm(p)]; }); });
      aParejas(nuevos, 'Ya salió la programación', torneo() + ' · mira la hora de tu partido');
    }, 15000);
  }
  // Se define un cruce de eliminatoria: a cada pareja se le dice su rival.
  function rivales(antes, mapa, cambios) {
    var previos = {}; antes.forEach(function (m) { previos[m.id] = (m.regA || '') + '|' + (m.regB || ''); });
    Object.keys(cambios).forEach(function (id) {
      var m = mapa[id];
      if (!m || m.fase !== 'elim' || m.estado !== 'PENDIENTE' || !m.regA || !m.regB || previos[id] === m.regA + '|' + m.regB) return;
      if (!CO.personas(m.regA).length || !CO.personas(m.regB).length) return;
      aParejas([m.regA], 'Ya tienes rival', 'Juegas contra ' + CO.personas(m.regB).join(' / '));
      aParejas([m.regB], 'Ya tienes rival', 'Juegas contra ' + CO.personas(m.regA).join(' / '));
    });
  }

  // ---------- avisos que manda el organizador ----------
  // Recordatorio de saldo a una sola inscripción.
  function saldo(id) {
    var i = api.inscripciones().filter(function (x) { return x.id === id; })[0]; if (!i) return Promise.resolve({ total: 0 });
    var n = {}; n[norm(i.j1Nombre)] = 1; if (i.j2Nombre) n[norm(i.j2Nombre)] = 1;
    return suscritos().then(function (l) { return enviar(l.filter(function (x) { return (i.uidJugador && x.uid === i.uidJugador) || n[x.vinc] || n[x.nombre]; }), 'Tienes un saldo pendiente', torneo() + ' · revisa tu inscripción'); });
  }
  // A todos los que activaron avisos en cualquiera de mis torneos.
  function inscripciones() {
    var t = info();
    return firebase.firestore().collection('avisos').where('ownerUid', '==', t.ownerUid).get().then(function (s) {
      return enviar(s.docs.map(function (d) { return d.data(); }), 'Inscripciones abiertas', torneo());
    }).catch(fallo);
  }
  // Solo el dueño de un torneo publicado puede enviar.
  function puede() {
    var t = info(), u = window.firebase && firebase.auth && firebase.auth().currentUser;
    return !!(t && t.data && t.data.publicoCodigo && u && u.uid === t.ownerUid);
  }

  // Botón flotante para escribir a los jugadores desde cualquier sección del torneo.
  var SECCIONES = { dashboard: 1, inscripciones: 1, jugadores: 1, cuadros: 1, programacion: 1 };
  function boton() {
    var shell = document.getElementById('appShell'); if (!shell) return;
    var b = document.getElementById('avFab'), v = shell.querySelector('.view.active');
    var ver = shell.classList.contains('active') && v && SECCIONES[v.dataset.view] && puede();
    if (!b) {
      if (!ver) return;
      b = document.createElement('button'); b.id = 'avFab'; b.type = 'button';
      b.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-12 7.6L3 21l1.9-6a8.4 8.4 0 1 1 16.1-3.5z"/></svg> Mensaje';
      b.addEventListener('click', mensaje); shell.appendChild(b);
    }
    var d = ver ? '' : 'none'; if (b.style.display !== d) b.style.display = d;
  }

  function mensaje() {
    if (!puede()) return;
    var m = document.createElement('div'); m.id = 'avModal';
    m.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(25,25,25,.5);display:flex;align-items:center;justify-content:center;padding:16px;';
    m.innerHTML = '<div style="background:#fff;border-radius:14px;width:100%;max-width:420px;padding:20px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><b style="font-size:17px;">Enviar mensaje</b><button type="button" class="btn" data-av="cerrar">Cerrar</button></div>' +
      '<textarea id="avTexto" maxlength="160" rows="3" placeholder="Ej: Se suspende por lluvia" aria-label="Mensaje" style="width:100%;box-sizing:border-box;border:1px solid var(--border);border-radius:8px;padding:10px;font:inherit;resize:none;"></textarea>' +
      '<button type="button" class="btn btn-primary" data-av="enviar" style="width:100%;margin-top:8px;">Enviar</button>' +
      '<div id="avEstado" role="status" style="margin-top:10px;font-size:13px;font-weight:600;"></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      var b = e.target.closest('[data-av]');
      if (e.target === m || (b && b.dataset.av === 'cerrar')) return m.remove();
      if (!b) return;
      var est = m.querySelector('#avEstado'), texto = m.querySelector('#avTexto').value.trim();
      if (!texto) { est.textContent = 'Escribe el mensaje.'; return; }
      b.disabled = true; est.textContent = 'Enviando…';
      suscritos().then(function (l) { return enviar(l, torneo(), texto); }).then(function (r) {
        var n = r.demo || r.enviados == null ? r.total : r.enviados;
        est.textContent = !r.total ? 'Nadie tiene los avisos activados.' : (r.demo ? 'Demo: llegaría a ' : 'Enviado a ') + n + (n === 1 ? ' celular.' : ' celulares.');
        b.disabled = false;
      }).catch(function (e2) { fallo(e2); b.disabled = false; est.textContent = e2 && e2.message === 'config' ? 'Falta la llave en Vercel.' : 'No se pudo enviar.'; });
    });
  }

  window.Avisos = {
    conectar: function (a, co) {
      api = a; CO = co;
      var shell = window.document && window.document.getElementById('appShell');
      if (shell && window.MutationObserver) new MutationObserver(boton).observe(shell, { attributes: true, attributeFilter: ['class'], subtree: true });
    },
    boton: boton,
    pago: function (s, aceptado) {
      suscritos().then(function (l) {
        return enviar(l.filter(function (x) { return x.uid === s.uid; }), aceptado ? 'Tu pago fue aceptado' : 'Tu pago no fue aceptado', (info().data.nombre || 'Torneo') + ' · ' + (s.categoriaNombre || ''));
      }).catch(fallo);
    },
    reprogramado: function (m) { juntar('cambio', m); },
    programado: function (m) { juntar('nuevo', m); },
    cuadro: function (cat, regs) { aParejas(regs, 'Ya están los cuadros', torneo() + ' · ' + cat); },
    rivales: rivales,
    saldo: saldo,
    inscripciones: inscripciones,
    puede: puede,
    mensaje: mensaje
  };
})();
