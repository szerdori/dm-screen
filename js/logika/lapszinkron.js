// Telefonos karakterlapok szinkronja (logika, DOM nélkül): lap ↔ könyvtári lény és harcbeli példány, shadow-összevetéssel (SZERZODES.md).
// Rétegek: docs/dontesek/0006. Ha változik, amire más fájl támaszkodik: modul('lapszinkron', N) és az index.html-ben a lapszinkron.js?v=N és a VART_MODULOK.
'use strict';
modul('lapszinkron', 29);

// ---------- telefonos karakterlapok (sheets/{könyvtár-id}, formátum: sheet.js) ----------
// A lap a játékosé: a telefonján írja, a DM Screen élőben figyeli, és a könyvtári lényt + a harcban lévő példányát frissíti belőle.
// Lappal rendelkező NPC harci állása (HP, temp, koncentráció, állapotok) ugyanígy kétirányú, de csak egyetlen példánynál (harcPar).
// Fordítva: amit a DM itt átír (HP a harcban; név, AC, HP, képességek, felszerelés, pénz, gazda a szerkesztőben), az mezőnként
// visszaíródik a lapra. Hogy melyik oldal változott, azt a „shadow” dönti el: a legutóbb egyeztetett értékek másolata.
let SHEETS = {}, shadow = {}, cshadow = {}, sheetOps = {set: new Set(), del: new Set()}, sheetUnsub = null, sheetsWarn = '';
const LINK = {name: 'name', portrait: 'portrait', owner: 'owner', ac: 'ac', hpMax: 'hp.max', hpCur: 'hp.cur', speed: 'speed', abilities: 'abilities', inventory: 'inventory', currency: 'currency'};
const linkFields = c => ({name: c.name, portrait: c.portrait || '', owner: c.kind === 'pc' ? c.owner || '' : '', ac: c.ac, hpMax: c.hp.max, hpCur: c.hp.cur ?? c.hp.max,
  speed: c.speed, abilities: c.abilities, inventory: Sheet.normInventory(c.inventory), currency: c.currency});
// a harcbeli példány lappal egyeztetett része: HP, temp, koncentráció, állapotok (az „Exhaustion” a lapon szint, az nem megy át)
const syncedConds = list => list.map(k => k.name ?? k).filter(n => n && n !== 'Exhaustion');
const hpShadow = x => JSON.stringify([x.hp, x.temp, !!x.conc, syncedConds(x.cond), x.exh || 0]);
const lapShadow = s => JSON.stringify([s.hp.cur, s.hp.temp, !!s.concentration, syncedConds(s.conditions), s.exhaustion]);
// a lap állapotai a harcbeli példányra; a DM által megadott lejárat (körszám és a többi mező) név szerint megmarad, a csak harcbeli „Exhaustion” is
const condsFromSheet = (s, old = []) => [...s.conditions.map(n => ({name: n, rounds: null, ...old.find(k => k.name.toLowerCase() === n.toLowerCase()), name: n})),
  ...old.filter(k => k.name === 'Exhaustion')];
// a lap sebzése („1d8+3 slashing”) a statblokk szokása szerint „… slashing damage” lesz: így a DM Screen ismeri a típust (flavour text, leiras.js)
const SEBZES_SZO_RE = new RegExp(`\\b(${Sheet.DMG_TYPES.join('|')})\\b(?!\\s+damage)`, 'gi');
// a megjegyzés „versatile 1d10” kockája „d10” lesz: így olvasható, de nem lesz belőle (a módosító nélkül dobó) gomb (a módosítóval beírt marad); a telefonos lapon sincs
const VERSATILE_RE = /(\bversatile\s*\(?)1(?=d\d+(?!\d|\s*[+−-]\s*\d))/gi;
function sheetToCreature(s, base) {
  const H = Sheet;
  // szabálymotoros lapnál a mentők és a skillek a cache-ből (abban már benne van pl. az Aura of Protection, a Remarkable Athlete);
  // a nem jártas mentő is kiíródik, ha eltér a sima módosítótól
  const cache = s.auto ? s.cache : null;
  const saves = {}; ABIL.forEach(a => {
    const v = cache?.saves?.[a] ?? H.saveBonus(s, a);
    if (s.saveProf.includes(a) || (cache?.saves?.[a] != null && v !== mod(s.abilities[a]))) saves[a] = v;
  });
  const skillMods = {}; for (const k of Object.keys(SKILLS)) skillMods[k] = {b: cache?.skills?.[k] ?? H.skillBonus(s, k), p: H.skillProfOf(s, k)};
  // csak ami a telefonos Harc fülön is látszik (Sheet.harcTamadasok: a karakternél van, és nem vették le)
  const actions = H.harcTamadasok(s).map(a => {
    const hit = a.hit.trim() ? sgn(parseInt(a.hit.replace('−', '-')) || 0) : '';
    // homebrew támadás: az opcionális sebzés és a leírás a fő sebzés mögött, így a dobógombok közül a fő az első, és nem adódnak össze
    const egyes = t => a.sajat ? t.replace(/(^|[^\w])d(\d+)/gi, '$11d$2') : t;  // „d8” → „1d8”: a DM Screen dobógombja csak a darabszámos kockát ismeri
    const plusz = egyes(String(a.plusz || '')).split(',').map(t => t.trim().replace(/\.+$/, '').replace(SEBZES_SZO_RE, '$1 damage')).filter(Boolean).join(', ');
    return {name: a.name, text: [hit ? `Attack: ${hit} to hit.` : '', a.dmg ? `Hit: ${egyes(a.dmg).replace(SEBZES_SZO_RE, '$1 damage')}.` : '', String(a.note || '').replace(VERSATILE_RE, '$1'),
      plusz ? `Opcionális: ${plusz}.` : '', String(a.desc || '').slice(0, 600)].filter(Boolean).join(' ')};
  });
  const traits = s.features.map(f => ({name: f.name, text: f.text.slice(0, 600)}));
  if (s.resources.length) traits.unshift({name: 'Erőforrások', text: s.resources.map(r => `${r.name}: ${r.max - r.used}/${r.max}`).join(', ')});
  // támadás akciónként (Extra Attack, a lap cache-éből): a statblokk Multiattackja helyett egy jellemző
  if (H.attacksPerAction(s) > 1) traits.unshift({name: 'Támadás akciónként', text: `${H.attacksPerAction(s)} (Extra Attack, az Attack action része)`});
  if (s.spells.length) {
    // multiclassnál osztályonként (TERV-multiclass.md): „Wizard: spell save DC 14, +6 to hit; Cleric: …”
    // a szinten belül ábécérendben (TERV-fejlesztesek-2026-11-21.md, 5. lépés)
    const casts = H.spellCasts(s), by = {};
    [...s.spells].sort((a, b) => a.name.localeCompare(b.name, 'en', {sensitivity: 'base'})).forEach(sp => (by[sp.level] = by[sp.level] || []).push(sp.name + (sp.level && !sp.prepared && !sp.always ? ' (nincs bekészítve)' : '')));
    // a keret (bekészítve / ismert / cantrip, ⚠ ha több; TERV-oldalpanel-bekeszites.md, 2. lépés)
    const keret = H.varazslatKeret(s), KH = {prep: 'bekészítve', known: 'ismert', cantrip: 'cantrip'};
    const keretSz = cls => { const k = keret.find(x => x.cls === cls); return k ? ['prep', 'known', 'cantrip'].filter(m => k[m]).map(m => `, ${KH[m]} ${k[m].n}/${k[m].max}${k[m].n > k[m].max ? ' ⚠' : ''}`).join('') : ''; };
    traits.unshift({name: 'Varázslatok', text: [casts.map(c => `${casts.length > 1 ? c.cls + ': ' : ''}spell save DC ${c.dc}, ${sgn(c.atk)} to hit${ABIL.includes(c.ab) ? `, ${c.ab.toUpperCase()} ${sgn(mod(s.abilities[c.ab]))}` : ''}${keretSz(c.cls)}`).join('; '),
      ...Object.keys(by).sort((a, b) => a - b).map(l => `${l == 0 ? 'Cantrips' : ordinal(+l) + ' level'}: ${by[l].join(', ')}`)].filter(Boolean).join('\n')});
  }
  // az AC és a speed az aktív hatásokkal (Mage Armor, Haste, Grappled…) együtt; a hatások a lap állapotai között vannak
  const fx = H.effects(s, betoltottSzabalykonyv());  // a szabálykönyv ismeri fel a páncélt, mint a telefonon (pl. Elven Chain)
  // a típus a könyvtári lényé marad: NPC-vé tett játékosnál a lap változása se állítsa vissza Játékosra
  return normCreature({...base, kind: base?.kind === 'npc' ? 'npc' : 'pc', name: s.name, portrait: s.portrait, cr: 'Szint ' + H.level(s),
    type: [s.race, H.classLabel(s)].filter(Boolean).join(' — '), alignment: s.alignment, ac: fx.ac,
    acNote: [s.acNote, fx.acParts.length ? '+ ' + fx.acParts.join(', ') : ''].filter(Boolean).join(' '),
    hp: {max: s.hp.max, cur: s.hp.cur, formula: ''}, speed: fx.speed, abilities: s.abilities, saves, skillMods,
    skills: Object.keys(SKILLS).filter(k => s.skillProf[k]).map(k => skillLabel(k) + ' ' + sgn(skillMods[k].b)).join(', '),
    senses: [s.senses, `passive Perception ${H.passive(s, 'perception')}`].filter(Boolean).join(', '),
    languages: s.profs.languages, tools: s.profs.tools, resist: [s.resist, fx.resist].filter(Boolean).join(', '), initBonus: H.initiative(s),
    traits, actions, bonusActions: [], reactions: [], inventory: s.inventory, currency: s.currency,
    passiveBonus: {perception: 0, investigation: 0, insight: 0}, source: 'Karakterlap'});
}
// Inspiration a DM-től (TERV-fejlesztesek-2026-11-21.md, 7. lépés, a Csapat nézet ＋ Inspiration gombja): a lap Inspiration erőforrásán egy visszajön;
// ha a lapon nincs (kézi lap), felkerül (max 1, szintlépéskor). Visszatér: 'ad' | 'teli' (már megvan) | '' (nincs lap, régi fájl)
const inspirationOf = s => s?.resources.find(r => r.name.toLowerCase() === 'inspiration') || null;
function inspirationAd(id) {
  const s = SHEETS[id];
  if (!s || s.deleted || regiFajl()) return '';
  const r = inspirationOf(s);
  if (r && !r.used) return 'teli';
  const resources = r ? s.resources.map(x => x === r ? {...x, used: x.used - 1} : x) : [...s.resources, {name: 'Inspiration', max: 1, used: 0, reset: 'level'}];
  const at = new Date().toISOString(), by = authInfo.email || 'DM';
  SHEETS[id] = Sheet.norm({...s, resources});
  if (Tar.kapcsolva()) Tar.lapok.mezok(id, {resources: SHEETS[id].resources, updatedAt: at, updatedBy: by}).catch(e => Ertesito.naplo(`⚠ ${esc(s.name)}: az Inspiration nem ment el (${esc(e.code || e.message)}).`, 'warn'));
  Ertesito.naplo(`✨ ${esc(s.name)}: Inspiration a DM-től`);
  return 'ad';
}
// a lapról a könyvtárba és a harcban lévő példány(ok)ba; a gazdát mindig a DM állítja, az nem jön a lapról
function applySheet(id) {
  const s = SHEETS[id], i = S.library.findIndex(c => c.id === id);
  if (!s || i < 0) return;
  const lib = sheetToCreature(s, S.library[i]);
  if (s.deleted) { lib.owner = ''; lib.share = {...lib.share, vis: 'dm'}; }  // a játékos törölte: a nyilvános rész is lekerül
  else if (!lib.owner && s.owner) lib.owner = s.owner;  // a visszahozás után a könyvtár mentése elmaradt (bezárt lap, hiba, másik DM Screen)
  S.library[i] = lib; shadow[id] = stableJson(linkFields(lib));
  for (const x of S.enc.list) if (x.c.libId === id) lapHarcosra(x, s);
  // a páncéltól függő hatásnál (Mage Armor, Bladesong) az AC-hoz kell a szabálykönyv; ha betölt, a lapAcFrissit újraszámol
  if (s.conditions.some(n => { const f = Sheet.effectOf(n); return f?.armorless || f?.acAbil; })) szabalykonyvKell(() => {});
}
// a (később) betöltött szabálykönyvvel változó AC a könyvtárba és a harcba is átmegy
function lapAcFrissit() {
  const rb = betoltottSzabalykonyv();
  if (!rb) return;
  const ujra = Object.keys(SHEETS).filter(id => { const c = S.library.find(x => x.id === id); return c && c.ac !== Sheet.effects(SHEETS[id], rb).ac; });
  if (!ujra.length) return;
  if (saveTimer) { clearTimeout(saveTimer); doSave(); }  // a függő helyi változás előbb kimegy
  ujra.forEach(applySheet); save(); Ertesito.lapokValtoztak();
}
// a harci állás (HP, temp, koncentráció, állapotok) közös-e a lappal: játékosnál mindig; NPC-nél csak egyetlen példánynál,
// több példánynál mindegyik a sajátját tartja (a statblokkjuk ilyenkor is a lapról frissül)
const harcPar = id => S.library.find(c => c.id === id)?.kind === 'pc' || S.enc.list.filter(x => x.c.libId === id).length === 1;
// a lap a harcban lévő példányra: statblokk, és ha közös az állás, HP, temp, koncentráció, állapotok
// (cshadow = null: a példány most saját állást tart; ha egyedül marad, a harcbeli állása megy a lapra – harcosEgyeztet)
function lapHarcosra(x, s) {
  const max = x.c.hp.max, volt = x.hp, c = sheetToCreature(s, x.c); delete c.hp.cur; x.c = c;
  if (!harcPar(c.libId)) { exhPotol(x, s); c.hp.max = max; cshadow[x.cid] = null; return; }
  x.hp = s.hp.cur; x.temp = s.hp.temp; x.conc = !!s.concentration; x.cond = condsFromSheet(s, x.cond);
  if (s.exhaustion) x.exh = s.exhaustion; else delete x.exh;
  cshadow[x.cid] = hpShadow(x);
  if (c.kind !== 'pc') { if (!x.hp) x.dead = true; else if (!volt) x.dead = false; }  // a kézzel jelölt 💀 megmarad
}
// a harcos lapja a dobásokhoz és a kijelzéshez, a harcbeli állapotaival; nincs (vagy törölt) lapja: null
function harcLapja(x) {
  const s = x && SHEETS[x.c.libId];
  return s && !s.deleted ? {...s, conditions: x.cond.map(k => k.name).filter(n => n !== 'Exhaustion'), exhaustion: exhAllas(x, s)} : null;
}
// Exhaustion a harcban: ha a harcos már egyeztetett a lappal, az x.exh dönt (a hiánya 0), előtte a hiányzó mező a lapé
const exhAllas = (x, s) => x.exh ?? (cshadow[x.cid] === undefined ? s.exhaustion : 0);
const exhSzint = x => harcLapja(x)?.exhaustion || 0;
// a DM átírja a lapos harcos Exhaustion szintjét (0–6); a lapra a mentéskor megy
function exhAllit(x, n) {
  const s = SHEETS[x.c.libId];
  if (!harcLapja(x)) return;
  if (cshadow[x.cid] === undefined) cshadow[x.cid] = lapShadow(s);
  const uj = Math.max(0, Math.min(6, n));
  if (uj) x.exh = uj; else delete x.exh;
  Ertesito.naplo(`${esc(nameOf(x))}: Exhaustion ${esc(uj)}`);
}
// a lap hatásai egy d20-dobásra (kind: Sheet.rollFx); null = nincs lap (vagy régi sheet.js)
const lapDobasFx = (s, kind) => s && typeof Sheet.d20Hatassal === 'function' ? Sheet.rollFx(Sheet.effects(s, betoltottSzabalykonyv()), kind) : null;
const harcFx = (x, kind) => lapDobasFx(harcLapja(x), kind);
// a harcos sima képességpróbája: lapos karakternél Jack of All Trades / Remarkable Athlete is
const harcProba = (x, a) => { const s = harcLapja(x); return s && typeof Sheet.abilityCheck === 'function' ? Sheet.abilityCheck(s, a) : mod(x.c.abilities[a]); };
// a lap fegyvertámadásának sebzéséhez járó hatások (Rage, Hunter's Mark…), mint a telefonon; nev = a támadás neve; nem a lap támadása: null
function harcSebzes(x, nev) {
  const s = harcLapja(x), a = s?.attacks.find(y => y.name === nev && !y.harcKi);
  // a fő sebzés nélküli homebrew sor első kockája az opcionális sebzés: ahhoz nem jár
  return a && !(a.sajat && !/d\d/i.test(a.dmg)) && typeof Sheet.sebzesHatasok === 'function' ? {e: Sheet.effects(s, betoltottSzabalykonyv()), kind: Sheet.tavolsagiFegyver(a.name, a.note) ? 'wdmg' : 'wdmg:melee'} : null;
}
// a lap támadásának opcionális sebzései és leírása a DM csempéjéhez és statblokkjához, mint a telefonos Harc fülön ({pluszok, leiras: {sor, tx, jegyzet}}).
// Rajzoláskor számol (a tárgy szövege a szabálykönyvben van, nem a lényben); nem a lap támadása, vagy homebrew (annak a szövegében már benne van): null
function harcTamadas(x, nev) {
  const s = harcLapja(x), a = s?.attacks.find(y => y.name === nev && !y.harcKi);
  if (!a || (a.sajat && !a.auto) || typeof Sheet.tamadasPluszok !== 'function') return null;
  const rb = betoltottSzabalykonyv();
  return {pluszok: Sheet.tamadasPluszok(s, a, rb), leiras: Sheet.tamadasLeiras(s, a, rb)};
}
// van-e a harcban lapos harcos, akinek a támadásaihoz vagy a Harc fülre kitett varázslataihoz a szabálykönyv kell
const tamadashozSzabalyKell = () => S.enc.list.some(x => { const s = harcLapja(x); return !!s && (s.attacks.some(a => !a.sajat) || s.spells.some(y => y.harc)); });
// a lapos harcos Harc fülre kitett varázslatai (szint, majd ábécé, mint a telefonon) a dobásaikkal; szabálykönyv nélkül csak a név
function harcVarazsSorok(x) {
  const s = harcLapja(x);
  if (!s || typeof Sheet.varazsDobasok !== 'function') return [];
  const rb = betoltottSzabalykonyv();
  return s.spells.filter(sp => sp.harc).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'en', {sensitivity: 'base'})).map(sp => {
    const r = rb && Sheet.byRef(rb.spells || [], sp.ref, sp.name);
    return {nev: sp.name, fajta: r ? Sheet.varazsFajta(r.tx) : '', dobas: r ? Sheet.varazsDobasok(s, sp, r) : null, fele: mentoFeles(r?.tx)};
  });
}
// amire a harcos a lapja szerint koncentrál; nem koncentrál, nincs lapja, saját állást tart, vagy a név nem ismert: ''
function koncNev(x) {
  const n = x.conc && harcPar(x.c.libId) ? harcLapja(x)?.concentration || '' : '';
  return n === 'Koncentráció' ? '' : n;
}
// a 0 HP-n lévő játékos halálmentői a lapjáról: {ok, fail}; különben null
const halalMentoi = x => x.c.kind === 'pc' && x.hp === 0 ? harcLapja(x)?.deathSaves || null : null;
// a harci vezérlőben átírt AC / max HP a könyvtári lényre is: onnan a syncSheets viszi a lapra, ugyanúgy, mint a ✎ szerkesztőből
function harcMezoLapra(x, mezo) {
  const id = x.c.libId, c = S.library.find(l => l.id === id);
  if (!c || !SHEETS[id] || !harcPar(id)) return;
  if (mezo === 'ac') { c.ac = x.c.ac; return; }
  c.hp.max = x.c.hp.max; x.hp = Math.min(x.hp, c.hp.max);
  if (c.hp.cur != null) c.hp.cur = Math.min(c.hp.cur, c.hp.max);
}
const setPath = (o, path, v) => { const ks = path.split('.'); ks.slice(0, -1).reduce((a, k) => a[k] = a[k] || {}, o)[ks.at(-1)] = v; };
// ---------- a DM oldali változások visszaírása a lapokra: a syncSheets lépései ----------
// a törölt lapok a felhőből és a helyi másolatból is
function toroltLapokKiir(ops) {
  for (const id of sheetOps.del) { delete SHEETS[id]; delete shadow[id]; if (Tar.kapcsolva()) ops.push(Tar.lapok.torol(id), elozmenyTakarit(id, 0)); }
  sheetOps.del.clear();
}
// gazda és törölt állapot: a könyvtári lényt igazítja, a lapra menő gazdát a patch-be írja
// NPC-vé tett játékos: a lapja gazda nélküli, így a játékos nem látja és nem szerkeszti; a gazda e-mailje a könyvtárban marad,
// Játékosra visszaállítva a lap visszakapja. A név, AC, HP, képességek, tárgyak szinkronja közben is megy (nincs mit szétválni), a harci állása pedig egyetlen példánynál (harcPar).
function gazdaEgyeztet(c, s, patch) {
  const jatekos = c.kind === 'pc';
  if (!jatekos && !c.owner && s.owner && !s.deleted) c.owner = s.owner;  // a régebben NPC-vé tett: az e-mail csak a lapon maradt meg
  if (s.deleted) { c.owner = ''; c.share = {...c.share, vis: 'dm'}; }  // törölt karakter gazdát csak a visszahozással kap
  const gazda = jatekos ? c.owner || '' : '';
  // a lap gazdája mindig a könyvtárból jön (NPC-nél üres; NPC-ből visszaállítva, vagy ha egy korábbi írás elmaradt, helyreáll)
  if (!s.deleted && (s.owner || '') !== gazda) patch.owner = gazda;
}
// régi mentésben még nincs exh: a lap szintjével indul (különben 0-nak számítana, és az menne a lapra)
function exhPotol(x, s) { if (cshadow[x.cid] === undefined && x.exh == null && s.exhaustion) x.exh = s.exhaustion; }
const koncUjNev = new Map();  // harcos-azonosító → amire a DM alkalmazása szerint most koncentrál (kondicio.js kondikFel): a lapon is ez legyen
const koncNevVissza = new Map();  // visszavont megszakítás: harcos-azonosító → a varázslat neve, amire a lap újra koncentrál (visszavonas.js)
// egy harcos egyeztetése a lappal (cshadow): ami a harcban változott (HP, temp, koncentráció, állapotok), a patch-be kerül
function harcosEgyeztet(x, c, s, patch) {
  // eddig saját állást tartott (több példány volt), most egyedül maradt: a maximum a lapé, a harcbeli állása lent a lapra megy
  const egyedul = cshadow[x.cid] === null;
  if (egyedul) { x.c.hp.max = c.hp.max; x.hp = Math.min(x.hp, c.hp.max); }
  // most került harcba: a lap értékeihez mérjük (a hozzáadáskor onnan kapta a HP-t)
  exhPotol(x, s);
  const [ph, pt, pc, pk, pe = s.exhaustion] = JSON.parse(cshadow[x.cid] ?? lapShadow(s));
  if (pe !== (x.exh || 0)) patch.exhaustion = x.exh || 0;
  if (ph !== x.hp || pt !== x.temp) { patch['hp.cur'] = Math.min(x.hp, c.hp.max); patch['hp.temp'] = x.temp; c.hp.cur = patch['hp.cur']; }  // c.hp.max: az esetleg épp átírt maximum
  // a DM a harcban tett fel / vett le állapotot (vagy lejárt a körszáma): a lapra is, ott a hatása is érvényesül
  let conds = JSON.stringify(pk) !== JSON.stringify(syncedConds(x.cond)) ? syncedConds(x.cond) : s.conditions;
  // a DM a harcban kapcsolta a koncentrációt: ki → a lapon is vége (a koncentrációs hatás is lekerül); be → jelölés név nélkül
  if (pc !== !!x.conc) {
    patch.concentration = x.conc ? s.concentration || koncNevVissza.get(x.cid) || 'Koncentráció' : '';
    if (!x.conc && s.concentration) conds = Sheet.dropConc(conds, s.concentration);
  }
  // másik varázslatra váltott: a lapon is az új név, a régi hatása lekerül
  const uj = x.conc && koncUjNev.get(x.cid);
  if (uj && uj.toLowerCase() !== s.concentration.toLowerCase()) { patch.concentration = uj; if (s.concentration) conds = Sheet.dropConc(conds, s.concentration); }
  koncUjNev.delete(x.cid);
  koncNevVissza.delete(x.cid);
  if (JSON.stringify(conds) !== JSON.stringify(s.conditions)) patch.conditions = conds;
  if ((!x.conc || patch.concentration) && s.concentration) x.cond = x.cond.filter(k => k.name === 'Exhaustion' || conds.some(n => n.toLowerCase() === k.name.toLowerCase()));
  cshadow[x.cid] = hpShadow(x);
  return egyedul;
}
// a könyvtári mezők (LINK) közül a shadow óta változottak a patch-be, és a shadow frissül
function konyvtarKulonbseg(c, patch) {
  const cur = linkFields(c), prev = shadow[c.id] ? JSON.parse(shadow[c.id]) : null;
  if (prev) for (const k of Object.keys(LINK)) if (stableJson(cur[k]) !== stableJson(prev[k])) patch[LINK[k]] = cur[k];
  shadow[c.id] = stableJson(cur);
}
// a patch kiegészítése: AC-alapérték, és szabálymotoros lapnál a felülírások (ov) / a gyorsítótár
const ovVissza = new Map();  // visszavont AC / max HP: lap-azonosító → a felülírások, amik a lépés előtt nem voltak (visszavonas.js)
function motorosKiegeszit(s, patch, ovTorol = []) {
  // a könyvtárban a hatásokkal együtti AC és speed látszik (pl. Shield of Faith +2, Haste): a lapra az alapérték megy
  const rb = betoltottSzabalykonyv();
  if ('ac' in patch) patch.ac = Math.max(0, patch.ac - Sheet.effects(s, rb).acAdd);
  if ('speed' in patch && typeof Sheet.speedAlap === 'function') patch.speed = Sheet.speedAlap(s, patch.speed, rb);
  // szabálymotoros lapnál az AC, max HP, speed, képesség átírása felülírásként (ov) is megy, különben a telefon következő
  // újraszámolása eltüntetné; képességnél a mentők / skillek gyorsítótára törlődik, amíg a telefon újra nem számol
  if (s.auto) {
    const nx = structuredClone(s);
    Object.entries(patch).forEach(([p, v]) => setPath(nx, p, structuredClone(v)));
    const ov = Sheet.ovEdits(s, Sheet.norm(nx));
    for (const [k, v] of Object.entries(ov)) if (['ac', 'hpMax', 'speed'].includes(k) || k.startsWith('ab:')) patch['ov.' + k] = v;
    if (Object.keys(ov).some(k => k.startsWith('ab:'))) patch.cache = null;
    if (ovTorol.length) {  // törölni csak az egész ov írásával lehet: a többi felülírás-változás is ebbe kerül
      const uj = {...s.ov};
      for (const k of Object.keys(patch)) if (k.startsWith('ov.')) { uj[k.slice(3)] = patch[k]; delete patch[k]; }
      ovTorol.forEach(k => { delete uj[k]; });
      patch.ov = uj;
    }
  }
}
// a patch a helyi lapra, és mezőnként a felhőbe (ha a lap egyben még úgyis kimegy, csak helyben)
function lapPatchIr(id, s, patch, now, by, ops) {
  Object.entries(patch).forEach(([p, v]) => setPath(s, p, structuredClone(v)));
  SHEETS[id] = Sheet.norm({...s, updatedAt: now, updatedBy: by});
  if (Tar.kapcsolva() && !sheetOps.set.has(id)) ops.push(Tar.lapok.mezok(id, {...JSON.parse(JSON.stringify(patch)), updatedAt: now, updatedBy: by}));
}
// az egészben írandó (új, visszaállított) lapok, majd a helyi másolat
function teljesLapokKiir(now, by, ops) {
  for (const id of sheetOps.set) if (SHEETS[id] && Tar.kapcsolva()) ops.push(Tar.lapok.ir(id, JSON.parse(JSON.stringify({...SHEETS[id], updatedAt: now, updatedBy: by}))));
  if (Tar.kapcsolva()) sheetOps.set.clear();
  try { Bongeszotar.ir(HELYI.lapok, JSON.stringify(SHEETS)); } catch {}  // régi kozos.js mellett se akadjon el a mentés
}
// a DM oldali változások visszaírása a lapokra (doSave hívja; internet nélkül is lefut, ilyenkor csak helyben)
function syncSheets(ops) {
  // a böngésző gyorsítótárából régi közös fájl (sheet.js, kozos.js) jött: a lapokra nem írunk, amíg az oldal nem frissül (a könyvtári változás megmarad)
  if (regiFajl()) { if (!syncSheets.warned) Ertesito.naplo('⚠ Az oldal egy része régi változatból töltődött be: frissítsd (Ctrl + F5), addig a karakterlapokra nem írok.'); syncSheets.warned = true; return; }
  const now = new Date().toISOString(), by = authInfo.email || 'DM';
  toroltLapokKiir(ops);
  const ujra = [];  // amit a lapról újra kell venni (a mutatott AC / speed eltér a beírttól, pl. Mage Armor)
  let atvett = false;
  for (const c of S.library) {
    const s = SHEETS[c.id]; if (!s) continue;
    const patch = {};
    gazdaEgyeztet(c, s, patch);
    for (const x of S.enc.list) if (x.c.libId === c.id) {
      if (harcPar(c.id)) atvett = harcosEgyeztet(x, c, s, patch) || atvett;
      else { exhPotol(x, s); cshadow[x.cid] = null; }
    }
    konyvtarKulonbseg(c, patch);  // a harcosok után: a harcbeli HP már a könyvtári lényen is rajta van
    const ovTorol = ovVissza.get(c.id); ovVissza.delete(c.id);
    if (!Object.keys(patch).length) continue;
    motorosKiegeszit(s, patch, ovTorol);
    if (s.hp.cur === 0 && patch['hp.cur'] > 0) patch.deathSaves = {ok: 0, fail: 0};  // felgyógyult: mint a Sheet.heal
    lapPatchIr(c.id, s, patch, now, by, ops);
    if ('ac' in patch || 'speed' in patch || 'conditions' in patch || 'exhaustion' in patch) {  // a fel- / lekerült hatás is más AC-t, speedet mutat
      const e = Sheet.effects(SHEETS[c.id], betoltottSzabalykonyv());
      if (e.ac !== c.ac || e.speed !== c.speed) ujra.push(c.id);
    }
  }
  ujra.forEach(applySheet);
  teljesLapokKiir(now, by, ops);
  if (ujra.length || atvett) Ertesito.lapokValtoztak();
}
// a játékos a telefonján másik varázslatra kezdett koncentrálni: a régihez kötött állapotok lekerülnek (a „Koncentráció” csak helykitöltő, nem másik varázslat)
function koncValtas(id, regi, uj) {
  if (!regi || !uj || [regi, uj].includes('Koncentráció') || regi.toLowerCase() === uj.toLowerCase() || !harcPar(id)) return;
  S.enc.list.filter(x => x.c.libId === id).forEach(x => koncVege(x.cid, uj));
}
// élő figyelés: a teljes sheets gyűjtemény minden változáskor
function onSheets(docs) {
  // a függő helyi változás előbb kimegy; az így most írt lapokra ez a (még az írás előtti) pillanatkép nem mehet rá, különben a frissen feltett
  // állapot vagy a lejárata elveszne: az írás utáni pillanatkép rögtön jön, abban a telefon változása is benne van
  const irt = new Set();
  if (saveTimer) {
    const elotte = {...SHEETS}; clearTimeout(saveTimer); doSave();
    if (Tar.kapcsolva()) for (const id of Object.keys(SHEETS)) if (elotte[id] && elotte[id] !== SHEETS[id]) irt.add(id);
  }
  let changed = false;
  const ids = new Set();
  for (const d of docs) {
    if (!ervenyesAzonosito(d.id)) continue;
    ids.add(d.id);
    const s = Sheet.norm(d);
    if (irt.has(d.id) && s.updatedAt !== SHEETS[d.id].updatedAt) continue;
    if (SHEETS[d.id] && stableJson(SHEETS[d.id]) === stableJson(s)) continue;
    const regi = SHEETS[d.id];
    SHEETS[d.id] = s; applySheet(d.id); changed = true;
    if (regi) { mcFigyel(regi, s); koncValtas(d.id, regi.concentration, s.concentration); }
  }
  for (const id of Object.keys(SHEETS)) if (!ids.has(id) && !sheetOps.set.has(id)) { delete SHEETS[id]; delete shadow[id]; changed = true; }
  jatekosDobasok();  // előbb: a kérésre jött Initiative a harcba kerül, és a rajzolás már ezzel megy
  if (changed) { save(); Ertesito.lapokValtoztak(); }
}
// multiclass nem teljesült PHB-feltétellel (TERV-multiclass.md, a felhasználó döntése: csak figyelmeztet, a DM jelzést kap): ha a lapon új osztály jelenik meg,
// a szintlépés előtti lap szerint ellenőrizzük. Egyszer szól: a következő változásnál a régi lapon már ott az osztály (a helyi másolat újratöltés után is).
// A feltételhez a felhős szabálykönyv kell; nélküle (vagy belépés nélkül) nincs sor.
function mcFigyel(regi, s) {
  // készülő karakter (kezdő varázsló: az osztály még cserélhető) és osztálycsere (a régi osztály eltűnt) nem multiclass
  if (s.deleted || s.newChar || regi.newChar || !regi.classes.some(c => c.name)) return;
  if (!regi.classes.every(c => !c.name || s.classes.some(x => x.name === c.name))) return;
  const ujak = s.classes.map(c => c.name).filter(n => n && !regi.classes.some(c => c.name === n));
  if (!ujak.length) return;
  return felhoSzabalyok().then(rb => {
    if (!rb) return;
    for (const n of ujak) {
      const m = Sheet.mcCheck(regi, rb, n);
      if (!m.ok) Ertesito.naplo(`⚠ <b>${esc(s.name)}</b>: ${esc(n)} multiclass – ${esc(m.hiany.join('; '))} (PHB 163. o.; a feltétel csak figyelmeztet)`, 'warn');
    }
  }).catch(e => console.error('multiclass-ellenőrzés:', e));
}
// a játékosok telefonon dobott dobásai (a lap `rolls` mezője) a DM naplójába, a karakter nevével:
// az első figyelés után az összes lapról együtt a legutóbbi Sheet.ROLLS_MAX, utána csak az újak – a dobást a tartalma azonosítja, nem az időhatár
// (így egy késő órájú második eszköz, pl. a DM a karakter.html-ben, vagy egy jövőbeli időbélyeg sem nyel el dobást)
let latottDobas = {};  // lap-id → a lapon legutóbb látott dobások kulcsai (Set)
let dobasokElso = true;
const dobasKulcs = r => [r.at, r.label, r.total, r.detail].join('|');
function jatekosDobasok() {
  const uj = [];
  for (const [id, s] of Object.entries(SHEETS)) {
    const latott = latottDobas[id] || new Set(), rolls = (s.rolls || []).filter(r => !latott.has(dobasKulcs(r)));
    latottDobas[id] = new Set((s.rolls || []).map(dobasKulcs));
    if (!s.deleted) uj.push(...rolls.map(r => ({...r, who: s.name, lap: id})));
  }
  uj.sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
  const lista = dobasokElso ? uj.slice(-Sheet.ROLLS_MAX) : uj;
  dobasokElso = false;
  // kérésre jött dobás (req): a dobaskeres.js dönti el, mi lesz vele (Initiative a harcba, DC-nél ✔ / ✖)
  // a flavour text a sor végére (a 🔄 a sor végéig cseréli)
  for (const r of lista) Ertesito.naplo(dobasSor(r) + (r.req ? esc(keresValasz(r.lap, r)) : '') + dobasLeiras(r), r.nat === 20 ? 'crit' : r.nat === 1 ? 'fumble' : '');
}
// óra:perc; ha nem mai, elé a dátum is (a betöltéskor megjelenő régebbi dobásokhoz)
const dobasIdo = at => {
  const d = new Date(at); if (isNaN(d)) return '';
  const ido = d.toLocaleTimeString('hu-HU', {hour: '2-digit', minute: '2-digit'});
  return d.toDateString() === new Date().toDateString() ? ido : d.toLocaleDateString('hu-HU', {month: '2-digit', day: '2-digit'}) + ' ' + ido;
};
const dobasSor = r => `<span class="who">📱 ${esc(r.who || 'Névtelen')}</span> ${esc(r.label)}: <b>${esc(r.total)}</b> <small>${esc(r.detail)}${r.nat === 20 ? ' — KRITIKUS!' : r.nat === 1 ? ' — elvétve' : ''} · ${esc(dobasIdo(r.at))}</small>`;
// telefonos sebzésdobás (dt / dk, TERV-flavour.md): flavour text; a krit a címke vége. A kifejezés a részletek eleje („1d8+3: [5] +3”)
// és a lap hozzáadott hatásai („… +2 Rage +1d6 Hunter's Mark [4]”: előjeles érték, utána a forrás neve), hogy a súlyosság a teljes összeghez mérődjön
const HATAS_RE = /\s([+-]\d*(?:d\d+)?)\s+(?=[A-Za-zÀ-ű])/g;
const dobasKifejezes = detail => { const [eleje, ...resz] = String(detail).split(':'); return eleje + [...resz.join(':').matchAll(HATAS_RE)].map(m => m[1]).join(''); };
const dobasLeiras = r => r.dt || r.dk ? leirasHtml({type: r.dt, kind: r.dk, expr: dobasKifejezes(r.detail), total: r.total, crit: /\(krit\)$/.test(r.label)}) : '';
const lapKeszul = new Set();  // dupla kattintás ellen: amíg a szabálykönyv töltődik
// új lap a könyvtári lényből (📱): ha a szabálykönyv ismeri az osztályait, rögtön szabálymotoros (mint a telefonos Átállítás), különben kézi.
// Visszatér: true = átállítva, false = kézi lap (a szabálykönyv nem ismeri az osztályait, vagy nincs feltöltve), 'hiba' = kézi lap, mert az átállítás hibát dobott, null = nem készült (már van lapja, vagy épp készül)
async function lapKonyvtarbol(lib) {
  if (SHEETS[lib.id] || lapKeszul.has(lib.id)) return null;
  lapKeszul.add(lib.id);
  const kezi = creatureToSheet(lib);
  let auto = null, hiba = false;
  if (!rulebook?.version && Tar.kapcsolva()) Ertesito.naplo(`📖 ${esc(lib.name)}: a szabálykönyv betöltése a lap átállításához…`);
  try { auto = Sheet.autoLap(kezi, await felhoSzabalyok()); } catch (e) { console.error(e); hiba = true; }
  finally { lapKeszul.delete(lib.id); }
  if (SHEETS[lib.id] || !S.library.some(c => c.id === lib.id)) return null;  // közben máshonnan létrejött, vagy a lényt törölték
  createSheet(lib.id, auto || kezi);
  // mint a telefonos Átállításnál: a kézi változat backupként (Előzmények), a DM vissza tudja állítani
  if (auto && Tar.kapcsolva()) {
    const at = new Date().toISOString(), L = Sheet.level(kezi);
    const h = Sheet.normHist({at, by: authInfo.email || 'DM', reason: 'manual', from: L, to: L, sheet: {...kezi, owner: SHEETS[lib.id].owner}});
    Tar.lapok.elozmenyIr(lib.id, at.replace(/[:.]/g, '-'), JSON.parse(JSON.stringify(h))).catch(e => Ertesito.naplo(`⚠ ${esc(lib.name)}: a kézi lap mentése (backup) nem sikerült (${esc(e.code || e.message)}).`, 'warn'));
  }
  return auto ? true : hiba ? 'hiba' : false;
}
function createSheet(id, s) {
  const lib = S.library.find(c => c.id === id);
  // nem játékos (NPC) lapja gazda nélküli: a játékosok nem látják (TERV-npc-kovetes.md, 5. lépés; firestore.rules: sheets/ csak a gazdának és a DM-nek)
  SHEETS[id] = Sheet.norm({...s, owner: lib && lib.kind !== 'pc' ? '' : lib?.owner || s.owner, deleted: null, rolls: SHEETS[id]?.rolls || [], rollReq: SHEETS[id]?.rollReq ?? null, rollSkip: SHEETS[id]?.rollSkip || ''});  // importált lap dobásai és dobáskérése nem kerülnek át
  sheetOps.set.add(id); sheetOps.del.delete(id);
  applySheet(id); save();
}
// ---------- szintlépés-engedély: a DM ad (egy nyomás = +1 szint), a játékos telefonján a varázsló indul; a DM addig vonhatja vissza, amíg a játékos nem mentett ----------
const ELOZMENY_MAX = Sheet.HIST_MAX;
// az előzményekből a legfrissebb `marad` darab marad (a játékos nem törölhet; az azonosító időbélyeg, ezért a sorrend ábécérend). A Firestore az alkollekciót nem törli a lappal együtt.
async function elozmenyTakarit(id, marad = ELOZMENY_MAX) {
  if (!Number.isInteger(marad)) return;  // régi sheet.js mellett nincs korlát: inkább ne töröljünk (a slice különben mindent törölne)
  try {
    const lista = (await Tar.lapok.elozmenyek(id)).map(h => h.id).sort().reverse();
    await Promise.all(lista.slice(marad).map(h => Tar.lapok.elozmenyTorol(id, h)));
  } catch (e) { console.warn('az előzmények takarítása nem sikerült:', e.code || e.message); }
}
// indulás után (takaritasKesobb, mentes.js) minden lapnál: a telefon nem törölhet, csak a legfrissebbeket mutatja, a régieket innen takarítjuk
function elozmenyekTakarit() { if (!regiFajl()) Object.keys(SHEETS).forEach(id => elozmenyTakarit(id)); }
function engedelyIr(id, levelUp) {
  const now = new Date().toISOString(), by = authInfo.email || 'DM';
  SHEETS[id] = Sheet.norm({...SHEETS[id], levelUp});
  if (!Tar.kapcsolva()) return;
  Tar.lapok.mezok(id, {levelUp, updatedAt: now, updatedBy: by}).catch(e => Ertesito.naplo(`⚠ A szintlépés-engedély mentése nem sikerült (${esc(e.code || e.message)}).`, 'warn'));
}
// át van-e állítva a lap: nincs lap, kézi, motoros, vagy motoros, de a felépítés kevesebb szintet tud, mint a lap (ott a szintlépés nem indul)
function lapAllapot(id) {
  const s = SHEETS[id];
  return !s ? 'nincs' : s.deleted ? 'torolt' : s.newChar ? 'keszul' : !s.auto ? 'kezi' : s.build.levels.length === Sheet.level(s) ? 'motoros' : 'elter';
}
// új játékos: üres, motoros lap; a gazdája a telefonján a varázslóval állítja be (a gazda később is megadható)
function ujJatekos({name = '', owner = '', vis = 'party', target = 1, methods, equip = 'any'} = {}) {
  const at = new Date().toISOString(), by = authInfo.email || 'DM';
  const lib = normCreature({id: uid(), kind: 'pc', name: name.trim() || 'Új karakter', owner, share: {vis, hp: 'label', ac: false}, source: 'Karakterlap'});
  S.library.push(lib);
  createSheet(lib.id, Sheet.ncBlank({name: lib.name, owner: lib.owner, target, methods, equip, by, at}));
  return lib;
}
// új játékos kész, generált lappal (véletlen build, TERV-veletlen-build.md): nincs varázsló; a kezdőállapot backupként az Előzményekbe kerül
function ujJatekosKesz({name = '', owner = '', vis = 'party'} = {}, lap) {
  const at = new Date().toISOString(), by = authInfo.email || 'DM';
  const lib = normCreature({id: uid(), kind: 'pc', name: name.trim() || lap.name || 'Új karakter', owner, share: {vis, hp: 'label', ac: false}, source: 'Karakterlap'});
  S.library.push(lib);
  createSheet(lib.id, {...lap, name: lib.name, owner: lib.owner || '', newChar: null, levelUp: null, updatedBy: by, updatedAt: at});
  if (Tar.kapcsolva()) {
    const L = Sheet.level(SHEETS[lib.id]), h = Sheet.normHist({at, by, reason: 'manual', from: L, to: L, sheet: {...SHEETS[lib.id]}});
    Tar.lapok.elozmenyIr(lib.id, at.replace(/[:.]/g, '-'), JSON.parse(JSON.stringify(h))).catch(e => Ertesito.naplo(`⚠ ${esc(lib.name)}: a kezdőállapot mentése (backup) nem sikerült (${esc(e.code || e.message)}).`, 'warn'));
  }
  return lib;
}
// ---------- törlés: a játékos a telefonon törli (Sheet.torlesPatch), a lény itt marad; a DM visszahozhatja, vagy a Könyvtárban véglegesen törölheti ----------
const lapTorolt = id => !!SHEETS[id]?.deleted;
function lapVisszahoz(id) {
  const s = SHEETS[id], lib = S.library.find(c => c.id === id);
  if (!s?.deleted || !lib || regiFajl()) return false;
  const {owner, vis} = s.deleted, updatedAt = new Date().toISOString(), updatedBy = authInfo.email || 'DM';
  // NPC-nél az e-mail a könyvtárba kerül, a lap gazda nélküli marad (a játékos csak Játékosra visszaállítva látja)
  const lapGazda = lib.kind === 'pc' ? owner : '';
  SHEETS[id] = Sheet.norm({...s, owner: lapGazda, deleted: null, updatedAt, updatedBy});
  lib.owner = owner; lib.share = {...lib.share, vis};
  shadow[id] = stableJson(linkFields(lib));
  if (Tar.kapcsolva()) Tar.lapok.mezok(id, {owner: lapGazda, deleted: null, updatedAt, updatedBy}).catch(e => Ertesito.naplo(`⚠ A visszahozás mentése nem sikerült (${esc(e.code || e.message)}).`, 'warn'));
  save();
  return true;
}
// a lap állása: {szint, to}; to = null, ha nincs engedély (törölt karakternek sincs)
const szintlepesAllas = id => { const s = SHEETS[id]; return s && !s.deleted && !s.newChar ? {szint: Sheet.level(s), to: s.levelUp && s.levelUp.to > Sheet.level(s) ? s.levelUp.to : null} : null; };
function szintlepesAd(id) {
  const a = szintlepesAllas(id);
  if (!a || regiFajl() || (a.to || a.szint) >= 20) return false;
  engedelyIr(id, {to: (a.to || a.szint) + 1, by: authInfo.email || 'DM', at: new Date().toISOString(), mc: false});
  if (Tar.kapcsolva()) elozmenyTakarit(id);
  return true;
}
function szintlepesVissza(id) {
  const a = szintlepesAllas(id);
  if (!a?.to || regiFajl()) return false;
  engedelyIr(id, a.to - 1 > a.szint ? {...SHEETS[id].levelUp, to: a.to - 1} : null);
  return true;
}
// mentésfájlból / felhős mentésből: a lapok is visszaállnak (ami a mentésben nincs, az törlődik)
function restoreSheets(list) {
  if (!Array.isArray(list)) return;
  const next = {};
  // a dobások és a dobáskérés a mostaniak maradnak: a mentésből a régiek nem írják felül (és egy megválaszolt kérés sem ugrik fel újra)
  for (const d of list) if (isObj(d) && ervenyesAzonosito(d.id) && S.library.some(c => c.id === d.id)) next[d.id] = Sheet.norm({...d, rolls: SHEETS[d.id]?.rolls || [], rollReq: SHEETS[d.id]?.rollReq ?? null, rollSkip: SHEETS[d.id]?.rollSkip || ''});
  Object.keys(SHEETS).forEach(id => { if (!next[id]) sheetOps.del.add(id); });
  SHEETS = next; shadow = {}; cshadow = {};
  Object.keys(next).forEach(id => { sheetOps.set.add(id); applySheet(id); });
}
const sheetList = () => Object.entries(SHEETS).map(([id, s]) => ({...s, id}));
// meglévő (pl. D&D Beyondból importált) játékosból karakterlap: amit a könyvtári adatokból ki lehet olvasni
// a játékos osztályai a típus-sorból („Elf — Rogue 3 (Thief) / Fighter 2”)
function lenyOsztalyok(c) {
  const cls = c.type.includes(' — ') ? c.type.split(' — ')[1] : c.type;
  const classes = [...String(cls).matchAll(/([A-Za-z][A-Za-z' ]*?)\s+(\d{1,2})(?:\s*\(([^)]*)\))?/g)]
    .map(m => ({name: m[1].trim(), level: +m[2], subclass: m[3] || ''})).filter(x => Sheet.findClass(x.name));
  if (!classes.length) classes.push({name: '', level: pcLevel(c) || 1});
  return classes;
}
// a D&D Beyondból régebben importált szöveg sablonjai ({{scalevalue}}, {{savedc:wis}} …) a játékos adataiból
const lenySablon = (c, e) => c.kind === 'pc' ? Sheet.ddbSablonLap(e.text, e.name, {classes: lenyOsztalyok(c), abilities: c.abilities}) : e.text;
function creatureToSheet(c) {
  const race = c.type.includes(' — ') ? c.type.split(' — ')[0] : '';
  const classes = lenyOsztalyok(c);
  const skillProf = {}; let jack = false;
  for (const [k, v] of Object.entries(c.skillMods || {})) { if (v.p >= 1) skillProf[k] = v.p; if (v.p === 0.5) jack = true; }
  // kézzel felvitt játékosnál a „Skills” szövegből (pl. „Stealth +7”): a bónusz és a képességmódosító különbsége adja a jártasságot
  const pb = Math.floor(((pcLevel(c) || classes.reduce((t, x) => t + x.level, 0) || 1) - 1) / 4) + 2;
  for (const m of c.skills.matchAll(/([A-Za-z][A-Za-z ]*?)\s*([+\-−]\s*\d+)/g)) {
    const k = Object.keys(SKILLS).find(s => skillLabel(s).toLowerCase() === m[1].trim().toLowerCase());
    if (!k || skillProf[k]) continue;
    const d = parseInt(m[2].replace(/[−\s]/g, x => x === '−' ? '-' : '')) - mod(c.abilities[SKILLS[k]]);
    if (d >= 2 * pb) skillProf[k] = 2; else if (d >= pb) skillProf[k] = 1;
  }
  const attacks = [], features = [], spells = [];
  let ability = '';
  for (const k of SECTIONS) for (const e of c[k]) {
    const hit = e.text.match(/([+\-]\d+) to hit/)?.[1];
    if (k === 'actions' && hit) {
      const dm = e.text.match(/Hit:\s*(?:\d+\s*\()?\s*(\d+d\d+(?:\s*[+\-]\s*\d+)?)\s*\)?\s*([a-z]+)?/i);
      attacks.push({name: e.name, hit, dmg: dm ? dm[1].replace(/\s/g, '') + (dm[2] ? ' ' + dm[2] : '') : ''});
    } else if (e.name === 'Varázslatok') {
      for (const line of e.text.split('\n')) {
        const cl = line.match(/^(\w+):\s*spell save DC/); if (cl && !ability) ability = Sheet.CLASSES[Sheet.findClass(cl[1])]?.ab || '';
        const lv = line.match(/^(Cantrips|(\d)\w*\s+level):\s*(.+)$/);
        if (lv) lv[3].split(/,\s*/).forEach(n => spells.push({name: n.trim(), level: lv[2] ? +lv[2] : 0, prepared: true}));
      }
    } else features.push({name: e.name || SECTION_HU[k], text: e.text});
  }
  const sl = Sheet.slotsFor(classes);
  return Sheet.norm({name: c.name, portrait: c.portrait, owner: c.owner, race: race.trim(), alignment: c.alignment, classes,
    abilities: c.abilities, saveProf: ABIL.filter(a => c.saves[a] != null && c.saves[a] > mod(c.abilities[a])), skillProf, jack,
    ac: c.ac, acNote: c.acNote, speed: c.speed, hp: {max: c.hp.max, cur: c.hp.cur ?? c.hp.max, temp: 0},
    spellcasting: {ability, slots: sl.slots, pact: sl.pact}, spells, attacks, features,
    inventory: c.inventory, currency: c.currency, profs: {tools: c.tools, languages: c.languages},
    senses: c.senses.replace(/,?\s*passive Perception \d+/i, '').trim(), resist: c.resist});
}
// JSON-import: Claude által megírt vagy letöltött karakterlap. Azonos nevű játékosnál a felület kérdez rá, hogy annak a lapját cserélje-e.
const lapNevtars = s => S.library.find(c => c.kind === 'pc' && c.name.trim().toLowerCase() === s.name.toLowerCase());
// s: Sheet.norm-on átment lap; lib: a játékos, akinek a lapját cseréli (ha nincs, új játékos jön létre)
function importSheet(s, lib) {
  if (!lib) { lib = normCreature({id: uid(), kind: 'pc', name: s.name, owner: s.owner}); S.library.push(lib); }
  else if (lapTorolt(lib.id)) lapVisszahoz(lib.id);  // törölt karakterre importálás: a DM tudatosan hozza vissza, a régi gazda és láthatóság is visszajön
  else if (!lib.owner && s.owner) Object.assign(lib, normCreature({...lib, owner: s.owner}));
  createSheet(lib.id, s);
  return S.library.find(c => c.id === lib.id);
}
