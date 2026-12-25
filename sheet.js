// Közös kód a DM Screennek (index.html) és a telefonos karakterlapnak (karakter.html):
// a karakterlap formátuma (Firestore: sheets/{könyvtár-id}), tisztítása, a számolt értékek, pihenők,
// spell slot táblák (PHB 2014), és a szabálykönyv (rules/*) betöltése, tárgyvariánsok kibontása.
// Minden a window.Sheet alatt van, hogy ne ütközzön a két app saját konstansaival.
'use strict';
window.Sheet = (() => {
  // a szabályadat-táblák és a magyar szövegek a sheet-adat.js-ben (window.SheetAdat; az oldalak előbb töltik); hiánya esetén üres táblák, a verzióőr nem enged írni
  const ADAT = window.SheetAdat || {};
  const FORMAT = 'dmscreen-karakter';
  // a sheet.js változata: az oldalak ezzel ellenőrzik, hogy nem a böngésző régi, gyorsítótárazott példányát kapták (kozos.js: modul, elteroModulok)
  const VERSION = 40;
  const ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  const ABIL_FULL = {str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma'};
  const SKILLS = {acrobatics: 'dex', 'animal-handling': 'wis', arcana: 'int', athletics: 'str', deception: 'cha', history: 'int', insight: 'wis', intimidation: 'cha', investigation: 'int', medicine: 'wis', nature: 'int', perception: 'wis', performance: 'cha', persuasion: 'cha', religion: 'int', 'sleight-of-hand': 'dex', stealth: 'dex', survival: 'wis'};
  const skillLabel = k => k.split('-').map(w => w === 'of' ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const {SKILL_INFO = {}, DMG_IKON = {}} = ADAT;  // a skillek rövid magyar leírása (sheet-adat.js)
  const CONDITIONS = ['Blinded', 'Charmed', 'Deafened', 'Frightened', 'Grappled', 'Incapacitated', 'Invisible', 'Paralyzed', 'Petrified', 'Poisoned', 'Prone', 'Restrained', 'Stunned', 'Unconscious'];
  const COINS = ['pp', 'gp', 'ep', 'sp', 'cp'];
  // level: szintlépéskor töltődik vissza (Inspiration; TERV-fejlesztesek-2026-11-21.md, 7. lépés) – a short és a long rest nem tölti
  const RESETS = ['short', 'long', 'none', 'level'];
  const DICE = [6, 8, 10, 12];
  // PHB 2014 osztályok (+ TCE Artificer): hit die, varázsló-típus, varázsképesség, mentő-jártasság, alosztály szintje, extra ASI-szintek
  // (a szabálymotor tartaléka, ha a szabálykönyvben még nincs osztályadat)
  const ASI_LEVELS = [4, 8, 12, 16, 19];
  const CLASSES = {
    Artificer: {hd: 8, caster: 'artificer', ab: 'int', saves: ['con', 'int'], subLvl: 3}, Barbarian: {hd: 12, saves: ['str', 'con'], subLvl: 3},
    Bard: {hd: 8, caster: 'full', ab: 'cha', saves: ['dex', 'cha'], subLvl: 3}, Cleric: {hd: 8, caster: 'full', ab: 'wis', saves: ['wis', 'cha'], subLvl: 1},
    Druid: {hd: 8, caster: 'full', ab: 'wis', saves: ['int', 'wis'], subLvl: 2}, Fighter: {hd: 10, saves: ['str', 'con'], subLvl: 3, asi: [6, 14]},
    Monk: {hd: 8, saves: ['str', 'dex'], subLvl: 3}, Paladin: {hd: 10, caster: 'half', ab: 'cha', saves: ['wis', 'cha'], subLvl: 3},
    Ranger: {hd: 10, caster: 'half', ab: 'wis', saves: ['str', 'dex'], subLvl: 3}, Rogue: {hd: 8, saves: ['dex', 'int'], subLvl: 3, asi: [10]},
    Sorcerer: {hd: 6, caster: 'full', ab: 'cha', saves: ['con', 'cha'], subLvl: 1}, Warlock: {hd: 8, caster: 'pact', ab: 'cha', saves: ['wis', 'cha'], subLvl: 1},
    Wizard: {hd: 6, caster: 'full', ab: 'int', saves: ['int', 'wis'], subLvl: 2}
  };
  const THIRD_CASTERS = /^(eldritch knight|arcane trickster)$/i;

  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const num = (v, def = 0) => { if (v === null || v === '' || typeof v === 'boolean') return def; const n = Number(v); return Number.isFinite(n) ? n : def; };
  const int = (v, def, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(num(v, def))));
  const str = (v, max = 5000) => v == null || typeof v === 'object' ? '' : String(v).slice(0, max);
  const arr = (v, max) => (Array.isArray(v) ? v : []).slice(0, max);
  const safeUrl = v => typeof v === 'string' && /^(https?:\/\/|data:image\/)/i.test(v.trim()) ? v.trim() : '';
  const EMAIL_RE = /^[^\s@<>"'`]{1,100}@[^\s@<>"'`]{1,100}\.[^\s@<>"'`]{2,30}$/;
  const mod = s => Math.floor((num(s, 10) - 10) / 2);
  const sgn = n => (n >= 0 ? '+' : '') + n;
  const findClass = name => Object.keys(CLASSES).find(k => k.toLowerCase() === String(name || '').trim().toLowerCase());

  // ---------- tisztítás: minden bejövő lap (felhő, import, telefon) ezen megy át ----------
  // a tárgy választott testhelye (inventory[].hely): a HELYEK kulcsai (lent) vagy '-' = nincs helye
  const HELY_KULCS = ['pancel', 'pajzs', 'gyuru', 'kopeny', 'fej', 'lab', 'kez', 'kar', 'nyak', 'ov', '-'];
  // tárgylista tisztítása: a lapé (normInventory) és a könyvtári lényé (Szerzodes.normInventory) ugyanez, más korlátokkal (Infinity = nincs vágás)
  // k: nev, ritkasag, tarto, jegyzet, ref = szöveghossz; db = legnagyobb darabszám; nevVag = a név széleiről a szóköz le; helyJo = elfogadott testhely
  function targyLista(list, k) {
    return arr(list, 1000).filter(isObj).map(i => {
      const nev = str(i.name, k.nev);
      return {name: k.nevVag ? nev.trim() : nev, qty: int(i.qty, 1, 0, k.db), equipped: !!i.equipped, attuned: !!i.attuned,
        magic: !!i.magic, rarity: str(i.rarity, k.ritkasag), container: str(i.container, k.tarto), note: str(i.note, k.jegyzet), ref: str(i.ref, k.ref),
        ...(k.helyJo(i.hely) ? {hely: i.hely} : {})};
    }).filter(i => i.name);
  }
  const LAP_TARGY = {nev: 200, ritkasag: 40, tarto: 200, jegyzet: 2000, ref: 200, db: 99999, nevVag: true, helyJo: h => HELY_KULCS.includes(h)};
  const normInventory = list => targyLista(list, LAP_TARGY);
  const named = (list, max, f) => arr(list, max).filter(isObj).map(f).filter(x => x.name);
  // szabálymotor: a felépítés (választások) és a kézi felülírások tisztítása
  const CH_KEY = /^[\p{L}\p{N}_ ':|.,+()\/-]{1,160}$/u;
  function chVal(v) {
    if (typeof v === 'string') return str(v, 200);
    if (typeof v === 'number') return num(v);
    if (typeof v === 'boolean') return v;
    if (Array.isArray(v)) return v.slice(0, 30).filter(x => typeof x === 'string' || typeof x === 'number').map(x => typeof x === 'string' ? str(x, 200) : num(x));
    if (isObj(v)) return Object.fromEntries(Object.entries(v).filter(([k, x]) => /^[\w-]{1,40}$/.test(k) && (typeof x === 'string' || typeof x === 'number')).slice(0, 10)
      .map(([k, x]) => [k, typeof x === 'string' ? str(x, 200) : num(x)]));
    return null;
  }
  // a tanult varázslatok osztályonként (refek: 'Név|FORRÁS'); null = a lap varázslatai még nincsenek besorolva (adoptSpells)
  const SPELL_KINDS = ['cantrips', 'known', 'book'];
  function normBuildSpells(sp, levels) {
    if (!isObj(sp)) return null;
    const refs = l => [...new Set(arr(l, 120).filter(x => typeof x === 'string' && CH_KEY.test(x)))];
    return Object.fromEntries(Object.entries(sp).filter(([k, v]) => levels.some(l => l.c === k) && isObj(v))
      .map(([k, v]) => [k, Object.fromEntries(SPELL_KINDS.map(t => [t, refs(v[t])]).filter(([, l]) => l.length))]));
  }
  function normBuild(b) {
    const base = isObj(b.base) ? b.base : {}, sub = isObj(b.sub) ? b.sub : {}, ch = isObj(b.ch) ? b.ch : {}, org = isObj(b.origin) ? b.origin : {};
    const levels = arr(b.levels, 20).filter(isObj).map(l => ({c: findClass(l.c) || str(l.c, 60).trim(), hp: l.hp == null || l.hp === '' ? null : int(l.hp, 1, 1, 12)})).filter(l => l.c);
    const origin = Object.fromEntries(ABIL.filter(a => num(org[a]) > 0).map(a => [a, int(org[a], 0, 0, 2)]));
    return {
      v: 1, race: str(b.race, 200), subrace: str(b.subrace, 200), background: str(b.background, 200),
      base: Object.fromEntries(ABIL.map(a => [a, int(base[a], 10, 1, 30)])), levels,
      sub: Object.fromEntries(Object.entries(sub).filter(([k, v]) => levels.some(l => l.c === k) && typeof v === 'string' && v.trim()).map(([k, v]) => [k, str(v, 200)])),
      ch: Object.fromEntries(Object.entries(ch).filter(([k]) => CH_KEY.test(k)).slice(0, 300).map(([k, v]) => [k, chVal(v)]).filter(([, v]) => v !== null)),
      origin: Object.keys(origin).length ? origin : null,
      spells: normBuildSpells(b.spells, levels)
    };
  }
  const isoTime = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v) ? v : '';
  // szintlépés-engedély: a DM írja, a játékos a célszint elérésekor törli (to = legfeljebb erre a szintre léphet, a köztes szinteken megmarad)
  function normLevelUp(v) {
    if (!isObj(v)) return null;
    const to = int(v.to, 0, 0, 20);
    return to >= 2 ? {to, by: str(v.by, 200), at: isoTime(v.at), mc: !!v.mc} : null;
  }
  // törölt karakter: a gazda üres lett (így a játékos nem látja), a régi gazda és a láthatóság itt marad, ebből hozza vissza a DM
  function normDeleted(v) {
    if (!isObj(v)) return null;
    const owner = str(v.owner, 200).trim().toLowerCase();
    return {at: isoTime(v.at), by: str(v.by, 200), owner: EMAIL_RE.test(owner) ? owner : '', vis: v.vis === 'party' ? 'party' : 'dm'};
  }
  // új karakter (a kezdő varázsló állása): amíg a lapon van, a tulajdonos a lap helyén a varázslót kapja
  const NC_STEPS = ['alap', 'faj', 'oszt', 'kep', 'hat', 'val', 'var', 'fel', 'sum'], NC_METHODS = ['array', 'buy', 'roll', 'manual'];
  function normNewChar(v) {
    if (!isObj(v)) return null;
    const methods = NC_METHODS.filter(m => arr(v.methods, 4).includes(m)), rolls = arr(v.rolls, 6), pick = isObj(v.pick) ? v.pick : {};
    const lista = methods.length ? methods : [...NC_METHODS];
    return {step: NC_STEPS.includes(v.step) ? v.step : 'alap', target: int(v.target, 1, 1, 20), methods: lista, method: lista.includes(v.method) ? v.method : '',
      rolls: rolls.length === 6 ? rolls.map(x => int(x, 10, 3, 18)) : null,
      pick: Object.fromEntries(ABIL.filter(a => pick[a] != null && pick[a] !== '').map(a => [a, int(pick[a], 0, 0, 5)])), by: str(v.by, 200), at: isoTime(v.at),
      equip: SE_EQUIP.includes(v.equip) ? v.equip : 'any', eq: normSeEq(v.eq)};
  }
  // kezdő felszerelés a varázslóban (TERV-kezdo-felszereles.md): a DM beállítása (equip) és a játékos választásai (eq)
  // mode: pack = az osztály és a háttér felszerelése a háttér pénzével, gold = az osztály kezdőarany-dobása, abból vásárol (a háttér felszerelése és pénze nélkül);
  // pick: {sor: 'a' | 'b' …} (sor: c0 = az osztály 1. sora, h0 = a háttéré); cat: {'sor:betű:tétel': [refek]} („bármely martial weapon”); gold: a dobás (egyszer, rögzítve); cart: a kosár
  const SE_MODES = ['pack', 'gold'], SE_EQUIP = ['any', 'pack', 'gold'];
  function normSeEq(v) {
    const o = isObj(v) ? v : {};
    const pick = isObj(o.pick) ? Object.fromEntries(Object.entries(o.pick).slice(0, 40).filter(([k, x]) => /^[ch]\d{1,2}$/.test(k) && /^[a-f]$/.test(x))) : {};
    const cat = isObj(o.cat) ? Object.fromEntries(Object.entries(o.cat).slice(0, 60).filter(([k]) => /^[ch]\d{1,2}:[a-f_]:\d{1,2}$/.test(k)).map(([k, x]) => [k, arr(x, 10).map(r => str(r, 200))])) : {};
    return {mode: SE_MODES.includes(o.mode) ? o.mode : '', pick, cat, gold: o.gold == null || o.gold === '' ? null : int(o.gold, 0, 0, 1e6),
      cart: arr(o.cart, 100).filter(isObj).map(x => ({r: str(x.r, 200), q: int(x.q, 1, 1, 999)})).filter(x => x.r)};
  }
  // felülírható kulcsok: ab:str, save:dex (0/1), skill:stealth (0 / 0.5 / 1 / 2), hpMax, init, ac, speed; plus:languages (szöveg: a számolt mellé, pl. átállításkor az el nem helyezhető nyelv)
  const OV_PLUS = ['armor', 'weapons', 'tools', 'languages', 'senses', 'resist'];
  function normOv(o) {
    const out = {};
    for (const [k, v] of Object.entries(isObj(o) ? o : {})) {
      const [t, x] = k.split(':');
      if (v === null || v === '') continue;
      if (t === 'ab' && ABIL.includes(x)) out[k] = int(v, 10, 1, 30);
      else if (t === 'save' && ABIL.includes(x)) out[k] = num(v) ? 1 : 0;
      else if (t === 'skill' && SKILLS[x]) out[k] = [0, 0.5, 1, 2].includes(num(v, -1)) ? num(v) : 0;
      else if (k === 'hpMax') out[k] = int(v, 1, 1, 9999);
      else if (k === 'init') out[k] = int(v, 0, -20, 30);
      else if (k === 'ac') out[k] = int(v, 10, 0, 50);
      else if (k === 'speed') { const s = str(v, 100).trim(); if (s) out[k] = s; }
      else if (t === 'plus' && OV_PLUS.includes(x)) { const s = str(v, 500).trim(); if (s) out[k] = s; }
      else if (k === 'res:Inspiration') out[k] = int(v, 1, 0, 9);  // az Inspiration max felülírása (a DM döntése; alap 1)
    }
    return out;
  }
  // a szabálymotor által számolt tételek (jellemző, erőforrás, támadás, mindig bekészített spell) jelölése; a sajátok nem kapják meg
  const AUTO = x => x.auto ? {auto: true} : {};
  // a számolt értékek gyorsítótára (a régi számoló függvények és a DM Screen ezt olvassa a szabálymotoros lapnál)
  function normCache(c) {
    const nums = (o, keys) => Object.fromEntries(keys.filter(k => isObj(o) && o[k] != null && o[k] !== '').map(k => [k, int(o[k], 0, -50, 99)]));
    const sp = isObj(c.spell) ? nums(c.spell, ['dc', 'atk']) : null;
    // spells: varázslás osztályonként (multiclass: DC, attack, bekészíthető szám); atk: támadás akciónként (Extra Attack) – TERV-multiclass.md
    const spells = arr(c.spells, 13).filter(isObj).map(x => ({cls: str(x.cls, 60).trim(), ab: ABIL.includes(x.ab) ? x.ab : '', ...nums(x, ['dc', 'atk', 'prep']), ...Object.fromEntries(['known', 'cantrips'].filter(k => int(x[k], 0, 0, 99) > 0).map(k => [k, int(x[k], 0, 0, 99)]))})).filter(x => x.cls && 'dc' in x && 'atk' in x);
    return {saves: nums(c.saves, ABIL), skills: nums(c.skills, Object.keys(SKILLS)), passive: nums(c.passive, ['perception', 'investigation', 'insight']),
      spell: sp && 'dc' in sp && 'atk' in sp ? sp : null, spells, atk: int(c.atk, 1, 1, 4)};
  }
  // egy dobás a lapon: mikor, mire, mennyi (a total szöveg is lehet, pl. „✗” automatikus kudarcnál), részletek, a d20 természetes értéke (0 = nem d20)
  const ROLLS_MAX = 15;
  // sebzésdobásnál (TERV-flavour.md) a sebzés típusa (dt) és a támadás fajtája (dk): mw/rw = közelharci/távolsági fegyver, ms/rs = spell attack,
  // sv = mentős varázslat, sp = varázslat (más), nat = természetes fegyver, w = fegyver (nem tudni, milyen) – ebből a DM Screen flavour textet ír
  const DMG_TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
  const DMG_KINDS = ['mw', 'rw', 'ms', 'rs', 'sv', 'sp', 'nat', 'w'];
  // a sebzés típusa egy szövegből: előbb a „… fire damage” alak, különben az első típusnév (pl. „1d8+3 slashing”); '' = nincs benne
  const DMG_RE = new RegExp(`\\b(${DMG_TYPES.join('|')})\\b`, 'i'), DMG_DAMAGE_RE = new RegExp(`\\b(${DMG_TYPES.join('|')})\\s+damage\\b`, 'i');
  const dmgType = t => ((String(t || '').match(DMG_DAMAGE_RE) || String(t || '').match(DMG_RE) || [])[1] || '').toLowerCase();
  // a dobógomb felirata után: „ 🔥”; ismeretlen típusnál '' (a telefonos lap és a DM Screen ugyanezt mutatja)
  const sebzesIkon = (...tipusok) => { const l = tipusok.map(t => DMG_IKON[t]).filter(Boolean).join(''); return l ? ' ' + l : ''; };
  // a varázslat első kockájának sebzéstípusa(i) a leírásból: „8d6 fire damage”, „1d8 + your … modifier radiant damage”, „5d10 radiant or necrotic damage” (mindkettő),
  // „force damage equal to 1d8”, „damage is 12d6” (a szöveg első sebzéstípusa). [] = nincs, vagy választható / háromnál több típus (pl. Chromatic Orb), vagy a kocka nem sebzés (Bless)
  const TIPUS_UTAN_RE = new RegExp(`^(?:\\s*\\+[^.;\\d]{0,45}?)?\\s+((?:${DMG_TYPES.join('|')})(?:(?:,| or|, or)\\s+(?:${DMG_TYPES.join('|')}))*)\\s+damage\\b`, 'i');
  const TIPUS_ELOTT_RE = new RegExp(`\\b(${DMG_TYPES.join('|')})\\s+damage\\s+equal\\s+to\\s*$`, 'i');
  function spellSebzesTipus(tx) {
    tx = String(tx || '');
    const m = /\d*d\d+(?:\s*[+−-]\s*\d+(?!\s*d))*/i.exec(tx); if (!m) return [];
    const elott = tx.slice(0, m.index), l = tx.slice(m.index + m[0].length).match(TIPUS_UTAN_RE)?.[1] || elott.match(TIPUS_ELOTT_RE)?.[1] || (/\bdamage\s+is\s*$/i.test(elott) ? dmgType(tx) : '');
    const t = DMG_TYPES.filter(x => new RegExp(`\\b${x}\\b`, 'i').test(l));
    return t.length > 2 ? [] : t;
  }
  // fegyveres támadás fajtája a nevéből és a megjegyzéséből (nat / rw / mw); a DM Screen és a telefonos lap is ezt használja, hogy ugyanazt döntsék
  const TERMESZETES_RE = /\b(bite|claws?|talons?|tail|gore|slam|tentacles?|horns?|hooves|sting|beak|tusks?|pincers?|fist)\b/i;
  const TAVOLSAGI_RE = /\brange|\b(?:cross|long|short)?bows?\b|\bsling(?:s|shot)?\b|\bdarts?\b/i;  // range 80/320, ranged, Longbow, Light Crossbow, Hand Crossbows, Sling, Slingshot, Dart (az Elbow, Rainbow nem)
  const termeszetesFegyver = nev => TERMESZETES_RE.test(String(nev || ''));
  // a név vagy a megjegyzés szerint távolra is használható (a dobófegyver is: a Rage-hez ez számít, a leíráshoz a fegyverFajta)
  const tavolsagiFegyver = (nev, megj = '') => TAVOLSAGI_RE.test(String(nev || '') + ' ' + String(megj || ''));
  // a dobófegyver (thrown: Dagger, Javelin) közelharci, mint a szörnynél a „Melee or Ranged”
  const fegyverFajta = (nev, megj = '') => termeszetesFegyver(nev) ? 'nat'
    : tavolsagiFegyver(nev, megj) && !/\bthrown\b/i.test(String(megj || '')) ? 'rw' : 'mw';
  const normRoll = x => {
    const req = str(x.req, 40), dt = str(x.dt, 12), dk = str(x.dk, 4);
    return {at: isoTime(x.at), label: str(x.label, 120), total: str(x.total, 20), detail: str(x.detail, 400), nat: int(x.nat, 0, 0, 20), ...(/^[A-Za-z0-9_-]+$/.test(req) ? {req} : {}),
      ...(DMG_TYPES.includes(dt) ? {dt} : {}), ...(DMG_KINDS.includes(dk) ? {dk} : {})};
  };
  // dobáskérés (a DM írja, a játékos dobáskor vagy ✕-re törli): kind = check:<ab>:<skill> | check:<ab> | save:<ab> | init; 10 perc után lejár
  const REQ_TTL_MS = 10 * 60 * 1000;
  function reqKindOk(k) {
    if (k === 'init') return true;
    const m = typeof k === 'string' && k.match(/^(check|save):(str|dex|con|int|wis|cha)(?::([a-z-]+))?$/);
    return !!m && (!m[3] || (m[1] === 'check' && SKILLS[m[3]] === m[2]));
  }
  function normRollReq(v) {
    if (!isObj(v) || !reqKindOk(v.kind)) return null;
    const id = str(v.id, 40), at = isoTime(v.at);
    if (!/^[A-Za-z0-9_-]+$/.test(id) || !at) return null;
    return {id, kind: v.kind, label: str(v.label, 120), mode: ['adv', 'dis'].includes(v.mode) ? v.mode : '', by: str(v.by, 200), at};
  }
  const reqAktiv = (q, most = Date.now()) => !!q && most - Date.parse(q.at) < REQ_TTL_MS;
  function norm(d) {
    d = isObj(d) ? d : {};
    const hp = isObj(d.hp) ? d.hp : {};
    const max = int(hp.max, 1, 1, 9999);
    const sc = isObj(d.spellcasting) ? d.spellcasting : {};
    const slots = arr(sc.slots, 9), used = arr(sc.used, 9);
    const pact = isObj(sc.pact) ? sc.pact : {};
    const pactMax = int(pact.max, 0, 0, 9);
    const owner = str(d.owner, 200).trim().toLowerCase();
    const hdu = isObj(d.hitDiceUsed) ? d.hitDiceUsed : {};
    const ds = isObj(d.deathSaves) ? d.deathSaves : {};
    const pr = isObj(d.profs) ? d.profs : {};
    const cur = isObj(d.currency) ? d.currency : {};
    const sk = isObj(d.skillProf) ? d.skillProf : {};
    const ab = isObj(d.abilities) ? d.abilities : {};
    const s = {
      format: FORMAT, owner: EMAIL_RE.test(owner) ? owner : '',
      name: str(d.name, 100).trim() || 'Névtelen', portrait: safeUrl(d.portrait),
      race: str(d.race, 100), background: str(d.background, 100), alignment: str(d.alignment, 60),
      classes: named(d.classes, 12, c => {
        const name = findClass(c.name) || str(c.name, 60).trim();
        return {name, subclass: str(c.subclass, 80), level: int(c.level, 1, 1, 20), hitDie: DICE.includes(num(c.hitDie)) ? num(c.hitDie) : CLASSES[name]?.hd || 8};
      }),
      abilities: Object.fromEntries(ABIL.map(a => [a, int(ab[a], 10, 1, 30)])),
      saveProf: ABIL.filter(a => arr(d.saveProf, 6).includes(a)),
      skillProf: Object.fromEntries(Object.keys(SKILLS).filter(k => [1, 2].includes(sk[k])).map(k => [k, sk[k]])),
      jack: !!d.jack,
      ac: int(d.ac, 10, 0, 50), acNote: str(d.acNote, 200), speed: str(d.speed, 100) || '30 ft.',
      initBonus: d.initBonus == null || d.initBonus === '' ? null : int(d.initBonus, 0, -20, 30),
      hp: {max, cur: int(hp.cur, max, 0, max), temp: int(hp.temp, 0, 0, 9999)},
      hitDiceUsed: Object.fromEntries(DICE.filter(n => num(hdu[n]) > 0).map(n => [n, int(hdu[n], 0, 0, 40)])),
      deathSaves: {ok: int(ds.ok, 0, 0, 3), fail: int(ds.fail, 0, 0, 3)},
      spellcasting: {
        ability: ABIL.includes(sc.ability) ? sc.ability : '',
        slots: Array.from({length: 9}, (_, i) => int(slots[i], 0, 0, 9)),
        used: Array.from({length: 9}, (_, i) => int(used[i], 0, 0, int(slots[i], 0, 0, 9))),
        pact: {level: int(pact.level, 0, 0, 5), max: pactMax, used: int(pact.used, 0, 0, pactMax)}
      },
      spells: named(d.spells, 400, x => ({name: str(x.name, 120).trim(), level: int(x.level, 0, 0, 9), prepared: !!x.prepared, always: !!x.always, note: str(x.note, 500), ref: str(x.ref, 200), ...AUTO(x), ...(x.cls && typeof x.cls === 'string' ? {cls: str(x.cls, 60)} : {}), ...(x.book ? {book: true} : {}), ...(x.harc ? {harc: true} : {})})),
      resources: named(d.resources, 50, x => { const m = int(x.max, 1, 0, 99); return {name: str(x.name, 100).trim(), max: m, used: int(x.used, 0, 0, m), reset: RESETS.includes(x.reset) ? x.reset : 'long', ...AUTO(x), ...(str(x.desc, 1000).trim() ? {desc: str(x.desc, 1000).trim()} : {})}; }),
      // sajat: homebrew támadás (a Harc fülön vette fel a játékos vagy a DM); leírás és opcionális sebzés („1d4 necrotic, 2d6 fire”) csak ennél
      attacks: named(d.attacks, 50, x => ({name: str(x.name, 100).trim(), hit: str(x.hit, 20), dmg: str(x.dmg, 120), note: str(x.note, 500), ...AUTO(x), ...(x.sajat && !x.auto ? {sajat: true,
        ...(str(x.desc, 2000).trim() ? {desc: str(x.desc, 2000).trim()} : {}), ...(str(x.plusz, 120).trim() ? {plusz: str(x.plusz, 120).trim()} : {})} : x.harcKi ? {harcKi: true} : {})})),
      features: named(d.features, 200, x => ({name: str(x.name, 120).trim(), text: str(x.text, 8000), src: str(x.src, 80), ...AUTO(x)})),
      inventory: normInventory(d.inventory),
      currency: Object.fromEntries(COINS.map(k => [k, int(cur[k], 0, 0, 1e9)])),
      conditions: [...new Set(arr(d.conditions, 30).map(c => str(c, 60).trim()).filter(Boolean))],
      exhaustion: int(d.exhaustion, 0, 0, 6),
      // koncentráció: a spell neve (üres = nincs); effOff: azok az állapotok, amelyek automatikus hatását a DM kikapcsolta
      concentration: str(d.concentration, 120).trim(),
      effOff: [...new Set(arr(d.effOff, 40).map(c => str(c, 60).trim()).filter(Boolean))],
      profs: {armor: str(pr.armor, 500), weapons: str(pr.weapons, 500), tools: str(pr.tools, 500), languages: str(pr.languages, 500)},
      senses: str(d.senses, 300), resist: str(d.resist, 300), notes: str(d.notes, 20000),
      updatedAt: isoTime(d.updatedAt),
      updatedBy: str(d.updatedBy, 200),
      levelUp: normLevelUp(d.levelUp),
      deleted: normDeleted(d.deleted),
      newChar: normNewChar(d.newChar),
      // a telefonon dobott utolsó dobások (legújabb elöl), a DM Screen naplója ebből mutatja a játékosok dobásait
      rolls: arr(d.rolls, ROLLS_MAX).filter(isObj).map(normRoll).filter(r => r.at),
      rollReq: normRollReq(d.rollReq),
      // a játékos ✕-e egy kérésre (a kérés azonosítója); a telefon a DM kérését sosem írja, így egy közben jött új kérést sem törölhet
      rollSkip: typeof d.rollSkip === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(d.rollSkip) ? d.rollSkip : ''
    };
    if (!s.classes.length) s.classes = [{name: '', subclass: '', level: 1, hitDie: 8}];
    // szabálymotor (2. fázis): a régi, kézi lapon nincs build, és az auto is ki van kapcsolva
    s.build = isObj(d.build) ? normBuild(d.build) : null;
    s.auto = !!d.auto && !!s.build;
    s.ov = normOv(d.ov);
    s.todoDone = [...new Set(arr(d.todoDone, 300).map(x => str(x, 200)).filter(Boolean))];
    s.cache = s.auto && isObj(d.cache) ? normCache(d.cache) : null;
    return s;
  }
  // előzmény (sheets/{id}/hist/{időbélyeg}): a lap pillanatképe egy szintlépés vagy visszaállítás előtt; hp: hogyan lett meg a szint HP-ja
  function normHist(d) {
    d = isObj(d) ? d : {};
    return {at: isoTime(d.at), by: str(d.by, 200), reason: ['levelup', 'manual', 'restore'].includes(d.reason) ? d.reason : 'manual',
      from: int(d.from, 0, 0, 20), to: int(d.to, 0, 0, 20), hp: ['avg', 'roll', 'manual'].includes(d.hp) ? d.hp : '',
      // multiclass, nem teljesült feltétellel (TERV-multiclass.md): melyik osztály, mi hiányzott
      mc: isObj(d.mc) && str(d.mc.cls, 60).trim() ? {cls: str(d.mc.cls, 60).trim(), hiany: arr(d.mc.hiany, 10).map(x => str(x, 200))} : null, sheet: norm(d.sheet)};
  }

  // ---------- számolt értékek (1. fázis: a lapon tárolt választásokból; a szabálymotor a 2. fázisban jön) ----------
  const level = s => Math.max(1, Math.min(20, s.classes.reduce((t, c) => t + c.level, 0)));
  const pb = s => Math.floor((level(s) - 1) / 4) + 2;
  // a szabálymotoros lapnál a számolt értékek a cache-ben vannak (pl. Aura of Protection, Remarkable Athlete), azokat használjuk
  const cached = (s, k, x) => s.auto && s.cache?.[k]?.[x] != null ? s.cache[k][x] : null;
  const saveBonus = (s, a) => cached(s, 'saves', a) ?? mod(s.abilities[a]) + (s.saveProf.includes(a) ? pb(s) : 0);
  const skillProfOf = (s, k) => s.skillProf[k] || (s.jack ? 0.5 : 0);
  const skillBonus = (s, k) => { const c = cached(s, 'skills', k); if (c != null) return c; const p = skillProfOf(s, k); return mod(s.abilities[SKILLS[k]]) + (p === 0.5 ? Math.floor(pb(s) / 2) : p * pb(s)); };
  const passive = (s, k) => cached(s, 'passive', k) ?? 10 + skillBonus(s, k);
  const initiative = s => s.initBonus ?? mod(s.abilities.dex) + (s.jack ? Math.floor(pb(s) / 2) : 0);
  // a kért dobás bónusza és címkéje a lapról (a telefon dobja, a hatások a rollFx-ből jönnek hozzá)
  function reqRoll(s, kind) {
    if (kind === 'init') return {bonus: initiative(s), label: 'Initiative'};
    const [t, a, sk] = String(kind).split(':');
    if (t === 'save') return {bonus: saveBonus(s, a), label: ABIL_FULL[a] + ' mentő'};
    if (sk) return {bonus: skillBonus(s, sk), label: skillLabel(sk)};
    return {bonus: abilityCheck(s, a), label: ABIL_FULL[a] + ' próba'};
  }
  // a sima (skill nélküli) képességpróba bónusza: módosító + Jack of All Trades (fél PB lefelé) vagy
  // Remarkable Athlete (Champion 7+, STR / DEX / CON, fél PB felfelé); a kettő nem adódik össze (PHB 2014)
  function abilityCheck(s, a) {
    const jack = s.jack ? Math.floor(pb(s) / 2) : 0;
    const champion = ['str', 'dex', 'con'].includes(a) && s.classes.some(c => findClass(c.name) === 'Fighter' && c.level >= 7 && /champion/i.test(c.subclass));
    return mod(s.abilities[a]) + Math.max(jack, champion ? Math.ceil(pb(s) / 2) : 0);
  }
  const spellAbility = s => s.spellcasting.ability || CLASSES[findClass(s.classes.find(c => CLASSES[findClass(c.name)]?.ab)?.name)]?.ab || '';
  const spellDc = s => { if (s.auto && s.cache?.spell) return s.cache.spell.dc; const a = spellAbility(s); return a ? 8 + pb(s) + mod(s.abilities[a]) : null; };
  const spellAtk = s => { if (s.auto && s.cache?.spell) return s.cache.spell.atk; const a = spellAbility(s); return a ? pb(s) + mod(s.abilities[a]) : null; };
  // varázslás osztályonként: motoros lapon a cache-ből (multiclassnál több sor), különben egy sor a lap varázsképességével (cls: '')
  const spellCasts = s => s.auto && s.cache?.spells?.length ? s.cache.spells : spellAbility(s) ? [{cls: '', ab: spellAbility(s), dc: spellDc(s), atk: spellAtk(s)}] : [];
  // a varázslatok kerete osztályonként (TERV-oldalpanel-bekeszites.md, 2. lépés), csak motoros lapon (a cache-ből; kézi lapon []):
  // {cls, prep, known, cantrip: {n, max} | null, tul: [{mit: 'prep' | 'known' | 'cantrip', n, max}]}. A mindig bekészített (domain, oath, faji, feat) nem számít bele;
  // egy varázsló osztálynál az osztály nélküli varázslat is az övé, multiclassnál a varázslat osztálya (cls) dönt.
  function varazslatKeret(s) {
    const casts = s.auto && s.cache?.spells?.length ? s.cache.spells : [];
    return casts.map(c => {
      const sajat = s.spells.filter(sp => !sp.always && (sp.cls ? sp.cls === c.cls : casts.length === 1));
      const db = (n, max) => max ? {n, max} : null;
      const k = {cls: c.cls, prep: db(sajat.filter(sp => sp.level && sp.prepared).length, c.prep), known: db(sajat.filter(sp => sp.level && !sp.book && !(c.cls === 'Warlock' && sp.level > 5)).length, c.known),  // a Mystic Arcanum (6–9.) nem ismert varázslat
        cantrip: db(sajat.filter(sp => !sp.level).length, c.cantrips)};
      k.tul = ['prep', 'known', 'cantrip'].filter(m => k[m] && k[m].n > k[m].max).map(m => ({mit: m, ...k[m]}));
      return k;
    });
  }
  // ---------- a varázslat sora a telefonos lapon (TERV-fejlesztesek-2026-11.md, 1. lépés): mentő, cantrip-kocka, darabszám, sebzésbónusz ----------
  // a leírás szövegéből (a szabálykönyv újratöltése nélkül); ami nem olvasható ki, az üres – akkor a régi működés marad
  // csak a célpont mentője: egyes szám (a „… saving throws” előny vagy jártasság), és nem fix DC („DC 15 Intelligence saving throw”: a varázsló saját mentője)
  const SPELL_SAVE_RE = /(?<!\bDC\s*\d+\s+)\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw(?!s)/i;
  const spellSave = tx => { const m = String(tx || '').match(SPELL_SAVE_RE); return m ? m[1].slice(0, 3).toLowerCase() : ''; };
  // a varázsló osztály DC-je és attackje (multiclassnál a varázslat osztályáé; osztály nélkül az elsőé)
  const spellCastOf = (s, sp) => { const c = spellCasts(s); return c.find(x => sp?.cls && x.cls === sp.cls) || c[0] || null; };
  // cantrip sebzése a karakterszinten (PHB 2014: 5. / 11. / 17. szint): „… when you reach 5th level (2d10), 11th level (3d10) …” → a szinthez tartozó kocka, '' = nem nő
  function cantripKocka(tx, lvl) {
    let k = '';
    for (const m of String(tx || '').matchAll(/\b(5|11|17)th level \((\d+d\d+)/gi)) if (lvl >= +m[1]) k = m[2].toLowerCase();
    return k;
  }
  // ahol a darabszám nő, nem a kocka (Eldritch Blast: „two beams at 5th level, three beams at 11th level…”): a szinthez tartozó darab, 1 = nincs
  const SZAMOK = {two: 2, three: 3, four: 4, five: 5};
  function cantripDarab(tx, lvl) {
    let n = 1;
    for (const m of String(tx || '').matchAll(/\b(two|three|four|five) (?:beams|rays|bolts) at (\d+)(?:st|nd|rd|th) level/gi)) if (lvl >= +m[2]) n = Math.max(n, SZAMOK[m[1].toLowerCase()]);
    return n;
  }
  // gyógyító varázslat (TERV-fejlesztesek-2026-11-21.md, 2. lépés): hit pointot ad vissza, és nem sebez (a Vampiric Touch sebez, az nem ez)
  const spellGyogyit = tx => /\bregains?\b[^.]*\bhit points?\b/i.test(tx || '') && !/\bdamage\b/i.test(tx || '');
  // a varázslat első kockájához járó állandó bónuszok listája ([{v, src}], a 0 is benne): a leírásból („1d4 + your spellcasting ability modifier”:
  // a varázslat osztályának módosítója), és a lap jellemzőiből (SheetAdat.VARAZS_BONUSZ: Agonizing Blast, Potent Spellcasting, Empowered Evocation; gyógyításnál nem)
  const VARAZS_BONUSZ = ADAT.VARAZS_BONUSZ || [];
  function spellBonuszok(s, sp, r) {
    const tx = String(r?.tx || ''), out = [], nev = String(sp?.name || '').trim().toLowerCase(), kocka = tx.match(/\d*d\d+(\s*\+\s*your spellcasting ability modifier)?/i);
    if (!kocka) return out;
    const cast = spellCastOf(s, sp), ab = ABIL.includes(cast?.ab) ? cast.ab : '';
    if (kocka[1] && ab) out.push({v: mod(s.abilities[ab]), src: ab.toUpperCase() + '-módosító'});
    if (spellGyogyit(tx)) return out;
    const feats = (s.features || []).map(f => String(f.name || ''));
    const osztalyE = o => sp?.cls ? sp.cls === o : r?.cl ? (r.cl || []).includes(o) : s.classes.some(c => findClass(c.name) === o);
    for (const b of VARAZS_BONUSZ) {
      const re = new RegExp('\\b' + b.nev.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      if (!feats.some(n => re.test(n)) || (b.spell && nev !== b.spell) || (b.cantrip && sp?.level) || (b.osztaly && !osztalyE(b.osztaly))
        || (b.iskola && String(r?.sc || '').toLowerCase() !== b.iskola)) continue;
      out.push({v: mod(s.abilities[b.ab]), src: b.nev});
    }
    return out;
  }
  // sebzés-szövegből a kocka (pl. „1d8+3 slashing” → 1d8+3)
  const diceOf = t => (String(t).replace(/−/g, '-').match(/\d*d\d+(?:\s*[+-]\s*\d+(?!\s*d))*/i) || [''])[0].replace(/\s/g, '');
  // a varázslat fajtája a leírásából (a sebzésdobás flavour textjéhez): ms / rs = spell attack, sv = mentős, sp = más
  const varazsFajta = tx => /melee spell attack/i.test(tx || '') ? 'ms' : /spell attack/i.test(tx || '') ? 'rs' : /saving throw/i.test(tx || '') ? 'sv' : 'sp';
  // a varázslat sorának dobásai (TERV-fejlesztesek-2026-11.md); a telefonos lap és a DM csempéje is ebből dolgozik (r: a szabálykönyv varázslata, lehet üres).
  // A cantrip sebzése a karakterszinthez igazodik, a darabszám (×2) a név után, az Agonizing Blast bónusza a kockához; spell attack a támadó varázslatnál,
  // mentő (és cast.dc) a mentősnél; tip: a sebzéstípus(ok) az ikonhoz, dt: a dobás típusa
  function varazsDobasok(s, sp, r) {
    const tx = r?.tx || '', lvl = level(s), cast = spellCastOf(s, sp);
    let kocka = diceOf(tx);
    const szintes = kocka && !sp.level ? cantripKocka(tx, lvl) : '';
    if (szintes) kocka = kocka.replace(/^\d*d\d+/i, szintes);
    // a kocka állandó bónuszai (TERV-fejlesztesek-2026-11-21.md, 2. lépés): a leírás „+ your spellcasting ability modifier”-e és a feature-ök; a 0 nem látszik
    const bon = kocka ? spellBonuszok(s, sp, r).filter(b => b.v) : [], ossz = bon.reduce((t, b) => t + b.v, 0);
    if (ossz) kocka += sgn(ossz);
    const gyogy = !!kocka && spellGyogyit(tx), tip = kocka && !gyogy ? spellSebzesTipus(tx) : [];
    return {kocka, bon, gyogy, tip, dt: tip.length === 1 ? tip[0] : dmgType(tx), darab: sp.level ? 1 : cantripDarab(tx, lvl), cast,
      atk: !!cast && (!!r?.atk || /\bspell attack\b/i.test(tx)), mento: cast ? spellSave(tx) : ''};
  }
  // támadás akciónként (Extra Attack, nem halmozódik); kézi lapon 1
  const attacksPerAction = s => s.auto ? s.cache?.atk || 1 : 1;
  // ---------- valós támadások (a felhasználó kérése és döntése, 2026-12-03; docs/mukodes.md „⚔ Csak valós támadás”) ----------
  // A Harc fülön és a DM statblokkjában csak olyan támadás van, ami ténylegesen a karakternél van. A számolt (auto) sor a felszerelt
  // fegyverből jön, az mindig valós. A saját / átvett sor forrása: természetes fegyver, egy tárgy a felszerelésben (a név illik rá),
  // vagy egy varázslat a lapon (azonos név). A tárgy nélküli, varázslat nélküli sor törlődik (tamadasTisztitas), a le nem vett
  // fegyveré megmarad, csak nem látszik (tamadasLathato). Csak a gazdás (játékos) lapra vonatkozik: az NPC lapja a statblokkból jön, tárgyak nélkül.
  const PUSZTAKEZ_RE = /\b(unarmed strike|natural weapons?|hoof|ram|fists|breath weapon)\b/i;  // a termeszetesFegyver mellé
  const tamNev = x => String(x || '').toLowerCase().replace(/[+\-−]\s*\d+/g, ' ').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  // a név szavai egyes számban (Javelins → javelin, Missiles → missile); a töltelékszavak nélkül
  const TOLTELEK = new Set(['of', 'the', 'a', 'an']);
  const tamSzavak = x => tamNev(x).split(' ').filter(w => w && !TOLTELEK.has(w)).map(w => w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
  // a tárgy neve és a támadás neve: az egyik szavai mind benne vannak a másikban, sorrendtől függetlenül
  // („+1 Longsword” ↔ „Longsword”, „Sting (Shortsword)” ↔ „Shortsword”, „Crossbow, Light” ↔ „Light Crossbow”, „Javelins” ↔ „Javelin”, „Wand of Magic Missiles” ↔ „Magic Missile”)
  const targyIllik = (atk, item) => {
    const a = tamSzavak(atk), b = tamSzavak(item);
    if (!a.length || !b.length || a.join('').length < 3 || b.join('').length < 3) return false;
    const benne = (x, y) => x.every(w => y.includes(w));
    return benne(a, b) || benne(b, a);
  };
  // varázslat / képesség: a támadás neve a zárójeles rész nélkül pontosan ez („Eldritch Blast (2 beams)” ↔ „Eldritch Blast”; a „Light” nem ad „Light Hammert”)
  const nevEgyezik = (atk, nev) => { const a = tamSzavak(String(atk || '').replace(/\([^)]*\)/g, ' ')).join(' '), b = tamSzavak(nev).join(' '); return !!a && a === b; };
  const tamadasSzabaly = s => !!s.owner;
  // 'auto' | 'homebrew' (a Harc fülön felvett, sajat) | 'felszerelt' | 'varazslat' | 'kepesseg' (a lap egy jellemzője, pl. Breath Weapon) | 'nincsFelszerelve' (a tárgy megvan, de nincs felszerelve)
  // | 'termeszetes' | '' (semmi nem tartozik hozzá). A tárgy előbb számít, mint a név („Sting (Shortsword)” a kardé, nem természetes fegyver).
  function tamadasForras(s, a) {
    if (a.auto) return 'auto';
    if (a.sajat) return 'homebrew';
    const t = (s.inventory || []).filter(i => targyIllik(a.name, i.name));
    if (t.some(i => i.equipped)) return 'felszerelt';
    if ((s.spells || []).some(x => nevEgyezik(a.name, x.name))) return 'varazslat';
    if ((s.features || []).some(x => nevEgyezik(a.name, x.name))) return 'kepesseg';
    if (t.length) return 'nincsFelszerelve';
    return termeszetesFegyver(a.name) || PUSZTAKEZ_RE.test(a.name) ? 'termeszetes' : '';
  }
  const tamadasLathato = (s, a) => !tamadasSzabaly(s) || !['', 'nincsFelszerelve'].includes(tamadasForras(s, a));
  // a Harc fülön (és a DM Screenen) látszó támadás: a karakternél van, és nem vették le onnan (harcKi)
  const harcLatszik = (s, a) => !a.harcKi && tamadasLathato(s, a);
  const harcTamadasok = s => s.attacks.filter(a => harcLatszik(s, a));
  // a „levéve a Harc fülről” jel név szerint marad meg az újraépített / újra mentett támadásokon (a homebrew soron nincs ilyen);
  // azonos nevűeknél (két Dagger) a név hányadik előfordulása szerint, így az egyik levétele a másikat nem rejti el
  const harcKiMarad = (old, list) => {
    const szamlalo = () => { const db = {}; return a => { const k = '|' + a.name.trim().toLowerCase(); db[k] = (db[k] || 0) + 1; return k + '|' + db[k]; }; };
    const regi = szamlalo(), uj = szamlalo(), ki = new Set();
    for (const a of old) if (!a.sajat) { const k = regi(a); if (a.harcKi) ki.add(k); }
    return list.map(a => { if (a.sajat) return a; const {harcKi, ...x} = a; return ki.has(uj(x)) ? {...x, harcKi: true} : x; });
  };
  // a lap támadásai a fantom sorok nélkül; null, ha nincs mit törölni
  const tamadasTisztitas = s => { if (!tamadasSzabaly(s)) return null; const k = s.attacks.filter(a => tamadasForras(s, a) !== ''); return k.length === s.attacks.length ? null : k; };
  // a támadáshoz tartozó tárgy a felszerelésben: felszerelt pontos név, felszerelt illő név, végül bármely illő; homebrew sornál nincs
  function tamadasTargy(s, a) {
    if (a.sajat) return null;
    const inv = s.inventory || [], nev = String(a.name || '').trim().toLowerCase();
    return inv.find(i => i.equipped && String(i.name).trim().toLowerCase() === nev) || inv.find(i => i.equipped && targyIllik(a.name, i.name)) || inv.find(i => targyIllik(a.name, i.name)) || null;
  }
  const tamTargySzabaly = (it, rb) => it && rb?.items && rb.baseItems && rb.variants ? byRef(allItems(rb), it.ref, it.name) || null : null;
  const tamVarazslat = (s, a) => (s.spells || []).find(x => nevEgyezik(a.name, x.name));
  // a támadás leírása a Harc fülön: {sor: a tárgy / varázslat adatsora, tx: leírás, jegyzet: a tárgy / varázslat jegyzete a lapon}; a forrás sorrendje, mint a tamadasForras-nál
  function tamadasLeiras(s, a, rb = null) {
    const ki = (sor = '', tx = '', jegyzet = '') => ({sor, tx, jegyzet});
    if (a.sajat && !a.auto) return ki('', a.desc || '');
    const forras = tamadasForras(s, a), it = ['auto', 'felszerelt', 'nincsFelszerelve'].includes(forras) ? tamadasTargy(s, a) : null;
    if (it) { const r = tamTargySzabaly(it, rb); return ki(r ? itemLine(r) : '', r?.tx || '', it.note || ''); }
    const sp = tamVarazslat(s, a);
    if (sp) { const r = rb?.spells ? byRef(rb.spells, sp.ref, sp.name) : null; return ki(r ? spellLine(r) : '', r?.tx || '', sp.note || ''); }
    return ki('', (s.features || []).find(x => nevEgyezik(a.name, x.name))?.text || '');
  }
  // opcionális sebzés egy támadáshoz (külön gomb): [{kocka, dt, szoveg: a mondat, ahonnan jött}], legfeljebb 4, kocka + típus szerint egyedi.
  // Homebrew sornál a plusz mezőből (vesszővel több), tárgynál (csak fegyver) a tárgy leírásának „NdN [típus] damage” alakjaiból;
  // a „Note:” kezdetű bekezdés (SRD-megjegyzés) kockái nem számítanak
  const PLUSZ_KOCKA_RE = /\d*d\d+(?:\s*[+−-]\s*\d+(?!\s*d))?/i;
  const PLUSZ_SEBZES_RE = new RegExp(`(${PLUSZ_KOCKA_RE.source})\\s+(?:(${DMG_TYPES.join('|')})\\s+)?damage\\b(\\s+of the weapon['’]s type)?`, 'gi');
  function tamadasPluszok(s, a, rb = null) {
    const out = [];
    const add = (kocka, dt, szoveg) => { const k = kocka.replace(/\s/g, '').replace('−', '-'); if (out.length < 4 && !out.some(x => x.kocka === k && x.dt === dt)) out.push({kocka: k, dt, szoveg}); };
    if (a.sajat && !a.auto) {
      for (const r of String(a.plusz || '').split(/,|\+(?=\s*\d*d\d)/i)) { const m = r.match(PLUSZ_KOCKA_RE); if (m) add(m[0], dmgType(r), r.trim()); }
      return out;
    }
    const r = tamTargySzabaly(tamadasTargy(s, a), rb);
    if (!r || !(['M', 'R'].includes(r.tc) || r.dmg)) return out;
    for (const mondat of String(r.tx || '').replace(/\bNote:[^\n]*/g, '').split(/\n+|(?<=[.!?])\s+/))
      for (const m of mondat.matchAll(PLUSZ_SEBZES_RE)) add(m[1], m[3] ? dmgType(a.dmg) : (m[2] || '').toLowerCase(), mondat.trim());
    return out;
  }
  const classLabel = s => s.classes.filter(c => c.name).map(c => `${c.name} ${c.level}${c.subclass ? ' (' + c.subclass + ')' : ''}`).join(' / ');
  function hitDice(s) {
    const out = {};
    for (const c of s.classes) out[c.hitDie] = (out[c.hitDie] || 0) + c.level;
    return Object.entries(out).map(([die, max]) => ({die: +die, max, used: Math.min(max, s.hitDiceUsed[die] || 0)})).sort((a, b) => b.die - a.die);
  }
  const attuned = s => s.inventory.filter(i => i.attuned).length;
  // testhelyek: a DMG 2014 „Wearing and Wielding Items” része (páncél, fejfedő, köpeny, lábbeli, kesztyű, karvédő: egyszerre egy) + pajzs;
  // a nyakék, az öv (1) és a gyűrű (2) a felhasználó döntése (2026-11-30), nem a DMG-é.
  // Páncél / pajzs / gyűrű a szabálykönyvi típuskódból, a többi (wondrous item) a nevéből; amit nem ismer fel, arra nincs korlát.
  // A telefonos lap és a DM Screen is ezt kérdezi, hogy a kettő ugyanazt mutassa.
  const HELYEK = [
    {k: 'pancel', nev: 'páncél', max: 1, tc: ['LA', 'MA', 'HA'], re: /\b(armor|mail|plate|breastplate|hide)\b/i},
    {k: 'pajzs', nev: 'pajzs', max: 1, tc: ['S'], re: /\bshield\b/i},
    {k: 'gyuru', nev: 'gyűrű', max: 2, tc: ['RG'], re: /\bring\b/i},
    {k: 'kopeny', nev: 'köpeny', max: 1, re: /\b(cloak|cape|mantle)\b/i},
    {k: 'fej', nev: 'fejfedő', max: 1, re: /\b(helm|helmet|hat|circlet|headband|crown|diadem|cap)\b/i},
    {k: 'lab', nev: 'lábbeli', max: 1, re: /\b(boots|slippers|sandals|shoes)\b/i},
    {k: 'kez', nev: 'kesztyű', max: 1, re: /\b(gloves|gauntlets)\b/i},
    {k: 'kar', nev: 'karvédő', max: 1, re: /\bbracers\b/i},
    {k: 'nyak', nev: 'nyakék', max: 1, re: /\b(amulet|necklace|periapt|medallion)\b/i},
    {k: 'ov', nev: 'öv', max: 1, re: /\b(belt|girdle)\b/i}
  ];
  // SCF: arcane focus / holy symbol (Amulet, Emblem) – nem nyakék
  const NINCS_HELY_TC = ['M', 'R', 'A', 'AF', 'P', 'SC', 'SCF', 'WD', 'RD', 'G', 'AT', 'INS', 'GS', 'T', 'TAH', 'TG', 'MNT', 'VEH', 'SHP', 'FD', 'TB', '$'];
  // a szóba jöhető helyek: a típuskódból egy (vagy semmi), különben a névből akár több (pl. „Shield … Amulet”)
  function helyJeloltek(it, r = null) {
    const tc = r?.tc || '';
    const h = tc && HELYEK.find(x => x.tc?.includes(tc));
    if (h) return [h];
    if (NINCS_HELY_TC.includes(tc)) return [];  // fegyver, lőszer, ital, tekercs, pálca…; más (vagy hiányzó) kódnál a név dönt
    const n = String(r?.n || it?.name || ''), m = HELYEK.filter(x => x.re.test(n));
    return m[0]?.k === 'pancel' ? [m[0]] : m;  // a Ring Mail / Plate páncél, nem kétes
  }
  // a tárgy helye: {k, nev, max} vagy null; a játékos választása (it.hely) dönt, különben az első jelölt.
  // r = a szabálykönyvi tárgy (ha van): a típuskódja előbb dönt, mint a név
  function targyHely(it, r = null) {
    if (it?.hely) return it.hely === '-' ? null : HELYEK.find(x => x.k === it.hely) || null;
    return helyJeloltek(it, r)[0] || null;
  }
  // ❗ a lapon: a neve több helyre utal, és a játékos még nem választott
  const helyKetes = (it, r = null) => !it?.hely && helyJeloltek(it, r).length > 1;
  const helyOf = (it, rb) => targyHely(it, rb ? byRef(allItems(rb), it.ref, it.name) : null);
  // ha az i. tárgyat felszereli: a vele egy helyen viselt többi tárgy indexe, ha a hely így túltelne (különben üres)
  function helyUtkozes(s, rb, i) {
    const h = helyOf(s.inventory[i], rb);
    if (!h) return {hely: null, utk: []};
    const tobbi = s.inventory.map((it, k) => [it, k]).filter(([it, k]) => k !== i && it.equipped && helyOf(it, rb)?.k === h.k).map(([, k]) => k);
    return {hely: h, utk: tobbi.length >= h.max ? tobbi : []};
  }
  // a túltelt helyek a mostani állapotban: [{hely, targyak: [név]}] – a ⚠ sorhoz (lap) és a DM kártyájához
  function helyTultelt(s, rb) {
    const by = {};
    for (const it of s.inventory) if (it.equipped) { const h = helyOf(it, rb); if (h) (by[h.k] = by[h.k] || {hely: h, targyak: []}).targyak.push(it.name); }
    return Object.values(by).filter(x => x.targyak.length > x.hely.max);
  }
  const helyTulteltSzoveg = (s, rb) => helyTultelt(s, rb).map(x => `${x.targyak.length} ${x.hely.nev} (${x.targyak.join(', ')}; legfeljebb ${x.hely.max})`).join(' · ');
  const hpStatus = (cur, max) => cur <= 0 ? 'down' : cur <= max / 2 ? 'bloodied' : cur < max ? 'hurt' : 'healthy';

  // PHB 2014 spell slot tábla (full caster / multiclass caster level szerint) és Warlock Pact Magic
  const SLOTS = [[], [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
    [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
  const PACT = l => l < 1 ? null : {max: l === 1 ? 1 : l <= 10 ? 2 : l <= 16 ? 3 : 4, level: Math.min(5, Math.ceil(l / 2))};
  // caster level: egy osztálynál a saját táblája (half: 2. szinttől felfelé kerekítve, third: 3. szinttől), multiclassnál a PHB szerint lefelé (Artificer felfelé)
  function slotsFor(classes) {
    const casters = classes.map(c => {
      const cl = CLASSES[findClass(c.name)] || {};
      const type = THIRD_CASTERS.test(String(c.subclass || '').trim()) ? 'third' : cl.caster;
      return {type, level: c.level};
    }).filter(c => c.type && c.type !== 'pact');
    const single = casters.length === 1;
    const cl = casters.reduce((t, c) => t + (c.type === 'full' ? c.level : c.type === 'artificer' ? Math.ceil(c.level / 2)
      : c.type === 'half' ? (single ? (c.level < 2 ? 0 : Math.ceil(c.level / 2)) : Math.floor(c.level / 2))
      : (single ? (c.level < 3 ? 0 : Math.ceil(c.level / 3)) : Math.floor(c.level / 3))), 0);
    const row = SLOTS[Math.min(20, cl)] || [];
    const wl = classes.filter(c => findClass(c.name) === 'Warlock').reduce((t, c) => t + c.level, 0);
    return {slots: Array.from({length: 9}, (_, i) => row[i] || 0), pact: PACT(wl) || {level: 0, max: 0}};
  }

  // a legmagasabb tanulható spellszint az osztály egyedüli táblája szerint (multiclassnál is: nem a közös slot tábla számít)
  function maxSpellLevel(type, lvl) {
    if (type === 'pact') return Math.min(5, Math.ceil(lvl / 2));
    const cl = type === 'full' ? lvl : type === 'artificer' ? Math.ceil(lvl / 2) : type === 'half' ? (lvl < 2 ? 0 : Math.ceil(lvl / 2)) : type === 'third' ? (lvl < 3 ? 0 : Math.ceil(lvl / 3)) : 0;
    return (SLOTS[Math.min(20, cl)] || []).length;
  }
  // kitől tanul: az osztály listája, ez alól kivétel az EK / AT (a wizard listája, iskolához kötve, a 3/8/14/20. szinten egy-egy szabad hely)
  // és a Bard (Magical Secrets: 10/14/18. szinten 2-2 bármely listáról, a known számába beleszámít; Lore 6.: 2, a known számán felül)
  const BOOK_CLASS = 'Wizard', SUB_SPELLS = {
    'Eldritch Knight': {list: 'Wizard', schools: ['abjuration', 'evocation'], free: [3, 8, 14, 20]},
    'Arcane Trickster': {list: 'Wizard', schools: ['enchantment', 'illusion'], free: [3, 8, 14, 20]}
  };
  function spellRule(cls, lvl, sub) {
    const x = sub && SUB_SPELLS[sub.short];
    if (x) return {list: x.list, schools: x.schools, off: x.free.filter(l => l <= lvl).length, extra: 0};
    if (cls === 'Bard') { const lore = sub?.short === 'Lore' && lvl >= 6 ? 2 : 0; return {list: cls, off: 2 * [10, 14, 18].filter(l => l <= lvl).length + lore, offAny: true, extra: lore}; }
    return {list: sub?.caster ? null : cls, off: 0, extra: 0};   // saját (homebrew) varázsló alosztálynál nincs lista
  }
  // egy varázslat egy választási helyre: 'list' = a rendes listáról, 'off' = csak kivételként, '' = nem tanulható
  function spellFit(sp, kind, k) {
    const l = num(sp.l), inList = !k.list || (sp.cl || []).includes(k.list) || (!!k.tce && (sp.clt || []).includes(k.list)) || (k.lists || []).some(x => (sp.cl || []).includes(x)) || (k.expanded || []).includes(String(sp.n).toLowerCase());
    if (kind === 'cantrips') return l === 0 && inList ? 'list' : '';
    if (l === 0) return kind === 'known' && k.offAny && k.off ? 'off' : '';
    if (l > k.max) return '';
    if (inList && (!k.schools || k.schools.includes(sp.sc))) return 'list';
    return k.off && (k.offAny || inList) ? 'off' : '';
  }

  // varázslat-választás egy jellemzőből (High Elf, Pact of the Tome…): a megadott lista (ha nincs: bármelyik) és szint
  // from: {list?: osztály, l: szint, ri?: ritual, sch?: ['divination', …] iskolák, atk?: támadó varázslat} (a feat-választók: szabalykonyv.js spellFilter)
  const spellChooseFit = (sp, from) => (!from?.list || (sp.cl || []).includes(from.list)) && num(sp.l) === num(from?.l) && (!from?.ri || !!sp.ri)
    && (!Array.isArray(from?.sch) || !from.sch.length || from.sch.includes(String(sp.sc || '').toLowerCase())) && (!from?.atk || !!sp.atk);

  // ---------- szabálymotor (2. fázis): a lap felépítéséből (build) és a kézi felülírásokból (ov) számol ----------
  // A szabálykönyv elemei (faj, alfaj, háttér, feat, optional feature) hatáslistát (fx) hordoznak, az osztály-feature-ökét a FEATURE_FX adja.
  // Egy hatás egy objektum, pl.
  //   {ab: {dex: 2}}  {abChoose: {from, n, amt}}  {abSet: {str: 19}}  {save: ['dex']}  {saveChoose: {from, n}}  {saveAll: true}  {saveBonus: {ab: 'cha', min: 1}}
  //   {skill: {stealth: 1}}  {skillChoose: {from: [...] | 'any', n}}  {expertise: {n}}  {jack: true}  {remarkable: true}  {passive: {perception: 5}}
  //   {armor: [...]} {weapon: [...]} {tool: [...]} {lang: [...]}  {toolChoose / langChoose: {from?, n}}  {dv: 60}  {resist: [...]}
  //   {hpPerLevel: 1}  {hpPerClassLevel: 1}  {init: 5}  {speed: {v: 10 | 'col:Oszlop', if: 'noHeavy' | 'noArmor'}}  {heavyOk: true}
  //   {acBase: {base: 10, add: ['dex', 'con'], noShield}}  {acBonus: 1} (páncélban)  {mamCap: 3}  {rangedAtk: 2}  {duelDmg: 2}  {martialArts: true}
  //   {res: {n, max: szám | 'col:Oszlop' | 'mod:cha' | 'lvl' | 'lvl*5' | 'pb' | {lv: {szint: érték}}, add, min, reset, shortAt}}
  //   {spells: [{t: prepared|known|innate|expanded, lvl, sp: [...]}], ab}  {spellChoose: {from: {list?: 'Wizard', l: 0, ri?: true, sch?: ['divination'], atk?: true}, n, label?}}  {spellList: ['Cleric']}  {pickChoose: {label, from?, n?, then?: {érték: [hatások]}, weapon?}}  {optChoose: {label, from: [featureType], n}}  {feat: {n}}  {todo: 'szöveg'} (✋ nem automatizálható)
  // A választást kérő hatások kulcsa: '<forrás>:<fajta>' (pl. 'race:ability', 'Rogue:1:skills', 'Rogue:6:expertise', 'Fighter:4:asi',
  // 'feat:Alert|PHB:skills', 'Fighter:opt:Fighting Style'); az érték a build.ch-ban van. Ha egy kulcs már foglalt, számot kap (…:skills2).
  const refName = r => String(r || '').split('|')[0];
  const skillKey = k => String(k || '').trim().toLowerCase().replace(/\s+/g, '-');
  function rbFind(list, ref) {
    if (!ref || !Array.isArray(list)) return null;
    const [n, s] = String(ref).split('|');
    return list.find(x => x.n === n && (!s || x.s === s)) || list.find(x => String(x.n).toLowerCase() === n.toLowerCase()) || null;
  }
  function classInfo(name, rb) {
    const b = CLASSES[name] || {}, r = (rb?.classes || []).find(c => c.n === name) || null;
    return {r, hd: DICE.includes(r?.hd) ? r.hd : b.hd || 8, saves: r?.saves || b.saves || [], subLvl: r?.subLvl || b.subLvl || 3,
      asi: [...new Set([...(r?.asi || ASI_LEVELS), ...(r?.asi ? [] : b.asi || [])])].sort((x, y) => x - y),
      caster: r ? r.caster || '' : b.caster || '', ab: r ? r.ab || '' : b.ab || ''};
  }
  function subclassOf(b, cls, rb) {
    const ref = b.sub[cls];
    if (!ref) return null;
    const [n, s] = String(ref).split('|');
    return (rb?.subclasses || []).find(x => x.cls === cls && (x.short === n || x.n === n) && (!s || x.s === s)) || null;
  }
  // osztályösszesítő a szintek sorrendjéből (a meglévő kód a classes mezőt használja)
  function buildClasses(b, rb) {
    const out = [];
    for (const l of b.levels) {
      let c = out.find(x => x.name === l.c);
      if (!c) out.push(c = {name: l.c, subclass: refName(b.sub[l.c]), level: 0, hitDie: classInfo(l.c, rb).hd});
      c.level++;
    }
    return out;
  }
  const CHOICE_KIND = {abChoose: 'ability', skillChoose: 'skills', expertise: 'expertise', feat: 'feat', saveChoose: 'saves', langChoose: 'lang', toolChoose: 'tool', spellChoose: 'spell', pickChoose: 'pick', optChoose: 'opt'};
  const {FX_LABEL = {}} = ADAT;  // a választások magyar címkéje (sheet-adat.js)

  // a Circle of the Land varázslatai (LAND_SPELLS) és a kézi hatástábla (FEATURE_FX; kulcsai: 'Osztály|Feature', 'Osztály|Alosztály|Feature', 'race|…', 'feat|…', 'opt|…'): sheet-adat.js
  const {LAND_SPELLS = {}, FEATURE_FX = {}} = ADAT;

  const {RB_FX_OFF = {}} = ADAT;  // a szabálykönyv hatásai, amelyeket a FEATURE_FX vált ki (sheet-adat.js)
  // ---------- TCE opcionális osztály-feature-ök (TERV-featek-tce.md 4. lépés) ----------
  // A szabálykönyvben az osztály feats[] / features[] elemén opt: true. Mindegyik egy igen / nem választás ('Osztály:tce:Név'), a játékos dönt (nincs kampánykapcsoló).
  // TCE_CSERE: a PHB-feature kimarad, ha a felsorolt TCE-változatok mind el vannak fogadva ('*' = bármely alosztály). TCE_KOVET: nincs külön választás, a szülővel jár.
  // Vigyázat: a kimaradó PHB-feature hatásai sem kerülnek be; ha egyszer választásos PHB-feature (FEATURE_FX) kerül ide, a vele azonos előtagú (Osztály:szint) választások számozása (keyOf) eltolódhat.
  const {TCE_LISTA = '', TCE_CSERE = {}, TCE_KOVET = {}, TCE_FX = {}} = ADAT;  // a TCE-táblák (sheet-adat.js)
  const tceKey = (cls, n) => `${cls}:tce:${n}`;
  // az érték szöveg ('igen' / 'nem') vagy egyelemű lista (a választó-modul így is írhatja)
  const tceErtek = v => Array.isArray(v) ? v[0] : v;
  const tceIgen = (b, cls, n) => tceErtek(b?.ch?.[tceKey(cls, n)]) === 'igen';
  // a PHB-feature-t kiváltja-e egy elfogadott TCE-változat (sb: alosztály rövid neve vagy '')
  const tceKivaltja = (b, cls, sb, n) => { const l = TCE_CSERE[sb ? `${cls}|${sb}|${n}` : `${cls}|${n}`] || (sb ? TCE_CSERE[`${cls}|*|${n}`] : null); return !!l && l.every(t => tceIgen(b, cls, t)); };
  // egy varázslat rajta van-e az osztály listáján (a XGE-é benne a cl-ben; a TCE bővített listája csak elfogadva)
  const spellOnList = (sp, cls, tce) => (sp?.cl || []).includes(cls) || (!!tce && (sp?.clt || []).includes(cls));
  // a választóban a forrás jelölése: „XGE” (a XGE osztálylistájáról), „TCE” (a bővített listáról) – a felhasználó kérése, 2026-11-09
  const listaJel = (sp, cls) => !cls ? '' : (sp?.clx || []).includes(cls) ? 'XGE' : !(sp?.cl || []).includes(cls) && (sp?.clt || []).includes(cls) ? 'TCE' : '';
  const rbFx = (kulcs, list) => RB_FX_OFF[kulcs] === 'all' ? [] : RB_FX_OFF[kulcs] === 'todo' ? (list || []).filter(f => !/varázslat választása/.test(f?.todo || '')) : list || [];
  // class table oszlop értéke az adott osztályszinten (pl. Ki Points, Martial Arts 1d6, Unarmored Movement +10)
  function colOf(cols, label, lvl) {
    const c = (cols || []).find(x => String(x.l).toLowerCase() === String(label).toLowerCase());
    return c ? c.v?.[lvl - 1] : undefined;
  }
  // erőforrás-maximum / érték: szám, 'col:Oszlop', 'mod:cha', 'lvl', 'lvl*5', 'pb', {lv: {szint: érték}}
  function evalMax(x, ctx) {
    if (typeof x === 'number') return x;
    if (isObj(x) && isObj(x.lv)) return Object.entries(x.lv).filter(([l]) => +l <= ctx.lvl).reduce((t, [, v]) => num(v), 0);
    const t = String(x || '');
    if (t.startsWith('col:')) { const v = colOf(ctx.cols, t.slice(4), ctx.lvl); return typeof v === 'number' ? v : /unlimited/i.test(v) ? 99 : num(parseInt(v)); }
    if (t.startsWith('mod:')) return ctx.mods[t.slice(4)] || 0;
    if (t === 'lvl') return ctx.lvl;
    if (t === 'pb') return ctx.pb;
    const m = t.match(/^lvl\*(\d+)$/);
    return m ? ctx.lvl * +m[1] : 0;
  }
  // bekészíthető varázslatok száma (pl. 'lvl+wis', 'lvl/2+cha'), legalább 1
  function prepCount(expr, lvl, mods) {
    if (!expr) return 0;
    let t = 0;
    for (const term of String(expr).split('+')) {
      const m = term.match(/^lvl(?:\/(\d+))?$/);
      t += m ? (m[1] ? Math.floor(lvl / +m[1]) : lvl) : ABIL.includes(term) ? mods[term] : num(term);
    }
    return Math.max(1, t);
  }
  const ARMOR_TC = ['LA', 'MA', 'HA'];
  // fegyver-jártasság: wprof = kisbetűs jártasságok ('martial weapons', 'longswords'…), r = a szabálykönyvi tárgy (wc = simple / martial)
  const fegyverJartas = (wprof, r, name) => wprof.some(p => (r.wc && (p === r.wc || p === r.wc + ' weapons')) || (p.length > 3 && String(name).toLowerCase().includes(p.replace(/s$/, ''))));
  const uniqCI = list => { const seen = new Set(); return list.map(x => String(x).trim()).filter(x => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())); };

  // ---------- a Sheet.calc lépései: mindegyik a közös ctx-et olvassa és bővíti; a sorrendjük (CALC_LEPESEK) számít ----------
  // Ha egy választás kulcsa már foglalt, számot kap (…:skills2). A lapon ezek alatt a kulcsok alatt vannak a játékos választásai, ezért a hatások felvételi sorrendje nem változhat.
  const keyOf = (ctx, base) => { let k = base, i = 2; while (ctx.choices.some(c => c.key === k)) k = base + i++; return k; };
  // egy forrás hatásai; a választást kérők kulcsot kapnak, és bekerülnek a választási helyek közé (kor: melyik osztály, hányadik szint)
  function addFx(ctx, list, src, prefix, kor = {}, depth = 0) {
    const {b, choices, fxs} = ctx;
    for (const fx of Array.isArray(list) ? list : []) {
      if (!isObj(fx)) continue;
      const rec = {fx, src, ctx: kor, ch: {}};
      for (const [t, kind] of Object.entries(CHOICE_KIND)) {
        if (!fx[t]) continue;
        const o = isObj(fx[t]) ? fx[t] : {}, key = keyOf(ctx, `${prefix}:${kind}`);
        const c = {key, kind, src, n: Math.max(1, isObj(o.n) ? evalMax(o.n, {lvl: kor.lvl || 1}) : num(o.n, 1)), amt: num(o.amt, 1), from: o.from, value: b.ch[key], ...(o.label ? {label: o.label} : {}), ...(o.help ? {help: o.help} : {}), ...(kind === 'opt' ? {ctx: kor} : {})};
        choices.push(c); rec.ch[kind] = c;
        if (t === 'feat' && depth < 2) for (const ref of arr(b.ch[key], c.n)) featFx(ctx, ref, depth);
        // a választott lehetőség saját hatásai (pl. Circle of the Land: a terep varázslatai)
        if (t === 'pickChoose' && isObj(o.then)) for (const v of arr(b.ch[key], c.n)) if (typeof v === 'string' && Array.isArray(o.then[v])) addFx(ctx, o.then[v], src, `${prefix}:pick:${v}`, kor, depth + 1);
      }
      fxs.push(rec);
    }
  }
  function featFx(ctx, ref, depth) {
    const f = rbFind(ctx.rb?.feats, ref);
    if (!f) { if (ref) ctx.missing.push('Feat: ' + refName(ref)); return; }
    ctx.features.push({name: f.n, text: f.tx || '', src: 'Feat'});
    addFx(ctx, [...(f.fx || []), ...(FEATURE_FX['feat|' + f.n] || [])], 'Feat: ' + f.n, 'feat:' + ref, {}, depth + 1);
  }
  const traitFx = (ctx, traits, src, prefix) => (traits || []).forEach(t => {
    ctx.features.push({name: t.n, text: t.tx || '', src});
    if (FEATURE_FX['race|' + t.n]) addFx(ctx, FEATURE_FX['race|' + t.n], `${t.n} (${src})`, prefix);
  });
  // a képesség- és mentőválasztás lehetőségei (ha nincs megadva: mind)
  const listFrom = c => Array.isArray(c.from) ? c.from : ABIL;
  // számolt érték a kézi felülírással együtt
  const val = (ov, key, v, parts) => (key in ov && ov[key] !== v ? {v: ov[key], calc: v, ov: true, parts} : {v, calc: v, ov: false, parts});
  const sum = parts => parts.reduce((t, p) => t + p.v, 0);
  function calcKezdet(s, rb) {
    const b = s.build || normBuild({}), L = Math.max(1, Math.min(20, b.levels.length));
    return {s, rb, b, ov: s.ov || {}, full: !!rb?.classes?.length, classes: buildClasses(b, rb), L, PB: Math.floor((L - 1) / 4) + 2, fxs: [], choices: [], missing: [], features: []};
  }
  function calcFaj(ctx) {
    const {b, rb, fxs, choices, features, missing} = ctx;
    // faj, alfaj, háttér
    const race = rbFind(rb?.races, b.race);
    const subrace = rbFind((rb?.subraces || []).filter(x => !race || x.race === race.n), b.subrace);
    const bg = rbFind(rb?.backgrounds, b.background);
    if (b.race && rb && !race) missing.push('Faj: ' + refName(b.race));
    if (b.subrace && rb && !subrace) missing.push('Alfaj: ' + refName(b.subrace));
    if (b.background && rb && !bg) missing.push('Háttér: ' + refName(b.background));
    // TCE Customizing Your Origin: a faji képességbónusz helyett a megadott áthelyezés; az alfaj felülírhatja a faj egyes hatásait (ow)
    const drop = new Set([...(b.origin ? ['ab', 'abChoose'] : []), ...(subrace?.ow || [])]);
    const keep = list => (list || []).filter(fx => !(isObj(fx) && Object.keys(fx).some(k => drop.has(k))));
    if (race) {
      if (race.subs) choices.push({key: 'race:subrace', kind: 'subrace', src: 'Faj: ' + race.n, n: 1, value: subrace ? b.subrace : ''});
      addFx(ctx, [...keep(race.fx), ...(FEATURE_FX['race|' + race.n] || [])], 'Faj: ' + race.n, 'race');
      traitFx(ctx, race.traits, 'Faj: ' + race.n, 'race');
    }
    const subFx = rbFx('subrace|' + subrace?.n, b.origin ? keep(subrace?.fx) : subrace?.fx);
    if (subrace) { addFx(ctx, subFx, 'Alfaj: ' + subrace.n, 'subrace'); traitFx(ctx, subrace.traits, 'Alfaj: ' + subrace.n, 'subrace'); }
    if (b.origin) fxs.push({fx: {ab: b.origin}, src: 'Faj (áthelyezett bónusz, TCE)', ctx: {}, ch: {}});
    if (bg) {
      addFx(ctx, bg.fx, 'Háttér: ' + bg.n, 'bg');
      if (bg.feature) features.push({name: bg.feature.n, text: bg.feature.tx || '', src: 'Háttér: ' + bg.n});
    }
    ctx.race = race;
    ctx.subrace = subrace;
  }
  function calcOsztalyok(ctx) {
    const {b, rb, classes, choices, fxs, features, missing} = ctx;
    // osztályok: az első osztály mentői és jártasságai, a többié a multiclass-jártasság; alosztály, ASI, feature-ök, optional feature-választások
    classes.forEach((c, idx) => {
      const ci = classInfo(c.name, rb), rc = ci.r, sub = subclassOf(b, c.name, rb), kor = {cls: c.name, lvl: c.level};
      if (idx === 0) {
        fxs.push({fx: {save: ci.saves}, src: c.name + ' (első osztály)', ctx: kor, ch: {}});
        addFx(ctx, rc?.fx, c.name + ' 1', c.name + ':1', kor);
      } else addFx(ctx, rc?.mc?.fx, c.name + ' (multiclass)', c.name + ':mc', kor);
      if (c.level >= ci.subLvl) choices.push({key: c.name + ':sub', kind: 'subclass', src: `${c.name} ${ci.subLvl}`, n: 1, value: b.sub[c.name] || ''});
      if (b.sub[c.name] && rb?.subclasses?.length && !sub) missing.push('Alosztály: ' + refName(b.sub[c.name]));
      for (const lv of ci.asi.filter(x => x <= c.level)) {
        const key = `${c.name}:${lv}:asi`, v = b.ch[key], src = `ASI (${c.name} ${lv})`;
        choices.push({key, kind: 'asi', src, n: 1, value: v});
        if (isObj(v) && typeof v.feat === 'string' && v.feat) featFx(ctx, v.feat, 0);
        else if (isObj(v)) { const inc = asiInc(v); if (inc) fxs.push({fx: {ab: inc}, src, ctx: kor, ch: {}}); }
      }
      const featText = (n, lvl, sb) => (rb?.features || []).find(x => x.cls === c.name && x.n === n && x.lvl === lvl && (sb ? x.sub === sb.short && x.ss === sb.s : !x.sub))?.tx || '';
      // TCE opcionális feature: igen / nem választás; elfogadva jellemző és hatás (a hatások kulcsa 'Osztály:tce:Név:…', így a meglévő kulcsok nem tolódnak el)
      const tceValaszt = (f, sb, text) => {
        const szulo = TCE_KOVET[`${c.name}|${f.n}`], key = tceKey(c.name, f.n);
        if (!szulo && !choices.some(x => x.key === key)) choices.push({key, kind: 'tce', src: `${f.n} (${sb || c.name} ${f.lvl}, TCE)`, n: 1, ctx: kor, value: b.ch[key] || ''});
        if (!tceIgen(b, c.name, szulo || f.n)) return;
        features.push({name: f.n, text, src: `${sb || c.name} ${f.lvl} (TCE)`});
        addFx(ctx, TCE_FX[`${c.name}|${f.n}|${f.lvl}`], `${f.n} (${c.name} ${f.lvl})`, `${key}:${f.lvl}`, kor);
      };
      for (const f of rc?.feats || []) {
        // az ASI-t a választás kezeli, az alosztály-helyőrzőt (pl. „Martial Archetype feature”) az alosztály feature-jei váltják ki
        if (f.lvl > c.level || f.n === 'Ability Score Improvement' || (f.sub && f.lvl > ci.subLvl)) continue;
        if (f.opt) { tceValaszt(f, '', featText(f.n, f.lvl)); continue; }
        if (tceKivaltja(b, c.name, '', f.n)) continue;
        features.push({name: f.n, text: featText(f.n, f.lvl), src: `${c.name} ${f.lvl}`});
        addFx(ctx, FEATURE_FX[`${c.name}|${f.n}`], `${f.n} (${c.name} ${f.lvl})`, `${c.name}:${f.lvl}`, kor);
      }
      // TCE bővített varázslatlista: osztályonként egy választás, ha a szabálykönyvben van ilyen varázslat (3-as formátum: spells[].clt)
      if ((rb?.spells || []).some(sp => (sp.clt || []).includes(c.name)))
        choices.push({key: tceKey(c.name, TCE_LISTA), kind: 'tce', src: `TCE bővített varázslatlista (${c.name})`, label: 'TCE bővített varázslatlista', n: 1, ctx: kor, value: b.ch[tceKey(c.name, TCE_LISTA)] || ''});
      if (sub) {
        addFx(ctx, rbFx(`${c.name}|${sub.short}`, sub.fx), sub.n, `${c.name}:${sub.short}`, kor);
        for (const f of (rb.features || []).filter(x => x.cls === c.name && x.sub === sub.short && x.ss === sub.s && x.lvl <= c.level)) {
          if (f.opt) { tceValaszt(f, sub.short, f.tx || ''); continue; }
          if (tceKivaltja(b, c.name, sub.short, f.n)) continue;
          features.push({name: f.n, text: f.tx || '', src: `${sub.short} ${f.lvl}`});
          // 'Osztály|*|Név': minden alosztály azonos nevű jellemzőjére (pl. a Paladin esküinek Channel Divinity-je)
          addFx(ctx, FEATURE_FX[`${c.name}|${sub.short}|${f.n}`] || FEATURE_FX[`${c.name}|*|${f.n}`],`${f.n} (${sub.short} ${f.lvl})`, `${c.name}:${f.lvl}`, kor);
        }
      }
      for (const [o, pre] of [...(rc?.opt || []).map(o => [o, c.name]), ...(sub?.opt || []).map(o => [o, c.name + ':' + sub.short])]) {
        const n = num(o.p?.[c.level - 1]);
        if (!n) continue;
        const key = `${pre}:opt:${o.n}`, ch = {key, kind: 'opt', src: `${o.n} (${c.name})`, n, from: o.t || [], ctx: kor, value: b.ch[key]};
        choices.push(ch);
      }
    });
  }
  function calcValasztasok(ctx) {
    const {rb, choices, features} = ctx;
    // választások ellenőrzése: csak az érvényes értékek számítanak; a választott optional feature-ök hatásai is itt kerülnek be
    for (let i = 0; i < choices.length; i++) {
      const c = choices[i];
      let ok = [];
      if (c.kind === 'ability' || c.kind === 'saves') ok = arr(c.value, 6).filter(a => listFrom(c).includes(a));
      else if (c.kind === 'skills') ok = arr(c.value, 18).map(skillKey).filter(k => SKILLS[k] && (c.from === 'any' || !Array.isArray(c.from) || c.from.map(skillKey).includes(k)));
      else if (c.kind === 'feat') ok = arr(c.value, 4).filter(x => typeof x === 'string' && x);
      else if (c.kind === 'asi') ok = isObj(c.value) && ((typeof c.value.feat === 'string' && c.value.feat) || asiInc(c.value)) ? [c.value] : [];
      else if (c.kind === 'subclass' || c.kind === 'subrace') ok = c.value ? [c.value] : [];
      else if (c.kind === 'expertise') ok = arr(c.value, 18).map(skillKey);   // a jártasság-feltételt a calcExpertise nézi
      else if (c.kind === 'lang' || c.kind === 'tool') {
        const from = Array.isArray(c.from) ? c.from.map(x => String(x).toLowerCase()) : null;
        ok = arr(c.value, 10).filter(x => typeof x === 'string' && x.trim() && (!from || from.includes(x.trim().toLowerCase())));
      } else if (c.kind === 'pick') {
        ok = arr(c.value, 10).filter(x => typeof x === 'string' && x.trim() && (!Array.isArray(c.from) || c.from.includes(x)));
      } else if (c.kind === 'spell') ok = arr(c.value, 10).filter(ref => { const sp = typeof ref === 'string' && rbFind(rb?.spells, ref); return sp && spellChooseFit(sp, c.from); });
      else if (c.kind === 'tce') ok = ['igen', 'nem'].includes(tceErtek(c.value)) ? [tceErtek(c.value)] : [];
      else if (c.kind === 'opt') {
        ok = arr(c.value, 30).filter(ref => { const o = rbFind(rb?.optfeatures, ref); return o && (o.t || []).some(t => c.from.includes(t)) && (!o.lv || o.lv <= c.ctx.lvl) && (c.ctx.cls || (!o.pre && !o.pact)); });
      }
      c.ok = [...new Set(ok.map(x => isObj(x) ? JSON.stringify(x) : x))].slice(0, c.n).map(x => c.kind === 'asi' && typeof x === 'string' ? JSON.parse(x) : x);
      if (c.kind === 'pick') for (const v of c.ok) features.push({name: `${c.label || c.src}: ${v}`, text: '', src: c.src});
      if (c.kind === 'opt') for (const ref of c.ok) {
        const o = rbFind(rb.optfeatures, ref);
        features.push({name: o.n, text: o.tx || '', src: c.src});
        addFx(ctx, [...rbFx('opt|' + o.n, o.fx), ...(FEATURE_FX['opt|' + o.n] || [])], o.n, 'opt:' + o.n, c.ctx);
      }
    }
  }
  function calcHatasok(ctx) {
    const {b, fxs} = ctx;
    // hatások összegyűjtése
    const abil = {};
    for (const a of ABIL) abil[a] = {base: b.base[a], parts: [{v: b.base[a], src: 'alapérték'}], set: null};
    const A = {saves: {}, skills: {}, expert: [], jack: null, remarkable: null, saveAll: null, saveBonus: [], hp: [], init: [], passive: {}, armor: [], weapon: [], tool: [], lang: [],
      dv: 0, resist: [], acBase: [], acBonus: [], speed: [], heavyOk: false, extra: 1, mamCap: 2, rangedAtk: 0, duelDmg: 0, martialArts: null, res: [], spells: [], lists: [], todo: []};
    for (const {fx, src, ctx: kor, ch} of fxs) {
      if (isObj(fx.ab)) for (const a of ABIL) if (num(fx.ab[a])) abil[a].parts.push({v: num(fx.ab[a]), src});
      if (ch.ability) for (const a of ch.ability.ok) abil[a].parts.push({v: ch.ability.amt, src});
      if (isObj(fx.abSet)) for (const a of ABIL) if (num(fx.abSet[a]) > (abil[a].set?.v || 0)) abil[a].set = {v: num(fx.abSet[a]), src};
      for (const a of [...arr(fx.save, 6), ...(ch.saves?.ok || [])]) if (ABIL.includes(a) && !A.saves[a]) A.saves[a] = src;
      if (isObj(fx.skill)) for (const [n, v] of Object.entries(fx.skill)) { const k = skillKey(n); if (SKILLS[k] && (!A.skills[k] || (v === 2 && A.skills[k].p < 2))) A.skills[k] = {p: v === 2 ? 2 : 1, src}; }
      if (ch.skills) for (const k of ch.skills.ok) if (!A.skills[k]) A.skills[k] = {p: 1, src};
      if (ch.expertise) A.expert.push(ch.expertise);
      if (fx.jack && !A.jack) A.jack = src;
      if (fx.remarkable && !A.remarkable) A.remarkable = src;
      if (fx.saveAll && !A.saveAll) A.saveAll = src;
      if (isObj(fx.saveBonus) && ABIL.includes(fx.saveBonus.ab)) A.saveBonus.push({...fx.saveBonus, src});
      if (num(fx.hpPerLevel)) A.hp.push({v: num(fx.hpPerLevel), src});
      if (num(fx.hpPerClassLevel) && kor.cls) A.hp.push({v: num(fx.hpPerClassLevel), src, cls: kor.cls});
      if (num(fx.init)) A.init.push({v: num(fx.init), src});
      if (isObj(fx.passive)) for (const [k, v] of Object.entries(fx.passive)) A.passive[k] = (A.passive[k] || 0) + num(v);
      for (const k of ['armor', 'weapon', 'tool', 'lang']) A[k].push(...arr(fx[k], 30).map(x => str(x, 80)));
      if (ch.tool) A.tool.push(...ch.tool.ok); if (ch.lang) A.lang.push(...ch.lang.ok);
      if (ch.pick && fx.pickChoose.weapon) A.weapon.push(...ch.pick.ok);
      if (Array.isArray(fx.spellList) && kor.cls) A.lists.push(...fx.spellList.map(l => ({l, cls: kor.cls})));
      if (num(fx.dv) > A.dv) A.dv = num(fx.dv);
      A.resist.push(...arr(fx.resist, 20).map(x => str(x, 40)));
      if (isObj(fx.acBase)) A.acBase.push({...fx.acBase, src});
      if (num(fx.acBonus)) A.acBonus.push({v: num(fx.acBonus), src});
      if (num(fx.extraAttack) > A.extra) A.extra = Math.min(4, num(fx.extraAttack));
      if (isObj(fx.speed)) A.speed.push({...fx.speed, src, ctx: kor});
      if (fx.heavyOk) A.heavyOk = true;
      if (num(fx.mamCap) > A.mamCap) A.mamCap = num(fx.mamCap);
      A.rangedAtk += num(fx.rangedAtk); A.duelDmg = Math.max(A.duelDmg, num(fx.duelDmg));
      if (fx.martialArts) A.martialArts = kor;
      if (isObj(fx.res) && fx.res.n) A.res.push({...fx.res, src, ctx: kor});
      if (Array.isArray(fx.spells)) A.spells.push(...fx.spells.filter(isObj).map(x => ({...x, ctx: kor})));
      if (ch.spell?.ok.length) A.spells.push({t: 'known', lvl: 1, sp: ch.spell.ok.map(refName), ctx: kor});
      // ✋ teendő: a forrás első teendőjének kulcsa a régi ('✋ ' + forrás, így a már kipipált megmarad); a többié a szöveggel bővül, hogy ne takarják el egymást; 200 karakterre vágva, mint a todoDone a Sheet.norm-ban
      if (fx.todo) {
        const text = `${src}: ${str(fx.todo, 300)}`, k = '✋ ' + src;
        if (!A.todo.some(t => t.text === text)) A.todo.push({key: str(A.todo.some(t => t.key === k) ? k + ' – ' + fx.todo : k, 200), text});
      }
    }
    ctx.abil = abil;
    ctx.A = A;
  }
  function calcExpertise(ctx) {
    const {A, choices, ov} = ctx;
    // expertise csak jártas skillre (mindegyik után, hogy a sorrend ne számítson); a csak kézi felülírásból (✎) jártas is az (kezi: a jártasság alapja a felülírás)
    for (const c of A.expert) {
      c.ok = c.ok.filter(k => A.skills[k] || ov['skill:' + k] >= 1);
      for (const k of c.ok) A.skills[k] = A.skills[k] ? {...A.skills[k], p: 2, src: A.skills[k].src + ' + expertise (' + c.src + ')'} : {p: 2, src: 'kézi jártasság + expertise (' + c.src + ')', kezi: true};
    }
    // a választás kész állapota: az expertise szűrése után dől el
    // (a fél ASI – 1 kiosztott pont – érvényes, de nincs kész: asiFel)
    for (const c of choices) c.done = (c.ok.length >= c.n && !asiFel(c)) || ((c.kind === 'ability' || c.kind === 'saves') && c.ok.length >= listFrom(c).length);
  }
  function calcFelszereles(ctx) {
    const {s, rb, full, abil, A} = ctx;
    // felszerelés: felszerelt tárgyak a szabálykönyvből (a saját, ismeretlen tárgyak nem számítanak); hangolást kérőnél csak hangolva
    const items = full ? allItems(rb) : [];
    const worn = s.inventory.filter(i => i.equipped).map(i => ({i, r: items.length ? byRef(items, i.ref, i.name) : null})).filter(x => x.r);
    const active = worn.filter(x => !x.r.att || x.i.attuned);
    for (const {i, r} of active) {
      if (isObj(r.abS)) for (const a of ABIL) if (num(r.abS[a]) > (abil[a].set?.v || 0)) abil[a].set = {v: num(r.abS[a]), src: i.name};
      if (num(r.bS)) A.saveBonus.push({flat: num(r.bS), src: i.name});
    }
    ctx.worn = worn;
  }
  function calcKepessegek(ctx) {
    const {ov, abil} = ctx;
    const abilities = {}, mods = {};
    for (const a of ABIL) {
      const x = abil[a], tot = sum(x.parts);
      let v = x.base > 20 ? tot : Math.min(20, tot);
      const parts = [...x.parts];
      if (v < tot) parts.push({v: v - tot, src: 'legfeljebb 20'});
      if (x.set && x.set.v > v) { parts.push({v: x.set.v - v, src: x.set.src + ` (legalább ${x.set.v})`}); v = x.set.v; }
      abilities[a] = val(ov, 'ab:' + a, v, parts);
      // tárgy (abSet) nélküli érték a multiclass-feltételhez (mcCheck); nem része a kimenet szövegének, mint a skillek pc-je
      Object.defineProperty(abilities[a], 'nat', {value: abilities[a].ov ? abilities[a].v : x.base > 20 ? tot : Math.min(20, tot)});
      mods[a] = mod(abilities[a].v);
    }
    ctx.abilities = abilities;
    ctx.mods = mods;
  }
  function calcMentokSkillek(ctx) {
    const {ov, PB, A, mods} = ctx;
    const jack = !!A.jack, half = Math.floor(PB / 2), halfUp = Math.ceil(PB / 2);
    const saves = {};
    for (const a of ABIL) {
      const pc = A.saves[a] || A.saveAll ? 1 : 0, p = 'save:' + a in ov ? ov['save:' + a] : pc;
      const parts = [{v: mods[a], src: a.toUpperCase() + '-módosító'}, ...(p ? [{v: PB, src: 'jártasság' + (pc ? ' – ' + (A.saves[a] || A.saveAll) : ' (kézi)')}] : []),
        ...A.saveBonus.map(x => ({v: x.ab ? Math.max(num(x.min, -99), mods[x.ab]) : x.flat, src: x.src}))];
      saves[a] = {prof: p, ov: p !== pc, v: sum(parts), parts};
    }
    const skills = {};
    for (const k of Object.keys(SKILLS)) {
      const a = SKILLS[k], ra = A.remarkable && ['str', 'dex', 'con'].includes(a);
      // a kézi jártasságra választott expertise a felülírást felülmúlja (a felülírás csak az alapja)
      const kezi = !!A.skills[k]?.kezi, pc = A.skills[k]?.p || (jack ? 0.5 : ra ? 0.5 : 0), p = kezi ? 2 : 'skill:' + k in ov ? ov['skill:' + k] : pc;
      const pv = p === 0.5 ? (ra && !('skill:' + k in ov) ? Math.max(halfUp, jack ? half : 0) : half) : p * PB;
      const label = p === 2 ? 'expertise' : p === 1 ? 'jártasság' : ra && pv === halfUp ? 'Remarkable Athlete' : 'Jack of All Trades';
      skills[k] = {prof: p, ov: p !== pc || kezi, v: mods[a] + pv,
        parts: [{v: mods[a], src: a.toUpperCase() + '-módosító'}, ...(p ? [{v: pv, src: label + (A.skills[k] && p === pc ? ' – ' + A.skills[k].src : '')}] : [])]};
    }
    // a felülírás nélküli jártasság a választóknak (nem része a kimenet szövegének: az aranyminta bájtra ugyanaz)
    for (const k of Object.keys(SKILLS)) Object.defineProperty(skills[k], 'pc', {value: A.skills[k]?.kezi ? 0 : A.skills[k]?.p || 0});
    const passive = Object.fromEntries(['perception', 'investigation', 'insight'].map(k => [k, 10 + skills[k].v + (A.passive[k] || 0)]));
    ctx.jack = jack;
    ctx.half = half;
    ctx.halfUp = halfUp;
    ctx.saves = saves;
    ctx.skills = skills;
    ctx.passive = passive;
  }
  function calcHp(ctx) {
    const {rb, b, ov, classes, A, mods, jack, half, halfUp} = ctx;
    // HP: az első szinten a hit die maximuma, utána a tárolt dobás vagy az átlag; + CON-módosító és szintenkénti bónuszok szintenként
    const hpParts = [];
    b.levels.forEach((l, i) => {
      const hd = classInfo(l.c, rb).hd;
      hpParts.push(i === 0 ? {v: hd, src: `${l.c} 1. szint (d${hd} maximum)`} : {v: l.hp ?? hd / 2 + 1, src: `${i + 1}. szint: ${l.c} ` + (l.hp == null ? `(d${hd} átlag)` : '(dobott / kézi)')});
    });
    if (b.levels.length) hpParts.push({v: mods.con * b.levels.length, src: `CON-módosító × ${b.levels.length}`});
    for (const x of A.hp) { const n = x.cls ? classes.find(c => c.name === x.cls)?.level || 0 : b.levels.length; hpParts.push({v: x.v * n, src: `${x.src} (${x.v} × ${n})`}); }
    const hpMax = val(ov, 'hpMax', Math.max(1, sum(hpParts)), hpParts);
    // Initiative: DEX + Remarkable Athlete vagy Jack of All Trades + hatások
    const initParts = [{v: mods.dex, src: 'DEX-módosító'}, ...(A.remarkable && !jack ? [{v: halfUp, src: 'Remarkable Athlete'}] : jack ? [{v: Math.max(half, A.remarkable ? halfUp : 0), src: 'Jack of All Trades'}] : []), ...A.init];
    const init = val(ov, 'init', sum(initParts), initParts);
    ctx.hpMax = hpMax;
    ctx.init = init;
  }
  function calcAc(ctx) {
    const {ov, A, mods, worn} = ctx;
    const armor = worn.find(x => ARMOR_TC.includes(x.r.tc)), shield = worn.find(x => x.r.tc === 'S');
    // AC: a páncél vagy a páncél nélküli képletek közül a legjobb, + pajzs, + mágikus bónuszok, + Defense
    const cands = [];
    if (armor) {
      const r = armor.r, d = r.tc === 'LA' ? mods.dex : r.tc === 'MA' ? Math.min(mods.dex, A.mamCap) : 0;
      cands.push({shield: true, parts: [{v: num(r.ac), src: armor.i.name}, ...(r.tc !== 'HA' ? [{v: d, src: 'DEX-módosító' + (r.tc === 'MA' ? ` (legfeljebb +${A.mamCap})` : '')}] : [])]});
    } else {
      cands.push({shield: true, parts: [{v: 10, src: 'páncél nélkül'}, {v: mods.dex, src: 'DEX-módosító'}]});
      // Unarmored Defense: csak az elsőként megszerzett (a szintek sorrendjében); a második osztályé nem jár (PHB 164. o.)
      const ud = A.acBase.find(x => x.ud);
      for (const x of A.acBase.filter(x => !x.ud || x === ud)) cands.push({shield: !x.noShield, parts: [{v: num(x.base, 10), src: x.src}, ...arr(x.add, 3).filter(a => ABIL.includes(a)).map(a => ({v: mods[a], src: a.toUpperCase() + '-módosító'}))]});
    }
    for (const c of cands) { c.useShield = !!shield && c.shield; if (c.useShield) c.parts.push({v: 2, src: shield.i.name}); c.v = sum(c.parts); }
    const best = cands.reduce((m, c) => c.v > m.v ? c : m, cands[0]);
    const acParts = [...best.parts];
    for (const x of worn) {
      if (!num(x.r.bAc) || (x === shield && !best.useShield)) continue;
      if (x !== armor && x !== shield && x.r.att && !x.i.attuned) continue;
      acParts.push({v: num(x.r.bAc), src: x.i.name});
    }
    if (armor) acParts.push(...A.acBonus);
    const ac = val(ov, 'ac', sum(acParts), acParts);
    const acNote = [armor ? armor.i.name : best.parts[0].src, best.useShield ? shield.i.name : ''].filter(Boolean).join(', ');
    ctx.armor = armor;
    ctx.shield = shield;
    ctx.ac = ac;
    ctx.acNote = acNote;
  }
  function calcSpeed(ctx) {
    const {rb, ov, L, PB, race, subrace, A, mods, abilities, armor, shield} = ctx;
    // speed: faj (az alfaj felülírhatja) + feature-ök (feltétellel) ; heavy armor STR alatt −10 (törpének nem)
    const sp = {walk: 30, ...(race?.sp || {}), ...(subrace?.sp || {})};
    const spParts = [{v: num(sp.walk, 30), src: subrace?.sp?.walk ? 'Alfaj: ' + subrace.n : race ? 'Faj: ' + race.n : 'alap'}];
    for (const x of A.speed) {
      if ((x.if === 'noHeavy' && armor?.r.tc === 'HA') || (x.if === 'noArmor' && (armor || shield))) continue;
      const v = evalMax(x.v, {lvl: x.ctx.lvl || L, cols: classInfo(x.ctx.cls, rb).r?.cols, mods, pb: PB});
      if (v) spParts.push({v, src: x.src});
    }
    if (armor?.r.str && abilities.str.v < num(armor.r.str) && !A.heavyOk) spParts.push({v: -10, src: `${armor.i.name}: STR ${armor.r.str} alatt`});
    const walk = sum(spParts);
    const speed = val(ov, 'speed', [`${walk} ft.`, ...['fly', 'swim', 'climb', 'burrow'].filter(k => num(sp[k])).map(k => `${k} ${sp[k]} ft.`)].join(', '), spParts);
    ctx.speed = speed;
  }
  function calcTamadasok(ctx) {
    const {rb, PB, A, mods, worn} = ctx;
    // támadások a felszerelt fegyverekből
    const wprof = uniqCI([...A.weapon, ...String(ctx.ov['plus:weapons'] || '').split(',')]).map(x => x.toLowerCase());
    const profW = (r, name) => fegyverJartas(wprof, r, name);
    const attacks = [];
    for (const {i, r} of worn) {
      if (!['M', 'R'].includes(r.tc) || !r.dmg) continue;
      const ranged = r.tc === 'R', pr = String(r.pr || '');
      const monkW = A.martialArts && ((r.wc === 'simple' && !ranged && !/heavy|two-handed/i.test(pr)) || /shortsword/i.test(i.name));
      const a = ranged ? 'dex' : (/finesse/i.test(pr) || monkW) && mods.dex > mods.str ? 'dex' : 'str';
      const prof = profW(r, i.name), [dice, ...type] = String(r.dmg).split(' ');
      const dm = mods[a] + num(r.bW) + (!ranged && A.duelDmg && !/two-handed/i.test(pr) ? A.duelDmg : 0);
      attacks.push({name: i.name, hit: sgn(mods[a] + (prof ? PB : 0) + num(r.bW) + (ranged ? A.rangedAtk : 0)), dmg: `${dice}${dm ? sgn(dm) : ''} ${type.join(' ')}`.trim(),
        note: [pr, r.d2 ? 'versatile ' + r.d2 : '', r.rg ? 'range ' + r.rg : '', prof ? '' : 'nem jártas'].filter(Boolean).join(' · ')});
    }
    if (A.martialArts) {
      const die = colOf(classInfo(A.martialArts.cls, rb).r?.cols, 'Martial Arts', A.martialArts.lvl) || '1d4', a = mods.dex > mods.str ? 'dex' : 'str';
      attacks.push({name: 'Unarmed Strike', hit: sgn(mods[a] + PB), dmg: `${die}${mods[a] ? sgn(mods[a]) : ''} bludgeoning`, note: 'Martial Arts'});
    }
    ctx.attacks = attacks;
  }
  function calcEroforrasok(ctx) {
    const {rb, L, PB, A, mods} = ctx;
    // erőforrások (azonos névnél a nagyobb)
    const resources = [];
    for (const x of A.res) {
      const kor = {lvl: x.ctx.lvl || L, cols: classInfo(x.ctx.cls, rb).r?.cols, mods, pb: PB};
      let max = evalMax(x.max, kor) + num(x.add);
      if (x.min != null) max = Math.max(num(x.min), max);
      const r = {name: str(x.n, 100), max: Math.min(99, max), reset: x.shortAt && kor.lvl >= x.shortAt ? 'short' : RESETS.includes(x.reset) ? x.reset : 'long'};
      const old = resources.find(y => y.name === r.name);
      if (!old) { if (r.max > 0) resources.push(r); } else if (r.max > old.max) Object.assign(old, r);
    }
    ctx.resources = resources;
  }
  function calcVarazslas(ctx) {
    const {rb, b, L, PB, classes, A, mods} = ctx;
    // varázslás osztályonként (multiclassnál eltérő képesség és DC)
    const sl = slotsFor(classes);
    const casting = [];
    for (const c of classes) {
      const ci = classInfo(c.name, rb), sub = subclassOf(b, c.name, rb);
      const type = sub?.caster || ci.caster || (THIRD_CASTERS.test(c.subclass) ? 'third' : ''), ab = sub?.caster ? sub.ab : ci.ab || (type === 'third' ? 'int' : '');
      if (!type || !ab) continue;
      const tbl = sub?.caster ? sub : ci.r || {};
      casting.push({cls: c.name, type, ab, dc: 8 + PB + mods[ab], atk: PB + mods[ab], cantrips: num(tbl.cantrips?.[c.level - 1]), known: num(tbl.known?.[c.level - 1]),
        prepared: !sub?.caster && ci.r?.prep ? prepCount(ci.r.prep, c.level, mods) : 0, maxSpell: maxSpellLevel(type, c.level)});
    }
    // mindig bekészített / ismert varázslatok (domain, oath, faji)
    const always = [];
    for (const x of A.spells) {
      if (!['prepared', 'known', 'innate'].includes(x.t) || num(x.lvl, 1) > (x.ctx.lvl || L)) continue;
      for (const n of arr(x.sp, 30)) {
        const r = (rb?.spells || []).find(sp => sp.n.toLowerCase() === String(n).toLowerCase());
        if (!always.some(a => a.name.toLowerCase() === String(n).toLowerCase())) always.push({name: r ? r.n : String(n).replace(/(^|\s)\S/g, m => m.toUpperCase()), level: r ? num(r.l) : 0, ref: r ? r.n + '|' + r.s : ''});
      }
    }
    ctx.sl = sl;
    ctx.casting = casting;
    ctx.always = always;
  }
  // varázslat-választási helyek osztályonként: 'Sorcerer:cantrips', 'Sorcerer:known', 'Wizard:book'; a darabszám a szinthez tartozó összes, a lista halmozódik.
  // A spellbookban lehet több is a helyek számánál (talált, lemásolt varázslatok). Az érvénytelen választás nem számít, és nem kerül a lapra.
  function calcVarazslatHelyek(ctx) {
    const {rb, b, classes, casting, choices, A} = ctx, spells = rb?.spells || [];
    const learned = [];
    if (ctx.full && spells.length) for (const cast of casting) {
      const lvl = classes.find(c => c.name === cast.cls).level, sub = subclassOf(b, cast.cls, rb), rule = spellRule(cast.cls, lvl, sub);
      const expanded = A.spells.filter(x => x.t === 'expanded' && x.ctx.cls === cast.cls).flatMap(x => arr(x.sp, 30).map(n => String(n).toLowerCase()));
      const lists = A.lists.filter(x => x.cls === cast.cls).map(x => x.l);
      const kor = {cls: cast.cls, lvl, max: cast.maxSpell, list: rule.list, schools: rule.schools, off: rule.off, offAny: !!rule.offAny, expanded, ...(lists.length ? {lists} : {}), ...(tceIgen(b, cast.cls, TCE_LISTA) ? {tce: true} : {})};
      const helyek = [['cantrips', cast.cantrips, 'Cantrip'], ['known', cast.known ? cast.known + rule.extra : 0, 'Ismert varázslatok'], ['book', cast.cls === BOOK_CLASS ? 6 + 2 * (lvl - 1) : 0, 'Spellbook']];
      for (const [kind, n, label] of helyek) {
        if (!n) continue;
        const value = b.spells?.[cast.cls]?.[kind] || [], ok = [];
        let off = rule.off;
        for (const ref of value) {
          const sp = rbFind(spells, ref), f = sp ? spellFit(sp, kind, kor) : '', canon = sp ? sp.n + '|' + sp.s : '';
          if (!f || ok.includes(canon) || (kind !== 'book' && ok.length >= n) || (f === 'off' && off < 1)) continue;
          if (f === 'off') off--;
          ok.push(canon);
          learned.push({name: sp.n, level: num(sp.l), ref: canon, cls: cast.cls, book: kind === 'book'});
        }
        choices.push({key: `${cast.cls}:${kind}`, kind, src: `${label} (${cast.cls})`, n, ctx: kor, value, ok, done: ok.length >= n});
      }
    }
    // null: a szabálykönyvben nincs varázslat, ilyenkor nem tudni, mi érvényes (a lapon lévő tanult varázslatok maradnak)
    ctx.learned = ctx.full && !spells.length ? null : learned;
  }
  function calcTeendok(ctx) {
    const {s, A, choices, missing} = ctx;
    const done = new Set(s.todoDone || []);
    const todos = [
      ...choices.filter(c => !c.done).map(c => ({key: c.key, kind: c.kind, src: c.src, text: `${c.src}: ${FX_LABEL[c.kind] || c.kind}` + (c.n > 1 ? ` (${c.ok.length} / ${c.n})` : asiFel(c) ? ' (még 1 pont)' : '')})),
      ...A.todo.filter((t, i, l) => !done.has(t.key) && l.findIndex(x => x.key === t.key) === i).map(t => ({...t, kind: 'manual'})),
      ...missing.map(m => ({key: 'missing:' + m, kind: 'missing', text: m + ' – nincs a szabálykönyvben'}))
    ];
    ctx.todos = todos;
  }
  const CALC_LEPESEK = [calcFaj, calcOsztalyok, calcValasztasok, calcHatasok, calcExpertise, calcFelszereles, calcKepessegek, calcMentokSkillek, calcHp, calcAc, calcSpeed, calcTamadasok, calcEroforrasok, calcVarazslas, calcVarazslatHelyek, calcTeendok];
  function calcEredmeny(ctx) {
    const {ov, full, L, PB, classes, abilities, mods, saves, skills, jack, passive, hpMax, init, ac, acNote, speed, sl, A, features, resources, attacks, casting, always, learned, choices, todos, missing} = ctx;
    const plus = (k, list) => uniqCI([...list, ...String(ov['plus:' + k] || '').split(',')]).join(', ');
    return {full, level: L, pb: PB, classes, abilities, mods, saves, skills, jack, passive, hpMax, init, ac, acNote, speed, slots: sl.slots, pact: sl.pact,
      profs: {armor: plus('armor', A.armor), weapons: plus('weapons', A.weapon), tools: plus('tools', A.tool), languages: plus('languages', A.lang)},
      senses: plus('senses', A.dv ? [`darkvision ${A.dv} ft.`] : []), resist: plus('resist', A.resist),
      features, resources, attacks, attacksPerAction: A.extra, casting, always, learned, choices, todos, missing};
  }

  function calc(s, rb = null) {
    const ctx = calcKezdet(s, rb);
    for (const lepes of CALC_LEPESEK) lepes(ctx);
    return calcEredmeny(ctx);
  }
  // ASI-érték: összesen +2 (egy képességre +2 vagy kettőre +1)
  function asiInc(v) {
    const inc = Object.fromEntries(ABIL.filter(a => num(v[a]) > 0).map(a => [a, Math.floor(num(v[a]))]));
    const t = Object.values(inc).reduce((x, y) => x + y, 0);
    return t > 0 && t <= 2 ? inc : null;
  }
  // a képességnövelés 2 pontjából csak 1 van kiosztva (feat nélkül)
  const asiFel = c => c.kind === 'asi' && isObj(c.ok[0]) && !c.ok[0].feat && Object.values(asiInc(c.ok[0]) || {}).reduce((x, y) => x + y, 0) === 1;
  // a lapon beállított sorrend marad (a támadások a Harc fülön átrendezhetők): a már a lapon lévők egymáshoz képest a régi sorrendben,
  // az új tétel ott, ahová a számolás teszi (pl. az újonnan felszerelt fegyver elöl)
  // azonos nevű tételeknél (pl. két Dagger) a név k-adik előfordulása a kulcs
  const regiSorrend = (old, list) => {
    // a homebrew támadás nem keveredik az azonos nevű számolttal
    const kulcsok = l => { const db = {}; return l.map(x => { const n = (x.sajat ? 'sajat:' : '') + x.name.toLowerCase(); db[n] = (db[n] || 0) + 1; return n + '#' + db[n]; }); };
    const hely = new Map(kulcsok(old).map((k, i) => [k, i])), uj = kulcsok(list);
    const regiek = list.map((x, i) => [x, uj[i]]).filter(([, k]) => hely.has(k)).sort((a, b) => hely.get(a[1]) - hely.get(b[1])).map(([x]) => x);
    let j = 0;
    return list.map((x, i) => hely.has(uj[i]) ? regiek[j++] : x);
  };
  // a számolt értékek kiírása a lap mezőibe (gyorsítótár: a DM Screen, a harc és a régi kód ezeket olvassa); csak a változott mezők.
  // Szabálykönyv nélkül (c.full = false) csak a szabálykönyvtől független mezők íródnak, hogy a meglévő jellemzők ne vesszenek el.
  // Inspiration (PHB 2014: van vagy nincs; TERV-fejlesztesek-2026-11-21.md, 7. lépés): minden motoros lapon, max 1 (a DM felülírhatja: ov['res:Inspiration'], 0 = nincs),
  // szintlépéskor töltődik vissza; a calc nem tudja (az aranyminták nem változnak), a lapra írás teszi hozzá
  const INSPIRATION = 'Inspiration';
  const inspiration = (s, list) => { const max = s.ov?.['res:' + INSPIRATION] ?? 1; return max > 0 && !list.some(r => r.name.toLowerCase() === INSPIRATION.toLowerCase()) ? [{name: INSPIRATION, max, reset: 'level'}] : []; };
  // az ismert varázslatok és a cantripek száma osztályonként (a választási helyekből; TERV-oldalpanel-bekeszites.md, 2. lépés) – csak a nem 0 kerül a cache-be
  const helyKeret = (c, cls) => { const n = k => (c.choices || []).find(x => x.key === cls + ':' + k)?.n || 0; return {...(n('known') ? {known: n('known')} : {}), ...(n('cantrips') ? {cantrips: n('cantrips')} : {})}; };
  function materialize(s, c) {
    const skillProf = Object.fromEntries(Object.entries(c.skills).filter(([, x]) => x.prof >= 1).map(([k, x]) => [k, x.prof]));
    const abilities = Object.fromEntries(ABIL.map(a => [a, c.abilities[a].v]));
    const dflt = mod(abilities.dex) + (c.jack ? Math.floor(c.pb / 2) : 0);
    const max = c.hpMax.v, sc = s.spellcasting, cast = c.casting[0];
    const p = {
      classes: c.classes.length ? c.classes : s.classes, abilities, saveProf: ABIL.filter(a => c.saves[a].prof), skillProf, jack: c.jack,
      initBonus: c.init.v === dflt ? null : c.init.v,
      hp: {...s.hp, max, cur: Math.min(s.hp.cur, max)},
      spellcasting: {...sc, ability: cast?.ab || (c.full ? '' : sc.ability), slots: c.slots, used: sc.used.map((u, i) => Math.min(u, c.slots[i])),
        pact: {level: c.pact.level, max: c.pact.max, used: Math.min(sc.pact.used, c.pact.max)}},
      cache: {saves: Object.fromEntries(ABIL.map(a => [a, c.saves[a].v])), skills: Object.fromEntries(Object.keys(SKILLS).map(k => [k, c.skills[k].v])),
        passive: c.passive, spell: cast ? {dc: cast.dc, atk: cast.atk} : null,
        spells: c.casting.map(x => ({cls: x.cls, ab: x.ab, dc: x.dc, atk: x.atk, prep: x.prepared, ...helyKeret(c, x.cls)})), atk: c.attacksPerAction}
    };
    if (c.full) {
      // a számolt tételek (auto) cserélődnek, a saját tételek maradnak; az azonos nevű saját tétel kiesik (átállításkor ne legyen kétszer)
      const merge = (old, list, f = x => x) => {
        const names = new Set(list.map(x => x.name.toLowerCase()));
        // a homebrew támadás (sajat) azonos névvel is marad
        return [...list.map(x => ({...f(x), auto: true})), ...old.filter(x => !x.auto && (x.sajat || !names.has(x.name.toLowerCase())))];
      };
      Object.assign(p, {ac: c.ac.v, acNote: c.acNote, speed: c.speed.v, profs: c.profs, senses: c.senses, resist: c.resist,
        features: merge(s.features, c.features),
        // a saját leírás (desc) a számolt erőforrásnál is megmarad (TERV-fejlesztesek-2026-11-21.md, 8. lépés)
        resources: merge(s.resources, [...c.resources, ...inspiration(s, c.resources)], r => { const o = s.resources.find(x => x.name === r.name), od = o || s.resources.find(x => x.name.toLowerCase() === r.name.toLowerCase()); return {...r, used: Math.min(o?.used || 0, r.max), ...(od?.desc ? {desc: od.desc} : {})}; }),
        attacks: harcKiMarad(s.attacks, regiSorrend(s.attacks, merge(s.attacks, c.attacks))),
        // a Harc fülre kitett jel (harc) név szerint marad meg az újraépített varázslaton
        spells: merge(s.spells, [...c.always.map(x => ({...x, always: true})), ...(c.learned || s.spells.filter(x => x.auto && !x.always))].filter((x, i, l) => l.findIndex(y => y.name.toLowerCase() === x.name.toLowerCase()) === i), x => {
          const harc = s.spells.some(y => y.harc && y.name.toLowerCase() === x.name.toLowerCase()) ? {harc: true} : {};
          if (x.always) return {name: x.name, level: x.level, prepared: false, always: true, note: s.spells.find(y => y.name.toLowerCase() === x.name.toLowerCase())?.note || '', ref: x.ref, ...harc};
          // a bekészítés és a jegyzet a lapon marad; az újonnan tanult varázslat ismert casternél kész, a spellbookban még nem bekészített
          const o = s.spells.find(y => y.name.toLowerCase() === x.name.toLowerCase());
          return {name: x.name, level: x.level, prepared: o ? o.prepared : !x.book, always: false, note: o?.note || '', ref: x.ref, cls: x.cls, ...(x.book ? {book: true} : {}), ...harc};
        })});
    }
    const next = norm({...s, ...p}), out = {};
    for (const k of Object.keys(p)) if (JSON.stringify(next[k]) !== JSON.stringify(s[k])) out[k] = next[k];
    return out;
  }
  // ---------- kézi (régi) lap: a motor a lap mezőiből (osztály-, alosztály-, fajnév; a képességek a beírt végleges értékek) ----------
  // a választólisták: osztályok, egy osztály alosztályai, faj + alfaj párok ('Dwarf (Hill)'; az alapváltozat csak a faj neve)
  const classNames = rb => rb?.classes?.length ? rb.classes.map(c => c.n) : Object.keys(CLASSES);
  const subclassesOf = (cls, rb) => (rb?.subclasses || []).filter(x => x.cls === cls);
  function subclassRef(cls, name, rb) {
    const n = String(name || '').trim().toLowerCase();
    const list = n ? subclassesOf(cls, rb) : [];
    const x = list.find(sc => sc.n.toLowerCase() === n || String(sc.short || '').toLowerCase() === n);
    if (x) return x.n + '|' + x.s;
    // kézzel írt név (pl. „Fiend patron”): ha pontosan egy alosztály rövid neve szerepel benne
    const benne = list.filter(sc => sc.short && new RegExp(`(^|[^\\p{L}])${String(sc.short).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu').test(n));
    return benne.length === 1 ? benne[0].n + '|' + benne[0].s : '';
  }
  function raceOptions(rb) {
    const out = [];
    for (const r of rb?.races || []) {
      const subs = (rb.subraces || []).filter(x => x.race === r.n);
      if (!subs.length) out.push({label: r.n, race: r.n + '|' + r.s, subrace: ''});
      for (const sr of subs) out.push({label: /\(alap\)$/.test(sr.n) ? r.n : `${r.n} (${sr.n})`, race: r.n + '|' + r.s, subrace: sr.n + '|' + sr.s});
    }
    return out;
  }
  // a lapon tárolt fajnév → választás; a régi, szabad szöveges nevet is felismeri (pl. „Hill Dwarf”, „Lightfoot Halfling”)
  function findRace(label, rb) {
    const t = String(label || '').trim().toLowerCase();
    if (!t) return null;
    return raceOptions(rb).find(o => {
      const [r, sr] = [refName(o.race), refName(o.subrace)].map(x => x.toLowerCase());
      return o.label.toLowerCase() === t || (sr && !/\(alap\)$/.test(sr) && `${sr} ${r}` === t) || (sr && /\(alap\)$/.test(sr) && r === t);
    }) || null;
  }
  function legacyBuild(s, rb, withRace) {
    const levels = s.classes.filter(c => findClass(c.name) || (rb?.classes || []).some(x => x.n === c.name))
      .flatMap(c => Array.from({length: c.level}, () => ({c: findClass(c.name) || c.name})));
    const sub = Object.fromEntries(s.classes.map(c => [findClass(c.name) || c.name, subclassRef(findClass(c.name) || c.name, c.subclass, rb)]).filter(([, r]) => r));
    const ra = withRace ? findRace(s.race, rb) : null;
    const b = normBuild({base: s.abilities, levels, sub, race: ra?.race || '', subrace: ra?.subrace || ''});
    b.origin = {};  // a beírt képességértékekben a faji bónusz már benne van
    return b;
  }
  const legacyCalc = (s, rb, withRace = true) => calc({...s, auto: true, build: legacyBuild(s, rb, withRace), ov: {}}, rb);
  // az osztályokból és a fajból kitölthető mezők (az Alapadatok űrlapjának): hit die, mentők, jártasságok (a meglévők mellé), slotok
  function derive(s, rb) {
    // összefésülés a meglévő szöveggel; a „light armor” és a „light”, a „simple weapons” és a „simple” ugyanaz
    const key = x => x.trim().toLowerCase().replace(/\s+(armor|weapons?)$/, ''), have = s.profs, c = legacyCalc(s, rb);
    const merge = (a, b) => { const seen = new Set(); return [...String(a || '').split(','), ...String(b || '').split(',')].map(x => x.trim()).filter(x => x && !seen.has(key(x)) && seen.add(key(x))).join(', '); };
    return {
      classes: s.classes.map(x => { const n = findClass(x.name) || x.name; return {...x, name: n, hitDie: classInfo(n, rb).hd}; }),
      saveProf: ABIL.filter(a => c.saves[a].prof),
      profs: {armor: merge(have.armor, c.profs.armor), weapons: merge(have.weapons, c.profs.weapons), tools: merge(have.tools, c.profs.tools), languages: merge(have.languages, c.profs.languages)},
      spellcasting: {...s.spellcasting, ability: c.casting[0]?.ab || s.spellcasting.ability, slots: c.slots, pact: {...s.spellcasting.pact, level: c.pact.level, max: c.pact.max}}
    };
  }
  // felszerelés hatása a kézi lapon: a felszerelt fegyverek támadásként (auto), és ha páncél / pajzs / AC-bónuszos tárgy változott, az AC
  const acItem = r => !!r && (ARMOR_TC.includes(r.tc) || r.tc === 'S' || !!num(r.bAc));
  function equipPatch(s, rb, withAc) {
    if (!rb?.classes?.length) return {};
    const c = legacyCalc(s, rb), names = new Set(c.attacks.map(x => x.name.toLowerCase()));
    const p = {attacks: harcKiMarad(s.attacks, regiSorrend(s.attacks, [...c.attacks.map(x => ({...x, auto: true})), ...s.attacks.filter(x => !x.auto && (x.sajat || !names.has(x.name.toLowerCase())))]))};
    if (withAc) Object.assign(p, {ac: c.ac.v, acNote: c.acNote});
    return p;
  }
  // ---------- választó-modul (a Felépítés és a szintlépés-varázsló közös része): egy választási hely opciói és beírása ----------
  // choiceOptions(c, calc-eredmény, rb) → {multi, n, free, opts: [{v, l, note, dis}]}; multi = jelölőnégyzetek, free = szabad szöveg
  const ABIL_OPTS = ABIL.map(a => ({v: a, l: a.toUpperCase()}));
  // PHB 2014 nyelvei: [név, egzotikus]
  const LANGS = [['Common', false], ['Dwarvish', false], ['Elvish', false], ['Giant', false], ['Gnomish', false], ['Goblin', false], ['Halfling', false], ['Orc', false],
    ['Abyssal', true], ['Celestial', true], ['Draconic', true], ['Deep Speech', true], ['Infernal', true], ['Primordial', true], ['Sylvan', true], ['Undercommon', true]];
  // feat-előfeltétel (szabálykönyv v3: feats[].pq, lásd szabalykonyv.js featPq) → {ok, hiany: [ok szövege]}; s nélkül a fajt nem nézi.
  // A felhasználó döntése (TERV-featek-tce.md): csak figyelmeztet, a nem teljesülő feat is választható.
  function featOk(f, cr, rb, s = null) {
    const pq = arr(f?.pq, 10).filter(isObj);
    if (!pq.length) return {ok: true, hiany: []};
    const lista = t => String(t || '').toLowerCase().split(',').map(x => x.trim().replace(/ (armor|weapons?)$/, '')).filter(Boolean);
    const prof = {armor: lista(cr?.profs?.armor), weapon: lista(cr?.profs?.weapons)};
    const b = s?.build, faj = refName(b?.race).toLowerCase(), alfaj = refName(b?.subrace).toLowerCase(), kicsi = /S/.test(rbFind(rb?.races, b?.race)?.size || '');
    // osztály-varázslás: van már varázslata (a Paladin / Ranger 1. szinten még nem); a faji varázslat csak a PHB-s „spellcasting” feltételhez elég
    const osztaly = (cr?.casting || []).some(x => num(x.maxSpell) > 0 || num(x.cantrips) > 0), tud = c => osztaly || (c !== 'class' && (cr?.always || []).length > 0);
    const ab = p => arr(p.ab, 6).filter(isObj), race = p => arr(p.race, 10).filter(r => isObj(r) && r.n);
    const fajOk = r => r.n === 'small race' ? kicsi : faj === r.n && (!r.sub || alfaj.includes(r.sub));
    const fajNev = r => r.n === 'small race' ? 'Small faj' : r.n.replace(/(^|[\s-])\S/g, m => m.toUpperCase()) + (r.sub ? ` (${r.sub})` : '');
    const hiany = p => [
      ...(ab(p).length && !ab(p).some(o => Object.entries(o).every(([k, v]) => num(cr?.abilities?.[k]?.v) >= num(v))) ? [ab(p).map(o => Object.entries(o).map(([k, v]) => k.toUpperCase() + ' ' + num(v)).join(' és ')).join(' vagy ')] : []),
      ...(race(p).length && b && !race(p).some(fajOk) ? ['faj: ' + race(p).map(fajNev).join(' vagy ')] : []),
      ...(p.cast && !tud(p.cast) ? [p.cast === 'class' ? 'Spellcasting vagy Pact Magic kell' : 'varázsolni kell tudni'] : []),
      ...(arr(p.prof, 6).length && !p.prof.some(x => { const [k, v] = String(x).split(':'); return (prof[k] || []).includes(v); }) ? [p.prof.map(x => String(x).split(':').reverse().join(' ').replace(/ weapon$/, ' weapons')).join(' vagy ') + ' jártasság'] : [])
    ];
    const l = pq.map(hiany);
    return l.some(x => !x.length) ? {ok: true, hiany: []} : {ok: false, hiany: l[0]};
  }
  // multiclass-feltétel (PHB 163. o.): új osztálynál a meglévő minden osztály és az új osztály képesség-minimuma (szabálykönyv: classes[].mc.req, az 5e.tools requirements-e:
  // {int: 13, wis: 13} = és, {or: [{str: 13, dex: 13}]} = vagy). A képességek tárgyak (abSet) nélkül; kézi lapon a lap értékei. Meglévő osztálynál nincs feltétel; ismeretlen (homebrew) osztálynak nincs sajátja, a meglévőké akkor is számít.
  // A felhasználó döntése (TERV-multiclass.md): csak figyelmeztet, nem tilt. → {ok, uj, hiany: ['INT 13 kell (most 12)', 'Rogue miatt: DEX 13 kell (most 10)']}
  function mcCheck(s, rb, cls, cr = null) {
    const nev = n => findClass(n) || n, cel = nev(cls), osztalyok = [...new Set((s?.auto ? buildClasses(s.build, rb) : s?.classes || []).map(c => nev(c.name)).filter(Boolean))];
    if (!osztalyok.length || osztalyok.includes(cel)) return {ok: true, uj: false, hiany: []};
    const c = s.auto && rb ? cr || calc(s, rb) : null, ab = Object.fromEntries(ABIL.map(a => [a, c ? c.abilities[a].nat ?? c.abilities[a].v : num(s.abilities?.[a], 10)]));
    const req = n => (rb?.classes || []).find(x => x.n === n)?.mc?.req;
    const hiany = r => {
      if (!isObj(r)) return [];
      const es = Object.entries(r).filter(([k]) => ABIL.includes(k)), vagy = arr(r.or, 5).filter(isObj).map(o => Object.entries(o).filter(([k]) => ABIL.includes(k))).filter(l => l.length);
      return [...es.filter(([k, v]) => ab[k] < num(v)).map(([k, v]) => `${k.toUpperCase()} ${num(v)} kell (most ${ab[k]})`),
        ...vagy.filter(l => !l.some(([k, v]) => ab[k] >= num(v))).map(l => `${l.map(([k, v]) => k.toUpperCase() + ' ' + num(v)).join(' vagy ')} kell (most ${l.map(([k]) => ab[k]).join(' / ')})`)];
    };
    const out = [...hiany(req(cel)), ...osztalyok.flatMap(o => hiany(req(o)).map(h => `${o} miatt: ${h}`))];
    return {ok: !out.length, uj: true, hiany: out};
  }
  function choiceOptions(c, cr, rb, s = null) {
    const others = kind => (cr?.choices || []).filter(x => x.kind === kind && x.key !== c.key).flatMap(x => x.ok);
    const has = new Set(arr(c.value, 30).map(x => isObj(x) ? '' : String(x)));
    // egy featet csak egyszer lehet felvenni (faj, ASI, más feat választása)
    const featsTaken = new Set((cr?.choices || []).filter(x => x.key !== c.key).flatMap(x => x.kind === 'feat' ? x.ok : x.kind === 'asi' ? x.ok.map(v => v.feat).filter(Boolean) : []));
    // a nem teljesülő előfeltétel ⚠ jelet kap, de választható marad
    const refs = list => (list || []).map(x => { const v = x.n + '|' + x.s, f = featOk(x, cr, rb, s); return {v, l: (f.ok ? '' : '⚠ ') + x.n, note: f.ok ? x.pre || '' : 'nem teljesül: ' + f.hiany.join(', '), warn: !f.ok, dis: featsTaken.has(v) && !has.has(v)}; });
    let opts = [], multi = false, free = false;
    if (c.kind === 'ability' || c.kind === 'saves') { multi = true; opts = ABIL_OPTS.filter(o => !Array.isArray(c.from) || c.from.includes(o.v)); }
    else if (c.kind === 'skills') {
      multi = true;
      const from = Array.isArray(c.from) ? c.from.map(skillKey) : Object.keys(SKILLS);
      // a csak kézi felülírásból (✎, pl. átállítás után) jártas skill még választható: így a hely kitölthető a meglévő jártassággal
      opts = from.filter(k => SKILLS[k]).map(k => { const x = cr?.skills?.[k]; const other = x?.prof >= 1 && (!x.ov || x.pc >= 1) && !has.has(k);
        return {v: k, l: skillLabel(k), note: other ? 'már jártas' : '', dis: other}; });
    } else if (c.kind === 'expertise') {
      multi = true;
      const taken = new Set(others('expertise'));
      // ami máshonnan már dupla (pl. Scout: Nature, Survival), arra hatástalan lenne
      opts = Object.keys(SKILLS).filter(k => cr?.skills?.[k]?.prof >= 1).map(k => { const dupla = taken.has(k) || (cr.skills[k].prof === 2 && !cr.skills[k].ov && !has.has(k)); return {v: k, l: skillLabel(k), note: dupla ? 'már expertise' : '', dis: dupla}; });
    } else if (c.kind === 'lang') {
      // a PHB nyelvei (vagy a forrás listája); ami máshonnan már megvan, az „már tudja” és nem választható
      const own = new Set([...has].map(x => x.toLowerCase()));
      const known = new Set(String(cr?.profs?.languages || '').split(',').map(x => x.trim().toLowerCase()).filter(x => x && !own.has(x)));
      const list = Array.isArray(c.from) && c.from.length ? c.from.map(x => [String(x), false]) : LANGS;
      opts = list.map(([l, ex]) => { const k = known.has(l.toLowerCase()); return {v: l, l, note: k ? 'már tudja' : ex ? 'egzotikus' : '', dis: k}; });
    } else if (c.kind === 'tool') {
      if (Array.isArray(c.from) && c.from.length) opts = c.from.map(x => ({v: String(x), l: String(x)})); else free = true;
    } else if (c.kind === 'feat') opts = refs(rb?.feats);
    else if (c.kind === 'opt') {
      const taken = new Set(others('opt'));
      // osztály nélküli helyen (feat: Eldritch Adept) az előfeltételes (szint, pact, egyéb) nem választható, mint a számolásban (RAW: csak Warlocknak)
      opts = (rb?.optfeatures || []).filter(o => (o.t || []).some(t => (c.from || []).includes(t)) && (!o.lv || o.lv <= (c.ctx?.lvl || 0)) && (c.ctx?.cls || (!o.pre && !o.pact)))
        .map(o => { const v = o.n + '|' + o.s; return {v, l: o.n, note: o.pre || '', dis: taken.has(v) && !has.has(v)}; });
    } else if (c.kind === 'subclass') opts = subclassesOf(c.key.replace(/:sub$/, ''), rb).map(x => ({v: x.n + '|' + x.s, l: x.n}));
    else if (c.kind === 'subrace') {
      const race = refName(c.src.replace(/^Faj: /, ''));
      opts = (rb?.subraces || []).filter(x => x.race === race).map(x => ({v: x.n + '|' + x.s, l: /\(alap\)$/.test(x.n) ? race + ' (alap)' : x.n}));
    } else if (c.kind === 'asi') opts = refs(rb?.feats);
    else if (c.kind === 'pick') { if (Array.isArray(c.from)) opts = c.from.map(x => ({v: x, l: x})); else free = true; }
    else if (c.kind === 'tce') opts = [{v: 'igen', l: c.key.endsWith(':' + TCE_LISTA) ? 'Igen, a bővített lista is' : 'Igen, a TCE változat'}, {v: 'nem', l: c.key.endsWith(':' + TCE_LISTA) ? 'Nem, csak az alap lista' : 'Nem, marad a PHB'}];
    else if (c.kind === 'spell') {
      // ami máshonnan már megvan (osztály, más faji varázslat), az nem választható
      const megvan = new Set([...(cr?.choices || []).filter(x => SPELL_KINDS.includes(x.kind)).flatMap(x => x.ok).map(refName), ...(cr?.always || []).map(x => x.name)].map(x => String(x).toLowerCase()));
      opts = (rb?.spells || []).filter(sp => spellChooseFit(sp, c.from)).sort((x, y) => x.n.localeCompare(y.n)).map(sp => { const v = sp.n + '|' + sp.s, got = megvan.has(sp.n.toLowerCase()) && !has.has(v); return {v, l: sp.n, note: got ? 'már megvan' : listaJel(sp, c.from?.list), dis: got}; });
    }
    else if (SPELL_KINDS.includes(c.kind)) {
      multi = true;
      const taken = new Set((cr?.always || []).map(x => x.name.toLowerCase()));
      const offUsed = arr(c.ok, 120).filter(ref => { const sp = rbFind(rb?.spells, ref); return sp && spellFit(sp, c.kind, c.ctx) === 'off'; }).length;
      opts = (rb?.spells || []).map(sp => ({sp, f: spellFit(sp, c.kind, c.ctx)})).filter(x => x.f).sort((x, y) => num(x.sp.l) - num(y.sp.l) || x.sp.n.localeCompare(y.sp.n)).map(({sp, f}) => {
        const v = sp.n + '|' + sp.s, mine = arr(c.ok, 120).includes(v), got = taken.has(sp.n.toLowerCase());
        return {v, l: sp.n, lvl: num(sp.l), note: got ? 'már megvan' : f === 'off' ? 'kivétel' : listaJel(sp, c.ctx?.list), off: f === 'off', dis: !mine && (got || (f === 'off' && offUsed >= c.ctx.off))};
      });
    }
    return {multi, free, n: c.n, opts, ...(c.kind === 'book' ? {over: true} : {})};
  }
  // a tárolt varázslat-refek közül azok, amelyeknek most nincs választósoruk (pl. a szabálykönyv változott): egy másik kattintástól ne vesszenek el
  function spellKept(c, o, rb) {
    const sorok = new Set(o.opts.map(x => x.v));
    return arr(c.value, 120).filter(ref => { const sp = rbFind(rb?.spells, ref); return !sp || !sorok.has(sp.n + '|' + sp.s); });
  }
  // ha a felülírásból jártas skillt egy helyre választják, a felülírás már nem kell (különben egy későbbi expertise hatástalan lenne).
  // Expertise-nél (cr = a választás előtti számolás) a csak felülírásból jártas skill felülírása marad 1-en: az a jártasság alapja, törölve a skill kiesne a választásból.
  // A cr-t minden hívó adja át: nélküle a régi viselkedés (a felülírás törlődik).
  function ovAfterChoice(s, c, v, cr) {
    if (c.kind !== 'skills' && c.kind !== 'expertise') return s.ov;
    const ov = {...s.ov};
    for (const k of arr(v, 18).map(skillKey)) {
      const o = 'skill:' + k;
      if (!(o in ov) || ov[o] > (c.kind === 'expertise' ? 2 : 1)) continue;
      if (c.kind === 'expertise' && ov[o] >= 1 && cr?.skills?.[k] && !(cr.skills[k].pc >= 1)) ov[o] = 1;
      else delete ov[o];
    }
    return ov;
  }
  // a választás beírása a felépítésbe (alosztály → sub, alfaj → subrace, a többi → ch); üres érték = törlés
  function setChoice(b, c, v) {
    const n = {...b, sub: {...b.sub}, ch: {...b.ch}};
    const empty = v == null || v === '' || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length);
    if (c.kind === 'subclass') { const cls = c.key.replace(/:sub$/, ''); if (empty) delete n.sub[cls]; else n.sub[cls] = String(v); }
    else if (c.kind === 'subrace') n.subrace = empty ? '' : String(v);
    else if (SPELL_KINDS.includes(c.kind)) { const cls = c.ctx?.cls || c.key.split(':')[0]; n.spells = {...n.spells, [cls]: {...n.spells?.[cls], [c.kind]: empty ? [] : v}}; }
    else if (empty) delete n.ch[c.key];
    else n.ch[c.key] = v;
    return normBuild(n);
  }
  // átállításkor a nyitott helyek (skill, expertise, nyelv, eszköz, faji varázslat) a lap meglévő értékeiből töltődnek ki, így nem kér újat arra, ami már megvan.
  // Egyszerre egy hely, utána újraszámolás (az expertise a skillektől függ); a szűkebb listájú hely választ előbb, a „bármelyik” a maradékot kapja.
  const osztalyLista = (o, c, rb) => (rbFind(rb?.spells, o.v)?.cl || []).some(n => c.classes.some(x => x.name === n)) ? 1 : 0;
  function autoFill(s, b, rb) {
    const szavak = t => String(t || '').split(/[,;]/).map(x => x.trim()).filter(Boolean), kicsi = l => new Set(l.map(x => x.toLowerCase()));
    const nyelv = kicsi(szavak(s.profs.languages)), eszkoz = szavak(s.profs.tools), varazs = kicsi(s.spells.map(x => x.name));
    for (let g = 0; g < 40; g++) {
      const c = calc({...s, auto: true, build: b, ov: {}}, rb);
      const helyek = c.choices.filter(x => !x.done && ['skills', 'expertise', 'lang', 'tool', 'spell'].includes(x.kind))
        .sort((x, y) => (Array.isArray(x.from) ? x.from.length : 99) - (Array.isArray(y.from) ? y.from.length : 99));
      let valt = false;
      for (const h of helyek) {
        const o = choiceOptions(h, c, rb), szabad = o.opts.filter(x => !x.dis && !h.ok.includes(x.v));
        const megvan = kicsi(szavak(c.profs.tools));
        const uj = h.kind === 'skills' ? szabad.filter(x => s.skillProf[x.v] >= 1).map(x => x.v)
          : h.kind === 'expertise' ? szabad.filter(x => s.skillProf[x.v] === 2).map(x => x.v)
          : h.kind === 'lang' ? szabad.filter(x => nyelv.has(x.v.toLowerCase())).map(x => x.v)
          // a faji helyre az kerüljön, ami az osztályok listáján nincs rajta (az osztály helyére a többi való)
          : h.kind === 'spell' ? szabad.filter(x => varazs.has(x.l.toLowerCase())).sort((x, y) => osztalyLista(x, c, rb) - osztalyLista(y, c, rb)).map(x => x.v)
          : o.free ? eszkoz.filter(x => !megvan.has(x.toLowerCase())) : szabad.filter(x => eszkoz.some(e => e.toLowerCase() === x.v.toLowerCase())).map(x => x.v);
        if (!uj.length) continue;
        b = setChoice(b, h, [...h.ok, ...uj.slice(0, h.n - h.ok.length)]);
        valt = true;
        break;
      }
      if (!valt) break;
    }
    return b;
  }
  // kézi (1. fázisú) lap átállítása a szabálymotorra: a felépítés a lap mezőiből, és ahol a számolt érték eltér a régitől,
  // ott a régi érték felülírásként (ov) megmarad – így az átállítás után semmi nem változik láthatóan
  function toAuto(s, rb) {
    const ra = findRace(s.race, rb), fixed = raceAb(s.race, rb).fixed;
    const bg = (rb?.backgrounds || []).find(x => x.n.toLowerCase() === String(s.background || '').trim().toLowerCase());
    const b = autoFill(s, normBuild({...legacyBuild(s, rb, true), origin: null, background: bg ? bg.n + '|' + bg.s : '',
      base: Object.fromEntries(ABIL.map(a => [a, Math.max(1, num(s.abilities[a], 10) - (fixed[a] || 0))]))}), rb);
    const ov = {};
    let c = calc({...s, auto: true, build: b, ov}, rb);
    for (const a of ABIL) if (c.abilities[a].v !== s.abilities[a]) ov['ab:' + a] = s.abilities[a];
    c = calc({...s, auto: true, build: b, ov}, rb);
    for (const a of ABIL) if (!!c.saves[a].prof !== s.saveProf.includes(a)) ov['save:' + a] = s.saveProf.includes(a) ? 1 : 0;
    for (const k of Object.keys(SKILLS)) { const p = s.skillProf[k] || (s.jack ? 0.5 : 0); if (c.skills[k].prof !== p) ov['skill:' + k] = p; }
    if (c.hpMax.v !== s.hp.max) ov.hpMax = s.hp.max;
    if (c.ac.v !== s.ac) ov.ac = s.ac;
    if (c.speed.v !== s.speed) ov.speed = s.speed;
    if (c.init.v !== initiative(s)) ov.init = initiative(s);
    // ami a motor szerint nem jár és helyre sem fért (nyelv, eszköz, páncél, fegyver, érzék, ellenállás), az megmarad a számolt mellett
    const tetel = x => x.trim().toLowerCase().replace(/\s+(armor|weapons?)$/, '').replace(/s$/, ''), szet = t => String(t || '').split(/[,;]/).filter(x => x.trim());
    const regi = {...s.profs, senses: s.senses, resist: s.resist}, uj = {...c.profs, senses: c.senses, resist: c.resist};
    for (const k of OV_PLUS) { const van = new Set(szet(uj[k]).map(tetel)), tobb = szet(regi[k]).map(x => x.trim()).filter(x => !van.has(tetel(x))); if (tobb.length) ov['plus:' + k] = tobb.join(', '); }
    return {auto: true, build: b, ov: normOv(ov), todoDone: []};
  }
  // átállítható-e: a szabálykönyv ismeri a lap minden osztályát (különben a szintek elvesznének a felépítésből)
  const atallithato = (s, rb) => !!rb?.classes?.length && s.classes.length > 0 && s.classes.every(c => rb.classes.some(x => x.n === (findClass(c.name) || c.name)));
  // kézi lapból szabálymotoros, mint a telefonos Átállítás: felépítés és felülírások, a varázslatok besorolása, a számolt mezők kiírása.
  // Ha nem átállítható (vagy a szint eltérne), null: a lap kézi marad.
  function autoLap(s, rb) {
    if (!atallithato(s, rb)) return null;
    let n = norm({...s, ...toAuto(s, rb)});
    if (rb.spells?.length) n = norm({...n, build: adoptSpells(n, rb)});
    n = norm({...n, ...materialize(n, calc(n, rb))});
    return n.build.levels.length === level(s) ? n : null;
  }
  // a szabálymotoros lap meglévő varázslatainak besorolása a felépítésbe (build.spells): ami egyértelműen egy helyre való, az oda kerül (a bekészítés és a jegyzet marad),
  // a többi saját varázslat marad (pl. kétosztályos lapon a mindkét listán szereplő); a hiányzó helyek teendők lesznek. Csak egyszer fut: utána a build.spells nem null.
  function adoptSpells(s, rb) {
    if (!rb?.classes?.length || !rb.spells?.length) return s.build;
    const cr = calc({...s, build: {...s.build, spells: {}}}, rb), helyek = cr.choices.filter(c => SPELL_KINDS.includes(c.kind));
    const fel = {}, off = Object.fromEntries(helyek.map(h => [h.key, h.ctx.off]));
    // a bekészítős osztály (Cleric, Druid, Paladin, Artificer) leveled varázslatainak nincs helye: ami az ő listájukon is rajta van, az saját marad
    const prep = cr.casting.filter(x => x.prepared && !helyek.some(h => h.ctx.cls === x.cls && h.kind !== 'cantrips')).map(x => x.cls);
    const faji = new Set(cr.choices.filter(c => c.kind === 'spell').flatMap(c => c.ok).map(refName));   // a faji helyre választott nem foglal osztályhelyet
    const sajat = s.spells.filter(x => !x.auto && !x.always && !faji.has(x.name)).map(x => rbFind(rb.spells, x.ref || x.name)).filter(sp => sp && !(num(sp.l) && prep.some(p => (sp.cl || []).includes(p))));
    for (const fit of ['list', 'off']) for (const sp of sajat) {
      const ref = sp.n + '|' + sp.s;
      if (helyek.some(h => fel[h.key]?.includes(ref))) continue;
      const jo = helyek.filter(h => spellFit(sp, h.kind, h.ctx) === fit && (h.kind === 'book' || (fel[h.key]?.length || 0) < h.n) && (fit === 'list' || off[h.key] > 0));
      if (jo.length !== 1) continue;
      (fel[jo[0].key] = fel[jo[0].key] || []).push(ref);
      if (fit === 'off') off[jo[0].key]--;
    }
    const spells = {};
    for (const h of helyek) if (fel[h.key]) (spells[h.ctx.cls] = spells[h.ctx.cls] || {})[h.kind] = fel[h.key];
    return normBuild({...s.build, spells});
  }
  // ---------- szintlépés: a varázsló egy ideiglenes felépítésen dolgozik; a „mi változott” a motor két futásának különbsége ----------
  // kulcssorrendtől független szöveg (a Firestore más sorrendben adja vissza a mezőket, mint ahogy beírtuk)
  const stableJson = v => JSON.stringify(v, (_, x) => isObj(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x);
  const levelUpBuild = (s, cls) => normBuild({...s.build, levels: [...s.build.levels, {c: cls, hp: null}]});
  const LU_ORDER = {subclass: 0, tce: 1, asi: 1, feat: 2, ability: 2, saves: 2, skills: 3, expertise: 3, lang: 3, tool: 3, opt: 4};
  // a felülírás a számolt érték változásával együtt mozdul, különben a max HP nem nőne, és az ASI nem hatna (a többi felülírás marad)
  function levelUpOv(s, rb, build) {
    const a = calc(s, rb), ov = {...s.ov}, b0 = calc({...s, build}, rb);
    for (const x of ABIL) if ('ab:' + x in ov) ov['ab:' + x] += b0.abilities[x].calc - a.abilities[x].calc;
    if ('hpMax' in ov) ov.hpMax += calc({...s, build, ov}, rb).hpMax.calc - a.hpMax.calc;
    return normOv(ov);
  }
  // egy hely lehetséges kitöltése elfogyott-e: ha kevesebb a választható, mint a hely, nem akadhat el a varázsló
  function choiceMissing(c, cr, rb) {
    if (c.kind === 'asi' || c.kind === 'subclass') return c.done ? 0 : (c.kind === 'asi' || subclassesOf(c.key.replace(/:sub$/, ''), rb).length ? 1 : 0);
    const o = choiceOptions(c, cr, rb);
    if (o.free) return c.done ? 0 : c.n - c.ok.length;
    const free = o.opts.filter(x => !x.dis && !c.ok.includes(x.v)).length;
    return c.done ? 0 : Math.min(c.n - c.ok.length, free);
  }
  // build: a piszkozat (levelUpBuild + a választások). Választások = ami most nyílt (új kulcs, vagy nagyobb darabszám), a korábbról nyitottak külön (elmaradt: nem kötelező);
  // a meglévő választások zárolva maradnak, kivéve a szintenkénti 1 cserét (known caster, Warlock invocation; Battle Master: csak ha új maneuvert tanul).
  function levelUpPlan(s, rb, build) {
    const ov = levelUpOv(s, rb, build), old = calc(s, rb), nw = calc({...s, build, ov}, rb), regi = new Map(old.choices.map(c => [c.key, c])), cls = build.levels.at(-1).c;
    const item = c => {
      const r = regi.get(c.key), uj = !r || c.n > r.n;
      const known = c.kind === 'known' && c.ctx?.cls === cls, inv = c.kind === 'opt' && c.ctx?.cls === cls && /Invocation/.test(c.key), man = c.kind === 'opt' && /Maneuver/.test(c.key) && uj;
      return {c, uj, locked: r ? r.ok.filter(v => typeof v === 'string') : [], csere: !!r && (known || inv || man), missing: uj || ((known || inv) && r.ok.length > c.ok.length) ? choiceMissing(c, nw, rb) : 0};
    };
    const all = nw.choices.filter(c => c.kind !== 'subrace').map(item);
    // a korábbi szintek nyitott TCE-választása nem kerül a varázslóba, csak a Teendők közé (TERV-featek-tce.md)
    const shown = all.filter(x => x.uj || x.csere || (!x.c.done && x.c.kind !== 'tce'));
    const key = f => `${f.name}|${f.src}`, oldF = new Set(old.features.map(key)), oldT = new Set(old.todos.map(t => t.key));
    const hd = classInfo(cls, rb).hd, l = build.levels.at(-1), die = l.hp ?? hd / 2 + 1, gain = nw.hpMax.calc - old.hpMax.calc;
    return {old, nw, cls, ov, classLevel: nw.classes.find(c => c.name === cls).level,
      choices: shown.filter(x => !SPELL_KINDS.includes(x.c.kind)).sort((a, b) => (LU_ORDER[a.c.kind] ?? 9) - (LU_ORDER[b.c.kind] ?? 9)),
      spells: shown.filter(x => SPELL_KINDS.includes(x.c.kind)),
      features: nw.features.filter(f => !oldF.has(key(f))),
      manual: nw.todos.filter(t => t.kind === 'manual' && !oldT.has(t.key)),
      resources: nw.resources.map(r => ({name: r.name, from: old.resources.find(x => x.name === r.name)?.max ?? 0, to: r.max})).filter(r => r.from !== r.to),
      hp: {hd, avg: hd / 2 + 1, die, rest: gain - die, gain, from: old.hpMax.v, to: nw.hpMax.v}};
  }
  // a mentés: a varázsló minden hibalehetősége után egyben számolt mezők; a max HP növekedésével a jelenlegi HP is nő, a használt erőforrások maradnak
  function levelUpApply(s, rb, build) {
    const to = build.levels.length, levelUp = s.levelUp && s.levelUp.to > to ? s.levelUp : null;
    const next = norm({...s, build, ov: levelUpOv(s, rb, build), levelUp}), m = materialize(next, calc(next, rb)), n = norm({...next, ...m});
    const gain = Math.max(0, n.hp.max - s.hp.max);
    // a „szintlépéskor” visszatöltődő erőforrások (Inspiration) újra teljesek
    const res = n.resources.some(r => r.reset === 'level' && r.used) ? {resources: n.resources.map(r => r.reset === 'level' ? {...r, used: 0} : r)} : {};
    return {...m, ...res, build: n.build, ov: n.ov, levelUp, hp: {...n.hp, cur: Math.min(n.hp.max, s.hp.cur + gain)}};
  }
  // visszaállítás egy előzményből: a felépítés és a számolt mezők jönnek vissza; a felszerelés, a pénz, a jegyzet, az állapotok és a jelenlegi HP (a maximumra vágva) marad.
  // Az engedély: a mostani marad, ha még érvényes; szintlépés visszavonásakor visszajön (így újra lehet lépni)
  function restorePatch(cur, h, rb, {by = '', at = ''} = {}) {
    const snap = h.sheet, lv = snap.build?.levels?.length || level(snap);
    const levelUp = cur.levelUp && cur.levelUp.to > lv ? cur.levelUp : h.reason === 'levelup' && h.to > lv ? {to: h.to, by, at, mc: false} : null;
    // a Harc fülre kitett jel a mostani lapé (ami ott megvan), különben az előzményé
    const spells = snap.spells.map(sp => { const most = cur.spells.filter(x => x.name.toLowerCase() === sp.name.toLowerCase()), {harc, ...x} = sp; return !most.length ? sp : most.some(y => y.harc) ? {...x, harc: true} : x; });
    const p = {auto: snap.auto, build: snap.build, ov: snap.ov, todoDone: snap.todoDone, spells, features: snap.features, levelUp,
      resources: snap.resources.map(r => { const o = cur.resources.find(x => x.name.toLowerCase() === r.name.toLowerCase()); return {...r, used: Math.min(o?.used || 0, r.max), ...(o?.desc ? {desc: o.desc} : {})}; })};
    const next = norm({...cur, ...p});
    return {...p, ...(next.auto && rb?.classes?.length ? materialize(next, calc(next, rb)) : {})};
  }
  // ---------- backup: az előzmény teljes visszaállítása és a letöltés ----------
  const HIST_MAX = 3;  // laponként ennyi előzmény marad (kézi és automatikus együtt)
  const buildLevels = s => s.build?.levels?.length || 0;
  // a teljes lap visszajön (felszerelés, pénz, jegyzet, HP is); a gazda marad. Ha a visszaállítás szintet csökkent, a szintlépés-engedély visszajön a mostani szintig.
  function backupPatch(cur, h, rb, {by = '', at = ''} = {}) {
    const {format, owner, updatedAt, updatedBy, levelUp: _regi, deleted, newChar, rolls, rollReq, rollSkip, ...snap} = h.sheet;
    const lv = buildLevels(snap) || level(snap), most = buildLevels(cur);
    const levelUp = cur.levelUp && cur.levelUp.to > lv ? cur.levelUp : most > lv ? {to: most, by, at, mc: false} : null;
    const p = {...snap, levelUp}, next = norm({...cur, ...p});
    return {...p, ...(next.auto && rb?.classes?.length ? materialize(next, calc(next, rb)) : {})};
  }
  // a játékos visszaállíthatja-e (a firestore.rules levelsOk tükre): szintet nem adhat magának, a meglévő felépítést nem veheti le
  function backupAllowed(cur, h) {
    const a = buildLevels(cur), b = buildLevels(h.sheet);
    return a === 0 ? !cur.auto || b <= 1 : b > 0 && (b <= a || (!!cur.levelUp && b <= cur.levelUp.to));
  }
  // letöltéshez: a Könyvtár → JSON fülön visszatölthető lap, a gazda e-mailjével (a pillanatnyi engedély és a szerkesztő e-mailje nélkül)
  const exportLap = s => ({...norm(s), owner: s.owner || s.deleted?.owner || '', levelUp: null, deleted: null, newChar: null, rolls: [], rollReq: null, rollSkip: '', updatedBy: ''});
  // törlés: a játékos a piros gombbal; a gazda üres lesz, a DM a deleted-ből tudja visszahozni (a nyilvános részből a telefon is leveszi: owner '', visibility 'dm')
  const torlesPatch = (s, {by = '', at = '', vis = 'dm'} = {}) => ({owner: '', deleted: {at, by, owner: s.owner, vis: vis === 'party' ? 'party' : 'dm'}});
  const exportNev = (name, at = '') => `${String(name).replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'karakter'}-backup${at ? '-' + at.slice(0, 10) : ''}.json`;

  // ---------- a csapat közös készlete (party/stash; TERV-kozos-keszlet.md): tárgyak, pénz, egy közös napló ----------
  // A készletben lévő tárgy egyik lapon sincs: nem lehet felszerelni, hangolni, használni. Minden mozgatás egy lap és a készlet együttes változása.
  const STASH_MAX = 500, STASH_LOG_MAX = 200;
  // két tétel ugyanaz a tárgy-e (összevonáshoz): a tároló, a felszerelés és a hangolás nem számít
  const stashKulcs = it => JSON.stringify([it.name.trim().toLowerCase(), it.ref, it.rarity, !!it.magic, it.note, it.hely || '']);
  const lapKulcs = it => JSON.stringify([stashKulcs(it), it.container, !!it.equipped, !!it.attuned]);  // a lapon a konkrét sor
  const stashTetel = it => ({...it, equipped: false, attuned: false, container: ''});
  const penz = c => Object.fromEntries(COINS.map(k => [k, int((isObj(c) ? c : {})[k], 0, 0, 1e9)]));
  function normStash(d) {
    d = isObj(d) ? d : {};
    return {
      items: normInventory(d.items).filter(i => i.qty > 0).slice(0, STASH_MAX).map(stashTetel),
      currency: penz(d.currency),
      log: arr(d.log, STASH_LOG_MAX).filter(isObj).map(l => ({at: str(l.at, 40), id: ervenyesAzonosito(l.id) ? l.id : '', by: str(l.by, 200), ...(l.dm ? {dm: true} : {}), dir: l.dir === 'out' ? 'out' : 'in', what: str(l.what, 300)})).filter(l => l.what)
    };
  }
  const penzSzoveg = c => COINS.filter(k => c[k]).map(k => `${c[k]} ${k}`).join(', ');
  // egy mozgatás: dir 'in' = a lapról a készletbe, 'out' = vissza; tárgynál {item, i, qty}, pénznél {coins: {gp: 5, …}}.
  // ki: {id: lap, by: karakternév, dm, at}. Visszatér: {lap: a lap változó mezői, stash: az új készlet, item, mit} vagy {error: magyar üzenet}.
  function stashMove(lapDoc, stashDoc, op, ki) {
    const s = norm(lapDoc), st = normStash(stashDoc), be = op.dir === 'in';
    let lap, item = null, mit;
    if (op.coins) {
      const m = penz(op.coins), forras = be ? s.currency : st.currency;
      if (!COINS.some(k => m[k])) return {error: 'Írd be, mennyi pénzt mozgatsz.'};
      const keves = COINS.find(k => m[k] > forras[k]);
      if (keves) return {error: `Nincs ennyi: ${be ? 'nálad' : 'a közös készletben'} ${forras[keves]} ${keves} van.`};
      const lapPenz = {...s.currency}, kozos = {...st.currency};
      for (const k of COINS) { lapPenz[k] += be ? -m[k] : m[k]; kozos[k] += be ? m[k] : -m[k]; }
      lap = {currency: penz(lapPenz)}; st.currency = penz(kozos); mit = penzSzoveg(m);
    } else {
      const forras = be ? s.inventory : st.items, kulcs = be ? lapKulcs : stashKulcs;
      const keresett = normInventory([op.item])[0];
      if (!keresett) return {error: 'Nincs ilyen tárgy.'};
      const k = kulcs(keresett), i = forras[op.i] && kulcs(forras[op.i]) === k ? op.i : forras.findIndex(x => kulcs(x) === k);
      if (i < 0 || forras[i].qty < 1) return {error: 'Ez a tárgy közben megváltozott vagy elfogyott – nézd meg újra.'};
      const qty = Math.floor(num(op.qty, 0)), van = forras[i].qty;
      if (!(qty >= 1 && qty <= van)) return {error: `Adj meg egy darabszámot 1 és ${van} között.`};
      item = forras[i];
      const marad = qty === van ? forras.filter((_, j) => j !== i) : forras.map((x, j) => j === i ? {...x, qty: van - qty} : x);
      const cel = be ? st.items : s.inventory;
      const j = cel.findIndex(x => stashKulcs(x) === stashKulcs(item) && !x.equipped && !x.attuned);
      if (be && j < 0 && cel.length >= STASH_MAX) return {error: 'A közös készlet megtelt.'};
      // a cél oldali korlátok (normInventory: 1000 tétel, 99999 darab): különben a tárgy nyomtalanul elveszne
      if (!be && j < 0 && cel.length >= 1000) return {error: 'Tele a felszerelés-listád.'};
      if (j >= 0 && cel[j].qty + qty > 99999) return {error: 'Egy tételben legfeljebb 99999 darab lehet.'};
      const uj = j >= 0 ? cel.map((x, n) => n === j ? {...x, qty: x.qty + qty} : x) : [...cel, {...stashTetel(item), qty}];
      lap = {inventory: normInventory(be ? marad : uj)}; st.items = be ? uj : marad; mit = `${qty}× ${item.name}`;
    }
    st.log = [{at: ki.at, id: ki.id, by: ki.by, ...(ki.dm ? {dm: true} : {}), dir: op.dir, what: mit}, ...st.log];
    return {lap, stash: normStash(st), item, mit};
  }
  // mozgatott-e ez a lap a készlettel egy időpont óta (a backup visszaállítása előtti figyelmeztetéshez)
  const stashMozgatott = (stashDoc, id, at) => normStash(stashDoc).log.some(l => l.id === id && l.at > at);

  // ---------- új karakter: üres, motoros lap és a kezdő varázsló logikája (a felépítés a lapon van, a varázsló csak felület fölötte) ----------
  const NC_ARRAY = [15, 14, 13, 12, 10, 8], NC_BUY_POINTS = 27, NC_BUY_COST = {8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9};
  // az üres lap: nincs szintje; a kezdőszintig (ha 1 fölötti) a szintlépés-varázsló visz tovább
  const ncBlank = ({name = '', owner = '', target = 1, methods = NC_METHODS, equip = 'any', by = '', at = ''} = {}) => {
    const to = int(target, 1, 1, 20);
    return norm({name: name || 'Új karakter', owner, auto: true, build: {levels: [], spells: {}, base: Object.fromEntries(ABIL.map(a => [a, 10]))},
      newChar: {step: 'alap', target: to, methods, equip, by, at}, levelUp: to > 1 ? {to, by, at, mc: false} : null, updatedBy: by, updatedAt: at});
  };
  // 6 × 4d6, a legkisebb kocka nélkül (PHB 13. o.)
  const ncRoll = rnd => Array.from({length: 6}, () => { const k = Array.from({length: 4}, () => rnd(6)).sort((a, b) => a - b); return k[1] + k[2] + k[3]; });
  const ncPool = nc => nc.method === 'array' ? NC_ARRAY : nc.method === 'roll' ? nc.rolls || [] : [];
  // a kiosztásból (array, roll) az alapértékek; ami még nincs kiosztva, az 10
  const ncBaseFromPick = (nc, pick) => { const pool = ncPool(nc); return Object.fromEntries(ABIL.map(a => [a, pool[pick[a]] ?? 10])); };
  const ncBuyLeft = base => NC_BUY_POINTS - ABIL.reduce((t, a) => t + (NC_BUY_COST[base[a]] ?? 99), 0);
  // a képességek rendben vannak-e: '' vagy a hiba szövege
  function ncAbilityProblem(nc, base) {
    if (!nc.method) return 'Válassz módszert.';
    if (nc.method === 'array' || nc.method === 'roll') {
      if (nc.method === 'roll' && !nc.rolls) return 'Dobj előbb.';
      const v = ABIL.map(a => nc.pick[a]);
      return v.some(x => x == null || x >= ncPool(nc).length) ? 'Minden képességhez rendelj értéket.' : new Set(v).size < 6 ? 'Minden érték csak egyszer használható.' : '';
    }
    if (nc.method === 'buy') {
      if (ABIL.some(a => !(base[a] in NC_BUY_COST))) return 'Point buy: minden érték 8 és 15 között lehet.';
      const left = ncBuyLeft(base);
      return left < 0 ? `Point buy: ${-left} ponttal túl sok.` : '';
    }
    return ABIL.some(a => base[a] < 3 || base[a] > 18) ? 'Kézi érték: 3 és 18 között.' : '';
  }
  // osztályváltásnál a felszerelés-lépésből csak a háttér választásai maradnak (h…); az osztályéi (c…), a kezdőarany-dobás és a kosár nem
  function ncOsztalyEq(eq) {
    const hatter = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => k.startsWith('h')));
    return {...eq, pick: hatter(eq?.pick), cat: hatter(eq?.cat), gold: null, cart: []};
  }
  // osztályválasztás: az 1. szint; a régi osztály választásai kiesnek
  function ncSetClass(b, cls) {
    const regi = b.levels[0]?.c, ch = Object.fromEntries(Object.entries(b.ch).filter(([k]) => !regi || !k.startsWith(regi + ':')));
    return normBuild({...b, levels: [{c: cls, hp: null}], sub: {}, spells: {}, ch});
  }
  // a varázsló választási helyei: a felépítés minden nyitott helye (az alfaj a faj-listában van); missing: hány kötelező hiányzik
  function ncPlan(s, rb) {
    const cr = calc(s, rb), item = c => ({c, missing: c.kind === 'tce' ? 0 : choiceMissing(c, cr, rb)}),   // a TCE-kérdés az új karakternél nem kötelező (Teendő marad)
      all = cr.choices.filter(c => c.kind !== 'subrace').map(item);
    return {cr, choices: all.filter(x => !SPELL_KINDS.includes(x.c.kind)).sort((a, b) => (LU_ORDER[a.c.kind] ?? 9) - (LU_ORDER[b.c.kind] ?? 9)), spells: all.filter(x => SPELL_KINDS.includes(x.c.kind))};
  }

  // ---------- kezdő felszerelés (TERV-kezdo-felszereles.md): a szabálykönyv classes[].se / backgrounds[].se sorai feloldva ----------
  const SE_FEGYVER = (wc, tc) => x => ['M', 'R'].includes(x.tc) && x.wc === wc && (!tc || x.tc === tc);
  const SE_CAT = {weaponSimple: SE_FEGYVER('simple'), weaponSimpleMelee: SE_FEGYVER('simple', 'M'), weaponSimpleRanged: SE_FEGYVER('simple', 'R'),
    weaponMartial: SE_FEGYVER('martial'), weaponMartialMelee: SE_FEGYVER('martial', 'M'), weaponMartialRanged: SE_FEGYVER('martial', 'R'),
    instrumentMusical: x => x.tc === 'INS', toolArtisan: x => x.tc === 'AT', setGaming: x => x.tc === 'GS',
    focusSpellcastingArcane: x => x.tc === 'SCF' && x.scf === 'arcane', focusSpellcastingDruidic: x => x.tc === 'SCF' && x.scf === 'druid', focusSpellcastingHoly: x => x.tc === 'SCF' && x.scf === 'holy'};
  const SE_CAT_HU = {weaponSimple: 'bármely simple weapon', weaponSimpleMelee: 'bármely simple melee weapon', weaponSimpleRanged: 'bármely simple ranged weapon',
    weaponMartial: 'bármely martial weapon', weaponMartialMelee: 'bármely martial melee weapon', weaponMartialRanged: 'bármely martial ranged weapon',
    instrumentMusical: 'bármely hangszer', toolArtisan: "bármely artisan's tools", setGaming: 'bármely gaming set',
    focusSpellcastingArcane: 'arcane focus', focusSpellcastingDruidic: 'druidic focus', focusSpellcastingHoly: 'holy symbol'};
  // egy kategória választható tárgyai (csak PHB-s, nem mágikus, nem csoport) név szerint
  function seCatItems(cat, rb) {
    const f = SE_CAT[cat];
    return f ? [...(rb?.baseItems || []), ...(rb?.items || [])].filter(x => x.s === 'PHB' && !x.mag && !x.grp?.length && f(x)).sort((a, b) => a.n.localeCompare(b.n)).map(refOf) : [];
  }
  // egy tétel feloldva: {kind: 'item', ref, n, q, dn, cp} | {kind: 'cat', label, from: [refek], q, dn} | {kind: 'money', cp}
  function seTetelFel(t, rb) {
    const q = num(t.q) > 1 ? num(t.q) : 1, cp = num(t.cp);
    if (t.cat) return {kind: 'cat', cat: t.cat, label: SE_CAT_HU[t.cat] || t.cat, from: seCatItems(t.cat, rb), q};
    if (t.r) {
      const it = rbFind([...(rb?.baseItems || []), ...(rb?.items || [])], t.r);
      if (it?.grp?.length) return {kind: 'cat', cat: '', label: it.n.toLowerCase(), from: it.grp.map(g => rbFind(rb.items.concat(rb.baseItems), g)).filter(Boolean).map(refOf), q, dn: str(t.dn, 200), cp};
      return {kind: 'item', ref: it ? refOf(it) : '', n: it ? it.n : refName(t.r), q, dn: str(t.dn, 200), cp};
    }
    if (t.sp) return {kind: 'item', ref: '', n: str(t.sp, 200), q, dn: '', cp};
    return cp ? {kind: 'money', cp} : null;
  }
  // a választási sorok: [{key: 'c0' | 'h0', src: 'Fighter' | 'Acolyte', tx, opts: [{k: 'a' | '_', items}]}]; gold: az osztály kezdőarany-kifejezése ('5d4*10')
  // a fix rész (_) egy választós sorban minden lehetőséghez hozzájön (ha az 5e.tools egyszer ilyet adna)
  function seRows(clsName, bgRef, rb) {
    const c = (rb?.classes || []).find(x => x.n === clsName), b = rbFind(rb?.backgrounds, bgRef);
    const fel = l => arr(l, 40).map(t => isObj(t) ? seTetelFel(t, rb) : null).filter(Boolean);
    const sorok = (o, p) => arr(o?.se?.rows, 30).filter(isObj).map((row, i) => {
      const keys = Object.keys(row).filter(k => Array.isArray(row[k])).sort(), valaszt = keys.filter(k => k !== '_'), fix = keys.includes('_') ? fel(row._) : [];
      return {key: p + i, src: o.n, tx: p === 'c' ? str(o.se.tx?.[i], 500) : '',
        opts: valaszt.length ? valaszt.map(k => ({k, items: [...fel(row[k]), ...fix]})) : [{k: '_', items: fix}]};
    });
    return {rows: [...sorok(c, 'c'), ...sorok(b, 'h')], gold: str(c?.se?.gold, 40), has: !!(c?.se || b?.se)};
  }
  // jártas-e a karakter a fegyverben (a calc profs.weapons szövegéből, ugyanúgy, mint a támadásoknál); nem fegyvernél mindig igen
  function seJartas(cr, ref, rb) {
    const r = rbFind([...(rb?.baseItems || []), ...(rb?.items || [])], ref);
    if (!r || !['M', 'R'].includes(r.tc)) return true;
    return fegyverJartas(String(cr?.profs?.weapons || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean), r, r.n);
  }
  const seKulcs = (row, opt, j) => `${row.key}:${opt.k}:${j}`;
  const seOpt = (row, eq) => row.opts.length === 1 ? row.opts[0] : row.opts.find(o => o.k === eq?.pick?.[row.key]) || null;
  // csomag módban mi hiányzik még (szöveg; üres = kész)
  function seHiany(rows, eq) {
    for (const row of rows) {
      const opt = seOpt(row, eq);
      if (!opt) return `Válassz: ${row.src} – ${row.tx || 'felszerelés'}`;
      for (const [j, t] of opt.items.entries()) {
        if (t.kind !== 'cat') continue;
        const v = arr(eq?.cat?.[seKulcs(row, opt, j)], 10);
        if (v.length < t.q || v.slice(0, t.q).some(r => !t.from.includes(r))) return `Válassz: ${t.label}`;
      }
    }
    return '';
  }
  // a kész tárgylista a lapra: {items: [inventory-tételek], cp: a pénz rézben}; csomag módban az osztály + a háttér a háttér pénzével
  function seCsomag(rows, eq) {
    const list = []; let cp = 0;
    for (const row of rows) {
      const opt = seOpt(row, eq);
      if (!opt) continue;
      opt.items.forEach((t, j) => {
        cp += num(t.cp);
        if (t.kind === 'item') list.push({ref: t.ref, n: t.n, q: t.q, dn: t.dn});
        else if (t.kind === 'cat') arr(eq?.cat?.[seKulcs(row, opt, j)], 10).slice(0, t.q).filter(r => t.from.includes(r)).forEach(r => list.push({ref: r, n: refName(r), q: 1, dn: t.dn || ''}));
      });
    }
    return {list, cp};
  }
  // [{ref, n, q, dn}] → inventory-tételek: az azonos tárgy összevonva, a csomag kibontva (tárolóba), a „Arrows (20)” 20 db Arrow;
  // felszerelve: az első páncél, a pajzs és a fegyverek (így az AC és a támadások azonnal számolódnak)
  function seLeltar(list, rb, regi = []) {
    const all = [...(rb?.baseItems || []), ...(rb?.items || [])], out = [];
    const ujTetel = (ref, n, q, container = '', note = '') => {
      let r = ref ? rbFind(all, ref) : null;
      const m = (r?.n || n).match(/^(.+?)s?\s*\((\d+)\)$/), egy = m && rbFind(all, m[1] + '|' + (r?.s || 'PHB'));
      if (egy && egy.tc === r?.tc) { q *= +m[2]; r = egy; }
      const name = r ? r.n : str(n, 200), refStr = r ? refOf(r) : '';
      const have = out.find(i => i.name === name && i.container === container && i.ref === refStr && i.note === note);
      if (have) { have.qty += q; return; }
      out.push({name, qty: q, equipped: false, attuned: false, magic: !!r?.mag, rarity: r?.rar || '', container, note, ref: refStr, _r: r});
    };
    for (const x of list) {
      const r = x.ref ? rbFind(all, x.ref) : null, note = x.dn && x.dn.toLowerCase() !== String(r?.n || x.n).toLowerCase() ? x.dn : '';
      ujTetel(x.ref, x.n, x.q, '', note);
      // a csomag tartalma (a szöveges tételek is, pl. a Priest's Pack vestmentsje)
      if (r?.pk?.length) for (let k = 0; k < x.q; k++) for (const p of r.pk) if (isObj(p) && (p.r || p.sp)) ujTetel(p.r || '', p.r ? refName(p.r) : p.sp, num(p.q) > 1 ? num(p.q) : 1, r.n);
    }
    let pancel = [...regi].some(i => i.equipped && ARMOR_TC.includes(rbFind(all, i.ref || i.name)?.tc)), pajzs = [...regi].some(i => i.equipped && rbFind(all, i.ref || i.name)?.tc === 'S');
    for (const i of out) {
      const tc = i._r?.tc, kont = !!i.container;
      if (!kont && ARMOR_TC.includes(tc) && !pancel) { i.equipped = true; pancel = true; }
      else if (!kont && tc === 'S' && !pajzs) { i.equipped = true; pajzs = true; }
      else if (!kont && ['M', 'R'].includes(tc) && i._r?.dmg) i.equipped = true;
      delete i._r;
    }
    return out;
  }
  const seErmek = cp => { cp = Math.max(0, Math.floor(num(cp))); return {gp: Math.floor(cp / 100), sp: Math.floor(cp % 100 / 10), cp: cp % 10}; };
  // a varázsló Kész-e: a lap új inventory-ja és currency-je (a meglévők mellé)
  // a felszerelés módja: a DM által rögzített (csak csomag / csak arany), különben a játékos választása ('' = még nem választott)
  const seMod = nc => !nc ? '' : nc.equip && nc.equip !== 'any' ? nc.equip : nc.eq?.mode || '';
  // ---------- arany mód: az osztály kezdőarany-dobása (PHB 143. o.), vásárlás a PHB-árakon ----------
  const SE_CP = {pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1};
  // a szabálykönyv tárgyának ára rézben ('15 gp' → 1500); ár nélkül 0
  const seAr = it => { const m = String(it?.v || '').replace(/,/g, '').match(/^([\d.]+)\s*(pp|gp|ep|sp|cp)$/); return m ? Math.round(parseFloat(m[1]) * SE_CP[m[2]]) : 0; };
  // amit a kosárba lehet tenni: PHB-s, nem mágikus, áras tárgy (a tárgycsoport nem)
  const boltCache = new WeakMap();
  function seBolt(rb) {
    if (!rb) return [];
    if (boltCache.has(rb)) return boltCache.get(rb);
    const seen = new Set(), list = [...(rb.baseItems || []), ...(rb.items || [])].filter(x => x.s === 'PHB' && !x.mag && !x.grp?.length && seAr(x) > 0 && !seen.has(x.n.toLowerCase()) && seen.add(x.n.toLowerCase()));
    boltCache.set(rb, list);
    return list;
  }
  // '5d4*10' → gp (a Monké '5d4'); rnd(n) 1..n
  function seAranyDob(expr, rnd) {
    const m = String(expr || '').match(/^(\d+)d(\d+)(?:\*(\d+))?$/);
    if (!m) return 0;
    let t = 0;
    for (let i = 0; i < +m[1]; i++) t += rnd(+m[2]);
    return t * (m[3] ? +m[3] : 1);
  }
  // a kosár feloldva: [{ref, n, q, ar}] és az összeg rézben (a szabálykönyvben nem szereplő tétel kimarad)
  function seKosar(eq, rb) {
    const bolt = seBolt(rb), list = arr(eq?.cart, 100).map(c => { const it = rbFind(bolt, c.r); return it ? {ref: refOf(it), n: it.n, q: Math.max(1, num(c.q, 1)), ar: seAr(it)} : null; }).filter(Boolean);
    return {list, koltseg: list.reduce((t, x) => t + x.q * x.ar, 0)};
  }
  function seEredmeny(s, rb) {
    const eq = s.newChar?.eq || normSeEq(null), rows = seRows(s.build.levels[0]?.c, s.build.background, rb).rows, mod = seMod(s.newChar);
    const kosar = mod === 'gold' && eq.gold != null ? seKosar(eq, rb) : null;
    const {list, cp} = mod === 'pack' ? seCsomag(rows, eq) : kosar ? {list: kosar.list, cp: Math.max(0, eq.gold * 100 - kosar.koltseg)} : {list: [], cp: 0};
    const items = seLeltar(list, rb, s.inventory), cur = {...s.currency}, add = seErmek(cp);
    for (const k of Object.keys(add)) cur[k] = num(cur[k]) + add[k];
    return {inventory: normInventory([...s.inventory, ...items]), currency: cur, items, cp};
  }

  // ---------- leírások a felugró „i” ablakhoz: mit kell tenni, és ki tudja megcsinálni (hol: app | homebrew | dm); a szabad szöveges mezők sablonja és példája ----------
  const {BUILD_HELY = '', SAJAT_JELLEMZO = '', KEZI_INFO = []} = ADAT;  // a ✋ teendők szövegei (sheet-adat.js)
  function todoInfo(t, cr) {
    const cim = String(t.text), c = cr?.choices?.find(x => x.key === t.key);
    if (t.kind === 'missing') return {cim, hol: 'vegyes', mit: ['A lap olyasmire hivatkozik, ami nincs a szabálykönyvben, ezért a hatása nem számít.', 'Te is választhatsz helyette mást: Alapadatok fül → Felépítés. A saját (homebrew) tétel hatását Saját jellemzőként és ✎ felülírással viheted fel.', 'Ha a könyvben kellene lennie, csak a DM tudja újratölteni a szabálykönyvet: DM Screen → Menü → 📖 Szabálykönyv.']};
    if (t.kind === 'manual') {
      const x = KEZI_INFO.find(([re]) => re.test(cim));
      return x ? {cim, hol: x[1], mit: x[2]} : {cim, hol: 'homebrew', mit: ['A program ezt nem tudja helyetted eldönteni. Olvasd el a jellemző leírását (Képességek fül alja).', `A választásod írd ide: ${SAJAT_JELLEMZO}. Ha számolt értéket érint, az Alapadatok fül → Számolt értékek → ✎ Felülírás.`, 'Utána pipáld ki ezt a teendőt.']};
    }
    const marad = c ? c.n - c.ok.length : 0, lista = l => l.join(', ');
    const fele = {
      subclass: () => 'Válaszd ki az alosztályt a listából. Lehet, hogy utána újabb választások jelennek meg, és a varázslatlista is bővülhet.',
      subrace: () => 'Válaszd ki az alfajt: Alapadatok fül → Felépítés → Faj lista.',
      asi: () => 'Válassz: +2 egy képességre, +1 két képességre, vagy egy feat. A ⚠ jelű feat előfeltétele most nem teljesül: választható, de előbb beszéld meg a DM-mel.',
      feat: () => 'Válassz egy featet a listából. A program a képességértéket, a fajt, a jártasságot és a varázslást nézi (a szabálykönyv újratöltése után): a ⚠ jelű feat feltétele most nem teljesül; választható, de előbb beszéld meg a DM-mel. A többi feltételt nézd meg a könyvben.',
      ability: () => `Válassz képességet, amit növel: még ${marad} darabot.`,
      saves: () => `Válassz mentő-jártasságot: még ${marad} darabot.`,
      skills: () => `Válassz skillt: még ${marad} darabot${Array.isArray(c?.from) ? ', ezek közül: ' + lista(c.from.map(k => skillLabel(skillKey(k)))) : ''}. Ami máshonnan már jár, az nem választható.`,
      expertise: () => `Válassz expertise-t: még ${marad} darabot. Csak olyan skill lehet, amiben már jártas vagy.`,
      lang: () => `Válassz nyelvet: még ${marad} darabot. Amit már tudsz, az nem választható.`,
      tool: () => `Válassz eszközt: még ${marad} darabot${Array.isArray(c?.from) ? ', ezek közül: ' + lista(c.from) : ' (a mezőnél lévő i gomb mutat példát)'}.`,
      opt: () => `Válassz a listából: még ${marad} darabot.`,
      pick: () => `Válassz: még ${marad} darabot${Array.isArray(c?.from) ? ', ezek közül: ' + lista(c.from) : ' (a mezőnél lévő i gomb mutat példát)'}.`,
      spell: () => `Válassz varázslatot: még ${marad} darabot.`,
      tce: () => c?.key?.endsWith(':' + TCE_LISTA) ? 'A TCE (Tasha\'s Cauldron of Everything) bővített varázslatlistája: igen esetén ezek a varázslatok is választhatók (a választóban „TCE” jelöléssel). Szintlépéskor az azon a szinten nyíló kérdésre felelni kell, egyébként (új karakter, korábbi szintek) nem kötelező; bármikor átállítható.' : 'A TCE (Tasha\'s Cauldron of Everything) opcionális változata. Igen: ez a jellemző jár, és ha egy PHB-jellemzőt helyettesít, az kimarad. Nem: marad a PHB. Szintlépéskor az azon a szinten nyíló kérdésre felelni kell, egyébként (új karakter, korábbi szintek) nem kötelező; bármikor átállítható (Alapadatok fül → Felépítés).',
      cantrips: () => `Válassz cantripet: még ${marad} darabot.`,
      known: () => `Válassz ismert varázslatot: még ${marad} darabot. Ha az osztályod alosztálya bővíti a listát, előbb azt válaszd ki.`,
      book: () => `Válassz varázslatot a spellbookba: még ${marad} darabot.`
    }[t.kind];
    return {cim, hol: 'app', mit: t.kind === 'subrace' ? [fele()] : [fele ? fele() : 'Válassz a listából.', BUILD_HELY]};
  }
  // szabad szöveges választó (eszköz, állattárs, fegyver…)
  function freeInfo(c) {
    const h = c.help || (c.kind === 'tool' ? {mit: 'Egy eszköz, amiben jártas leszel (artisan\'s tools, hangszer, gaming set, kit).', sablon: 'Az eszköz neve angolul, mezőnként egy.', pelda: "Smith's Tools"} : {mit: 'Írd be a választásodat.', sablon: 'Bármilyen rövid szöveg.', pelda: ''});
    return {cim: `${c.label || FX_LABEL[c.kind] || c.src}: mit írj ide?`, ...h, mit: [h.mit]};
  }
  const {MEZO_INFO = {}} = ADAT;  // a szabad szöveges mezők leírása (sheet-adat.js)

  // ---------- faji és feat-képességbónusz a kézi lapon (a beírt értékekhez adva) ----------
  // fixed: azonnal hozzáadható; choose: a játékos választ (pl. Half-Elf 2× +1, Resilient)
  function abBonusOf(fx) {
    const fixed = {}, choose = [];
    for (const f of fx || []) {
      if (isObj(f?.ab)) for (const a of ABIL) if (num(f.ab[a])) fixed[a] = (fixed[a] || 0) + num(f.ab[a]);
      if (isObj(f?.abChoose)) choose.push({from: arr(f.abChoose.from, 6).filter(a => ABIL.includes(a)), n: Math.max(1, num(f.abChoose.n, 1)), amt: Math.max(1, num(f.abChoose.amt, 1))});
    }
    return {fixed, choose: choose.map(c => ({...c, from: c.from.length ? c.from : ABIL}))};
  }
  function raceAb(label, rb) {
    const o = findRace(label, rb);
    if (!o) return {fixed: {}, choose: []};
    const r = rbFind(rb.races, o.race), sr = o.subrace ? rbFind(rb.subraces.filter(x => x.race === r?.n), o.subrace) : null;
    const drop = new Set(sr?.ow || []);
    return abBonusOf([...(r?.fx || []).filter(f => !(isObj(f) && Object.keys(f).some(k => drop.has(k)))), ...(sr?.fx || [])]);
  }
  // fajváltás: a régi faj rögzített bónusza le, az újé fel (legfeljebb 20, legalább 1)
  function swapRaceAb(abilities, oldLabel, newLabel, rb) {
    const o = raceAb(oldLabel, rb).fixed, n = raceAb(newLabel, rb).fixed;
    return Object.fromEntries(ABIL.map(a => { const v = num(abilities[a], 10), d = (n[a] || 0) - (o[a] || 0); return [a, d > 0 ? Math.min(Math.max(v, 20), v + d) : Math.max(1, v + d)]; }));
  }
  const addAb = (abilities, inc) => Object.fromEntries(ABIL.map(a => [a, inc[a] ? Math.min(Math.max(num(abilities[a], 10), 20), num(abilities[a], 10) + inc[a]) : num(abilities[a], 10)]));

  // ---------- aktív hatások (spell, feature) és állapotok: amíg a lapon vannak, a mechanikájuk magától érvényesül ----------
  // ac: +AC; acMin: legalább ennyi (Barkskin); armorless: 13 + DEX páncél nélkül (Mage Armor); speed: +ft; speed0 / speedMul;
  // adv / dis / fail: d20-dobások (atk, check, check:str, save, save:dex); bonus: kocka a dobáshoz; dmg: kocka / szám a fegyversebzéshez;
  // conc: koncentrációs spell (a koncentráció végén lekerül); self: castoláskor felajánlja magára; neg: káros állapot (a DM kikapcsolhatja)
  const EFFECTS = {
    'Mage Armor': {armorless: 13, self: true, text: 'AC 13 + DEX, ha nincs rajtad páncél'},
    'Shield': {ac: 5, self: true, text: '+5 AC a következő köröd elejéig'},
    'Shield of Faith': {ac: 2, conc: true, text: '+2 AC'},
    'Haste': {ac: 2, speedMul: 2, adv: ['save:dex'], conc: true, text: '+2 AC, dupla speed, előny a DEX mentőre'},
    'Barkskin': {acMin: 16, conc: true, text: 'az AC legalább 16'},
    'Longstrider': {speed: 10, text: '+10 ft speed'},
    'Bless': {bonus: {atk: '1d4', save: '1d4'}, conc: true, text: '+1d4 a támadásra és a mentőre'},
    'Bane': {bonus: {atk: '-1d4', save: '-1d4'}, conc: true, neg: true, text: '−1d4 a támadásra és a mentőre'},
    "Hunter's Mark": {dmg: '1d6', conc: true, self: true, text: '+1d6 sebzés a megjelölt célpontra'},
    'Hex': {dmg: '1d6', conc: true, self: true, text: '+1d6 necrotic sebzés a megátkozott célpontra'},
    'Enlarge': {adv: ['check:str', 'save:str'], dmg: '1d4', conc: true, text: 'előny a STR próbára és mentőre, +1d4 fegyversebzés'},
    'Reduce': {dis: ['check:str', 'save:str'], dmg: '-1d4', conc: true, neg: true, text: 'hátrány a STR próbára és mentőre, −1d4 fegyversebzés'},
    'Rage': {adv: ['check:str', 'save:str'], dmg: 'rage', melee: true, resist: 'bludgeoning, piercing, slashing', res: 'Rage', text: 'előny a STR próbára és mentőre, + Rage-sebzés közelharcban, ellenállás: bludgeoning, piercing, slashing'},
    'Bladesong': {acAbil: 'int', speed: 10, adv: ['check:dex:acrobatics'], text: '+INT az AC-hoz, +10 ft speed, előny az Acrobatics próbára'},
    'Dodge': {adv: ['save:dex'], text: 'a rád irányuló támadás hátrányos, előny a DEX mentőre'},
    // PHB 2014 állapotok
    'Blinded': {dis: ['atk'], neg: true, text: 'hátrány a támadásra; a látást igénylő próba sikertelen'},
    'Charmed': {neg: true, text: 'nem támadhatod a bűvölőt'},
    'Deafened': {neg: true, text: 'a hallást igénylő próba sikertelen'},
    'Frightened': {dis: ['atk', 'check'], neg: true, text: 'hátrány a támadásra és a próbákra, amíg látod a félelem forrását'},
    'Grappled': {speed0: true, neg: true, text: 'a speed 0'},
    'Incapacitated': {neg: true, text: 'nincs akció és reakció'},
    'Invisible': {adv: ['atk'], text: 'előny a támadásra; a rád irányuló támadás hátrányos'},
    'Paralyzed': {fail: ['save:str', 'save:dex'], speed0: true, neg: true, text: 'cselekvésképtelen, a STR és DEX mentő automatikusan sikertelen'},
    'Petrified': {fail: ['save:str', 'save:dex'], speed0: true, neg: true, resist: 'minden sebzés', text: 'cselekvésképtelen, STR és DEX mentő sikertelen, ellenállás minden sebzésre'},
    'Poisoned': {dis: ['atk', 'check'], neg: true, text: 'hátrány a támadásra és a próbákra'},
    'Prone': {dis: ['atk'], neg: true, text: 'hátrány a támadásra; felállás: fél speed'},
    'Restrained': {dis: ['atk', 'save:dex'], speed0: true, neg: true, text: 'a speed 0, hátrány a támadásra és a DEX mentőre'},
    'Stunned': {fail: ['save:str', 'save:dex'], speed0: true, neg: true, text: 'cselekvésképtelen, a STR és DEX mentő automatikusan sikertelen'},
    'Unconscious': {fail: ['save:str', 'save:dex'], speed0: true, neg: true, text: 'eszméletlen, a STR és DEX mentő automatikusan sikertelen'}
  };
  const INCAP = ['Incapacitated', 'Paralyzed', 'Petrified', 'Stunned', 'Unconscious'];
  const effectOf = name => EFFECTS[Object.keys(EFFECTS).find(k => k.toLowerCase() === String(name).trim().toLowerCase())] || null;
  // egy állapot / hatás leírása a felugró ablakhoz (TERV-fejlesztesek-2026-11-21.md, 1. lépés), a DM Screen és a telefonos lap is ezt használja:
  // n: a név, hu: saját magyar összefoglaló (SheetAdat.COND_INFO), szintek: az Exhaustion szintjei ({l, t}; „Exhaustion 3” → az 1–3., szint nélkül mind),
  // en: a PHB angol szövege a szabálykönyvből (ha be van töltve), fx: az aktív hatás gépi leírása (EFFECTS). Ismeretlen (saját) állapotnál minden üres.
  const COND_INFO = ADAT.COND_INFO || {}, EXH_INFO = ADAT.EXH_INFO || [], RES_INFO = ADAT.RES_INFO || {};
  function condLeiras(name, rb = null) {
    const n = String(name ?? '').trim(), exh = n.match(/^exhaustion(?:\s+([1-6]))?$/i);
    const alap = exh ? 'Exhaustion' : Object.keys(COND_INFO).find(k => k.toLowerCase() === n.toLowerCase()) || '';
    const szintek = exh ? EXH_INFO.map((t, l) => ({l, t})).filter(x => x.l && x.t && x.l <= (+exh[1] || 6)) : [];
    const en = (alap || n) && Array.isArray(rb?.conditions) ? rb.conditions.find(x => String(x?.n || '').toLowerCase() === (alap || n).toLowerCase())?.tx || '' : '';
    return {n, hu: alap ? COND_INFO[alap] : '', szintek, en: String(en), fx: (!exh && effectOf(n)?.text) || ''};
  }
  // egy erőforrás leírása (TERV-fejlesztesek-2026-11-21.md, 8. lépés), sorrendben: a saját leírás (desc), a lap azonos nevű jellemzője
  // (vagy amelyiknek a neve „…: Név” – pl. „Channel Divinity: Harness Divine Power”), a szabálykönyv osztály-feature-e; {src: 'sajat' | 'jellemzo' | 'szabalykonyv' | '', tx}
  function resLeiras(s, r, rb = null) {
    const n = String(r?.name || '').trim().toLowerCase();
    if (r?.desc) return {src: 'sajat', tx: String(r.desc)};
    if (!n) return {src: '', tx: ''};
    const egyezik = x => { const m = String(x || '').trim().toLowerCase(); return m === n || m.endsWith(': ' + n); };
    const f = (s?.features || []).filter(x => egyezik(x.name) && String(x.text || '').trim()).sort((a, b) => (a.name.toLowerCase() === n ? 0 : 1) - (b.name.toLowerCase() === n ? 0 : 1))[0];
    if (f) return {src: 'jellemzo', tx: ddbSablonLap(String(f.text), f.name, s)};
    const oszt = new Set((s?.classes || []).map(c => findClass(c.name) || c.name)), jelolt = Array.isArray(rb?.features) ? rb.features.filter(x => egyezik(x?.n) && x.tx) : [];
    const k = jelolt.find(x => oszt.has(x.cls)) || jelolt[0];
    if (k) return {src: 'szabalykonyv', tx: String(k.tx)};
    const p = Object.keys(RES_INFO).find(x => x.toLowerCase() === n);  // a program saját leírása (Inspiration)
    return p ? {src: 'program', tx: RES_INFO[p]} : {src: '', tx: ''};
  }
  // összekapcsolt erőforrás (TERV-fejlesztesek-2026-11-21.md, 4. lépés; SheetAdat.RES_KAPCS): a(z) i. erőforrás új used-je mellett a kapcsolt is ugyanannyival
  // változik (a visszavonás is visszaad). Visszatér: {resources, cel: a kapcsolt erőforrás | null, elfogyott: nem futja a kapcsoltból, slotMax: visszakapható slot szintje (0 = nincs)}
  const RES_KAPCS = ADAT.RES_KAPCS || {}, RES_SLOT = ADAT.RES_SLOT || {};
  const kulcsCI = (o, n) => Object.keys(o).find(k => k.toLowerCase() === String(n || '').trim().toLowerCase());
  function resKapcsolt(s, i, ujUsed) {
    const r = s.resources[i];
    if (!r) return {resources: s.resources, cel: null, elfogyott: false, slotMax: 0};
    const uj = Math.max(0, Math.min(r.max, ujUsed)), d = uj - r.used, k = kulcsCI(RES_KAPCS, r.name);
    const ci = k ? s.resources.findIndex(x => x.name.toLowerCase() === RES_KAPCS[k].toLowerCase()) : -1, cel = ci >= 0 ? s.resources[ci] : null;
    const resources = s.resources.map((x, j) => j === i ? {...x, used: uj} : j === ci && d ? {...x, used: Math.max(0, Math.min(x.max, x.used + d))} : x);
    const sk = kulcsCI(RES_SLOT, r.name);
    return {resources, cel, elfogyott: !!cel && d > 0 && cel.used + d > cel.max, slotMax: d > 0 && sk && RES_SLOT[sk] === 'pbFel' ? Math.ceil(pb(s) / 2) : 0};
  }
  // a felszerelt páncél / pajzs: a szabálykönyvből, ennek hiányában név alapján
  function wornArmor(s, rb) {
    const items = rb?.items && rb.baseItems && rb.variants ? allItems(rb) : [];
    const worn = s.inventory.filter(i => i.equipped).map(i => ({i, r: items.length ? byRef(items, i.ref, i.name) : null}));
    const isShield = x => x.r ? x.r.tc === 'S' : /\bshield\b/i.test(x.i.name);
    const isArmor = x => x.r ? ARMOR_TC.includes(x.r.tc) : /\b(armor|mail|plate|breastplate|hide)\b/i.test(x.i.name) && !isShield(x);
    return {armor: worn.some(isArmor), shield: worn.some(isShield)};
  }
  const rageDmg = s => { const l = s.classes.filter(c => findClass(c.name) === 'Barbarian').reduce((t, c) => t + c.level, 0); return l >= 16 ? 4 : l >= 9 ? 3 : 2; };
  // a lap aktív hatásai összesítve: AC, speed (a lapon tárolt alapértékből), dobás-módosítók, sebzés, teendőszöveg
  function effects(s, rb = null) {
    const off = new Set(s.effOff || []), act = [];
    for (const n of s.conditions) { const fx = effectOf(n); if (fx && !off.has(n)) act.push({name: n, fx}); }
    const ex = s.exhaustion, exFx = {dis: [...(ex >= 1 ? ['check'] : []), ...(ex >= 3 ? ['atk', 'save'] : [])], speedHalf: ex >= 2, speed0: ex >= 5};
    if (ex && !off.has('Exhaustion')) act.push({name: 'Exhaustion ' + ex, fx: exFx});
    const w = wornArmor(s, rb), dex = mod(s.abilities.dex);
    let ac = s.ac; const acParts = [];
    for (const {name, fx} of act) {
      if (fx.armorless && !w.armor) { const v = fx.armorless + dex + (w.shield ? 2 : 0); if (v > ac) { acParts.push(name); ac = v; } }
      if (fx.acMin && fx.acMin > ac) { acParts.push(name); ac = fx.acMin; }
    }
    let acAdd = 0;  // a hozzáadott rész (Shield of Faith, Haste…): a DM AC-átírásából ezt kell levonni, hogy az alapérték maradjon a lapon
    for (const {name, fx} of act) {
      const v = (fx.ac || 0) + (fx.acAbil && !w.armor && !w.shield ? Math.max(1, mod(s.abilities[fx.acAbil])) : 0);
      if (v) { ac += v; acAdd += v; acParts.push(name); }
    }
    const m = String(s.speed).match(/\d+/);
    let walk = m ? +m[0] : 30;
    const speedMod = {plus: 0, mul: 1, half: act.some(x => x.fx.speedHalf)};  // a speedAlap ebből számol vissza
    for (const {fx} of act) if (fx.speed) speedMod.plus += fx.speed;
    for (const {fx} of act) if (fx.speedMul) speedMod.mul *= fx.speedMul;
    walk = (walk + speedMod.plus) * speedMod.mul;
    if (speedMod.half) walk = Math.floor(walk / 2);
    const zero = act.find(x => x.fx.speed0);
    if (zero) walk = 0;
    const speed = m ? String(s.speed).replace(/\d+/, walk) : `${walk} ft.`;
    const pick = k => act.flatMap(x => (x.fx[k] || []).map(t => ({t, src: x.name})));
    const dmg = act.filter(x => x.fx.dmg).map(x => ({v: x.fx.dmg === 'rage' ? String(rageDmg(s)) : x.fx.dmg, melee: !!x.fx.melee, src: x.name}));
    return {active: act.map(x => x.name), ac, acAdd, acParts, speed, speedMod, speedNote: zero ? zero.name : '', adv: pick('adv'), dis: pick('dis'), fail: pick('fail'),
      bonus: act.flatMap(x => Object.entries(x.fx.bonus || {}).map(([k, v]) => ({k, v, src: x.name}))), dmg,
      resist: act.map(x => x.fx.resist).filter(Boolean).join(', ')};
  }
  // egy d20-dobás (kind: 'atk', 'check:dex:stealth', 'save:wis', 'init' = DEX próba) módosítói a hatásokból
  function rollFx(e, kind) {
    const k = kind === 'init' ? 'check:dex' : String(kind || '');
    const hit = list => list.filter(x => k === x.t || k.startsWith(x.t + ':'));
    const type = k.split(':')[0];
    return {adv: hit(e.adv).map(x => x.src), dis: hit(e.dis).map(x => x.src), fail: hit(e.fail).map(x => x.src), bonus: e.bonus.filter(x => x.k === type)};
  }
  // a hatásokkal együtt mutatott speed átírásából a lapra menő alapérték (az effects fordítottja: Haste, Longstrider, Exhaustion, Grappled…)
  function speedAlap(s, uj, rb = null) {
    const e = effects(s, rb), m = String(uj).match(/\d+/);
    if (!m) return uj;
    const {plus, mul, half} = e.speedMod, mutat = String(e.speed).match(/\d+/);
    let n = +m[0];
    // a szám nem változott (csak a szöveg többi része): az alapérték marad; 0-ra állító hatás alatt a beírt szám maga az alap
    if (mutat && n === +mutat[0]) n = +(String(s.speed).match(/\d+/) || [30])[0];
    else if (!e.speedNote) n = Math.max(0, Math.round((half ? n * 2 : n) / mul - plus));
    return String(uj).replace(/\d+/, n);
  }
  // a lap hatásai egy d20-dobásra (f: rollFx) – a telefon és a DM Screen közös dobása; manual: a kézi 'adv' | 'dis' | ''
  // automatikus kudarcnál {fail: okok}; különben a két kocka (a, b), a számító (nat), a plusz kockák (plusz, extra) és az ok (why)
  function d20Hatassal(f, manual = '') {
    if (f.fail.length) return {fail: f.fail.join(', ')};
    const adv = manual === 'adv' || f.adv.length > 0, dis = manual === 'dis' || f.dis.length > 0, mode = adv && !dis ? 'adv' : dis && !adv ? 'dis' : '';
    const a = rnd(20), b = rnd(20), nat = mode === 'adv' ? Math.max(a, b) : mode === 'dis' ? Math.min(a, b) : a;
    const why = [f.adv.length ? 'előny: ' + f.adv.join(', ') : '', f.dis.length ? 'hátrány: ' + f.dis.join(', ') : ''].filter(Boolean).join('; ');
    let plusz = 0, extra = '';
    for (const x of f.bonus) { const e = kockaDobas(x.v); plusz += e.total; extra += ` ${x.v.startsWith('-') ? '' : '+'}${x.v} ${x.src} ${e.detail}`; }
    return {fail: '', adv, dis, mode, a, b, nat, plusz, extra, why};
  }
  // a fegyversebzést növelő hatások (Rage, Hunter's Mark, Enlarge…); kind: 'wdmg' (távolsági) | 'wdmg:melee'; kif: a hozzáadott kockák (a flavour text súlyosságához)
  function sebzesHatasok(e, kind, crit = false) {
    let plusz = 0, extra = '', kif = '';
    for (const x of e.dmg) {
      if (x.melee && kind !== 'wdmg:melee') continue;
      const d = kockaDobas(x.v, crit && /d/.test(x.v));
      plusz += d.total; extra += ` ${x.v.startsWith('-') ? '' : '+'}${x.v} ${x.src} ${d.detail}`;
      kif += (x.v.startsWith('-') ? '' : '+') + (crit ? x.v.replace(/(\d*)d(\d+)/g, (m, n, k) => `${2 * (+n || 1)}d${k}`) : x.v);
    }
    return {plusz, extra, kif};
  }
  // varázshatás-e egy állapotnév (az „Új harc” megtarthatja): aktív hatás, ami nem PHB-állapot és nem osztályképesség / akció
  const NEM_VARAZS = ['Rage', 'Bladesong', 'Dodge'];
  const varazsHatas = name => { const k = Object.keys(EFFECTS).find(x => x.toLowerCase() === String(name).trim().toLowerCase()); return !!k && !CONDITIONS.includes(k) && !NEM_VARAZS.includes(k); };
  // koncentráció vége: a koncentrációs hatás is lekerül
  const dropConc = (conditions, spell) => conditions.filter(c => !(effectOf(c)?.conc && c.toLowerCase() === String(spell).toLowerCase()));

  // szabálymotoros lapnál a számolt mezők kézi átírása (s → n) felülírás-kulcsokra (ov) fordítva, különben a következő újraszámolás eltüntetné
  function ovEdits(s, n) {
    const out = {};
    if (n.ac !== s.ac) out.ac = n.ac;
    if (n.hp.max !== s.hp.max) out.hpMax = n.hp.max;
    if (n.speed !== s.speed) out.speed = n.speed;
    if (n.initBonus !== s.initBonus) out.init = initiative(n);
    for (const a of ABIL) {
      if (n.abilities[a] !== s.abilities[a]) out['ab:' + a] = n.abilities[a];
      if (n.saveProf.includes(a) !== s.saveProf.includes(a)) out['save:' + a] = n.saveProf.includes(a) ? 1 : 0;
    }
    for (const k of Object.keys(SKILLS)) if ((n.skillProf[k] || 0) !== (s.skillProf[k] || 0)) out['skill:' + k] = n.skillProf[k] || (n.jack ? 0.5 : 0);
    return out;
  }

  // pihenők: a változott mezőket adják vissza (a hívó írja a felhőbe)
  function shortRest(s) {
    return {
      resources: s.resources.map(r => r.reset === 'short' ? {...r, used: 0} : r),
      spellcasting: {...s.spellcasting, pact: {...s.spellcasting.pact, used: 0}}
    };
  }
  function longRest(s) {
    const back = Math.max(1, Math.floor(level(s) / 2));
    let left = back;
    const hdu = {};
    for (const h of hitDice(s)) { const r = Math.min(h.used, left); left -= r; if (h.used - r > 0) hdu[h.die] = h.used - r; }
    return {
      hp: {max: s.hp.max, cur: s.hp.max, temp: 0}, deathSaves: {ok: 0, fail: 0}, hitDiceUsed: hdu,
      resources: s.resources.map(r => r.reset === 'none' || r.reset === 'level' ? r : {...r, used: 0}),
      spellcasting: {...s.spellcasting, used: s.spellcasting.used.map(() => 0), pact: {...s.spellcasting.pact, used: 0}},
      exhaustion: Math.max(0, s.exhaustion - 1)
    };
  }
  // sebzés / gyógyítás: temp HP először nyel; 0 HP-ról gyógyulva a halálmentők nullázódnak
  function damage(s, n) {
    const fromTemp = Math.min(s.hp.temp, n);
    return {hp: {...s.hp, temp: s.hp.temp - fromTemp, cur: Math.max(0, s.hp.cur - (n - fromTemp))}};
  }
  function heal(s, n) {
    const p = {hp: {...s.hp, cur: Math.min(s.hp.max, s.hp.cur + n)}};
    if (s.hp.cur === 0 && n > 0) p.deathSaves = {ok: 0, fail: 0};
    return p;
  }

  // ---------- szabálykönyv (rules/meta + rules/{darab}); a DM Screen tölti fel, a telefon egyszer letölti ----------
  // darab: {data: '{"k":"spells","a":[...]}'}; a meta: {version, format, chunks: [...], counts}
  // 2-es formátum (2. fázis): osztályok, alosztályok, feature-szövegek, fajok, alfajok, hátterek, optional feature-ök, és hatáslisták (fx)
  // 4-es: kezdő felszerelés (classes[].se, backgrounds[].se, a csomagok pk-ja, a tárgycsoportok grp-je, a fókuszok scf-je)
  const RB_FORMAT = 4, RB_KINDS = ['spells', 'items', 'baseItems', 'variants', 'feats', 'conditions', 'classes', 'subclasses', 'features', 'races', 'subraces', 'backgrounds', 'optfeatures'];
  const emptyRulebook = () => Object.fromEntries(RB_KINDS.map(k => [k, []]));
  function joinChunks(chunks) {
    const rb = emptyRulebook();
    for (const c of chunks) {
      const o = typeof c?.data === 'string' ? JSON.parse(c.data) : null;
      if (o && RB_KINDS.includes(o.k) && Array.isArray(o.a)) rb[o.k].push(...o.a.filter(isObj));
    }
    return rb;
  }
  // a fájlméret-korlát (1 MB / dokumentum) miatt darabolva, bájtban mérve
  function splitChunks(rb, maxBytes = 900000) {
    const enc = new TextEncoder(), out = [];
    for (const k of RB_KINDS) {
      let part = [], size = 20, n = 0;
      const flush = () => { out.push({id: `${k}-${n++}`, data: JSON.stringify({k, a: part})}); part = []; size = 20; };
      for (const x of rb[k] || []) {
        const b = enc.encode(JSON.stringify(x)).length + 1;
        if (part.length && size + b > maxBytes) flush();
        part.push(x); size += b;
      }
      if (part.length || n === 0) flush();
    }
    return out;
  }
  // db: {get(path)}; cache: {get(key), set(key, val)} (a telefonon IndexedDB) – internet nélkül a tárolt példány megy
  async function loadRulebook(db, cache) {
    let meta = null, cached = null;
    try { cached = cache ? await cache.get('rulebook') : null; } catch {}
    try { meta = await db.get('rules/meta'); }
    catch (e) { if (cached?.rb) return {...cached, offline: true}; throw e; }
    if (!meta || !Array.isArray(meta.chunks)) return null;
    if (cached?.version === meta.version && cached.rb) return cached;
    const chunks = await Promise.all(meta.chunks.map(id => db.get('rules/' + id)));
    const out = {version: meta.version, format: meta.format || 1, counts: meta.counts || {}, rb: joinChunks(chunks)};
    try { cache && await cache.set('rulebook', out); } catch {}
    return out;
  }
  // kicsi IndexedDB kulcs-érték tároló (a localStorage kevés lenne: a github.io-s appok osztoznak rajta)
  const idb = (() => {
    let p = null;
    const open = () => p || (p = new Promise((res, rej) => {
      const r = indexedDB.open('dmscreen-karakter', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, f) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction('kv', mode); const q = f(t.objectStore('kv')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
    return {get: k => tx('readonly', s => s.get(k)), set: (k, v) => tx('readwrite', s => s.put(v, k))};
  })();

  // tárgyvariánsok (pl. +1 Weapon, Flame Tongue) kibontása az alaptárgyakra; a szabálykönyvben csak egyszer tároljuk őket
  const propOf = x => typeof x === 'string' ? x.split('|')[0] : String(x?.uid || '').split('|')[0];
  function matchVal(m, k, v) {
    if (Array.isArray(v)) return v.some(x => matchVal(m, k, x));
    const have = m[k];
    if (Array.isArray(have)) return have.some(x => propOf(x) === v);
    if (k === 'name') return String(have).toLowerCase() === String(v).toLowerCase();
    return have === v || (typeof have === 'string' && typeof v === 'string' && have.split('|')[0] === v.split('|')[0]);
  }
  function variantFits(v, b) {
    const m = b.m || {};
    if (Array.isArray(v.req) && v.req.length && !v.req.some(r => isObj(r) && Object.entries(r).every(([k, val]) => matchVal(m, k, val)))) return false;
    if (isObj(v.exc) && Object.entries(v.exc).some(([k, val]) => matchVal(m, k, val))) return false;
    return true;
  }
  const cache = new WeakMap();
  function allItems(rb) {
    if (!rb) return [];
    if (cache.has(rb)) return cache.get(rb);
    const out = [...rb.baseItems.map(b => ({...b, base: true})), ...rb.items];
    for (const v of rb.variants) for (const b of rb.baseItems) if (variantFits(v, b)) {
      out.push({n: v.pre || v.suf ? `${v.pre || ''}${b.n}${v.suf || ''}` : `${v.n} (${b.n})`, s: v.s, ty: b.ty, rar: v.rar, att: v.att, mag: true,
        w: b.w, dmg: b.dmg, d2: b.d2, pr: b.pr, rg: b.rg, ac: b.ac, str: b.str, st: b.st, tx: [v.tx, b.tx].filter(Boolean).join('\n\n'), from: v.n, alap: b.n,
        tc: b.tc, wc: b.wc, bAc: v.bAc, bW: v.bW, bS: v.bS});
    }
    const seen = new Set(), list = out.filter(x => { const k = x.n.toLowerCase() + '|' + x.s; if (seen.has(k)) return false; seen.add(k); return true; });
    cache.set(rb, list);
    return list;
  }
  function search(list, q, limit = 40) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return [];
    const words = q.split(/\s+/);
    return list.filter(x => { const n = String(x.n).toLowerCase(); return words.every(w => n.includes(w)); })
      .sort((a, b) => (a.n.toLowerCase().startsWith(q) ? 0 : 1) - (b.n.toLowerCase().startsWith(q) ? 0 : 1) || a.n.length - b.n.length || a.n.localeCompare(b.n))
      .slice(0, limit);
  }
  const refOf = x => x.n + '|' + x.s;
  const byRef = (list, ref, name) => {
    const [n, s] = String(ref || '').split('|');
    return list.find(x => x.n === n && x.s === s) || list.find(x => x.n.toLowerCase() === String(name || n || '').toLowerCase());
  };
  function itemLine(it) {
    return [it.ty, it.rar && it.rar !== 'none' ? it.rar : '', it.att ? it.att : '', it.dmg ? it.dmg + (it.d2 ? ` (versatile ${it.d2})` : '') : '',
      it.ac ? 'AC ' + it.ac : '', it.pr, it.rg ? 'range ' + it.rg : '', it.str ? 'STR ' + it.str : '', it.st ? 'stealth: disadvantage' : '',
      it.w ? it.w + ' lb' : '', it.v || ''].filter(Boolean).join(' · ');
  }
  const ORD = ['Cantrip', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
  const spellLine = sp => [sp.l ? ORD[sp.l] + ' level' : 'Cantrip', sp.sc, sp.ri ? 'ritual' : '', sp.t, sp.r, sp.c, sp.d].filter(Boolean).join(' · ');

  // a karakterlap-sablon JSON-importhoz (kitalált minta, nem valódi játékos)
  const TEMPLATE = {
    format: FORMAT,
    _leiras: 'DM Screen karakterlap. Importálás: Könyvtár → JSON / Sablon fül. A számolt értékeket (módosítók, mentők, skillek, spell DC) a program számolja; amit itt megadsz: a választások és a jelenlegi állapot. skillProf: 1 = jártas, 2 = expertise. spellcasting.slots: 1–9. szintű slotok száma. resources.reset: short | long | none | level (szintlépéskor), resources.desc: saját leírás. initBonus: null = DEX (+ Jack of All Trades).',
    name: 'Minta Tolvaj', race: 'Lightfoot Halfling', background: 'Urchin', alignment: 'chaotic good', portrait: '', owner: '',
    classes: [{name: 'Rogue', subclass: 'Thief', level: 3}],
    abilities: {str: 8, dex: 17, con: 14, int: 12, wis: 13, cha: 10},
    saveProf: ['dex', 'int'], skillProf: {stealth: 2, 'sleight-of-hand': 2, acrobatics: 1, perception: 1, investigation: 1}, jack: false,
    ac: 14, acNote: 'leather armor', speed: '25 ft.', initBonus: null,
    hp: {max: 24, cur: 24, temp: 0},
    spellcasting: {ability: '', slots: [0, 0, 0, 0, 0, 0, 0, 0, 0]}, spells: [],
    attacks: [{name: 'Shortsword', hit: '+5', dmg: '1d6+3 piercing', note: 'finesse, light'}, {name: 'Shortbow', hit: '+5', dmg: '1d6+3 piercing', note: 'range 80/320'}],
    resources: [],
    features: [{name: 'Sneak Attack', text: 'Once per turn, +2d6 damage with a finesse or ranged weapon if you have advantage or an ally is within 5 ft. of the target.', src: 'Rogue 1'},
      {name: 'Cunning Action', text: 'Bonus action: Dash, Disengage or Hide.', src: 'Rogue 2'},
      {name: 'Fast Hands', text: 'Cunning Action: Sleight of Hand check, thieves\' tools, or Use an Object.', src: 'Thief 3'}],
    inventory: [{name: 'Leather Armor', qty: 1, equipped: true}, {name: 'Shortsword', qty: 1, equipped: true}, {name: 'Shortbow', qty: 1}, {name: 'Arrows', qty: 20}, {name: "Thieves' Tools", qty: 1}],
    currency: {gp: 15, sp: 8},
    profs: {armor: 'light armor', weapons: 'simple weapons, hand crossbows, longswords, rapiers, shortswords', tools: "thieves' tools, disguise kit", languages: 'Common, Halfling, Thieves\' Cant'},
    senses: '', resist: '', notes: ''
  };

  // ---------- D&D Beyond szövegsablonok ({{scalevalue}}, {{savedc:wis}}, {{(proficiency/2)@roundup#unsigned}} …) feloldása ----------
  // k = {pb, ab: {str: 10, …} (pontszám), lvl, cl (az osztály szintje), scale (a feature szinttáblás értéke)}; ami nem dönthető el, „?” lesz
  // a PHB 2014 szinttáblás értékei, ha a D&D Beyond adat nem hozza (és a régi, már beírt szövegekhez): [osztály, szint → érték]
  const lepcso = (l, t) => t.filter(([n]) => l >= n).at(-1)?.[1];
  const DDB_SKALA = [
    [/^sneak attack/i, 'Rogue', l => Math.ceil(l / 2) + 'd6'],
    [/^bardic inspiration/i, 'Bard', l => lepcso(l, [[1, 'd6'], [5, 'd8'], [10, 'd10'], [15, 'd12']])],
    [/^song of rest/i, 'Bard', l => lepcso(l, [[2, 'd6'], [9, 'd8'], [13, 'd10'], [17, 'd12']])],
    [/^martial arts/i, 'Monk', l => lepcso(l, [[1, '1d4'], [5, '1d6'], [11, '1d8'], [17, '1d10']])],
    [/^rage/i, 'Barbarian', l => lepcso(l, [[1, '+2'], [9, '+3'], [16, '+4']])],
    [/^(combat superiority|superiority dice|maneuvers)/i, 'Fighter', l => lepcso(l, [[3, 'd8'], [10, 'd10'], [18, 'd12']])],
    [/^destroy undead/i, 'Cleric', l => lepcso(l, [[5, 'CR 1/2'], [8, 'CR 1'], [11, 'CR 2'], [14, 'CR 3'], [17, 'CR 4']])]];
  const ddbSkala = name => DDB_SKALA.find(([re]) => re.test(String(name || '').trim()));
  function ddbErtek(expr, k) {
    // a rekurzió mélysége miatt: a valódi sablonok rövidek
    if (String(expr).length > 200) return null;
    const toks = String(expr).replace(/\s+/g, '').match(/\d+(?:\.\d+)?|[a-z]+(?::[a-z]+)?|[-+*/()]/gi) || [];
    if (toks.join('') !== String(expr).replace(/\s+/g, '')) return null;
    const mo = a => k.ab?.[a] != null ? mod(k.ab[a]) : null;
    const nev = t => {
      const [n, a] = t.toLowerCase().split(':');
      if (n === 'proficiency') return k.pb ?? null;
      if (n === 'characterlevel') return k.lvl ?? null;
      if (n === 'classlevel') return k.cl ?? null;
      if (n === 'scalevalue') return k.scale ?? null;
      if (!ABIL.includes(a) || mo(a) == null || k.pb == null) return null;
      return n === 'modifier' ? mo(a) : n === 'savedc' ? 8 + k.pb + mo(a) : n === 'spellattack' ? k.pb + mo(a) : null;
    };
    let i = 0;
    // egyszerű rekurzív kiértékelő (eval nélkül): összeg → szorzat → tényező
    const tenyezo = () => {
      const t = toks[i++];
      if (t === '(') { const v = osszeg(); return toks[i++] === ')' ? v : null; }
      if (t === '-') { const v = tenyezo(); return typeof v === 'number' ? -v : null; }
      return t == null ? null : /^\d/.test(t) ? +t : nev(t);
    };
    const muvelet = (al, ops) => () => {
      let v = al();
      while (ops.includes(toks[i])) {
        const op = toks[i++], w = al();
        if (typeof v !== 'number' || typeof w !== 'number') return null;
        v = op === '+' ? v + w : op === '-' ? v - w : op === '*' ? v * w : w ? v / w : null;
      }
      return v;
    };
    const szorzat = muvelet(tenyezo, ['*', '/']), osszeg = muvelet(szorzat, ['+', '-']);
    const v = osszeg();
    return i === toks.length ? v : null;
  }
  function ddbSablon(text, k = {}) {
    return String(text || '').replace(/\{\{([^{}]*)\}\}/g, (_, belso) => {
      const [fo, fmt] = belso.split('#'), [expr, ...mods] = fo.split('@');
      let v = ddbErtek(expr, k);
      if (v == null) return '?';
      if (typeof v === 'number') {
        let kerek = false;
        for (const m of mods) {
          const [n, p] = m.toLowerCase().split(':'), h = parseFloat(p);
          if (n === 'roundup') { v = Math.ceil(v); kerek = true; } else if (n === 'rounddown') { v = Math.floor(v); kerek = true; } else if (n === 'round') { v = Math.round(v); kerek = true; }
          else if (n === 'min' && !isNaN(h)) v = Math.max(v, h); else if (n === 'max' && !isNaN(h)) v = Math.min(v, h);
        }
        if (!kerek) v = Math.floor(v);
        return fmt === 'signed' ? sgn(v) : String(v);
      }
      return String(v);
    });
  }
  // a lapon már bent lévő (régebben importált) sablon a lap adataiból: a szinttáblás érték a jellemző nevéből, az osztályszint az osztály neve szerint
  function ddbSablonLap(text, name, s) {
    if (!/\{\{/.test(String(text || ''))) return String(text || '');
    const sk = ddbSkala(name), cls = sk ? s.classes.find(c => c.name === sk[1]) : s.classes.length === 1 ? s.classes[0] : null;
    return ddbSablon(text, {pb: pb(s), ab: s.abilities, lvl: level(s), cl: cls?.level, scale: sk && cls ? sk[2](cls.level) : undefined});
  }

  // verzióőr: a kozos.js nyilvántartásába (az oldalak a kozos.js-t a sheet.js előtt töltik)
  if (typeof modul === 'function') modul('sheet', VERSION);

  return {FORMAT, VERSION, DMG_IKON, sebzesIkon, spellSebzesTipus, diceOf, varazsFajta, varazsDobasok, harcLatszik, harcTamadasok, harcKiMarad, ABIL, ABIL_FULL, SKILLS, skillLabel, SKILL_INFO, CONDITIONS, COINS, RESETS, CLASSES, EMAIL_RE, TEMPLATE, ORD,
    num, str, isObj, mod, sgn, safeUrl, propOf, norm, normHist, normInventory, targyLista, findClass, level, pb, saveBonus, skillProfOf, skillBonus, passive, initiative,
    spellAbility, spellDc, spellAtk, spellCasts, varazslatKeret, spellSave, spellCastOf, cantripKocka, cantripDarab, spellBonuszok, spellGyogyit, condLeiras, COND_INFO, resLeiras, resKapcsolt, attacksPerAction, tamadasSzabaly, tamadasForras, tamadasLathato, tamadasTisztitas, tamadasTargy, tamadasLeiras, tamadasPluszok, classLabel, hitDice, attuned, HELYEK, helyJeloltek, targyHely, helyKetes, helyOf, helyUtkozes, helyTultelt, helyTulteltSzoveg, hpStatus, slotsFor, shortRest, longRest, damage, heal,
    FEATURE_FX, TCE_FX, TCE_CSERE, TCE_LISTA, tceKey, tceIgen, spellOnList, classInfo, calc, CALC_LEPESEK, featOk, mcCheck, materialize, ovEdits, refName, maxSpellLevel, adoptSpells, spellKept, SPELL_KINDS, stableJson, levelUpBuild, levelUpPlan, levelUpApply, restorePatch, HIST_MAX, ROLLS_MAX, normRoll, DMG_TYPES, DMG_KINDS, dmgType, termeszetesFegyver, tavolsagiFegyver, fegyverFajta, REQ_TTL_MS, normRollReq, reqAktiv, reqRoll, backupPatch, backupAllowed, exportLap, exportNev, torlesPatch, STASH_MAX, STASH_LOG_MAX, stashKulcs, normStash, stashMove, stashMozgatott, penzSzoveg, todoInfo, freeInfo, MEZO_INFO,
    NC_METHODS, NC_ARRAY, NC_BUY_POINTS, NC_BUY_COST, ncBlank, ncRoll, ncPool, ncBaseFromPick, ncBuyLeft, ncAbilityProblem, ncSetClass, ncOsztalyEq, ncPlan, SE_CAT_HU, normSeEq, seCatItems, seRows, seJartas, seHiany, seCsomag, seLeltar, seErmek, seMod, seAr, seBolt, seAranyDob, seKosar, seEredmeny,
    abBonusOf, raceAb, swapRaceAb, addAb, EFFECTS, INCAP, effectOf, effects, rollFx, dropConc, abilityCheck, speedAlap, d20Hatassal, sebzesHatasok, varazsHatas,
    classNames, subclassesOf, subclassRef, raceOptions, findRace, derive, acItem, equipPatch, skillKey, choiceOptions, setChoice, ovAfterChoice, toAuto, FX_LABEL,
    RB_FORMAT, RB_KINDS, joinChunks, splitChunks, loadRulebook, idb, allItems, search, refOf, byRef, itemLine, spellLine, ddbSablon, ddbSablonLap, ddbSkala, regiSorrend, atallithato, autoLap};
})();
