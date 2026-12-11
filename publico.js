// Publicación para jugadores: copia de solo lectura del torneo en publico/{código}, que lee la app de jugadores (jugador.html).
// Solo el dueño publica. Se copian nombres, cuadros, partidos y horarios; nunca teléfonos, pagos ni notas.
(function () {
  'use strict';
  var api = null, CO = null, PG = null, ultimo = {}, timer = null, sincronizando = false, primera = true, mensaje = '';
  var COLS = ['categorias', 'parejas', 'cuadros', 'partidos', 'config'];

  function byId(x) { return document.getElementById(x); }
  function fire() { return firebase.firestore(); }
  function info() { return api.torneo ? api.torneo() : null; }
  var forzado = null;
  function codigo() { if (forzado !== null) return forzado; var t = info(); return t && t.data && t.data.publicoCodigo || ''; }
  function raiz(c) { return fire().collection('publico').doc(c); }
  function nuevoCodigo() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', c = '';
    var a = new Uint32Array(8); (window.crypto || window.msCrypto).getRandomValues(a);
    for (var i = 0; i < 8; i++) c += abc[a[i] % abc.length];
    return c;
  }
  function enlace(c) { return location.href.split('#')[0].split('?')[0].replace(/[^\/]*$/, '') + 'jugador.html?t=' + c; }

  // ---------- lo que se publica ----------
  function limpio(o) { var r = {}; Object.keys(o).forEach(function (k) { if (o[k] !== undefined) r[k] = o[k]; }); return r; }
  function carga() {
    var docs = {}, cats = api.categorias(), ins = api.inscripciones(), prog = PG ? PG.config() : null;
    cats.forEach(function (c, i) { docs['categorias/' + c.id] = { nombre: c.nombre, orden: i }; });
    ins.filter(function (i) { return i.estadoIns !== 'CANCELADA'; }).forEach(function (i) {
      docs['parejas/' + i.id] = { categoriaId: i.categoriaId, nombres: CO.personas(i.id) };
    });
    CO.cuadros().forEach(function (c) {
      docs['cuadros/' + c.id] = limpio({ categoriaId: c.categoriaId, formato: c.formato, avanzan: c.avanzan, modoReal: c.modoReal, tamano: c.tamano, grupos: c.grupos, gruposCerrados: !!c.gruposCerrados, retirados: c.retirados || {}, reglas: c.reglas || null });
    });
    CO.partidos().forEach(function (m) { docs['partidos/' + m.id] = limpio(CO.guardable(m)); });
    if (prog) docs['config/prog'] = limpio({ canchas: prog.canchas || [], dias: prog.dias || [], duracion: prog.duracion, inicio: prog.inicio, fin: prog.fin, intervalo: prog.intervalo });
    return docs;
  }

  function cambio() {
    if (!api || !codigo() || !api.esDueno()) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(sincronizar, 1500);
  }
  function lotes(ops) {
    var out = [], i = 0;
    while (i < ops.length) { out.push(ops.slice(i, i + 400)); i += 400; }
    return out.reduce(function (p, grupo) {
      return p.then(function () { var b = fire().batch(); grupo.forEach(function (o) { o(b); }); return b.commit(); });
    }, Promise.resolve());
  }
  function sincronizar() {
    var c = codigo(); if (!c || sincronizando) return;
    sincronizando = true;
    var docs = carga(), ops = [], r = raiz(c), t = info();
    var previo = primera ? Promise.all(COLS.map(function (col) { return r.collection(col).get(); })).then(function (snaps) {
      // Primera vez en esta sesión: lo que haya publicado y ya no exista se borra.
      snaps.forEach(function (s, k) { s.docs.forEach(function (d) { var ruta = COLS[k] + '/' + d.id; if (!docs[ruta]) ops.push(function (b) { b.delete(d.ref); }); }); });
    }) : Promise.resolve();
    previo.then(function () {
      Object.keys(docs).forEach(function (ruta) {
        var j = JSON.stringify(docs[ruta]);
        if (ultimo[ruta] === j) return;
        ops.push(function (b) { var p = ruta.split('/'); b.set(r.collection(p[0]).doc(p[1]), docs[ruta]); });
        ultimo[ruta] = j;
      });
      Object.keys(ultimo).forEach(function (ruta) {
        if (docs[ruta]) return;
        delete ultimo[ruta];
        ops.push(function (b) { var p = ruta.split('/'); b.delete(r.collection(p[0]).doc(p[1])); });
      });
      ops.push(function (b) { b.set(r, { ownerUid: t.ownerUid, torneoId: t.id, nombre: (t.data && t.data.nombre) || 'Torneo', fechaInicio: (t.data && t.data.fechaInicio) || null, fechaFin: (t.data && t.data.fechaFin) || null, activo: true, actualizado: Date.now() }); });
      return lotes(ops);
    }).then(function () { primera = false; mensaje = ''; })
      .catch(function (e) { console.error('publico', e); mensaje = 'No se pudo publicar (' + (e && e.code || e) + ').'; ultimo = {}; primera = true; render(); })
      .then(function () { sincronizando = false; });
  }

  // ---------- acciones ----------
  function publicar() {
    var t = info(); if (!t || !api.esDueno()) return;
    var c = nuevoCodigo();
    api.confirmar({ titulo: 'Publicar para jugadores', texto: 'Se publican los nombres de las parejas, cuadros, resultados y horarios. El torneo aparecerá en la lista pública de torneos y cualquiera podrá verlo. No se publican teléfonos, pagos ni notas.', ok: 'Publicar' }, function () {
      raiz(c).set({ ownerUid: t.ownerUid, torneoId: t.id, nombre: (t.data && t.data.nombre) || 'Torneo', activo: true, actualizado: Date.now() })
        .then(function () { return api.torneoRef().update({ publicoCodigo: c }); })
        .then(function () { forzado = c; primera = true; ultimo = {}; render(); sincronizar(); })
        .catch(function (e) { console.error(e); alert('No se pudo publicar. (' + (e && e.code || e) + ')'); });
    });
  }
  function despublicar() {
    var c = codigo(); if (!c) return;
    api.confirmar({ titulo: 'Dejar de publicar', texto: 'Los jugadores dejarán de ver el torneo y se borra la copia publicada. Tus datos no cambian.', ok: 'Dejar de publicar', peligro: true }, function () {
      var r = raiz(c);
      Promise.all(COLS.map(function (col) { return r.collection(col).get(); })).then(function (snaps) {
        var ops = []; snaps.forEach(function (s) { s.docs.forEach(function (d) { ops.push(function (b) { b.delete(d.ref); }); }); });
        ops.push(function (b) { b.delete(r); });
        return lotes(ops);
      }).then(function () { return api.torneoRef().update({ publicoCodigo: firebase.firestore.FieldValue.delete() }); })
        .then(function () { forzado = ''; ultimo = {}; primera = true; render(); })
        .catch(function (e) { console.error(e); alert('No se pudo dejar de publicar. (' + (e && e.code || e) + ')'); });
    });
  }
  function copiar() {
    var l = enlace(codigo());
    if (navigator.clipboard) navigator.clipboard.writeText(l).then(function () { mensaje = 'Enlace copiado.'; render(); }, function () { mensaje = l; render(); });
    else { mensaje = l; render(); }
  }

  // ---------- pantalla ----------
  function render() {
    var el = byId('coPub'); if (!el || !api) return;
    if (!api.esDueno()) { el.innerHTML = ''; return; }
    var c = codigo(), esc = api.esc;
    if (!c) {
      el.innerHTML = '<div class="cq-resumen" style="justify-content:space-between;background:#fff;border:1px solid var(--border);border-radius:12px;padding:12px 16px;"><span><b>App de jugadores</b> · Publica cuadros, horarios y resultados para que los jugadores los vean en su celular.</span><button class="btn btn-primary" data-pub="publicar">Publicar</button></div>';
      return;
    }
    el.innerHTML = '<div class="cq-resumen" style="background:#fff;border:1px solid var(--border);border-radius:12px;padding:12px 16px;gap:12px;"><span><b>Publicado para jugadores</b> · Código <b style="letter-spacing:.08em">' + esc(c) + '</b></span>' +
      '<span style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap;"><button class="btn" data-pub="copiar">Copiar enlace</button><a class="btn" href="' + esc(enlace(c)) + '" target="_blank" rel="noopener">Abrir</a><button class="btn btn-peligro" data-pub="quitar">Dejar de publicar</button></span>' +
      (mensaje ? '<span class="cq-chip' + (/^No se/.test(mensaje) ? ' am' : ' ok') + '" style="flex-basis:100%;word-break:break-all;">' + esc(mensaje) + '</span>' : '') + '</div>';
  }
  function click(e) {
    var b = e.target.closest('[data-pub]'); if (!b) return;
    var a = b.dataset.pub; if (a === 'publicar') publicar(); else if (a === 'copiar') copiar(); else if (a === 'quitar') despublicar();
  }

  window.CompetenciaPublico = {
    conectar: function (a, co, pg) { api = a; CO = co; PG = pg; var el = byId('coPub'); if (el && !el._pub) { el._pub = true; el.addEventListener('click', click); } },
    iniciar: function () { forzado = null; ultimo = {}; primera = true; mensaje = ''; render(); cambio(); },
    limpiar: function () { if (timer) clearTimeout(timer); ultimo = {}; primera = true; },
    render: function () { render(); cambio(); },
    cambio: cambio
  };
})();
