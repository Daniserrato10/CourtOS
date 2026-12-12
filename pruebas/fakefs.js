// Firestore de mentira, en memoria y con rutas anidadas (documentos y subcolecciones), que avisa solo a quien escucha lo que cambió.
// Como el real: rechaza listas dentro de listas y valores undefined.
const clon = x => JSON.parse(JSON.stringify(x));
function revisar(v, p) {
  if (v === undefined) throw new Error('undefined en ' + p);
  if (Array.isArray(v)) v.forEach(x => { if (Array.isArray(x)) throw new Error('lista anidada en ' + p); revisar(x, p); });
  else if (v && typeof v === 'object' && !v.__borrar) Object.keys(v).forEach(k => revisar(v[k], p + '.' + k));
}
function crear() {
  const DB = {}, ESC = {}; let seq = 0;
  const snap = p => ({ docs: Object.keys(DB[p] || {}).map(id => docref(p, id, true)) });
  const avisar = (p, id) => { (ESC[p] || []).forEach(cb => cb(snap(p))); (ESC['doc:' + p + '/' + id] || []).forEach(cb => cb(docsnap(p, id))); };
  const docsnap = (p, id) => ({ id, exists: !!(DB[p] && DB[p][id]), data: () => clon((DB[p] || {})[id]), ref: docref(p, id) });
  function aplicar(p, id, d, merge) {
    const o = (DB[p] = DB[p] || {});
    if (merge) { o[id] = o[id] || {}; Object.keys(d).forEach(k => { const ps = k.split('.'); let c = o[id]; for (let i = 0; i < ps.length - 1; i++) c = (c[ps[i]] = c[ps[i]] || {}); const u = ps[ps.length - 1]; if (d[k] && d[k].__borrar) delete c[u]; else c[u] = clon(d[k]); }); } else o[id] = clon(d);
  }
  function docref(p, id, ya) {
    const r = { id, _p: p, path: p + '/' + id,
      set: d => { revisar(d, p); aplicar(p, id, d, false); avisar(p, id); return Promise.resolve(); },
      update: d => { revisar(d, p); if (!(DB[p] && DB[p][id])) return Promise.reject(Object.assign(new Error('not-found'), { code: 'not-found' })); aplicar(p, id, d, true); avisar(p, id); return Promise.resolve(); },
      delete: () => { if (DB[p]) delete DB[p][id]; avisar(p, id); return Promise.resolve(); },
      get: () => Promise.resolve(docsnap(p, id)),
      onSnapshot: cb => { const k = 'doc:' + p + '/' + id; (ESC[k] = ESC[k] || []).push(cb); cb(docsnap(p, id)); return () => { ESC[k] = ESC[k].filter(x => x !== cb); }; },
      collection: n => colec(p + '/' + id + '/' + n),
      data: () => clon(DB[p][id]) };
    r.ref = r;
    return r;
  }
  function colec(p, fil) {
    fil = fil || [];
    const vista = () => { const q = snap(p); q.docs = q.docs.filter(d => fil.every(([c, v]) => d.data()[c] === v)); return q; };
    return { _p: p, doc: id => docref(p, id || 'd' + (++seq)), add: d => { const r = docref(p, 'd' + (++seq)); return r.set(d).then(() => r); }, get: () => Promise.resolve(vista()),
      where: (c, op, v) => colec(p, fil.concat([[c, v]])),
      onSnapshot: cb => { const f = () => cb(vista()); f.cb = cb; (ESC[p] = ESC[p] || []).push(f); f(); return () => { ESC[p] = ESC[p].filter(x => x !== f); }; } };
  }
  const fs = { collection: p => colec(p), batch: () => { const ops = [], tocados = [];
    const marca = r => tocados.push([r._p, r.id]);
    return { set: (r, d) => { revisar(d, r._p); marca(r); ops.push(() => aplicar(r._p, r.id, d, false)); }, update: (r, d) => { revisar(d, r._p); marca(r); ops.push(() => aplicar(r._p, r.id, d, true)); }, delete: r => { marca(r); ops.push(() => { if (DB[r._p]) delete DB[r._p][r.id]; }); },
      commit: () => { ops.forEach(o => o()); const vistos = {}; tocados.forEach(([p, id]) => { avisar(p, id); }); return Promise.resolve(); } }; } };
  const firestore = () => fs; firestore.FieldValue = { delete: () => ({ __borrar: true }) };
  const firebase = { firestore }; firebase.initializeApp = () => ({ firestore, auth: () => firebase.auth && firebase.auth() });
  return { DB, firebase, fs };
}
module.exports = { crear };
