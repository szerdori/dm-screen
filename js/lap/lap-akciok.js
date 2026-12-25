// Telefonos karakterlap (lap-akciok, a karakter.html része): a gombok nyilvántartása (LAP_AKCIOK: data-act → kezelő), módosítás, gépelés, billentyűk
// A fájl csak deklarál; ami betöltéskor fut (figyelők, első rajzolás), az a lap-indulas.js. Ha változik, amire más fájl támaszkodik: modul('lap-akciok', N) és a karakter.html-ben a lap-akciok.js?v=N és a VART_MODULOK.
'use strict';
modul('lap-akciok', 17);

// ---------- nyilvántartás: data-act="nev" → LAP_AKCIOK.nev(el, s, i, act) ----------
// Új gomb = új bejegyzés (s = a nyitott lap, i = a gomb data-i értéke). A kezelő maga ír és rajzol, ha kell.
// Lap nélkül (belépés, lista, Fiók menü) csak ezek futnak:
const LAP_NELKUL = new Set(['signIn', 'signOut', 'reload', 'infoClose', 'fiok', 'megj', 'keresDob', 'keresElvet']);
// a visszakapható spell slot választója a Harc fülön (Harness Divine Power után): {id: lap, i: erőforrás, max: legmagasabb slotszint} | null
let slotValaszt = null;
// a homebrew támadás nyitott űrlapja (Harc fül): {id: lap, orig: a szerkesztett sor JSON-ja ('' = új), v: a beírt értékek} | null
let tamUrlap = null;
const hbNyit = a => { tamUrlap = {id: view.id, orig: a ? JSON.stringify(a) : '', v: Object.fromEntries(['name', 'hit', 'dmg', 'plusz', 'note', 'desc'].map(k => [k, a?.[k] || '']))}; render(true); };
// mentés: szerkesztésnél csak a változatlan sorra ír (a felhőből közben megváltozott vagy törölt sorra nem)
function hbMent(s) {
  const u = tamUrlap; if (!u || u.id !== view.id || !canEdit(s)) return;
  const v = Object.fromEntries(Object.entries(u.v).map(([k, x]) => [k, x.trim()]));
  if (!v.name) { alert('Adj nevet a támadásnak.'); return; }
  if (v.hit && !/^[+\-−]\d+$/.test(v.hit)) { alert('A Találat üres vagy előjeles egész szám legyen, pl. +5 vagy -1.'); return; }
  if (v.plusz && v.plusz.split(',').some(r => r.trim() && !/d\d/i.test(r))) { alert('A Plusz sebzésben minden tételhez kocka kell, vesszővel elválasztva, pl. 1d4 necrotic, 2d6 fire.'); return; }
  const k = u.orig ? s.attacks.findIndex(a => JSON.stringify(a) === u.orig) : -1;
  if (u.orig && k < 0) { alert('Ez a támadás közben megváltozott vagy törlődött, ezért nem mentettem. Nyomd meg a Mégse gombot, és nyisd meg újra a sort.'); return; }
  if (!u.orig && s.attacks.length >= 50) { alert('A lapon legfeljebb 50 támadás lehet.'); return; }
  const uj = {name: v.name, hit: v.hit, dmg: v.dmg, note: v.note, sajat: true, desc: v.desc, plusz: v.plusz};
  tamUrlap = null;
  if (!patch({attacks: k >= 0 ? s.attacks.map((a, i) => i === k ? uj : a) : [...s.attacks, uj]})) { tamUrlap = u; render(true); }  // sikertelen írásnál a beírt szöveg megmarad
}
// varázslat kitétele a Harc fülre / levétele
function harcJel(s, i, nev) {
  if (!canEdit(s) || s.spells[i]?.name !== nev) return render(true);
  openKeys.delete('hsp:' + nev); if (castOpen === i) castOpen = null;  // a Harc fülre mindig csukva kerül ki
  patch({spells: s.spells.map((sp, k) => { if (k !== i) return sp; const {harc, ...x} = sp; return harc ? x : {...x, harc: true}; })});
}
// támadás levétele a Harc fülről (ki) / visszatétele; a felszerelés és a varázslatlista nem változik. Homebrew sor csak törölhető (hbTorol)
function atkHarcKi(s, i, nev, ki) {
  const a = s.attacks[i];
  if (!canEdit(s) || !a || a.sajat || a.name !== nev) return render(true);
  openKeys.delete('atk:' + nev);
  patch({attacks: s.attacks.map((x, k) => { if (k !== i) return x; const {harcKi, ...y} = x; return ki ? {...y, harcKi: true} : y; })});
}
let helyValaszt = null;  // gyűrűcsere: {id, i, targy, k, nev, utk, utkNev} – melyik felszerelt tárgyat cserélje (lap-rajz.js helyCsereSor)
// a nyitott választó még érvényes-e: ugyanazok a tárgyak ugyanott (törlés vagy távoli lapfrissítés után az indexek eltolódhatnak) – különben null
function helyValasztEl(s) {
  const v = helyValaszt, it = v && s?.inventory[v.i];
  if (!v || v.id !== view.id || it?.name !== v.targy) return null;
  return v.utk.every((k, j) => s.inventory[k]?.name === v.utkNev[j] && s.inventory[k].equipped && H.helyOf(s.inventory[k], RB())?.k === v.k) ? v : null;
}
// csere egy testhelyen: az i. tárgy felkerül, a le listában lévők lekerülnek
function helyCsereIr(s, i, le) {
  const inventory = s.inventory.map((it, k) => k === i ? {...it, equipped: true} : le.includes(k) ? {...it, equipped: false} : it);
  patch(invPatch(s, inventory, inventory[i]));
}
// a varázslatok kerete (TERV-oldalpanel-bekeszites.md, 2. lépés): ha a változás után több lenne bekészítve / ismert / cantrip, mint amennyi jár, rákérdez (nem tilt)
const KERET_HU = {prep: 'bekészítve', known: 'ismert varázslat', cantrip: 'cantrip'};
function keretRendben(s, ujSpells, mit) {
  const elotte = H.varazslatKeret(s), utana = H.varazslatKeret({...s, spells: ujSpells});
  const tul = utana.find((k, j) => k[mit] && k[mit].n > k[mit].max && k[mit].n > (elotte[j]?.[mit]?.n ?? 0));
  return !tul || confirm(`Már ${tul[mit].n - 1} ${KERET_HU[mit]} van, ${tul[mit].max} jár${utana.length > 1 ? ' (' + tul.cls + ')' : ''}. Mégis ${mit === 'prep' ? 'bekészíted' : 'hozzáadod'}?`);
}
// több gomb közös kezelője (a gomb neve dönt)
const ncGomb = (el, s, i, act) => { if (s.newChar && canEdit(s)) ncAct(act, el, s); };
const luGomb = (el, s, i, act) => { if (lu) luAct(act, el, s); };
function histGomb(el, s, i, act) {
  if (keszletFut && act !== 'histDl') { toast('Várj, amíg a közös készlet mozgatása lefut.', true); return; }
  const h = histCache.get(view.id)?.find?.(x => x.id === el.dataset.h); if (!h || !canEdit(s)) return;
  if (act === 'histDl') download(H.exportNev(h.sheet.name, h.at), H.exportLap(h.sheet));
  else if (act === 'histFull') histFull(s, h); else histRestore(s, h);
}
function hpGomb(el, s, i, act) {
  const n = Math.abs(parseInt($('#hpIn').value));
  if (isNaN(n)) return;
  if (act === 'hpDmg' && n) takeDamage(s, n);
  else if (act === 'hpHeal' && n) patch(H.heal(s, n));
  else if (act === 'hpTemp') patch({hp: {...s.hp, temp: n}});
}
// az űrlap (Alapadatok) sorai: a piszkozatot olvassa, és ha az közben újratöltődött, csak újrarajzol
function urlapGomb(fn) { const d = readForm(); if (d) fn(d); render(true); }
const LAP_AKCIOK = {
  fiok() { fiokMutat(); },
  keresDob(el) { keresDob(el.dataset.id); },
  keresElvet(el) { keresElvet(el.dataset.id); },
  megj(el) { megjAllit(el.dataset.k, el.dataset.v); fiokMutat(); },
  luStart(el, s) { if (canEdit(s) && luEnabled(s) && luReady(s) && !sheetStale) { luLoad(view.id, s); window.scrollTo(0, 0); render(true); } },
  info(el) { const info = infoReg.get(el.dataset.info); if (info) infoMutat(info); },
  infoClose() { $('#infoPop').hidden = true; },
  leiras(el) { leirasMutat(el); },
  leirasValaszt(el, s) { leirasValaszt(s); },
  ncPortre() { $('#ncPortreFile')?.click(); },
  ncPortreTorol(el, s) { if (s.newChar && canEdit(s)) patch({portrait: ''}); },
  ncCls: ncGomb, ncEqMode: ncGomb, ncEqPick: ncGomb, ncEqGold: ncGomb, ncEqGoldRe: ncGomb, ncKosar: ncGomb, ncMethod: ncGomb, ncRollDo: ncGomb, ncReroll: ncGomb, ncNext: ncGomb, ncBack: ncGomb, ncDone: ncGomb, ncSkip: ncGomb,
  luClose: luGomb, luCls: luGomb, luHow: luGomb, luNext: luGomb, luBack: luGomb, luSave: luGomb,
  histRestore: histGomb, histFull: histGomb, histDl: histGomb,
  histSave(el, s) { if (canEdit(s)) histMent(s); },
  lapTorol(el, s) { if (canEdit(s) && !s.deleted) lapTorol(s); },
  lapDl(el, s) { download(H.exportNev(s.name, new Date().toISOString()), H.exportLap(s)); },
  signIn() { window.KAuth?.signIn(); },
  signOut() { $('#infoPop').hidden = true; window.KAuth?.signOut(); },
  reload() { location.reload(); },
  // szabad dobás (a dobósáv 🎲 panelje, lap-dobas.js)
  kockaNyit() { kockaPanel(); },
  kockaAd(el) { kockaAd(+el.dataset.d); },
  kockaMod(el) { kockaMod(+el.dataset.m); },
  kockaTorol() { kockaTorol(); },
  kockaDob() { szabadDobas(); },
  d20(el) { rollD20(+el.dataset.bonus || 0, el.dataset.label, el.dataset.kind || ''); },
  dmg(el) { rollDamage(el.dataset.expr, el.dataset.label, el.dataset.kind || '', {dt: el.dataset.dt || '', dk: el.dataset.dk || ''}); },
  hpDmg: hpGomb, hpHeal: hpGomb, hpTemp: hpGomb,
  ds(el, s, i) { const k = el.dataset.kind; patch({deathSaves: {...s.deathSaves, [k]: pipToggle(s.deathSaves[k], i)}}); },
  dsRoll(el, s) {
    const r = rollD20(0, 'Halálmentő', 'save'), ds = {...s.deathSaves};  // 'save': a minden mentőre szóló hatások (Bless, Bane, Exhaustion 3+)
    if (r.nat === 20) { patch({hp: {...s.hp, cur: 1}, deathSaves: {ok: 0, fail: 0}}); return; }
    if (r.nat === 1) ds.fail += 2; else if (r.total >= 10) ds.ok++; else ds.fail++;
    patch({deathSaves: ds});
  },
  hd(el, s) {
    const die = +el.dataset.die, r = rollExpr('1d' + die), gain = Math.max(0, r.total + mod(s.abilities.con));
    showRoll({label: `Hit Die d${die}`, total: gain, detail: `${r.detail} ${sgn(mod(s.abilities.con))} (CON)`});
    patch({...H.heal(s, gain), hitDiceUsed: {...s.hitDiceUsed, [die]: (s.hitDiceUsed[die] || 0) + 1}});
  },
  hdToggle() { hdOpen = !hdOpen; render(true); },
  shortRest(el, s) { if (confirm('Short rest: a „short rest” erőforrások és a Pact Magic slotok visszatöltődnek. Mehet?')) patch(H.shortRest(s)); },
  longRest(el, s) { if (confirm('Long rest: teljes HP, minden spell slot és erőforrás visszatöltődik, a Hit Dice fele visszajön, exhaustion −1. Mehet?')) patch(H.longRest(s)); },
  // az erőforrás saját leírása a felugró ablakból (TERV-fejlesztesek-2026-11-21.md, 8. lépés); csak ha a sor közben nem változott
  resDescMent(el, s, i) {
    const v = ($('#resDescIn')?.value || '').trim().slice(0, 1000);
    $('#infoPop').hidden = true;
    if (!canEdit(s) || s.resources[i]?.name !== el.dataset.name) return;
    patch({resources: s.resources.map((r, k) => { if (k !== i) return r; const {desc, ...x} = r; return v ? {...x, desc: v} : x; })});
  },
  // a pötty: a kapcsolt erőforrás is változik (Harness Divine Power → Channel Divinity; TERV-fejlesztesek-2026-11-21.md, 4. lépés), elfogyva rákérdez;
  // a használat után a visszakapható spell slot gombjai (slotVissza)
  res(el, s, i) {
    const r = s.resources[i]; if (!r) return;
    const k = H.resKapcsolt(s, i, pipToggle(r.used, +el.dataset.j));
    if (k.elfogyott && !confirm(`Elfogyott a ${k.cel.name} (${k.cel.max} / ${k.cel.max}). Mégis használod?`)) return;
    slotValaszt = k.slotMax ? {id: view.id, i, max: k.slotMax} : null;
    patch({resources: k.resources});
  },
  slotVissza(el, s) {
    const l = +el.dataset.l, used = [...s.spellcasting.used];
    slotValaszt = null;
    if (Number.isInteger(l) && used[l] > 0) { used[l]--; patch({spellcasting: {...s.spellcasting, used}}); toast(`✓ Visszakaptál egy ${l + 1}. szintű slotot`); }
    else render(true);
  },
  slotMostNem() { slotValaszt = null; render(true); },
  // gyűrűcsere (helyCsereSor): a választott tárgy lekerül, az új felkerül; mind viselem = a DM engedélyével; Mégse = nem változik
  helyCsere(el, s, i) { const k = +el.dataset.k, v = helyValasztEl(s); helyValaszt = null; if (v && v.i === i && v.utk.includes(k)) helyCsereIr(s, i, [k]); else render(true); },
  helyMindketto(el, s, i) { const v = helyValasztEl(s); helyValaszt = null; if (!v || v.i !== i) return render(true); const inventory = s.inventory.map((it, k) => k === i ? {...it, equipped: true} : it); patch(invPatch(s, inventory, inventory[i])); },
  helyMegse() { helyValaszt = null; render(true); },
  slot(el, s) { const l = +el.dataset.l, used = [...s.spellcasting.used]; used[l] = pipToggle(used[l], +el.dataset.j); patch({spellcasting: {...s.spellcasting, used}}); },
  pact(el, s) { patch({spellcasting: {...s.spellcasting, pact: {...s.spellcasting.pact, used: pipToggle(s.spellcasting.pact.used, +el.dataset.j)}}}); },
  condRm(el, s, i) {
    const p = {conditions: s.conditions.filter((_, k) => k !== i)};
    if (s.concentration && s.conditions[i]?.toLowerCase() === s.concentration.toLowerCase()) p.concentration = '';
    patch(p);
  },
  // a saját varázslat a lapról törlődik; a számolt (választott) a Felépítés választásából, különben az újraszámolás visszatenné
  spellRm(el, s, i) {
    const sp = s.spells[i]; if (!sp) return;
    const tobb = !!sp.auto && varazslatTobbForras(s, sp);
    if (!confirm(`Eltávolítod: ${sp.name}?${tobb ? ' Más forrásból (másik osztály, domain, faj…) is megvan, ezért a lapon marad, csak ez a választás szabadul fel.' : sp.auto && sp.note ? ' A jegyzete is törlődik.' : ''}`)) return;
    castOpen = null;
    if (!sp.auto) patch({spells: s.spells.filter((_, k) => k !== i)});
    else if (varazslatLevesz(s, sp)) toast(tobb ? `✓ A választás levéve, de más forrásból továbbra is megvan: ${sp.name}.` : `✓ ${sp.name} levéve. A helyére másikat a Felépítésben választhatsz (Alapadatok fül).`, true);
  },
  spellHarc(el, s, i) { harcJel(s, i, el.dataset.name); },
  atkHarcKi(el, s, i) { atkHarcKi(s, i, el.dataset.name, true); },
  hbUj(el, s) { if (canEdit(s)) hbNyit(null); },
  hbSzerk(el, s, i) { if (canEdit(s) && s.attacks[i]?.sajat) hbNyit(s.attacks[i]); },
  hbTorol(el, s, i) {
    const a = s.attacks[i];
    if (!canEdit(s) || !a?.sajat || a.name !== el.dataset.name || !confirm(`Törlöd a homebrew támadást: ${a.name}?\n\nVéglegesen törlődik: csak a Harc fülön létezik, máshol nem marad meg.`)) return;
    if (tamUrlap?.orig === JSON.stringify(a)) tamUrlap = null;
    patch({attacks: s.attacks.filter((_, k) => k !== i)});
  },
  hbMent(el, s) { hbMent(s); },
  hbMegse() { tamUrlap = null; render(true); },
  spellAdd(el, s) {
    const sp = H.byRef(RB().spells, el.dataset.ref); if (!sp) return;
    const uj = [...s.spells, {name: sp.n, level: sp.l || 0, prepared: !sp.l, ref: H.refOf(sp)}];
    if (!keretRendben(s, uj, sp.l ? 'known' : 'cantrip')) return;
    patch({spells: uj});
  },
  spellCustom(el, s) {
    const n = $('#spellNew').value.trim(), l = +$('#spellNewL').value; if (!n) return;
    const uj = [...s.spells, {name: n, level: l, prepared: true}];
    if (keretRendben(s, uj, l ? 'prep' : 'cantrip') && keretRendben(s, uj, 'known')) patch({spells: uj});
  },
  qty(el, s, i) { patch({inventory: s.inventory.map((it, k) => k === i ? {...it, qty: Math.max(0, it.qty + +el.dataset.d)} : it)}); },
  itemRm(el, s, i) { helyValaszt = null; if (confirm(`Eltávolítod: ${s.inventory[i].name}?`)) patch(invPatch(s, s.inventory.filter((_, k) => k !== i), s.inventory[i])); },
  // a közös készlet (lap-keszlet.js): tárgy a lapról be, a készletből ki, pénz mindkét irányba
  stBe(el, s) { keszletTargy(el, 'in', s.inventory); },
  stKi(el) { keszletTargy(el, 'out', keszlet?.items); },
  stPenzBe() { keszletPenz('in'); },
  stPenzKi() { keszletPenz('out'); },
  castOpen(el, s, i) { castOpen = castOpen === i ? null : i; render(true); },
  cast(el, s, i) {
    const sp = s.spells[i], how = el.dataset.how, sc = s.spellcasting;
    if (!sp) return;
    let p = how === 'pact' ? {spellcasting: {...sc, pact: {...sc.pact, used: Math.min(sc.pact.max, sc.pact.used + 1)}}}
      : how === 'ritual' || how === '0' ? {} : {spellcasting: {...sc, used: sc.used.map((u, l) => l === +how - 1 ? Math.min(sc.slots[l], u + 1) : u)}};
    castOpen = null;
    // koncentrációs spell: ha már másra koncentrál, előbb rákérdez (Mégse = nem castol, slot sem fogy)
    if (rbSpell(sp)?.k) { const c = concTo(s, sp.name, p); if (!c) { render(true); return; } p = c; }
    // hatással járó spell (Mage Armor, Shield, Haste…): magára is érvényesüljön?
    const conds = p.conditions || s.conditions;
    if (H.effectOf(sp.name) && !conds.some(c => c.toLowerCase() === sp.name.toLowerCase()) && confirm(`${sp.name}: rád is hat? (bekerül az aktív hatások közé, és a bónusza magától érvényesül)`))
      p.conditions = [...conds, sp.name];
    showRoll({label: sp.name, total: '✨', detail: how === '0' ? 'cantrip' : how === 'ritual' ? 'rituáléként, slot nélkül' : how === 'pact' ? `Pact slotból (${sc.pact.level}. szint)` : `${how}. szintű slotból` + (+how > sp.level ? ' (upcast)' : '')}, false);
    if (Object.keys(p).length) patch(p); else render(true);
  },
  concEnd(el, s) { patch({concentration: '', conditions: H.dropConc(s.conditions, s.concentration)}); },
  effToggle(el, s) { const k = el.dataset.key; patch({effOff: s.effOff.includes(k) ? s.effOff.filter(x => x !== k) : [...s.effOff, k]}); },
  featPick(el, s) {
    if (!featPick) return;
    const a = el.dataset.a, p = {abilities: H.addAb(s.abilities, {[a]: featPick.amt})};
    if (/^resilient$/i.test(featPick.name) && !s.saveProf.includes(a)) p.saveProf = [...s.saveProf, a];
    featPick = featPick.left > 1 ? {...featPick, left: featPick.left - 1, from: featPick.from.filter(x => x !== a)} : null;
    patch(p);
  },
  featPickSkip() { featPick = null; render(true); },
  itemAdd(el, s) {
    const it = H.byRef(H.allItems(RB()), el.dataset.ref); if (!it) return;
    const ref = H.refOf(it), k = s.inventory.findIndex(x => x.ref === ref);
    patch({inventory: k >= 0 ? s.inventory.map((x, j) => j === k ? {...x, qty: x.qty + 1} : x) : [...s.inventory, {name: it.n, qty: 1, magic: !!it.mag, rarity: it.rar || '', ref}]});
  },
  itemCustom(el, s) { const n = $('#itemNew').value.trim(); if (n) patch({inventory: [...s.inventory, {name: n, qty: Math.max(1, +$('#itemNewQ').value || 1)}]}); },
  featAdd(el, s) {
    const f = H.byRef(RB().feats, el.dataset.ref); if (!f) return;
    const p = {features: [...s.features, {name: f.n, text: f.tx || '', src: 'Feat'}]};
    // kézi lapon a feat képességbónusza a beírt értékekhez adódik; a választhatót (pl. Resilient) a játékos választja ki
    if (!s.auto) {
      const b = H.abBonusOf(f.fx);
      if (Object.keys(b.fixed).length) p.abilities = H.addAb(s.abilities, b.fixed);
      featPick = b.choose.length ? {name: f.n, from: b.choose[0].from, amt: b.choose[0].amt, left: b.choose[0].n} : null;
    }
    patch(p);
  },
  featCustom(el, s) { const n = $('#featNew').value.trim(); if (n) patch({features: [...s.features, {name: n, text: $('#featNewT').value, src: $('#featNewS').value}]}); },
  featRm(el, s, i) { if (confirm(`Eltávolítod: ${s.features[i].name}?` + (s.auto ? '' : '\n(Ha képességbónuszt adott, azt az Alapadatokon vedd vissza kézzel.)'))) patch({features: s.features.filter((_, k) => k !== i)}); },
  rowAdd(el) { urlapGomb(d => d[el.dataset.list].push({name: '', subclass: '', level: 1, hitDie: 8, hit: '', dmg: '', note: '', max: 1, used: 0, reset: 'long'})); },
  rowRm(el, s, i) { urlapGomb(d => d[el.dataset.list].splice(i, 1)); },
  slotsAuto() { urlapGomb(d => { const sl = H.slotsFor(H.norm(d).classes); d.spellcasting = {...d.spellcasting, slots: sl.slots, pact: {...d.spellcasting.pact, ...sl.pact}}; }); },
  toAuto(el, s) {
    if (!confirm('Átállítod a lapot a szabálymotorra? A jelenlegi értékek megmaradnak (ahol eltérnek a számolttól, felülírásként), a hiányzó választások a Teendők közé kerülnek.')) return;
    toAutoMent(s);
  },
  todoGo() { if (view.tab === 'adat') readForm(); view.tab = 'adat'; openKeys.add('todos'); render(true); $('details[data-key="todos"]')?.scrollIntoView({block: 'start'}); },
  chGo(el) { document.getElementById(chId(el.dataset.key))?.scrollIntoView({block: 'center'}); },
  todoReset() { patch({todoDone: []}); },
  ovReset(el, s) { const ov = {...s.ov}; delete ov[el.dataset.key]; patch({ov}); },
  lvAdd(el, s) { if (isDM) patch({build: {...s.build, levels: [...s.build.levels, {c: $('#lvCls').value, hp: null}]}}); },
  lvRm(el, s) { if (isDM && confirm('Leveszed az utolsó szintet?')) patch({build: {...s.build, levels: s.build.levels.slice(0, -1)}}); },
  edSave(el, s) {
    // piszkozat nélkül nincs mit menteni: üres lap soha nem íródhat a karakterre
    if (!readForm()) { alert('Az űrlap közben újratöltődött, ezért nem mentettem. Nézd át, és nyomd meg újra a Mentést.'); render(true); return; }
    // csak valós támadás menthető (Sheet.tamadasForras): különben a következő betöltéskor végleg lekerülne
    // a homebrew sorok mindig a mostani lapról jönnek (a Harc fülön szerkeszthetők; egy régi piszkozat nem törölheti), a helyükön
    const urlapTam = readForm().attacks.filter(a => a.name.trim() && !a.sajat), maradna = H.tamadasTisztitas({...s, attacks: urlapTam});
    const fantom = maradna ? urlapTam.filter(a => !maradna.includes(a)) : [];
    if (fantom.length) {
      alert(`Nem mentettem. Ezek a támadások nincsenek a karakternél:\n${fantom.map(a => '• ' + a.name.trim()).join('\n')}\n\nTámadás csak olyan fegyverhez lehet, ami a Felszerelés fülön van (a név illik rá, pl. „Longsword” ↔ „+1 Longsword”), vagy olyan varázslathoz / képességhez, ami a lapon van (azonos név). Vedd fel előbb a tárgyat / varázslatot, vagy töröld a sort (✕). Tárgy nélküli támadást a Harc fülön vehetsz fel homebrew támadásként („＋ Homebrew támadás”).`);
      return;
    }
    // a le nem vett fegyver sora elmentődik, de a Harc fülön csak felszerelve látszik: ezt megmondjuk
    const rejtett = urlapTam.filter(a => !H.tamadasLathato(s, a)).map(a => a.name.trim());
    const kesz = ok => { savedToast(ok); if (ok && rejtett.length) toast(`✓ Elmentve. A Harc fülön felszerelve fog látszani: ${rejtett.join(', ')}`, true); };
    // a Harc fülről levett sor jele a mostani lapé (egy régi piszkozat nem hozza vissza)
    const sajatVissza = lista => { const out = H.harcKiMarad(s.attacks, lista.filter(a => !a.sajat)); s.attacks.forEach((a, i) => { if (a.sajat) out.splice(Math.min(i, out.length), 0, a); }); return out; };
    if (s.auto) {
      // a számolt tételek (auto) a lapról maradnak, a piszkozatból csak a sajátok jönnek
      const d = readForm();
      draft = null;
      kesz(patch(changedOnly(s, {name: d.name, alignment: d.alignment, attacks: sajatVissza(H.regiSorrend(d.attacks.filter(a => !a.sajat), [...s.attacks.filter(a => a.auto), ...d.attacks.filter(a => !a.auto && !a.sajat)])), resources: [...s.resources.filter(r => r.auto), ...d.resources.filter(r => !r.auto)]})));
      return;
    }
    const d = H.norm(readForm()), p = {};
    for (const k of EDIT_KEYS) p[k] = d[k];
    p.attacks = sajatVissza(d.attacks);
    p.hp = {...s.hp, max: d.hp.max};
    draft = null; kesz(patch(changedOnly(s, p)));
  },
  edCancel() { draft = null; render(true); },
};

// figyelők (a lap-indulas.js kapcsolja fel)
function akciokEsemenyek() {
  document.addEventListener('click', lapKattintas);
  document.addEventListener('toggle', lapNyitasValt, true);
  document.addEventListener('change', lapMezoValtozott);
  document.addEventListener('input', lapGepeles);
  document.addEventListener('keydown', lapBillentyu);
}
function lapKattintas(e) {
  const t = e.target;
  if (t.id === 'infoPop') { t.hidden = true; return; }  // a háttérre koppintva bezárul
  const m = t.closest('#rollbar [data-mode]');
  if (m) { setMode(rollMode === m.dataset.mode ? '' : m.dataset.mode); return; }
  const tab = t.closest('[data-tab]');
  if (tab) { fulValt(tab.dataset.tab); return; }
  if (t.closest('summary [data-drag]')) e.preventDefault();  // a ⠿ fogantyúra koppintás ne nyissa le a sort
  const el = t.closest('[data-act]');
  if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  const act = el.dataset.act, s = cur(), i = +el.dataset.i;
  if (el.tagName === 'A' || el.closest('summary')) e.preventDefault();
  if (!s && !LAP_NELKUL.has(act)) return;
  if (Object.hasOwn(LAP_AKCIOK, act)) LAP_AKCIOK[act](el, s, i, act);
}
function lapNyitasValt(e) {
  const k = e.target.dataset?.key;
  if (k) e.target.open ? openKeys.add(k) : openKeys.delete(k);
  if (k === 'hist' && e.target.open && !histCache.has(view.id)) histLoad(view.id);
}
// az új karakter varázslójának mezői; true = elintézte
function ujKarakterMezoValt(t, s) {
  if (t.id === 'ncPortreFile') { if (t.files[0]) ncPortre(t.files[0]); return true; }
  if (t.dataset.ncf) { ncCsend = Date.now() + 500; write(view.id, {[t.dataset.ncf]: t.value}); return true; }  // újrarajzolás nélkül (a Tovább koppintása így nem vész el)
  if (t.dataset.ncPick) {
    const nc = s.newChar, pick = {...nc.pick};
    if (t.value === '') delete pick[t.dataset.ncPick]; else pick[t.dataset.ncPick] = +t.value;
    patch({newChar: {...nc, pick}, build: {...s.build, base: H.ncBaseFromPick(nc, pick)}});
    return true;
  }
  if (t.dataset.ncBase) {
    const base = ncBaseInput(s);
    ncBaseLive(s); ncCsend = Date.now() + 500;
    if (H.ABIL.every(a => base[a] >= 1 && base[a] <= 30)) write(view.id, {build: {...s.build, base}});
    return true;
  }
  return false;
}
const targyAllit = (s, i, f) => patch(invPatch(s, s.inventory.map((it, k) => k === i ? {...it, ...f} : it), s.inventory[i]));
// állapot felvétele a legördülőből
function allapotHozzaad(t, s) {
  // aktív hatás: a Rage elhasznál egyet az erőforrásból; a koncentrációs spell átveszi a koncentrációt (rákérdez, ha már van)
  const n = t.value, fx = H.effectOf(n);
  let p = {conditions: [...s.conditions, n]};
  const k = fx?.res ? s.resources.findIndex(r => r.name.toLowerCase() === fx.res.toLowerCase()) : -1;
  if (k >= 0) {
    const r = s.resources[k];
    if (r.used >= r.max && !confirm(`Elfogyott: ${r.name} (${r.max} / ${r.max} elhasználva). Mégis bekapcsolod?`)) { t.value = ''; return; }
    p.resources = s.resources.map((x, j) => j === k ? {...x, used: Math.min(x.max, x.used + 1)} : x);
  }
  if (fx?.conc) { const c = concTo(s, n, p); if (!c) { t.value = ''; return; } p = c; }
  patch(p);
}
// felszerelés pipája: egy helyen több tárgynál kérdez
function felszerelesValt(t, s, i) {
  const setItem = f => targyAllit(s, i, f);
  const {hely, utk} = t.checked ? H.helyUtkozes(s, RB(), i) : {utk: []};
  helyValaszt = null;
  if (!utk.length) { setItem({equipped: t.checked}); return; }
  // egy helyen több tárgy (DMG: egy köpeny, egy fejfedő…): csere, vagy a DM engedélyével mindkettő
  t.checked = false;
  // több helyes tárgynál (gyűrű): a tárgy alatt választ, melyiket cseréli (helyCsere / helyMindketto / helyMegse)
  if (hely.max > 1) { helyValaszt = {id: view.id, i, targy: s.inventory[i].name, k: hely.k, nev: hely.nev, utk, utkNev: utk.map(x => s.inventory[x].name)}; render(true); return; }
  const nevek = utk.map(x => s.inventory[x].name).join(', ');
  if (confirm(`Már van rajtad ${hely.nev}: ${nevek}. Lecseréled erre: ${s.inventory[i].name}?\n\nOK = csere (${nevek} lekerül) · Mégse = további lehetőség`)) helyCsereIr(s, i, utk);
  else if (confirm(`Mégis mindkettőt viseled? Ez a szabály szerint nem jár, csak a DM engedélyével.\n\nOK = mindkettő felszerelve · Mégse = nem változik`)) setItem({equipped: true});
}
function lapMezoValtozott(e) {
  const t = e.target, s = cur(); if (!s) return;
  const i = +t.dataset.i, act = t.dataset.act;
  const setItem = f => targyAllit(s, i, f);
  if (ujKarakterMezoValt(t, s)) return;
  if (act === 'ncEqCat') { if (s.newChar && canEdit(s)) ncEqCat(t, s); return; }
  if (act === 'csakBek') { csakBekeszitettAllit(t.checked); render(true); return; }
  if (t.dataset.ch != null) choicePicked(t);
  else if (t.dataset.ov != null) { const ov = {...s.ov}; if (t.value.trim() === '') delete ov[t.dataset.ov]; else ov[t.dataset.ov] = t.value.trim(); patch({ov}); }
  else if (act === 'bRace') { const o = H.raceOptions(RB())[+t.value]; patch({build: {...s.build, race: o?.race || '', subrace: o?.subrace || ''}, ...(s.newChar ? {race: o?.label || ''} : {})}); }
  else if (act === 'bBg') patch({build: {...s.build, background: t.value}, ...(s.newChar ? {background: H.refName(t.value)} : {})});
  else if (act === 'bBase') patch({build: {...s.build, base: {...s.build.base, [t.dataset.a]: Math.max(1, Math.min(30, +t.value || 10))}}});
  else if (act === 'lvHp') patch({build: {...s.build, levels: s.build.levels.map((l, k) => k === i ? {...l, hp: t.value === '' ? null : +t.value} : l)}});
  else if (act === 'todoDone' && t.checked) patch({todoDone: [...s.todoDone, t.dataset.key]});
  else if (t.form?.id === 'edForm' && /^(cl_name_|cl_sub_|cl_lvl_|race$)/.test(t.name)) formPicked(t.name);
  else if (t.id === 'condAdd' && t.value) allapotHozzaad(t, s);
  else if (t.id === 'harcAdd' && t.value) harcJel(s, +t.value, t.selectedOptions[0].dataset.name);
  else if (t.id === 'atkAdd' && t.value) atkHarcKi(s, +t.value, t.selectedOptions[0].dataset.name, false);
  else if (t.id === 'exh') patch({exhaustion: +t.value});
  else if (t.id === 'spellMine') { searchQ.all = !t.checked; spellResults(s); }
  else if (act === 'prep') { const uj = s.spells.map((sp, k) => k === i ? {...sp, prepared: t.checked} : sp); if (t.checked && !keretRendben(s, uj, 'prep')) { t.checked = false; return; } patch({spells: uj}); }
  else if (act === 'equip') felszerelesValt(t, s, i);
  else if (act === 'itemHely') { const {hely, ...it} = s.inventory[i], uj = t.value ? {...it, hely: t.value} : it; patch(invPatch(s, s.inventory.map((x, k) => k === i ? uj : x), uj)); }
  else if (act === 'attune') {
    if (t.checked && H.attuned(s) >= 3 && !confirm('Már 3 tárgyra vagy hangolva (ez a maximum). Mégis bejelölöd?')) { t.checked = false; return; }
    setItem({attuned: t.checked});
  }
  else if (act === 'itemNote') setItem({note: t.value});
  else if (act === 'itemCont') setItem({container: t.value});
  else if (act === 'coin') patch({currency: {...s.currency, [t.dataset.coin]: Math.max(0, +t.value || 0)}});
  else if (t.id === 'notes') { clearTimeout(notesTimer); patch({notes: t.value}); }
}
function lapGepeles(e) {
  const t = e.target, s = cur(); if (!s) return;
  if (t.dataset.hb && tamUrlap) tamUrlap.v[t.dataset.hb] = t.value;
  if (t.id === 'spellQ') { searchQ.spell = t.value; spellResults(s); }
  if (t.id === 'itemQ') { searchQ.item = t.value; itemResults(s); }
  if (t.id === 'featQ') { searchQ.feat = t.value; featResults(s); }
  if (t.id === 'ncBolt' && s.newChar) ncBoltKeres(t, s);
  if (t.dataset.ncBase) ncBaseLive(s);
  // kézi HP: gépelés közben a szöveg és a Tovább frissül, újrarajzolás nélkül (különben a mező elhagyása elnyelné a Tovább első koppintását)
  if (t.id === 'luHpIn' && lu) {
    const hd = H.classInfo(lu.cls, RB()).hd, v = Math.floor(+t.value);
    luSetHp('manual', v >= 1 && v <= hd ? v : null);
    const plan = H.levelUpPlan(s, RB(), lu.build);
    $('#luHpOut').innerHTML = luHpText(plan);
    $('[data-act="luNext"]').disabled = !!luBlocked(plan);
  }
  if (t.dataset.chq != null) {
    chSearch[t.dataset.chq] = t.value;
    const box = t.closest('.chbox'), q = t.value.trim().toLowerCase();
    box.querySelectorAll('label[data-chl]').forEach(l => { l.hidden = !!q && !l.dataset.chl.includes(q); });
    if (q) box.querySelectorAll('details').forEach(d => { d.open = !!d.querySelector('label[data-chl]:not([hidden])'); });
  }
  // a jegyzet gépelés közben is mentődik, de a lap nem rajzolódik újra (ne ugorjon a kurzor)
  if (t.id === 'notes' && canEdit(s)) {
    clearTimeout(notesTimer);
    notesTimer = setTimeout(() => {
      const s2 = cur(); if (!s2) return;
      s2.notes = H.norm({notes: t.value}).notes;
      try { window.KDB?.update(view.id, {notes: s2.notes, updatedAt: new Date().toISOString(), updatedBy: me}); } catch {}
    }, 1000);
  }
}
function lapBillentyu(e) {
  if (e.target.id !== 'hpIn' || e.key !== 'Enter') return;
  const s = cur(), n = parseInt(e.target.value);
  if (n > 0) takeDamage(s, n); else if (n < 0) patch(H.heal(s, -n));
}
