// Publicación para jugadores: copia de solo lectura del torneo en publico/{código}, que lee la app de jugadores (la portada pública).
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
  function docRaiz(t) {
    var d = (t && t.data) || {}, w = d.webPublica || {};
    return limpio({ ownerUid: t.ownerUid, torneoId: t.id, nombre: d.nombre || 'Torneo', titulo: w.titulo || null, ciudad: w.ciudad || null, color: w.color == null ? null : w.color, miniatura: w.miniatura || null, fechaInicio: d.fechaInicio || null, fechaFin: d.fechaFin || null, activo: true, actualizado: Date.now() });
  }
  function enlace(c) { return location.origin + '/?t=' + c; }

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
    var t0 = info(), w0 = t0 && t0.data && t0.data.webPublica;
    if (w0) docs['config/web'] = limpio({ titulo: w0.titulo || null, descripcion: w0.descripcion || null, sede: w0.sede || null, ciudad: w0.ciudad || null, color: w0.color == null ? null : w0.color, portada: w0.portada || null });
    var pl = t0 && t0.data && t0.data.pagoLinea;
    if (pl && pl.activo && api.precioActual) {
      var tfs = api.tarifasEnLinea ? api.tarifasEnLinea() : null;
      if (!tfs) { var pr = {}, tf = api.tarifaActual(); cats.forEach(function (c) { var v = api.precioActual(c); if (v > 0) pr[c.id] = v; }); tfs = [{ id: tf.id, nombre: tf.nombre, precios: pr }]; }
      docs['config/pago'] = limpio({ activo: true, qr: pl.qr || null, datos: pl.datos || null, minimo: pl.minimo || 0, limite: pl.limite || null, tarifas: tfs });
    }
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
      ops.push(function (b) { b.set(r, docRaiz(t)); });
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
      raiz(c).set(docRaiz(t))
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

  // ---------- lo que se muestra en la web (distinto del nombre interno del torneo) ----------
  var PAL = [['#2A5D95', '#4F86C6'], ['#191919', '#43413C'], ['#2F7C31', '#5DA05E'], ['#9F6702', '#E8A317'], ['#C4554D', '#E07B5F'], ['#2A5D95', '#191919']];
  var edit = null;
  function redim(file, w, h, q, cb) {
    var fr = new FileReader();
    fr.onload = function () {
      var im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d');
        var k = Math.max(w / im.width, h / im.height), dw = im.width * k, dh = im.height * k;
        x.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh); cb(c.toDataURL('image/jpeg', q));
      };
      im.onerror = function () { cb(null); }; im.src = fr.result;
    };
    fr.onerror = function () { cb(null); }; fr.readAsDataURL(file);
  }
  function guardarWeb(obj) {
    var upd = {};
    upd.webPublica = obj && Object.keys(obj).length ? obj : firebase.firestore.FieldValue.delete();
    return api.torneoRef().update(upd).then(function () { render(); cambio(); });
  }
  function abrirEditor(tt, refT, fin) {
    var t = tt || info(); if (!t) return; var ext = !!tt;
    var w = (t.data && t.data.webPublica) || {}, esc = api.esc;
    edit = { portada: w.portada || null, miniatura: w.miniatura || null, color: w.color == null ? null : w.color };
    var m = byId('coWebModal'); if (m) m.remove();
    m = document.createElement('div'); m.id = 'coWebModal';
    m.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(25,25,25,.5);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto;';
    var campo = function (id, et, val, ph, max) { return '<label style="display:block;margin-bottom:12px;font-size:12px;font-weight:600;color:var(--gray-500);">' + et + '<input id="' + id + '" maxlength="' + max + '" value="' + esc(val || '') + '" placeholder="' + esc(ph || '') + '" style="display:block;width:100%;margin-top:4px;padding:10px 12px;border:1px solid var(--border);border-radius:8px;font:inherit;font-size:14px;color:var(--ink);"></label>'; };
    m.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:560px;width:100%;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.25);max-height:92vh;overflow:auto;">' +
      '<div style="font-size:18px;font-weight:700;margin-bottom:2px;">' + (ext ? 'Editar torneo' : 'Personalizar la web del torneo') + '</div>' +
      '<div style="font-size:13px;color:var(--gray-500);margin-bottom:16px;">' + (ext ? 'Lo de arriba solo lo ves tú. Lo de abajo es lo que ven los jugadores.' : 'Esto es lo que ven los jugadores.') + '</div>' +
      (ext ? '<div style="font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--gray-500);margin-bottom:8px;">Datos del torneo</div>' +
        campo('ixNombre', 'Nombre', t.data.nombre, 'Nombre del torneo', 80) +
        '<div style="display:flex;gap:10px;"><div style="flex:1;">' + campo('ixCiudad', 'Ciudad', t.data.ciudad, '', 40) + '</div><div style="flex:1;">' + campo('ixClub', 'Club / Sede', t.data.club, '', 80) + '</div></div>' +
        '<div style="display:flex;gap:10px;"><div style="flex:1;"><label style="display:block;margin-bottom:12px;font-size:12px;font-weight:600;color:var(--gray-500);">Fecha inicio<input id="ixIni" type="date" value="' + esc(t.data.fechaInicio || '') + '" style="display:block;width:100%;margin-top:4px;padding:10px 12px;border:1px solid var(--border);border-radius:8px;font:inherit;font-size:14px;"></label></div><div style="flex:1;"><label style="display:block;margin-bottom:12px;font-size:12px;font-weight:600;color:var(--gray-500);">Fecha fin<input id="ixFin" type="date" value="' + esc(t.data.fechaFin || '') + '" style="display:block;width:100%;margin-top:4px;padding:10px 12px;border:1px solid var(--border);border-radius:8px;font:inherit;font-size:14px;"></label></div></div>' +
        '<div style="font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--gray-500);margin:6px 0 8px;">Web de jugadores</div>' : '') +
      '<div id="wbPrev" style="height:120px;border-radius:10px;margin-bottom:10px;background-size:cover;background-position:center;"></div>' +
      '<div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;"><label class="btn" style="cursor:pointer;">Subir foto de portada<input id="wbFoto" type="file" accept="image/*" style="display:none;"></label><button class="btn" data-wb="quitarfoto" type="button">Quitar foto</button></div>' +
      '<div style="font-size:12px;font-weight:600;color:var(--gray-500);margin-bottom:6px;">Color del torneo</div><div id="wbColores" style="display:flex;gap:8px;margin-bottom:14px;"></div>' +
      campo('wbTitulo', 'Nombre en la web', w.titulo, (t.data && t.data.nombre) || 'Torneo', 80) +
      '<label style="display:block;margin-bottom:12px;font-size:12px;font-weight:600;color:var(--gray-500);">Descripción<textarea id="wbDesc" maxlength="1200" rows="4" placeholder="Reglas, premios, información para los jugadores" style="display:block;width:100%;margin-top:4px;padding:10px 12px;border:1px solid var(--border);border-radius:8px;font:inherit;font-size:14px;color:var(--ink);resize:vertical;">' + esc(w.descripcion || '') + '</textarea></label>' +
      '<div style="display:flex;gap:10px;"><div style="flex:1;">' + campo('wbSede', 'Sede', w.sede, 'Club o complejo', 80) + '</div><div style="flex:1;">' + campo('wbCiudad', 'Ciudad', w.ciudad, 'Bucaramanga', 40) + '</div></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px;"><button class="btn" data-wb="cancelar" type="button">Cancelar</button><button class="btn btn-primary" data-wb="guardar" type="button">Guardar</button></div></div>';
    document.body.appendChild(m);
    pintarEditor();
    m.addEventListener('click', function (e) {
      if (e.target === m) { m.remove(); return; }
      var c = e.target.closest('[data-wbc]'); if (c) { edit.color = +c.dataset.wbc; pintarEditor(); return; }
      var b = e.target.closest('[data-wb]'); if (!b) return;
      if (b.dataset.wb === 'cancelar') m.remove();
      else if (b.dataset.wb === 'quitarfoto') { edit.portada = null; edit.miniatura = null; pintarEditor(); }
      else if (b.dataset.wb === 'guardar') {
        var v = function (id) { return (byId(id).value || '').trim(); };
        var o = limpio({ titulo: v('wbTitulo') || undefined, descripcion: v('wbDesc') || undefined, sede: v('wbSede') || undefined, ciudad: v('wbCiudad') || undefined, color: edit.color == null ? undefined : edit.color, portada: edit.portada || undefined, miniatura: edit.miniatura || undefined });
        b.disabled = true;
        if (ext) {
          var nom = v('ixNombre'); if (!nom) { b.disabled = false; alert('El torneo necesita un nombre.'); return; }
          var datos = { nombre: nom, ciudad: v('ixCiudad'), club: v('ixClub'), fechaInicio: byId('ixIni').value, fechaFin: byId('ixFin').value, webPublica: Object.keys(o).length ? o : firebase.firestore.FieldValue.delete() };
          var nuevo = { id: t.id, ownerUid: t.ownerUid, data: Object.assign({}, t.data, datos, { webPublica: o }) };
          refT.set(datos, { merge: true }).then(function () { var c = t.data.publicoCodigo; return c ? raiz(c).set(docRaiz(nuevo)) : null; })
            .then(function () { m.remove(); if (fin) fin(); }).catch(function (er) { console.error(er); b.disabled = false; alert('No se pudo guardar. (' + (er && er.code || er) + ')'); });
          return;
        }
        guardarWeb(o).then(function () { m.remove(); mensaje = 'Web actualizada.'; render(); }).catch(function (er) { console.error(er); b.disabled = false; alert('No se pudo guardar. (' + (er && er.code || er) + ')'); });
      }
    });
    byId('wbFoto').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      redim(f, 1280, 480, .78, function (g) { if (!g) { alert('No se pudo leer esa imagen.'); return; } edit.portada = g; redim(f, 480, 220, .62, function (mi) { edit.miniatura = mi; pintarEditor(); }); });
    });
  }
  function pintarEditor() {
    var pv = byId('wbPrev'), cs = byId('wbColores'); if (!pv) return;
    var par = PAL[edit.color == null ? 0 : edit.color];
    pv.style.backgroundImage = edit.portada ? 'url(' + edit.portada + ')' : 'linear-gradient(135deg,' + par[0] + ',' + par[1] + ')';
    cs.innerHTML = PAL.map(function (c, i) { return '<button type="button" data-wbc="' + i + '" style="width:32px;height:32px;border-radius:50%;border:3px solid ' + (edit.color === i ? 'var(--ink)' : '#fff') + ';box-shadow:0 0 0 1px var(--border);background:linear-gradient(135deg,' + c[0] + ',' + c[1] + ');cursor:pointer;"></button>'; }).join('');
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
    cambio: cambio,
    guardarWeb: guardarWeb,
    editarTorneo: function (t, ref, fin) { abrirEditor(t, ref, fin); }
  };
})();
