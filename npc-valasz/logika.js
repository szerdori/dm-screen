// NPC válasz – tiszta logika: tisztítók, séma, kontextus, kérés-összeállítás, jegyzetszűrés.
// DOM, `claude` és közös DM Screen-modul nélkül; sima <script>, az egyetlen kimenete a window.NpcLogika.
// A mappanevek a beállításokból jönnek (az artifact ⚙ Beállításai), a kódban nincs mappanév vagy útvonal.
'use strict';

const KORLAT = {kimondott: 8, friss: 2, jegyzet: 10000, jatekos: 1500, web: 2000, mezo: 4000, dmJegyzet: 8000, idezet: 300, javitas: 5, jelenetKor: 12, jelenetKorHossz: 300, jelenetOsszes: 4000};
const KAPCSOLATOK = ['ellenseges', 'gyanakvo', 'semleges', 'baratsagos', 'szovetseges'];
const MENNYIT = ['semmit', 'keveset', 'amennyit', 'sokat'];
const FORRASOK = ['jegyzet', 'net', 'profil', 'kitalalt'];
const KERDES_FORRAS = ['jegyzet', 'net', 'mindketto'];
const CIMEK = ['Alapértelmezett', 'Őszinte', 'Kitérő', 'Alkut kínál'];
const PROFIL_SZOVEG_MEZOK = ['szerep', 'tud', 'akar', 'szemelyiseg', 'beszedstilus', 'titkok'];

// ---------- tisztítók ----------
const _o = v => v !== null && typeof v === 'object' && !Array.isArray(v);
// vágás után is levágott szélű: kétszer futtatva ugyanazt adja
const _sz = (v, n) => typeof v === 'string' ? v.trim().slice(0, n).trim() : '';
const _szam = v => typeof v === 'number' && isFinite(v) ? v : 0;
const _enum = (v, lista, alap) => lista.includes(v) ? v : alap;
const _lista = (v, db, n) => {
  const ki = [];
  for (const x of Array.isArray(v) ? v : []) { const s = _sz(x, n); if (s && !ki.includes(s)) ki.push(s); if (ki.length >= db) break; }
  return ki;
};
const _https = v => { const s = _sz(v, 500); return /^https[:]\/\/[^\s"'<>]+$/i.test(s) ? s : ''; };

function normProfil(p) {
  p = _o(p) ? p : {};
  const k = _o(p.kapcsolat) ? p.kapcsolat : {};
  const r = {
    nev: _sz(p.nev, 200), aliasok: _lista(p.aliasok, 20, 100),
    dmJegyzet: _sz(p.dmJegyzet, KORLAT.dmJegyzet),
    kapcsolat: {
      csapat: _enum(k.csapat, KAPCSOLATOK, 'semleges'), szoveg: _sz(k.szoveg, KORLAT.mezo),
      jatekosok: (Array.isArray(k.jatekosok) ? k.jatekosok : []).filter(_o).slice(0, 20)
        .map(j => ({nev: _sz(j.nev, 100), viszony: _enum(j.viszony, KAPCSOLATOK, 'semleges'), szoveg: _sz(j.szoveg, KORLAT.mezo)})).filter(j => j.nev)
    },
    alapMennyit: _enum(p.alapMennyit, MENNYIT, 'amennyit'), letrehozva: _szam(p.letrehozva), modositva: _szam(p.modositva)
  };
  for (const m of PROFIL_SZOVEG_MEZOK) r[m] = _sz(p[m], KORLAT.mezo);
  return r;
}

function normValasz(v) {
  v = _o(v) ? v : {};
  return {cim: _sz(v.cim, 60), mondat: _sz(v.mondat, KORLAT.mezo), dmJegyzet: _sz(v.dmJegyzet, KORLAT.dmJegyzet), forras: _enum(v.forras, FORRASOK, 'kitalalt')};
}

function normNaplo(n) {
  n = _o(n) ? n : {};
  const b = _o(n.beallitas) ? n.beallitas : {};
  const ki = Number.isInteger(n.kimondott) && n.kimondott >= 0 && n.kimondott < 4 ? n.kimondott : null;
  return {
    npcId: _sz(n.npcId, 100), ido: _szam(n.ido), kerdes: _sz(n.kerdes, KORLAT.mezo), kerdezo: _sz(n.kerdezo, 200),
    beallitas: {mennyit: _enum(b.mennyit, MENNYIT, 'amennyit'), kapcsolat: _enum(b.kapcsolat, KAPCSOLATOK, 'semleges'), webForrasNelkul: b.webForrasNelkul === true,
      forras: _enum(b.forras, KERDES_FORRAS, 'jegyzet'), netesTema: _sz(b.netesTema, 200)},
    valaszok: (Array.isArray(n.valaszok) ? n.valaszok : []).slice(0, 4).map(normValasz),
    kimondott: ki, sajatSzoveg: _sz(n.sajatSzoveg, KORLAT.mezo),
    vegleges: _sz(n.vegleges, KORLAT.mezo), megjegyzes: _sz(n.megjegyzes, KORLAT.mezo), beszelgetesId: _sz(n.beszelgetesId, 100),
    jegyzetForrasok: _lista(n.jegyzetForrasok, 50, 300),
    webForrasok: (Array.isArray(n.webForrasok) ? n.webForrasok : []).filter(_o).slice(0, 10)
      .map(w => ({cim: _sz(w.cim, 200), url: _https(w.url)})).filter(w => w.url)
  };
}

// beszélgetés (jelenet) dokumentuma: csak a cím és a létrehozás ideje; a körök a naplóbejegyzésekben vannak (beszelgetesId)
function normBeszelgetes(b) {
  b = _o(b) ? b : {};
  return {cim: _sz(b.cim, 200), letrehozva: _szam(b.letrehozva)};
}

function normJavaslat(j) {
  j = _o(j) ? j : {};
  const mezok = {};
  if (_o(j.mezok)) for (const m of [...PROFIL_SZOVEG_MEZOK, 'dmJegyzet']) if (typeof j.mezok[m] === 'string' && _sz(j.mezok[m], 1)) mezok[m] = _sz(j.mezok[m], m === 'dmJegyzet' ? KORLAT.dmJegyzet : KORLAT.mezo);
  const db = Object.keys(mezok).length; // az eredeti mezőszám: ebből látszik, hogy a javaslat még teljesen függőben van
  return {npcId: _sz(j.npcId, 100), naploId: _sz(j.naploId, 100), mezok, mezoDb: Number.isInteger(j.mezoDb) && j.mezoDb >= db && j.mezoDb <= 20 ? j.mezoDb : db, allapot: _enum(j.allapot, ['var', 'elfogadva', 'elvetve'], 'var'), elfogadott: j.elfogadott === true};
}

function normBeallitas(b) {
  b = _o(b) ? b : {};
  const m = _o(b.mappak) ? b.mappak : {}, k = _o(b.kapcsolok) ? b.kapcsolok : {};
  const mappak = {};
  for (const t of ['npc', 'session', 'felvonas', 'jatekos', 'regi']) mappak[t] = _lista(m[t], 10, 100);
  return {eleres: _sz(b.eleres, 300), mappak, kapcsolok: {felvonas: k.felvonas === true, jatekos: k.jatekos === true, regi: k.regi === true}};
}

// ---------- séma és ellenőrzés ----------
const _kartyaSema = {type: 'object', additionalProperties: false, required: ['cim', 'mondat', 'dmJegyzet', 'forras'], properties: {
  cim: {type: 'string', enum: CIMEK}, mondat: {type: 'string'}, dmJegyzet: {type: 'string'}, forras: {type: 'string', enum: FORRASOK}}};
const VALASZ_SEMA = {type: 'object', additionalProperties: false, required: ['valaszok'],
  properties: {valaszok: {type: 'array', minItems: 4, maxItems: 4, items: _kartyaSema}}};
const TEMA_SEMA = {type: 'object', additionalProperties: false, required: ['tema'], properties: {tema: {type: 'string'}}};
const JAVASLAT_SEMA = {type: 'object', additionalProperties: false, required: ['javaslatok'], properties: {javaslatok: {type: 'array', maxItems: 6, items: {
  type: 'object', additionalProperties: false, required: ['mezo', 'uj', 'indok'],
  properties: {mezo: {type: 'string', enum: [...PROFIL_SZOVEG_MEZOK, 'dmJegyzet']}, uj: {type: 'string'}, indok: {type: 'string'}}}}}};

function _json(j) {
  if (typeof j !== 'string') return j;
  const s = j.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(s); } catch { return undefined; }
}

// 3–4 érvényes kártya → {ok: true, valaszok}; különben {ok: false, hiba}
function valaszEllenorzes(json) {
  const o = _json(json);
  if (o === undefined) return {ok: false, hiba: 'A válasz nem értelmezhető JSON.'};
  const tomb = Array.isArray(o) ? o : (_o(o) && Array.isArray(o.valaszok) ? o.valaszok : null);
  if (!tomb) return {ok: false, hiba: 'A válaszból hiányzik a „valaszok” lista.'};
  const jo = [];
  tomb.slice(0, 4).forEach((v, i) => { const k = normValasz(v); if (k.mondat) { if (!k.cim) k.cim = CIMEK[i] || 'Válasz'; jo.push(k); } });
  if (jo.length < 3) return {ok: false, hiba: 'Kevesebb mint 3 használható válasz jött (' + jo.length + '), próbáld újra.'};
  jo.sort((a, b) => (CIMEK.includes(a.cim) ? CIMEK.indexOf(a.cim) : 9) - (CIMEK.includes(b.cim) ? CIMEK.indexOf(b.cim) : 9));
  if (jo[0].cim !== CIMEK[0]) return {ok: false, hiba: 'Hiányzik az „Alapértelmezett” válasz, próbáld újra.'};
  return {ok: true, valaszok: jo};
}

function javaslatEllenorzes(json) {
  const o = _json(json);
  if (!_o(o) || !Array.isArray(o.javaslatok)) return {ok: false, hiba: 'A javaslat nem értelmezhető.'};
  const mezok = {}, indokok = {};
  for (const j of o.javaslatok.filter(_o)) {
    const m = normJavaslat({mezok: {[j.mezo]: j.uj}}).mezok;
    if (m[j.mezo]) { mezok[j.mezo] = m[j.mezo]; indokok[j.mezo] = _sz(j.indok, 300); }
  }
  return {ok: true, mezok, indokok};
}

// ---------- kontextus és kérések ----------
const MENNYIT_SZOVEG = {
  semmit: 'semmit nem árul el a kérdezett dologról (tagad, elterel, hallgat)',
  keveset: 'csak egy-egy halvány utalást ad, a lényeget megtartja magának',
  amennyit: 'annyit árul el, amennyit a profilja és a helyzet indokol',
  sokat: 'szinte mindent elmond, amit tud'
};
const KAPCSOLAT_SZOVEG = {ellenseges: 'ellenséges', gyanakvo: 'gyanakvó', semleges: 'semleges', baratsagos: 'barátságos', szovetseges: 'szövetséges'};

function _profilSzoveg(p) {
  const c = ['Név: ' + p.nev];
  if (p.aliasok.length) c.push('Más nevei: ' + p.aliasok.join(', '));
  for (const [m, cim] of [['szerep', 'Szerep'], ['tud', 'Amit tud'], ['akar', 'Amit akar'], ['szemelyiseg', 'Személyiség'], ['beszedstilus', 'Beszédstílus'], ['titkok', 'Titkai']]) if (p[m]) c.push(cim + ': ' + p[m]);
  c.push('Kapcsolata a csapattal: ' + KAPCSOLAT_SZOVEG[p.kapcsolat.csapat] + (p.kapcsolat.szoveg ? ' – ' + p.kapcsolat.szoveg : ''));
  for (const j of p.kapcsolat.jatekosok) c.push('Kapcsolata ' + j.nev + ' karakterével: ' + KAPCSOLAT_SZOVEG[j.viszony] + (j.szoveg ? ' – ' + j.szoveg : ''));
  c.push('Alapból ennyit árul el: ' + MENNYIT_SZOVEG[p.alapMennyit]);
  if (p.dmJegyzet) c.push('A mesélő jegyzete az NPC-ről: ' + p.dmJegyzet);
  return c.join('\n');
}

// amit az NPC tényleg mondott: a végleges válasz, ha van; különben a DM saját szövege, ha átírta a kártyát; különben a kártya mondata
function _kimondottSzoveg(n) {
  const k = n.kimondott !== null ? n.valaszok[n.kimondott] : null;
  return n.vegleges || n.sajatSzoveg || (k ? k.mondat : '');
}

// az NPC utolsó néhány nem üres megjegyzése (a legrégebbi elöl), egyenként levágva
function _javitasok(naplo) {
  return (Array.isArray(naplo) ? naplo : []).map(normNaplo).sort((a, b) => a.ido - b.ido).filter(n => n.megjegyzes)
    .slice(-KORLAT.javitas).map(n => '- ' + _sz(n.megjegyzes, KORLAT.idezet));
}
const JAVITAS_CIM = '=== Mesélői javítások (a mesélő megjegyzései az NPC korábbi válaszairól – vedd figyelembe) ===';

// kihagy (nem kötelező): azoknak a bejegyzéseknek az azonosítói (a nyers elem `id` mezője), amelyek már a jelenetben szerepelnek;
// a mondottakból és a legutóbbi kérdésekből kimaradnak, a mesélői javítások (megjegyzések) viszont az összesből jönnek
function _elozmeny(naplo, kihagy) {
  const nyers = Array.isArray(naplo) ? naplo : [];
  const l = nyers.filter(x => !(kihagy && _o(x) && kihagy.has(x.id))).map(normNaplo).sort((a, b) => a.ido - b.ido);
  const mondott = l.filter(n => n.vegleges || (n.kimondott !== null && n.valaszok[n.kimondott])).slice(-KORLAT.kimondott)
    .map(n => '- Kérdés: ' + _sz(n.kerdes, KORLAT.idezet) + '\n  Amit mondott: ' + _sz(_kimondottSzoveg(n), KORLAT.idezet));
  const friss = l.slice(-KORLAT.friss).map(n => '- ' + _sz(n.kerdes, KORLAT.idezet));
  return {mondott, friss, javitas: _javitasok(naplo)};
}

// ---------- beszélgetés (jelenet) ----------
const JELENET_CIM = '=== EBBEN A JELENETBEN EDDIG (a legrégebbi elöl) ===';

// A jelenet sorai: a beszélgetés körei (korok: naplóbejegyzések `id`-vel és `npcNev`-vel), a legrégebbi elöl, a mostani kör (kihagyId) nélkül;
// legfeljebb jelenetKor kör és jelenetOsszes karakter, a legrégebbiek esnek ki elsőként. Elem: {id, szoveg}.
function _jelenetSorok(korok, kihagyId) {
  const l = (Array.isArray(korok) ? korok : []).filter(k => _o(k) && !(kihagyId && k.id === kihagyId))
    .map(k => ({id: typeof k.id === 'string' ? k.id : '', n: normNaplo(k), nev: _sz(k.npcNev, 200)}))
    .sort((a, b) => a.n.ido - b.n.ido).slice(-KORLAT.jelenetKor);
  const ki = l.map(r => ({id: r.id, szoveg: '- ' + (r.n.kerdezo || 'ismeretlen kérdező') + ' → ' + (r.nev || 'NPC') + ': ' + _sz(r.n.kerdes, KORLAT.jelenetKorHossz)
    + '\n  Elhangzott: ' + (_sz(_kimondottSzoveg(r.n), KORLAT.jelenetKorHossz) || '(nem hangzott el válasz)')}));
  let ossz = ki.reduce((s, x) => s + x.szoveg.length, 0);
  while (ki.length && ossz > KORLAT.jelenetOsszes) ossz -= ki.shift().szoveg.length;
  return ki;
}
const _jelenetSzoveg = sorok => sorok.length ? [JELENET_CIM, 'Minden NPC hallja, ami a jelenetben elhangzott, hacsak a kérdés mást nem mond.', ...sorok.map(x => x.szoveg)].join('\n') : '';

// A jelenet szövege a kérdés bemenetébe (üres, ha még nincs korábbi kör)
function beszelgetesKontextus(korok, kihagyId) { return _jelenetSzoveg(_jelenetSorok(korok, kihagyId)); }

// jelenet (nem kötelező): {korok, kihagyId}. Az itt szereplő körök kimaradnak az NPC-nkénti előzményekből, hogy ne legyenek benne kétszer.
// A rendszerszöveg: szerep, szabályok, profil, előzmények, jelenet, jegyzetrészletek, webes összefoglaló.
function kontextus(profil, naplo, reszletek, webOsszefoglalo, webNelkul, jelenet) {
  const j = _o(jelenet) ? jelenet : {}, sorok = _jelenetSorok(j.korok, j.kihagyId);
  const p = normProfil(profil), e = _elozmeny(naplo, new Set(sorok.map(x => x.id).filter(Boolean)));
  const rs = (Array.isArray(reszletek) ? reszletek : []).filter(r => _o(r) && typeof r.szoveg === 'string' && r.szoveg);
  const web = _sz(webOsszefoglalo, KORLAT.web);
  const s = [
    'Te egy szerepjáték-mesélő (D&D 5e) segítője vagy. A mesélő egy nem játékos karakter (NPC) nevében keres válaszokat a játékosok kérdéseire. Magyarul válaszolj.',
    'Mindig pontosan 4 válaszjavaslatot adj, ebben a sorrendben: 1. „Alapértelmezett”, 2. „Őszinte”, 3. „Kitérő”, 4. „Alkut kínál”. Mindegyik egy-két mondat az NPC szájából, a beszédstílusában, idézőjel nélkül.',
    '„Alapértelmezett”: az NPC úgy válaszol, ahogyan a profilja (személyiség, beszédstílus, kapcsolat, mennyit árul el) és a talált lore alapján a leginkább illik hozzá. „Őszinte”: elmondja, amit tud. „Kitérő”: nem hazudik, de nem válaszol érdemben. „Alkut kínál”: információt cserélne valamire (szívesség, pénz, cserekérdés).',
    'A „mennyit árul el” beállítás mind a négy válaszra vonatkozik: az Őszinte válasz sem mond többet a megadott mértéknél, az Alapértelmezett pedig ahhoz igazodik. Az NPC nem tud többet, mint amit a profilja és a jegyzetek mutatnak; amit nem tud, azt a válasz ne találja ki tényként (a „forras” legyen „kitalalt”, ha mégis ki kell találni).',
    'A „dmJegyzet” mezőbe egy rövid megjegyzés kerül a mesélőnek (pl. mire épül a válasz, mi következhet belőle). A „forras” mező: „jegyzet” (a kampányjegyzetekből), „net” (a webes összefoglalóból), „profil” (a profilból), „kitalalt”.',
    'Ha jegyzet és webes összefoglaló is van, a kampányjegyzet az erősebb: amiről mindkettő szól, abban a jegyzetet vedd nagyobb súllyal (a net csak kiegészíti); ha ellentmondanak, a jegyzet a mérvadó – a mesélő ott szándékosan írta felül a hivatalos lore-t –, a válasz a jegyzethez igazodjon, és a „dmJegyzet” jelezze az eltérést.',
    '', '=== AZ NPC PROFILJA ===', _profilSzoveg(p)
  ];
  if (e.mondott.length) s.push('', '=== EDDIG KIMONDOTT VÁLASZAI (a legrégebbi elöl) ===', ...e.mondott);
  if (e.friss.length) s.push('', '=== A LEGUTÓBBI KÉRDÉSEK ===', ...e.friss);
  if (e.javitas.length) s.push('', JAVITAS_CIM, ...e.javitas);
  if (sorok.length) s.push('', _jelenetSzoveg(sorok));
  if (rs.length) { s.push('', '=== KAMPÁNYJEGYZETEK ==='); for (const r of rs) s.push('[' + (r.fajl || 'jegyzet') + ']', r.szoveg); }
  if (web) s.push('', webNelkul ? '=== LORE-ÖSSZEFOGLALÓ (Claude saját tudásából, nem webes keresésből) ===' : '=== WEBES LORE-ÖSSZEFOGLALÓ ===', web);
  return s.join('\n');
}

// A felhasználói üzenet: ki kérdez, mit, és a beállítások (csúszka, kapcsolat, forrás).
// (A platformon nincs rendszerprompt és nincs emlékezet: a valaszBemenet egy stringbe fűzi össze.)
function kerdesUzenet(kerdes, kerdezo, beallitas) {
  const b = normNaplo({beallitas}).beallitas;
  return [
    'Kérdező: ' + (_sz(kerdezo, 200) || 'ismeretlen játékos'),
    'Kérdés: ' + _sz(kerdes, KORLAT.mezo),
    'Mennyit árul el most: ' + b.mennyit + ' – az NPC ' + MENNYIT_SZOVEG[b.mennyit] + '.',
    'A kérdezővel (a csapattal) most ilyen a kapcsolata: ' + KAPCSOLAT_SZOVEG[b.kapcsolat] + '.',
    'Add meg a 4 válaszjavaslatot.'
  ].join('\n');
}

const SOROS_FORMATUM = [
  'A kimenet PONTOSAN 4 sor legyen, soronként egy JSON objektum, ebben a sorrendben: Alapértelmezett, Őszinte, Kitérő, Alkut kínál. Semmi más ne legyen a kimenetben (se bevezető, se kódblokk, se lista, se üres sor).',
  'Egy sor alakja: {"cim":"Alapértelmezett","mondat":"…","dmJegyzet":"…","forras":"jegyzet"} – a „forras” értéke: jegyzet, net, profil vagy kitalalt.'
];

// Az EGYETLEN bemenet a válaszhíváshoz: utasítás + profil + előzmények + jegyzet + web + a mostani kérdés + a kimenet formája.
function valaszBemenet(profil, naplo, reszletek, webOsszefoglalo, kerdes, kerdezo, beallitas, webNelkul, jelenet) {
  return [kontextus(profil, naplo, reszletek, webOsszefoglalo, webNelkul, jelenet), '', '=== A MOSTANI KÉRDÉS ===', kerdesUzenet(kerdes, kerdezo, beallitas),
    '', '=== A KIMENET FORMÁJA ===', ...SOROS_FORMATUM].join('\n');
}

const bemenetMeret = s => new TextEncoder().encode(String(s)).length;

// Streaming: a már megkapott, még le nem zárt sor + az új darab → a kész sorok és a maradék
function sorokVagas(maradek, delta) {
  const l = (String(maradek || '') + String(delta || '')).split('\n');
  const m = l.pop();
  return {sorok: l.filter(s => s.trim()), maradek: m};
}

// Egy kimeneti sor → kártya, vagy null (kódkerítés, lista-jel, hibás JSON, üres mondat)
function kartyaSorbol(sor) {
  const s = String(sor || '').trim().replace(/,$/, '');
  if (!s.startsWith('{')) return null;
  let o; try { o = JSON.parse(s); } catch { return null; }
  if (!_o(o)) return null;
  const k = normValasz(o);
  return k.mondat ? k : null;
}

const normTema = v => _sz(typeof v === 'string' ? v : '', 200).replace(/["„”]/g, '').trim();

// Kérés egy általános keresési témáért: a kérdésből, kampányadat nélkül
function netesTemaUzenet(kerdes) {
  return [
    'Egy szerepjáték-mesélő a játékosok kérdésére webes háttérinformációt keres. Fogalmazz meg EGYETLEN rövid (legfeljebb 8 szavas), ÁLTALÁNOS keresési témát a kérdés tárgyáról (pl. „Bahamut papsága”).',
    'A téma ne tartalmazzon kitalált kampányhelyszínt, szereplő- vagy játékosnevet, és ne utaljon a kampányra: csak a valós vagy közismert D&D-lore kerüljön bele.',
    'A válasz kizárólag egy JSON objektum legyen, más szöveg nélkül: {"tema":"a téma"}',
    '', 'A kérdés: ' + _sz(kerdes, KORLAT.mezo)
  ].join('\n');
}

// Az NPC profiljában (név, alias, a játékosok nevei) szereplő, a témában is megtalálható nevek – ezek kampányadatra utalnak
function profilNevek(profil) {
  const p = normProfil(profil);
  return _lista([p.nev, ...p.aliasok, ...p.kapcsolat.jatekosok.map(j => j.nev)], 40, 200);
}
function temaFigyelmeztetes(tema, profil, tovabbiNevek) {
  const t = _sz(tema, 200);
  if (!t) return [];
  return _lista([...profilNevek(profil), ...(Array.isArray(tovabbiNevek) ? tovabbiNevek : [])], 60, 200).filter(n => { const re = _nevRe([n]); return re && re.test(t); });
}

// A webes hívás üzenete: CSAK az általános téma (profil, napló, jegyzet nem)
function webUzenet(tema) {
  return 'Keress webes forrásokat erről a D&D-lore témáról: „' + _sz(tema, 200) + '”. Adj rövid, magyar összefoglalót (legfeljebb ' + KORLAT.web + ' karakter) a fontos tényekről, és sorold fel a forrásokat (cím és https cím).';
}

// naplo (nem kötelező): az NPC többi bejegyzése, hogy a korábbi megjegyzések is bekerüljenek
function profilJavaslatUzenet(profil, naploBejegyzes, naplo) {
  const n = normNaplo(naploBejegyzes), p = normProfil(profil);
  const mondat = _kimondottSzoveg(n);
  const l = (Array.isArray(naplo) ? naplo : []).filter(x => _o(x) && x.ido !== n.ido);
  const javitas = _javitasok([...l, n]);
  return [
    'Egy NPC profilja és egy most lezajlott beszélgetés alább. Javasolj mezőnként, mit érdemes átírni a profilban a beszélgetés alapján (pl. „most már tudja, hogy…”, a kapcsolat javult). Csak indokolt változást javasolj, a mező teljes új szövegével; ha nincs mit, üres listát adj.',
    'Módosítható mezők: ' + [...PROFIL_SZOVEG_MEZOK, 'dmJegyzet'].join(', ') + '.',
    'A válasz kizárólag egy JSON objektum legyen, más szöveg nélkül: {"javaslatok":[{"mezo":"tud","uj":"a mező teljes új szövege","indok":"rövid indok"}]}; ha nincs javaslat: {"javaslatok":[]}',
    '', '=== PROFIL ===', _profilSzoveg(p),
    ...(javitas.length ? ['', JAVITAS_CIM, ...javitas] : []),
    '', '=== A BESZÉLGETÉS ===', 'Kérdező: ' + n.kerdezo, 'Kérdés: ' + n.kerdes, 'Az NPC ezt mondta: ' + mondat
  ].join('\n');
}

// ---------- NPC neve a kérdésben ----------
const _nevek = p => [p.nev, ...(Array.isArray(p.aliasok) ? p.aliasok : [])].filter(x => typeof x === 'string' && x.trim());
const _kisNev = s => _sz(s, 200).toLowerCase();
// ékezet nélküli, kisbetűs, egy szóközös alak a hasonlóság méréséhez
const _folt = s => _kisNev(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
const _egyNev = s => _kisNev(s).replace(/\s+/g, ' '); // a belső szóközök egyre húzva, az ékezet marad
// címszavak (ékezet nélkül): a közös címszó még nem teszi hasonlóvá a két nevet
const CIMSZAVAK = ['lord', 'lady', 'sir', 'dame', 'captain', 'kapitany', 'sister', 'brother', 'nover', 'testver', 'mester', 'master', 'ur', 'asszony', 'kiraly', 'kiralyno', 'king', 'queen'];

// a beírt név egy meglévő NPC neve vagy aliasa (kis- és nagybetű, a szélső szóköz nem számít) → az NPC, különben null
function nevEgyezes(nev, npcLista) {
  const n = _egyNev(nev);
  if (!n) return null;
  return (Array.isArray(npcLista) ? npcLista : []).find(p => _o(p) && _nevek(p).some(x => _egyNev(x) === n)) || null;
}

function _tavolsag(a, b) {
  let elozo = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const mostani = [i];
    for (let j = 1; j <= b.length; j++) mostani[j] = Math.min(elozo[j] + 1, mostani[j - 1] + 1, elozo[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    elozo = mostani;
  }
  return elozo[b.length];
}

// hasonló-e két (már lecsupaszított) név: azonos, egyik a másik előtagja (legalább 3 betű), közös szó (legalább 4 betű) vagy kis szerkesztési távolság
function _hasonloNev(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a))) return true;
  const bs = b.split(' ');
  if (a.split(' ').some(w => w.length >= 4 && !CIMSZAVAK.includes(w) && bs.includes(w))) return true;
  const hossz = Math.max(a.length, b.length);
  return _tavolsag(a, b) <= (hossz <= 3 ? 0 : hossz <= 6 ? 1 : 2);
}

// a beírt névhez leginkább hasonló meglévő NPC (a neve vagy valamelyik aliasa alapján), vagy null
function hasonloNpc(nev, npcLista) {
  const a = _folt(nev);
  if (!a) return null;
  let jo = null, legjobb = Infinity;
  for (const p of Array.isArray(npcLista) ? npcLista : []) {
    if (!_o(p)) continue;
    for (const x of _nevek(p)) {
      const b = _folt(x);
      if (!_hasonloNev(a, b)) continue;
      const t = _tavolsag(a, b);
      if (t < legjobb) { legjobb = t; jo = p; }
    }
  }
  return jo;
}

// A sample opciói: minden válasz az alapértelmezett modellszinten; a webes hívás webSearch-ös
function kerdesBeallitas() { return {modelTier: 'default'}; }
function webBeallitas() { return {...kerdesBeallitas(), webSearch: true}; }

// ---------- jegyzetszűrés ----------
const _nevFajl = f => String(f).split('/').pop();
const _alap = f => _nevFajl(f).replace(/\.md$/i, '');
const _fajlNev = f => typeof f === 'string' ? f : (_o(f) && typeof f.fajl === 'string' ? f.fajl : '');
const _kis = s => String(s).toLowerCase();

// Melyik fájl jön szóba? A ponttal kezdődő mappa/fájl és minden nem .md mindig kimarad; a session-mappák,
// a játékoskarakterek és a régi anyagok csak a kapcsolóval. A mappaneveket a beállítás adja.
function jegyzetForrasok(fajlLista, beallitas) {
  const b = normBeallitas(beallitas), ki = [];
  for (const f of Array.isArray(fajlLista) ? fajlLista : []) {
    const fn = _fajlNev(f).replace(/\\/g, '/');
    if (!fn || !/\.md$/i.test(fn)) continue;
    const reszek = fn.split('/').filter(r => r && r !== '.');
    if (reszek.some(r => r.startsWith('.'))) continue;
    const mappak = reszek.slice(0, -1).map(_kis);
    const van = t => b.mappak[t].some(m => mappak.includes(_kis(m)));
    let tipus = '';
    if (van('jatekos')) { if (b.kapcsolok.jatekos) tipus = 'jatekos'; }
    else if (van('regi')) { if (b.kapcsolok.regi) tipus = 'regi'; }
    else if (van('felvonas')) { if (b.kapcsolok.felvonas) tipus = 'felvonas'; }
    else if (van('npc')) tipus = 'npc';
    else if (van('session')) tipus = 'session';
    if (tipus) ki.push({fajl: fn, tipus});
  }
  return ki;
}

// az NPC saját jegyzete: a fájlnév (kiterjesztés nélkül) a neve vagy valamelyik aliasa
function sajatJegyzet(fajlok, nevek) {
  const ns = (Array.isArray(nevek) ? nevek : []).map(n => _kis(_sz(n, 200))).filter(Boolean);
  return (Array.isArray(fajlok) ? fajlok : []).filter(f => ns.includes(_kis(_alap(_fajlNev(f)))));
}

// a frontmatter aliases sorából (felsorolás [a, b] vagy „- a” listaként)
function frontmatterAliasok(szoveg) {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(typeof szoveg === 'string' ? szoveg : '');
  if (!m) return [];
  const sorok = m[1].split(/\r?\n/), ki = [];
  const tisztit = s => s.trim().replace(/^["']|["']$/g, '').trim();
  for (let i = 0; i < sorok.length; i++) {
    const k = /^(aliases|alias)\s*[:]\s*(.*)$/i.exec(sorok[i]);
    if (!k) continue;
    const ertek = k[2].trim();
    if (ertek.startsWith('[')) ertek.replace(/^\[|\]$/g, '').split(',').forEach(x => ki.push(tisztit(x)));
    else if (ertek) ki.push(tisztit(ertek));
    else for (let j = i + 1; j < sorok.length; j++) { const l = /^\s*-\s+(.*)$/.exec(sorok[j]); if (!l) break; ki.push(tisztit(l[1])); }
  }
  return _lista(ki, 20, 100);
}

// a legújabb session elöl (a fájlnévben lévő számok szerint, természetes sorrendben)
function sessionSorrend(fajlok) {
  return [...(Array.isArray(fajlok) ? fajlok : [])].sort((a, b) => _fajlNev(b).localeCompare(_fajlNev(a), 'hu', {numeric: true}));
}

const _reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A név végi a / e a ragozásnál megnyúlik (Kata → Katának): [aá] / [eé]. A legfeljebb 4 betűs név csak teljes szóként
// vagy gyakori raggal (kötőjellel is) illeszkedik, hogy ne találjon rá hosszabb szavakra; az 5+ betűs szóeleji.
const RAGOK = 'nak|nek|val|vel|ban|ben|ba|be|ról|ről|tól|től|hoz|hez|höz|nál|nél|ból|ből|ra|re|on|en|ön|n|t|ig|ért|ként|é|ék|i';
function _nevRe(nevek) {
  const r = (Array.isArray(nevek) ? nevek : []).map(n => _sz(n, 200)).filter(Boolean).map(n => {
    const b = Array.from(n), utso = b.pop();
    const vege = /^[aA]$/.test(utso) ? '[aá]' : /^[eE]$/.test(utso) ? '[eé]' : _reEsc(utso);
    return '(?<![\\p{L}\\p{N}])' + _reEsc(b.join('')) + vege + (b.length + 1 <= 4 ? '(?:-?(?:' + RAGOK + '))?(?![\\p{L}\\p{N}])' : '');
  });
  return r.length ? new RegExp(r.join('|'), 'iu') : null;
}

// a nevet tartalmazó bekezdések (egy bekezdés legfeljebb `korlat` karakter)
function reszletKivagas(szoveg, nevek, korlat) {
  const re = _nevRe(nevek), max = Number.isFinite(korlat) && korlat > 0 ? korlat : KORLAT.jegyzet;
  if (!re || typeof szoveg !== 'string') return [];
  const torzs = szoveg.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  return torzs.split(/\r?\n\s*\r?\n/).map(b => b.trim()).filter(b => b && re.test(b)).map(b => b.slice(0, max).trim());
}

// A kiválasztott részletek, összesen legfeljebb `korlat` karakter (alap: KORLAT.jegyzet), a kivett elemek nélkül;
// a játékoskarakter-jegyzetből fájlonként legfeljebb KORLAT.jatekos. Elem: {id, fajl, tipus, szoveg}; kivett: azonosítók listája.
function reszletValogatas(reszletek, korlat, kivett) {
  const max = Number.isFinite(korlat) && korlat > 0 ? korlat : KORLAT.jegyzet;
  const ki = new Set(Array.isArray(kivett) ? kivett : []);
  const jatekosEddig = {}, ered = [];
  let osszes = 0;
  for (const r of Array.isArray(reszletek) ? reszletek : []) {
    if (!_o(r) || typeof r.szoveg !== 'string' || !r.szoveg || ki.has(r.id)) continue;
    let sz = r.szoveg;
    if (r.tipus === 'jatekos') { const mar = jatekosEddig[r.fajl] || 0; sz = sz.slice(0, Math.max(0, KORLAT.jatekos - mar)); jatekosEddig[r.fajl] = mar + sz.length; }
    if (!sz) continue;
    if (osszes + sz.length > max) { sz = sz.slice(0, max - osszes); if (!sz) break; }
    osszes += sz.length; ered.push({...r, szoveg: sz});
    if (osszes >= max) break;
  }
  return ered;
}

// A válasz elfogadott mezőinek beírása a profilba (tisztítva)
function profilAlkalmaz(profil, mezok) {
  const p = normProfil(profil);
  return normProfil({...p, ...normJavaslat({mezok}).mezok});
}

// ---------- profilvázlat (új NPC kitöltése jegyzetből és netről) ----------
// reszletek: [{fajl, szoveg}]; webValodi: a webes összefoglaló valódi keresésből jött-e (különben a modell saját tudása)
const VAZLAT_JEL = '=== PROFILVÁZLAT-KÉRÉS ==='; // a vázlathívás állandó jelölője (az ál-Kapu és a tesztek erre szűrnek)
function profilVazlatUzenet(nev, reszletek, webOsszefoglalo, webValodi) {
  const rs = (Array.isArray(reszletek) ? reszletek : []).filter(r => _o(r) && typeof r.szoveg === 'string' && r.szoveg);
  const web = _sz(webOsszefoglalo, KORLAT.web);
  const s = [
    VAZLAT_JEL,
    'Egy szerepjáték-mesélő (D&D 5e) új NPC-hez kér induló profilvázlatot. Az NPC neve: ' + _sz(nev, 200) + '. Magyarul válaszolj.',
    'Szabályok:',
    '- Csak az alább megadott kampányjegyzetekből és a webes összefoglalóból dolgozhatsz. Tényt ne találj ki: ami nincs meg bennük, annak a mezője legyen üres szöveg ("").',
    '- A kampányjegyzet az elsőbbség: ha a webes összefoglaló ellentmond a jegyzetnek, a jegyzet érvényes (a mesélő a hivatalos lore-t szándékosan írhatta felül). Ahol a jegyzet hallgat, a net kiegészítheti.',
    '- A "titkok" mezőbe csak a kampányjegyzetből kerülhet adat, a webes összefoglalóból soha; ha a jegyzet nem említ titkot, legyen üres.',
    '- Tömören írj: mezőnként legfeljebb 2–3 mondat. Mezők: "szerep" (ki ő, mi a dolga), "tud" (amit tud), "akar" (amit akar), "szemelyiseg", "beszedstilus", "titkok".',
    '- "aliasok": más nevei, becenevei, ha a jegyzet vagy a lore említi (legfeljebb 5); ha nincs, üres lista.',
    '- "kapcsolat": a csapathoz fűződő viszonya: ellenseges, gyanakvo, semleges, baratsagos vagy szovetseges; ha nem derül ki, "semleges".'
  ];
  if (web && webValodi === false) s.push('- A webes összefoglaló NEM valódi webes keresésből jött, hanem a modell saját tudásából: kezeld bizonytalanabb forrásként.');
  s.push('A válasz kizárólag egy JSON objektum legyen, más szöveg nélkül, pontosan ebben az alakban: {"szerep":"","tud":"","akar":"","szemelyiseg":"","beszedstilus":"","titkok":"","aliasok":[],"kapcsolat":"semleges"}');
  if (rs.length) { s.push('', '=== KAMPÁNYJEGYZETEK ==='); for (const r of rs) s.push('[' + (r.fajl || 'jegyzet') + ']', r.szoveg); }
  if (web) s.push('', '=== WEBES ÖSSZEFOGLALÓ ===', web);
  return s.join('\n');
}

// a modell JSON-ja → {ok: true, vazlat} (csak az ismert mezők, hosszkorláttal); különben {ok: false, hiba}
function profilVazlatEllenorzes(json, vanJegyzet) {
  const o = _json(json);
  if (!_o(o)) return {ok: false, hiba: 'A profilvázlat nem értelmezhető.'};
  const p = normProfil(o);
  const v = {aliasok: p.aliasok, kapcsolat: _enum(o.kapcsolat, KAPCSOLATOK, 'semleges')};
  for (const m of PROFIL_SZOVEG_MEZOK) v[m] = p[m];
  if (vanJegyzet === false) v.titkok = ''; // a titok csak jegyzetből jöhet: jegyzetrészlet nélkül soha
  return {ok: true, vazlat: v};
}

// A vázlat beírása a profilba: CSAK az üres mezőket tölti ki; az aliasok összefésülve (duplikátum nélkül);
// a kapcsolat csak akkor változik, ha még „semleges” és nincs hozzá szöveg. Új objektumot ad, a bemenetet nem módosítja.
function profilVazlatAlkalmaz(mostani, vazlat) {
  const p = normProfil(mostani), e = profilVazlatEllenorzes(vazlat);
  if (!e.ok) return p;
  const v = e.vazlat, ki = normProfil(p);
  for (const m of PROFIL_SZOVEG_MEZOK) if (!p[m] && v[m]) ki[m] = v[m];
  const lattuk = new Set(), aliasok = [];
  for (const a of [...p.aliasok, ...v.aliasok]) { const k = a.toLowerCase(); if (k === p.nev.toLowerCase() || lattuk.has(k)) continue; lattuk.add(k); aliasok.push(a); }
  ki.aliasok = aliasok.slice(0, 20);
  if (p.kapcsolat.csapat === 'semleges' && !p.kapcsolat.szoveg) ki.kapcsolat.csapat = v.kapcsolat;
  return normProfil(ki);
}

const TIPUS_SORREND = ['npc', 'session', 'felvonas', 'jatekos', 'regi', 'kezi'];
const _torzs = sz => sz.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim();

// A beolvasott fájlokból a küldhető részletek. Elem: {fajl, tipus, szoveg}; a tipus a jegyzetForrasok-é, vagy 'kezi' (beillesztett: egészben).
// Az NPC saját jegyzete egészben, a többi (session, felvonás, játékos, régi) a nevet tartalmazó bekezdésekben; más NPC jegyzete nem.
// Sorrend: saját jegyzet, session (a legújabb elöl), felvonás, játékos, régi, kézi. Kimenet: {id, fajl, tipus, szoveg}.
function reszletekEpites(fajlok, nevek) {
  const l = (Array.isArray(fajlok) ? fajlok : []).filter(f => _o(f) && typeof f.fajl === 'string' && typeof f.szoveg === 'string' && TIPUS_SORREND.includes(f.tipus));
  const hely = new Map(sessionSorrend(l.map(f => f.fajl)).map((f, i) => [f, i]));
  l.sort((a, b) => TIPUS_SORREND.indexOf(a.tipus) - TIPUS_SORREND.indexOf(b.tipus) || hely.get(a.fajl) - hely.get(b.fajl));
  const ki = [];
  for (const f of l) {
    let reszek;
    if (f.tipus === 'npc') reszek = sajatJegyzet([f.fajl], nevek).length ? [_torzs(f.szoveg)] : [];
    else if (f.tipus === 'kezi') reszek = [f.szoveg.trim()];
    else reszek = reszletKivagas(f.szoveg, nevek, KORLAT.jegyzet);
    reszek.filter(Boolean).forEach((sz, i) => ki.push({id: f.fajl + '#' + i, fajl: f.fajl, tipus: f.tipus, szoveg: sz}));
  }
  return ki;
}

// ---------- beszélgetések listája ----------
const _ketjegy = n => String(n).padStart(2, '0');
// a beszélgetés automatikus címe: „MM. DD. – az első kérdés eleje (40 karakter)”
function beszelgetesCim(kerdes, ido) {
  const d = new Date(_szam(ido) || Date.now());
  const k = Array.from(_sz(String(kerdes || '').replace(/\s+/g, ' '), KORLAT.mezo));
  return _sz(_ketjegy(d.getMonth() + 1) + '. ' + _ketjegy(d.getDate()) + '. – ' + k.slice(0, 40).join('').trim() + (k.length > 40 ? '…' : ''), 200);
}

// A legutóbbi körrel rendelkező beszélgetés azonosítója, vagy '' (a régi, beszélgetés nélküli bejegyzések nem számítanak; az árva, dokumentum nélküli beszélgetés is számít)
function legutobbiBeszelgetes(beszelgetesek, naplo) {
  let id = '', ido = -1;
  for (const n of Array.isArray(naplo) ? naplo : []) {
    const x = normNaplo(n);
    if (x.beszelgetesId && x.ido > ido) { ido = x.ido; id = x.beszelgetesId; }
  }
  return id;
}

// A beszélgetések listája, a legutóbbi tevékenység szerint (az utolsó időpont a bejegyzések idejéből jön, a dokumentumba nem írunk körönként).
// Elem: {id, cim, korok, npcNevek, utolso, regi}; a beszélgetés nélküli régi bejegyzések egy virtuális, csak olvasható csoportot adnak (id '', regi: true, a lista végén).
function beszelgetesLista(beszelgetesek, naplo, npcLista) {
  const nevek = new Map((Array.isArray(npcLista) ? npcLista : []).filter(p => _o(p) && typeof p.id === 'string').map(p => [p.id, _sz(p.nev, 200)]));
  const csoport = new Map(), regi = {id: '', cim: 'Korábbi kérdések', korok: 0, npcNevek: [], utolso: 0, regi: true};
  const fel = (g, n) => { g.korok++; g.utolso = Math.max(g.utolso, n.ido); const nev = nevek.get(n.npcId); if (nev && !g.npcNevek.includes(nev)) g.npcNevek.push(nev); };
  for (const b of Array.isArray(beszelgetesek) ? beszelgetesek : []) {
    if (!_o(b) || typeof b.id !== 'string' || !b.id) continue;
    const x = normBeszelgetes(b);
    csoport.set(b.id, {id: b.id, cim: x.cim, korok: 0, npcNevek: [], utolso: x.letrehozva, regi: false});
  }
  const rendezett = (Array.isArray(naplo) ? naplo : []).map(normNaplo).sort((a, b) => a.ido - b.ido);
  for (const n of rendezett) {
    if (!n.beszelgetesId) { fel(regi, n); continue; }
    if (!csoport.has(n.beszelgetesId)) csoport.set(n.beszelgetesId, {id: n.beszelgetesId, cim: '', korok: 0, npcNevek: [], utolso: 0, regi: false});
    fel(csoport.get(n.beszelgetesId), n);
  }
  const ki = [...csoport.values()].filter(g => g.korok > 0).sort((a, b) => b.utolso - a.utolso);
  if (regi.korok) ki.push(regi);
  return ki;
}

// amit az NPC tényleg mondott: a végleges válasz; különben a DM saját szövege; különben a kimondott kártya mondata; különben ''
function kimondottSzoveg(naploBejegyzes) { return _kimondottSzoveg(normNaplo(naploBejegyzes)); }

window.NpcLogika = {
  normBeszelgetes, beszelgetesCim, legutobbiBeszelgetes, beszelgetesLista, beszelgetesKontextus, JELENET_CIM, kimondottSzoveg,
  KORLAT, KAPCSOLATOK, MENNYIT, CIMEK, FORRASOK, PROFIL_SZOVEG_MEZOK, VALASZ_SEMA, TEMA_SEMA, JAVASLAT_SEMA,
  normProfil, normNaplo, normJavaslat, normBeallitas, normTema, valaszEllenorzes, javaslatEllenorzes,
  kontextus, kerdesUzenet, valaszBemenet, bemenetMeret, sorokVagas, kartyaSorbol, netesTemaUzenet, webUzenet, profilJavaslatUzenet, kerdesBeallitas, webBeallitas,
  VAZLAT_JEL, profilVazlatUzenet, profilVazlatEllenorzes, profilVazlatAlkalmaz,
  nevEgyezes, hasonloNpc, profilNevek, temaFigyelmeztetes, profilAlkalmaz, biztosUrl: _https, nevFajl: _nevFajl,
  jegyzetForrasok, sajatJegyzet, frontmatterAliasok, sessionSorrend, reszletKivagas, reszletekEpites, reszletValogatas
};
