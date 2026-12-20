// DM Screen – regressziós tesztek: NPC válasz (npc-valasz/, külön Claude-artifact). Csak kitalált nevek és mappanevek.
// Az oldal a tests/keret.js-ben NV néven töltődik (?test=1: ál-Kapu); a logika: NV.NpcLogika.
'use strict';

(() => {
  const L = () => NV.NpcLogika;
  const hosszu = n => 'x'.repeat(n);
  const BEALL = {mappak: {npc: ['NPC-k'], session: ['Összefoglalók'], felvonas: ['Felvonások'], jatekos: ['Karakterek'], regi: ['Régi']}, kapcsolok: {}};
  const fajlok = ['NPC-k/Próba Bölcs.md', 'Összefoglalók/Session 2.md', 'Összefoglalók/Session 10.md', 'Felvonások/Egy/Session 1.md', 'Karakterek/Hős.md', 'Régi/Ősi.md',
    '.obsidian/NPC-k/Rejtett.md', 'NPC-k/.titkos/Rejtett.md', 'NPC-k/kep.png', 'Egyéb/Kívül.md'];
  const fn = l => l.map(x => x.fajl);
  const PROFIL = {nev: 'Próba Bölcs', aliasok: ['Öreg'], szerep: 'SZEREP-SZÖVEG', tud: 'TUD-SZÖVEG', szemelyiseg: 'SZEMÉLYISÉG-SZÖVEG', titkok: 'TITOK-SZÖVEG', dmJegyzet: 'DMJEGYZET-SZÖVEG',
    kapcsolat: {csapat: 'gyanakvo', szoveg: 'KAPCSOLAT-SZÖVEG', jatekosok: [{nev: 'Próba Hős', viszony: 'baratsagos', szoveg: 'JÁTÉKOS-SZÖVEG'}]}, alapMennyit: 'keveset'};

describe('NPC válasz – tisztítók', () => {
    test('normProfil: ismeretlen mező ki, hosszkorlát, rossz enum → semleges, kétszer futtatva ugyanaz', () => {
      const p = L().normProfil({nev: 'A', extra: 'x', szerep: hosszu(5000), dmJegyzet: hosszu(9000), aliasok: ['a', 'a', '', 3], alapMennyit: 'rossz',
        kapcsolat: {csapat: 'rossz', szoveg: 5, jatekosok: [{nev: 'J', viszony: 'rossz'}, {nev: ''}, 'x']}});
      eq(p.extra, undefined); eq(p.szerep.length, 4000); eq(p.dmJegyzet.length, 8000); eq(p.aliasok, ['a']);
      eq([p.kapcsolat.csapat, p.alapMennyit, p.kapcsolat.szoveg, p.kapcsolat.jatekosok], ['semleges', 'amennyit', '', [{nev: 'J', viszony: 'semleges', szoveg: ''}]]);
      eq(L().normProfil(p), p); eq(L().normProfil(null).kapcsolat.csapat, 'semleges');
    });
    test('normNaplo: kártyák, kimondott, csak https webcím; kétszer futtatva ugyanaz', () => {
      const n = L().normNaplo({npcId: 'a', ido: 5, kerdes: 'k', beallitas: {mennyit: 'rossz', forras: 'net', gyors: 'igen', x: 1},
        valaszok: [{cim: 'A', mondat: 'm', forras: 'rossz', x: 1}, 1, {}, {}, {}], kimondott: 9, ujMezo: 1,
        webForrasok: [{cim: 'jó', url: 'https://pelda.hu/a'}, {cim: 'rossz', url: 'javascript:alert(1)'}, {cim: 'http', url: 'http://pelda.hu'}]});
      eq([n.ujMezo, n.kimondott, n.valaszok.length, n.valaszok[0].forras, n.beallitas.mennyit, n.beallitas.gyors, n.beallitas.forras], [undefined, null, 4, 'kitalalt', 'amennyit', false, 'net']);
      eq(n.webForrasok, [{cim: 'jó', url: 'https://pelda.hu/a'}]);
      eq(L().normNaplo(n), n); eq(L().normNaplo({kimondott: 2}).kimondott, 2);
    });
    test('normJavaslat és normBeallitas: csak ismert mezők; kétszer futtatva ugyanaz', () => {
      const j = L().normJavaslat({npcId: 'a', mezok: {tud: 'új', nev: 'tilos', szerep: '', ismeretlen: 'x'}, allapot: 'rossz'});
      eq(j.mezok, {tud: 'új'}); eq(j.allapot, 'var'); eq(L().normJavaslat(j), j);
      const b = L().normBeallitas({eleres: 'e', mappak: {npc: ['A', 'A', 'B'], ismeretlen: ['x']}, kapcsolok: {jatekos: true, regi: 'igen'}, gyors: true, titok: 'x'});
      eq([b.mappak.npc, b.mappak.ismeretlen, b.kapcsolok, b.gyors, b.titok], [['A', 'B'], undefined, {felvonas: false, jatekos: true, regi: false}, true, undefined]);
      eq(L().normBeallitas(b), b);
    });
    test('XSS-szerű szöveg a tisztítón szövegként megmarad (a kiírás textContent-tel történik)', () => {
      eq(L().normProfil({nev: XSS}).nev, XSS);
      eq(L().normNaplo({kerdes: XSS, valaszok: [{mondat: XSS}]}).valaszok[0].mondat, XSS);
    });
  });

describe('NPC válasz – séma és válasz-ellenőrzés', () => {
    const kartya = (cim, mondat = 'm') => ({cim, mondat, dmJegyzet: '', forras: 'profil'});
    test('VALASZ_SEMA: pontosan 4 válasz, a négy cím, kötelező mezők', () => {
      const s = L().VALASZ_SEMA.properties.valaszok;
      eq([s.minItems, s.maxItems], [4, 4]);
      eq(s.items.required, ['cim', 'mondat', 'dmJegyzet', 'forras']);
      eq(s.items.properties.cim.enum, ['Alapértelmezett', 'Őszinte', 'Kitérő', 'Alkut kínál']);
      eq(s.items.properties.forras.enum, ['jegyzet', 'net', 'profil', 'kitalalt']);
      eq(L().CIMEK[0], 'Alapértelmezett');
    });
    test('valaszEllenorzes: a kártyák a CIMEK sorrendjében; Alapértelmezett nélkül hiba', () => {
      const k = c => ({cim: c, mondat: 'm ' + c, dmJegyzet: '', forras: 'profil'});
      const f = L().valaszEllenorzes({valaszok: ['Alkut kínál', 'Kitérő', 'Őszinte', 'Alapértelmezett'].map(k)});
      eq(f.valaszok.map(v => v.cim), ['Alapértelmezett', 'Őszinte', 'Kitérő', 'Alkut kínál']);
      const h = L().valaszEllenorzes({valaszok: ['Őszinte', 'Kitérő', 'Alkut kínál'].map(k)});
      eq(h.ok, false); has(h.hiba, 'Alapértelmezett');
    });
    test('valaszEllenorzes: 3–4 érvényes kártya, különben érthető hiba', () => {
      const negy = ['Alapértelmezett', 'Őszinte', 'Kitérő', 'Alkut kínál'].map(c => kartya(c));
      eq(L().valaszEllenorzes({valaszok: negy}).valaszok.length, 4);
      eq(L().valaszEllenorzes(JSON.stringify({valaszok: negy.slice(0, 3)})).ok, true);
      eq(L().valaszEllenorzes('```json\n' + JSON.stringify({valaszok: negy}) + '\n```').ok, true);
      const ures = L().valaszEllenorzes({valaszok: [negy[0], negy[1], kartya('Kitérő', '  ')]});
      eq(ures.ok, false); has(ures.hiba, '3');
      has(L().valaszEllenorzes('nem json').hiba, 'JSON');
      has(L().valaszEllenorzes({}).hiba, 'valaszok');
      eq(L().valaszEllenorzes({valaszok: [kartya('', 'a'), kartya('', 'b'), kartya('', 'c')]}).valaszok.map(v => v.cim), ['Alapértelmezett', 'Őszinte', 'Kitérő']);
    });
  });

describe('NPC válasz – kontextus és kérések', () => {
    const naplo = n => Array.from({length: n}, (_, i) => ({ido: i + 1, kerdes: 'KÉRDÉS' + (i + 1) + hosszu(400), kimondott: 0, valaszok: [{cim: 'Alapértelmezett', mondat: 'MONDAT' + (i + 1) + hosszu(400)}]}));
    test('a rendszerszöveg magyar, az Alapértelmezett és a csúszka szabálya benne van, a profil is', () => {
      const k = L().kontextus(PROFIL, [], [], '');
      for (const s of ['Alapértelmezett', 'Őszinte', 'Kitérő', 'Alkut kínál', 'Magyarul', 'mind a négy válaszra', 'SZEREP-SZÖVEG', 'TITOK-SZÖVEG', 'DMJEGYZET-SZÖVEG', 'KAPCSOLAT-SZÖVEG', 'JÁTÉKOS-SZÖVEG', 'gyanakvó']) has(k, s);
      has(k, 'a leginkább illik hozzá');
    });
    test('előzmények: az utolsó 8 kimondott válasz 300 karakterre vágva, és az utolsó 2 kérdés', () => {
      const k = L().kontextus(PROFIL, naplo(12), [], '');
      hasNot(k, 'MONDAT4'); has(k, 'MONDAT5'); has(k, 'MONDAT12');
      eq((k.match(/Amit mondott:/g) || []).length, 8);
      hasNot(k, hosszu(301));
      const friss = k.split('=== A LEGUTÓBBI KÉRDÉSEK ===')[1];
      has(friss, 'KÉRDÉS12'); has(friss, 'KÉRDÉS11'); hasNot(friss, 'KÉRDÉS10');
      eq(L().KORLAT, {kimondott: 8, friss: 2, jegyzet: 10000, jatekos: 1500, web: 2000, mezo: 4000, dmJegyzet: 8000, idezet: 300});
    });
    test('jegyzetrészlet és webes összefoglaló kerül be (2000-re vágva), az összevetési szabály mindig ott van', () => {
      const k = L().kontextus(PROFIL, [], [{fajl: 'Összefoglalók/Session 2.md', szoveg: 'RÉSZLET-SZÖVEG'}], 'Q'.repeat(2500));
      has(k, 'Összefoglalók/Session 2.md'); has(k, 'RÉSZLET-SZÖVEG'); has(k, 'a kampányjegyzet az erősebb'); has(k, 'nagyobb súllyal'); has(k, 'a jegyzet a mérvadó'); has(k, 'dmJegyzet');
      eq((k.match(/Q/g) || []).length, 2000);
      hasNot(L().kontextus(PROFIL, [], [], ''), 'WEBES LORE-ÖSSZEFOGLALÓ');
    });
    test('kerdesUzenet: a csúszka és a kapcsolat mind a négy válaszra szól; az érték benne van', () => {
      const u = L().kerdesUzenet('Mi történt?', 'Próba Hős', {mennyit: 'keveset', kapcsolat: 'ellenseges'});
      for (const s of ['Mi történt?', 'Próba Hős', 'keveset', 'ellenséges', '4 válasz']) has(u, s);
      has(L().kerdesUzenet('k', 'j', {mennyit: 'rossz'}), 'amennyit');
    });
    test('netesTemaUzenet: általános témát kér, kampányadat nélkül; a séma egy „tema” mező', () => {
      const u = L().netesTemaUzenet('Mit tud Próba Bölcs a sárkányokról?');
      has(u, 'ÁLTALÁNOS'); has(u, 'Mit tud Próba Bölcs');
      eq(L().TEMA_SEMA.required, ['tema']);
    });
    test('webUzenet: csak a téma, profil-, napló- és jegyzetszöveg nem', () => {
      const tema = 'Bahamut papsága';
      const u = L().webUzenet(tema);
      has(u, tema);
      for (const s of ['SZEREP-SZÖVEG', 'SZEMÉLYISÉG-SZÖVEG', 'TUD-SZÖVEG', 'TITOK-SZÖVEG', 'DMJEGYZET-SZÖVEG', 'KAPCSOLAT-SZÖVEG', 'JÁTÉKOS-SZÖVEG', 'Próba Bölcs', 'RÉSZLET-SZÖVEG', 'MONDAT']) hasNot(u, s);
      eq(L().webUzenet(hosszu(500)).match(/x+/)[0].length, 200);
    });
    test('profilJavaslatUzenet és JAVASLAT_SEMA; a javaslat-ellenőrzés csak a módosítható mezőket engedi', () => {
      const u = L().profilJavaslatUzenet(PROFIL, {kerdezo: 'Próba Hős', kerdes: 'KÉRDÉS-A', valaszok: [{mondat: 'MONDAT-A'}], kimondott: 0});
      for (const s of ['KÉRDÉS-A', 'MONDAT-A', 'Próba Hős', 'SZEREP-SZÖVEG', 'Módosítható mezők']) has(u, s);
      eq(L().JAVASLAT_SEMA.properties.javaslatok.items.required, ['mezo', 'uj', 'indok']);
      const e = L().javaslatEllenorzes({javaslatok: [{mezo: 'tud', uj: 'új tudás', indok: 'i'}, {mezo: 'nev', uj: 'tilos', indok: ''}, {mezo: 'akar', uj: '', indok: ''}]});
      eq(e.mezok, {tud: 'új tudás'}); eq(L().javaslatEllenorzes('rossz').ok, false);
    });
  });

describe('NPC válasz – modell', () => {
    test('kerdesBeallitas: alapból default szint, gyors módban Haiku; a webes hívás webSearch-ös', () => {
      eq(L().kerdesBeallitas({gyors: false}), {modelTier: 'default'});
      eq(L().kerdesBeallitas(), {modelTier: 'default'});
      eq(L().kerdesBeallitas({gyors: true}), {model: 'claude-haiku-5-5'});
      eq(L().webBeallitas({gyors: true}), {model: 'claude-haiku-5-5', webSearch: true});
      eq(L().webBeallitas({}), {modelTier: 'default', webSearch: true});
    });
  });

describe('NPC válasz – jegyzetszűrés', () => {
    test('jegyzetForrasok: ponttal kezdődő mappa, kép és ismeretlen hely mindig ki; kapcsolós mappák alapból ki', () => {
      eq(fn(L().jegyzetForrasok(fajlok, BEALL)), ['NPC-k/Próba Bölcs.md', 'Összefoglalók/Session 2.md', 'Összefoglalók/Session 10.md']);
      const mind = {...BEALL, kapcsolok: {felvonas: true, jatekos: true, regi: true}};
      const l = L().jegyzetForrasok(fajlok, mind);
      eq(fn(l), ['NPC-k/Próba Bölcs.md', 'Összefoglalók/Session 2.md', 'Összefoglalók/Session 10.md', 'Felvonások/Egy/Session 1.md', 'Karakterek/Hős.md', 'Régi/Ősi.md']);
      eq(l.map(x => x.tipus), ['npc', 'session', 'session', 'felvonas', 'jatekos', 'regi']);
      eq(fn(L().jegyzetForrasok(fajlok, {...BEALL, kapcsolok: {jatekos: true}})).includes('Karakterek/Hős.md'), true);
    });
    test('jegyzetForrasok: a mappaneveket a beállítás adja (üres beállításnál semmi sem jön)', () => {
      eq(L().jegyzetForrasok(fajlok, {}), []);
      eq(fn(L().jegyzetForrasok(['Más/Egy.md', 'Más/.rejtett/Ketto.md'], {mappak: {npc: ['Más']}})), ['Más/Egy.md']);
    });
    test('sajatJegyzet: név vagy alias a fájlnév; frontmatterAliasok: lista és felsorolás', () => {
      const l = L().jegyzetForrasok(fajlok, BEALL);
      eq(fn(L().sajatJegyzet(l, ['próba bölcs'])), ['NPC-k/Próba Bölcs.md']);
      eq(fn(L().sajatJegyzet([{fajl: 'NPC-k/Öreg.md'}, {fajl: 'NPC-k/Más.md'}], ['Próba Bölcs', 'öreg'])), ['NPC-k/Öreg.md']);
      eq(L().frontmatterAliasok('---\naliases: [Öreg, "Bölcs Úr"]\ntags: x\n---\nszöveg'), ['Öreg', 'Bölcs Úr']);
      eq(L().frontmatterAliasok('---\naliases:\n  - Öreg\n  - Mester\ntags: x\n---\n'), ['Öreg', 'Mester']);
      eq(L().frontmatterAliasok('nincs frontmatter'), []);
    });
    test('jegyzetForrasok: a „.” szegmens (./mappa/fajl.md) nem számít ponttal kezdődő mappának', () => {
      eq(fn(L().jegyzetForrasok(['./NPC-k/Egy.md', './.rejtett/Ketto.md', 'NPC-k/./Harom.md'], BEALL)), ['./NPC-k/Egy.md', 'NPC-k/./Harom.md']);
    });
    test('sessionSorrend: a legújabb elöl (természetes számsorrend)', () => {
      eq(L().sessionSorrend(['S 2.md', 'S 10.md', 'S 1.md']), ['S 10.md', 'S 2.md', 'S 1.md']);
      eq(fn(L().sessionSorrend([{fajl: 'S 9.md'}, {fajl: 'S 11.md'}])), ['S 11.md', 'S 9.md']);
    });
    test('reszletKivagas: szóeleji, kis- és nagybetű nélküli, ragozott, [[…]], rövid alias csak teljes szóra', () => {
      const sz = 'Első bekezdés semmiről.\n\nPRÓBA-BÖLCS bekezdés: Próba Bölcsnek szólt.\n\nA [[Próba Bölcs|az öreg]] jött.\n\nMás: Ér a patak, érkezett valaki.\n\nVége.';
      const r = L().reszletKivagas(sz, ['Próba Bölcs'], 4000);
      eq(r.length, 2); has(r[0], 'Próba Bölcsnek'); has(r[1], '[[Próba Bölcs|az öreg]]');
      eq(L().reszletKivagas('A [[Próba Bölcs]] ott volt.', ['Próba Bölcs'], 100).length, 1);
      eq(L().reszletKivagas('Próba bölcsessége nagy.', ['bölcs'], 100).length, 1, 'szóelejétől bárhol a szóban nem, de a szó eleje igen');
      eq(L().reszletKivagas('Egy ér a völgyben.\n\nÉrkezett valaki.\n\nA [[Ér]] folyik.', ['Ér'], 100), ['Egy ér a völgyben.', 'A [[Ér]] folyik.']);
      eq(L().reszletKivagas('A vén bölcs szólt.', ['Nem Ő'], 100), []);
      eq(L().reszletKivagas('---\naliases: [Öreg]\n---\nÖreg ott állt.\n\nMás.', ['Öreg'], 100), ['Öreg ott állt.']);
      eq(L().reszletKivagas('Öreg ' + hosszu(500), ['Öreg'], 50)[0].length, 50);
    });
    test('reszletKivagas: a végi a / e megnyúlik (Kata → Katának, Katával), a legfeljebb 4 betűs név nem talál hosszabb szóra', () => {
      const r = (sz, ...n) => L().reszletKivagas(sz, n, 100).length;
      eq([r('Katának szólt.', 'Próba Kata', 'Kata'), r('Katával ment.', 'Próba Kata', 'Kata'), r('Milének adta.', 'Mile'), r('Kati volt.', 'Mile')], [1, 1, 1, 0]);
      eq([r('Katának szólt.', 'Kata'), r('Katával ment.', 'Kata'), r('Kata ment.', 'Kata'), r('Kata-nak szólt.', 'Kata'), r('Katalin ment.', 'Kata')], [1, 1, 1, 1, 0]);
      eq([r('Az Anatómia tárgy.', 'Ana'), r('Anának szólt.', 'Ana'), r('Anáról szólt.', 'Ana')], [0, 1, 1]);
      eq([r('Az öregember jött.', 'Öreg'), r('Öregnek szólt.', 'Öreg'), r('Az Öreg jött.', 'Öreg')], [0, 1, 1]);
      eq(r('Katalinnak szólt.', 'Katal'), 1, 'az 5 betűs név szóeleji');
    });
    test('reszletValogatas: összesen legfeljebb a korlát, a kivett elemek nélkül; játékoskarakterből fájlonként 1500', () => {
      const r = [{id: 'a', fajl: 'a.md', tipus: 'session', szoveg: hosszu(6000)}, {id: 'b', fajl: 'b.md', tipus: 'session', szoveg: hosszu(6000)}, {id: 'c', fajl: 'c.md', tipus: 'session', szoveg: 'vége'}];
      const v = L().reszletValogatas(r, undefined, []);
      eq(v.reduce((s, x) => s + x.szoveg.length, 0), 10000); eq(v.map(x => x.id), ['a', 'b']);
      eq(L().reszletValogatas(r, undefined, ['a']).map(x => x.id), ['b', 'c']);
      eq(L().reszletValogatas(r, 100, []).map(x => x.szoveg.length), [100]);
      const j = L().reszletValogatas([{id: 'j1', fajl: 'j.md', tipus: 'jatekos', szoveg: hosszu(1000)}, {id: 'j2', fajl: 'j.md', tipus: 'jatekos', szoveg: hosszu(1000)}, {id: 'j3', fajl: 'k.md', tipus: 'jatekos', szoveg: hosszu(1000)}], undefined, []);
      eq(j.map(x => x.szoveg.length), [1000, 500, 1000]);
    });
  });

describe('NPC válasz – ál-Kapu (?test=1)', () => {
    test('az oldal ál-Kapuval indul, a tájékoztató rejtve, az app látszik', () => {
      ok(NV.Kapu && NV.Kapu.teszt === true, 'nincs ál-Kapu');
      eq(NV.document.getElementById('tajekoztato').hidden, true); eq(NV.document.getElementById('app').hidden, false);
    });
    test('sample és sample.json: előre megírt válasz, és naplózza, mit kapott', async () => {
      const K = NV.Kapu, L1 = L(); K.naplo.length = 0;
      const j = await K.sample.json('üzenet-1', L1.VALASZ_SEMA, L1.kerdesBeallitas({gyors: true}));
      eq(j.valaszok.length, 4); eq(j.valaszok[0].cim, 'Alapértelmezett'); eq(L1.valaszEllenorzes(j).ok, true);
      eq((await K.sample('üzenet-2', L1.webBeallitas({}))).length > 0, true);
      eq(K.naplo.map(n => n.tipus), ['json', 'sample']);
      eq([K.naplo[0].uzenet, K.naplo[0].opciok, K.naplo[1].opciok], ['üzenet-1', {model: 'claude-haiku-5-5'}, {modelTier: 'default', webSearch: true}]);
      eq((await K.sample.json('x', L1.TEMA_SEMA)).tema.length > 0, true);
      K.elore.json = () => ({valaszok: []}); eq((await K.sample.json('x', L1.VALASZ_SEMA)).valaszok, []); delete K.elore.json;
    });
    test('ál-db: doc és collection, set / update / where / orderBy, memóriában, betöltéskor nincs írás', async () => {
      const K = NV.Kapu; const db = K.db;
      eq(K.irasok, [], 'az indulás nem írt');
      eq((await db.doc('npc/p1').get()).exists, false);
      await db.doc('npc/p1').set({nev: 'Próba Bölcs', szint: 2, kapcsolat: {csapat: 'semleges'}});
      await db.collection('npc').doc('p2').set({nev: 'Próba Őr', szint: 1});
      await db.doc('npc/p1').update({szint: 3, 'kapcsolat.csapat': 'baratsagos'});
      const p1 = (await db.doc('npc/p1').get()).data();
      eq([p1.szint, p1.kapcsolat.csapat], [3, 'baratsagos']);
      eq((await db.collection('npc').orderBy('szint', 'asc').get()).map(x => x.id), ['p2', 'p1']);
      eq((await db.collection('npc').orderBy('szint', 'desc').get()).map(x => x.id), ['p1', 'p2']);
      eq((await db.collection('npc').where('nev', '==', 'Próba Őr').get()).map(x => x.id), ['p2']);
      eq((await db.collection('naplo').get()), []);
      let hiba = ''; try { await db.doc('npc/nincs').update({a: 1}); } catch (e) { hiba = e.message; } has(hiba, 'nincs ilyen');
      delete K.tar['npc/p1']; delete K.tar['npc/p2']; K.irasok.length = 0;
    });
  });

describe('NPC válasz – elszigeteltség', () => {
    const szoveg = async f => (await fetch('../npc-valasz/' + f, {cache: 'no-store'})).text();
    const kod = async f => (await szoveg(f)).replace(/^\s*\/\/.*$/gm, '');
    test('nincs közös DM Screen-modul, localStorage, beégetett útvonal vagy ES-modul', async () => {
      const html = await szoveg('index.html');
      eq([...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m => m[1]), ['logika.js', 'felulet.js']);
      hasNot(html, 'type="module"');
      for (const f of ['logika.js', 'felulet.js', 'index.html']) {
        const t = await szoveg(f);
        for (const tilos of ['localStorage', 'Bongeszotar', 'sessionStorage', ':\\', 'kozos.js', 'szerzodes.js', 'sheet.js', 'firebase', 'modul(']) hasNot(t, tilos, f);
        eq(/^\s*(import|export)\s/m.test(t), false, f + ': ES-modul');
      }
      eq(NV.eval('typeof Bongeszotar + typeof Sheet + typeof Szerzodes'), 'undefinedundefinedundefined');
    });
    test('a logika nem nyúl a DOM-hoz és a claude-hoz', async () => {
      const t = await kod('logika.js');
      eq([...t.matchAll(/\bdocument\b|\bwindow\.(?!NpcLogika)|\bclaude\b(?!-)|innerHTML|querySelector|\.use\(/g)].map(m => m[0]), []);
    });
    test('a felület szövegét textContent-tel írja (nincs innerHTML), és csak a Kapun át hívja a platformot', async () => {
      const t = await kod('felulet.js');
      hasNot(t, 'innerHTML'); hasNot(t, 'insertAdjacentHTML'); hasNot(t, 'outerHTML');
      eq([...t.matchAll(/\bclaude\b/g)].length, 1, 'a claude csak egy helyen (a valódi Kapu bekötésénél) szerepel');
    });
    test('Claude és ?test=1 nélkül csak a tájékoztató látszik', async () => {
      const f = frame('npcclaudenelkul', '../npc-valasz/index.html', 400, 200);
      try {
        await new Promise(r => f.onload = r);
        const d = f.contentWindow.document;
        eq(d.getElementById('tajekoztato').hidden, false); eq(d.getElementById('app').hidden, true);
        eq(f.contentWindow.Kapu, null);
        has(d.getElementById('tajekoztato').textContent, 'Claude desktop');
      } finally { f.remove(); }
    });
  });
})();
