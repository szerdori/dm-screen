// Visszavonás (logika, DOM nélkül): az utolsó néhány harci lépés (sebzés, állapot, léptetés, eltávolítás…) visszaállítása, csak a memóriában, amíg az oldal nyitva van.
// Rétegek: docs/dontesek/0006. Ha változik, amire más fájl támaszkodik: modul('visszavonas', N) és az index.html-ben a visszavonas.js?v=N és a VART_MODULOK.
'use strict';
modul('visszavonas', 6);

const VISSZA_MAX = 20;
let visszaTar = {S: null, lepesek: []};
// a lépések a mostani S-hez tartoznak: biztonsági mentés visszaállítása vagy importálás után (új S) nincs mit visszavonni
function visszaLepesek() {
  if (visszaTar.S !== S) visszaTar = {S, lepesek: []};
  return visszaTar.lepesek;
}
// az AC / max HP közül melyik felülírt a lapon; a már beírt, de a lapra még ki nem ment érték (késleltetett mentés) is az
function ovMezok(id) {
  const lib = S.library.find(c => c.id === id), volt = shadow[id] ? JSON.parse(shadow[id]) : null;
  return ['ac', 'hpMax'].filter(k => k in (SHEETS[id].ov || {}) || (lib && volt && linkFields(lib)[k] !== volt[k]));
}
// a harc állása egy lépés előtt / után; a sor: a napló legfelső sora (ebből lesz a lépés neve)
// konc: melyik lapos karakter mire koncentrál (visszavonáskor a varázslat neve is visszakerül a lapra)
// ov: volt-e a szabálymotoros lapon AC / max HP felülírás (ha nem, a visszavonás se hagyjon ott egyet)
const harcPillanat = () => ({ov: Object.fromEntries(S.enc.list.filter(x => SHEETS[x.c.libId]?.auto).map(x => [x.cid, ovMezok(x.c.libId)])), konc: Object.fromEntries(S.enc.list.filter(x => x.conc && SHEETS[x.c.libId]?.concentration).map(x => [x.cid, SHEETS[x.c.libId].concentration])), enc: JSON.stringify(S.enc), kezdett: [...megkezdettFriss()], mentok: [...koncMentok], sor: logLines[0], S});
// egy gomb / mező / billentyű kezelője után: ha a harc változott, megjegyzi; cimke: ha a lépés nem írt a naplóba (sima szöveg)
function lepesMent(elotte, cimke = '') {
  if (elotte.S !== S) return;
  const utana = JSON.stringify(S.enc);
  // a csempe sorainak választása beállítás, nem harci lépés: azt a visszavonás nem érinti
  const nelkule = t => JSON.stringify(JSON.parse(t), (k, v) => k === 'csempe' ? undefined : v);
  if (utana === elotte.enc || nelkule(utana) === nelkule(elotte.enc)) return;
  const i = logLines.indexOf(elotte.sor), ujak = i < 0 ? logLines : logLines.slice(0, i);
  const sor = ujak.find(l => l.cls === 'turn') || ujak.at(-1);
  const l = visszaLepesek();
  l.push({elotte: elotte.enc, utana, kezdett: elotte.kezdett, ov: elotte.ov, konc: elotte.konc, mentok: elotte.mentok, cimke: sor ? sor.html.replace(/<div[\s\S]*$/, '').replace(/<[^>]*>/g, '').trim() : esc(cimke)});
  if (l.length > VISSZA_MAX) l.shift();
}
// a legutóbbi lépés neve (HTML-be írható, már escape-elt), '' = nincs mit visszavonni
const visszaCimke = () => visszaLepesek().at(-1)?.cimke ?? '';
// A lépés előtti értékek vissza, de csak ott, ahol azóta semmi nem írta át (pl. a játékos a telefonján); visszatér: hány mező maradt ki
function mezokVissza(most, elotte, utana, kihagy = []) {
  let kimaradt = 0;
  for (const k of new Set([...Object.keys(elotte), ...Object.keys(utana)])) {
    if (kihagy.includes(k) || stableJson(elotte[k]) === stableJson(utana[k])) continue;
    if (stableJson(most[k]) !== stableJson(utana[k])) { if (stableJson(most[k]) !== stableJson(elotte[k])) kimaradt++; continue; }
    if (elotte[k] === undefined) delete most[k]; else most[k] = elotte[k];
  }
  return kimaradt;
}
// Az állapotok visszaállítása: ha azóta más is változott rajtuk (pl. a telefonon), csak a lépés saját különbsége fordul vissza név szerint;
// megszakadt: a lépés szakította meg a koncentrációt – a lapon ilyenkor a koncentrációs hatás is lekerült (Sheet.dropConc), az is visszajön
function allapotokVissza(x, a, b, megszakadt, koncNev) {
  if (stableJson(x.cond) === stableJson(b.cond)) { x.cond = a.cond; return 0; }
  const kozben = stableJson(a.cond) !== stableJson(b.cond) && stableJson(x.cond) !== stableJson(a.cond) ? 1 : 0;
  const van = (l, k) => l.some(y => y.name.toLowerCase() === k.name.toLowerCase());
  const hatas = megszakadt && koncNev ? a.cond.filter(k => !Sheet.dropConc([k.name], koncNev).length) : [];
  x.cond = x.cond.filter(k => van(a.cond, k) || !van(b.cond, k));
  for (const k of a.cond) if (!van(x.cond, k) && (!van(b.cond, k) || hatas.includes(k))) x.cond.push(k);
  // a lépés által változtatott lejárat is vissza (pl. léptetés, újra felrakás), ha azóta nem változott; különben legalább a körszám
  x.cond = x.cond.map(k => {
    const p = l => l.find(y => y.name.toLowerCase() === k.name.toLowerCase()), r = p(a.cond), u = p(b.cond);
    if (!r || !u) return k;
    if (stableJson(k) === stableJson(u)) return r;
    if (k.rounds === u.rounds) k.rounds = r.rounds;
    return k;
  });
  return kozben;
}
// visszavonja a legutóbbi lépést; igazat ad, ha volt mit (ilyenkor a hívó rajzol)
function visszavon() {
  const l = visszaLepesek().pop();
  if (!l) return false;
  const e = JSON.parse(l.elotte), u = JSON.parse(l.utana), volt = new Map(e.list.map(x => [x.cid, x])), lett = new Map(u.list.map(x => [x.cid, x]));
  let kimaradt = 0;
  S.enc.list = S.enc.list.filter(x => volt.has(x.cid) || !lett.has(x.cid));  // amit a lépés adott hozzá
  for (const x of S.enc.list) {
    const a = volt.get(x.cid), b = lett.get(x.cid);
    if (!a || !b) continue;
    const ac = x.c.ac, max = x.c.hp.max, koncentralt = x.conc, id = x.c.libId;
    kimaradt += mezokVissza(x, a, b, ['c', 'cond']) + mezokVissza(x.c, a.c, b.c, ['csempe']);
    // a megszakadt koncentrációval a lapon a koncentrációs hatás is lekerült (Sheet.dropConc): azzal együtt jön vissza
    const megszakadt = a.conc && !b.conc && x.conc && !koncentralt;
    // a lépés másik koncentrációs varázslatra váltotta (kondikFel): a lapon a régi neve és hatása is visszajön
    // (ha azóta a játékos a telefonján mást választott, az marad)
    const mostKonc = String(SHEETS[id]?.concentration || '').toLowerCase(), ezE = n => String(n || '').toLowerCase() === mostKonc;
    const valtott = a.conc && b.conc && x.conc && u.list.some(y => y.cond.some(k => k.konc === x.cid && !(volt.get(y.cid)?.cond || []).some(r => r.konc === x.cid && r.forras === k.forras) && (ezE(k.forras) || ezE(l.konc[x.cid]))));
    koncUjNev.delete(x.cid);
    if (valtott && l.konc[x.cid]) koncUjNev.set(x.cid, l.konc[x.cid]);
    kimaradt += allapotokVissza(x, a, b, megszakadt || valtott, l.konc[x.cid]);
    if (megszakadt && l.konc[x.cid]) koncNevVissza.set(x.cid, l.konc[x.cid]);
    // a lapon a lépés előtt nem volt felülírás: a visszaírt érték se maradjon ott annak
    const ovTorol = [x.c.ac !== ac && 'ac', x.c.hp.max !== max && 'hpMax'].filter(k => k && l.ov[x.cid] && !l.ov[x.cid].includes(k));
    if (ovTorol.length) ovVissza.set(id, [...new Set([...(ovVissza.get(id) || []), ...ovTorol])]);
    if (x.c.ac !== ac) harcMezoLapra(x, 'ac');
    if (x.c.hp.max !== max) harcMezoLapra(x, 'max');
  }
  // amit a lépés eltávolított: a régi helyére; lapos karakter a lap mostani állásával (közben a telefonján változhatott)
  const vissza = e.list.filter(x => !lett.has(x.cid) && !byId(x.cid));
  e.list.forEach((x, i) => { if (vissza.includes(x)) S.enc.list.splice(i, 0, x); });
  vissza.forEach(x => csempeKonyvtarbol(x.c, x.c.libId));
  // csak ha már mind bent van: több példányos NPC-nél mindegyik a saját állását tartja (harcPar)
  for (const x of vissza) { const s = SHEETS[x.c.libId]; if (s && !s.deleted) lapHarcosra(x, s); }
  mezokVissza(S.enc, e, u, ['list']);
  if (S.enc.active && !byId(S.enc.active)) S.enc.active = null;
  if (selected && !byId(selected)) selected = null;
  megkezdettKorok = new Set(l.kezdett);
  koncMentok.clear(); l.mentok.forEach(([k, v]) => koncMentok.set(k, v));
  Ertesito.naplo(`↩ Visszavonva: ${l.cimke || 'az utolsó lépés'}${kimaradt ? ' <small>(ami közben máshonnan változott, az maradt)</small>' : ''}`, 'warn');
  save();
  return true;
}
