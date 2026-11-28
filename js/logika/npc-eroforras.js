// NPC és szörny fogyó erőforrásai a statblokk szövegéből (logika, DOM nélkül) – TERV-npc-kovetes.md, 1. lépés.
// Rétegek: docs/dontesek/0006. Ha változik, amire más fájl támaszkodik: modul('npc-eroforras', N) és az index.html-ben az npc-eroforras.js?v=N és a VART_MODULOK.
// A forma: a Monster Manual 2014 (és az 5e.tools-import, js/logika/import-5etools.js) szövege; ami ebbe nem fér, az a lény szabad „Követendő” szövegébe (kovetendo) kerül.
// A kulcsok (a harcos used mezőjének kulcsai; a 2. lépésben a SZERZODES.md-be; minden kulcs kisbetűs): slot:N (N. szintű slot), slot:p (warlock-szerű közös slot), nap:<név> (X/day varázslat vagy képesség),
// rech:<név> (Recharge), kov:<név> (a Követendő sora); a legendás akció a harcos leg mezője, itt csak kiírásra (kulcs: la).
'use strict';
modul('npc-eroforras', 1);

const NPC_ABIL = {strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha'};
// a varázslatnevek egy sorban: vesszővel, de a zárójelen belüli vessző nem választ el; a „*” (MM: előre megvan) és a zárójeles megjegyzés nem része a névnek
function npcVarazslatNevek(s) {
  const out = []; let d = 0, cur = '';
  for (const ch of String(s || '')) {
    if (ch === '(') d++; else if (ch === ')') d = Math.max(0, d - 1);
    if (ch === ',' && !d) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out.map(x => x.replace(/\([^)]*\)/g, '').replace(/[*†]/g, '').replace(/\s+/g, ' ').trim().replace(/\.$/, '')).filter(Boolean);
}
const npcSorszam = s => parseInt(s, 10) || 0;
// egy szekcióelem varázslás-e (Spellcasting, Innate Spellcasting, Shared Spellcasting…)
const npcVarazslasE = e => /spellcasting/i.test(e?.name || '');
// a varázslás egy elemből: DC, spell attack, varázslószint, képesség és a sorok
// sor: {fajta: 'will' | 'cantrip' | 'slot' | 'nap', szint?, max?, kulcs?, each?, per?, varazslatok: [név]}
function npcVarazslasElem(c, e, szakasz) {
  const tx = String(e.text || ''), egy = tx.replace(/\s+/g, ' ');
  const dc = (egy.match(/\bDC\s*(\d+)/i) || [])[1], atk = (egy.match(/([+\-−]\s*\d+)\s*to hit with spell attacks/i) || [])[1];
  const lvl = (egy.match(/\b(\d+)(?:st|nd|rd|th)[- ]level spellcaster/i) || [])[1];
  const ab = (egy.match(/spellcasting ability is (\w+)/i) || [])[1];
  const sorok = [], fej = [];
  for (const nyers of tx.split(/\n|•/)) {
    const l = nyers.trim(), elotte = sorok.length;
    let m;
    if ((m = l.match(/^at will\s*:\s*(.+)$/i))) sorok.push({fajta: 'will', varazslatok: npcVarazslatNevek(m[1])});
    else if ((m = l.match(/^cantrips?(?:\s*\(at will\))?\s*:\s*(.+)$/i))) sorok.push({fajta: 'cantrip', szint: 0, varazslatok: npcVarazslatNevek(m[1])});
    // warlock-szerű: „1st–5th level (3 5th-level slots): …” – egy közös keret, a slot szintje a felső
    else if ((m = l.match(/^(\d+)(?:st|nd|rd|th)\s*[–\-]\s*(\d+)(?:st|nd|rd|th) level\s*\((\d+)\s+(\d+)(?:st|nd|rd|th)[- ]level slots?\)\s*:\s*(.+)$/i)))
      sorok.push({fajta: 'slot', kulcs: 'slot:p', szint: npcSorszam(m[4]), tol: npcSorszam(m[1]), max: npcSorszam(m[3]), varazslatok: npcVarazslatNevek(m[5])});
    else if ((m = l.match(/^(\d+)(?:st|nd|rd|th) level\s*\((\d+)\s+slots?\)\s*:\s*(.+)$/i)))
      sorok.push({fajta: 'slot', kulcs: 'slot:' + npcSorszam(m[1]), szint: npcSorszam(m[1]), max: npcSorszam(m[2]), varazslatok: npcVarazslatNevek(m[3])});
    else if ((m = l.match(/^(\d+)(?:st|nd|rd|th) level\s*:\s*(.+)$/i)))  // slotszám nélkül (ritka): csak a lista, nem fogy
      sorok.push({fajta: 'will', szint: npcSorszam(m[1]), varazslatok: npcVarazslatNevek(m[2])});
    else if ((m = l.match(/^(\d+)\s*\/\s*(day|rest|week)(\s+each)?\s*:\s*(.+)$/i))) {
      const v = npcVarazslatNevek(m[4]);
      if (v.length) sorok.push({fajta: 'nap', max: npcSorszam(m[1]), per: m[2].toLowerCase(), each: !!m[3] || v.length === 1, varazslatok: v});
    }
    if (sorok.length === elotte && l) fej.push(l);  // a fel nem ismert sor a fejlécbe (a felület kiírja)
  }
  return {forras: e.name, szakasz, dc: dc ? +dc : null, atk: atk ? parseInt(atk.replace(/[−\s]/g, m => m === '−' ? '-' : ''), 10) : null,
    szint: lvl ? +lvl : Math.max(1, Math.min(20, Math.floor(npcCr(c)) || 1)), kepesseg: NPC_ABIL[String(ab || '').toLowerCase()] || '', fej: fej.join('\n'), sorok};
}
// a CR számként (1/2 → 0.5); a varázslószint tartaléka (ha a szöveg nem mondja meg, a cantrip a CR-en)
function npcCr(c) { const s = String(c?.cr ?? ''); if (s.includes('/')) { const [a, b] = s.split('/'); return +a / +b || 0; } return parseFloat(s) || 0; }
// a lény minden varázslása (a szekciók sorrendjében; idx: az elem helye a szekcióban)
function npcVarazslas(c) {
  const out = [];
  for (const k of SECTIONS) (c?.[k] || []).forEach((e, i) => { if (npcVarazslasE(e)) out.push({...npcVarazslasElem(c, e, k), idx: i}); });
  return out;
}
// a „Követendő” szabad szöveg sorai: „Név: 3”, „Név (2/day)”, „Név 3/rest”, „Név (3)”; szám nélkül emlékeztető
function npcKovetendo(tx) {
  const out = [];
  for (const nyers of String(tx || '').split('\n')) {
    const l = nyers.trim().replace(/^[-•*]\s*/, '');
    if (!l) continue;
    const m = l.match(/^(.+?)\s*(?::\s*|\(\s*|\s)(\d+)(?:\s*\/\s*(day|nap|rest|pihenő|short rest|long rest))?\s*\)?\s*$/i);
    const n = m ? npcSorszam(m[2]) : 0;
    if (m && n > 0 && n <= 20) {
      const nev = m[1].trim().replace(/[:\-–]$/, '').trim();
      out.push({kulcs: 'kov:' + nev.toLowerCase(), nev, fajta: 'kov', max: n, per: m[3] ? (/rest|pihen/i.test(m[3]) ? 'rest' : 'day') : ''});
    } else out.push({fajta: 'jegyzet', nev: l, szoveg: l});
  }
  return out;
}
// minden követhető erőforrás, a statblokk sorrendjében: slotok és X/day varázslatok, X/Day képességek, Recharge, legendás akció, a Követendő sorai
// elem: {kulcs, nev, fajta: 'slot' | 'nap' | 'rech' | 'la' | 'kov' | 'jegyzet', max, szint?, min? (Recharge: ennyi kell a d6-on; null = csak pihenővel), forras?}
// varOut: ha tömb, ide kerül a varázslás (npcVarazslas) a végleges kulcsokkal: slotsornál s.kulcs, X/day-nél s.kulcsok[név] (közös keretnél minden név ugyanazt kapja)
function npcEroforrasok(c, varOut = null) {
  const out = [], vanKulcs = new Set();
  const add = x => {
    if (!x.kulcs) { out.push(x); return ''; }
    let k = x.kulcs, i = 2;
    while (vanKulcs.has(k)) k = x.kulcs + '#' + i++;
    vanKulcs.add(k); out.push({...x, kulcs: k});
    return k;
  };
  const vk = npcVarazslas(c);
  if (Array.isArray(varOut)) varOut.push(...vk);
  for (const v of vk) for (const s of v.sorok) {
    s.kulcsok = {};
    if (s.fajta === 'slot') s.kulcs = add({kulcs: s.kulcs, nev: s.tol ? `${s.tol}–${s.szint}. szint` : `${s.szint}. szint`, fajta: 'slot', szint: s.szint, max: s.max, forras: v.forras});
    else if (s.fajta === 'nap') {
      if (s.each) for (const n of s.varazslatok) s.kulcsok[n] = add({kulcs: 'nap:' + n.toLowerCase(), nev: n, fajta: 'nap', max: s.max, per: s.per, forras: v.forras});
      else { const k = add({kulcs: 'nap:' + s.varazslatok.map(n => n.toLowerCase()).join(' / '), nev: s.varazslatok.join(' / '), fajta: 'nap', max: s.max, per: s.per, forras: v.forras}); for (const n of s.varazslatok) s.kulcsok[n] = k; }
    }
  }
  for (const k of SECTIONS) for (const e of c?.[k] || []) {
    const nev = String(e?.name || ''), tiszta = nev.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    let m;
    if ((m = nev.match(/\((\d+)\s*\/\s*(day|short rest|long rest|rest)(?: each)?\)/i))) add({kulcs: 'nap:' + tiszta.toLowerCase(), nev: tiszta, fajta: 'nap', max: npcSorszam(m[1]), per: /day/i.test(m[2]) ? 'day' : 'rest', forras: nev});
    if ((m = nev.match(/\(Recharge\s+(\d)(?:\s*[–\-]\s*6)?\)/i))) add({kulcs: 'rech:' + tiszta.toLowerCase(), nev: tiszta, fajta: 'rech', max: 1, min: npcSorszam(m[1]), forras: nev});
    else if (/\(Recharges? after a (?:Short or )?Long Rest\)|\(Recharges? after a Short Rest\)/i.test(nev)) add({kulcs: 'rech:' + tiszta.toLowerCase(), nev: tiszta, fajta: 'rech', max: 1, min: null, forras: nev});
  }
  if (c?.legendary?.length) add({kulcs: 'la', nev: 'Legendás akciók', fajta: 'la', max: c.legendaryCount || 3});
  for (const x of npcKovetendo(c?.kovetendo)) add(x);
  return out;
}

// ---------- az állás a harcoson (x.used; a legendás akció: x.leg) – TERV-npc-kovetes.md, 3. lépés ----------
// az erőforrások a mostani állással: {…erőforrás, used}; a used legfeljebb a maximum (a statblokk közben változhatott); a statblokkból eltűnt kulcs nem számít
function npcAllas(x) {
  return npcEroforrasok(x?.c).map(r => r.kulcs ? {...r, used: Math.min(r.max, r.fajta === 'la' ? x.leg || 0 : x.used?.[r.kulcs] || 0)} : r);
}
function npcUsedIr(x, kulcs, n) {
  const u = {...x.used};
  if (n > 0) u[kulcs] = n; else delete u[kulcs];
  if (Object.keys(u).length) x.used = u; else delete x.used;
}
// a j. pötty kattintása (mint a telefonos lapon és a legendás akciónál): ha ez volt az utolsó elhasznált, visszaadja, különben eddig elhasznál
function npcPotty(x, kulcs, j) {
  const r = npcAllas(x).find(y => y.kulcs === kulcs);
  if (!r || r.fajta === 'jegyzet') return false;
  const n = r.used === j + 1 ? j : Math.min(r.max, j + 1);
  if (r.fajta === 'la') x.leg = n; else npcUsedIr(x, kulcs, n);
  return true;
}
// egy darab elhasználása (✨ Cast, Recharge-es támadás); hamis, ha nincs szabad
function npcElhasznal(x, kulcs) {
  const r = npcAllas(x).find(y => y.kulcs === kulcs);
  if (!r || r.used >= r.max) return false;
  if (r.fajta === 'la') x.leg = r.used + 1; else npcUsedIr(x, kulcs, r.used + 1);
  return true;
}
// a Recharge-es akció (a neve szerint, pl. „Fire Breath (Recharge 5–6)”) használatkor elhasználtra vált; igaz, ha most váltott
function npcRechHasznalat(x, nev) {
  const r = npcAllas(x).find(y => y.fajta === 'rech' && y.forras === nev);
  return !!r && !r.used && npcElhasznal(x, r.kulcs);
}
// ↺ long rest: minden vissza (a legendás akció is)
function npcVisszaallit(x) { delete x.used; x.leg = 0; }
// a lény köre elején (MM 2014): az elhasznált Recharge dob; a pihenővel töltődő (min: null) nem
function npcRechargeKorElejen(x) {
  for (const r of npcAllas(x)) {
    if (r.fajta !== 'rech' || !r.used || r.min == null) continue;
    const d = rnd(6), ok = d >= r.min;
    if (ok) npcUsedIr(x, r.kulcs, 0);
    Ertesito.naplo(`<span class="who">${esc(nameOf(x))}</span> ⟳ ${esc(r.nev)}: d6 = <b>${d}</b> — ${ok ? 'feltöltődött ✓' : 'nem töltődött'}`, ok ? 'crit' : '');
  }
}

// ---------- ✨ Cast (TERV-npc-kovetes.md, 4. lépés): a telefonos laphoz hasonlóan ----------
// a varázslat szintjén vagy fölötte szabad slotok (a warlock-szerű közös slot, ha a szintje elég): [{kulcs, szint, szabad}]
function npcCastValasztas(x, szint, forras = null) {  // forras: csak ennek a varázslásnak (szekcióelem neve) a slotjai
  return npcAllas(x).filter(r => r.fajta === 'slot' && (forras == null || r.forras === forras) && r.szint >= szint && r.used < r.max).map(r => ({kulcs: r.kulcs, szint: r.szint, szabad: r.max - r.used}));
}
// a varázslat elsütése: a kulcs keretéből egy darab (slot vagy X/day; '' = at will / cantrip, nem fogy); koncentrációnál a harcos koncentrál.
// Hamis, ha nincs szabad. A napló: „✨ Mage: Fireball (3. szint)”.
function npcCast(x, {kulcs = '', nev, szint = 0, konc = false} = {}) {
  if (!x || !nev) return false;
  if (kulcs && !npcElhasznal(x, kulcs)) return false;
  const regi = konc && x.conc;
  if (konc) x.conc = true;
  Ertesito.naplo(`<span class="who">${esc(nameOf(x))}</span> ✨ ${esc(nev)}${szint ? ` (${esc(szint)}. szint)` : ''}${konc ? ' – koncentráció' + (regi ? ' (a korábbi megszakad)' : '') : ''}`);
  return true;
}
