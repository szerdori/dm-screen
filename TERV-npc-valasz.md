# TERV: NPC válasz (Claude desktop artifact)

A felhasználó kérése és döntései: 2026-12-20. Ez az orchestrator-munkamód első valódi feladata (a tervet a `tervezo` ügynök írta, a fő session átnézte, a felhasználó módosításokkal jóváhagyta).

> A kampány nevei, az Obsidian-mappa útvonala és mappanevei **privátak**: csak a git-ignorált `CLAUDE.local.md`-ben és az artifact beállításaiban szerepelhetnek. Ebben a fájlban, a kódban és a tesztekben csak általánosan („az Obsidian-mappa”, „az NPC-mappa”, „a session-összefoglalók mappája”) és kitalált nevekkel.

## Cél
Játék közben a játékosok olyan NPC-t kérdeznek, aki többet tud, mint a DM. Egy **külön, asztali appként telepített Claude artifact** a DM által beírt kérdésre (ki kérdez, kit, mit) **3–4 válaszjavaslatot** ad az NPC profilja, a megosztás mértéke, a csapathoz fűződő kapcsolata, a helyi Obsidian-jegyzetek és / vagy a net alapján. NPC-nként **naplózza** a beszélgetéseket, a profilt a DM saját felületen **szerkeszti**.

## Döntések (a felhasználó döntései, 2026-12-20)
1. **Artifact a Claude desktop appban**, nem a DM Screen új oldala. Nincs API-kulcs és külön számla: a `sample` a felhasználó előfizetéséből kérdez; a `desktop` képességgel asztali appként telepíthető. A felhasználó mindig ugyanarról a laptopról mesél.
2. **A DM Screen kódja nem változik** (`index.html`, `js/`, `karakter.html`, `player.html`, `szerzodes.js`, `sheet.js`, `firestore.rules`). Nincs verzióemelés, szabálykönyv-újratöltés.
3. **Adat:** az artifact saját adattára (`db`): NPC-profilok, napló, profiljavaslatok, beállítások. A felhasználó tudomásul vette, hogy ezek és a kiválasztott jegyzetrészletek a Claude-platformon mennek és tárolódnak. A jegyzetek **tartalma** nem kerül az adattárba.
4. **Forrás választható kérdésenként:** 📓 **Jegyzet** / 🌐 **Net** / ⚖ **Mindkettő (összevetés)** – már az első körben.
   - A **webkeresés kifejezése kimehet külső keresőhöz**, ezért abba kampányadat nem kerülhet. Menete: az app a kérdésből egy **általános témát javasol** (pl. „Bahamut papsága”), a DM látja és átírhatja, a webes hívás **csak ezzel a témával** megy (`webSearch: true`), és egy rövid lore-összefoglalót ad forrásokkal. A válaszhívás külön megy, webkeresés nélkül, a profillal, a jegyzetekkel és az összefoglalóval.
   - **Összevetésnél** a kampányjegyzet az erősebb (a felhasználó pontosítása, 2026-12-20): amiről a jegyzet és a net is szól, abban a jegyzet nagyobb súllyal számít, a net csak kiegészíti; ha ellentmondanak, a jegyzet a mérvadó, mert ott a DM szándékosan felülírta a hivatalos lore-t. A DM-jegyzet jelzi az eltérést.
5. **Válaszfajták:** az első kártya mindig az **Alapértelmezett**: az NPC úgy válaszol, ahogy a profilja (személyiség, beszédstílus, kapcsolat, mennyit árul el) és a talált lore alapján a leginkább illik hozzá. Utána **Őszinte**, **Kitérő**, **Alkut kínál**. A „Mennyit árul el” csúszka mindegyikre hat. (Az „Óvatos” kimaradt: az alapértelmezett és a csúszka lefedi – ha hiányzik, visszajöhet.)
6. **Profilfrissítés javaslata az első körben:** a „✓ Ezt mondta” után egy kis hívás mezőnként javasol változást (pl. „most már tudja, hogy…”, „a kapcsolat javult”); a profilba csak a DM „Elfogad” kattintására kerül.
7. **Modell:** mindig `modelTier: "default"` (a témajavaslathoz `quick`). **A „⚡ Gyors” (Haiku) kapcsoló megszűnt** (a felhasználó döntése, 2026-12-21: kipróbálta, a normál modell is elég gyors). (A platform leírása szerint a `quick` szint párbeszédre nem való.)
8. **Jegyzetek alapból:** az NPC saját jegyzete és a session-összefoglalók; a felvonásonkénti session-mappák, a játékoskarakterek és a régi anyagok csak kapcsolóval. A ponttal kezdődő mappák, a képek és a teendők soha.
9. **A forrás helye:** `npc-valasz/` mappa ebben a tárolóban (kód, adat és útvonal nélkül), hogy a meglévő teszt és ellenőrzés lefedje. A közzétételt a fő session végzi (`publish_files`, több fájllal).

10. **Helyi jegyzetek: mappaválasztás** (a felhasználó döntése, 2026-12-20): a 📁 gombbal munkamenetenként egyszer kiválasztott Obsidian-mappa (`webkitdirectory`), a fájlok csak memóriában; „↻ Jegyzetek újraolvasása” gomb; az almappák beállítását az app megjegyzi. **Elvetve:** a desktop app teljes fájlhozzáférése (`full-access`), mert a platformon azzal a webkeresés nem működik, és programfuttatási jogot is ad; a Claude Code projekt (`files`) bizonytalan és bonyolultabb közzétételt kívánna. A 0. lépés próbája ezzel tárgytalan.

11. **Új NPC a kérdésből** (a felhasználó kérése és döntése, 2026-12-20): a kérdés NPC-mezője szabadon írható (a meglévők felajánlásával); ismeretlen névnél küldéskor oldalon belüli ablak: „Még nincs ilyen NPC: X. Létrehozzam?”, hasonló meglévő névnél „Erre gondoltál?” ajánlattal; „Létrehozás és kérdés” / „Mégse”, más hibaüzenet nincs. Az új profil csak a nevet kapja (kapcsolat: semleges).
12. **Végleges válasz és megjegyzés** (a felhasználó kérése és döntése, 2026-12-20): a kártyák alatt „Végleges válasz” és „Megjegyzés” mező a naplóbejegyzésben (`vegleges`, `megjegyzes`); a „✓ Ezt mondta” előtölti a véglegest. A kontextusban az NPC korábbi mondata a végleges válasz (ha van), és az NPC utolsó néhány megjegyzése „mesélői javítások” címmel bekerül a kérdés- és a profiljavaslat-hívásba is.

13. **A netes keresés mindig elérhető** (a felhasználó döntése, 2026-12-21: „ez nagyon fontos”): a 🌐 / ⚖ akkor is választható, ha a platform `limits()` nem jelzi a keresést, vagy kifejezetten „nem elérhető”-t mond; ilyenkor figyelmeztetés. Ha a webes hívás `sources` nélkül, üresen vagy érvényes https cím nélkül jön vissza, az app kiírja, hogy Claude a saját tudásából válaszolt, a válaszhívásban az összefoglaló ennek megfelelő címet kap, és a naplóban `beallitas.webForrasNelkul: true`. A ⚙ Beállításokban diagnosztikai sor: „Webes keresés a platform szerint: elérhető / nem jelzett / nem elérhető”. Ha élesben kiderül, hogy a keresés beállítás vagy fejlesztés miatt nem fut, azt meg kell oldani (a felhasználó kérése).
14. **Új NPC kitöltött profillal** (a felhasználó döntése, 2026-12-21): létrehozáskor profilvázlat a betöltött jegyzetekből és – ha a DM kéri – a netről, a kérdés **előtt**. A létrehozó ablakban átírható „Keresés a neten ehhez a profilhoz” mező (ez kimegy a keresőbe): alapból a név, ha a név nincs a jegyzetekben, üres, ha benne van; a DM bármikor kitöltheti (pl. ismert lore-figura, akit a kampányban is használ) – ilyenkor a jegyzetből **és** a netről épül, **a jegyzet az elsőbbség** (mint a 4. pontban). A vázlat csak az üres mezőket tölti, tényt nem talál ki, titok csak jegyzetből; se jegyzet, se netes szöveg nélkül a profil csak a nevet kapja. A szerkesztőben „✨ Vázlat jegyzetből / netről” gomb a kézzel létrehozott NPC-hez is.
15. **Beszélgetések (jelenetek), chatnézet** (a felhasználó döntése, 2026-12-21): `beszelgetes/{id}` (`cim`, `letrehozva`), a `naplo` kap `beszelgetesId`-t. Új beszélgetés csak kézzel („＋ Új beszélgetés”), más NPC vagy kérdező nem indít újat; „🗂 Beszélgetések” lista folytatással; induláskor a legutóbbi folytatódik. A kérdésbe a jelenet korábbi körei is bekerülnek, minden NPC-é (legfeljebb 12 kör / 4000 karakter; minden NPC „hallja” a többit), a webes hívásba, a témajavaslatba, a profilvázlatba és a profiljavaslatba nem. Induláskor és „Folytatás” után a legutolsó kör aktív (kártyák, ✓, Végleges, Újra kérdezem). A régi bejegyzések egy csak olvasható „Korábbi kérdések” csoportban; a 📜 Napló fül NPC-nkénti nézet marad, a beszélgetés címével.

## Architektúra
- `npc-valasz/index.html` – váz és stílus. Claude nélkül (pl. a GitHub Pages-en) csak egy tájékoztató: „Ez a Claude desktop appban működik.”
- `npc-valasz/logika.js` – tiszta logika, **DOM és `claude` nélkül**: tisztítók, séma, kontextus, kérés-összeállítás, válasz-ellenőrzés, jegyzetszűrés.
- `npc-valasz/felulet.js` – rajzolás és események. Csak ez hívja a platformot, egy vékony `Kapu`-n át (`Kapu.sample`, `Kapu.db`, `Kapu.fajlok`). `?test=1` esetén ál-`Kapu`: előre megírt válaszok és memóriabeli ál-`db`, valódi hívás nélkül.
- Nem tölt be közös DM Screen-modult (`kozos.js` stb.), nincs `localStorage` – így a verzióőr és a `Bongeszotar` nem vonatkozik rá (teszt ellenőrzi).
- Az AI és a jegyzetek szövege mindig `textContent`-tel kerül ki.

## Az adattár (`db`)
- `npc/{id}` – `nev`, `aliasok[]`, `szerep`, `tud`, `akar`, `szemelyiseg`, `beszedstilus`, `titkok`, `dmJegyzet`, `kapcsolat: {csapat: ellenseges|gyanakvo|semleges|baratsagos|szovetseges, szoveg, jatekosok: [{nev, viszony, szoveg}]}`, `alapMennyit`, `letrehozva`, `modositva`. Korlát: szövegmezőnként 4000, a `dmJegyzet` 8000 karakter.
- `naplo/{id}` – bejegyzésenként külön dokumentum: `npcId`, `ido`, `kerdes`, `kerdezo`, `beallitas: {mennyit, kapcsolat, forras, netesTema, webForrasNelkul}`, `valaszok[3–4]: {cim, mondat, dmJegyzet, forras}`, `kimondott` (sorszám vagy `null`), `sajatSzoveg`, `vegleges` (a ténylegesen elmondott válasz), `megjegyzes` (a mesélő javítása, stílusmegjegyzése), `beszelgetesId` (a beszélgetés, üres = régi bejegyzés), `jegyzetForrasok` (csak fájlnevek), `webForrasok` (cím + https URL).
- `beszelgetes/{id}` – `cim` (≤ 200 karakter), `letrehozva`; csak kattintásra íródik (az első kérdéskor létrejön; átnevezéskor `set` a két mezővel). A `naplo` bejegyzés `beszelgetesId` mezője köti hozzá (üres = régi bejegyzés, a „Korábbi kérdések” csoportban). Az utolsó tevékenység a bejegyzések `ido`-jából számolódik.
- `javaslat/{id}` – `npcId`, `naploId`, `mezok: {mező: új szöveg}`, `allapot: var|elfogadva|elvetve`, `elfogadott` (volt-e elfogadott mező), `mezoDb` (az eredeti mezőszám: ebből látszik, hogy a javaslat még teljesen függőben van-e; régi dokumentumnál a mostani mezőszám).
- `beallitas/alap` – a jegyzetelérés módja (projekt-azonosító vagy MCP-név), a kiválasztott mappák, a kapcsolók. Titok nincs benne.
- Minden csak a tulajdonosé. Betöltéskor nincs írás (kezdő adat sem), 10 mp-es időkorlát a betöltésre.

## Kontextus (állandók a `logika.js` elején, játékest után hangolhatók)
- a teljes profil;
- az utolsó **8 kimondott** válasz (kérdés + mondat, 300 karakterre vágva) és az utolsó **2** bejegyzés kérdése;
- jegyzet legfeljebb **10 000** karakter (játékoskarakter-jegyzetből legfeljebb 1500), a legújabb session elöl, fájlnévvel mint forrás;
- webes összefoglaló legfeljebb **2000** karakter.

**Jegyzetszűrés:** az NPC saját jegyzete (fájlnév = név vagy alias; a frontmatter `aliases` sorából javaslat az aliasokra), a session-összefoglalókból a nevet tartalmazó bekezdések. Illesztés: szó elején, kis- és nagybetű nélkül (a magyar ragozás miatt: „Név”, „Névnek”), a 3 betűnél rövidebb alias csak teljes szóra, és a `[[Név]]` / `[[Név|szöveg]]` hivatkozás is. Küldés előtt a DM látja a listát (fájl, bekezdés, hossz, összhossz), és bármit kivehet.

## Lépések (egyszerre egy fejlesztő)
- **0. Próba: a helyi jegyzetek elérése** (eldobható artifact, nem kerül a tárolóba; a fő session és a felhasználó). (a) `files` – az Obsidian-mappa Claude Code projektként (a mappában van `.claude`); projekt-azonosító, listázás, ékezetes / szóközös nevek, sebesség. (b) `mcp` helyi fájlrendszer-bővítménnyel (Node nincs a gépen). Siker: listáz, beolvas egy összefoglalót, és megtalál benne egy ragozott nevet. Ha egyik sem megy: beillesztés + `.md`-feltöltés. Az eredmény részletei a `CLAUDE.local.md`-be.
- **1. Váz, logika, tesztkeret** (a 0.-val párhuzamosan): `npc-valasz/index.html`, `logika.js`, `felulet.js` a `Kapu`-val és az ál-`Kapu`-val; `tests/keret.js` új iframe, `tests/csoportok/12-npc-valasz.js`, betöltés a `tests/index.html`-ben.
- **2. MVP-felület:** NPC-lista és profilszerkesztő; kérdés-űrlap (NPC, kérdés, kérdező, csúszka, kapcsolat, 📓 / 🌐 / ⚖ forrás, javasolt netes téma); jegyzet beillesztése / feltöltése (amíg a 3. lépés nincs kész); válaszkártyák folyamatos megjelenítéssel (Alapértelmezett, Őszinte, Kitérő, Alkut kínál; ✓ Ezt mondta, Másolás, saját szöveg); webes források linkként; napló NPC-nként; profiljavaslat elfogadása mezőnként; beállítások; hibák (`not_granted`, `rate_limited` ismétlés nélkül, hibás JSON).
- **3. Automatikus jegyzetolvasás** (ha a próba sikerült): `Kapu.fajlok`, munkamenetenkénti beolvasás a memóriába, „↻ Jegyzetek újraolvasása”.
- **4. Később:** „🔎 Mélyebb keresés” (az AI maga keres a jegyzetekben eszközzel, csak gombra); „Kérdezz tovább”; NPC-import a DM Screen mentéséből; a napló exportja `.md`-be.
- **5. Lezárás:** `npc-valasz/README.md`, `CLAUDE.md` (fájltérkép, állapot), `docs/dontesek/0008-npc-valasz-artifact.md`, `docs/mukodes.md`.

## Mi lett belőle – kívánságlista (2026-12-21)
Kész (a felhasználó kérése, 2026-12-21; 7., 13–15. döntés), lépésenként külön commit: `a693767` (netes keresés mindig elérhető, Haiku ki), `7b6198b` (új NPC kitöltött profillal), `a43c475` (beszélgetések, chatnézet). Előtte `add2aa2` (11–12. döntés: új NPC a kérdésből, végleges válasz és megjegyzés). A teljes tesztcsomag 712 teszt, mind sikeres. Minden lépés: fejlesztő → teljes teszt + `ellenorzes.ps1` → `ellenorzo` → javítókör → szűk újraellenőrzés.
Eltérések / pontosítások:
- A webes jelző (`webForrasNelkul`) csak új webes összefoglalónál változik; „nincs érvényes https forrás” is forrás nélkülinek számít.
- A Megállítás az új NPC láncán `S.leall` jelzővel működik (signal helyett), minden szakaszban.
- A kézzel indított „＋ Új NPC” szerkesztőjében a keresőmező üres (netes kereséshez a DM írja be a nevet).
- A beszélgetés átnevezése `set` (cím + letrehozva), hogy félig sikerült írás után is pótolja a dokumentumot; az árva (dokumentum nélküli, de körrel rendelkező) beszélgetés folytatható; a 0 körös nem látszik a listában.
- Újraindítás / Folytatás után a legutolsó kör aktív; 🌐 / ⚖ módban az Újra kérdezem ilyenkor előbb témát javasol, és utána is ugyanazt a (nem kimondott) kört cseréli.
- Élesben (valódi platformon) még nincs kipróbálva: a webes keresés tényleges működése és a chatnézet keskeny ablakban.

## Mi lett belőle (2026-12-20, az MVP lezárva)
Kész: az 1., 2. és 3. lépés (commitok: `b414fb1`, `5adbc2a`, `4042e57`); a 5. lépésből a `CLAUDE.md`, a `docs/mukodes.md` és a `docs/dontesek/0008`. A teljes tesztcsomag 637 teszt, mind sikeres (a `12-npc-valasz.js` kb. 77).
Eltérések a tervtől:
- **Az MVP-be bekerült** a profiljavaslat (mezőnként elfogadható / elvethető) és a forrásválasztó (📓 / 🌐 / ⚖), a netes téma javaslata és a téma-figyelmeztetés (ismert név), a „Mi megy ki” lista kivehető elemekkel, a Megállítás és az Újra kérdezem.
- **A 0. lépés (próba) tárgytalan** lett: a 10. döntés (mappaválasztás, `full-access` nélkül) miatt nem kellett `files` / `mcp` próba.
- **A 3. lépés** a mappaválasztás + „↻ Jegyzetek újraolvasása” lett (nem `Kapu.fajlok` projekt-azonosítóval); az olvashatatlan fájl hibajelzést ad.
- **A `npc-valasz/README.md` nem készült el** (a tudás a `docs/mukodes.md`-ben és a 0008-ban van); ha kell, külön lépés.
- **A közzétételt** a fő session végzi (`publish_files`: `index.html`, `logika.js`, `felulet.js`).
- **Nyitott (4. „később”):** 🔎 Mélyebb keresés, Kérdezz tovább, NPC-import a DM Screen mentéséből, a napló exportja `.md`-be.
- **Ismert korlátok:** élesben még nincs kipróbálva; a téma-figyelmeztetés csak az ismert neveket figyeli, kampányhelyszínt nem; nagyon rövid (legfeljebb 4 betűs) név egybetűs raggal téves találatot adhat; a mappát minden indításkor újra ki kell választani.
- **Az `Óvatos` válaszfajta** kimaradt (az Alapértelmezett és a csúszka lefedi), ahogy a terv 5. döntése is írja.

## Teszt (`tests/csoportok/12-npc-valasz.js`, csak kitalált adattal)
Tisztítók (hosszkorlát, ismeretlen mező, rossz enum, kétszer futtatva ugyanaz); kontextus-korlátok; jegyzetszűrés (ponttal kezdődő mappa ki, kapcsolós mappák, alias, frontmatter, ragozott név, `[[…]]`, rövid alias, sorrend, 10 000-es korlát, kivett elem); ál-`claude`: 4 kártya, az első az Alapértelmezett, ✓ Ezt mondta → `kimondott` + a következő kérésben a mondat, profiljavaslat csak elfogadva kerül be, mindig `default` modellszint (Haiku nincs); forrás: 📓 módban nincs webes hívás, 🌐 / ⚖ módban **a webes hívásban nincs profil-, napló- és jegyzetszöveg**, csak a téma; hibák; XSS (`<img onerror>` a névben, kérdésben, jegyzetben, AI-válaszban, webes címben); adattár: betöltéskor nincs írás, a naplóban nincs jegyzetszöveg; elszigeteltség: nincs közös modul, `localStorage` és beégetett útvonal (`:\`), Claude nélkül csak a tájékoztató.

## Kockázatok és kapuk
- **Privát adat a nyilvános tárolóban** – a mappanevek a beállításokban vannak, nem a kódban; a tesztek kitaláltak; az `ellenorzes.ps1` tiltott szavai; a próba eredménye csak a `CLAUDE.local.md`-be.
- **Webes keresés** – csak a DM által látott, általános téma megy ki.
- **Előfizetési keret** – a kontextus-korlátok tartják kordában (a ⚡ Gyors / Haiku 2026-12-21 óta nincs).
- **A felhasználó teendői** (a próba után kattintásonként leírva): a jegyzetelérés beállítása a desktop appban, az artifact telepítése asztali appként, beleegyezés az első kérdésnél, a mappák kiválasztása a ⚙ Beállításokban.
