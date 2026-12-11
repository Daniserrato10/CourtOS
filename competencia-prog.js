// Programación de Court OS: validar un horario y auto-programar. Reglas puras (sin Firebase ni pantalla).
// Un partido programado tiene canchaId, dia ("2026-12-12") y hora ("14:30"). Todo es hora local de Colombia.
(function (root) {
  'use strict';

  function aMin(t) { var p = String(t).split(':'); return (+p[0]) * 60 + (+p[1]); }
  function hhmm(min) { return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2); }
  // Minutos desde una fecha fija: sirve para comparar horarios de distintos días.
  function instante(dia, min) { var p = dia.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 60000 + min; }
  function inicioDe(m) { return m.canchaId && m.dia && m.hora ? instante(m.dia, aMin(m.hora)) : null; }
  function decidido(m) { return m.estado === 'JUGADO' || m.estado === 'WO' || m.estado === 'RETIRO' || m.estado === 'BYE'; }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  // ctx: { partidos: [..todos..], duracion, descanso, jugadores: {regId: [persona,...]}, bloqueos: {persona: [{dia,desde,hasta}]} }
  function personasDe(ctx, m) {
    var r = []; [m.regA, m.regB].forEach(function (id) { (id && ctx.jugadores[id] || []).forEach(function (p) { if (r.indexOf(p) < 0) r.push(p); }); });
    return r;
  }
  function choca(s1, e1, s2, e2) { return s1 < e2 && e1 > s2; }

  function bloqueado(ctx, personas, dia, min) {
    for (var i = 0; i < personas.length; i++) {
      var lista = (ctx.bloqueos && ctx.bloqueos[personas[i]]) || [];
      for (var k = 0; k < lista.length; k++) {
        var b = lista[k]; if (b.dia && b.dia !== dia) continue;
        if (min < aMin(b.hasta || '24:00') && min + ctx.duracion > aMin(b.desde || '00:00')) return personas[i];
      }
    }
    return null;
  }

  // Devuelve un texto con el motivo si no se puede, o null si se puede (regla igual a la del SaaS).
  function validar(ctx, m, canchaId, dia, hora) {
    if (decidido(m)) return 'Ese partido ya no se puede programar.';
    var min = aMin(hora), s = instante(dia, min), e = s + ctx.duracion;
    var personas = personasDe(ctx, m);
    var b = bloqueado(ctx, personas, dia, min);
    if (b) return 'Un jugador de este partido no está disponible a esa hora.';
    var otros = ctx.partidos.filter(function (o) { return o.id !== m.id && inicioDe(o) !== null && !decidido(o); });
    for (var i = 0; i < otros.length; i++) {
      var o = otros[i], so = inicioDe(o), eo = so + ctx.duracion;
      if (o.canchaId === canchaId && choca(s, e, so, eo)) return 'La cancha ya está ocupada a esa hora.';
    }
    for (var j = 0; j < otros.length; j++) {
      var q = otros[j], sq = inicioDe(q), eq = sq + ctx.duracion;
      if (!choca(s, e, sq, eq)) continue;
      var pq = personasDe(ctx, q);
      if (personas.some(function (p) { return pq.indexOf(p) >= 0; })) return 'Un jugador de este partido ya tiene otro partido a esa hora.';
    }
    // Orden del cuadro: tras los partidos que lo alimentan y antes del que sigue.
    var previos = ctx.partidos.filter(function (x) { return x.sigKey === m.id && inicioDe(x) !== null; });
    for (var k = 0; k < previos.length; k++) if (inicioDe(previos[k]) + ctx.duracion > s) return 'Debe empezar después de que terminen sus partidos previos.';
    var sig = m.sigKey ? ctx.partidos.filter(function (x) { return x.id === m.sigKey; })[0] : null;
    if (sig && inicioDe(sig) !== null && e > inicioDe(sig)) return 'Debe terminar antes del partido siguiente.';
    if (m.fase === 'elim' && m.ronda === 1) {
      var g = ctx.partidos.filter(function (x) { return x.categoriaId === m.categoriaId && x.fase === 'grupo' && inicioDe(x) !== null; });
      for (var a = 0; a < g.length; a++) if (inicioDe(g[a]) + ctx.duracion > s) return 'La eliminatoria debe empezar después de terminar la fase de grupos.';
    }
    if (m.fase === 'grupo') {
      var r1 = ctx.partidos.filter(function (x) { return x.categoriaId === m.categoriaId && x.fase === 'elim' && x.ronda === 1 && inicioDe(x) !== null; });
      for (var c = 0; c < r1.length; c++) if (inicioDe(r1[c]) < e) return 'Un partido de grupo no puede terminar después de empezar la eliminatoria.';
    }
    return null;
  }

  // o: { partidos, alcance (categoriaId|null), canchas:[id], dias:[...], inicio, fin, paso, duracion, descanso, jugadores, bloqueos, orden:{catId:n} }
  function autoprogramar(o) {
    var dur = o.duracion, rest = o.descanso, ini = aMin(o.inicio), fin = aMin(o.fin);
    var inicios = {}, cancha = {}, persona = {};
    function ocupar(m, court, s) {
      inicios[m.id] = s; (cancha[court] = cancha[court] || []).push({ s: s, e: s + dur });
      personasDe(o, m).forEach(function (p) { (persona[p] = persona[p] || []).push({ s: s, e: s + dur }); });
    }
    o.partidos.forEach(function (m) { var s = inicioDe(m); if (s !== null && !decidido(m)) ocupar(m, m.canchaId, s); });
    var cola = o.partidos.filter(function (m) { return m.estado === 'PENDIENTE' && inicioDe(m) === null && (!o.alcance || m.categoriaId === o.alcance); }).map(function (m) { return { m: m, k: 0 }; });
    var fasePeso = function (m) { return m.fase === 'grupo' ? 0 : 1; };
    var contador = {};
    cola.sort(function (a, b) { return fasePeso(a.m) - fasePeso(b.m) || a.m.ronda - b.m.ronda || String(a.m.grupo || '').localeCompare(String(b.m.grupo || '')) || a.m.pos - b.m.pos; })
      .forEach(function (x) { var c = x.m.categoriaId + '|' + x.m.fase + '|' + x.m.ronda; x.k = contador[c] || 0; contador[c] = x.k + 1; });
    cola.sort(function (a, b) { return fasePeso(a.m) - fasePeso(b.m) || a.m.ronda - b.m.ronda || a.k - b.k || ((o.orden[a.m.categoriaId] || 0) - (o.orden[b.m.categoriaId] || 0)); });
    var termina = function (id) { return inicios[id] !== undefined ? inicios[id] + dur : null; };
    function despuesDe(m) {
      var tope = 0, previos = o.partidos.filter(function (x) { return x.sigKey === m.id && x.estado !== 'BYE'; });
      if (m.fase === 'elim' && m.ronda === 1) previos = previos.concat(o.partidos.filter(function (x) { return x.categoriaId === m.categoriaId && x.fase === 'grupo'; }));
      for (var i = 0; i < previos.length; i++) {
        var p = previos[i]; if (decidido(p) && inicios[p.id] === undefined) continue;
        var e = termina(p.id); if (e === null) return null; tope = Math.max(tope, e + rest);
      }
      return tope;
    }
    function libre(lista, s, margen) { return !(lista || []).some(function (x) { return s < x.e + margen && s + dur + margen > x.s; }); }
    var colocados = [], pend = {}; cola.forEach(function (x) { pend[x.m.id] = true; });
    var restantes = cola.length;
    for (var d = 0; d < o.dias.length && restantes; d++) {
      var dia = o.dias[d];
      for (var t = ini; t + dur <= fin && restantes; t += o.paso) {
        var s = instante(dia, t);
        for (var c = 0; c < o.canchas.length; c++) {
          var court = o.canchas[c]; if (!libre(cancha[court], s, 0)) continue;
          var elegido = null;
          for (var i = 0; i < cola.length && !elegido; i++) {
            var m = cola[i].m; if (!pend[m.id]) continue;
            var despues = despuesDe(m); if (despues === null || s < despues) continue;
            var ps = personasDe(o, m), ok = true;
            for (var p = 0; p < ps.length && ok; p++) if (!libre(persona[ps[p]], s, rest)) ok = false;
            if (ok && bloqueado(o, ps, dia, t)) ok = false;
            if (ok) elegido = m;
          }
          if (!elegido) continue;
          ocupar(elegido, court, s); delete pend[elegido.id]; restantes--;
          colocados.push({ id: elegido.id, canchaId: court, dia: dia, hora: hhmm(t) });
        }
      }
    }
    return { colocados: colocados, sinLugar: Object.keys(pend) };
  }

  var API = { aMin: aMin, hhmm: hhmm, instante: instante, inicioDe: inicioDe, norm: norm, validar: validar, autoprogramar: autoprogramar, personasDe: personasDe };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CompetenciaProg = API;
})(typeof window !== 'undefined' ? window : globalThis);
