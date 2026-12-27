// DM Screen – regressziós tesztek: szabálykönyv és tárgy-import; karakterlap a DM Screenben (szinkron), dobáskérés, játékosok dobásai, szintlépés-engedély, varázslat sora.
// A keret és a közös segédek: tests/keret.js. A fájlok a tests/index.html sorrendjében töltődnek; egy fájl a korábbiak segédeit használhatja.
'use strict';

describe('Szabálykönyv és tárgy-import', () => {
  test('feat-feltételek szövegesen', () => {
    eq(W.featPre([{proficiency: [{armor: 'medium'}]}, {level: 4}, {spellcasting2020: true}, {other: 'egyéb'}, {race: [{name: 'Elf', subrace: 'High'}, {name: 'Gnome'}]}]),
      'medium armor / level 4 / spellcasting / egyéb / Elf (High) or Gnome');
  });
  test('5e.tools → saját formátum: csak PHB / XGE / TCE (tárgyaknál DMG) 2014, a 2024-es könyvek nélkül', async () => {
    const rb = await fakeRb();
    const sp = Object.fromEntries(rb.spells.map(s => [s.n, s]));
    eq(Object.keys(sp), ['Fireball', 'Bless', 'Burning Hands', 'Toll the Dead']);
    eq([sp.Fireball.l, sp.Fireball.sc, sp.Fireball.t, sp.Fireball.r, sp.Fireball.c, sp.Fireball.d, sp.Fireball.cl], [3, 'evocation', '1 action', '150 feet', 'V, S, M (a tiny ball of bat guano)', 'Instantaneous', ['Sorcerer', 'Wizard']]);
    eq([sp.Fireball.atk, sp['Toll the Dead'].atk], [undefined, true], 'támadó varázslat (Spell Sniper): a spellAttack mezőből');
    eq([sp['Toll the Dead'].cl, sp['Toll the Dead'].clx, sp.Fireball.cl, sp.Fireball.clt, sp.Fireball.clx], [['Cleric', 'Warlock', 'Wizard'], ['Cleric', 'Warlock', 'Wizard'], ['Sorcerer', 'Wizard'], ['Cleric'], undefined],
      'a XGE osztálylistája a cl-ben (clx: jelöléshez), a TCE bővített listája külön (clt); a 2024-es (XPHB) nem');
    has(sp.Fireball.tx, '8d6 fire'); has(sp.Fireball.tx, '+1d6 per slot');
    eq([sp.Bless.k, sp.Bless.d, sp.Bless.c, sp['Burning Hands'].r, sp['Toll the Dead'].cl, sp['Toll the Dead'].l], [true, 'Concentration, up to 1 minute', 'V, S, M (a sprinkling of holy water)', 'Self (15-foot cone)', ['Cleric', 'Warlock', 'Wizard'], undefined]);
    const it = Object.fromEntries(rb.items.map(i => [i.n, i]));
    eq(Object.keys(it).sort(), ['Absorbing Tattoo', 'Bag of Holding', 'Cloak of Protection', 'Copy Sword', "Explorer's Pack", 'Próbakesztyű']);
    eq([it['Cloak of Protection'].att, it['Bag of Holding'].ty, it['Copy Sword'].dmg, it['Copy Sword'].rar], ['requires attunement', 'Wondrous item', '1d8 slashing', 'rare']);
    has(it["Explorer's Pack"].tx, 'Tartalom: backpack, 10× torch'); has(it['Absorbing Tattoo'].tx, 'Acid Absorbing Tattoo');
    eq(rb.baseItems.map(b => b.n), ['Longsword', 'Net', 'Chain Mail']);
    const ls = rb.baseItems[0];
    eq([ls.ty, ls.dmg, ls.d2, ls.pr, ls.v, ls.w, ls.m], ['Melee Weapon', '1d8 slashing', '1d10', 'versatile', '15 gp', 3, {weapon: true, sword: true, name: 'Longsword'}]);
    eq([rb.baseItems[2].ac, rb.baseItems[2].str, rb.baseItems[2].st], [16, '13', true]);
    eq(rb.variants.map(v => v.n), ['+1 Weapon', 'Flame Tongue', 'Armor of Resistance']);
    eq(rb.variants[0].tx, 'You have a +1 bonus to attack and damage rolls.');
    eq(rb.feats.map(f => [f.n, f.pre || '']), [['Alert', ''], ['Elven Accuracy', 'Elf or Half-Elf'], ['Grappler', 'STR 13'], ['Próbafeat', '']]);
    eq(rb.feats.map(f => f.pq), [undefined, [{race: [{n: 'elf'}, {n: 'half-elf'}]}], [{ab: [{str: 13}]}], undefined], 'a feltétel szerkezetben is (v3)');
    // a valódi 5e.tools-alakok: varázslás (PHB / TCE), jártasság, alfaj, csak szöveges feltétel (teljesültnek számít, a vagy-listát nem szigorítja)
    eq(W.featPq([{spellcasting: true}]), [{cast: true}]);
    eq(W.featPq([{spellcasting2020: true}]), [{cast: 'class'}]);
    eq(W.featPq([{proficiency: [{armor: 'medium'}]}, {proficiency: [{weapon: 'martial'}]}]), [{prof: ['armor:medium']}, {prof: ['weapon:martial']}]);
    eq(W.featPq([{race: [{name: 'elf', subrace: 'drow'}]}]), [{race: [{n: 'elf', sub: 'drow'}]}]);
    eq(W.featPq([{ability: [{int: 13}, {wis: 13}]}]), [{ab: [{int: 13}, {wis: 13}]}]);
    eq(W.featPq([{other: 'Valami'}]), [], 'csak nem ellenőrizhető feltétel: nincs pq');
    eq(W.featPq([{ability: [{str: 13}]}, {level: 4}]), [{ab: [{str: 13}]}, {}], 'a nem ellenőrizhető ág üres marad, nem esik ki');
    eq(rb.feats.map(f => f.tx), ['+5 initiative.', 'Ability Score Increase: DEX, INT, WIS, CHA +1 (1 választható).\nAccuracy.', 'Ability Score Increase: STR +1.\nGrapple.', 'Ability Score Increase: STR, DEX +1 (1 választható).\nPróba.'], 'a képességnövelés is a leírásba kerül');
    eq(rb.conditions, [{n: 'Prone', s: 'PHB', tx: 'On the ground.'}]);
  });
  test('2. fázis: osztály, alosztály, feature-ök (csak a 2014-es osztályhoz kötött alosztályok), faj, alfaj, háttér, optional feature', async () => {
    const rb = await fakeRb();
    const P20 = [1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2];
    eq(rb.classes, [{n: 'Fighter', s: 'PHB', hd: 10, saves: ['str', 'con'],
      fx: [{armor: ['light', 'shields']}, {weapon: ['simple', 'martial']}, {skillChoose: {from: ['acrobatics', 'animal-handling', 'athletics'], n: 2}}],
      mc: {req: {or: [{str: 13, dex: 13}]}, fx: [{armor: ['light']}]}, cols: [{l: 'Próbaoszlop', v: ['1d6', '2d6']}, {l: 'Mozgás', v: [0, 10]}],
      feats: [{n: 'Fighting Style', lvl: 1}, {n: 'Martial Archetype', lvl: 3, sub: true}, {n: 'Ability Score Improvement', lvl: 4}, {n: 'Martial Versatility', lvl: 4, opt: true}, {n: 'Ability Score Improvement', lvl: 6}],
      subLvl: 3, asi: [4, 6], subTitle: 'Martial Archetype', opt: [{n: 'Fighting Style', t: ['FS:F'], p: P20}]}], 'a 2024-es (XPHB) osztály és feature kimarad, a Mystic nincs letöltve');
    eq(rb.subclasses.map(s => s.short), ['Champion', 'Samurai', 'Eldritch Knight'], 'csak PHB / XGE / TCE, és csak a 2014-es Fighterhez kötött');
    eq(rb.subclasses[0], {n: 'Champion', short: 'Champion', cls: 'Fighter', s: 'PHB', feats: [{n: 'Champion', lvl: 3}, {n: 'Remarkable Athlete', lvl: 7}]});
    eq(rb.subclasses[1].fx, [{spells: [{t: 'prepared', lvl: 1, sp: ['bless', 'cure wounds']}], ab: 'wis'}, {todo: 'known varázslat választása (3. szinttől)'}]);
    eq(rb.subclasses[2], {n: 'Eldritch Knight', short: 'Eldritch Knight', cls: 'Fighter', s: 'PHB', caster: 'third', ab: 'int', cantrips: [0, 0, 2]});
    eq(rb.features.map(f => [f.n, f.lvl, f.sub || '']), [['Fighting Style', 1, ''], ['Martial Archetype', 3, ''], ['Ability Score Improvement', 4, ''], ['Martial Versatility', 4, ''],
      ['Ability Score Improvement', 6, ''], ['Champion', 3, 'Champion'], ['Improved Critical', 3, 'Champion'], ['Remarkable Athlete', 7, 'Champion'], ['Samurai', 3, 'Samurai']]);
    eq([rb.features[0].tx, rb.features[3].opt, rb.features[6].tx, rb.features[6].ss], ['Válassz stílust.', true, '19–20.', 'PHB']);
    eq(rb.races.map(r => r.n), ['Dwarf', 'Human', 'Custom Lineage']);
    eq(rb.races[0], {n: 'Dwarf', s: 'PHB', size: 'M', sp: {walk: 25}, fx: [{ab: {con: 2}}, {lang: ['Common', 'Dwarvish']}, {toolChoose: {from: ["smith's tools", "brewer's supplies"], n: 1}},
      {weapon: ['battleaxe']}, {dv: 60}, {resist: ['poison']}], traits: [{n: 'Stonecunning', tx: 'Kő.'}], subs: 1});
    eq([rb.races[1].fx, rb.races[1].subs, rb.races[2].fx], [[{lang: ['Common']}, {langChoose: {n: 1}}], 2,
      [{abChoose: {from: ['str', 'dex', 'con', 'int', 'wis', 'cha'], n: 1, amt: 2}}, {skillChoose: {from: 'any', n: 1}}, {feat: {n: 1}}, {dv: 60}]]);
    eq(rb.subraces, [{n: 'Hill', race: 'Dwarf', s: 'PHB', fx: [{ab: {wis: 1}}], traits: [{n: 'Dwarven Toughness', tx: 'HP.'}]},
      {n: 'Human (alap)', race: 'Human', s: 'PHB', fx: [{ab: {str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1}}]},
      {n: 'Variant', race: 'Human', s: 'PHB', fx: [{abChoose: {from: ['str', 'dex', 'con', 'int', 'wis', 'cha'], n: 2, amt: 1}}, {skillChoose: {from: 'any', n: 1}}, {feat: {n: 1}}], ow: ['ab', 'abChoose']}]);
    eq(rb.backgrounds.map(b => b.n), ['Acolyte', 'Variant Acolyte (Próba)'], '_copy feloldva, XPHB nélkül');
    eq(rb.backgrounds[1], {n: 'Variant Acolyte (Próba)', s: 'PHB', fx: [{skill: {insight: 1, religion: 1}}, {langChoose: {n: 2}}], feature: {n: 'Shelter', tx: 'Menedék.'}, tx: '• Skill Proficiencies: Insight, Religion'});
    eq(rb.optfeatures, [{n: 'Archery', s: 'PHB', t: ['FS:F', 'FS:R'], tx: '+2.'}, {n: 'Thirsting Blade', s: 'XGE', t: ['EI'], pre: 'Pact of the Blade, Warlock 5. szint', lv: 5, pact: 'Blade', tx: 'Két.'}]);
  });
  test('2. fázis: hatáslisták featekben és tárgyakban; a motor a valódi formátumú szabálykönyvvel számol', async () => {
    const H = W.Sheet, rb = await fakeRb(), ft = Object.fromEntries(rb.feats.map(f => [f.n, f.fx]));
    eq([ft.Alert, ft['Elven Accuracy'], ft.Grappler], [undefined, [{abChoose: {from: ['dex', 'int', 'wis', 'cha'], n: 1, amt: 1}}], [{ab: {str: 1}}]]);
    eq(ft['Próbafeat'], [{abChoose: {from: ['str', 'dex'], n: 1, amt: 1}}, {skillChoose: {from: ['sleight-of-hand', 'stealth'], n: 1}}, {armor: ['light']}, {saveChoose: {from: ['str', 'dex'], n: 1}}, {expertise: {n: 1}}]);
    const it = Object.fromEntries(H.allItems(rb).map(i => [i.n, i]));
    eq([it['Cloak of Protection'].bAc, it['Cloak of Protection'].bS, it['Próbakesztyű'].abS, it['Chain Mail'].tc, it.Longsword.tc, it.Longsword.wc],
      [1, 1, {str: 19}, 'HA', 'M', 'martial']);
    eq([it['+1 Longsword'].bW, it['+1 Longsword'].tc, it['+1 Longsword'].wc, it['+1 Chain Mail'], it['Longsword of Flame'].bW], [1, 'M', 'martial', undefined, undefined]);
    const s = H.norm({auto: true, build: {race: 'Dwarf|PHB', subrace: 'Hill|PHB', base: {con: 14, dex: 12}, levels: [{c: 'Fighter'}, {c: 'Fighter'}, {c: 'Fighter'}, {c: 'Fighter'}],
      ch: {'Fighter:4:asi': {feat: 'Próbafeat|TCE'}, 'feat:Próbafeat|TCE:ability': ['dex'], 'feat:Próbafeat|TCE:saves': ['dex'], 'feat:Próbafeat|TCE:skills': ['stealth'], 'feat:Próbafeat|TCE:expertise': ['stealth']}}});
    const c = H.calc(s, rb);
    eq([c.abilities.con.v, c.abilities.wis.v, c.abilities.dex.v, c.saves.dex.prof, c.saves.str.prof, c.skills.stealth.prof], [16, 11, 13, 1, 1, 2]);
    eq(c.todos.map(t => t.key), ['race:tool', 'Fighter:1:skills', 'Fighter:sub', 'Fighter:tce:Martial Versatility', 'Fighter:opt:Fighting Style'], 'a TCE-választás (Martial Versatility) is teendő, nem kötelező');
  });
  test('variánsok kibontása az alaptárgyakra (feltétel, kizárás, név) és keresés', async () => {
    const H = W.Sheet, all = H.allItems(await fakeRb()), names = all.map(i => i.n);
    for (const n of ['+1 Longsword', 'Longsword of Flame', 'Armor of Resistance (Chain Mail)', 'Longsword', 'Bag of Holding']) ok(names.includes(n), 'hiányzik: ' + n);
    for (const n of ['+1 Net', '+1 Chain Mail', 'Net of Flame', 'Armor of Resistance (Longsword)']) ok(!names.includes(n), 'nem kellene: ' + n);
    const p1 = all.find(i => i.n === '+1 Longsword');
    eq([p1.s, p1.rar, p1.dmg, p1.mag], ['DMG', 'uncommon', '1d8 slashing', true]);
    eq(H.search(all, 'longsw').map(i => i.n), ['Longsword', 'Longsword of Flame', '+1 Longsword']);
    eq(H.search(all, 'flame long').map(i => i.n), ['Longsword of Flame'], 'több szó, bármilyen sorrendben');
    eq(H.search(all, ''), []);
    has(H.itemLine(p1), '1d8 slashing (versatile 1d10)');
  });
  test('darabolás 1 MB alá, feltöltés (a meta utoljára, régi darab törölve), telefonos letöltés gyorsítótárral', async () => {
    const H = W.Sheet, rb = await fakeRb();
    const chunks = H.splitChunks(rb, 300);
    ok(chunks.length > H.RB_KINDS.length, 'nem darabolt: ' + chunks.length);
    ok(chunks.every(c => new TextEncoder().encode(c.data).length < 1500), 'túl nagy darab');
    const back = H.joinChunks(chunks);
    for (const k of H.RB_KINDS) eq(back[k], rb[k], k);
    const f = makeFakeDb({'rules/meta': {chunks: ['old-0']}, 'rules/old-0': {data: '{}'}});
    W.__fdb = f.db; A('Tar.kapcsol(window.__fdb)');
    const meta = await W.uploadRulebook(rb);
    eq(f.log.at(-1), 'set rules/meta'); ok(f.log.includes('del rules/old-0'));
    eq([meta.counts.spells, meta.counts.items, meta.counts.variants, meta.counts.classes, meta.counts.races, meta.format], [4, 6, 3, 1, 3, 4]);
    const cache = {}, c = {get: async k => cache[k], set: async (k, v) => { cache[k] = v; }};
    let gets = 0; const db2 = {get: p => { gets++; return f.db.get(p); }};
    const r1 = await H.loadRulebook(db2, c);
    eq([r1.rb.spells.length, r1.format, gets], [4, 4, 1 + meta.chunks.length]);
    gets = 0; await H.loadRulebook(db2, c); eq(gets, 1, 'változatlan verziónál csak a metát nézi');
    const r3 = await H.loadRulebook({get: async () => { throw new Error('offline'); }}, c);
    ok(r3.offline && r3.rb.items.length === 6 && r3.rb.classes.length === 1, 'internet nélkül a tárolt példány');
    eq(await H.loadRulebook({get: async () => null}, null), null, 'még nincs feltöltve');
  });
  test('Menü → Szabálykönyv: frissítés gomb letölt és feltölt', async () => {
    const rb = await fakeRb(), f = makeFakeDb(emptyState());
    await W.DMApp.setAuth({status: 'signedIn', email: 'dm@x.hu', db: f.db}); await mentve();
    W.buildRulebook = async () => rb;
    W.openMenu(); click('[data-act="rulebook"]'); await until(() => $('[data-act="rbUpdate"]'), 2000, 'a szabálykönyv ablak');
    has($('#modalBox').textContent, 'Még nincs feltöltve');
    click('[data-act="rbUpdate"]'); await until(() => /Kész/.test($('#rbMsg').textContent), 3000, 'feltöltés');
    ok(f.store['rules/meta']?.chunks.length >= 6, 'nincs meta');
    has($('#rbMsg').textContent, '4 varázslat');
    W.openMenu(); click('[data-act="rulebook"]'); await until(() => /Jelenlegi változat/.test($('#modalBox').textContent), 2000, 'a változat kiírása');
  });
  test('Könyvtár → Tárgyak fül: keresés, hozzáadás a kiválasztott játékoshoz (ismételve darabszám)', async () => {
    W.__rb = {version: '', counts: {}, rb: await fakeRb()}; A('rulebook = window.__rb');
    A(`S.library = [normCreature(${JSON.stringify(pc('Rella', 3, {id: 'p1'}))}), normCreature(${JSON.stringify(pc('Bori', 2, {id: 'p2'}))})]`);
    W.openLib('items'); setVal('#itemTo', 'p2'); setVal('#itemQ', 'longsw', 'input');
    const rows = $$('#itemRows .lrow'), names = rows.map(r => r.querySelector('b').textContent);
    eq(names, ['Longsword', 'Longsword of Flame', '+1 Longsword']);
    has(rows[2].textContent, 'uncommon');
    const btn = rows[2].querySelector('[data-act="itemAdd"]');
    click(btn); click(btn);
    eq(A('S.library[1].inventory').map(i => [i.name, i.qty, i.ref, i.magic, i.rarity]), [['+1 Longsword', 2, '+1 Longsword|DMG', true, 'uncommon']]);
    eq(A('S.library[0].inventory'), []);
    has(allLog(), '+1 Longsword');
  });
  test('szabálykönyv nélkül (nincs felhő) a Tárgyak fül közvetlenül a tükörből tölt', async () => {
    let called = 0; const rb = await fakeRb(); W.buildRulebook = async () => { called++; return rb; };
    W.openLib('items');
    await until(() => $('#itemQ'), 2000, 'a tárgylista');
    eq(called, 1);
  });
});

describe('Karakterlap a DM Screenben (szinkron, import, mentés)', () => {
  const loadWith = async (extra = {}) => {
    const f = makeFakeDb({...emptyState(), 'dmscreen_library/p1': pc('Régi név', 1, {id: 'p1', owner: 'a@x.hu', ac: 10, hp: {max: 5}}), 'sheets/p1': sheetDoc(), ...extra});
    await W.DMApp.setAuth({status: 'signedIn', email: 'dm@x.hu', db: f.db}); await mentve();
    return f;
  };
  const lib = () => A('S.library[0]');
  test('betöltéskor a lapról frissül a könyvtár (név, AC, HP, skillek, támadások), a gazda marad', async () => {
    const f = await loadWith();
    eq([lib().name, lib().ac, lib().hp.max, lib().cr, lib().owner, lib().source], ['Minta Tolvaj', 14, 24, 'Szint 3', 'a@x.hu', 'Karakterlap']);
    has(lib().type, 'Lightfoot Halfling — Rogue 3 (Thief)');
    eq([lib().skillMods.stealth, lib().saves, lib().initBonus], [{b: 7, p: 2}, {dex: 5, int: 3}, 3]);
    ok(lib().actions.some(a => a.text === 'Attack: +5 to hit. Hit: 1d6+3 piercing damage. finesse, light'), JSON.stringify(lib().actions));
    has(lib().senses, 'passive Perception 13');
    ok(!f.log.some(l => /sheets\//.test(l)), 'betöltéskor nem írhat a lapra: ' + f.log);
    eq(f.store['characters/p1'].name, 'Minta Tolvaj', 'a csapat a lap szerinti nevet látja');
  });
  test('oldalpanel (TERV-fejlesztesek-2026-11-21.md, 3. lépés): játékosnál a telefonos lap beágyazva (egy iframe, másik játékosnál csak a # változik), 📱 Lap / 📜 Statblokk kapcsoló megmarad; szörnynél statblokk', async () => {
    const k = W.Szerzodes.HELYI.oldalpanel, BT = W.eval('Bongeszotar'); BT.torol(k);
    const f = await loadWith({'dmscreen_library/p2': pc('Másik', 1, {id: 'p2', owner: 'b@x.hu'}), 'sheets/p2': sheetDoc({name: 'Másik', owner: 'b@x.hu'})});
    const [a] = W.addToEncounter(lib(), 1), [b] = W.addToEncounter(A('S.library').find(c => c.id === 'p2'), 1), [m] = W.addToEncounter(mk('Ogre'), 1);
    const valaszt = x => { W.eval(`selected = ${JSON.stringify(x.cid)}`); W.render(); };
    valaszt(a);
    const ifr = $('#lapNezet iframe');
    ok(!$('#lapNezet').hidden && ifr, 'a lap látszik'); eq(ifr.getAttribute('src'), 'karakter.html?beagyazva=1&test=1#lap/p1');
    ok(!$('#detail .sb'), 'nincs statblokk'); ok($('#detail [data-f="hp"]') && $('#detail [data-f="init"]') && $('#detail [data-f="ac"]'), 'a fő harci vezérlők egy sorban');
    // kompakt (TERV-oldalpanel-bekeszites.md, 1. lépés): a ritkább vezérlők a ▾ Továbbiak alatt; a dobó és a napló kisebb
    ok($('#detail .ctl.kompakt') && !$('#detail [data-act="addCond"]') && !$('#detail [data-f="notes"]'), 'a többi rejtve');
    eq(W.getComputedStyle($('#dice')).height, '130px');
    setVal('#detail [data-f="init"]', '15'); eq(a.init, 15, 'a kompakt sor mezője a harcosra hat');
    click('#detail [data-act="tovabbiak"]');
    ok($('#detail [data-act="addCond"]') && $('#detail [data-f="notes"]') && $('#detail [data-f="max"]') && $('#detail [data-f="temp"]') && $('#detail [data-act="editCombatant"]'), 'kinyitva minden megvan');
    $('#condSel').value = 'Prone'; click('#detail [data-act="addCond"]'); eq(a.cond.map(k => k.name), ['Prone']); ok($('#detail [data-act="tovabbiak"].on'), 'nyitva marad');
    ok($('#detail .chip[data-act="condInfo"]'), 'a címke a kompakt nézetben is látszik');
    click('#detail [data-act="tovabbiak"]'); ok(!$('#detail [data-act="addCond"]'), 'becsukva');
    a.cond = [];
    valaszt(b); ok($('#lapNezet iframe') === ifr, 'ugyanaz az iframe'); eq(ifr.getAttribute('src'), 'karakter.html?beagyazva=1&test=1#lap/p2');
    // kapcsoló: statblokk, és ez megmarad
    click('#detail [data-act="oldalNezet"][data-v="statblokk"]');
    ok($('#lapNezet').hidden && $('#detail .sb'), 'statblokk'); eq(BT.olvas(k), 'statblokk');
    ok(!$('#detail [data-act="addCond"]') && $('#detail .ctl.kompakt'), 'statblokk módban is kompakt vezérlő'); eq(W.getComputedStyle($('#dice')).height, '260px');
    valaszt(a); ok($('#lapNezet').hidden && $('#detail .sb'), 'másik játékosnál is');
    click('#detail [data-act="oldalNezet"][data-v="lap"]'); ok(!$('#lapNezet').hidden && !$('#detail .sb')); eq(BT.olvas(k), null);
    // szörny: statblokk, nincs kapcsoló
    valaszt(m); ok($('#lapNezet').hidden && $('#detail .sb') && !$('#detail [data-act="oldalNezet"]'), 'szörnynél statblokk');
    ok(!f.log.some(l => /sheets\//.test(l)), 'nem írt a lapokra: ' + f.log);
    W.eval('selected = null'); W.render();
  });
  test('⚠ varázslatok jelvény (TERV-oldalpanel-bekeszites.md, 2. lépés): ha több varázslat van bekészítve, mint amennyi jár, a Könyvtár / Csapat jelvénye mellett', async () => {
    const cache = {spells: [{cls: 'Cleric', ab: 'wis', dc: 13, atk: 5, prep: 1}], atk: 1};
    await loadWith({'sheets/p1': sheetDoc({auto: true, build: {levels: [], spells: {}}, cache, spells: [{name: 'Bless', level: 1, prepared: true}, {name: 'Bane', level: 1, prepared: true}]})});
    W.eval(`SHEETS.p1 = Sheet.norm({...SHEETS.p1, auto: true, cache: ${JSON.stringify(cache)}})`);
    const j = W.lapJelveny('p1');
    has(j, '⚠ varázslatok'); has(j, 'Cleric: bekészítve 2 / 1');
    W.eval(`SHEETS.p1 = Sheet.norm({...SHEETS.p1, spells: [{name: 'Bless', level: 1, prepared: true}]})`);
    ok(!W.lapJelveny('p1').includes('⚠ varázslatok'), 'kereten belül nincs');
  });
  test('testhelyek a DM Screenben: a lap felszerelése a könyvtárba és a Csapat kártyájára megy, a ⚠ felszerelés ugyanabból a függvényből, mint a telefon ⚠ sora', async () => {
    const inventory = [{name: 'Cloak of Protection', qty: 1, equipped: true}, {name: 'Cloak of Elvenkind', qty: 1, equipped: true}, {name: 'Hat of Disguise', qty: 1, equipped: true}];
    await loadWith({'sheets/p1': sheetDoc({inventory})});
    eq(lib().inventory.map(i => [i.name, i.equipped]), inventory.map(i => [i.name, true]), 'a lap felszerelése a könyvtárban');
    const j = W.lapJelveny('p1');
    has(j, '⚠ felszerelés'); has(j, W.Sheet.helyTulteltSzoveg(W.eval('SHEETS.p1'), null)); has(j, '2 köpeny (Cloak of Protection, Cloak of Elvenkind; legfeljebb 1)');
    W.openParty();
    const kartya = $('[data-pcard="p1"]').textContent;
    has(kartya, 'Cloak of Elvenkindviselve (köpeny)'); has(kartya, 'Hat of Disguiseviselve (fejfedő)'); has(kartya, '⚠ felszerelés');
    W.closeModal?.();
    W.eval(`SHEETS.p1 = Sheet.norm({...SHEETS.p1, inventory: SHEETS.p1.inventory.map((it, i) => ({...it, equipped: i !== 1}))})`);
    ok(!W.lapJelveny('p1').includes('⚠ felszerelés'), 'egy köpennyel nincs');
  });
  test('testhelyek: a lapon választott hely (hely) a könyvtárba megy, a DM kártyája is aszerint írja; a DM szerkesztője megtartja', async () => {
    const inventory = [{name: 'Shield Guardian Amulet', qty: 1, equipped: true, hely: 'nyak'}, {name: 'Shield', qty: 1, equipped: true}];
    await loadWith({'sheets/p1': sheetDoc({inventory})});
    eq(lib().inventory[0].hely, 'nyak', 'a könyvtárban');
    ok(!W.lapJelveny('p1').includes('⚠ felszerelés'), 'a nyakék nem ütközik a pajzzsal');
    W.openParty(); has($('[data-pcard="p1"]').textContent, 'Shield Guardian Amuletviselve (nyakék)'); W.closeModal?.();
    eq(W.textToInventory('Shield Guardian Amulet\nShield', lib().inventory)[0].hely, 'nyak', 'a szöveges szerkesztő nem veszíti el');
  });
  test('testhelyek: a tárgynév a ⚠ felszerelés jelvényben és a „viselve (köpeny)” sorban sem fecskendez HTML-t', async () => {
    const rossz = ['Cloak <img src="x" onerror="1">', 'Cloak " onmouseover="x'];
    await loadWith({'sheets/p1': sheetDoc({inventory: rossz.map(name => ({name, qty: 1, equipped: true}))})});
    has(W.lapJelveny('p1'), '⚠ felszerelés');
    W.openParty(); has($('[data-pcard="p1"]').textContent, 'viselve (köpeny)');
    assertNoXss();
    W.closeModal?.();
  });
  test('＋ Inspiration a Csapat nézetben (TERV-fejlesztesek-2026-11-21.md, 7. lépés): elhasználtat visszaad, hiányzót felvesz, megvan: csak jelzi; a lapra ír', async () => {
    const f = await loadWith({'sheets/p1': sheetDoc({resources: [{name: 'Inspiration', max: 1, used: 1, reset: 'level'}, {name: 'Ki', max: 2, used: 1, reset: 'short'}]})});
    W.setPartyMember('p1', true); W.openParty();
    f.log.splice(0);
    click('#modalBox [data-act="partyInspiration"]'); await until(() => f.log.some(l => /update sheets\/p1/.test(l)));
    eq(f.store['sheets/p1'].resources.map(r => [r.name, r.used]), [['Inspiration', 0], ['Ki', 1]]);
    has($('#modalBox').textContent, 'van Inspiration'); ok(!$('#modalBox [data-act="partyInspiration"]'), 'megvan: nincs gomb');
    eq(W.inspirationAd('p1'), 'teli');
    // a lapon nincs (kézi lap): felkerül
    f.store['sheets/p1'].resources = []; f.emit('sheets'); await mentve();
    eq(W.inspirationAd('p1'), 'ad'); await until(() => f.store['sheets/p1'].resources.length === 1);
    eq(f.store['sheets/p1'].resources, [{name: 'Inspiration', max: 1, used: 0, reset: 'level'}]);
    eq(W.inspirationAd('nincs-ilyen'), '');
    W.closeModal();
  });
  test('harc: a DM sebzése mezőnként visszaíródik; a telefonos változás átjön, és nem ír vissza', async () => {
    const f = await loadWith();
    f.log.splice(0);
    const [x] = W.addToEncounter(lib(), 1);
    eq([x.hp, x.temp], [24, 0]);
    W.damage(x, 5); W.save(); await mentve();
    ok(f.log.includes('update sheets/p1 hp.cur,hp.temp'), f.log.join('; '));
    eq([f.store['sheets/p1'].hp, f.store['sheets/p1'].updatedBy], [{max: 24, cur: 19, temp: 0}, 'dm@x.hu']);
    eq([lib().hp.cur, f.store['characters/p1'].hp], [19, {cur: 19, max: 24}], 'a könyvtárba és a csapat felé is');
    f.log.splice(0);
    f.store['sheets/p1'].hp = {max: 24, cur: 22, temp: 3}; f.store['sheets/p1'].inventory.push({name: 'Rope', qty: 1}); f.store['sheets/p1'].ac = 15;
    f.emit('sheets'); await mentve();
    eq([A('S.enc.list[0].hp'), A('S.enc.list[0].temp'), A('S.enc.list[0].c.ac')], [22, 3, 15]);
    has($('.tile .hpbar').textContent, '22 / 24', 'a csempe a telefonos változás után frissül');
    ok(lib().inventory.some(i => i.name === 'Rope'));
    ok(!f.log.some(l => /sheets\//.test(l)), 'nem írhat vissza: ' + f.log);
    ok(f.log.includes('set characters/p1'));
  });
  test('harcba vett játékos a lap temp HP-jával indul; a hozzáadás utáni azonnali sebzés is átmegy', async () => {
    const f = await loadWith({'sheets/p1': sheetDoc({hp: {max: 24, cur: 20, temp: 5}})});
    f.log.splice(0);
    const [x] = W.addToEncounter(lib(), 1);
    eq([x.hp, x.temp], [20, 5]);
    W.damage(x, 7); W.save(); await mentve();
    eq(f.store['sheets/p1'].hp, {max: 24, cur: 18, temp: 0});
  });
  test('Játékos → NPC → Játékos: NPC-ként a lap gazda nélküli (a játékos nem látja), az e-mail megmarad; visszaállítva ugyanaz a lap, semmi nem vész el', async () => {
    // gazdag lap: szintek, felépítés (választások, varázslatok), tárgyak, pénz, HP, szintlépés-engedély
    const gazdag = sheetDoc({auto: true, classes: [{name: 'Rogue', subclass: 'Thief', level: 3, hitDie: 8}],
      build: {base: {dex: 16, con: 14}, levels: lv('Rogue', 3), sub: {Rogue: 'Thief|PHB'}, spells: {}, ch: {'Rogue:1:skills': ['stealth', 'perception', 'arcana', 'acrobatics'], 'Rogue:1:expertise': ['stealth', 'arcana']}},
      spells: [{name: 'Mage Hand', level: 0}, {name: 'Sleep', level: 1, prepared: true, note: 'jegyzet'}], inventory: [{name: 'Bag of Holding', qty: 1, ref: 'Bag of Holding|DMG'}, {name: 'Rope', qty: 2}],
      currency: {gp: 42, sp: 3}, hp: {max: 24, cur: 17, temp: 2}, notes: 'titok', levelUp: {to: 4}});
    const f = await loadWith({'sheets/p1': gazdag});
    const nelkul = s => { const {owner, updatedAt, updatedBy, ...rest} = s; return W.stableJson(rest); }, eredeti = nelkul(f.store['sheets/p1']);
    const tipus = async k => { W.openLib('lib'); click('[data-act="libEdit"]'); setVal($('#edForm').elements.kind, k); return $('#edForm'); };
    // → NPC: a szerkesztő szól, az e-mail megmarad, a lap és a nyilvános rész gazda nélküli
    let fm = await tipus('npc');
    has(fm.textContent, 'a@x.hu telefonos lapja megmarad, de amíg NPC, a játékos nem látja');
    f.log.splice(0); click('[data-act="edSave"]'); await mentve();
    eq([lib().kind, lib().owner], ['npc', 'a@x.hu']);
    eq(f.store['sheets/p1'].owner, '', 'a játékos nem látja / nem szerkeszti (a szabály a lap gazdáját nézi)');
    ok(f.log.includes('update sheets/p1 owner'), f.log.join('; '));
    ok(!f.store['characters/p1'] || f.store['characters/p1'].owner === '', 'a nyilvános rész sem az övé');
    eq(nelkul(f.store['sheets/p1']), eredeti, 'a lap többi része változatlan');
    // a lap változása (pl. a DM írja a telefonján) nem állítja vissza Játékosra
    f.store['sheets/p1'].hp.cur = 16; f.emit('sheets'); await mentve();
    eq([lib().kind, lib().owner, f.store['sheets/p1'].owner], ['npc', 'a@x.hu', '']);
    f.store['sheets/p1'].hp.cur = 17; f.emit('sheets'); await mentve();
    // → Játékos: a lap visszakapja a gazdát, minden más ugyanaz
    fm = await tipus('pc');
    eq(fm.elements.owner.value, 'a@x.hu', 'az e-mail újra beírás nélkül ott van');
    f.log.splice(0); click('[data-act="edSave"]'); await mentve();
    eq([lib().kind, f.store['sheets/p1'].owner, f.store['characters/p1'].owner], ['pc', 'a@x.hu', 'a@x.hu']);
    eq(nelkul(f.store['sheets/p1']), eredeti, 'szint, választások, varázslatok, tárgyak, pénz, HP, engedély: semmi nem veszett el');
    ok(!f.log.some(l => /update sheets\/p1 (?!owner$)/.test(l)), 'csak a gazda íródott: ' + f.log.join('; '));
  });
  test('NPC-vé tett játékos betöltéskor: ha a lapon még ott a gazda (pl. elmaradt írás), mentéskor lekerül; a régebben NPC-vé tett e-mailje a lapról átmentődik', async () => {
    let f = await loadWith({'dmscreen_library/p1': pc('Régi név', 1, {id: 'p1', owner: 'a@x.hu', kind: 'npc'})});
    eq([lib().kind, lib().owner], ['npc', 'a@x.hu']);
    A('save()'); await mentve();
    eq(f.store['sheets/p1'].owner, '');
    eq(W.playerEmails(), [], 'NPC gazdája nem kerül a játékosok listájára');
    // a régi kód az NPC-ről letörölte az e-mailt, a lapon viszont megmaradt: most a könyvtárba kerül, a lapról lekerül
    f = await loadWith({'dmscreen_library/p1': pc('Régi név', 1, {id: 'p1', kind: 'npc'})});
    A('save()'); await mentve();
    eq([lib().owner, f.store['sheets/p1'].owner], ['a@x.hu', '']);
  });
  test('NPC-ként a DM szerkesztése (AC, tárgy) és az egyetlen példány harcbeli HP-ja is a lapra kerül; törölt, majd NPC-vé tett karakter visszahozva gazda nélküli lapot kap', async () => {
    const f = await loadWith({'dmscreen_library/p1': pc('Régi név', 1, {id: 'p1', owner: 'a@x.hu', kind: 'npc'})});
    A('save()'); await mentve(); f.log.splice(0);
    A('S.library[0].ac = 18; save()'); await mentve();
    eq([f.store['sheets/p1'].ac, f.store['sheets/p1'].owner], [18, '']);
    const [x] = W.addToEncounter(lib(), 1), hp0 = f.store['sheets/p1'].hp.cur;
    W.damage(x, 3); W.save(); await mentve();
    eq(f.store['sheets/p1'].hp.cur, hp0 - 3, 'egyetlen NPC példány: a harcbeli sebzés a lapra megy');
    // visszahozás NPC-ként
    A('SHEETS.p1 = Sheet.norm({...SHEETS.p1, owner: "", deleted: {owner: "a@x.hu", vis: "party", at: "2026-11-01T00:00:00.000Z", by: "a@x.hu"}})');
    ok(W.lapVisszahoz('p1')); await mentve();
    eq([lib().owner, f.store['sheets/p1'].owner, f.store['sheets/p1'].deleted ?? null], ['a@x.hu', '', null]);
  });
  test('DM oldali módosítás (tárgy a Tárgyak fülről, gazda, AC a szerkesztőben) mezőnként a lapra kerül', async () => {
    const f = await loadWith();
    f.log.splice(0);
    W.addItemTo('p1', {n: 'Bag of Holding', s: 'DMG', mag: true, rar: 'uncommon'}, 1); await mentve();
    ok(f.log.includes('update sheets/p1 inventory'), f.log.join('; '));
    ok(f.store['sheets/p1'].inventory.some(i => i.name === 'Bag of Holding' && i.ref === 'Bag of Holding|DMG'));
    f.log.splice(0);
    A('S.library[0].owner = "b@x.hu"; save()'); await mentve();
    ok(f.log.includes('update sheets/p1 owner'), f.log.join('; ')); eq(f.store['sheets/p1'].owner, 'b@x.hu');
    f.log.splice(0);
    W.openLib('lib'); click('[data-act="libEdit"]');
    has($('#edForm').textContent, 'telefonos karakterlapja van');
    $('#edForm').elements.ac.value = '17'; click('[data-act="edSave"]'); await mentve();
    ok(f.log.includes('update sheets/p1 ac'), f.log.join('; ')); eq(f.store['sheets/p1'].ac, 17);
  });
  test('szabálymotoros lap: mentők és skillek a cache-ből; a DM AC- és képesség-átírása felülírásként (ov) megy a lapra', async () => {
    const H = W.Sheet, s0 = H.norm(sheetDoc({auto: true, build: {base: {cha: 16}, levels: lv('Paladin', 6)}}));
    const f = await loadWith({'sheets/p1': JSON.parse(JSON.stringify({...s0, ...H.materialize(s0, H.calc(s0, rb3()))}))});
    eq(lib().saves, {str: 3, dex: 3, con: 3, int: 3, wis: 6, cha: 9}, 'Aura of Protection: a nem jártas mentők is');
    eq([lib().skillMods.persuasion, lib().skillMods.stealth], [{b: 3, p: 0}, {b: 0, p: 0}]);
    f.log.splice(0);
    W.openLib('lib'); click('[data-act="libEdit"]');
    $('#edForm').elements.ac.value = '19'; click('[data-act="edSave"]'); await mentve();
    ok(f.log.includes('update sheets/p1 ac,ov.ac'), f.log.join('; '));
    eq([f.store['sheets/p1'].ac, f.store['sheets/p1'].ov], [19, {ac: 19}]);
    f.log.splice(0);
    A('S.library[0].abilities.str = 14; save()'); await mentve();
    ok(f.log.includes('update sheets/p1 abilities,cache,ov.ab:str'), f.log.join('; '));
    eq([f.store['sheets/p1'].ov, f.store['sheets/p1'].cache], [{ac: 19, 'ab:str': 14}, null]);
    // HP a harcból: nem felülírás
    f.log.splice(0);
    const [x] = W.addToEncounter(lib(), 1); W.damage(x, 5); W.save(); await mentve();
    ok(f.log.includes('update sheets/p1 hp.cur,hp.temp'), f.log.join('; '));
  });
  test('aktív hatás a lapon (Mage Armor) → a könyvtári AC; koncentráció a harcba és vissza (a DM kikapcsolja → a lapon is vége)', async () => {
    const f = await loadWith({'sheets/p1': sheetDoc({ac: 12, inventory: [], conditions: ['Mage Armor', 'Bless'], concentration: 'Bless'})});
    eq([lib().ac, lib().acNote], [16, 'leather armor + Mage Armor'], '13 + DEX 3');
    f.log.splice(0);
    const [x] = W.addToEncounter(lib(), 1);
    eq(x.conc, true, 'a lap koncentrációjával indul');
    W.save(); await mentve();
    ok(!f.log.some(l => /sheets\//.test(l)), 'nem ír vissza: ' + f.log);
    x.conc = false; W.save(); await mentve();
    ok(f.log.includes('update sheets/p1 concentration,conditions'), f.log.join('; '));
    eq([f.store['sheets/p1'].concentration, f.store['sheets/p1'].conditions], ['', ['Mage Armor']]);
  });
  test('vegyes egyeztetés egy mentésben (motoros lap): harcbeli HP, állapot, koncentráció és könyvtári AC együtt, pontosan ezek a mezők mennek a lapra', async () => {
    const H = W.Sheet, s0 = H.norm(sheetDoc({auto: true, build: {base: {cha: 16}, levels: lv('Paladin', 6)}, conditions: ['Shield of Faith', 'Bless'], concentration: 'Bless'}));
    const f = await loadWith({'sheets/p1': JSON.parse(JSON.stringify({...s0, ...H.materialize(s0, H.calc(s0, rb3()))}))});
    const [x] = W.addToEncounter(lib(), 1);
    W.save(); await mentve(); f.log.splice(0);
    const max = x.hp, ac = lib().ac;
    x.cond.push({name: 'Prone', rounds: 2}); x.conc = false; x.hp = max - 5;
    A(`S.library[0].ac = ${ac + 3}; save()`); await mentve();
    eq(f.log.filter(l => /sheets\//.test(l)), ['update sheets/p1 ac,concentration,conditions,hp.cur,hp.temp,ov.ac']);
    const lap = f.store['sheets/p1'], alap = ac + 3 - 2;  // Shield of Faith +2: a lapra az alapérték
    eq([lap.ac, lap.ov, lap.concentration, lap.conditions, lap.hp.cur, lap.hp.temp], [alap, {ac: alap}, '', ['Shield of Faith', 'Prone'], max - 5, 0]);
    eq([x.cond, lib().hp.cur], [[{name: 'Shield of Faith', rounds: null}, {name: 'Prone', rounds: 2}], max - 5], 'a lekerült koncentrációs hatás a harcosról is lement, a körszám marad');
    f.log.splice(0); W.save(); await mentve();
    ok(!f.log.some(l => /sheets\//.test(l)), 'egyeztetve: nincs újabb írás – ' + f.log);
  });
  test('állapotok a harc és a lap között oda-vissza (a körszám megmarad); AC-átírás aktív hatás mellett az alapértéket írja', async () => {
    const f = await loadWith({'sheets/p1': sheetDoc({ac: 14, conditions: ['Shield of Faith']})});
    eq(lib().ac, 16);
    f.log.splice(0);
    const [x] = W.addToEncounter(lib(), 1);
    eq(x.cond, [{name: 'Shield of Faith', rounds: null}], 'a lap állapotaival indul');
    x.cond.push({name: 'Prone', rounds: 2}); W.save(); await mentve();
    ok(f.log.includes('update sheets/p1 conditions'), f.log.join('; '));
    eq(f.store['sheets/p1'].conditions, ['Shield of Faith', 'Prone']);
    f.log.splice(0);
    f.store['sheets/p1'].conditions = ['Shield of Faith', 'Prone', 'Poisoned']; f.emit('sheets'); await mentve();
    eq(A('S.enc.list[0].cond'), [{name: 'Shield of Faith', rounds: null}, {name: 'Prone', rounds: 2}, {name: 'Poisoned', rounds: null}], 'a telefonos állapot átjön, a DM körszáma marad');
    ok(!f.log.some(l => /sheets\//.test(l)), 'nem ír vissza: ' + f.log);
    A('S.enc.list[0].cond.splice(1, 1); save()'); await mentve();
    eq(f.store['sheets/p1'].conditions, ['Shield of Faith', 'Poisoned'], 'a DM levette a Prone-t');
    W.openLib('lib'); click('[data-act="libEdit"]');
    $('#edForm').elements.ac.value = '17'; click('[data-act="edSave"]'); await mentve();
    eq([f.store['sheets/p1'].ac, lib().ac], [15, 17], 'a lapon 15 (+2 Shield of Faith = 17)');
  });
  test('karakterlap létrehozása meglévő (D&D Beyond-os) játékosból: osztály, mentők, skillek, támadás, spellek', async () => {
    const c = W.normCreature(pc('Rella', 5, {id: 'p9', owner: 'a@x.hu', type: 'Half-Elf — Bard 5 (College of Lore)', abilities: {dex: 14, cha: 18, con: 12}, saves: {dex: 4, cha: 7},
      skillMods: {performance: {b: 10, p: 2}, perception: {b: 1, p: 0.5}, stealth: {b: 5, p: 1}}, hp: {max: 38, cur: 30},
      actions: [{name: 'Rapier', text: 'Melee Weapon Attack: +5 to hit, reach 5 ft. Hit: 1d8+2 piercing damage.'}, {name: 'Dagger', text: 'Melee Weapon Attack: +5 to hit. Hit: 4 (1d4 + 2) piercing damage.'}],
      traits: [{name: 'Varázslatok', text: 'Bard: spell save DC 15, +7 to hit\nCantrips: Vicious Mockery, Minor Illusion\n1st level: Healing Word'}, {name: 'Song of Rest', text: 'd6'}],
      senses: 'darkvision 60 ft., passive Perception 11', notes: 'DM titka'}));
    const s = W.creatureToSheet(c);
    eq([s.classes, s.race], [[{name: 'Bard', subclass: 'College of Lore', level: 5, hitDie: 8}], 'Half-Elf']);
    eq([s.saveProf, s.skillProf, s.jack], [['dex', 'cha'], {performance: 2, stealth: 1}, true]);
    eq(s.attacks.map(a => [a.name, a.hit, a.dmg]), [['Rapier', '+5', '1d8+2 piercing'], ['Dagger', '+5', '1d4+2 piercing']]);
    eq(s.spells.map(x => [x.name, x.level]), [['Vicious Mockery', 0], ['Minor Illusion', 0], ['Healing Word', 1]]);
    eq([s.spellcasting.ability, s.spellcasting.slots.slice(0, 4)], ['cha', [4, 3, 2, 0]]);
    eq([s.hp, s.senses, s.notes], [{max: 38, cur: 30, temp: 0}, 'darkvision 60 ft.', ''], 'a DM jegyzete nem kerül a játékos lapjára');
    ok(s.features.some(f => f.name === 'Song of Rest'));
    // kézzel felvitt játékos: jártasság / expertise a „Skills” szövegből (bónusz − képességmódosító)
    const m = W.creatureToSheet(W.normCreature(pc('Kézi', 5, {abilities: {dex: 16, wis: 12, str: 10}, skills: 'Stealth +9, Perception +4, Athletics +0, Arcana +1, Nemlétező +5'})));
    eq(m.skillProf, {perception: 1, stealth: 2},'Stealth: 3 + 2×3, Perception: 1 + 3');
    A(`S.library = [normCreature(${JSON.stringify(c)})]`); W.openLib('lib');
    click('[data-act="libSheet"]'); await until(() => A('SHEETS.p9'), 2000, 'a lap létrejön');
    eq(A('SHEETS.p9.auto'), false, 'szabálykönyv nélkül kézi lap'); has(lastLog(), 'kézi lapként'); eq([A('S.library[0].owner'), A('SHEETS.p9.owner')], ['a@x.hu', 'a@x.hu']);
    ok($('[data-act="libSheet"]').classList.contains('on'));
    const calls = []; const o = W.open; W.open = (...a) => calls.push(a);
    try { click('[data-act="libSheet"]'); } finally { W.open = o; }
    eq(calls, [['karakter.html#lap/p9', '_blank']], 'meglévő lapnál megnyitja');
  });
  test('📱 NPC-nek is (TERV-npc-kovetes.md, 5. lépés): gazda nélküli lap, a nyilvános rész nem jön létre; lap módban a képességek + mentők sora (játékosnál nincs)', async () => {
    const npc = W.normCreature(mk('Kapitány', {id: 'n7', kind: 'npc', owner: 'volt@x.hu', type: 'Human — Fighter 5', abilities: {str: 18, dex: 12, con: 14, int: 10, wis: 10, cha: 8}, saves: {str: 7, con: 5}}));
    A(`S.library = [normCreature(${JSON.stringify(npc)})]`); W.openLib('lib');
    let kerdes = ''; W.confirm = m => { kerdes = m; return true; };
    click('[data-act="libSheet"]'); await until(() => A('SHEETS.n7'), 2000, 'a lap létrejön');
    has(kerdes, 'a játékosok nem látják');
    eq([A('SHEETS.n7.owner'), A('S.library[0].owner')], ['', 'volt@x.hu'], 'a lap gazda nélküli; a könyvtár őrzi a régi e-mailt');
    eq(W.publicChars().filter(p => p.id === 'n7'), [], 'csak DM láthatóságnál nincs nyilvános rész');
    W.openLib('lib'); ok($('[data-act="libSheet"].on') && !$('[data-act="libSzintAd"]'), 'NPC-nél nincs ⬆ szintlépés-engedély (nincs játékosa)');
    // „party” NPC sem kerül a nyilvános részbe
    A('S.library[0].share.vis = "party"'); eq(W.publicChars().filter(p => p.id === 'n7'), []); A('S.library[0].share.vis = "dm"');
    W.closeModal();
    const [x] = W.addToEncounter(A('S.library[0]'), 1); W.eval(`selected = ${JSON.stringify(x.cid)}`); W.render();
    ok(!$('#lapNezet').hidden, 'lap mód');
    const sor = $('#detail .lapstat');
    ok(sor, 'a stat sor látszik');
    eq([...sor.querySelectorAll('.sv')].map(e => e.dataset.hit), W.Sheet.ABIL.map(a => W.sgn(W.Sheet.saveBonus(A('SHEETS.n7'), a))));
    stubRnd(10); click(sor.querySelector('.sv')); has(lastLog(), 'Strength mentő');
    const [p] = W.addToEncounter(W.upsertLibrary(W.normCreature(pc('Játékos', 3, {id: 'pp1'}))), 1);
    A(`SHEETS.pp1 = Sheet.norm(${JSON.stringify(sheetDoc({name: 'Játékos'}))})`);
    W.eval(`selected = ${JSON.stringify(p.cid)}`); W.render();
    ok(!$('#lapNezet').hidden && !$('#detail .lapstat'), 'játékosnál nincs stat sor');
  });
  test('📱 a szabálykönyvvel: ha ismeri az osztályokat, a lap rögtön szabálymotoros (mint az Átállítás); ismeretlen osztálynál és osztály nélkül kézi', async () => {
    A(`rulebook = ${JSON.stringify({version: 't', counts: {}, rb: rb3()})}`);
    try {
      const c = W.normCreature(pc('Thorin', 3, {id: 'p7', owner: 'a@x.hu', type: 'Hill Dwarf — Fighter 3 (Champion)', abilities: {str: 16, dex: 12, con: 16, int: 10, wis: 12, cha: 8},
        saves: {str: 5, con: 5}, skillMods: {athletics: {b: 5, p: 1}}, ac: 18, hp: {max: 31, cur: 25}, inventory: [{name: 'Rope', qty: 1}]}));
      const n = W.normCreature(pc('Volt NPC', 2, {id: 'p8', owner: 'b@x.hu', type: 'humanoid (elf)'}));
      const x = W.normCreature(pc('Furcsa', 4, {id: 'p6', type: 'Elf — Artificer 4'}));
      A(`S.library = ${JSON.stringify([c, n, x])}.map(normCreature)`); W.openLib('lib');
      const gomb = id => $(`.lrow[data-lib="${id}"] [data-act="libSheet"]`);
      click(gomb('p7')); await until(() => A('SHEETS.p7'), 2000, 'a lap létrejön');
      const s = A('SHEETS.p7');
      eq([s.auto, s.build.levels.length, s.build.race, s.build.subrace, s.build.sub, s.owner], [true, 3, 'Dwarf|PHB', 'Hill|PHB', {Fighter: 'Champion|PHB'}, 'a@x.hu'], 'átállítva');
      eq([s.ac, s.hp.max, s.hp.cur, s.abilities.con], [18, 31, 25, 16], 'a látható értékek nem változnak (az eltérés felülírásként marad)');
      ok(s.features.some(f => f.name === 'Second Wind' && f.auto), 'a szabálykönyvből számolt jellemzők');
      ok(s.inventory.some(i => i.name === 'Rope'));
      has(lastLog(), 'szabálymotorosan');
      // osztály nélküli (NPC-ből lett) és a szabálykönyvben nem szereplő osztály: kézi lap
      click(gomb('p8')); await until(() => A('SHEETS.p8'), 2000);
      click(gomb('p6')); await until(() => A('SHEETS.p6'), 2000);
      eq([A('SHEETS.p8.auto'), A('SHEETS.p6.auto')], [false, false]);
      has(lastLog(), 'kézi lapként');
      // nem átállítható lap: a segéd null-t ad
      eq(W.Sheet.autoLap(W.Sheet.norm({classes: [{name: 'Artificer', level: 4}]}), rb3()), null);
    } finally { A('rulebook = null'); }
  });
  test('📱 a felhős szabálykönyvvel: onnan tölti, átállít, és a kézi változat backupként az Előzményekbe kerül; a tükörből letöltött szabálykönyv nem számít', async () => {
    const rb = {...Object.fromEntries(W.Sheet.RB_KINDS.map(k => [k, []])), ...rb3()};
    const c = pc('Thorin', 3, {id: 'p7', owner: 'a@x.hu', type: 'Hill Dwarf — Fighter 3 (Champion)', abilities: {str: 16, dex: 12, con: 16, int: 10, wis: 12, cha: 8}, ac: 18, hp: {max: 31, cur: 25}});
    const f = makeFakeDb({...emptyState(), 'dmscreen_library/p7': c});
    A('rulebook = null');
    await W.DMApp.setAuth({status: 'signedIn', email: 'dm@x.hu', db: f.db}); await mentve();
    try {
      await W.uploadRulebook(rb); A('rulebook = null');
      W.openLib('lib'); click('[data-act="libSheet"]');
      await until(() => A('SHEETS.p7'), 3000, 'a lap létrejön');
      eq(A('SHEETS.p7.auto'), true, 'a felhős szabálykönyvvel átállítva');
      ok(A('rulebook?.version'), 'a betöltött szabálykönyv megmarad a következőhöz');
      await until(() => Object.keys(f.store).some(k => k.startsWith('sheets/p7/hist/')), 2000, 'backup');
      const h = Object.entries(f.store).find(([k]) => k.startsWith('sheets/p7/hist/'))[1];
      eq([h.reason, h.from, h.to, h.by, h.sheet.auto, h.sheet.owner, h.sheet.ac], ['manual', 3, 3, 'dm@x.hu', false, 'a@x.hu', 18], 'a kézi változat');
      has(lastLog(), 'a kézi változat backupként');
      // a tükörből épített (version: '') szabálykönyv: abból a telefonok nem számolnak, ezért kézi lap
      A(`rulebook = ${JSON.stringify({version: '', counts: {}, rb})}`); A('Tar.kapcsol(null)');
      A(`S.library.push(normCreature(${JSON.stringify(pc('Balin', 2, {id: 'p5', type: 'Hill Dwarf — Fighter 2'}))}))`); W.openLib('lib');
      click('.lrow[data-lib="p5"] [data-act="libSheet"]'); await until(() => A('SHEETS.p5'), 2000);
      eq(A('SHEETS.p5.auto'), false);
    } finally { A('rulebook = null'); }
  });
  test('JSON-import: karakterlap-sablon → játékos + lap a felhőben; azonos névnél rákérdez', async () => {
    const f = makeFakeDb(emptyState());
    await W.DMApp.setAuth({status: 'signedIn', email: 'dm@x.hu', db: f.db}); await mentve();
    const [c] = await W.importAny(W.Sheet.TEMPLATE);
    eq([c.kind, c.name, c.cr], ['pc', 'Minta Tolvaj', 'Szint 3']);
    await mentve();
    const doc = f.store['sheets/' + c.id];
    ok(doc, 'a lap felkerült'); eq(doc.format, 'dmscreen-karakter'); hasNot(JSON.stringify(doc), '_leiras');
    let asked = ''; W.confirm = m => { asked = m; return true; };
    const [c2] = await W.importAny({...W.Sheet.TEMPLATE, hp: {max: 30}});
    has(asked, 'Minta Tolvaj'); eq([c2.id, A('S.library').length, A(`SHEETS[${JSON.stringify(c.id)}].hp.max`)], [c.id, 1, 30]);
    W.confirm = () => false;
    await W.importAny(W.Sheet.TEMPLATE); eq(A('S.library').length, 2, 'Mégse = új karakter');
    W.openLib('json'); click('[data-act="showSheetTemplate"]'); has($('#jsonIn').value, 'dmscreen-karakter');
  });
  test('törlés a lappal együtt; a mentésfájlban és visszatöltéskor a lapok is benne vannak', async () => {
    const f = await loadWith();
    let file; W.download = (n, o) => { file = o; };
    W.openMenu(); click('[data-act="exportAll"]');
    await until(() => file, 2000, 'letöltés (felhőben a közös készlet beolvasása után)');
    eq([file.sheets.length, file.sheets[0].id, file.sheets[0].name], [1, 'p1', 'Minta Tolvaj']);
    f.log.splice(0);
    W.prompt = () => 'Delete';
    W.openLib('lib'); click('[data-act="libDel"]'); await mentve();
    ok(f.log.includes('del sheets/p1'), f.log.join('; ')); eq(A('Object.keys(SHEETS)'), []);
    W.importBackup(JSON.parse(JSON.stringify(file))); await mentve();
    ok(A('SHEETS.p1') && f.store['sheets/p1'], 'visszaállt');
    const bk = Object.entries(f.store).find(([k]) => k.startsWith('dmscreen_backup/'));
    ok(bk && JSON.parse(bk[1].data).sheets.length === 1, 'a napi felhős mentésben is benne van');
  });
  test('régi szabályok (a lapok nem olvashatók): a DM Screen így is betölt, a Menü szól', async () => {
    const f = makeFakeDb({...emptyState(), 'dmscreen_library/a': mk()});
    const orig = f.db.list; f.db.list = async c => { if (c === 'sheets') throw Object.assign(new Error('x'), {code: 'permission-denied'}); return orig(c); };
    await W.DMApp.setAuth({status: 'signedIn', email: 'dm@x.hu', db: f.db}); await mentve();
    ok($('#gate').hidden); eq(A('S.library').length, 1);
    W.openMenu(); has($('#modalBox').textContent, 'firestore.rules');
  });
});

describe('Dobáskérés (DM Screen → telefon)', () => {
  const lapos = (id, nev) => { A(`S.library.push(normCreature(${JSON.stringify({...pc(nev, 5), id, owner: 'a@x.hu'})}))`); W.createSheet(id, {name: nev, classes: [{name: 'Rogue', level: 5}]}); };
  // a telefon válasza: a dobás a kérés azonosítójával (a kérést a telefon nem írja); ✕ = rollSkip
  const valasz = (id, req, total) => A(`onSheets(Object.entries(SHEETS).map(([id, s]) => id === '${id}' ? {...s, id, rolls: [{at: new Date().toISOString(), label: 'x', total: '${total}', detail: '', nat: 10, req: '${req}'}, ...s.rolls]} : {...s, id}))`);
  const kihagy = id => A(`onSheets(Object.entries(SHEETS).map(([id, s]) => id === '${id}' ? {...s, id, rollSkip: s.rollReq.id} : {...s, id}))`);
  test('a kérés a lapra és a felhőbe megy (DC nélkül); akinek nincs lapja, annak helyben dob; válasz: ✔ / ✖ a DC-vel, állás; visszavonás', async () => {
    const f = makeFakeDb(); A('Tar').kapcsol(f.db);
    lapos('p1', 'Aranka'); lapos('p2', 'Béla');
    A(`S.library.push(normCreature(${JSON.stringify({...pc('Lap nélküli', 3), id: 'p3'})}))`);
    await A('doSave()');
    await until(() => f.store['sheets/p2'], 2000, 'a lapok a felhőben');
    const r = A(`dobastKer(['p1', 'p2', 'p3'], keresKind('skill', 'history'), 'adv', 15)`);
    eq([r.keres.ids, r.helyben.length], [['p1', 'p2'], 1]);
    has(r.helyben[0].html, 'Lap nélküli'); has(r.helyben[0].html, 'History (DC 15)');
    eq(A('SHEETS.p1.rollReq'), {id: r.keres.id, kind: 'check:int:history', label: 'History', mode: 'adv', by: 'DM', at: r.keres.at});
    await until(() => f.store['sheets/p1'].rollReq?.id === r.keres.id, 2000, 'a felhőben');
    ok(!JSON.stringify(f.store['sheets/p1']).includes('"dc"'), 'a DC nem megy a lapra');
    has(lastLog(), 'Dobáskérés'); has(lastLog(), 'History');
    valasz('p1', r.keres.id, 17);
    has(lastLog(), '📱 Aranka'); has(lastLog(), '✔ (DC 15)');
    kihagy('p2');
    eq(A('keresAllas(keresek[0])'), {dobott: [{id: 'p1', name: 'Aranka', total: '17'}], var: [], kihagyta: [{id: 'p2', name: 'Béla'}], lejart: []});
    const r2 = A(`dobastKer(['p1', 'p2'], keresKind('save', 'con'), '', 12)`);
    valasz('p2', r2.keres.id, 9);
    has(lastLog(), '✖ (DC 12)');
    eq(A(`keresVisszavon('${r2.keres.id}')`), true);
    eq([A('SHEETS.p1.rollReq'), A('keresAllas(keresek[0]).lejart.map(x => x.id)'), A('keresAllas(keresek[0]).dobott.map(x => x.id)')], [null, ['p1'], ['p2']]);
    await until(() => f.store['sheets/p1'].rollReq === null, 2000, 'a felhőből is törlődik');
    // egy újabb kérés felülírja a régit: a régi „lejárt” lesz, nem „kihagyta”; a mentés visszaállítása a mostani kérést megtartja
    const r3 = A(`dobastKer(['p1'], keresKind('check', 'str'))`), r4 = A(`dobastKer(['p1'], keresKind('check', 'dex'))`);
    eq(A(`keresAllas(keresek.find(k => k.id === '${r3.keres.id}')).lejart.map(x => x.id)`), ['p1']);
    A(`restoreSheets([{...SHEETS.p1, id: 'p1', rollReq: null, rollSkip: 'regi'}])`);
    eq([A('SHEETS.p1.rollReq.id'), A('SHEETS.p1.rollSkip')], [r4.keres.id, ''], 'a mentésből a régi kérés-állapot nem jön vissza');
    A('VART_MODULOK.sheet += 100');
    try { eq(A(`dobastKer(['p1'], 'init')`), null, 'régi közös fájl mellett nem ír'); } finally { A('VART_MODULOK.sheet -= 100'); }
  });
  test('Initiative a telefonról: az ellenfelek dobnak, a játékostól kér; a válasz beíródik a harcba; lap nélküli játékosnál nem dob', () => {
    lapos('p1', 'Aranka');
    A(`S.library.push(normCreature(${JSON.stringify({...pc('Lap nélküli', 3), id: 'p3'})}))`);
    A(`addToEncounter(S.library.find(c => c.id === 'p1')); addToEncounter(S.library.find(c => c.id === 'p3')); addToEncounter(normCreature(${JSON.stringify(mk('Goblin'))}))`);
    W.openInitMenu(); click('[data-act="initTelefon"]');
    const init = n => A(`S.enc.list.find(x => x.c.name === '${n}').init`);
    ok(init('Goblin') != null, 'az ellenfél dobott'); eq([init('Aranka'), init('Lap nélküli')], [null, null]);
    eq([A('SHEETS.p1.rollReq.kind'), A('keresek[0].ids')], ['init', ['p1']]);
    valasz('p1', A('keresek[0].id'), 18);
    eq(init('Aranka'), 18); has(lastLog(), 'Initiative beírva');
    ok([...W.document.querySelectorAll('#tiles input.init')].some(i => i.value === '18'), 'a csempén is látszik');
  });
  test('Csapat nézet: cellára kattintva egytől, „Mindenki” gombbal mindenkitől kér (próba, mentő is); DC a mezőből; élő állás és visszavonás; gonosz név nem fut', () => {
    lapos('p1', 'Aranka'); lapos('p2', XSS);
    W.openParty();
    click('td.sk[data-pc="p1"][data-sk="history"]');
    eq([A('SHEETS.p1.rollReq.kind'), A('SHEETS.p2.rollReq')], ['check:int:history', null]);
    has($('#keresAllas').textContent, '0/1 dobott'); has($('#keresAllas').textContent, 'vár: Aranka');
    $('#keresDc').value = '13';
    click('[data-act="partyGroup"][data-tipus="save"][data-sk="dex"]', {shiftKey: true});
    eq([A('SHEETS.p1.rollReq.kind'), A('SHEETS.p2.rollReq.kind'), A('SHEETS.p2.rollReq.mode'), A('keresek[0].dc')], ['save:dex', 'save:dex', 'adv', 13]);
    has($('#keresAllas').textContent, 'Dexterity mentő'); has($('#keresAllas').textContent, 'DC 13'); has($('#keresAllas').textContent, 'előnnyel');
    click('.kr[data-pc="p1"][data-tipus="check"][data-sk="str"]');
    eq(A('SHEETS.p1.rollReq.kind'), 'check:str');
    valasz('p1', A('keresek[0].id'), 11);
    has($('#keresAllas').textContent, '1/1 dobott'); has($('#keresAllas').textContent, 'Aranka 11');
    click('[data-act="partyGroup"][data-tipus="check"][data-sk="wis"]');
    click('[data-act="keresVissza"]');
    eq([A('SHEETS.p1.rollReq'), A('SHEETS.p2.rollReq')], [null, null]);
    has($('#keresAllas').textContent, 'visszavonva');
    assertNoXss();
  });
});

describe('Mentődobásos sebzés a kijelölt célpontokra (2026-12-26)', () => {
  const tile = x => `#tiles [data-cid="${x.cid}"]`, kij = (...l) => l.forEach(x => click(`${tile(x)} [data-act="kijelol"]`));
  const mentoG = (x, nev) => `${tile(x)} .atk[data-label="${nev}"] [data-mento]`;
  const kocka = (x, nev, expr, vals, opts) => { stubRnd(...vals); click(`${tile(x)} .atk[data-label="${nev}"] [data-roll="${expr}"]`, opts); };
  const sav = () => $('#mentodobas'), hp = () => $('#mentoHp'), act = (a, x, opts) => click(`#mentodobas [data-act="${a}"]${x ? `[data-cel="${x.cid}"]` : ''}`, opts);
  const resz = x => $(`.mcel[data-cel="${x.cid}"] .cel`).textContent, total = x => $(`.mcel .mentoTotal[data-cel="${x.cid}"]`);
  const lapos = (id, nev) => { A(`S.library.push(normCreature(${JSON.stringify({...pc(nev, 5), id, owner: 'a@x.hu'})}))`); W.createSheet(id, {name: nev, classes: [{name: 'Rogue', level: 5}], hp: {max: 30, cur: 30}}); return A(`addToEncounter(S.library.find(c => c.id === '${id}'))`)[0]; };
  const valasz = (id, req, t) => A(`onSheets(Object.entries(SHEETS).map(([id, s]) => id === '${id}' ? {...s, id, rolls: [{at: new Date().toISOString(), label: 'x', total: '${t}', detail: '', nat: 10, req: '${req}'}, ...s.rolls]} : {...s, id}))`);
  const lehelet = (extra = {}) => mk('Sárkány', {actions: [{name: 'Lehelet', text: 'DC 12 Dexterity saving throw, taking 10 (3d6) fire damage on a failed save, or half as much damage on a successful one.'}], ...extra});
  const harapo = () => mk('Pók', {actions: [{name: 'Bite', text: 'Melee Weapon Attack: +5 to hit. Hit: 6 (1d8 + 2) piercing damage, and the target must make a DC 11 Constitution saving throw, taking 9 (2d8) poison damage on a failed save, or half as much damage on a successful one.'}]});

  test('a mentő kiolvasása: DC, képesség, fele vagy semmi, a hozzá kötött kockák', () => {
    const m = t => { const r = A('mentoSzovegbol')(t); return r && [r.ab, r.dc]; };
    eq(['DC 11 Constitution saving throw', 'Dexterity Saving Throw: DC 15', 'DC 13 CON mentő', 'WIS save (DC 14)', 'DC 15 Wisdom (Perception) check', 'advantage on Wisdom saving throws', '', null].map(m),
      [['con', 11], ['dex', 15], ['con', 13], ['wis', 14], null, null, null, null]);
    eq(['or half as much damage on a successful one', 'half damage on a success', 'DC 12 DEX save, half', 'sikernél fele', 'sikernél a felét', '3d6 fire damage on a failed save', 'speed is halved', 'half cover', 'felett', ''].map(A('mentoFeles')),
      [true, true, true, true, true, false, false, false, false, false]);
    const inf = A('atkInfo')(harapo().actions[0].text);
    eq([inf.mento, inf.dice.map(d => [d.expr, !!d.mentos])], [{ab: 'con', dc: 11, fele: true}, [['1d8+2', false], ['2d8', true]]]);
    eq(A('atkInfo')('3d6 fire damage, DC 12 Dexterity save').dice.map(d => d.mentos), [true], 'támadás nélkül a mentő előtti kocka is');
    eq(A('atkInfo')('Melee Weapon Attack: +4 to hit. Hit: 1d6 slashing damage.'), {hit: '+4', dice: [{expr: '1d6', type: 'slashing'}]});
  });
  test('több célpont: a szörnyek rögtön dobnak, a DC-t elérő sikerül; teljes / fele; az Alkalmazig a HP és a tracker nem változik; egy lépésben visszavonható', () => {
    const [s] = add(lehelet()), [a] = add(mk('Ork', {hp: {max: 30}})), [b] = add(mk('Farkas', {hp: {max: 30}})); kij(a, b);
    const enc = JSON.stringify(A('S.enc.list.map(x => [x.hp, x.dead])')), nezet = JSON.stringify(W.publicView());
    stubRnd(10, 9); click(mentoG(s, 'Lehelet'));
    const sorrend = A('mentodobas.celok').map(c => [c.total, c.forras]); eq(sorrend, [[12, 'dm'], [11, 'dm']]);
    const [siker, bukas] = A('mentodobas.celok').map(c => W.byId(c.cid));
    eq([resz(siker), resz(bukas)], ['fele', 'teljes']); has(sav().textContent, 'sikerült'); has(sav().textContent, 'elbukta');
    ok(!$('#tomegHp'), 'nyitott mentőnél nincs másik sebzésmező');
    kocka(s, 'Lehelet', '3d6', [3, 4, 4]); eq(hp().value, '11'); has(sav().textContent, 'teljes: 11 · fele: 5');
    eq([JSON.stringify(A('S.enc.list.map(x => [x.hp, x.dead])')), JSON.stringify(W.publicView())], [enc, nezet]);
    act('mentoAlkalmaz'); eq([siker.hp, bukas.hp, sav().hidden, A('mentodobas'), A('kijelolt.size')], [25, 19, true, null, 2]); ok($('#tomegHp'));
    click('#undoBtn'); eq([siker, bukas].map(x => W.byId(x.cid).hp), [30, 30]);
  });
  test('felülírás: DC, eredmény, 🎲 újra, teljes / fele / semmi, sikernél fele / semmi, kézi sebzés; a gépelés nem veszti el a fókuszt', () => {
    const [s] = add(lehelet()), [a] = add(mk('Ork', {hp: {max: 40}})); kij(a);
    stubRnd(8); click(mentoG(s, 'Lehelet')); eq([total(a).value, resz(a)], ['10', 'teljes']);
    total(a).focus(); setVal(total(a), '1', 'input'); setVal(total(a), '15', 'input'); eq([total(a).value, resz(a), W.document.activeElement === total(a)], ['15', 'fele', true]);
    act('mentoFele'); eq(resz(a), 'semmi'); act('mentoFele');
    setVal('#mentodobas .mentoDc', '16', 'input'); eq(resz(a), 'teljes'); setVal('#mentodobas .mentoDc', '', 'input'); eq(A('mentodobas.dc'), 16);
    act('mentoResz', a); eq(resz(a), 'fele'); act('mentoResz', a); eq(resz(a), 'semmi'); act('mentoResz', a); eq(resz(a), 'teljes');
    stubRnd(3, 17); act('mentoDobas', a, {shiftKey: true}); eq([total(a).value, resz(a)], ['19', 'fele'], 'Shift: előny');
    setVal(hp(), '21', 'input'); key(hp(), 'Enter'); eq([a.hp, sav().hidden], [30, true]);
    click(mentoG(s, 'Lehelet')); ok(!sav().hidden); key(null, 'Escape'); eq([sav().hidden, A('kijelolt.size'), a.hp], [true, 1, 30], 'Esc: elvetés, a kijelölés marad');
  });
  test('célpont nélkül csak szól, a Recharge nem fogy; célponttal elfogy; új mentőnél a nem alkalmazott sebzésre figyelmeztet; a legyőzött nem dob', () => {
    const [s] = add(mk('Sárkány')), [a] = add(mk('Ork')), [h] = add(mk('Holt')), g = mentoG(s, 'Fire Breath (Recharge 5–6)');
    click(g); ok(sav().hidden); has(lastLog(), 'előbb jelöld ki a célpontokat'); eq(s.used, undefined);
    kij(a, h); h.dead = true; W.render(); stubRnd(2); click(g); eq(A('mentodobas.celok').map(c => c.cid), [a.cid]); ok(Object.keys(s.used || {}).length === 1, 'elfogyott');
    act('mentoResz', a); kocka(s, 'Fire Breath (Recharge 5–6)', '3d6', [2]); click(g); has(allLog(), '6 sebzés nem lett alkalmazva');
    A(`S.enc.list = S.enc.list.filter(x => x.cid !== '${a.cid}')`); W.render(); eq([sav().hidden, A('mentodobas')], [true, null], 'célpont nélkül bezárul');
  });
  test('játékos: a telefonja kap kérést (DC nélkül), a dobása beíródik és átírható; lap nélkülinél és eredmény nélkül az Alkalmaz nem sebez', () => {
    const [s] = add(lehelet()), p = lapos('p1', 'Aranka'), [q] = add(pc('Lap nélküli')); W.render(); kij(p, q);
    click(mentoG(s, 'Lehelet'));
    const req = A('SHEETS.p1.rollReq'); eq([req.kind, 'dc' in req, A('mentodobas.celok').map(c => c.total)], ['save:dex', false, [null, null]]);
    has($(`.mcel[data-cel="${p.cid}"]`).textContent, 'a telefonján dob'); has($(`.mcel[data-cel="${q.cid}"]`).textContent, 'még nincs mentője');
    setVal(hp(), '20', 'input'); act('mentoAlkalmaz'); eq([p.hp, q.hp, sav().hidden], [30, 30, false]); has(lastLog(), 'Még nincs mentője');
    valasz('p1', req.id, 14); eq([total(p).value, resz(p), A('mentodobas.celok').find(c => c.cid === p.cid).forras], ['14', 'fele', 'telefon']); has(allLog(), '✔ (DC 12)'); eq(hp().value, '20', 'a beírt sebzés megmarad');
    setVal(total(p), '5', 'input'); eq(resz(p), 'teljes', 'a DM átírhatja'); setVal(total(q), '12', 'input');
    act('mentoAlkalmaz'); eq([W.byId(p.cid).hp, W.byId(q.cid).hp], [10, 20]);
  });
  test('az első eredmény számít: ha a DM dob előbb, a telefonos kérés eltűnik, és az elkésett dobás nem írja felül; a másik játékosé él', () => {
    const [s] = add(lehelet()), p = lapos('p1', 'Aranka'), r = lapos('p2', 'Béla'); W.render(); kij(p, r);
    click(mentoG(s, 'Lehelet')); const id = A('SHEETS.p1.rollReq.id');
    stubRnd(3); act('mentoDobas', p); const dm = total(p).value;
    eq([A('SHEETS.p1.rollReq'), A('SHEETS.p2.rollReq.id')], [null, id]);
    valasz('p1', id, 25); eq(total(p).value, dm); has(allLog(), 'már volt eredménye');
    valasz('p2', id, '✗'); eq([total(r).value, resz(r)], ['✗', 'teljes']);
    click(mentoG(s, 'Lehelet')); ok(A('SHEETS.p1.rollReq')); act('mentoElvet'); eq([A('SHEETS.p1.rollReq'), A('SHEETS.p2.rollReq')], [null, null], 'elvetéskor nem marad kérés');
    click(mentoG(s, 'Lehelet')); stubRnd(10); act('mentoMind'); eq([A('SHEETS.p1.rollReq'), A('mentoVarok(mentodobas).length')], [null, 0]);
  });
  test('harapás mérge: a célzás-sávban külön mentő; kritnél csak a harapás kockája dupla; siker: fele; egy sebzés, egy koncentráció-mentő', () => {
    const [s] = add(harapo()), [p] = add(mk('Ork', {hp: {max: 60}})); p.conc = true; kij(p);
    stubRnd(20); click(`${tile(s)} .atk .roll.hit`); has($('#celzas').textContent, 'KRITIKUS TALÁLAT'); has($('#celzas .dobok').textContent, 'CON 11');
    kocka(s, 'Bite', '1d8+2', [3]); has(lastLog(), '2d8+2'); kocka(s, 'Bite', '2d8', [5]); hasNot(lastLog(), '4d8'); eq($('#celzasHp').value, '18');
    click('#celzas [data-act="celzasAlkalmaz"]'); eq(p.hp, 60); has(lastLog(), 'előbb a mentő kell');
    stubRnd(15); click('#celzas .dobok [data-mento]'); ok(sav().hidden, 'nem nyílik másik sáv'); eq([resz(p), $('#celzasHp').value], ['fele', '13']); has($('#celzas').textContent, '(10 helyett)');
    click('#celzas [data-act="mentoResz"]'); eq($('#celzasHp').value, '8'); click('#celzas [data-act="mentoResz"]'); eq($('#celzasHp').value, '18');
    click('#celzas [data-act="celzasAlkalmaz"]'); eq([p.hp, A('koncMentoi(S.enc.list[1])').length, A('celzas')], [42, 1, null]);
  });
  test('harapás mérge játékosnál: a telefonos dobás a célzás-sávba íródik; elvetéskor a kérés eltűnik', () => {
    const [s] = add(harapo()), p = lapos('p1', 'Aranka'); W.render(); kij(p);
    const tamad = () => { stubRnd(19); click(`${tile(s)} .atk .roll.hit`); click(mentoG(s, 'Bite')); };
    tamad(); kocka(s, 'Bite', '2d8', [4]); valasz('p1', A('SHEETS.p1.rollReq.id'), 11); eq([resz(p), $('#celzasHp').value], ['fele', '4']);
    tamad(); ok(A('SHEETS.p1.rollReq')); click('#celzas [data-act="celzasElvet"]'); eq(A('SHEETS.p1.rollReq'), null);
  });
  test('harapás mérge kézi számmal: a méreg nem olvad bele mentő nélkül, a telefonos siker felezi, és a beírt harapás nem vész el', () => {
    const [s] = add(harapo()), p = lapos('p1', 'Aranka'); W.render(); kij(p); const mezo = () => $('#celzasHp');
    stubRnd(15); click(`${tile(s)} .atk .roll.hit`); setVal(mezo(), '8', 'input'); kocka(s, 'Bite', '2d8', [5]); eq(mezo().value, '18');
    click('#celzas [data-act="celzasAlkalmaz"]'); eq(p.hp, 30, 'mentő nélkül nem sebez');
    click('#celzas [data-act="celzasFele"]'); eq(mezo().value, '18', 'mentő előtt a ½ nem felez'); has(lastLog(), 'előtt a mentő kell');
    click('#celzas .dobok [data-mento]'); valasz('p1', A('SHEETS.p1.rollReq.id'), 15); eq(mezo().value, '13');
    setVal(total(p), '3', 'input'); eq(mezo().value, '18'); kocka(s, 'Bite', '2d8', [2]); eq(mezo().value, '12', 'újradobva is megmarad a 8');
    setVal(mezo(), '7', 'input'); has($('#celzas').textContent, 'kézi szám'); click('#celzas [data-act="mentoDobas"]'); eq(mezo().value, '7', 'a beírt végösszeg nem változik');
    click('#celzas [data-act="celzasAlkalmaz"]'); eq(W.byId(p.cid).hp, 23);
  });
  test('célzás és mentő együtt: „Mégsem talált” visszavonja a kérést; más kijelölteknek csoportos mentő; a nem célzott támadás lezárja a csoportosat; csak a mentőről szóló kocka mentős', () => {
    const [s] = add(harapo()), p = lapos('p1', 'Aranka'), [o] = add(mk('Ork')); W.render(); kij(p);
    stubRnd(15); click(`${tile(s)} .atk .roll.hit`); click(mentoG(s, 'Bite')); ok(A('SHEETS.p1.rollReq'));
    click('#celzas [data-act="celzasAtvalt"]'); eq(A('SHEETS.p1.rollReq'), null); click('#celzas [data-act="celzasAtvalt"]');
    kij(o); click(mentoG(s, 'Bite')); eq([A('celzas'), A('mentodobas.celok.length'), A('mentodobas.gombok').map(g => g.expr)], [null, 2, ['2d8']]);
    click(`${tile(s)} .atk .roll.hit`); eq([sav().hidden, A('SHEETS.p1.rollReq')], [true, null]);
    const d = t => A('atkInfo')('Melee Weapon Attack: +5 to hit. Hit: 1d6 damage. DC 13 Strength saving throw or be pushed 10 ft. and prone. ' + t).dice.map(y => !!y.mentos);
    eq([d('On a charge it deals 2d6 fire damage.'), d('A creature takes 2d6 fire damage on a failed save.')], [[false, false], [false, true]]);
  });
  test('NPC varázslatsora a statblokkban: a mentő gombja a leírásból (DC, fele), és a sebzése a mentőhöz kötött', () => {
    A(`rulebook = ${JSON.stringify({version: 't', counts: {}, rb: {spells: [{n: 'Lightning Bolt', l: 3, sc: 'Evocation', tx: 'Each creature must make a Dexterity saving throw. A creature takes 8d6 lightning damage on a failed save, or half as much damage on a successful one.'}]}})}`);
    const [x] = add(mk('Mágus', {traits: [{name: 'Spellcasting', text: 'The mage is a 5th-level spellcaster (spell save DC 14, +6 to hit).\n3rd level (2 slots): Lightning Bolt'}]}));
    A(`selected = '${x.cid}'`); W.render(); const sor = $('#detail .csik[data-label="Lightning Bolt"]'), m = sor.querySelector('[data-mento]').dataset;
    eq([m.mento, m.dc, m.fele, sor.querySelector('[data-roll="8d6"]').dataset.mentos], ['dex', '14', '1', '1']);
  });
  test('figyelmeztetések (ellenállás, Magic Resistance, Evasion, bénult) és befecskendezés; a statblokkból is indul', () => {
    const [s] = add(lehelet({name: XSS})), [a] = add(mk(XSS + ' cél', {resist: XSS + ' fire', traits: [{name: 'Magic Resistance', text: 'x'}, {name: 'Evasion', text: 'x'}]})); a.cond.push({name: 'Paralyzed', rounds: null});
    kij(a); A(`selected = '${s.cid}'`); W.render(); stubRnd(5); click('#detail .csik[data-label="Lehelet"] [data-mento]');
    for (const x of ['Magic Resistance', 'Evasion', 'Paralyzed', 'ellenállás: <img']) has(sav().textContent, x);
    stubRnd(1); click('#detail .csik[data-label="Lehelet"] [data-roll="3d6"]'); eq(hp().value, '3'); assertNoXss();
  });
});

describe('Multiclass: DM-jelzés a naplóban (TERV-multiclass.md, 3. lépés)', () => {
  test('új osztály nem teljesülő feltétellel: ⚠ sor egyszer, a régi lap szerint; teljesülőnél, első betöltéskor és szabálykönyv nélkül nincs; gonosz név nem fut', async () => {
    const elotte = A('rulebook');
    try {
      A(`rulebook = ${JSON.stringify({version: 'v', counts: {}, rb: rbMc()})}`);
      const lap = (id, name, classes, int = 12) => ({...W.Sheet.norm({name, classes, abilities: {str: 14, int}}), id});
      const F3 = [{name: 'Fighter', level: 3}], FW = [{name: 'Fighter', level: 3}, {name: 'Wizard', level: 1}];
      const sorok = () => A('logLines').map(l => l.html).filter(h => h.includes('multiclass'));
      A(`onSheets(${JSON.stringify([lap('p1', XSS, FW), lap('p2', 'Béla', F3, 13)])})`);
      await new Promise(r => setTimeout(r, 20));
      eq(sorok(), [], 'első betöltéskor (nincs régi lap) nincs sor');
      // osztálycsere, készülő karakter (kezdő varázsló), törölt lap: nem multiclass
      const W1 = [{name: 'Wizard', level: 1}], nc = {newChar: {step: 'osztaly', target: 1, methods: ['array'], by: 'dm', at: '2026-11-11T10:00:00.000Z'}};
      const p12 = [lap('p1', XSS, FW), lap('p2', 'Béla', F3, 13)];
      A(`onSheets(${JSON.stringify([...p12, lap('p3', 'Csere', F3), {...lap('p4', 'Új', [{name: 'Fighter', level: 1}]), ...nc}, lap('p5', 'Törölt', F3)])})`);
      A(`onSheets(${JSON.stringify([...p12, lap('p3', 'Csere', [{name: 'Wizard', level: 3}]), {...lap('p4', 'Új', [{name: 'Fighter', level: 1}, ...W1]), ...nc},
        {...lap('p5', 'Törölt', FW), deleted: {at: '2026-11-11T10:00:00.000Z', by: 'a@x.hu', owner: 'a@x.hu', vis: 'party'}}])})`);
      await new Promise(r => setTimeout(r, 20));
      eq(sorok(), [], 'osztálycsere, készülő és törölt lap: nincs sor');
      A(`onSheets(${JSON.stringify([lap('p1', XSS, FW), lap('p2', 'Béla', F3, 13)])})`);
      A(`onSheets(${JSON.stringify([lap('p1', XSS, [...FW, {name: 'Bard', level: 1}]), lap('p2', 'Béla', FW, 13)])})`);
      await until(() => sorok().length, 2000, 'naplósor');
      await new Promise(r => setTimeout(r, 20));
      eq(sorok().length, 1, 'csak a nem teljesülő (p1: Bard – CHA 13 kell); p2 Wizardja INT 13-mal rendben');
      has(sorok()[0], 'Bard multiclass'); has(sorok()[0], 'CHA 13 kell (most 10)'); has(sorok()[0], 'Wizard miatt: INT 13 kell (most 12)');
      assertNoXss();
      A(`onSheets(${JSON.stringify([lap('p1', XSS, [...FW, {name: 'Bard', level: 2}]), lap('p2', 'Béla', FW, 13)])})`);
      await new Promise(r => setTimeout(r, 20));
      eq(sorok().length, 1, 'a következő szintnél nem ismétlődik');
      A('rulebook = null');
      A(`onSheets(${JSON.stringify([lap('p1', XSS, [...FW, {name: 'Bard', level: 2}, {name: 'Paladin', level: 1}])])})`);
      await new Promise(r => setTimeout(r, 20));
      eq(sorok().length, 1, 'szabálykönyv nélkül nincs sor');
    } finally { A(`rulebook = ${JSON.stringify(elotte)}`); }
  });
});

describe('Játékosok dobásai a DM naplójában', () => {
  const t = (perc, mp = 0) => `2026-11-06T18:${String(perc).padStart(2, '0')}:${String(mp).padStart(2, '0')}.000Z`;
  const lap = (id, name, rolls, extra = {}) => ({...W.Sheet.norm({name, classes: [{name: 'Rogue', level: 3}], rolls, ...extra}), id});
  test('betöltéskor az összes lapról a legutóbbi 15, időrendben (legújabb felül), a karakter nevével; utána csak az újak', () => {
    const a = Array.from({length: 10}, (_, i) => ({at: t(10 + i), label: 'A' + i, total: i, detail: 'x', nat: i === 9 ? 20 : 5}));
    const b = Array.from({length: 10}, (_, i) => ({at: t(10 + i, 30), label: 'B' + i, total: i, nat: i === 0 ? 1 : 0}));
    A(`onSheets(${JSON.stringify([lap('p1', 'Aranka', a.slice().reverse()), lap('p2', XSS, b.slice().reverse())])})`);
    const sorok = A('logLines').map(l => l.html);
    eq(sorok.length, 15);
    has(sorok[0], 'B9'); has(sorok[1], 'A9'); has(sorok[14], 'B2');
    has(sorok[1], '📱 Aranka'); has(sorok[1], 'KRITIKUS'); eq(A('logLines[1].cls'), 'crit');
    assertNoXss();
    // élőben: új dobás az egyik lapon; a régiek nem jönnek újra
    A(`onSheets(${JSON.stringify([lap('p1', 'Aranka', [{at: t(30), label: 'Perception', total: 14, detail: '[9] +5', nat: 9}, ...a.slice().reverse()]), lap('p2', XSS, b.slice().reverse())])})`);
    eq(A('logLines').length, 16);
    has(lastLog(), '📱 Aranka'); has(lastLog(), 'Perception'); has(lastLog(), '<b>14</b>'); has(lastLog(), '[9] +5');
    A(`onSheets(${JSON.stringify([lap('p1', 'Aranka', [{at: t(30), label: 'Perception', total: 14, detail: '[9] +5', nat: 9}]), lap('p2', XSS, [])])})`);
    eq(A('logLines').length, 16, 'változatlan dobásokra nincs új sor');
  });
  test('törölt lap dobása nem látszik; új dobás nélküli lapváltozásra nincs sor', () => {
    A(`onSheets(${JSON.stringify([lap('p1', 'Törölt', [{at: t(1), label: 'X', total: 1}], {deleted: {at: t(0), by: 'a@x.hu', owner: 'a@x.hu', vis: 'party'}}), lap('p2', 'Béla', [])])})`);
    eq(A('logLines').length, 0);
    A(`onSheets(${JSON.stringify([lap('p2', 'Béla', [], {hp: {max: 20, cur: 5}})])})`);
    hasNot(allLog(), '📱');
  });
  test('késő órájú második eszköz dobása is látszik (a tartalom azonosít, nem az időhatár); a mentés visszaállítása a mostani dobásokat megtartja', () => {
    A(`S.library.push(normCreature(${JSON.stringify({...pc('Aranka', 3), id: 'p1'})}))`);
    const most = {at: t(50), label: 'Stealth', total: 20, nat: 13};
    A(`onSheets(${JSON.stringify([lap('p1', 'Aranka', [most])])})`);
    eq(A('logLines').length, 1);
    A(`onSheets(${JSON.stringify([lap('p1', 'Aranka', [{at: t(40), label: 'Insight', total: 9, nat: 4}, most])])})`);
    eq(A('logLines').length, 2); has(lastLog(), 'Insight');
    A(`restoreSheets(${JSON.stringify([lap('p1', 'Aranka', [{at: t(1), label: 'Régi', total: 1}])])})`);
    eq(A('SHEETS.p1.rolls').map(r => r.label), ['Insight', 'Stealth'], 'a mentésből a régi dobások nem jönnek vissza');
  });
});

describe('Szintlépés-engedély a DM Screenben', () => {
  const lapos = (id, nev, extra = {}) => { A(`S.library.push(normCreature(${JSON.stringify({...pc(nev, 5), id, owner: 'a@x.hu'})}))`); W.createSheet(id, {name: nev, classes: [{name: 'Rogue', level: 5}], ...extra}); };
  test('Könyvtár: ⬆ +1 szint (többször is), ✕ vissza; csak lappal rendelkezőnél; felhőbe a levelUp megy; 20. szinten nincs', async () => {
    const f = makeFakeDb(); A('Tar').kapcsol(f.db);
    A(`S.library.push(normCreature(${JSON.stringify({...pc('Lap nélkül', 5), id: 'nl'})}))`);
    lapos('p1', 'Lapos');
    await A('doSave()');
    await until(() => f.store['sheets/p1'], 2000, 'a lap a felhőben');
    f.log.length = 0;
    W.openLib('lib');
    ok(!$('[data-lib="nl"] [data-act="libSzintAd"]'), 'lap nélkül nincs gomb');
    click('[data-lib="p1"] [data-act="libSzintAd"]');
    has($('[data-lib="p1"]').textContent, '6. szintre vár');
    eq(A('SHEETS.p1.levelUp.to'), 6);
    click('[data-lib="p1"] [data-act="libSzintAd"]');
    has($('[data-lib="p1"]').textContent, '7. szintre vár');
    await until(() => f.store['sheets/p1']?.levelUp?.to === 7, 2000, 'a felhőbe is');
    ok(f.log.some(l => l === 'update sheets/p1 levelUp'), f.log.join(';'));
    click('[data-lib="p1"] [data-act="libSzintVissza"]');
    eq(A('SHEETS.p1.levelUp.to'), 6);
    click('[data-lib="p1"] [data-act="libSzintVissza"]');
    eq(A('SHEETS.p1.levelUp'), null);
    ok(!$('[data-lib="p1"] [data-act="libSzintVissza"]'), 'nincs több visszavonás');
    await until(() => f.store['sheets/p1']?.levelUp === null, 2000, 'a felhőben is törölve');
    W.createSheet('p1', {name: 'Lapos', classes: [{name: 'Rogue', level: 20}]});
    W.filterLib(); ok($('[data-lib="p1"] [data-act="libSzintAd"]').disabled, '20. szinten tiltva');
    eq(A(`szintlepesAd('p1')`), false);
  });
  test('Csapat: egyenként és ⬆ Mindenki; régi közös fájl mellett nem ír; gonosz név nem fut', () => {
    lapos('p1', 'Egy'); lapos('p2', '<img src=x onerror=alert(1)>');
    W.openParty();
    click('[data-pcard="p1"] [data-act="partySzintAd"]');
    has($('[data-pcard="p1"]').textContent, '6. szintre vár');
    click('[data-act="partySzintMind"]');
    eq([A('SHEETS.p1.levelUp.to'), A('SHEETS.p2.levelUp.to')], [7, 6]);
    click('[data-pcard="p2"] [data-act="partySzintVissza"]');
    eq(A('SHEETS.p2.levelUp'), null);
    assertNoXss();
    A('VART_MODULOK.sheet += 100');
    try { eq([A(`szintlepesAd('p2')`), A(`szintlepesVissza('p1')`), A('SHEETS.p2.levelUp')], [false, false, null], 'régi közös fájl mellett nem ír'); } finally { A('VART_MODULOK.sheet -= 100'); }
  });
  test('törölt karakter: a játékos telefonjáról jön; a DM látja, a nyilvános rész lekerül, a csapatból kikerül; visszahozható; végleges törlés csak „Delete” beírásával', async () => {
    const f = makeFakeDb(); A('Tar').kapcsol(f.db);
    lapos('p1', 'Lapos');
    A(`S.library[0].share.vis = 'party'`);
    await A('doSave()');
    await until(() => f.store['characters/p1']?.owner === 'a@x.hu', 2000, 'közzétéve');
    const torles = {at: '2026-11-01T10:00:00.000Z', by: 'a@x.hu', owner: 'a@x.hu', vis: 'party'};
    A(`onSheets([{...SHEETS.p1, id: 'p1', owner: '', deleted: ${JSON.stringify(torles)}}])`);
    eq([A(`lapTorolt('p1')`), A('S.library[0].owner'), A('S.library[0].share.vis'), A(`lapAllapot('p1')`)], [true, '', 'dm', 'torolt']);
    await A('doSave()');
    await until(() => !f.store['characters/p1'], 2000, 'a nyilvános rész lekerül');
    eq(f.store['access/players'].emails, ['a@x.hu'], 'a gazda játékos marad');
    eq(A('partyMembers()').length, 0, 'a csapatban nincs');
    eq(A(`szintlepesAd('p1')`), false, 'szintlépés nem adható');
    W.openLib('lib');
    has($('[data-lib="p1"]').textContent, 'a@x.hu');
    ok(!$('[data-lib="p1"] [data-act="libSzintAd"]'), 'nincs szintlépés-gomb');
    // a DM hiába ad közben gazdát a szerkesztőben: visszahozás nélkül nem kerül vissza
    A(`S.library[0].owner = 'mas@x.hu'`); await A('doSave()');
    eq(A('S.library[0].owner'), '');
    ok(!f.log.some(l => l.startsWith('update sheets/p1') && l.includes('owner')), 'a lapra sem megy');
    // visszahozás: gazda, láthatóság, nyilvános rész
    click('[data-lib="p1"] [data-act="libVisszahoz"]');
    eq([A('SHEETS.p1.owner'), A('SHEETS.p1.deleted'), A('S.library[0].owner'), A('S.library[0].share.vis')], ['a@x.hu', null, 'a@x.hu', 'party']);
    await A('doSave()');
    await until(() => f.store['characters/p1']?.owner === 'a@x.hu' && f.store['sheets/p1'].owner === 'a@x.hu' && f.store['sheets/p1'].deleted === null, 2000, 'a felhőben is vissza');
    // ha a visszahozás után a könyvtár mentése elmaradt, a lap változásakor a gazda visszakerül
    A(`S.library[0].owner = ''; applySheet('p1')`); eq(A('S.library[0].owner'), 'a@x.hu');
    // a csapat módosítása nem dobja ki a törölt tagot; importálás törölt karakterre: visszahozza a gazdát és a láthatóságot
    A(`SHEETS.p1 = Sheet.norm({...SHEETS.p1, owner: '', deleted: ${JSON.stringify(torles)}}); applySheet('p1'); setPartyMember('p1', true); setPartyMember('uj', false)`);
    ok(A('S.settings.partyIds').includes('p1'), 'a törölt tag megmarad a listában');
    A(`importSheet(Sheet.norm({name: 'Lapos', owner: ''}), S.library[0])`);
    eq([A('SHEETS.p1.owner'), A('SHEETS.p1.deleted'), A('S.library[0].owner'), A('S.library[0].share.vis')], ['a@x.hu', null, 'a@x.hu', 'party']);
    A(`S.settings.partyIds = null`);
    await A('doSave()');
    // végleges törlés: mégse, rossz szó, „Delete”
    W.openLib('lib');
    const hist = 'sheets/p1/hist/2026-11-01';
    f.store[hist] = {reason: 'manual'};
    click('[data-lib="p1"] [data-act="libDel"]');
    eq(A('S.library.length'), 1, 'prompt mégse');
    let figy = ''; W.alert = m => { figy = m; };
    W.prompt = () => 'delete';
    click('[data-lib="p1"] [data-act="libDel"]');
    eq(A('S.library.length'), 1, 'kisbetűvel nem'); has(figy, 'nem töröltem');
    W.prompt = () => 'Delete';
    click('[data-lib="p1"] [data-act="libDel"]');
    eq(A('S.library.length'), 0);
    await A('doSave()');
    await until(() => !f.store['sheets/p1'] && !f.store['characters/p1'] && !f.store[hist] && !f.store['dmscreen_library/p1'], 2000, 'minden törlődik');
  });
  test('Sheet: a törlés mezői tisztítva; a backup visszaállítása és a letöltés nem hozza vissza a törlést; visszaimport után nincs törölve', () => {
    const H = W.Sheet;
    const s = H.norm({name: 'A', owner: 'A@x.hu', deleted: {at: 'x', by: '<b>', owner: '<img src=x>@x', vis: 'nem'}});
    eq(s.deleted, {at: '', by: '<b>', owner: '', vis: 'dm'});
    eq(H.norm({deleted: 'x'}).deleted, null);
    eq(H.torlesPatch({owner: 'a@x.hu'}, {by: 'a@x.hu', at: 'T', vis: 'party'}), {owner: '', deleted: {at: 'T', by: 'a@x.hu', owner: 'a@x.hu', vis: 'party'}});
    const torolt = H.norm({name: 'A', deleted: {owner: 'a@x.hu', vis: 'party'}});
    eq([H.exportLap(torolt).owner, H.exportLap(torolt).deleted], ['a@x.hu', null]);
    ok(!('deleted' in H.backupPatch(torolt, {sheet: H.norm({name: 'B'})}, null)), 'a backup nem hozza vissza a törölt karaktert');
    lapos('p1', 'Lapos', {deleted: {owner: 'a@x.hu', vis: 'party'}});
    eq(A('SHEETS.p1.deleted'), null, 'a createSheet (import) új, nem törölt lapot ír');
  });
  test('új játékos: az Új lény ablakban a Játékos típus rövid űrlapot ad; üres motoros lap jön létre e-maillel; e-mail nélkül is; hibás cím nem menthető', async () => {
    const f = makeFakeDb(); A('Tar').kapcsol(f.db);
    W.openLib('lib'); click('[data-act="newCreature"]');
    $('#edForm').elements.name.value = 'Valaki';
    setVal($('#edForm').elements.kind, 'pc');
    ok(!$('#edForm'), 'nem a teljes szerkesztő'); eq($('#njForm').elements.name.value, 'Valaki', 'a név átjön');
    click('[data-act="ujJatekosVissza"]'); ok($('#edForm'), 'másik típus');
    setVal($('#edForm').elements.kind, 'npc'); ok($('#edForm'), 'NPC-nél marad a szerkesztő');
    setVal($('#edForm').elements.kind, 'pc');
    const fm = $('#njForm');
    let msg = ''; W.alert = m => msg = m;
    fm.elements.owner.value = 'rossz cím';
    click('[data-act="ujJatekosMent"]'); has(msg, 'nem érvényes'); ok($('#njForm'), 'nyitva maradt');
    fm.elements.owner.value = 'Jatekos@X.hu'; fm.elements.target.value = '3'; fm.elements.name.value = '<img src=x onerror=alert(1)>';
    fm.elements.m_roll.checked = false;
    eq(fm.elements.equip.value, 'any', 'kezdő felszerelés: alapból a játékos dönt'); fm.elements.equip.value = 'pack';
    click('[data-act="ujJatekosMent"]');
    const c = A('S.library').at(-1), s = A(`SHEETS['${c.id}']`);
    eq(s.newChar.equip, 'pack', 'a DM beállítása a lapra');
    eq([c.kind, c.owner, c.share.vis, s.owner, s.auto, s.build.levels, s.newChar.target, s.newChar.methods, s.levelUp.to], ['pc', 'jatekos@x.hu', 'party', 'jatekos@x.hu', true, [], 3, ['array', 'buy', 'manual'], 3]);
    eq(A(`lapAllapot('${c.id}')`), 'keszul');
    eq(A(`szintlepesAllas('${c.id}')`), null, 'készülő lapra nincs engedélyadás');
    W.openLib('lib'); click('[data-act="addAllPcs"]');
    eq(A('S.enc.list').length, 0, 'készülő lap nem megy harcba az „Összes játékos” gombbal');
    await A('doSave()');
    await until(() => f.store['sheets/' + c.id]?.newChar && f.store['access/players']?.emails.includes('jatekos@x.hu'), 2000, 'a felhőben');
    W.openLib('lib'); eq($(`[data-lib="${c.id}"] [data-lapjel]`).dataset.lapjel, 'keszul');
    assertNoXss();
    // e-mail és név nélkül; a sorban a tisztító stabil
    click('[data-act="newCreature"]'); setVal($('#edForm').elements.kind, 'pc');
    eq($('#njForm').elements.name.value, '', 'az alapnév nem jön át');
    click('[data-act="ujJatekosMent"]');
    const d = A('S.library').at(-1);
    eq([d.name, d.owner, A(`SHEETS['${d.id}'].owner`), A(`SHEETS['${d.id}'].levelUp`)], ['Új karakter', null, '', null]);
    const H = W.Sheet, x = H.norm({newChar: {step: '<x>', target: 99, methods: ['x', 'roll'], method: 'buy', rolls: [99, 1, 10, 10, 10, 10], pick: {str: 9, bad: 1}}});
    eq([x.newChar.step, x.newChar.target, x.newChar.methods, x.newChar.method, x.newChar.rolls, x.newChar.pick], ['alap', 20, ['roll'], '', [18, 3, 10, 10, 10, 10], {str: 5}]);
    eq(JSON.parse(JSON.stringify(H.norm(x))), JSON.parse(JSON.stringify(x)), 'még egyszer tisztítva nem változik');
    eq(H.norm({newChar: 'x'}).newChar, null);
    eq(H.exportLap(s).newChar, null);
    ok(!('newChar' in H.backupPatch(H.norm(s), {sheet: H.norm(s)}, null)), 'a backup nem indítja újra a varázslót');
  });
  test('véletlen build az Új játékos ablakból: szabálykönyv nélkül szól; előnézet, 🎲 Újra a megadottakkal; kész, motoros lap backuppal; változott beállítás, hibás bemenet, Vissza, Mégse', async () => {
    const f = makeFakeDb(); A('Tar').kapcsol(f.db);
    let msg = ''; W.alert = m => msg = m;
    A('rulebook = null');
    W.openLib('lib'); click('[data-act="newCreature"]'); setVal($('#edForm').elements.kind, 'pc');
    click('[data-act="vbNyit"]'); await until(() => msg, 2000, 'szól, hogy nincs szabálykönyv');
    has(msg, 'szabálykönyv'); ok(!$('#vbForm'), 'szabálykönyv nélkül nem nyílik meg');
    // az előző teszt Létrehozása után késleltetve nyíló Könyvtár ne zavarjon bele: újra az Új játékos ablak
    W.openLib('lib'); click('[data-act="newCreature"]'); setVal($('#edForm').elements.kind, 'pc');
    try {
      A(`rulebook = ${JSON.stringify({version: 'v', counts: {}, rb: rbMc()})}`);
      const nj = $('#njForm'); nj.elements.name.value = '<img src=x onerror=alert(1)>'; nj.elements.owner.value = 'Jatekos@X.hu'; nj.elements.target.value = '5';
      click('[data-act="vbNyit"]'); await until(() => $('#vbForm'), 2000, 'a véletlen build ablaka');
      const fm = $('#vbForm');
      eq([fm.elements.name.value, fm.elements.owner.value, fm.elements.szint.value], ['<img src=x onerror=alert(1)>', 'jatekos@x.hu', '5'], 'az Új játékos adatai átjönnek');
      ok($('[data-act="vbLetrehoz"]').disabled, 'generálás előtt nem hozható létre');
      setVal(fm.elements.faj, 'Dwarf|PHB');
      ok([...fm.elements.alfaj.options].some(o => o.value === 'Hill|PHB'), 'a faj alfajai a listában');
      setVal(fm.elements.osztaly, 'Wizard');
      ok([...fm.elements.alosztaly.options].some(o => o.value === 'Bladesinging|TCE'), 'az osztály alosztályai a listában');
      click('[data-act="vbGeneral"]');
      has($('#vbElonezet').textContent, 'Wizard 5'); has($('#vbElonezet').textContent, 'Dwarf');
      ok(!$('[data-act="vbLetrehoz"]').disabled, 'generálás után létrehozható');
      click('[data-act="vbGeneral"]'); has($('#vbElonezet').textContent, 'Wizard 5', '🎲 Újra: a megadott osztály marad');
      eq($('[data-act="vbGeneral"]').textContent, '🎲 Újra');
      assertNoXss();
      // a generáló mező változása után újra kell generálni (a név nem számít)
      setVal(fm.elements.szint, '6');
      ok($('[data-act="vbLetrehoz"]').disabled, 'a szint változása után nem hozható létre');
      click('[data-act="vbGeneral"]'); has($('#vbElonezet').textContent, 'Wizard 6');
      setVal(fm.elements.name, '<img src=x onerror=alert(1)>', 'input');
      const n0 = A('S.library').length;
      click('[data-act="vbLetrehoz"]');
      eq(A('S.library').length, n0 + 1, 'egy új lény');
      await until(() => $('#libRows'), 2000, 'utána a Könyvtár nyílik');
      const c = A('S.library').at(-1), s = A(`SHEETS['${c.id}']`);
      eq([c.kind, c.name, c.owner, s.owner, s.auto, s.newChar, s.levelUp, W.Sheet.level(s), s.build.levels[0].c, s.build.race],
        ['pc', '<img src=x onerror=alert(1)>', 'jatekos@x.hu', 'jatekos@x.hu', true, null, null, 6, 'Wizard', 'Dwarf|PHB']);
      eq(A(`lapAllapot('${c.id}')`), 'motoros', 'kész, motoros lap (nem „készül”)');
      ok(c.hp.max > 6 && c.hp.max === s.hp.max, 'a könyvtári lény a lapról kapja a HP-t');
      await A('doSave()');
      await until(() => f.store['sheets/' + c.id] && Object.keys(f.store).some(k => k.startsWith('sheets/' + c.id + '/')), 2000, 'a lap és a kezdőállapot (backup) a felhőben');
      W.openLib('lib'); assertNoXss();
      // hibás bemenet: az előnézet szól, nem hozható létre
      click('[data-act="newCreature"]'); setVal($('#edForm').elements.kind, 'pc');
      click('[data-act="vbNyit"]'); await until(() => $('#vbForm'), 2000, 'az ablak (hibás bemenet)');
      $('#vbForm').elements.szint.value = '4'; setVal($('#vbForm').elements.osztaly, 'Wizard'); setVal($('#vbForm').elements.osztaly2, 'Wizard'); click('[data-act="vbGeneral"]');
      has($('#vbElonezet').textContent, 'ugyanaz'); ok($('[data-act="vbLetrehoz"]').disabled);
      // Vissza: az Új játékos űrlap a beírt adatokkal; Mégse: nincs új lény
      $('#vbForm').elements.owner.value = 'masik@x.hu';
      click('[data-act="vbVissza"]'); ok($('#njForm'), 'vissza az Új játékos űrlapra'); eq($('#njForm').elements.owner.value, 'masik@x.hu');
      // a Kész build ablakban nem szereplő beállítások (képesség-módszer, felszerelés) is megmaradnak
      $('#njForm').elements.m_roll.checked = false; $('#njForm').elements.equip.value = 'gold';
      click('[data-act="vbNyit"]'); await until(() => $('#vbForm'), 2000, 'az ablak (módszerek)'); click('[data-act="vbVissza"]');
      eq([$('#njForm').elements.m_roll.checked, $('#njForm').elements.m_array.checked, $('#njForm').elements.equip.value], [false, true, 'gold']);
      const n1 = A('S.library').length;
      click('[data-act="vbNyit"]'); await until(() => $('#vbForm'), 2000, 'az ablak (Mégse) ' + msg); click('[data-act="vbGeneral"]'); click('[data-act="edCancel"]');
      eq(A('S.library').length, n1, 'Mégse után nincs új lény');
    } finally { A('rulebook = null'); }
  });
  test('átállítás-jelvény a Könyvtárban és a Csapatnál: nincs lap, kézi, motoros, eltérő szintek', () => {
    A(`S.library.push(normCreature(${JSON.stringify({...pc('Lap nélkül', 5), id: 'nl'})}))`);
    lapos('k1', 'Kézi');
    lapos('m1', 'Motoros', {auto: true, build: {levels: [{c: 'Rogue'}, {c: 'Rogue'}, {c: 'Rogue'}, {c: 'Rogue'}, {c: 'Rogue'}]}});
    lapos('e1', 'Eltérő', {auto: true, build: {levels: [{c: 'Rogue'}]}});
    eq(['nl', 'k1', 'm1', 'e1'].map(id => A(`lapAllapot('${id}')`)), ['nincs', 'kezi', 'motoros', 'elter']);
    W.openLib('lib');
    const jel = id => $(`[data-lib="${id}"] [data-lapjel]`);
    eq(['nl', 'k1', 'm1', 'e1'].map(id => jel(id).dataset.lapjel), ['nincs', 'kezi', 'motoros', 'elter']);
    has(jel('k1').textContent, 'kézi');
    A(`S.library.push(normCreature(${JSON.stringify(mk('Goblin', {id: 'g1'}))}))`);
    W.filterLib(); ok(!$('[data-lib="g1"] [data-lapjel]'), 'szörnynél nincs jelvény');
    W.openParty();
    eq($('[data-pcard="k1"] [data-lapjel]').dataset.lapjel, 'kezi');
    eq($('[data-pcard="m1"] [data-lapjel]').dataset.lapjel, 'motoros');
  });
  test('előzmények: csak a legfrissebb 3 marad az engedély adásakor és induláskor; lap törlésekor mind törlődik; hiba nem akasztja meg', async () => {
    const f = makeFakeDb(); A('Tar').kapcsol(f.db);
    lapos('p1', 'Lapos');
    for (let i = 10; i < 35; i++) f.store[`sheets/p1/hist/2026-11-${i}`] = {reason: 'levelup'};
    A(`szintlepesAd('p1')`);
    await until(() => Object.keys(f.store).filter(k => k.includes('/hist/')).length === 3, 2000, 'takarítás');
    ok(f.store['sheets/p1/hist/2026-11-34'] && !f.store['sheets/p1/hist/2026-11-31'], 'a régiek mentek');
    for (let i = 10; i < 15; i++) f.store[`sheets/p1/hist/2026-11-${i}`] = {reason: 'manual'};
    // régi közös fájl mellett semmit nem töröl (a Sheet.HIST_MAX hiánya nem törölheti az összeset)
    A('VART_MODULOK.sheet += 100');
    try { A('elozmenyekTakarit()'); await wait(50); } finally { A('VART_MODULOK.sheet -= 100'); }
    await A(`elozmenyTakarit('p1', NaN)`);
    eq(Object.keys(f.store).filter(k => k.includes('/hist/')).length, 8, 'nem törölt');
    A('elozmenyekTakarit()');
    await until(() => Object.keys(f.store).filter(k => k.includes('/hist/')).length === 3, 2000, 'induláskor is');
    A(`sheetOps.del.add('p1'); doSave()`);
    await until(() => !Object.keys(f.store).some(k => k.startsWith('sheets/p1')), 2000, 'lappal együtt');
    const hibas = {...f.db, list: async () => { throw new Error('tilos'); }};
    A('Tar').kapcsol(hibas);
    await A(`elozmenyTakarit('p1')`);
  });
});

describe('Varázslat sora: mentő, cantrip-kocka, darab, sebzésbónusz (sheet.js)', () => {
  // szintetikus szövegek (nem a PHB-é), csak a felismert minták
  const TUZ = 'Make a ranged spell attack. Hit: 1d10 fire damage. Grows when you reach 5th level (2d10), 11th level (3d10), and 17th level (4d10).';
  const EB = 'Make a ranged spell attack. Hit: 1d10 force damage. More: two beams at 5th level, three beams at 11th level, and four beams at 17th level.';
  test('mentő a szövegből; cantrip-kocka és darabszám a karakterszinten', () => {
    const H = W.Sheet;
    eq(['must make a Constitution saving throw', 'a Wisdom saving throw or', 'STRENGTH SAVING THROW', 'no save here', '', null].map(H.spellSave), ['con', 'wis', 'str', '', '', '']);
    // nem a célpont mentője: előny / jártasság mentőkre (többes szám), fix DC (a varázsló saját mentője); utána a valódi mentő megtalálható
    eq(['advantage on Dexterity saving throws', 'make a DC 15 Intelligence saving throw', 'proficiency in Constitution saving throws; later a DC 15 Constitution saving throw',
      'on a failed DC 12 Wisdom saving throw you take damage; the target makes a Strength saving throw'].map(H.spellSave), ['', '', '', 'str']);
    eq([1, 4, 5, 10, 11, 16, 17, 20].map(l => H.cantripKocka(TUZ, l)), ['', '', '2d10', '2d10', '3d10', '3d10', '4d10', '4d10']);
    eq([4, 5, 11, 17].map(l => H.cantripKocka(EB, l)), ['', '', '', '']);
    eq([1, 4, 5, 11, 17, 20].map(l => H.cantripDarab(EB, l)), [1, 1, 2, 3, 4, 4]);
    eq([H.cantripDarab(TUZ, 17), H.cantripDarab('', 20), H.cantripKocka(undefined, 20)], [1, 1, '']);
  });
  test('Agonizing Blast: +CHA az Eldritch Blasthoz (kézi és szabálymotoros lapon is, a jellemzők neve szerint); más varázslat nem kap', () => {
    const H = W.Sheet, lap = (cha, ...f) => H.norm({abilities: {cha}, features: f.map(name => ({name, text: ''}))});
    const bon = (s, name) => H.spellBonuszok(s, {name, level: 0}, {tx: '1d10 force damage'});
    eq(bon(lap(16, 'Agonizing Blast'), 'Eldritch Blast'), [{v: 3, src: 'Agonizing Blast'}]);
    eq(bon(lap(8, 'Eldritch Invocations: Agonizing Blast'), ' eldritch blast '), [{v: -1, src: 'Agonizing Blast'}]);
    eq([bon(lap(16), 'Eldritch Blast'), bon(lap(16, 'Agonizing Blast'), 'Fire Bolt'), bon(lap(16, 'Agonizing Blastless'), 'Eldritch Blast')], [[], [], []]);
    // szabálymotoros lapon az Invocation-választásból és az Eldritch Adept featből
    const rb = rbVarazs();
    rb.feats.push({n: 'Eldritch Adept', s: 'TCE', fx: W.featOptFx({optionalfeatureProgression: [{name: 'Eldritch Invocations', featureType: ['EI'], progression: {'*': 1}}]})});
    for (const ch of [{'Warlock:opt:Eldritch Invocations': ['Agonizing Blast|PHB']}, {'Fighter:4:asi': {feat: 'Eldritch Adept|TCE'}, 'feat:Eldritch Adept|TCE:opt': ['Agonizing Blast|PHB']}]) {
      const s = mkS({base: {cha: 16}, levels: ch['Fighter:4:asi'] ? lv('Fighter', 4) : lv('Warlock', 2), ch});
      const m = H.norm({...s, ...H.materialize(s, H.calc(s, rb))});
      eq(H.spellBonuszok(m, {name: 'Eldritch Blast', level: 0}, {tx: '1d10 force damage'}).map(b => b.v), [3], Object.keys(ch)[0]);
    }
  });
  test('skill-leírás: mind a 18 skillhez van saját magyar leírás (2. lépés)', () => {
    const H = W.Sheet;
    eq(Object.keys(H.SKILL_INFO).sort(), Object.keys(H.SKILLS).sort());
    ok(Object.values(H.SKILL_INFO).every(t => typeof t === 'string' && t.length >= 60 && !/[<>]/.test(t)), 'nem üres, nincs benne HTML');
  });
  test('a varázslat osztályának DC-je és attackje (multiclass); osztály nélkül az elsőé', () => {
    const H = W.Sheet, s = {auto: true, cache: {spells: [{cls: 'Cleric', dc: 14, atk: 6}, {cls: 'Wizard', dc: 15, atk: 7}]}};
    eq([H.spellCastOf(s, {cls: 'Wizard'}).dc, H.spellCastOf(s, {cls: ''}).dc, H.spellCastOf(s, {cls: 'Bard'}).dc], [15, 14, 14]);
    eq(H.spellCastOf(H.norm({}), {cls: ''}), null);
  });
});
// ======================================================================
describe('Lap ↔ DM Screen: a két nézet egyezése (2026-12-24)', () => {
  // NPC lapja (gazda nélkül) és könyvtári lénye; a lap változását a change() hozza, mint a telefonról
  const npcLoad = async (lap = {}, kind = 'npc', extra = {}) => {
    const f = makeFakeDb({...emptyState(), 'dmscreen_library/p1': pc('Őr', 3, {id: 'p1', kind, hp: {max: 24}}), 'sheets/p1': sheetDoc({owner: kind === 'pc' ? 'a@x.hu' : '', ...lap}), ...extra});
    await W.DMApp.setAuth({status: 'signedIn', email: 'dm@x.hu', db: f.db}); await mentve();
    return f;
  };
  const change = async (f, patch) => { Object.assign(f.store['sheets/p1'], patch); f.emit('sheets'); await mentve(); };
  const lib = () => A('S.library[0]'), lap = f => f.store['sheets/p1'];
  const conds = x => x.cond.map(k => k.name);
  const harcba = () => { const [x] = W.addToEncounter(lib(), 1); W.render(); return x; };
  const sor = x => `.tile[data-cid="${x.cid}"]`;

  test('egyetlen lapos NPC: HP, temp, koncentráció, állapot kétirányú; a lapról jövő 0 HP halott, a gyógyulás feléleszti', async () => {
    const f = await npcLoad({hp: {max: 24, cur: 20, temp: 2}, conditions: ['Prone']});
    const x = harcba();
    eq([x.hp, x.temp, conds(x), x.dead], [20, 2, ['Prone'], false], 'a lap állásával jön');
    W.damage(x, 7); x.cond.push({name: 'Poisoned', rounds: null}); W.save(); await mentve();
    eq([lap(f).hp, lap(f).conditions, lib().hp.cur], [{max: 24, cur: 15, temp: 0}, ['Prone', 'Poisoned'], 15], 'a harcból a lapra');
    await change(f, {hp: {max: 24, cur: 0, temp: 0}, conditions: []});
    eq([list()[0].hp, conds(list()[0]), list()[0].dead], [0, [], true]);
    await change(f, {hp: {max: 24, cur: 9, temp: 0}});
    eq([list()[0].hp, list()[0].dead], [9, false]);
    list()[0].dead = true;
    await change(f, {ac: 15});
    eq(list()[0].dead, true, 'a kézzel jelölt 💀 egy másik mező változásától megmarad');
  });
  test('két példány: egyik irányban sem megy az állás, a statblokk frissül; ha egy marad, a harcbeli állása megy a lapra (újratöltés után is)', async () => {
    for (const melyik of ['eredeti', 'masolat', 'ujratoltve']) {
      fresh();
      const f = await npcLoad({hp: {max: 24, cur: 20, temp: 0}});
      const x = harcba(); W.save(); await mentve();
      W.addToEncounter({...x.c, id: 'p1'}, 1); W.save(); await mentve();
      const [a, b] = list();
      eq([a.hp, b.hp], [20, 20], 'a másolat is a lap állásával indul');
      W.damage(a, 5); b.cond.push({name: 'Prone', rounds: null}); b.conc = true; W.save(); await mentve();
      eq([lap(f).hp.cur, lap(f).conditions ?? [], lap(f).concentration || ''], [20, [], ''], 'a lapra nem megy');
      await change(f, {hp: {max: 24, cur: 3, temp: 4}, ac: 18, conditions: ['Stunned']});
      eq(list().map(y => [y.hp, y.temp, y.c.ac, conds(y), y.conc]), [[15, 0, 18, [], false], [20, 0, 18, ['Prone'], true]], 'az állás saját, a statblokk a lapról');
      if (melyik === 'ujratoltve') { A('cshadow = {}'); f.emit('sheets'); W.save(); await mentve(); }  // mint újratöltés után: nincs meg, melyik volt az eredeti
      const marad = melyik === 'masolat' ? list()[1] : list()[0];
      A(`S.enc.list = S.enc.list.filter(y => y.cid === ${JSON.stringify(marad.cid)}); save()`); await mentve();
      const [hp, cond] = melyik === 'masolat' ? [20, ['Prone']] : [15, []];
      eq([list()[0].hp, conds(list()[0]), lap(f).hp.cur, lap(f).hp.temp, lap(f).conditions], [hp, cond, hp, 0, cond], melyik);
    }
  });
  test('véletlenül két példány (2×, ⎘), az egyik törölve: a lap állása érintetlen marad', async () => {
    const f = await npcLoad({hp: {max: 24, cur: 9, temp: 5}, conditions: ['Mage Armor', 'Bless'], concentration: 'Bless'});
    const all = () => [lap(f).hp, lap(f).conditions, lap(f).concentration], elotte = structuredClone(all());
    A('S.settings.rollHp = true; S.library[0].hp.formula = "20d20"');
    W.addToEncounter(lib(), 2); W.save(); await mentve();
    A('S.enc.list.shift(); save()'); await mentve(); eq(all(), elotte, '2×');
    W.addToEncounter({...list()[0].c, id: 'p1'}, 1); W.save(); await mentve();
    A('S.enc.list.shift(); save()'); await mentve(); eq(all(), elotte, 'másolat, az eredeti törölve');
  });
  test('a DM által fel- és levett hatás után a csempe és a könyvtár AC-ja is frissül (Shield of Faith; 0 HP-n lekerül)', async () => {
    const f = await npcLoad({ac: 14, concentration: 'Shield of Faith'}, 'pc');
    const x = harcba(); x.cond.push({name: 'Shield of Faith', rounds: null}); W.save(); await mentve();
    eq([list()[0].c.ac, lib().ac, lap(f).ac], [16, 16, 14]);
    W.damage(list()[0], 99); W.save(); await mentve();
    eq([list()[0].c.ac, lib().ac, lap(f).ac, conds(list()[0])], [14, 14, 14, []]);
  });
  test('📚 mentés a könyvtárba lapos NPC-nél: egyetlen példány HP-ja a lapra megy, több példánynál a lap HP-ja marad', async () => {
    const f = await npcLoad({hp: {max: 24, cur: 20, temp: 0}});
    const x = harcba(), ment = async cid => {
      A(`selected = ${JSON.stringify(cid)}`); W.oldalNezetAllit('statblokk'); W.render();
      try { A('tovabbiakNyitva = true'); W.render(); click('#detail [data-act="saveToLib"]'); await mentve(); } finally { W.oldalNezetAllit('lap'); W.eval('selected = null'); }
    };
    W.damage(x, 8); await ment(x.cid);
    eq([lap(f).hp.cur, lap(f).hp.max, lib().hp.cur], [12, 24, 12]);
    W.addToEncounter({...x.c, id: 'p1'}, 1); W.damage(list()[1], 9); await ment(list()[1].cid);
    eq([lap(f).hp.cur, lap(f).hp.max, list().map(y => y.hp)], [12, 24, [12, 3]]);
  });
  test('mentett encounter: az egyetlen lapos NPC a lap HP-jával jön (a mentett HP nem írja felül); dobott HP sem megy a lapra', async () => {
    const f = await npcLoad({hp: {max: 24, cur: 20, temp: 0}});
    const x = harcba(); x.init = 12; W.save(); await mentve();
    A(`encounterMentese('Les')`); A('S.enc.list = []; save()'); await mentve();
    await change(f, {hp: {max: 30, cur: 11, temp: 0}});
    A('S.settings.rollHp = true; S.library[0].hp.formula = "20d20"; encounterBetoltese(S.saved[0])'); await mentve();
    eq([list()[0].hp, list()[0].c.hp.max, list()[0].init, lap(f).hp], [11, 30, 12, {max: 30, cur: 11, temp: 0}]);
  });
  test('a harci vezérlőben átírt AC és max HP a lapra és a könyvtárba megy (hatásnál az alapérték; motoros lapon felülírás)', async () => {
    const auto = {auto: true, build: {levels: [], spells: {}}, cache: {}};
    const f = await npcLoad({...auto, ac: 14, conditions: ['Shield of Faith'], concentration: 'Shield of Faith', hp: {max: 24, cur: 24, temp: 0}}, 'pc');
    const x = harcba(); W.save(); await mentve();
    A(`selected = ${JSON.stringify(x.cid)}`); W.oldalNezetAllit('statblokk'); W.render();
    try {
      setVal('#detail [data-f="ac"]', '20'); await mentve();
      eq([lap(f).ac, lap(f).ov?.ac, lib().ac, list()[0].c.ac], [18, 18, 20, 20]);
      click('#detail [data-act="tovabbiak"]'); setVal('#detail [data-f="max"]', '15'); await mentve();
      eq([lap(f).hp.max, lap(f).hp.cur, lap(f).ov?.hpMax, lib().hp.max, list()[0].hp], [15, 15, 15, 15, 15]);
    } finally { W.oldalNezetAllit('lap'); W.eval('selected = null'); }
  });
  test('a DM Screenen 0 HP-ról felgyógyulva a lap halálmentői nullázódnak', async () => {
    const f = await npcLoad({hp: {max: 24, cur: 0, temp: 0}, deathSaves: {ok: 1, fail: 2}}, 'pc');
    const x = harcba(); W.heal(x, 5); W.save(); await mentve();
    eq([lap(f).hp.cur, lap(f).deathSaves], [5, {ok: 0, fail: 0}]);
  });
  test('0 HP-n és cselekvésképtelen állapotban a koncentráció megszakad (sebzés, HP átírása, állapot felvétele); 0 HP-n nincs koncentráció-mentő sor; a lapon a hatás is lekerül', async () => {
    const [g] = add(mk('Ogre', {hp: {max: 20}})), [h] = add(mk('Ork', {hp: {max: 20}})), [o] = add(mk('Ogre mage', {hp: {max: 20}}));
    g.conc = h.conc = o.conc = true;
    W.damage(g, 50); eq(g.conc, false); has(allLog(), 'koncentráció megszakadt'); hasNot(allLog(), 'koncentráció mentő');
    A(`selected = ${JSON.stringify(h.cid)}`); W.render();
    setVal('#detail [data-f="hp"]', '0'); eq(h.conc, false);
    A(`selected = ${JSON.stringify(o.cid)}`); W.render();
    click('#detail [data-act="tovabbiak"]'); $('#condSel').value = 'Stunned'; click('#detail [data-act="addCond"]'); eq(o.conc, false);
    fresh();
    const f = await npcLoad({concentration: 'Bless', conditions: ['Bless', 'Prone']}, 'pc');
    const x = harcba(); W.damage(x, 99); W.save(); await mentve();
    eq([lap(f).concentration, lap(f).conditions, conds(list()[0]), list()[0].conc], ['', ['Prone'], ['Prone'], false]);
  });
  test('visszavonás lapos karakternél: a koncentráció a varázslat nevével és a hatással együtt jön vissza a lapra; a telefonon közben átírt HP marad', async () => {
    const f = await npcLoad({hp: {max: 24, cur: 20, temp: 0}, concentration: 'Bless', conditions: ['Bless', 'Prone']}, 'pc');
    const x = harcba(); W.save(); await mentve(); W.render();
    const seb = v => { $('.tile .hpin').value = v; click('.tile [data-act="dmg"]'); };
    seb('99'); await mentve(); eq([lap(f).hp.cur, lap(f).concentration], [0, '']);
    click('#undoBtn'); await mentve();
    eq([lap(f).hp.cur, lap(f).concentration, lap(f).conditions.slice().sort()], [20, 'Bless', ['Bless', 'Prone']]);
    seb('5'); await mentve(); await change(f, {hp: {max: 24, cur: 9, temp: 0}});
    click('#undoBtn'); await mentve(); eq([lap(f).hp.cur, list()[0].hp], [9, 9]); has(lastLog(), 'máshonnan');
  });
  test('visszavonás: a telefonon közben felvett állapotot és új koncentrációt nem írja felül a lapon', async () => {
    const f = await npcLoad({hp: {max: 24, cur: 20, temp: 0}, concentration: 'Bless', conditions: ['Bless']}, 'pc');
    harcba(); W.save(); await mentve(); W.render();
    const seb = v => { $('.tile .hpin').value = v; click('.tile [data-act="dmg"]'); };
    seb('99'); await mentve(); await change(f, {conditions: ['Prone']});
    click('#undoBtn'); await mentve(); eq([lap(f).concentration, lap(f).conditions.slice().sort()], ['Bless', ['Bless', 'Prone']], 'a Prone marad, a Bless visszajön');
    const x = list()[0]; x.cond[0].rounds = 5; W.lep(1); eq(x.cond[0].rounds, 4); W.eval('visszaLepesek().length = 0');
    seb('99'); await mentve(); await change(f, {hp: {max: 24, cur: 5, temp: 0}, concentration: 'Haste', conditions: ['Haste']});
    click('#undoBtn'); await mentve(); eq([lap(f).concentration, lap(f).conditions, lap(f).hp.cur], ['Haste', ['Haste'], 5]);
  });
  test('visszavonás: több példányos lapos NPC mindegyike a saját HP-jával jön vissza', async () => {
    const f = await npcLoad({hp: {max: 24, cur: 24, temp: 0}}); harcba(); harcba(); const [a, b] = list(); a.hp = 10; b.hp = 3; W.save(); await mentve(); W.render();
    click('[data-act="newFight"]'); eq(list().length, 0); await mentve(); click('#undoBtn'); await mentve(); eq([list().map(x => x.hp), lap(f).hp.cur], [[10, 3], 24]);
  });
  test('visszavonás: az átírt AC a motoros lapon nem hagy felülírást; a korábbi felülírás marad', async () => {
    const f = await npcLoad({auto: true, build: {levels: [], spells: {}}, cache: {}, ac: 14, ov: {hpMax: 24}, hp: {max: 24, cur: 24, temp: 0}}, 'pc');
    const x = harcba(); W.save(); await mentve(); A(`selected = ${JSON.stringify(x.cid)}`); W.render();
    setVal('#detail [data-f="ac"]', '18'); await mentve(); eq([lap(f).ac, lap(f).ov.ac], [18, 18]);
    click('#undoBtn'); await mentve(); eq([lap(f).ac, lap(f).ov], [14, {hpMax: 24}]);
    // két gyors módosítás a mentés előtt, egy visszavonás: az első módosítás felülírása marad
    setVal('#detail [data-f="ac"]', '15'); setVal('#detail [data-f="ac"]', '16'); await mentve(); click('#undoBtn'); await mentve(); eq([lap(f).ac, lap(f).ov.ac], [15, 15]);
    click('#undoBtn'); await mentve(); eq(lap(f).ov, {hpMax: 24}); W.eval('selected = null');
  });
  test('visszavonás: két gyors visszavonás (AC, max HP) után a motoros lapon egyik felülírás sem marad', async () => {
    const f = await npcLoad({auto: true, build: {levels: [], spells: {}}, cache: {}, ac: 14, hp: {max: 24, cur: 24, temp: 0}}, 'pc');
    const x = harcba(); W.save(); await mentve(); A(`selected = ${JSON.stringify(x.cid)}; tovabbiakNyitva = true`); W.render();
    setVal('#detail [data-f="ac"]', '18'); await mentve(); setVal('#detail [data-f="max"]', '30'); await mentve(); eq(lap(f).ov, {ac: 18, hpMax: 30});
    click('#undoBtn'); click('#undoBtn'); await mentve(); eq([lap(f).ac, lap(f).hp.max, lap(f).ov], [14, 24, {}]); W.eval('selected = null');
  });
  test('Exhaustion a csempén és az oldalpanelen a lap szintjével; kézi „Exhaustion” mellett sincs két címke', async () => {
    await npcLoad({exhaustion: 2}, 'pc');
    const x = harcba(); A(`selected = ${JSON.stringify(x.cid)}`); W.render();
    const cimkek = hol => $$(`${hol} .chip`).map(c => c.textContent).filter(t => /Exhaustion/.test(t));
    eq([cimkek(sor(x)), cimkek('#detail')], [['Exhaustion 2'], ['Exhaustion 2']]);
    const chip = $(`${sor(x)} [data-act="exhInfo"]`);
    has(chip.title, '2. szint');
    click(chip); has($('#modalBox h2').textContent, 'Exhaustion 2'); W.closeModal();
    x.cond.push({name: 'Exhaustion', rounds: null}); W.render();
    eq(cimkek(sor(x)), ['Exhaustion 2']); ok($(`${sor(x)} [data-act="condInfo"]`), 'a kézi címke marad (levehető)');
    W.eval('selected = null');
  });
  test('Csapat: a passzív érték a lapé (pl. Observant +5), mint a telefonon', async () => {
    await npcLoad({auto: true, build: {levels: [], spells: {}}, cache: {passive: {perception: 18, investigation: 16, insight: 10}, skills: {perception: 3, investigation: 3}}}, 'pc');
    eq([W.passiveScore(lib(), 'perception'), W.passiveScore(lib(), 'investigation')], [18, 16]);
    W.openParty(); eq([...$$('.ptable')[0].rows[1].cells].slice(1, 3).map(c => c.textContent), ['18', '16']); W.closeModal();
  });
  test('AC a szabálykönyvvel: a névből fel nem ismert páncél (Elven Chain) + Mage Armor ugyanazt adja, mint a telefon; a később betöltött szabálykönyv után frissül, és a DM átírása is ezzel számol', async () => {
    const H = W.Sheet, rb = {...Object.fromEntries(H.RB_KINDS.map(k => [k, []])), items: [{n: 'Elven Chain', s: 'DMG', tc: 'MA', ac: 14}]};
    const paros = {ac: 14, abilities: {str: 8, dex: 18, con: 14, int: 12, wis: 13, cha: 10}, inventory: [{name: 'Elven Chain', qty: 1, equipped: true, ref: 'Elven Chain|DMG'}], conditions: ['Mage Armor']};
    await npcLoad(paros, 'pc');
    const x = harcba();
    eq([lib().ac, x.c.ac], [17, 17], 'szabálykönyv nélkül a névből nem ismeri fel');
    W.__rb = {version: 'v', counts: {}, rb}; A('rulebook = window.__rb; lapAcFrissit()'); await mentve();
    eq([lib().ac, list()[0].c.ac, H.effects(A('SHEETS.p1'), rb).ac], [14, 14, 14]);
    // felhőből, magától betöltve (a szabályt Mage Armor kéri)
    fresh();
    const f = makeFakeDb({...emptyState(), 'dmscreen_library/p1': pc('Őr', 3, {id: 'p1', owner: 'a@x.hu'}), 'sheets/p1': sheetDoc(paros)});
    W.__fdb = f.db; A('Tar.kapcsol(window.__fdb)'); await W.uploadRulebook(rb); A('rulebook = null');
    await W.DMApp.setAuth({status: 'signedIn', email: 'dm@x.hu', db: f.db});
    await until(() => lib().ac === 14, 4000, 'a szabálykönyv betöltése után frissül');
  });
  test('speed átírása Haste alatt: a lapra az alapérték megy, a DM Screen a módosítottat mutatja', async () => {
    const f = await npcLoad({speed: '30 ft.', conditions: ['Haste'], concentration: 'Haste'}, 'pc');
    eq(lib().speed, '60 ft.');
    A('S.library[0].speed = "80 ft., fly 60 ft."; save()'); await mentve();
    eq([lap(f).speed, lib().speed], ['40 ft., fly 60 ft.', '80 ft., fly 60 ft.']);
    const H = W.Sheet, s = d => H.norm({speed: '30 ft.', ...d});
    eq([H.speedAlap(s({conditions: ['Longstrider']}), '45 ft.'), H.speedAlap(s({exhaustion: 2}), '20 ft.'), H.speedAlap(s({conditions: ['Haste']}), '60 ft., swim 10'),
      H.speedAlap(s({conditions: ['Grappled']}), '25 ft.'), H.speedAlap(s(), '25 ft.')], ['35 ft.', '40 ft.', '30 ft., swim 10', '25 ft.', '25 ft.']);
  });
  test('dobás a DM Screenen a lap hatásaival: Poisoned hátrány, Bless kocka, kézi előny kioltja, Paralyzed DEX mentő sikertelen, Rage csak az első sebzéskockára, Initiative is', async () => {
    await npcLoad({conditions: ['Poisoned', 'Bless', 'Rage'], attacks: [{name: 'Csatabárd', hit: '+5', dmg: '1d8+3 slashing plus 1d6 fire', note: ''}, {name: 'Tőr', hit: '+5', dmg: '1d6 piercing plus 1d6 fire', note: ''}]});
    const x = harcba();
    const hit = () => $(`${sor(x)} .atk .roll.hit`), dmg = i => $$(`${sor(x)} .atk .roll[data-roll]`)[i];
    stubRnd(15, 5, 3); click(hit());
    has(lastLog(), '<b>13</b>'); has(lastLog(), 'hátrány [15,5]'); has(lastLog(), '+1d4 Bless'); has(lastLog(), 'hátrány: Poisoned');
    stubRnd(15, 5, 3); click(hit(), {shiftKey: true});
    has(lastLog(), '<b>23</b>'); has(lastLog(), 'normál [15,5]');
    stubRnd(4, 2); click(dmg(0)); has(lastLog(), '<b>9</b>'); has(lastLog(), '+2 Rage');
    stubRnd(4); click(dmg(1)); hasNot(lastLog(), 'Rage', 'a második kockához nem jár még egyszer');
    stubRnd(4); click(dmg(2)); has(lastLog(), '+2 Rage'); stubRnd(4); click(dmg(3)); hasNot(lastLog(), 'Rage', 'ugyanolyan második kockához sem');
    stubRnd(15, 5); W.rollInitiative('monsters');
    eq(x.init, 5 + W.initBonusOf(x.c)); has(lastLog(), 'hátrány: Poisoned');
    x.cond.push({name: 'Paralyzed', rounds: null}); A(`selected = ${JSON.stringify(x.cid)}`); W.oldalNezetAllit('statblokk'); W.render();
    try {
      click('#detail [data-save="dex"]'); has(lastLog(), 'automatikus kudarc (Paralyzed)');
    } finally { W.oldalNezetAllit('lap'); W.eval('selected = null'); }
  });
  test('sima képességpróba: Jack of All Trades és Remarkable Athlete (reqRoll, DM statblokk, Csapat tábla)', async () => {
    const H = W.Sheet, s = d => H.norm({abilities: {str: 14, int: 10}, ...d});
    const bard = s({classes: [{name: 'Bard', level: 5}], jack: true}), champ = s({classes: [{name: 'Fighter', subclass: 'Champion', level: 9}]});
    eq([H.reqRoll(bard, 'check:str').bonus, H.reqRoll(bard, 'check:int').bonus, H.reqRoll(bard, 'save:str').bonus], [3, 1, 2]);
    eq([H.reqRoll(champ, 'check:str').bonus, H.reqRoll(champ, 'check:int').bonus], [4, 0], 'Champion 9: fél PB (4) felfelé, csak STR / DEX / CON');
    eq(H.reqRoll(s({classes: [{name: 'Fighter', subclass: 'Champion', level: 6}]}), 'check:str').bonus, 2);
    await npcLoad({classes: [{name: 'Bard', level: 5}], jack: true});
    const x = harcba(); A(`selected = ${JSON.stringify(x.cid)}`); W.oldalNezetAllit('statblokk'); W.render();
    try {
      stubRnd(10); click('#detail [data-check="int"]'); has(lastLog(), '<b>12</b>', 'INT 12: +1, Jack +1');
    } finally { W.oldalNezetAllit('lap'); W.eval('selected = null'); }
    W.setPartyMember('p1', true); W.openParty();
    eq($('#modalBox .kr[data-tipus="check"][data-sk="int"]').textContent, '+2'); W.closeModal();
  });
  test('a lap mágikus fegyverének plusz sebzése és leírása a csempén és a statblokkban; a Rage csak a fő sebzéshez jár', async () => {
    const leir = 'While the sword is ablaze, it deals an extra 2d6 fire damage to any target it hits. <img src=x onerror=alert(1)>';
    A(`rulebook = ${JSON.stringify({version: 't', counts: {}, rb: {spells: [], items: [{n: 'Lángkard', s: 'DMG', tc: 'M', dmg: '1d8 slashing', ty: 'Weapon', rar: 'rare', tx: leir}], baseItems: [], variants: []}})}`);
    try {
      await npcLoad({inventory: [{name: 'Lángkard', ref: 'Lángkard|DMG', equipped: true, note: 'nagyapáé'}], conditions: ['Rage'],
        attacks: [{name: 'Lángkard', hit: '+6', dmg: '1d8+3 slashing', note: ''}, {name: 'Saját', hit: '+4', dmg: '1d6 cold', sajat: true, plusz: '1d4 fire'}, {name: 'Lángkard fő sebzés nélkül', hit: '+6', dmg: '', note: ''}]}, 'pc');
      const x = harcba(); A(`selected = ${JSON.stringify(x.cid)}`); W.oldalNezetAllit('statblokk'); W.render();
      const g = sel => [...W.document.querySelectorAll(sel)].map(y => [y.textContent, y.dataset.type]);
      eq(g('.tile .atk[data-label="Lángkard"] [data-roll]'), [['1d8+3 🪓', 'slashing'], ['＋2d6 🔥', 'fire']]);
      eq(g('#detail .csik[data-label="Lángkard"] summary [data-roll]'), [['1d8+3 🪓', 'slashing'], ['＋2d6 🔥', 'fire']]);
      eq(g('#detail .csik[data-label="Saját"] summary [data-roll]'), [['1d6 ❄️', 'cold'], ['1d4 🔥', 'fire']], 'homebrew: nem duplázódik');
      const sor = $('#detail .csik[data-label="Lángkard"]');
      has(sor.textContent, 'While the sword is ablaze'); has(sor.textContent, 'Jegyzet: nagyapáé'); ok(!sor.querySelector('img'), 'a leírás szövegként');
      stubRnd(1); click('.tile .atk[data-label="Lángkard"] [data-roll="2d6"]'); has(lastLog(), '<b>2</b>', 'plusz sebzés Rage nélkül');
      const csak = $('#detail .csik[data-label="Lángkard fő sebzés nélkül"] [data-roll="2d6"]'); ok(csak, 'fő sebzés nélkül is van plusz gomb');
      stubRnd(1); click(csak); has(lastLog(), '<b>2</b>', 'első gombként sem kap Rage-et');
      stubRnd(1); click('.tile .atk[data-label="Lángkard"] [data-roll="1d8+3"]'); ok(!lastLog().includes('<b>4</b>'), 'a fő sebzéshez jár a Rage');
    } finally { W.oldalNezetAllit('lap'); A('rulebook = null'); W.eval('selected = null'); }
  });
  test('a koncentráció címkéjén a varázslat neve, 0 HP-n a halálmentők állása (csempe és oldalpanel)', async () => {
    await npcLoad({concentration: 'Bless <b>', hp: {max: 20, cur: 9}, deathSaves: {ok: 1, fail: 2}}, 'pc');
    const x = harcba(); A(`selected = ${JSON.stringify(x.cid)}`); W.render();
    const t = s => ['.tile', '#detail'].map(h => W.document.querySelector(`${h} .chip.${s}`)?.textContent ?? null);
    eq(t('conc'), ['🌀 Bless <b>', '🌀 Bless <b>']); eq(t('halalm'), [null, null], 'HP-val nincs');
    x.conc = false; x.hp = 0; W.render();
    eq([t('conc'), t('halalm')], [[null, null], ['☠ ✔ 1 ✖ 2', '☠ ✔ 1 ✖ 2']]);
    A('SHEETS')[x.c.libId].deathSaves = {ok: 0, fail: 3}; W.render(); has(t('halalm')[0], 'Meghalt');
    const m = add(mk('Szörny'))[0]; m.conc = true; m.hp = 0; W.render();
    eq(W.document.querySelector(`#tiles [data-cid="${m.cid}"] .chip.conc`)?.textContent, 'Koncentráció', 'lap nélkül név sincs');
    W.eval('selected = null');
  });
  test('Új harc: varázshatásnál megkérdezi (Mégse: semmi; maradnak: csak az állapot kerül le; törlés: minden), különben nem kérdez', async () => {
    const f = await npcLoad({conditions: ['Mage Armor', 'Prone', 'Bless'], concentration: 'Bless'}, 'pc');
    const uj = () => { click('[data-act="newFight"]'); };
    harcba(); add(mk()); W.save(); await mentve();
    uj(); click('#modalBox [data-act="edCancel"]');
    eq([list().length, conds(list()[0]), list()[0].conc], [2, ['Mage Armor', 'Prone', 'Bless'], true], 'Mégse');
    uj(); click('#modalBox [data-act="ujHarcMarad"]'); await mentve();
    eq([list().length, conds(list()[0]), list()[0].conc, lap(f).conditions, lap(f).concentration], [1, ['Mage Armor', 'Bless'], true, ['Mage Armor', 'Bless'], 'Bless']);
    uj(); click('#modalBox [data-act="ujHarcTorol"]'); await mentve();
    eq([conds(list()[0]), list()[0].conc, lap(f).conditions, lap(f).concentration], [[], false, [], '']);
    list()[0].cond = [{name: 'Prone', rounds: null}];
    uj(); ok($('#modal').hidden, 'nincs mit kérdezni'); eq(conds(list()[0]), []);
  });
});
// ======================================================================
describe('Homebrew támadás a DM statblokkjában', () => {
  test('a plusz sebzés és a leírás a támadás szövegében; a fő sebzésgomb csak a fő kocka, az opcionális külön gomb', () => {
    const c = W.sheetToCreature(W.Sheet.norm(sheetDoc({attacks: [{name: 'Árnyékpenge', hit: '+6', dmg: '1d8+3 slashing', note: '', sajat: true, plusz: '1d4 necrotic, 2d6 fire', desc: 'Sötét. ' + 'z'.repeat(900)}]})), null);
    const a = c.actions.find(x => x.name === 'Árnyékpenge');
    has(a.text, 'Hit: 1d8+3 slashing damage. Opcionális: 1d4 necrotic damage, 2d6 fire damage. Sötét.');
    ok(a.text.length < 750, 'a leírás legfeljebb 600: ' + a.text.length);
    const d = W.document.createElement('div'); d.innerHTML = W.statblock(c);
    const sor = [...d.querySelectorAll('[data-label="Árnyékpenge"]')][0].parentElement;
    eq([...sor.querySelectorAll('.csik[data-label="Árnyékpenge"] [data-roll].rb')].map(x => x.dataset.roll), ['1d8+3', '1d4', '2d6']);
  });
  test('a sebzés típusa ikonnal a csempén és a statblokkban (szörnynél is), a neve a súgóban; ismeretlen szó marad szövegnek', () => {
    const c = mk('Ikonos', {actions: [{name: 'Bite', text: 'Melee Weapon Attack: +4 to hit. Hit: 7 (2d4 + 2) piercing damage plus 3 (1d6) poison damage.'}, {name: 'Csapás', text: '+4 to hit. 1d8 extra damage.'}]});
    add(c);
    const g = sel => [...W.document.querySelectorAll(sel + ' [data-roll]')].map(x => [x.textContent, x.dataset.roll, x.dataset.type]);
    eq(g('.tile .atk'), [['2d4+2 🗡️', '2d4+2', 'piercing'], ['1d6 🐍', '1d6', 'poison'], ['1d8', '1d8', '']]);
    has(W.document.querySelector('.tile .atk [data-roll]').title, 'piercing');
    eq([...W.document.querySelectorAll('.tile .atk small')].map(x => x.textContent), ['extra']);
    const d = W.document.createElement('div'); d.innerHTML = W.statblock(W.normCreature(c));
    eq([...d.querySelectorAll('.csik [data-roll].rb')].map(x => x.textContent), ['2d4+2 🗡️', '1d6 🐍', '1d8']);
  });
  test('versatile: a megjegyzés kockájából nem lesz (módosító nélküli) dobógomb, de olvasható marad', () => {
    const c = W.sheetToCreature(W.Sheet.norm(sheetDoc({attacks: [{name: 'Longsword', hit: '+6', dmg: '1d8+3 slashing', note: 'versatile · versatile 1d10', auto: true}]})), null);
    const a = c.actions.find(x => x.name === 'Longsword');
    eq(a.text, 'Attack: +6 to hit. Hit: 1d8+3 slashing damage. versatile · versatile d10');
    eq(W.atkInfo(a.text).dice.map(d => d.expr), ['1d8+3']);
    const m = W.sheetToCreature(W.Sheet.norm(sheetDoc({attacks: [{name: 'Bot', hit: '+6', dmg: '1d6+3 bludgeoning', note: 'versatile 1d10+3', sajat: true}]})), null);
    eq(W.atkInfo(m.actions.find(x => x.name === 'Bot').text).dice.map(d => d.expr), ['1d6+3', '1d10+3'], 'módosítóval beírt: marad');
  });
  test('darabszám nélküli kocka (d8) is gombot kap; fő sebzés nélkül az opcionális kockához nem jár a fegyverhatás (Rage)', () => {
    const s = W.Sheet.norm(sheetDoc({attacks: [{name: 'Alap', hit: '+6', dmg: 'd8+3 slashing', sajat: true, plusz: 'd4 necrotic'}, {name: 'Csak plusz', hit: '+6', dmg: '', sajat: true, plusz: '1d4 necrotic'},
      {name: 'Sugár', hit: '+6', dmg: '1d8 fire', note: 'range 60 ft.', sajat: true}]}));
    has(W.sheetToCreature(s, null).actions.find(x => x.name === 'Alap').text, 'Hit: 1d8+3 slashing damage. Opcionális: 1d4 necrotic damage.');
    A('SHEETS').hbx = s;
    const h = n => A('harcSebzes')({c: {libId: 'hbx'}, cond: []}, n);
    eq([h('Alap').kind, h('Csak plusz'), h('Sugár').kind], ['wdmg:melee', null, 'wdmg']);
    delete A('SHEETS').hbx;
  });
});

// ======================================================================
describe('A csempe sorai (DM Screen)', () => {
  const tile = x => $(`.tile[data-cid="${x.cid}"]`);
  const sorok = x => [...tile(x).querySelectorAll('.atk .an')].map(e => e.textContent);
  const nyit = x => { click(tile(x).querySelector('[data-act="tileMenu"]')); click(tile(x).querySelector('[data-act="csempeSorokNyit"]')); };
  const pipa = k => $(`#modalBox [data-act="csempeSor"][data-k="${k}"]`);
  const atk = name => ({name, text: 'Melee Weapon Attack: +4 to hit. Hit: 5 (1d6 + 2) slashing damage.'});
  const leny = () => mk('Harcos', {id: 'h1', actions: [{name: 'Multiattack', text: 'Kettőt támad.'}, atk('Bite'), atk('Claw')], bonusActions: [atk('Tail')], reactions: [{name: 'Parry', text: 'Kivédi a csapást.'}]});
  test('lap nélkül: alapból a három első (előbb a dobhatók), pipálás azonnal, háromnál több is, alaphelyzet; üres választás is érvényes; a nem dobható csak a neve', () => {
    W.upsertLibrary(W.normCreature(leny())); const [a, b] = add(A('S.library')[0], 2);
    eq(sorok(a), ['Bite', 'Claw', 'Tail']);
    const magas = tile(a).offsetHeight;
    nyit(a);
    eq([...$('#modalBox').querySelectorAll('h3')].map(h => h.textContent), ['Akciók', 'Bónusz akciók', 'Reakciók']);
    eq([...$('#modalBox').querySelectorAll('[data-act="csempeSor"]')].filter(c => c.checked).map(c => c.dataset.k), ['actions:Bite', 'actions:Claw', 'bonusActions:Tail']);
    click(pipa('reactions:Parry')); click(pipa('actions:Multiattack'));
    eq(sorok(a), ['Bite', 'Claw', 'Tail', 'Multiattack', 'Parry'], 'a forrás sorrendjében');
    eq(sorok(b), sorok(a), 'a másik példány is'); eq(A('S.library')[0].csempe.length, 5); eq(tile(a).offsetHeight, magas);
    const parry = [...tile(a).querySelectorAll('.atk')].at(-1);
    eq([parry.querySelector('.an').title, parry.querySelectorAll('.roll').length, parry.querySelector('.tag').textContent], ['Kivédi a csapást.', 0, 'R']);
    for (const k of ['reactions:Parry', 'actions:Multiattack', 'bonusActions:Tail', 'actions:Claw', 'actions:Bite']) click(pipa(k));
    eq([sorok(a), A('S.library')[0].csempe, tile(a).offsetHeight], [[], [], magas], 'üres törzs');
    W.render(); eq(sorok(b), []);
    click('#modalBox [data-act="csempeAlap"]');
    eq(sorok(a), ['Bite', 'Claw', 'Tail']); ok(!('csempe' in A('S.library')[0]) && list().every(x => !('csempe' in x.c))); ok(pipa('actions:Bite').checked && !pipa('reactions:Parry').checked, 'az ablak is frissül');
  });
  test('a választás megmarad: szerkesztő, újraimport, új példány, mentett encounter, mentett állapot; a visszavonás nem érinti; a játékosoknak nem megy ki', () => {
    W.upsertLibrary(W.normCreature({...leny(), kind: 'npc', share: {vis: 'party'}})); const [a] = add(A('S.library')[0]);
    const regi = W.encounterMentese('régi');
    nyit(a); click(pipa('actions:Claw')); click(pipa('reactions:Parry')); click('#modalBox [data-act="edCancel"]');
    const vart = ['actions:Bite', 'bonusActions:Tail', 'reactions:Parry'], kulcsok = () => [A('S.library')[0].csempe, list()[0].c.csempe];
    eq(kulcsok(), [vart, vart]);
    eq(A('visszaLepesek().length'), 0, 'a beállítás nem visszavonható lépés');
    W.upsertLibrary(W.normCreature(leny())); eq(A('S.library')[0].csempe, vart, 'újraimport');
    W.openLib('lib'); click('[data-act="libEdit"]'); click('[data-act="edSave"]'); eq(A('S.library')[0].csempe, vart, 'könyvtári szerkesztő'); W.closeModal();
    click(tile(a).querySelector('.t-name')); click('#detail [data-act="tovabbiak"]'); click('#detail [data-act="editCombatant"]'); click('[data-act="edSave"]'); eq(kulcsok(), [vart, vart], 'harcbeli szerkesztő');
    const [masik] = add(A('S.library')[0]); eq(masik.c.csempe, vart, 'új példány');
    const mentett = W.encounterMentese('új'); eq(mentett.list[0].csempe, vart);
    A('S.enc.list = []'); W.encounterBetoltese(regi); eq(list()[0].c.csempe, vart, 'régebben mentett encounter: a könyvtár választása');
    eq(W.normCombatant(JSON.parse(JSON.stringify(list()[0]))).c.csempe, vart, 'mentett állapot');
    hasNot(JSON.stringify(A('publicView()')), 'csempe'); hasNot(JSON.stringify(A('publicView()')), 'Parry');
    hasNot(JSON.stringify(W.Szerzodes.normPublicChar({...A('S.library')[0]})), 'csempe');
    // már nem létező kulcs: nem látszik, de nem törlődik; a törölt könyvtári lény példányán csak a példány változik
    list()[0].c.actions = list()[0].c.actions.filter(e => e.name !== 'Bite'); W.render(); eq(sorok(list()[0]), ['Tail', 'Parry']); eq(list()[0].c.csempe, vart);
    A('S.library = []'); const [y] = add(leny()), [z] = add(leny()); nyit(y); click(pipa('actions:Bite')); ok(y.c.csempe && !('csempe' in z.c));
  });
  test('a tisztító: csak szövegkulcsok, hossz- és darabkorláttal; a hiányzó mező hiányzik, az üres lista marad', () => {
    const N = W.Szerzodes.normCreature;
    ok(!('csempe' in N(mk())) && !('csempe' in N(mk('G', {csempe: 'x'}))));
    eq(N(mk('G', {csempe: []})).csempe, []);
    eq(N(mk('G', {csempe: ['actions:A', 5, {}, '', 'x'.repeat(201), 'actions:A', 'spells:B']})).csempe, ['actions:A', 'spells:B']);
    eq(N(mk('G', {csempe: Array.from({length: 300}, (_, i) => 'k' + i)})).csempe.length, 100);
  });
  const rbVar = async () => {
    const rb = await fakeRb(), uj = (n, l, tx) => rb.spells.push({n, s: 'PHB', l, sc: 'evocation', tx});
    uj('Teszt Nyíl', 0, 'Make a ranged spell attack. The target takes 1d10 fire damage. This spell\'s damage increases by 1d10 when you reach 5th level (2d10), 11th level (3d10), and 17th level (4d10).'); uj('Teszt Gömb', 3, 'Each creature makes a Dexterity saving throw. The target takes 8d6 fire damage.');
    uj('Teszt Gyógy', 1, 'A creature you touch regains a number of hit points equal to 1d8 + your spellcasting ability modifier.');
    return rb;
  };
  const lapos = (extra = {}) => {
    A(`S.library.push(normCreature(${JSON.stringify({...pc('Lapos', 5), id: 'p1', owner: 'a@x.hu'})}))`);
    W.createSheet('p1', {name: 'Lapos', classes: [{name: 'Barbarian', level: 5}], abilities: {str: 16, int: 16}, spellcasting: {ability: 'int', slots: [4, 0, 2]},
      attacks: ['Longsword', 'Dagger'].map(name => ({name, hit: '+6', dmg: '1d8+3 slashing', note: ''})), inventory: ['Longsword', 'Dagger'].map(name => ({name, qty: 1, equipped: true})),
      spells: [['Teszt Gömb', 3, true], ['Teszt Gyógy', 1, true], ['Teszt Nyíl', 0, true], ['Teszt Rejtett', 1, false]].map(([name, level, harc]) => ({name, level, prepared: true, harc})), ...extra});
    return add(A('S.library').find(c => c.id === 'p1'))[0];
  };
  test('lapos harcos: a Harc fül első három bejegyzése (támadások, majd a kitett varázslatok szint szerint); a varázslat gombjai a telefonos számítással; szabálykönyv nélkül csak a név', async () => {
    try {
      const x = lapos({conditions: ['Rage']});
      eq(sorok(x), ['Longsword', 'Dagger', 'Teszt Nyíl']); eq(tile(x).querySelectorAll('.atk')[2].querySelectorAll('.roll').length, 0, 'szabálykönyv nélkül csak a név');
      ok(A('tamadashozSzabalyKell()'));
      W.__rb = await rbVar(); A(`rulebook = {version: 'v', counts: {}, rb: window.__rb}`); W.render();
      nyit(x);
      eq([...$('#modalBox').querySelectorAll('h3')].map(h => h.textContent), ['Támadások', 'Varázslatok']); hasNot($('#modalBox').textContent, 'Rejtett');
      click(pipa('spells:Teszt Gyógy')); click(pipa('spells:Teszt Gömb')); W.closeModal();
      eq(sorok(x), ['Longsword', 'Dagger', 'Teszt Nyíl', 'Teszt Gyógy', 'Teszt Gömb']);
      const sor = n => [...tile(x).querySelectorAll('.atk')].find(e => e.querySelector('.an').textContent.startsWith(n));
      const s = A('SHEETS.p1'), d = n => W.Sheet.varazsDobasok(s, s.spells.find(y => y.name === n), W.__rb.spells.find(y => y.n === n));
      const g = n => [...sor(n).querySelectorAll('.roll')].map(e => [e.textContent, e.dataset.type ?? '']);
      eq(g('Teszt Nyíl'), [[W.Sheet.sgn(d('Teszt Nyíl').cast.atk), ''], ['2d10 🔥', 'fire']], '5. szinten a cantrip két kocka');
      eq(g('Teszt Gyógy'), [['1d8+3', '-']]); eq(g('Teszt Gömb'), [['8d6 🔥', 'fire'], ['DEX ' + d('Teszt Gömb').cast.dc, '']], 'a mentő is gomb');
      eq(sor('Teszt Gömb').querySelector('[data-mento]').dataset.fele, W.__rb.spells.find(y => y.n === 'Teszt Gömb').tx.includes('half') ? '1' : '0');
      eq(sor('Teszt Gömb').querySelector('[data-roll]').dataset.mentos, '1', 'a mentőhöz kötött sebzés');
      // a Rage a fegyverhez jár, a varázslathoz nem (akkor sem, ha azonos nevű támadás van a lapon)
      A(`SHEETS.p1.attacks.push({name: 'Teszt Gömb', hit: '+6', dmg: '1d8 fire', note: ''})`);
      W.rnd = () => 1; click(sor('Teszt Gömb').querySelector('.roll')); has(lastLog(), '<b>8</b>'); hasNot(lastLog(), 'Rage');
      click(sor('Longsword').querySelector('[data-roll]')); has(lastLog(), 'Rage');
    } finally { A('rulebook = null'); }
  });
  test('lapos harcos: a Harc fülről levett támadás eltűnik a csempéről és a statblokkból; a választás a lap frissülése után is megmarad', () => {
    const x = lapos();
    nyit(x); click(pipa('actions:Longsword')); click(pipa('spells:Teszt Gömb')); W.closeModal();
    eq(sorok(x), ['Dagger', 'Teszt Nyíl', 'Teszt Gömb']);
    A(`SHEETS.p1 = Sheet.norm({...SHEETS.p1, attacks: SHEETS.p1.attacks.map(a => a.name === 'Dagger' ? {...a, harcKi: true} : a), hp: {max: 40, cur: 33}}); applySheet('p1')`); W.render();
    eq(sorok(x), ['Teszt Nyíl', 'Teszt Gömb']); hasNot(W.statblock(list()[0].c, list()[0]), 'Dagger');
    eq([list()[0].c.csempe.length, A('S.library').find(c => c.id === 'p1').csempe.length], [3, 3]);
  });
  test('befecskendezett kód a sorok nevében: a csempén és a „Csempe sorai” ablakban sem fut le', () => {
    const x = lapos({attacks: [{name: XSS + XQ, hit: '+1', dmg: '1d4 fire'}], inventory: [{name: XSS + XQ, qty: 1, equipped: true}], spells: [{name: XSS + XQ, level: 1, harc: true}]});
    nyit(x); assertNoXss();
    W.closeModal(); const [y] = add(mk('G', {actions: [{name: XSS + XQ, text: XQ + XSS}], reactions: [{name: XQ, text: XQ + XSS}]})); nyit(y); click([...W.document.querySelectorAll('#modalBox [data-act="csempeSor"]')].find(e => e.dataset.k.startsWith('reactions:'))); assertNoXss();
  });
});

// ======================================================================
describe('Kondíciók automatikus felrakása (2026-12-27)', () => {
  const tile = x => `#tiles [data-cid="${x.cid}"]`, kij = (...l) => l.forEach(x => click(`${tile(x)} [data-act="kijelol"]`));
  const mentoG = (x, nev) => `${tile(x)} .atk[data-label="${nev}"] [data-mento]`;
  const conds = x => x.cond.map(k => k.name), elso = x => x.cond[0];
  // a saját, a formulát utánzó próbaszövegek (nem a szabálykönyv szövege)
  const BENIT = 'DC 15 Wisdom saving throw or be paralyzed for 1 minute. It can repeat the saving throw at the end of each of its turns.';
  const benito = () => mk('Mágus', {actions: [{name: 'Bénítás', text: 'Concentration. ' + BENIT}]});
  const robbanas = () => mk('Lökő', {actions: [{name: 'Lökés', text: 'DC 12 Strength saving throw, taking 7 (2d6) force damage and falling prone on a failed save.'}]});
  const szoritas = () => mk('Kígyó', {actions: [{name: 'Szorítás', text: 'Melee Weapon Attack: +5 to hit. Hit: 6 (1d8 + 2) bludgeoning damage, and the target is grappled (escape DC 14). Until this grapple ends, the target is restrained.'}]});
  const marás = () => mk('Pók', {actions: [{name: 'Marás', text: 'Melee Weapon Attack: +5 to hit. Hit: 1 piercing damage, and the target must succeed on a DC 11 Constitution saving throw or be poisoned until the end of its next turn.'}]});
  const par = (t, o) => A('kondicioSzovegbol')(t, o);
  const rovid = l => l.map(k => [k.name, k.rounds, k.vege, k.kie, k.pipa]);
  // három lény rögzített sorrendben: A, B, C
  const harom = () => { const l = ['Aa', 'Bb', 'Cc'].map((n, i) => { const [x] = add(mk(n, {hp: {max: 30}})); x.init = 20 - i; return x; }); W.render(); return l; };
  const lep = n => { for (let i = 0; i < Math.abs(n); i++) W.step(n < 0 ? -1 : 1); W.render(); };
  const lapos = (id, nev, lap = {}) => { A(`S.library.push(normCreature(${JSON.stringify({...pc(nev, 5), id, owner: 'a@x.hu'})}))`); W.createSheet(id, {name: nev, classes: [{name: 'Rogue', level: 5}], hp: {max: 30, cur: 30}, ...lap}); const [x] = A(`addToEncounter(S.library.find(c => c.id === '${id}'))`); W.render(); return x; };

  test('szövegfelismerés: találat és lejárat; tagadás, védettség, feltétel és ismételt említés kimarad; választásnál és háromnál nincs bejelölve', () => {
    eq(rovid(par('The target is stunned until the end of its next turn.')), [['Stunned', 1, true, 'cel', true]]);
    eq(rovid(par('The target is frightened until the start of your next turn.')), [['Frightened', 1, false, 'tamado', true]]);
    eq(rovid(par('The target is blinded until the end of the ogre’s next turn.')), [['Blinded', 1, true, 'tamado', true]]);
    eq(rovid(par('The target is charmed for 1 hour.')), [['Charmed', null, false, 'cel', true]]);
    eq(rovid(par('The target is deafened for 3 rounds.')), [['Deafened', 3, false, 'tamado', true]]);
    eq(rovid(par('Foes fail and are restrained.', {tartam: 'Concentration, up to 1 minute'})), [['Restrained', 10, false, 'tamado', true]]);
    eq(rovid(par('It is knocked prone for 1 minute.')), [['Prone', null, false, 'cel', true]]);
    for (const t of ['The target is immune to being charmed.', 'The target can’t be charmed or frightened.', 'It isn’t poisoned.', 'It is no longer blinded.',
      'It has advantage on saving throws against being poisoned.', 'This spell ends the paralyzed condition.', 'The touch removes one poisoned effect.',
      'While the target is grappled, the beast cannot bite.', 'If the target is already restrained, it takes 2d6 damage.', 'A frightened creature runs away.', 'Nothing happens.', ''])
      eq(par(t), [], t);
    eq(rovid(par('The target is blinded or deafened (your choice).')).map(k => k[4]), [false, false]);
    eq(par('If it fails by 5 or more, it is also unconscious.').map(k => [k.name, k.pipa]), [['Unconscious', false]]);
    eq(par('The target is blinded, poisoned and stunned.').map(k => k.pipa), [false, false, false]);
    eq(par('A creature of your choice is frightened.').map(k => k.pipa), [true]);
  });
  test('szövegfelismerés: ismételt mentő; támadásnál a mentő előtti állapot találatkor, az utána álló a mentő szerint jár', () => {
    eq(par(BENIT, {konc: true}).map(k => [k.name, k.rounds, k.konc, k.mento, k.mentohoz]), [['Paralyzed', 10, true, true, true]]);
    eq(par(szoritas().actions[0].text, {hit: true}).map(k => [k.name, k.rounds, k.mentohoz, k.pipa]), [['Grappled', null, false, true], ['Restrained', null, false, true]]);
    eq(par(marás().actions[0].text, {hit: true}).map(k => [k.name, k.rounds, k.vege, k.kie, k.mentohoz]), [['Poisoned', 1, true, 'cel', true]]);
  });
  test('szövegfelismerés: tulajdonság, 0 HP-hoz kötött, választható hatás és a kővé válás második foka nincs bejelölve; a kör végi mentő bármelyik szórenddel', () => {
    eq(par('An invisible wall appears. The door is invisible.'), []); eq(par('The mage turns invisible.').map(k => k.name), ['Invisible']);
    eq(par('Its new shape isn’t knocked unconscious.'), []);
    eq(par('If the poison reduces the target to 0 hit points, the target is poisoned for 1 hour.').map(k => k.pipa), [false]);
    eq(par('The dragon uses one of the following breaths. Sleep: DC 14 Constitution saving throw or fall unconscious for 1 minute.').map(k => k.pipa), [false]);
    eq(par('DC 11 Constitution saving throw or be restrained. On a second failure it is petrified.').map(k => [k.name, k.pipa]), [['Restrained', true], ['Petrified', false]]);
    eq(par('DC 12 Wisdom saving throw or be frightened. At the end of each of its turns, the target can make a Wisdom saving throw.').map(k => k.mento), [true]);
    eq(par('DC 12 Wisdom saving throw or be stunned until the end of its next turn.').map(k => k.mento), [false]);
    eq(par('Melee Weapon Attack: +5 to hit. Hit: DC 13 Constitution saving throw or be poisoned for 1 minute. Until this poison ends, the target is paralyzed.', {hit: true}).map(k => [k.name, k.mentohoz]), [['Poisoned', true], ['Paralyzed', true]]);
  });
  test('lejárat: a hordozó vagy a támadó körének elején / végén lép; ◀ majd ▶ nem számol duplán; az eltávolított támadó helyett a hordozó köre', () => {
    const [a, b, c] = harom(); lep(1);  // a soros: a
    b.cond = [{name: 'Prone', rounds: 2}];
    c.cond = [{name: 'Stunned', rounds: 1, vege: true}, {name: 'Blinded', rounds: 2, kie: a.cid}, {name: 'Charmed', rounds: 2, vege: true, kie: a.cid}];
    const r = () => [b.cond.map(k => k.rounds), c.cond.map(k => k.name[0] + k.rounds)];
    lep(1); eq(r(), [[1], ['S1', 'B2', 'C1']], 'b eleje, a vége');
    lep(-1); lep(1); eq(r(), [[1], ['S1', 'B2', 'C1']], 'nem duplán');
    lep(1); eq(r(), [[1], ['S1', 'B2', 'C1']]);
    lep(1); eq(r(), [[1], ['B1', 'C1']], 'c vége; a 2. körben a eleje');
    lep(1); eq(r(), [[], ['B1']], 'a vége, b eleje'); has(allLog(), 'Charmed lejárt');
    c.cond = [{name: 'Deafened', rounds: 1, kie: 'nincsilyen'}]; lep(1); eq(conds(c), [], 'a hordozó köre');
  });
  test('lejárat: az elesett (átugrott) támadóhoz kötött állapot is lejár, a Recharge és a legendás akció nélkül', () => {
    const [a, b, c] = harom(); lep(1);
    c.cond = [{name: 'Blinded', rounds: 1, kie: b.cid}, {name: 'Stunned', rounds: 1, vege: true, kie: b.cid}]; b.dead = true; b.leg = 2; b.cond = [{name: 'Prone', rounds: 5, mento: {ab: 'con', dc: 10}}];
    lep(1); eq([A('S.enc.active'), conds(c), b.leg, b.cond[0].rounds, b.cond[0].mento.var], [c.cid, [], 2, 4, undefined]);
    hasNot(allLog(), 'Bb köre');
  });
  test('ismételt mentő: a hordozó köre végén esedékes, a csempén 🎲 / ✓ / ✗; siker leveszi, kudarc megtartja; egy lépésként visszavonható', () => {
    const [a] = harom(); lep(1);
    a.cond = [{name: 'Paralyzed', rounds: 10, mento: {ab: 'wis', dc: 15}, forras: 'Bénítás'}, {name: 'Poisoned', rounds: 1, vege: true, mento: {ab: 'con', dc: 11}}]; W.render();
    ok(!$(`${tile(a)} .ismm`)); lep(1);
    eq([conds(a), a.cond[0].mento.var], [['Paralyzed'], true], 'a lejáróhoz nem kell mentő'); has(allLog(), 'ismételt mentő – Bénítás, Wisdom DC 15');
    click(`${tile(a)} [data-act="ismBukas"]`); eq([conds(a), elso(a).mento.var, !!$(`${tile(a)} .ismm`)], [['Paralyzed'], undefined, false]);
    elso(a).mento.var = true; W.render(); stubRnd(3); click(`${tile(a)} [data-act="ismDob"]`); eq(conds(a), ['Paralyzed']);
    elso(a).mento.var = true; W.render(); stubRnd(18); click(`${tile(a)} [data-act="ismDob"]`); eq(conds(a), []);
    click('#undoBtn'); eq([conds(W.byId(a.cid)), W.byId(a.cid).cond[0].mento.var], [['Paralyzed'], true]);
    click(`${tile(a)} [data-act="ismSiker"]`); eq([conds(W.byId(a.cid)), !!$(`${tile(a)} .ismm`)], [[], false]);
    // közben máshonnan is került rá állapot: a visszavonás a lépés mezőit akkor is visszaadja
    click('#undoBtn'); click(`${tile(a)} [data-act="ismBukas"]`); W.byId(a.cid).cond.push({name: 'Prone', rounds: null}); click('#undoBtn');
    eq([conds(W.byId(a.cid)), elso(W.byId(a.cid)).mento.var], [['Paralyzed', 'Prone'], true]);
  });
  test('csoportos mentő: aki elbukta, kapja; célpontonként átkattintható; sebzéssel egy lépésben visszavonható; a lejárat sem a trackerre, sem a lapra nem megy', async () => {
    const [s] = add(benito()), [a] = add(mk('Ork', {hp: {max: 30}})), [b] = add(mk('Farkas', {hp: {max: 30}})), p = lapos('p1', 'Aranka'); kij(a, b, p);
    stubRnd(18, 2); click(mentoG(s, 'Bénítás')); has($('#mentodobas').textContent, 'Állapot:');
    setVal(`.mcel .mentoTotal[data-cel="${p.cid}"]`, '3', 'input');
    const jel = x => $(`#mentodobas .mcel[data-cel="${x.cid}"] .kondiKap`).textContent;
    eq([jel(a), jel(b), jel(p)], ['kap', 'nem kap', 'kap']);
    click(`#mentodobas .mcel[data-cel="${b.cid}"] .kondiKap`); eq(jel(b), 'kap'); click(`#mentodobas .mcel[data-cel="${b.cid}"] .kondiKap`); eq(jel(b), 'nem kap');
    eq($('#mentoHp').value, ''); click('#mentodobas [data-act="mentoAlkalmaz"]');
    eq([a, b, p].map(x => conds(W.byId(x.cid))), [['Paralyzed'], [], ['Paralyzed']]); hasNot(allLog(), '0 sebzés');
    eq(elso(a), {name: 'Paralyzed', rounds: 10, kie: s.cid, konc: s.cid, mento: {ab: 'wis', dc: 15}, forras: 'Bénítás'}); eq(s.conc, true);
    has($(`${tile(a)} .chip[data-act="condInfo"]`).textContent, '🌀 Paralyzed (10)');
    await mentve();
    const nezet = W.publicView().list.find(y => y.id === a.cid);
    eq(nezet.cond, ['Paralyzed']); eq(A('SHEETS.p1.conditions'), ['Paralyzed']); hasNot(JSON.stringify(W.publicView()), 'Bénítás');
    // a lap visszajövő változása (pl. HP) megőrzi a lejáratot
    A(`onSheets(Object.entries(SHEETS).map(([id, s]) => ({...s, id, hp: {...s.hp, cur: 20}})))`);
    eq(W.byId(p.cid).cond[0], {name: 'Paralyzed', rounds: 10, kie: s.cid, konc: s.cid, mento: {ab: 'wis', dc: 15}, forras: 'Bénítás'});
    click('#undoBtn'); eq([a, b].map(x => conds(W.byId(x.cid))), [[], []]); eq(W.byId(s.cid).conc, false);
  });
  test('mentő sebzéssel: az Alkalmaz sebzést és állapotot is ad egy lépésben; az elesett szörny nem kap, a 0 HP-s játékos igen; immunitásnál figyelmeztet', () => {
    const [s] = add(robbanas()), [gy] = add(mk('Gyenge', {hp: {max: 3}})), [im] = add(mk('Kocka', {hp: {max: 30}, condImmune: 'prone, poisoned'})), p = lapos('p1', 'Aranka', {hp: {max: 30, cur: 2}}); kij(gy, im, p);
    stubRnd(2, 2); click(mentoG(s, 'Lökés')); setVal(`.mcel .mentoTotal[data-cel="${p.cid}"]`, '1', 'input');
    has($('#mentodobas').textContent, 'Kocka – immunis: Prone');
    setVal('#mentoHp', '8', 'input'); key($('#mentoHp'), 'Enter');
    eq([gy, im, p].map(x => [W.byId(x.cid).hp, conds(W.byId(x.cid))]), [[0, []], [22, ['Prone']], [0, ['Prone']]]);
    click('#undoBtn'); eq([gy, im, p].map(x => [W.byId(x.cid).hp, conds(W.byId(x.cid))]), [[3, []], [30, []], [2, []]]);
  });
  test('a DM átírhatja: ki / be, lejárat, koncentráció, ismételt mentő, kézi állapot; a támadó saját körének vége nem számít', () => {
    const [s] = add(robbanas()), [a] = add(mk('Ork', {hp: {max: 30}})); s.init = 20; a.init = 10; W.render(); lep(1); kij(a);
    stubRnd(2); click(mentoG(s, 'Lökés'));
    const ido = i => `#mentodobas .kondiIdo[data-i="${i}"]`;
    eq($(ido(0)).value, ''); setVal(ido(0), 'tv'); click('#mentodobas .kondik [data-act="kondiKi"]'); eq($('#mentodobas .kondik [data-act="kondiKi"]').getAttribute('aria-pressed'), 'false');
    ok(!$('#mentodobas .kondiKap'), 'nincs bejelölt'); click('#mentodobas .kondik [data-act="kondiKi"]');
    setVal('#mentodobas .kondiUj', 'Blinded'); setVal(ido(1), '3'); const m = $('#mentodobas .kondiMento[data-i="1"]'); m.checked = true; setVal(m, 'on');
    ok(!$('#mentodobas .kondiKonc'), 'nem koncentrációs'); click('#mentodobas [data-act="mentoAlkalmaz"]');
    eq(a.cond, [{name: 'Prone', rounds: 2, vege: true, kie: s.cid, forras: 'Lökés'}, {name: 'Blinded', rounds: 3, kie: s.cid, mento: {ab: 'str', dc: 12}, forras: 'Lökés'}]);
    has(A('lejaratSzoveg')(a, a.cond[0]), 'következő köre végéig'); has(A('lejaratSzoveg')(a, a.cond[1]), 'még 3 kör');
    lep(1); eq(conds(a), ['Prone', 'Blinded'], 'a mostani kör vége nem számít');
  });
  test('célzás: találatkor járó állapot mentő nélkül, sebzés nélkül is alkalmazható; mentőhöz kötötthöz kell a mentő, siker esetén nem jár', () => {
    const [s] = add(szoritas()), [a] = add(mk('Ork', {hp: {max: 30}})); kij(a);
    stubRnd(15); click(`${tile(s)} .atk .roll.hit`); has($('#celzas').textContent, 'Állapot:');
    click('#celzas [data-act="celzasAlkalmaz"]'); eq([a.hp, conds(a)], [30, ['Grappled', 'Restrained']]); hasNot(allLog(), '0 sebzés');
    const [p] = add(marás()), [b] = add(mk('Farkas', {hp: {max: 30}})); click(`${tile(a)} [data-act="kijelol"]`); kij(b);
    const tamad = () => { stubRnd(15); click(`${tile(p)} .atk .roll.hit`); };
    tamad(); setVal('#celzasHp', '4', 'input'); click('#celzas [data-act="celzasAlkalmaz"]'); eq([b.hp, conds(b)], [30, []]); has(lastLog(), 'előbb a mentő kell az állapothoz');
    stubRnd(19); click('#celzas .dobok [data-mento]'); click('#celzas [data-act="celzasAlkalmaz"]'); eq([b.hp, conds(b)], [26, []], 'sikerült mentő');
    tamad(); stubRnd(2); click('#celzas .dobok [data-mento]'); setVal('#celzasHp', '1', 'input'); click('#celzas [data-act="celzasAlkalmaz"]'); eq([b.hp, conds(b)], [25, ['Poisoned']]);
    click('#undoBtn'); eq([W.byId(b.cid).hp, conds(W.byId(b.cid))], [26, []]);
  });
  test('sebzés nélküli mentős akció gombja a csempén is megjelenik', () => {
    const [s] = add(benito()); ok($(mentoG(s, 'Bénítás')));
  });
  test('koncentráció vége minden úton leveszi a kötött állapotot; a sebzéstől megtörő a ↩ Visszavonással együtt jön vissza', () => {
    const kotott = () => { A('S.enc = {list: [], round: 1, active: null}'); const [m] = add(mk('Mágus', {hp: {max: 30}})), [a] = add(mk('Ork', {hp: {max: 30}})); m.conc = true; a.cond = [{name: 'Paralyzed', rounds: 10, konc: m.cid, kie: m.cid}, {name: 'Prone', rounds: null}]; W.render(); return [m, a]; };
    const utak = {
      'C gomb': m => click(`${tile(m)} .t-foot [data-act="toggleConc"]`),
      'sebzés 0 HP-ig': m => { setVal(`${tile(m)} .hpin`, '40', 'input'); key($(`${tile(m)} .hpin`), 'Enter'); },
      'cselekvésképtelen': m => { click(`${tile(m)} [data-act="condNyit"]`); click('#modalBox [data-n="Stunned"]'); },
      'elbukott koncentráció-mentő': m => { click(`${tile(m)} [data-act="dmg"]`); setVal(`${tile(m)} .hpin`, '5', 'input'); click(`${tile(m)} [data-act="dmg"]`); click(`${tile(m)} [data-act="koncBukas"]`); },
      'halott jelölés': m => click(`${tile(m)} [data-act="toggleDead"]`),
      'eltávolítás': m => click(`${tile(m)} [data-act="remove"]`),
      'oldalpanel jelölő': m => { A(`selected = '${m.cid}'`); A('tovabbiakNyitva = true'); W.render(); const c = $('#detail [data-f="conc"]'); c.checked = false; setVal(c, 'on'); },
    };
    for (const [nev, ut] of Object.entries(utak)) { const [m, a] = kotott(); ut(m); eq(conds(W.byId(a.cid)), ['Prone'], nev); }
    const [m, a] = kotott(); setVal(`${tile(m)} .hpin`, '40', 'input'); key($(`${tile(m)} .hpin`), 'Enter'); click('#undoBtn');
    eq([W.byId(m.cid).conc, W.byId(a.cid).cond], [true, [{name: 'Paralyzed', rounds: 10, konc: m.cid, kie: m.cid}, {name: 'Prone', rounds: null}]]);
  });
  test('1 perces varázslat: a célpont 10. köre végén még van mentő, a támadó 11. köre elején jár le', () => {
    const [a, b] = harom(); lep(1);
    A('kondikFel')(a.cid, 'Bénítás', [[b, [{name: 'Paralyzed', rounds: 10, vege: false, kie: 'tamado', mento: true}]]], {ab: 'wis', dc: 15});
    for (let k = 1; k <= 10; k++) {
      lep(1); lep(1);  // b vége, c következik
      eq([conds(b), elso(b).mento.var], [['Paralyzed'], true], k + '. kör'); delete elso(b).mento.var;
      lep(1);  // a eleje
    }
    eq(conds(b), []);
  });
  test('régi mentés ({name, rounds}) betöltve ugyanúgy lép; a telefonon abbahagyott koncentráció is leveszi a kötött állapotot', async () => {
    const [a, b] = harom(); b.cond = W.Szerzodes.normCombatant({c: mk(), cond: [{name: 'Prone', rounds: 1}]}).cond; lep(1); lep(1); eq(conds(b), []);
    const p = lapos('p1', 'Aranka', {concentration: 'Bless'}); eq(p.conc, true);
    a.cond = [{name: 'Paralyzed', rounds: 10, konc: p.cid}];
    A(`onSheets(Object.entries(SHEETS).map(([id, s]) => ({...s, id, concentration: ''})))`); eq(conds(a), []);
  });
  test('új koncentrációs varázslat (✨ Cast, vagy másik alkalmazott) a régihez tartozót leveszi; ugyanazt nem', () => {
    const [m] = add(mk('Mágus')), [a] = add(mk('Ork')); m.conc = true; const k = {name: 'Paralyzed', rounds: 10, konc: m.cid, forras: 'Bénítás'}; a.cond = [k];
    A('npcCast')(m, {nev: 'Bénítás', konc: true}); eq(conds(a), ['Paralyzed']);
    A('npcCast')(m, {nev: 'Másik', konc: true}); eq(conds(a), []);
    a.cond = [k];
    A('kondikFel')(m.cid, 'Háló', [[a, [{name: 'Restrained', rounds: null, konc: true}]]], null); eq([conds(a), m.conc], [['Restrained'], true]);
    A('kondikFel')(m.cid, 'Semmi', [[a, [{name: 'Prone', rounds: null}]]], null); eq(conds(a), ['Restrained', 'Prone']);
  });
  const pillanatkep = lapok => A(`onSheets(${JSON.stringify(lapok)})`), lapok = () => Object.entries(A('SHEETS')).map(([id, s]) => structuredClone({...s, id}));
  const felhobe = async (...idk) => { const f = makeFakeDb({'dmscreen/state': {enc: {list: [], round: 1, active: null}, settings: {}}, 'access/players': {emails: []},
    ...Object.fromEntries(idk.map(id => ['dmscreen_library/' + id, {...pc(id.toUpperCase(), 5), id, owner: 'a@x.hu'}])), ...Object.fromEntries(idk.map(id => ['sheets/' + id, {...W.Sheet.norm({name: id.toUpperCase(), owner: 'a@x.hu', classes: [{name: 'Cleric', level: 5}], hp: {max: 30, cur: 30}}), id}]))});
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db}); f.emit('sheets'); await mentve(); return f; };
  test('a telefon közbeni írásakor érkező, a felrakás előtti lap-pillanatkép nem veszi le az állapotot és nem törli a lejáratát', async () => {
    const f = await felhobe('p1', 'p2'); const [a, b] = ['p1', 'p2'].map(id => A(`addToEncounter(S.library.find(c => c.id === '${id}'))`)[0]), [o] = add(mk('Ork')); W.save(); await mentve();
    const regi = lapok(); regi.forEach(s => { s.updatedAt = '2020-01-01T00:00:00.000Z'; s.hp.cur = 25; });
    A('kondikFel')(a.cid, 'Bénítás', [[b, [{name: 'Paralyzed', rounds: 10, kie: 'tamado', konc: true, mento: true}]], [o, [{name: 'Paralyzed', rounds: 10, kie: 'tamado', konc: true}]]], {ab: 'wis', dc: 15}); W.save();
    const teljes = {name: 'Paralyzed', rounds: 10, kie: a.cid, konc: a.cid, mento: {ab: 'wis', dc: 15}, forras: 'Bénítás'};
    pillanatkep(regi); eq([W.byId(b.cid).cond, conds(W.byId(o.cid)), W.byId(a.cid).conc], [[teljes], ['Paralyzed'], true]);
    await mentve(); f.emit('sheets'); await mentve();
    eq([W.byId(b.cid).cond, conds(W.byId(o.cid)), f.store['sheets/p2'].conditions, f.store['sheets/p1'].concentration], [[teljes], ['Paralyzed'], ['Paralyzed'], 'Bénítás']);
    // az írás utáni pillanatkép (a telefon változásával) érvényesül
    f.store['sheets/p2'].hp.cur = 21; f.store['sheets/p2'].updatedAt = '2030-01-01T00:00:00.000Z'; f.emit('sheets'); eq([W.byId(b.cid).hp, W.byId(b.cid).cond], [21, [teljes]]);
  });
  test('lapos támadó: az új varázslat neve a lapra kerül, a régi hatása le, ↩ visszahozza; a telefonon váltott koncentráció a régi állapotát leveszi, a helykitöltő nem', async () => {
    const p = lapos('p1', 'Aranka', {concentration: 'Bless', conditions: ['Bless']}), [o] = add(mk('Ork')), x = () => W.byId(p.cid), lap = () => [A('SHEETS.p1.concentration'), [...A('SHEETS.p1.conditions')]];
    W.save(); await mentve(); const elotte = A('harcPillanat()');
    A('kondikFel')(p.cid, 'Bénítás', [[o, [{name: 'Paralyzed', rounds: 10, konc: true}]]], null); A('lepesMent')(elotte, 'próba'); W.save(); await mentve(); eq([lap(), conds(x())], [['Bénítás', []], []]);
    W.visszavon(); await mentve(); eq([lap(), conds(x()), conds(W.byId(o.cid))], [['Bless', ['Bless']], ['Bless'], []]);
    const koncra = n => pillanatkep(lapok().map(s => ({...s, concentration: n})));
    // ha közben a játékos a telefonján mást választott, a visszavonás azt nem írja felül
    const e2 = A('harcPillanat()'); A('kondikFel')(p.cid, 'Bénítás', [[W.byId(o.cid), [{name: 'Paralyzed', rounds: 10, konc: true}]]], null); A('lepesMent')(e2, 'próba'); W.save(); await mentve();
    koncra('Haste'); W.visszavon(); await mentve(); eq(lap()[0], 'Haste'); koncra('Bless');
    const cel = W.byId(o.cid); cel.cond = [{name: 'Paralyzed', rounds: 10, konc: p.cid, forras: 'Bless'}];
    koncra('Koncentráció'); eq(conds(cel), ['Paralyzed']); koncra('Bless'); eq(conds(cel), ['Paralyzed']); koncra('Haste'); eq(conds(cel), []);
  });
  test('több példányos lapos NPC régi mentésből: az Exhaustion a lap szintjével indul, egyedül maradva sem íródik 0-ra', async () => {
    A(`S.library.push(normCreature(${JSON.stringify({...mk('Őr', {kind: 'npc'}), id: 'n1'})}))`); W.createSheet('n1', {name: 'Őr', exhaustion: 2, classes: [{name: 'Fighter', level: 3}], hp: {max: 20, cur: 20}});
    const l = A(`addToEncounter(S.library.find(c => c.id === 'n1'), 2)`); l.forEach(x => { delete x.exh; delete A('cshadow')[x.cid]; });
    W.save(); await mentve(); eq(l.map(x => x.exh), [2, 2]);
    A(`S.enc.list = S.enc.list.filter(x => x.cid !== '${l[1].cid}')`); W.save(); await mentve(); eq(A('SHEETS.n1.exhaustion'), 2);
  });
  test('Alkalmaz után ✨ Cast: a szintet is tartalmazó sornév („Háló (2. szint)”) ugyanaz a varázslat; elesett támadó koncentrációs állapota nem kerül fel; újradobás törli a kézi „kap” döntést', () => {
    const [m] = add(mk('Mágus')), [a] = add(mk('Ork'));
    A('kondikFel')(m.cid, 'Háló (2. szint)', [[a, [{name: 'Restrained', rounds: null, konc: true}]]], null); eq(a.cond[0].forras, 'Háló'); A('npcCast')(m, {nev: 'Háló', konc: true}); eq(conds(a), ['Restrained']);
    a.cond = []; m.conc = false; m.dead = true; A('kondikFel')(m.cid, 'Háló', [[a, [{name: 'Restrained', rounds: null, konc: true}, {name: 'Prone', rounds: null}]]], null); eq([conds(a), m.conc], [['Prone'], false]);
    const kor = {ab: 'wis', dc: 15, celok: []}, cel = {cid: a.cid, total: 3, arany: null, kap: false}; stubRnd(2); A('mentoDob')(kor, cel); eq(A('kondiKapja')(kor, cel), true);
  });
  test('lapos harcos Exhaustion: a ＋ Állapot ablakból szint +1, a lapra megy; − / ＋ az ablakban; a lapról jövő is átjön; visszavonható', async () => {
    const p = lapos('p1', 'Aranka', {exhaustion: 1}), x = () => W.byId(p.cid), lap = () => A('SHEETS.p1.exhaustion');
    eq(x().exh, 1); await mentve();
    click(`${tile(p)} [data-act="condNyit"]`); click('#modalBox [data-n="Exhaustion"]'); eq([x().exh, conds(x())], [2, []]); has(lastLog(), 'Exhaustion 2');
    await mentve(); eq(lap(), 2); eq(W.publicView().list[0].cond, ['Exhaustion']);
    click('#undoBtn'); await mentve(); eq([x().exh, lap()], [1, 1]);
    click(`${tile(p)} [data-act="exhInfo"]`); click('#modalBox [data-act="exhValt"][data-d="-1"]'); eq([x().exh, $('#modal').hidden], [undefined, true]); ok(!$(`${tile(p)} [data-act="exhInfo"]`));
    await mentve(); eq(lap(), 0);
    A(`onSheets(Object.entries(SHEETS).map(([id, s]) => ({...s, id, exhaustion: 4})))`); W.render(); eq(x().exh, 4);
    click(`${tile(p)} [data-act="exhInfo"]`); click('#modalBox [data-act="exhValt"][data-d="1"]'); has($('#modalBox h2').textContent, 'Exhaustion 5'); W.closeModal(); await mentve(); eq(lap(), 5);
    // lap nélkül marad sima állapot
    const [o] = add(mk('Ork')); A('allapotFel')([o], 'Exhaustion'); eq([conds(o), o.exh], [['Exhaustion'], undefined]);
  });
  test('lapos harcos kitett varázslata: a szabálykönyv szövegéből és időtartamából; koncentrációs; a sáv elemei nem futtatnak beszúrt kódot', () => {
    A(`rulebook = ${JSON.stringify({version: 't', counts: {}, rb: {spells: [{n: 'Teszt Bilincs', l: 2, sc: 'enchantment', d: 'Concentration, up to 1 minute', k: true, tx: 'The target must succeed on a Wisdom saving throw or be paralyzed for the duration. At the end of each of its turns, the target can make another Wisdom saving throw.'}]}})}`);
    const p = lapos('p1', 'Aranka', {spellcasting: {ability: 'wis', slots: [2, 2]}, spells: [{name: 'Teszt Bilincs', level: 2, prepared: true, harc: true}]}), [a] = add(mk(XSS + XQ, {condImmune: 'Paralyzed'})); kij(a);
    stubRnd(2); click(mentoG(p, 'Teszt Bilincs'));
    eq(A('mentodobas.kondik').map(k => [k.name, k.rounds, k.konc, k.mento, k.pipa]), [['Paralyzed', 10, true, true, true]]); assertNoXss();
    click('#mentodobas [data-act="mentoAlkalmaz"]'); eq([elso(a).konc, p.conc], [p.cid, true]); assertNoXss();
    A('rulebook = null');
  });
});
