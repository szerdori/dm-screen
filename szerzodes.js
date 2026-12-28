// Szerződés: a DM Screen adatformátumai egy helyen (docs/dontesek/0006, SZERZODES.md).
// - UT: minden felhős útvonal; HELYI: a böngésző-tároló kulcsai; CSATORNA: az Initiative tracker csatornája
// - a bejövő adatok tisztítói: minden betöltött adat (import, felhő, böngésző-tároló, mentésfájl) ezeken megy át,
//   hogy egy rosszindulatú fájl se tudjon kódot becsempészni: a számok számok, a típusok csak megengedett értékek,
//   az azonosítók csak biztonságos karakterek, a portré csak kép-link lehet.
// A karakterlap formátuma a sheet.js-ben van (Sheet.norm); ez a fájl a sheet.js és a kozos.js után töltődik.
// Ha változik: a modul('szerzodes', N) számát és az oldalakon a szerzodes.js?v=N-t és a VART_MODULOK-ot is emeld.
'use strict';
window.Szerzodes = (() => {
  const {ABIL, SKILLS, EMAIL_RE, num, isObj, safeUrl} = Sheet;

  // ---------- útvonalak ----------
  const UT = {
    allapot: 'dmscreen/state',            // {enc, settings}
    konyvtar: 'dmscreen_library',         // lények (normCreature)
    mentett: 'dmscreen_saved',            // mentett encounterek
    mentesek: 'dmscreen/backups',         // a napi mentések tartalomjegyzéke
    mentes: id => 'dmscreen_backup/' + id,
    karakterek: 'characters',             // a karakterek nyilvános része (normPublicChar)
    karakter: id => 'characters/' + id,
    jatekosok: 'access/players',          // {emails}: a DM Screen írja
    dmek: 'access/dms',                   // {emails}: csak a konzolból írható
    lapok: 'sheets',                      // telefonos karakterlapok (Sheet.norm)
    lap: id => 'sheets/' + id,
    elozmenyek: id => 'sheets/' + id + '/hist',  // egy lap előzményei (Sheet.normHist)
    elozmeny: (id, h) => 'sheets/' + id + '/hist/' + h,
    keszlet: 'party/stash',               // a csapat közös készlete (Sheet.normStash)
    szabalyMeta: 'rules/meta',            // szabálykönyv (sheet.js: loadRulebook)
    szabalyDarab: id => 'rules/' + id,
  };
  const HELYI = {allapot: 'dmscreen', lapok: 'dmscreen-sheets', szintlepes: id => 'dmscreen-szintlepes-' + id, csakBekeszitett: 'dmscreen-csak-bekeszitett',
    betumeret: 'dmscreen-betumeret', tema: 'dmscreen-tema', oldalpanel: 'dmscreen-oldalpanel', fiok: 'dmscreen-fiok'};  // szintlepes: a varázsló piszkozata a telefonon; csakBekeszitett: a Varázslat fül szűrője; betumeret, tema: a telefonos lap megjelenítése; oldalpanel: a DM Screen oldalpanelének nézete játékosnál ('statblokk' = a régi, különben a beágyazott lap); fiok: melyik Google-fiók adatai vannak a helyi másolatban (a DM Screen csak annak mutatja induláskor) (mind eszközönként)
  // a telefonos lap megjelenítése: az első érték az alapértelmezett (a mostani nézet: normál betű, sötét); a karakter.html <head>-je szövegként ismeri (teszt nézi)
  const MEGJELENITES = {betumeret: ['', 'nagy', 'extra'], tema: ['', 'vilagos']};
  const CSATORNA = 'dmscreen-player';

  // ---------- lények ----------
  const SECTIONS = ['traits','actions','bonusActions','reactions','legendary'];
  const TEMPLATE = {
    "_leiras": "DM Screen sablon. Töltsd ki, és importáld: Könyvtár → JSON / Sablon fül. kind: monster | npc | pc. A szekciókban (traits, actions, bonusActions, reactions, legendary) minden elem {name, text}. A szövegben lévő dobásokat (pl. 1d6+2, +5 to hit, Recharge 5–6) a program kattinthatóvá teszi. initBonus: null = DEX módosító. Több lényt is megadhatsz egy tömbben: [ {...}, {...} ].",
    "name": "Ködvadász", "kind": "monster", "size": "Medium", "type": "aberration", "alignment": "neutral evil", "cr": "3",
    "ac": 14, "acNote": "natural armor", "hp": {"max": 52, "formula": "8d8+16"}, "speed": "30 ft., climb 30 ft.",
    "abilities": {"str": 14, "dex": 16, "con": 14, "int": 8, "wis": 12, "cha": 6},
    "saves": {"dex": 5}, "skills": "Stealth +7, Perception +3", "senses": "darkvision 60 ft., passive Perception 13",
    "languages": "Deep Speech", "initBonus": null, "resist": "", "immune": "poison", "vuln": "", "condImmune": "poisoned",
    "traits": [{"name": "Ködben járás", "text": "Sűrű ködben a ködvadász láthatatlan."}],
    "actions": [
      {"name": "Multiattack", "text": "Két Karom támadás."},
      {"name": "Karom", "text": "Melee Weapon Attack: +5 to hit, reach 5 ft. Hit: 1d8+3 slashing damage."},
      {"name": "Ködlehelet (Recharge 5–6)", "text": "15 ft. cone, DC 12 Constitution saving throw. 3d6 poison damage on a failed save, half as much on a success."}
    ],
    "bonusActions": [], "reactions": [], "legendary": [], "legendaryCount": 0, "kovetendo": "", "notes": ""
  };

  function blankCreature() {
    return {id: uid(), name: 'Új lény', kind: 'monster', source: 'saját', size: '', type: '', alignment: '', cr: '',
      ac: 10, acNote: '', hp: {max: 10, formula: ''}, speed: '30 ft.',
      abilities: {str:10,dex:10,con:10,int:10,wis:10,cha:10}, saves: {}, skills: '', senses: '', languages: '',
      initBonus: null, resist: '', immune: '', vuln: '', condImmune: '',
      traits: [], actions: [], bonusActions: [], reactions: [], legendary: [], legendaryCount: 0, kovetendo: '', notes: ''};
  }

  // ---------- tisztítók ----------
  const KINDS = ['monster', 'npc', 'pc'], SIDES = ['enemy', 'ally'], VIS = ['dm', 'party'];
  const HP_MODOK = ['exact', 'label', 'hidden'];   // share.hp: pontos, csak állapot, rejtve (hpLathato)
  const str = v => v == null ? '' : typeof v === 'object' ? '' : String(v);
  const safeId = v => { const s = typeof v === 'number' ? String(v) : v; return typeof s === 'string' && ervenyesAzonosito(s) ? s : uid(); };
  // a könyvtári lény tárgylistája: a tisztítás a lapéval közös (Sheet.targyLista), de itt nincs szöveg- és darabkorlát (különben adat veszne el)
  const KONYVTARI_TARGY = {nev: Infinity, ritkasag: Infinity, tarto: Infinity, jegyzet: Infinity, ref: Infinity, db: Infinity, nevVag: false,
    helyJo: h => typeof h === 'string' && /^[a-z-]{1,12}$/.test(h)};
  const normInventory = list => Sheet.targyLista(list, KONYVTARI_TARGY);
  function normCreature(c) {
    c = isObj(c) ? c : {};
    const b = blankCreature();
    const o = {...b, ...c};
    delete o._leiras;
    for (const k of ['name', 'source', 'size', 'type', 'alignment', 'cr', 'acNote', 'speed', 'skills', 'senses', 'languages', 'resist', 'immune', 'vuln', 'condImmune', 'notes']) o[k] = str(o[k]);
    o.kind = KINDS.includes(o.kind) ? o.kind : 'monster';
    o.id = safeId(o.id);
    if (o.libId != null) o.libId = safeId(o.libId);
    if (o.ddbId != null) o.ddbId = num(o.ddbId, null);
    o.portrait = safeUrl(o.portrait);
    const ab = isObj(c.abilities) ? c.abilities : {};
    o.abilities = {}; ABIL.forEach(a => o.abilities[a] = num(ab[a], 10));
    const hp = isObj(c.hp) ? c.hp : c.hp != null ? {max: c.hp} : {};
    o.hp = {max: Math.max(1, num(hp.max, 10)), formula: str(hp.formula)};
    if (hp.cur != null) o.hp.cur = Math.max(0, num(hp.cur, o.hp.max));
    if (num(hp.temp, 0) > 0) o.hp.temp = Math.floor(num(hp.temp, 0));  // csak mentett encounterben (lásd SZERZODES.md)
    if (num(c.init, null) !== null) o.init = Math.max(-50, Math.min(99, Math.round(num(c.init, 0)))); else delete o.init;  // mentett encounterben számít; máshol (könyvtár) megmarad, de az addToEncounter / normCombatant törli (SZERZODES.md)
    o.ac = num(o.ac, 10) || 10;
    o.legendaryCount = Math.max(0, Math.min(10, Math.floor(num(o.legendaryCount, 0))));
    // a statblokk szabványába nem férő, követendő dolgok szabad szövege (TERV-npc-kovetes.md): soronként egy tétel, legfeljebb 2000 karakter
    o.kovetendo = str(o.kovetendo).slice(0, 2000); if (!o.kovetendo.trim()) delete o.kovetendo;  // üresen nem tárolódik
    // a DM csempéjén látszó sorok választása (docs/mukodes.md „A csempe sorai”); hiányzó mező = alap (az első három), az üres lista is választás
    if (Array.isArray(o.csempe)) o.csempe = [...new Set(o.csempe.filter(k => typeof k === 'string' && k && k.length <= 200))].slice(0, 100); else delete o.csempe;
    // a fogyó erőforrások állása: csak mentett encounterben számít (SZERZODES.md); az addToEncounter a harcosra teszi, a normCombatant a lényről törli
    const u = normUsed(c.used); if (u) o.used = u; else delete o.used;
    const sv = isObj(c.saves) ? c.saves : {};
    o.saves = {}; ABIL.forEach(a => { const v = num(sv[a], null); if (v !== null) o.saves[a] = v; });
    for (const k of SECTIONS) o[k] = (Array.isArray(o[k]) ? o[k] : []).map(e => typeof e === 'string' ? splitEntry(e) : javitottElem(e));
    o.initBonus = num(o.initBonus, null);
    // harcon kívüli adatok (Csapat nézet)
    o.inventory = normInventory(c.inventory);
    const cur = isObj(c.currency) ? c.currency : {};
    o.currency = {}; Sheet.COINS.forEach(k => o.currency[k] = Math.max(0, num(cur[k], 0)));
    const sm = isObj(c.skillMods) ? c.skillMods : null;
    if (sm) { o.skillMods = {}; for (const k of Object.keys(SKILLS)) if (isObj(sm[k])) o.skillMods[k] = {b: num(sm[k].b, 0), p: [0, 0.5, 1, 2].includes(sm[k].p) ? sm[k].p : 0}; }
    else delete o.skillMods;
    const pbo = isObj(c.passiveBonus) ? c.passiveBonus : {};
    o.passiveBonus = {perception: num(pbo.perception, 0), investigation: num(pbo.investigation, 0), insight: num(pbo.insight, 0)};
    o.tools = str(o.tools);
    o.importedAt = typeof c.importedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.importedAt) ? c.importedAt : '';
    // játékos app: kié a karakter (Google-fiók), ki láthatja, és NPC-nél mennyi látszik belőle
    const owner = str(c.owner).trim().toLowerCase();
    // NPC-nél is megmarad (egy NPC-vé tett játékos visszaállításához), de ott sehol nem számít gazdának: a lapja és a nyilvános része gazda nélküli
    if (o.kind !== 'monster' && EMAIL_RE.test(owner)) o.owner = owner; else delete o.owner;
    if (o.kind === 'monster') delete o.share;
    else {
      const sh = isObj(c.share) ? c.share : {}, npc = o.kind === 'npc';
      o.share = {vis: VIS.includes(sh.vis) ? sh.vis : npc ? 'dm' : 'party', hp: HP_MODOK.includes(sh.hp) ? sh.hp : npc ? 'label' : 'exact', ac: typeof sh.ac === 'boolean' ? sh.ac : !npc};
    }
    // NPC-ből lett játékos (a szerkesztő állítja be NPC → Játékos váltáskor): a 🎁 szinthez illő felszerelés gomb csak nála látszik (TERV-kezdo-felszereles.md); NPC-vé visszaváltva is megmarad
    if (o.kind !== 'monster' && c.fromNpc === true) o.fromNpc = true; else delete o.fromNpc;
    return o;
  }
  // a fogyó erőforrások állása (TERV-npc-kovetes.md): {kulcs: elhasznált darab}; a kulcs kisbetűs, slot: / nap: / rech: / kov: előtaggal (js/logika/npc-eroforras.js);
  // a maximumot és az ismeretlen kulcsot a logika kezeli (a statblokk változhat), itt csak a forma; üres → null
  const USED_KULCS_RE = /^(slot|nap|rech|kov):[^\u0000-\u001f]{1,120}$/;
  function normUsed(u) {
    if (!isObj(u)) return null;
    const o = {};
    for (const [k, v] of Object.entries(u).slice(0, 200)) { const n = Math.floor(num(v, 0)); if (USED_KULCS_RE.test(k) && k === k.toLowerCase() && n > 0) o[k] = Math.min(99, n); }
    return Object.keys(o).length ? o : null;
  }
  // egy állapot a harcoson: név, körszám, és ami nem kötelező (csak ha van): vege, kie, konc, mento, forras (SZERZODES.md)
  function normAllapot(k) {
    const o = {name: str(k?.name), rounds: k?.rounds == null ? null : Math.max(0, Math.floor(num(k.rounds, 0)))};
    if (k?.vege === true) o.vege = true;
    for (const m of ['kie', 'konc']) if (typeof k?.[m] === 'string' && ervenyesAzonosito(k[m])) o[m] = k[m];
    const s = k?.mento, dc = isObj(s) ? num(s.dc, 0) : 0;
    if (isObj(s) && ABIL.includes(s.ab) && Number.isInteger(dc) && dc >= 1 && dc <= 40) o.mento = {ab: s.ab, dc, ...(s.var === true ? {var: true} : {})};
    const forras = str(k?.forras).slice(0, 80); if (forras) o.forras = forras;
    return o;
  }
  function normCombatant(x) {
    x = isObj(x) ? x : {};
    const c = normCreature(x.c);
    delete c.hp.cur; delete c.hp.temp; delete c.init; delete c.used;
    const o = {
      cid: safeId(x.cid), num: Math.max(0, Math.floor(num(x.num, 0))), c,
      hp: Math.max(0, num(x.hp, c.hp.max)), temp: Math.max(0, num(x.temp, 0)), init: num(x.init, null),
      cond: (Array.isArray(x.cond) ? x.cond : []).map(normAllapot),
      conc: !!x.conc, dead: !!x.dead, notes: str(x.notes), leg: Math.max(0, Math.floor(num(x.leg, 0))),
      group: x.group == null ? null : safeId(x.group), hiddenP: !!x.hiddenP
    };
    if (SIDES.includes(x.side)) o.side = x.side;
    const u = normUsed(x.used); if (u) o.used = u;  // a fogyó erőforrások állása (TERV-npc-kovetes.md), csak ha van
    const exh = Math.floor(num(x.exh, 0)); if (exh > 0) o.exh = Math.min(6, exh);  // lapos harcos Exhaustion szintje
    return o;
  }
  // a DM álnév-választásai az Initiative trackerhez (js/logika/alnev.js): [{nev, alnev?, be}], lénynevenként egy (a későbbi nyer), a legfrissebb 500
  const alnevKulcs = v => str(v).trim().slice(0, 200).toLowerCase();
  function normAlnevek(l) {
    const m = new Map();
    for (const t of Array.isArray(l) ? l : []) {
      const nev = str(t?.nev).trim().slice(0, 200), alnev = str(t?.alnev).trim().slice(0, 80), k = alnevKulcs(nev);
      if (!k || typeof t.be !== 'boolean') continue;
      m.delete(k); m.set(k, {nev, ...(alnev ? {alnev} : {}), be: t.be});
    }
    return [...m.values()].slice(-500);
  }
  // a 2026-12-28 előtti, harcosonkénti álnév (enc.list[].publicName) átvétele: a lény nevéhez kerül, hogy ne derüljön ki
  function regiAlnevek(list, alnevek) {
    const van = new Set((alnevek || []).map(t => alnevKulcs(t.nev))), uj = [];
    for (const x of list) {
      const nev = str(x?.c?.name), alnev = str(x?.publicName).trim();
      if (alnev && !van.has(alnevKulcs(nev))) { van.add(alnevKulcs(nev)); uj.push({nev, alnev, be: true}); }
    }
    return uj.length ? normAlnevek([...(alnevek || []), ...uj]) : alnevek;
  }
  // mentett encounter: a nem játékos lények (normCreature, hp.cur / hp.temp / init-tel), a játékosok hivatkozásként (pcs, csak ha van)
  function normSaved(e) {
    const o = {id: safeId(e?.id), name: str(e?.name), list: (Array.isArray(e?.list) ? e.list : []).map(normCreature)};
    const pcs = (Array.isArray(e?.pcs) ? e.pcs : []).filter(p => isObj(p) && typeof p.libId === 'string' && ervenyesAzonosito(p.libId)).slice(0, 50).map(p => {
      const init = num(p.init, null);
      return {libId: p.libId, name: str(p.name), ...(init !== null ? {init: Math.max(-50, Math.min(99, Math.round(init)))} : {})};
    });
    if (pcs.length) o.pcs = pcs;
    return o;
  }
  // alap = a hiányzó beállítások helyére kerülő értékek (a DM Screen a mostani beállításait adja; alapból az ALAP_BEALLITASOK)
  const ALAP_BEALLITASOK = Object.freeze({groupInit: true, rollHp: false, magic: 'std', sources: Object.freeze(['MM','VGM','MTF','MPMM'])});
  function sanitizeState(d, alap = ALAP_BEALLITASOK) {
    d = isObj(d) ? d : {};
    const enc = isObj(d.enc) ? d.enc : {}, st = isObj(d.settings) ? d.settings : {};
    const list = (Array.isArray(enc.list) ? enc.list : []).map(normCombatant);
    // hiányzó mező = még nincs választás; az üres lista is mentett állapot (az alap ne hozza vissza a törölteket)
    const alnevek = regiAlnevek(Array.isArray(enc.list) ? enc.list : [], Array.isArray(st.alnevek) ? normAlnevek(st.alnevek) : alap.alnevek);
    return {
      library: (Array.isArray(d.library) ? d.library : []).map(normCreature),
      saved: (Array.isArray(d.saved) ? d.saved : []).map(normSaved),
      enc: {list, round: Math.max(1, Math.floor(num(enc.round, 1))), active: list.some(x => x.cid === enc.active) ? enc.active : null},
      settings: {
        groupInit: typeof st.groupInit === 'boolean' ? st.groupInit : alap.groupInit,
        rollHp: typeof st.rollHp === 'boolean' ? st.rollHp : alap.rollHp,
        // a kampány mágiaszintje a DMG 38. o. táblázatához (szinthez illő felszerelés): low | std | high
        magic: ['low', 'std', 'high'].includes(st.magic) ? st.magic : ['low', 'std', 'high'].includes(alap.magic) ? alap.magic : 'std',
        sources: Array.isArray(st.sources) ? st.sources.filter(s => typeof s === 'string' && /^[\w-]{1,30}$/.test(s)) : alap.sources,
        lastExport: typeof st.lastExport === 'string' && /^\d{4}-\d{2}-\d{2}/.test(st.lastExport) ? st.lastExport.slice(0, 10) : (alap.lastExport || ''),
        partyIds: Array.isArray(st.partyIds) ? [...new Set(st.partyIds.filter(id => typeof id === 'string' && ervenyesAzonosito(id)))] : null,
        ...(alnevek ? {alnevek} : {})
      }
    };
  }
  // „Név. Szöveg” → {name, text}: az első, zárójelen kívüli „. ”-nál (2026-11-28: a „Web (2. szint). …” neve ne „Web (2” legyen)
  function splitEntry(s) {
    s = s.trim();
    let d = 0;
    for (let i = 0; i < Math.min(s.length - 1, 80); i++) {
      const ch = s[i];
      if (ch === '(') d++; else if (ch === ')') d = Math.max(0, d - 1);
      else if (ch === '.' && s[i + 1] === ' ' && !d && i > 0) return {name: s.slice(0, i), text: s.slice(i + 2)};
    }
    return {name: '', text: s};
  }
  // a régi bontás hibája: a név lezáratlan zárójellel végződik („Web (2”), a szöveg a zárójel végével kezdődik („szint). …”) → újra bontva
  function javitottElem(e) {
    const name = str(e?.name), text = str(e?.text);
    if ((name.match(/\(/g) || []).length > (name.match(/\)/g) || []).length && /^[^()]{0,30}\)/.test(text)) {
      const j = splitEntry(name + '. ' + text);
      if (j.name && j.name.startsWith(name)) return j;  // a név eleje nem változhat
    }
    return {name, text};
  }

  // ---------- a karakterek nyilvános része (characters/{id}) ----------
  // a DM Screen publicChars()-a írja, a karakter.html olvassa; a status a Sheet.hpStatus kódja
  const ALLAPOTOK = ['healthy', 'hurt', 'bloodied', 'down'];
  function normPublicChar(d) {
    const str = Sheet.str;  // a hosszkorlátos változat (a karakter.html eddig is ezt használta)
    d = isObj(d) ? d : {};
    const hp = isObj(d.hp) ? {max: Math.max(1, num(d.hp.max, 1)), cur: Math.max(0, num(d.hp.cur, 0))} : null;
    return {
      id: str(d.id), kind: d.kind === 'npc' ? 'npc' : 'pc', owner: str(d.owner).toLowerCase(), visibility: d.visibility === 'party' ? 'party' : 'dm',
      name: str(d.name) || '(névtelen)', portrait: safeUrl(d.portrait), level: str(d.level),
      ac: d.ac == null ? null : num(d.ac, null), hp, status: hp ? null : ALLAPOTOK.includes(d.status) ? d.status : null
    };
  }

  // mennyi látszik egy lény HP-jából a játékosoknak (a telefonok nyilvános része és az Initiative tracker): 'exact' | 'label' (állapotcímke) | 'hidden'.
  // A könyvtári beállítás (share.hp) dönt; szörnynél nincs ilyen: állapotcímke. Játékosnál csak a „rejtve” számít, különben pontos –
  // a régi játékosoknál a tárolt 'label' sosem jelentett címkét (a felhasználó döntése, 2026-11-14: a könyvtári beállítás szól a trackerre is).
  function hpLathato(c) {
    const hp = c?.share?.hp;
    if (c?.kind === 'pc') return hp === 'hidden' ? 'hidden' : 'exact';
    if (c?.kind === 'npc') return HP_MODOK.includes(hp) ? hp : 'label';
    return 'label';
  }

  if (typeof modul === 'function') modul('szerzodes', 19);
  return {UT, HELYI, MEGJELENITES, CSATORNA, SECTIONS, TEMPLATE, KINDS, SIDES, VIS, ALLAPOTOK, ALAP_BEALLITASOK, str, safeId, blankCreature, splitEntry, normUsed,
    normInventory, normCreature, normCombatant, sanitizeState, alnevKulcs, normAlnevek, normPublicChar, HP_MODOK, hpLathato};
})();
