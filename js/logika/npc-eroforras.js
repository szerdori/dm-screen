// NPC és szörny fogyó erőforrásai a statblokk szövegéből (logika, DOM nélkül) – TERV-npc-kovetes.md, 1. lépés.
// Rétegek: docs/dontesek/0006. Ha változik, amire más fájl támaszkodik: modul('npc-eroforras', N) és az index.html-ben az npc-eroforras.js?v=N és a VART_MODULOK.
// A forma: a Monster Manual 2014 (és az 5e.tools-import, js/logika/import-5etools.js) szövege; ami ebbe nem fér, az a lény szabad „Követendő” szövegébe (kovetendo) kerül.
// A kulcsok (a harcos used mezőjének kulcsai; a 2. lépésben a SZERZODES.md-be; minden kulcs kisbetűs): slot:N (N. szintű slot), slot:p (warlock-szerű közös slot), nap:<név> (X/day varázslat vagy képesség),
// rech:<név> (Recharge), kov:<név> (a Követendő sora); a legendás akció a harcos leg mezője, itt csak kiírásra (kulcs: la).
'use strict';
modul('npc-eroforras', 6);

const NPC_ABIL = {strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha'};
// a varázslatnevek egy sorban: vesszővel, de a zárójelen belüli vessző nem választ el; a „*” (MM: előre megvan) és a zárójeles megjegyzés nem része a névnek
function npcVarazslatNevek(s) {
  // lezáratlan zárójelnél (pl. „Hold Person (2”) a zárójel nem véd vesszőt, és a nyitott maradék sem része a névnek
  const str = String(s || ''), zart = (str.match(/\(/g) || []).length === (str.match(/\)/g) || []).length;
  const out = []; let d = 0, cur = '';
  for (const ch of str) {
    if (zart) { if (ch === '(') d++; else if (ch === ')') d = Math.max(0, d - 1); }
    if (ch === ',' && !d) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out.map(x => x.replace(/\([^)]*\)/g, '').replace(/\s*\([^)]*$/, '').replace(/[()]/g, '').replace(/[*†]/g, '').replace(/\s+/g, ' ').trim().replace(/\.$/, '')).filter(Boolean);
}
const npcSorszam = s => parseInt(s, 10) || 0;
// egy szekcióelem varázslás-e (Spellcasting, Innate Spellcasting, Shared Spellcasting…)
const npcVarazslasE = e => /spellcasting|varázslás/i.test(e?.name || '');
// a varázslás egy elemből: DC, spell attack, varázslószint, képesség és a sorok
// sor: {fajta: 'will' | 'cantrip' | 'slot' | 'nap', szint?, max?, kulcs?, each?, per?, varazslatok: [név]}
function npcVarazslasElem(c, e, szakasz) {
  const tx = String(e.text || ''), egy = tx.replace(/\s+/g, ' ');
  const dc = (egy.match(/\bDC\s*(\d+)/i) || [])[1], atk = (egy.match(/([+\-−]\s*\d+)\s*to hit(?: with spell attacks)?/i) || [])[1];
  // a varázslószint: „9th-level spellcaster”, ennek híján az osztály mellett álló szám („Spellcasting (Bard 8)”, a lény nevében is); a cantrip és a slotbecslés is ezt használja
  const osz = npcOsztaly(c, e, egy);
  const lvl = (egy.match(/\b(\d+)(?:st|nd|rd|th)[- ]level spellcaster/i) || [])[1] || osz.szint || '';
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
  // a saját, magyar forma (2026-11-28): „Cantrips: A, B. Készített: 1. szint – Shield, Sleep; 2. szint – Web. Slotok: 1. szint 4, 2. szint 3. MARADT: 1. szint ×1.”
  // (vagy „Fő varázslatai: 1. – Sleep; 2. – Hold Person”); a fejlécben csak a maradék szöveg marad (a felsorolás ne ismétlődjön)
  let kezdo = null;
  if (!sorok.length) {
    const hu = npcMagyarSorok(egy);
    if (hu.sorok.length) { sorok.push(...hu.sorok); fej.splice(0, fej.length, ...(hu.maradek ? [hu.maradek] : [])); kezdo = hu.kezdo; }
  }
  // ha a szöveg nem adja meg a slotokat: az osztályból és a szintből (PHB-tábla), ennek híján a CR-ből (a felhasználó döntése, 2026-11-28); az Innate nem kap slotot
  if (/^\s*spellcasting/i.test(e.name || '') && !sorok.some(s => s.fajta === 'slot') && sorok.some(s => s.fajta === 'will' && s.szint > 0)) npcSlotBecsles(c, e, egy, lvl, sorok);
  return {forras: e.name, szakasz, dc: dc ? +dc : null, atk: atk ? parseInt(atk.replace(/[−\s]/g, m => m === '−' ? '-' : ''), 10) : null,
    szint: lvl ? +lvl : Math.max(1, Math.min(20, Math.floor(npcCr(c)) || 1)), kepesseg: NPC_ABIL[String(ab || '').toLowerCase()] || '', fej: fej.join('\n'), sorok, ...(kezdo ? {kezdo} : {})};
}
// a magyar forma: a szintcsoportok „N. (szint) – név, név” („;” vagy „.” zárja), „Cantrips: …”, a slotok a „Slotok (…):” után „N. szint M”,
// a harc eleji állás a „MARADT:” (maradt darab) vagy az „Elhasznált:” (elhasznált darab) után „N. szint ×M”. Vissza: {sorok, maradek (a fel nem dolgozott szöveg), kezdo: {N: elhasznált}}
function npcMagyarSorok(egy) {
  const t = String(egy || ''), sorok = [], slot = {}, kezdo = {};
  let maradek = t;
  const vag = re => { maradek = maradek.replace(re, ' '); };
  const pars = (resz, re) => [...String(resz || '').matchAll(re)].map(m => [npcSorszam(m[1]), npcSorszam(m[2])]);
  // (a \w ékezetes betűre nem illik: „szintű” → szint[\wáéíóöőúüű]*; a darab előtt × vagy x)
  const SZINT_DB = /(\d+)\.\s*szint[\wáéíóöőúüű]*\s*:?\s*[×x]?\s*(\d+)/gi, VEG = /(?=\b(?:maradt|elhasznált|slot(?:ok)?|készített|cantrips?|fő varázslatai|varázslatai)\b|$)/i;
  const resz = kulcs => { const m = t.match(new RegExp(String.raw`\b(?:${kulcs})\b[^:]{0,40}:\s*([\s\S]*?)` + VEG.source, 'i')); return m ? m[1] : ''; };
  for (const [sz, db] of pars(resz('slot(?:ok)?'), SZINT_DB)) if (sz >= 1 && sz <= 9 && db > 0) slot[sz] = Math.min(9, db);
  const maradt = pars(resz('maradt'), SZINT_DB), elhasznalt = pars(resz('elhasznált'), SZINT_DB);
  // a cantripek: „Cantrips: A, B.”
  const can = t.match(/\bcantrips?\b(?:\s*\(at will\))?\s*:\s*([^.;]+)/i);
  if (can) { const v = npcVarazslatNevek(can[1]); if (v.length) sorok.push({fajta: 'cantrip', szint: 0, varazslatok: v}); vag(can[0]); }
  // a szintcsoportok: „1. szint – Shield, Sleep” / „1. – Sleep” („0.” = cantrip)
  for (const m of t.matchAll(/(\d+)\.\s*(?:szint[\wáéíóöőúüű]*)?\s*[–\-]\s*([^;.]+)/gi)) {
    const sz = npcSorszam(m[1]), v = npcVarazslatNevek(m[2]);
    if (!v.length || sz > 9) continue;
    vag(m[0]);
    if (!sz) { const c = sorok.find(s => s.fajta === 'cantrip'); if (c) c.varazslatok.push(...v); else sorok.push({fajta: 'cantrip', szint: 0, varazslatok: v}); continue; }
    sorok.push(slot[sz] ? {fajta: 'slot', kulcs: 'slot:' + sz, szint: sz, max: slot[sz], varazslatok: v} : {fajta: 'will', szint: sz, varazslatok: v});
  }
  if (!sorok.length && !Object.keys(slot).length) return {sorok: [], maradek: t, kezdo: null};
  // a slot szintje, amelyhez nincs felsorolt varázslat, is követhető (magasabb szintű castoláshoz)
  for (const [sz, max] of Object.entries(slot)) if (!sorok.some(s => s.szint === +sz)) sorok.push({fajta: 'slot', kulcs: 'slot:' + sz, szint: +sz, max, varazslatok: []});
  sorok.sort((a, b) => a.szint - b.szint);
  // a harc eleji állás: maradt → elhasznált = max − maradt
  for (const [sz, db] of maradt) if (slot[sz]) kezdo[sz] = Math.max(0, slot[sz] - db);
  for (const [sz, db] of elhasznalt) if (slot[sz] && kezdo[sz] == null) kezdo[sz] = Math.min(slot[sz], db);
  for (const k of ['slot(?:ok)?', 'maradt', 'elhasznált']) vag(new RegExp(String.raw`\b(?:${k})\b[^:]{0,40}:\s*(?:\d+\.\s*szint[\wáéíóöőúüű]*\s*:?\s*[×x]?\s*\d+[,;\s]*)+\.?`, 'gi'));
  vag(/\b(?:készített|fő varázslatai|varázslatai)\b[^:]{0,40}:/gi);
  maradek = maradek.replace(/\s*[;,]\s*(?=[;,.]|$)/g, '').replace(/(?:\s*\.\s*){2,}/g, '. ').replace(/\s{2,}/g, ' ').trim().replace(/^[.;,\s]+/, '');
  return {sorok, maradek, kezdo: Object.values(kezdo).some(n => n > 0) ? kezdo : null};
}
// a kikövetkeztetett slotok: osztály („(Bard 8)”, „wizard spells”) és szint („9th-level spellcaster”, a név száma, ennek híján a CR) → Sheet.slotsFor;
// ismeretlen osztálynál teljes varázsló; a felsorolt szintű sorok slotot kapnak (becsult: true), a slot nélküli szintek üres sorként; warlocknál egy közös (pact) keret
const NPC_OSZTALY_RE = /\b(bard|cleric|druid|sorcerer|wizard|paladin|ranger|warlock|artificer)\b\s*(\d+)?/i;
// az osztály és a szint: az elem nevéből, a szövegből, végül a lény nevéből („Dalnok (Bard 8)”); {osztaly: 'Bard' | '', szint: 8 | 0}
function npcOsztaly(c, e, egy) {
  // a szint az osztály előtt is állhat: „lvl 4 Wizard”, „level 4 wizard”, „4. szintű Wizard”, „4th-level wizard”
  const ELOL = /\b(?:lvl|level)\s*(\d+)\.?\s*(bard|cleric|druid|sorcerer|wizard|paladin|ranger|warlock|artificer)\b|\b(\d+)(?:\.\s*szint[\wáéíóöőúüű]*\s*|st|nd|rd|th)[- ]?(?:level\s+)?(bard|cleric|druid|sorcerer|wizard|paladin|ranger|warlock|artificer)\b/i;
  for (const s of [String(e?.name || ''), String(egy || ''), String(c?.name || '')]) {
    const el = s.match(ELOL);
    if (el) { const o = el[2] || el[4]; return {osztaly: o[0].toUpperCase() + o.slice(1).toLowerCase(), szint: Math.min(20, npcSorszam(el[1] || el[3]))}; }
  }
  const m = String(e?.name || '').match(NPC_OSZTALY_RE) || String(egy || '').match(NPC_OSZTALY_RE) || String(c?.name || '').match(NPC_OSZTALY_RE);
  return m ? {osztaly: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(), szint: Math.min(20, npcSorszam(m[2] || ''))} : {osztaly: '', szint: 0};
}
function npcSlotBecsles(c, e, egy, lvl, sorok) {
  const osztaly = npcOsztaly(c, e, egy).osztaly || 'Wizard';
  const szint = Math.max(1, Math.min(20, +lvl || Math.floor(npcCr(c)) || 1));
  const t = Sheet.slotsFor([{name: osztaly, level: szint}]);
  if (t.pact.max) {
    const szintes = sorok.filter(s => s.fajta === 'will' && s.szint > 0 && s.szint <= t.pact.level);
    sorok.splice(0, sorok.length, ...sorok.filter(s => !szintes.includes(s)),
      {fajta: 'slot', kulcs: 'slot:p', szint: t.pact.level, tol: 1, max: t.pact.max, becsult: true, varazslatok: szintes.flatMap(s => s.varazslatok)});
  } else t.slots.forEach((max, i) => {
    if (!max) return;
    const s = sorok.find(y => y.fajta === 'will' && y.szint === i + 1);
    if (s) Object.assign(s, {fajta: 'slot', kulcs: 'slot:' + (i + 1), max, becsult: true});
    else sorok.push({fajta: 'slot', kulcs: 'slot:' + (i + 1), szint: i + 1, max, becsult: true, varazslatok: []});
  });
  sorok.sort((a, b) => (a.szint || 0) - (b.szint || 0));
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
    if (s.fajta === 'slot') s.kulcs = add({kulcs: s.kulcs, nev: s.tol ? `${s.tol}–${s.szint}. szint` : `${s.szint}. szint`, fajta: 'slot', szint: s.szint, max: s.max, forras: v.forras, ...(s.becsult ? {becsult: true} : {})});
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
  if (konc) { x.conc = true; koncMentok.delete(x.cid); koncVege(x.cid, nev); }  // a régi varázslathoz tartozó mentő és állapot nem az újé
  Ertesito.naplo(`<span class="who">${esc(nameOf(x))}</span> ✨ ${esc(nev)}${szint ? ` (${esc(szint)}. szint)` : ''}${konc ? ' – koncentráció' + (regi ? ' (a korábbi megszakad)' : '') : ''}`);
  return true;
}

// ---------- a harc eleji állás és a szekciókban álló varázslatok (2026-11-28, Wizard-típusú saját NPC-k) ----------
// a Spellcasting „MARADT:” / „Elhasznált:” része szerinti elhasznált slotok a végleges kulcsokkal ({'slot:1': 3}); nincs: null.
// Az addToEncounter ezzel indítja a harcost; a ↺ teljesre tölt, a mentett encounter a saját állását hozza.
function npcKezdoUsed(c) {
  const vk = [], u = {};
  npcEroforrasok(c, vk);
  for (const v of vk) if (v.kezdo) for (const s of v.sorok) if (s.fajta === 'slot' && v.kezdo[s.szint] > 0) u[s.kulcs] = Math.min(s.max, v.kezdo[s.szint]);
  return Object.keys(u).length ? u : null;
}
// a varázslat a betöltött szabálykönyvből a neve szerint (a tipográfiai aposztróf is jó: „Tasha’s Hideous Laughter”); nincs: null
function npcSzabalyVarazslat(nev) {
  const rb = betoltottSzabalykonyv();
  return rb && Sheet.byRef(rb.spells || [], '', String(nev || '').replace(/[’‘ʼ`]/g, "'").trim()) || null;
}
// a szekció eleme varázslat-e a neve szerint: „Web (2. szint)”, „Shield (lvl 1)”, „Fire Bolt (cantrip)” → {nev, szint: 2 | 0}; nem: null
function npcElemVarazslat(e) {
  const n = String(e?.name || ''), m = n.match(/\(\s*(?:(\d)\.?\s*(?:szint\w*|lvl|level)|(?:lvl|level)\s*(\d)|(cantrip))\s*\)/i);
  if (!m) return null;
  return {nev: n.replace(m[0], '').replace(/\s{2,}/g, ' ').trim(), szint: m[3] ? 0 : +(m[1] || m[2])};
}
