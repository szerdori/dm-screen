// DM Screen – regressziós tesztek: telefonos karakterlap, 3. rész: fegyverek, szerkesztés, faj és háttér, hatások, HP, hangolás.
// A keret és a közös segédek: tests/keret.js. A fájlok a tests/index.html sorrendjében töltődnek; egy fájl a korábbiak segédeit használhatja.
'use strict';

describe('Telefonos karakterlap (karakter.html)', () => {
  ktest('a fegyver sebzésgombja: közelharci (wdmg:melee, a Rage és más melee-hatás ide jön) vagy távolra is használható (wdmg; a dobófegyver is)', () => {
    const at = (name, note = '') => ({name, hit: '+5', dmg: '1d6+3 piercing', note});
    openSheet({attacks: [at('Longsword'), at('Dagger', 'finesse, light'), at('Longbow', 'range 150/600'), at('Javelin', 'Thrown · range 30/120'), at('Hand Crossbows'), at('Elbow Strike')],
      inventory: ['Longsword', 'Dagger', 'Longbow', 'Javelin', 'Hand Crossbows', 'Elbow Strike'].map(name => ({name, qty: 1, equipped: true}))});
    const kind = n => kqa('[data-act="dmg"]').find(b => b.dataset.label === n + ' – sebzés')?.dataset.kind;
    eq(['Longsword', 'Dagger', 'Longbow', 'Javelin', 'Hand Crossbows', 'Elbow Strike'].map(kind), ['wdmg:melee', 'wdmg:melee', 'wdmg', 'wdmg', 'wdmg', 'wdmg:melee']);
  });
  ktest('dobás a lapra is felkerül (rolls, legújabb elöl, legfeljebb 15) a DM Screen naplójához; idegen lapnál nem ír', () => {
    openSheet();
    kclick('[data-tab="kep"]');
    K.rnd = () => 15;
    const stealth = kqa('.li').find(r => r.textContent.includes('Stealth'));
    kclick(stealth.querySelector('[data-act="d20"]'));
    const u = lastUpdate();
    eq(Object.keys(u).sort(), ['rolls', 'updatedAt', 'updatedBy'], 'csak a dobások');
    eq([u.rolls.length, u.rolls[0].total, u.rolls[0].nat], [1, '22', 15]); has(u.rolls[0].label, 'Stealth'); ok(u.rolls[0].at, 'időponttal');
    kclick('[data-tab="harc"]');
    for (let i = 0; i < 16; i++) kclick(kqa('[data-act="dmg"]').find(b => b.dataset.expr === '1d6+3'));
    eq([lastUpdate().rolls.length, lastUpdate().rolls[0].total, lastUpdate().rolls[0].nat, lastUpdate().rolls.at(-1).total], [15, '18', 0, '18'], 'legfeljebb 15, a régi d20 kiesett');
    klog.length = 0;
    openSheet({owner: 'b@x.hu'}, 'a@x.hu');
    for (const b of kqa('[data-act="d20"]').slice(0, 1)) kclick(b);
    eq(klog.filter(l => l[0] === 'update').length, 0, 'más lapjára nem ír');
  });
  ktest('erőforrások és spell slotok pöttyei; short és long rest', () => {
    openSheet({resources: [{name: 'Ki', max: 3, used: 0, reset: 'short'}], spellcasting: {ability: 'int', slots: [2], used: [0]}});
    kclick(kq('[data-act="res"][data-j="1"]')); eq(lastUpdate().resources[0].used, 2);
    kclick(kq('[data-act="res"][data-j="1"]')); eq(lastUpdate().resources[0].used, 1, 'ugyanarra még egyszer: egyel vissza');
    kclick('[data-act="shortRest"]'); eq(lastUpdate().resources[0].used, 0);
    kclick('[data-tab="var"]');
    has(ktext(), 'spell save DC 11');
    kclick(kq('[data-act="slot"][data-j="0"]')); eq(lastUpdate().spellcasting.used[0], 1);
    kclick('[data-tab="harc"]'); kclick('[data-act="longRest"]');
    eq([lastUpdate().spellcasting.used[0], lastUpdate().hp.cur], [0, 24]);
  });
  ktest('varázslat a szabálykönyvből (osztálylista szűrő), leírás, bekészítés, saját varázslat', async () => {
    K.KApp.setRulebook({version: 'v1', rb: await fakeRb()});
    openSheet({classes: [{name: 'Wizard', level: 5}]});
    kclick('[data-tab="var"]');
    kset('#spellQ', 'to', 'input');
    has(kq('#spellRes').textContent, 'Toll the Dead');
    kset('#spellQ', 'bless', 'input'); has(kq('#spellRes').textContent, 'Nincs találat az osztályaid listáján', 'Bless nem Wizard-spell');
    kset('#spellMine', false); has(kq('#spellRes').textContent, 'Bless');
    kset('#spellQ', 'fireb', 'input'); kclick(kq('#spellRes [data-act="spellAdd"]'));
    eq(lastUpdate().spells, [{name: 'Fireball', level: 3, prepared: false, always: false, note: '', ref: 'Fireball|PHB'}]);
    has(ktext(), '3rd level · evocation'); has(ktext(), '8d6 fire');
    kset(kq('[data-act="prep"]'), true); eq(lastUpdate().spells[0].prepared, true);
    kset('#spellNew', 'Ködös homály', 'input'); kset('#spellNewL', '2'); kclick('[data-act="spellCustom"]');
    eq(lastUpdate().spells.map(s => [s.name, s.level]), [['Fireball', 3], ['Ködös homály', 2]]);
  });
  ktest('felszerelés: tárgy a szabálykönyvből (variáns is), felszerelve, darabszám, pénz, saját tárgy', async () => {
    K.KApp.setRulebook({version: 'v1', rb: await fakeRb()});
    openSheet({inventory: []});
    kclick('[data-tab="fel"]');
    kset('#itemQ', '+1 long', 'input'); kclick(kq('#itemRes [data-act="itemAdd"]'));
    eq(lastUpdate().inventory.map(i => [i.name, i.qty, i.ref, i.magic]), [['+1 Longsword', 1, '+1 Longsword|DMG', true]]);
    has(ktext(), 'You have a +1 bonus');
    kset(kq('[data-act="equip"]'), true); eq(lastUpdate().inventory[0].equipped, true);
    kclick(kq('[data-act="qty"][data-d="1"]')); eq(lastUpdate().inventory[0].qty, 2);
    kset(kq('[data-coin="gp"]'), '42'); eq(lastUpdate().currency.gp, 42);
    kset('#itemNew', 'Nagymama medálja', 'input'); kclick('[data-act="itemCustom"]');
    eq(lastUpdate().inventory.at(-1).name, 'Nagymama medálja');
  });
  ktest('alapadatok: osztály átírása, slotok az osztály alapján, mentés; a szint a csapat felé is', () => {
    openSheet({spells: [{name: 'Fire Bolt', level: 0}]});
    kclick('[data-tab="adat"]');
    const fm = kq('#edForm');
    fm.elements.cl_name_0.value = 'Wizard'; fm.elements.cl_sub_0.value = ''; fm.elements.cl_lvl_0.value = '5'; fm.elements.ab_int.value = '16';
    kclick('[data-act="slotsAuto"]');
    eq([kq('#edForm').elements.slot_0.value, kq('#edForm').elements.slot_2.value, kq('#edForm').elements.cl_lvl_0.value], ['4', '2', '5'], 'a beírt értékek megmaradtak');
    kclick('[data-act="rowAdd"][data-list="attacks"]'); ok(kq('#edForm').elements.at_name_2, 'új támadás sor');
    kq('#edForm').elements.at_name_2.value = 'Fire Bolt'; kq('#edForm').elements.at_dmg_2.value = '2d10 fire';
    kclick('[data-act="edSave"]');
    const u = lastUpdate();
    eq([u.classes[0].name, u.classes[0].level, u.spellcasting.slots.slice(0, 3), u.abilities.int, u.attacks.at(-1).name], ['Wizard', 5, [4, 3, 2], 16, 'Fire Bolt']);
    ok(!('hp' in u), 'a változatlan HP nem íródik'); eq(K.eval('sheets.get("p1").hp'), {max: 24, cur: 24, temp: 0}, 'a jelenlegi HP nem változik');
    eq(klog.filter(l => l[0] === 'pub').at(-1)[2].level, 'Szint 5');
    has(ktext(), 'Wizard 5');
  });
  ktest('más lapja csak olvasható; DM-ként minden lap látszik és írható', () => {
    openSheet({owner: 'b@x.hu'});
    ok(!kq('#hpIn'), 'nem szerkeszthető'); has(ktext(), 'csak olvasható');
    kclick('[data-tab="adat"]'); ok(kq('.chips') && !kq('#edForm'), 'az AC-sor látszik, az űrlap nem');
  });
  ktest('DM nézet: minden karakterlap a listában, és írható', () => {
    K.KApp.setAuth({status: 'signedIn', email: 'dm@x.hu', dm: true});
    K.KApp.setSheets([{...sheetDoc(), id: 'p1'}, {...sheetDoc({name: 'Bori', owner: 'b@x.hu'}), id: 'p2'}]);
    has(ktext(), 'Minden karakterlap (DM)'); eq(kqa('a.card').map(a => a.getAttribute('href')).sort(), ['#lap/p1', '#lap/p2']);
    K.location.hash = '#lap/p2'; K.route();
    ok(kq('#hpIn'), 'a DM írhatja');
  });
  ktest('befecskendezett kód a lapon: egyik fülön sem fut le', async () => {
    K.KApp.setRulebook({version: 'v1', rb: await fakeRb()});
    K.__xss = 0;
    openSheet({name: XSS, race: XSS, portrait: 'javascript:window.__xss=1', classes: [{name: XSS, subclass: XQ, level: XQ}], acNote: XQ, speed: XSS,
      attacks: [{name: XSS, hit: XQ, dmg: XSS, note: XSS}], resources: [{name: XSS, max: 2}], features: [{name: XSS, text: XSS, src: XQ}],
      spells: [{name: XSS, level: 1, note: XSS, ref: XQ}], inventory: [{name: XSS, note: XQ, container: XSS, ref: XQ}], conditions: [XSS], notes: XSS,
      profs: {armor: XSS, tools: XQ}, senses: XSS});
    for (const t of ['harc', 'kep', 'var', 'fel', 'adat', 'jegyz']) {
      kclick(`[data-tab="${t}"]`);
      eq(K.document.querySelectorAll('main [onmouseover], main img[src="x"]').length, 0, t + ' fül');
    }
    K.location.hash = ''; K.route();
    eq(K.document.querySelectorAll('main [onmouseover], main img[src="x"]').length, 0, 'lista');
    ok(!K.__xss, 'lefutott a kód');
  });
  ktest('szabálymotoros lap: újraszámolás és mezőnkénti írás betöltéskor, felszereléskor, kézi átírásnál (felülírás); szabálykönyv nélkül nem', () => {
    const doc = {auto: true, build: {race: 'Dwarf|PHB', subrace: 'Hill|PHB', base: {str: 16, dex: 14, con: 14}, levels: lv('Barbarian', 5)},
      inventory: [{name: 'Shield', qty: 1}, {name: 'Longsword', qty: 1, equipped: true}], attacks: []};
    K.KApp.setRulebook(null);
    openSheet(doc);
    eq(klog, [], 'szabálykönyv nélkül a faj hatása hiányozna: nem ír');
    K.KApp.setRulebook({version: 'v1', rb: rb3()});
    let u = lastUpdate();
    eq([u.ac, u.hp?.max, u.hp?.cur, u.speed, u.abilities?.con, u.cache?.saves?.con, u.classes?.[0]], [15, 60, 24, '35 ft.', 16, 6, {name: 'Barbarian', subclass: '', level: 5, hitDie: 12}]);
    ok(u.features.some(f => f.name === 'Rage' && f.auto) && u.features.some(f => f.name === 'Sneak Attack' && !f.auto), 'a számolt jellemzők a saját mellé');
    eq(klog.filter(l => l[0] === 'pub').at(-1)[2], {hp: {cur: 24, max: 60}, ac: 15, name: 'Minta Tolvaj', level: 'Szint 5'}, 'a csapat felé ugyanaz a nyilvános rész');
    has(ktext(), 'Barbarian 5');
    // a visszajött saját írás (és a csak HP-t érintő változás) nem számol újra
    const n = klog.length;
    K.KApp.setSheets([{...K.eval('sheets.get("p1")'), id: 'p1'}]);
    eq(klog.length, n, 'a visszajött saját írás nem ír újra');
    K.patch({hp: {max: 60, cur: 20, temp: 0}});
    eq(Object.keys(lastUpdate()).sort(), ['hp', 'updatedAt', 'updatedBy']);
    // pajzs felvétele → AC újraszámolva, ugyanabban az írásban
    kclick('[data-tab="fel"]');
    kset(kq('[data-act="equip"][data-i="0"]'), true);
    u = lastUpdate();
    eq([u.inventory?.[0].equipped, u.ac], [true, 17]);
    // kézi AC a Számolt értékeknél (✎) → felülírás (ov), az újraszámolás után is megmarad
    kclick('[data-tab="adat"]');
    kset(kq('[data-ov="ac"]'), '19');
    u = lastUpdate();
    eq([u.ac, u.ov], [19, {ac: 19}]);
    eq([K.eval('sheets.get("p1").ac'), K.eval('sheets.get("p1").ov')], [19, {ac: 19}]);
    // új szabálykönyv-verzió: újraszámol (itt nincs mit változtatni)
    const m = klog.length;
    K.KApp.setRulebook({version: 'v2', rb: rb3()});
    eq(klog.length, m, 'azonos eredménynél nem ír');
  });
  ktest('leírás választás előtt: a feat, a Fighting Style és a varázslat neve a leírást nyitja, onnan választható; egy helynél a másik pipa cserél; a keresőből is; gonosz szöveg nem fut', () => {
    K.__xss = 0;
    const rb = rb3(), pop = () => kq('#infoPop'), nev = (k, v) => kqa('[data-act="leiras"]').find(e => e.dataset.chk === k && e.dataset.ref === v);
    rb.feats.push({n: 'Grappler', s: 'PHB', pre: 'STR 13', tx: 'Fogás ' + XSS}, {n: XSS, s: 'PHB', pre: XQ, tx: XQ});
    rb.optfeatures[1].tx = 'Távolsági +2 ' + XSS;
    rb.spells.push({n: 'Fire Bolt', s: 'PHB', l: 0, sc: 'evocation', t: '1 action', r: '120 feet', c: 'V, S', d: 'Instantaneous', cl: ['Wizard'], tx: 'Tűzcsóva ' + XSS});
    K.KApp.setRulebook({version: 'v1', rb});
    openSheet({auto: true, build: {race: 'Human|PHB', subrace: 'Variant|PHB', base: {str: 15, dex: 14, con: 13}, levels: lv('Fighter', 4)}, inventory: [], attacks: [], resources: [], features: []});
    kclick('[data-tab="adat"]');
    ok(!kq('select[data-ch="subrace:feat"]') && kcb('subrace:feat', 'Alert|PHB'), 'a feat pipás lista, nem legördülő');
    has(kq('#ch-subrace_feat').textContent, 'A névre koppintva');
    // a névre koppintás nem pipál, csak a leírást nyitja
    const m = klog.length;
    kclick(nev('subrace:feat', 'Alert|PHB'));
    eq(klog.length, m, 'nem írt'); ok(!kcb('subrace:feat', 'Alert|PHB').checked, 'nem pipált');
    ok(!pop().hidden); has(pop().textContent, 'Éber.'); has(pop().textContent, '＋ Kiválasztom');
    kclick(pop().querySelector('[data-act="leirasValaszt"]'));
    ok(pop().hidden, 'bezárult'); eq(lastUpdate().build.ch['subrace:feat'], ['Alert|PHB']);
    kclick(nev('subrace:feat', 'Alert|PHB')); has(pop().textContent, 'Leveszem'); kclick(pop().querySelector('[data-act="infoClose"]')); ok(pop().hidden);
    // a feltétel és a gonosz szöveg; egy helynél a másik pipa lecseréli az előzőt
    kclick(nev('subrace:feat', 'Grappler|PHB')); has(pop().textContent, 'Feltétel: STR 13'); has(pop().textContent, 'Fogás <img');
    kclick(pop().querySelector('[data-act="leirasValaszt"]')); eq(lastUpdate().build.ch['subrace:feat'], ['Grappler|PHB'], 'csere');
    kclick(nev('subrace:feat', XSS + '|PHB')); has(pop().textContent, XQ);
    eq(K.document.querySelectorAll('[onmouseover], img[src="x"]').length, 0, 'a felugró ablakban sincs befecskendezés');
    kclick(pop().querySelector('[data-act="infoClose"]'));
    // az ASI-hely feat módja is lista; a máshol felvett feat szürke, a leírásban „Most nem választható”
    kset(kq('[data-ch="Fighter:4:asi"][data-asi="mode"]'), 'feat');
    ok(kcb('Fighter:4:asi', 'Grappler|PHB').disabled, 'máshol felvett');
    kclick(nev('Fighter:4:asi', 'Grappler|PHB')); has(pop().textContent, 'Most nem választható'); ok(!pop().querySelector('[data-act="leirasValaszt"]'));
    kclick(nev('Fighter:4:asi', 'Alert|PHB')); kclick(pop().querySelector('[data-act="leirasValaszt"]'));
    eq(lastUpdate().build.ch['Fighter:4:asi'], {feat: 'Alert|PHB'});
    // Fighting Style
    kclick(nev('Fighter:opt:Fighting Style', 'Archery|PHB')); has(pop().textContent, 'Távolsági +2'); kclick(pop().querySelector('[data-act="leirasValaszt"]'));
    eq(lastUpdate().build.ch['Fighter:opt:Fighting Style'], ['Archery|PHB']);
    // varázslat a Felépítés választójában (Wizard cantrip): szint, iskola, idő, távolság, komponens, időtartam, szöveg
    openSheet({auto: true, build: {race: 'Human|PHB', subrace: 'Human (alap)|PHB', base: {int: 15}, levels: lv('Wizard', 1)}, inventory: [], attacks: [], resources: [], features: [], spells: []});
    kclick('[data-tab="adat"]');
    kclick(nev('Wizard:cantrips', 'Fire Bolt|PHB'));
    has(pop().textContent, 'Cantrip · evocation · 1 action · 120 feet · V, S · Instantaneous'); has(pop().textContent, 'Tűzcsóva');
    kclick(pop().querySelector('[data-act="leirasValaszt"]'));
    ok(lastUpdate().build.spells.Wizard.cantrips.includes('Fire Bolt|PHB'), 'kiválasztva');
    // a Varázslat fül keresője: a névre koppintva leírás, onnan „Hozzáadom a laphoz”
    openSheet({classes: [{name: 'Wizard', level: 1}], spells: []});
    kclick('[data-tab="var"]'); kset('#spellQ', 'fire', 'input');
    kclick(kq('#spellRes [data-act="leiras"]')); has(pop().textContent, 'Tűzcsóva'); has(pop().textContent, 'Hozzáadom a laphoz');
    kclick(pop().querySelector('[data-act="leirasValaszt"]')); eq(lastUpdate().spells.map(x => x.name), ['Fire Bolt']);
    // a feat keresője
    kclick('[data-tab="kep"]'); kset('#featQ', 'grap', 'input');
    kclick(kq('#featRes [data-act="leiras"]')); has(pop().textContent, 'Feltétel: STR 13');
    kclick(pop().querySelector('[data-act="leirasValaszt"]')); ok(lastUpdate().features.some(f => f.name === 'Grappler'), 'felvéve');
    kset('#featQ', 'grap', 'input'); kclick(kq('#featRes [data-act="leiras"]')); ok(!pop().querySelector('[data-act="leirasValaszt"]'), 'ami megvan, nem vehető fel újra');
    kclick(pop().querySelector('[data-act="infoClose"]'));
    eq(K.document.querySelectorAll('[onmouseover], img[src="x"]').length, 0); ok(!K.__xss, 'lefutott a kód');
    K.eval('for (const k in asiMode) delete asiMode[k]');   // az ASI-hely feat módja a következő tesztre ne maradjon meg
  });
  ktest('Felépítés-fül: választók (képesség, feat, Fighting Style, ASI, alosztály), Teendők, ✎ felülírás és visszaállítás, szint-HP, név', () => {
    K.KApp.setRulebook({version: 'v1', rb: rb3()});
    openSheet({auto: true, build: {race: 'Human|PHB', subrace: 'Variant|PHB', base: {str: 15, dex: 14, con: 13}, levels: lv('Fighter', 4)}, inventory: [], attacks: [], resources: [], features: []});
    has(kq('.todobar').textContent, 'Teendők (5)');
    kclick('[data-act="todoGo"]');
    ok(kq('details[data-key="todos"]').open, 'a teendőlista nyitva'); eq(K.eval('view.tab'), 'adat');
    const abBox = a => kqa('[data-ch="subrace:ability"]').find(e => e.value === a);
    kset(abBox('str'), true); eq(lastUpdate().build.ch['subrace:ability'], ['str']);
    kset(abBox('con'), true);
    ok(abBox('dex').disabled && !abBox('str').disabled, 'két választás után a többi tiltva');
    kset(kcb('subrace:feat', 'Alert|PHB'), true); eq(lastUpdate().build.ch['subrace:feat'], ['Alert|PHB']);
    kset(kcb('Fighter:opt:Fighting Style', 'Archery|PHB'), true);
    kset(kq('[data-ch="Fighter:4:asi"][data-asi="a0"]'), 'dex'); has(ktext(), 'Még 1 pont');
    kset(kq('[data-ch="Fighter:4:asi"][data-asi="a1"]'), 'dex'); eq(lastUpdate().build.ch['Fighter:4:asi'], {dex: 2});
    kset(kq('select[data-ch="Fighter:sub"]'), 'Champion|PHB'); eq(lastUpdate().build.sub, {Fighter: 'Champion|PHB'});
    const s = K.eval('sheets.get("p1")');
    eq([s.abilities.str, s.abilities.dex, s.abilities.con, K.Sheet.initiative(s), s.ac], [16, 16, 14, 8, 13]);
    ok(!kq('.todobar'), 'nincs több teendő');
    // ASI → feat módra váltás
    kset(kq('[data-ch="Fighter:4:asi"][data-asi="mode"]'), 'feat'); ok(kq('[data-ch="Fighter:4:asi"][data-asi="feat"]'), 'feat-lista');
    ok(kcb('Fighter:4:asi', 'Alert|PHB').disabled, 'a már felvett feat nem választható újra');
    // ✎ felülírás és visszaállítás
    kset(kq('[data-ov="ac"]'), '20'); eq([lastUpdate().ov, lastUpdate().ac], [{ac: 20}, 20]); has(ktext(), 'számolt: 12', 'ASI helyett feat: DEX 14');
    kclick('[data-act="ovReset"][data-key="ac"]'); eq([lastUpdate().ov, lastUpdate().ac], [{}, 12]);
    kset(kq('[data-ov="skill:stealth"]'), '2'); eq(lastUpdate().ov, {'skill:stealth': 2});
    // szintenkénti HP, alapérték; szintet a játékos nem ad
    const hp0 = K.eval('sheets.get("p1").hp.max');
    kset(kq('[data-act="lvHp"][data-i="1"]'), '10'); eq([K.eval('sheets.get("p1").build.levels[1].hp'), K.eval('sheets.get("p1").hp.max')], [10, hp0 + 4]);
    kset(kq('[data-act="bBase"][data-a="wis"]'), '12'); eq(lastUpdate().abilities?.wis, 12);
    ok(!kq('[data-act="lvAdd"]'), 'szintet csak a DM ad');
    kq('#edForm').elements.name.value = 'Új név'; kclick('[data-act="edSave"]'); eq(lastUpdate().name, 'Új név');
    ok(K.eval('sheets.get("p1").attacks').every(a => a.auto), 'a számolt támadások maradnak');
    // DM: szint hozzáadása és levétele
    openSheet({auto: true, build: {levels: lv('Fighter', 2)}}, 'dm@x.hu', true);
    kclick('[data-tab="adat"]'); kset('#lvCls', 'Paladin'); kclick('[data-act="lvAdd"]');
    eq(K.eval('sheets.get("p1").build.levels').map(l => l.c), ['Fighter', 'Fighter', 'Paladin']);
    kclick('[data-act="lvRm"]'); eq(K.eval('sheets.get("p1").build.levels').length, 2);
  });
  ktest('biztonság: hibára futó átállítás nem ír és a piszkozat megmarad; piszkozat nélküli Mentés nem ír üres lapot; régi sheet.js mellett nem ír', () => {
    K.KApp.setRulebook({version: 'v1', rb: rb3()});
    const alerts = [], origAlert = K.alert, origToAuto = K.Sheet.toAuto;
    K.alert = m => alerts.push(m);
    try {
      openSheet();
      kclick('[data-tab="adat"]');
      K.Sheet.toAuto = () => { throw new Error('próba'); };
      kclick('[data-act="toAuto"]');
      eq(klog.filter(l => l[0] === 'update'), [], 'nem írt');
      has(alerts.at(-1), 'nem változott semmi');
      ok(K.eval('draft') && kq('#edForm').elements.name.value === 'Minta Tolvaj', 'a piszkozat és az űrlap megmaradt');
      K.Sheet.toAuto = origToAuto;
      // a régi hiba: piszkozat nélkül a Mentés üres lapot írt (név, faj, osztály, skillek elvesztek)
      K.eval('draft = null');
      kclick('[data-act="edSave"]');
      eq(klog.filter(l => l[0] === 'update'), [], 'üres lap nem íródott');
      has(alerts.at(-1), 'nem mentettem');
      eq(K.eval('sheets.get("p1").name'), 'Minta Tolvaj');
      for (const a of ['rowAdd', 'slotsAuto']) { K.eval('draft = null'); kclick(`[data-act="${a}"]`); }
      eq(klog.filter(l => l[0] === 'update'), [], 'a sorhozzáadás és a slot-kitöltés sem ír');
      // régi (gyorsítótárazott) sheet.js: semmi nem íródik
      K.eval('sheetStale = true');
      K.patch({hp: {max: 24, cur: 3, temp: 0}});
      eq(klog.filter(l => l[0] === 'update'), [], 'régi sheet.js mellett nem ír');
      has(alerts.at(-1), 'Ctrl + F5');
    } finally { K.alert = origAlert; K.Sheet.toAuto = origToAuto; K.eval('sheetStale = false'); }
  });
  ktest('Alapadatok Mentés: visszajelzés (Elmentve / nem volt változás), csak a változott mező íródik; motoros lapon nyelvválasztás legördülővel', () => {
    openSheet();
    kclick('[data-tab="adat"]');
    kq('#edForm').elements.alignment.value = 'chaotic neutral'; kclick('[data-act="edSave"]');
    ok(!kq('#toast').hidden, 'látszik'); has(kq('#toast').textContent, 'Elmentve');
    eq(Object.keys(lastUpdate()).sort(), ['alignment', 'updatedAt', 'updatedBy'], 'csak a változott mező');
    const n = klog.length;
    kclick('[data-act="edSave"]');
    has(kq('#toast').textContent, 'Nem volt változás'); ok(kq('#toast').classList.contains('info'));
    eq(klog.length, n, 'változás nélkül nem ír');
    const rb = rb3(); rb.backgrounds = [{n: 'Acolyte', s: 'PHB', fx: [{langChoose: {n: 2}}]}];
    K.KApp.setRulebook({version: 'v1', rb});
    openSheet({auto: true, build: {race: 'Dwarf|PHB', subrace: 'Hill|PHB', background: 'Acolyte|PHB', levels: lv('Fighter', 1)}});
    kclick('[data-tab="adat"]');
    const sels = () => kqa('select[data-ch="bg:lang"]');
    eq(sels().length, 2, 'két nyelv választható');
    ok([...sels()[0].options].find(o => o.value === 'Dwarvish').disabled, 'a már ismert nyelv nem választható');
    kset(sels()[0], 'Elvish'); eq(lastUpdate().build.ch['bg:lang'], ['Elvish']);
    ok([...sels()[1].options].find(o => o.value === 'Elvish').disabled, 'a másik helyen már nem választható');
    kq('#edForm').elements.name.value = 'Új név'; kclick('[data-act="edSave"]'); has(kq('#toast').textContent, 'Elmentve');
  });
  ktest('Átállítás gomb kézi lapon; ✋ teendő kipipálása; befecskendezett választás-érték nem fut le', async () => {
    K.KApp.setRulebook({version: 'v1', rb: rb3()});
    openSheet({race: 'Hill Dwarf', classes: [{name: 'Fighter', subclass: 'Champion', level: 3}], abilities: {str: 16, dex: 12, con: 16, int: 10, wis: 12, cha: 8},
      saveProf: ['str', 'con'], skillProf: {athletics: 1}, hp: {max: 40, cur: 30, temp: 0}, ac: 18, speed: '25 ft.', attacks: [], resources: [], features: []});
    kclick('[data-tab="adat"]'); kclick('[data-act="toAuto"]');
    await until(() => K.eval('sheets.get("p1")').auto, 2000, 'átállt');
    const s = K.eval('sheets.get("p1")');
    eq([s.auto, s.ac, s.hp.max, s.hp.cur, s.ov.ac, s.ov.hpMax, s.build.sub], [true, 18, 40, 30, 18, 40, {Fighter: 'Champion|PHB'}]);
    has(ktext(), 'Felépítés'); ok(kqa('.warn').some(e => e.textContent === '✎'), 'a felülírt értékek jelölve');
    // ✋ teendő (Ranger: Favored Enemy)
    openSheet({auto: true, build: {levels: lv('Ranger', 1)}, attacks: [], resources: [], features: []});
    kclick('[data-act="todoGo"]');
    const box = kqa('[data-act="todoDone"]')[0]; ok(box, 'kipipálható teendő');
    kset(box, true); eq(lastUpdate().todoDone, [box.dataset.key]);
    has(ktext(), 'Kipipáltak visszaállítása (1)'); kclick('[data-act="todoReset"]'); eq(lastUpdate().todoDone, []);
    // befecskendezett érték a választásban
    K.__xss = 0;
    openSheet({auto: true, build: {levels: lv('Fighter', 1), ch: {'Fighter:opt:Fighting Style': [XSS]}}, name: XSS});
    kclick('[data-tab="adat"]');
    eq(K.document.querySelectorAll('main [onmouseover], main img[src="x"]').length, 0); ok(!K.__xss, 'lefutott a kód');
  });
  ktest('alapadatok: osztály, alosztály, faj legördülőből; választáskor hit die, mentők, jártasságok, slotok magától', () => {
    K.KApp.setRulebook({version: 'v1', rb: rb3()});
    openSheet();
    kclick('[data-tab="adat"]');
    const fm = () => kq('#edForm'), opts = n => [...fm().elements[n].options].map(o => o.textContent);
    eq(fm().elements.cl_name_0.tagName, 'SELECT');
    ok(opts('cl_name_0').includes('Fighter') && opts('cl_name_0').includes('Rogue (saját)'), opts('cl_name_0').join());
    eq(opts('race').slice(0, 2), ['(válassz fajt)', 'Lightfoot Halfling (saját)'], 'a régi, listában nem szereplő faj megmarad');
    ok(['Dwarf (Hill)', 'Human', 'Human (Variant)'].every(x => opts('race').includes(x)), opts('race').join());
    kset(fm().elements.cl_name_0, 'Fighter');
    eq([fm().elements.cl_hd_0.value, H_sv(fm()), fm().elements.pf_armor.value], ['10', ['str', 'con'], 'light armor, medium, heavy, shields'], 'a meglévő „light armor” nem duplázódik');
    eq(opts('cl_sub_0'), ['(nincs alosztály)', 'Champion'], 'az alosztály a választott osztályé');
    kset(fm().elements.race, 'Dwarf (Hill)');
    has(fm().elements.pf_languages.value, 'Dwarvish'); has(fm().elements.pf_languages.value, "Thieves' Cant", 'a meglévő megmarad');
    kset(fm().elements.cl_name_0, 'Cleric'); kset(fm().elements.cl_lvl_0, '3');
    eq([fm().elements.slot_0.value, fm().elements.slot_1.value, fm().elements.cl_hd_0.value, H_sv(fm())], ['4', '2', '8', ['wis', 'cha']]);
    kset(fm().elements.cl_sub_0, 'Life Domain');
    kclick('[data-act="edSave"]');
    const u = lastUpdate();
    eq([u.race, u.classes[0], u.saveProf, u.spellcasting.ability], ['Dwarf (Hill)', {name: 'Cleric', subclass: 'Life Domain', level: 3, hitDie: 8}, ['wis', 'cha'], 'wis']);
    eq(K.Sheet.findRace('Hill Dwarf', rb3())?.label, 'Dwarf (Hill)', 'a régi „Hill Dwarf” név is felismerhető');
  });
  ktest('cast: a spell szintjén vagy magasabb szabad slotból (upcast), Pact slotból, rituáléként; elfogyott slotnál szól', () => {
    const rb = rb3(); rb.spells[0].tx = 'Bless. At Higher Levels. One more creature.'; rb.spells[0].ri = true;
    K.KApp.setRulebook({version: 'v1', rb});
    openSheet({spells: [{name: 'Bless', level: 1, prepared: true, ref: 'Bless|PHB'}, {name: 'Spiritual Weapon', level: 2, prepared: true}, {name: 'Light', level: 0}],
      spellcasting: {ability: 'wis', slots: [2, 1, 0, 0, 0, 0, 0, 0, 0], used: [1, 0], pact: {level: 2, max: 1, used: 0}}});
    kclick('[data-tab="var"]');
    eq(kqa('[data-act="castOpen"]').length, 2, 'cantripnél nincs Cast');
    kclick('[data-act="castOpen"][data-i="0"]');
    eq(kqa('[data-act="cast"]').map(b => b.textContent), ['1. szint (1 szabad)', '2. szint (1 szabad) ⬆ erősebb', 'Pact slot (2. szint, 1 szabad)', 'Rituáléként (+10 perc, nincs slot)']);
    kclick('[data-act="cast"][data-how="2"]');
    eq(lastUpdate().spellcasting.used.slice(0, 2), [1, 1], 'a 2. szintű slot fogyott');
    has(kq('#lastRoll').textContent, 'upcast');
    ok(!kq('[data-act="cast"]'), 'a választó bezárult');
    kclick('[data-act="castOpen"][data-i="1"]');
    eq(kqa('[data-act="cast"]').map(b => b.dataset.how), ['pact']);
    kclick('[data-act="cast"][data-how="pact"]');
    eq(lastUpdate().spellcasting.pact.used, 1);
    kclick('[data-act="castOpen"][data-i="1"]');
    has(ktext(), 'Nincs szabad slot');
    const n = klog.length; kclick('[data-act="castOpen"][data-i="0"]'); kclick('[data-act="cast"][data-how="ritual"]');
    eq(klog.length, n, 'rituáléként nem fogy slot');
    ok(!klog.some(l => l[0] === 'update' && 'rolls' in l[2]), 'a cast nem dobás: a DM Screenre nem megy');
  });
  ktest('felszerelés a kézi lapon: a felszerelt fegyver támadás lesz a Harc fülön, a pajzs növeli az AC-t; levéve visszaáll', () => {
    K.KApp.setRulebook({version: 'v1', rb: rb3()});
    openSheet({classes: [{name: 'Fighter', level: 3}], abilities: {str: 16, dex: 14, con: 12}, ac: 13, acNote: 'leather armor',
      inventory: [{name: 'Leather Armor', qty: 1, equipped: true}, {name: 'Shield', qty: 1}, {name: 'Longsword', qty: 1}],
      attacks: [{name: 'Unarmed Strike', hit: '+1', dmg: '1d4'}, {name: 'Longsword', hit: '+9', dmg: 'régi'}]});
    kclick('[data-tab="fel"]');
    kset(kq('[data-act="equip"][data-i="2"]'), true);
    let u = lastUpdate();
    eq(u.attacks.map(a => [a.name, a.hit, a.dmg, !!a.auto]), [['Unarmed Strike', '+1', '1d4', false], ['Longsword', '+5', '1d8+3 slashing', true]], 'a régi Longsword helyén');
    ok(!('ac' in u), 'a kard nem változtat AC-t');
    kset(kq('[data-act="equip"][data-i="1"]'), true);
    eq([lastUpdate().ac, lastUpdate().acNote], [15, 'Leather Armor, Shield']);
    kclick('[data-tab="harc"]'); has(ktext(), 'Longsword');
    kclick('[data-tab="fel"]');
    kset(kq('[data-act="equip"][data-i="2"]'), false); kset(kq('[data-act="equip"][data-i="1"]'), false);
    eq([lastUpdate().ac, K.eval('sheets.get("p1").attacks').map(a => a.name)], [13, ['Unarmed Strike']]);
  });
  ktest('szabálymotoros lap: a Felépítésben váltott faj és a DM által adott szint a felépítésbe kerül, a motor újraszámol', () => {
    K.KApp.setRulebook({version: 'v1', rb: rb3()});
    openSheet({auto: true, build: {race: 'Dwarf|PHB', subrace: 'Hill|PHB', base: {str: 16, dex: 14, con: 14}, levels: [{c: 'Barbarian', hp: null}, {c: 'Barbarian', hp: 9}]}}, 'dm@x.hu', true);
    kclick('[data-tab="adat"]');
    kclick('[data-act="lvAdd"]');
    const sel = kq('[data-act="bRace"]'); kset(sel, [...sel.options].find(o => o.textContent === 'Human').value);
    const s = K.eval('sheets.get("p1")');
    eq([s.build.levels, s.build.race, s.build.subrace, s.classes[0].level, s.abilities.con, s.ov], [[{c: 'Barbarian', hp: null}, {c: 'Barbarian', hp: 9}, {c: 'Barbarian', hp: null}], 'Human|PHB', 'Human (alap)|PHB', 3, 15, {}]);
  });
  // gomb a lapra téve és megnyomva (pl. featAdd egy keresési találatból)
  const kact = data => { const b = K.document.createElement('button'); Object.assign(b.dataset, data); kq('#main').appendChild(b); kclick(b); };
  const rbFx = () => { const rb = rb3(); rb.spells.push({n: 'Shield of Faith', s: 'PHB', l: 1, k: true}); rb.spells[0].k = true;
    rb.feats.push({n: 'Heavy Armor Master', s: 'PHB', fx: [{ab: {str: 1}}]}, {n: 'Resilient', s: 'PHB', fx: [{abChoose: {from: ['str', 'dex', 'con', 'int', 'wis', 'cha'], n: 1, amt: 1}}]}); return rb; };
  ktest('koncentráció: jól látható sáv; másik koncentrációs spellnél rákérdez a régi nevével; Mégse = nem castol; 0 HP-n vége', () => {
    K.KApp.setRulebook({version: 'v1', rb: rbFx()});
    openSheet({spells: [{name: 'Bless', level: 1, prepared: true}, {name: 'Shield of Faith', level: 1, prepared: true}], inventory: [],
      spellcasting: {ability: 'wis', slots: [4, 0, 0, 0, 0, 0, 0, 0, 0]}});
    let asked = []; K.confirm = m => { asked.push(m); return true; };
    kclick('[data-tab="var"]'); kclick('[data-act="castOpen"][data-i="0"]'); kclick('[data-act="cast"][data-how="1"]');
    let s = K.eval('sheets.get("p1")');
    eq([s.concentration, s.conditions, s.spellcasting.used[0]], ['Bless', ['Bless'], 1]);
    has(kq('.concbar').textContent, 'Bless'); has(kq('.fxbar').textContent, 'Bless');
    asked = []; K.confirm = m => { asked.push(m); return !/koncentrálsz/.test(m); };
    kclick('[data-act="castOpen"][data-i="1"]'); kclick('[data-act="cast"][data-how="1"]');
    has(asked[0], 'Most erre koncentrálsz: Bless'); has(asked[0], 'Shield of Faith');
    eq([K.eval('sheets.get("p1").concentration'), K.eval('sheets.get("p1").spellcasting.used[0]')], ['Bless', 1], 'Mégse: marad, slot sem fogy');
    K.confirm = () => true;
    kclick('[data-act="castOpen"][data-i="1"]'); kclick('[data-act="cast"][data-how="1"]');
    s = K.eval('sheets.get("p1")');
    eq([s.concentration, s.conditions, s.spellcasting.used[0]], ['Shield of Faith', ['Shield of Faith'], 2], 'a Bless hatása lekerült');
    kclick('[data-tab="adat"]'); eq(kq('.chips .chip b').textContent, '16', 'AC 14 + 2');
    kclick('[data-tab="harc"]');
    kset('#hpIn', '6', 'input'); kclick('[data-act="hpDmg"]');
    has(kq('#lastRoll').textContent, 'DC 10');
    kset('#hpIn', '50', 'input'); kclick('[data-act="hpDmg"]');
    s = K.eval('sheets.get("p1")');
    eq([s.hp.cur, s.concentration, s.conditions], [0, '', []]); ok(!kq('.concbar'), 'a sáv eltűnt');
  });
  ktest('aktív hatások és állapotok: Mage Armor AC, Rage (erőforrás, sebzés), Poisoned hátrány; a DM kikapcsolhatja', () => {
    K.KApp.setRulebook({version: 'v1', rb: rbFx()});
    openSheet({inventory: [{name: 'Shortsword', qty: 1, equipped: true}], ac: 13, resources: [{name: 'Rage', max: 2, used: 0, reset: 'long'}]}, 'dm@x.hu', true);
    kset('#condAdd', 'Mage Armor');
    eq(klog.filter(l => l[0] === 'pub').at(-1)[2].ac, 16, 'a csapat felé is 13 + DEX 3');
    kclick('[data-tab="adat"]'); eq(kq('.chips .chip b').textContent, '16'); has(kq('.chips .chip small').textContent, '✨');
    kclick('[data-tab="harc"]');
    kset('#condAdd', 'Rage');
    eq(K.eval('sheets.get("p1").resources[0].used'), 1, 'a Rage elhasznált egyet');
    K.rnd = () => 3;
    kclick(kqa('[data-act="dmg"]').find(b => /Shortsword/.test(b.dataset.label)));
    has(kq('#lastRoll').textContent, 'Rage'); eq(kq('#lastRoll b').textContent, '8', '1d6 (3) + 3 + Rage 2');
    kset('#condAdd', 'Poisoned');
    kclick('[data-tab="kep"]'); kclick(kqa('.rb').find(b => b.dataset.label === 'Stealth'));
    has(kq('#lastRoll').textContent, 'hátrány: Poisoned');
    kclick(kq('[data-label="Strength mentő"]'));
    has(kq('#lastRoll').textContent, 'előny: Rage');
    kclick('[data-tab="harc"]');
    kclick('[data-act="effToggle"][data-key="Poisoned"]');
    eq(K.eval('sheets.get("p1").effOff'), ['Poisoned']);
    has(ktext(), 'automatikus hatás kikapcsolva');
    kclick('[data-tab="kep"]'); kclick(kqa('.rb').find(b => b.dataset.label === 'Stealth'));
    hasNot(kq('#lastRoll').textContent, 'hátrány');
    kclick('[data-tab="harc"]'); kset('#condAdd', 'Paralyzed');
    kclick('[data-tab="kep"]'); kclick(kq('[data-label="Dexterity mentő"]'));
    has(kq('#lastRoll').textContent, 'automatikus kudarc (Paralyzed)');
  });
  ktest('kézi lap: fajváltáskor a faji bónusz átíródik; a feat bónusza hozzáadódik, a választhatót a játékos választja (Resilient: mentő is)', () => {
    K.KApp.setRulebook({version: 'v1', rb: rbFx()});
    openSheet({race: 'Dwarf (Hill)', abilities: {str: 8, dex: 14, con: 14, int: 10, wis: 11, cha: 10}});
    kclick('[data-tab="adat"]');
    kset(kq('#edForm').elements.race, 'Human');
    const ab = () => ['str', 'con', 'wis'].map(a => kq('#edForm').elements['ab_' + a].value);
    eq(ab(), ['9', '13', '11'], 'Hill Dwarf (CON +2, WIS +1) le, Human (+1 mind) fel');
    kset(kq('#edForm').elements.race, 'Human (Variant)');
    eq(ab(), ['8', '12', '10']); has(kq('#raceNote').textContent, '2× +1');
    kclick('[data-act="edCancel"]');
    kclick('[data-tab="kep"]');
    kact({act: 'featAdd', ref: 'Heavy Armor Master|PHB'});
    eq(lastUpdate().abilities.str, 9);
    kact({act: 'featAdd', ref: 'Resilient|PHB'});
    ok(kq('#featPickBox'), 'választó');
    kclick('[data-act="featPick"][data-a="wis"]');
    eq([lastUpdate().abilities.wis, lastUpdate().saveProf], [12, ['dex', 'int', 'wis']]);
    ok(!kq('#featPickBox'), 'a választó bezárult');
  });
  ktest('gépelés közben a beérkező változás nem rajzolja újra a lapot (a fókusz elvesztésekor igen)', async () => {
    openSheet();
    const inp = kq('#hpIn'); inp.focus(); inp.value = '7';
    if (K.document.activeElement !== inp) return;  // láthatatlan böngészőben a fókusz nem mindig működik
    K.KApp.setSheets([{...sheetDoc({hp: {max: 24, cur: 10, temp: 0}}), id: 'p1'}]);
    eq(kq('#hpIn').value, '7'); hasNot(kq('.hpnum').textContent, '10');
    inp.blur(); await wait(50);
    has(kq('.hpnum').textContent, '10');
  });
  ktest('halálmentő pöttyök, Pact slot, állapot eltávolítása (a koncentrációé a koncentrációt is megszünteti), koncentráció megszakítása', () => {
    openSheet({hp: {max: 24, cur: 0, temp: 0}});
    kclick('[data-act="ds"][data-kind="fail"][data-i="1"]'); eq(lastUpdate().deathSaves, {ok: 0, fail: 2});
    kclick('[data-act="ds"][data-kind="ok"][data-i="0"]'); eq(lastUpdate().deathSaves, {ok: 1, fail: 2});
    // 0 HP-n a koncentráció magától megszakad, ezért az állapotokat élő karakteren nézzük
    openSheet({conditions: ['Prone', 'Bless'], concentration: 'Bless', spellcasting: {ability: 'cha', slots: [], used: [], pact: {level: 2, max: 2, used: 0}}});
    kclick(kqa('[data-act="condRm"]')[0]); eq(lastUpdate().conditions, ['Bless']); ok(!('concentration' in lastUpdate()), 'a koncentráció marad');
    kclick('[data-act="condRm"]'); eq([lastUpdate().conditions, lastUpdate().concentration], [[], '']);
    kclick('[data-tab="var"]'); kclick('[data-act="pact"][data-j="1"]'); eq(lastUpdate().spellcasting.pact.used, 2);
    openSheet({concentration: 'Haste', conditions: ['Haste', 'Prone']});
    kclick('[data-act="concEnd"]'); eq([lastUpdate().concentration, lastUpdate().conditions], ['', ['Prone']]);
  });
  ktest('eltávolítás megerősítéssel (Mégse = marad): varázslat, tárgy, jellemző; saját jellemző felvétele', () => {
    openSheet({spells: [{name: 'Shield', level: 1}], inventory: [{name: 'Kötél'}], features: [{name: 'Sneak Attack'}]});
    const wrote = k => klog.some(l => l[0] === 'update' && k in l[2]);
    kclick('[data-tab="var"]');
    K.confirm = () => false; kclick('[data-act="spellRm"]'); ok(!wrote('spells'), 'Mégse');
    K.confirm = () => true; kclick('[data-act="spellRm"]'); eq(lastUpdate().spells, []);
    kclick('[data-tab="fel"]'); kclick('[data-act="itemRm"]'); eq(lastUpdate().inventory, []);
    kclick('[data-tab="kep"]');
    kset('#featNew', 'Szerencsés', 'input'); kset('#featNewT', 'újradobhat', 'input'); kset('#featNewS', 'Halfling', 'input');
    kclick('[data-act="featCustom"]');
    eq(lastUpdate().features.map(f => [f.name, f.text, f.src]), [['Sneak Attack', '', ''], ['Szerencsés', 'újradobhat', 'Halfling']]);
    kclick(kqa('[data-act="featRm"]')[0]); eq(lastUpdate().features.map(f => f.name), ['Szerencsés']);
  });
  ktest('feat keresése a szabálykönyvben: feltétel, „megvan” jelölés, nincs találat; a választó kihagyható', async () => {
    K.KApp.setRulebook({version: 'v1', rb: await fakeRb()});
    openSheet({features: [{name: 'Alert'}]});
    kclick('[data-tab="kep"]');
    kset('#featQ', 'aler', 'input'); has(kq('#featRes').textContent, '✓ megvan');
    kset('#featQ', 'zzzz', 'input'); has(kq('#featRes').textContent, 'Nincs találat');
    kset('#featQ', 'grap', 'input'); has(kq('#featRes').textContent, 'feltétel: STR 13');
    kset('#featQ', 'elven', 'input'); kclick('#featRes [data-act="featAdd"]');
    eq(lastUpdate().features.map(f => f.name), ['Alert', 'Elven Accuracy']);
    ok(kq('#featPickBox'), 'választó'); kclick('[data-act="featPickSkip"]'); ok(!kq('#featPickBox'), 'kihagyva');
  });
  ktest('hangolás: a 4. tárgynál rákérdez (Mégse = nem hangol); jegyzet gépelés közben is mentődik; Enter a HP-mezőben', async () => {
    openSheet({inventory: ['A', 'B', 'C', 'D'].map((name, i) => ({name, attuned: i < 3}))});
    kclick('[data-tab="fel"]');
    const free = () => kqa('[data-act="attune"]').find(x => !x.checked);
    K.confirm = () => false; const box = free(); kset(box, true); ok(!box.checked, 'Mégse');
    K.confirm = () => true; kset(free(), true); eq(lastUpdate().inventory.filter(i => i.attuned).length, 4);
    kclick('[data-tab="jegyz"]'); kset('#notes', 'Nyom a kútnál', 'input');
    await until(() => klog.some(l => l[0] === 'update' && l[2].notes === 'Nyom a kútnál'), 3000, 'jegyzet mentése');
    kclick('[data-tab="harc"]');
    const hp = kq('#hpIn'), enter = () => hp.dispatchEvent(new K.KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    hp.value = '5'; enter(); eq(lastUpdate().hp.cur, 19);
    kq('#hpIn').value = '-3'; kq('#hpIn').dispatchEvent(new K.KeyboardEvent('keydown', {key: 'Enter', bubbles: true})); eq(lastUpdate().hp.cur, 22);
  });
  ktest('lista: a karakterek név szerint (magyar ábécé); űrlapsor törlése; a kockadobás 1..N között egyenletes', () => {
    K.KApp.setAuth({status: 'signedIn', email: 'a@x.hu'});
    K.KApp.setChars(['Zoli', 'Ádám', 'Bori'].map((name, i) => ({id: 'c' + i, kind: 'pc', owner: 'b@x.hu', visibility: 'party', name, hp: {cur: 1, max: 1}})));
    const t = ktext(); ok(t.indexOf('Ádám') < t.indexOf('Bori') && t.indexOf('Bori') < t.indexOf('Zoli'), 'sorrend: ' + t.slice(0, 200));
    openSheet();
    kclick('[data-tab="adat"]');
    const rows = () => kqa('#edForm [name^="at_name_"]').length, n = rows();
    kclick('[data-act="rowRm"][data-list="attacks"]'); eq(rows(), n - 1);
    const seen = new Set();
    for (let i = 0; i < 2000; i++) { const v = ORIGK.rnd(6); ok(v >= 1 && v <= 6 && Number.isInteger(v), 'érvénytelen: ' + v); seen.add(v); }
    eq(seen.size, 6);
  });
});

describe('Telefonos lap: testhelyek (egy köpeny, egy fejfedő…; 2026-11-30)', () => {
  const cloaks = () => ({inventory: [{name: 'Cloak of Protection', qty: 1, equipped: true}, {name: 'Cloak of Elvenkind', qty: 1}, {name: 'Ring of Warmth', qty: 1, equipped: true}, {name: 'Ring of Swimming', qty: 1, equipped: true}, {name: 'Ring of Jumping', qty: 1}], attacks: []});
  const box = i => kq(`[data-act="equip"][data-i="${i}"]`), worn = () => lastUpdate().inventory.map(i => i.equipped);
  ktest('második köpeny: OK = csere (a régi lekerül), a hely a sorban látszik', () => {
    openSheet(cloaks()); kclick('[data-tab="fel"]');
    let kerdes = ''; K.confirm = q => { kerdes = q; return true; };
    kset(box(1), true);
    has(kerdes, 'Már van rajtad köpeny: Cloak of Protection'); has(kerdes, 'Lecseréled erre: Cloak of Elvenkind');
    eq(worn(), [false, true, true, true, false]);
    has(ktext(), 'felszerelve (köpeny)'); ok(!kq('.helywarn'), 'nincs ütközés');
  });
  ktest('Mégse, majd OK = mindkettő (a DM engedélyével), és ⚠ sor; Mégse, Mégse = nem változik', () => {
    openSheet(cloaks()); kclick('[data-tab="fel"]');
    const valasz = [false, false]; K.confirm = () => valasz.shift();
    kset(box(1), true); ok(!box(1).checked, 'nem változott'); ok(!klog.some(l => l[0] === 'update'), 'nem írt');
    valasz.push(false, true); kset(box(1), true);
    eq(worn(), [true, true, true, true, false]);
    has(kq('.helywarn').textContent, 'Egyszerre 2 köpeny van felszerelve (Cloak of Protection, Cloak of Elvenkind), legfeljebb 1 jár');
  });
  ktest('a tárgynév a ⚠ sorban és a „felszerelve (köpeny)” sorban sem fecskendez HTML-t', () => {
    openSheet({inventory: ['Cloak <img src="x" onerror="1">', 'Cloak " onmouseover="x'].map(name => ({name, qty: 1, equipped: true}))});
    kclick('[data-tab="fel"]');
    has(kq('.helywarn').textContent, 'Cloak <img src="x" onerror="1">'); has(ktext(), 'felszerelve (köpeny)');
    eq([kqa('img[src="x"]').length, kqa('[onmouseover]').length], [0, 0]);
  });
  ktest('gyűrű: kettő rendben, a harmadiknál a tárgy alatt választ, melyiket cseréli (Mégse = nem változik); levétel kérdés nélkül', () => {
    openSheet(cloaks()); kclick('[data-tab="fel"]');
    K.confirm = () => { throw new Error('gyűrűnél nem confirm'); };
    kset(box(4), true); ok(!klog.some(l => l[0] === 'update'), 'még nem írt'); ok(!box(4).checked, 'a pipa vár');
    has(kq('#helyCsere').textContent, 'Már van rajtad 2 gyűrű. Melyiket cseréled erre?');
    eq(kqa('#helyCsere [data-act="helyCsere"]').map(b => b.textContent), ['Ring of Warmth helyett', 'Ring of Swimming helyett']);
    kclick('#helyCsere [data-act="helyMegse"]'); ok(!kq('#helyCsere'), 'Mégse: bezárul'); ok(!klog.some(l => l[0] === 'update'), 'Mégse: nem írt');
    kset(box(4), true); kclick('#helyCsere [data-act="helyCsere"][data-k="3"]');
    eq(worn(), [true, false, true, false, true], 'a választott (Ring of Swimming) került le'); ok(!kq('#helyCsere'));
    kset(box(3), false);  // már nincs felszerelve: kérdés nélkül
    kset(box(3), true); kclick('#helyCsere [data-act="helyMindketto"]');
    eq(worn(), [true, false, true, true, true], 'mind a 3 (a DM engedélyével)'); has(kq('.helywarn').textContent, '3 gyűrű');
    kset(box(2), false); eq(worn(), [true, false, false, true, true], 'levétel kérdés nélkül');
  });
  ktest('gyűrűválasztó: ha közben eltolódnak a tárgyak (törlés, távoli frissítés), a sor eltűnik, és nem ír rossz tárgyra', () => {
    openSheet(cloaks()); kclick('[data-tab="fel"]');
    kset(box(4), true); ok(kq('#helyCsere'), 'nyitva');
    const n = klog.length;
    // a DM közben törli az első tárgyat (a köpenyt): minden index eggyel feljebb csúszik
    K.KApp.setSheets([{...sheetDoc(), id: 'p1', inventory: cloaks().inventory.slice(1), attacks: []}]);
    ok(!kq('#helyCsere'), 'a sor eltűnt');
    K.eval('helyValaszt = {...helyValaszt}');  // a régi (most már hibás) állapottal egy késve érkező koppintás
    K.eval('LAP_AKCIOK').helyCsere({dataset: {k: '3'}}, K.eval('sheets.get("p1")'), 4);
    eq(klog.length, n, 'nem írt');
    ok(!K.eval('helyValaszt'), 'eldobva');
  });
  ktest('❗ kétes hely: a több helyre utaló névnél jel és választó; a választás a tárgyon (hely), a jel eltűnik; „– válassz –” visszaállít', () => {
    openSheet({inventory: [{name: 'Shield Guardian Amulet', qty: 1, equipped: true}, {name: 'Periapt of Health', qty: 1}]});
    kclick('[data-tab="fel"]');
    ok(kq('.helyketes'), '❗ jel'); has(kq('.helyketes').textContent, '❗ hely?');
    const sel = kq('[data-act="itemHely"][data-i="0"]');
    eq([...sel.options].map(o => o.value), ['', 'pajzs', 'nyak', '-']); eq(sel.value, ''); ok(!kq('[data-act="itemHely"][data-i="1"]'), 'egyértelműnél nincs választó');
    kset(sel, 'nyak'); eq(lastUpdate().inventory[0].hely, 'nyak'); ok(!kq('.helyketes'), 'a jel eltűnt'); has(ktext(), 'felszerelve (nyakék)');
    K.confirm = () => true; kset(box(1), true);
    eq(worn(), [false, true], 'a nyakék helyén ütközött, csere');
    kset(kq('[data-act="itemHely"][data-i="0"]'), '-'); kset(box(0), true); eq(worn(), [true, true], 'nincs helye: nem ütközik');
    has(kq('[data-act="itemHely"][data-i="0"] option[value=""]').textContent, 'automatikus'); kset(kq('[data-act="itemHely"][data-i="0"]'), '');
    ok(!('hely' in lastUpdate().inventory[0]), 'visszaállítva: nincs mező'); ok(kq('.helyketes'), 'a jel visszajött');
  });
});

// ---------- a csapat közös készlete (TERV-kozos-keszlet.md, 2. lépés) ----------
describe('Telefonos karakterlap: közös készlet', () => {
  // ál-tranzakció: mint a karakter.html KDB.stashTx, a nyitott lap másolatából és a megadott készletből
  const alKeszlet = (kezdo = null) => {
    const t = {doc: kezdo, hiba: null, uzenet: []};
    K.alert = m => t.uzenet.push(m);
    K.KDB.stashTx = async (id, szamol) => {
      if (t.hiba) throw t.hiba;
      const r = szamol(JSON.parse(JSON.stringify(K.eval(`sheets.get(${JSON.stringify(id)})`))), t.doc);
      if (!r.error) { t.doc = JSON.parse(JSON.stringify(r.stash)); klog.push(['stash', id, JSON.parse(JSON.stringify(r.lap))]); }
      return r;
    };
    K.KApp.setStash(kezdo);
    return t;
  };
  const lap = () => K.eval('sheets.get("p1")');
  const inv = () => lap().inventory.map(i => [i.name, i.qty]);
  const gomb = (act, nev) => kqa(`[data-act="${act}"]`).find(b => b.dataset.n === nev);
  const mozgott = () => until(() => !K.eval('keszletFut'), 2000, 'a mozgatás lefutott');
  const targyak = [{name: 'Arrow', qty: 20}, {name: 'Cloak of Protection', qty: 1, equipped: true, attuned: true}];

  ktest('betétel: darabszámmal, a készletben nincs felszerelve / hangolva jelölő és dobás; a napló írja, ki tette be; a lapról lekerül', async () => {
    openSheet({inventory: targyak});
    const t = alKeszlet();
    kclick('[data-tab="fel"]');
    has(ktext(), '🎒 Közös készlet'); has(ktext(), 'Nincs benne tárgy.'); has(kq('#stLog').textContent, 'még üres');
    const b = gomb('stBe', 'Arrow'); b.closest('.row').querySelector('.stq').value = '5'; kclick(b);
    await mozgott();
    eq(inv(), [['Arrow', 15], ['Cloak of Protection', 1]]);
    has(kq('#stList').textContent, '5× Arrow'); has(kq('#stLog').textContent, `${lap().name} betette: 5× Arrow`); hasNot(kq('#stLog').textContent, '(DM)');
    kclick(gomb('stBe', 'Cloak of Protection'));
    await mozgott();
    eq(inv(), [['Arrow', 15]]);
    eq(t.doc.items.map(i => [i.name, i.qty, i.equipped, i.attuned]), [['Arrow', 5, false, false], ['Cloak of Protection', 1, false, false]]);
    eq(kq('#stList').querySelectorAll('input[type=checkbox], [data-act="dmg"], [data-act="equip"], [data-act="attune"]').length, 0, 'a készletben nem használható');
    has(ktext(), 'hangolva: 0 / 3');
    const iras = klog.filter(l => l[0] === 'stash').at(-1)[2];
    eq([Object.keys(iras).sort(), iras.updatedBy], [['inventory', 'updatedAt', 'updatedBy'], 'a@x.hu'], 'csak a felszerelés íródik a lapra');
  });
  ktest('kivétel és pénz mindkét irányba; ami nincs meg, azt nem engedi; DM más lapján (DM) jelzés', async () => {
    openSheet({inventory: [], currency: {gp: 10}}, 'dm@x.hu', true);
    const t = alKeszlet({items: [{name: 'Rope', qty: 3}], currency: {sp: 8}});
    kclick('[data-tab="fel"]');
    has(kq('#stPenz').textContent, '8 sp');
    const b = gomb('stKi', 'Rope'); b.closest('.row').querySelector('.stq').value = '2'; kclick(b);
    await mozgott();
    eq(inv(), [['Rope', 2]]); has(kq('#stList').textContent, 'Rope'); eq(t.doc.items[0].qty, 1);
    has(kq('#stLog').textContent, '(DM) kivette: 2× Rope');
    kq('[data-stcoin="gp"]').value = '4'; kclick('[data-act="stPenzBe"]');
    await mozgott();
    eq([lap().currency.gp, t.doc.currency.gp], [6, 4]); has(kq('#stPenz').textContent, '4 gp, 8 sp'); eq(kq('[data-coin="gp"]').value, '6');
    kq('[data-stcoin="sp"]').value = '8'; kclick('[data-act="stPenzKi"]');
    await mozgott();
    eq([lap().currency.sp, t.doc.currency.sp], [8, 0]);
    const n = klog.length;
    kq('[data-stcoin="gp"]').value = '99'; kclick('[data-act="stPenzBe"]');
    await mozgott();
    eq(klog.length, n, 'nem írt'); has(t.uzenet.at(-1), 'nálad 6 gp');
  });
  ktest('offline, jogosultság-hiba és közben megváltozott lista: üzenet, nem változik semmi', async () => {
    openSheet({inventory: targyak});
    const t = alKeszlet();
    kclick('[data-tab="fel"]');
    Object.defineProperty(K.navigator, 'onLine', {configurable: true, get: () => false});
    kclick(gomb('stBe', 'Arrow'));
    await mozgott();
    has(t.uzenet.at(-1), 'Nincs internet'); eq(t.doc, null);
    delete K.navigator.onLine;
    t.hiba = Object.assign(new Error('x'), {code: 'permission-denied'});
    kclick(gomb('stBe', 'Arrow'));
    await mozgott();
    has(t.uzenet.at(-1), 'jogosultsági szabályokat'); eq(inv(), [['Arrow', 20], ['Cloak of Protection', 1]]);
    t.hiba = null;
    const b = gomb('stBe', 'Arrow'); b.dataset.n = 'Más tárgy'; kclick(b);
    await mozgott();
    eq(t.doc, null, 'a sor neve nem egyezik: nem mozgat');
    K.KApp.setStash(null, 'a DM-nek frissítenie kell a jogosultsági szabályokat');
    has(ktext(), 'A közös készlet most nem érhető el'); ok(!kq('#stList'));
  });
  ktest('törölt és idegen lapon nincs mozgató gomb; a rosszindulatú készlet nem fut le', () => {
    const rossz = {items: [{name: XSS, qty: 2, rarity: XSS, note: XQ}], currency: {gp: XSS}, log: [{at: XSS, id: XQ, by: XSS, what: XSS, dir: XQ}]};
    openSheet({inventory: targyak});
    K.__xss = undefined;
    K.KApp.setStash(rossz);
    kclick('[data-tab="fel"]');
    eq([kqa('main img[src="x"]').length, kqa('main [onmouseover]').length, K.__xss], [0, 0, undefined]);
    ok(kq('[data-act="stKi"]') && kq('[data-act="stBe"]'));
    openSheet({inventory: targyak, owner: 'b@x.hu'}, 'a@x.hu');
    kclick('[data-tab="fel"]');
    eq(kqa('[data-act^="st"]').length, 0, 'idegen lapon');
    openSheet({inventory: targyak, owner: '', deleted: {at: 'x', by: 'a@x.hu', owner: 'a@x.hu', vis: 'dm'}}, 'dm@x.hu', true);
    kclick('[data-tab="fel"]');
    eq(kqa('[data-act^="st"]').length, 0, 'törölt lapon');
  });
  ktest('kézi lapon a felszerelt fegyver betétele a támadást is leveszi', async () => {
    openSheet({auto: false, inventory: [], attacks: []});
    K.KApp.setRulebook({version: 'v', rb: rbArany()});
    const fegyver = rbArany().baseItems.find(i => /longsword/i.test(i.n)) || {n: 'Longsword', s: 'PHB'};
    const s = lap(), felszerelt = K.Sheet.equipPatch(K.Sheet.norm({...s, inventory: [{name: fegyver.n, qty: 1, equipped: true}]}), K.eval('RB()'), false);
    ok(felszerelt.attacks.some(a => a.auto), 'a felszerelt fegyver támadás lett');
    openSheet({auto: false, inventory: [{name: fegyver.n, qty: 1, equipped: true}], attacks: felszerelt.attacks});
    const t = alKeszlet();
    kclick('[data-tab="fel"]');
    kclick(gomb('stBe', fegyver.n));
    await mozgott();
    eq([inv(), lap().attacks.filter(a => a.auto).length, t.doc.items.length], [[], 0, 1]);
  });
  ktest('teljes backup-visszaállítás előtt figyelmeztet, ha a backup óta a karakter mozgatott', async () => {
    openSheet();
    const kerdes = []; K.confirm = m => { kerdes.push(m); return false; };
    K.KApp.setStash({log: [{at: '2026-12-03T10:00:00.000Z', id: 'p1', by: 'x', dir: 'in', what: '1× Rope'}]});
    const hist = at => K.histFull(lap(), {at, sheet: lap()});
    await hist('2026-12-01T00:00:00.000Z');
    has(kerdes.at(-1), 'mozgatott a közös készletbe');
    await hist('2026-12-05T00:00:00.000Z');
    hasNot(kerdes.at(-1), 'közös készlet', 'a backup óta nem mozgatott');
  });
});

describe('Telefonos karakterlap: közös készlet – folyamatban lévő mozgatás, motoros lap', () => {
  const kesz = () => until(() => !K.eval('keszletFut'), 2000, 'a mozgatás lefutott');
  const gomb = (act, nev) => kqa(`[data-act="${act}"]`).find(b => b.dataset.n === nev);
  // ál-tranzakció, ami csak a teszt jelzésére fejeződik be
  const lassu = (stash = null) => {
    const t = {doc: stash, uzenet: [], tovabb: null};
    K.alert = m => t.uzenet.push(m);
    K.KDB.stashTx = async (id, szamol) => {
      await new Promise(r => t.tovabb = r);
      const r = szamol(JSON.parse(JSON.stringify(K.eval('sheets.get("p1")'))), t.doc);
      if (!r.error) { t.doc = JSON.parse(JSON.stringify(r.stash)); klog.push(['stash', id, JSON.parse(JSON.stringify(r.lap))]); }
      return r;
    };
    K.KApp.setStash(stash);
    return t;
  };

  ktest('amíg a mozgatás tart, a felszerelés és a pénz nem írható (nem duplázódhat), második mozgatás sem indul', async () => {
    openSheet({inventory: [{name: 'Rope', qty: 2}], currency: {gp: 10}});
    const t = lassu();
    kclick('[data-tab="fel"]');
    kclick(gomb('stBe', 'Rope'));
    const n = klog.filter(l => l[0] === 'update').length;
    kclick('[data-act="qty"][data-d="1"]');
    kset('[data-coin="gp"]', '99');
    kclick(gomb('stBe', 'Rope'));
    eq(klog.filter(l => l[0] === 'update').length, n, 'nem írt');
    eq([K.eval('sheets.get("p1")').inventory[0].qty, K.eval('sheets.get("p1")').currency.gp, kq('[data-coin="gp"]').value], [2, 10, '10']);
    has(kq('#toast').textContent, 'mozgatás');
    t.tovabb(); await kesz();
    eq(t.doc.items.map(i => [i.name, i.qty]), [['Rope', 1]], 'egyszer mozgott');
    kclick('[data-act="qty"][data-d="1"]');
    eq(K.eval('sheets.get("p1")').inventory[0].qty, 2, 'utána újra írható');
  });
  ktest('a közösből közben elfogyott tárgy: üzenet, a lap nem változik', async () => {
    openSheet({inventory: []});
    const t = lassu({items: [{name: 'Rope', qty: 1}]});
    kclick('[data-tab="fel"]');
    kclick(gomb('stKi', 'Rope'));
    t.doc = {items: []};  // más már elvitte
    t.tovabb(); await kesz();
    has(t.uzenet.at(-1), 'elfogyott'); eq(K.eval('sheets.get("p1")').inventory, []);
  });
  ktest('motoros lapon a viselt páncél betétele után a motor újraszámol (AC)', async () => {
    K.KApp.setRulebook({version: 'v', rb: rbArany()});
    openSheet(rogue3({levelUp: null, inventory: [{name: 'Studded Leather', qty: 1, equipped: true}]}));
    const elotte = K.eval('sheets.get("p1")').ac;
    const t = lassu();
    kclick('[data-tab="fel"]');
    klog.length = 0;
    kclick(gomb('stBe', 'Studded Leather'));
    t.tovabb(); await kesz();
    const utana = K.eval('sheets.get("p1")').ac;
    ok(utana < elotte, `az AC csökkent: ${elotte} → ${utana}`);
    eq(lastUpdate().ac, utana, 'a számolt AC a felhőbe is kiment');
  });
});

// a felhasználó kérése és döntése, 2026-12-03: a Harc fülön csak a ténylegesen meglévő támadás (docs/mukodes.md „⚔ Csak valós támadás”)
describe('Telefonos lap: csak valós támadás (2026-12-03)', () => {
  const at = (name, note = '') => ({name, hit: '+5', dmg: '1d6+3 piercing', note});
  const harcNevek = () => kqa('#main .list .li b').map(b => b.textContent).filter(n => !/^Varázslat/.test(n));
  test('a forrás: tárgy (a név illik rá), felszerelve vagy sem, varázslat (azonos név), természetes fegyver; semmi = fantom; NPC lapjára nem vonatkozik', () => {
    const H = W.Sheet;
    const s = H.norm({owner: 'a@x.hu', inventory: [{name: '+1 Longsword', equipped: true}, {name: 'Sting (Shortsword)', equipped: true}, {name: 'Light Crossbow'}], spells: [{name: 'Fire Bolt', level: 0}, {name: 'Light', level: 0}],
      attacks: [at('Longsword'), at('Shortsword'), at('Light Crossbow'), at('Fire Bolt'), at('Unarmed Strike'), at('Bite'), at('Greataxe'), at('Light Hammer'), {...at('Club'), auto: true}]});
    eq(s.attacks.map(a => H.tamadasForras(s, a)), ['felszerelt', 'felszerelt', 'nincsFelszerelve', 'varazslat', 'termeszetes', 'termeszetes', '', '', 'auto']);
    eq(s.attacks.filter(a => H.tamadasLathato(s, a)).map(a => a.name), ['Longsword', 'Shortsword', 'Fire Bolt', 'Unarmed Strike', 'Bite', 'Club']);
    eq(H.tamadasTisztitas(s).map(a => a.name), ['Longsword', 'Shortsword', 'Light Crossbow', 'Fire Bolt', 'Unarmed Strike', 'Bite', 'Club'], 'a „Light” varázslat nem ad Light Hammert');
    const npc = H.norm({...s, owner: ''});
    eq([H.tamadasTisztitas(npc), npc.attacks.every(a => H.tamadasLathato(npc, a))], [null, true], 'NPC lapja (gazda nélkül) a statblokkból jön: marad');
    eq(H.tamadasTisztitas(H.norm({owner: 'a@x.hu', attacks: [at('Dagger')], inventory: [{name: 'Dagger'}]})), null, 'nincs mit törölni');
  });
  test('névegyeztetés: többes szám, felcserélt szórend, „Wand of …”, zárójeles varázslatnév, képesség (Breath Weapon); a tárgy előbb számít a névnél', () => {
    const H = W.Sheet;
    const s = H.norm({owner: 'a@x.hu', inventory: [{name: 'Javelins', qty: 5, equipped: true}, {name: 'Crossbow, Light', equipped: true}, {name: 'Wand of Magic Missiles', equipped: true}, {name: 'Sting (Shortsword)'}],
      spells: [{name: 'Eldritch Blast', level: 0}], features: [{name: 'Breath Weapon', text: 'x'}],
      attacks: [at('Javelin'), at('Light Crossbow'), at('Magic Missile'), at('Eldritch Blast (2 beams)'), at('Breath Weapon'), at('Sting'), at('Eldritch Bolt'), at('Crossbow Bolt Storm')]});
    eq(s.attacks.map(a => H.tamadasForras(s, a)), ['felszerelt', 'felszerelt', 'felszerelt', 'varazslat', 'kepesseg', 'nincsFelszerelve', '', '']);
  });
  ktest('betöltéskor a fantom támadás végleg lekerül; a le nem vett fegyveré marad, de a Harc fülön nem látszik; a tárgy elvitelével az is lekerül', () => {
    openSheet({attacks: [at('Shortsword'), at('Shortbow'), at('Greataxe'), at('Fire Bolt')], spells: [{name: 'Fire Bolt', level: 0}]});
    eq(lastUpdate().attacks.map(a => a.name), ['Shortsword', 'Shortbow', 'Fire Bolt'], 'a Greataxe nincs a felszerelésben');
    eq(harcNevek(), ['Shortsword', 'Fire Bolt'], 'a Shortbow nincs felszerelve');
    kclick('[data-tab="fel"]'); kset(kq('[data-act="equip"][data-i="2"]'), true);
    kclick('[data-tab="harc"]'); eq(harcNevek(), ['Shortsword', 'Shortbow', 'Fire Bolt'], 'felszerelve visszajön');
    K.patch({inventory: K.eval('sheets.get("p1")').inventory.filter(i => i.name !== 'Shortbow')});
    eq(K.eval('sheets.get("p1")').attacks.map(a => a.name), ['Shortsword', 'Fire Bolt'], 'a tárgy elvitelével a támadás is');
    // a visszajött írás már nem ír újra
    const n = klog.length; K.KApp.setSheets([{...K.eval('sheets.get("p1")'), id: 'p1'}]); eq(klog.length, n);
  });
  ktest('bármennyi fegyver felszerelhető (nincs testhely-korlát), mindegyik támadás', () => {
    const f = ['Longsword', 'Dagger', 'Handaxe', 'Shortbow'];
    openSheet({attacks: f.map(n => at(n)), inventory: f.map(name => ({name, qty: 1, equipped: true}))});
    eq(harcNevek(), f); eq(klog.filter(l => l[0] === 'update').length, 0, 'nincs mit törölni');
    eq(K.Sheet.helyTultelt(K.eval('sheets.get("p1")'), null), []);
  });
  ktest('Alapadatok: tárgy és varázslat nélküli saját támadás nem menthető (üzenet, nincs írás); a felszerelésben lévő igen', () => {
    openSheet({spells: [{name: 'Fire Bolt', level: 0}]});
    kclick('[data-tab="adat"]');
    kclick('[data-act="rowAdd"][data-list="attacks"]');
    kq('#edForm').elements.at_name_2.value = 'Greataxe'; kq('#edForm').elements.at_dmg_2.value = '1d12+3 slashing';
    let uzenet = ''; K.alert = m => { uzenet = m; };
    const n = klog.length;
    kclick('[data-act="edSave"]');
    has(uzenet, 'Greataxe'); has(uzenet, 'Nem mentettem'); eq(klog.length, n, 'nem írt');
    kq('#edForm').elements.at_name_2.value = 'Fire Bolt';
    kclick('[data-act="edSave"]');
    eq(lastUpdate().attacks.at(-1).name, 'Fire Bolt');
    has(kq('#toast').textContent, 'felszerelve fog látszani: Shortbow', 'a le nem vett fegyver sora: üzenet');
  });
  test('a DM statblokkja ugyanazt mutatja: a le nem vett fegyver támadása nincs az Actions között', () => {
    const s = W.Sheet.norm(sheetDoc());  // Shortsword felszerelve, Shortbow nem
    eq(W.sheetToCreature(s, {kind: 'pc'}).actions.map(a => a.name), ['Shortsword']);
    eq(W.sheetToCreature(W.Sheet.norm({...sheetDoc(), owner: ''}), {kind: 'npc'}).actions.map(a => a.name), ['Shortsword', 'Shortbow'], 'NPC lapja: mind');
  });
});

// ---------- szabad dobás: a dobósáv 🎲 panelje ----------
describe('Szabad dobás (telefonos lap, 🎲 panel)', () => {
  const kocka = d => kclick(`#kockak [data-d="${d}"]`), dobas = () => kclick('#kockaDob');
  const eredmeny = () => [kq('#lastRoll b').textContent, kq('#lastRoll span').textContent];
  const sorozat = (...n) => { K.rnd = () => { if (!n.length) throw new Error('több kockát dobott a vártnál'); return n.shift(); }; };
  const nyit = (extra, email) => { openSheet(extra, email); K.eval('kockaTorol(); setMode(""); kockaPanel(false)'); kclick('#kockaGomb'); };
  const vege = () => K.eval('kockaTorol(); setMode(""); kockaPanel(false)');
  const stest = (nev, fn) => ktest(nev, async () => { try { await fn(); } finally { vege(); } });
  stest('a 🎲 gomb nyitja és zárja a panelt; üresen nem lehet dobni', () => {
    nyit();
    ok(!kq('#kockak').hidden); eq(kq('#kockaGomb').getAttribute('aria-expanded'), 'true');
    eq(kqa('#kockak [data-d]').map(b => b.textContent), ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100']);
    ok(kq('#kockaDob').disabled);
    K.eval('szabadDobas()'); eq(klog.length, 0, 'kocka nélkül nincs dobás');
    kclick('#kockaGomb');
    ok(kq('#kockak').hidden); eq(kq('#kockaGomb').getAttribute('aria-expanded'), 'false'); ok(!K.document.body.classList.contains('kockas'));
  });
  stest('vegyes kockák és módosító: eredmény kockánként, a DM naplójába is; az összeállítás megmarad, a Törlés üríti', () => {
    nyit();
    kocka(8); kocka(6); kocka(6); for (let i = 0; i < 3; i++) kclick('#kockak [data-m="1"]');
    eq(kq('#kockaDob').textContent, 'Dobás: 2d6+1d8+3');
    sorozat(4, 2, 7); dobas();
    eq(eredmeny(), ['16', 'Szabad dobás · 2d6+1d8+3: [4,2] [7] +3']);
    const r = lastUpdate().rolls[0];
    eq([r.label, r.total, r.detail, r.nat, r.req, r.dt], ['Szabad dobás', '16', '2d6+1d8+3: [4,2] [7] +3', 0, undefined, undefined]);
    sorozat(1, 1, 1); dobas(); eq(eredmeny()[0], '6', 'ismételhető');
    kclick('#kockak [data-act="kockaTorol"]');
    ok(kq('#kockaDob').disabled); eq(kq('#kockaMod').textContent, '+0');
    kocka(100); kclick('#kockak [data-m="-1"]'); sorozat(73); dobas();
    eq(eredmeny(), ['72', 'Szabad dobás · 1d100-1: [73] −1']);
  });
  stest('előny / hátrány csak egyetlen d20-nál számít és fogy el; természetes 20 jelölve', () => {
    nyit();
    kocka(20); K.eval('setMode("adv")'); sorozat(5, 20); dobas();
    eq(eredmeny()[0], '20'); has(eredmeny()[1], '[5, 20] előny'); has(eredmeny()[1], 'természetes 20'); eq(K.eval('rollMode'), '');
    K.eval('setMode("dis")'); sorozat(5, 18); dobas(); eq(eredmeny()[0], '5'); has(eredmeny()[1], 'hátrány');
    sorozat(12); dobas(); eq(eredmeny()[0], '12', 'utána normál');
    kocka(20); K.eval('setMode("adv")'); sorozat(3, 4); dobas();
    eq(eredmeny()[0], '7', '2d20: összeg'); eq(K.eval('rollMode'), 'adv', 'az előny megmarad a következő d20-ig');
  });
  stest('a krit nem duplázza és nem fogy el; a lap hatásai (Poisoned) nem módosítják', () => {
    nyit({conditions: ['Poisoned']});
    kocka(6); K.eval('setMode("crit")'); sorozat(4); dobas();
    eq([eredmeny()[0], K.eval('rollMode')], ['4', 'crit']);
    kclick('#kockak [data-act="kockaTorol"]'); kocka(20); sorozat(9); dobas();
    eq(eredmeny()[0], '9'); hasNot(eredmeny()[1], 'hátrány'); eq(K.eval('rollMode'), 'crit');
    K.rnd = () => 9; K.eval(`setMode(""); rollD20(0, "Próba", "check:dex:stealth")`); has(eredmeny()[1], "hátrány: Poisoned", "ellenpróba: a rendes dobást módosítja");
  });
  stest('korlátok: legfeljebb 30 kocka, a módosító ±99; más lapján csak helyben dob', () => {
    nyit({}, 'mas@x.hu');
    for (let i = 0; i < 35; i++) K.eval('kockaAd(4)');
    eq(K.eval('szabadKif()'), '30d4'); ok(kq('#kockak [data-d="4"]').disabled);
    K.eval('kockaMod(500)'); eq(kq('#kockaMod').textContent, '+99'); K.eval('kockaMod(-500)'); eq(K.eval('szabad.mod'), -99);
    K.rnd = () => 1; dobas(); eq(eredmeny()[0], '-69'); eq(klog.filter(l => l[0] === 'update').length, 0, 'nem ír');
  });
  stest('megjelenés 360 képpontos kijelzőn, normál és extra nagy betűvel: semmi nem lóg ki, a lap alja nem marad a sáv alatt', async () => {
    const d = K.document.documentElement;
    K.frameElement.width = 360; const magas = K.frameElement.style.height;
    try {
      nyit(); for (const k of [4, 6, 8, 10, 12, 20, 100]) kocka(k);
      for (let i = 0; i < 23; i++) kocka(100);  // a legrosszabb eset: 30 kocka, hosszú részletezés
      K.rnd = d => d; dobas();
      for (const [m, be] of [[''], ['nagy'], ['extra'], ['', 1], ['extra', 1]]) {
        if (be) d.dataset.beagyazva = '1'; else delete d.dataset.beagyazva;  // a DM oldalpanelén is
        if (m) d.dataset.meret = m; else delete d.dataset.meret;
        const w = d.clientWidth;
        ok(w > 0, 'látható keret');
        eq(kqa('#rollbar button').filter(b => { const r = b.getBoundingClientRect(); return r.right > w + 1 || r.left < -1 || b.scrollWidth > b.clientWidth + 1; }).map(b => b.textContent), [], 'kilóg: ' + (m || 'normál'));
        const hely = () => parseFloat(K.getComputedStyle(kq('main')).paddingBottom), sav = () => kq('#rollbar').getBoundingClientRect().height;
        await until(() => hely() >= sav(), 2000, `${m || 'normál'}: a lap alján elég hely`);
        const sp = kq('#lastRoll span'); ok(sp.scrollHeight > sp.clientHeight && sp.clientHeight <= 4.5 * parseFloat(K.getComputedStyle(sp).fontSize), 'a hosszú részletezés görgethető, nem nyújtja a sávot');
        K.frameElement.style.height = '300px';  // fekvő telefon: a sáv teteje sem csúszhat ki, a kockák görgetéssel elérhetők
        const bar = kq('#rollbar'); await until(() => bar.getBoundingClientRect().height <= 300, 2000, 'alacsony kijelző');
        ok(bar.getBoundingClientRect().top >= 0, 'a sáv teteje látszik'); bar.scrollTop = 0; ok(kq('#kockak [data-d]').getBoundingClientRect().top >= 0, 'az első kocka elérhető');
        K.frameElement.style.height = magas;
      }
    } finally { delete d.dataset.meret; K.frameElement.style.height = magas; delete d.dataset.beagyazva; }
  });
});

// ---------- varázslat törlése a szabálymotoros lapról (2026-12-24) ----------
describe('Telefonos lap: varázslat törlése a Varázslat fülön (szabálymotoros lap is)', () => {
  const sor = n => kqa('details').find(d => d.dataset.key === 'sp:' + n), torol = n => kclick(sor(n).querySelector('[data-act="spellRm"]'));
  const lap = () => K.eval('sheets.get("p1")'), nevek = () => lap().spells.map(x => x.name).sort();
  const nyit = (extra, rb = rbVarazs()) => { K.KApp.setRulebook({version: 'v', rb}); openSheet({spells: [], ...extra}); kclick('[data-tab="var"]'); };
  const varazslo = (extra = {}) => ({auto: true, build: {base: {int: 16}, levels: lv('Wizard', 1), spells: {Wizard: {cantrips: ['Light|PHB', 'Fire Bolt|PHB'], book: ['Shield|PHB', 'Sleep|PHB']}}}, ...extra});
  ktest('cantrip és szintes varázslat: a választásból is kikerül, újraszámolás után sem jön vissza; a többi és a saját marad; Mégse = marad', () => {
    nyit(varazslo({spells: [{name: 'Saját', level: 1, prepared: true}]}));
    eq(nevek(), ['Fire Bolt', 'Light', 'Saját', 'Shield', 'Sleep']);
    K.confirm = () => false; torol('Light'); eq(nevek().length, 5, 'Mégse');
    K.confirm = () => true; torol('Light');
    eq(lap().build.spells.Wizard, {cantrips: ['Fire Bolt|PHB'], book: ['Shield|PHB', 'Sleep|PHB']}); eq(nevek(), ['Fire Bolt', 'Saját', 'Shield', 'Sleep']);
    ok(lastUpdate().build && lastUpdate().spells, 'a felhőbe is'); has(kq('#toast').textContent, 'Light levéve');
    torol('Shield'); torol('Saját'); eq(nevek(), ['Fire Bolt', 'Sleep']);
    K.KApp.setSheets([{...sheetDoc(), id: 'p1', ...lap()}]); eq(nevek(), ['Fire Bolt', 'Sleep'], 'újratöltés után sem jön vissza');
    torol('Fire Bolt'); torol('Sleep'); eq(nevek(), [], 'az utolsó is törölhető');
    K.KApp.setSheets([{...sheetDoc(), id: 'p1', ...lap()}]); eq(nevek(), [], 'üresen sem jön vissza');
  });
  ktest('multiclass: csak a látható sor osztályából veszi le; jegyzetnél a kérdés szól róla', () => {
    nyit({auto: true, build: {base: {int: 16, cha: 16}, levels: [...lv('Wizard', 1), ...lv('Sorcerer', 1)], spells: {Wizard: {cantrips: ['Light|PHB']}, Sorcerer: {cantrips: ['Light|PHB', 'Mage Hand|PHB']}}}});
    const cls = lap().spells.find(x => x.name === 'Light').cls, masik = cls === 'Wizard' ? 'Sorcerer' : 'Wizard';
    let kerdes = ''; K.confirm = m => { kerdes = m; return true; };
    torol('Light');
    ok(!(lap().build.spells[cls]?.cantrips || []).includes('Light|PHB'), 'a sor osztályából levéve'); ok(lap().build.spells[masik].cantrips.includes('Light|PHB'), 'a másiké marad');
    has(kerdes, 'Más forrásból'); has(kq('#toast').textContent, 'továbbra is megvan'); eq(lap().spells.find(x => x.name === 'Light').cls, masik, 'a másik osztály sora marad');
    torol('Light'); ok(!sor('Light'), 'másodszorra eltűnik'); has(kq('#toast').textContent, 'Light levéve');
    nyit(varazslo({spells: [{name: 'Shield', level: 1, auto: true, note: 'fontos', ref: 'Shield|PHB', cls: 'Wizard'}]}));
    K.confirm = m => { kerdes = m; return false; }; torol('Shield'); has(kerdes, 'jegyzete is törlődik');
  });
  ktest('ismert varázslat (Bard) törölhető, az ismeretlen ref megmarad; a fixen is kapott cantripnél az üzenet jelzi, hogy marad; szabálykönyv-varázslatok nélkül magyarázat', () => {
    const rb = rbVarazs();
    rb.races.push({n: 'Fényes', s: 'PHB', fx: [{spells: [{t: 'known', lvl: 1, sp: ['light']}]}], traits: []});
    nyit({auto: true, build: {race: 'Fényes|PHB', base: {cha: 16}, levels: lv('Bard', 1), spells: {Bard: {cantrips: ['Light|PHB'], known: ['Sleep|PHB', 'Cure Wounds|PHB', 'Eltűnt|XYZ']}}}}, rb);
    torol('Sleep'); eq([...lap().build.spells.Bard.known].sort(), ['Cure Wounds|PHB', 'Eltűnt|XYZ']); ok(!sor('Sleep'));
    torol('Light'); has(kq('#toast').textContent, 'továbbra is megvan'); eq(lap().build.spells.Bard.cantrips || [], []);
    ok(sor('Light') && !sor('Light').querySelector('[data-act="spellRm"]'), 'a faji marad, már gomb nélkül'); has(sor('Light').textContent, 'Nem törölhető');
    K.KApp.setRulebook({version: 'v2', rb: {...rb, spells: []}}); kclick('[data-tab="var"]');
    ok(!sor('Cure Wounds').querySelector('[data-act="spellRm"]')); has(sor('Cure Wounds').textContent, 'nincsenek betöltve');
  });
  ktest('faji választott cantrip törölhető; a fixen kapott nem (magyarázat a gomb helyén); más lapján nincs gomb', () => {
    const rb = rbVarazs();
    rb.races.push({n: 'Probaelf', s: 'PHB', subs: 1, fx: [{spells: [{t: 'known', lvl: 1, sp: ['mage hand']}]}], traits: []});
    rb.subraces.push({n: 'High', race: 'Probaelf', s: 'PHB', fx: [{todo: 'known varázslat választása (1. szinttől)'}], traits: [{n: 'Cantrip', tx: 'Egy wizard cantrip.'}]});
    const extra = {auto: true, build: {race: 'Probaelf|PHB', subrace: 'High|PHB', base: {int: 16}, levels: lv('Fighter', 1), spells: {}}};
    nyit(extra, rb);
    const c = K.eval('calcOf(cur())').choices.find(x => x.kind === 'spell'); ok(c, 'van faji választás');
    K.eval('patch')({build: K.Sheet.setChoice(lap().build, c, ['Fire Bolt|PHB'])});
    eq(nevek(), ['Fire Bolt', 'Mage Hand']);
    ok(!sor('Mage Hand').querySelector('[data-act="spellRm"]')); has(sor('Mage Hand').textContent, 'Nem törölhető');
    torol('Fire Bolt'); eq(nevek(), ['Mage Hand']);
    openSheet(varazslo({spells: [{name: 'Light', level: 0, auto: true, ref: 'Light|PHB', cls: 'Wizard'}]}), 'mas@x.hu'); kclick('[data-tab="var"]');
    ok(sor('Light'), 'látszik'); eq(kqa('[data-act="spellRm"]').length, 0);
  });
});
// ======================================================================
describe('Telefon: a DM Screennel egyező számolás (2026-12-24)', () => {
  ktest('sima képességpróba Jack of All Trades-szel; dobáskérés is', () => {
    openSheet({classes: [{name: 'Bard', level: 5}], jack: true}); kclick('[data-tab="kep"]');
    K.rnd = () => 10; kclick('.abil[data-kind="check:int"]');
    has(kq('#lastRoll').textContent, '12', 'INT 12: +1, Jack +1');
    eq(K.Sheet.reqRoll(K.eval('cur()'), 'check:int').bonus, 2);
  });
  ktest('halálmentő: Bless, Bane és Exhaustion 3+ számít, a természetes 1 / 20 marad', () => {
    const dob = (extra, ...rnd) => {
      openSheet({hp: {max: 24, cur: 0, temp: 0}, ...extra}); let i = 0; K.rnd = () => rnd[Math.min(i++, rnd.length - 1)];
      klog.length = 0; kclick('[data-act="dsRoll"]');
      return lastUpdate().deathSaves;
    };
    eq(dob({conditions: ['Bless']}, 8, 8, 2), {ok: 1, fail: 0}, '8 + Bless 2 = 10');
    eq(dob({conditions: ['Bane']}, 11, 11, 2), {ok: 0, fail: 1}, '11 − Bane 2 = 9');
    eq(dob({exhaustion: 3}, 18, 3), {ok: 0, fail: 1}, 'hátrány: a 3 számít');
    eq(dob({conditions: ['Bane']}, 20, 20, 4), {ok: 0, fail: 0}, 'természetes 20: felkel');
    eq(dob({conditions: ['Bless']}, 1, 1, 4), {ok: 0, fail: 2}, 'természetes 1: két kudarc');
  });
  ktest('NPC nyilvános részét a telefon sem írja', () => {
    openSheet({owner: ''}, 'dm@x.hu', true);
    K.KApp.setChars([{id: 'p1', kind: 'npc', owner: '', visibility: 'party', name: 'Őr', ac: null, hp: null}]);
    klog.length = 0; K.write('p1', {hp: {max: 24, cur: 5, temp: 0}});
    ok(klog.some(l => l[0] === 'update'), 'a lapra ír'); ok(!klog.some(l => l[0] === 'pub'), 'a characters-be nem');
  });
});
// ======================================================================
describe('Telefon: Harc fül – leírás, plusz sebzés, homebrew támadás, varázslatok', () => {
  const sor = n => kqa('.atkli').find(r => r.querySelector('b').textContent === n);
  const nevek = () => kqa('.atkli').map(r => r.querySelector('b').textContent);
  const gomb = (n, act) => sor(n).querySelector(`[data-act="${act}"]`);
  const hbIr = o => { for (const [k, v] of Object.entries(o)) kset(`[data-hb="${k}"]`, v, 'input'); };
  const lap = () => K.eval('sheets.get("p1")');
  const hbAt = (name, extra = {}) => ({name, hit: '+5', dmg: '1d8+3 slashing', note: '', sajat: true, ...extra});
  const varazsSor = n => kqa('#harcSpells details').find(d => d.querySelector('b').textContent.startsWith(n));
  const spells = () => [{name: 'Fireball', level: 3, harc: true}, {name: 'Fire Bolt', level: 0}, {name: 'Shield', level: 1, prepared: true}];
  const rbTargy = async () => {
    const rb = await fakeRb();
    rb.items.push({n: 'Sword of Wounding', s: 'DMG', tc: 'M', dmg: '1d8 slashing', tx: "It takes 1d4 necrotic damage at the start of each of the wounded creature's turns."});
    return rb;
  };
  const seb = () => ({attacks: [{name: 'Sword of Wounding', hit: '+5', dmg: '1d8+3 slashing', note: ''}], inventory: [{name: 'Sword of Wounding', qty: 1, equipped: true, ref: 'Sword of Wounding|DMG', note: 'a nagyapáé'}]});

  ktest('a támadás neve a leírást nyitja (tárgy, jegyzet); szabálykönyv nélkül ezt jelzi; a plusz sebzés külön gombbal dobható', async () => {
    openSheet(seb());
    has(sor('Sword of Wounding').textContent, 'szabálykönyv kell'); eq(kqa('.atkli [data-act="dmg"]').length, 1);
    K.KApp.setRulebook({version: 'v1', rb: await rbTargy()});
    openSheet(seb());
    const d = sor('Sword of Wounding').querySelector('details');
    has(d.textContent, "start of each of the wounded creature"); has(d.textContent, 'Jegyzet: a nagyapáé');
    ok(!d.open); d.querySelector('summary b').click(); ok(d.open, 'a név nyitja');
    eq(kqa('.atkli [data-act="dmg"]')[0].textContent, '1d8+3 🪓', 'a fő sebzésen is ikon'); eq(kqa('.atkli [data-act="dmg"]')[0].dataset.expr, '1d8+3');
    const p = kqa('.atkli [data-act="dmg"]')[1];
    eq(p.textContent, '＋1d4 💀'); has(p.title, 'necrotic damage'); eq(p.getAttribute('aria-label'), 'Plusz sebzés: 1d4 necrotic');
    has(p.closest('details').querySelector('.pluszok').textContent, '1d4 💀 necrotic');
    const ik = K.Sheet.DMG_TYPES.map(t => K.Sheet.DMG_IKON[t]); ok(ik.every(Boolean) && new Set(ik).size === 13, 'minden sebzéstípusnak saját ikonja van');
    K.rnd = () => 3; kclick(p);
    eq([lastUpdate().rolls[0].label, lastUpdate().rolls[0].total, lastUpdate().rolls[0].dt], ['Sword of Wounding – plusz sebzés (necrotic)', '3', 'necrotic']);
    openSheet({...seb(), owner: 'b@x.hu'});
    ok(kqa('.atkli [data-act="dmg"]').length === 2 && sor('Sword of Wounding').querySelector('.tx'), 'csak olvasható lapon is');
  });
  ktest('homebrew támadás felvétele, szerkesztése, törlése; hibás találatot nem ment; a beírt szöveg az újrarajzolást túléli', () => {
    openSheet({attacks: [], inventory: []});
    kclick('[data-act="hbUj"]');
    hbIr({name: 'Árnyékpenge', hit: '5', dmg: '1d8+3 slashing', plusz: '1d4 necrotic', desc: 'Sötét penge.'});
    K.render(true);
    eq([kq('[data-hb="name"]').value, kq('[data-hb="desc"]').value], ['Árnyékpenge', 'Sötét penge.'], 'újrarajzolás után is megvan');
    let uz = ''; K.alert = m => { uz = String(m); };
    kclick('[data-act="hbMent"]'); has(uz, 'Találat'); eq(klog.filter(l => l[0] === 'update').length, 0);
    hbIr({hit: '+6', name: ''}); uz = ''; kclick('[data-act="hbMent"]'); has(uz, 'nevet');
    hbIr({name: 'Árnyékpenge', plusz: '2 fire'}); uz = ''; kclick('[data-act="hbMent"]'); has(uz, 'Plusz sebzés'); eq(klog.filter(l => l[0] === 'update').length, 0);
    hbIr({plusz: '1d4 necrotic', note: 'range 60 ft.'}); kclick('[data-act="hbMent"]');
    eq(lastUpdate().attacks, [{name: 'Árnyékpenge', hit: '+6', dmg: '1d8+3 slashing', note: 'range 60 ft.', sajat: true, desc: 'Sötét penge.', plusz: '1d4 necrotic'}]);
    eq(sor('Árnyékpenge').querySelector('[data-act="dmg"]').dataset.kind, 'wdmg', 'a megjegyzés range szava távolságivá teszi');
    ok(!kq('#hbForm')); has(sor('Árnyékpenge').textContent, 'homebrew'); has(sor('Árnyékpenge').textContent, 'Sötét penge.'); has(sor('Árnyékpenge').textContent, '＋1d4 💀');
    kclick(gomb('Árnyékpenge', 'hbSzerk')); eq(kq('[data-hb="hit"]').value, '+6');
    hbIr({name: 'Holdpenge', plusz: ''}); kclick('[data-act="hbMent"]');
    eq([lastUpdate().attacks.length, lastUpdate().attacks[0].name, lastUpdate().attacks[0].plusz], [1, 'Holdpenge', undefined]);
    // közben a felhőből megváltozott sor: nem ír
    kclick(gomb('Holdpenge', 'hbSzerk'));
    K.KApp.setSheets([{...lap(), id: 'p1', attacks: [hbAt('Holdpenge', {hit: '+9'})]}]);
    klog.length = 0; uz = ''; kclick('[data-act="hbMent"]');
    has(uz, 'megváltozott'); eq(klog.length, 0);
    kclick('[data-act="hbMegse"]'); ok(!kq('#hbForm'));
    K.confirm = () => false; kclick(gomb('Holdpenge', 'hbTorol')); eq(klog.length, 0);
    K.confirm = () => true; kclick(gomb('Holdpenge', 'hbTorol')); eq(lastUpdate().attacks, []);
    openSheet({attacks: [hbAt('Holdpenge')]}, 'mas@x.hu');
    ok(!kq('[data-act="hbUj"]') && !kq('[data-act="hbSzerk"]') && !kq('[data-act="hbTorol"]'), 'csak olvasható lapon nincs szerkesztés');
  });
  ktest('a Rage a homebrew fő sebzéséhez jár, a plusz sebzéshez nem', () => {
    openSheet({classes: [{name: 'Barbarian', level: 3}], conditions: ['Rage'], attacks: [hbAt('Árnyékpenge', {plusz: '1d4 necrotic'})]});
    K.rnd = () => 2;
    const [fo, plusz] = [...sor('Árnyékpenge').querySelectorAll('[data-act="dmg"]')];
    kclick(fo); eq(lastUpdate().rolls[0].total, '7', '2 + 3 + Rage 2');
    kclick([...sor('Árnyékpenge').querySelectorAll('[data-act="dmg"]')][1]); eq(lastUpdate().rolls[0].total, '2');
    ok(plusz && !lastUpdate().rolls[0].detail.includes('Rage'));
  });
  ktest('az Alapadatok mentése (régi piszkozatból is) nem törli és nem üríti a homebrew sorokat; kézi és motoros lapon', () => {
    for (const motor of [false, true]) {
      const extra = motor ? {auto: true, build: {base: {str: 10}, levels: lv('Fighter', 1)}} : {};
      openSheet({...extra, attacks: [], inventory: []});
      kclick('[data-tab="adat"]');   // a piszkozat még homebrew nélkül készül
      kclick('[data-tab="harc"]'); kclick('[data-act="hbUj"]'); hbIr({name: 'Árnyékpenge', desc: 'x'}); kclick('[data-act="hbMent"]');
      kclick('[data-tab="adat"]');
      kq('#edForm').elements.name.value = 'Új név'; klog.length = 0; kclick('[data-act="edSave"]');
      eq([lap().name, lap().attacks.map(a => [a.name, a.desc])], ['Új név', [['Árnyékpenge', 'x']]], motor ? 'motoros' : 'kézi');
      // friss piszkozatban sincs szerkeszthető sora, csak a hint
      kclick('[data-act="edCancel"]');
      ok(![...kqa('#edForm input')].some(i => i.value === 'Árnyékpenge'), 'nem szerkeszthető itt'); has(ktext(), 'a Harc fülön szerkeszthetők');
      kq('#edForm').elements.name.value = 'Harmadik'; kclick('[data-act="edSave"]');
      eq(lap().attacks.map(a => a.name), ['Árnyékpenge']);
    }
  });
  ktest('húzás a lenyitható sorokkal; a ⠿-ra koppintás nem nyit le', () => {
    openSheet({attacks: [hbAt('Egy'), hbAt('Kettő')]});
    const fog = () => kqa('[data-drag="atk"]');
    kclick(fog()[0]); ok(!sor('Egy').querySelector('details').open, 'a fogantyú nem nyit');
    const pe = (el, type, y) => el.dispatchEvent(new K.PointerEvent(type, {bubbles: true, cancelable: true, pointerId: 7, clientY: y}));
    const r = kqa('.atkli').map(x => x.getBoundingClientRect());
    pe(fog()[0], 'pointerdown', r[0].top + 5); ok(sor('Egy').classList.contains('dragging'));
    pe(fog()[0], 'pointermove', r[1].bottom + 5); pe(fog()[0], 'pointerup', r[1].bottom + 5);
    eq([lastUpdate().attacks.map(a => a.name), nevek()], [['Kettő', 'Egy'], ['Kettő', 'Egy']]);
  });
  ktest('varázslat a Harc fülre: felvétel a legördülőből és a Varázslat fülről, levétel mindkettőről; Cast a Harc fülről; csak olvasható lap', async () => {
    K.KApp.setRulebook({version: 'v1', rb: await fakeRb()});
    openSheet({spells: [], attacks: []}); ok(!ktext().includes('Varázslat a Harc fülre') && !kq('#harcAdd'), 'varázslat nélkül nincs rész');
    openSheet({spells: spells(), spellcasting: {ability: 'int', slots: [2, 0, 1], used: [0, 0, 0]}});
    ok(varazsSor('Fireball') && !varazsSor('Shield'), 'csak a kitett');
    has(varazsSor('Fireball').textContent, 'nincs bekészítve'); ok(!varazsSor('Fireball').querySelector('[data-act="prep"], [data-act="spellRm"]'));
    eq(kqa('#harcAdd optgroup').map(g => g.label), ['Cantrip', '1st level']);
    kset('#harcAdd', '2');
    eq(lastUpdate().spells.map(x => !!x.harc), [true, false, true]);
    ok(varazsSor('Shield') && !varazsSor('Shield').textContent.includes('nincs bekészítve'));
    kclick(varazsSor('Fireball').querySelector('[data-act="castOpen"]'));
    kclick('#harcSpells .castpick [data-act="cast"]');
    eq(lastUpdate().spellcasting.used.slice(0, 3), [0, 0, 1]);
    kclick(varazsSor('Shield').querySelector('[data-act="spellHarc"]'));
    eq(lastUpdate().spells.map(x => !!x.harc), [true, false, false]);
    kclick('[data-tab="var"]');
    const vsor = n => kqa('details').find(d => d.querySelector('b')?.textContent.startsWith(n));
    has(vsor('Fireball').querySelector('[data-act="spellHarc"]').textContent, 'Levétel');
    kclick(vsor('Fire Bolt').querySelector('[data-act="spellHarc"]')); eq(lastUpdate().spells.map(x => !!x.harc), [true, true, false]);
    kclick(vsor('Fireball').querySelector('[data-act="spellHarc"]')); eq(lastUpdate().spells.map(x => !!x.harc), [false, true, false]);
    openSheet({spells: spells()}, 'mas@x.hu'); kclick('[data-tab="harc"]');
    ok(varazsSor('Fireball') && varazsSor('Fireball').querySelector('.tx'), 'a leírás látszik');
    ok(!kq('#harcAdd') && !kq('[data-act="spellHarc"]'), 'szerkesztő gombok nincsenek');
  });
  ktest('a varázslat sebzésgombján a sebzéstípus ikonja (mindkét fülön), a neve a lenyitott sorban; választható típusnál és gyógyításnál nincs ikon', async () => {
    const rb = await fakeRb(), uj = (n, tx) => rb.spells.push({n, s: 'PHB', l: 1, sc: 'evocation', tx});
    uj('Teszt Jég', 'It stops fire damage. The target takes 2d8 cold damage.'); uj('Teszt Kettős', 'It takes 5d10 radiant or necrotic damage.');
    uj('Teszt Gömb', 'Choose acid, cold, or fire. The target takes 3d8 damage of the type you chose.'); uj('Teszt Gyógy', 'The target regains 1d8 hit points.');
    K.KApp.setRulebook({version: 'v1', rb});
    openSheet({spellcasting: {ability: 'int', slots: [2]}, spells: ['Teszt Jég', 'Teszt Kettős', 'Teszt Gömb', 'Teszt Gyógy'].map(name => ({name, level: 1, prepared: true, harc: true}))});
    const g = () => Object.fromEntries(kqa('#main details').filter(d => /^h?sp:/.test(d.dataset.key)).map(d => [d.querySelector('b').textContent.slice(6), d.querySelector('[data-act="dmg"]').textContent]));
    const vart = {Jég: '2d8 ❄️', Kettős: '5d10 💀☀️', Gömb: '3d8', Gyógy: '1d8'};
    const rend = o => Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1);
    eq(rend(g()), rend(vart), 'Harc fül');
    has(varazsSor('Teszt Jég').querySelector('.sebzestipus').textContent, '2d8 ❄️ cold'); ok(!varazsSor('Teszt Gömb').querySelector('.sebzestipus'));
    K.rnd = () => 3; kclick(varazsSor('Teszt Jég').querySelector('[data-act="dmg"]'));
    eq([lastUpdate().rolls[0].total, lastUpdate().rolls[0].dt], ['6', 'cold'], 'az ikon nem zavarja a dobást');
    kclick('[data-tab="var"]'); eq(rend(g()), rend(vart), 'Varázslat fül');
  });
  ktest('a Harc fülre kitett varázslatok szintenként, ábécérendben, a spell slotokkal; csukva kerülnek ki', () => {
    const sp = (name, level, x = {}) => ({name, level, prepared: true, ...x});
    openSheet({attacks: [], spellcasting: {ability: 'wis', slots: [4, 2], used: [1, 0]}, spells: [sp('Web', 2, {harc: true}), sp('Shield', 1, {harc: true}), sp('Bless', 1), sp('Light', 0, {harc: true})]});
    const rend = () => [...kq('#harcSpells').querySelectorAll('h3, summary b')].map(x => x.textContent.trim());
    eq(rend(), ['Cantripek', 'Light', '1st level', 'Shield', '2nd level', 'Web']);
    // a Varázslat fülön nyitott sorból kitéve is csukva jön ki, és a Varázslat fülön nyitva marad
    kclick('[data-tab="var"]');
    K.eval("openKeys.add('sp:Bless'); castOpen = 2; render(true)");
    kclick('[data-act="spellHarc"][data-name="Bless"]');
    ok(kqa('#main details').find(d => d.dataset.key === 'sp:Bless').open);
    kclick('[data-tab="harc"]');
    eq(rend(), ['Cantripek', 'Light', '1st level', 'Bless', 'Shield', '2nd level', 'Web']);
    ok(kqa('#harcSpells details').every(d => !d.open) && !kq('#harcSpells .castpick'), 'csukva');
    // nyitva levéve, majd újra kitéve: megint csukva
    K.eval("openKeys.add('hsp:Bless'); render(true)"); ok(varazsSor('Bless').open);
    kclick(varazsSor('Bless').querySelector('[data-act="spellHarc"]')); kset('#harcAdd', '2'); ok(!varazsSor('Bless').open);
    // a slotok pöttyei itt is használhatók
    eq(kqa('#harcSlots .li').length, 2);
    kclick('#harcSlots [data-act="slot"][data-l="1"][data-j="0"]'); eq(lastUpdate().spellcasting.used.slice(0, 2), [1, 1]);
    openSheet({attacks: [], spellcasting: {ability: 'wis', slots: [4]}, spells: [sp('Bless', 1)]});
    ok(!kq('#harcSlots') && !kq('#harcSpells') && kq('#harcAdd'), 'kitett varázslat nélkül nincs slot és lista');
  });
  ktest('újraszámolás és felszerelés: a harc jel és a homebrew sor (azonos névvel is) megmarad, a sorrendjével; visszaállításnál a harc jel a mostani lapé', () => {
    const H = K.Sheet, rb = rb3();
    const s = H.norm({auto: true, build: {base: {str: 16}, levels: lv('Barbarian', 1)}, inventory: [{name: 'Longsword', qty: 1, equipped: true}],
      attacks: [hbAt('Longsword', {hit: '+9'}), {name: 'Longsword', hit: '+5', dmg: '1d8+3 slashing', note: '', auto: true}],
      spells: [{name: 'Fire Bolt', level: 0, harc: true, auto: true}, {name: 'Bless', level: 1, harc: true, always: true, auto: true}]});
    const c = H.calc(s, rb);
    c.full = true; c.learned = [{name: 'Fire Bolt', level: 0, ref: 'Fire Bolt|PHB', cls: 'Wizard'}]; c.always = [{name: 'Bless', level: 1, ref: 'Bless|PHB'}];
    const n = H.norm({...s, ...H.materialize(s, c)});
    eq(n.attacks.map(a => [a.name, !!a.sajat]), [['Longsword', true], ['Longsword', false]], 'mindkettő, a régi sorrendben');
    eq(n.spells.map(x => [x.name, !!x.harc]).sort(), [['Bless', true], ['Fire Bolt', true]]);
    const p = H.equipPatch(s, rb, false);
    eq(p.attacks.map(a => [a.name, !!a.sajat]), [['Longsword', true], ['Longsword', false]]);
    const regi = H.norm({...s, spells: [{name: 'Fire Bolt', level: 0}, {name: 'Light', level: 0, harc: true}]});
    const vissza = H.restorePatch(H.norm({...s, auto: false}), {sheet: {...regi, auto: false}, reason: 'kezi'}, null);
    eq(vissza.spells.map(x => [x.name, !!x.harc]), [['Fire Bolt', true], ['Light', true]]);
  });
  const levetel = n => sor(n).querySelector('[data-act="atkHarcKi"]');
  ktest('levétel a Harc fülről: megerősítés nélkül, a felszerelés és a varázslatlista marad; a legördülőből visszatehető; a húzás a rejtett sor mellett is jó', () => {
    const at = name => ({name, hit: '+5', dmg: '1d6+3 piercing', note: ''});
    openSheet({attacks: [at('Longsword'), at('Fire Bolt'), at('Dagger'), at('Bite'), hbAt('Árnyékpenge')], spells: [{name: 'Fire Bolt', level: 0, harc: true}],
      inventory: ['Longsword', 'Dagger'].map(name => ({name, qty: 1, equipped: true}))});
    ok(!kq('#atkAdd'), 'levett támadás nélkül nincs legördülő');
    ok(!levetel('Árnyékpenge') && gomb('Árnyékpenge', 'hbTorol'), 'homebrew: csak a törlés');
    K.confirm = () => { throw new Error('nem kell megerősítés'); };
    for (const n of ['Longsword', 'Fire Bolt']) kclick(levetel(n));
    eq(Object.keys(lastUpdate()).sort(), ['attacks', 'updatedAt', 'updatedBy'], 'csak a támadások íródnak');
    eq(lastUpdate().attacks.map(a => [a.name, !!a.harcKi]), [['Longsword', true], ['Fire Bolt', true], ['Dagger', false], ['Bite', false], ['Árnyékpenge', false]]);
    eq(nevek(), ['Dagger', 'Bite', 'Árnyékpenge']); ok(varazsSor('Fire Bolt'), 'a kitett varázslat marad');
    eq([...kq('#atkAdd').options].slice(1).map(o => o.textContent), ['Longsword', 'Fire Bolt']);
    // húzás levett sorok mellett: az eredeti indexek szerint rendez, a rejtettek a helyükön maradnak
    const pe = (el, type, y) => el.dispatchEvent(new K.PointerEvent(type, {bubbles: true, cancelable: true, pointerId: 7, clientY: y}));
    const fog = kqa('[data-drag="atk"]'), r = kqa('.atkli').map(x => x.getBoundingClientRect());
    pe(fog[0], 'pointerdown', r[0].top + 5); pe(fog[0], 'pointermove', r[1].bottom + 5); pe(fog[0], 'pointerup', r[1].bottom + 5);
    eq(lastUpdate().attacks.map(a => a.name), ['Longsword', 'Fire Bolt', 'Bite', 'Dagger', 'Árnyékpenge']);
    kset('#atkAdd', '0');
    eq(lastUpdate().attacks.map(a => [a.name, !!a.harcKi]).slice(0, 2), [['Longsword', false], ['Fire Bolt', true]]);
    eq(nevek(), ['Longsword', 'Bite', 'Dagger', 'Árnyékpenge']); ok(!sor('Longsword').querySelector('details').open);
    kclick('[data-tab="fel"]'); ok(ktext().includes('Longsword') && ktext().includes('Dagger'), 'a felszerelés megmaradt');
    // csak olvasható lapon sem gomb, sem legördülő
    openSheet({attacks: [at('Bite'), {...at('Claw'), harcKi: true}]}, 'mas@x.hu');
    kclick('[data-tab="harc"]'); ok(!kq('[data-act="atkHarcKi"]') && !kq('#atkAdd')); eq(nevek(), ['Bite']);
  });
  ktest('homebrew támadás levétele végleges törlés: figyelmeztet, Mégse esetén marad, OK-ra csak az törlődik; a kitett varázslat gombja „✕ Levétel a Harc fülről”', () => {
    openSheet({attacks: [hbAt('Árnyékpenge'), hbAt('Holdpenge')], spells: [{name: 'Bless', level: 1, harc: true}]});
    let kerdes = ''; K.confirm = m => { kerdes = m; return false; };
    kclick(gomb('Árnyékpenge', 'hbTorol')); has(kerdes, 'Véglegesen törlődik'); eq(klog.length, 0); eq(nevek(), ['Árnyékpenge', 'Holdpenge']);
    K.confirm = () => true; kclick(gomb('Árnyékpenge', 'hbTorol')); eq(lastUpdate().attacks.map(a => a.name), ['Holdpenge']);
    const b = varazsSor('Bless').querySelector('[data-act="spellHarc"]');
    eq(b.textContent, '✕ Levétel a Harc fülről'); kclick(b); eq(lastUpdate().spells.map(x => [x.name, !!x.harc]), [['Bless', false]]);
  });
  ktest('a harcKi jel: újraszámoláskor és felszereléskor név szerint megmarad; a levett, majd újra felszerelt fegyver visszakerül; homebrew soron nincs; a DM oldalon is eltűnik', () => {
    const H = K.Sheet, rb = rb3();
    const s = H.norm({auto: true, build: {base: {str: 16}, levels: lv('Barbarian', 1)}, inventory: [{name: 'Longsword', qty: 1, equipped: true}],
      attacks: [{name: 'Longsword', hit: '+5', dmg: '1d8+3 slashing', auto: true, harcKi: true}, hbAt('Longsword', {harcKi: true})]});
    eq(s.attacks.map(a => [!!a.sajat, a.harcKi]), [[false, true], [true, undefined]], 'homebrew soron nincs');
    const jel = n => n.attacks.map(a => [!!a.sajat, !!a.harcKi]);
    eq(jel(H.norm({...s, ...H.materialize(s, {...H.calc(s, rb), full: true})})), [[false, true], [true, false]], 'materialize');
    eq(jel(H.norm({...s, ...H.equipPatch(s, rb, false)})), [[false, true], [true, false]], 'equipPatch');
    const le = H.norm({...s, inventory: [{name: 'Longsword', qty: 1}]}), nelkul = H.norm({...le, ...H.equipPatch(le, rb, false)});
    eq(jel(nelkul), [[true, false]], 'levéve a karakterről: a számolt sor eltűnik');
    const vissza = H.norm({...nelkul, inventory: s.inventory});
    eq(jel(H.norm({...vissza, ...H.equipPatch(vissza, rb, false)})).filter(([sajat]) => !sajat), [[false, false]], 'újra felszerelve visszajön');
    const d = H.norm({...sheetDoc(), attacks: [{name: 'Bite', harcKi: true}, {name: 'Claw'}]});
    eq(H.harcTamadasok(d).map(a => a.name), ['Claw']);
    eq(W.sheetToCreature(W.Sheet.norm({...sheetDoc(), attacks: [{name: 'Bite', harcKi: true}, {name: 'Claw'}]}), {kind: 'pc'}).actions.map(a => a.name), ['Claw']);
  });
  ktest('a harcKi jel a kézi szerkesztő mentésekor megmarad, régi piszkozatból is', () => {
    const at = name => ({name, hit: '+5', dmg: '1d6 piercing', note: ''});
    for (const auto of [false, true]) {
      openSheet({auto, build: auto ? {base: {}, levels: lv('Rogue', 1)} : null, attacks: [at('Bite'), at('Claw')]});
      kclick('[data-tab="adat"]');
      kclick('[data-tab="harc"]'); kclick(levetel('Bite'));
      K.KApp.setSheets([{...sheetDoc(), id: 'p1', auto, build: auto ? {base: {}, levels: lv('Rogue', 1)} : null, attacks: lastUpdate().attacks}]);
      kclick('[data-tab="adat"]'); kset('#edForm [name="at_note_1"]', 'éles');
      klog.length = 0; kclick('[data-act="edSave"]');
      eq(lastUpdate().attacks.map(a => [a.name, !!a.harcKi, a.note]), [['Bite', true, ''], ['Claw', false, 'éles']], auto ? 'motoros' : 'kézi');
    }
  });
  ktest('befecskendezett kód a levett támadás nevében: a legördülőben sem fut le', () => {
    K.__xss = 0;
    openSheet({attacks: [{name: XSS + XQ, harcKi: true}, {name: XQ + 'Bite'}], inventory: [{name: XSS + XQ, qty: 1, equipped: true}, {name: XQ + 'Bite', qty: 1, equipped: true}]});
    ok(kq('#atkAdd') && kq('[data-act="atkHarcKi"]'));
    eq(K.document.querySelectorAll('main [onmouseover], main img[src="x"]').length, 0); ok(!K.__xss, 'lefutott a kód');
  });
  ktest('befecskendezett kód a homebrew támadásban és a tárgyjegyzetben: nem fut le a telefonon és a DM statblokkban sem', async () => {
    const rb = await rbTargy(); rb.items.at(-1).tx = `It takes 1d4 necrotic damage ${XSS}${XQ}.`;
    K.KApp.setRulebook({version: 'v1', rb});
    K.__xss = 0;
    const extra = {attacks: [...seb().attacks, hbAt(XSS, {desc: XSS + XQ, plusz: `1d4 ${XQ}, ${XSS} 1d6`, hit: '+1'})], inventory: [{...seb().inventory[0], note: XSS + XQ}]};
    openSheet(extra);
    kclick(sor(XSS).querySelector('[data-act="hbSzerk"]'));
    eq(K.document.querySelectorAll('main [onmouseover], main img[src="x"]').length, 0);
    ok(!K.__xss, 'lefutott a kód');
    const c = W.sheetToCreature(W.Sheet.norm({...sheetDoc(), ...extra}), null);
    $('#detail').innerHTML = W.statblock(c);
    assertNoXss();
  });
});
