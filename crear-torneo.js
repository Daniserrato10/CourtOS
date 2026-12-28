// Crear torneo en 4 pantallas: datos, tarifas, categorías y precios, pago. Nada se guarda hasta "Crear torneo".
(function () {
  'use strict';
  var paso = 1, tarifas, cats, pago, sig = 0;
  function byId(x) { return document.getElementById(x); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { return parseInt(String(v || '').replace(/\D/g, ''), 10) || 0; }
  function miles(v) { var n = num(v); return n ? n.toLocaleString('es-CO') : ''; }
  function nuevoId() { sig++; return 't' + Date.now().toString(36) + sig; }
  var NOMBRES = { PADEL: ['Tercera', 'Cuarta', 'Quinta'], TENIS: ['Primera', 'Segunda', 'Tercera'] };
  function deporte() { var e = byId('nt_deporte'); return (e && e.value) || 'PADEL'; }

  function reiniciar() {
    paso = 1; tarifas = [{ id: 'regular', nombre: 'Regular' }]; cats = null; pago = { datos: '', minimo: '100.000', limite: '', qr: '', activo: false };
    pintar();
  }
  function asegurarCats() { if (!cats) cats = NOMBRES[deporte()].map(function (n) { return { nombre: n, precios: {} }; }); }

  function htmlTarifas() {
    return '<div class="wzt-lista">' + tarifas.map(function (t, k) {
      return '<div class="wzt-fila"><input data-wzt-tar="' + k + '" value="' + esc(t.nombre) + '" placeholder="Ej: Preventa con camiseta">' + (k ? '<button type="button" class="btn" data-wzt="del-tar" data-k="' + k + '" aria-label="Quitar tarifa">✕</button>' : '') + '</div>';
    }).join('') + '</div><div><button type="button" class="btn" data-wzt="add-tar">+ Agregar tarifa</button></div>';
  }
  function htmlPrecios() {
    asegurarCats();
    return '<div class="wzt-tabla"><table><tr><th>Categoría</th>' + tarifas.map(function (t) { return '<th>' + esc(t.nombre || 'Tarifa') + '</th>'; }).join('') + '<th></th></tr>' + cats.map(function (c, i) {
      return '<tr><td><input data-wzt-cat="' + i + '" value="' + esc(c.nombre) + '" placeholder="Categoría"></td>' + tarifas.map(function (t) {
        return '<td><input data-wzt-precio="' + i + '" data-t="' + esc(t.id) + '" inputmode="numeric" value="' + esc(miles(c.precios[t.id])) + '" placeholder="0"></td>';
      }).join('') + '<td><button type="button" class="btn" data-wzt="del-cat" data-k="' + i + '" aria-label="Quitar categoría">✕</button></td></tr>';
    }).join('') + '</table></div><div><button type="button" class="btn" data-wzt="add-cat">+ Agregar categoría</button></div>';
  }
  function htmlPago() {
    return '<div class="formgrid"><div class="field"><label>Datos de pago</label><input data-wzt-pago="datos" value="' + esc(pago.datos) + '" placeholder="Nequi, Bre-B o cuenta"></div>' +
      '<div class="field"><label>Abono mínimo por pareja</label><input data-wzt-pago="minimo" inputmode="numeric" value="' + esc(pago.minimo) + '"></div>' +
      '<div class="field"><label>Saldo hasta</label><input data-wzt-pago="limite" type="date" value="' + esc(pago.limite) + '"></div></div>' +
      '<div style="display:flex;gap:10px;align-items:center;"><label class="btn">' + (pago.qr ? 'Cambiar QR' : 'Subir QR') + '<input data-wzt-qr type="file" accept="image/*" hidden></label>' + (pago.qr ? '<img alt="QR de pago" src="' + pago.qr + '" style="width:64px;height:64px;object-fit:contain;border:1px solid var(--border);border-radius:8px;">' : '') + '</div>' +
      '<label class="wzt-chk"><input type="checkbox" data-wzt-pago="activo"' + (pago.activo ? ' checked' : '') + '> Recibir inscripciones en línea</label>';
  }
  var TITULOS = ['', 'Datos del torneo', 'Tarifas', 'Categorías y precios', 'Pago'];
  function pintar() {
    var cab = byId('wztCab'); if (!cab) return;
    cab.innerHTML = '<div class="wzt-barra">' + [1, 2, 3, 4].map(function (k) { return '<i' + (k <= paso ? ' class="on"' : '') + '></i>'; }).join('') + '</div><div class="wzt-n">Paso ' + paso + ' de 4</div><div class="panel-title">' + TITULOS[paso] + '</div>';
    byId('wztPaso1').style.display = paso === 1 ? '' : 'none';
    var c = byId('wztCuerpo'); c.style.display = paso === 1 ? 'none' : 'flex';
    c.innerHTML = paso === 2 ? htmlTarifas() : paso === 3 ? htmlPrecios() : paso === 4 ? htmlPago() : '';
    byId('wztAtras').style.display = paso > 1 ? '' : 'none';
    byId('wztSig').style.display = paso < 4 ? '' : 'none';
    byId('btnCrearTorneo').style.display = paso === 4 ? '' : 'none';
  }
  function ir(n) {
    if (n > paso) {
      if (paso === 1 && !byId('nt_nombre').value.trim()) { alert('Escribe un nombre para el torneo.'); return; }
      if (paso === 2) {
        var nombres = tarifas.map(function (t) { return t.nombre.trim().toLowerCase(); });
        if (nombres.some(function (x) { return !x; })) { alert('Ponle nombre a cada tarifa.'); return; }
        if (nombres.some(function (x, k) { return nombres.indexOf(x) !== k; })) { alert('Hay dos tarifas con el mismo nombre.'); return; }
      }
    }
    paso = Math.max(1, Math.min(4, n)); pintar();
  }
  function click(e) {
    var b = e.target.closest('[data-wzt]'); if (!b) return; var a = b.dataset.wzt, k = +b.dataset.k;
    if (a === 'sig') return ir(paso + 1);
    if (a === 'atras') return ir(paso - 1);
    if (a === 'add-tar') tarifas.push({ id: nuevoId(), nombre: '' });
    else if (a === 'del-tar') tarifas.splice(k, 1);
    else if (a === 'add-cat') cats.push({ nombre: '', precios: {} });
    else if (a === 'del-cat') cats.splice(k, 1);
    pintar();
  }
  function entrada(e) {
    var d = e.target.dataset;
    if (d.wztTar != null) tarifas[+d.wztTar].nombre = e.target.value;
    else if (d.wztCat != null) cats[+d.wztCat].nombre = e.target.value;
    else if (d.wztPrecio != null) cats[+d.wztPrecio].precios[d.t] = num(e.target.value);
    else if (d.wztPago) pago[d.wztPago] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  }
  function cambio(e) {
    if (e.target.id === 'nt_deporte') { cats = null; return; }
    if (e.target.dataset.wztPrecio != null) { e.target.value = miles(e.target.value); return; }
    if (e.target.dataset.wztQr == null) return entrada(e);
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var fr = new FileReader();
    fr.onload = function () {
      var im = new Image();
      im.onload = function () {
        var k = Math.min(1, 480 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); pago.qr = c.toDataURL('image/jpeg', 0.9); pintar();
      };
      im.onerror = function () { alert('No se pudo leer la imagen.'); }; im.src = fr.result;
    };
    fr.readAsDataURL(f);
  }

  // Lo que se agrega al torneo nuevo. extra: campos del torneo; categorias: null = usar las de ejemplo.
  function resultado(modalidad) {
    var lista = tarifas.map(function (t) { return { id: t.id, nombre: t.nombre.trim() || 'Regular' }; });
    var extra = { tarifaBaseNombre: lista[0].nombre, tarifas: lista.slice(1), tarifaActiva: 'regular', tarifasActivas: lista.map(function (t) { return t.id; }) };
    if (pago.datos.trim() || pago.qr || pago.activo) extra.pagoLinea = { activo: !!pago.activo, qr: pago.qr || '', datos: pago.datos.trim(), minimo: num(pago.minimo), limite: pago.limite || '' };
    var tocadas = cats && cats.filter(function (c) { return c.nombre.trim(); });
    if (tocadas && !tocadas.length) tocadas = null;
    return {
      extra: extra,
      categorias: tocadas && tocadas.map(function (c, i) {
        var o = { id: 'cat-' + Date.now().toString(36) + i, nombre: c.nombre.trim(), orden: i + 1, valorInscripcion: c.precios.regular || 0, modalidad: modalidad === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'PAREJAS' };
        var p = {}; lista.slice(1).forEach(function (t) { if (c.precios[t.id]) p[t.id] = c.precios[t.id]; });
        if (Object.keys(p).length) o.precios = p;
        return o;
      })
    };
  }
  function iniciar() {
    var card = byId('crearTorneoCard'); if (!card || card._wzt) return; card._wzt = true;
    card.addEventListener('click', click); card.addEventListener('input', entrada); card.addEventListener('change', cambio);
    reiniciar();
  }
  window.CrearTorneo = { iniciar: iniciar, reiniciar: reiniciar, resultado: resultado, paso: function () { return paso; } };
})();
