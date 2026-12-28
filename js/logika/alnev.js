// Álnevek az Initiative trackeren (logika, DOM nélkül): a szörny a méretéből és a típusából kap nevet, fajtánként (azonos nevűekre együtt) átírható és ki-be kapcsolható.
// Rétegek: docs/dontesek/0006. Ha változik, amire más fájl támaszkodik: modul('alnev', N) és az index.html-ben az alnev.js?v=N és a VART_MODULOK.
// A DM választása a beállításokban él (settings.alnevek, SZERZODES.md), a lény neve szerint: a könyvtárban nem lévő és a mentett encounterből betöltött lényre is érvényes.
'use strict';
modul('alnev', 1);

const MERET_HU = {tiny: 'Apró', small: 'Kicsi', medium: 'Közepes', large: 'Nagy', huge: 'Hatalmas', gargantuan: 'Gigantikus'};
// a „fiend” és a „fey” marad: magyarul félrevezető (a démon és az ördög is fiend)
const TIPUS_HU = {aberration: 'aberráció', beast: 'vadállat', celestial: 'égi lény', construct: 'konstruktum', dragon: 'sárkány', elemental: 'elementál', fey: 'fey',
  fiend: 'fiend', giant: 'óriás', humanoid: 'humanoid', monstrosity: 'szörnyeteg', ooze: 'nyálka', plant: 'növénylény', undead: 'élőhalott'};
const alnevKulcs = c => Szerzodes.alnevKulcs(c.name);
const alnevTetel = c => (S.settings.alnevek || []).find(t => Szerzodes.alnevKulcs(t.nev) === alnevKulcs(c));
// „Large” + „Humanoid (elf)” → „Nagy humanoid”. Csak az ismert (angol vagy magyar) szót veszi ki: a típus többi része (alfaj, saját szöveg) elárulná a lényt
function autoAlnev(c) {
  const ismert = (v, szotar) => {
    const s = String(v || '').replace(/\([^)]*\)?/g, ' ').toLowerCase();
    let ki = '', hol = Infinity;
    for (const [en, hu] of Object.entries(szotar)) for (const szo of [en, hu.toLowerCase()]) { const i = s.indexOf(szo); if (i >= 0 && i < hol) { hol = i; ki = hu; } }
    return ki;
  };
  const meret = ismert(c.size, MERET_HU), tipus = /\bswarm\b/i.test(c.type || '') ? 'raj' : ismert(c.type, TIPUS_HU);
  return !meret && !tipus ? 'Ismeretlen lény' : cap([meret, tipus || 'lény'].filter(Boolean).join(' '));
}
const alnevSzoveg = c => alnevTetel(c)?.alnev || autoAlnev(c);
// a DM döntése; nélküle az ellenséges szörny álnéven fut, a játékos, az NPC és a csapattárs a valódi nevén
const alnevAlap = x => x.c.kind === 'monster' && sideOf(x) === 'enemy';
const alnevBe = x => alnevTetel(x.c)?.be ?? alnevAlap(x);
// a jel az álnév mögött: a csempe sorszáma, előtte betű, ha két különböző fajtának ugyanaz az álneve („Közepes humanoid A1”, „… B1”).
// A felfedett szörny is tartja a betűjét (a többié ne ugorjon át); a 🙈 rejtett kimarad, mert a betű elárulná.
function alnevJel(x) {
  const sz = alnevSzoveg(x.c).toLowerCase();
  const fajtak = [...new Set(S.enc.list.filter(y => !y.hiddenP && (y.c.kind === 'monster' || alnevBe(y)) && alnevSzoveg(y.c).toLowerCase() === sz).map(y => alnevKulcs(y.c)))];
  const i = fajtak.indexOf(alnevKulcs(x.c));
  return (fajtak.length > 1 && i >= 0 ? String.fromCharCode(65 + i % 26) : '') + (x.num || '');
}
// amit a játékosok látnak
const nyilvanosNev = x => alnevBe(x) ? [alnevSzoveg(x.c), alnevJel(x)].filter(Boolean).join(' ') : nameOf(x);

function alnevTarol(c, tetel) {
  const tobbi = (S.settings.alnevek || []).filter(t => Szerzodes.alnevKulcs(t.nev) !== alnevKulcs(c));
  S.settings.alnevek = Szerzodes.normAlnevek(tetel ? [...tobbi, {nev: c.name, ...tetel}] : tobbi);  // a legfrissebb a végén
  save();
}
// átírás: minden azonos nevű lényre; üresen az automatikus álnév jön vissza (a bekapcsolt NPC-é is: a valódi név csak a 🎭-ra derül ki)
function alnevIr(x, szoveg) {
  const alnev = String(szoveg || '').trim();
  alnevTarol(x.c, alnev ? {alnev, be: true} : alnevAlap(x) ? null : {be: alnevBe(x)});
}
// ki-be: az átírt szöveg kikapcsolva is megmarad
function alnevValt(x) {
  const alnev = alnevTetel(x.c)?.alnev;
  alnevTarol(x.c, {...(alnev ? {alnev} : {}), be: !alnevBe(x)});
}
// átnevezett lény: a választás vele megy (a régi névnél is marad, mert más lényé is lehet)
function alnevAtnevez(regi, uj) {
  const t = alnevTetel({name: regi});
  if (t && str(uj).trim() && !alnevTetel({name: uj})) alnevTarol({name: uj}, {...(t.alnev ? {alnev: t.alnev} : {}), be: t.be});
}
