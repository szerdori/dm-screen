// Kondíciók (logika, DOM nélkül): felismerés a támadás / varázslat szövegéből, felrakás a két sáv Alkalmaz gombjával, lejárat (kör eleje / vége, a támadó vagy a hordozó
// körében), koncentrációhoz kötés és ismételt mentő. A lejárat csak a DM-é: a lapra és a trackerre csak a név megy. Formátum: SZERZODES.md. Rétegek: docs/dontesek/0006.
// Ha változik, amire más fájl támaszkodik: modul('kondicio', N) és az index.html-ben a kondicio.js?v=N és a VART_MODULOK.
'use strict';
modul('kondicio', 1);

// ---------- felismerés a szövegből (kihagyni jobb, mint tévesen feltenni) ----------
const KONDI_NEVEK = CONDITIONS.join('|');
const KONDI_LISTA = `(?:(?:${KONDI_NEVEK})(?:,? or | and |, | nor ))*`;  // „can't be charmed or frightened”: a felsorolás minden tagjára áll
const kondiElott = s => new RegExp(`${s}${KONDI_LISTA}$`, 'i');
const KONDI_NEM = [  // tagadás, védettség, feltétel: ami a név előtt áll
  kondiElott(`(?:\\bcan(?:no|['’])t\\b|\\bcan not\\b|\\b(?:is|are|was)(?:n['’]t| not)\\b|\\bnot\\b|\\bno longer\\b|\\bnever\\b|\\bagainst\\b)\\s+(?:(?:be|being|become|also|knocked|rendered)\\s+)*`),
  kondiElott(`\\b(?:while|if|when|unless|whether|as long as)\\b[^,.:]{0,60}\\b(?:is|are|it['’]s|remains?)\\s+(?:(?:already|currently|still) )?`),
  kondiElott(`\\b(?:while|if|when)\\s+(?:already )?`),
  kondiElott(`\\b(?:that|who|which)\\s+(?:is|are)\\s+(?:already )?`),
  kondiElott(`\\b(?:creature|target)s? (?:that )?it (?:has )?`),
  /\b(?:end(?:s|ing)?|remov(?:es?|ing)|cur(?:es?|ing))\s+(?!of\b)(?:[\w'’]+\s+){0,3}$/i,
];
function kondiTagadott(mondat, elott, utan) {
  return /\bimmun/i.test(mondat) || /\badvantage on\b[^.]*\bsaving throws?\b/i.test(mondat) || KONDI_NEM.some(re => re.test(elott))
    || /^(?:\s+condition)?\s+(?:on (?:it|itself|the target) )?ends\b/i.test(utan)
    // „a frightened creature”: a már felsorolt állapot ismételt említése
    || /\b(?:a|an|the|this|that|each|any|one|another)\s+(?:already )?$/i.test(elott) && /^\s+(?:creature|target|humanoid|victim|enemy)s?\b/i.test(utan);
}
// időtartam egy szövegrészből: {rounds, vege, kie} vagy null; a koronként számolt idő a támadó körének elején lép (így a célpont utolsó körének végi mentője is megvan)
const KONDI_KOVKOR_RE = /until the (start|end) of (?:(its|their|the (?:target|creature)['’]s)|your|(?:the )?[\w'’ -]{1,40}?['’]s) next turn/i;
function kondiIdo(tx, csupasz = false) {
  const kor = KONDI_KOVKOR_RE.exec(tx);
  if (kor) return {rounds: 1, vege: kor[1].toLowerCase() === 'end', kie: kor[2] ? 'cel' : 'tamado'};
  const m = (csupasz ? /\b(a|an|one|\d+)\s+(round|minute|hour|day)s?\b/i : /\b(?:for|up to|lasts(?: for)?)\s+(a|an|one|\d+)\s+(round|minute|hour|day)s?\b/i).exec(tx);
  if (!m) return /until (?:it is )?dispelled/i.test(tx) ? {rounds: null} : null;
  const n = parseInt(m[1]) || 1, e = m[2].toLowerCase();
  return e === 'round' ? {rounds: n, vege: false, kie: 'tamado'} : e === 'minute' ? {rounds: 10 * n, vege: false, kie: 'tamado'} : {rounds: null};
}
// a szöveg mondatai: [{tol, s}]
function kondiMondatok(t) {
  const ki = []; let tol = 0;
  for (const m of t.matchAll(/(?:[.!?]\s+(?=\p{Lu})|;\s+|\n+)/gu)) { ki.push({tol, s: t.slice(tol, m.index + 1)}); tol = m.index + m[0].length; }
  ki.push({tol, s: t.slice(tol)});
  return ki;
}
// → [{name, rounds, vege, kie: 'cel' | 'tamado', konc, mento, mentohoz, pipa}]; hit: a sor támadás (a mentő előtti állapot találatkor jár)
function kondicioSzovegbol(tx, {tartam = '', konc = false, hit = false} = {}) {
  const t = String(tx || ''), mondatok = kondiMondatok(t), mt = mentoSzovegbol(t);
  const mentoHol = mt ? mt.hol : t.search(/\bsaving throw/i), mondatA = i => mondatok.filter(m => m.tol <= i).length - 1;
  // a kör végi mentő lehet a mondatban elöl vagy hátul („can make a … saving throw at the end of each of its turns”)
  const ismetel = mondatok.some(({s}) => /\bsav(?:e|ing throw)/i.test(s) && (/\bend of each of (?:its|their|his or her|the [\w'’ -]{1,30}?['’]s) turns\b/i.test(s)
    || /\brepeats?\b/i.test(s) && /(?<!until the )\bend of (?:its|their) (?:\w+ )?turns?\b/i.test(s)));
  const tobbHatas = /\bone of the following\b|\bfollowing (?:effects?|options)\b/i.test(t);  // választható hatások (pl. többféle lehelet): a DM jelöli be
  const ki = [];
  for (const m of t.matchAll(new RegExp(`\\b(${KONDI_NEVEK})\\b`, 'gi'))) {
    const name = CONDITIONS.find(n => n.toLowerCase() === m[1].toLowerCase());
    if (ki.some(k => k.name === name)) continue;
    const n = mondatA(m.index), {tol, s} = mondatok[n], elott = s.slice(0, m.index - tol), utan = s.slice(m.index - tol + m[0].length);
    if (kondiTagadott(s, elott, utan)) continue;
    if (name === 'Invisible' && !/\b(?:becomes?|turns?)\s+$/i.test(elott)) continue;  // különben többnyire tulajdonság („an invisible wall”)
    const valaszt = new RegExp(`\\b(?:${KONDI_NEVEK}),? or (?:be )?$`, 'i').test(elott) || new RegExp(`^,? or (?:be )?(?:${KONDI_NEVEK})\\b`, 'i').test(utan)
      || /(?<!(?:creature|target)s? of )\byour choice\b/i.test(s) || /\bby 5 or more\b/i.test(s) || /\bto 0 hit points\b/i.test(s) || tobbHatas;
    const mentohoz = mentoHol >= 0 && (!hit || m.index > mentoHol && (n === mondatA(mentoHol) || /\b(?:fail\w*|sav(?:e|ing throw)s?|succe\w*)\b|ment[őo]|buk|\buntil th(?:e|is) (?:poison|effect|curse|disease) ends\b/i.test(s)));
    // a lejárat: a saját mondata, a következő (ha az nem nevez meg másik állapotot), az egész szöveg idő-egysége, végül a varázslat időtartama
    const kov = mondatok[n + 1]?.s || '';
    let ido = kondiIdo(s) || (new RegExp(`\\b(?:${KONDI_NEVEK})\\b`, 'i').test(kov) ? null : kondiIdo(kov)) || kondiIdo(t.replace(new RegExp(KONDI_KOVKOR_RE, 'gi'), '')) || kondiIdo(tartam, true);
    if (['Prone', 'Grappled', 'Exhaustion'].includes(name) || name === 'Restrained' && /\bescape\b|\b(?:Strength|Dexterity) check/i.test(t)) ido = null;
    const van = ido?.rounds != null;
    ki.push({name, rounds: van ? ido.rounds : null, vege: van && ido.vege, kie: van ? ido.kie : 'cel', konc: !!konc, mento: ismetel && mentohoz && name !== 'Prone', mentohoz, pipa: !valaszt});
  }
  if (ki.length > 2) ki.forEach(k => { k.pipa = false; });
  // a kővé válás a második bukásra jön, előbb csak Restrained
  if (ki.some(k => k.name === 'Restrained')) ki.filter(k => k.name === 'Petrified').forEach(k => { k.pipa = false; });
  return ki;
}
// a harcos sorának (akció, jellemző, varázslat) szövege a neve szerint: {tx, tartam, konc}; nincs: üres
function sorLeirasa(x, label) {
  const ures = {tx: '', tartam: '', konc: false};
  if (!x || !label) return ures;
  const e = SECTIONS.flatMap(k => x.c[k]).find(a => a.name === label), sp = harcLapja(x)?.spells.find(y => y.name === label), rb = betoltottSzabalykonyv();
  const r = sp ? rb && Sheet.byRef(rb.spells || [], sp.ref, sp.name) : npcSzabalyVarazslat(e ? npcElemVarazslat(e)?.nev ?? '' : label);
  if (!e && !r) return ures;
  const tx = e ? [lenySablon(x.c, e), r?.tx].filter(Boolean).join('\n') : r.tx;
  return {tx, tartam: r?.d || '', konc: !!r?.k || !!e && /\bconcentration\b/i.test(e.name + ' ' + e.text)};
}
// egy új sáv (célzás, mentőkör) állapotai: {kondik, konc}
function sorKondik(x, label) {
  const {tx, tartam, konc} = sorLeirasa(x, label), hit = !!atkInfo(tx).hit || /\b(?:melee|ranged) spell attack\b/i.test(tx);
  return {konc, kondik: kondicioSzovegbol(tx, {tartam, konc, hit}).map(k => ({...k, szoveg: {rounds: k.rounds, vege: k.vege, kie: k.kie}}))};
}

// ---------- felrakás ----------
// aki a mentőt elbukta (a DM felülírásánál: teljes sebzést kap)
const mentoBukott = (kor, cel) => cel.arany != null ? cel.arany === 1 : mentoSiker(kor, cel) === false;
// a csoportos mentő célpontja kapja-e az állapotot (a DM célpontonként átkattinthatja)
const kondiKapja = (kor, cel) => cel.kap ?? mentoBukott(kor, cel);
const kondiPipalt = g => g?.kondik?.filter(k => k.pipa) || [];
const kondiImmunis = (x, kondik) => kondik.filter(k => new RegExp(`\\b${k.name}\\b`, 'i').test(x.c.condImmune)).map(k => k.name);
// a lista a harcosokra: [[harcos, [sáv-állapot]]]; mento: {ab, dc} az ismételt mentőhöz, vagy null. Az elesett szörny / NPC nem kap, a 0 HP-s játékos igen.
function kondikFel(tamado, label, lista, mento) {
  // „Web (2. szint)” → „Web”: a ✨ Cast is a tiszta nevet adja (koncVege); elesett támadó nem koncentrál, a hozzá kötött állapot nem kerül fel
  const forras = String(npcElemVarazslat({name: label})?.nev || label || '').slice(0, 80), a = byId(tamado), koncTud = koncentralhat(a);
  const kap = lista.map(([x, kondik]) => [x, kondik.filter(k => !k.konc || koncTud)]).filter(([x, kondik]) => kondik.length && !(x.dead && x.c.kind !== 'pc'));
  // a támadó koncentrációja előbb: különben a felrakás közbeni koncTakarit rögtön le is venné a kötött állapotot
  if (a && kap.some(([, kondik]) => kondik.some(k => k.konc))) {
    koncVege(tamado, forras);
    if (forras) koncUjNev.set(a.cid, forras);
    if (!a.conc) { a.conc = true; koncMentok.delete(a.cid); Ertesito.naplo(`${esc(nameOf(a))} koncentrál`, 'warn'); }
  }
  for (const [x, kondik] of kap) {
    for (const k of kondik) {
      if (k.name === 'Exhaustion' && harcLapja(x)) { exhAllit(x, exhSzint(x) + 1); continue; }
      const c = {name: k.name, rounds: k.rounds};
      if (k.rounds != null) {
        if (k.vege) c.vege = true;
        if (k.kie === 'tamado' && a && a !== x) c.kie = tamado;
        if (c.vege && (c.kie ?? x.cid) === S.enc.active) c.rounds++;  // a mostani kör vége nem számít: a „következő” köré
      }
      if (k.konc && a) c.konc = tamado;
      if (k.mento && mento) c.mento = {ab: mento.ab, dc: mento.dc};
      if (forras) c.forras = forras;
      const i = x.cond.findIndex(y => y.name.toLowerCase() === c.name.toLowerCase());
      if (i < 0) x.cond.push(c); else x.cond[i] = c;
      Ertesito.naplo(`${esc(nameOf(x))}: ${esc(c.name)} (${esc(lejaratSzoveg(x, c))})`);
    }
    koncTores(x);
  }
}

// ---------- lejárat ----------
// kinek a köre számol: a megadott harcosé, ha még a harcban van; különben a hordozóé
const kondiKie = (x, k) => k.kie && byId(k.kie) ? k.kie : x.cid;
// a kör eseménye (y harcos, 'eleje' | 'vege'): a hozzá tartozó számlálók lépnek; körönként egyszer (◀ után ▶ nem számol duplán)
function korEsemeny(y, mi) {
  const volt = megkezdettFriss(), kulcs = `${S.enc.round || 1}|${y.cid}|${mi}`;
  if (volt.has(kulcs)) return;
  volt.add(kulcs);
  for (const x of S.enc.list) {
    const le = x.cond.filter(k => k.rounds != null && !!k.vege === (mi === 'vege') && kondiKie(x, k) === y.cid && --k.rounds <= 0);
    if (!le.length) continue;
    x.cond = x.cond.filter(k => !le.includes(k));
    le.forEach(k => Ertesito.naplo(`${esc(nameOf(x))}: ${esc(k.name)} lejárt`, 'warn'));
  }
  if (mi !== 'vege' || y.dead && y.c.kind !== 'pc') return;
  for (const k of y.cond) if (k.mento) {
    k.mento.var = true;
    Ertesito.naplo(`⚠ ${esc(nameOf(y))}: ismételt mentő – ${esc(k.forras || k.name)}, ${esc(ABIL_FULL[k.mento.ab])} DC ${esc(k.mento.dc)}`, 'warn');
  }
}
// DM-nek szóló magyar szöveg
function lejaratSzoveg(x, k) {
  const konc = k.konc && byId(k.konc) ? `amíg ${nameOf(byId(k.konc))} koncentrál` : '';
  if (k.rounds == null) return konc || 'amíg le nem veszed';
  const kie = kondiKie(x, k), egy = k.rounds === 1 || k.vege && k.rounds === 2 && S.enc.active === kie;
  const ido = egy ? `${kie === x.cid ? 'a' : nameOf(byId(kie))} következő köre ${k.vege ? 'végéig' : 'elejéig'}` : `még ${k.rounds} kör`;
  return konc ? `${ido}, és csak ${konc}` : ido;
}

// ---------- koncentráció ----------
function kondiLevesz(x, le, miert) {
  if (!le.length) return;
  x.cond = x.cond.filter(k => !le.includes(k));
  le.forEach(k => Ertesito.naplo(`${esc(nameOf(x))}: ${esc(k.name)} lekerült (${esc(miert(k))})`, 'warn'));
}
// a harcos koncentrációjához kötött állapotok le (kiveveForras: az épp most kezdett varázslaté marad)
function koncVege(cid, kiveveForras = '') {
  const tiszta = n => String(n || '').replace(/[’‘ʼ`]/g, "'").trim().toLowerCase(), meg = tiszta(kiveveForras);
  for (const x of S.enc.list) kondiLevesz(x, x.cond.filter(k => k.konc === cid && !(meg && tiszta(k.forras) === meg)), k => `új koncentráció${k.forras ? ', vége: ' + k.forras : ''}`);
}
const koncentralhat = c => !!c && c.hp > 0 && !(c.dead && c.c.kind !== 'pc');
// ami olyan harcosra mutat, aki nincs a harcban, elesett, vagy már nem koncentrál, lekerül (a mentés és a koncTores hívja, így minden út ide fut)
function koncTakarit() {
  if (elonezet) return;
  const tart = c => koncentralhat(c) && c.conc;
  for (const x of S.enc.list) kondiLevesz(x, x.cond.filter(k => k.konc && !tart(byId(k.konc))), k => `vége a koncentrációnak${k.forras ? ': ' + k.forras : ''}`);
}

// ---------- ismételt mentő a hordozó köre végén ----------
function ismeteltEredmeny(x, name, siker) {
  const k = x.cond.find(y => y.name === name && y.mento);
  if (!k) return;
  Ertesito.naplo(`${siker ? '✔' : '✖'} ${esc(nameOf(x))}: ${esc(k.name)} mentő (DC ${esc(k.mento.dc)}) ${siker ? 'sikerült, lekerült' : 'nem sikerült, marad'}`, siker ? '' : 'warn');
  if (siker) x.cond = x.cond.filter(y => y !== k); else delete k.mento.var;
}
function ismeteltDob(x, name, mode = '') {
  const k = x.cond.find(y => y.name === name && y.mento);
  if (!k) return;
  const {ab, dc} = k.mento, r = rollHit(sgn(mentoBonusz(x.c, ab)), nameOf(x), `${ABIL_FULL[ab]} mentő, ${k.name} (DC ${dc})`, mode, harcFx(x, 'save:' + ab));
  ismeteltEredmeny(x, name, r.total >= dc);
}
