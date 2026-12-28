// DM Screen – regressziós tesztek: felhő mentés (ál-adatbázis), Initiative tracker, felület, online ellenőrzések, biztonság (XSS), biztonsági mentések, zsákmány, Csapat nézet.
// A keret és a közös segédek: tests/keret.js. A fájlok a tests/index.html sorrendjében töltődnek; egy fájl a korábbiak segédeit használhatja.
'use strict';

// ======================================================================
describe('Felhő mentés (ál-adatbázissal)', () => {
  const fakeDb = () => {
    const store = {}, log = [];
    return {store, log, db: {
      get: async p => store[p] ? structuredClone(store[p]) : null,
      list: async col => Object.entries(store).filter(([k]) => k.startsWith(col + '/')).map(([k, v]) => ({...structuredClone(v), id: k.split('/')[1]})),
      set: async (p, d) => { store[p] = structuredClone(d); log.push('set ' + p); },
      del: async p => { delete store[p]; log.push('del ' + p); }
    }};
  };
  test('üres felhő: a böngészőben lévő adat feltöltődik', async () => {
    const f = fakeDb();
    W.localStorage.setItem('dmscreen', JSON.stringify({library: [{id: 'a1', name: 'Rella', kind: 'pc'}], enc: {list: [], round: 1, active: null}, saved: [{name: 'Régi', list: []}], settings: {}}));
    await W.DMApp.setAuth({status: 'signedIn', email: 'teszt@example.com', db: f.db});
    await mentve();
    W.localStorage.removeItem('dmscreen');
    ok(Object.keys(f.store).includes('dmscreen_library/a1') && Object.keys(f.store).includes('dmscreen/state'), 'nem töltődött fel: ' + Object.keys(f.store));
    eq(Object.keys(f.store).filter(k => k.startsWith('dmscreen_saved/')).length, 1);
    ok($('#gate').hidden, 'a belépő képernyő nem tűnt el');
  });
  test('csak a megváltozott dokumentum íródik; törlés is', async () => {
    const f = fakeDb();
    f.store['dmscreen_library/a'] = {name: 'A'}; f.store['dmscreen_library/b'] = {name: 'B'}; f.store['dmscreen/state'] = {enc: {list: [], round: 1, active: null}, settings: {}};
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db});
    await mentve(); eq(f.log.splice(0).filter(l => !l.includes('backup')), [], 'betöltés után (a napi mentésen kívül) nem kellene írni');
    A('S.library.find(c => c.id === "a").ac = 17; save()'); await mentve();
    eq(f.log.splice(0), ['set dmscreen_library/a']);
    add(mk()); await mentve();
    eq(f.log.splice(0), ['set dmscreen/state']);
    A('S.library = S.library.filter(c => c.id !== "b"); save()'); await mentve();
    eq(f.log.splice(0), ['del dmscreen_library/b']);
  });
  // a többi teszt a mentve() segéddel rögtön lefuttatja a mentést; a késleltetést magát ez a teszt nézi, valódi idővel
  test('késleltetett mentés: a save() 400 ms múlva ír, a gyors egymás utáni hívásokból egy írás lesz', async () => {
    const f = fakeDb();
    f.store['dmscreen_library/a'] = {name: 'A'}; f.store['dmscreen/state'] = {enc: {list: [], round: 1, active: null}, settings: {}};
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db});
    await mentve(); f.log.splice(0);
    A('S.library[0].ac = 11; save()'); await wait(150);
    A('S.library[0].ac = 12; save()'); await wait(150);
    A('S.library[0].ac = 13; save()'); await wait(150);
    eq(f.log, [], 'az utolsó hívás után 400 ms-ig még nem ír');
    ok(A('saveTimer'), 'a mentés be van időzítve');
    await until(() => f.log.length, 2000, 'a késleltetett mentés');
    eq([f.log, f.store['dmscreen_library/a'].ac, A('saveTimer')], [['set dmscreen_library/a'], 13, null]);
  });
  test('betöltés a felhőből visszaadja a könyvtárat és az encountert', async () => {
    const f = fakeDb();
    f.store['dmscreen_library/x'] = {name: 'Zombie', kind: 'monster'};
    f.store['dmscreen_saved/s1'] = {name: 'Harc', list: []};
    f.store['dmscreen/state'] = {enc: {list: [], round: 3, active: null}, settings: {rollHp: true}};
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db});
    eq([A('S.library').map(c => c.name), A('S.saved').map(e => e.id), A('S.enc.round'), A('S.settings.rollHp'), A('S.settings.groupInit')], [['Zombie'], ['s1'], 3, true, true]);
  });
  test('idegen fiók: hozzáférés megtagadva üzenet', async () => {
    const f = fakeDb(); f.db.get = async () => { const e = new Error('x'); e.code = 'permission-denied'; throw e; };
    await W.DMApp.setAuth({status: 'signedIn', email: 'idegen@example.com', db: f.db});
    ok(!$('#gate').hidden); has($('#gate').textContent, 'nem fér hozzá');
  });
  test('kijelentkezve a belépő képernyő látszik', async () => {
    await W.DMApp.setAuth({status: 'signedOut'});
    ok(!$('#gate').hidden); ok($('#gate [data-act="signIn"]'), 'nincs belépés gomb');
  });
  test('írási hiba: üzenet, és legközelebb mindent újraír', async () => {
    const f = fakeDb();
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db});
    f.db.set = async () => { const e = new Error('x'); e.code = 'unavailable'; throw e; };
    add(mk()); await mentve();
    has($('#saveState').textContent, 'sikertelen');
    eq(A('lastSaved.state'), '');
  });
});

// ======================================================================
describe('Initiative tracker', () => {
  test('csak a nyilvános mezők mennek át (nincs AC, jegyzet, statok)', () => {
    const [g] = add(mk()); g.notes = 'titok';
    eq(Object.keys(W.publicView().list[0]).sort(), ['active', 'cond', 'hp', 'id', 'kind', 'max', 'name', 'portrait', 'side', 'status', 'temp']);
    hasNot(JSON.stringify(W.publicView()), 'titok');
    hasNot(JSON.stringify(W.publicView()), '"ac"');
  });
  test('állapotok: sértetlen, sérült, súlyosan sérült, halott, haldoklik', () => {
    const g = add(mk('Ogre', {hp: {max: 20}}), 5); g[1].hp = 15; g[2].hp = 10; g[3].hp = 0; g[3].dead = true; g[4].hp = 0;
    const [p] = add(pc('Rella', 3, {share: {hp: 'label'}})); p.hp = 0;
    A(`S.library = [normCreature({id: 'x', name: 'x', kind: 'monster'})]`);
    eq(W.publicView().list.map(e => e.status).filter(Boolean).sort(), ['bloodied', 'dead', 'dead', 'healthy', 'hurt'].sort(), 'a játékos pontos HP-nál nincs állapot');
  });
  test('0 HP-n NPC és szörny mindig „Halott” (csapattársként is, bármelyik HP-mutatásnál), „Haldoklik” csak játékos', async () => {
    const lib = (n, kind, hp) => W.upsertLibrary(W.normCreature({...mk(n, {kind, hp: {max: 20}}), share: {vis: 'party', hp}}));
    const [a] = add(lib('Címkés NPC', 'npc', 'label')), [b] = add(lib('Pontos NPC', 'npc', 'exact')), [c] = add(lib('Rejtett NPC', 'npc', 'hidden')), [p] = add(lib('Hős', 'pc', 'exact'));
    [a, b, c, p].forEach((x, i) => { x.hp = 0; x.side = 'ally'; x.init = 20 - i; });
    eq(Object.fromEntries(W.publicView().list.map(e => [e.name, e.status])), {'Címkés NPC': 'dead', 'Pontos NPC': null, 'Rejtett NPC': 'dead', 'Hős': null});
    W.broadcast();
    const sor = n => [...P.document.querySelectorAll('.e')].find(e => e.querySelector('.name').textContent === n);
    await until(() => sor('Pontos NPC'), 4000, 'Initiative tracker frissítése');
    for (const n of ['Címkés NPC', 'Pontos NPC', 'Rejtett NPC']) { has(sor(n).textContent, 'Halott', n); hasNot(sor(n).textContent, 'Haldoklik', n); ok(sor(n).classList.contains('out'), n + ' szürke'); }
    has(sor('Hős').textContent, 'Haldoklik'); ok(!sor('Hős').classList.contains('out'));
  });
  test('játékos pontos HP-ja és temp HP-ja látszik, ellenfélé nem', () => {
    const [p] = add(pc('Rella')); p.hp = 12; p.temp = 4; p.init = 10; add(mk());
    const v = W.publicView().list;
    eq([v[0].hp, v[0].max, v[0].temp, v[0].status], [12, 30, 4, null]);
    eq([v[1].hp, v[1].max], [null, null]);
  });
  test('HP rejtve (2026-11-14): a könyvtári „HP a játékosoknak” beállítás a trackerre is szól – NPC: pontos / állapot / rejtve, játékos: pontos / rejtve, szörny: állapot', () => {
    const {hpLathato, normCreature} = W.Szerzodes;
    // a tisztító: 'hidden' megmarad, ismeretlen érték alapra áll
    eq(['exact', 'label', 'hidden', 'x'].map(h => normCreature({kind: 'npc', share: {hp: h}}).share.hp), ['exact', 'label', 'hidden', 'label']);
    eq(normCreature({kind: 'pc', share: {hp: 'x'}}).share.hp, 'exact');
    eq([['npc', 'exact'], ['npc', 'label'], ['npc', 'hidden'], ['pc', 'exact'], ['pc', 'label'], ['pc', 'hidden'], ['monster', 'hidden']].map(([kind, hp]) => hpLathato({kind, share: {hp}})),
      ['exact', 'label', 'hidden', 'exact', 'exact', 'hidden', 'label'], 'a régi játékos „label”-je pontos marad');
    eq([hpLathato(null), hpLathato({kind: 'npc'})], ['label', 'label']);
    const lib = (n, kind, hp) => W.upsertLibrary(W.normCreature({...mk(n, {kind, hp: {max: 20}}), share: {vis: 'party', hp}}));
    const [nh] = add(lib('Rejtett NPC', 'npc', 'hidden')), [ne] = add(lib('Pontos NPC', 'npc', 'exact')), [ph] = add(lib('Rejtett hős', 'pc', 'hidden')), [pl] = add(lib('Régi hős', 'pc', 'label')), [m] = add(mk('Ork', {hp: {max: 20}}));
    [nh, ne, ph, pl, m].forEach((x, i) => { x.hp = 12; x.init = 20 - i; });
    const v = () => Object.fromEntries(W.publicView().list.map(e => [e.name, [e.hp, e.max, e.status]]));
    eq(v(), {'Rejtett NPC': [null, null, null], 'Pontos NPC': [12, 20, null], 'Rejtett hős': [null, null, null], 'Régi hős': [12, 20, null], 'Ismeretlen lény': [null, null, 'hurt']});
    // a könyvtár mostani értéke számít (harc közben átállítva is)
    A(`S.library.find(c => c.name === 'Rejtett NPC').share.hp = 'label'`);
    eq(v()['Rejtett NPC'], [null, null, 'hurt']);
    const pub = Object.fromEntries(A('Tar.karakterek.nyilvanosResz(S.library)').map(p => [p.name, [p.hp, p.status]]));
    eq(pub, {'Rejtett hős': [null, null], 'Régi hős': [{cur: 20, max: 20}, null]}, 'a felhő nyilvános részében csak játékos van');
    // rejtett HP-jú legyőzött ellenfél: „Halott” (a tracker szürkíti és átugorja); csapattárs 0 HP-n: semmi
    A(`S.library.find(c => c.name === 'Rejtett NPC').share.hp = 'hidden'`); nh.side = 'enemy'; nh.hp = 0; nh.dead = true;
    eq(v()['Rejtett NPC'], [null, null, 'dead']);
    ph.hp = 0; eq(v()['Rejtett hős'], [null, null, null]);
    ph.hp = 12; nh.hp = 12; nh.dead = false;
    eq(W.Szerzodes.normPublicChar({id: 'a', kind: 'npc', hp: null, status: null}).status, null, 'se HP, se állapot');
  });
  test('rejtett lény kimarad, álnév érvényesül, koncentráció állapotként', () => {
    const [a, b] = add(mk(), 2); a.hiddenP = true; W.alnevIr(b, 'Csuklyás alak'); b.conc = true;
    const v = W.publicView().list;
    eq([v.length, v[0].name, v[0].cond], [1, 'Csuklyás alak 2', ['Koncentráció']]);
  });
  test('a player.html élőben megjeleníti a harcot (magyar címkékkel)', async () => {
    const [p] = add(pc('Rella')); const [g1, g2] = add(mk('Ogre', {hp: {max: 20}}), 2); W.alnevValt(g1);
    const [h] = add(mk('Rejtett')); h.hiddenP = true;
    p.init = 20; g1.init = 10; g2.init = 5; g1.hp = 8; g1.cond = [{name: 'Prone', rounds: null}];
    W.lep(1); W.broadcast();
    const doc = () => P.document.body.textContent;
    await until(() => doc().includes('Ogre 1'), 4000, 'Initiative tracker frissítése');
    has(doc(), 'Soron: Rella'); has(doc(), 'Súlyosan sérült'); has(doc(), 'Sértetlen'); has(doc(), 'Prone'); has(doc(), '30 / 30');
    hasNot(doc(), 'Rejtett'); hasNot(doc(), 'Bloodied');
    ok(P.document.querySelector('.e.active .name').textContent === 'Rella', 'nem a soron lévő van kiemelve');
  });
  test('a player.html követi a következő lépést', async () => {
    const [p] = add(pc('Rella')), [g] = add(mk()); p.init = 20; g.init = 1; W.alnevValt(g);
    W.lep(1); W.lep(1);
    await until(() => P.document.querySelector('.e.active .name')?.textContent === 'Goblin', 4000, 'aktív frissítése');
  });
});

// ======================================================================
describe('Felület', () => {
  test('a csempék initiative-sorrendben jelennek meg, az aktív kiemelve', () => {
    const [a] = add(mk('A')), [b] = add(mk('B')); a.init = 5; b.init = 18; W.lep(1);
    eq($$('.tile .t-name').map(e => e.firstChild.textContent.trim()), ['B', 'A']);
    ok($$('.tile')[0].classList.contains('active'));
  });
  test('név kattintás: részletes adatlap', () => {
    add(mk('Ogre')); click('.tile .t-name');
    eq($('#detail .sb h2').textContent, 'Ogre');
  });
  test('N és P billentyű léptet, Esc bezárja az ablakot', () => {
    const [a] = add(mk('A')), [b] = add(mk('B')); a.init = 10; b.init = 5;
    key(null, 'n'); eq(A('S.enc.active'), a.cid);
    key(null, 'N'); eq(A('S.enc.active'), b.cid);
    key(null, 'p'); eq(A('S.enc.active'), a.cid);
    W.openMenu(); ok(!$('#modal').hidden); key(null, 'Escape'); ok($('#modal').hidden);
  });
  test('beviteli mezőben a billentyűk nem léptetnek', () => {
    const [a] = add(mk()); a.init = 1;
    key($('.tile .hpin'), 'n'); eq(A('S.enc.active'), null);
  });
  test('a csempén kattintható támadás, recharge és sebzés', () => {
    add(mk());
    eq($('.tile .roll.hit').textContent, '+4');
    stubRnd(5); click('.tile [data-rech]'); has(lastLog(), 'feltöltődött');
    stubRnd(4); click('.tile .roll[data-roll="1d6+2"]'); has(lastLog(), '<b>6</b>');
    stubRnd(10, 18); click('.tile .roll.hit', {shiftKey: true}); has(lastLog(), '<b>22</b>');
  });
  test('adatlap: képességpróba és mentő dobás kattintásra', () => {
    add(mk('Ogre', {saves: {con: 5}})); click('.tile .t-name');
    stubRnd(10); click('#detail [data-check="str"]'); has(lastLog(), 'Strength próba'); has(lastLog(), '<b>9</b>');
    stubRnd(10); click('#detail [data-save="con"]'); has(lastLog(), 'Constitution mentő'); has(lastLog(), '<b>15</b>');
  });
  test('adatlap: állapot hozzáadása körszámmal; a címke a leírást nyitja (nem töröl), az eltávolítás az ablak gombjával (TERV-fejlesztesek-2026-11-21.md, 1. lépés)', () => {
    const [g] = add(mk()); click('.tile .t-name'); click('#detail [data-act="tovabbiak"]');
    $('#condSel').value = 'Prone'; $('#condRounds').value = '2'; click('[data-act="addCond"]');
    eq(g.cond, [{name: 'Prone', rounds: 2}]);
    ok($('#condSel option[title]').title.length > 10, 'a választóban a leírás a title-ben');
    click('.tile .chip[data-act="condInfo"]');
    eq(g.cond, [{name: 'Prone', rounds: 2}], 'a kattintás nem törölt');
    ok(!$('#modal').hidden); has($('#modalBox').textContent, 'Prone'); has($('#modalBox').textContent, 'még 2 kör'); has($('#modalBox').textContent, 'A földön fekszel');
    click('#modalBox [data-act="condClose"]'); ok($('#modal').hidden); eq(g.cond.length, 1);
    // az oldalpanelről is; az Eltávolítás töröl
    click('#detail .chip[data-act="condInfo"]'); click('#modalBox [data-act="condRmAblak"]');
    eq(g.cond, []); ok($('#modal').hidden);
    // egyéni (gonosz) név: nincs befecskendezés, „nincs leírás”; közben megváltozott lista: nem a rossz állapotot törli
    g.cond.push({name: XSS, rounds: null}, {name: 'Poisoned', rounds: null}); W.render();
    click('.tile .chip[data-act="condInfo"][data-i="0"]');
    has($('#modalBox').textContent, 'Saját állapot, nincs leírás'); ok(!W.__xss && !$('#modalBox img'), 'nincs befecskendezés');
    g.cond.shift(); click('#modalBox [data-act="condRmAblak"]'); eq(g.cond.map(k => k.name), ['Poisoned'], 'a Poisoned megmaradt');
  });
  test('adatlap mezők: initiative, HP, max HP, AC, oldal, álnév, rejtett', () => {
    const [g] = add(mk()); click('.tile .t-name'); click('#detail [data-act="tovabbiak"]');
    setVal('#detail [data-f="init"]', '14'); setVal('#detail [data-f="hp"]', '3'); setVal('#detail [data-f="max"]', '9');
    setVal('#detail [data-f="ac"]', '17'); setVal('#detail [data-f="side"]', 'ally'); click('#detail [data-act="alnevValt"]'); setVal('#detail [data-f="alnev"]', 'Árny');
    const hid = $('#detail [data-f="hiddenP"]'); hid.checked = true; hid.dispatchEvent(new W.Event('change', {bubbles: true}));
    eq([g.init, g.hp, g.c.hp.max, g.c.ac, g.side, W.nyilvanosNev(g), g.hiddenP], [14, 3, 9, 17, 'ally', 'Árny', true]);
    ok($('.tile').classList.contains('hiddenp'));
  });
  test('legendás akció pöttyök', () => {
    const [g] = add(mk('Sárkány', {legendary: [{name: 'Tail', text: 'x'}], legendaryCount: 3}));
    eq($$('.tile .pip').length, 3); click($$('.tile .pip')[1]); eq(g.leg, 2);
  });
  test('portré a csempén és az adatlapon', () => {
    add(mk('Arc', {portrait: 'data:image/gif;base64,R0lGODlhAQABAAAAACw='})); click('.tile .t-name');
    ok($('.tile img.av'), 'nincs portré a csempén'); ok($('#detail img.portrait'), 'nincs portré az adatlapon');
  });
  test('minden könyvtár fül és a menü hiba nélkül megnyílik', () => {
    A(`fiveIndex = {TST: 'x.json'}`);
    for (const t of ['lib', 'five', 'ddb', 'json', 'enc']) { W.openLib(t); ok($('#libRoot .tabs button.on'), 'fül: ' + t); }
    W.openMenu(); has($('#modalBox').textContent, 'Exportálás');
    W.openLib('lib'); click('[data-tab="json"]'); ok($('#jsonIn'), 'fülváltás nem működik');
  });
  test('egyéni dobás a dobássávban', () => {
    stubRnd(3); $('#diceInput').value = '2d4+1'; click('[data-act="rollCustom"]'); has(lastLog(), '<b>7</b>');
    stubRnd(6); click('[data-die="1d6"]'); has(lastLog(), '<b>6</b>');
  });
  test('fejléc: Előző / Következő gomb, Initiative dobás ablak (ellenfelek, hiányzók, mindenki; közös initiative kapcsoló)', () => {
    const [p] = add(pc('Rella')), [g1, g2] = add(mk(), 2);
    p.init = 20; g1.init = 15; g2.init = 10;
    click('[data-act="next"]'); click('[data-act="next"]'); eq(A('S.enc.active'), g1.cid);
    click('[data-act="prev"]'); eq(A('S.enc.active'), p.cid);
    click('[data-act="rollInit"]'); has($('#modalBox').textContent, 'Initiative dobás');
    stubRnd(7); click('[data-act="init"][data-mode="monsters"]');
    eq([p.init, g1.init, g2.init], [20, 9, 9], 'a játékos marad, az együtt hozzáadott goblinok közös értéket kapnak');
    ok($('#modal').hidden, 'az ablak bezárult'); has(allLog(), 'Initiative dobva');
    p.init = null; stubRnd(11); W.openInitMenu(); click('[data-act="init"][data-mode="missing"]');
    eq([p.init, g1.init], [12, 9], 'csak akinek nincs');
    W.openInitMenu();
    const box = $('[data-setting="groupInit"]'); box.checked = false; box.dispatchEvent(new W.Event('change', {bubbles: true}));
    eq(A('S.settings.groupInit'), false);
    stubRnd(1, 2, 5); click('[data-act="init"][data-mode="all"]');
    eq([p.init, g1.init, g2.init], [2, 4, 7], 'mindenki külön dob');
  });
  test('csempe gombjai: koncentráció (a chipre kattintva is megszűnik), halott, rejtett; adatlapról vissza az aktuálishoz', () => {
    const [a] = add(mk('A')), [b] = add(mk('B')); a.init = 10; b.init = 5; W.lep(1);
    const on = (x, sel) => click(`[data-cid="${x.cid}"] ${sel}`);
    on(b, 'button[data-act="toggleConc"]'); ok(b.conc, 'koncentrál');
    on(b, '.chip.conc'); ok(!b.conc, 'a chip megszünteti');
    on(b, '[data-act="toggleHidden"]'); ok(b.hiddenP && $(`.tile[data-cid="${b.cid}"]`).classList.contains('hiddenp'), 'rejtett');
    on(b, '[data-act="toggleDead"]'); ok(b.dead && !$(`.tile[data-cid="${b.cid}"]`) && $(`.halott[data-cid="${b.cid}"]`), 'halott');
    on(b, '[data-act="select"]'); eq(A('selected'), b.cid);
    click('[data-act="deselect"]'); eq(A('selected'), null);
  });
  test('a csempe „⋯” menüje: egyszerre egy nyitva; máshová kattintva, választásra és Escre bezárul; feliratos gombok', () => {
    const [a] = add(mk('A')), [b] = add(mk('B')), menu = x => $(`#tiles [data-cid="${x.cid}"] .tmenu`), gomb = x => `#tiles [data-cid="${x.cid}"] [data-act="tileMenu"]`;
    ok(menu(a).hidden && menu(b).hidden); click(gomb(a)); ok(!menu(a).hidden); W.render(); ok(!menu(a).hidden, 'újrarajzolás után is nyitva');
    click(gomb(b)); ok(menu(a).hidden && !menu(b).hidden); has(menu(b).textContent, 'Eltávolítás'); has(menu(b).textContent, 'Legyen csapattárs');
    click('#board'); ok(menu(b).hidden, 'máshová kattintva'); click(gomb(b)); key(null, 'Escape'); ok(menu(b).hidden, 'Esc');
    click(gomb(b)); click(`#tiles [data-cid="${b.cid}"] [data-act="toggleSide"]`); eq(W.sideOf(b), 'ally'); ok(menu(b).hidden); has(menu(b).textContent, 'Legyen ellenfél');
  });
  test('állapot a csempéről: ＋ Állapot → egy kattintás; körszámmal; ismételve csak a körszám frissül; saját állapot Enterrel; a bénító megszakítja a koncentrációt', () => {
    const [g] = add(mk('<i>G')); g.conc = true;
    const nyit = () => click('.tile [data-act="condNyit"]'), gomb = n => click(`#modalBox [data-act="condFel"][data-n="${n}"]`);
    nyit(); has($('#modalBox').textContent, '<i>G'); eq($$('#modalBox .condracs button').length, 15); ok($('#modalBox .condracs button').title.length > 10, 'leírás a súgóban');
    $('#cvKor').value = '3'; gomb('Poisoned'); eq([g.cond, g.conc], [[{name: 'Poisoned', rounds: 3}], true]); ok($('#modal').hidden); has($('.tile .chip:not(.conc)').textContent, 'Poisoned (3)');
    nyit(); gomb('Poisoned'); eq(g.cond, [{name: 'Poisoned', rounds: null}]);
    nyit(); gomb(''); ok(!$('#modal').hidden, 'üres névvel nem zár be'); $('#cvEgyeni').value = 'Hex'; key($('#cvEgyeni'), 'Enter'); eq(g.cond.map(k => k.name), ['Poisoned', 'Hex']);
    nyit(); gomb('Stunned'); eq(g.conc, false); click('#undoBtn'); eq([list()[0].cond.length, list()[0].conc], [2, true]);
  });
  test('több célpont: teljes / fele (lefelé) / semmi egyszerre, egy lépésként visszavonható; gyógyítás; állapot; Esc megszünteti', () => {
    const [a, b, c] = add(mk('Gob', {hp: {max: 40}}), 3), [p] = add(pc('Rella')); W.render();
    const kij = x => click(`#tiles [data-cid="${x.cid}"] [data-act="kijelol"]`), cel = x => `#tomeg [data-cel="${x.cid}"]`, hp = () => list().map(x => x.hp);
    ok($('#tomeg').hidden); kij(a); kij(b); kij(c); ok(!$('#tomeg').hidden); has($('#tomeg').textContent, '3 kijelölve');
    $('#tomegHp').value = '15'; click(cel(b)); click(cel(c)); click(cel(c)); eq($('#tomegHp').value, '15', 'váltáskor a szám marad');
    has($(cel(b)).textContent, 'fele'); has($(cel(c)).textContent, 'semmi');
    key($('#tomegHp'), 'Enter'); eq(hp(), [25, 33, 40, 30]); eq($('#tomegHp').value, '');
    click('#undoBtn'); eq(hp(), [40, 40, 40, 30]);
    list()[0].hp = 10; $('#tomegHp').value = '5'; click('[data-act="tomegGyogyit"]'); eq(hp()[0], 15);
    click('[data-act="tomegAllapot"]'); click('#modalBox [data-act="condFel"][data-n="Prone"]'); eq(list().map(x => x.cond.length), [1, 1, 1, 0]);
    $('#tomegHp').value = '20'; click('[data-act="tomegSebzes"]'); ok(list()[0].dead); has($('#tomeg').textContent, '2 kijelölve', 'a legyőzött kiesik');
    key(null, 'Escape'); ok($('#tomeg').hidden); click(`#tiles [data-cid="${b.cid}"] [data-act="kijelol"]`); click('[data-act="tomegEllenfelek"]'); has($('#tomeg').textContent, '2 kijelölve');
    A('S.enc.list = []'); W.render(); ok($('#tomeg').hidden, 'az eltávolított kiesik');
  });
  test('a legyőzöttek egy sorban a csempék alatt: ↩ visszahozza; az épp soron lévő és a játékos csempe marad', () => {
    const [a, b] = add(mk('<u>Gob'), 2), [p] = add(pc('Rella')); a.init = 9; b.init = 8; p.init = 7; W.lep(1);
    W.damage(a, 99); W.damage(b, 99); p.dead = true; W.render();
    eq([$$('.tile').length, $$('.halott').length], [2, 1], 'a soron lévő halott és a játékos csempe'); has($('.halottak').textContent, '<u>Gob 2');
    W.lep(1); eq($$('.halott').length, 2); click('.halott [data-act="toggleDead"]'); eq([a.dead, $$('.halott').length], [false, 1]);
    click('.halott [data-act="select"]'); eq(A('selected'), b.cid); setVal('#detail [data-f="hp"]', '4'); eq([b.dead, $$('.halott').length], [false, 0], 'HP-t kapva is visszajön');
  });
  test('„Most / Következik” sáv: a soros és a következő kettő, a halott kimarad, a kör végén a következő kör száma; a névre kattintva az adatlap', () => {
    const [a, b, c, d] = ['<i>A', 'B', 'C', 'D'].map((n, i) => { const [x] = add(mk(n)); x.init = 20 - i; return x; }); W.render();
    ok($('#sorrend').hidden, 'harc előtt nincs'); b.dead = true; W.lep(1);
    const nevek = () => $$('#sorrend button').map(x => x.textContent); eq(nevek(), ['<i>A', 'C', 'D']); hasNot($('#sorrend').textContent, 'kör)');
    W.lep(1); eq(nevek(), ['C', 'D', '<i>A']); has($('#sorrend').textContent, '(2. kör)');
    click($$('#sorrend button')[1]); eq(A('selected'), d.cid);
    W.lep(1); W.lep(1); eq([nevek()[0], A('S.enc.round')], ['<i>A', 2]); c.dead = d.dead = true; W.render(); eq(nevek(), ['<i>A']); hasNot($('#sorrend').textContent, 'Következik');
  });
  test('oldalpanel: a statblokk a vezérlősor alatt rögtön látszik, a ritka mezők a ▾ Továbbiak alatt; a jegyzet csukva is olvasható', () => {
    const [g] = add(mk('Ogre')); g.notes = 'Rellát támadja <b>'; click('.tile .t-name');
    ok($('#detail .sb') && $('#detail [data-f="hp"]') && $('#detail [data-f="ac"]')); ok(!$('#detail [data-f="notes"]') && !$('#detail [data-act="addCond"]'));
    has($('#detail .knote').textContent, 'Rellát támadja <b>'); ok($('#detail .ctl').offsetHeight < 130, 'alacsony: ' + $('#detail .ctl').offsetHeight);
    click('#detail .knote'); eq($('#detail [data-f="notes"]').value, 'Rellát támadja <b>'); ok(!$('#detail .knote') && $('#detail [data-act="editCombatant"]'));
  });
  test('minden csempe ugyanakkora, akármi van rajta; a sorok a csempén belül görgethetők, „+N további” nincs', () => {
    const atk = n => ({name: n, text: 'Melee Weapon Attack: +5 to hit. Hit: 7 (1d8 + 3) bludgeoning damage plus 3 (1d6) necrotic damage.'});
    const [a] = add(mk('Üres', {actions: []})), [b] = add(mk('Nagyon hosszú nevű fiatal vörös sárkány', {actions: ['Bite', 'Claw', 'Nagyon hosszú nevű támadás', 'Tail', 'Wing'].map(atk), reactions: [{name: 'Parry', text: 'x'}], legendary: [{name: 'T', text: 'x'}]})), [p] = add(pc('Rella'));
    b.conc = true; b.hiddenP = true; b.cond = ['Poisoned', 'Prone', 'Restrained', 'Egészen hosszú saját állapotnév'].map(name => ({name, rounds: 3})); W.damage(b, 1); W.render();
    const m = $$('.tile').map(t => t.offsetHeight); eq(new Set(m).size, 1, 'magasságok: ' + m);
    const t = $(`.tile[data-cid="${b.cid}"]`), torzs = t.querySelector('.t-body'); ok(torzs.scrollHeight <= torzs.clientHeight, `kifér: ${torzs.scrollHeight} / ${torzs.clientHeight}`); ok(t.querySelector('.t-foot').scrollWidth <= t.clientWidth, 'az alsó gombsor nem lóg ki');
    ok(t.querySelector('.koncm')); eq(t.querySelectorAll('.chip').length, 3); has(t.querySelector('.chip.tobb').textContent, '+3'); has(t.querySelector('.chip.tobb').title, 'Restrained');
    ok(!t.querySelector('.other')); hasNot(t.textContent, 'további'); eq(t.querySelectorAll('.atk').length, 3, 'alapból az első három');
    const atks = () => $(`.tile[data-cid="${b.cid}"] .atks`);
    ok(atks().scrollHeight > atks().clientHeight && atks().clientHeight > 0, 'mentő + állapot mellett a sorok görgethetők');
    ok(t.querySelector('.koncm').getBoundingClientRect().bottom <= atks().getBoundingClientRect().top, 'a mentő a sorok fölött, mindig látszik');
    // a görgetés helye az újrarajzolás után is megmarad
    atks().scrollTop = 12; const hely = atks().scrollTop; ok(hely > 0); W.render(); eq(atks().scrollTop, hely);
    b.conc = false; W.render(); ok(atks().scrollHeight <= atks().clientHeight, `egy állapotsor és három bejegyzés görgetés nélkül kifér: ${atks().scrollHeight} / ${atks().clientHeight}`);
  });
  test('a csempe háttere az oldalt mutatja (kék játékos, zöld csapattárs, piros ellenfél); a soros és a kijelölt is megtartja', () => {
    const [m] = add(mk('Gob')), [n] = add(mk('Farkas')), [p] = add(pc('Rella')); m.init = 9; W.render();
    const tile = x => $(`.tile[data-cid="${x.cid}"]`), hatter = x => W.getComputedStyle(tile(x)).backgroundColor;
    const erosebb = x => { const c = hatter(x).match(/\d+/g).map(Number); return ['piros', 'zöld', 'kék'][c.indexOf(Math.max(...c))]; };
    const piros = hatter(m); eq([m, n, p].map(erosebb), ['piros', 'piros', 'kék']);
    click(`#tiles [data-cid="${n.cid}"] [data-act="toggleSide"]`); eq([m, n, p].map(erosebb), ['piros', 'zöld', 'kék'], 'oldalváltás után');
    W.lep(1); click(`#tiles [data-cid="${m.cid}"] [data-act="kijelol"]`);
    ok(tile(m).classList.contains('active') && tile(m).classList.contains('kijelolt')); eq(hatter(m), piros);
    const st = W.getComputedStyle(tile(m)); ok(st.boxShadow !== 'none' && st.outlineStyle === 'solid', 'arany és fehér keret'); ok(parseFloat(st.outlineOffset) >= 3, 'a fehér az arany körül, nem rajta');
  });
  test('sorszám a csempén: hosszú névnél csak a név rövidül, a szám mindig teljesen látszik; egyedi lénynél és játékosnál nincs', () => {
    const hosszu = 'Nagyon hosszú nevű <b>fiatal vörös sárkány'; add(mk(hosszu, {portrait: 'data:image/gif;base64,R0lGODlhAQABAAAAACw='}), 12); add(mk('Ogre')); add(pc('Rella')); add(mk('Gob'), 2);
    $('#tiles').style.gridTemplateColumns = '270px';
    try {
      W.render();
      const nev = e => e.querySelector('.nev'), szam = e => e.querySelector('.sorszam'), fej = $$('.tile .t-name').filter(e => nev(e).textContent === hosszu);
      eq(fej.map(e => +szam(e).textContent), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'a név szövegként, a szám külön');
      for (const e of fej) {
        const r = szam(e).getBoundingClientRect(), ac = e.parentElement.querySelector('.ac').getBoundingClientRect();
        ok(nev(e).scrollWidth > nev(e).clientWidth && nev(e).clientWidth > 40, 'a név rövidül: ' + nev(e).clientWidth); ok(szam(e).scrollWidth <= szam(e).clientWidth, 'a szám kifér'); ok(e.querySelector('small').offsetWidth <= 2, 'előbb a CR tűnik el');
        ok(r.left >= nev(e).getBoundingClientRect().right && r.right <= ac.left, 'a szám a név és az AC között'); has(e.title, hosszu + ' ' + szam(e).textContent);
      }
      const nevu = n => $$('.tile .t-name').filter(e => nev(e).textContent === n);
      eq(nevu('Gob').map(e => szam(e).textContent), ['1', '2']); ok(nevu('Gob').every(e => nev(e).scrollWidth <= nev(e).clientWidth), 'a rövid név teljes');
      ok(!szam(nevu('Ogre')[0]) && !szam(nevu('Rella')[0]));
    } finally { $('#tiles').style.gridTemplateColumns = ''; }
  });
  test('a rejtett lény csempéje teljes fényerejű, szaggatott kerettel; csak a halott halvány', () => {
    const [a] = add(mk('A')); a.hiddenP = true; W.render();
    const st = W.getComputedStyle($('.tile.hiddenp')); eq([st.opacity, st.borderTopStyle], ['1', 'dashed']);
  });
  test('Menü → Ürítés (Mégse = marad), nehézség ablak bezárása, mentett encounter törlése, forráskönyvek kijelölése', () => {
    add(mk()); W.openMenu();
    W.confirm = () => false; click('[data-act="clearAll"]'); eq(list().length, 1, 'Mégse');
    W.confirm = () => true; click('[data-act="clearAll"]'); eq([list().length, $('#modal').hidden], [0, true]);
    W.openDiffInfo(); ok(!$('#modal').hidden); click('[data-act="edCancel"]'); ok($('#modal').hidden, 'Bezárás');
    A(`S.saved = [{id: 'e1', name: 'Kápolna', list: []}]`); W.openLib('enc'); click('[data-act="encDel"]'); eq(A('S.saved'), []);
    A(`fiveIndex = {TST: 'x.json', MM: 'y.json'}`); W.openLib('five');
    const src = k => $(`input[data-src="${k}"]`), tick = (k, v) => { src(k).checked = v; src(k).dispatchEvent(new W.Event('change', {bubbles: true})); };
    tick('TST', true); tick('MM', false);
    eq(A('S.settings.sources'), ['TST']);
  });
  test('letöltések és sablonok: lény exportja (fájlnév tisztítva), sablonok, sablon megjelenítése', () => {
    const files = []; W.download = (n, o) => files.push([n, o]);
    W.upsertLibrary(mk('Kő-Ogre!'));
    W.openLib('lib'); click('[data-act="libExport"]');
    W.openLib('json'); click('[data-act="showTemplate"]'); has($('#jsonIn').value, '"name"');
    click('[data-act="downloadSheetTemplate"]');
    W.openMenu(); click('[data-act="downloadTemplate"]');
    eq(files.map(f => f[0]), ['Kő-Ogre.json', 'karakterlap-sablon.json', 'dmscreen-sablon.json']);
    eq([files[0][1].name, files[1][1].format], ['Kő-Ogre!', 'dmscreen-karakter']);
  });
  test('download: JSON fájlt készít a megadott névvel', async () => {
    let got; const proto = W.HTMLAnchorElement.prototype, origClick = proto.click;
    proto.click = function () { got = [this.download, this.href]; };
    try { ORIG.download('x.json', {a: 1}); } finally { proto.click = origClick; }
    eq(got[0], 'x.json');
    eq(await (await W.fetch(got[1])).json(), {a: 1});
  });
  const pickFile = (input, content, name, type = 'application/json') => {
    const dt = new W.DataTransfer(); dt.items.add(new W.File([content], name, {type}));
    input.files = dt.files; input.dispatchEvent(new W.Event('change', {bubbles: true}));
  };
  test('teljes mentés fájlból: a csempék frissülnek', async () => {
    const fi = $('#fileIn'); fi.click = () => {};
    try {
      add(mk('Régi')); eq($$('.tile').length, 1);
      W.openMenu(); click('[data-act="importAll"]');
      pickFile(fi, JSON.stringify({library: [], enc: {list: [], round: 1, active: null}, saved: []}), 'mentes.json');
      await until(() => !$$('.tile').length, 2000, 'a csempe eltűnik');
      eq($('#modal').hidden, true);
    } finally { delete fi.click; }
  });
  test('fájl importálása: lények (JSON fül), teljes mentés (Menü), hibás fájl', async () => {
    const fi = $('#fileIn'); let opened = 0; fi.click = () => opened++;
    try {
      W.openLib('json'); click('[data-act="importFile"]'); eq(opened, 1, 'fájlválasztó');
      pickFile(fi, JSON.stringify([mk('Fájlgoblin')]), 'lenyek.json');
      await until(() => A('S.library').some(c => c.name === 'Fájlgoblin'), 2000, 'lény import');
      has(allLog(), '1 lény importálva');
      W.openMenu(); click('[data-act="importAll"]'); eq(opened, 2);
      pickFile(fi, JSON.stringify({library: [mk('Mentett')], enc: {list: [], round: 1, active: null}, saved: []}), 'mentes.json');
      await until(() => A('S.library').map(c => c.name).join() === 'Mentett', 2000, 'mentés visszatöltése');
      let msg = ''; W.alert = m => { msg = m; };
      pickFile(fi, 'nem json', 'rossz.json');
      await until(() => msg, 2000, 'hibaüzenet'); has(msg, 'Hibás fájl');
    } finally { delete fi.click; }
  });
  test('portré a szerkesztőben: link, feltöltött kép 256 px-es JPEG-ként, törlés', async () => {
    W.openEditor(W.normCreature({}), () => {});
    const pf = $('#portraitFile'); let opened = 0; pf.click = () => opened++;
    click('[data-act="portraitUpload"]'); eq(opened, 1, 'fájlválasztó');
    setVal('#portraitUrl', 'https://x/k.png', 'input');
    eq([$('#edForm').elements.portrait.value, $('#portraitPv').style.visibility], ['https://x/k.png', 'visible']);
    const cv = W.document.createElement('canvas'); cv.width = 40; cv.height = 20;
    pickFile(pf, await new Promise(r => cv.toBlob(r, 'image/png')), 'k.png', 'image/png');
    await until(() => $('#edForm').elements.portrait.value.startsWith('data:image/jpeg'), 3000, 'kicsinyített kép');
    eq([$('#portraitUrl').value, $('#portraitUrl').placeholder], ['', '(feltöltött kép)']);
    click('[data-act="portraitClear"]');
    eq([$('#edForm').elements.portrait.value, $('#portraitPv').style.visibility], ['', 'hidden']);
  });
  test('vágólap: D&D Beyond beillesztés (magától, gombbal, vágólapról), zsákmány másolása; ha a böngésző nem engedi', async () => {
    W.openLib('ddb');
    const dt = new W.DataTransfer(); dt.setData('text/plain', JSON.stringify(DDB));
    $('#ddbPaste').dispatchEvent(new W.ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true}));
    has($('#ddbMsg').textContent, '✓', 'beillesztéskor importált');
    $('#ddbMsg').innerHTML = ''; $('#ddbPaste').value = JSON.stringify(DDB); click('[data-act="ddbPasteImport"]');
    has($('#ddbMsg').textContent, '✓', 'Importálás gomb');
    let copied = null;
    Object.defineProperty(W.navigator, 'clipboard', {configurable: true, value: {readText: async () => JSON.stringify(DDB), writeText: async t => { copied = t; }}});
    try {
      $('#ddbMsg').innerHTML = ''; click('[data-act="ddbClipboard"]');
      await until(() => $('#ddbMsg').textContent.includes('✓'), 2000, 'vágólapról');
      W.navigator.clipboard.readText = async () => { throw new Error('tiltva'); };
      click('[data-act="ddbClipboard"]');
      await until(() => $('#ddbMsg').textContent.includes('nem engedte'), 2000, 'tiltott vágólap');
      stubLoot(); add(pc('A')); const [g] = add(mk()); g.dead = true;
      W.openLoot(); W.rnd = d => d; click('[data-act="lootRoll"]');
      await until(() => $('#lootOut [data-act="lootCopy"]'), 2000, 'zsákmány');
      click('#lootOut [data-act="lootCopy"]');
      await until(() => $('[data-act="lootCopy"]').textContent === '✓ Kimásolva', 2000, 'másolás'); has(copied, 'Összesen');
      W.navigator.clipboard.writeText = async () => { throw new Error('tiltva'); };
      click('#lootOut [data-act="lootCopy"]');
      await until(() => $('[data-act="lootCopy"]').textContent === 'A böngésző nem engedte', 2000, 'tiltott másolás');
    } finally { delete W.navigator.clipboard; }
  });
  test('letöltők (ál-fetch): 5e.tools forráslista és könyv, kincstáblák; egyszer tölt le, hibánál érthető üzenet', async () => {
    const origFetch = W.fetch, urls = [];
    W.fetch = async u => {
      u = String(u); urls.push(u);
      return {ok: true, json: async () => u.endsWith('index.json') ? {TST: 'bestiary-tst.json'} : u.includes('bestiary-tst') ? {monster: [FIVE.brute]} : {tabla: 1}};
    };
    try {
      eq(await ORIG.loadFiveIndex(), {TST: 'bestiary-tst.json'});
      eq((await ORIG.loadFiveSource('TST')).map(m => m.name), ['Test Brute']);
      await ORIG.loadFiveSource('TST'); await ORIG.loadFiveIndex();
      eq(urls.length, 2, 'másodszor már nem tölt le');
      let err = ''; try { await ORIG.loadFiveSource('XYZ'); } catch (e) { err = e.message; }
      has(err, 'Ismeretlen forrás');
      eq(await ORIG.loadLoot(), {tabla: 1}); await ORIG.loadLoot(); eq(urls.length, 3);
      A('lootData = null'); W.fetch = async () => ({ok: false, status: 404});
      err = ''; try { await ORIG.loadLoot(); } catch (e) { err = e.message; }
      eq(err, 'HTTP 404');
    } finally { W.fetch = origFetch; }
    A('fiveIndex = null'); W.loadFiveIndex = async () => { throw new Error('offline'); };
    W.openLib('five'); await until(() => $('#fiveMsg').textContent.includes('Nem sikerült elérni'), 2000, 'hibaüzenet');
    W.loadFiveIndex = async () => { A(`fiveIndex = {TST: 'x.json'}`); return {TST: 'x.json'}; };
    W.openLib('five'); await until(() => $('input[data-src="TST"]'), 2000, 'forráslista');
  });
  test('az oldal bezárásakor helyi másolat, függő mentés azonnal', () => {
    const origSave = W.doSave; let saved = 0; W.doSave = () => { saved++; };
    try {
      add(mk('Bezáráskor'));
      A('clearTimeout(saveTimer); saveTimer = null');
      let e = new W.Event('beforeunload', {cancelable: true}); W.dispatchEvent(e);
      has(W.localStorage.getItem('dmscreen'), 'Bezáráskor'); eq([saved, e.defaultPrevented], [0, false]);
      A('saveTimer = setTimeout(() => {}, 60000)');
      e = new W.Event('beforeunload', {cancelable: true}); W.dispatchEvent(e);
      eq([saved, e.defaultPrevented], [1, true]);
    } finally { W.doSave = origSave; A('clearTimeout(saveTimer); saveTimer = null'); W.localStorage.removeItem('dmscreen'); }
  });
});

// ======================================================================
describe('Online (csak  .\\teszt.ps1 -Online  esetén)', () => {
  test('5e.tools adatok elérhetők, a 2014-es goblin helyesen alakul át', async () => {
    W.loadFiveSource = ORIG.loadFiveSource; W.loadFiveIndex = ORIG.loadFiveIndex;
    const mm = await W.loadFiveSource('MM');
    const g = W.convert5e(mm.find(m => m.name === 'Goblin'));
    eq([g.ac, g.hp.max, W.atkInfo(g.actions.find(a => a.name === 'Scimitar').text).hit], [15, 7, '+4']);
  }, {online: true});
  test('szabálykönyv a valódi tükörből (2. fázis): 13 osztály, csak 2014-es alosztályok, fajok, hátterek, méret', async () => {
    const rb = W.__rbOnline = await ORIG.buildRulebook(), H = W.Sheet;
    eq(rb.classes.map(c => c.n).sort(), Object.keys(H.CLASSES).sort());
    for (const c of rb.classes) {
      eq([c.hd, c.saves], [H.CLASSES[c.n].hd, H.CLASSES[c.n].saves], c.n + ': hit die és mentők a beépített táblával egyeznek');
      eq(c.subLvl, H.CLASSES[c.n].subLvl, c.n + ': alosztály szintje');
      ok(c.feats.length >= 10 && c.asi.includes(4) && c.asi.includes(19), c.n + ': feature-ök / ASI');
    }
    eq(rb.classes.find(c => c.n === 'Fighter').asi, [4, 6, 8, 12, 14, 16, 19]);
    ok(rb.classes.find(c => c.n === 'Monk').cols.some(c => /Martial Arts/.test(c.l)), 'Monk: Martial Arts oszlop');
    ok(rb.classes.find(c => c.n === 'Warlock').opt.some(o => o.t.includes('EI')), 'Warlock: Invocations');
    const srcs = [...new Set([...rb.subclasses, ...rb.races, ...rb.subraces, ...rb.backgrounds, ...rb.optfeatures, ...rb.features].map(x => x.s))].sort();
    const bad = Object.entries({subclasses: rb.subclasses, races: rb.races, subraces: rb.subraces, backgrounds: rb.backgrounds, optfeatures: rb.optfeatures, features: rb.features}).flatMap(([k, l]) => l.filter(x => !['PHB', 'XGE', 'TCE'].includes(x.s)).map(x => k + ':' + x.n + '/' + (x.cls || '') + '/' + (x.sub || '') + '/' + x.s));
    eq(bad, [], 'forrás: ' + srcs.join(', '));
    const keys = rb.subclasses.map(s => s.cls + ':' + s.short);
    eq(keys.length, new Set(keys).size, 'egy alosztály csak egyszer (a 2024-es osztályhoz kötött példány nélkül)');
    ok(rb.subclasses.length >= 90 && rb.subclasses.length <= 130, 'alosztályok: ' + rb.subclasses.length);
    eq(rb.races.map(r => r.n).sort(), ['Custom Lineage', 'Dragonborn', 'Dwarf', 'Elf', 'Gnome', 'Half-Elf', 'Half-Orc', 'Halfling', 'Human', 'Tiefling']);
    ok(rb.subraces.some(s => s.n === 'Variant' && s.race === 'Human') && rb.subraces.some(s => s.n === 'Hill'), 'alfajok');
    ok(rb.backgrounds.length >= 14 && rb.backgrounds.every(b => b.fx?.length || b.n === 'Custom Background'), 'hátterek');
    ok(rb.optfeatures.length >= 100, 'optional feature-ök: ' + rb.optfeatures.length);
    const chunks = H.splitChunks(rb), total = chunks.reduce((t, c) => t + new TextEncoder().encode(c.data).length, 0);
    ok(chunks.every(c => new TextEncoder().encode(c.data).length < 950000), 'túl nagy darab');
    ok(total < 6e6, 'túl nagy szabálykönyv: ' + total);
    // a hivatkozások szövege és a sablonok (2026-12-25): nem marad fejezetszám vagy nyers kód
    has(rb.spells.find(s => s.n === 'Entangle').tx, 'difficult terrain');
    const nyers = Object.entries(rb).flatMap(([k, l]) => l.filter(x => /\{[=#@]|\{\{/.test(JSON.stringify([x.tx, x.traits, x.feature]))).map(x => k + ': ' + x.n));
    eq(nyers, [], 'nyers sablonkód a leírásban');
    eq(rb.variants.filter(v => /\b(undefined|null)\b/.test(v.tx || '')).map(v => v.n), []);
  }, {online: true});
  test('a kézi hatástábla (FEATURE_FX) minden kulcsa létezik a valódi szabálykönyvben; egy valódi karakter számolása', async () => {
    const rb = W.__rbOnline || (W.__rbOnline = await ORIG.buildRulebook()), H = W.Sheet;
    const traits = new Set([...rb.races, ...rb.subraces].flatMap(r => [r.n, ...(r.traits || []).map(t => t.n)]));
    const bad = Object.keys(H.FEATURE_FX).filter(k => {
      const p = k.split('|');
      if (p[0] === 'race') return !traits.has(p[1]);
      if (p[0] === 'feat') return !rb.feats.some(f => f.n === p[1]);
      if (p[0] === 'opt') return !rb.optfeatures.some(o => o.n === p[1]);
      if (p.length === 2) return !rb.features.some(f => f.cls === p[0] && !f.sub && f.n === p[1]);
      if (p[1] === '*') return !rb.features.some(f => f.cls === p[0] && f.sub && f.n === p[2]);
      return !rb.features.some(f => f.cls === p[0] && f.sub === p[1] && f.n === p[2]);
    });
    eq(bad, [], 'nem létező kulcsok');
    const s = H.norm({auto: true, build: {race: 'Dwarf|PHB', subrace: 'Hill|PHB', base: {str: 15, dex: 10, con: 14, wis: 15, cha: 8}, levels: Array.from({length: 5}, () => ({c: 'Cleric'})), sub: {Cleric: 'Life|PHB'}},
      inventory: [{name: 'Chain Mail', equipped: true}, {name: 'Shield', equipped: true}, {name: 'Warhammer', equipped: true}]});
    const c = H.calc(s, rb);
    eq([c.ac.v, c.speed.v, c.hpMax.v, c.abilities.wis.v, c.casting[0].dc, c.casting[0].prepared, c.slots.filter(Boolean)], [18, '25 ft.', 48, 16, 14, 8, [4, 3, 2]]);
    ok(['Bless', 'Cure Wounds', 'Lesser Restoration', 'Spiritual Weapon', 'Beacon of Hope', 'Revivify'].every(n => c.always.some(a => a.name === n)), 'Life domain spellek: ' + c.always.map(a => a.name));
    eq(c.attacks[0].hit, '+5', 'Warhammer: STR 2 + PB 3 (Dwarven Combat Training)');
    ok(c.resources.some(r => r.name === 'Channel Divinity' && r.max === 1), 'Channel Divinity');
  }, {online: true});
  test('varázslat sora a valódi szabálykönyvvel: minden mentős varázslatnál kiolvasható a mentő, minden sebző cantripnél a szintenkénti kocka (vagy a darabszám)', async () => {
    const rb = W.__rbOnline || (W.__rbOnline = await ORIG.buildRulebook()), H = W.Sheet;
    const mentos = rb.spells.filter(sp => /saving throw/i.test(sp.tx || '') && /\b(make|succeed on|fail) an? \w+ saving throw/i.test(sp.tx || ''));
    eq(mentos.filter(sp => !H.spellSave(sp.tx)).map(sp => sp.n), [], 'mentő nélkül');
    ok(mentos.length >= 150, 'mentős varázslatok: ' + mentos.length);
    // sebző cantrip: van „… damage” a szövegében és nő a szinttel („5th level”)
    const sebzo = rb.spells.filter(sp => sp.l === 0 && /\d+d\d+ \w+ damage/i.test(sp.tx || '') && /\b5th level\b/i.test(sp.tx || ''));
    const nemNo = sebzo.filter(sp => !H.cantripKocka(sp.tx, 17) && H.cantripDarab(sp.tx, 17) === 1).map(sp => sp.n);
    // ezeknél a kocka nem a sebzés kockája nő (pl. pengés cantripek: „At 5th level, the melee attack deals an extra 1d8…”) – a gomb a régi módon (első kocka) marad
    ok(nemNo.length <= 4, 'nem olvasható ki: ' + nemNo.join(', '));
    eq([H.cantripKocka(rb.spells.find(s => s.n === 'Fire Bolt').tx, 5), H.cantripDarab(rb.spells.find(s => s.n === 'Eldritch Blast').tx, 11), H.spellSave(rb.spells.find(s => s.n === 'Sacred Flame').tx)], ['2d10', 3, 'dex']);
    ok(rb.spells.find(s => s.n === 'Eldritch Blast').atk && !rb.spells.find(s => s.n === 'Sacred Flame').atk, 'támadó-e jelölés');
    // ahol a szöveg említ mentőt, de nem a célpontét (előny, jártasság, a varázsló saját fix DC-s mentője)
    const nincs = ['Haste', 'Beacon of Hope', "Heroes' Feast", 'Contact Other Plane', "Tenser's Transformation"];
    ok(nincs.every(n => rb.spells.some(s => s.n === n)), 'a példák megvannak a szabálykönyvben');
    eq(nincs.map(n => H.spellSave(rb.spells.find(s => s.n === n).tx)), nincs.map(() => ''));
  }, {online: true});
  test('featek a valódi szabálykönyvben: minden varázslat-választóból van mit választani, és nem marad „varázslat választása” teendő', async () => {
    const rb = W.__rbOnline || (W.__rbOnline = await ORIG.buildRulebook()), H = W.Sheet;
    const valasztok = (fx, hol) => (fx || []).flatMap(x => [...(x.spellChoose ? [[hol, x.spellChoose]] : []), ...Object.entries(x.pickChoose?.then || {}).flatMap(([k, l]) => valasztok(l, hol + ' / ' + k))]);
    const lista = rb.feats.flatMap(f => valasztok(f.fx, f.n));
    ok(lista.length >= 20, 'feat varázslat-választók: ' + lista.length);
    const ures = lista.filter(([, sc]) => !H.choiceOptions({key: 'x', kind: 'spell', n: sc.n, ok: [], from: sc.from}, null, rb).opts.length).map(([h]) => h);
    // a Bard és a Cleric listáján nincs támadó cantrip (PHB / XGE / TCE), az 5e.tools mégis felkínálja: ott a választó üres, a játékos másik listát választ
    eq(ures, ['Spell Sniper / Bard', 'Spell Sniper / Cleric'], 'üres választó');
    eq(rb.feats.filter(f => (f.fx || []).some(x => /varázslat választása/.test(x.todo || ''))).map(f => f.n), [], 'maradt teendő');
  }, {online: true});
  test('featek a valódi szabálykönyvben: egy 8. szintű Fighter ASI-jén mind felvehető; minden saját választásuk kitölthető; ✋ teendő egyiknél sem marad', async () => {
    const rb = W.__rbOnline || (W.__rbOnline = await ORIG.buildRulebook()), H = W.Sheet, hibak = [], teendo = [];
    for (const f of rb.feats) {
      let s = H.norm({auto: true, build: {race: 'Human|PHB', subrace: 'Human (alap)|PHB', base: {str: 15, dex: 13, con: 14, int: 13, wis: 13, cha: 13}, levels: Array.from({length: 8}, () => ({c: 'Fighter'})), ch: {'Fighter:4:asi': {feat: f.n + '|' + f.s}}}});
      // a feat választásait sorban kitölti az első szabad lehetőségekkel (a then-láncok miatt többször számol)
      for (let i = 0; i < 6; i++) {
        const c = H.calc(s, rb), nyitott = c.choices.filter(x => x.key.startsWith('feat:') && !x.done);
        if (!nyitott.length) break;
        const ch = {...s.build.ch};
        for (const x of nyitott) {
          const o = H.choiceOptions(x, c, rb, s);
          if (o.free) ch[x.key] = Array.from({length: x.n}, (_, j) => x.kind === 'pick' ? 'Longsword ' + j : "smith's tools");
          else if (x.label === 'Varázslatlista' && o.opts.some(y => y.v === 'Wizard')) ch[x.key] = ['Wizard'];   // a Bard / Cleric listán a Spell Snipernek nincs cantripje
          else ch[x.key] = o.opts.filter(y => !y.dis).slice(0, x.n).map(y => y.v);
        }
        s = H.norm({...s, build: {...s.build, ch}});
      }
      const c = H.calc(s, rb), maradt = c.choices.filter(x => x.key.startsWith('feat:') && !x.done);
      if (maradt.length) hibak.push(f.n + ': ' + maradt.map(x => x.key).join(', '));
      teendo.push(...c.todos.filter(t => t.kind === 'manual' && /^✋ Feat:/.test(t.key)).map(t => t.text));
    }
    eq(hibak, [], 'kitölthetetlen');
    eq(teendo, [], 'maradt ✋ teendő');
  }, {online: true});
  test('TCE a valódi szabálykönyvben: a TCE_FX és a TCE_CSERE kulcsai léteznek; XGE-varázslat az osztálylistán (clx), TCE bővített lista külön (clt)', async () => {
    const rb = W.__rbOnline || (W.__rbOnline = await ORIG.buildRulebook()), H = W.Sheet;
    const tceFeat = (cls, n, lvl) => rb.classes.find(c => c.n === cls)?.feats.some(f => f.n === n && f.opt && (lvl == null || f.lvl === lvl)) || rb.features.some(f => f.cls === cls && f.n === n && f.opt && (lvl == null || f.lvl === lvl));
    eq(Object.keys(H.TCE_FX).filter(k => { const [cls, n, lvl] = k.split('|'); return !tceFeat(cls, n, +lvl); }), [], 'TCE_FX: nem létező');
    const phb = (cls, sb, n) => sb === '*' ? rb.features.some(f => f.cls === cls && f.sub && f.n === n) : sb ? rb.features.some(f => f.cls === cls && f.sub === sb && f.n === n) : rb.classes.find(c => c.n === cls)?.feats.some(f => f.n === n && !f.opt);
    eq(Object.entries(H.TCE_CSERE).filter(([k, l]) => { const p = k.split('|'), n = p.at(-1), sb = p.length === 3 ? p[1] : ''; return !phb(p[0], sb, n) || !l.every(t => tceFeat(p[0], t)); }).map(([k]) => k), [], 'TCE_CSERE: nem létező');
    const sp = n => rb.spells.find(s => s.n === n);
    eq([sp('Toll the Dead').cl, sp('Toll the Dead').clx], [['Cleric', 'Warlock', 'Wizard'], ['Cleric', 'Warlock', 'Wizard']], 'XGE-cantrip a listákon');
    ok(sp('Aura of Vitality').cl.includes('Paladin') && sp('Aura of Vitality').clt?.includes('Cleric'), 'TCE: Aura of Vitality a Cleric bővített listáján');
    ok(rb.spells.filter(s => s.clt?.length).length >= 30, 'TCE bővített listák: ' + rb.spells.filter(s => s.clt?.length).length);
    // Ranger 6: minden TCE-t elfogadva nincs ✋ teendő a Favored Enemy / Natural Explorer miatt
    const ch = {'Ranger:tce:Favored Foe': 'igen', 'Ranger:tce:Deft Explorer': 'igen', 'Ranger:tce:Primal Awareness': 'igen'};
    const c = H.calc(H.norm({auto: true, build: {race: 'Human|PHB', subrace: 'Human (alap)|PHB', base: {dex: 15, wis: 14}, levels: Array.from({length: 6}, () => ({c: 'Ranger'})), ch}}), rb);
    ok(!c.features.some(f => /^(Favored Enemy|Natural Explorer|Primeval Awareness)/.test(f.name)), 'kiváltva: ' + c.features.map(f => f.name));
    ok(['Favored Foe', 'Deft Explorer', 'Primal Awareness', 'Deft Explorer Improvement'].every(n => c.features.some(f => f.name === n)), 'TCE-jellemzők');
    ok(c.always.some(a => a.name === 'Speak with Animals') && c.always.some(a => a.name === 'Beast Sense'), 'Primal Awareness varázslatai');
  }, {online: true});
  test('a tokenkép elérhető', async () => {
    const mm = await ORIG.loadFiveSource('MM');
    const r = await fetch(W.convert5e(mm.find(m => m.name === 'Goblin')).portrait);
    eq(r.status, 200);
  }, {online: true});
});

// ======================================================================
// ál-adatbázis a felhős funkciókhoz (a Firestore-adapter felületét utánozza)
function makeFakeDb(initial = {}) {
  const store = structuredClone(initial), log = [], watchers = [];
  const list = col => Object.entries(store).filter(([k]) => k.startsWith(col + '/')).map(([k, v]) => ({...structuredClone(v), id: k.slice(col.length + 1)}));
  return {store, log, emit: col => watchers.filter(w => w.col === col).forEach(w => w.cb(list(col))), db: {
    get: async p => store[p] ? structuredClone(store[p]) : null,
    list: async col => list(col).filter(x => !x.id.includes('/')),
    set: async (p, d) => { JSON.stringify(d); store[p] = structuredClone(d); log.push('set ' + p); },
    // mezőnkénti írás, mint a Firestore updateDoc: 'hp.cur' = beágyazott mező; a naplóba a mezőnevek kerülnek (updatedAt/By nélkül)
    update: async (p, d) => {
      if (!store[p]) throw Object.assign(new Error('nincs ilyen dokumentum'), {code: 'not-found'});
      for (const [k, v] of Object.entries(d)) { const ks = k.split('.'); ks.slice(0, -1).reduce((a, x) => a[x] = a[x] || {}, store[p])[ks.at(-1)] = structuredClone(v); }
      log.push('update ' + p + ' ' + Object.keys(d).filter(k => !k.startsWith('updated')).sort().join(','));
    },
    del: async p => { delete store[p]; log.push('del ' + p); },
    watch: (col, cb) => { const w = {col, cb}; watchers.push(w); return () => watchers.splice(watchers.indexOf(w), 1); }
  }};
}

// rosszindulatú adatok: ha bármelyik lefut, beállítja a window.__xss jelzőt
const XSS = '<img src=x onerror="window.__xss=1">';
const XQ = '" onmouseover="window.__xss=1" x="';
const evilCreature = () => ({
  name: XSS, kind: XQ, id: XQ, libId: XQ, portrait: 'javascript:window.__xss=1', cr: XSS, ac: XSS, acNote: XSS, type: XSS, source: XSS, speed: XSS, notes: XSS,
  hp: {max: XSS, cur: XQ, formula: XSS}, abilities: {str: XSS, dex: XQ}, saves: {con: XSS, wis: XQ}, legendaryCount: XSS, initBonus: XQ,
  actions: [{name: XSS, text: XSS + ' Melee Weapon Attack: +4 to hit. Hit: 1d6+2 slashing damage.'}], legendary: [{name: XSS, text: XSS}], traits: 'nem tömb'
});
const evilCombatant = () => ({cid: XQ, num: XSS, c: evilCreature(), hp: XSS, temp: XQ, init: XQ, cond: [{name: XSS, rounds: XQ}], side: XQ, group: XQ, publicName: XSS, notes: XSS, leg: XQ});
async function renderEverywhere() {
  // minden nézet kirajzolása, ahol a lény adatai megjelenhetnek
  W.render();
  const first = A('order()')[0];
  if (first) { A(`selected = ${JSON.stringify(first.cid)}`); W.render(); W.lep(1); }
  for (const t of ['lib', 'enc']) W.openLib(t);
  if (A('S.library.length')) W.openEditor(A('S.library[0]'), () => {});
  W.closeModal(); W.openDiffInfo(); W.closeModal(); W.broadcast();
  await wait(300);
}
function assertNoXss() {
  for (const [nm, doc] of [['DM képernyő', W.document], ['Initiative tracker', P.document]]) {
    eq(doc.querySelectorAll('[onmouseover]').length, 0, nm + ': attribútum-befecskendezés');
    eq(doc.querySelectorAll('img[src="x"]').length, 0, nm + ': HTML-befecskendezés');
  }
  eq(W.__xss, undefined, 'lefutott a befecskendezett kód'); eq(P.__xss, undefined, 'lefutott a kód az Initiative trackeren');
}

describe('Álnevek az Initiative trackeren (2026-12-28)', () => {
  const humanoid = (nev, extra = {}) => mk(nev, {size: 'Medium', type: 'humanoid (elf)', ...extra});
  const lat = () => W.publicView().list.map(e => e.name).sort(), csempe = x => `#tiles [data-cid="${x.cid}"]`;
  const auto = (size, type) => A(`autoAlnev(${JSON.stringify({size, type})})`);
  test('az automatikus álnév a méret és a tágabb faj; az alfaj és az ismeretlen szöveg nem szivárog ki', () => {
    eq([auto('Large', 'undead'), auto('Small', 'fey'), auto('Medium', 'Humanoid (elf, drow)'), auto('Small/Medium', 'humanoid'), auto('Medium', 'swarm of Tiny beasts'), auto('Nagy', 'élőhalott')],
      ['Nagy élőhalott', 'Kicsi fey', 'Közepes humanoid', 'Kicsi humanoid', 'Közepes raj', 'Nagy élőhalott']);
    eq([auto('Large', 'mind flayer'), auto('', ''), auto('', 'dragon')], ['Nagy lény', 'Ismeretlen lény', 'Sárkány']);
  });
  test('berakáskor a szörny álnevet kap a csempe sorszámával, a kép marad; a játékos, az NPC és a csapattárs a valódi nevén', () => {
    add(humanoid('Drow', {portrait: 'data:image/gif;base64,R0lGODlhAQABAAAAACw='}), 2); add(pc('Rella')); add(humanoid('Volo', {kind: 'npc'}));
    const [f] = add(mk('Farkas', {size: 'Medium', type: 'beast'})); f.side = 'ally';
    eq(lat(), ['Farkas', 'Közepes humanoid 1', 'Közepes humanoid 2', 'Rella', 'Volo']);
    eq(W.publicView().list.find(e => e.name === 'Közepes humanoid 1').portrait, 'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
  });
  test('két fajta azonos álnévvel: betű különbözteti meg; felfedés után a többié nem változik, a rejtett lény nem árulja el magát', () => {
    const [d] = add(humanoid('Drow'), 2), [k] = add(humanoid('Kultista')), [r] = add(humanoid('Orgyilkos')); r.hiddenP = true;
    eq(lat(), ['Közepes humanoid A1', 'Közepes humanoid A2', 'Közepes humanoid B']);
    W.alnevValt(d); eq(lat(), ['Drow 1', 'Drow 2', 'Közepes humanoid B']); W.alnevValt(d);
    W.alnevIr(k, 'Csuklyás alak'); eq(lat(), ['Csuklyás alak', 'Közepes humanoid 1', 'Közepes humanoid 2'], 'a rejtett miatt nincs betű');
    eq(W.alnevJel(r), '');
  });
  test('átírás a csempén: minden azonos nevűre, a később berakottra is; üresen vissza az automatikus', () => {
    const [a, b] = add(humanoid('Drow'), 2), [m] = add(mk('Ogre', {size: 'Large', type: 'giant'}));
    eq($(`${csempe(a)} [data-f="alnev"]`).value, 'Közepes humanoid'); has($(`${csempe(a)} .t-name`).textContent, 'Drow');
    setVal(`${csempe(a)} [data-f="alnev"]`, '  Sápadt alak ');
    eq([$(`${csempe(b)} [data-f="alnev"]`).value, $(`${csempe(m)} [data-f="alnev"]`).value], ['Sápadt alak', 'Nagy óriás']);
    add(humanoid('Drow')); eq(lat(), ['Nagy óriás', 'Sápadt alak 1', 'Sápadt alak 2', 'Sápadt alak 3']);
    setVal(`${csempe(b)} [data-f="alnev"]`, ''); eq(lat(), ['Közepes humanoid 1', 'Közepes humanoid 2', 'Közepes humanoid 3', 'Nagy óriás']);
  });
  test('🎭 egy kattintás minden azonosat felfed, a következő visszateszi az átírt álnevet; NPC-nél is bekapcsolható', () => {
    const [a] = add(humanoid('Drow'), 2), [n] = add(humanoid('Volo', {kind: 'npc'}));
    W.alnevIr(a, 'Sápadt alak'); W.render();
    click(`${csempe(a)} [data-act="alnevValt"]`); eq(lat(), ['Drow 1', 'Drow 2', 'Volo']); eq($$('#tiles [data-f="alnev"]').length, 0);
    click(`${csempe(a)} [data-act="alnevValt"]`); eq(lat(), ['Sápadt alak 1', 'Sápadt alak 2', 'Volo']);
    click(`${csempe(n)} [data-act="alnevValt"]`); eq(lat(), ['Közepes humanoid', 'Sápadt alak 1', 'Sápadt alak 2']);
    setVal(`${csempe(n)} [data-f="alnev"]`, 'Vándor'); has(lat().join(), 'Vándor');
    setVal(`${csempe(n)} [data-f="alnev"]`, ''); eq(lat()[0], 'Közepes humanoid', 'kiürítve sem derül ki az NPC neve');
  });
  test('megjegyzi: új harcban, mentett encounterből betöltve és újratöltés után is; a szerkesztőben átnevezve a választás vele megy', () => {
    const [a] = add(humanoid('Drow')); W.alnevIr(a, 'Sápadt alak');
    const e = W.encounterMentese('Barlang'); A('S.enc.list = []'); W.encounterBetoltese(e); eq(lat(), ['Sápadt alak']);
    A('S = sanitizeState(JSON.parse(JSON.stringify(S)))'); eq(lat(), ['Sápadt alak']);
    W.openEditor(list()[0].c, c => { list()[0].c = c; }); $('#edForm').elements.name.value = 'Drow Elite'; click('[data-act="edSave"]');
    eq([list()[0].c.name, lat()], ['Drow Elite', ['Sápadt alak']]);
  });
  test('tisztító: hibás tétel kimarad, lénynevenként a későbbi nyer; a régi, harcosonkénti álnév átkerül; az üres lista üres marad', () => {
    const Sz = W.Szerzodes, st = (alnevek, harcosok = []) => Sz.sanitizeState({enc: {list: harcosok}, settings: {alnevek}}).settings.alnevek;
    eq(st([{nev: 'Drow', alnev: 'A', be: true}, {nev: ' drow ', be: false}, {nev: '', be: true}, {nev: 'X'}, 5, null]), [{nev: 'drow', be: false}]);
    eq(st(undefined, [{c: mk('Volo', {kind: 'npc'}), publicName: 'Csuklyás alak'}]), [{nev: 'Volo', alnev: 'Csuklyás alak', be: true}]);
    eq(st([{nev: 'Volo', be: false}], [{c: mk('Volo'), publicName: 'Csuklyás alak'}]), [{nev: 'Volo', be: false}], 'a mostani választás erősebb');
    eq(Sz.sanitizeState({settings: {alnevek: []}}, {...Sz.ALAP_BEALLITASOK, alnevek: [{nev: 'Drow', be: false}]}).settings.alnevek, []);
    eq(st(Array.from({length: 600}, (_, i) => ({nev: 'L' + i, be: true}))).length, 500);
  });
  test('gonosz álnév nem fut le a csempén, az oldalpanelen és a trackeren', async () => {
    const [a] = add(humanoid('Drow')); click(`${csempe(a)} .t-name`); click('#detail [data-act="tovabbiak"]'); W.alnevIr(a, XQ); await renderEverywhere(); assertNoXss();
    eq($('#detail [data-f="alnev"]').value, XQ.trim(), 'az oldalpanelen is ott van');
    W.alnevIr(a, XSS); await renderEverywhere();
    await until(() => P.document.body.textContent.includes('onerror'), 4000, 'az álnév szövegként látszik'); assertNoXss();
  });
  test('minden csempe ugyanolyan magas (a játékosé is, akinek nincs álnév-sora)', () => {
    const [d] = add(humanoid('Drow')), [p] = add(pc('Rella')), [n] = add(humanoid('Volo', {kind: 'npc'}));
    eq(new Set([d, p, n].map(x => $(csempe(x)).offsetHeight)).size, 1);
  });
});

describe('Támadás a kijelölt célpontra (2026-12-26)', () => {
  const tile = x => `#tiles [data-cid="${x.cid}"]`, sor = (x, nev) => `${tile(x)} .atk[data-label="${nev}"]`;
  const kij = x => click(`${tile(x)} [data-act="kijelol"]`);
  const tamad = (x, d20, nev = 'Scimitar') => { stubRnd(d20); click(`${sor(x, nev)} .roll.hit`); };
  const sebez = (x, kocka, nev = 'Scimitar', opts) => { stubRnd(...kocka); click(`${sor(x, nev)} .roll[data-roll]`, opts); };
  const sav = () => $('#celzas'), tx = () => sav().textContent, mezo = () => $('#celzasHp'), act = a => click(`#celzas [data-act="${a}"]`);
  // támadó goblin (+4, 1d6+2) és a kijelölt, AC 16-os célpont
  const par = (cel = pc('Rella'), tamado = mk()) => { const [g] = add(tamado), [p] = add(cel); kij(p); return [g, p]; };
  const kettos = () => mk('Sárkány', {actions: [{name: 'Bite', text: 'Melee Weapon Attack: +4 to hit. Hit: 5 (1d6 + 2) piercing damage plus 7 (2d6) fire damage.'}]});

  test('talál / mellé az AC-határon, a naplóban is; a HP, a mentés és az Initiative tracker az Alkalmazig nem változik', () => {
    const [g, p] = par();
    tamad(g, 11); has(tx(), 'Goblin → Rella · Scimitar: 15 az AC 16 ellen · NEM TALÁLT'); has(allLog(), '→ Rella (AC 16): nem talált'); ok(!mezo(), 'mellénél nincs beírás');
    sebez(g, [3]); eq(A('celzas.reszek'), [], 'mellénél csak naplóz'); has(lastLog(), '<b>5</b>');
    const enc = JSON.stringify(A('S.enc')), nezet = JSON.stringify(W.publicView()), lepes = A('visszaLepesek().length'), save = W.save; let mentesek = 0;
    try {
      W.save = () => { mentesek++; };
      tamad(g, 12); has(tx(), '16 az AC 16 ellen · TALÁLT'); has(allLog(), '→ Rella (AC 16): talált');
      sebez(g, [3]); eq(mezo().value, '5'); has(tx(), '5 slashing');
      eq([JSON.stringify(A('S.enc')), JSON.stringify(W.publicView()), A('visszaLepesek().length'), mentesek], [enc, nezet, lepes, 0]);
    } finally { W.save = save; }
    act('celzasAlkalmaz'); eq([p.hp, sav().hidden, A('celzas'), A('kijelolt').has(p.cid)], [25, true, null, true], 'a célpont kijelölve marad');
    eq(W.publicView().list.find(y => y.id === p.cid).name, 'Rella');
    click('#undoBtn'); eq(list().find(y => y.cid === p.cid).hp, 30, 'egy lépésben visszavonható');
  });
  test('nat 20 magas AC ellen is kritikus, dupla kockával (Shift nem dupláz újra); nat 1 és automatikus kudarc mellé', () => {
    const [g, p] = par(pc('Rella', 3, {ac: 40}));
    tamad(g, 20); has(tx(), 'KRITIKUS TALÁLAT'); has(allLog(), '(AC 40): kritikus találat'); eq($('#celzas [data-act="celzasKrit"]').getAttribute('aria-pressed'), 'true');
    sebez(g, [3, 4]); has(lastLog(), '2d6+2'); has(lastLog(), '(krit)'); eq(mezo().value, '9', 'Shift nélkül is dupla');
    sebez(g, [3, 4], 'Scimitar', {shiftKey: true}); has(lastLog(), '2d6+2'); hasNot(lastLog(), '4d6'); eq(mezo().value, '9');
    act('celzasKrit'); sebez(g, [3]); eq(mezo().value, '5', 'krit kikapcsolva: a későbbi dobás sima, és cserél');
    p.c.ac = 2; tamad(g, 1); has(tx(), 'NEM TALÁLT');
    W.celzasUj({tamado: g.cid, cel: p.cid, label: 'Scimitar', kind: '', varazs: false, total: '✗', nat: null, gombok: []}); W.renderCelzas(); has(tx(), 'NEM TALÁLT');
  });
  test('nincs, két kijelölt vagy saját maga: nincs sáv; az Initiative-dobás nem célzott', () => {
    const [g] = add(mk()), [p] = add(pc('Rella')), [q] = add(pc('Társ'));
    tamad(g, 15); ok(sav().hidden, 'nincs kijelölt');
    kij(p); kij(q); tamad(g, 15); ok(sav().hidden, 'két kijelölt');
    kij(q); kij(p); kij(g); tamad(g, 15); ok(sav().hidden, 'saját maga');
    kij(g); kij(p); A(`selected = '${g.cid}'`); W.render(); click('#detail .roll[data-d20="init"]'); ok(sav().hidden, 'Initiative');
    click(`#detail .csik[data-label="Scimitar"] .roll.hit`); ok(!sav().hidden, 'a statblokkból is célzott');
    click(`#detail .csik[data-label="Scimitar"] .roll[data-roll]`); ok(A('celzas.reszek').length === 1, 'a statblokk sebzése is hozzáadódik');
  });
  test('felülírás mindkét irányba; a kijelölés és a kör léptetése nem törli', () => {
    const [g, p] = par();
    tamad(g, 2); act('celzasAtvalt'); has(lastLog(), 'mégis talált (a DM döntése)'); has(tx(), 'TALÁLT (felülírva)'); hasNot(tx(), 'NEM TALÁLT'); sebez(g, [4]); eq(mezo().value, '6');
    act('celzasAtvalt'); has(tx(), 'NEM TALÁLT'); hasNot(tx(), 'felülírva'); ok(!mezo());
    act('celzasAtvalt'); eq(mezo().value, '6', 'a dobott rész megmarad');
    kij(p); W.lep(1); ok(!sav().hidden); eq(mezo().value, '6');
  });
  test('több rész összeadódik, ugyanaz a gomb cserél, ✕ töröl; ½, ×2, kézi szám; másik támadás nem adódik hozzá; egy koncentráció-mentő', () => {
    const [g, p] = par(pc('Rella'), kettos()); add(mk()); p.conc = true;
    const gomb = e => `#celzas .dobok [data-roll="${e}"]`;
    tamad(g, 15, 'Bite'); eq($$('#celzas .dobok .roll').map(r => [r.dataset.roll, r.dataset.type]), [['1d6+2', 'piercing'], ['2d6', 'fire']]);
    stubRnd(3); click(gomb('1d6+2')); stubRnd(4, 5); click(gomb('2d6')); eq(mezo().value, '14'); has(tx(), '5 piercing'); has(tx(), '9 fire');
    stubRnd(1); click(gomb('1d6+2')); eq([mezo().value, A('celzas.reszek').length], ['12', 2], 'cserél');
    const b = list().find(y => y.c.name === 'Goblin'); sebez(b, [6]); eq(mezo().value, '12', 'másik harcos sebzése nem');
    act('celzasFele'); eq(mezo().value, '6'); act('celzasDupla'); eq(mezo().value, '12');
    setVal(mezo(), '11', 'input'); act('celzasFele'); eq(mezo().value, '5', 'lefelé kerekít');
    click('#celzas [data-act="celzasReszKi"][data-i="0"]'); eq(mezo().value, '9', 'törlés után újra az összeg');
    setVal(mezo(), '20', 'input'); stubRnd(2); click(gomb('1d6+2')); eq(mezo().value, '24', 'a kézi számhoz az új rész hozzáadódik');
    stubRnd(1); click(gomb('1d6+2')); eq(mezo().value, '12', 'cserénél újra az összeg');
    key(mezo(), 'Enter'); eq([p.hp, A('koncMentoi')(p).length, sav().hidden], [18, 1, true]);
    click('#undoBtn'); eq(list().find(y => y.cid === p.cid).hp, 30, 'az Enter is egy lépés');
  });
  test('kézi szám dobás nélkül; üres mező és 0 nem sebez; az elesett célpont kikerül a kijelölésből', () => {
    const [g, p] = par(mk('Célgob', {ac: 5}));
    tamad(g, 10); act('celzasAlkalmaz'); ok(!sav().hidden); eq(W.document.activeElement, mezo(), 'üresnél a mezőre ugrik');
    setVal(mezo(), '0', 'input'); act('celzasAlkalmaz'); eq([p.hp, sav().hidden], [7, true]); has(allLog(), '0 sebzés');
    tamad(g, 10); setVal(mezo(), '50', 'input'); act('celzasAlkalmaz'); eq([p.hp, p.dead, A('kijelolt').has(p.cid)], [0, true, false]);
  });
  test('a beírt szám és a fókusz újrarajzoláskor megmarad, a kiürített mező is', () => {
    const [g] = par();
    tamad(g, 15); sebez(g, [3]); mezo().focus(); setVal(mezo(), '12', 'input'); W.render(); eq([mezo().value, W.document.activeElement === mezo()], ['12', true]);
    setVal(mezo(), '', 'input'); eq(A('celzas.kezi'), null); W.render(); eq([mezo().value, W.document.activeElement === mezo()], ['', true]);
  });
  test('új célzott támadás: figyelmeztet a nem alkalmazott sebzésre, és az új lép a helyére', () => {
    const [g] = par();
    tamad(g, 15); tamad(g, 16); hasNot(allLog(), 'nem lett alkalmazva');
    sebez(g, [3]); tamad(g, 14); has(allLog(), 'Goblin → Rella, Scimitar: 5 sebzés nem lett alkalmazva'); eq(A('celzas.reszek'), []);
  });
  test('ugyanannak a támadónak a nem célzott támadása lezárja a nyitott célzást: a sebzése sima kocka, és nem a régi célpontnál gyűlik', () => {
    const [g, p] = par(), [q] = add(mk('Másik'));
    tamad(g, 20); sebez(g, [3, 4]); kij(p); tamad(q, 15); ok(!sav().hidden, 'más támadó dobása nem zárja le');
    tamad(g, 15); eq([sav().hidden, A('celzas')], [true, null]); has(allLog(), '9 sebzés nem lett alkalmazva');
    sebez(g, [3]); has(lastLog(), '<b>5</b>'); hasNot(lastLog(), '(krit)'); eq(p.hp, 30);
  });
  test('ellenállás, immunitás, sebezhetőség: a teljes szöveggel figyelmeztet, de nem számol helyette', () => {
    const [g, p] = par(mk('Golem', {ac: 5, hp: {max: 40}, resist: 'Slashing from nonmagical attacks', immune: 'poison', vuln: 'thunder'}));
    tamad(g, 10); has(tx(), '⚠ ellenállás: Slashing from nonmagical attacks'); hasNot(tx(), 'immunitás'); hasNot(tx(), 'sebezhetőség');
    sebez(g, [4]); act('celzasAlkalmaz'); eq(p.hp, 34);
    p.c.immune = 'slashing'; p.c.vuln = 'SLASHING'; tamad(g, 10); has(tx(), '⚠ immunitás: slashing'); has(tx(), '⚠ sebezhetőség: SLASHING');
  });
  test('a lap fegyverhatása (Rage) a sávból is csak az első kockához jár; varázslat sorának gombja nem kapja', () => {
    A('SHEETS').hbc = W.Sheet.norm({...structuredClone(W.Sheet.TEMPLATE), classes: [{name: 'Barbarian', level: 3, hitDie: 12}], hp: {max: 30, cur: 30}, conditions: ['Rage'],
      attacks: [{name: 'Balta', hit: '+5', dmg: '1d8+3 slashing', note: '', sajat: true}, {name: 'Ivó', hit: '+5', dmg: '1d8+3 slashing', note: '', sajat: true}]});
    try {
      const [g] = add(pc('Dühös', 3, {id: 'hbc', actions: [{name: 'Balta', text: 'Attack: +5 to hit. Hit: 1d8+3 slashing damage. Opcionális: 1d4 necrotic damage.'},
        {name: 'Ivó', text: 'Attack: +5 to hit. You regain 1d4 hit points. Hit: 1d8+3 slashing damage.'}]})), [p] = add(mk('Cél', {ac: 5})); kij(p);
      const gomb = e => { stubRnd(1); click(`#celzas .dobok [data-roll="${e}"]`); return A('celzas.reszek').at(-1).total; };
      tamad(g, 10, 'Balta'); eq([gomb('1d8+3'), gomb('1d4')], [6, 1]);
      tamad(g, 10, 'Ivó'); eq(gomb('1d8+3'), 4, 'a sor első kockája (hit points) nincs a sávban: a második nem lép elő');
      $(sor(g, 'Balta')).setAttribute('data-varazs', ''); tamad(g, 10, 'Balta'); eq(gomb('1d8+3'), 4);
    } finally { delete A('SHEETS').hbc; }
  });
  test('eltávolított célpont vagy támadó és visszaállított állapot (új S) megszünteti; Esc: előbb a sáv, aztán a kijelölés', () => {
    const [g, p] = par();
    tamad(g, 15); key(null, 'Escape'); eq([sav().hidden, A('kijelolt').size], [true, 1]); key(null, 'Escape'); eq(A('kijelolt').size, 0);
    kij(p); tamad(g, 15); W.openDiffInfo(); key(null, 'Escape'); ok(!sav().hidden, 'előbb az ablak zárul be'); ok($('#modal').hidden);
    act('celzasElvet'); eq([sav().hidden, A('kijelolt').size], [true, 1]);
    const [q] = add(pc('Társ', 3, {actions: mk().actions})); tamad(q, 15); ok(!sav().hidden); W.ujHarc(false); W.render(); ok(sav().hidden, 'új harc: két játékos között is megszűnik');
    add(g.c); tamad(q, 15); A('S = structuredClone(S)'); W.render(); ok(sav().hidden, 'új S');
    for (const ki of [p, g]) {
      const [a] = add(mk('A')), [b] = add(mk('B')); A('kijelolt.clear()'); W.render(); kij(b); tamad(a, 15); ok(!sav().hidden);
      const cid = ki === p ? b.cid : a.cid; A(`S.enc.list = S.enc.list.filter(y => y.cid !== '${cid}')`); W.render(); eq([sav().hidden, A('celzas')], [true, null]);
    }
  });
  test('befecskendezés: a nevek, a sor neve és az ellenállás szövege csak szöveg', () => {
    const [g, p] = par(mk(XSS, {ac: 5, resist: XSS + ' slashing'}), mk('T' + XQ, {actions: [{name: XSS, text: 'Melee Weapon Attack: +4 to hit. Hit: 1d6 slashing damage.'}]}));
    stubRnd(10); click(`${tile(g)} .atk .roll.hit`); stubRnd(3); click(`${tile(g)} .atk .roll[data-roll]`);
    has(tx(), '⚠ ellenállás: <img'); stubRnd(3); click('#celzas .dobok .roll'); assertNoXss();
    act('celzasAlkalmaz'); eq(p.hp, 4); assertNoXss();
  });
});

// ======================================================================
describe('Biztonság (befecskendezett kód ellen)', () => {
  test('lény-adatok tisztítása: számok, típus, azonosító, portré', () => {
    const c = W.normCreature(evilCreature());
    eq([c.kind, c.ac, c.hp.max, c.hp.cur, c.abilities.str, c.abilities.dex, c.legendaryCount, c.initBonus, c.portrait, c.traits], ['monster', 10, 10, 10, 10, 10, 0, null, '', []]);
    eq(c.saves, {});
    ok(/^[A-Za-z0-9_-]+$/.test(c.id) && /^[A-Za-z0-9_-]+$/.test(c.libId), 'nem biztonságos azonosító: ' + c.id);
    eq(c.name, XSS, 'a név szövegként megmarad (kiíráskor escape-elődik)');
  });
  test('érvényes értékek érintetlenek maradnak', () => {
    const c = W.normCreature({id: 'abc_12-x', kind: 'pc', ac: '17', hp: {max: '45', cur: 30}, abilities: {dex: '16'}, saves: {dex: '+5'}, portrait: 'https://example.com/a.png', initBonus: '3', legendaryCount: 3});
    eq([c.id, c.kind, c.ac, c.hp.max, c.hp.cur, c.abilities.dex, c.saves, c.portrait, c.initBonus, c.legendaryCount], ['abc_12-x', 'pc', 17, 45, 30, 16, {dex: 5}, 'https://example.com/a.png', 3, 3]);
    eq(W.normCreature({portrait: 'data:image/png;base64,AAAA'}).portrait, 'data:image/png;base64,AAAA');
  });
  test('harc-résztvevő tisztítása (oldal, számok, állapotok)', () => {
    const x = W.normCombatant(evilCombatant());
    eq([x.num, x.hp, x.temp, x.init, x.leg, 'side' in x, x.cond[0].rounds], [0, 10, 0, null, 0, false, 0]);
    ok(/^[A-Za-z0-9_-]+$/.test(x.cid) && /^[A-Za-z0-9_-]+$/.test(x.group), 'nem biztonságos azonosító');
  });
  test('JSON-import: semmi nem fut le, sehol', async () => {
    const [c] = await W.importAny(evilCreature());
    add(c); await renderEverywhere();
    assertNoXss();
    has($('.tile .t-name').textContent, '<img', 'a nevet szövegként kell mutatni');
  });
  test('teljes mentésfájl visszatöltése: semmi nem fut le', async () => {
    W.importBackup({library: [evilCreature()], saved: [{id: XQ, name: XSS, list: [evilCreature()], pcs: [{libId: 'nincs_ilyen', name: XSS, init: 5}]}],
      enc: {list: [evilCombatant(), evilCombatant()], round: XSS, active: XQ}, settings: {sources: [XSS, 'MM'], groupInit: XQ, lastExport: XSS}});
    eq([A('S.enc.round'), A('S.settings.sources'), A('S.settings.groupInit'), A('S.settings.lastExport')], [1, ['MM'], true, '']);
    await renderEverywhere();
    assertNoXss();
    W.encounterBetoltese(A('S.saved')[0]); await renderEverywhere();  // a „nincs a könyvtárban” naplósor a gonosz névvel
    has($('#log').textContent, 'nincs a könyvtárban'); assertNoXss();
  });
  test('hibás mentésfájl: hibaüzenet, az adatok nem változnak', () => {
    add(mk());
    let err = null; try { W.importBackup({foo: 1}); } catch (e) { err = e; }
    ok(err, 'nem dobott hibát'); eq(list().length, 1);
  });
  test('a felhőből érkező rosszindulatú adat sem fut le', async () => {
    const f = makeFakeDb({'dmscreen_library/a': evilCreature(), 'dmscreen/state': {enc: {list: [evilCombatant()], round: 2, active: null}, settings: {}}});
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db});
    await renderEverywhere();
    assertNoXss();
  });
  test('a böngésző tárolójából érkező rosszindulatú adat sem fut le', async () => {
    W.localStorage.setItem('dmscreen', JSON.stringify({library: [evilCreature()], enc: {list: [evilCombatant()]}, saved: []}));
    await W.DMApp.setAuth({status: 'unconfigured'});
    W.localStorage.removeItem('dmscreen');
    await renderEverywhere();
    assertNoXss();
  });
});

// ======================================================================
describe('Előnézet induláskor (helyi másolat)', () => {
  const FIOK = 'dm@x.hu';
  const allas = (hp, nev = 'Zombie') => ({library: [{id: 'a', name: nev, kind: 'monster', hp: {max: 20, cur: 20}}],
    enc: {list: [{cid: 'e1', hp, init: 5, c: {name: nev, kind: 'monster', libId: 'a', hp: {max: 20, cur: 20}}}], round: 2, active: 'e1'}, saved: [], settings: {}});
  const helyi = (o, fiok = FIOK) => { W.localStorage.setItem('dmscreen', JSON.stringify(o)); W.localStorage.setItem('dmscreen-sheets', '{}'); W.localStorage.setItem('dmscreen-fiok', fiok); };
  // a felhő, aminek az olvasásai a nyit() hívásáig várnak
  const lassuFelho = () => {
    const {library, ...st} = allas(7), f = makeFakeDb({'dmscreen/state': st, 'dmscreen_library/a': library[0]});
    let nyit; const kapu = new Promise(r => { nyit = r; }), {get, list: lista} = f.db;
    f.db.get = async p => { await kapu; return get(p); }; f.db.list = async c => { await kapu; return lista(c); };
    return {...f, nyit};
  };
  const belep = (f, email = FIOK) => W.DMApp.setAuth({status: 'signedIn', email, db: f.db});
  const takar = () => !$('#gate').hidden && !$('#gate').classList.contains('frissit');

  test('a helyi másolat rögtön látszik, a friss adat lecseréli; közben semmi nem íródik', async () => {
    helyi(allas(15)); const f = lassuFelho(), eredeti = W.localStorage.getItem('dmscreen'), kesz = belep(f);
    ok(!takar(), 'a várakozó képernyő nem takar'); has($('#gate').textContent, 'Frissítés a felhőből');
    eq([list()[0].hp, $$('#tiles [data-cid]').length > 0], [15, true]);
    A('save()'); ok(!A('saveTimer'), 'a save nem időzít mentést');
    await W.doSave(); W.dispatchEvent(new W.Event('beforeunload'));
    eq([f.log, W.localStorage.getItem('dmscreen') === eredeti], [[], true], 'sem a felhőbe, sem a másolatba nem ír');
    f.nyit(); await kesz;
    eq([list()[0].hp, A('elonezet'), $('#gate').hidden], [7, null, true]);
    A('save()'); await mentve(); eq(f.store['dmscreen/state'].enc.list[0].hp, 7, 'a régi HP nem írta felül a felhőt');
    A('S.enc.list[0].hp = 3; save()'); await mentve(); eq(f.store['dmscreen/state'].enc.list[0].hp, 3, 'utána a mentés újra megy');
  });
  test('előnézetben a kattintás, a billentyű és a mező nem hat; az Initiative tracker nem kap régi állást', async () => {
    helyi(allas(15)); const f = lassuFelho(), kesz = belep(f), elotte = JSON.stringify(A('S')), uzenet = [];
    const cs = new BroadcastChannel('dmscreen-player'); cs.onmessage = e => { if (e.data?.type === 'state') uzenet.push(e.data.view); };
    try {
      W.render(); click('#menuBtn'); key(null, 'n'); setVal('#detail [data-f="hp"]', '1');
      eq([JSON.stringify(A('S')) === elotte, $('#modal').hidden, A('S.enc.round')], [true, true, 2]);
      f.nyit(); await kesz;
      await until(() => uzenet.some(v => v.list.length), 2000, 'a friss állás a trackernek');
      eq(uzenet.find(v => v.list.length).list[0].status, 'bloodied', 'az első lényes üzenet már a friss (7 HP), nem a régi (15 HP)');
      click('#menuBtn'); ok(!$('#modal').hidden, 'betöltés után újra kattintható');
    } finally { cs.close(); }
  });
  test('más fióknál, ismeretlen fióknál, üres vagy sérült másolatnál marad a várakozó képernyő', async () => {
    const esetek = [['más fiók', () => helyi(allas(15), 'mas@x.hu')], ['ismeretlen fiók', () => helyi(allas(15), '')],
      ['üres', () => helyi({library: [], enc: {list: []}, saved: []})], ['sérült', () => { helyi({}); W.localStorage.setItem('dmscreen', '{rossz'); }]];
    for (const [nev, elo] of esetek) {
      fresh(); elo(); const f = lassuFelho(), kesz = belep(f);
      eq([takar(), list().length], [true, 0], nev); has($('#gate').textContent, 'Adatok betöltése', nev);
      f.nyit(); await kesz; eq([list()[0].hp, $('#gate').hidden], [7, true], nev);
    }
  });
  test('ha a betöltés nem sikerül, a régi állás eltűnik, és nem mentődik', async () => {
    helyi(allas(15)); const f = lassuFelho(); f.db.get = async () => { throw Object.assign(new Error('x'), {code: 'unavailable'}); };
    A('adatKesz = false'); const eredeti = W.localStorage.getItem('dmscreen'), kesz = belep(f); ok(!takar()); f.nyit(); await kesz;
    eq([takar(), list().length, A('elonezet'), f.log], [true, 0, null, []]); has($('#gate').textContent, 'Nem sikerült betölteni');
    W.dispatchEvent(new W.Event('beforeunload')); ok(W.localStorage.getItem('dmscreen') === eredeti, 'a helyi másolat megmarad a következő induláshoz');
  });
  test('ki nem rajzolható másolatnál nem ragad be: várakozó képernyő, majd a friss adat', async () => {
    helyi(allas(15)); const f = lassuFelho(), eredeti = W.renderTiles; let kesz;
    try { W.renderTiles = () => { throw new Error('rajzolási hiba'); }; kesz = belep(f); } finally { W.renderTiles = eredeti; }
    eq([takar(), A('elonezet')], [true, null]); f.nyit(); await kesz;
    eq([list()[0].hp, $('#gate').hidden], [7, true]);
  });
  test('kijelentkezéskor az előnézet lezárul, a Belépés gomb működik', async () => {
    helyi(allas(15)); const f = lassuFelho(); belep(f); ok(A('elonezet')); let be = 0; const regi = W.DMAuth;
    try { W.DMAuth = {signIn: () => { be++; }}; await W.DMApp.setAuth({status: 'signedOut'}); click('#gate [data-act="signIn"]'); } finally { W.DMAuth = regi; }
    eq([A('elonezet'), be, list().length], [null, 1, 0]);
  });
  test('ha csak a lapok nem jöttek meg, a korábbi lapmásolat megmarad, és előnézet sem készül belőle', async () => {
    helyi(allas(15)); W.localStorage.setItem('dmscreen-sheets', '{"p1":{"name":"Őr"}}'); const f = lassuFelho(), lista = f.db.list;
    f.db.list = async c => { if (c === 'sheets') throw Object.assign(new Error('x'), {code: 'unavailable'}); return lista(c); };
    f.nyit(); await belep(f);
    eq([W.localStorage.getItem('dmscreen-sheets'), W.localStorage.getItem('dmscreen-fiok')], ['{"p1":{"name":"Őr"}}', null]);
  });
  test('sikeres betöltés után a friss adat és a fiók a helyi másolatba kerül; rosszindulatú másolat sem fut le', async () => {
    let f = lassuFelho(); f.nyit(); await belep(f);
    eq([W.localStorage.getItem('dmscreen-fiok'), JSON.parse(W.localStorage.getItem('dmscreen')).enc.list[0].hp], [FIOK, 7]);
    fresh(); helyi({library: [evilCreature()], enc: {list: [evilCombatant()], round: 1, active: null}, saved: []});
    f = lassuFelho(); const kesz = belep(f); ok(A('elonezet'), 'előnézet'); assertNoXss(); f.nyit(); await kesz;
  });
  test('a lapok régi előzményeit nem induláskor, hanem később takarítja', async () => {
    const f = makeFakeDb({'dmscreen/state': {enc: {list: [], round: 1, active: null}, settings: {}}, 'dmscreen_library/p1': pc('Őr', 3, {id: 'p1'}), 'sheets/p1': {name: 'Őr'}}), kert = [], lista = f.db.list;
    f.db.list = c => { kert.push(c); return lista(c); };
    await belep(f); await mentve();
    eq([kert.includes('sheets'), kert.some(c => c.endsWith('/hist')), !!A('takaritasTimer')], [true, false, true]);
  });
  test('a szabálykönyvet a böngészőben tárolja: a következő indulásnál csak a verziót kérdezi le', async () => {
    const f = makeFakeDb(), kert = [], get = f.db.get; W.__fdb = f.db; A('Tar.kapcsol(window.__fdb)');
    await W.uploadRulebook({...Object.fromEntries(W.Sheet.RB_KINDS.map(k => [k, []])), classes: [{n: 'Fighter', s: 'PHB'}]});
    f.db.get = p => { kert.push(p); return get(p); };
    A('rulebook = null'); await W.felhoSzabalyok(); ok(kert.length > 1, 'először a darabokat is letölti');
    kert.splice(0); A('rulebook = null'); const rb = await W.felhoSzabalyok();
    eq([kert, rb.classes.length], [['rules/meta'], 1]);
  });
});

// ======================================================================
describe('Biztonsági mentések', () => {
  const withData = () => ({'dmscreen_library/a': {name: 'Zombie', kind: 'monster'}, 'dmscreen/state': {enc: {list: [], round: 1, active: null}, settings: {}}});
  test('betöltéskor elkészül a napi felhős mentés, ugyanaznap nem ismétlődik', async () => {
    const f = makeFakeDb(withData());
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db}); await mentve();
    const today = A('localDate()');
    ok(f.store['dmscreen_backup/' + today], 'nincs mai mentés');
    eq(f.store['dmscreen/backups'].items.map(b => [b.id, b.note, b.library]), [[today, 'napi', 1]]);
    eq(JSON.parse(f.store['dmscreen_backup/' + today].data).library[0].name, 'Zombie');
    f.log.length = 0;
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db}); await mentve();
    eq(f.log.filter(l => l.includes('backup')), []);
  });
  test('üres adatnál nem készül mentés', async () => {
    const f = makeFakeDb();
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db}); await mentve();
    ok(!f.store['dmscreen/backups'], 'üres állapotról is készült mentés');
  });
  test('legfeljebb 14 mentés marad, a legrégebbiek törlődnek', async () => {
    const init = withData(), items = [];
    for (let i = 1; i <= 14; i++) { const id = `2020-01-${String(i).padStart(2, '0')}`; items.push({id, note: 'napi'}); init['dmscreen_backup/' + id] = {data: '{}'}; }
    init['dmscreen/backups'] = {items};
    const f = makeFakeDb(init);
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db}); await mentve();
    const ids = f.store['dmscreen/backups'].items.map(b => b.id);
    eq(ids.length, 14); eq(ids[0], A('localDate()')); ok(!ids.includes('2020-01-01'), 'a legrégebbi megmaradt');
    ok(!f.store['dmscreen_backup/2020-01-01'], 'a legrégebbi mentés dokumentuma nem törlődött');
    ok(f.store['dmscreen_backup/2020-01-02'], 'túl sok törlődött');
  });
  test('túl nagy adatnál a felhős mentés kimarad, figyelmeztetéssel', async () => {
    const init = withData(); init['dmscreen_library/a'].notes = 'x'.repeat(950000);
    const f = makeFakeDb(init);
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db}); await mentve();
    ok(!f.store['dmscreen/backups'], 'a túl nagy mentés mégis elkészült');
    has(A('backupWarn'), 'túl nagy');
  });
  test('visszaállítás: a régi állapot visszajön, előtte a mostaniról is mentés készül', async () => {
    const old = {library: [{id: 'a', name: 'Régi Zombie'}], saved: [], enc: {list: [], round: 4, active: null}, settings: {}};
    const init = withData(); init['dmscreen_library/b'] = {name: 'Új Ghoul'};
    init['dmscreen_backup/2026-01-01'] = {data: JSON.stringify(old)}; init['dmscreen/backups'] = {items: [{id: '2026-01-01', note: 'napi'}]};
    const f = makeFakeDb(init);
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db}); await mentve();
    await W.restoreBackup('2026-01-01'); await mentve();
    eq([A('S.library').map(c => c.name), A('S.enc.round')], [['Régi Zombie'], 4]);
    ok(!f.store['dmscreen_library/b'], 'a régi mentésben nem szereplő lény nem törlődött a felhőből');
    ok(f.store['dmscreen/backups'].items.some(b => b.note === 'visszaállítás előtt'), 'nem készült mentés a visszaállítás előtt');
  });
  test('Menü: mentések listája, „Mentés most”, visszaállítás gomb', async () => {
    const f = makeFakeDb(withData());
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db}); await mentve();
    W.openMenu(); click('[data-act="openBackups"]'); await until(() => $$('[data-backup]').length === 1, 2000, 'lista');
    click('[data-act="backupNow"]'); await until(() => $$('[data-backup]').length === 2, 2000, '„Mentés most”');
    has($('#modalBox').textContent, 'kézi mentés');
    add(mk('Utána'));
    click($$('[data-act="backupRestore"]')[1]); await mentve();
    has(allLog(), 'visszaállítva');
    ok(!$$('.tile').some(t => t.textContent.includes('Utána')), 'a visszaállítás után a csempék frissülnek');
  });
  test('közös készlet: a felhős mentés viszi, a visszaállítás visszaírja; mentéskor üres készlet visszaállítva üres lesz; régi (készlet nélküli) mentés nem nyúl hozzá', async () => {
    const f = makeFakeDb({...withData(), 'party/stash': {items: [{name: 'Rope', qty: 2}], currency: {gp: 7}, log: []}});
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db}); await mentve();
    const ma = A('localDate()'), adat = id => JSON.parse(f.store['dmscreen_backup/' + id].data);
    eq([adat(ma).stash.items.map(i => [i.name, i.qty]), adat(ma).stash.currency.gp], [[['Rope', 2]], 7]);
    f.store['party/stash'] = {items: [], currency: {gp: 99}, log: []};
    await W.restoreBackup(ma); await mentve();
    eq([f.store['party/stash'].items.map(i => i.name), f.store['party/stash'].currency.gp], [['Rope'], 7]);
    f.store['dmscreen_backup/2020-01-01'] = {data: JSON.stringify({library: [], saved: [], enc: {list: [], round: 1, active: null}, settings: {}})};
    f.log.length = 0;
    await W.restoreBackup('2020-01-01'); await mentve();
    eq(f.log.filter(l => l.includes('party')), [], 'a régi mentés nem nyúl a készlethez');
    delete f.store['party/stash'];
    await W.addBackup('2020-02-02', 'teszt');
    eq(adat('2020-02-02').stash.items, [], 'a még üres készlet is bekerül');
    f.store['party/stash'] = {items: [{name: 'Gem', qty: 1}]};
    await W.restoreBackup('2020-02-02'); await mentve();
    eq(f.store['party/stash'].items, []);
  });
  test('közös készlet: a fájlba mentés viszi, az importálás visszaírja; ha a készlet nem olvasható, a mentés nélküle elkészül', async () => {
    const f = makeFakeDb({...withData(), 'party/stash': {items: [{name: 'Rope', qty: 2}]}});
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db}); await mentve();
    let fajl = null; W.download = (n, o) => fajl = o;
    A('AKCIOK').exportAll(); await until(() => fajl, 2000, 'letöltés'); await mentve();
    eq(fajl.stash.items.map(i => i.name), ['Rope']);
    f.store['party/stash'] = {items: []};
    W.importBackup(JSON.parse(JSON.stringify(fajl)));
    await until(() => f.store['party/stash'].items.length === 1, 2000, 'visszaírva'); await mentve();
    const get = f.db.get;
    f.db.get = async p => { if (p === 'party/stash') throw Object.assign(new Error('nem'), {code: 'permission-denied'}); return get(p); };
    fajl = null; A('AKCIOK').exportAll(); await until(() => fajl, 2000, 'letöltés'); await mentve();
    eq(['stash' in fajl, fajl.library.length], [false, 1]);
    await W.addBackup('2020-03-03', 'teszt');
    ok(!('stash' in JSON.parse(f.store['dmscreen_backup/2020-03-03'].data)), 'a felhős mentés is elkészül nélküle');
    has(allLog(), 'kimaradt a mentésből');
  });
  test('közös készlet: ha a visszaállítás előtt nem olvasható, nem íródik felül; a visszaírás hibája a naplóba kerül, a többi visszaáll', async () => {
    const regi = {library: [{id: 'a', name: 'Régi'}], saved: [], enc: {list: [], round: 3, active: null}, settings: {}, stash: {items: [{name: 'Rope', qty: 1}]}};
    const f = makeFakeDb({...withData(), 'dmscreen_backup/2020-01-01': {data: JSON.stringify(regi)}, 'party/stash': {items: [{name: 'Gem', qty: 1}]}});
    await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db}); await mentve();
    const {get, set} = f.db;
    f.db.get = async p => { if (p === 'party/stash') throw Object.assign(new Error('x'), {code: 'unavailable'}); return get(p); };
    await W.restoreBackup('2020-01-01'); await mentve();
    eq([f.store['party/stash'].items[0].name, A('S.enc.round')], ['Gem', 3]);
    has(allLog(), 'a mostani maradt');
    f.db.get = get;
    f.db.set = async (p, d) => { if (p === 'party/stash') throw Object.assign(new Error('x'), {code: 'permission-denied'}); return set(p, d); };
    await W.restoreBackup('2020-01-01'); await mentve();
    has(allLog(), 'visszaállítása nem sikerült'); eq(A('S.library')[0].name, 'Régi');
  });
  test('emlékeztető a fájlba mentésre: üresen nincs, 7 nap után van, mentés után eltűnik', () => {
    const nag = () => { W.openMenu(); const t = $('#backupNag')?.textContent || ''; eq(!!t, $('#menuBtn').classList.contains('nag'), 'a Menü gomb is jelzi'); return t; };
    W.render(); eq(nag(), '', 'üres adatnál is megjelent');
    add(mk()); has(nag(), 'még sosem'); has($('#menuBtn').textContent, '💾');
    const d = new W.Date(); d.setDate(d.getDate() - 8); A(`S.settings.lastExport = localDate(new Date(${d.getTime()}))`); W.render();
    has(nag(), '8 napja');
    d.setDate(d.getDate() + 3); A(`S.settings.lastExport = localDate(new Date(${d.getTime()}))`); W.render();
    eq(nag(), '', '5 napnál még nem kellene szólnia');
    A(`S.settings.lastExport = ''`); W.render(); W.openMenu();
    let fname = ''; W.download = n => fname = n;
    click('#modalBox [data-act="exportAll"]');
    eq([fname, A('S.settings.lastExport')], [`dmscreen-mentes-${A('localDate()')}.json`, A('localDate()')]);
    eq(nag(), '', 'mentés után is látszik');
  });
});

// ======================================================================
// a DMG kincstáblák felépítését követő mintaadat (5e.tools loot.json formátum)
const LOOT = {
  individual: [
    {source: 'XDMG', crMin: 0, crMax: 4, table: [{min: 1, max: 100, coins: {pp: '1'}}]},
    {source: 'DMG', crMin: 0, crMax: 4, table: [{min: 1, max: 50, coins: {cp: '5d6'}}, {min: 51, max: 100, coins: {gp: '3d6'}}]},
    {source: 'DMG', crMin: 5, crMax: 10, table: [{min: 1, max: 100, coins: {gp: '2d6*10', ep: '1d6*10'}}]}
  ],
  hoard: [{source: 'DMG', crMin: 0, crMax: 4, coins: {cp: '6d6*100', gp: '2d6*10'}, table: [
    {min: 1, max: 50},
    {min: 51, max: 100, gems: {type: 10, amount: '2'}, artObjects: {type: 25, amount: '1'}, magicItems: [{type: 'A', amount: '1'}, {type: 'G', amount: '2'}]}
  ]}],
  gems: [{source: 'DMG', type: 10, table: ['{@item Azurite} (opaque mottled deep blue)', 'Hematite']}],
  artObjects: [{source: 'DMG', type: 25, table: ['{@item Silver ewer}']}],
  magicItems: [
    {source: 'DMG', type: 'A', table: [{min: 1, max: 100, item: '{@item Potion of Healing}'}]},
    {source: 'DMG', type: 'G', table: [
      {min: 1, max: 50, choose: {fromGeneric: ['+2 Weapon']}},
      {min: 51, max: 100, item: 'Figurine', table: [{min: 1, item: '{@item Figurine, Bronze Griffon}'}, {min: 2, max: 3, item: '{@item Figurine, Onyx Dog}'}]}
    ]}
  ]
};
const stubLoot = (data = LOOT) => { W.loadLoot = async () => structuredClone(data); };

describe('Zsákmány (DMG 2014 kincstáblák)', () => {
  test('CR-sávok: 0–4, 5–10, 11–16, 17+', () => eq(['0', '1/4', '4', '5', '10', '11', '16', '17', '30', '', 'CR 7'].map(W.crBand), [0, 0, 0, 1, 1, 2, 2, 3, 3, 0, 1]));
  test('mennyiség-kifejezések: kocka, szorzó, konstans', () => {
    stubRnd(3); eq(W.rollAmount('2d6*100'), 600);
    eq(W.rollAmount('4'), 4);
    stubRnd(5); eq(W.rollAmount('1d6'), 5);
  });
  test('csak a DMG (2014) táblákat használja, az XDMG-t nem', () => eq(W.dmgTable(LOOT.individual, 0).source, 'DMG'));
  test('egyéni kincs: a d100 szerinti sor érméi', () => {
    const [g] = add(mk()); const [o] = add(ogre('Ogre')); o.c.cr = '7';
    stubRnd(60, 2, 3, 4, 50, 1, 1, 3);  // goblin: d100=60 → 3d6 gp; ogre: d100=50 → 2d6×10 gp, 1d6×10 ep
    const r = W.generateLoot(LOOT, [g, o], 'individual', 0);
    eq(r.creatures.map(c => c.coins), [{gp: 9}, {gp: 20, ep: 30}]);
    eq(r.hoard, null);
  });
  test('kincshalom maximális dobásokkal: érmék, drágakövek, műtárgy, mágikus tárgyak, beágyazott tábla', () => {
    W.rnd = d => d;
    const r = W.generateLoot(LOOT, [], 'hoard', 0);
    eq(r.hoard.coins, {cp: 3600, gp: 120});
    eq(r.hoard.gems.map(g => g.name), ['Hematite', 'Hematite']);
    eq(r.hoard.art.map(a => a.name), ['Silver ewer']);
    eq(r.hoard.items.map(i => [i.name, i.table]), [['Potion of Healing', 'A'], ['Figurine, Onyx Dog', 'G'], ['Figurine, Onyx Dog', 'G']]);
  });
  test('kincshalom minimális dobásokkal: csak érmék', () => {
    W.rnd = () => 1;
    const h = W.generateLoot(LOOT, [], 'hoard', 0).hoard;
    eq([h.coins, h.gems.length, h.art.length, h.items.length], [{cp: 600, gp: 20}, 0, 0, 0]);
  });
  test('„válassz” típusú tárgy (pl. +2 Weapon) olvasható névvel', () => {
    eq(W.lootItemName({choose: {fromGeneric: ['+2 Weapon']}}), '+2 Weapon (válassz konkrét tárgyat)');
    eq(W.lootItemName({item: '{@item Bag of Holding}'}), 'Bag of Holding');
  });
  test('felszerelés: fegyverek és páncél igen, természetes támadás és varázslat nem', () => {
    const c = W.normCreature({acNote: 'leather armor, shield', actions: [
      {name: 'Scimitar', text: 'Melee Weapon Attack: +4 to hit.'}, {name: 'Shortbow', text: 'Ranged Weapon Attack: +4 to hit.'},
      {name: 'Bite', text: 'Melee Weapon Attack: +5 to hit.'}, {name: 'Guiding Bolt (1/encounter)', text: 'Ranged Spell Attack: +4 to hit.'},
      {name: 'Dagger (Recharge 6)', text: 'Melee Attack Roll: +3.'}, {name: 'Multiattack', text: 'Two attacks.'},
      {name: 'Leadership', text: 'Each creature can add a d4 to its attack roll or saving throw.'}]});
    eq(W.gearOf(c), ['Scimitar', 'Shortbow', 'Dagger', 'leather armor', 'shield']);
    eq(W.gearOf(W.normCreature({acNote: 'natural armor', actions: [{name: 'Claw', text: 'Melee Weapon Attack: +2 to hit.'}]})), []);
  });
  test('összesítés: arany-egyenérték drágakövekkel és műtárgyakkal, fejenkénti rész', () => {
    ['A', 'B', 'C', 'D'].forEach(n => add(pc(n))); const [g] = add(mk());
    W.rnd = d => d;
    const t = W.lootTotals(W.generateLoot(LOOT, [g], 'both', 0));
    eq(t.coins, {gp: 138, cp: 3600}); eq([t.gp, t.party, t.each], [219, 4, 54.75]);
  });
  test('alapértelmezett kijelölés: a legyőzöttek, állat nélkül; ha senki nem halt meg, mindenki', () => {
    const [a] = add(mk('Goblin')), [b] = add(mk('Farkas', {type: 'beast'})), [c] = add(mk('Ork')); add(pc('Rella'));
    a.dead = true; b.dead = true;
    W.openLoot();
    // initiative-sorrendben jelennek meg (azonos értéknél ábécérendben)
    eq($$('.lootPick').map(i => [i.closest('.lrow').querySelector('b').textContent, i.checked]), [['Farkas', false], ['Goblin', true], ['Ork', false]]);
    a.dead = false; b.dead = false; W.openLoot();
    eq($$('.lootPick').map(i => i.checked), [false, true, true]);
  });
  test('kincshalom szintje alapból a legerősebb kiválasztott ellenfél szerint', () => {
    const [g] = add(mk()), [o] = add(ogre()); o.c.cr = '12'; g.dead = true; o.dead = true;
    W.openLoot(); eq($('#lootBand').value, '2');
  });
  test('ablak: generálás, újradobás, naplóba, mágikus tárgy link', async () => {
    stubLoot(); ['A', 'B'].forEach(n => add(pc(n))); const [g] = add(mk()); g.dead = true;
    W.openLoot(); $('#lootMode').value = 'both';
    W.rnd = d => d; click('[data-act="lootRoll"]');
    await until(() => $('#lootOut').textContent.includes('Összesen'), 2000, 'eredmény');
    const out = $('#lootOut').textContent;
    has(out, 'Goblin'); has(out, 'Felszerelés: Scimitar'); has(out, '2× Hematite (10 gp)'); has(out, 'Potion of Healing'); has(out, 'fejenként');
    ok($('#lootOut a[href*="5e.tools/items.html#potion%20of%20healing_dmg"]'), 'nincs link a mágikus tárgyhoz');
    W.rnd = () => 1; click('#lootOut [data-act="lootRoll"]');
    await until(() => !$('#lootOut').textContent.includes('Hematite') && $('#lootOut').textContent.includes('Összesen'), 2000, 'újradobás');
    click('#lootOut [data-act="lootLog"]'); has(allLog(), '🎁'); has(allLog(), 'Kincshalom');
  });
  test('ha nem érhetők el a táblák: érthető hibaüzenet', async () => {
    W.loadLoot = async () => { throw new Error('offline'); };
    add(mk()); W.openLoot(); click('[data-act="lootRoll"]');
    await until(() => $('#lootOut').textContent.includes('Nem sikerült'), 2000, 'hibaüzenet');
  });
  test('ellenfél nélkül csak kincshalom', () => {
    add(pc('Rella')); W.openLoot();
    eq([$$('.lootPick').length, $('#lootMode').value], [0, 'hoard']);
  });
  test('a táblákból jövő nevek nem tudnak kódot befecskendezni', async () => {
    const evil = structuredClone(LOOT); evil.gems[0].table = [XSS, XSS]; evil.magicItems[0].table[0].item = XSS;
    stubLoot(evil); const [g] = add(mk(XSS)); g.dead = true;
    W.openLoot(); $('#lootMode').value = 'both'; W.rnd = d => d; click('[data-act="lootRoll"]');
    await until(() => $('#lootOut').textContent.includes('Összesen'), 2000, 'eredmény');
    click('#lootOut [data-act="lootLog"]'); await wait(100);
    assertNoXss();
  });
  test('valódi DMG kincstáblák elérhetők és használhatók', async () => {
    W.loadLoot = ORIG.loadLoot;
    const data = await W.loadLoot();
    for (let b = 0; b < 4; b++) { ok(W.dmgTable(data.individual, b), 'nincs egyéni tábla: ' + b); ok(W.dmgTable(data.hoard, b), 'nincs kincshalom tábla: ' + b); }
    for (const t of 'ABCDEFGHI') ok(data.magicItems.some(m => m.source === 'DMG' && m.type === t), 'nincs mágikustárgy-tábla: ' + t);
    const [o] = add(ogre()); o.c.cr = '17';
    for (let i = 0; i < 30; i++) { const r = W.generateLoot(data, [o], 'both', i % 4); ok(W.lootTotals(r).gp >= 0); r.hoard.items.forEach(it => ok(it.name && !it.name.includes('{@'), 'feldolgozatlan név: ' + it.name)); }
  }, {online: true});
});

// ======================================================================
// a D&D Beyond minta bővítése felszereléssel, pénzzel, egyedi nevekkel, Jack of All Trades-szel
function ddbParty() {
  const d = structuredClone(DDB);
  d.data.currencies = {cp: 7, sp: 20, ep: 0, gp: 150, pp: 2};
  d.data.inventory = [
    {id: 1, containerEntityId: 424242, quantity: 1, equipped: true, isAttuned: true, definition: {name: 'Ring of Protection', magic: true, rarity: 'Rare'}},
    {id: 2, containerEntityId: 424242, quantity: 1, equipped: false, definition: {name: 'Backpack', isContainer: true}},
    {id: 3, containerEntityId: 2, quantity: 5, definition: {name: 'Rations (1 day)'}},
    {id: 4, containerEntityId: 2, quantity: 1, definition: {name: 'Rope, Hempen (50 feet)'}},
    {id: 5, containerEntityId: 424242, quantity: 1, definition: {name: 'Spell Scroll (1st Level)', magic: true, rarity: 'Common'}},
    {id: 6, containerEntityId: 424242, quantity: 0, definition: {name: 'Hand Drum'}},
    {id: 7, containerEntityId: 424242, quantity: 1, equipped: true, definition: {name: 'Breastplate', armorTypeId: 2, armorClass: 14}}
  ];
  d.data.characterValues = [{typeId: 8, valueId: 5, value: 'Mage Armor'}, {typeId: 9, valueId: 1, value: 'a nagymamától'}];
  d.data.modifiers.class.push(
    {type: 'half-proficiency', subType: 'ability-checks'}, {type: 'half-proficiency', subType: 'initiative'},
    {type: 'bonus', subType: 'passive-perception', value: 5},
    {type: 'proficiency', subType: 'thieves-tools', friendlySubtypeName: "Thieves' Tools"}, {type: 'proficiency', subType: 'lute', friendlySubtypeName: 'Lute'},
    {type: 'proficiency', subType: 'longsword', friendlySubtypeName: 'Longsword'}, {type: 'proficiency', subType: 'light-armor', friendlySubtypeName: 'Light Armor'},
    {type: 'proficiency', subType: 'simple-weapons', friendlySubtypeName: 'Simple Weapons'});
  return d;
}
const manualPc = () => W.normCreature({name: 'Borin', kind: 'pc', cr: 'Szint 5', abilities: {str: 16, dex: 12, con: 14, int: 8, wis: 14, cha: 10},
  skills: 'Perception +5, Sleight of Hand +7', senses: 'darkvision 60 ft.', languages: 'Common, Dwarvish',
  inventory: [{name: 'Torch', qty: 10, container: 'Backpack'}, {name: 'Rope, Silk (50 feet)', qty: 1}], currency: {gp: 40, sp: 5}, tools: "Smith's Tools"});

describe('Csapat nézet (harcon kívül)', () => {
  test('D&D Beyond: felszerelés tárolókkal, egyedi névvel, jegyzettel; 0 darabos kimarad', () => {
    const inv = W.convertDDB(ddbParty()).inventory;
    eq(inv.map(i => [i.name, i.qty, i.container]), [['Ring of Protection', 1, ''], ['Backpack', 1, ''], ['Rations (1 day)', 5, 'Backpack'], ['Rope, Hempen (50 feet)', 1, 'Backpack'], ['Mage Armor (Spell Scroll (1st Level))', 1, ''], ['Breastplate', 1, '']]);
    eq([inv[0].attuned, inv[0].equipped, inv[0].magic, inv[0].rarity, inv[0].note], [true, true, true, 'Rare', 'a nagymamától']);
  });
  test('tárolóazonosító nélküli tárgyak a fő listába kerülnek', () => {
    eq(W.convertDDB(DDB).inventory.map(i => i.container), ['', '', '', '', '', '', '']);
  });
  test('D&D Beyond: pénz, eszköz- és hangszer-jártasság (fegyver/páncél nélkül), import dátuma', () => {
    const c = W.convertDDB(ddbParty());
    eq(c.currency, {pp: 2, gp: 150, ep: 0, sp: 20, cp: 7});
    eq(c.tools, "Thieves' Tools, Lute");
    eq(c.importedAt, A('localDate()').slice(0, 4) + c.importedAt.slice(4)); ok(/^\d{4}-\d{2}-\d{2}$/.test(c.importedAt));
  });
  test('Jack of All Trades: fél jártasság a nem jártas skillekre és az initiative-ra', () => {
    const c = W.convertDDB(ddbParty());  // 5. szint → jártassági bónusz 3, a fele 1
    eq(c.skillMods.perception, {b: 2, p: 0.5});
    eq(c.skillMods.athletics, {b: 6, p: 1}); eq(c.skillMods.stealth, {b: 9, p: 2});
    eq(c.initBonus, 3 + 2 + 1);
  });
  test('passzív érték: 10 + skill + passzív bónusz (pl. Observant)', () => {
    const c = W.convertDDB(ddbParty());
    eq([W.passiveScore(c, 'perception'), W.passiveScore(c, 'investigation'), W.passiveScore(c, 'insight')], [17, 12, 12]);
    has(c.senses, 'passive Perception 17');
  });
  test('kézzel felvitt játékos: skill a „Skills” mezőből, különben képességmódosító', () => {
    const c = manualPc();
    eq([W.partySkill(c, 'perception'), W.partySkill(c, 'sleight-of-hand'), W.partySkill(c, 'arcana')], [{b: 5, p: 1}, {b: 7, p: 1}, {b: -1, p: 0}]);
    eq(W.skillLabel('sleight-of-hand'), 'Sleight of Hand');
  });
  test('nézet: passzív táblázat és skill-táblázat, a legjobb kiemelve; szörny nem jelenik meg', () => {
    W.upsertLibrary(W.convertDDB(ddbParty())); W.upsertLibrary(manualPc()); W.upsertLibrary(W.normCreature(mk()));
    W.openParty();
    const [pt, st] = $$('.ptable');
    eq([...pt.rows].map(r => [...r.cells].slice(0, 4).map(c => c.textContent.trim())), [['Név', 'Passive Perception', 'Passive Investigation', 'Passive Insight'], ['Borin', '15', '9', '12'], ['Teszt Tünde', '17', '12', '12']]);
    eq([...pt.rows[2].cells].slice(1, 4).map(c => c.classList.contains('best')), [true, true, true]);
    const stealth = [...st.rows].find(r => r.cells[0].textContent.startsWith('Stealth'));
    eq([...stealth.cells].slice(1, 3).map(c => c.textContent), ['+1', '+9◆']);
    ok(stealth.cells[2].classList.contains('best'));
    hasNot($$('.ptable').map(t => t.textContent).join('') + $('.pcards').textContent, 'Goblin');
  });
  test('titkos dobás cellára kattintva, előnnyel, és csoportos dobás', () => {
    W.upsertLibrary(W.convertDDB(ddbParty())); W.upsertLibrary(manualPc()); W.openParty();
    stubRnd(12); click($$('td.sk[data-sk="stealth"]')[1]);
    has($('#partyRoll').textContent, 'Teszt Tünde Stealth: 21'); has(allLog(), 'Stealth');
    stubRnd(3, 15); click($$('td.sk[data-sk="perception"]')[0], {shiftKey: true});
    has($('#partyRoll').textContent, 'Borin Perception: 20'); has($('#partyRoll').textContent, 'előny');
    stubRnd(10); click('[data-act="partyGroup"][data-sk="insight"]');
    has($('#partyRoll').textContent, 'Borin Insight: 12'); has($('#partyRoll').textContent, 'Teszt Tünde Insight: 12');
  });
  test('skill leírása (TERV-fejlesztesek-2026-11.md, 2. lépés): a skill nevére kattintva kinyílik alatta, újra kattintva bezárul; a cella továbbra is dobást kér', () => {
    W.upsertLibrary(W.convertDDB(ddbParty())); W.upsertLibrary(manualPc()); W.openParty();
    ok(!$('tr.skinfo'), 'alapból zárva');
    has($('[data-act="partySkillInfo"][data-sk="stealth"]').title, 'Lopakodás');
    click('[data-act="partySkillInfo"][data-sk="stealth"]');
    eq($$('tr.skinfo').length, 1); has($('tr.skinfo').textContent, 'Lopakodás');
    click('[data-act="partySkillInfo"][data-sk="arcana"]');
    eq($$('tr.skinfo').length, 1, 'egyszerre egy'); has($('tr.skinfo').textContent, 'Mágikus tudás');
    click('[data-act="partySkillInfo"][data-sk="arcana"]'); ok(!$('tr.skinfo'), 'bezárult');
    stubRnd(12); click($$('td.sk[data-sk="stealth"]')[1]); has($('#partyRoll').textContent, 'Stealth: 21');
  });
  test('kereső a tárgyak között: találatszám, elrejtés, a találat nélküli kártya halványabb', () => {
    W.upsertLibrary(W.convertDDB(ddbParty())); W.upsertLibrary(manualPc()); W.openParty();
    setVal('#partySearch', 'ROPE', 'input');
    eq($('#partySearchInfo').textContent, '2 találat');
    eq($$('#modalBox [data-item]:not([hidden])').map(li => li.textContent), ['Rope, Silk (50 feet)', 'Rope, Hempen (50 feet)']);
    setVal('#partySearch', 'torch', 'input');
    eq($$('.pcard').map(c => c.style.opacity), ['1', '0.35']);
    setVal('#partySearch', 'nagymamától', 'input'); eq($('#partySearchInfo').textContent, '1 találat');
    setVal('#partySearch', '', 'input'); eq($$('#modalBox [data-item][hidden]').length, 0);
  });
  test('kártyák: pénz, tárolók, hangolt/viselt jelölés, eszközök; a csapat összes pénze', () => {
    W.upsertLibrary(W.convertDDB(ddbParty())); W.upsertLibrary(manualPc()); W.openParty();
    const tunde = $$('.pcard')[1].textContent;
    has(tunde, '2 pp, 150 gp, 20 sp, 7 cp'); has(tunde, '🎒 Backpack'); has(tunde, '5× Rations'); has(tunde, '✦ hangolva'); has(tunde, 'viselve'); has(tunde, "Thieves' Tools, Lute");
    has(tunde, 'D&D Beyond import:');
    has($('#modalBox').textContent, 'Csapat pénze: 2 pp, 190 gp, 25 sp, 7 cp');
    eq(W.coinsGp({pp: 2, gp: 190, sp: 25, cp: 7}), 212.57);
  });
  test('üres csapat: útmutató üzenet', () => { W.openParty(); has($('#modalBox').textContent, 'Még nincs játékos'); });
  test('szerkesztő: felszerelés szövegként (darab, tároló), a jelölések megmaradnak; pénz és eszközök', async () => {
    const c = W.upsertLibrary(W.convertDDB(ddbParty())); W.openParty();
    click('.pcard [data-act="partyEdit"]');
    const f = $('#edForm').elements;
    has(f.inventory.value, '5× Rations (1 day) [Backpack]');
    f.inventory.value = f.inventory.value + '\n3× Fáklya [Backpack]\nVarázspálca';
    f.cur_gp.value = '999'; f.tools.value = "Thieves' Tools, Lute, Flute";
    click('[data-act="edSave"]');
    const s = A('S.library')[0];
    ok(s.inventory.find(i => i.name === 'Ring of Protection').attuned, 'elveszett a hangolás');
    eq(s.inventory.filter(i => ['Fáklya', 'Varázspálca'].includes(i.name)).map(i => [i.name, i.qty, i.container]), [['Fáklya', 3, 'Backpack'], ['Varázspálca', 1, '']]);
    eq([s.currency.gp, s.currency.pp, s.tools, s.id], [999, 2, "Thieves' Tools, Lute, Flute", c.id]);
    await until(() => !$('#modal').hidden && $('#modalBox').textContent.includes('Passzív értékek'), 2000, 'visszatérés a Csapat nézetre');
  });
  test('tisztítás: hibás felszerelés-, pénz- és skilladatok', () => {
    const c = W.normCreature({inventory: ['szöveg', {name: {x: 1}}, {name: 'Kötél', qty: 'sok', equipped: 'igen'}], currency: {gp: -5, pp: 'x'},
      skillMods: {stealth: {b: '4', p: 7}, hacking: {b: 9, p: 1}}, passiveBonus: {perception: 'x'}, importedAt: '<b>'});
    eq(c.inventory, [{name: 'Kötél', qty: 1, equipped: true, attuned: false, magic: false, rarity: '', container: '', note: '', ref: ''}]);
    eq([c.currency.gp, c.currency.pp, c.skillMods, c.passiveBonus.perception, c.importedAt], [0, 0, {stealth: {b: 4, p: 0}}, 0, '']);
  });
  test('a felszerelés és a nyelvek nem tudnak kódot befecskendezni', async () => {
    W.upsertLibrary(W.normCreature({name: XSS, kind: 'pc', languages: XSS, tools: XSS, senses: XSS, notes: XSS, type: XSS,
      inventory: [{name: XSS, note: XSS, container: XSS, rarity: XQ, qty: XQ}], currency: {gp: XSS}, skillMods: {stealth: {b: XSS, p: XQ}}}));
    W.openParty(); setVal('#partySearch', 'img', 'input'); click('td.sk[data-sk="stealth"]');
    await wait(200); assertNoXss();
  });
});

// ======================================================================
const partyNames = () => $$('.ptable')[0] ? [...$$('.ptable')[0].rows].slice(1).map(r => r.cells[0].textContent.trim()) : [];
const setupParty = () => {
  W.upsertLibrary(W.convertDDB(ddbParty()));  // Teszt Tünde: P.Perc 17, P.Inv 12, P.Ins 12
  W.upsertLibrary(manualPc());                 // Borin: 15, 9, 12
  W.upsertLibrary(W.normCreature({name: 'Aria', kind: 'pc', abilities: {wis: 18, int: 16}}));  // 14, 13, 14
  W.upsertLibrary(W.normCreature({name: 'Kísérő Bard', kind: 'npc', abilities: {wis: 10}}));
  W.upsertLibrary(W.normCreature(mk()));
};
describe('Csapat: tagok és rendezés', () => {
  test('alapból az összes játékos a csapatban, NPC és szörny nem', () => {
    setupParty(); W.openParty();
    eq(partyNames(), ['Aria', 'Borin', 'Teszt Tünde']);
    eq($$('[data-act="partyRemove"]').length, 3);
  });
  test('kivétel a csapatból (✕), a beállítás elmentődik', () => {
    setupParty(); W.openParty();
    click($$('[data-act="partyRemove"]').find(c => c.textContent.includes('Borin')));
    eq(partyNames(), ['Aria', 'Teszt Tünde']);
    eq(A('S.settings.partyIds').length, 2); hasNot($('#modalBox .pcards').textContent, 'Borin');
  });
  test('hozzáadás a könyvtárból (NPC is), a listában csak a nem-tagok vannak', () => {
    setupParty(); W.openParty();
    const opts = [...$('#partyAddSel').options].slice(1).map(o => o.textContent);
    eq(opts, ['Kísérő Bard (NPC)', 'Goblin (Szörny)'], 'előbb az NPC-k, aztán a szörnyek');
    setVal('#partyAddSel', $$('#partyAddSel option').find(o => o.textContent.startsWith('Kísérő')).value);
    eq(partyNames(), ['Aria', 'Borin', 'Kísérő Bard', 'Teszt Tünde']);
    has($('#modalBox .pcards').textContent, 'Kísérő Bard');
  });
  test('könyvtár: 👥 gomb ki-be kapcsolja a tagságot', () => {
    setupParty(); W.openLib('lib');
    const btn = name => $$('#libRows .lrow').find(r => r.querySelector('b').textContent === name).querySelector('[data-act="libParty"]');
    ok(btn('Aria').classList.contains('on') && !btn('Goblin').classList.contains('on'), 'rossz kezdőállapot');
    click(btn('Aria')); click(btn('Goblin'));
    ok(!btn('Aria').classList.contains('on') && btn('Goblin').classList.contains('on'), 'nem váltott');
    W.openParty(); eq(partyNames(), ['Borin', 'Goblin', 'Teszt Tünde']);
  });
  test('törölt könyvtári lény eltűnik a csapatból; üres csapat üzenet', () => {
    setupParty(); W.openParty();
    ['Aria', 'Borin'].forEach(n => click($$('[data-act="partyRemove"]').find(c => c.textContent.includes(n))));
    A('S.library = S.library.filter(c => c.name !== "Teszt Tünde")'); W.openParty();
    has($('#modalBox').textContent, 'Nincs senki a csapatban'); ok($('#partyAddSel'), 'nincs hozzáadás lista');
  });
  test('tagság mentése és betöltése (tisztítással)', () => {
    setupParty();
    const id = A('S.library').find(c => c.name === 'Aria').id;
    W.importBackup({library: A('S.library'), enc: {list: []}, settings: {partyIds: [id, id, '"><img>', 5]}});
    eq(A('S.settings.partyIds'), [id]);
    W.importBackup({library: A('S.library'), enc: {list: []}, settings: {partyIds: 'nem tömb'}});
    eq(A('S.settings.partyIds'), null); W.openParty(); eq(partyNames(), ['Aria', 'Borin', 'Teszt Tünde']);
  });
  test('felhőbe is elmentődik a tagság', async () => {
    const f = makeFakeDb(); await W.DMApp.setAuth({status: 'signedIn', email: 't', db: f.db});
    setupParty(); W.openParty(); click($$('[data-act="partyRemove"]')[0]); await mentve();
    eq(f.store['dmscreen/state'].settings.partyIds.length, 2);
  });
  test('passzív táblázat rendezése oszlopra: először csökkenő, újra kattintva növekvő; név szerint', () => {
    setupParty(); W.openParty();
    const th = txt => $$('.ptable')[0].querySelectorAll('th.sortable')[txt];
    click(th(1)); eq(partyNames(), ['Teszt Tünde', 'Borin', 'Aria']); has(th(1).textContent, '▼');
    click(th(1)); eq(partyNames(), ['Aria', 'Borin', 'Teszt Tünde']); has(th(1).textContent, '▲');
    click(th(3)); eq(partyNames(), ['Aria', 'Borin', 'Teszt Tünde'], 'Insight csökkenő, egyenlőségnél ábécé (14, 12, 12)');
    click(th(0)); eq(partyNames(), ['Aria', 'Borin', 'Teszt Tünde']); click(th(0)); eq(partyNames(), ['Teszt Tünde', 'Borin', 'Aria']);
  });
  test('skill-táblázat rendezése egy tag oszlopa szerint, ábécébe, és vissza az alap sorrendhez', () => {
    setupParty(); W.openParty();
    const skillOrder = () => [...$$('.ptable')[1].rows].slice(1).map(r => r.cells[0].firstChild.textContent.trim());
    eq(skillOrder()[0], 'Athletics');
    click($$('.ptable')[1].querySelector('th[data-col="skill"]'));
    eq(skillOrder().slice(0, 3), ['Acrobatics', 'Animal Handling', 'Arcana']);
    const tundeTh = () => [...$$('.ptable')[1].querySelectorAll('th.sortable')].find(t => t.textContent.startsWith('Teszt Tünde'));
    click(tundeTh());
    eq(skillOrder()[0], 'Stealth', 'Tünde legjobb skillje (+9) kerül előre'); has(tundeTh().textContent, '▼');
    click(tundeTh()); eq(skillOrder().slice(-1)[0], 'Stealth');
    click('[data-act="partySortReset"]'); eq(skillOrder()[0], 'Athletics'); ok(!$('[data-act="partySortReset"]'), 'a gomb nem tűnt el');
  });
  test('rendezéskor a keresés és az utolsó dobás megmarad', () => {
    setupParty(); W.openParty();
    stubRnd(10); click($$('td.sk')[0]); const roll = $('#partyRoll').textContent;
    setVal('#partySearch', 'rope', 'input');
    click($$('.ptable')[0].querySelectorAll('th.sortable')[1]);
    eq([$('#partyRoll').textContent, $('#partySearch').value, $('#partySearchInfo').textContent], [roll, 'rope', '2 találat']);
  });
});

// ======================================================================
describe('⚡ Erőforrások a statblokkban és a csempén (TERV-npc-kovetes.md, 3. lépés)', () => {
  const sarkany = (extra = {}) => mk('Sárkány', {cr: '10', legendaryCount: 2,
    traits: [{name: 'Legendary Resistance (3/Day)', text: 'Succeeds instead.'}, {name: 'Innate Spellcasting', text: 'DC 15.\n2/day each: fog cloud, blur'}],
    actions: [{name: 'Bite', text: 'Melee Weapon Attack: +9 to hit. Hit: 2d10+5 piercing damage.'}, {name: 'Fire Breath (Recharge 5–6)', text: 'DC 16 Dexterity saving throw, 10d6 fire damage.'}],
    legendary: [{name: 'Tail', text: 'Tail attack.'}], kovetendo: 'Lélekkő: 2\n50 HP alatt: második fázis', ...extra});
  const nyit = x => { W.render(); click(`#tiles [data-cid="${x.cid}"] .t-name`); };
  test('a blokk a képességek és mentők után, a szekciók előtt; pöttyök, Recharge, legendás akció, Követendő, emlékeztető', () => {
    const [x] = add(sarkany()); nyit(x);
    const sb = $('#detail .sb'), blokk = sb.querySelector('.eroforras');
    ok(blokk, 'van blokk');
    ok(sb.querySelector('.abil').compareDocumentPosition(blokk) & 4, 'a képességek után');
    ok(blokk.compareDocumentPosition(sb.querySelector('h3:not(.eroforras h3)')) & 4, 'a szekciók előtt');
    eq([...blokk.querySelectorAll('.eli b')].map(b => b.textContent), ['fog cloud', 'blur', 'Legendary Resistance', 'Fire Breath', 'Legendás akciók', 'Lélekkő']);
    eq(blokk.querySelectorAll('[data-k="nap:legendary resistance"].pip').length, 3);
    has(blokk.querySelector('.jegyzet').textContent, '50 HP alatt: második fázis');
    // pötty: elhasznál, ugyanarra még egyszer: visszaad
    click('#detail [data-k="nap:legendary resistance"][data-j="1"]'); eq(x.used, {'nap:legendary resistance': 2});
    click('#detail [data-k="nap:legendary resistance"][data-j="1"]'); eq(x.used, {'nap:legendary resistance': 1});
    click('#detail [data-k="kov:lélekkő"][data-j="1"]'); eq(x.used['kov:lélekkő'], 2);
    // legendás akció: ugyanaz az adat, mint a csempén
    click('#detail .eroforras [data-act="leg"][data-i="0"]'); eq(x.leg, 1);
    eq($(`#tiles [data-cid="${x.cid}"] .pip.used`) != null, true, 'a csempén is');
    // ↺: Mégse = marad, igen = minden vissza
    W.confirm = () => false; click('#detail [data-act="npcVissza"]'); eq(x.leg, 1);
    W.confirm = () => true; click('#detail [data-act="npcVissza"]'); eq([x.used, x.leg], [undefined, 0]);
  });
  test('Recharge: a támadás elhasználja, a köre elején dob (4: marad, 5: kész), a kész nem dob; a ✓ / ✗ kézzel is; a csempén is látszik', () => {
    const [x] = add(sarkany()), [y] = add(mk('Másik')); x.init = 20; y.init = 1; nyit(x);
    const tile = () => $(`#tiles [data-cid="${x.cid}"]`);
    eq(tile().querySelector('.rechallas').textContent, '✓');
    click(`#tiles [data-cid="${x.cid}"] .atk[data-label="Fire Breath (Recharge 5–6)"] .roll[data-roll]`);
    eq(x.used, {'rech:fire breath': 1}, 'a sebzés kattintása elhasználja');
    eq([tile().querySelector('.rechallas').textContent, $('#detail [data-act="npcRech"]').textContent], ['✗', '✗ elhasználva']);
    stubRnd(4); W.lep(1); eq(x.used, {'rech:fire breath': 1}, 'a 4 nem elég');
    ok($('#log').textContent.includes('⟳ Fire Breath: d6 = 4'), 'napló');
    W.lep(1); stubRnd(5); W.lep(1); eq(x.used, undefined, 'az 5 feltölti');
    let dobott = 0; W.rnd = () => { dobott++; return 1; }; W.lep(1); W.lep(1); eq(dobott, 0, 'kész Recharge-nél nincs dobás');
    nyit(x); click('#detail [data-act="npcRech"]'); eq(x.used, {'rech:fire breath': 1}, 'kézzel elhasznál');
    stubRnd(6); click('#detail .eroforras .roll[data-rech]'); eq(x.used, undefined, 'a ⟳ is feltölti');
    click(`#tiles [data-cid="${x.cid}"] .rechallas`); eq(x.used, {'rech:fire breath': 1}, 'a csempe ✓ is átállít');
  });
  test('játékosnál és erőforrás nélküli lénynél nincs blokk; a mentett encounter viszi az állást (lásd Harc)', () => {
    const [p] = add(pc('Rella')); nyit(p); ok(!$('#detail .eroforras'), 'játékosnál nincs');
    const [g] = add(mk('Sima', {actions: []})); nyit(g); ok(!$('#detail .eroforras'), 'üres');
  });
  test('sok pötty (Követendő: 20): a név nem törik betűnként, a pöttyök a blokkon belül maradnak', () => {
    const [x] = add(mk('Paladin NPC', {actions: [], kovetendo: 'Lay on Hands: 20'})); nyit(x);
    const sor = $('#detail .eroforras .eli'), nm = sor.querySelector('.nm').getBoundingClientRect(), pips = sor.querySelector('.pips').getBoundingClientRect();
    eq(sor.querySelectorAll('.pip').length, 20);
    ok(nm.width >= 110, `a név széles (${nm.width})`);
    ok(pips.right <= sor.getBoundingClientRect().right + 1, 'a pöttyök a soron belül');
  });
  test('Követendő a szerkesztőben: beírva menti, a harcban pöttyöt kap; XSS-biztos (név, kulcs, emlékeztető)', () => {
    let kapott = null;
    W.openEditor(W.normCreature(mk('Szerkesztett')), c => kapott = c);
    $('#edForm').elements.kovetendo.value = 'Töltés: 2';
    click('[data-act="edSave"]');
    eq(kapott?.kovetendo, 'Töltés: 2');
    const rossz = '<img src=x onerror="window.__xss=1">"\' onmouseover="window.__xss=1';
    const [x] = add(mk('X', {kovetendo: `${rossz}: 2\n${rossz}`, actions: [{name: `${rossz} (Recharge 5–6)`, text: 'Hit: 1d6.'}, {name: `${rossz} (1/Day)`, text: '.'}]}));
    nyit(x); click(`#detail .eroforras .pip[data-j="0"]`);
    ok(x.used && Object.keys(x.used).length === 1, 'a rossz nevű kulcs is működik');
    assertNoXss();
  });
});

// ======================================================================
describe('✨ Varázslatsorok a statblokkban (TERV-npc-kovetes.md, 4. lépés)', () => {
  const RB = {spells: [
    {n: 'Ray of Frost', l: 0, sc: 'Evocation', tx: 'Make a ranged spell attack against the target. On a hit, it takes 1d8 cold damage. The spell\'s damage increases by 1d8 when you reach 5th level (2d8), 11th level (3d8), and 17th level (4d8).'},
    {n: 'Lightning Bolt', l: 3, sc: 'Evocation', tx: 'Each creature in a line must make a Dexterity saving throw. A creature takes 8d6 lightning damage on a failed save.'},
    {n: 'Hold Person', l: 2, sc: 'Enchantment', k: true, tx: 'The target must succeed on a Wisdom saving throw or be paralyzed.'},
    {n: 'Blur', l: 2, sc: 'Illusion', k: true, tx: 'Your body becomes blurred.'}]};
  const varazslo = () => mk('Varázsló', {kind: 'npc', cr: '6', actions: [],
    traits: [{name: 'Spellcasting', text: 'The caster is a 9th-level spellcaster (spell save DC 15, +7 to hit with spell attacks).\nCantrips (at will): ray of frost, light\n2nd level (2 slots): hold person\n3rd level (1 slot): lightning bolt'},
      {name: 'Innate Spellcasting', text: 'DC 13.\n1/day each: blur'}]});
  const nyit = x => { W.render(); click(`#tiles [data-cid="${x.cid}"] .t-name`); };
  const sor = n => $(`#detail .csik[data-label="${n}"]`);
  test('sorok: név → leírás, spell attack, cantrip a varázslószinten, mentő + DC, 🌀; a fejléc szövege marad', async () => {
    A(`rulebook = ${JSON.stringify({version: 't', counts: {}, rb: RB})}`);
    try {
      const [x] = add(varazslo()); nyit(x);
      has($('#detail .npcvar').textContent, '9th-level spellcaster');
      eq([...$('#detail .sb').querySelectorAll('.npcvar .vcim')].map(e => e.textContent), ['Cantrips (at will)', '2. szint · 2 / 2 slot', '3. szint · 1 / 1 slot', '1/nap']);
      eq([sor('Ray of Frost').querySelector('.roll.hit')?.dataset.hit, sor('Ray of Frost').querySelector('[data-roll]')?.dataset.roll], ['+7', '2d8'], 'a 9. szinten 2d8');
      has(sor('Lightning Bolt').textContent, 'DEX 15'); eq(sor('Lightning Bolt').querySelector('[data-roll]').dataset.type, 'lightning');
      eq(['Ray of Frost', 'Lightning Bolt'].map(n => sor(n).querySelector('[data-roll]').textContent), ['2d8 ❄️', '8d6 ⚡'], 'a sebzéstípus ikonja');
      ok(sor('Hold Person').textContent.includes('🌀') && !sor('light').querySelector('.cast'), 'koncentráció jele; a light (nincs a szabálykönyvben, nem koncentrál) nem castolható');
      // a leírás csukva; a névre kattintva nyílik, és rajzolás után is nyitva marad; a gombok nem nyitják
      ok(!sor('Lightning Bolt').open, 'csukva'); has(sor('Lightning Bolt').querySelector('.tx').textContent, 'Dexterity saving throw');
      stubRnd(3); click(sor('Lightning Bolt').querySelector('summary .roll[data-roll]'), {cancelable: true}); ok(!sor('Lightning Bolt').open, 'a dobás nem nyitja');
      click(sor('Lightning Bolt').querySelector('summary .nm')); ok(sor('Lightning Bolt').open, 'a név nyitja');
      await until(() => A('csikNyitva.size') > 0); W.render(); ok(sor('Lightning Bolt').open, 'rajzolás után is nyitva');
      click(sor('Lightning Bolt').querySelector('summary .nm')); await until(() => A('csikNyitva.size') === 0);
      // a dobás a varázslat nevével és a harcos nevével megy a naplóba
      stubRnd(10); click(sor('Ray of Frost').querySelector('.roll.hit')); has($('#log').textContent, 'Varázsló Ray of Frost: 17');
    } finally { A('rulebook = null'); }
  });
  test('✨ Cast: slotos → választó (a szinten és fölötte, ⬆), elhasznál, koncentrál; elfogyott → nincs választás; X/day rögtön, elfogy', () => {
    A(`rulebook = ${JSON.stringify({version: 't', counts: {}, rb: RB})}`);
    try {
      const [x] = add(varazslo()); nyit(x);
      click(sor('Hold Person').querySelector('[data-act="npcCastNyit"]'));
      eq([...$('#detail .castpick').querySelectorAll('[data-act="npcCast"]')].map(b => b.textContent), ['2. szint (2 szabad)', '3. szint (1 szabad) ⬆']);
      click($('#detail .castpick [data-l="3"]'));
      eq([x.used, x.conc], [{'slot:3': 1}, true]); ok($('#log').textContent.includes('✨ Hold Person (3. szint) – koncentráció'), 'napló');
      ok(!$('#detail .castpick'), 'a választó bezárul');
      click(sor('Lightning Bolt').querySelector('[data-act="npcCastNyit"]'));
      has($('#detail .castpick').textContent, 'Nincs szabad slot');
      click($('#detail .castpick [data-act="npcCastNyit"]')); ok(!$('#detail .castpick'), 'Mégse');
      click(sor('Blur').querySelector('[data-act="npcCast"]')); eq(x.used['nap:blur'], 1);
      ok(sor('Blur').querySelector('[data-act="npcCast"]').disabled, 'elfogyott');
      ok($('#detail .eroforras [data-k="nap:blur"].pip.used'), 'a ⚡ blokk is mutatja');
    } finally { A('rulebook = null'); }
  });
  test('szabálykönyv nélkül is: a sorok és a Cast a keretből; a (N/Day) és a Recharge pöttye / ✓-ja csak az ⚡ Erőforrásokban (egy helyen, mint a lapon)', () => {
    const [x] = add(mk('Sámán', {traits: [{name: 'Spellcasting', text: '1st level (1 slot): sleep'}], actions: [{name: 'Howl (2/Day)', text: 'Loud.'}, {name: 'Fire Breath (Recharge 5–6)', text: 'DC 12, 3d6 fire damage.'}]}));
    nyit(x);
    has(sor('sleep').querySelector('.tx').textContent, 'A leíráshoz be kell lépni', 'felhő nélkül');
    click(sor('sleep').querySelector('[data-act="npcCastNyit"]')); click($('#detail .castpick [data-l="1"]')); eq(x.used, {'slot:1': 1});
    const howl = sor('Howl (2/Day)');
    eq([howl.querySelectorAll('.pip').length, howl.querySelector('summary b').textContent, howl.querySelector('summary small').textContent], [0, 'Howl', '2/Day'], 'a sorban nincs pötty');
    eq(W.document.querySelectorAll('#detail [data-k="nap:howl"].pip').length, 2, 'a pötty egyszer, az Erőforrásokban');
    click('#detail .eroforras [data-k="nap:howl"][data-j="0"]'); eq(x.used['nap:howl'], 1);
    ok(!sor('Fire Breath (Recharge 5–6)').querySelector('.rechallas'), 'a Recharge ✓ sem a sorban');
    click('#detail .eroforras [data-act="npcRech"]'); eq(x.used['rech:fire breath'], 1);
    eq(W.npcCast(x, {kulcs: 'slot:1', nev: 'sleep', szint: 1}), false, 'elfogyott slotra nem castol');
  });
  test('XSS: rossz varázslatnév a sorban, a választóban és a leírásban', () => {
    const rossz = '<img src=x onerror="window.__xss=1">"\' onmouseover="window.__xss=1';
    A(`rulebook = ${JSON.stringify({version: 't', counts: {}, rb: {spells: [{n: rossz, l: 1, tx: rossz + ' 1d6 fire damage'}]}})}`);
    try {
      const [x] = add(mk('X', {traits: [{name: 'Spellcasting', text: `1st level (1 slot): ${rossz.replace(/,/g, '')}`}]}));
      nyit(x); const s = W.document.querySelectorAll('#detail .npcvar details')[1];
      click(s.querySelector('[data-act="npcCastNyit"]'));
      click(W.document.querySelectorAll('#detail .npcvar details')[1].querySelector('summary .nm'));
      assertNoXss();
    } finally { A('rulebook = null'); }
  });
});
describe('✨ Varázslatsorok – különleges keretek (TERV-npc-kovetes.md, 4. lépés)', () => {
  const nyit = x => { W.render(); click(`#tiles [data-cid="${x.cid}"] .t-name`); };
  const sor = n => $(`#detail .csik[data-label="${n}"]`);
  test('warlock-szerű közös slot: csak a pact slot, alacsonyabb varázslatnál ⬆; közös X/day keret; koncentráció cseréje', () => {
    A(`rulebook = ${JSON.stringify({version: 't', counts: {}, rb: {spells: [{n: 'Hex', l: 1, k: true, tx: 'At Higher Levels. Longer.'}, {n: 'Fly', l: 3, k: true, tx: 'Flies.'}]}})}`);
    try {
      const [x] = add(mk('Paktumos', {actions: [], traits: [{name: 'Spellcasting', text: 'DC 14.\n1st–3rd level (2 3rd-level slots): hex, fly\n2/day: darkness, fear\nA fel nem ismert, fontos sor.'}]}));
      nyit(x);
      has($('#detail .npcvar > details .tx').textContent, 'A fel nem ismert, fontos sor.'); has($('#detail .npcvar > details .tx').textContent, 'DC 14.'); eq($('#detail .npcvar > details summary small').textContent, 'DC 14');
      eq([...$('#detail .npcvar').querySelectorAll('.vcim')].map(e => e.textContent), ['1–3. szint · 2 / 2 slot', '2/nap']);
      click(sor('Hex').querySelector('[data-act="npcCastNyit"]'));
      eq([...W.document.querySelectorAll('#detail .castpick [data-act="npcCast"]')].map(b => b.textContent), ['3. szint (2 szabad) ⬆ erősebb']);
      click($('#detail .castpick [data-l="3"]')); eq([x.used, x.conc], [{'slot:p': 1}, true]);
      click(sor('Fly').querySelector('[data-act="npcCastNyit"]')); click($('#detail .castpick [data-l="3"]'));
      ok($('#log').textContent.includes('✨ Fly (3. szint) – koncentráció (a korábbi megszakad)'), 'a korábbi koncentráció megszakad');
      // a közös 2/day keret: bármelyik varázslat ugyanabból fogy
      click(sor('darkness').querySelector('[data-act="npcCast"]')); click(sor('fear').querySelector('[data-act="npcCast"]'));
      eq(x.used['nap:darkness / fear'], 2); ok(sor('darkness').querySelector('[data-act="npcCast"]').disabled, 'elfogyott a közös keret');
    } finally { A('rulebook = null'); }
  });
  test('két varázslás azonos szintű slottal: külön keret (slot:1 és slot:1#2), a választó a sajátját kínálja', () => {
    const [x] = add(mk('Kettős', {actions: [], traits: [{name: 'Spellcasting', text: '1st level (2 slots): sleep'}, {name: 'Innate Spellcasting', text: '1st level (1 slot): shield'}]}));
    nyit(x);
    click(sor('shield').querySelector('[data-act="npcCastNyit"]'));
    eq([...W.document.querySelectorAll('#detail .castpick [data-act="npcCast"]')].map(b => [b.dataset.k, b.textContent]), [['slot:1#2', '1. szint (1 szabad)']]);
    click($('#detail .castpick [data-act="npcCast"]')); eq(x.used, {'slot:1#2': 1});
    eq([...$('#detail .sb').querySelectorAll('.npcvar .vcim')].map(e => e.textContent), ['1. szint · 2 / 2 slot', '1. szint · 0 / 1 slot']);
  });
});
describe('Statblokk csíkok: fegyvertámadás és leírás (TERV-npc-kovetes.md, 7. lépés)', () => {
  const nyit = x => { W.render(); click(`#tiles [data-cid="${x.cid}"] .t-name`); };
  test('támadás: egy sor a névvel, támadó- és sebzésgombbal; a leírás csukva; a Multiattack is csík, gomb nélkül', () => {
    const [x] = add(mk('Bandita', {actions: [{name: 'Multiattack', text: 'The bandit makes two attacks.'}, {name: 'Scimitar', text: 'Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 5 (1d6 + 2) slashing damage.'}]}));
    nyit(x);
    const sc = $('#detail .csik[data-label="Scimitar"]'), ma = $('#detail .csik[data-label="Multiattack"]');
    eq([sc.querySelector('summary b').textContent, sc.querySelector('summary small').textContent, sc.querySelector('summary .roll.hit').dataset.hit, sc.querySelector('summary .roll[data-roll]').dataset.roll], ['Scimitar', 'slashing', '+4', '1d6+2']);
    ok(!sc.open && !ma.open && !ma.querySelector('summary .roll'), 'csukva; a Multiattacknek nincs gombja');
    stubRnd(15); click(sc.querySelector('summary .roll.hit'), {cancelable: true}); has(lastLog(), 'Scimitar: <b>19</b>'); ok(!sc.open, 'a gomb nem nyitja');
    stubRnd(4); click(sc.querySelector('summary .roll[data-roll]')); has(lastLog(), 'Scimitar: <b>6</b>');
    has(sc.querySelector('.tx').textContent, 'Melee Weapon Attack');
  });
  test('játékos 📜 statblokkjában a Recharge kézi ⟳ dobása a csíkban marad (ott nincs ⚡ blokk); név nélküli elem a szöveg elejét kapja', () => {
    const [p] = add(pc('Sárkányszülött', 3, {actions: [{name: 'Breath Weapon (Recharge 5–6)', text: 'DC 13, 2d6 fire damage.'}, {name: '', text: 'Árva szöveg, név nélkül.'}]}));
    nyit(p);
    ok(!$('#detail .eroforras') && $('#detail .csik[data-label="Breath Weapon (Recharge 5–6)"] summary .roll[data-rech="5"]'), '⟳ a csíkban');
    has(W.document.querySelectorAll('#detail .csiklista')[0].lastElementChild.querySelector('summary b').textContent, 'Árva szöveg');
  });
});
describe('Statblokk: sorrend és a varázslat szintje (2026-11-28)', () => {
  const nyit = x => { W.render(); click(`#tiles [data-cid="${x.cid}"] .t-name`); };
  test('sorrend: Actions, Bonus actions, Varázslatok, Reactions, Legendary, Traits; a varázslat neve után halványan „lvl N”; a kikövetkeztetett slot ⚙', () => {
    A(`rulebook = ${JSON.stringify({version: 't', counts: {}, rb: {spells: [{n: 'Hold Person', l: 2, sc: 'Enchantment', k: true, tx: 'Wisdom saving throw.'}, {n: 'Light', l: 0, tx: 'Light.'}]}})}`);
    try {
      const [x] = add(mk('Rendezett', {kind: 'npc', cr: '5', traits: [{name: 'Keen Senses', text: 'Sees.'}, {name: 'Spellcasting (Bard 5)', text: 'DC 14.\nCantrips: light\n2nd level: hold person'}],
        bonusActions: [{name: 'Step', text: 'Moves.'}], reactions: [{name: 'Parry', text: '+2 AC.'}], legendary: [{name: 'Tail', text: '.'}]}));
      nyit(x);
      const SH = A('SECTION_HU');
      eq([...W.document.querySelectorAll('#detail .sb h3')].map(h => h.textContent).filter(t => !t.includes('Erőforrások')).map(t => t.replace(/ \(.*/, '')),
        [SH.actions, SH.bonusActions, 'Varázslatok', SH.reactions, SH.legendary, SH.traits]);
      const hp = $('#detail .csik[data-label="Hold Person"]');
      eq([hp.querySelector('summary b').firstChild.textContent.trim(), hp.querySelector('.lvl').textContent], ['Hold Person', 'lvl 2']);
      hasNot(hp.querySelector('summary small').textContent, '2nd level');
      eq($('#detail .csik[data-label="Light"] .lvl').textContent, 'cantrip');
      ok([...W.document.querySelectorAll('#detail .npcvar .vcim')].some(e => e.textContent === '2. szint · 3 / 3 slot ⚙'), 'a Bard 5 2. szintű slotja kikövetkeztetve');
      const spc = $('#detail .csik[data-label="Spellcasting (Bard 5)"]');
      ok(spc, 'van Spellcasting csík'); eq(spc.closest('.csiklista').previousElementSibling.textContent, 'Varázslatok', 'a Varázslatok alatt, nem a Traits alatt');
      ok($('#detail .eroforras .eli b span[title^="Kikövetkeztetett"]'), 'az Erőforrásokban is ⚙');
    } finally { A('rulebook = null'); }
  });
  test('játékos 📜 statblokkja: a régi sorrend (Traits elöl), nincs Varázslatok szakasz, a Spellcasting a saját szekciójában', () => {
    const [p] = add(pc('Lapnélküli', 5, {traits: [{name: 'Spellcasting', text: '1st level: shield'}], actions: [{name: 'Dagger', text: 'Melee Weapon Attack: +4 to hit. Hit: 1d4 piercing damage.'}]}));
    nyit(p); const SH = A('SECTION_HU');
    eq([...W.document.querySelectorAll('#detail .sb h3')].map(h => h.textContent), [SH.traits, SH.actions]);
    eq($('#detail .csik[data-label="Spellcasting"]').closest('.csiklista').previousElementSibling.textContent, SH.traits);
  });
});
describe('Varázslat a szekcióban: „Web (2. szint)” csíkja (2026-11-28)', () => {
  test('a név „Web”, utána „lvl 2”; ✨ Cast a lény slotjaiból (2. és fölötte), elhasznál', () => {
    const [x] = add(mk('Varázsló W', {cr: '1', actions: [{name: 'Web (2. szint)', text: 'Háló. DC 13 Dexterity saving throw.'}, {name: 'Fire Bolt (cantrip)', text: 'Ranged Spell Attack: +5 to hit. Hit: 5 (1d10) fire damage.'}],
      traits: [{name: 'Spellcasting (lvl 4 Wizard)', text: 'Készített: 1. szint – Shield; 2. szint – Web. Slotok: 1. szint 4, 2. szint 3.'}]}));
    W.render(); click(`#tiles [data-cid="${x.cid}"] .t-name`);
    const web = $('#detail .csik[data-label="Web (2. szint)"]'), fb = $('#detail .csik[data-label="Fire Bolt (cantrip)"]');
    eq([web.querySelector('summary b').firstChild.textContent.trim(), web.querySelector('.lvl').textContent, fb.querySelector('.lvl').textContent], ['Web', 'lvl 2', 'cantrip']);
    ok(!fb.querySelector('[data-act="npcCastNyit"]') && fb.querySelector('summary .roll.hit'), 'a cantripnek támadógomb, Cast nélkül');
    click(web.querySelector('[data-act="npcCastNyit"]'));
    const gombok = [...W.document.querySelectorAll('#detail .csik[data-label="Web (2. szint)"] + .castpick [data-act="npcCast"]')];
    eq(gombok.map(b => b.dataset.k), ['slot:2']);
    click(gombok[0]); eq(x.used, {'slot:2': 1});
  });
});
describe('Varázslat-választó: szekcióban lévő csík és varázslatsor (refaktor, 2026-12-24)', () => {
  test('a „Web (2. szint)” csíkja mindkét varázslás slotjából kínál, data-konc-cal; a varázslatsor csak a sajátjából, data-konc nélkül', () => {
    const [x] = add(mk('Kétforrású', {cr: '5', actions: [{name: 'Web (2. szint)', text: 'Háló, concentration.'}, {name: 'Jump (2. szint)', text: 'Ugrás.'}],
      traits: [{name: 'Spellcasting', text: '2nd level (2 slots): web'}, {name: 'Innate Spellcasting', text: '3rd level (1 slot): fly'}]}));
    W.render(); click(`#tiles [data-cid="${x.cid}"] .t-name`);
    const gombok = sel => [...W.document.querySelectorAll(sel + ' + .castpick [data-act="npcCast"]')].map(b => [b.dataset.k, b.dataset.l, b.dataset.konc, b.textContent]);
    const web = '#detail .csik[data-label="Web (2. szint)"]', jump = '#detail .csik[data-label="Jump (2. szint)"]', sor = '#detail .npcvar .csik[data-label="web"]';
    click($(web + ' [data-act="npcCastNyit"]'));
    eq(gombok(web), [['slot:2', '2', '1', '2. szint (2 szabad)'], ['slot:3', '3', '1', '3. szint (1 szabad) ⬆']]);
    click($(web + ' + .castpick [data-act="npcCastNyit"]'));
    click($(jump + ' [data-act="npcCastNyit"]'));
    eq(gombok(jump).map(g => g[2]), ['', ''], 'nem koncentrációs: üres data-konc');
    click($(jump + ' + .castpick [data-act="npcCastNyit"]'));
    click($(sor + ' [data-act="npcCastNyit"]'));
    eq(gombok(sor), [['slot:2', '2', undefined, '2. szint (2 szabad)']]);
  });
});
describe('Varázslat a szekcióban: koncentráció a szövegből, XSS (2026-11-28)', () => {
  test('a szöveg „concentration”-je szabálykönyv nélkül is koncentrálóvá teszi a castoló harcost; rossz név nem fut le', () => {
    const rossz = '<img src=x onerror="window.__xss=1">"\' onmouseover="window.__xss=1';
    const [x] = add(mk('Koncentráló', {cr: '1', actions: [{name: 'Web (2. szint)', text: 'Háló, concentration.'}, {name: `${rossz} (2. szint)`, text: 'Hit: 1d6.'}],
      traits: [{name: 'Spellcasting', text: 'Slotok: 2. szint 2. Készített: 2. szint – Web.'}]}));
    W.render(); click(`#tiles [data-cid="${x.cid}"] .t-name`);
    click($('#detail .csik[data-label="Web (2. szint)"] [data-act="npcCastNyit"]'));
    click($('#detail .csik[data-label="Web (2. szint)"] + .castpick [data-act="npcCast"]'));
    eq([x.used, x.conc], [{'slot:2': 1}, true]);
    click(W.document.querySelectorAll('#detail .csiklista')[0].children[1].querySelector('[data-act="npcCastNyit"]'));
    assertNoXss();
  });
});
describe('NPC varázslatainak leírása: a szabálykönyv magától betöltődik (2026-12-24)', () => {
  const KONYV = {spells: [{n: 'Mage Hand', s: 'PHB', l: 0, sc: 'conjuration', tx: 'A spectral, floating hand appears.'}, {n: "Tasha's Hideous Laughter", s: 'PHB', l: 1, k: true, tx: 'Wisdom saving throw or fall prone.'}, {n: 'Web', s: 'PHB', l: 2, k: true, tx: 'Sticky webbing.'}]};
  const npc = (extra = {}) => mk('Mágus', {kind: 'npc', cr: '3', traits: [{name: 'Spellcasting', text: 'DC 13.\nCantrips (at will): mage hand\n1st level (2 slots): Tasha’s hideous laughter, házi varázslat'}], ...extra});
  const nyit = x => { W.render(); click(`#tiles [data-cid="${x.cid}"] .t-name`); };
  const leiras = n => $(`#detail .csik[data-label="${n}"] .tx`)?.textContent || '';
  const alap = () => A('rulebook = null; szabalyToltes = null; szabalyHibaAt = 0');
  // ál-felhő: a betöltés a fogd() ígéretére vár; hivas: hányszor kérték
  const felho = async (betolt, fn) => {
    const f = makeFakeDb(), eredeti = W.Sheet.loadRulebook; let hivas = 0;
    W.__fdb = f.db; alap(); W.Sheet.loadRulebook = () => { hivas++; return betolt(); };
    A('Tar.kapcsol(window.__fdb)');
    try { await fn(() => hivas); } finally { await until(() => !A('szabalyToltes')); W.Sheet.loadRulebook = eredeti; A('Tar.kapcsol(null)'); delete W.__fdb; alap(); }
  };
  const FEGYVER = {...KONYV, items: [{n: 'Lángkard', s: 'DMG', tc: 'M', dmg: '1d8 slashing', tx: 'It deals an extra 2d6 fire damage.'}], baseItems: [], variants: []};
  // lapos játékos a harcban, a szabálykönyv nélkül még plusz gomb nélkül
  const lapos = () => {
    const [x] = add(mk('Harcos', {kind: 'pc', actions: [{name: 'Lángkard', text: 'Attack: +6 to hit. Hit: 1d8+3 slashing damage.'}]}));
    A('SHEETS')[x.c.libId] = W.Sheet.norm({name: 'Harcos', inventory: [{name: 'Lángkard', ref: 'Lángkard|DMG', equipped: true}], attacks: [{name: 'Lángkard', hit: '+6', dmg: '1d8+3 slashing', note: ''}]});
    return x;
  };
  const plusz = () => $('#tiles .atk[data-label="Lángkard"] .plusz')?.textContent || '';
  test('lapos játékos a harcban: a szabálykönyv magától betölt, és a fegyver plusz sebzése megjelenik – nyitott varázsló NPC mellett is', async () => {
    for (const npcNyitva of [false, true]) {
      let kesz; const igeret = new Promise(r => { kesz = r; });
      A('S.enc.list = []'); W.eval('selected = null');
      await felho(() => igeret, async hivas => {
        if (npcNyitva) nyit(add(npc())[0]);
        lapos(); W.render(); W.render(); eq([hivas(), plusz()], [1, ''], 'egy betöltés');
        kesz({version: 'v1', counts: {}, rb: FEGYVER});
        await until(() => plusz() === '＋2d6 🔥');
        eq(hivas(), 1);
      });
    }
  });
  test('lapos játékos: sikertelen betöltés után a rajzolás nem kéri újra azonnal', async () => {
    await felho(() => Promise.reject(new Error('nincs net')), async hivas => {
      lapos(); W.render(); await until(() => A('szabalyHibaAt') > 0 && !A('szabalyToltes'));
      W.render(); W.render(); eq([hivas(), plusz()], [1, '']);
    });
  });
  test('az NPC megnyitása egyszer tölti be; addig „Leírás betöltése…”, utána a leírás; a közben beírt HP megmarad', async () => {
    let kesz; const igeret = new Promise(r => { kesz = r; });
    await felho(() => igeret, async hivas => {
      const [x] = add(npc()); nyit(x);
      has(leiras('mage hand'), 'Leírás betöltése…'); W.render(); W.render(); eq(hivas(), 1, 'többszöri rajzolás: egy betöltés');
      const hp = $('#detail [data-f="hp"]'); hp.value = '7';
      kesz({version: 'v1', counts: {}, rb: KONYV});
      await until(() => leiras('Mage Hand').includes('spectral, floating hand'));
      ok($('#detail [data-f="hp"]') === hp && hp.value === '7', 'a mező nem rajzolódott újra');
      has(leiras("Tasha's Hideous Laughter"), 'Wisdom saving throw', 'tipográfiai aposztróffal is');
      has($(`#detail .csik[data-label="Tasha's Hideous Laughter"] summary`).textContent, 'WIS 13');
      has(leiras('házi varázslat'), 'Nincs leírás a szabálykönyvben');
      W.render(); eq(hivas(), 1);
    });
  });
  test('sikertelen betöltés: érthető üzenet, nem próbálja minden rajzolásnál; fél perc múlva újra', async () => {
    let jo = false;
    await felho(async () => { if (!jo) throw new Error('nincs net'); return {version: 'v1', counts: {}, rb: KONYV}; }, async hivas => {
      const [x] = add(npc()); nyit(x);
      await until(() => leiras('mage hand').includes('nem sikerült betölteni'));
      W.render(); W.render(); eq(hivas(), 1);
      jo = true; A('szabalyHibaAt -= 31000'); W.render();
      await until(() => leiras('Mage Hand').includes('spectral')); eq(hivas(), 2);
    });
  });
  test('betöltés közben frissített szabálykönyvet a régi betöltés nem írja felül', async () => {
    let kesz; const igeret = new Promise(r => { kesz = r; });
    await felho(() => igeret, async () => {
      const [x] = add(npc()); nyit(x);
      A(`rulebook = ${JSON.stringify({version: 'v2', counts: {}, rb: {spells: [{n: 'Mage Hand', l: 0, tx: 'Frissített szöveg.'}]}})}`);
      kesz({version: 'v1', counts: {}, rb: KONYV});
      await until(() => leiras('Mage Hand').includes('Frissített')); eq(A('rulebook.version'), 'v2');
    });
  });
  test('varázslat nélküli lénynél nem tölt; közben másik lényre váltva a látható lény frissül', async () => {
    let kesz; const igeret = new Promise(r => { kesz = r; });
    await felho(() => igeret, async hivas => {
      const [g, a, b] = [add(mk('Goblin', {actions: [{name: 'Scimitar', text: '+4 to hit. Hit: 1d6 slashing damage.'}]}))[0], add(npc())[0], add(npc({name: 'Másik', traits: [{name: 'Spellcasting', text: '2nd level (1 slot): web'}]}))[0]];
      nyit(g); eq(hivas(), 0);
      nyit(a); nyit(b); kesz({version: 'v1', counts: {}, rb: KONYV});
      await until(() => leiras('Web').includes('Sticky')); eq($('#detail .sb h2').textContent, 'Másik'); eq(hivas(), 1);
    });
  });
});
