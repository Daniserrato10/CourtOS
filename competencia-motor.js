// Motor de cuadros de Court OS: reglas puras (sin Firebase ni pantalla), para poder probarlas solas.
// Estados de un partido: PENDIENTE, JUGADO, WO, RETIRO, BYE.
(function (root) {
  'use strict';

  function potenciaDe2(n) { var p = 1; while (p < n) p *= 2; return p; }
  function ordenBracket(n) { var o = [1]; while (o.length < n) { var m = o.length * 2; var s = []; o.forEach(function (x) { s.push(x, m + 1 - x); }); o = s; } return o; }
  function decidido(m) { return m.estado === 'JUGADO' || m.estado === 'WO' || m.estado === 'RETIRO'; }

  // ---- Clasificación de un grupo (ganados, dif. de sets, dif. de games, enfrentamiento directo) ----
  function clasificar(entradas, partidos) {
    var f = {}; entradas.forEach(function (e) { f[e.id] = { id: e.id, orden: e.orden, pj: 0, g: 0, p: 0, setsF: 0, setsC: 0, gamesF: 0, gamesC: 0, posicion: 0, empate: false }; });
    var dec = partidos.filter(function (m) { return decidido(m) && m.regA && m.regB && m.ganador && f[m.regA] && f[m.regB]; });
    dec.forEach(function (m) {
      var a = f[m.regA], b = f[m.regB]; a.pj++; b.pj++;
      if (m.ganador === a.id) { a.g++; b.p++; } else { b.g++; a.p++; }
      if (!(m.sets || []).length && m.resumen) { a.setsF += m.resumen[0]; a.setsC += m.resumen[1]; b.setsF += m.resumen[1]; b.setsC += m.resumen[0]; }
      (m.sets || []).forEach(function (s) {
        var x = s[0], y = s[1]; if (!s[2]) { a.gamesF += x; a.gamesC += y; b.gamesF += y; b.gamesC += x; }
        if (x > y) { a.setsF++; b.setsC++; } else { b.setsF++; a.setsC++; }
      });
    });
    var base = function (r) { return [r.g, r.setsF - r.setsC, r.gamesF - r.gamesC]; };
    var cmp = function (x, y) { for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; };
    var lista = Object.keys(f).map(function (k) { return f[k]; }).sort(function (a, b) { return cmp(base(a), base(b)) || a.orden - b.orden; });
    var i = 0;
    while (i < lista.length) {
      var j = i + 1;
      while (j < lista.length && cmp(base(lista[i]), base(lista[j])) === 0) j++;
      if (j - i > 1) {
        var ids = {}; lista.slice(i, j).forEach(function (r) { ids[r.id] = [0, 0, 0]; });
        dec.forEach(function (m) {
          if (!ids[m.regA] || !ids[m.regB]) return;
          ids[m.ganador][0]++;
          if (!(m.sets || []).length && m.resumen) { var A0 = ids[m.regA], B0 = ids[m.regB]; A0[1] += m.resumen[0] - m.resumen[1]; B0[1] += m.resumen[1] - m.resumen[0]; }
          (m.sets || []).forEach(function (s) {
            var A = ids[m.regA], B = ids[m.regB], x = s[0], y = s[1];
            A[1] += x > y ? 1 : -1; B[1] += x > y ? -1 : 1; A[2] += x - y; B[2] += y - x;
          });
        });
        var grupo = lista.slice(i, j).sort(function (a, b) { return cmp(ids[a.id], ids[b.id]) || a.orden - b.orden; });
        for (var k = 0; k < grupo.length - 1; k++) if (cmp(ids[grupo[k].id], ids[grupo[k + 1].id]) === 0) { grupo[k].empate = true; grupo[k + 1].empate = true; }
        Array.prototype.splice.apply(lista, [i, j - i].concat(grupo));
      }
      i = j;
    }
    lista.forEach(function (r, k) { r.posicion = k + 1; });
    return lista;
  }

  // ---- Orden de las parejas que clasifican, según el modo de la eliminatoria ----
  // porGrupo: [[{id}, ...], ...] (ya ordenadas dentro de cada grupo). Devuelve ids por cabeza de serie (puesto 1, 2, ...).
  function ordenarClasificados(modo, porGrupo, avanzan, tamano) {
    var grupos = porGrupo.length, q = grupos * avanzan, seeded = [];
    for (var r = 0; r < avanzan; r++) porGrupo.forEach(function (g) { if (g[r]) seeded.push(g[r].id); });
    var potencia = q > 0 && (q & (q - 1)) === 0;
    if (modo !== 'cross' || avanzan !== 2 || grupos % 2 !== 0 || !potencia || tamano !== q) return seeded;
    var pares = [];
    for (var i = 0; i < grupos; i += 2) { pares.push([porGrupo[i][0].id, porGrupo[i + 1][1].id]); pares.push([porGrupo[i + 1][0].id, porGrupo[i][1].id]); }
    var lugar = ordenBracket(pares.length), cuadro = ordenBracket(tamano), out = new Array(q);
    lugar.forEach(function (pos, idx) { var par = pares[pos - 1]; out[cuadro[idx * 2] - 1] = par[0]; out[cuadro[idx * 2 + 1] - 1] = par[1]; });
    return out;
  }
  // El modo "llaves" solo se puede aplicar con grupos pares, 2 clasificados por grupo y llave completa.
  function modoAplicable(modo, grupos, avanzan) {
    var q = grupos * avanzan;
    return modo === 'cross' && avanzan === 2 && grupos % 2 === 0 && (q & (q - 1)) === 0;
  }

  // ---- Construcción del cuadro ----
  // regs: ids de inscripción en orden de cabeza de serie. Devuelve { tamano, grupos:[{label, regs}], partidos:[...] } con claves temporales.
  function construir(op) {
    var partidos = [], grupos = [], n = op.regs.length;
    if (op.formato === 'GRUPOS') {
      var G = op.grupos, avanzan = op.avanzan;
      for (var g = 0; g < G; g++) grupos.push({ label: String.fromCharCode(65 + g), regs: [] });
      op.regs.forEach(function (id, i) { var fila = Math.floor(i / G), col = i % G; grupos[fila % 2 === 0 ? col : G - 1 - col].regs.push(id); });
      grupos.forEach(function (gr) {
        for (var a = 0; a < gr.regs.length; a++) for (var b = a + 1; b < gr.regs.length; b++)
          partidos.push({ key: 'g' + gr.label + a + '_' + b, fase: 'grupo', grupo: gr.label, ronda: 1, pos: partidos.length + 1, regA: gr.regs[a], regB: gr.regs[b], estado: 'PENDIENTE' });
      });
      var q = G * avanzan, N = potenciaDe2(Math.max(q, 2)), modo = modoAplicable(op.modo, G, avanzan) ? 'cross' : 'seeded';
      armarEliminatoria(partidos, N, q, function (seed) { return etiquetaSemilla(modo, G, avanzan, N, seed); }, null);
      return { tamano: N, grupos: grupos, partidos: partidos, modoReal: modo, clasifican: q };
    }
    var T = potenciaDe2(Math.max(n, 2));
    armarEliminatoria(partidos, T, n, null, op.regs);
    return { tamano: T, grupos: [], partidos: partidos, modoReal: 'seeded', clasifican: n };
  }

  // Etiqueta de cada cabeza de serie mientras no terminen los grupos (por ejemplo "1.º Grupo A").
  function etiquetaSemilla(modo, G, avanzan, N, seed) {
    var q = G * avanzan, puestos = [];
    if (modo === 'cross') {
      var pares = [];
      for (var i = 0; i < G; i += 2) { pares.push([[i, 0], [i + 1, 1]]); pares.push([[i + 1, 0], [i, 1]]); }
      var lugar = ordenBracket(pares.length), cuadro = ordenBracket(N), out = new Array(q);
      lugar.forEach(function (pos, idx) { out[cuadro[idx * 2] - 1] = pares[pos - 1][0]; out[cuadro[idx * 2 + 1] - 1] = pares[pos - 1][1]; });
      puestos = out;
    } else {
      for (var r = 0; r < avanzan; r++) for (var g = 0; g < G; g++) puestos.push([g, r]);
    }
    var p = puestos[seed - 1]; if (!p) return null;
    return (p[1] + 1) + '.º Grupo ' + String.fromCharCode(65 + p[0]);
  }

  function armarEliminatoria(partidos, N, q, etiquetaDe, regs) {
    var rondas = Math.log2(N), orden = ordenBracket(N), crear = [];
    for (var r = 1; r <= rondas; r++) {
      var cuantos = N / Math.pow(2, r);
      for (var p = 1; p <= cuantos; p++) crear.push({ key: 'k' + r + '_' + p, fase: 'elim', grupo: null, ronda: r, pos: p, regA: null, regB: null, etiquetaA: null, etiquetaB: null, estado: 'PENDIENTE',
        sigKey: r < rondas ? 'k' + (r + 1) + '_' + Math.ceil(p / 2) : null, sigLado: p % 2 === 1 ? 'A' : 'B', totalRondas: rondas });
    }
    crear.forEach(function (m) {
      if (m.ronda !== 1) return;
      var sa = orden[(m.pos - 1) * 2], sb = orden[(m.pos - 1) * 2 + 1];
      [['A', sa], ['B', sb]].forEach(function (par) {
        var lado = par[0], seed = par[1];
        if (seed > q) { m['bye' + lado] = true; return; }
        if (regs) m['reg' + lado] = regs[seed - 1]; else { m['etiqueta' + lado] = etiquetaDe(seed); m['origen' + lado] = m['etiqueta' + lado]; }
      });
    });
    crear.forEach(function (m) { partidos.push(m); });
  }

  // ---- Resolver byes: la pareja que no tiene rival pasa sola a la siguiente ronda ----
  function resolverByes(mapa, retirados) {
    var cambios = {};
    Object.keys(mapa).forEach(function (k) {
      var m = mapa[k];
      if (m.fase !== 'elim' || m.ronda !== 1 || m.estado !== 'PENDIENTE') return;
      var solo = m.byeA && !m.byeB ? 'B' : m.byeB && !m.byeA ? 'A' : null;
      if (!solo || !m['reg' + solo]) return;
      m.estado = 'BYE'; m.ganador = m['reg' + solo]; cambios[m.id || m.key] = true;
      subirGanador(mapa, m, m.ganador, cambios, retirados);
    });
    return cambios;
  }

  function porClave(mapa, clave) { return mapa[clave] || null; }
  function subirGanador(mapa, m, regId, cambios, retirados) {
    if (!m.sigKey) return;
    var s = porClave(mapa, m.sigKey); if (!s) return;
    s['reg' + m.sigLado] = regId; s['etiqueta' + m.sigLado] = null; cambios[s.id || s.key] = true;
    // Si la pareja que llega se retiró antes, su rival gana por W.O.
    autoWO(mapa, s, cambios, retirados);
  }
  function autoWO(mapa, s, cambios, retirados) {
    if (!retirados || s.estado !== 'PENDIENTE' || !s.regA || !s.regB) return;
    var rA = retirados[s.regA], rB = retirados[s.regB];
    if (rA && rB) return;
    if (rA || rB) cerrar(mapa, s, 'WO', [], rA ? s.regB : s.regA, cambios, retirados);
  }

  function cerrar(mapa, m, estado, sets, ganador, cambios, retirados) {
    m.estado = estado; m.sets = sets; m.ganador = ganador; cambios[m.id || m.key] = true;
    subirGanador(mapa, m, ganador, cambios, retirados);
  }

  // ---- Resultado de un partido ----
  function ganadorPorSets(m, sets) {
    var a = 0, b = 0; sets.forEach(function (s) { if (s[0] > s[1]) a++; else if (s[1] > s[0]) b++; });
    if (a === b) return null; return a > b ? m.regA : m.regB;
  }
  // ---- Marcador: reglas del partido ----
  // reglas = { mejorDe: 1 | 3 | 5, decisivo: 'set' | 'supertb' }. El set decisivo solo se juega si hay empate en sets.
  // sets = [[a, b], ...]. Devuelve { error } | { sets (con marca de súper tie-break), ganadorLado, pendiente }.
  function evaluarSets(sets, reglas) {
    var N = reglas.mejorDe || 3, W = Math.ceil(N / 2), a = 0, b = 0, out = [];
    for (var i = 0; i < sets.length; i++) {
      if (a === W || b === W) return { error: 'El partido ya estaba decidido antes del set ' + (i + 1) + '.' };
      if (i >= N) return { error: 'Son máximo ' + N + ' sets.' };
      var x = sets[i][0], y = sets[i][1], hi = Math.max(x, y), lo = Math.min(x, y);
      if (!(x >= 0 && y >= 0) || x !== Math.floor(x) || y !== Math.floor(y)) return { error: 'Marcador inválido en el set ' + (i + 1) + '.' };
      var dec = N > 1 && i === N - 1, tb = dec && reglas.decisivo !== 'set';
      if (tb) { if (!(hi >= 10 && hi - lo >= 2)) return { error: 'El súper tie-break se juega a 10 con diferencia de 2.' }; }
      else {
        var ok = (hi === 6 && lo <= 4) || (hi === 7 && (lo === 5 || lo === 6)) || (dec && hi > 7 && hi - lo === 2);
        if (!ok) return { error: 'Set ' + (i + 1) + ' inválido: debe terminar 6-0 a 6-4, 7-5 o 7-6.' };
      }
      if (x > y) a++; else b++;
      out.push(tb ? [x, y, 1] : [x, y]);
    }
    return { sets: out, ganadorLado: a === W ? 'A' : b === W ? 'B' : null, pendiente: a < W && b < W, setsA: a, setsB: b };
  }

  // Devuelve { error } o { cambios }. Modifica "mapa" (copia de trabajo).
  function aplicarResultado(mapa, id, res, retirados) {
    var m = mapa[id]; if (!m) return { error: 'No se encontró el partido.' };
    if (!m.regA || !m.regB) return { error: 'Todavía faltan las parejas de este partido.' };
    var ganador, resumen = null, estado = res.tipo === 'walkover' ? 'WO' : res.tipo === 'retiro' ? 'RETIRO' : 'JUGADO', sets = res.sets || [];
    if (estado === 'JUGADO') {
      if (!sets.length && !(res.reglas && res.setsGanados)) return { error: 'Escribe el marcador.' };
      if (res.reglas) {
        var sg = res.setsGanados, W = Math.ceil((res.reglas.mejorDe || 3) / 2);
        if (sets.length) {
          var ev = evaluarSets(sets, res.reglas);
          if (ev.error) return { error: ev.error };
          if (ev.pendiente) return { error: 'Falta completar el marcador: nadie ha ganado todavía.' };
          if (sg && (ev.setsA !== sg.a || ev.setsB !== sg.b)) return { error: 'Los games dicen ' + ev.setsA + '-' + ev.setsB + ' en sets, pero marcaste ' + sg.a + '-' + sg.b + '.' };
          sets = ev.sets; ganador = ev.ganadorLado === 'A' ? m.regA : m.regB; resumen = null;
        } else {
          if (!sg || !((sg.a === W && sg.b >= 0 && sg.b < W) || (sg.b === W && sg.a >= 0 && sg.a < W))) return { error: 'Para ganar hay que ganar ' + W + ' set' + (W > 1 ? 's' : '') + '.' };
          ganador = sg.a === W ? m.regA : m.regB; resumen = [sg.a, sg.b];
        }
      } else {
        for (var i = 0; i < sets.length; i++) if (sets[i][0] === sets[i][1]) return { error: 'Un set no puede quedar empatado.' };
        ganador = ganadorPorSets(m, sets); if (!ganador) return { error: 'El marcador queda empatado: falta un set.' };
      }
    } else {
      ganador = res.ganador; if (ganador !== m.regA && ganador !== m.regB) return { error: 'Elige quién gana.' };
    }
    // Corregir un partido ya jugado solo si no cambia quién avanza o si el siguiente aún no se juega.
    if (decidido(m) && m.sigKey) {
      var s = mapa[m.sigKey];
      if (s && decidido(s) && m.ganador !== ganador) return { error: 'No se puede cambiar el ganador: el partido siguiente ya se jugó.' };
    }
    var cambios = {};
    if (decidido(m) && m.ganador !== ganador) quitarDeLaSiguiente(mapa, m, cambios);
    cerrar(mapa, m, estado, sets, ganador, cambios, retirados); m.resumen = resumen;
    return { cambios: cambios };
  }
  function quitarDeLaSiguiente(mapa, m, cambios) {
    if (!m.sigKey) return; var s = mapa[m.sigKey]; if (!s) return;
    s['reg' + m.sigLado] = null; cambios[s.id || s.key] = true;
  }

  // ---- Retiro de una pareja sin regenerar nada ----
  // retirados: { regId: true } (incluye la pareja que se retira ahora).
  function retirarPareja(mapa, regId, retirados) {
    var cambios = {}; var lista = Object.keys(mapa).map(function (k) { return mapa[k]; });
    lista.sort(function (a, b) { return a.ronda - b.ronda; });
    lista.forEach(function (m) {
      if (m.estado !== 'PENDIENTE') return;
      if (m.regA === regId && m.regB) cerrar(mapa, m, 'WO', [], m.regB, cambios, retirados);
      else if (m.regB === regId && m.regA) cerrar(mapa, m, 'WO', [], m.regA, cambios, retirados);
    });
    return cambios;
  }

  // ---- Cierre de grupos: devuelve { error } o { clasificados } (ids por cabeza de serie) ----
  function cerrarGrupos(cuadro, partidosGrupo) {
    if (partidosGrupo.some(function (m) { return !decidido(m) && m.estado !== 'BYE'; })) return { espera: true };
    var porGrupo = cuadro.grupos.map(function (g) {
      return clasificar(g.regs.filter(function (id) { return !/^bye_/.test(id); }).map(function (id, i) { return { id: id, orden: i }; }), partidosGrupo.filter(function (m) { return m.grupo === g.label; }));
    });
    if (porGrupo.some(function (g) { return g.some(function (f) { return f.posicion <= cuadro.avanzan && f.empate; }); }))
      return { error: 'Hay un empate sin resolver entre parejas que clasifican: define el orden a mano.' };
    return { clasificados: ordenarClasificados(cuadro.modoReal, porGrupo, cuadro.avanzan, cuadro.tamano), tablas: porGrupo };
  }
  // Mete las parejas clasificadas en la primera ronda de la eliminatoria.
  function poblarEliminatoria(mapa, clasificados, retirados) {
    var N = 0; Object.keys(mapa).forEach(function (k) { if (mapa[k].fase === 'elim') N = Math.max(N, mapa[k].ronda === 1 ? mapa[k].pos * 2 : 0); });
    var orden = ordenBracket(N), cambios = {};
    Object.keys(mapa).forEach(function (k) {
      var m = mapa[k]; if (m.fase !== 'elim' || m.ronda !== 1) return;
      var sa = orden[(m.pos - 1) * 2], sb = orden[(m.pos - 1) * 2 + 1];
      if (!m.byeA) { m.regA = clasificados[sa - 1] || null; m.etiquetaA = null; }
      if (!m.byeB) { m.regB = clasificados[sb - 1] || null; m.etiquetaB = null; }
      cambios[m.id || m.key] = true;
    });
    var extra = resolverByes(mapa, retirados);
    Object.keys(mapa).forEach(function (k) { if (mapa[k].fase === 'elim') autoWO(mapa, mapa[k], cambios, retirados); });
    Object.keys(extra).forEach(function (k) { cambios[k] = true; });
    return cambios;
  }

  // ---- Posiciones finales: salen apenas se juega la final ----
  function posiciones(partidos) {
    var real = function (id) { return !!id && !/^(bye|pend)_/.test(id); };
    var elim = partidos.filter(function (m) { return m.fase === 'elim' && m.estado !== 'BYE'; });
    var total = 0; elim.forEach(function (m) { total = Math.max(total, m.totalRondas || m.ronda || 0); });
    var final = elim.filter(function (m) { return m.ronda === total; })[0];
    if (!final || !decidido(final) || !real(final.ganador)) return null;
    var r = [], ya = {};
    var dar = function (id, puesto, titulo) { if (real(id) && !ya[id]) { ya[id] = 1; r.push({ id: id, puesto: puesto, titulo: titulo }); } };
    dar(final.ganador, 1, 'Campeón'); dar(final.ganador === final.regA ? final.regB : final.regA, 2, 'Finalista');
    elim.slice().sort(function (a, b) { return b.ronda - a.ronda || a.pos - b.pos; }).forEach(function (m) {
      var f = total - m.ronda; if (!f || !decidido(m)) return;
      dar(m.ganador === m.regA ? m.regB : m.regA, Math.pow(2, f) + 1, f === 1 ? 'Semifinal' : f === 2 ? 'Cuartos' : f === 3 ? 'Octavos' : 'Ronda ' + m.ronda);
    });
    partidos.filter(function (m) { return m.fase === 'grupo'; }).forEach(function (m) { [m.regA, m.regB].forEach(function (id) { dar(id, Math.pow(2, total) + 1, 'Fase de grupos'); }); });
    return r;
  }

  var API = { posiciones: posiciones, ordenBracket: ordenBracket, potenciaDe2: potenciaDe2, clasificar: clasificar, ordenarClasificados: ordenarClasificados, modoAplicable: modoAplicable,
    construir: construir, resolverByes: resolverByes, aplicarResultado: aplicarResultado, retirarPareja: retirarPareja, cerrarGrupos: cerrarGrupos,
    poblarEliminatoria: poblarEliminatoria, decidido: decidido, evaluarSets: evaluarSets};
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CompetenciaMotor = API;
})(typeof window !== 'undefined' ? window : globalThis);
