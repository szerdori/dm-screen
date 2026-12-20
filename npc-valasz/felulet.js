// NPC válasz – felület: a Kapu (az egyetlen hely, ami a platformot hívja) és az indulás.
// Sima <script>; a logika.js (window.NpcLogika) után töltődik. A rajzolás és az események a 2. lépésben jönnek.
'use strict';

// ---------- Kapu ----------
// Valódi platformon: Kapu.sample / Kapu.db / Kapu.fajlok = await claude.use('sample' | 'db' | 'files').
// CSONK: a platformhívások részletei (nevek, aláírások) még nincsenek átadva, ezért a valódi bekötés a 2. lépésben készül.
function valodiKapu() {
  const nincs = () => { throw new Error('A platform bekötése még nincs kész.'); };
  const sample = (...a) => nincs(a);
  sample.json = (...a) => nincs(a);
  return {teszt: false, sample, db: {doc: nincs, collection: nincs}, fajlok: {listaz: nincs, olvas: nincs}};
}

// Ál-Kapu a ?test=1 próbához: előre megírt válaszok, memóriabeli adattár, valódi hívás nélkül.
// Kapu.naplo: minden sample hívás (mit kapott: üzenet és opciók); Kapu.elore: a teszt felülírhatja a válaszokat.
function alKapu() {
  const L = window.NpcLogika;
  const tar = {}, irasok = [];
  const naplo = [], elore = {};
  const kartyak = [
    {cim: 'Alapértelmezett', mondat: 'Hát, ezt illő megfontolni.', dmJegyzet: 'Az NPC természetéhez igazodik.', forras: 'profil'},
    {cim: 'Őszinte', mondat: 'Elmondom, amit tudok.', dmJegyzet: 'A jegyzetre épül.', forras: 'jegyzet'},
    {cim: 'Kitérő', mondat: 'Erről inkább ne beszéljünk.', dmJegyzet: '', forras: 'profil'},
    {cim: 'Alkut kínál', mondat: 'Segítek, ha cserébe segítesz nekem.', dmJegyzet: '', forras: 'kitalalt'}
  ];
  const sample = async (uzenet, opciok = {}) => {
    naplo.push({tipus: 'sample', uzenet, opciok});
    return elore.sample !== undefined ? elore.sample : 'Próba összefoglaló.';
  };
  sample.json = async (uzenet, sema, opciok = {}) => {
    naplo.push({tipus: 'json', uzenet, sema, opciok});
    if (elore.json) return elore.json(sema, uzenet, opciok);
    if (sema === L.VALASZ_SEMA) return {valaszok: kartyak};
    if (sema === L.TEMA_SEMA) return {tema: 'Általános próbatéma'};
    if (sema === L.JAVASLAT_SEMA) return {javaslatok: []};
    return {};
  };
  const rekord = (ut, d) => ({exists: d !== undefined, id: ut.split('/').pop(), data: () => d === undefined ? undefined : structuredClone(d)});
  const doc = ut => ({
    get: async () => rekord(ut, tar[ut]),
    set: async d => { tar[ut] = structuredClone(d); irasok.push('set ' + ut); },
    update: async d => {
      if (!tar[ut]) throw new Error('nincs ilyen dokumentum: ' + ut);
      for (const [k, v] of Object.entries(d)) { const ks = k.split('.'); ks.slice(0, -1).reduce((a, x) => a[x] = a[x] || {}, tar[ut])[ks.at(-1)] = structuredClone(v); }
      irasok.push('update ' + ut);
    }
  });
  const lekerdezes = (gy, szuro = [], rend = null) => ({
    where: (mezo, op, ertek) => lekerdezes(gy, [...szuro, {mezo, op, ertek}], rend),
    orderBy: (mezo, irany = 'asc') => lekerdezes(gy, szuro, {mezo, irany}),
    get: async () => {
      let l = Object.entries(tar).filter(([k]) => k.startsWith(gy + '/') && !k.slice(gy.length + 1).includes('/')).map(([k, v]) => ({id: k.slice(gy.length + 1), ...structuredClone(v)}));
      for (const s of szuro) l = l.filter(x => s.op === '==' ? x[s.mezo] === s.ertek : s.op === '!=' ? x[s.mezo] !== s.ertek : s.op === '<' ? x[s.mezo] < s.ertek : s.op === '>' ? x[s.mezo] > s.ertek : true);
      if (rend) l.sort((a, b) => (a[rend.mezo] > b[rend.mezo] ? 1 : a[rend.mezo] < b[rend.mezo] ? -1 : 0) * (rend.irany === 'desc' ? -1 : 1));
      return l;
    }
  });
  const fajlTar = {};
  return {teszt: true, sample, naplo, elore, tar, irasok,
    db: {doc, collection: gy => ({doc: id => doc(gy + '/' + id), ...lekerdezes(gy)})},
    fajlok: {fajlTar, listaz: async () => Object.keys(fajlTar), olvas: async f => fajlTar[f]}};
}

var Kapu = null; // a futó Kapu (var: a window-n is elérhető, hogy a teszt lássa)

// ---------- indulás ----------
function npcValaszIndul() {
  const teszt = new URLSearchParams(location.search).has('test');
  if (teszt) Kapu = alKapu();
  else if (typeof claude !== 'undefined') Kapu = valodiKapu();
  const el = id => document.getElementById(id);
  if (!Kapu) return; // Claude nélkül csak a tájékoztató látszik
  el('tajekoztato').hidden = true;
  el('app').hidden = false;
}

npcValaszIndul();
