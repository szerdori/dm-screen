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
      const n = L().normNaplo({npcId: 'a', ido: 5, kerdes: 'k', beallitas: {mennyit: 'rossz', forras: 'net', gyors: 'igen', webForrasNelkul: 'igen', x: 1},
        valaszok: [{cim: 'A', mondat: 'm', forras: 'rossz', x: 1}, 1, {}, {}, {}], kimondott: 9, ujMezo: 1,
        webForrasok: [{cim: 'jó', url: 'https://pelda.hu/a'}, {cim: 'rossz', url: 'javascript:alert(1)'}, {cim: 'http', url: 'http://pelda.hu'}]});
      eq([n.ujMezo, n.kimondott, n.valaszok.length, n.valaszok[0].forras, n.beallitas.mennyit, n.beallitas.gyors, n.beallitas.webForrasNelkul, n.beallitas.forras], [undefined, null, 4, 'kitalalt', 'amennyit', undefined, false, 'net']);
      eq(n.webForrasok, [{cim: 'jó', url: 'https://pelda.hu/a'}]);
      eq(L().normNaplo(n), n); eq(L().normNaplo({kimondott: 2}).kimondott, 2);
      eq(L().normNaplo({beallitas: {webForrasNelkul: true}}).beallitas.webForrasNelkul, true);
    });
    test('normJavaslat és normBeallitas: csak ismert mezők; kétszer futtatva ugyanaz', () => {
      const j = L().normJavaslat({npcId: 'a', mezok: {tud: 'új', nev: 'tilos', szerep: '', ismeretlen: 'x'}, allapot: 'rossz'});
      eq(j.mezok, {tud: 'új'}); eq(j.allapot, 'var'); eq(L().normJavaslat(j), j);
      const b = L().normBeallitas({eleres: 'e', mappak: {npc: ['A', 'A', 'B'], ismeretlen: ['x']}, kapcsolok: {jatekos: true, regi: 'igen'}, gyors: true, titok: 'x'});
      eq([b.mappak.npc, b.mappak.ismeretlen, b.kapcsolok, b.gyors, b.titok], [['A', 'B'], undefined, {felvonas: false, jatekos: true, regi: false}, undefined, undefined]);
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
      eq(L().KORLAT, {kimondott: 8, friss: 2, jegyzet: 10000, jatekos: 1500, web: 2000, mezo: 4000, dmJegyzet: 8000, idezet: 300, javitas: 5, jelenetKor: 12, jelenetKorHossz: 300, jelenetOsszes: 4000});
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
    test('nevEgyezes: név vagy alias, kis- és nagybetű és a szélső szóköz nem számít; részleges név nem egyezik', () => {
      const lista = [{id: 'a', nev: 'Próba Bölcs', aliasok: ['Öreg']}, {id: 'b', nev: 'Másik', aliasok: []}];
      eq(L().nevEgyezes('  próba bölcs ', lista).id, 'a'); eq(L().nevEgyezes('ÖREG', lista).id, 'a'); eq(L().nevEgyezes('másik', lista).id, 'b');
      eq([L().nevEgyezes('Próba', lista), L().nevEgyezes('   ', lista), L().nevEgyezes('x', null)], [null, null, null]);
    });
    test('hasonloNpc: elgépelés, közös előtag, közös szó és ékezethiba hasonló; a távoli név és a rövid eltérés nem', () => {
      const lista = [{id: 'a', nev: 'Próba Bölcs', aliasok: ['Öreg Remete']}, {id: 'b', nev: 'Katalin', aliasok: []}, {id: 'c', nev: 'Ab', aliasok: []}];
      const id = n => { const r = L().hasonloNpc(n, lista); return r ? r.id : null; };
      eq([id('Próba Bölc'), id('Proba Bolcs'), id('Próbo Bölcs'), id('Bölcs'), id('Kata'), id('Remete'), id('Katalín')], ['a', 'a', 'a', 'a', 'b', 'a', 'b']);
      eq([id('Zsákmány'), id('Ac'), id(''), id('Kitalált Kobold')], [null, null, null, null]);
      eq(L().hasonloNpc('Kata', null), null);
    });
    test('a végleges válasz erősebb a kimondottnál; a megjegyzések „Mesélői javítások” címmel (az utolsó 5, 300 karakterre vágva) a kontextusban és a javaslat kérésében; a webes üzenetben nem', () => {
      const n = (i, extra = {}) => ({ido: i, kerdes: 'K' + i, kimondott: 0, valaszok: [{cim: 'Alapértelmezett', mondat: 'KÁRTYA' + i}], ...extra});
      const k = L().kontextus(PROFIL, [n(1, {sajatSzoveg: 'ÁTÍRT1', vegleges: 'VÉGLEGES1'}), n(2)], [], '');
      has(k, 'VÉGLEGES1'); hasNot(k, 'ÁTÍRT1'); has(k, 'KÁRTYA2'); hasNot(k, 'Mesélői javítások');
      eq(L().kontextus(PROFIL, [{ido: 1, kerdes: 'K', vegleges: 'CSAK-VÉGLEGES', valaszok: []}], [], '').includes('CSAK-VÉGLEGES'), true);
      const mind = Array.from({length: 7}, (_, i) => n(i + 1, {megjegyzes: 'JAVÍTÁS' + (i + 1) + '-' + hosszu(400)}));
      const k2 = L().kontextus(PROFIL, mind, [], ''), sz = k2.split('Mesélői javítások')[1];
      has(k2, 'Mesélői javítások'); for (const i of [3, 4, 5, 6, 7]) has(sz, 'JAVÍTÁS' + i + '-'); for (const i of [1, 2]) hasNot(sz, 'JAVÍTÁS' + i + '-');
      hasNot(sz, hosszu(301));
      const u = L().profilJavaslatUzenet(PROFIL, n(9, {megjegyzes: 'MOSTANI-MEGJEGYZÉS'}), [n(8, {megjegyzes: 'KORÁBBI-MEGJEGYZÉS'})]);
      has(u, 'Mesélői javítások'); has(u, 'MOSTANI-MEGJEGYZÉS'); has(u, 'KORÁBBI-MEGJEGYZÉS'); has(L().profilJavaslatUzenet(PROFIL, n(9, {vegleges: 'VÉG-9'})), 'Az NPC ezt mondta: VÉG-9');
      const w = L().webUzenet('Bahamut papsága'); hasNot(w, 'JAVÍTÁS'); hasNot(w, 'Mesélői');
    });
  });

describe('NPC válasz – modell', () => {
    test('kerdesBeallitas: mindig default szint, nincs model (Haiku megszűnt); a webes hívás webSearch-ös', () => {
      eq(L().kerdesBeallitas(), {modelTier: 'default'});
      eq(L().kerdesBeallitas({gyors: true}), {modelTier: 'default'});
      eq(L().webBeallitas(), {modelTier: 'default', webSearch: true});
      eq(L().MODELL_GYORS, undefined);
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

describe('NPC válasz – beszélgetések (jelenetek): logika', () => {
    const kor = (i, extra = {}) => ({id: 'k' + i, ido: i, npcId: 'a', npcNev: 'Próba Bölcs', kerdezo: 'Hős' + i, kerdes: 'KÉRDÉS' + i + 'Z', kimondott: 0, valaszok: [{cim: 'Alapértelmezett', mondat: 'MONDAT' + i + 'Z'}], ...extra});
    const sorok = s => s.split('\n').filter(x => x.startsWith('- ') || x.startsWith('  Elhangzott'));
    test('normBeszelgetes és a naplóbejegyzés beszelgetesId-ja: csak ismert mező, hosszkorlát; kétszer futtatva ugyanaz', () => {
      const b = L().normBeszelgetes({cim: '  ' + hosszu(300), letrehozva: 5, extra: 'x', kor: 3});
      eq([b.cim.length, b.letrehozva, b.extra, b.kor], [200, 5, undefined, undefined]); eq(L().normBeszelgetes(b), b);
      eq(L().normBeszelgetes(null), {cim: '', letrehozva: 0}); eq(L().normBeszelgetes({cim: 5, letrehozva: 'x'}), {cim: '', letrehozva: 0});
      const n = L().normNaplo({beszelgetesId: hosszu(300), kerdes: 'k'}); eq(n.beszelgetesId.length, 100); eq(L().normNaplo(n), n);
      eq([L().normNaplo({}).beszelgetesId, L().normNaplo({beszelgetesId: 5}).beszelgetesId], ['', '']);
    });
    test('beszelgetesCim: „MM. DD. – az első kérdés eleje (40 karakter)”', () => {
      const ido = new Date(2026, 11, 5, 10, 0).getTime();
      eq(L().beszelgetesCim('Mit tudsz a toronyról?', ido), '12. 05. – Mit tudsz a toronyról?');
      eq(L().beszelgetesCim(hosszu(60), ido), '12. 05. – ' + hosszu(40) + '…'); eq(L().beszelgetesCim('  Egy\n\nkét  sor ', ido), '12. 05. – Egy két sor');
      ok(L().beszelgetesCim('k', ido).length <= 200);
    });
    test('beszelgetesKontextus: minden kör minden NPC-től, a legrégebbi elöl, a mostani kör nélkül; a „nem hangzott el” és a végleges / kimondott szöveg is', () => {
      const s = L().beszelgetesKontextus([kor(2, {npcNev: 'Másik Kitalált', kerdezo: 'Második Hős', vegleges: 'VÉGLEGES-2Z'}), kor(1), kor(3, {kimondott: null}), kor(4)], 'k4');
      has(s, '=== EBBEN A JELENETBEN EDDIG (a legrégebbi elöl) ==='); has(s, 'Minden NPC hallja'); hasNot(s, 'KÉRDÉS4Z'); hasNot(s, 'MONDAT4Z');
      has(s, '- Hős1 → Próba Bölcs: KÉRDÉS1Z'); has(s, 'Elhangzott: MONDAT1Z'); has(s, '- Második Hős → Másik Kitalált: KÉRDÉS2Z'); has(s, 'Elhangzott: VÉGLEGES-2Z'); hasNot(s, 'MONDAT2Z');
      has(s, 'KÉRDÉS3Z\n  Elhangzott: (nem hangzott el válasz)'); ok(s.indexOf('KÉRDÉS1Z') < s.indexOf('KÉRDÉS2Z') && s.indexOf('KÉRDÉS2Z') < s.indexOf('KÉRDÉS3Z'), 'sorrend');
      eq([L().beszelgetesKontextus([], ''), L().beszelgetesKontextus(null), L().beszelgetesKontextus([kor(1)], 'k1')], ['', '', '']);
    });
    test('a jelenet korlátai: legfeljebb 12 kör, körönként 300 karakter, összesen 4000; a legrégebbiek esnek ki elsőként', () => {
      const sok = Array.from({length: 15}, (_, i) => kor(i + 1));
      const s = L().beszelgetesKontextus(sok);
      eq(sorok(s).filter(x => x.startsWith('- ')).length, 12); hasNot(s, 'KÉRDÉS3Z'); has(s, 'KÉRDÉS4Z'); has(s, 'KÉRDÉS15Z');
      const hosszuak = Array.from({length: 12}, (_, i) => kor(i + 1, {kerdes: 'Q' + (i + 1) + 'Z' + hosszu(400), valaszok: [{cim: 'Alapértelmezett', mondat: 'A' + (i + 1) + 'Z' + 'y'.repeat(400)}]}));
      const h2 = L().beszelgetesKontextus(hosszuak);
      hasNot(h2, hosszu(301)); hasNot(h2, 'y'.repeat(301));
      const db = sorok(h2).filter(x => x.startsWith('- ')).length;
      ok(db > 1 && db < 12, 'a 4000 karakteres korlát elhagy köröket: ' + db); eq(sorok(h2).reduce((a, x) => a + x.length, 0) <= L().KORLAT.jelenetOsszes, true);
      has(h2, 'Q12Z'); hasNot(h2, 'Q1Z');
      eq([L().KORLAT.jelenetKor, L().KORLAT.jelenetKorHossz, L().KORLAT.jelenetOsszes], [12, 300, 4000]);
    });
    test('kontextus: a jelenet a bemenetben van; az NPC-nkénti előzményből kimaradnak a jelenet körei (nincs kétszer), a megjegyzés viszont megmarad; jelenet nélkül nincs szakasz', () => {
      const n = (i, extra = {}) => ({id: 'k' + i, ido: i, npcId: 'a', kerdes: 'KÉRDÉS' + i + 'Z', kimondott: 0, valaszok: [{cim: 'Alapértelmezett', mondat: 'MONDAT' + i + 'Z'}], ...extra});
      const naplo = [n(1, {megjegyzes: 'JAVÍTÁS-1Z'}), n(2), n(3)];
      const k = L().kontextus(PROFIL, naplo, [], '', false, {korok: [{...naplo[0], npcNev: 'Próba Bölcs'}, {...naplo[1], npcNev: 'Próba Bölcs'}], kihagyId: ''});
      has(k, 'EBBEN A JELENETBEN'); eq((k.match(/KÉRDÉS1Z/g) || []).length, 1); eq((k.match(/MONDAT2Z/g) || []).length, 1); eq((k.match(/KÉRDÉS3Z/g) || []).length, 2, 'a jeleneten kívüli kör az előzményben (mondott + friss)');
      has(k, 'JAVÍTÁS-1Z'); hasNot(L().kontextus(PROFIL, naplo, [], ''), 'EBBEN A JELENETBEN'); hasNot(L().kontextus(PROFIL, naplo, [], '', false, {korok: []}), 'EBBEN A JELENETBEN');
      const b = L().valaszBemenet(PROFIL, naplo, [], '', 'MOSTANI-KÉRDÉS', 'Hős', {mennyit: 'amennyit', kapcsolat: 'semleges'}, false, {korok: [{...naplo[0], npcNev: 'X'}]});
      has(b, 'EBBEN A JELENETBEN'); ok(b.indexOf('EBBEN A JELENETBEN') < b.indexOf('MOSTANI-KÉRDÉS'), 'sorrend');
    });
    test('a webes, a témajavaslat, a vázlat és a profiljavaslat kérésébe nem kerül jelenet (a függvények nem is kapnak ilyet)', () => {
      const f = [L().webUzenet, L().netesTemaUzenet, L().profilVazlatUzenet, L().profilJavaslatUzenet].map(x => x.length);
      eq(f, [1, 1, 4, 3], 'a paramétereik között nincs jelenet'); hasNot(L().webUzenet('T'), 'JELENETBEN'); hasNot(L().netesTemaUzenet('K'), 'JELENETBEN');
    });
    test('legutobbiBeszelgetes és beszelgetesLista: a legutóbbi kör szerint, a régi bejegyzések virtuális csoportja a végén, NPC-nevekkel; kétszer futtatva ugyanaz', () => {
      const bs = [{id: 'b1', cim: 'Régebbi', letrehozva: 1}, {id: 'b2', cim: 'Újabb', letrehozva: 2}, {id: 'b3', cim: 'Üres', letrehozva: 50}];
      const nl = [{id: 'a', ido: 10, npcId: 'n1', beszelgetesId: 'b2'}, {id: 'b', ido: 30, npcId: 'n2', beszelgetesId: 'b1'}, {id: 'c', ido: 20, npcId: 'n1', beszelgetesId: 'b1'}, {id: 'd', ido: 99, npcId: 'n1'}, {id: 'e', ido: 5, npcId: 'n2', beszelgetesId: 'nincsIlyen'}];
      eq(L().legutobbiBeszelgetes(bs, nl), 'b1'); eq(L().legutobbiBeszelgetes([], nl), 'b1', 'az árva (dokumentum nélküli) beszélgetés is számít'); eq(L().legutobbiBeszelgetes(bs, [{id: 'd', ido: 99}]), ''); eq(L().legutobbiBeszelgetes(bs, [{id: 'z', ido: 99, beszelgetesId: 'arva'}]), 'arva'); eq(L().legutobbiBeszelgetes(null, null), '');
      const l = L().beszelgetesLista(bs, nl, [{id: 'n1', nev: 'Egy'}, {id: 'n2', nev: 'Kettő'}]);
      eq(l.map(x => x.id), ['b1', 'b2', 'nincsIlyen', ''], 'a 0 körös beszélgetés (b3) nem kerül a listába');
      eq(l.map(x => x.korok), [2, 1, 1, 1]); eq(l[0].npcNevek, ['Egy', 'Kettő']); eq(l[0].utolso, 30); eq([l[3].regi, l[3].cim, l[0].regi], [true, 'Korábbi kérdések', false]);
      eq(L().beszelgetesLista(bs, [], []), []); eq(L().beszelgetesLista(null, null, null), []);
    });
    test('kimondottSzoveg: végleges → saját szöveg → a kimondott kártya mondata → üres', () => {
      const n = {kimondott: 0, valaszok: [{mondat: 'KÁRTYA'}]};
      eq([L().kimondottSzoveg({...n, vegleges: 'V', sajatSzoveg: 'S'}), L().kimondottSzoveg({...n, sajatSzoveg: 'S'}), L().kimondottSzoveg(n), L().kimondottSzoveg({valaszok: [{mondat: 'x'}]}), L().kimondottSzoveg(null)], ['V', 'S', 'KÁRTYA', '', '']);
    });
  });

describe('NPC válasz – ál-Kapu (?test=1)', () => {
    test('az oldal ál-Kapuval indul, a tájékoztató rejtve, az app látszik', () => {
      ok(NV.Kapu && NV.Kapu.teszt === true, 'nincs ál-Kapu');
      eq(NV.document.getElementById('tajekoztato').hidden, true); eq(NV.document.getElementById('app').hidden, false);
    });
    test('sample és sample.json: a valódi API alakja ({text, truncated, sources?}, limits), előre megírt válasz, naplózva', async () => {
      const K = NV.NpcFelulet.alKapu(), L1 = L(); const tartalom = [];
      const r = await K.sample('üzenet-1', {...L1.kerdesBeallitas(), onText: x => tartalom.push(x)});
      eq([typeof r.text, r.truncated, r.sources], ['string', false, undefined]);
      eq(r.text.split('\n').map(s => L1.kartyaSorbol(s).cim), ['Alapértelmezett', 'Őszinte', 'Kitérő', 'Alkut kínál']);
      eq(tartalom.length > 4, true); eq(tartalom.at(-1).text, r.text); eq(tartalom.map(x => x.delta).join(''), r.text);
      const w = await K.sample('üzenet-2', L1.webBeallitas()); eq(w.sources, [{url: 'https://pelda.hu/lore', title: 'Próba forrás'}]);
      eq((await K.sample.json('mi a keresési témát', {modelTier: 'quick'})).tema.length > 0, true);
      eq((await K.sample.limits()).webSearch, true);
      eq(K.naplo.map(n => n.tipus), ['sample', 'sample', 'json']);
      eq([K.naplo[0].input, K.naplo[0].opts.model, K.naplo[1].opts, K.naplo[2].opts], ['üzenet-1', undefined, {modelTier: 'default', webSearch: true}, {modelTier: 'quick'}]);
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
    test('nincs Haiku: minden válasz- és javaslathívás modelTier: default, model nélkül; a témajavaslat quick; nincs ⚡ kapcsoló', async () => {
      const k = await nIndit({}, k => { seed(k); k.elore.json = (input) => input.includes('keresési témát') ? {tema: 'Téma'} : {javaslatok: []}; });
      eq(ND().getElementById('gyors'), null);
      await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      eq([k.naplo[0].opts.model, k.naplo[0].opts.modelTier], [undefined, 'default']);
      nclick('[data-act="mondta"][data-i="0"]'); await until(() => k.naplo.some(x => x.tipus === 'json') && !nS().fut, 3000, 'javaslat');
      const j = hivasok(k, 'json')[0]; eq([j.opts.model, j.opts.modelTier], [undefined, 'default']);
      forras('net'); nclick('#kuldGomb'); await kesz(k);
      const t = hivasok(k, 'json').at(-1); eq(t.opts.modelTier, 'quick'); eq(t.opts.model, undefined);
      nclick('#kuldGomb'); await kesz(k);
      for (const n of hivasok(k, 'sample')) eq([n.opts.model, n.opts.modelTier], [undefined, 'default']);
      eq(k.naplo.some(n => JSON.stringify(n.opts).includes('haiku')), false);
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
    test('átírt név és azonnali küldés: lassan olvasott jegyzeteknél is csak a megkérdezett NPC jegyzete megy el; Megállítás a jegyzetolvasás közben', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['npc/n2'] = {...PROFIL, nev: 'Másik Kovács', aliasok: []}; k.tar['beallitas/alap'] = KEZDO; });
      let enged; const kapu = new Promise(r => { enged = r; });
      await F().fajlokBetolt([fakeFile('NPC-k/Próba Bölcs.md', 'BÖLCS-TITKA'), {...fakeFile('NPC-k/Másik Kovács.md', ''), text: async () => { await kapu; return 'KOVÁCS-JEGYZETE'; }}]);
      await kerdez(k); await until(() => nS().jegyzetek.length === 1, 3000, 'a Bölcs jegyzete az előnézetben');
      nset('#npcKereso', 'Másik Kovács'); nclick('#kuldGomb');
      await until(() => nS().fut && nS().npcId === 'n2', 3000, 'a küldés elindult');
      eq(valaszHivas(k).length, 0, 'amíg a jegyzet olvasódik, nem megy ki kérés');
      nclick('#megallGomb'); enged(); await kesz(k);
      eq([valaszHivas(k).length, q('hibaSor').hidden], [0, true], 'megállítva nem megy ki');
      nclick('#kuldGomb'); await kesz(k);
      eq(valaszHivas(k).length, 1); has(valaszHivas(k)[0].input, 'KOVÁCS-JEGYZETE'); hasNot(valaszHivas(k)[0].input, 'BÖLCS-TITKA');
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
    test('webSearch nélkül, false-szal és elutasító limits()-szel is választható a 🌐 és a ⚖; figyelmeztetés; a webes hívás elindul, csak a témát viszi; üres téma nem megy', async () => {
      const esetek = [['nem jelzett', {maxPromptBytes: 262144, modelTiers: ['default']}, 'nem jelezte'], ['nem elérhető', {maxPromptBytes: 262144, webSearch: false}, 'nincs webes keresés'], ['nem jelzett', null, 'nem jelezte']];
      for (const [cim, lim, szoveg] of esetek) {
        const k = await nIndit(lim ? {limits: lim} : {}, k => { seed(k); if (!lim) k.elore.limitsHiba = {code: 'x', message: 'm'}; });
        eq([q('forras-net').disabled, q('forras-mindketto').disabled, q('forras-jegyzet').disabled], [false, false, false], cim);
        has(q('forrasMagyarazat').textContent, '⚠'); has(q('forrasMagyarazat').textContent, szoveg);
        await kerdez(k, 'KÉRDÉS-SZÖVEG'); forras('net'); nclick('#kuldGomb'); await kesz(k);
        eq(q('hibaSor').hidden, true); nset('#tema', 'Bahamut papsága'); nclick('#kuldGomb'); await kesz(k);
        const web = hivasok(k, 'sample', n => n.opts.webSearch); eq(web.length, 1, cim);
        eq(web[0].input, L().webUzenet('Bahamut papsága')); hasNot(web[0].input, 'KÉRDÉS-SZÖVEG');
      }
      const k2 = await nIndit({}, seed); await kerdez(k2); forras('net'); nclick('#kuldGomb'); await kesz(k2);
      has(q('forrasMagyarazat').textContent, 'csak az megy'); hasNot(q('forrasMagyarazat').textContent, '⚠');
      nset('#tema', '   '); nclick('#kuldGomb'); await kesz(k2);
      eq(hivasok(k2, 'sample').length, 0); has(q('hibaSor').textContent, 'témát');
      const k3 = await nIndit({sample: false}, seed); eq([q('forras-net').disabled, q('forras-mindketto').disabled], [true, true]);
    });
    test('források nélküli webes hívás (nincs / üres sources): figyelmeztető sor, „saját tudásából” cím, webForrasNelkul a naplóban és a Napló fülön; sources-szal egyik sem', async () => {
      for (const web of [{text: 'WEB-SZÖVEG'}, {text: 'WEB-SZÖVEG', sources: []}]) {
        const k = await nIndit({}, k => { seed(k); k.elore.web = web; });
        await kerdez(k); forras('net'); nclick('#kuldGomb'); await kesz(k); nclick('#kuldGomb'); await kesz(k);
        eq(q('webNelkulSor').hidden, false); has(q('webNelkulSor').textContent, 'Nem volt valódi webes keresés: Claude a saját tudásából válaszolt, források nélkül.');
        const v = valaszHivas(k)[0].input; has(v, 'LORE-ÖSSZEFOGLALÓ (Claude saját tudásából, nem webes keresésből)'); hasNot(v, 'WEBES LORE-ÖSSZEFOGLALÓ'); has(v, 'WEB-SZÖVEG');
        eq(k.tar[naploDokik(k)[0]].beallitas.webForrasNelkul, true);
        nclick('[data-ful="naplo"]'); nset('#naploNpc', 'n1', 'change'); has(q('naploLista').textContent, '🌐 források nélkül');
      }
      const k = await nIndit({}, k => { seed(k); k.elore.web = {text: 'WEB-SZÖVEG', sources: [{url: 'https://pelda.hu/a', title: 'A'}]}; });
      await kerdez(k); forras('net'); nclick('#kuldGomb'); await kesz(k); nclick('#kuldGomb'); await kesz(k);
      eq(q('webNelkulSor').hidden, true); hasNot(valaszHivas(k)[0].input, 'saját tudásából'); has(valaszHivas(k)[0].input, 'WEBES LORE-ÖSSZEFOGLALÓ');
      eq(k.tar[naploDokik(k)[0]].beallitas.webForrasNelkul, false);
      nclick('[data-ful="naplo"]'); nset('#naploNpc', 'n1', 'change'); hasNot(q('naploLista').textContent, 'források nélkül');
      const k4 = await nIndit({}, seed); await kerdez(k4); nclick('#kuldGomb'); await kesz(k4);
      eq(q('webNelkulSor').hidden, true); eq(k4.tar[naploDokik(k4)[0]].beallitas.webForrasNelkul, false);
    });
    test('forrás nélküli jelző: 🌐 forrás nélkül → 📓 → 🌐 Újra: a cím „saját tudásából”, a naplóban true; 📓 kérdésnél és NPC-váltás után rejtve; a hálós Újra megtartja; a magyarázat töltés közben üres, sample nélkül „nem elérhető”', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['npc/n2'] = {...PROFIL, nev: 'Másik Próba'}; k.elore.web = {text: 'WEB-SZÖVEG', sources: []}; });
      await kerdez(k); forras('net'); nclick('#kuldGomb'); await kesz(k); nclick('#kuldGomb'); await kesz(k);
      eq(q('webNelkulSor').hidden, false);
      forras('jegyzet'); nclick('#kuldGomb'); await kesz(k);
      eq(q('webNelkulSor').hidden, true);
      eq(Object.values(k.tar).filter(x => x && x.valaszok && x.beallitas.forras === 'jegyzet').map(x => x.beallitas.webForrasNelkul), [false]);
      forras('net'); nclick('[data-act="ujra"]'); await kesz(k);
      has(valaszHivas(k).at(-1).input, 'LORE-ÖSSZEFOGLALÓ (Claude saját tudásából, nem webes keresésből)'); hasNot(valaszHivas(k).at(-1).input, 'WEBES LORE-ÖSSZEFOGLALÓ');
      eq(q('webNelkulSor').hidden, false);
      eq(Object.values(k.tar).filter(x => x && x.valaszok && x.beallitas.forras === 'net').every(x => x.beallitas.webForrasNelkul === true), true);
      nset('#npcValaszto', 'n2', 'change'); eq(q('webNelkulSor').hidden, true);
      const k2 = await nIndit({sample: false}, seed); has(q('forrasMagyarazat').textContent, 'nem elérhető');
      const k3 = F().alKapu(); F().indit(k3, {ujraKeses: 1}); eq(q('forrasMagyarazat').textContent, '');
      await until(() => nS().limit, 3000, 'limits');
    });
    test('⚙ Beállítások: a webes keresés állapota a platform szerint (elérhető / nem jelzett / nem elérhető)', async () => {
      await nIndit({}, seed); nclick('[data-ful="beall"]'); has(q('beallTartalom').textContent, 'Webes keresés a platform szerint: elérhető');
      await nIndit({limits: {maxPromptBytes: 1}}, seed); has(q('beallTartalom').textContent, 'a platform szerint: nem jelzett');
      await nIndit({limits: {webSearch: false}}, seed); has(q('beallTartalom').textContent, 'a platform szerint: nem elérhető');
      await nIndit({}, k => { seed(k); k.elore.limitsHiba = {code: 'x'}; }); has(q('beallTartalom').textContent, 'a platform szerint: nem jelzett');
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
    test('beállítások: a mappanév csak név (útvonal nem), a gombok a kiválasztott mappa almappáit kínálják, a változás mentve; a régi ⚡ mező eltűnik', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['beallitas/alap'] = {gyors: true}; });
      eq([ND().getElementById('gyors'), nq('[data-beall="gyors"]'), nS().beall.gyors], [null, null, undefined]);
      await F().fajlokBetolt([fakeFile('NPC-k/a.md', 'x'), fakeFile('Összefoglalók/b.md', 'y'), fakeFile('.rejtett/c.md', 'z'), fakeFile('gyoker.md', 'w')]);
      eq(nqa('[data-act="mappaValaszt"][data-tipus="npc"]').map(b => b.dataset.nev), ['NPC-k', 'Összefoglalók']);
      nclick('[data-act="mappaValaszt"][data-tipus="npc"][data-nev="NPC-k"]');
      await until(() => k.tar['beallitas/alap'] && k.tar['beallitas/alap'].mappak.npc[0] === 'NPC-k', 3000, 'mentés');
      nset('[data-mappa="session"]', 'Összefoglalók, Más', 'change'); await until(() => k.tar['beallitas/alap'].mappak.session.length === 2, 3000, 'szöveges mentés');
      const iras = k.irasok.length;
      nset('[data-mappa="regi"]', '/abszolut/utvonal', 'change');
      has(q('hibaSor').textContent, 'nem útvonalat'); eq(k.irasok.length, iras); eq(k.tar['beallitas/alap'].mappak.regi, []);
      has(q('beallTartalom').textContent, 'nem útvonalat');
      await until(() => k.tar['beallitas/alap'].gyors === undefined, 3000, 'a régi gyors mező nem marad meg');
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
      eq(nq('[data-mappa="npc"]').disabled, true); has(q('beallTartalom').textContent, 'betöltése után');
      nset('[data-mappa="npc"]', 'X', 'change'); eq(k.irasok, []);
      const k2 = await nIndit({}, k => { k.elore.dbHiba = mi => mi === 'get' ? {code: 'revoked'} : null; });
      eq(nS().betoltes, 'hiba'); eq(nq('[data-mappa="npc"]').disabled, true);
      nset('[data-mappa="npc"]', 'X', 'change'); eq(k2.irasok, []); eq(k2.tar, {});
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
    // ---------- 11. új NPC a kérdésből ----------
    const ablak = () => q('ujNpcAblak');
    const npcDokik = k => Object.keys(k.tar).filter(x => x.startsWith('npc/'));
    const nevBe = (nev, kerdes = 'Mit tudsz a toronyról?') => { nset('#npcKereso', nev); nset('#kerdes', kerdes); };
    test('ismeretlen név: ablak „Még nincs ilyen NPC: X. Létrehozzam?”, nincs hibaüzenet, nincs írás és hívás addig', async () => {
      const k = await nIndit({}, seed);
      nevBe('Kitalált Kobold'); nclick('#kuldGomb');
      eq(ablak().hidden, false); eq(q('ujNpcSzoveg').textContent, 'Még nincs ilyen NPC: Kitalált Kobold. Létrehozzam?');
      eq(q('hibaSor').hidden, true); eq(q('hibaSor').textContent, ''); eq(q('ujNpcHasonlo').hidden, true);
      eq(k.irasok, []); eq(k.naplo.length, 0);
    });
    test('„Létrehozás és kérdés”: npc/* írás csak a névvel (semleges kapcsolat), utána a kérdés a szokásos módon lefut a naplóval', async () => {
      const k = await nIndit({}, seed);
      nevBe('Kitalált Kobold', 'KOBOLD-KÉRDÉS'); nclick('#kuldGomb');
      nclick('[data-act="ujNpcLetrehoz"]'); await until(() => nS().fut || k.naplo.length, 3000, 'a kérdés indul'); await kesz(k);
      const uj = npcDokik(k).filter(x => x !== 'npc/n1'); eq(uj.length, 1);
      const p = k.tar[uj[0]]; eq(p.nev, 'Kitalált Kobold'); eq(p.kapcsolat.csapat, 'semleges');
      eq([p.szerep, p.tud, p.akar, p.szemelyiseg, p.beszedstilus, p.titkok, p.dmJegyzet, p.aliasok, p.kapcsolat.jatekosok], ['', '', '', '', '', '', '', [], []]);
      eq(k.irasok.filter(x => x.startsWith('set npc/')), ['set ' + uj[0]]);
      eq(ablak().hidden, true); eq(q('hibaSor').hidden, true);
      eq(valaszHivas(k).length, 1); has(valaszHivas(k)[0].input, 'KOBOLD-KÉRDÉS'); has(valaszHivas(k)[0].input, 'Kitalált Kobold');
      const d = naploDokik(k); eq(d.length, 1); eq(k.tar[d[0]].npcId, uj[0].slice(4)); eq(nqa('#eredmeny .kartya').length, 4);
    });
    test('„Mégse”: nincs írás, nincs hívás, az ablak bezárul', async () => {
      const k = await nIndit({}, seed);
      nevBe('Kitalált Kobold'); nclick('#kuldGomb'); nclick('[data-act="ujNpcMegse"]');
      eq(ablak().hidden, true); eq(k.irasok, []); eq(k.naplo.length, 0); eq(nS().fut, false); eq(q('hibaSor').hidden, true);
    });
    test('hasonló névnél „Erre gondoltál: Y?” – a meglévő NPC-t választja és küld, új NPC nélkül', async () => {
      const k = await nIndit({}, seed);
      nevBe('Próba Bölc'); nclick('#kuldGomb');
      eq(ablak().hidden, false); eq(q('ujNpcHasonlo').hidden, false); eq(q('ujNpcHasonlo').textContent, 'Erre gondoltál: Próba Bölcs?');
      nclick('#ujNpcHasonlo'); await until(() => k.naplo.length === 1, 3000, 'a kérdés indul'); await kesz(k);
      eq(npcDokik(k), ['npc/n1']); eq(k.irasok.filter(x => x.includes('npc/')), []); eq(nS().npcId, 'n1'); eq(q('npcKereso').value, 'Próba Bölcs');
      eq(naploDokik(k).length, 1); eq(k.tar[naploDokik(k)[0]].npcId, 'n1'); eq(ablak().hidden, true);
    });
    test('meglévő név (kis- és nagybetű, szélső szóköz nem számít) vagy alias esetén nincs ablak, a kérdés megy', async () => {
      const k = await nIndit({}, seed);
      for (const nev of ['  próba bölcs ', 'ÖREG']) {
        nevBe(nev); nclick('#kuldGomb'); eq(ablak().hidden, true, nev); await kesz(k);
      }
      eq(valaszHivas(k).length, 2); eq(npcDokik(k), ['npc/n1']); eq(k.irasok.filter(x => x.includes('npc/')), []);
      for (const d of naploDokik(k)) eq(k.tar[d].npcId, 'n1');
    });
    test('üres NPC-névnél a mostani viselkedés marad („Válassz NPC-t.”), ablak nélkül', async () => {
      const k = await nIndit({}, seed);
      nset('#kerdes', 'Valami'); nclick('#kuldGomb');
      eq(ablak().hidden, true); has(q('hibaSor').textContent, 'Válassz NPC-t'); eq(k.naplo.length, 0);
    });
    test('a név átírása bezárja az ablakot; a datalist felkínálja a neveket és az aliasokat', async () => {
      await nIndit({}, seed);
      eq(nqa('#npcNevek option').map(o => o.value), ['Próba Bölcs', 'Öreg']);
      nevBe('Kitalált Kobold'); nclick('#kuldGomb'); eq(ablak().hidden, false);
      nset('#npcKereso', 'Kitalált Kobol'); eq(ablak().hidden, true);
    });

    // ---------- 12. végleges válasz és megjegyzés ----------
    const mondtaKattint = async (k, i) => { const db = hivasok(k, 'json').length; nclick('[data-act="mondta"][data-i="' + i + '"]'); await until(() => hivasok(k, 'json').length > db && !nS().fut, 3000, 'profiljavaslat kész'); };
    test('végleges válasz: a „✓ Ezt mondta” előtölti, de a DM saját szövegét nem írja felül; a korábbi előtöltést igen', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      eq(q('veglegesPanel').hidden, false); eq(q('vegleges').value, '');
      await mondtaKattint(k, 1);
      eq(q('vegleges').value, 'Elmondom, amit tudok.');
      await mondtaKattint(k, 2);
      eq(q('vegleges').value, 'Erről inkább ne beszéljünk.', 'a korábbi előtöltés cserélődik');
      nset('#vegleges', 'SAJÁT-VÉGLEGES'); await mondtaKattint(k, 0);
      eq(q('vegleges').value, 'SAJÁT-VÉGLEGES', 'a saját szöveg marad');
    });
    test('végleges válasz és megjegyzés: Mentés csak változásnál, update-tel írja a vegleges és megjegyzes mezőt', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      eq(q('veglegesMent').disabled, true); const elotte = k.irasok.length;
      nset('#vegleges', '  VÉGLEGES-MONDAT '); nset('#megjegyzes', 'MEGJEGYZÉS-SZÖVEG');
      eq(q('veglegesMent').disabled, false); nclick('#veglegesMent'); await until(() => k.irasok.length > elotte, 3000, 'mentés');
      const id = naploDokik(k)[0]; eq([k.tar[id].vegleges, k.tar[id].megjegyzes], ['VÉGLEGES-MONDAT', 'MEGJEGYZÉS-SZÖVEG']);
      eq(k.irasok.at(-1), 'update ' + id); eq(q('veglegesMent').disabled, true);
      const db = k.irasok.length; nclick('#veglegesMent'); await Promise.resolve(); eq(k.irasok.length, db, 'változatlanul nincs írás');
      nset('#megjegyzes', 'MÁSIK'); eq(q('veglegesMent').disabled, false);
    });
    test('a következő kérés bemenetében a végleges mondat és a „Mesélői javítások” megjegyzés szerepel; a profiljavaslatban is a megjegyzés', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k, 'ELSŐ-KÉRDÉS'); nclick('#kuldGomb'); await kesz(k);
      await mondtaKattint(k, 1);
      nset('#vegleges', 'VÉGLEGES-MONDAT-X'); nset('#megjegyzes', 'MEGJEGYZÉS-Y'); nclick('#veglegesMent'); await until(() => k.tar[naploDokik(k)[0]].megjegyzes === 'MEGJEGYZÉS-Y');
      nset('#kerdes', 'MÁSODIK-KÉRDÉS'); nclick('#kuldGomb'); await kesz(k);
      const v = valaszHivas(k)[1].input;
      has(v, 'VÉGLEGES-MONDAT-X'); hasNot(v, 'Elmondom, amit tudok.'); has(v, 'Mesélői javítások'); has(v, 'MEGJEGYZÉS-Y');
      await mondtaKattint(k, 0);
      const j = k.naplo.filter(x => x.tipus === 'json' && x.input.includes('Módosítható mezők')).at(-1).input;
      has(j, 'Mesélői javítások'); has(j, 'MEGJEGYZÉS-Y');
    });
    test('a webes hívás bemenetében nincs végleges válasz és megjegyzés', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['naplo/a'] = {...NAPLO_ELOZO, vegleges: 'RÉGI-VÉGLEGES', megjegyzes: 'RÉGI-MEGJEGYZÉS'}; });
      await kerdez(k); forras('net'); nclick('#kuldGomb'); await kesz(k); nclick('#kuldGomb'); await kesz(k);
      const web = hivasok(k, 'sample', n => n.opts.webSearch); eq(web.length, 1);
      hasNot(web[0].input, 'RÉGI-VÉGLEGES'); hasNot(web[0].input, 'RÉGI-MEGJEGYZÉS'); hasNot(web[0].input, 'Mesélői javítások');
      has(valaszHivas(k)[0].input, 'RÉGI-MEGJEGYZÉS');
    });
    test('a napló fülön a végleges válasz és a megjegyzés is látszik', async () => {
      await nIndit({}, k => { seed(k); k.tar['naplo/a'] = {...NAPLO_ELOZO, vegleges: 'NAPLÓ-VÉGLEGES', megjegyzes: 'NAPLÓ-MEGJEGYZÉS'}; });
      nset('#naploNpc', 'n1', 'change');
      has(q('naploLista').textContent, 'NAPLÓ-VÉGLEGES'); has(q('naploLista').textContent, 'NAPLÓ-MEGJEGYZÉS');
    });
    test('XSS: <img onerror> a végleges válaszban és a megjegyzésben sem fut le (napló, mezők, következő kérés)', async () => {
      NV.__xss = 0;
      const k = await nIndit({}, k => { seed(k); k.tar['naplo/a'] = {...NAPLO_ELOZO, vegleges: XSS, megjegyzes: XSS}; });
      nset('#naploNpc', 'n1', 'change'); await kerdez(k); nclick('#kuldGomb'); await kesz(k);
      await mondtaKattint(k, 0);
      nset('#vegleges', XSS); nset('#megjegyzes', XSS); nclick('#veglegesMent'); await until(() => k.irasok.some(x => x.startsWith('update naplo/')));
      nclick('[data-ful="naplo"]'); nset('#naploNpc', 'n1', 'change');
      eq(NV.__xss, 0); eq(nqa('img').length, 0); eq(nqa('[onerror]').length, 0); has(q('naploLista').textContent, XSS);
    });
    test('normNaplo: vegleges és megjegyzes hosszkorláttal, szövegként; kétszer futtatva ugyanaz', () => {
      const n = L().normNaplo({vegleges: '  ' + hosszu(5000), megjegyzes: hosszu(5000), kerdes: 'k'});
      eq([n.vegleges.length, n.megjegyzes.length], [L().KORLAT.mezo, L().KORLAT.mezo]); eq(L().normNaplo(n), n);
      eq([L().normNaplo({vegleges: 5, megjegyzes: {}}).vegleges, L().normNaplo({megjegyzes: null}).megjegyzes], ['', '']);
    });

    // ---------- javítókör ----------
    const kuldEsVar = async (k, sel) => { const db = valaszHivas(k).length; nclick(sel); await until(() => valaszHivas(k).length > db && !nS().fut && !nS().mentesFolyik, 4000, 'a kérdés lefutott'); };
    const jsonJav = szam => input => input.includes('Módosítható mezők') ? {javaslatok: [{mezo: 'tud', uj: 'ÚJ-TUDÁS-' + (++szam.n), indok: 'i'}, {mezo: 'akar', uj: 'ÚJ-AKARÁS-' + szam.n, indok: 'i'}]} : {tema: 'x'};
    const javDokik = k => Object.keys(k.tar).filter(x => x.startsWith('javaslat/'));
    test('mentetlen piszkozat nem vész el: Újra kérdezem (✓ után is), új kérdés és NPC-váltás előtt automatikusan mentődik; a fülváltást túléli', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['npc/n2'] = {...PROFIL, nev: 'Másik Kitalált', aliasok: []}; });
      await kerdez(k); await kuldEsVar(k, '#kuldGomb'); const d1 = naploDokik(k)[0];
      await mondtaKattint(k, 1); nset('#vegleges', 'PISZKOZAT-1'); nset('#megjegyzes', 'JEGYZET-1');
      nclick('[data-ful="naplo"]'); nclick('[data-ful="kerdes"]'); eq([q('vegleges').value, q('megjegyzes').value], ['PISZKOZAT-1', 'JEGYZET-1']);
      await kuldEsVar(k, '[data-act="ujra"]');
      eq([k.tar[d1].vegleges, k.tar[d1].megjegyzes], ['PISZKOZAT-1', 'JEGYZET-1'], '✓ után, Újra kérdezem');
      const d2 = naploDokik(k).find(x => x !== d1); ok(d2, 'új napló');
      nset('#vegleges', 'PISZKOZAT-2'); nset('#kerdes', 'ÚJ-KÉRDÉS'); await kuldEsVar(k, '#kuldGomb');
      eq(k.tar[d2].vegleges, 'PISZKOZAT-2', 'új kérdés'); const d3 = 'naplo/' + nS().naploId; ok(d3 !== d2 && d3 !== d1);
      nset('#megjegyzes', 'JEGYZET-3'); nset('#npcValaszto', 'n2', 'change');
      await until(() => k.tar[d3].megjegyzes === 'JEGYZET-3', 3000, 'NPC-váltás előtti mentés');
      // ✓ nélküli Újra kérdezem: ugyanaz a dokumentum marad, a piszkozat benne van
      nset('#npcValaszto', 'n1', 'change'); await kerdez(k, 'MÁS'); await kuldEsVar(k, '#kuldGomb'); const d4 = 'naplo/' + nS().naploId;
      nset('#vegleges', 'PISZKOZAT-4'); await kuldEsVar(k, '[data-act="ujra"]');
      eq(['naplo/' + nS().naploId, k.tar[d4].vegleges], [d4, 'PISZKOZAT-4']);
    });
    test('Mentés után a még teljesen függő profiljavaslat törlődik, és újat kér a mentett végleges válasszal és megjegyzéssel', async () => {
      const szam = {n: 0}, k = await nIndit({}, k => { seed(k); k.elore.json = jsonJav(szam); });
      await kerdez(k); await kuldEsVar(k, '#kuldGomb'); await mondtaKattint(k, 0);
      const j1 = javDokik(k); eq(j1.length, 1);
      nset('#megjegyzes', 'ÚJ-MEGJEGYZÉS-Q'); nset('#vegleges', 'ÚJ-VÉGLEGES-Q'); const db = hivasok(k, 'json').length; nclick('#veglegesMent');
      await until(() => hivasok(k, 'json').length > db && !nS().fut && !nS().mentesFolyik, 3000, 'új javaslatkérés');
      const bemenet = hivasok(k, 'json').at(-1).input; has(bemenet, 'ÚJ-MEGJEGYZÉS-Q'); has(bemenet, 'Mesélői javítások'); has(bemenet, 'ÚJ-VÉGLEGES-Q');
      const j2 = javDokik(k); eq(j2.length, 1); ok(j2[0] !== j1[0], 'a régi függő javaslat törölve'); eq(k.tar[j2[0]].mezok.tud, 'ÚJ-TUDÁS-2');
      ok(k.irasok.includes('delete ' + j1[0]));
    });
    test('ha az új javaslat kérése elbukik, a régi függő javaslat megmarad (dokumentum és képernyő)', async () => {
      const szam = {n: 0}, k = await nIndit({}, k => { seed(k); k.elore.json = jsonJav(szam); });
      await kerdez(k); await kuldEsVar(k, '#kuldGomb'); await mondtaKattint(k, 0);
      const j1 = javDokik(k); eq(j1.length, 1); const db = hivasok(k, 'json').length;
      k.elore.hiba = {code: 'upstream_error', message: 'm'};
      nset('#megjegyzes', 'MEGJ-HIBA'); nclick('#veglegesMent');
      await until(() => hivasok(k, 'json').length > db && !nS().fut && !nS().mentesFolyik, 3000, 'új kérés bukott');
      eq(javDokik(k), j1); ok(!k.irasok.includes('delete ' + j1[0]), 'nincs törlés'); eq(nS().javaslat.filter(j => j.allapot === 'var').length, 1);
    });
    test('futás közben (profiljavaslat készül) a végleges Mentés gombja tiltott és nem ment', async () => {
      const szam = {n: 0}, k = await nIndit({}, k => { seed(k); k.elore.json = jsonJav(szam); });
      await kerdez(k); await kuldEsVar(k, '#kuldGomb');
      k.elore.lassu = true; nclick('[data-act="mondta"][data-i="0"]');
      await until(() => nS().fut && hivasok(k, 'json').length > 0, 3000, 'javaslat fut');
      nset('#megjegyzes', 'KÖZBEN'); eq(q('veglegesMent').disabled, true);
      const naploIras = () => k.irasok.filter(x => x.startsWith('update naplo/')).length, db = naploIras();
      q('veglegesMent').disabled = false; nclick('#veglegesMent'); await Promise.resolve(); eq(naploIras(), db, 'futás közben nincs mentés (a kezelő is véd)');
      nclick('#megallGomb'); await until(() => !nS().fut, 3000, 'vége'); eq(q('veglegesMent').disabled, false);
    });
    test('részben elfogadott vagy elvetett javaslatnál a Mentés nem kér újat és nem töröl', async () => {
      const szam = {n: 0}, k = await nIndit({}, k => { seed(k); k.elore.json = jsonJav(szam); });
      await kerdez(k); await kuldEsVar(k, '#kuldGomb'); await mondtaKattint(k, 0);
      const j1 = javDokik(k)[0]; nclick('[data-act="javElvet"][data-mezo="akar"]'); await until(() => Object.keys(k.tar[j1].mezok).length === 1, 3000, 'részleges lezárás');
      eq(k.tar[j1].mezoDb, 2); const db = hivasok(k, 'json').length;
      nset('#megjegyzes', 'MEGJEGYZÉS-R'); nclick('#veglegesMent'); await until(() => q('veglegesMent').disabled && !nS().mentesFolyik, 3000, 'mentés');
      eq(hivasok(k, 'json').length, db); eq(javDokik(k), [j1]); eq(k.tar[naploDokik(k)[0]].megjegyzes, 'MEGJEGYZÉS-R');
    });
    test('sikertelen mentés: a memória nem változik, a gomb aktív marad, magyar hibaüzenet, nincs „mentve” szöveg', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k); await kuldEsVar(k, '#kuldGomb');
      k.elore.dbHiba = (mi, ut) => mi === 'update' && ut.startsWith('naplo/') ? {code: 'quota_exceeded'} : null;
      nset('#megjegyzes', 'NEM-MENTŐDIK'); nclick('#veglegesMent'); await until(() => !q('hibaSor').hidden && !nS().mentesFolyik, 3000, 'hiba');
      eq(q('veglegesMent').disabled, false); has(q('hibaSor').textContent, 'Betelt'); hasNot(q('allapotUzenet').textContent, 'mentve');
      eq([nS().naplo.find(n => n.id === nS().naploId).megjegyzes, k.tar[naploDokik(k)[0]].megjegyzes], ['', '']);
      k.elore.dbHiba = null; nclick('#veglegesMent'); await until(() => q('veglegesMent').disabled, 3000, 'második próba');
      eq(k.tar[naploDokik(k)[0]].megjegyzes, 'NEM-MENTŐDIK');
    });
    test('XSS: <img onerror> az új NPC nevében az ablakban, a „Erre gondoltál” gombon és a datalistben sem fut le', async () => {
      NV.__xss = 0;
      const k = await nIndit({}, k => { seed(k, {nev: XSS, aliasok: [XSS + '2']}); });
      nevBe(XSS + 'x'); nclick('#kuldGomb');
      eq(ablak().hidden, false); has(q('ujNpcSzoveg').textContent, XSS); has(q('ujNpcHasonlo').textContent, XSS);
      eq(nqa('#npcNevek option').map(o => o.value), [XSS, XSS + '2']);
      eq(NV.__xss, 0); eq(nqa('img').length, 0); eq(nqa('[onerror]').length, 0);
    });
    test('dupla kattintás a „Létrehozás és kérdés” gombon: csak egy npc/* írás és egy kérdés', async () => {
      const k = await nIndit({}, seed);
      nevBe('Kitalált Kobold'); nclick('#kuldGomb'); const g = nq('[data-act="ujNpcLetrehoz"]'); nclick(g); nclick(g);
      await until(() => valaszHivas(k).length >= 1 && !nS().fut, 3000, 'kérdés'); await until(() => k.irasok.length >= 2);
      eq(k.irasok.filter(x => x.startsWith('set npc/')).length, 1); eq(valaszHivas(k).length, 1); eq(npcDokik(k).length, 2);
    });
    test('új név + üres kérdés: nem jön létre NPC, nincs ablak; belső dupla szóköz nem számít; a „Próba  Bölcs” nem kér ablakot', async () => {
      const k = await nIndit({}, seed);
      nevBe('Kitalált Kobold', ''); nclick('#kuldGomb');
      eq(ablak().hidden, true); has(q('hibaSor').textContent, 'kérdést'); eq(k.irasok, []);
      nevBe('Próba  Bölcs'); nclick('#kuldGomb'); eq(ablak().hidden, true); await until(() => valaszHivas(k).length === 1 && !nS().fut, 3000, 'kérdés');
    });
    test('ha az új NPC mentése elbukik, a profil nem marad meg és a kérdés nem fut', async () => {
      const k = await nIndit({}, k => { seed(k); k.elore.dbHiba = (mi, ut) => mi === 'set' && ut.startsWith('npc/') ? {code: 'quota_exceeded'} : null; });
      nevBe('Kitalált Kobold'); nclick('#kuldGomb'); nclick('[data-act="ujNpcLetrehoz"]');
      await until(() => !q('hibaSor').hidden, 3000, 'hiba'); has(q('hibaSor').textContent, 'Betelt');
      eq(npcDokik(k), ['npc/n1']); eq(nqa('#npcValaszto option').map(o => o.textContent), ['— válassz NPC-t —', 'Próba Bölcs']);
      eq([valaszHivas(k).length, nS().npcId, q('npcKereso').value], [0, '', 'Kitalált Kobold']);
    });
    test('Újra kérdezem: ha a névmező már nem az aktuális NPC-re oldódik fel, új küldésként fut (ablak / másik NPC)', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['npc/n2'] = {...PROFIL, nev: 'Másik Kitalált', aliasok: []}; });
      await kerdez(k); await kuldEsVar(k, '#kuldGomb'); const db = valaszHivas(k).length;
      nset('#npcKereso', 'Kitalált Kobold'); nclick('[data-act="ujra"]');
      eq(ablak().hidden, false); eq(valaszHivas(k).length, db); eq(k.irasok.filter(x => x.startsWith('set npc/')), []);
      nset('#npcKereso', 'Másik Kitalált'); await kuldEsVar(k, '[data-act="ujra"]');
      eq(nS().npcId, 'n2'); has(valaszHivas(k).at(-1).input, 'Másik Kitalált'); eq(naploDokik(k).length, 2);
      eq(naploDokik(k).map(x => k.tar[x].npcId).sort(), ['n1', 'n2']);
    });
    test('normJavaslat: az eredeti mezőszám (mezoDb) megmarad, nem lehet kisebb a mostaninál; kétszer futtatva ugyanaz', () => {
      eq(L().normJavaslat({mezok: {tud: 'x', akar: 'y'}}).mezoDb, 2); eq(L().normJavaslat({mezok: {tud: 'x'}, mezoDb: 3}).mezoDb, 3);
      eq(L().normJavaslat({mezok: {tud: 'x', akar: 'y'}, mezoDb: 1}).mezoDb, 2); eq(L().normJavaslat({mezok: {}, mezoDb: 'x'}).mezoDb, 0);
      const j = L().normJavaslat({mezok: {tud: 'x'}, mezoDb: 2}); eq(L().normJavaslat(j), j);
    });
    test('nevEgyezes: a belső szóközök összehúzódnak (az ékezet nem); hasonloNpc: a közös címszó nem tesz hasonlóvá', () => {
      const lista = [{id: 'a', nev: 'Próba Bölcs', aliasok: []}, {id: 'b', nev: 'Lord Másik', aliasok: []}, {id: 'c', nev: 'Kapitány Vas', aliasok: []}];
      eq([L().nevEgyezes('Próba   Bölcs', lista).id, L().nevEgyezes('Proba Bölcs', lista)], ['a', null]);
      eq([L().hasonloNpc('Lord Kitalált', lista), L().hasonloNpc('Kapitány Réz', lista)], [null, null]);
      eq(L().hasonloNpc('Lord Másik', lista).id, 'b'); eq(L().hasonloNpc('Másik', lista).id, 'b');
    });
    // ---------- 14. új NPC kitöltött profillal (profilvázlat) ----------
    test('profilVazlatUzenet: a név, a jegyzet és a web benne; a jegyzet az elsőbbség, a titok csak jegyzetből, a pontos JSON-alak; nem valódi keresésnél jelzi', () => {
      const b = L().profilVazlatUzenet('Kitalált Név', [{fajl: 'a.md', szoveg: 'JEGYZET-SZÖVEG'}], 'WEB-SZÖVEG', true);
      for (const s of ['Kitalált Név', 'JEGYZET-SZÖVEG', 'WEB-SZÖVEG', 'elsőbbség', 'a jegyzet érvényes', 'csak a kampányjegyzetből', 'Tényt ne találj ki',
        '{"szerep":"","tud":"","akar":"","szemelyiseg":"","beszedstilus":"","titkok":"","aliasok":[],"kapcsolat":"semleges"}']) has(b, s);
      hasNot(b, 'NEM valódi'); has(L().profilVazlatUzenet('N', [], 'WEB', false), 'NEM valódi');
      hasNot(L().profilVazlatUzenet('N', [{fajl: 'a', szoveg: 'x'}], '', true), 'WEBES ÖSSZEFOGLALÓ'); hasNot(b, 'keresési témát'); hasNot(b, 'Módosítható mezők');
    });
    test('profilVazlatEllenorzes: csak az ismert mezők, hosszkorlát, rossz kapcsolat → semleges, kódblokk is jó, hibás bemenet nem ok; kétszer futtatva ugyanaz', () => {
      const e = L().profilVazlatEllenorzes({szerep: hosszu(5000), tud: ' x ', nincsIlyen: 'y', nev: 'Név', dmJegyzet: 'd', aliasok: ['a', 'a', ' b ', 5], kapcsolat: 'rossz'});
      eq(e.ok, true); eq(e.vazlat.szerep.length, 4000); eq(e.vazlat.tud, 'x'); eq(e.vazlat.aliasok, ['a', 'b']); eq(e.vazlat.kapcsolat, 'semleges');
      eq(Object.keys(e.vazlat).sort(), ['akar', 'aliasok', 'beszedstilus', 'kapcsolat', 'szemelyiseg', 'szerep', 'titkok', 'tud']);
      eq(L().profilVazlatEllenorzes(e.vazlat), e);
      eq(L().profilVazlatEllenorzes('```json\n{"tud":"x","kapcsolat":"gyanakvo"}\n```').vazlat.kapcsolat, 'gyanakvo');
      for (const rossz of ['nem json', null, [], 5, undefined]) eq(L().profilVazlatEllenorzes(rossz).ok, false);
    });
    test('profilVazlatAlkalmaz: csak az üres mezőket tölti, az aliasok összefésülve, a kapcsolat csak „semleges” és szöveg nélkül változik; a bemenetet nem módosítja', () => {
      const p = {nev: 'Név', aliasok: ['Öreg'], szerep: 'MARAD', kapcsolat: {csapat: 'semleges', szoveg: '', jatekosok: []}};
      const v = {szerep: 'ÚJ', tud: 'ÚJ-TUD', titkok: 'T', aliasok: ['öreg', 'Új alias', 'név'], kapcsolat: 'ellenseges'};
      const r = L().profilVazlatAlkalmaz(p, v);
      eq([r.szerep, r.tud, r.titkok, r.aliasok, r.kapcsolat.csapat], ['MARAD', 'ÚJ-TUD', 'T', ['Öreg', 'Új alias'], 'ellenseges']);
      eq([p.szerep, p.aliasok, p.kapcsolat.csapat], ['MARAD', ['Öreg'], 'semleges']);
      eq(L().profilVazlatAlkalmaz({...p, kapcsolat: {csapat: 'semleges', szoveg: 'SZÖVEG', jatekosok: []}}, v).kapcsolat.csapat, 'semleges');
      eq(L().profilVazlatAlkalmaz({...p, kapcsolat: {csapat: 'gyanakvo', szoveg: '', jatekosok: []}}, v).kapcsolat.csapat, 'gyanakvo');
      eq(L().profilVazlatAlkalmaz(p, 'nem json'), L().normProfil(p)); eq(L().profilVazlatAlkalmaz(r, v), r);
    });
    const VAZLAT = {szerep: 'VÁZLAT-SZEREP', tud: 'VÁZLAT-TUD', akar: '', szemelyiseg: 'VÁZLAT-SZEMÉLYISÉG', beszedstilus: '', titkok: 'VÁZLAT-TITOK', aliasok: ['Koboldka'], kapcsolat: 'baratsagos'};
    const vazlatHivas = k => hivasok(k, 'json', n => n.input.includes(L().VAZLAT_JEL));
    const webHivas = k => hivasok(k, 'sample', n => n.opts.webSearch);
    const vazlatInd = async (futtat = () => {}) => nIndit({}, k => { k.tar['beallitas/alap'] = KEZDO; k.elore.json = () => VAZLAT; futtat(k); });
    const kobold = (szoveg = 'Kitalált Kobold megjelent: KOBOLD-JEGYZET.') => F().fajlokBetolt([fakeFile('Összefoglalók/Session 2.md', szoveg)]);
    const uresPnev = k => { const d = npcDokik(k).filter(x => x !== 'npc/n1'); eq(d.length, 1); return [d[0], k.tar[d[0]]]; };
    const ujNyit = async () => { nclick('#kuldGomb'); await nS().ujNpc.alap; };
    test('új NPC vázlattal: a név a jegyzetben van → a keresőmező üres, nincs webes hívás; a vázlat a kérdés ELŐTT beíródik (az üres mezőkbe), és a kérdés már ezt látja', async () => {
      const k = await vazlatInd(); await kobold();
      nevBe('Kitalált Kobold', 'KOBOLD-KÉRDÉS'); await ujNyit(); eq(q('ujNpcKereso').value, '');
      nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k);
      eq(webHivas(k).length, 0); eq(vazlatHivas(k).length, 1);
      const vb = vazlatHivas(k)[0]; has(vb.input, 'KOBOLD-JEGYZET'); has(vb.input, 'elsőbbség'); hasNot(vb.input, 'KOBOLD-KÉRDÉS'); eq(vb.opts.modelTier, 'default'); eq(vb.opts.model, undefined);
      const [ut, p] = uresPnev(k);
      eq([p.szerep, p.tud, p.akar, p.szemelyiseg, p.titkok, p.aliasok, p.kapcsolat.csapat], ['VÁZLAT-SZEREP', 'VÁZLAT-TUD', '', 'VÁZLAT-SZEMÉLYISÉG', 'VÁZLAT-TITOK', ['Koboldka'], 'baratsagos']);
      eq(k.irasok.filter(x => x === 'set ' + ut).length, 2, 'előbb a név, aztán a vázlat');
      eq(valaszHivas(k).length, 1); has(valaszHivas(k)[0].input, 'VÁZLAT-SZEREP'); ok(k.naplo.indexOf(vb) < k.naplo.indexOf(valaszHivas(k)[0]), 'a vázlat előbb');
      eq(q('vazlatSor').hidden, true); eq(q('hibaSor').hidden, true); eq(naploDokik(k).length, 1);
    });
    test('a keresőmező alapértéke: jegyzet nélkül a név; a névvel nem egyező jegyzetnél a név; ha a név a jegyzetben van, üres; a DM átírása az aszinkron után is megmarad', async () => {
      const k = await vazlatInd();
      nevBe('Kitalált Kobold'); await ujNyit(); eq(q('ujNpcKereso').value, 'Kitalált Kobold'); nclick('[data-act="ujNpcMegse"]');
      await kobold('Egész más szöveg, senki sincs benne.'); await ujNyit(); eq(q('ujNpcKereso').value, 'Kitalált Kobold'); nclick('[data-act="ujNpcMegse"]');
      await kobold(); await ujNyit(); eq(q('ujNpcKereso').value, ''); nclick('[data-act="ujNpcMegse"]');
      nclick('#kuldGomb'); nset('#ujNpcKereso', 'DM-ÍRTA'); await nS().ujNpc.alap; eq(q('ujNpcKereso').value, 'DM-ÍRTA'); eq(nS().ujNpc.kereso, 'DM-ÍRTA');
      eq(k.irasok, []); eq(webHivas(k).length, 0);
    });
    test('kitöltött keresőmező egy jegyzetben szereplő névnél: webes hívás ÉS jegyzet; a webes hívásban csak a keresőszöveg; a vázlat bemenetében mindkettő, a jegyzet az elsőbbség', async () => {
      const k = await vazlatInd(k => { k.elore.web = {text: 'WEB-LORE-SZÖVEG', sources: [{url: 'https://pelda.hu/x', title: 'Forrás'}]}; }); await kobold();
      nevBe('Kitalált Kobold', 'KOBOLD-KÉRDÉS'); nset('#kerdezo', 'Próba Hős'); await ujNyit(); nset('#ujNpcKereso', 'ISMERT-LORE-FIGURA');
      nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k);
      eq(webHivas(k).length, 1); const w = webHivas(k)[0].input; has(w, 'ISMERT-LORE-FIGURA');
      for (const s of ['KOBOLD-JEGYZET', 'KOBOLD-KÉRDÉS', 'Próba Hős', 'Kitalált Kobold', 'VÁZLAT']) hasNot(w, s, 'a webes hívásban');
      eq(vazlatHivas(k).length, 1); const v = vazlatHivas(k)[0].input;
      for (const s of ['KOBOLD-JEGYZET', 'WEB-LORE-SZÖVEG', 'elsőbbség']) has(v, s); hasNot(v, 'NEM valódi');
      eq(uresPnev(k)[1].szerep, 'VÁZLAT-SZEREP');
      const kk = await vazlatInd(k => { k.elore.web = {text: 'WEB-FORRÁS-NÉLKÜL', sources: []}; });
      nevBe('Kitalált Kobold'); await ujNyit(); nclick('[data-act="ujNpcLetrehoz"]'); await kesz(kk); has(vazlatHivas(kk)[0].input, 'NEM valódi');
    });
    test('a vázlat nem ír felül: a közben mentett mező és a kapcsolat szövege megmarad, a többi üres mező kitöltődik', async () => {
      const k = await vazlatInd(); await kobold();
      k.elore.json = () => {
        const id = nS().npc.find(n => n.nev === 'Kitalált Kobold').id;
        nclick('[data-ful="npc"]'); nclick('[data-act="npcSzerkeszt"][data-id="' + id + '"]');
        nset('[data-mezo="szerep"]', 'MENTETT-SZEREP'); nset('[data-mezo="kapcsolatSzoveg"]', 'DM-KAPCSOLAT'); nclick('[data-act="npcMent"]');
        return VAZLAT;
      };
      nevBe('Kitalált Kobold'); await ujNyit(); nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k);
      const [ut, p] = uresPnev(k); await until(() => k.tar[ut].tud === 'VÁZLAT-TUD', 3000, 'a vázlat írása');
      eq([k.tar[ut].szerep, k.tar[ut].kapcsolat.csapat, k.tar[ut].kapcsolat.szoveg, k.tar[ut].aliasok, k.tar[ut].titkok], ['MENTETT-SZEREP', 'semleges', 'DM-KAPCSOLAT', ['Koboldka'], 'VÁZLAT-TITOK']);
    });
    test('a vázlat közben nyitott szerkesztőben csak az üres mezők töltődnek (a beírt szöveg marad), a profil a vázlatot kapja, a Mentés a szerkesztő tartalmát írja', async () => {
      const k = await vazlatInd(); await kobold();
      k.elore.json = () => {
        const id = nS().npc.find(n => n.nev === 'Kitalált Kobold').id;
        nclick('[data-ful="npc"]'); nclick('[data-act="npcSzerkeszt"][data-id="' + id + '"]'); nset('[data-mezo="szerep"]', 'DM-SZEREP');
        return VAZLAT;
      };
      nevBe('Kitalált Kobold'); await ujNyit(); nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k);
      const [ut] = uresPnev(k); await until(() => k.tar[ut].tud === 'VÁZLAT-TUD', 3000, 'a vázlat írása');
      eq([nq('[data-mezo="szerep"]').value, nq('[data-mezo="tud"]').value, nq('[data-mezo="aliasok"]').value, nq('[data-mezo="csapat"]').value], ['DM-SZEREP', 'VÁZLAT-TUD', 'Koboldka', 'baratsagos']);
      eq(k.tar[ut].szerep, 'VÁZLAT-SZEREP'); nclick('[data-act="npcMent"]'); await until(() => k.tar[ut].szerep === 'DM-SZEREP', 3000, 'a Mentés');
      eq(k.tar[ut].tud, 'VÁZLAT-TUD');
    });
    test('a vázlat hibája (invalid_json, refused, nem JSON): a profil csak a nevet kapja, érthető üzenet, hibasor nincs, és a kérdés ettől még lefut', async () => {
      const esetek = [k => { k.elore.hiba = t => t === 'json' ? {code: 'invalid_json', message: 'x'} : null; }, k => { k.elore.hiba = t => t === 'json' ? {code: 'refused', message: 'x'} : null; }, k => { k.elore.json = () => 'ez nem json'; }];
      for (const futtat of esetek) {
        const k = await vazlatInd(futtat); await kobold();
        nevBe('Kitalált Kobold', 'KOBOLD-KÉRDÉS'); await ujNyit(); nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k);
        const [ut, p] = uresPnev(k);
        eq([p.szerep, p.tud, p.titkok, p.aliasok, p.kapcsolat.csapat], ['', '', '', [], 'semleges']); eq(k.irasok.filter(x => x === 'set ' + ut).length, 1);
        eq(q('vazlatSor').hidden, false); eq(q('vazlatSor').textContent, 'A profilvázlat nem készült el – a profil csak a nevet kapta.'); eq(q('hibaSor').hidden, true);
        eq(valaszHivas(k).length, 1); has(valaszHivas(k)[0].input, 'KOBOLD-KÉRDÉS'); eq(nqa('#eredmeny .kartya').length, 4);
      }
    });
    test('se jegyzet, se netes szöveg: nincs json és nincs webes hívás, üzenet, a profil csak a nevet kapja, a kérdés lefut', async () => {
      const k = await vazlatInd();
      nevBe('Kitalált Kobold'); await ujNyit(); nset('#ujNpcKereso', ''); nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k);
      eq([vazlatHivas(k).length, webHivas(k).length, hivasok(k, 'json').length], [0, 0, 0]);
      eq(q('vazlatSor').textContent, 'Nincs jegyzet és netes keresés – a profil csak a nevet kapta.'); eq(uresPnev(k)[1].szerep, ''); eq(valaszHivas(k).length, 1);
    });
    test('Megállítás a vázlat közben: nincs vázlat, nincs kérdés, az NPC (csak névvel) megmarad, nincs hibaüzenet', async () => {
      const k = await vazlatInd(k => { k.elore.lassu = true; });
      nevBe('Kitalált Kobold'); await ujNyit(); nclick('[data-act="ujNpcLetrehoz"]');
      await until(() => k.naplo.length === 1, 3000, 'a webes hívás indul'); eq(k.naplo[0].opts.webSearch, true);
      nclick('#megallGomb'); await kesz(k);
      eq([vazlatHivas(k).length, valaszHivas(k).length, naploDokik(k).length], [0, 0, 0]); eq(uresPnev(k)[1].szerep, '');
      eq(q('allapotUzenet').textContent, 'Megállítva.'); eq(q('hibaSor').hidden, true); eq(q('vazlatSor').hidden, true);
    });
    test('a Létrehozás megvárja a keresőmező alapértékét: gyors kattintásnál a jegyzetben lévő névvel nincs webes hívás', async () => {
      const k = await vazlatInd(); await kobold(); nevBe('Kitalált Kobold');
      nclick('#kuldGomb'); nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k);
      eq(webHivas(k).length, 0); eq(vazlatHivas(k).length, 1);
    });
    test('a titok csak jegyzetből jöhet: jegyzetrészlet nélkül (csak web) a titkok mező üres marad; jegyzettel megmarad; a vázlat bemenetében állandó jelölő van', async () => {
      eq(L().profilVazlatEllenorzes({titkok: 'T', tud: 'x'}, false).vazlat.titkok, ''); eq(L().profilVazlatEllenorzes({titkok: 'T'}, true).vazlat.titkok, 'T'); eq(L().profilVazlatEllenorzes({titkok: 'T'}).vazlat.titkok, 'T');
      eq(L().profilVazlatEllenorzes({titkok: 'T', tud: 'x'}, false).vazlat.tud, 'x'); has(L().profilVazlatUzenet('N', [], 'W', true), L().VAZLAT_JEL);
      const k = await vazlatInd(); // nincs jegyzet: a név a kereső alapértéke, csak a web ad szöveget
      nevBe('Kitalált Kobold'); await ujNyit(); nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k);
      eq(webHivas(k).length, 1); eq(vazlatHivas(k).length, 1); eq([uresPnev(k)[1].titkok, uresPnev(k)[1].szerep], ['', 'VÁZLAT-SZEREP']);
    });
    test('a webes hívás hibája (nem megállítás): jegyzettel a vázlat csak jegyzetből készül és szól; jegyzet nélkül nincs json, szól, a kérdés lefut', async () => {
      const webHiba = k => { k.elore.hiba = (t, i, o) => o.webSearch ? {code: 'upstream_error', message: 'x'} : null; };
      const k = await vazlatInd(webHiba); await kobold();
      nevBe('Kitalált Kobold'); await ujNyit(); nset('#ujNpcKereso', 'ISMERT-LORE'); nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k);
      eq(q('vazlatSor').textContent, 'A webes keresés nem sikerült – a vázlat csak jegyzetből készült.'); eq(vazlatHivas(k).length, 1); hasNot(vazlatHivas(k)[0].input, 'WEBES ÖSSZEFOGLALÓ');
      eq(uresPnev(k)[1].szerep, 'VÁZLAT-SZEREP'); eq(valaszHivas(k).length, 1); eq(q('hibaSor').hidden, true);
      const k2 = await vazlatInd(webHiba);
      nevBe('Kitalált Kobold'); await ujNyit(); nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k2);
      eq(q('vazlatSor').textContent, 'A webes keresés nem sikerült, jegyzet sincs – a profil csak a nevet kapta.'); eq(vazlatHivas(k2).length, 0); eq(uresPnev(k2)[1].szerep, ''); eq(valaszHivas(k2).length, 1);
    });
    test('Megállítás a lánc elején (a létrehozó írás alatt, illetve a lassú jegyzetolvasás / alapérték alatt): nincs webes, json és kérdés hívás, az NPC megmarad', async () => {
      for (const lassuFajl of [false, true]) {
        const k = await vazlatInd(); let kiad; const lassu = new Promise(r => { kiad = r; });
        if (lassuFajl) await F().fajlokBetolt([{webkitRelativePath: 'Gyoker/Összefoglalók/Session 2.md', name: 'Session 2.md', text: () => lassu.then(() => 'Kitalált Kobold: KOBOLD-JEGYZET.')}]);
        else await kobold();
        nevBe('Kitalált Kobold'); nclick('#kuldGomb'); if (!lassuFajl) await nS().ujNpc.alap;
        nset('#ujNpcKereso', 'ISMERT-LORE'); nclick('[data-act="ujNpcLetrehoz"]');
        if (lassuFajl) await until(() => k.irasok.length >= 1, 3000, 'a létrehozó írás');
        nclick('#megallGomb'); kiad(); await kesz(k);
        eq([webHivas(k).length, vazlatHivas(k).length, valaszHivas(k).length, naploDokik(k).length], [0, 0, 0, 0], 'lassú fájl: ' + lassuFajl);
        eq(uresPnev(k)[1].szerep, ''); eq(q('allapotUzenet').textContent, 'Megállítva.'); eq(q('hibaSor').hidden, true);
      }
    });
    test('szerkesztő ✨: azonnali kattintás is megvárja a keresőmező alapértékét (jegyzetben szereplő név → nincs web; másképp a névvel megy); a ⏹ csak futás közben látszik', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['beallitas/alap'] = KEZDO; k.elore.json = () => VAZLAT; });
      await kobold('Próba Bölcs itt: BÖLCS-JEGYZET.');
      nclick('[data-ful="npc"]'); nclick('[data-act="npcSzerkeszt"][data-id="n1"]'); eq(q('szerkMegall').hidden, true);
      nclick('[data-act="vazlatSzerkesztoben"]'); await until(() => vazlatHivas(k).length === 1 && !nS().fut, 3000, 'a vázlat'); eq(webHivas(k).length, 0);
      await kobold('Egész más szöveg.');
      nclick('[data-act="npcMegse"]'); nclick('[data-act="npcSzerkeszt"][data-id="n1"]'); nclick('[data-act="vazlatSzerkesztoben"]');
      await until(() => vazlatHivas(k).length === 2 && !nS().fut, 3000, 'a második vázlat');
      eq(webHivas(k).length, 1); has(webHivas(k)[0].input, 'Próba Bölcs'); eq(q('szerkMegall').hidden, true);
    });
    test('XSS: <img onerror> a vázlat mezőiben és aliasában sem fut le (profil, szerkesztő, NPC-lista)', async () => {
      NV.__xss = 0;
      const k = await vazlatInd(); await kobold();
      k.elore.json = () => ({szerep: XSS, tud: XSS, akar: XSS, szemelyiseg: XSS, beszedstilus: XSS, titkok: XSS, aliasok: [XSS], kapcsolat: 'semleges'});
      nevBe('Kitalált Kobold'); await ujNyit(); nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k);
      const [ut, p] = uresPnev(k); eq([p.szerep, p.titkok, p.aliasok], [XSS, XSS, [XSS]]);
      nclick('[data-ful="npc"]'); nclick('[data-act="npcSzerkeszt"][data-id="' + ut.slice(4) + '"]');
      eq(nq('[data-mezo="tud"]').value, XSS); eq(NV.__xss, 0); eq(nqa('img').length, 0); eq(nqa('[onerror]').length, 0);
    });
    test('szerkesztő ✨ gombja: csak az üres mezőket tölti a szerkesztőbe, Mentés nélkül nincs írás, a Mentés írja; a keresőmező alapértéke ugyanaz', async () => {
      const k = await nIndit({}, k => { seed(k, {szerep: '', tud: 'MÁR-VAN', akar: '', szemelyiseg: '', beszedstilus: '', titkok: '', aliasok: []}); k.tar['beallitas/alap'] = KEZDO; k.elore.json = () => VAZLAT; });
      await kobold('Próba Bölcs itt: BÖLCS-JEGYZET.');
      nclick('[data-ful="npc"]'); nclick('[data-act="npcSzerkeszt"][data-id="n1"]'); await until(() => q('vazlatKereso').value === '', 3000, 'a keresőmező alapértéke');
      nclick('[data-act="vazlatSzerkesztoben"]'); await until(() => vazlatHivas(k).length === 1 && !nS().fut, 3000, 'a vázlat');
      eq(webHivas(k).length, 0); has(vazlatHivas(k)[0].input, 'BÖLCS-JEGYZET');
      eq([nq('[data-mezo="szerep"]').value, nq('[data-mezo="tud"]').value, nq('[data-mezo="titkok"]').value, nq('[data-mezo="aliasok"]').value, nq('[data-mezo="csapat"]').value], ['VÁZLAT-SZEREP', 'MÁR-VAN', 'VÁZLAT-TITOK', 'Koboldka', 'gyanakvo']);
      has(q('szerkVazlatSor').textContent, 'szerkesztőbe'); eq(k.irasok, []); eq(k.tar['npc/n1'].szerep, '');
      nclick('[data-act="npcMent"]'); await until(() => k.tar['npc/n1'].szerep === 'VÁZLAT-SZEREP', 3000, 'a Mentés');
      eq([k.tar['npc/n1'].tud, k.tar['npc/n1'].kapcsolat.csapat], ['MÁR-VAN', 'gyanakvo']);
      nclick('[data-act="npcSzerkeszt"][data-id="n1"]'); nset('[data-mezo="nev"]', ''); nclick('[data-act="vazlatSzerkesztoben"]'); has(q('hibaSor').textContent, 'nevét'); eq(vazlatHivas(k).length, 1);
    });

    // ---------- 15. beszélgetések (jelenetek), chatnézet ----------
    const beszDokik = k => Object.keys(k.tar).filter(x => x.startsWith('beszelgetes/'));
    const korok = () => nqa('#idovonal .kor');
    const TOBB = k => { seed(k); k.tar['npc/n2'] = {...PROFIL, nev: 'Másik Kitalált', aliasok: []}; k.tar['npc/n3'] = {...PROFIL, nev: 'Harmadik Kitalált', aliasok: []}; };
    test('az első kérdés létrehozza a beszelgetes/* dokumentumot az automatikus címmel (csak cim és letrehozva), a napló megkapja a beszelgetesId-t; a cím a Kérdés fül tetején', async () => {
      const k = await nIndit({}, seed);
      eq(beszDokik(k), []); eq(q('beszCim').disabled, true); has(q('beszCim').placeholder, 'első kérdésnél');
      await kerdez(k, 'ELSŐ-KÉRDÉS-SZÖVEG'); nset('#kerdezo', 'Próba Hős'); await kuldEsVar(k, '#kuldGomb');
      const bd = beszDokik(k); eq(bd.length, 1); const b = k.tar[bd[0]];
      has(b.cim, 'ELSŐ-KÉRDÉS-SZÖVEG'); ok(/^\d\d\. \d\d\. – /.test(b.cim), b.cim); eq(typeof b.letrehozva, 'number'); eq(Object.keys(b).sort(), ['cim', 'letrehozva']);
      eq(k.tar[naploDokik(k)[0]].beszelgetesId, bd[0].slice('beszelgetes/'.length)); eq(k.irasok.filter(x => x.startsWith('set beszelgetes/')), ['set ' + bd[0]]);
      eq([q('beszCim').value, q('beszCim').disabled], [b.cim, false]); eq(nS().beszId, bd[0].slice('beszelgetes/'.length));
      nset('#kerdes', 'MÁSODIK'); await kuldEsVar(k, '#kuldGomb'); eq(beszDokik(k).length, 1, 'a második kérdés nem hoz létre újat'); eq(k.irasok.filter(x => x.startsWith('set beszelgetes/')).length, 1);
    });
    test('más NPC vagy más kérdező nem indít új beszélgetést; a következő kérdés bemenetében benne van az első kör (a másik NPC-é is), az idővonalon mindkét kör', async () => {
      const k = await nIndit({}, TOBB);
      await kerdez(k, 'ELSŐ-KÉRDÉS'); nset('#kerdezo', 'Első Hős'); await kuldEsVar(k, '#kuldGomb'); await mondtaKattint(k, 1);
      await kerdez(k, 'MÁSODIK-KÉRDÉS', 'n2'); nset('#kerdezo', 'Második Hős'); eq(korok().length, 1, 'az előző kör az NPC-váltás után is az idővonalon marad');
      await kuldEsVar(k, '#kuldGomb');
      eq(beszDokik(k).length, 1); eq(new Set(naploDokik(k).map(x => k.tar[x].beszelgetesId)).size, 1); eq(korok().length, 2);
      const b = valaszHivas(k)[1].input;
      has(b, L().JELENET_CIM); has(b, 'Első Hős → Próba Bölcs: ELSŐ-KÉRDÉS'); has(b, 'Elhangzott: Elmondom, amit tudok.'); has(b, 'Minden NPC hallja'); hasNot(b, 'Második Hős → Másik Kitalált: MÁSODIK-KÉRDÉS\n  Elhangzott');
      hasNot(valaszHivas(k)[0].input, L().JELENET_CIM, 'az első kérdésnél még nincs jelenet');
    });
    test('az NPC-nkénti előzményben nincs kétszer ugyanaz a kör; a beszélgetésen kívüli (régi) kör az előzményben marad', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['naplo/a'] = NAPLO_ELOZO; });
      await kerdez(k, 'ELSŐ-JELENET-KÉRDÉS'); await kuldEsVar(k, '#kuldGomb'); await mondtaKattint(k, 1);
      nset('#kerdes', 'MÁSODIK-KÉRDÉS'); await kuldEsVar(k, '#kuldGomb');
      const b = valaszHivas(k)[1].input;
      eq((b.match(/ELSŐ-JELENET-KÉRDÉS/g) || []).length, 1); eq((b.match(/Elmondom, amit tudok\./g) || []).length, 1);
      eq((b.match(/RÉGI-KÉRDÉS-A/g) || []).length, 2, 'a régi kör nincs a jelenetben: az előzményben marad (mondott + friss)'); has(b, 'RÉGI-MONDAT-A');
    });
    test('a webes hívásban, a témajavaslatban, a vázlatban és a profiljavaslatban nincs korábbi kör; a válaszhívásban igen', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['beallitas/alap'] = KEZDO; k.elore.json = input => input.includes('keresési témát') ? {tema: 'Általános téma'} : input.includes(L().VAZLAT_JEL) ? VAZLAT : {javaslatok: []}; });
      await kerdez(k, 'ELSŐ-JELENET-KÉRDÉS'); await kuldEsVar(k, '#kuldGomb'); await mondtaKattint(k, 1);
      nset('#kerdes', 'MÁSODIK-KÉRDÉS'); forras('net'); nclick('#kuldGomb'); await kesz(k); nclick('#kuldGomb'); await kesz(k);
      for (const n of k.naplo.filter(x => x.tipus === 'json' && x.input.includes('keresési témát') || x.opts.webSearch)) { hasNot(n.input, 'ELSŐ-JELENET-KÉRDÉS'); hasNot(n.input, 'Elmondom, amit tudok.'); hasNot(n.input, 'JELENETBEN'); }
      eq(hivasok(k, 'sample', n => n.opts.webSearch).length, 1); has(valaszHivas(k)[1].input, 'ELSŐ-JELENET-KÉRDÉS'); has(valaszHivas(k)[1].input, 'Elmondom, amit tudok.');
      await mondtaKattint(k, 0);
      const j = k.naplo.filter(x => x.tipus === 'json' && x.input.includes('Módosítható mezők')).at(-1).input; has(j, 'MÁSODIK-KÉRDÉS'); hasNot(j, 'ELSŐ-JELENET-KÉRDÉS'); hasNot(j, 'Elmondom, amit tudok.'); hasNot(j, 'JELENETBEN');
      forras('jegyzet'); nevBe('Kitalált Kobold', 'HARMADIK'); nclick('#kuldGomb'); await until(() => nS().ujNpc, 3000, 'ablak'); await nS().ujNpc.alap; nclick('[data-act="ujNpcLetrehoz"]'); await kesz(k);
      eq(vazlatHivas(k).length, 1); hasNot(vazlatHivas(k)[0].input, 'ELSŐ-JELENET-KÉRDÉS'); hasNot(vazlatHivas(k)[0].input, 'JELENETBEN'); has(valaszHivas(k).at(-1).input, 'ELSŐ-JELENET-KÉRDÉS');
    });
    test('„＋ Új beszélgetés”: az idővonal kiürül, a következő kérdés új dokumentumot kap és nem viszi a régi köröket; „Folytatás” után a régi körök visszajönnek; a mentetlen végleges válasz előbb mentődik', async () => {
      const k = await nIndit({}, TOBB);
      await kerdez(k, 'A-KÉRDÉS'); await kuldEsVar(k, '#kuldGomb'); await mondtaKattint(k, 1);
      const a = nS().beszId, naploA = naploDokik(k)[0]; ok(a);
      nset('#vegleges', 'PISZKOZAT-A'); nclick('[data-act="ujBeszelgetes"]');
      await until(() => k.tar[naploA].vegleges === 'PISZKOZAT-A', 3000, 'a piszkozat mentése');
      eq([nS().beszId, korok().length, q('beszCim').disabled, q('veglegesPanel').hidden, nqa('#eredmeny .kartya').length], ['', 0, true, true, 0]); eq(beszDokik(k).length, 1, 'a dokumentum csak az első kérdésnél jön létre');
      await kerdez(k, 'B-KÉRDÉS', 'n2'); await kuldEsVar(k, '#kuldGomb');
      const b = nS().beszId; ok(b && b !== a); eq(beszDokik(k).length, 2); eq(korok().length, 1);
      hasNot(valaszHivas(k)[1].input, 'A-KÉRDÉS'); hasNot(valaszHivas(k)[1].input, 'JELENETBEN');
      nclick('[data-act="beszLista"]'); eq(nqa('#beszLista [data-act="beszFolytat"]').length, 2);
      nclick('[data-act="beszFolytat"][data-id="' + a + '"]'); eq([nS().beszId, korok().length, q('beszListaPanel').hidden], [a, 1, true]); has(korok()[0].textContent, 'A-KÉRDÉS');
      await kerdez(k, 'C-KÉRDÉS', 'n3'); await kuldEsVar(k, '#kuldGomb');
      const c = valaszHivas(k)[2].input; has(c, 'A-KÉRDÉS'); has(c, 'Elhangzott: PISZKOZAT-A'); hasNot(c, 'B-KÉRDÉS');
      eq(beszDokik(k).length, 2); eq(k.tar[naploDokik(k).find(x => k.tar[x].kerdes === 'C-KÉRDÉS')].beszelgetesId, a); eq(korok().length, 2);
    });
    test('a 🗂 lista: cím, körök száma, érintett NPC-k, folytatás; a folyamatban lévő nem folytatható; futás közben az Új / Folytatás tiltott', async () => {
      const k = await nIndit({}, TOBB);
      await kerdez(k, 'A-KÉRDÉS'); await kuldEsVar(k, '#kuldGomb'); await kerdez(k, 'A2-KÉRDÉS', 'n2'); await kuldEsVar(k, '#kuldGomb');
      nclick('[data-act="beszLista"]'); eq(q('beszListaPanel').hidden, false);
      const li = nqa('#beszLista li'); eq(li.length, 1); has(li[0].textContent, 'A-KÉRDÉS'); has(li[0].textContent, '2 kör'); has(li[0].textContent, 'Próba Bölcs, Másik Kitalált'); has(li[0].textContent, '✓ Folyamatban');
      eq(nq('[data-act="beszFolytat"]').disabled, true);
      nclick('[data-act="beszLista"]'); eq(q('beszListaPanel').hidden, true);
      k.elore.lassu = true; nset('#kerdes', 'LASSÚ'); nclick('#kuldGomb'); await until(() => nS().fut, 3000, 'fut');
      eq(q('ujBeszGomb').disabled, true); nclick('[data-act="ujBeszelgetes"]'); ok(nS().beszId, 'futás közben nem vált');
      nclick('#megallGomb'); await kesz(k);
    });
    test('átnevezés: set (a hiányzó dokumentumot is pótolja), a cím a listában és a Napló fülön is megjelenik, a következő kérdés nem írja felül; az üres cím visszaáll; hiba esetén a régi marad', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k, 'ELSŐ'); await kuldEsVar(k, '#kuldGomb'); const bd = beszDokik(k)[0], id = bd.slice('beszelgetes/'.length), eredeti = k.tar[bd].cim;
      nset('#beszCim', '  Saját cím  ', 'change'); await until(() => k.tar[bd].cim === 'Saját cím', 3000, 'átnevezés');
      eq(k.irasok.filter(x => x === 'set ' + bd).length, 2); eq(q('beszCim').value, 'Saját cím'); eq(k.tar[bd].letrehozva > 0, true);
      nset('#kerdes', 'MÁSODIK'); await kuldEsVar(k, '#kuldGomb'); eq(k.tar[bd].cim, 'Saját cím'); eq(k.irasok.filter(x => x === 'set ' + bd).length, 2, 'a második kérdés nem ír a beszélgetésbe');
      nset('#beszCim', '   ', 'change'); eq(q('beszCim').value, 'Saját cím'); eq(k.irasok.filter(x => x === 'set ' + bd).length, 2, 'üres címre nincs írás');
      nset('#beszCim', 'Saját cím', 'change'); eq(k.irasok.filter(x => x === 'set ' + bd).length, 2, 'változatlan címre nincs írás');
      nclick('[data-ful="naplo"]'); nset('#naploNpc', 'n1', 'change'); has(q('naploLista').textContent, 'Saját cím'); hasNot(q('naploLista').textContent, eredeti);
      nclick('[data-ful="kerdes"]'); nclick('[data-act="beszLista"]'); has(q('beszLista').textContent, 'Saját cím');
      k.elore.dbHiba = (mi, ut) => mi === 'set' && ut.startsWith('beszelgetes/') ? {code: 'quota_exceeded'} : null;
      nset('#beszCim', 'NEM-MENTŐDIK', 'change'); await until(() => !q('hibaSor').hidden, 3000, 'hiba'); eq([k.tar[bd].cim, q('beszCim').value, nS().beszelgetes.find(b => b.id === id).cim], ['Saját cím', 'Saját cím', 'Saját cím']);
    });
    test('betöltéskor nincs írás; induláskor a legutóbbi körrel rendelkező beszélgetés aktív; a régi, beszélgetés nélküli bejegyzés a csak olvasható „Korábbi kérdések” csoportban, és nem íródik át', async () => {
      const k = await nIndit({}, k => { seed(k);
        k.tar['beszelgetes/b1'] = {cim: 'RÉGEBBI-BESZ', letrehozva: 1}; k.tar['beszelgetes/b2'] = {cim: 'ÚJABB-BESZ', letrehozva: 2};
        k.tar['naplo/x1'] = {...NAPLO_ELOZO, ido: 5, kerdes: 'B1-KÉRDÉS', beszelgetesId: 'b1'}; k.tar['naplo/x2'] = {...NAPLO_ELOZO, ido: 9, kerdes: 'B2-KÉRDÉS', beszelgetesId: 'b2'}; k.tar['naplo/a'] = NAPLO_ELOZO; });
      const elotte = JSON.stringify(k.tar);
      eq(k.irasok, []); eq(nS().beszId, 'b2'); eq(q('beszCim').value, 'ÚJABB-BESZ'); eq(korok().length, 1); has(korok()[0].textContent, 'B2-KÉRDÉS'); hasNot(q('idovonal').textContent, 'RÉGI-KÉRDÉS-A');
      nclick('[data-act="beszLista"]');
      const li = nqa('#beszLista > li'); eq(li.length, 3); has(li[2].textContent, 'Korábbi kérdések'); has(li[2].textContent, 'csak olvasható'); eq(li[2].querySelector('[data-act="beszFolytat"]'), null);
      has(li[2].textContent, 'RÉGI-KÉRDÉS-A'); has(li[2].textContent, 'RÉGI-MONDAT-A'); eq(nqa('#beszLista [data-act="beszFolytat"]').length, 2);
      nclick('[data-ful="naplo"]'); nset('#naploNpc', 'n1', 'change'); has(q('naploLista').textContent, 'Korábbi kérdések'); has(q('naploLista').textContent, 'ÚJABB-BESZ');
      eq(k.irasok, []); eq(JSON.stringify(k.tar), elotte);
      const k2 = await nIndit({}, k => { seed(k); k.tar['naplo/a'] = NAPLO_ELOZO; }); eq(nS().beszId, ''); eq(korok().length, 0); eq(k2.irasok, []);
    });
    test('az „Újra kérdezem” nem kimondott körnél ugyanabban a körben marad (nem duplikál), kimondott kör után új kör lesz ugyanabban a beszélgetésben', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k, 'ELSŐ-KÉRDÉS'); await kuldEsVar(k, '#kuldGomb'); const bId = nS().beszId;
      await kuldEsVar(k, '[data-act="ujra"]');
      eq([naploDokik(k).length, beszDokik(k).length, korok().length, nS().beszId], [1, 1, 1, bId]); hasNot(valaszHivas(k)[1].input, 'JELENETBEN');
      await mondtaKattint(k, 1); await kuldEsVar(k, '[data-act="ujra"]');
      eq([naploDokik(k).length, beszDokik(k).length, korok().length, nS().beszId], [2, 1, 2, bId]); has(valaszHivas(k)[2].input, 'JELENETBEN'); has(valaszHivas(k)[2].input, 'Elmondom, amit tudok.');
      eq(naploDokik(k).map(x => k.tar[x].beszelgetesId), [bId, bId]);
    });
    test('chatnézet: „Kérdező → NPC: kérdés” buborék, alatta a végleges / kimondott / „(még nincs kiválasztva)”; azonnal frissül a ✓ és a Végleges mentés után; többi javaslat és megjegyzés lenyitható', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k, 'CHAT-KÉRDÉS'); nset('#kerdezo', 'Próba Hős'); await kuldEsVar(k, '#kuldGomb');
      eq(nq('#idovonal .buborek.kerdes').textContent, 'Próba Hős → Próba Bölcs: CHAT-KÉRDÉS');
      eq(nq('#idovonal .buborek.valasz').textContent, '(még nincs kiválasztva)'); eq(nqa('#idovonal details p').length, 4); has(nq('#idovonal details summary').textContent, 'többi javaslat');
      await mondtaKattint(k, 1); eq(nq('#idovonal .buborek.valasz').textContent, 'Próba Bölcs: Elmondom, amit tudok.');
      nset('#vegleges', 'CHAT-VÉGLEGES'); nset('#megjegyzes', 'CHAT-MEGJEGYZÉS'); nclick('#veglegesMent'); await until(() => q('veglegesMent').disabled, 3000, 'mentés');
      eq(nq('#idovonal .buborek.valasz').textContent, 'Próba Bölcs: CHAT-VÉGLEGES'); has(korok()[0].textContent, 'Megjegyzés: CHAT-MEGJEGYZÉS');
      eq(nS().kartyak.length, 4, 'a legutolsó kör kártyái és a Végleges panel az idővonal alatt maradnak');
      ok(nq('#idovonal').compareDocumentPosition(q('eredmeny')) & 4, 'az idővonal a kártyák felett'); ok(q('veglegesPanel').compareDocumentPosition(q('valaszBlokk')) & 4, 'az űrlap alul');
      nq('#idovonal details').open = true; nset('#vegleges', 'MÁS'); nclick('#veglegesMent'); await until(() => q('veglegesMent').disabled, 3000, 'második mentés'); eq(nq('#idovonal details').open, true, 'a lenyitott rész megmarad');
      eq(NV.getComputedStyle(nq('#idovonal .buborek')).overflowWrap, 'anywhere');
    });
    test('újraindítás után a beszélgetés legutolsó köre aktív: a kártyák, a kérdés és a végleges mező visszajön (írás nélkül); a ✓ és a Végleges mentés a betöltött körre ír, az Újra kérdezem ugyanazt a kört cseréli', async () => {
      const k0 = await nIndit({}, seed); await kerdez(k0, 'BETÖLTÖTT-KÉRDÉS'); nset('#kerdezo', 'Próba Hős'); nset('#mennyit', '3'); await kuldEsVar(k0, '#kuldGomb');
      const adat = structuredClone(k0.tar), nd = naploDokik(k0)[0];
      const k = await nIndit({}, kk => { Object.assign(kk.tar, structuredClone(adat)); });
      eq(k.irasok, []); eq([nS().npcId, nS().naploId, nqa('#eredmeny .kartya').length, q('kerdes').value, q('kerdezo').value, q('veglegesPanel').hidden], ['n1', nd.slice(6), 4, 'BETÖLTÖTT-KÉRDÉS', 'Próba Hős', false]);
      eq([q('npcKereso').value, q('mennyit').value, q('eredmenyGombok').hidden], ['Próba Bölcs', '3', false]);
      await mondtaKattint(k, 1); eq(k.tar[nd].kimondott, 1); eq(k.irasok.filter(x => x === 'update ' + nd).length, 1); eq(naploDokik(k).length, 1);
      nset('#vegleges', 'BETÖLTÖTT-VÉGLEGES'); nclick('#veglegesMent'); await until(() => k.tar[nd].vegleges === 'BETÖLTÖTT-VÉGLEGES', 3000, 'mentés');
      eq(naploDokik(k).length, 1); eq(beszDokik(k).length, 1);
      const k2 = await nIndit({}, kk => { Object.assign(kk.tar, structuredClone(adat)); }); eq(k2.irasok, []);
      await kuldEsVar(k2, '[data-act="ujra"]');
      has(valaszHivas(k2)[0].input, 'BETÖLTÖTT-KÉRDÉS'); eq(naploDokik(k2), [nd]); eq(k2.tar[nd].beszelgetesId, adat[nd].beszelgetesId); eq(korok().length, 1);
    });
    test('újraindítás után 🌐 módban az Újra kérdezem előbb témát javasol, majd a keresés ugyanazt a (nem kimondott) kört cseréli – nincs dupla kör', async () => {
      const k0 = await nIndit({}, seed); await kerdez(k0, 'WEB-ÚJRA-KÉRDÉS'); await kuldEsVar(k0, '#kuldGomb');
      const adat = structuredClone(k0.tar), nd = naploDokik(k0)[0];
      const k = await nIndit({}, kk => { Object.assign(kk.tar, structuredClone(adat)); });
      eq(nS().naploId, nd.slice(6)); forras('net');
      const db = hivasok(k, 'json').length; nclick('[data-act="ujra"]');
      await until(() => hivasok(k, 'json').length > db && !nS().fut, 3000, 'témajavaslat'); eq(naploDokik(k), [nd]);
      nset('#tema', 'Általános téma'); await kuldEsVar(k, '#kuldGomb');
      eq(naploDokik(k), [nd], 'ugyanaz a kör cserélődött'); eq(korok().length, 1); eq(nS().csereId, '');
    });
    test('félig sikerült írás (a beszelgetes/* bukik, a napló sikerül): újraindítás után az árva beszélgetés aktív, folytatható és átnevezhető (set); a 0 körös beszélgetés nincs a listában', async () => {
      const k0 = await nIndit({}, k => { seed(k); k.elore.dbHiba = (mi, ut) => mi === 'set' && ut.startsWith('beszelgetes/') ? {code: 'quota_exceeded'} : null; });
      await kerdez(k0, 'ÁRVA-KÉRDÉS'); await kuldEsVar(k0, '#kuldGomb');
      eq([beszDokik(k0).length, naploDokik(k0).length], [0, 1]); const bid = k0.tar[naploDokik(k0)[0]].beszelgetesId; ok(bid);
      const adat = structuredClone(k0.tar);
      const k = await nIndit({}, kk => { Object.assign(kk.tar, structuredClone(adat)); kk.tar['beszelgetes/ures'] = {cim: 'ÜRES-BESZ', letrehozva: 1}; });
      eq(k.irasok, []); eq([nS().beszId, korok().length, q('beszCim').disabled, q('beszCim').value], [bid, 1, false, '']);
      nset('#beszCim', 'Pótolt cím', 'change'); await until(() => k.tar['beszelgetes/' + bid], 3000, 'átnevezés');
      eq(k.tar['beszelgetes/' + bid].cim, 'Pótolt cím'); eq(k.tar['beszelgetes/' + bid].letrehozva > 0, true); eq(k.irasok.filter(x => x === 'set beszelgetes/' + bid).length, 1);
      const k2 = await nIndit({}, kk => { Object.assign(kk.tar, structuredClone(adat)); kk.tar['beszelgetes/ures'] = {cim: 'ÜRES-BESZ', letrehozva: 1}; });
      nclick('[data-act="ujBeszelgetes"]'); eq(korok().length, 0); nclick('[data-act="beszLista"]');
      eq(nqa('#beszLista > li').length, 1); hasNot(q('beszLista').textContent, 'ÜRES-BESZ');
      nclick('[data-ful="kerdes"]'); nclick('[data-act="beszFolytat"][data-id="' + bid + '"]'); eq([nS().beszId, korok().length], [bid, 1]);
      eq(k2.irasok, []);
    });
    test('„Folytatás”: a kiválasztott beszélgetés legutolsó köre lesz aktív (kártyák, kérdés); a nem aktív árva beszélgetés is folytatható és átnevezhető', async () => {
      const k = await nIndit({}, k => { seed(k); k.tar['beszelgetes/b1'] = {cim: 'EGY-BESZ', letrehozva: 1};
        k.tar['naplo/x1'] = {...NAPLO_ELOZO, ido: 9, kerdes: 'B1-KÉRDÉS', beszelgetesId: 'b1'}; k.tar['naplo/x2'] = {...NAPLO_ELOZO, ido: 5, kerdes: 'ÁRVA-RÉGI', beszelgetesId: 'arva'};
        k.tar['naplo/x3'] = {...NAPLO_ELOZO, ido: 6, kerdes: 'ÁRVA-UTOLSÓ', beszelgetesId: 'arva'}; });
      eq([nS().beszId, q('kerdes').value], ['b1', 'B1-KÉRDÉS']);
      nclick('[data-act="beszLista"]'); nclick('[data-act="beszFolytat"][data-id="arva"]');
      eq([nS().beszId, korok().length, q('kerdes').value, nS().naploId, nqa('#eredmeny .kartya').length], ['arva', 2, 'ÁRVA-UTOLSÓ', 'x3', 1]); eq(k.irasok, []);
      nset('#beszCim', 'Árva cím', 'change'); await until(() => k.tar['beszelgetes/arva'], 3000, 'átnevezés'); eq(k.tar['beszelgetes/arva'].cim, 'Árva cím');
    });
    test('XSS: <img onerror> a beszélgetés címében, a buborékokban, a listában és a Napló fülön sem fut le', async () => {
      NV.__xss = 0;
      const k = await nIndit({}, k => { seed(k, {nev: XSS}); k.tar['beszelgetes/b1'] = {cim: XSS, letrehozva: 1};
        k.tar['naplo/x1'] = {...NAPLO_ELOZO, kerdes: XSS, kerdezo: XSS, vegleges: XSS, megjegyzes: XSS, beszelgetesId: 'b1', valaszok: [{cim: 'Alapértelmezett', mondat: XSS, dmJegyzet: XSS, forras: 'net'}]};
        k.tar['naplo/a'] = {...NAPLO_ELOZO, ido: 2, kerdes: XSS, kimondott: null}; });
      has(q('beszCim').value, XSS); has(q('idovonal').textContent, XSS); nclick('[data-act="beszLista"]'); has(q('beszLista').textContent, XSS);
      nclick('[data-ful="naplo"]'); nset('#naploNpc', 'n1', 'change'); has(q('naploLista').textContent, XSS);
      nset('#beszCim', XSS + '2', 'change'); await until(() => k.tar['beszelgetes/b1'].cim === XSS + '2', 3000, 'átnevezés');
      eq(NV.__xss, 0); eq(nqa('img').length, 0); eq(nqa('[onerror]').length, 0);
    });
    test('NPC törlése: a körei kiesnek az idővonalról, a beszélgetés dokumentuma megmarad', async () => {
      const k = await nIndit({}, seed);
      await kerdez(k, 'TÖRLENDŐ'); await kuldEsVar(k, '#kuldGomb'); const bd = beszDokik(k)[0]; eq(korok().length, 1);
      nclick('[data-ful="npc"]'); nclick('[data-act="npcTorol"][data-id="n1"]'); nclick('[data-act="npcTorol"][data-id="n1"]');
      await until(() => !k.tar['npc/n1'] && naploDokik(k).length === 0, 3000, 'törlés'); eq(korok().length, 0); ok(k.tar[bd], 'a beszélgetés megmarad');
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
