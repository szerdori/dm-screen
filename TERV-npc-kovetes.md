# Terv: fogyó erőforrások követése NPC-nél és szörnynél a DM Screen oldalpanelén

**Állapot: kész (2026-11-28), a `main`-en, élesítve 2026-11-28; a „Mi lett belőle” rész az eltérésekkel. A felhasználó teendője: nincs (szabály- és szabálykönyv-változás nincs); élesben kipróbálni egy varázsló NPC-vel és egy sárkánnyal.**

A felhasználó kérése (2026-11-28): a játékosoknál az oldalpanelen a beágyazott telefonos lap jól követi a fogyó dolgokat (spell slotok, erőforrások). NPC-nél is legyen ilyen, de úgy, hogy a **statok és a mentők elöl maradjanak** (NPC-nél ezekre van gyakran szükség, a játékosoktól a DM megkérdezi).

A nyitott kérdések a végén, mindegyiknél a javasolt válasz elöl. Minden lépés után `.\teszt.ps1` (fejlesztés közben szűrve), új teszt, `ellenorzes.ps1`, `ellenorzo` ügynök, commit és feltöltés csak jóváhagyással.

---

## Most (2026-11-28)
- Az oldalpanel (`renderDetail`, `js/felulet/harcter.js`) telefonos lapot csak annál mutat, akinek van lapja (`lapjaOf`): a játékosnál és a korábban játékos NPC-nél. A könyvtárban a 📱 (lap létrehozása) csak játékosnál látszik (`js/felulet/konyvtar-ablak.js`).
- A statblokk (`statblock()`): fejléc, AC / HP / Init, a hat képesség a mentőkkel (kattintható), utána a szekciók szövegként. Követhető benne: **semmi**. A csempén: legendás akciók pöttyei (`x.leg`), a ⟳ Recharge csak dob, nem jegyzi meg, hogy a képesség el van-e használva.
- A spell slotok, az „X/day” varázslatok és képességek, a Legendary Resistance csak szövegként vannak ott.

## Döntések (a felhasználó, 2026-11-28)
1. **Nem a teljes telefonos lap**, hanem a statblokk kap követést (a homebrew / MM-lény nem fér bele az osztályos lapba, és a statok így elöl maradnak).
2. **A követés a harcban él** (harcosonként; a ⎘ másolat teljes erőforrással indul), és **a mentett encounter** (Könyvtár → ⚔ Mentett encounterek → Jelenlegi mentése) **az aktuális állással menti**, mint a HP-t. A „💾 Mentés fájlba” is viszi (a harc része).
3. **Ahol lehet, egységes a telefonos lappal:** ugyanolyan pöttyök, a varázslat sora ugyanúgy (név → leírás, spell attack, mentő + DC, kocka, ✨ Cast slotválasztással).
4. **A felismerés a szabványos szövegre épülhet:** a lények a **Monster Manual 2014**-ből (5e.tools-import) jönnek, vagy „játékos jellegű” karakterek. Az MM 2024 formáját (Spellcasting akció „2/Day Each”) nem kell kezelni.
5. **Recharge** (2026-11-28): a lény köre elején a program magától dob, ha el van használva (MM-szabály), és a napló írja az eredményt.
6. **Játékos jellegű NPC** (2026-11-28): ha van telefonos lapja, lap módban felül a képességek + mentők sora; a könyvtárban NPC-nek is létrehozható lap, **gazda nélkül, és a csapat (a játékosok) nem látja** (lásd 5. lépés).
7. **Ami nem fér a szabványba** (2026-11-28): nem kell a statblokk szövegét belepréselni – a szerkesztőben egy **szabad szöveges „Követendő” mező** (lásd 3. lépés).
8. **↺ Visszaállítás** (2026-11-28): egyetlen gomb, ami mindent visszatölt (long rest).

---

## Mit lát a DM (statblokk mód, NPC és szörny)
Sorrendben, felülről:
1. **Változatlanul:** a harci vezérlők, név, AC / HP / Init, **a hat képesség és a mentők** (kattintható próba / mentő).
2. **Új: ⚡ Erőforrások** blokk (csak ha van mit követni), a telefonos lap Erőforrások / Spell slotok soraival azonos kinézettel:
   - **Spell slotok szintenként** („1st level (4 slots)” → 4 pötty).
   - **X/day varázslatok** („3/day each: …” → varázslatonként 3 pötty; „1/day: …” → 1 pötty).
   - **X/Day képességek és akciók** („Legendary Resistance (3/Day)”, „Breath Weapon (1/Day)”), és a „/rest” is.
   - **Recharge:** ✓ kész / ✗ elhasználva. Használatkor (a támadás vagy a sor kattintása) elhasználtra vált; **a lény köre elején a program magától dob** (5–6 vagy a megadott), és a napló írja: „⟳ Fire Breath: d6 = 5 — feltöltődött ✓”. A ⟳ gomb kézzel is dob, a ✓ / ✗ kattintással kézzel is átállítható. A „Recharge after a Short or Long Rest” nem dob, csak a ↺ tölti vissza.
   - **Követendő (szabad szöveg):** a szerkesztő új mezőjének sorai (lásd 3. lépés): a számos sor pöttyöket kap, a szám nélküli emlékeztetőként látszik.
   - **Legendás akciók** pöttyei (a mostani `x.leg`, ugyanaz az adat, a csempén is marad).
   - **↺ Visszaállítás** gomb (long rest): minden pötty vissza (rákérdez).
3. **A Spellcasting / Innate Spellcasting szekció varázslatsorokkal** (a telefonos lap `spellRow`-jának megfelelője): a név a leírást nyitja (szabálykönyvből), mellette spell attack gomb, mentő + DC („WIS 15”), a kocka (cantripnél a lény varázslószintjén: „is a 9th-level spellcaster”, ennek hiányában a CR), 🌀 koncentráció, és **✨ Cast**: slotos varázslatnál a szabad slotszintek közül választ (magasabb szinten ⬆), X/day-nél abból a keretből vesz el, at will / cantripnél nem fogy semmi. A koncentrációs varázslat beállítja a harcos koncentrációját; a napló: „✨ Mage: Fireball (3. szint)”.
4. A többi szekció (Actions, Reactions, Legendary…) változatlan, a „(2/Day)” és „(Recharge 5–6)” sorok neve mellett a pöttyök / ✓✗ is.

**A csempén** (egységesen a játékos csempéjével, ahol slot nem látszik): a legendás akciók (mint most) és a Recharge ✓ / ✗ állapota a támadás sorában; a slot és az X/day csak az oldalpanelen.

---

## Szerződés (contract-first)
- **Harcos** (`normCombatant`, a harc állapota): új, nem kötelező `used: {kulcs: egész ≥ 0}` – kulcsonként az elhasznált darab (Recharge: 0 = kész, 1 = elhasználva). A kulcs a felismert erőforrásé (**minden kulcs kisbetűs**, pl. `slot:3`, `slot:p`, `nap:fireball`, `nap:legendary resistance`, `rech:fire breath`, `kov:lélekkő töltései`; azonos név esetén `#2`, `#3`), legfeljebb a maximum; ismeretlen kulcs kiesik, ha a statblokk megváltozott. A legendás akció marad `leg`.
- **Mentett encounter** (`dmscreen_saved`, a `list` lényei): ugyanez a `used` (csak ha nem üres), mint a `hp.cur`; a könyvtári lényen átmegy a tisztításon, de ott nem számít; az `addToEncounter` és a `normCombatant` törli a lényről, betöltéskor (`encounterBetoltese`) a harcosra kerül.
- **Lény** (`normCreature`, `dmscreen_library` és a harcos `c`-je): új, nem kötelező `kovetendo` szöveg (legfeljebb 2000 karakter, a `normCreature` vágja). Soronként egy tétel: a sor végi szám vagy „N/day”, „N/rest”, „(N)” a darab (pl. „Lélekkő töltései: 3”, „Árnyugrás (2/day)”); szám nélküli sor csak emlékeztető (pl. „Ha 50 HP alá esik: második fázis”). A kulcs: `kov:` + a sor neve kisbetűvel. Az 5e.tools-import nem tölti; a sablonfájl (`⬇ Sablon letöltése`) üresen tartalmazza. A „Mentés a könyvtárba” és a ⎘ viszi.
- `SZERZODES.md`, `szerzodes.js` / `normCombatant` / `normSaved`, „Szerződés” teszt; verzióemelés a `verzio.ps1`-gyel.
- `firestore.rules`: **nem kell változtatni** (a DM saját dokumentumai). Szabálykönyv-újratöltés: nem kell.

## Lépések
1. **Felismerés (logika, DOM nélkül)** – új `js/logika/npc-eroforras.js`: `npcEroforrasok(c)` → lista `{kulcs, nev, max, fajta: 'slot' | 'nap' | 'rech' | 'la' | 'kov', szint?, varazslatok?}` a statblokk szövegéből és a `kovetendo` mezőből; `npcVarazslas(c)` → DC, spell attack, varázslószint („is a 9th-level spellcaster”; ha nincs, a CR), varázslatok szintenként / keretenként. Formák (MM 2014, 5e.tools-import): `At will:`, `3/day each:`, `1/day:`, `1st level (4 slots):`, `Cantrips (at will):`, `/rest`, `/week`; névben „(N/Day)”, „(Recharge N–6)”, „(Recharge after a Short or Long Rest)”. Tesztek: SRD-szerű, MM 2014 formájú minták (Spellcasting, Innate, warlock-szerű slot, Recharge-változatok, két varázslás), `kovetendo` sorai (számos, szám nélküli, üres), hibás / szokatlan szöveg → nincs erőforrás, nem omlik össze.
2. **Szerződés:** a `used` mező a harcoson és a mentett encounterben, a `kovetendo` a lényen (lásd fent), teszt.
3. **Oldalpanel: ⚡ Erőforrások blokk** (`harcter.js`, `akciok.js`: `npcRes`, `npcRech`, `npcVissza`), Recharge állapot a csempén, automatikus Recharge-dobás a lény köre elején (`js/logika/harc.js`, a körváltás), a ⎘ teljes erőforrással. A szerkesztőben (`js/felulet/szerkeszto.js`) a „Követendő” szövegmező, rövid súgóval a sor formájáról. Tesztek: pötty kattintás, maximum, ↺, mentett encounter oda-vissza, ⎘, Recharge a kör elején (`stubRnd`: 4 → marad ✗, 5 → ✓; kész Recharge-nél nincs dobás), a „Követendő” sorai a blokkban.
4. **Varázslatsorok** a Spellcasting szekcióban: leírás, attack, DC, kocka, ✨ Cast slotválasztással, koncentráció, napló. A sor kódját lehetőleg a telefonos lappal közös segédekből (`Sheet.spellSave`, `Sheet.cantripKocka`, `Sheet.dmgType`, `Sheet.spellGyogyit`). Tesztek: Cast fogyaszt, nincs szabad slot → nem enged, X/day keret, cantrip kocka a szinten.
5. **Játékos jellegű NPC:** lap módban a kompakt vezérlők alatt egy sor a hat képességgel és a mentőkkel (a lapból, kattintható próba / mentő a DM naplójába). A könyvtárban a 📱 NPC-nél is: lap a könyvtári adatokból (`lapKonyvtarbol`), **gazda nélkül (`owner: ''`)**, a megerősítő szöveg NPC-hez igazítva („a játékosok nem látják”). **A csapat ne lássa:** a `firestore.rules` szerint a lapot (`sheets/`) csak a gazdája és a DM olvashatja, a nyilvános részt (`characters/`) a játékos csak „party” láthatóságnál – ezért gazda nélkül és nem „party” NPC-nél a játékosok semmit nem kapnak meg; a 👥 Csapat automatikus listájába az NPC most sem kerül. Ha az NPC láthatósága „party” (a csapat ismeri), a nyilvános része (név, kép, szint, HP az ottani beállítás szerint) ugyanúgy látszik, mint eddig; a lap maga akkor sem. Tesztek: NPC-lap létrehozása → `owner: ''`, a nyilvános rész nem jön létre / nem „party”; a stat sor lap módban NPC-nél megjelenik (játékosnál a nyitott kérdés 1. pontja szerint).
6. **Lezárás:** `docs/mukodes.md`, `CLAUDE.md` állapot, e terv „Mi lett belőle” része.

## Érintett fájlok
`js/logika/npc-eroforras.js` (új), `js/logika/harc.js` (`used`, ⎘, mentett encounter), `szerzodes.js`, `SZERZODES.md`, `js/felulet/harcter.js` (`statblock`, `tileHtml`, `renderDetail`), `js/felulet/akciok.js`, `js/felulet/szerkeszto.js` (a „Követendő” mező), `index.html` (`<script src>`, `VART_MODULOK`, stílus), `tests/keret.js` (`APP_NEVEK`), `tests/csoportok/` (a harc- és a szerződéscsoport), az 5. lépésnél `js/felulet/konyvtar-ablak.js` és `js/lap/` (ha a lap kapja a stat sort, és nem a DM oldal).

## Felhasználó teendője
Várhatóan nincs (szabály- és szabálykönyv-változás nincs). Élesben kipróbálni egy varázsló NPC-vel és egy sárkánnyal.

## Nyitott kérdések
Nincs. Az utolsó kettőnél a javasolt válasz lett (a felhasználó a javaslatok után a lépések elvégzését kérte, 2026-11-28): a stat sor lap módban **csak NPC-nél**; a meglévő, „party” láthatóságú NPC-k **maradnak**, ahogy vannak (a lap rejtett, a nyilvános rész gazda nélkül látszik).

## Mi lett belőle (2026-11-28)
Kész, lépésenként külön commit a `main`-en; viselkedés: `docs/mukodes.md` „🧾 NPC-követés”, adat: `SZERZODES.md` (`used`, `kovetendo`). Eltérések és pontosítások a tervhez képest:
- **Kulcsok:** minden kulcs kisbetűs (`slot:3`, `slot:p`, `nap:…`, `rech:…`, `kov:…`), azonos névnél `#2`; a felület a végleges kulcsot a logikától kapja (`npcEroforrasok(c, varOut)`), így két varázslás azonos szintű slotja külön keret, és a slotválasztó csak a saját varázslás slotjait kínálja.
- **`kovetendo` üresen nem tárolódik** (a régi lények és az aranyminták nem változnak); a `used` csak a harcoson és a mentett encounterben számít, a könyvtári lényen átmegy, de nem számít.
- **A szekciók nevei mellett** is ott a pötty / ✓ (az ⚡ blokkon és a csempén kívül), a Recharge-et a támadás / sebzés kattintása használja el (a sor maga nem kattintható).
- **A fel nem ismert sor** a Spellcasting fejlécében marad (nem tűnik el); a ⬆ „erősebb”, ha a leírásban van At Higher Levels (mint a telefonos lapon); a sorban és a naplóban a szabálykönyv szerinti név.
- **⬆ szintlépés-engedély NPC-nél nincs** (nincs játékosa; a `docs/mukodes.md` korábbi állítása szerint).
- **Nem lett:** figyelmeztetés, ha a DM egy elhasznált Recharge-es akció támadására kattint (nem volt követelmény).

## 7. lépés: csíkok, mint a telefonos lapon (a felhasználó kérése és döntései, 2026-11-28, az élesítés után)
- **Kérés:** a Bardic Inspiration az Erőforrásoknál és a szövegben is pöttyös volt – egy helyen legyen; a varázslatok ugyanolyan csíkok legyenek Cast gombbal, mint a karakterlapon; a leírás csak kattintásra látszódjon; a fegyvertámadás csíkján támadó- és sebzésgomb.
- **Döntések:** a pötty „úgy, mint a karakterlapokon” – csak az ⚡ Erőforrások blokkban (a sorban nincs); **minden** statblokk-elem csík (Traits, Actions, Bonus actions, Reactions, Legendary), a játékos 📜 statblokkjában is.
- **Megoldás:** `js/felulet/harcter.js` `csik()` (details / summary), `elemCsik`, `npcSpellSor`; a nyitott csík a rajzolás után is nyitva marad (`csikNyitva`, a details `toggle` eseménye); a summary-n belüli gomb nem nyit-csuk (`akciok.js`). A varázslat leírása a csík törzsében (a korábbi felugró ablak megszűnt). Élesben (feltöltve 2026-11-28).

## 8. lépés: sorrend, kikövetkeztetett slotok, a szint jelölése (a felhasználó kérése és döntései, 2026-11-28)
- **Sorrend:** Actions → Bonus actions → Varázslatok → Reactions → Legendary → Traits (a gyakrabban használt elöl).
- **Slotok, ha a szöveg nem adja meg:** osztály és szint (a névből vagy a szövegből), ennek híján a CR mint teljes varázsló szint; ⚙ jelzi. Az Innate nem kap.
- **A saját, magyar forma** („Slotok: N. szint M. Fő varázslatai: N. – …; …”) is felismerve.
- **A szint jelölése:** a név után halványan „lvl N” / „cantrip”, mint a telefonos lapon; a lezáratlan „(2” nem kerül a névbe.

## 9. lépés: saját varázsló-NPC-k formája (a felhasználó kérése, 2026-11-28)
- **Kérés:** két saját, 4. szintű varázsló NPC megjelenítése nem volt rendben; a spell slotokat is becsülje.
- **Okok:** (1) a könyvtárban a „Web (2. szint). …” akció neve „Web (2” lett, mert a „Név. Szöveg” bontás a zárójelen belül vágott (`splitEntry`); (2) a Spellcasting egysoros, saját formája („Cantrips: … Készített: 1. szint – …; 2. szint – … Slotok: … MARADT: …”) nem volt ismert.
- **Megoldás:** `splitEntry` a zárójelen kívül vág, a `normCreature` a régi rossz bontást helyrehozza (szerződés: `SZERZODES.md`); `npcMagyarSorok` az új formával és a harc eleji állással (MARADT / Elhasznált → `npcKezdoUsed`, az `addToEncounter` ezzel indít); „lvl 4 Wizard” szintfelismerés; a szekcióban álló varázslat („Web (2. szint)”) „lvl 2”-vel és ✨ Casttal.
