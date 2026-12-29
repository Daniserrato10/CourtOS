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
  function porSaldo() {
    var debe = {}, uids = {};
    api.inscripciones().forEach(function (i) {
      if (i.estadoIns === 'CANCELADA' || i.estadoPago === 'APROBADO') return;
      if (i.uidJugador) uids[i.uidJugador] = 1;
      debe[norm(i.j1Nombre)] = 1; if (i.j2Nombre) debe[norm(i.j2Nombre)] = 1;
    });
    return suscritos().then(function (l) { return enviar(l.filter(function (x) { return uids[x.uid] || debe[x.vinc] || debe[x.nombre]; }), 'Tienes un saldo pendiente', torneo() + ' · revisa tu inscripción'); });
  }
  // A todos los que activaron avisos en cualquiera de mis torneos.
  function porInscripciones() {
    var t = info();
    return firebase.firestore().collection('avisos').where('ownerUid', '==', t.ownerUid).get().then(function (s) {
      return enviar(s.docs.map(function (d) { return d.data(); }), 'Inscripciones abiertas', torneo());
    });
  }
  function porMensaje(texto) { return suscritos().then(function (l) { return enviar(l, torneo(), texto); }); }

  function abrir() {
    var t = info(); if (!t) return;
    var m = document.createElement('div'); m.id = 'avModal';
    m.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(25,25,25,.5);display:flex;align-items:center;justify-content:center;padding:16px;';
    var publicado = !!(t.data && t.data.publicoCodigo), abiertas = publicado && t.data.pagoLinea && t.data.pagoLinea.activo;
    m.innerHTML = '<div style="background:#fff;border-radius:14px;width:100%;max-width:420px;padding:20px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><b style="font-size:17px;">Avisar a jugadores</b><button type="button" class="btn" data-av="cerrar">Cerrar</button></div>' +
      (publicado ? '<textarea id="avTexto" maxlength="160" rows="3" placeholder="Ej: Se suspende por lluvia" aria-label="Mensaje" style="width:100%;box-sizing:border-box;border:1px solid var(--border);border-radius:8px;padding:10px;font:inherit;"></textarea>' +
        '<button type="button" class="btn btn-primary" data-av="mensaje" style="width:100%;margin-top:8px;">Enviar mensaje</button>' +
        '<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;"><button type="button" class="btn" data-av="saldo" style="flex:1;">Recordar saldos</button>' + (abiertas ? '<button type="button" class="btn" data-av="inscripciones" style="flex:1;">Inscripciones abiertas</button>' : '') + '</div>' +
        '<div id="avEstado" role="status" style="margin-top:10px;font-size:13px;font-weight:600;"></div>' : '<div>Primero publica el torneo.</div>') + '</div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      var b = e.target.closest('[data-av]');
      if (e.target === m || (b && b.dataset.av === 'cerrar')) return m.remove();
      if (!b) return;
      var est = m.querySelector('#avEstado'), texto = (m.querySelector('#avTexto').value || '').trim();
      if (b.dataset.av === 'mensaje' && !texto) { est.textContent = 'Escribe el mensaje.'; return; }
      b.disabled = true; est.textContent = 'Enviando…';
      (b.dataset.av === 'mensaje' ? porMensaje(texto) : b.dataset.av === 'saldo' ? porSaldo() : porInscripciones()).then(function (r) {
        var n = r.demo || r.enviados == null ? r.total : r.enviados;
        est.textContent = !r.total ? 'Nadie tiene los avisos activados.' : (r.demo ? 'Demo: llegaría a ' : 'Enviado a ') + n + (n === 1 ? ' celular.' : ' celulares.');
        b.disabled = false;
      }).catch(function (e2) { fallo(e2); b.disabled = false; est.textContent = e2 && e2.message === 'config' ? 'Falta la llave en Vercel.' : 'No se pudo enviar.'; });
    });
  }

  window.Avisos = {
    conectar: function (a, co) { api = a; CO = co; },
    pago: function (s, aceptado) {
      suscritos().then(function (l) {
        return enviar(l.filter(function (x) { return x.uid === s.uid; }), aceptado ? 'Tu pago fue aceptado' : 'Tu pago no fue aceptado', (info().data.nombre || 'Torneo') + ' · ' + (s.categoriaNombre || ''));
      }).catch(fallo);
    },
    reprogramado: function (m) { juntar('cambio', m); },
    programado: function (m) { juntar('nuevo', m); },
    cuadro: function (cat, regs) { aParejas(regs, 'Ya están los cuadros', torneo() + ' · ' + cat); },
    rivales: rivales,
    abrir: abrir
  };
})();
