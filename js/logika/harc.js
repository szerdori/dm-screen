// Harc (logika, DOM nélkül): kockadobás, initiative-sorrend, encounter, körök, sebzés és gyógyítás, mentett encounter (a lények HP-val és initiative-val, a játékosok hivatkozásként: pcs).
// Rétegek: docs/dontesek/0006. Ha változik, amire más fájl támaszkodik: modul('harc', N) és az index.html-ben a harc.js?v=N és a VART_MODULOK.
'use strict';
modul('harc', 20);

// ---------- kocka ----------
// szorzást, osztást és „kh3”-féle jelölést nem ismer: ilyenkor inkább 0, mint egy hihető, de rossz összeg
function roll(expr) { return /[*×\/]|k[hl]?\d/i.test(expr) ? {total: 0, detail: 'nem értelmezhető'} : kockaDobas(expr); }
// a HP-formula dobható része: „12 (1d8+8)” → 1d8+8; kocka nélküli szövegnél (5e.tools „special”) üres: marad a max HP
const hpKocka = f => {
  const s = String(f || '').replace(/^\s*\d+\s*\((.*)\)\s*$/, '$1').replace(/[()]/g, '');
  return /^\s*(?:\d*d\d+|\d+)(?:\s*[+\-−–]\s*(?:\d*d\d+|\d+))*\s*$/i.test(s) ? s.trim() : (s.match(/\d*d\d+(?:\s*[+\-−–]\s*(?:\d*d\d+|\d+))*/i) || [''])[0];
};
// f: a lapos harcos lapjának hatásai (harcFx / lapDobasFx): előny, hátrány, automatikus kudarc, plusz kocka – a kézi móddal együtt
function rollHit(bonus, who, label, mode, f = null) {
  const b = parseInt(bonus) || 0;
  const h = f && (f.adv.length || f.dis.length || f.fail.length || f.bonus.length) ? Sheet.d20Hatassal(f, mode || '') : null;
  if (h?.fail) {
    const html = `<span class="who">${esc(who)}</span> ${esc(label)}: <b>✗</b> <small>automatikus kudarc (${esc(h.fail)})</small>`;
    Ertesito.naplo(html);
    return {html, cls: '', total: '✗'};
  }
  const a = h ? h.a : rnd(20), a2 = h ? h.b : rnd(20);
  if (h) mode = h.mode;
  const d = mode === 'adv' ? Math.max(a, a2) : mode === 'dis' ? Math.min(a, a2) : a;
  const tag = mode === 'adv' ? ` előny [${a},${a2}]` : mode === 'dis' ? ` hátrány [${a},${a2}]` : h && (h.adv || h.dis) ? ` normál [${a},${a2}]` : ` [${a}]`;
  const total = d + b + (h?.plusz || 0);
  const cls = d === 20 ? 'crit' : d === 1 ? 'fumble' : '';
  const html = `<span class="who">${esc(who)}</span> ${esc(label)}: <b>${total}</b> <small>d20${tag} ${sgn(b)}${esc(h?.extra || '')}${h?.why ? ' · ' + esc(h.why) : ''}${d === 20 ? ' — KRITIKUS!' : d === 1 ? ' — elvétve' : ''}</small>`;
  Ertesito.naplo(html, cls);
  return {html, cls, total, nat: d};
}
// d20 az Initiative-hez: lapos harcosnál a lap hatásaival (pl. Poisoned: hátrány); az okot az okok listába gyűjti
function initDobas(x, okok = []) {
  const f = harcFx(x, 'init');
  if (!f || !(f.adv.length || f.dis.length)) return roll('1d20').total;
  const r = Sheet.d20Hatassal(f);
  okok.push(`${esc(nameOf(x))}: ${esc(r.why)}`);
  return r.nat + r.plusz;
}
// leiras = {type, kind}: a sebzés típusa és a támadás fajtája – ha van támadó és ezekből legalább egy, a sor alá flavour text kerül (leiras.js)
// hatas: a lapos harcos fegyversebzéséhez járó hatások (harcSebzes)
function rollDmg(expr, who, label, crit, leiras = null, hatas = null) {
  if (crit) expr = expr.replace(/(\d*)d(\d+)/g, (m, n, d) => `${2 * (+n || 1)}d${d}`);
  const r = roll(expr), h = hatas ? Sheet.sebzesHatasok(hatas.e, hatas.kind, crit) : {plusz: 0, extra: '', kif: ''};
  const total = r.total + h.plusz;
  const flv = who && leiras ? leirasHtml({...leiras, expr: expr + h.kif, total, crit}) : '';
  Ertesito.naplo(`<span class="who">${esc(who)}</span> ${esc(label)}: <b>${total}</b> <small>${esc(expr)}${crit ? ' (krit)' : ''} ${esc(r.detail)}${esc(h.extra)}</small>${flv}`);
  return {total, expr};
}
function atkInfo(text) {
  const hit = (text.match(/([+\-]\d+)(?= to hit)/) || text.match(/Attack(?: Roll)?:\s?([+\-]\d+)/) || [])[1];
  const dice = [];
  const re = /(\d+d\d+(?:\s*[+\-−]\s*\d+(?!\s*d))?)/g; let m;
  while ((m = re.exec(text))) {
    const utana = text.slice(re.lastIndex, re.lastIndex + 30), after = utana.match(/^\)?\s*([A-Za-z]+)\s+damage/i);
    dice.push({hol: m.index, expr: m[1].replace(/\s/g, ''), type: after ? after[1].toLowerCase() : '', ...(nemSebzes(utana) ? {nem: true} : {})});  // nem: hit points, időtartam (leiras.js)
  }
  // a sor mentője ({ab, dc, fele}) és a hozzá kötött kockák (mentos): támadásnál a mentő mondatában utána, vagy egy
  // későbbi, a mentőről szóló mondatban állók (pl. a harapás mérge), támadás nélkül mind
  const mt = mentoSzovegbol(text), vegek = [...text.matchAll(/[.!?]\s+(?=\p{Lu})/gu)].map(v => v.index);
  const mondat = i => { const n = vegek.filter(v => v < i).length; return [n, text.slice(n ? vegek[n - 1] : 0, vegek[n])]; };
  const mentohoz = i => i > mt.hol && (mondat(i)[0] === mondat(mt.hol)[0] || /\b(?:fail\w*|sav(?:e|ing throw)s?|succe\w*)\b|ment[őo]|buk/i.test(mondat(i)[1]));
  return {hit, dice: dice.map(({hol, ...d}) => mt && !d.nem && (!hit || mentohoz(hol)) ? {...d, mentos: true} : d),
    ...(mt ? {mento: {ab: mt.ab, dc: mt.dc, fele: mentoFeles(text.slice(hit ? mt.hol : 0))}} : {})};
}

// ---------- a csempe sorai (a felhasználó döntése, 2026-12-25; docs/mukodes.md „A csempe sorai”) ----------
// alapból az első CSEMPE_ALAP sor; a DM választása a lényen: csempe: [kulcs…] (könyvtár + minden azonos libId-jű harcos), üres lista is érvényes
const CSEMPE_ALAP = 3;
// minden lehetséges sor a forrás sorrendjében: {kulcs, szakasz, nev, …}. Lapos harcosnál a Harc fül (támadások a lap sorrendjében, utánuk a kitett
// varázslatok); lap nélkül előbb a dobható actions / bonus actions, utána a többi (a reactions is)
function csempeJeloltek(x) {
  const c = x.c, lapos = !!harcLapja(x), db = {};
  const sor = (szakasz, nev, adat) => { const k = (szakasz + ':' + nev).slice(0, 190); db[k] = (db[k] || 0) + 1; return {kulcs: db[k] > 1 ? k + '#' + db[k] : k, szakasz, nev, ...adat}; };
  const l = ['actions', 'bonusActions', 'reactions'].flatMap(k => c[k].map(a0 => {
    const a = {...a0, text: lenySablon(c, a0)}, inf = atkInfo(a.name + ' ' + a.text);
    return sor(k, a.name, {a, inf, dobhato: k !== 'reactions' && !!(inf.hit || inf.dice.length || inf.mento)});
  }));
  return lapos ? [...l, ...harcVarazsSorok(x).map(v => sor('spells', v.nev, {varazs: v}))] : [...l.filter(j => j.dobhato), ...l.filter(j => !j.dobhato)];
}
// a csempén látszó sorok: a választottak (ami már nincs meg, kimarad, de a kulcsa marad), választás nélkül az első három
function csempeSorok(x) {
  const l = csempeJeloltek(x), v = x.c.csempe;
  return v ? l.filter(j => v.includes(j.kulcs)) : l.slice(0, CSEMPE_ALAP);
}
// a választás beírása (lista nélkül: alaphelyzet): a könyvtári lényre és minden azonos libId-jű harcosra; könyvtárban nem lévőnél csak erre a példányra
function csempeIr(x, lista) {
  const id = x.c.libId, lib = id && S.library.find(c => c.id === id);
  for (const c of lib ? [lib, x.c, ...S.enc.list.filter(y => y.c.libId === id).map(y => y.c)] : [x.c]) if (lista) c.csempe = [...lista]; else delete c.csempe;
  save();
}
function csempeValaszt(x, kulcs, be) {
  const most = x.c.csempe ?? csempeJeloltek(x).slice(0, CSEMPE_ALAP).map(j => j.kulcs);
  csempeIr(x, be ? [...new Set([...most, kulcs])] : most.filter(k => k !== kulcs));
}
// a harcba kerülő (vagy visszakerülő) lény a könyvtárban megjegyzett választást kapja: az a legfrissebb (pl. régebben mentett encounternél)
function csempeKonyvtarbol(c, id) {
  const lib = S.library.find(l => l.id === id);
  if (!lib) return;
  if (lib.csempe) c.csempe = [...lib.csempe]; else delete c.csempe;
}

// ---------- encounter ----------
function order() {
  return [...S.enc.list].sort((a, b) =>
    (b.init ?? -99) - (a.init ?? -99) ||
    initBonusOf(b.c) - initBonusOf(a.c) ||
    (a.c.kind === 'pc' ? 0 : 1) - (b.c.kind === 'pc' ? 0 : 1) ||
    nameOf(a).localeCompare(nameOf(b), 'hu', {numeric: true}));
}
function addToEncounter(creature, count = 1, mentettHp = false) {  // mentettHp: mentett encounterből, a hp.cur-t nem dobja újra
  const c0 = normCreature(structuredClone(creature));
  csempeKonyvtarbol(c0, creature.libId || creature.id);
  const base = c0.name;
  const same = S.enc.list.filter(x => x.c.name === base);
  if (same.length === 1 && !same[0].num && c0.kind !== 'pc') same[0].num = 1;
  let next = Math.max(0, ...same.map(x => x.num || 0)) + 1;
  const group = uid();
  const added = [];
  for (let i = 0; i < count; i++) {
    const c = structuredClone(c0);
    c.libId = creature.libId || creature.id;
    const num = c.kind === 'pc' ? 0 : (count > 1 || same.length ? next++ : 0);
    // telefonos lapnál a lap szerinti HP, temp, koncentráció, állapotok; NPC-nél minden példánynál (ha végül egy marad, az ő állása megy a lapra: lapszinkron.js harcosEgyeztet)
    const sheet = SHEETS[c.libId];
    let hp = c.hp.cur ?? c.hp.max;
    if (S.settings.rollHp && c.hp.formula && c.kind !== 'pc' && !sheet && !(mentettHp && c.hp.cur != null)) { const f = hpKocka(c.hp.formula); if (f) hp = Math.max(1, roll(f).total); }
    if (sheet) { hp = sheet.hp.cur; if (c.kind !== 'pc') c.hp.max = sheet.hp.max; }
    else if (c.kind !== 'pc') c.hp.max = Math.max(c.hp.max, hp);
    delete c.hp.cur; delete c.hp.temp; delete c.init; delete c.used;  // a mentett állás (used) a harcosra kerül: encounterBetoltese
    const x = {cid: uid(), num, c, hp, temp: sheet ? sheet.hp.temp : 0, init: null, cond: sheet ? condsFromSheet(sheet) : [], conc: !!sheet?.concentration, dead: c.kind !== 'pc' && !!sheet && !hp, notes: '', leg: 0, group: c.kind === 'pc' ? null : group, hiddenP: false, publicName: ''};
    if (sheet?.exhaustion) x.exh = sheet.exhaustion;
    if (c.kind !== 'pc') { const u = npcKezdoUsed(c); if (u) x.used = u; }  // a Spellcasting „MARADT:” szerinti harc eleji állás (2026-11-28)
    S.enc.list.push(x); added.push(x);
  }
  // harc közben hozzáadott ellenfelek azonnal dobnak
  if (S.enc.active) added.forEach(x => { if (x.c.kind !== 'pc') x.init = initDobas(x) + initBonusOf(x.c); });
  save();
  return added;
}
// ---------- mentett encounterek ----------
// a nem játékos lények a mostani HP-jukkal (hp.cur), maximumukkal, temp HP-jukkal (hp.temp) és initiative-jukkal (init);
// a játékosok csak hivatkozásként (pcs: {libId, name, init?}), a HP-juk a lapról / könyvtárból jön – SZERZODES.md
function encounterMentese(name) {
  if (!S.enc.list.length) return null;
  const list = S.enc.list.filter(y => y.c.kind !== 'pc').map(y => {
    const c = structuredClone(y.c);
    c.hp.cur = y.hp;
    if (y.temp > 0) c.hp.temp = y.temp; else delete c.hp.temp;
    if (y.init != null) c.init = y.init; else delete c.init;
    if (y.used && Object.keys(y.used).length) c.used = {...y.used}; else delete c.used;  // a fogyó erőforrások állása (TERV-npc-kovetes.md)
    return c;
  });
  const pcs = S.enc.list.filter(y => y.c.kind === 'pc' && y.c.libId).map(y => ({libId: y.c.libId, name: y.c.name, ...(y.init != null ? {init: y.init} : {})}));
  const e = {id: uid(), name: name || 'Encounter ' + (S.saved.length + 1), list};
  if (pcs.length) e.pcs = pcs;
  S.saved.push(e); save();
  return e;
}
// betöltés a mentett HP-val és initiative-val; a régi (HP / initiative nélküli) mentés teljes HP-val, üres initiative-val, mint eddig.
// A mentett játékos, ha nincs az encounterben, a könyvtárból jön (a felhasználó döntése, 2026-11-13).
function encounterBetoltese(enc) {
  const groups = {};
  enc.list.forEach(c => (groups[c.name] = groups[c.name] || []).push(c));
  const mentett = [];  // előbb mind a harcba kerül, csak utána tudni, hány példány van egy lényből
  Object.values(groups).forEach(g => addToEncounter(g[0], g.length, true).forEach((x, i) => mentett.push([x, g[i]])));
  for (const [x, m] of mentett) {
    if (x.c.kind === 'pc') continue;
    if (m.init != null) x.init = m.init;  // futó harcban is a mentett (az addToEncounter addig dobott)
    const h = m.hp;
    if (m.used) x.used = {...m.used}; else if (h.cur != null) delete x.used;  // a mentett erőforrás-állás (TERV-npc-kovetes.md); állapottal mentett, üres: teljes (nem a MARADT)
    // egyetlen lapos NPC a lap HP-jával jön (mint a játékos): a mentett, régi HP nem írja felül a lapot
    if (h.cur == null || (SHEETS[x.c.libId] && harcPar(x.c.libId))) continue;
    x.c.hp.max = h.max; x.hp = h.cur; x.temp = h.temp || 0; x.dead = x.hp === 0;
  }
  for (const p of enc.pcs || []) {
    let x = S.enc.list.find(y => y.c.libId === p.libId);  // kind nélkül: a közben NPC-vé váltott se jöjjön kétszer
    if (!x) {
      const lib = S.library.find(c => c.id === p.libId);
      if (!lib) { Ertesito.naplo(`⚠ ${esc(p.name)} nincs a könyvtárban, kimaradt`); continue; }
      [x] = addToEncounter(lib, 1);
    }
    if (p.init != null) x.init = p.init;
  }
  save();
}
// kinek a köre kezdődött már el ebben a körben (kör|harcos): ◀ után újra rálépve a körszám, a Recharge és a legendás akció nem jár le / nem dob még egyszer.
// Csak a memóriában, amíg az oldal nyitva van.
let megkezdettKorok = new Set(), megkezdettS = null;
// visszaállított mentés, importálás (új S): más harc, a jegyzet üresen indul
function megkezdettFriss() {
  if (megkezdettS !== S) { if (megkezdettS) megkezdettKorok = new Set(); megkezdettS = S; }
  return megkezdettKorok;
}
function startTurn(x) {
  megkezdettFriss();
  const kulcs = (S.enc.round || 1) + '|' + x.cid;
  if (megkezdettKorok.has(kulcs)) { Ertesito.naplo(`▶ ${esc(nameOf(x))} köre (újra)`, 'turn'); return; }
  megkezdettKorok.add(kulcs);
  x.leg = 0;
  Ertesito.naplo(`▶ ${esc(nameOf(x))} köre`, 'turn');
  if (x.c.kind !== 'pc') npcRechargeKorElejen(x);  // az elhasznált Recharge dob (MM 2014; TERV-npc-kovetes.md)
  korEsemeny(x, 'eleje');  // az állapotok számlálói (kondicio.js)
  if (x.conc) Ertesito.naplo(`${esc(nameOf(x))} koncentrál`, 'warn');
}
// a soros után következő legfeljebb n harcos: [{x, kor}], ugyanazzal a kihagyással, mint a step (a legyőzött szörny / NPC kimarad)
function kovetkezok(n) {
  const o = order(), i = o.findIndex(x => x.cid === S.enc.active), ki = [];
  if (i < 0) return ki;
  for (let k = 1; k < o.length && ki.length < n; k++) {
    const x = o[(i + k) % o.length];
    if (!(x.dead && x.c.kind !== 'pc')) ki.push({x, kor: S.enc.round + (i + k >= o.length ? 1 : 0)});
  }
  return ki;
}
// igazat ad, ha volt kire lépni (ilyenkor a hívó rajzol)
function step(dir) {
  const o = order();
  if (!o.length) return false;
  const skip = x => x.dead && x.c.kind !== 'pc';
  if (o.every(skip)) return false;
  let i = o.findIndex(x => x.cid === S.enc.active);
  if (i < 0) {
    i = o.findIndex(x => !skip(x));
    S.enc.active = o[i].cid; S.enc.round = S.enc.round || 1;
    Ertesito.naplo(`— ${S.enc.round}. kör —`, 'round'); startTurn(o[i]);
  } else {
    if (dir > 0) korEsemeny(o[i], 'vege');
    let j = i;
    do {
      j += dir;
      if (j >= o.length) { j = 0; S.enc.round++; Ertesito.naplo(`— ${S.enc.round}. kör —`, 'round'); }
      if (j < 0) { j = o.length - 1; S.enc.round = Math.max(1, S.enc.round - 1); }
      // az átugrott legyőzött köre is eltelik az állapotok számlálóinak (különben a halott varázslóhoz kötött sosem járna le)
      if (dir > 0 && skip(o[j])) { korEsemeny(o[j], 'eleje'); korEsemeny(o[j], 'vege'); }
    } while (skip(o[j]));
    S.enc.active = o[j].cid;
    if (dir > 0) startTurn(o[j]);
  }
  selected = null;
  save();
  return true;
}
function rollInitiative(mode) {
  const groups = {}, okok = [];
  for (const x of S.enc.list) {
    if (mode === 'monsters' && x.c.kind === 'pc') continue;
    if (mode === 'missing' && x.init != null) continue;
    if (S.settings.groupInit && x.group) {
      if (groups[x.group] == null) groups[x.group] = initDobas(x, okok) + initBonusOf(x.c);
      x.init = groups[x.group];
    } else x.init = initDobas(x, okok) + initBonusOf(x.c);
  }
  Ertesito.naplo('🎲 Initiative dobva' + (okok.length ? ' – ' + okok.join(' · ') : ''), 'turn');
  save();
}
function damage(x, n) {
  const max = x.c.hp.max;
  let rem = n;
  if (x.temp) { const t = Math.min(x.temp, rem); x.temp -= t; rem -= t; }
  x.hp = Math.max(0, x.hp - rem);
  Ertesito.naplo(`<span class="who">${esc(nameOf(x))}</span> −${esc(n)} HP → <b>${esc(x.hp)}</b>/${esc(max)}${x.temp ? ` (+${esc(x.temp)} temp)` : ''}`);
  if (x.conc && n > 0 && x.hp > 0) {
    const dc = Math.max(10, Math.floor(n / 2));
    koncMentok.set(x.cid, [...koncMentoi(x), dc]);
    Ertesito.naplo(`⚠ ${esc(nameOf(x))}: koncentráció mentő, DC ${dc}`, 'warn');
  }
  if (x.hp === 0) {
    if (x.c.kind === 'pc') Ertesito.naplo(`⚠ ${esc(nameOf(x))} 0 HP-n – death save-ek!`, 'warn');
    else { x.dead = true; Ertesito.naplo(`💀 ${esc(nameOf(x))} elesett`, 'warn'); }
  }
  koncTores(x);
}
// egy sebzés több célpontnak: [[harcos, arány]], arány: 1 = teljes, 0.5 = fele (lefelé kerekítve, PHB 7. o.), 0 = semmi
function tobbSebzes(celok, n) {
  for (const [x, arany] of celok) { const d = Math.floor(n * arany); if (d > 0) damage(x, d); }
}
// állapot felvétele egy vagy több harcosra; ha már rajta van, csak a körszáma frissül
// lapos harcosnál az „Exhaustion” nem új állapot, hanem a lap szintje +1 (lapszinkron.js)
function allapotFel(kik, name, rounds = null) {
  const exh = name.toLowerCase() === 'exhaustion' ? kik.filter(x => harcLapja(x)) : [];
  exh.forEach(x => exhAllit(x, exhSzint(x) + 1));
  const tobbi = kik.filter(x => !exh.includes(x));
  for (const x of tobbi) {
    const i = x.cond.findIndex(k => k.name.toLowerCase() === name.toLowerCase());
    if (i < 0) x.cond.push({name, rounds}); else x.cond[i] = {name: x.cond[i].name, rounds};  // kézzel újra felvéve a régi lejárat-adatok törlődnek
  }
  if (tobbi.length) Ertesito.naplo(`${tobbi.map(x => esc(nameOf(x))).join(', ')}: ${esc(name)}${rounds ? ` (${esc(rounds)} kör)` : ''}`);
  kik.forEach(koncTores);
  return kik;
}
// 0 HP-n vagy cselekvésképtelen állapotban a koncentráció megszakad (PHB 203. o.), mint a telefonos lapon (concBroken)
// a sebzés utáni, még el nem döntött koncentráció-mentők (harcos-azonosító → DC-k, sebzésenként egy); csak a memóriában
const koncMentok = new Map();
function koncMentoi(x) {
  if (!x.conc) koncMentok.delete(x.cid);
  return koncMentok.get(x.cid) || [];
}
// a soron következő mentő eredménye (a DM Screen dobta, vagy az asztalnál dobták): siker = marad, bukás = vége a koncentrációnak
function koncMentoEredmeny(x, siker) {
  const [dc, ...tobbi] = koncMentoi(x);
  if (dc == null) return;
  if (siker && tobbi.length) koncMentok.set(x.cid, tobbi); else koncMentok.delete(x.cid);
  if (!siker) x.conc = false;
  Ertesito.naplo(`${siker ? '✔' : '✖'} ${esc(nameOf(x))}: koncentráció-mentő (DC ${dc}) ${siker ? 'sikerült' : 'nem sikerült, a koncentráció megszakadt'}`, siker ? '' : 'warn');
  koncTakarit();
}
function koncMentoDob(x, mode = '') {
  const dc = koncMentoi(x)[0];
  if (dc == null) return;
  const r = rollHit(sgn(mentoBonusz(x.c, 'con')), nameOf(x), `koncentráció-mentő (DC ${dc})`, mode, harcFx(x, 'save:con'));
  koncMentoEredmeny(x, r.total >= dc);  // automatikus kudarcnál a total „✗”: nem nagyobb
}
function koncTores(x) {
  if (x.conc && (x.hp === 0 || x.cond.some(k => Sheet.INCAP.includes(k.name)))) {
    x.conc = false;
    Ertesito.naplo(`⚠ ${esc(nameOf(x))}: a koncentráció megszakadt`, 'warn');
  }
  koncTakarit();  // a koncentrációhoz kötött állapotok (kondicio.js)
}
// ---------- új harc: az ellenfelek törlése, a játékosok maradnak ----------
// van-e megkérdezni való: megmaradó játékoson varázshatás vagy koncentráció
const ujHarcKerdes = () => S.enc.list.some(x => x.c.kind === 'pc' && (x.conc || x.cond.some(k => Sheet.varazsHatas?.(k.name))));
// maradnakVarazsok: csak az állapotok kerülnek le, a varázshatások és a koncentráció marad; különben minden
function ujHarc(maradnakVarazsok) {
  S.enc.list = S.enc.list.filter(y => y.c.kind === 'pc');
  S.enc.list.forEach(y => {
    y.init = null; y.leg = 0;
    y.cond = maradnakVarazsok ? y.cond.filter(k => Sheet.varazsHatas?.(k.name)) : [];
    if (!maradnakVarazsok) y.conc = false;
  });
  S.enc.round = 1; S.enc.active = null; selected = null; megkezdettKorok = new Set(); koncMentok.clear(); celzasVege(); mentoVege();
  Ertesito.naplo('— Új harc —', 'round');
  save();
}
function heal(x, n) {
  x.hp = Math.min(x.c.hp.max, x.hp + n);
  if (x.hp > 0) x.dead = false;
  Ertesito.naplo(`<span class="who">${esc(nameOf(x))}</span> +${esc(n)} HP → <b>${esc(x.hp)}</b>/${esc(x.c.hp.max)}`);
}
