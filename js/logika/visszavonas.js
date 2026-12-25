// Visszavonás (logika, DOM nélkül): az utolsó néhány harci lépés (sebzés, állapot, léptetés, eltávolítás…) visszaállítása, csak a memóriában, amíg az oldal nyitva van.
// Rétegek: docs/dontesek/0006. Ha változik, amire más fájl támaszkodik: modul('visszavonas', N) és az index.html-ben a visszavonas.js?v=N és a VART_MODULOK.
'use strict';
modul('visszavonas', 2);

const VISSZA_MAX = 20;
let visszaTar = {S: null, lepesek: []};
// a lépések a mostani S-hez tartoznak: biztonsági mentés visszaállítása vagy importálás után (új S) nincs mit visszavonni
function visszaLepesek() {
  if (visszaTar.S !== S) visszaTar = {S, lepesek: []};
  return visszaTar.lepesek;
}
// a harc állása egy lépés előtt / után; a sor: a napló legfelső sora (ebből lesz a lépés neve)
// konc: melyik lapos karakter mire koncentrál (visszavonáskor a varázslat neve is visszakerül a lapra)
const harcPillanat = () => ({konc: Object.fromEntries(S.enc.list.filter(x => x.conc && SHEETS[x.c.libId]?.concentration).map(x => [x.cid, SHEETS[x.c.libId].concentration])), enc: JSON.stringify(S.enc), kezdett: [...megkezdettKorok], mentok: [...koncMentok], sor: logLines[0], S});
// egy gomb / mező / billentyű kezelője után: ha a harc változott, megjegyzi; cimke: ha a lépés nem írt a naplóba (sima szöveg)
function lepesMent(elotte, cimke = '') {
  if (elotte.S !== S) return;
  const utana = JSON.stringify(S.enc);
  if (utana === elotte.enc) return;
  const i = logLines.indexOf(elotte.sor), ujak = i < 0 ? logLines : logLines.slice(0, i);
  const sor = ujak.find(l => l.cls === 'turn') || ujak.at(-1);
  const l = visszaLepesek();
  l.push({elotte: elotte.enc, utana, kezdett: elotte.kezdett, konc: elotte.konc, mentok: elotte.mentok, cimke: sor ? sor.html.replace(/<div[\s\S]*$/, '').replace(/<[^>]*>/g, '').trim() : esc(cimke)});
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
    const ac = x.c.ac, max = x.c.hp.max;
    kimaradt += mezokVissza(x, a, b, ['c']) + mezokVissza(x.c, a.c, b.c);
    // a megszakadt koncentrációval a lapon a koncentrációs hatás is lekerült (Sheet.dropConc): azzal együtt jön vissza
    if (a.conc && !b.conc && x.conc) { x.cond = a.cond; if (l.konc[x.cid]) koncNevVissza.set(x.cid, l.konc[x.cid]); }
    if (x.c.ac !== ac) harcMezoLapra(x, 'ac');
    if (x.c.hp.max !== max) harcMezoLapra(x, 'max');
  }
  // amit a lépés eltávolított: a régi helyére; lapos karakter a lap mostani állásával (közben a telefonján változhatott)
  e.list.forEach((x, i) => {
    if (lett.has(x.cid) || byId(x.cid)) return;
    S.enc.list.splice(i, 0, x);
    const s = SHEETS[x.c.libId];
    if (s && !s.deleted) lapHarcosra(x, s);
  });
  mezokVissza(S.enc, e, u, ['list']);
  if (S.enc.active && !byId(S.enc.active)) S.enc.active = null;
  if (selected && !byId(selected)) selected = null;
  megkezdettKorok = new Set(l.kezdett);
  koncMentok.clear(); l.mentok.forEach(([k, v]) => koncMentok.set(k, v));
  Ertesito.naplo(`↩ Visszavonva: ${l.cimke || 'az utolsó lépés'}${kimaradt ? ' <small>(ami közben máshonnan változott, az maradt)</small>' : ''}`, 'warn');
  save();
  return true;
}
