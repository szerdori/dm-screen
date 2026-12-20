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

describe('NPC válasz – egyetlen bemenet, streaming, témaellenőrzés', () => {
    test('valaszBemenet: egy stringben az utasítás, a profil, az előzmény, a jegyzet, a web, a kérdés és a kimenet formája', () => {
      const b = L().valaszBemenet(PROFIL, [], [{fajl: 'Session 2.md', szoveg: 'RÉSZLET-SZÖVEG'}], 'WEB-ÖSSZEFOGLALÓ', 'MIT-KÉRDEZ?', 'Próba Hős', {mennyit: 'sokat', kapcsolat: 'szovetseges'});
      eq(typeof b, 'string');
      for (const s of ['Alapértelmezett', 'SZEREP-SZÖVEG', 'RÉSZLET-SZÖVEG', 'WEB-ÖSSZEFOGLALÓ', 'MIT-KÉRDEZ?', 'Próba Hős', 'sokat', 'szövetséges', 'KIMENET FORMÁJA', 'PONTOSAN 4 sor', '"cim"', '"forras"']) has(b, s);
      ok(b.indexOf('AZ NPC PROFILJA') < b.indexOf('MIT-KÉRDEZ?') && b.indexOf('MIT-KÉRDEZ?') < b.indexOf('KIMENET FORMÁJA'), 'sorrend');
      eq(L().bemenetMeret('aé'), 3);
    });
    test('a netes téma és a profiljavaslat kérése pontosan leírja a kért JSON alakot', () => {
      has(L().netesTemaUzenet('k'), '{"tema":'); has(L().profilJavaslatUzenet(PROFIL, {valaszok: [], sajatSzoveg: 's'}), '{"javaslatok":[');
    });
    test('sorokVagas és kartyaSorbol: soronként egy JSON, a darabolt sor összeáll; kódkerítés, hibás és üres mondatú sor kimarad', () => {
      const sor = JSON.stringify({cim: 'Őszinte', mondat: 'Kész mondat.', dmJegyzet: 'j', forras: 'jegyzet'});
      let v = L().sorokVagas('', sor.slice(0, 30)); eq(v, {sorok: [], maradek: sor.slice(0, 30)});
      v = L().sorokVagas(v.maradek, sor.slice(30) + '\n\n{"x"'); eq(v.sorok, [sor]); eq(v.maradek, '{"x"');
      eq(L().kartyaSorbol(sor + ',').mondat, 'Kész mondat.'); eq(L().kartyaSorbol(sor).forras, 'jegyzet');
      for (const rossz of ['```json', '[', '{"cim":"A"', 'szöveg', '{"cim":"A","mondat":"  "}', '', null]) eq(L().kartyaSorbol(rossz), null, String(rossz));
    });
    test('temaFigyelmeztetes: az NPC neve, aliasa és a játékosok neve jelez, az általános téma nem; ragozva is', () => {
      eq(L().temaFigyelmeztetes('Bahamut papsága', PROFIL), []);
      eq(L().temaFigyelmeztetes('Mit tud Próba Bölcs a sárkányokról', PROFIL), ['Próba Bölcs']);
      eq(L().temaFigyelmeztetes('az Öreg története', PROFIL), ['Öreg']);
      eq(L().temaFigyelmeztetes('Próba Hősnek szóló jóslat', PROFIL), ['Próba Hős']);
      eq(L().temaFigyelmeztetes('Más Név legendája', PROFIL, ['Más Név']), ['Más Név']);
      eq(L().temaFigyelmeztetes('', PROFIL), []);
    });
    test('a kimondott mondat az átírt saját szöveg, ha van; az előzményben és a javaslat kérésében is', () => {
      const n = {ido: 1, kerdes: 'K', kimondott: 0, sajatSzoveg: 'ÁTÍRT-MONDAT', valaszok: [{cim: 'Alapértelmezett', mondat: 'EREDETI-MONDAT'}]};
      const k = L().kontextus(PROFIL, [n], [], '');
      has(k, 'ÁTÍRT-MONDAT'); hasNot(k, 'EREDETI-MONDAT');
      has(L().profilJavaslatUzenet(PROFIL, n), 'ÁTÍRT-MONDAT');
      has(L().kontextus(PROFIL, [{...n, sajatSzoveg: ''}], [], ''), 'EREDETI-MONDAT');
    });
    test('profilAlkalmaz: csak a megadott, módosítható mezők változnak, tisztítva', () => {
      const p = L().profilAlkalmaz(PROFIL, {tud: 'ÚJ', nev: 'Tilos', ismeretlen: 'x'});
      eq([p.tud, p.nev, p.szerep, p.ismeretlen], ['ÚJ', 'Próba Bölcs', 'SZEREP-SZÖVEG', undefined]);
    });
    test('reszletekEpites: saját jegyzet egészben, session a névvel és a legújabb elöl, más NPC jegyzete nem; kézi egészben', () => {
      const f = [
        {fajl: 'NPC-k/Más Szereplő.md', tipus: 'npc', szoveg: 'MÁS-NPC Próba Bölcs említve.'},
        {fajl: 'Összefoglalók/Session 2.md', tipus: 'session', szoveg: 'Semmi.\n\nPróba Bölcs jött: ÖSSZEFOGLALÓ-KETTŐ.'},
        {fajl: 'NPC-k/Próba Bölcs.md', tipus: 'npc', szoveg: '---\naliases: [Öreg]\n---\nSAJÁT-JEGYZET.'},
        {fajl: 'Összefoglalók/Session 10.md', tipus: 'session', szoveg: 'Az Öreg ment: ÖSSZEFOGLALÓ-TÍZ.\n\nMás.'},
        {fajl: 'Beillesztett: x', tipus: 'kezi', szoveg: 'KÉZI-SZÖVEG név nélkül.'}];
      const r = L().reszletekEpites(f, ['Próba Bölcs', 'Öreg']);
      eq(r.map(x => x.fajl), ['NPC-k/Próba Bölcs.md', 'Összefoglalók/Session 10.md', 'Összefoglalók/Session 2.md', 'Beillesztett: x']);
      eq(r[0].szoveg, 'SAJÁT-JEGYZET.'); has(r[1].szoveg, 'ÖSSZEFOGLALÓ-TÍZ'); eq(r.map(x => x.id)[0], 'NPC-k/Próba Bölcs.md#0');
      eq(L().reszletekEpites([{fajl: 'x', tipus: 'rossz', szoveg: 'a'}, null, {fajl: 'y.md'}], ['a']), []);
    });
  });

describe('NPC válasz – ál-Kapu (?test=1)', () => {
    test('az oldal ál-Kapuval indul, a tájékoztató rejtve, az app látszik', () => {
      ok(NV.Kapu && NV.Kapu.teszt === true, 'nincs ál-Kapu');
      eq(NV.document.getElementById('tajekoztato').hidden, true); eq(NV.document.getElementById('app').hidden, false);
    });
    test('sample és sample.json: a valódi API alakja ({text, truncated, sources?}, limits), előre megírt válasz, naplózva', async () => {
      const K = NV.NpcFelulet.alKapu(), L1 = L(); const tartalom = [];
      const r = await K.sample('üzenet-1', {...L1.kerdesBeallitas({gyors: true}), onText: x => tartalom.push(x)});
      eq([typeof r.text, r.truncated, r.sources], ['string', false, undefined]);
      eq(r.text.split('\n').map(s => L1.kartyaSorbol(s).cim), ['Alapértelmezett', 'Őszinte', 'Kitérő', 'Alkut kínál']);
      eq(tartalom.length > 4, true); eq(tartalom.at(-1).text, r.text); eq(tartalom.map(x => x.delta).join(''), r.text);
      const w = await K.sample('üzenet-2', L1.webBeallitas({})); eq(w.sources, [{url: 'https://pelda.hu/lore', title: 'Próba forrás'}]);
      eq((await K.sample.json('mi a keresési témát', {modelTier: 'quick'})).tema.length > 0, true);
      eq((await K.sample.limits()).webSearch, true);
      eq(K.naplo.map(n => n.tipus), ['sample', 'sample', 'json']);
      eq([K.naplo[0].input, K.naplo[0].opts.model, K.naplo[1].opts, K.naplo[2].opts], ['üzenet-1', 'claude-haiku-5-5', {modelTier: 'default', webSearch: true}, {modelTier: 'quick'}]);
    });
    test('hibakódok: a megadott objektummal utasít el, a megszakítás is; a lassú hívás a signalra vár', async () => {
      const K = NV.NpcFelulet.alKapu();
      for (const kod of ['not_granted', 'rate_limited', 'invalid_json', 'cancelled']) {
        K.elore.hiba = {code: kod, message: 'm'}; let e = null;
        try { await K.sample('x'); } catch (x) { e = x; }
        eq(e && e.code, kod);
        e = null; try { await K.sample.json('x'); } catch (x) { e = x; } eq(e && e.code, kod);
      }
      delete K.elore.hiba; K.elore.lassu = true;
      const ac = new AbortController(); const p = K.sample('x', {signal: ac.signal}); ac.abort();
      let e2 = null; try { await p; } catch (x) { e2 = x; } eq(e2.code, 'cancelled');
    });
    test('ál-db: snapshot ({exists, data(), docs, size, empty}), befagyasztott adat, set / update / delete / where / orderBy / limit, útvonal-ellenőrzés', async () => {
      const K = NV.NpcFelulet.alKapu(); const db = K.db;
      eq(K.irasok, [], 'az indulás nem írt');
      const s0 = await db.doc('npc/p1').get(); eq([s0.exists, s0.data(), s0.id], [false, undefined, 'p1']);
      await db.doc('npc/p1').set({nev: 'Próba Bölcs', szint: 2, kapcsolat: {csapat: 'semleges'}});
      await db.collection('npc').doc('p2').set({nev: 'Próba Őr', szint: 1});
      await db.doc('npc/p1').update({szint: 3, 'kapcsolat.csapat': 'baratsagos'});
      const s1 = await db.doc('npc/p1').get(); const p1 = s1.data();
      eq([s1.exists, p1.szint, p1.kapcsolat.csapat], [true, 3, 'baratsagos']);
      eq(Object.isFrozen(p1) && Object.isFrozen(p1.kapcsolat), true, 'a snapshot adata befagyasztott');
      const q = await db.collection('npc').orderBy('szint', 'asc').get();
      eq([q.size, q.empty, q.docs.map(x => x.id)], [2, false, ['p2', 'p1']]);
      eq((await db.collection('npc').orderBy('szint', 'desc').get()).docs.map(x => x.id), ['p1', 'p2']);
      eq((await db.collection('npc').where('nev', '==', 'Próba Őr').get()).docs.map(x => x.id), ['p2']);
      eq((await db.collection('npc').orderBy('szint', 'desc').limit(1).get()).docs.map(x => x.id), ['p1']);
      eq((await db.collection('naplo').get()).empty, true);
      let hiba = ''; try { await db.doc('npc/nincs').update({a: 1}); } catch (e) { hiba = e.code; } eq(hiba, 'invalid_argument');
      await db.doc('npc/p2').delete(); eq((await db.doc('npc/p2').get()).exists, false);
      for (const rossz of ['npc', 'npc/a/b', 'npc/rossz hely']) { let t = null; try { db.doc(rossz); } catch (e) { t = e; } ok(t && t.name === 'TypeError', rossz); }
      let t2 = null; try { db.collection('npc/a'); } catch (e) { t2 = e; } ok(t2 && t2.name === 'TypeError');
      eq(K.irasok, ['set npc/p1', 'set npc/p2', 'update npc/p1', 'delete npc/p2']);
    });
  });

describe('NPC válasz – felület (ál-Kapuval)', () => {
    const F = () => NV.NpcFelulet, ND = () => NV.document, nS = () => F().allapot();
    const q = id => ND().getElementById(id);
    const nq = s => ND().querySelector(s), nqa = s => [...ND().querySelectorAll(s)];
    const nclick = el => { if (typeof el === 'string') { const s = el; el = nq(s); ok(el, 'nincs elem: ' + s); } el.dispatchEvent(new NV.MouseEvent('click', {bubbles: true})); };
    const nset = (el, v, evt = 'input') => { if (typeof el === 'string') { const s = el; el = nq(s); ok(el, 'nincs elem: ' + s); } el.value = v; el.dispatchEvent(new NV.Event(evt, {bubbles: true})); };
    const nbe = (el, be = true) => { if (typeof el === 'string') el = nq(el); el.checked = be; el.dispatchEvent(new NV.Event('change', {bubbles: true})); };
    const forras = f => nbe('#forras-' + f);
    const KEZDO = {mappak: {npc: ['NPC-k'], session: ['Összefoglalók'], felvonas: [], jatekos: [], regi: []}, kapcsolok: {}};
    const NAPLO_ELOZO = {npcId: 'n1', ido: 5, kerdes: 'RÉGI-KÉRDÉS-A', kimondott: 0, valaszok: [{cim: 'Alapértelmezett', mondat: 'RÉGI-MONDAT-A', dmJegyzet: '', forras: 'profil'}]};
    const seed = (k, extra = {}) => { k.tar['npc/n1'] = {...PROFIL, ...extra}; };
    async function nIndit(opt = {}, elokeszit = null, futOpt = {}) {
      const k = F().alKapu(opt); if (elokeszit) elokeszit(k);
      F().indit(k, {ujraKeses: 1, ...futOpt});
      await until(() => nS().betoltes !== 'var' && (!k.sample || nS().limit), 3000, 'az oldal betöltése');
      return k;
    }
    const kerdez = async (k, kerdes = 'Mit tudsz a toronyról?', id = 'n1') => {
      nset('#npcValaszto', id, 'change'); nset('#kerdes', kerdes); await until(() => nS().npcId === id);
    };
    const kesz = k => until(() => !nS().fut, 4000, 'a futás vége');
    const hivasok = (k, tipus, szuro = () => true) => k.naplo.filter(n => n.tipus === tipus && szuro(n));
    const valaszHivas = k => hivasok(k, 'sample', n => !n.opts.webSearch);
    const naploDokik = k => Object.keys(k.tar).filter(x => x.startsWith('naplo/'));
    const fakeFile = (rel, szoveg) => ({webkitRelativePath: 'Gyoker/' + rel, name: rel.split('/').pop(), text: async () => szoveg});

    test('betöltéskor nincs írás (sem kezdő adat); az NPC megjelenik a választóban; üres adattárnál is', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['naplo/a'] = NAPLO_ELOZO; });
      eq(k.irasok, []); eq(nS().betoltes, 'kesz');
      eq(nqa('#npcValaszto option').map(o => o.textContent), ['— válassz NPC-t —', 'Próba Bölcs']);
      const k2 = await nIndit(); eq(k2.irasok, []); eq(k2.tar, {});
      has(q('npcValaszto').options[0].textContent, 'még nincs NPC');
    });
    test('betöltési időkorlát: ha az adattár nem válaszol, jelzi, nem tölt újra és nem ír', async () => {
      const k = await nIndit({}, k => { k.elore.dbLassu = true; }, {idokorlat: 40});
      eq(nS().betoltes, 'ido'); eq(q('betoltesSor').hidden, false); has(q('betoltesSor').textContent, 'lassan'); eq(k.irasok, []);
    });
    test('Claude vagy adattár nélkül is kirajzol, a funkciók rejtve / tiltva', async () => {
      await nIndit({sample: false, db: false});
      eq(q('app').hidden, false); eq(q('kuldGomb').disabled, true); eq(q('npcUjGomb').disabled, true); eq(nS().betoltes, 'nincs'); has(q('betoltesSor').textContent, 'nem érhető el');
    });
    test('📓 mód: 4 kártya (az első az Alapértelmezett), nincs webes hívás, a napló dokumentum mentve, a bemenet a profilt és a kérdést tartalmazza', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['naplo/a'] = NAPLO_ELOZO; });
      await kerdez(k, 'KÉRDÉS-SZÖVEG'); nset('#kerdezo', 'Próba Hős');
      nclick('#kuldGomb'); await kesz(k);
      eq(nqa('#eredmeny .kartya header strong').map(e => e.textContent), ['Alapértelmezett', 'Őszinte', 'Kitérő', 'Alkut kínál']);
      eq(hivasok(k, 'sample', n => n.opts.webSearch).length, 0); eq(k.naplo.length, 1);
      const b = k.naplo[0].input;
      for (const s of ['SZEREP-SZÖVEG', 'TITOK-SZÖVEG', 'KÉRDÉS-SZÖVEG', 'Próba Hős', 'RÉGI-MONDAT-A']) has(b, s);
      eq(k.naplo[0].opts.modelTier, 'default'); eq(typeof k.naplo[0].opts.onText, 'function'); ok(k.naplo[0].opts.signal instanceof NV.AbortSignal, 'új signal');
      const d = naploDokik(k).filter(x => x !== 'naplo/a'); eq(d.length, 1);
      const n = k.tar[d[0]]; eq([n.npcId, n.kerdes, n.kerdezo, n.valaszok.length, n.kimondott, n.beallitas.forras], ['n1', 'KÉRDÉS-SZÖVEG', 'Próba Hős', 4, null, 'jegyzet']);
      eq(nS().kartyak.map(x => x.cim)[0], 'Alapértelmezett');
    });
    test('a kártyák streamelve, egyenként jelennek meg (a sor kész, amint lezárult)', async () => {
      const figyelt = [];
      const k = await nIndit({}, k => {
        seed(k); const eredeti = k.sample;
        k.sample = Object.assign((input, opts) => eredeti(input, {...opts, onText: x => { opts.onText(x); figyelt.push(nS().kartyak.length); }}), {json: eredeti.json, limits: eredeti.limits});
      });
      await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      eq(figyelt.includes(1) && figyelt.includes(2) && figyelt.includes(3), true, JSON.stringify(figyelt)); eq(figyelt.at(-1), 3); eq(nS().kartyak.length, 4);
    });
    test('⚡ Gyors: a Haikut kéri; nélküle a default szint (model nélkül)', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k); nbe('#gyors'); nclick('#kuldGomb'); await kesz(k);
      eq(k.naplo[0].opts.model, 'claude-haiku-5-5'); eq(k.naplo[0].opts.modelTier, undefined);
      nbe('#gyors', false); nclick('#kuldGomb'); await kesz(k);
      eq([k.naplo[1].opts.model, k.naplo[1].opts.modelTier], [undefined, 'default']);
    });
    test('a „mennyit árul el” és a kapcsolat alapja a profilból jön, felülírható, és a bemenetbe kerül', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k);
      eq([q('mennyit').value, q('kapcsolat').value], ['1', 'gyanakvo']); has(q('mennyitCimke').textContent, 'Keveset');
      nset('#mennyit', '3'); nset('#kapcsolat', 'ellenseges', 'change'); has(q('mennyitCimke').textContent, 'Sokat');
      nclick('#kuldGomb'); await kesz(k);
      has(k.naplo[0].input, 'Mennyit árul el most: sokat'); has(k.naplo[0].input, 'most ilyen a kapcsolata: ellenséges');
      const n = k.tar[naploDokik(k)[0]]; eq([n.beallitas.mennyit, n.beallitas.kapcsolat], ['sokat', 'ellenseges']);
    });
    test('🌐 mód: előbb téma javaslat (quick), a DM átírhatja; a webes hívásban CSAK a téma van; a válaszhívás külön megy, az összefoglalóval; a források linkek', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['naplo/a'] = NAPLO_ELOZO; k.elore.web = {text: 'WEB-ÖSSZEFOGLALÓ-SZÖVEG', sources: [{url: 'https://pelda.hu/forras', title: 'Forrás-cím'}, {url: 'javascript:alert(1)', title: 'rossz'}]}; });
      await kerdez(k, 'KÉRDÉS-SZÖVEG'); forras('net');
      nclick('#kuldGomb'); await kesz(k);
      eq(k.naplo.length, 1); eq([k.naplo[0].tipus, k.naplo[0].opts.modelTier], ['json', 'quick']); has(k.naplo[0].input, 'KÉRDÉS-SZÖVEG');
      eq([q('temaPanel').hidden, q('tema').value, q('kuldGomb').textContent], [false, 'Általános próbatéma', '🔎 Keresés és válasz']);
      nset('#tema', 'Bahamut papsága'); nclick('#kuldGomb'); await kesz(k);
      const web = hivasok(k, 'sample', n => n.opts.webSearch); eq(web.length, 1);
      eq(web[0].input, L().webUzenet('Bahamut papsága')); eq(web[0].opts.webSearch, true);
      for (const s of ['SZEREP-SZÖVEG', 'TUD-SZÖVEG', 'TITOK-SZÖVEG', 'DMJEGYZET-SZÖVEG', 'KAPCSOLAT-SZÖVEG', 'JÁTÉKOS-SZÖVEG', 'Próba Bölcs', 'Öreg', 'KÉRDÉS-SZÖVEG', 'RÉGI-', 'Mit tudsz']) hasNot(web[0].input, s, 'webes hívás');
      const v = valaszHivas(k); eq(v.length, 1); has(v[0].input, 'WEB-ÖSSZEFOGLALÓ-SZÖVEG'); has(v[0].input, 'SZEREP-SZÖVEG'); eq(v[0].opts.webSearch, undefined);
      const linkek = nqa('#webForrasok a'); eq(linkek.map(a => [a.textContent, a.getAttribute('href'), a.rel]), [['Forrás-cím', 'https://pelda.hu/forras', 'noopener noreferrer']]);
      const n = k.tar[naploDokik(k).find(x => x !== 'naplo/a')]; eq([n.beallitas.forras, n.beallitas.netesTema, n.webForrasok], ['net', 'Bahamut papsága', [{cim: 'Forrás-cím', url: 'https://pelda.hu/forras'}]]);
    });
    test('🌐 mód: nincs jegyzet a válaszhívásban; ⚖ mód: jegyzet és web is', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['beallitas/alap'] = KEZDO; });
      await F().fajlokBetolt([fakeFile('NPC-k/Próba Bölcs.md', 'SAJÁT-JEGYZET-SZÖVEG')]);
      await kerdez(k); await until(() => nS().jegyzetek.length === 1, 3000, 'jegyzet előnézet');
      forras('net'); nclick('#kuldGomb'); await kesz(k); nclick('#kuldGomb'); await kesz(k);
      hasNot(valaszHivas(k)[0].input, 'SAJÁT-JEGYZET-SZÖVEG'); has(valaszHivas(k)[0].input, 'Próba webes összefoglaló.');
      forras('mindketto'); nclick('#kuldGomb'); await kesz(k); nclick('#kuldGomb'); await kesz(k);
      has(valaszHivas(k)[1].input, 'SAJÁT-JEGYZET-SZÖVEG'); has(valaszHivas(k)[1].input, 'Próba webes összefoglaló.');
    });
    test('a netes téma figyelmeztet, ha az NPC nevét, aliasát vagy a játékosok nevét tartalmazza; átírva eltűnik', async () => {
      const k = await nIndit({}, k => { seed(k); k.elore.json = () => ({tema: 'Próba Bölcs és a torony'}); });
      await kerdez(k); forras('net'); nclick('#kuldGomb'); await kesz(k);
      eq(q('temaFigyelem').hidden, false); has(q('temaFigyelem').textContent, 'kampánynév'); has(q('temaFigyelem').textContent, 'Próba Bölcs');
      nset('#tema', 'Az öreg hegyi remete'); eq(q('temaFigyelem').hidden, false); has(q('temaFigyelem').textContent, 'Öreg');
      nset('#tema', 'Próba Hős sorsa'); has(q('temaFigyelem').textContent, 'Próba Hős');
      nset('#tema', 'Bahamut papsága'); eq(q('temaFigyelem').hidden, true);
    });
    test('webSearch nélküli korlátnál a 🌐 és a ⚖ nem választható; a webes hívás nem indul; üres téma nem megy', async () => {
      const k = await nIndit({limits: {maxPromptBytes: 262144, webSearch: false}}, seed);
      eq([q('forras-net').disabled, q('forras-mindketto').disabled, q('forras-jegyzet').disabled], [true, true, false]);
      const k2 = await nIndit({}, seed); await kerdez(k2); forras('net'); nclick('#kuldGomb'); await kesz(k2);
      nset('#tema', '   '); nclick('#kuldGomb'); await kesz(k2);
      eq(hivasok(k2, 'sample').length, 0); has(q('hibaSor').textContent, 'témát');
    });
    test('✓ Ezt mondta: kimondott a naplóban, az elmondott kártya kiemelve, a következő kérés bemenetében ott a mondat (az átírt is)', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k, 'ELSŐ-KÉRDÉS'); nclick('#kuldGomb'); await kesz(k);
      nset('.kartya-szoveg[data-i="1"]', 'SAJÁT-MONDAT-ÁTÍRVA');
      nclick('[data-act="mondta"][data-i="1"]');
      await until(() => k.naplo.some(x => x.tipus === 'json') && !nS().fut, 3000, 'profiljavaslat kész');
      const id = naploDokik(k)[0]; eq([k.tar[id].kimondott, k.tar[id].sajatSzoveg], [1, 'SAJÁT-MONDAT-ÁTÍRVA']);
      eq(nqa('#eredmeny .kartya.kimondott').length, 1); has(nq('[data-act="mondta"][data-i="1"]').textContent, 'Elmondva');
      eq(nqa('#naploLista .mondta').length, 1); has(q('naploLista').textContent, 'SAJÁT-MONDAT-ÁTÍRVA');
      nset('#kerdes', 'MÁSODIK-KÉRDÉS'); nclick('#kuldGomb'); await kesz(k);
      const v = valaszHivas(k)[1].input; has(v, 'ELSŐ-KÉRDÉS'); has(v, 'SAJÁT-MONDAT-ÁTÍRVA'); hasNot(v, 'Elmondom, amit tudok.');
    });
    test('napló: NPC-nként időrendben, a kimondott válasz kiemelve; jegyzetszöveg nem kerül bele', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['naplo/b'] = {...NAPLO_ELOZO, ido: 9, kerdes: 'KÉSŐBBI-KÉRDÉS', valaszok: [{cim: 'Alapértelmezett', mondat: 'KÉSŐBBI-MONDAT'}], sajatSzoveg: 'ÁTÍRT-NAPLÓ'};
        k.tar['naplo/a'] = NAPLO_ELOZO; k.tar['naplo/c'] = {...NAPLO_ELOZO, npcId: 'masik', kerdes: 'MÁSIK-NPC'}; });
      nset('#naploNpc', 'n1', 'change');
      const t = nqa('#naploLista .napl'); eq(t.length, 2);
      has(t[0].textContent, 'RÉGI-KÉRDÉS-A'); has(t[1].textContent, 'KÉSŐBBI-KÉRDÉS'); has(t[1].querySelector('.mondta').textContent, 'ÁTÍRT-NAPLÓ');
      hasNot(q('naploLista').textContent, 'MÁSIK-NPC');
    });
    test('profiljavaslat: a ✓ után a javaslat-gyűjteménybe kerül, a profil csak az „Elfogad” után változik; „Elvet” nem ír a profilba', async () => {
      const k = await nIndit({}, k => { seed(k); k.elore.json = input => input.includes('Módosítható mezők') ? {javaslatok: [{mezo: 'tud', uj: 'ÚJ-TUDÁS', indok: 'i'}, {mezo: 'akar', uj: 'ÚJ-AKARÁS', indok: 'i'}, {mezo: 'nev', uj: 'TILOS', indok: ''}]} : {tema: 'x'}; });
      await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      nclick('[data-act="mondta"][data-i="0"]');
      await until(() => Object.keys(k.tar).some(x => x.startsWith('javaslat/')) && !nS().fut, 3000, 'javaslat');
      const jid = Object.keys(k.tar).find(x => x.startsWith('javaslat/')); eq(k.tar[jid].mezok, {tud: 'ÚJ-TUDÁS', akar: 'ÚJ-AKARÁS'}); eq(k.tar[jid].allapot, 'var');
      eq(k.tar['npc/n1'].tud, 'TUD-SZÖVEG', 'elfogadás előtt a profil nem változik');
      eq(nqa('#javaslatPanel [data-act="javElfogad"]').length, 2); has(q('javaslatPanel').textContent, 'ÚJ-TUDÁS');
      nclick('[data-act="javElfogad"][data-mezo="tud"]');
      await until(() => k.tar['npc/n1'].tud === 'ÚJ-TUDÁS', 3000, 'elfogadás');
      eq(k.tar['npc/n1'].akar, ''); eq(k.tar['npc/n1'].nev, 'Próba Bölcs');
      nclick('[data-act="javElvet"][data-mezo="akar"]');
      await until(() => k.tar[jid].allapot === 'elfogadva', 3000, 'a javaslat lezárul');
      eq(k.tar['npc/n1'].akar, ''); eq(nqa('#javaslatPanel [data-act]').length, 0);
    });
    test('profiljavaslat: az „Elvet” egyedül sem módosítja a profilt, és a javaslat „elvetve” lesz', async () => {
      const k = await nIndit({}, k => { seed(k); k.elore.json = input => input.includes('Módosítható mezők') ? {javaslatok: [{mezo: 'tud', uj: 'ÚJ-TUDÁS', indok: 'i'}]} : {tema: 'x'}; });
      await kerdez(k); nclick('#kuldGomb'); await kesz(k); nclick('[data-act="mondta"][data-i="0"]');
      await until(() => Object.keys(k.tar).some(x => x.startsWith('javaslat/')) && !nS().fut, 3000, 'javaslat');
      nclick('[data-act="javElvet"]');
      const jid = Object.keys(k.tar).find(x => x.startsWith('javaslat/'));
      await until(() => k.tar[jid].allapot === 'elvetve', 3000, 'elvetve');
      eq(k.tar['npc/n1'].tud, 'TUD-SZÖVEG'); eq(k.irasok.filter(x => x === 'set npc/n1'), []);
    });
    test('„Újra kérdezem”: cache: false, ugyanaz a napló dokumentum (nem halmozódik), az első hívás gyorsítótárazható', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      nclick('[data-act="ujra"]'); await kesz(k);
      eq([k.naplo[0].opts.cache, k.naplo[1].opts.cache], [undefined, false]); eq(naploDokik(k).length, 1);
      hasNot(k.naplo[1].input, 'A LEGUTÓBBI KÉRDÉSEK', 'a cserélt bejegyzés nem előzmény'); eq(nqa('#eredmeny .kartya').length, 4);
    });
    test('Megállítás: a hívás megszakad („Gondolkodik…” közben), csendben alaphelyzet, nincs hibaüzenet és nincs napló', async () => {
      const k = await nIndit({}, k => { seed(k); k.elore.lassu = true; });
      await kerdez(k); nclick('#kuldGomb');
      await until(() => k.naplo.length === 1 && nS().fut, 3000, 'fut');
      has(q('allapotUzenet').textContent, 'Gondolkodik'); eq([q('megallGomb').hidden, q('kuldGomb').hidden], [false, true]);
      nclick('#megallGomb'); await kesz(k);
      eq([q('hibaSor').hidden, nS().kartyak.length, naploDokik(k).length, q('kuldGomb').hidden], [true, 0, 0, false]);
    });
    test('hibák: not_granted → a válaszadás rejtve, nincs további hívás', async () => {
      const k = await nIndit({}, k => { seed(k); k.elore.hiba = {code: 'not_granted', message: 'nincs'}; });
      await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      eq([q('valaszBlokk').hidden, q('valaszTiltva').hidden], [true, false]); has(q('valaszTiltva').textContent, 'nincs engedélyezve'); eq(k.naplo.length, 1);
      eq(nS().sampleTiltva.length > 0, true);
    });
    test('hibák: rate_limited → egyetlen hívás, magyar üzenet, kézi újrapróbálás után sem ismétel magától', async () => {
      const k = await nIndit({}, k => { seed(k); k.elore.hiba = {code: 'rate_limited', message: 'm'}; });
      await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      eq(k.naplo.length, 1); eq(q('hibaSor').hidden, false); has(q('hibaSor').textContent, 'Túl sok kérés'); eq(naploDokik(k).length, 0);
      k.elore.hiba = {code: 'rate_limited', reason: 'usage_limit'}; nclick('#kuldGomb'); await kesz(k);
      eq(k.naplo.length, 2); has(q('hibaSor').textContent, 'használati keret');
    });
    test('hibák: invalid_json és empty_completion „Próbáld újra”; refused törli a részt; upstream_error megtartja a részeredményt jelöléssel', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k);
      for (const kod of ['invalid_json', 'empty_completion']) { k.elore.hiba = {code: kod, message: 'm'}; nclick('#kuldGomb'); await kesz(k); has(q('hibaSor').textContent, 'Próbáld újra'); }
      k.elore.hiba = null; k.elore.valasz = (input, opts) => { const sorok = ['{"cim":"Alapértelmezett","mondat":"ELSŐ-RÉSZ","dmJegyzet":"","forras":"profil"}']; opts.onText({text: sorok[0] + '\n', delta: sorok[0] + '\n'}); throw {code: 'upstream_error', message: 'megszakadt'}; };
      nclick('#kuldGomb'); await kesz(k);
      eq(nqa('#eredmeny .kartya').length, 1); has(q('eredmeny').textContent, 'megszakadt'); eq(naploDokik(k).length, 0); eq(q('eredmenyGombok').hidden, false);
      k.elore.valasz = () => { throw {code: 'refused', message: 'm'}; };
      nclick('[data-act="ujra"]'); await kesz(k); eq(nqa('#eredmeny .kartya').length, 0); has(q('hibaSor').textContent, 'Fogalmazd át');
    });
    test('kevés vagy Alapértelmezett nélküli válasz: érthető hiba, nincs napló', async () => {
      const k = await nIndit({}, k => { seed(k); k.elore.valasz = '{"cim":"Őszinte","mondat":"a","dmJegyzet":"","forras":"profil"}\n{"cim":"Kitérő","mondat":"b","dmJegyzet":"","forras":"profil"}'; });
      await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      has(q('hibaSor').textContent, 'Kevesebb mint 3'); eq(nS().kartyak.length, 0); eq(naploDokik(k).length, 0);
    });
    test('Másolás: a kártya (átírt) szövege kerül a vágólapra, kattintásra', async () => {
      const k = await nIndit({}, seed); await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      const volt = []; Object.defineProperty(NV.navigator, 'clipboard', {configurable: true, value: {writeText: async s => { volt.push(s); }}});
      try {
        nclick('[data-act="masol"][data-i="0"]'); nset('.kartya-szoveg[data-i="2"]', 'ÁTÍRT-MÁSOLANDÓ'); nclick('[data-act="masol"][data-i="2"]');
        await until(() => volt.length === 2); eq(volt, ['Hát, ezt illő megfontolni.', 'ÁTÍRT-MÁSOLANDÓ']);
      } finally { delete NV.navigator.clipboard; }
    });
    test('jegyzetek: a mappából a névhez illő részletek, kivehető elemekkel és összhosszal; a bemenetben csak a bennmaradók, a naplóban csak fájlnevek', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['beallitas/alap'] = KEZDO; });
      await F().fajlokBetolt([fakeFile('NPC-k/Próba Bölcs.md', '---\naliases: [Öreg]\n---\nSAJÁT-JEGYZET-SZÖVEG'), fakeFile('NPC-k/Más.md', 'MÁS-NPC Próba Bölcs.'),
        fakeFile('Összefoglalók/Session 2.md', 'Semmi.\n\nPróba Bölcs megjelent: KÉT-RÉSZLET.'), fakeFile('Összefoglalók/Session 10.md', 'Az Öreg ment: TÍZ-RÉSZLET.'),
        fakeFile('Felvonások/X/Session 1.md', 'Próba Bölcs: FELVONÁS-RÉSZLET.'), fakeFile('.obsidian/x.md', 'Próba Bölcs: REJTETT.')]);
      await kerdez(k); await until(() => nS().jegyzetek.length === 3, 3000, 'előnézet');
      eq(nqa('#elonezet li strong').map(e => e.textContent), ['NPC-k/Próba Bölcs.md', 'Összefoglalók/Session 10.md', 'Összefoglalók/Session 2.md']);
      has(q('elonezetOsszes').textContent, 'Összesen'); eq(nqa('#elonezet input[type=checkbox]').every(c => c.checked), true);
      nbe(nqa('#elonezet input[type=checkbox]')[2], false);
      nclick('#kuldGomb'); await kesz(k);
      const b = valaszHivas(k)[0].input;
      for (const s of ['SAJÁT-JEGYZET-SZÖVEG', 'TÍZ-RÉSZLET']) has(b, s);
      for (const s of ['KÉT-RÉSZLET', 'MÁS-NPC', 'FELVONÁS-RÉSZLET', 'REJTETT']) hasNot(b, s);
      const doksi = k.tar[naploDokik(k)[0]]; eq(doksi.jegyzetForrasok, ['Próba Bölcs.md', 'Session 10.md']);
      const mind = JSON.stringify(k.tar); for (const s of ['SAJÁT-JEGYZET-SZÖVEG', 'TÍZ-RÉSZLET', 'KÉT-RÉSZLET', 'Gyoker']) hasNot(mind, s, 'az adattárban');
    });
    test('↻ Jegyzetek újraolvasása: a megváltozott szöveg bekerül; olvashatatlan fájlnál „válaszd ki újra”; fájl nélkül a mappaválasztót nyitja', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['beallitas/alap'] = KEZDO; });
      let szoveg = 'Próba Bölcs: RÉGI-RÉSZLET.';
      await F().fajlokBetolt([{webkitRelativePath: 'Gyoker/Összefoglalók/Session 1.md', name: 'Session 1.md', text: async () => szoveg}]);
      await kerdez(k); await until(() => nS().jegyzetek.some(j => j.szoveg.includes('RÉGI-RÉSZLET')), 3000, 'régi');
      szoveg = 'Próba Bölcs: ÚJ-RÉSZLET.'; nclick('[data-act="ujraolvas"]');
      await until(() => nS().jegyzetek.some(j => j.szoveg.includes('ÚJ-RÉSZLET')), 3000, 'új'); eq(q('hibaSor').hidden, true);
      await until(() => q('allapotUzenet').textContent.includes('újraolvasva'), 3000, 'visszajelzés');
      await F().fajlokBetolt([{webkitRelativePath: 'Gyoker/Összefoglalók/Session 1.md', name: 'Session 1.md', text: async () => szoveg}]);
      nS().fajlok[0].file.text = async () => { throw new Error('NotReadableError'); };
      nclick('[data-act="ujraolvas"]'); await until(() => !q('hibaSor').hidden, 3000, 'hiba'); has(q('hibaSor').textContent, 'válaszd ki újra');
      await F().fajlokBetolt([{webkitRelativePath: 'Gyoker/Összefoglalók/Session 1.md', name: 'Session 1.md', text: async () => szoveg}]); eq(q('hibaSor').hidden, true);
      await F().fajlokBetolt([]); let nyitva = false; const inp = nqa('#mappaInput')[0]; const eredeti = inp.click; inp.click = () => { nyitva = true; };
      nclick('[data-act="ujraolvas"]'); inp.click = eredeti; eq(nyitva, true);
    });
    test('jegyzetek: a felvonás-kapcsoló, a beillesztett szöveg és a feltöltött .md; a kapcsoló a beállításba íródik', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['beallitas/alap'] = {...KEZDO, mappak: {...KEZDO.mappak, felvonas: ['Felvonások']}}; });
      await F().fajlokBetolt([fakeFile('Felvonások/X/Session 1.md', 'Próba Bölcs: FELVONÁS-RÉSZLET.')]);
      await kerdez(k);
      nbe('[data-kapcsolo="felvonas"]'); await until(() => nS().jegyzetek.length === 1, 3000, 'kapcsoló');
      await until(() => k.tar['beallitas/alap'].kapcsolok.felvonas === true, 3000, 'beállítás mentve');
      nset('#beillesztesNev', 'Saját cetli'); nset('#beillesztes', 'BEILLESZTETT-SZÖVEG név nélkül.'); nclick('[data-act="beilleszt"]');
      await until(() => nS().jegyzetek.length === 2, 3000, 'beillesztés'); eq(nS().jegyzetek.at(-1).fajl, 'Beillesztett: Saját cetli');
      await F().mdFeltoltes([{name: 'Próba Bölcs.md', text: async () => 'FELTÖLTÖTT-SAJÁT'}, {name: 'kep.png', text: async () => 'x'}]);
      eq(nS().jegyzetek.map(x => x.fajl)[0], 'Feltöltött/Próba Bölcs.md');
      nclick('[data-act="keziTorol"][data-i="0"]'); await until(() => nS().jegyzetek.length === 2, 3000, 'törlés');
    });
    test('beállítások: a mappanév csak név (útvonal nem), a gombok a kiválasztott mappa almappáit kínálják, a változás mentve; ⚡ alapállás', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['beallitas/alap'] = {gyors: true}; });
      eq(q('gyors').checked, true);
      await F().fajlokBetolt([fakeFile('NPC-k/a.md', 'x'), fakeFile('Összefoglalók/b.md', 'y'), fakeFile('.rejtett/c.md', 'z'), fakeFile('gyoker.md', 'w')]);
      eq(nqa('[data-act="mappaValaszt"][data-tipus="npc"]').map(b => b.dataset.nev), ['NPC-k', 'Összefoglalók']);
      nclick('[data-act="mappaValaszt"][data-tipus="npc"][data-nev="NPC-k"]');
      await until(() => k.tar['beallitas/alap'] && k.tar['beallitas/alap'].mappak.npc[0] === 'NPC-k', 3000, 'mentés');
      nset('[data-mappa="session"]', 'Összefoglalók, Más', 'change'); await until(() => k.tar['beallitas/alap'].mappak.session.length === 2, 3000, 'szöveges mentés');
      const iras = k.irasok.length;
      nset('[data-mappa="regi"]', '/abszolut/utvonal', 'change');
      has(q('hibaSor').textContent, 'nem útvonalat'); eq(k.irasok.length, iras); eq(k.tar['beallitas/alap'].mappak.regi, []);
      has(q('beallTartalom').textContent, 'nem útvonalat');
      nbe('[data-beall="gyors"]', false); await until(() => k.tar['beallitas/alap'].gyors === false, 3000, 'gyors mentve');
    });
    test('NPC-lista és -szerkesztő: új NPC mentése, szerkesztés (csak valódi változásra ír), kétlépéses törlés a naplóval együtt', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['naplo/a'] = NAPLO_ELOZO; });
      nclick('[data-ful="npc"]'); eq(q('ful-npc').hidden, false);
      nclick('#npcUjGomb'); nset('[data-mezo="nev"]', 'Új Próba NPC'); nset('[data-mezo="aliasok"]', 'Egy, Kettő, Egy'); nset('[data-mezo="szerep"]', 'ÚJ-SZEREP');
      nset('[data-mezo="csapat"]', 'baratsagos', 'change'); nset('[data-mezo="alapMennyit"]', 'sokat', 'change');
      nclick('[data-act="jatekosUj"]'); nset('[data-j="nev"]', 'Próba Hős'); nset('[data-j="viszony"]', 'ellenseges', 'change'); nset('[data-j="szoveg"]', 'JÁTÉKOS-MEGJEGYZÉS');
      nclick('[data-act="jatekosUj"]');
      nclick('[data-act="npcMent"]');
      await until(() => Object.keys(k.tar).filter(x => x.startsWith('npc/')).length === 2, 3000, 'új NPC');
      const uj = Object.entries(k.tar).find(([a, v]) => a.startsWith('npc/') && v.nev === 'Új Próba NPC')[1];
      eq([uj.aliasok, uj.szerep, uj.kapcsolat.csapat, uj.alapMennyit, uj.kapcsolat.jatekosok], [['Egy', 'Kettő'], 'ÚJ-SZEREP', 'baratsagos', 'sokat', [{nev: 'Próba Hős', viszony: 'ellenseges', szoveg: 'JÁTÉKOS-MEGJEGYZÉS'}]]);
      eq(q('npcSzerkeszto').hidden, true); eq(nqa('#npcLista li strong').map(e => e.textContent), ['Próba Bölcs', 'Új Próba NPC']);
      const iras = k.irasok.length;
      nclick('[data-act="npcSzerkeszt"][data-id="n1"]'); eq(q('npcSzerkeszto').hidden, false); eq(nq('[data-mezo="nev"]').value, 'Próba Bölcs');
      nclick('[data-act="npcMent"]'); eq(k.irasok.length, iras, 'változatlan profilnál nincs írás');
      nclick('[data-act="npcSzerkeszt"][data-id="n1"]'); nset('[data-mezo="tud"]', 'MÁS-TUDÁS'); nclick('[data-act="npcMent"]');
      await until(() => k.tar['npc/n1'].tud === 'MÁS-TUDÁS', 3000, 'szerkesztés');
      nclick('[data-act="npcTorol"][data-id="n1"]'); has(nq('[data-act="npcTorol"][data-id="n1"]').textContent, 'Biztosan törlöd'); ok(k.tar['npc/n1'], 'az első kattintás még nem töröl');
      nclick('[data-act="npcTorol"][data-id="n1"]');
      await until(() => !k.tar['npc/n1'] && !k.tar['naplo/a'], 3000, 'törlés'); eq(nqa('#npcLista li strong').map(e => e.textContent), ['Új Próba NPC']);
    });
    test('NPC-szerkesztő: üres név nem menthető; az „Aliasok a jegyzetből” gomb csak saját jegyzetnél jelenik meg, és beírja az aliasokat', async () => {
      const k = await nIndit({}, k => { seed(k, {aliasok: []}); k.tar['beallitas/alap'] = KEZDO; });
      nclick('#npcUjGomb'); nclick('[data-act="npcMent"]'); has(q('hibaSor').textContent, 'kell név'); eq(k.irasok, []);
      nclick('[data-act="npcMegse"]');
      nclick('[data-act="npcSzerkeszt"][data-id="n1"]'); eq(q('aliasGomb').hidden, true);
      await F().fajlokBetolt([fakeFile('NPC-k/Próba Bölcs.md', '---\naliases: [Öreg, Mester]\n---\nszöveg')]);
      nclick('[data-act="npcMegse"]'); nclick('[data-act="npcSzerkeszt"][data-id="n1"]'); eq(q('aliasGomb').hidden, false);
      nclick('#aliasGomb'); await until(() => nq('[data-mezo="aliasok"]').value === 'Öreg, Mester', 3000, 'aliasok');
    });
    test('asztali app: a Telepítés / Megnyitás gomb csak a kivonat szerinti állapotban, kattintásra hív', async () => {
      const k = await nIndit({desktop: 'available'}); await until(() => nq('[data-act="telepit"]'), 3000, 'gomb');
      eq(hivasok(k, 'desktop').length, 0, 'betöltéskor nem hív'); nclick('[data-act="telepit"]'); await until(() => hivasok(k, 'desktop').length === 1);
      const k2 = await nIndit({desktop: 'installed'}); await until(() => nq('[data-act="megnyit"]'), 3000, 'megnyitás gomb'); eq(nq('[data-act="telepit"]'), null);
      await nIndit({}); eq(nq('#desktopSor button'), null);
    });
    test('XSS: <img onerror> a névben, aliasban, kérdésben, jegyzetben, AI-válaszban, naplóban és a webes címben sem fut le', async () => {
      NV.__xss = 0;
      const kartyak = ['Alapértelmezett', 'Őszinte', 'Kitérő', 'Alkut kínál'].map(c => JSON.stringify({cim: c, mondat: XSS, dmJegyzet: XSS, forras: 'net'})).join('\n');
      const k = await nIndit({}, k => {
        seed(k, {nev: XSS, aliasok: [XSS], szerep: XSS, kapcsolat: {csapat: 'semleges', szoveg: XSS, jatekosok: [{nev: XSS, viszony: 'baratsagos', szoveg: XSS}]}});
        k.tar['naplo/a'] = {...NAPLO_ELOZO, kerdes: XSS, kerdezo: XSS, valaszok: [{cim: 'Alapértelmezett', mondat: XSS, dmJegyzet: XSS, forras: 'net'}], webForrasok: [{cim: XSS, url: 'https://pelda.hu/x'}]};
        k.tar['javaslat/j'] = {npcId: 'n1', naploId: 'a', mezok: {tud: XSS}, allapot: 'var'}; k.tar['beallitas/alap'] = {mappak: {npc: [XSS]}, eleres: XSS};
        k.elore.valasz = kartyak; k.elore.web = {text: XSS, sources: [{url: 'https://pelda.hu/y', title: XSS}]};
      });
      await kerdez(k, XSS); nset('#kerdezo', XSS); nset('#beillesztes', XSS + ' ' + XSS); nclick('[data-act="beilleszt"]');
      forras('mindketto'); nclick('#kuldGomb'); await kesz(k); nclick('#kuldGomb'); await kesz(k);
      nclick('[data-act="mondta"][data-i="0"]'); await until(() => !nS().fut); nset('#naploNpc', 'n1', 'change');
      nclick('[data-ful="naplo"]'); nclick('[data-ful="beall"]'); nclick('[data-act="npcSzerkeszt"][data-id="n1"]'); nclick('[data-ful="npc"]');
      await until(() => nqa('#eredmeny .kartya').length === 4);
      eq(NV.__xss, 0); eq(nqa('img').length, 0); eq(nqa('[onerror]').length, 0);
      has(q('eredmeny').textContent, XSS); has(q('naploLista').textContent, XSS);
      eq(nqa('a').every(a => /^https:\/\//.test(a.getAttribute('href'))), true);
    });
    test('a napló dokumentumai és az újraindítás: az adattár tartalma a következő indításkor visszajön (a javaslatok nyitott része is)', async () => {
      const k = await nIndit({}, k => { seed(k); k.elore.json = input => input.includes('Módosítható mezők') ? {javaslatok: [{mezo: 'tud', uj: 'ÚJ-TUDÁS', indok: ''}]} : {tema: 'x'}; });
      await kerdez(k); nclick('#kuldGomb'); await kesz(k); nclick('[data-act="mondta"][data-i="2"]');
      await until(() => Object.keys(k.tar).some(x => x.startsWith('javaslat/')) && !nS().fut, 3000, 'javaslat');
      const adat = structuredClone(k.tar);
      const k2 = await nIndit({}, kk => { Object.assign(kk.tar, structuredClone(adat)); });
      eq(k2.irasok, []); eq(nS().naplo.length, 1); eq(nS().naplo[0].kimondott, 2); eq(nS().javaslat.length, 1);
      nset('#npcValaszto', 'n1', 'change'); await until(() => nqa('#javaslatPanel [data-act="javElfogad"]').length === 1, 3000, 'javaslat látszik');
    });
    test('beállítások: lassú vagy hibás adattárnál zárolva, a ⚙ kattintása nem ír a beállításba', async () => {
      const k = await nIndit({}, k => { k.elore.dbLassu = true; }, {idokorlat: 40});
      eq(nq('[data-beall="gyors"]').disabled, true); has(q('beallTartalom').textContent, 'betöltése után');
      nbe('[data-beall="gyors"]'); eq(k.irasok, []);
      const k2 = await nIndit({}, k => { k.elore.dbHiba = mi => mi === 'get' ? {code: 'revoked'} : null; });
      eq(nS().betoltes, 'hiba'); eq(nq('[data-beall="gyors"]').disabled, true);
      nbe('[data-beall="gyors"]'); eq(k2.irasok, []); eq(k2.tar, {});
    });
    test('profiljavaslat elfogadása nyitott szerkesztőnél: az elfogadott mező bekerül, az időközben átírt marad (figyelmeztetéssel), mentés után sem vész el', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['javaslat/j'] = {npcId: 'n1', naploId: 'a', mezok: {tud: 'ÚJ-TUDÁS', akar: 'ÚJ-AKARÁS'}, allapot: 'var'}; });
      nset('#npcValaszto', 'n1', 'change'); nclick('[data-act="npcSzerkeszt"][data-id="n1"]');
      nset('textarea[data-mezo="akar"]', 'SAJÁT-AKARÁS');
      nclick('[data-act="javElfogad"][data-mezo="tud"]'); eq(nq('textarea[data-mezo="tud"]').value, 'ÚJ-TUDÁS');
      nclick('[data-act="javElfogad"][data-mezo="akar"]');  eq(nq('textarea[data-mezo="akar"]').value, 'SAJÁT-AKARÁS'); has(q('npcSzerkeszto').textContent, 'saját szöveged maradt');
      nclick('[data-act="npcMent"]');
      await until(() => k.tar['npc/n1'].akar === 'SAJÁT-AKARÁS', 3000, 'mentés');
      eq(k.tar['npc/n1'].tud, 'ÚJ-TUDÁS'); eq(k.tar['javaslat/j'].allapot, 'elfogadva');
    });
    test('„✓ Ezt mondta” → „Újra kérdezem”: két naplódokumentum, az elsőé megmarad; ugyanarra a kártyára másodszor kattintva nincs új írás', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      nclick('[data-act="mondta"][data-i="0"]'); await until(() => k.naplo.some(x => x.tipus === 'json') && !nS().fut);
      const elso = naploDokik(k)[0]; const irasok = k.irasok.filter(x => x === 'update ' + elso).length;
      nclick('[data-act="mondta"][data-i="0"]'); await until(() => !nS().fut);
      eq(k.irasok.filter(x => x === 'update ' + elso).length, irasok, 'változatlan érték nem ír');
      nclick('[data-act="ujra"]'); await kesz(k);
      eq(naploDokik(k).length, 2); eq(k.tar[elso].kimondott, 0);
    });
    test('NPC törlése: minden javaslata törlődik (nem csak a nyitott), más NPC-é nem; a törlés élesítése másik kattintásra lejár', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['javaslat/j1'] = {npcId: 'n1', naploId: 'a', mezok: {tud: 'x'}, allapot: 'var'}; k.tar['javaslat/j2'] = {npcId: 'n1', naploId: 'b', mezok: {}, allapot: 'elfogadva', elfogadott: true};
        k.tar['javaslat/j3'] = {npcId: 'masik', naploId: 'c', mezok: {tud: 'y'}, allapot: 'var'}; });
      nclick('[data-act="npcTorol"][data-id="n1"]'); has(nq('[data-act="npcTorol"]').textContent, 'Biztosan');
      nclick('[data-ful="npc"]'); eq(nq('[data-act="npcTorol"]').textContent, 'Törlés');
      nclick('[data-act="npcTorol"][data-id="n1"]'); nclick('[data-act="npcTorol"][data-id="n1"]');
      await until(() => !k.tar['npc/n1'] && !k.tar['javaslat/j1'] && !k.tar['javaslat/j2'], 3000, 'törlés');
      ok(k.tar['javaslat/j3'], 'más NPC javaslata marad');
    });
    test('a javaslat közbeni megszakítás (Megállítás) után a mentett válaszkártyák a képernyőn maradnak', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      k.elore.lassu = true; nclick('[data-act="mondta"][data-i="1"]');
      await until(() => nS().fut && k.naplo.some(x => x.tipus === 'json'), 3000, 'javaslat fut');
      nclick('#megallGomb'); await kesz(k);
      eq(nqa('#eredmeny .kartya').length, 4); eq(q('hibaSor').hidden, true);
    });
    test('a javaslat refused / upstream_error hibája után a mentett válaszkártyák maradnak, „megszakadt” jelölés nélkül', async () => {
      for (const kod of ['refused', 'upstream_error']) {
        const k = await nIndit({}, seed);
        await kerdez(k); nclick('#kuldGomb'); await kesz(k);
        k.elore.hiba = {code: kod, message: 'm'}; nclick('[data-act="mondta"][data-i="1"]');
        await until(() => k.naplo.some(x => x.tipus === 'json'), 3000, 'javaslat indul'); await kesz(k);
        await until(() => !q('hibaSor').hidden, 3000, 'hibaüzenet');
        eq(nqa('#eredmeny .kartya').length, 4); eq(nS().megszakadt, false); has(q('hibaSor').textContent, 'profiljavaslat nem készült el');
      }
    });
    test('normJavaslat megőrzi az elfogadott jelzőt', () => {
      eq(L().normJavaslat({elfogadott: true}).elfogadott, true); eq(L().normJavaslat({elfogadott: 'igen'}).elfogadott, false);
      const j = L().normJavaslat({npcId: 'a', mezok: {tud: 'x'}, elfogadott: true}); eq(L().normJavaslat(j), j);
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
