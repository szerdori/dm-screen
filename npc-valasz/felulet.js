// NPC válasz – felület: a Kapu (az egyetlen hely, ami a platformot hívja), az állapot, a rajzolás és az események.
// Sima <script>; a logika.js (window.NpcLogika) után töltődik. Az AI és a jegyzetek szövege mindig textContent-tel kerül ki.
'use strict';

const L = window.NpcLogika;

// ---------- Kapu ----------
// Valódi platformon: sample / db / desktop = await claude.use(...); mindegyik null lehet, és később oldódik fel (a `kesz` jelzi, hogy már eldőlt).
function platform() { return window.claude || null; }

function valodiKapu(valtozott) {
  const p = platform();
  const K = {teszt: false, sample: null, db: null, desktop: null, kesz: {sample: false, db: false, desktop: false}};
  for (const nev of ['sample', 'db', 'desktop']) {
    Promise.resolve().then(() => p.use(nev)).then(v => { K[nev] = v || null; }, () => { K[nev] = null; }).then(() => { K.kesz[nev] = true; valtozott(); });
  }
  return K;
}

// Ál-Kapu a ?test=1 próbához és a tesztekhez: a valódi API alakja, előre megírt válaszokkal és memóriabeli adattárral.
// opt: {sample: false, db: false, desktop: 'available'|'installed', limits}. Kapu.naplo: minden sample hívás {tipus, input, opts};
// Kapu.elore: valasz (szöveg vagy függvény), web {text, sources}, json (függvény), hiba (objektum vagy függvény), lassu, dbLassu, dbHiba, limits.
function alKapu(opt = {}) {
  const tar = {}, irasok = [], naplo = [], elore = {limits: opt.limits};
  let szamlalo = 0;
  const kartyak = [
    {cim: 'Alapértelmezett', mondat: 'Hát, ezt illő megfontolni.', dmJegyzet: 'Az NPC természetéhez igazodik.', forras: 'profil'},
    {cim: 'Őszinte', mondat: 'Elmondom, amit tudok.', dmJegyzet: 'A jegyzetre épül.', forras: 'jegyzet'},
    {cim: 'Kitérő', mondat: 'Erről inkább ne beszéljünk.', dmJegyzet: '', forras: 'profil'},
    {cim: 'Alkut kínál', mondat: 'Segítek, ha cserébe segítesz nekem.', dmJegyzet: '', forras: 'kitalalt'}
  ];
  const hibaKell = (tipus, input, opts) => { const h = typeof elore.hiba === 'function' ? elore.hiba(tipus, input, opts) : elore.hiba; return h || null; };
  const kezdet = async (tipus, input, opts) => {
    naplo.push({tipus, input, opts});
    const h = hibaKell(tipus, input, opts);
    if (h) throw h;
    if (elore.lassu) await new Promise((_, rej) => { if (opts.signal) opts.signal.addEventListener('abort', () => rej({code: 'cancelled', message: 'megszakítva'})); });
  };
  const sample = async (input, opts = {}) => {
    await kezdet('sample', input, opts);
    let text, sources;
    if (opts.webSearch) {
      text = elore.web ? elore.web.text : 'Próba webes összefoglaló.';
      sources = elore.web ? elore.web.sources : [{url: 'https://pelda.hu/lore', title: 'Próba forrás'}];
    } else text = typeof elore.valasz === 'function' ? elore.valasz(input, opts) : elore.valasz !== undefined ? elore.valasz : kartyak.map(k => JSON.stringify(k)).join('\n');
    if (opts.onText) { let acc = ''; for (let i = 0; i < text.length; i += 25) { const d = text.slice(i, i + 25); acc += d; opts.onText({text: acc, delta: d}); await Promise.resolve(); } }
    return {text, truncated: false, modelTierApplied: opts.modelTier || 'default', ...(sources ? {sources} : {})};
  };
  sample.json = async (input, opts = {}) => {
    await kezdet('json', input, opts);
    if (elore.json) return elore.json(input, opts);
    if (input.includes(L.VAZLAT_JEL)) return {};
    if (input.includes('keresési témát')) return {tema: 'Általános próbatéma'};
    if (input.includes('Módosítható mezők')) return {javaslatok: []};
    return {};
  };
  sample.limits = async () => { if (elore.limitsHiba) throw elore.limitsHiba; return elore.limits || {maxPromptBytes: 262144, webSearch: true, modelTiers: ['quick', 'default', 'complex']}; };

  const fagy = o => { if (o && typeof o === 'object') { Object.values(o).forEach(fagy); Object.freeze(o); } return o; };
  const pillanat = (ut, d) => ({id: ut.split('/').pop(), exists: d !== undefined, data: () => d === undefined ? undefined : fagy(structuredClone(d)), metadata: {fromCache: false, hasPendingWrites: false}});
  const utEll = (ut, szegmens) => {
    const r = String(ut).split('/');
    if (r.length % 2 !== szegmens || r.some(x => !/^[\p{L}\p{N}_\-.~:@+]+$/u.test(x))) throw new TypeError('hibás útvonal: ' + ut);
    return String(ut);
  };
  const dbKapu = async (mi, ut) => {
    if (elore.dbLassu) await new Promise(() => {});
    const h = typeof elore.dbHiba === 'function' ? elore.dbHiba(mi, ut) : null;
    if (h) throw h;
  };
  const doc = ut => {
    utEll(ut, 0);
    return {
      id: ut.split('/').pop(),
      get: async () => { await dbKapu('get', ut); return pillanat(ut, tar[ut]); },
      set: async d => {
        await dbKapu('set', ut);
        if (d === null || typeof d !== 'object' || Array.isArray(d)) throw {code: 'invalid_argument', message: 'a dokumentum nem objektum'};
        tar[ut] = structuredClone(d); irasok.push('set ' + ut);
      },
      update: async d => {
        await dbKapu('update', ut);
        if (!tar[ut]) throw {code: 'invalid_argument', message: 'nincs ilyen dokumentum: ' + ut};
        for (const [k, v] of Object.entries(d)) { const ks = k.split('.'); ks.slice(0, -1).reduce((a, x) => a[x] = a[x] || {}, tar[ut])[ks.at(-1)] = structuredClone(v); }
        irasok.push('update ' + ut);
      },
      delete: async () => { await dbKapu('delete', ut); delete tar[ut]; irasok.push('delete ' + ut); },
      onSnapshot: (next) => { Promise.resolve().then(() => next(pillanat(ut, tar[ut]))); return () => {}; }
    };
  };
  const lekerdezes = (gy, szuro = [], rend = null, korlat = 0) => {
    const lista = () => {
      let l = Object.entries(tar).filter(([k]) => k.startsWith(gy + '/') && !k.slice(gy.length + 1).includes('/')).map(([k, v]) => [k, v]);
      for (const s of szuro) l = l.filter(([, x]) => s.op === '==' ? x[s.mezo] === s.ertek : s.op === '!=' ? x[s.mezo] !== s.ertek : s.op === '<' ? x[s.mezo] < s.ertek : s.op === '>' ? x[s.mezo] > s.ertek : true);
      if (rend) l.sort(([, a], [, b]) => (a[rend.mezo] > b[rend.mezo] ? 1 : a[rend.mezo] < b[rend.mezo] ? -1 : 0) * (rend.irany === 'desc' ? -1 : 1));
      if (korlat) l = l.slice(0, korlat);
      const docs = l.map(([k, v]) => pillanat(k, v));
      return {docs, size: docs.length, empty: !docs.length, docChanges: () => []};
    };
    return {
      where: (mezo, op, ertek) => lekerdezes(gy, [...szuro, {mezo, op, ertek}], rend, korlat),
      orderBy: (mezo, irany = 'asc') => lekerdezes(gy, szuro, {mezo, irany}, korlat),
      limit: n => lekerdezes(gy, szuro, rend, n),
      get: async () => { await dbKapu('get', gy); return lista(); },
      onSnapshot: next => { Promise.resolve().then(() => next(lista())); return () => {}; }
    };
  };
  const gyujtemeny = gy => {
    utEll(gy, 1);
    return {
      doc: id => doc(gy + '/' + (id || 'auto' + (++szamlalo))),
      add: async d => { const r = doc(gy + '/auto' + (++szamlalo)); await r.set(d); return r; },
      ...lekerdezes(gy)
    };
  };
  const desktop = opt.desktop ? {install: {state: async () => opt.desktop, request: async () => { naplo.push({tipus: 'desktop', mit: 'request'}); }, open: async () => { naplo.push({tipus: 'desktop', mit: 'open'}); }}} : null;
  return {teszt: true, sample: opt.sample === false ? null : sample, db: opt.db === false ? null : {doc, collection: gyujtemeny}, desktop,
    kesz: {sample: true, db: true, desktop: true}, naplo, elore, tar, irasok};
}

var Kapu = null; // a futó Kapu (var: a window-n is elérhető, hogy a teszt lássa)

// ---------- állapot ----------
let S = null;
const FORRAS_CIM = {jegyzet: '📓 Jegyzet', net: '🌐 Net', mindketto: '⚖ Mindkettő'};
const MENNYIT_CIM = {semmit: 'Semmit', keveset: 'Keveset', amennyit: 'Amennyit indokolt', sokat: 'Sokat'};
const KAPCSOLAT_CIM = {ellenseges: 'ellenséges', gyanakvo: 'gyanakvó', semleges: 'semleges', baratsagos: 'barátságos', szovetseges: 'szövetséges'};
const MEZO_CIM = {szerep: 'Szerep', tud: 'Amit tud', akar: 'Amit akar', szemelyiseg: 'Személyiség', beszedstilus: 'Beszédstílus', titkok: 'Titkok', dmJegyzet: 'Mesélői jegyzet'};
const FORRAS_JELVENY = {jegyzet: '📓 jegyzet', net: '🌐 net', profil: '🧙 profil', kitalalt: '💭 kitalált'};
const MAPPA_CIM = {npc: 'NPC-k mappája', session: 'Session-összefoglalók mappája', felvonas: 'Felvonásonkénti session-mappák', jatekos: 'Játékoskarakterek mappája', regi: 'Régi anyagok mappája'};

const ujAllapot = (opt = {}) => ({
  idokorlat: opt.idokorlat || 10000, ujraKeses: opt.ujraKeses === undefined ? 800 : opt.ujraKeses,
  ful: 'kerdes', betoltes: 'var', betoltesHiba: '', npc: [], naplo: [], javaslat: [], beall: L.normBeallitas({}), beallMentett: '',
  limit: null, sampleTiltva: '', limitKert: false, dbKezdve: false, desktopKezdve: false, desktop: '',
  npcId: '', szerkId: null, szerk: null, szerkFigyelem: {}, torles: '', futId: 0, fut: false, ac: null, irasSor: {},
  hiba: '', uzenet: '', kartyak: [], megszakadt: false, naploId: '', temaAllapot: '', webTema: null, webOsszefoglalo: '', webForrasok: [], webForrasNelkul: false,
  fajlok: [], fajlSzoveg: new Map(), kezi: [], kivett: new Set(), jegyzetek: [], jegyzetToken: 0,
  beszelgetes: [], beszId: '', beszNyitva: false,
  ujNpc: null, veg: {id: '', v: '', m: '', elotolt: ''}, mentesFolyik: false,
  vazlatUzenet: '', szerkKereso: '', szerkKeresoSajat: false, szerkKeresoAlap: null, leall: false
});

const $e = id => document.getElementById(id);
const ujId = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const aktNpc = () => S.npc.find(n => n.id === S.npcId) || null;
const aktNaplo = () => S.naplo.find(n => n.id === S.naploId) || null;
const webValaszthato = () => !!Kapu.sample && !S.sampleTiltva;
// mit mond a platform: 'igen' (true), 'nem' (false), 'nincs' (hiányzik, a limits() elbukott, vagy még töltődik)
const webAllapot = () => !S.limit || typeof S.limit.webSearch !== 'boolean' ? 'nincs' : S.limit.webSearch ? 'igen' : 'nem';
const WEB_ALLAPOT_CIM = {igen: 'elérhető', nincs: 'nem jelzett', nem: 'nem elérhető'};

function h(tag, attr, ...gyerek) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const g of gyerek.flat()) if (g !== null && g !== undefined && g !== false) e.append(g instanceof Node ? g : String(g));
  return e;
}

// ---------- hibák ----------
function sampleHiba(e) {
  const kod = e && e.code ? String(e.code) : 'upstream_error';
  const t = {kod, szoveg: '', tiltva: false, torol: false, csendes: false, reszeredmeny: false};
  const uz = e && e.message ? ' (' + String(e.message) + ')' : '';
  if (kod === 'cancelled') t.csendes = true;
  else if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(kod)) {
    t.tiltva = true; t.szoveg = 'A Claude-hívás ebben a nézetben nincs engedélyezve, ezért a válaszadás ki van kapcsolva. A profilokat és a naplót továbbra is szerkesztheted.';
  } else if (kod === 'rate_limited') t.szoveg = e.reason === 'usage_limit' ? 'Elfogyott a használati keret. Később próbáld újra.' : 'Túl sok kérés ment ki. Várj egy kicsit, majd kattints újra.';
  else if (kod === 'session_expired') t.szoveg = 'Lejárt a bejelentkezés: jelentkezz be újra a Claude appban.';
  else if (kod === 'refused') { t.torol = true; t.szoveg = 'A Claude nem fogadta el a kérést. Fogalmazd át a kérdést.'; }
  else if (kod === 'empty_completion' || kod === 'invalid_json') t.szoveg = 'Nem jött használható válasz. Próbáld újra.';
  else if (['invalid_request', 'prompt_too_large', 'transform_error'].includes(kod)) t.szoveg = 'Hiba a kérésben (' + kod + ')' + uz + '.';
  else { t.reszeredmeny = true; t.szoveg = 'A válasz megszakadt. Kattints az „Újra kérdezem” gombra.'; }
  return t;
}

function dbHibaSzoveg(e) {
  const kod = e && e.code ? String(e.code) : '';
  if (kod === 'quota_exceeded') return 'Betelt az adattár kerete.';
  if (kod === 'resource_exhausted') return 'Túl sok adattár-hívás, várj egy kicsit.';
  if (kod === 'unavailable') return 'Az adattár most nem érhető el.';
  if (kod === 'revoked') return 'Az adattár elérése visszavonva.';
  return 'Adattár-hiba' + (kod ? ' (' + kod + ')' : '') + '.';
}

function hibaMutat(szoveg) { S.hiba = szoveg; rajzolHiba(); }

async function dbMuvelet(fn) {
  try { return await fn(); }
  catch (e) {
    if (e && e.code === 'unavailable') { await new Promise(r => setTimeout(r, S.ujraKeses)); return await fn(); }
    throw e;
  }
}

// dokumentumonként egyszerre egy írás (sorban), betöltéskor soha
function irj(ut, fn) {
  if (!Kapu || !Kapu.db) return Promise.resolve(false);
  const sajat = S;
  const elozo = S.irasSor[ut] || Promise.resolve();
  const p = elozo.then(() => dbMuvelet(fn)).then(() => true, e => { if (S === sajat) hibaMutat('Mentési hiba: ' + dbHibaSzoveg(e)); return false; });
  S.irasSor[ut] = p;
  return p;
}

function ujSignal() { S.ac = new AbortController(); return S.ac.signal; }

// ---------- adatbetöltés ----------
async function adatBetolt() {
  const sajat = S;
  S.betoltes = 'var';
  const t = setTimeout(() => { if (S === sajat && S.betoltes === 'var') { S.betoltes = 'ido'; rajzol(); } }, S.idokorlat);
  try {
    const db = Kapu.db;
    const [n, nl, j, b, bs] = await dbMuvelet(() => Promise.all([db.collection('npc').get(), db.collection('naplo').orderBy('ido', 'asc').get(), db.collection('javaslat').get(), db.doc('beallitas/alap').get(), db.collection('beszelgetes').get()]));
    if (S !== sajat) return;
    S.npc = n.docs.map(d => ({id: d.id, ...L.normProfil(d.data())})).sort((a, c) => a.nev.localeCompare(c.nev, 'hu'));
    S.naplo = nl.docs.map(d => ({id: d.id, ...L.normNaplo(d.data())}));
    S.javaslat = j.docs.map(d => ({id: d.id, ...L.normJavaslat(d.data())})).filter(x => x.allapot === 'var');
    S.beszelgetes = bs.docs.map(d => ({id: d.id, ...L.normBeszelgetes(d.data())}));
    S.beszId = L.legutobbiBeszelgetes(S.beszelgetes, S.naplo); // induláskor a legutóbbi beszélgetés folytatódik
    S.beall = L.normBeallitas(b.exists ? b.data() : {});
    S.beallMentett = JSON.stringify(S.beall);
    beszFelvesz(S.beszId); utolsoKorAktival(true); // (csak memória: betöltéskor nincs írás; a beállítás után, hogy a jegyzetszűrés a mentett mappákkal fusson)
    S.betoltes = 'kesz';
  } catch (e) {
    if (S !== sajat) return;
    S.betoltes = 'hiba'; S.betoltesHiba = dbHibaSzoveg(e);
  } finally { clearTimeout(t); }
  if (S === sajat) rajzol();
}

function kapuValtozott() {
  if (!S || !Kapu) return;
  if (Kapu.sample && !S.limitKert) {
    S.limitKert = true;
    const sajat = S;
    Promise.resolve().then(() => Kapu.sample.limits()).then(l => l || {}, () => ({})).then(l => { if (S === sajat) { S.limit = l; rajzol(); jegyzetFrissit(); } });
  }
  if (Kapu.db && !S.dbKezdve) { S.dbKezdve = true; adatBetolt(); }
  else if (!Kapu.db && Kapu.kesz.db && S.betoltes === 'var') S.betoltes = 'nincs';
  if (Kapu.desktop && !S.desktopKezdve) { S.desktopKezdve = true; desktopFrissit(); }
  rajzol();
}

async function desktopFrissit() {
  const sajat = S;
  try {
    const all = await Kapu.desktop.install.state();
    if (S !== sajat) return;
    S.desktop = all === 'available' || (all === 'installed' && Kapu.desktop.install.open) ? all : '';
  } catch { S.desktop = ''; }
  rajzolFejlec();
}

// ---------- rajzolás ----------
function rajzol() {
  if (!S) return;
  rajzolFejlec(); rajzolHiba(); rajzolFulek(); rajzolBeszelgetes(); rajzolUrlap(); rajzolEredmeny(); rajzolJavaslatok(); rajzolElonezet(); rajzolNpcLista(); rajzolNaplo(); rajzolBeall();
}

function rajzolFejlec() {
  const j = (szoveg, osztaly) => h('span', {class: 'jelveny ' + (osztaly || ''), text: szoveg});
  const c = $e('allapotsor'); c.replaceChildren(
    Kapu.sample ? j('Claude: kész', 'jo') : j(Kapu.kesz.sample ? 'Claude: nem elérhető' : 'Claude: csatlakozik…', Kapu.kesz.sample ? 'rossz' : ''),
    Kapu.db ? j('Adattár: ' + (S.betoltes === 'kesz' ? 'kész' : S.betoltes === 'hiba' ? 'hiba' : 'betöltés…'), S.betoltes === 'kesz' ? 'jo' : S.betoltes === 'hiba' ? 'rossz' : '')
      : j(Kapu.kesz.db ? 'Adattár: nem elérhető' : 'Adattár: csatlakozik…', Kapu.kesz.db ? 'rossz' : ''));
  const d = $e('desktopSor'); d.replaceChildren();
  if (S.desktop === 'available') d.append(h('button', {type: 'button', 'data-act': 'telepit', text: 'Telepítés asztali appként'}));
  else if (S.desktop === 'installed') d.append(h('button', {type: 'button', 'data-act': 'megnyit', text: 'Megnyitás appként'}));
  const b = $e('betoltesSor');
  b.hidden = S.betoltes === 'kesz';
  b.textContent = S.betoltes === 'var' ? 'Adatok betöltése…' : S.betoltes === 'ido' ? 'Az adattár lassan válaszol (10 mp). Ha később megjönnek az adatok, megjelennek; ha nem, nyisd meg újra az appot.'
    : S.betoltes === 'hiba' ? 'Az adatok betöltése nem sikerült: ' + S.betoltesHiba : S.betoltes === 'nincs' ? 'Az adattár ebben a nézetben nem érhető el (nem vagy bejelentkezve?), ezért az NPC-k és a napló nem látszanak és nem mentődnek.' : '';
}

function rajzolHiba() { const c = $e('hibaSor'); c.hidden = !S.hiba; c.textContent = S.hiba; }

function rajzolFulek() {
  for (const b of document.querySelectorAll('#fulek [data-ful]')) b.classList.toggle('aktiv', b.dataset.ful === S.ful);
  for (const f of ['kerdes', 'npc', 'naplo', 'beall']) $e('ful-' + f).hidden = f !== S.ful;
}

function urlapOlvas() {
  const f = document.querySelector('input[name="forras"]:checked');
  return {kerdes: $e('kerdes').value.trim(), kerdezo: $e('kerdezo').value.trim(), mennyit: L.MENNYIT[+$e('mennyit').value] || 'amennyit',
    kapcsolat: $e('kapcsolat').value, forras: f ? f.value : 'jegyzet'};
}

function rajzolUrlap() {
  const sel = $e('npcValaszto'), regi = S.npcId;
  const jo = S.npc; // a névmező nem szűri a listát: a datalist ajánl, a lista mindig teljes
  sel.replaceChildren(h('option', {value: '', text: S.npc.length ? '— válassz NPC-t —' : '(még nincs NPC – hozz létre egyet az NPC-k fülön)'}), ...jo.map(n => h('option', {value: n.id, text: n.nev})));
  sel.value = regi;
  const nevek = []; for (const n of S.npc) for (const x of [n.nev, ...n.aliasok]) if (x && !nevek.includes(x)) nevek.push(x);
  $e('npcNevek').replaceChildren(...nevek.map(x => h('option', {value: x})));
  rajzolUjNpc();
  $e('mennyitCimke').textContent = MENNYIT_CIM[L.MENNYIT[+$e('mennyit').value]] || '';
  const web = webValaszthato(), wa = webAllapot();
  for (const id of ['forras-net', 'forras-mindketto']) $e(id).disabled = !web;
  if (!web && urlapOlvas().forras !== 'jegyzet') $e('forras-jegyzet').checked = true;
  $e('forrasMagyarazat').textContent = !web ? 'A webes keresés (🌐, ⚖) most nem elérhető: nincs Claude-kapcsolat, vagy a válaszadás tiltva van.' : !S.limit ? ''
    : 'A 🌐 és a ⚖ módban először egy általános keresési témát javasol az app; csak az megy a webes keresésbe.'
    + (wa === 'nem' ? ' ⚠ A platform szerint itt nincs webes keresés: Claude valószínűleg a saját tudásából válaszol.'
      : wa === 'nincs' ? ' ⚠ A platform nem jelezte, hogy itt van webes keresés. Ha nincs, Claude a saját tudásából válaszol, források nélkül; ezt jelezni fogom.' : '');
  const forras = urlapOlvas().forras;
  $e('jegyzetPanel').hidden = forras === 'net';
  $e('temaPanel').hidden = S.temaAllapot !== 'javaslat';
  $e('valaszBlokk').hidden = !!S.sampleTiltva;
  const t = $e('valaszTiltva'); t.hidden = !S.sampleTiltva; t.textContent = S.sampleTiltva;
  const k = $e('kuldGomb');
  k.hidden = S.fut; k.disabled = !Kapu.sample;
  k.textContent = S.temaAllapot === 'javaslat' ? '🔎 Keresés és válasz' : '💬 Kérdezem';
  $e('megallGomb').hidden = !S.fut;
  $e('allapotUzenet').textContent = S.uzenet;
  $e('vazlatSor').hidden = !S.vazlatUzenet; $e('vazlatSor').textContent = S.vazlatUzenet;
  rajzolTemaFigyelem();
}

// a profilvázlat értesítése (a Kérdés fülön és a nyitott szerkesztőben is)
function vazlatUzenetMutat(szoveg) {
  S.vazlatUzenet = szoveg;
  $e('vazlatSor').hidden = !szoveg; $e('vazlatSor').textContent = szoveg;
  const e = $e('szerkVazlatSor'); if (e) { e.hidden = !szoveg; e.textContent = szoveg; }
}

// az ismeretlen NPC-név ablaka (oldalon belül: a confirm() ebben a nézetben nem működik)
function rajzolUjNpc() {
  const c = $e('ujNpcAblak'), j = S.ujNpc;
  c.hidden = !j;
  if (!j) return;
  $e('ujNpcSzoveg').replaceChildren('Még nincs ilyen NPC: ', h('em', {text: j.nev}), '. Létrehozzam?');
  const hasonlo = S.npc.find(n => n.id === j.hasonlo), g = $e('ujNpcHasonlo');
  g.hidden = !hasonlo;
  g.textContent = hasonlo ? 'Erre gondoltál: ' + hasonlo.nev + '?' : '';
  const k = $e('ujNpcKereso'); if (k.value !== j.kereso) k.value = j.kereso;
}

function rajzolTemaFigyelem() {
  const p = aktNpc(), c = $e('temaFigyelem');
  const nevek = p ? L.temaFigyelmeztetes($e('tema').value, p, [$e('kerdezo').value]) : [];
  c.hidden = !nevek.length;
  c.textContent = nevek.length ? 'Ebben kampánynév lehet – kimegy a keresőbe: ' + nevek.join(', ') + '. Írd át általánosabbra.' : '';
}

// ---------- beszélgetések (jelenetek) ----------
const aktBeszelgetes = () => S.beszelgetes.find(b => b.id === S.beszId) || null;
const npcNev = id => { const p = S.npc.find(n => n.id === id); return p ? p.nev : ''; };
const beszKorok = id => id ? S.naplo.filter(n => n.beszelgetesId === id).sort((a, b) => a.ido - b.ido) : [];

// egy kör a chatnézetben: kérdés-buborék, az NPC válasza (végleges → kimondott → „még nincs kiválasztva”), a többi javaslat és a megjegyzés
function korElem(n) {
  const nev = npcNev(n.npcId) || 'NPC', mondat = L.kimondottSzoveg(n);
  return h('div', {class: 'kor'},
    h('div', {class: 'buborek kerdes', text: (n.kerdezo || '(ismeretlen kérdező)') + ' → ' + nev + ': ' + n.kerdes}),
    h('div', {class: 'buborek valasz' + (mondat ? '' : ' fuggo'), text: mondat ? nev + ': ' + mondat : '(még nincs kiválasztva)'}),
    n.valaszok.length ? h('details', {'data-kor': n.id}, h('summary', {text: 'A többi javaslat'}), ...n.valaszok.map(v => h('p', {}, h('strong', {text: v.cim + ': '}), v.mondat))) : null,
    n.megjegyzes ? h('div', {class: 'halk', text: 'Megjegyzés: ' + n.megjegyzes}) : null);
}

function rajzolIdovonal() {
  const c = $e('idovonal'), k = beszKorok(S.beszId);
  const nyitva = new Set([...c.querySelectorAll('details[open]')].map(d => d.dataset.kor));
  c.replaceChildren(...(k.length ? k.map(korElem) : [h('p', {class: 'halk', text: S.beszId ? 'Ebben a beszélgetésben még nincs kör.' : 'Új beszélgetés: az első kérdésnél jön létre.'})]));
  for (const d of c.querySelectorAll('details')) if (nyitva.has(d.dataset.kor)) d.open = true;
}

function rajzolBeszelgetes() {
  const b = aktBeszelgetes(), inp = $e('beszCim');
  inp.disabled = !b; inp.placeholder = b ? (b.cim ? '' : 'Írd be a beszélgetés címét') : 'Új beszélgetés – az első kérdésnél jön létre';
  if (document.activeElement !== inp) inp.value = b ? b.cim : '';
  $e('ujBeszGomb').disabled = S.fut || S.mentesFolyik || !S.beszId;
  const p = $e('beszListaPanel'); p.hidden = !S.beszNyitva;
  if (!S.beszNyitva) return;
  const lista = L.beszelgetesLista(S.beszelgetes, S.naplo, S.npc);
  $e('beszLista').replaceChildren(...(lista.length ? lista.map(g => {
    const aktiv = !g.regi && g.id === S.beszId;
    return h('li', {},
      h('strong', {text: g.cim || (g.regi ? '' : '(névtelen beszélgetés)')}), ' ',
      h('span', {class: 'halk', text: g.korok + ' kör · ' + (g.npcNevek.join(', ') || '–') + (g.utolso ? ' · ' + new Date(g.utolso).toLocaleString('hu-HU') : '') + (g.regi ? ' · csak olvasható' : '')}), ' ',
      g.regi ? null : h('button', {type: 'button', 'data-act': 'beszFolytat', 'data-id': g.id, disabled: aktiv || S.fut || S.mentesFolyik, text: aktiv ? '✓ Folyamatban' : 'Folytatás'}),
      g.regi ? h('details', {}, h('summary', {text: 'Megnézem'}), ...S.naplo.filter(n => !n.beszelgetesId).sort((x, y) => x.ido - y.ido).map(korElem)) : null);
  }) : [h('li', {class: 'halk', text: 'Még nincs beszélgetés.'})]));
}

// Az árva beszélgetés (vannak körei, de a dokumentuma hiányzik, pl. félig sikerült írás után) bekerül a memóriába, hogy folytatható és átnevezhető legyen
function beszFelvesz(id) {
  if (!id || S.beszelgetes.some(b => b.id === id)) return;
  const k = beszKorok(id);
  if (k.length) S.beszelgetes.push({id, cim: '', letrehozva: k[0].ido});
}

// A beszélgetés legutolsó köre lesz az aktív (NPC, kérdés, kérdező, csúszkák, kártyák, végleges válasz), hogy a ✓, a Végleges mentés és az Újra kérdezem működjön.
// Írás nélkül. Betöltéskor (betoltes) csak akkor, ha a DM még nem kezdett semmit.
function utolsoKorAktival(betoltes) {
  const k = beszKorok(S.beszId).at(-1), p = k && S.npc.find(x => x.id === k.npcId);
  if (!k || !p || (betoltes && (S.npcId || $e('kerdes').value.trim()))) return;
  S.npcId = p.id; S.ujNpc = null; $e('npcKereso').value = p.nev;
  $e('kerdes').value = k.kerdes; $e('kerdezo').value = k.kerdezo;
  $e('mennyit').value = Math.max(0, L.MENNYIT.indexOf(k.beallitas.mennyit)); $e('kapcsolat').value = k.beallitas.kapcsolat;
  S.kartyak = k.valaszok.map(v => ({...v})); S.naploId = k.id; S.webForrasNelkul = k.beallitas.webForrasNelkul;
  if (k.kimondott !== null && S.kartyak[k.kimondott] && k.sajatSzoveg) S.kartyak[k.kimondott].sajat = k.sajatSzoveg;
  S.veg = {id: k.id, v: k.vegleges, m: k.megjegyzes, elotolt: ''};
  jegyzetFrissit();
}

// beszélgetésváltás (új vagy folytatás): a mentetlen végleges válasz / megjegyzés előbb mentődik, az idővonal a kiválasztott beszélgetésé lesz
function beszValtas(id) {
  const n0 = aktNaplo();
  if (n0 && S.veg.id === n0.id && vegValtozott(n0)) veglegesMentes(n0, false);
  S.beszId = id; S.beszNyitva = false;
  S.kartyak = []; S.naploId = ''; S.csereId = ''; S.megszakadt = false; S.temaAllapot = ''; S.webTema = null; S.webOsszefoglalo = ''; S.webForrasok = []; S.webForrasNelkul = false; S.uzenet = ''; S.hiba = '';
  beszFelvesz(id); if (id) utolsoKorAktival(false);
  rajzol();
}

// a cím átírása (csak a change-re; az automatikus cím később nem íródik felül)
async function beszAtnevez(ertek) {
  const b = aktBeszelgetes(), inp = $e('beszCim');
  if (!b) return;
  const cim = L.normBeszelgetes({cim: ertek}).cim, sajat = S;
  if (!cim || cim === b.cim) { inp.value = b.cim; return; }
  const ok = await irj('beszelgetes/' + b.id, () => Kapu.db.doc('beszelgetes/' + b.id).set({cim, letrehozva: b.letrehozva})); // set: a hiányzó dokumentumot is pótolja
  if (S !== sajat) return;
  if (ok) b.cim = cim;
  inp.value = b.cim; rajzol();
}

function kartyaSzoveg(i) { const k = S.kartyak[i]; return k ? (k.sajat !== undefined ? k.sajat : k.mondat) : ''; }

function rajzolEredmeny() {
  const n = aktNaplo();
  $e('eredmeny').replaceChildren(...S.kartyak.map((k, i) => {
    const mondta = !!n && n.kimondott === i;
    return h('article', {class: 'kartya' + (mondta ? ' kimondott' : '')},
      h('header', {}, h('strong', {text: k.cim}), h('span', {class: 'halk', text: FORRAS_JELVENY[k.forras] || ''})),
      h('textarea', {class: 'kartya-szoveg', 'data-i': i, rows: 4, value: kartyaSzoveg(i)}),
      k.dmJegyzet ? h('p', {class: 'dmj', text: 'Mesélőnek: ' + k.dmJegyzet}) : null,
      h('div', {class: 'gombsor'},
        h('button', {type: 'button', 'data-act': 'mondta', 'data-i': i, disabled: S.fut, text: mondta ? '✓ Elmondva' : '✓ Ezt mondta'}),
        h('button', {type: 'button', 'data-act': 'masol', 'data-i': i, text: 'Másolás'})));
  }));
  if (S.megszakadt) $e('eredmeny').append(h('p', {class: 'figyelem', text: '⚠ A válasz megszakadt, ezek csak a részeredmények (nem mentődtek).'}));
  $e('eredmenyGombok').hidden = S.fut || !(S.kartyak.length || S.megszakadt);
  const w = n ? n.webForrasok : S.webForrasok;
  $e('webForrasok').replaceChildren(...(S.kartyak.length ? w : []).map(f => h('li', {}, '🌐 ', h('a', {href: f.url, target: '_blank', rel: 'noopener noreferrer', text: f.cim || f.url}))));
  $e('webNelkulSor').hidden = !(S.kartyak.length && (n ? n.beallitas.webForrasNelkul : urlapOlvas().forras !== 'jegyzet' && S.webForrasNelkul));
  rajzolUrlapGombok();
  rajzolVegleges();
  rajzolIdovonal();
}

function vegBetolt(n) { if (S.veg.id !== n.id) S.veg = {id: n.id, v: n.vegleges, m: n.megjegyzes, elotolt: ''}; }
function vegValtozott(n) { const d = L.normNaplo({vegleges: S.veg.v, megjegyzes: S.veg.m}); return d.vegleges !== n.vegleges || d.megjegyzes !== n.megjegyzes; }
// a Végleges válasz / Megjegyzés mezők: a piszkozat az állapotban van, a beírt szöveget a rajzolás nem írja felül
function rajzolVegleges() {
  const n = aktNaplo(), c = $e('veglegesPanel');
  c.hidden = !n || !S.kartyak.length;
  if (!n) return;
  vegBetolt(n);
  if ($e('vegleges').value !== S.veg.v) $e('vegleges').value = S.veg.v;
  if ($e('megjegyzes').value !== S.veg.m) $e('megjegyzes').value = S.veg.m;
  $e('veglegesMent').disabled = S.fut || !vegValtozott(n);
}
// A végleges válasz és a megjegyzés mentése. A memória csak sikeres írás után változik (hibánál a gomb aktív marad,
// az irj magyar hibaüzenetet ír). Siker: true.
async function veglegesMentes(n, javaslatIs = true) {
  if (!Kapu.db) { hibaMutat('Az adattár nélkül nem menthető.'); return false; }
  const sajat = S, d = L.normNaplo({vegleges: S.veg.v, megjegyzes: S.veg.m});
  if (d.vegleges === n.vegleges && d.megjegyzes === n.megjegyzes) return true;
  const ok = await irj('naplo/' + n.id, () => Kapu.db.doc('naplo/' + n.id).update({vegleges: d.vegleges, megjegyzes: d.megjegyzes}));
  if (S !== sajat || !ok) return false;
  n.vegleges = d.vegleges; n.megjegyzes = d.megjegyzes;
  S.hiba = ''; S.uzenet = 'A végleges válasz és a megjegyzés mentve.'; rajzol();
  if (javaslatIs) await javaslatUjra(n);
  return true;
}

// Ha az adott bejegyzés profiljavaslata még teljesen függőben van (egy mezőjét sem fogadták el vagy vetették el),
// a régit törli, és újat kér a mentett véglegessel és megjegyzéssel.
async function javaslatUjra(n) {
  const mind = S.javaslat.filter(j => j.naploId === n.id);
  if (!mind.length || mind.some(j => j.allapot !== 'var' || j.elfogadott || Object.keys(j.mezok).length !== j.mezoDb)) return;
  if ((S.fut && !S.mentesFolyik) || !Kapu.sample || S.sampleTiltva) return;
  const sajat = S;
  S.javaslat = S.javaslat.filter(j => j.naploId !== n.id);
  rajzolJavaslatok();
  await javaslatKeszit(n);
  if (S !== sajat) return;
  // a régi javaslat csak akkor törlődik, ha az új megérkezett; különben (hiba, megszakítás, „nincs változás”) marad
  if (S.javaslat.some(j => j.naploId === n.id)) { for (const j of mind) irj('javaslat/' + j.id, () => Kapu.db.doc('javaslat/' + j.id).delete()); }
  else { S.javaslat.push(...mind); rajzolJavaslatok(); }
}

function rajzolUrlapGombok() { const sm = $e('szerkMegall'); if (sm) sm.hidden = !S.fut; $e('allapotUzenet').textContent = S.uzenet; $e('kuldGomb').hidden = S.fut; $e('megallGomb').hidden = !S.fut; }

function rajzolJavaslatok() {
  const p = aktNpc(), c = $e('javaslatPanel'); c.replaceChildren();
  if (!p) return;
  for (const j of S.javaslat.filter(x => x.npcId === p.id && x.allapot === 'var' && Object.keys(x.mezok).length)) {
    c.append(h('div', {class: 'panel'}, h('h2', {text: 'Profiljavaslat'}),
      ...Object.entries(j.mezok).map(([m, uj]) => h('div', {class: 'mezo'},
        h('strong', {text: MEZO_CIM[m] || m}),
        h('p', {class: 'halk', text: 'Most: ' + (p[m] || '(üres)')}),
        h('p', {text: 'Javaslat: ' + uj}),
        h('div', {class: 'gombsor'},
          h('button', {type: 'button', class: 'fo', 'data-act': 'javElfogad', 'data-jid': j.id, 'data-mezo': m, text: 'Elfogad'}),
          h('button', {type: 'button', 'data-act': 'javElvet', 'data-jid': j.id, 'data-mezo': m, text: 'Elvet'})))))
    );
  }
}

function rajzolElonezet() {
  const valasztott = L.reszletValogatas(S.jegyzetek, undefined, [...S.kivett]);
  const be = new Map(valasztott.map(r => [r.id, r]));
  const ossz = valasztott.reduce((s, r) => s + r.szoveg.length, 0);
  $e('elonezetOsszes').textContent = S.jegyzetek.length ? 'Összesen ' + ossz + ' / ' + L.KORLAT.jegyzet + ' karakter megy el, ' + valasztott.length + ' részlet.'
    : S.fajlok.length || S.kezi.length ? 'Nincs a névhez illő jegyzetrészlet.' : 'Még nincs jegyzet kiválasztva.';
  $e('elonezet').replaceChildren(...S.jegyzetek.map((r, i) => {
    const mostani = be.get(r.id);
    return h('li', {}, h('label', {},
      h('input', {type: 'checkbox', 'data-kivesz': r.id, checked: !S.kivett.has(r.id)}), ' ',
      h('strong', {text: r.fajl}), ' ', h('span', {class: 'halk', text: '(' + (mostani ? mostani.szoveg.length : 0) + ' / ' + r.szoveg.length + ' kar.' + (!S.kivett.has(r.id) && !mostani ? ' – nem fér bele' : '') + ')'})),
      h('div', {class: 'halk', text: r.szoveg.slice(0, 120) + (r.szoveg.length > 120 ? '…' : '')}));
  }));
  $e('keziLista').replaceChildren(...S.kezi.map((x, i) => h('li', {}, h('span', {text: x.fajl + ' '}), h('button', {type: 'button', 'data-act': 'keziTorol', 'data-i': i, text: '✕'}))));
}

function rajzolNpcLista() {
  const db = !!Kapu.db;
  $e('npcUjGomb').disabled = !db;
  const c = $e('npcLista');
  c.replaceChildren(...(S.npc.length ? S.npc.map(n => h('li', {class: 'sor'},
    h('strong', {text: n.nev}), h('span', {class: 'halk', text: (n.aliasok.length ? 'aka ' + n.aliasok.join(', ') + ' · ' : '') + KAPCSOLAT_CIM[n.kapcsolat.csapat] + (n.szerep ? ' · ' + n.szerep.slice(0, 60) : '')}),
    h('button', {type: 'button', 'data-act': 'npcSzerkeszt', 'data-id': n.id, text: 'Szerkesztés'}),
    h('button', {type: 'button', class: S.torles === n.id ? 'veszely' : '', 'data-act': 'npcTorol', 'data-id': n.id, text: S.torles === n.id ? 'Biztosan törlöd? (a naplójával együtt)' : 'Törlés'}),
  )) : [h('li', {class: 'halk', text: db ? 'Még nincs NPC. Az „Új NPC” gombbal hozhatsz létre egyet.' : 'Az adattár nélkül nem lehet NPC-t menteni.'})]));
}

function rajzolNaplo() {
  const sel = $e('naploNpc');
  sel.replaceChildren(h('option', {value: '', text: '— válassz NPC-t —'}), ...S.npc.map(n => h('option', {value: n.id, text: n.nev})));
  sel.value = S.npcId;
  const c = $e('naploLista'); c.replaceChildren();
  if (!S.npcId) return;
  const l = S.naplo.filter(n => n.npcId === S.npcId).sort((a, b) => a.ido - b.ido);
  if (!l.length) { c.append(h('p', {class: 'halk', text: 'Még nincs bejegyzés ennél az NPC-nél.'})); return; }
  for (const n of l) {
    const mondat = n.kimondott !== null && n.valaszok[n.kimondott] ? (n.sajatSzoveg || n.valaszok[n.kimondott].mondat) : '';
    c.append(h('article', {class: 'napl'},
      h('div', {class: 'halk', text: new Date(n.ido).toLocaleString('hu-HU') + (n.kerdezo ? ' · ' + n.kerdezo : '') + ' · ' + (FORRAS_CIM[n.beallitas.forras] || '') + (n.beallitas.webForrasNelkul ? ' · 🌐 források nélkül' : '')
        + ' · ' + (n.beszelgetesId ? ((S.beszelgetes.find(b => b.id === n.beszelgetesId) || {}).cim || 'Beszélgetés') : 'Korábbi kérdések')}),
      h('div', {}, h('strong', {text: 'Kérdés: '}), n.kerdes),
      mondat ? h('div', {class: 'mondta', text: '✓ ' + mondat}) : h('div', {class: 'halk', text: '(nem választottak ki választ)'}),
      n.vegleges ? h('div', {class: 'vegleges', text: 'Végleges válasz: ' + n.vegleges}) : null,
      n.megjegyzes ? h('div', {class: 'halk', text: 'Megjegyzés: ' + n.megjegyzes}) : null,
      n.valaszok.length ? h('details', {}, h('summary', {text: 'A többi javaslat'}), ...n.valaszok.map(v => h('p', {}, h('strong', {text: v.cim + ': '}), v.mondat))) : null,
      n.webForrasok.length ? h('div', {class: 'halk'}, '🌐 ', ...n.webForrasok.flatMap(f => [h('a', {href: f.url, target: '_blank', rel: 'noopener noreferrer', text: f.cim || f.url}), ' '])) : null));
  }
}

function mappaNevek() {
  const ki = new Set();
  for (const f of S.fajlok) { const r = f.fajl.split('/'); if (r.length > 1 && !r[0].startsWith('.')) ki.add(r[0]); }
  return [...ki].sort((a, b) => a.localeCompare(b, 'hu'));
}

function rajzolBeall() {
  const c = $e('beallTartalom'), nevek = mappaNevek();
  c.replaceChildren(
    h('h2', {text: 'Beállítások'}),
    beallZarolt() ? h('p', {class: 'figyelem', text: 'A beállítások csak az adatok betöltése után módosíthatók (így nem íródik felül a mentett beállítás).'}) : null,
    h('p', {class: 'halk', id: 'webDiag', text: 'Webes keresés a platform szerint: ' + WEB_ALLAPOT_CIM[webAllapot()]}),
    h('h2', {text: 'Jegyzet-mappák'}),
    h('p', {class: 'halk', text: 'Mappa NEVÉT kell megadni (pl. egy almappa neve), nem útvonalat. A nevek a kiválasztott mappa almappái közül is választhatók (kattints rájuk); vesszővel több is megadható.'}),
    ...Object.keys(MAPPA_CIM).map(t => h('div', {class: 'mezo'}, h('span', {text: MAPPA_CIM[t]}),
      h('input', {type: 'text', 'data-mappa': t, value: S.beall.mappak[t].join(', '), placeholder: 'mappa neve', disabled: beallZarolt()}),
      h('div', {class: 'gombsor'}, ...nevek.map(n => h('button', {type: 'button', 'data-act': 'mappaValaszt', 'data-tipus': t, 'data-nev': n, class: S.beall.mappak[t].includes(n) ? 'fo' : '', disabled: beallZarolt(), text: n}))))),
    h('h2', {text: 'Alapból kimaradó jegyzetek – bekapcsolható'}),
    ...[['felvonas', 'Felvonásonkénti session-mappák'], ['jatekos', 'Játékoskarakterek (fájlonként legfeljebb ' + L.KORLAT.jatekos + ' karakter)'], ['regi', 'Régi anyagok']]
      .map(([k, cim]) => h('label', {class: 'mezo'}, h('input', {type: 'checkbox', 'data-kapcsolo': k, checked: S.beall.kapcsolok[k], disabled: beallZarolt()}), ' ' + cim)),
    h('p', {class: 'halk', text: 'A ponttal kezdődő mappák, a képek és a teendők soha nem mennek el.'}));
}

// ---------- NPC-szerkesztő ----------
const SZOVEG_MEZOK = L.PROFIL_SZOVEG_MEZOK;
function ujJatekosSor() { return {nev: '', viszony: 'semleges', szoveg: ''}; }

function szerkOlvas() {
  const q = s => document.querySelector('#npcSzerkeszto ' + s);
  if (!q('[data-mezo="nev"]')) return S.szerk;
  const p = {nev: q('[data-mezo="nev"]').value, aliasok: q('[data-mezo="aliasok"]').value.split(','), dmJegyzet: q('[data-mezo="dmJegyzet"]').value,
    alapMennyit: q('[data-mezo="alapMennyit"]').value,
    kapcsolat: {csapat: q('[data-mezo="csapat"]').value, szoveg: q('[data-mezo="kapcsolatSzoveg"]').value, jatekosok: [...document.querySelectorAll('#npcSzerkeszto [data-jsor]')].map(r => ({
      nev: r.querySelector('[data-j="nev"]').value, viszony: r.querySelector('[data-j="viszony"]').value, szoveg: r.querySelector('[data-j="szoveg"]').value}))}};
  for (const m of SZOVEG_MEZOK) p[m] = q('[data-mezo="' + m + '"]').value;
  S.szerk = p;
  return p;
}

function rajzolSzerkeszto() {
  const c = $e('npcSzerkeszto'); c.replaceChildren();
  c.hidden = S.szerk === null;
  if (S.szerk === null) return;
  const p = S.szerk;
  const mezo = (cim, elem, m) => h('label', {class: 'mezo'}, h('span', {text: cim}), elem, m && S.szerkFigyelem[m] ? h('span', {class: 'figyelem', text: S.szerkFigyelem[m]}) : null);
  const sel = (lista, ertek, attr) => h('select', attr, ...lista.map(x => h('option', {value: x, text: x === 'amennyit' ? MENNYIT_CIM[x] : (KAPCSOLAT_CIM[x] || MENNYIT_CIM[x]), selected: x === ertek})));
  c.append(
    h('h2', {text: S.szerkId ? 'NPC szerkesztése' : 'Új NPC'}),
    mezo('Név', h('input', {type: 'text', 'data-mezo': 'nev', value: p.nev, maxlength: 200})),
    mezo('Aliasok (vesszővel elválasztva)', h('input', {type: 'text', 'data-mezo': 'aliasok', value: (p.aliasok || []).join(', ')})),
    h('div', {class: 'gombsor'}, h('button', {type: 'button', 'data-act': 'aliasJegyzetbol', id: 'aliasGomb', hidden: true, text: 'Aliasok a jegyzetből'})),
    ...SZOVEG_MEZOK.map(m => mezo(MEZO_CIM[m], h('textarea', {'data-mezo': m, rows: 2, value: p[m] || ''}), m)),
    mezo('Mennyit árul el alapból', sel(L.MENNYIT, p.alapMennyit || 'amennyit', {'data-mezo': 'alapMennyit'})),
    h('h2', {text: 'Kapcsolat a csapattal'}),
    mezo('Viszony', sel(L.KAPCSOLATOK, p.kapcsolat.csapat, {'data-mezo': 'csapat'})),
    mezo('Megjegyzés', h('textarea', {'data-mezo': 'kapcsolatSzoveg', rows: 2, value: p.kapcsolat.szoveg || ''})),
    h('h2', {text: 'Kapcsolat játékosonként'}),
    ...p.kapcsolat.jatekosok.map((j, i) => h('div', {class: 'sor', 'data-jsor': i},
      h('input', {type: 'text', 'data-j': 'nev', value: j.nev, placeholder: 'karakter neve', maxlength: 100}),
      sel(L.KAPCSOLATOK, j.viszony, {'data-j': 'viszony'}),
      h('input', {type: 'text', 'data-j': 'szoveg', value: j.szoveg, placeholder: 'megjegyzés'}),
      h('button', {type: 'button', 'data-act': 'jatekosTorol', 'data-i': i, text: '✕'}))),
    h('div', {class: 'gombsor'}, h('button', {type: 'button', 'data-act': 'jatekosUj', text: '＋ Játékos-kapcsolat'})),
    mezo('Mesélői jegyzet (csak neked, de a válaszadó látja)', h('textarea', {'data-mezo': 'dmJegyzet', rows: 3, value: p.dmJegyzet || ''}), 'dmJegyzet'),
    h('h2', {text: '✨ Vázlat jegyzetből / netről'}),
    mezo('Keresés a neten ehhez a profilhoz (ez kimegy a keresőbe; üresen hagyva nincs keresés)', h('input', {type: 'text', id: 'vazlatKereso', value: S.szerkKereso, maxlength: 200, autocomplete: 'off'})),
    h('p', {class: 'halk', text: 'Ha saját, kitalált név, hagyd üresen. Ismert lore-figuránál írd be a nevét – a jegyzet akkor is elsőbbséget kap. Csak az üres mezőket tölti ki, és a Mentéssel íródik a profilba.'}),
    h('div', {class: 'gombsor'}, h('button', {type: 'button', 'data-act': 'vazlatSzerkesztoben', text: '✨ Vázlat jegyzetből / netről'}), h('button', {type: 'button', id: 'szerkMegall', 'data-act': 'megall', hidden: !S.fut, text: '⏹ Megállítás'})),
    h('p', {class: 'figyelem', id: 'szerkVazlatSor', hidden: !S.vazlatUzenet, text: S.vazlatUzenet}),
    h('div', {class: 'gombsor'},
      h('button', {type: 'button', class: 'fo', 'data-act': 'npcMent', text: 'Mentés'}),
      h('button', {type: 'button', 'data-act': 'npcMegse', text: 'Mégse'})));
  aliasGombFrissit();
}

// az NPC saját jegyzete a kiválasztott mappában (név vagy alias a fájlnév)
function sajatJegyzetFajl(nevek) {
  const jel = L.jegyzetForrasok(S.fajlok.map(f => f.fajl), S.beall).filter(x => x.tipus === 'npc').map(x => x.fajl);
  const talalt = L.sajatJegyzet(jel, nevek);
  return talalt.length ? S.fajlok.find(f => f.fajl === talalt[0]) : null;
}
function aliasGombFrissit() {
  const g = $e('aliasGomb'); if (!g) return;
  const p = szerkOlvas();
  g.hidden = !sajatJegyzetFajl([p.nev, ...p.aliasok]);
}

function fajlOlvas(f) {
  if (!S.fajlSzoveg.has(f.fajl)) S.fajlSzoveg.set(f.fajl, Promise.resolve().then(() => f.file.text()).catch(() => { S.olvasHiba = true; return ''; }));
  return S.fajlSzoveg.get(f.fajl);
}

// ---------- jegyzetek ----------
// a betöltött jegyzetekből (beolvasott fájlok és kézi szövegek) a megadott nevekhez illő részletek
async function jegyzetReszletek(nevek) {
  const kell = [];
  for (const j of L.jegyzetForrasok(S.fajlok.map(f => f.fajl), S.beall)) {
    if (j.tipus === 'npc' && !L.sajatJegyzet([j.fajl], nevek).length) continue;
    const f = S.fajlok.find(x => x.fajl === j.fajl);
    kell.push({fajl: j.fajl, tipus: j.tipus, szoveg: await fajlOlvas(f)});
  }
  for (const x of S.kezi) kell.push({...x, tipus: x.tipus === 'session' && L.sajatJegyzet([x.fajl.split('/').pop()], nevek).length ? 'npc' : x.tipus});
  return L.reszletekEpites(kell, nevek);
}

async function jegyzetFrissit() {
  if (!S) return;
  const sajat = S, token = ++S.jegyzetToken, p = aktNpc();
  if (!p) { S.jegyzetek = []; rajzolElonezet(); return; }
  const reszek = await jegyzetReszletek([p.nev, ...p.aliasok]);
  if (S !== sajat || token !== S.jegyzetToken) return;
  S.jegyzetek = reszek;
  rajzolElonezet();
}

// a „keresés a neten ehhez a profilhoz” mező alapértéke: a név, ha nincs a betöltött jegyzetekben (vagy nincs jegyzet); különben üres
async function keresoAlap(nev) {
  if (!S.fajlok.length && !S.kezi.length) return nev;
  try { return (await jegyzetReszletek([nev])).length ? '' : nev; } catch { return ''; }
}

function fajlokBetolt(lista) {
  S.fajlok = []; S.fajlSzoveg = new Map(); S.kivett = new Set();
  if (S.olvasHiba) { S.olvasHiba = false; S.hiba = ''; rajzolHiba(); } // az újbóli kiválasztás megoldja az újraolvasás hibáját
  for (const file of lista) {
    const rel = String(file.webkitRelativePath || file.name || '').replace(/\\/g, '/').split('/').filter(Boolean);
    if (rel.length > 1) rel.shift(); // az első szegmens a kiválasztott mappa maga
    if (rel.length) S.fajlok.push({fajl: rel.join('/'), file});
  }
  rajzolBeall(); return jegyzetFrissit();
}

async function mdFeltoltes(lista) {
  for (const file of lista) {
    if (!/\.md$/i.test(file.name || '')) continue;
    S.kezi.push({fajl: 'Feltöltött/' + file.name, tipus: 'session', szoveg: await file.text()});
  }
  return jegyzetFrissit();
}

const beallZarolt = () => S.betoltes === 'var' || S.betoltes === 'ido' || S.betoltes === 'hiba';
function beallMent() {
  if (beallZarolt()) return;
  S.beall = L.normBeallitas(S.beall);
  const uj = JSON.stringify(S.beall);
  if (uj !== S.beallMentett) { S.beallMentett = uj; irj('beallitas/alap', () => Kapu.db.doc('beallitas/alap').set(L.normBeallitas(S.beall))); }
  rajzolBeall(); jegyzetFrissit();
}

// ---------- futtatás ----------
function hibaKezel(e, megtart) {
  const t = sampleHiba(e);
  if (t.tiltva) S.sampleTiltva = t.szoveg;
  // megtart: a profiljavaslat hívása hiúsult meg – a már mentett válaszkártyákhoz nem nyúlunk
  if (t.torol && !megtart) { S.kartyak = []; S.megszakadt = false; }
  if (t.reszeredmeny && S.kartyak.length && !megtart) S.megszakadt = true;
  if (t.csendes) { if (!megtart) { S.kartyak = []; S.megszakadt = false; } S.uzenet = 'Megállítva.'; }
  else if (!t.tiltva) hibaMutat(megtart ? 'A profiljavaslat nem készült el (a válaszok megmaradtak). ' + t.szoveg : t.szoveg);
  return t;
}

function futKezd(uzenet) { S.fut = true; S.leall = false; S.uzenet = uzenet; S.hiba = ''; rajzol(); }
function futVege() { S.fut = false; S.ac = null; rajzol(); }

async function temaJavasol(u) {
  const sajat = S;
  futKezd('Keresési téma javaslata…');
  try {
    const r = await Kapu.sample.json(L.netesTemaUzenet(u.kerdes), {modelTier: 'quick', signal: ujSignal()});
    if (S !== sajat) return;
    $e('tema').value = L.normTema(r && r.tema);
    S.temaAllapot = 'javaslat'; S.uzenet = 'Nézd át a témát: csak ez megy ki a webes keresésbe.';
  } catch (e) { if (S === sajat) hibaKezel(e); }
  if (S === sajat) futVege();
}

// A beírt NPC-név feloldása küldéskor: meglévő név / alias → az az NPC lesz a kiválasztott (a csúszkák maradnak).
// Ismeretlen névnél megnyitja az ablakot, és igazat ad (a küldés megáll); üres névnél a mostani választás marad.
function npcFeloldas() {
  const nev = $e('npcKereso').value.trim();
  if (!nev) return false;
  const m = L.nevEgyezes(nev, S.npc);
  if (m) { npcValasztva(m.id, true); return false; }
  const hasonlo = L.hasonloNpc(nev, S.npc);
  const j = {nev: nev.slice(0, 200), hasonlo: hasonlo ? hasonlo.id : '', kereso: nev.slice(0, 200), sajat: false, alap: null};
  S.ujNpc = j; S.hiba = '';
  // a jegyzeteket aszinkron olvassa: a DM közben beírt szövegét az eredmény nem írja felül
  const sajat = S;
  j.alap = keresoAlap(j.nev).then(v => { if (!j.sajat) j.kereso = v; if (S === sajat && S.ujNpc === j) rajzolUjNpc(); });
  rajzol();
  return true;
}

// ---------- profilvázlat ----------
const megallt = () => S.leall; // a Megállítás a lánc minden szakaszában leállítja a folytatást

// Jegyzetrészletek + (ha van keresőszöveg) webes összefoglaló → vázlat. A webes hívásba CSAK a keresőszöveg megy.
// Kimenet: {vazlat} | {hiba: 'forras' | 'vazlat'} | {megallt: true}. A hívó állapota (futKezd / futVege) a hívóé.
async function vazlatKeszit(nev, nevek, kereso) {
  const sajat = S;
  const reszek = L.reszletValogatas(await jegyzetReszletek(nevek), undefined, []);
  if (S !== sajat || megallt()) return {megallt: true};
  const tema = L.normTema(kereso);
  let web = '', valodi = false, webHiba = false;
  if (tema) {
    S.uzenet = 'Webes keresés a profilhoz…'; rajzolUrlapGombok();
    try {
      const r = await Kapu.sample(L.webUzenet(tema), {...L.webBeallitas(), signal: ujSignal()});
      if (S !== sajat) return {megallt: true};
      web = typeof r.text === 'string' ? r.text.trim() : '';
      valodi = L.normNaplo({webForrasok: (Array.isArray(r.sources) ? r.sources : []).map(f => ({cim: f && f.title, url: f && f.url}))}).webForrasok.length > 0;
    } catch (e) {
      if (S !== sajat) return {megallt: true};
      const t = sampleHiba(e);
      if (t.tiltva) S.sampleTiltva = t.szoveg;
      if (t.csendes) return {megallt: true};
      webHiba = true;
    }
  }
  if (megallt()) return {megallt: true};
  if (!reszek.length && !web) return {hiba: 'forras', webHiba};
  S.uzenet = 'Profilvázlat készül…'; rajzolUrlapGombok();
  const bemenet = L.profilVazlatUzenet(nev, reszek.map(r => ({fajl: L.nevFajl(r.fajl), szoveg: r.szoveg})), web, valodi);
  if (S.limit && S.limit.maxPromptBytes && L.bemenetMeret(bemenet) > S.limit.maxPromptBytes) return {hiba: 'vazlat', webHiba};
  let r;
  try { r = await Kapu.sample.json(bemenet, {...L.kerdesBeallitas(), signal: ujSignal()}); }
  catch (e) {
    if (S !== sajat) return {megallt: true};
    const t = sampleHiba(e);
    if (t.tiltva) S.sampleTiltva = t.szoveg;
    return t.csendes ? {megallt: true} : {hiba: 'vazlat', webHiba};
  }
  if (S !== sajat || megallt()) return {megallt: true};
  const ell = L.profilVazlatEllenorzes(r, reszek.length > 0); // jegyzetrészlet nélkül a titok nem jöhet
  return ell.ok ? {vazlat: ell.vazlat, webHiba} : {hiba: 'vazlat', webHiba};
}

// a vázlat (vagy a hiánya) üzenete; a vegso a „nem készült el” mondat vége (a szerkesztőben más)
function vazlatSzoveg(e, vegso) {
  if (e.vazlat) return e.webHiba ? 'A webes keresés nem sikerült – a vázlat csak jegyzetből készült.' : '';
  if (e.hiba === 'forras') return e.webHiba ? 'A webes keresés nem sikerült, jegyzet sincs' + vegso : 'Nincs jegyzet és netes keresés' + vegso;
  return 'A profilvázlat nem készült el' + vegso;
}

// a vázlat a nyitott szerkesztőbe: csak az üres mezőkbe (a DM beírt szövegét nem írja felül)
function szerkbeVazlat(vazlat) {
  const p = szerkOlvas(), a = L.profilVazlatAlkalmaz(p, vazlat);
  for (const m of SZOVEG_MEZOK) if (!String(p[m] || '').trim()) p[m] = a[m];
  p.aliasok = a.aliasok; p.kapcsolat.csapat = a.kapcsolat.csapat;
  rajzolSzerkeszto();
}

// a vázlat a friss profilba (csak az üres mezők), csak valódi változásnál írva; nyitott szerkesztőnél ott is
function vazlatAlkalmaz(id, vazlat) {
  const i = S.npc.findIndex(x => x.id === id);
  if (i >= 0) {
    const regi = S.npc[i], uj = L.profilVazlatAlkalmaz(regi, vazlat);
    if (JSON.stringify({...L.normProfil(regi), modositva: 0}) !== JSON.stringify({...uj, modositva: 0})) {
      const mentett = {...uj, modositva: Date.now()};
      S.npc[i] = {id, ...mentett};
      irj('npc/' + id, () => Kapu.db.doc('npc/' + id).set(mentett));
    }
  }
  if (S.szerkId === id && S.szerk) szerkbeVazlat(vazlat);
}

async function kuld(ujra) {
  if (S.fut || S.mentesFolyik || !Kapu.sample || S.sampleTiltva) return;
  const sajat = S, nev = $e('npcKereso').value.trim();
  if (ujra && nev) { const m = L.nevEgyezes(nev, S.npc); if (!m || m.id !== S.npcId) ujra = false; } // más NPC-re oldódik fel: új küldésként fut
  if (!ujra && nev && !$e('kerdes').value.trim()) return hibaMutat('Írd be a kérdést.'); // ismeretlen névnél se jöjjön létre NPC kérdés nélkül
  const n0 = aktNaplo();
  if (n0 && S.veg.id === n0.id && vegValtozott(n0)) { // a mentetlen végleges válasz / megjegyzés előbb mentődik
    futKezd('A végleges válasz mentése…'); S.mentesFolyik = true; let mentve = false;
    try { mentve = await veglegesMentes(n0); } finally { if (S === sajat) { S.mentesFolyik = false; S.fut = false; } }
    if (S !== sajat) return;
    if (!mentve) return rajzol();
  }
  if (!ujra && npcFeloldas()) return; // ismeretlen név: az ablak dönt
  const u = urlapOlvas(), p = aktNpc();
  if (!p) return hibaMutat('Válassz NPC-t.');
  if (!u.kerdes) return hibaMutat('Írd be a kérdést.');
  const net = u.forras !== 'jegyzet';
  S.hiba = '';
  if (net && (ujra ? S.webTema === null : S.temaAllapot !== 'javaslat')) {
    // Újra kérdezem webes téma nélkül (pl. Folytatás után): előbb témajavaslat, de a nem kimondott kör cseréje megmarad (nem lesz dupla kör)
    if (ujra) { const r0 = aktNaplo(); S.csereId = r0 && r0.kimondott === null ? r0.id : ''; }
    return temaJavasol(u);
  }
  let tema = '';
  if (net && !ujra) {
    tema = L.normTema($e('tema').value);
    if (!tema) return hibaMutat('Add meg a keresési témát.');
  }
  futKezd(net && !ujra ? 'Webes keresés a témára…' : 'Gondolkodik…');
  try {
    // a megkérdezett NPC jegyzetei, megvárva: az előnézet (S.jegyzetek) névváltás után még az előző NPC-é lehet
    const kivett = S.kivett, reszek = u.forras === 'net' ? [] : await jegyzetReszletek([p.nev, ...p.aliasok]);
    if (S !== sajat) return;
    if (megallt()) { S.uzenet = 'Megállítva.'; return futVege(); }
    let web = '', webForrasok = [];
    if (net && ujra) { web = S.webOsszefoglalo; webForrasok = S.webForrasok; }
    else if (net) {
      const r = await Kapu.sample(L.webUzenet(tema), {...L.webBeallitas(), signal: ujSignal()});
      if (S !== sajat) return;
      web = typeof r.text === 'string' ? r.text : '';
      webForrasok = L.normNaplo({webForrasok: (Array.isArray(r.sources) ? r.sources : []).map(f => ({cim: f && f.title, url: f && f.url}))}).webForrasok;
      S.webTema = tema; S.webOsszefoglalo = web; S.webForrasok = webForrasok; S.webForrasNelkul = !webForrasok.length; S.temaAllapot = '';
      $e('tema').value = tema;
    }
    const valasztott = L.reszletValogatas(reszek, undefined, [...kivett]);
    const regi = ujra || (S.csereId && S.csereId === S.naploId) ? aktNaplo() : null, ujraId = regi && regi.kimondott === null ? regi.id : '';
    S.csereId = '';
    const naploEloz = S.naplo.filter(n => n.npcId === p.id && n.id !== ujraId);
    // a jelenet: a beszélgetés korábbi körei, minden NPC-é; a webes hívásba, a témajavaslatba, a vázlatba és a profiljavaslatba nem kerül be
    const jelenet = {korok: beszKorok(S.beszId).map(n => ({...n, npcNev: npcNev(n.npcId)})), kihagyId: ujraId};
    const bemenet = L.valaszBemenet(p, naploEloz, valasztott.map(r => ({fajl: L.nevFajl(r.fajl), szoveg: r.szoveg})), u.forras === 'jegyzet' ? '' : web,
      u.kerdes, u.kerdezo, {mennyit: u.mennyit, kapcsolat: u.kapcsolat}, u.forras !== 'jegyzet' && S.webForrasNelkul, jelenet);
    if (S.limit && S.limit.maxPromptBytes && L.bemenetMeret(bemenet) > S.limit.maxPromptBytes) { hibaMutat('A kérés túl hosszú: vegyél ki jegyzetrészletet.'); return futVege(); }
    S.kartyak = []; S.megszakadt = false; S.uzenet = 'Gondolkodik…'; if (!ujraId) S.naploId = '';
    rajzol();
    let maradek = '';
    const nyers = [];
    const sorFel = sor => { const k = L.kartyaSorbol(sor); if (k) { nyers.push(k); S.kartyak = nyers.map(x => ({...x})); S.uzenet = 'Válaszol…'; rajzolEredmeny(); } };
    const onText = ({delta}) => { const v = L.sorokVagas(maradek, delta); maradek = v.maradek; v.sorok.forEach(sorFel); };
    const r = await Kapu.sample(bemenet, {...L.kerdesBeallitas(), ...(ujra ? {cache: false} : {}), onText, signal: ujSignal()});
    if (S !== sajat) return;
    if (maradek.trim()) sorFel(maradek);
    if (!nyers.length && typeof r.text === 'string') r.text.split('\n').forEach(sorFel);
    const ell = L.valaszEllenorzes({valaszok: nyers});
    if (!ell.ok) { S.kartyak = []; hibaMutat(ell.hiba); return futVege(); }
    S.kartyak = ell.valaszok;
    await naploMent(p, u, tema, webForrasok, valasztott, ujraId);
    S.uzenet = 'Kész. Ha az NPC kimondott egy választ, jelöld meg a „✓ Ezt mondta” gombbal.';
  } catch (e) { if (S === sajat) hibaKezel(e); }
  if (S === sajat) futVege();
}

let utolsoIdo = 0;
async function naploMent(p, u, tema, webForrasok, valasztott, ujraId) {
  const id = ujraId || ujId();
  const regi = ujraId ? S.naplo.find(n => n.id === ujraId) : null;
  utolsoIdo = Math.max(Date.now(), utolsoIdo + 1);
  const ido = regi ? regi.ido : utolsoIdo, iras = [];
  let bId = regi && regi.beszelgetesId ? regi.beszelgetesId : S.beszId;
  if (!bId) { // az első kérdés hozza létre a beszélgetést (automatikus cím; később csak kézzel íródik át)
    bId = ujId();
    const b = L.normBeszelgetes({cim: L.beszelgetesCim(u.kerdes, ido), letrehozva: ido});
    S.beszelgetes.push({id: bId, ...b}); S.beszId = bId;
    iras.push(irj('beszelgetes/' + bId, () => Kapu.db.doc('beszelgetes/' + bId).set(b)));
  }
  const bej = L.normNaplo({npcId: p.id, ido, beszelgetesId: bId, kerdes: u.kerdes, kerdezo: u.kerdezo,
    beallitas: {mennyit: u.mennyit, kapcsolat: u.kapcsolat, webForrasNelkul: u.forras !== 'jegyzet' && S.webForrasNelkul, forras: u.forras, netesTema: u.forras === 'jegyzet' ? '' : tema || S.webTema || ''},
    valaszok: S.kartyak, kimondott: null, vegleges: regi ? regi.vegleges : '', megjegyzes: regi ? regi.megjegyzes : '', jegyzetForrasok: valasztott.map(r => L.nevFajl(r.fajl)), webForrasok: u.forras === 'jegyzet' ? [] : webForrasok});
  const i = S.naplo.findIndex(n => n.id === id);
  if (i >= 0) S.naplo[i] = {id, ...bej}; else S.naplo.push({id, ...bej});
  S.naploId = id;
  iras.push(irj('naplo/' + id, () => Kapu.db.doc('naplo/' + id).set(bej)));
  await Promise.all(iras);
}

async function mondta(i) {
  const n = aktNaplo(), k = S.kartyak[i];
  if (!n || !k || S.fut) return;
  const sajat = S;
  const sz = kartyaSzoveg(i).trim();
  const regiKi = n.kimondott, regiSz = n.sajatSzoveg;
  n.kimondott = i; n.sajatSzoveg = sz && sz !== k.mondat ? sz.slice(0, L.KORLAT.mezo) : '';
  vegBetolt(n);
  // a végleges mezőt előtölti, de a DM saját szövegét nem írja felül (csak az üreset vagy a korábbi előtöltést)
  if (sz && (S.veg.v === '' || S.veg.v === S.veg.elotolt)) { S.veg.v = sz.slice(0, L.KORLAT.mezo); S.veg.elotolt = S.veg.v; }
  rajzolEredmeny();
  if (regiKi !== i || regiSz !== n.sajatSzoveg) await irj('naplo/' + n.id, () => Kapu.db.doc('naplo/' + n.id).update({kimondott: i, sajatSzoveg: n.sajatSzoveg}));
  if (S !== sajat) return;
  await javaslatKeszit(n);
}

async function javaslatKeszit(n) {
  const sajat = S, p = S.npc.find(x => x.id === n.npcId);
  if (!p || !Kapu.sample || S.sampleTiltva || S.javaslat.some(j => j.naploId === n.id)) return;
  futKezd('Profiljavaslat készül…');
  try {
    const r = await Kapu.sample.json(L.profilJavaslatUzenet(p, n, S.naplo.filter(x => x.npcId === p.id)), {...L.kerdesBeallitas(), signal: ujSignal()});
    if (S !== sajat) return;
    const e = L.javaslatEllenorzes(r);
    if (!e.ok) { hibaMutat(e.hiba); return futVege(); }
    const mezok = {};
    for (const [m, uj] of Object.entries(e.mezok)) if (uj !== (p[m] || '')) mezok[m] = uj;
    if (!Object.keys(mezok).length) { S.uzenet = 'Nincs javasolt profilváltozás.'; return futVege(); }
    const d = L.normJavaslat({npcId: p.id, naploId: n.id, mezok, allapot: 'var'});
    const id = ujId();
    S.javaslat.push({id, ...d});
    S.uzenet = 'Profiljavaslat érkezett: nézd át lent.';
    await irj('javaslat/' + id, () => Kapu.db.doc('javaslat/' + id).set(d));
  } catch (er) { if (S === sajat) hibaKezel(er, true); }
  if (S === sajat) futVege();
}

function javLezar(j, m, elfogadva) {
  delete j.mezok[m];
  if (elfogadva) j.elfogadott = true;
  if (!Object.keys(j.mezok).length) j.allapot = j.elfogadott ? 'elfogadva' : 'elvetve';
  const d = L.normJavaslat(j);
  if (Kapu.db) irj('javaslat/' + j.id, () => Kapu.db.doc('javaslat/' + j.id).set(d));
  rajzolJavaslatok();
}

// ---------- események ----------
const AKCIOK = {
  ful(a) { if (S.szerk !== null) szerkOlvas(); S.ful = a.dataset.ful; rajzol(); },
  kuld() { return kuld(false); },
  ujra() { return kuld(true); },
  megall() { S.leall = true; if (S.ac) S.ac.abort(); },
  async ujNpcLetrehoz() {
    const j = S.ujNpc;
    if (!j || S.fut) return;
    const sajat = S, id = ujId(), p = L.normProfil({nev: j.nev, letrehozva: Date.now(), modositva: Date.now()});
    S.ujNpc = null;
    if (!p.nev) return rajzol();
    S.npc.push({id, ...p}); S.npc.sort((a, c) => a.nev.localeCompare(c.nev, 'hu'));
    npcValasztva(id, true);
    futKezd('Az NPC létrehozása…'); vazlatUzenetMutat('');
    const ok = await irj('npc/' + id, () => Kapu.db.doc('npc/' + id).set(p));
    if (S !== sajat) return;
    if (!ok && Kapu.db) { // nem mentődött: a profil nem marad meg, és a kérdés sem fut
      S.fut = false;
      S.npc = S.npc.filter(x => x.id !== id);
      const hiba = S.hiba; // az npcValasztva törölné a mentési hibát
      if (S.npcId === id) { npcValasztva(''); $e('npcKereso').value = p.nev; }
      S.hiba = hiba; return rajzol();
    }
    if (S.leall) { S.uzenet = 'Megállítva.'; return futVege(); }
    // profilvázlat a jegyzetből és (ha a DM kéri) a netről, a kérdés ELŐTT; hiba esetén a profil csak a nevet kapja
    if (Kapu.sample && !S.sampleTiltva) {
      await j.alap; // a keresőmező alapértéke (jegyzetben van-e a név) kész legyen, mielőtt kiolvassuk
      if (S !== sajat) return;
      if (S.leall) { S.uzenet = 'Megállítva.'; return futVege(); }
      const e = await vazlatKeszit(p.nev, [p.nev], j.kereso);
      if (S !== sajat) return;
      if (e.megallt) { S.uzenet = 'Megállítva.'; return futVege(); }
      if (e.vazlat) vazlatAlkalmaz(id, e.vazlat);
      vazlatUzenetMutat(vazlatSzoveg(e, ' – a profil csak a nevet kapta.'));
      await jegyzetFrissit();
      if (S !== sajat) return;
      if (S.leall) { S.uzenet = 'Megállítva.'; return futVege(); }
    }
    S.fut = false; S.ac = null; rajzol();
    return kuld(false);
  },
  // a nyitott szerkesztőben: vázlat jegyzetből / netről, csak az üres mezőkbe; a Mentéssel íródik a profilba
  async vazlatSzerkesztoben() {
    if (S.szerk === null || S.fut || !Kapu.sample || S.sampleTiltva) return;
    const p = szerkOlvas(), nev = String(p.nev || '').trim();
    if (!nev) return hibaMutat('Előbb add meg az NPC nevét.');
    const sajat = S, szId = S.szerkId;
    vazlatUzenetMutat('');
    futKezd('Profilvázlat készül…');
    if (!S.szerkKeresoSajat && S.szerkKeresoAlap) { await S.szerkKeresoAlap; if (S !== sajat) return; if (S.leall) { S.uzenet = 'Megállítva.'; return futVege(); } }
    const e = await vazlatKeszit(nev, [nev, ...p.aliasok.map(x => String(x).trim()).filter(Boolean)], S.szerkKereso);
    if (S !== sajat) return;
    if (e.megallt) { S.uzenet = 'Megállítva.'; return futVege(); }
    if (e.vazlat) {
      if (S.szerk !== null && S.szerkId === szId) { szerkbeVazlat(e.vazlat); vazlatUzenetMutat(vazlatSzoveg(e, '.') || 'A vázlat a szerkesztőbe került (csak az üres mezőket töltötte ki). A Mentéssel íródik a profilba.'); }
    } else vazlatUzenetMutat(vazlatSzoveg(e, '.'));
    futVege();
  },
  ujNpcHasonlo() {
    const j = S.ujNpc, n = j && S.npc.find(x => x.id === j.hasonlo);
    if (!n) return;
    S.ujNpc = null; npcValasztva(n.id, true);
    return kuld(false);
  },
  ujBeszelgetes() { if (!S.fut && !S.mentesFolyik && S.beszId) beszValtas(''); },
  beszFolytat(a) { if (!S.fut && !S.mentesFolyik && (S.beszelgetes.some(b => b.id === a.dataset.id) || beszKorok(a.dataset.id).length)) beszValtas(a.dataset.id); },
  beszLista() { S.beszNyitva = !S.beszNyitva; rajzolBeszelgetes(); },
  ujNpcMegse() { S.ujNpc = null; rajzolUjNpc(); },
  async veglegesMent() {
    const n = aktNaplo();
    if (!n || S.fut || S.mentesFolyik || !vegValtozott(n)) return; // futás közben (pl. profiljavaslat) nem ment: utána mentve a javaslat újra készül
    const sajat = S;
    S.mentesFolyik = true;
    try { await veglegesMentes(n); } finally { if (S === sajat) S.mentesFolyik = false; }
    if (S === sajat) rajzol();
  },
  mondta(a) { return mondta(+a.dataset.i); },
  masol(a) {
    const sz = kartyaSzoveg(+a.dataset.i);
    const cb = navigator.clipboard;
    if (!cb) return hibaMutat('A vágólap itt nem érhető el, jelöld ki és másold a szöveget.');
    return cb.writeText(sz).then(() => { S.hiba = ''; S.uzenet = 'Kimásolva.'; rajzolHiba(); rajzolUrlapGombok(); }, () => hibaMutat('A másolás nem sikerült: jelöld ki és másold a szöveget.'));
  },
  javElfogad(a) {
    const j = S.javaslat.find(x => x.id === a.dataset.jid), m = a.dataset.mezo, p = j && S.npc.find(x => x.id === j.npcId);
    if (!j || !p || !(m in j.mezok)) return;
    if (S.szerkId === p.id && S.szerk) {
      const mostani = szerkOlvas();
      if (String(mostani[m] || '').trim() === String(p[m] || '').trim()) mostani[m] = j.mezok[m];
      else S.szerkFigyelem[m] = 'A javaslatot elfogadtad, de ebben a mezőben közben te is átírtál valamit: a szerkesztőben a saját szöveged maradt (mentéskor ez íródik be). Ha a javaslatot akarod, másold be.';
      rajzolSzerkeszto();
    }
    const uj = {id: p.id, ...L.profilAlkalmaz(p, {[m]: j.mezok[m]}), modositva: Date.now()};
    S.npc[S.npc.findIndex(x => x.id === p.id)] = uj;
    const {id, ...doksi} = uj;
    irj('npc/' + id, () => Kapu.db.doc('npc/' + id).set(L.normProfil(doksi)));
    javLezar(j, m, true); rajzol();
  },
  javElvet(a) { const j = S.javaslat.find(x => x.id === a.dataset.jid); if (j && a.dataset.mezo in j.mezok) javLezar(j, a.dataset.mezo, false); },
  npcUj() { S.szerkId = ''; S.szerkFigyelem = {}; S.szerk = L.normProfil({}); S.szerk.kapcsolat.jatekosok = []; S.szerkKereso = ''; S.szerkKeresoSajat = false; S.szerkKeresoAlap = null; vazlatUzenetMutat(''); rajzolSzerkeszto(); },
  npcSzerkeszt(a) {
    const p = S.npc.find(x => x.id === a.dataset.id); if (!p) return;
    S.szerkFigyelem = {}; S.szerkId = p.id; S.szerk = structuredClone(p); S.torles = '';
    S.szerkKereso = ''; S.szerkKeresoSajat = false; vazlatUzenetMutat('');
    const sajat = S, id = p.id;
    S.szerkKeresoAlap = keresoAlap(p.nev).then(v => { // a jegyzetek aszinkron olvasódnak: a DM beírt szövegét nem írja felül
      if (S !== sajat || S.szerkId !== id || S.szerkKeresoSajat) return;
      S.szerkKereso = v; const e = $e('vazlatKereso'); if (e) e.value = v;
    });
    rajzolSzerkeszto(); rajzolNpcLista();
  },
  npcMegse() { S.szerkId = null; S.szerk = null; rajzolSzerkeszto(); },
  jatekosUj() { szerkOlvas(); S.szerk.kapcsolat.jatekosok.push(ujJatekosSor()); rajzolSzerkeszto(); },
  jatekosTorol(a) { szerkOlvas(); S.szerk.kapcsolat.jatekosok.splice(+a.dataset.i, 1); rajzolSzerkeszto(); },
  aliasJegyzetbol() {
    const p = szerkOlvas(), f = sajatJegyzetFajl([p.nev, ...p.aliasok]);
    if (!f) return;
    return fajlOlvas(f).then(sz => {
      const uj = L.normProfil({aliasok: [...p.aliasok, ...L.frontmatterAliasok(sz)]}).aliasok;
      document.querySelector('#npcSzerkeszto [data-mezo="aliasok"]').value = uj.join(', '); szerkOlvas(); aliasGombFrissit();
    });
  },
  npcMent() {
    const raw = szerkOlvas(), regi = S.szerkId ? S.npc.find(x => x.id === S.szerkId) : null;
    const p = L.normProfil({...raw, letrehozva: regi ? regi.letrehozva : Date.now(), modositva: Date.now()});
    if (!p.nev) return hibaMutat('Az NPC-nek kell név.');
    if (!Kapu.db) return hibaMutat('Az adattár nélkül nem menthető.');
    S.hiba = '';
    const id = regi ? regi.id : ujId();
    const valtozott = !regi || JSON.stringify({...L.normProfil(regi), modositva: 0}) !== JSON.stringify({...p, modositva: 0});
    if (valtozott) {
      const i = S.npc.findIndex(x => x.id === id), uj = {id, ...p};
      if (i >= 0) S.npc[i] = uj; else S.npc.push(uj);
      S.npc.sort((a, c) => a.nev.localeCompare(c.nev, 'hu'));
      irj('npc/' + id, () => Kapu.db.doc('npc/' + id).set(p));
    }
    S.szerkId = null; S.szerk = null; S.npcId = S.npcId || id;
    rajzolSzerkeszto(); rajzol(); jegyzetFrissit();
  },
  npcTorol(a) {
    const id = a.dataset.id;
    if (S.torles !== id) { S.torles = id; const sajat = S; setTimeout(() => { if (S === sajat && S.torles === id) { S.torles = ''; rajzolNpcLista(); } }, 5000); return rajzolNpcLista(); }
    S.torles = ''; S.npc = S.npc.filter(x => x.id !== id);
    irj('npc/' + id, () => Kapu.db.doc('npc/' + id).delete());
    for (const n of S.naplo.filter(x => x.npcId === id)) irj('naplo/' + n.id, () => Kapu.db.doc('naplo/' + n.id).delete());
    if (Kapu.db) Promise.resolve().then(() => Kapu.db.collection('javaslat').where('npcId', '==', id).get()).then(s => s.docs.forEach(d => irj('javaslat/' + d.id, () => Kapu.db.doc('javaslat/' + d.id).delete())), () => hibaMutat('A javaslatok törlése nem sikerült.'));
    S.naplo = S.naplo.filter(x => x.npcId !== id); S.javaslat = S.javaslat.filter(x => x.npcId !== id);
    if (S.npcId === id) { S.npcId = ''; S.kartyak = []; S.naploId = ''; }
    if (S.szerkId === id) { S.szerkId = null; S.szerk = null; rajzolSzerkeszto(); }
    rajzol(); jegyzetFrissit();
  },
  beilleszt() {
    const sz = $e('beillesztes').value.trim();
    if (!sz) return;
    S.kezi.push({fajl: 'Beillesztett: ' + ($e('beillesztesNev').value.trim().slice(0, 100) || 'jegyzet ' + (S.kezi.length + 1)), tipus: 'kezi', szoveg: sz});
    $e('beillesztes').value = ''; $e('beillesztesNev').value = '';
    return jegyzetFrissit();
  },
  keziTorol(a) { S.kezi.splice(+a.dataset.i, 1); return jegyzetFrissit(); },
  // ↻ a kiválasztott mappa fájljait újra beolvassa (a gyorsítótár ürítésével); amit a böngésző már nem tud olvasni
  // (pl. a kiválasztás óta megváltozott vagy törölt fájl), azt a mappa újbóli kiválasztása hozza vissza
  async ujraolvas() {
    if (!S.fajlok.length) { const i = $e('mappaInput'); if (i) i.click(); return; }
    const sajat = S;
    S.fajlSzoveg = new Map(); S.olvasHiba = false; S.hiba = ''; rajzolHiba();
    await jegyzetFrissit();
    if (S !== sajat) return;
    if (S.olvasHiba) hibaMutat('Néhány jegyzet nem olvasható újra (azóta megváltozott vagy törölték): válaszd ki újra a mappát a 📁 gombbal.');
    else { S.uzenet = aktNpc() ? 'Jegyzetek újraolvasva.' : 'Jegyzetek frissítve – válassz NPC-t, hogy lásd, mi megy belőlük.'; rajzolUrlapGombok(); }
  },
  mappaValaszt(a) {
    const l = S.beall.mappak[a.dataset.tipus], n = a.dataset.nev, i = l.indexOf(n);
    if (i >= 0) l.splice(i, 1); else l.push(n);
    beallMent();
  },
  telepit() { return Promise.resolve().then(() => Kapu.desktop.install.request()).then(desktopFrissit, () => hibaMutat('A telepítés nem indult el.')); },
  megnyit() { return Promise.resolve().then(() => Kapu.desktop.install.open()).catch(() => hibaMutat('A megnyitás nem sikerült.')); }
};

// megtart: a csúszkák és a kapcsolat a DM beállításán maradnak (nem a profil alapértékére állnak)
function npcValasztva(id, megtart) {
  const uj = S.npc.find(n => n.id === id) || null;
  $e('npcKereso').value = uj ? uj.nev : '';
  S.ujNpc = null;
  if (id === S.npcId) return rajzolUrlap();
  const n0 = aktNaplo(); // a mentetlen végleges válasz / megjegyzés ne vesszen el a váltáskor
  if (n0 && S.veg.id === n0.id && vegValtozott(n0)) veglegesMentes(n0, false); // háttérmentés: a régi NPC javaslatát nem kéri újra
  S.npcId = id;
  const p = aktNpc();
  if (p && !megtart) { $e('mennyit').value = Math.max(0, L.MENNYIT.indexOf(p.alapMennyit)); $e('kapcsolat').value = p.kapcsolat.csapat; }
  S.kartyak = []; S.naploId = ''; S.csereId = ''; S.megszakadt = false; S.temaAllapot = ''; S.webTema = null; S.webOsszefoglalo = ''; S.webForrasok = []; S.webForrasNelkul = false; S.uzenet = ''; S.hiba = ''; S.vazlatUzenet = '';
  S.kivett = new Set();
  rajzol(); jegyzetFrissit();
}

function npcValaszEsemenyek() {
  document.addEventListener('click', e => {
    const a = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!a || a.disabled || !S) return;
    if (S.torles && a.dataset.act !== 'npcTorol') { S.torles = ''; rajzolNpcLista(); }
    const f = AKCIOK[a.dataset.act];
    if (f) f(a, e);
  });
  document.addEventListener('input', e => {
    if (!S) return;
    const t = e.target;
    if (t.id === 'npcKereso') { S.ujNpc = null; rajzolUrlap(); }
    else if (t.id === 'ujNpcKereso') { if (S.ujNpc) { S.ujNpc.kereso = t.value; S.ujNpc.sajat = true; } }
    else if (t.id === 'vazlatKereso') { S.szerkKereso = t.value; S.szerkKeresoSajat = true; }
    else if (t.id === 'vegleges' || t.id === 'megjegyzes') { S.veg[t.id === 'vegleges' ? 'v' : 'm'] = t.value; rajzolVegleges(); }
    else if (t.id === 'mennyit') $e('mennyitCimke').textContent = MENNYIT_CIM[L.MENNYIT[+t.value]] || '';
    else if (t.id === 'tema' || t.id === 'kerdezo') rajzolTemaFigyelem();
    else if (t.classList && t.classList.contains('kartya-szoveg')) { const k = S.kartyak[+t.dataset.i]; if (k) k.sajat = t.value; }
    else if (t.closest && t.closest('#npcSzerkeszto') && t.dataset && (t.dataset.mezo === 'nev' || t.dataset.mezo === 'aliasok')) aliasGombFrissit();
  });
  document.addEventListener('change', e => {
    if (!S) return;
    const t = e.target;
    if (t.id === 'beszCim') beszAtnevez(t.value);
    else if (t.id === 'npcValaszto' || t.id === 'naploNpc') npcValasztva(t.value);
    else if (t.id === 'npcKereso') { const m = L.nevEgyezes(t.value, S.npc); if (m) npcValasztva(m.id); }
    else if (t.name === 'forras') { S.temaAllapot = ''; rajzol(); jegyzetFrissit(); }
    else if (t.id === 'mappaInput') fajlokBetolt([...t.files]);
    else if (t.id === 'mdInput') { mdFeltoltes([...t.files]); t.value = ''; }
    else if (t.dataset && t.dataset.kivesz) { if (t.checked) S.kivett.delete(t.dataset.kivesz); else S.kivett.add(t.dataset.kivesz); rajzolElonezet(); }
    else if (t.dataset && t.dataset.kapcsolo) { S.beall.kapcsolok[t.dataset.kapcsolo] = t.checked; beallMent(); }
    else if (t.dataset && t.dataset.mappa) {
      const nevek = t.value.split(',').map(x => x.trim()).filter(Boolean);
      if (nevek.some(x => /[\/\\:]/.test(x))) { hibaMutat('Itt egy mappa nevét kell megadni (pl. „Session-ok”), nem útvonalat.'); rajzolBeall(); return; }
      S.hiba = ''; S.beall.mappak[t.dataset.mappa] = nevek; beallMent();
    } else if (t.classList && t.classList.contains('kartya-szoveg')) {
      const n = aktNaplo(), i = +t.dataset.i;
      if (n && n.kimondott === i) { const k = S.kartyak[i], regi = n.sajatSzoveg; n.sajatSzoveg = t.value.trim() !== k.mondat ? t.value.trim().slice(0, L.KORLAT.mezo) : ''; if (n.sajatSzoveg !== regi) irj('naplo/' + n.id, () => Kapu.db.doc('naplo/' + n.id).update({sajatSzoveg: n.sajatSzoveg})); }
    }
  });
}

// ---------- indulás ----------
// opt (csak teszthez): {idokorlat, ujraKeses}. Újra hívható: új állapottal indul (a figyelők egyszer kapcsolódnak fel).
function indit(kapu, opt = {}) {
  if (S && S.ac) S.ac.abort();
  Kapu = kapu; S = ujAllapot(opt);
  for (const id of ['npcKereso', 'kerdezo', 'kerdes', 'beillesztes', 'beillesztesNev', 'tema']) $e(id).value = '';
  $e('mennyit').value = 2; $e('kapcsolat').value = 'semleges'; $e('forras-jegyzet').checked = true;
  $e('tajekoztato').hidden = true; $e('app').hidden = false;
  $e('npcSzerkeszto').replaceChildren(); $e('npcSzerkeszto').hidden = true;
  kapuValtozott();
}

let esemenyekKesz = false;
function npcValaszIndul() {
  const teszt = new URLSearchParams(location.search).has('test');
  if (!teszt && !platform()) return; // Claude nélkül csak a tájékoztató látszik
  if (!esemenyekKesz) { esemenyekKesz = true; npcValaszEsemenyek(); }
  indit(teszt ? alKapu() : valodiKapu(() => kapuValtozott()));
}

window.NpcFelulet = {alKapu, indit, fajlokBetolt, mdFeltoltes, allapot: () => S, urlapOlvas};

npcValaszIndul();
