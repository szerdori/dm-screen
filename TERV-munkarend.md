# Gyorsabb orchestrator-munkarend és szkriptek – terv

*Készült: 2026-12-24. Állapot: **elfogadva 2026-12-24**; mind az 5 lépés kész (2026-12-24).*

## A próba eredménye (5. lépés, 2026-12-24)

A 🎲 Szabad dobás kicsi sávban: **≈8 perc aktív idő** (a cél legfeljebb 12 volt; a terv elkészítése nélkül), 28 ezer írt és 2,6 millió összes token, ebből az `ellenorzo` 1,1 perc. A teljes teszt két valódi megjelenési hibán bukott el egymás után, az `ellenorzo` 1 közepes és 5 apró hibát talált; mind javítva. Tanulság: a dobósávot érintő változásnál rögtön a legrosszabb esettel (sok kocka, extra nagy betű, alacsony kijelző) érdemes a tesztet kezdeni.

## Mi lett belőle (1–4. lépés, 2026-12-24)

- **Kipróbálva szándékos hibákkal** (a commitolt állapot külön klónjában és a munkafán): a `visszarontas.ps1` a jó tesztet „ELKAPTA”, a semmit nem nézőt „NEM KAPTA EL”, a szintaxishibás elrontást „NEM ÉRTÉKELHETŐ” jelzéssel adta; hibás keresőszövegnél megállt; a munkafa és a legutóbbi teszteredmény változatlan maradt, ideiglenes mappa nem maradt. A `lepeszaras.ps1` bukott tesztnél és `HIBA`-nál 1-es, rendben lévő állapotnál 0-s kódot adott; friss sikeres futásnál a tesztet nem ismételte (6 mp). A `munkaido.ps1` a lenti kézi mérést adta vissza (183 perc).
- **Eltérések a tervtől:** új közös segédfájl (`tests/folyamat.ps1`); a szintaxishibát egy, a másolatba tett ellenőrző teszt ismeri fel (különben minden teszt bukna, és ez „elkaptának” látszana).
- **Az `ellenorzo` találatai javítva:** ha az app az elrontás után el sem indul, az „NEM ÉRTÉKELHETŐ”; a `ktest(...)` tesztek is új tesztnek számítanak; ha egyetlen új teszt sem futott, a kód 2; a `lepeszaras.ps1` az elején törli a régi átadócsomagot. Tudott korlát: a szintaxist csak `.js` fájlnál nézi külön, és terhelt gépen egy időtúllépéses bukás is „ELKAPTA” lehet (a bukott teszt neve látszik).
- **Buktató:** a PowerShell a „ és ” jelet idézőjelnek veszi: dupla idézőjeles szövegben ne használd.

## Cél

A felhasználó kérése: az orchestrator-munkamód legyen mindig a gyorsabb, és amit lehet, szkript végezzen ügynök helyett. A minőségi ellenőrzésekből semmi nem marad el: a teljes teszt, a visszarontásos próba és az `ellenorzo` megmarad.

Kis feladatnál az ügynökök indítása önmagában több idő, mint a fejlesztés. Ezért ott az orchestrator maga dolgozik: a cél a régi tempó. A gyorsulás a közepes és nagy feladatoknál várható.

## Mit mértem (az „NPC válasz” munkamenete, 2026-12-20–21)

| Ki | Aktív idő | Megjegyzés |
|---|---|---|
| `fejleszto` (6 futás) | 93 perc | ebből ≈24 perc a 72 tesztfuttatással járó parancs |
| fő session | ≈50 perc | az összes (183 perc) és az ügynökök idejének különbsége, közelítés |
| `tervezo` (2 futás) | 18 perc | egy terv 15 perc volt |
| `ellenorzo` (13 futás) | 16 perc | |
| `tesztelo` + `dokumentalo` | 2 perc | |

- A leglassabb parancsok között több kézi visszarontásos próba volt (másolat, elrontás, teszt, visszaállítás), egyenként 1–2 perc.
- Az ügynökök ugyanazokat a fájlokat olvasták újra: a legnagyobbat 13 ügynök összesen 22-szer nyitotta meg.
- A gép 4 logikai processzoros, ≈8 GB memóriával: egyszerre **legfeljebb 2** tesztfutás menjen.

## A) Munkarend: három sáv

*Az élő változat a `CLAUDE.md` „Orchestrator-munkamód” részében van; a határokat ott igazítjuk.*

Az orchestrator a feladat elején sávot választ, és egy mondatban megmondja, melyiket és miért. Ha bizonytalan, a nagyobbat választja.

| | Kicsi | Közepes | Nagy |
|---|---|---|---|
| Mikor | ≈150 sorig, új adatformátum és jogosultság nélkül | ≈150–500 sor, vagy bármilyen adatformátum-változás | több lépés, ≈500 sor fölött, vagy `firestore.rules` is változik |
| Terv | a fő session, pár sor a beszélgetésben | a fő session, legfeljebb 1 oldal | `tervezo`, legfeljebb 2 oldal, `TERV-*.md` |
| Fejlesztés | a fő session | egy `fejleszto` | lépésenként egy `fejleszto` |
| Teszt + gépi ellenőrzés | `lepeszaras.ps1` | `lepeszaras.ps1` | `lepeszaras.ps1` lépésenként |
| `ellenorzo` (ha kód változott) | egyszer, a végén | egyszer, a végén | lépésenként |
| Dokumentáció | a fő session | a fő session | `dokumentalo`, a lezáró lépésben |
| Jóváhagyás | terv; commit és feltöltés | terv; commit és feltöltés | terv; minden commit és feltöltés |

A sorok száma a teszttel együtt értendő, a `*.md` nélkül.

További szabályok:
1. **Sávváltás:** ha a kicsi feladat menet közben átlépi a ≈200 sort, vagy mégis adatformátum kell hozzá, a fő session megáll, szól, és a közepes sáv szerint folytatja.
2. **Verzióemelés** (`verzio.ps1`) önmagában nem teszi közepessé a feladatot. (Most a `CLAUDE.md` szerint kizárja a „kicsit”.)
3. **`tesztelo` csak bukott tesztnél**, ha az ok a kimenetből nem világos. A futtatás a szkript dolga.
4. **Javítókör folytatással:** a javítást ugyanaz a `fejleszto`, az újraellenőrzést ugyanaz az `ellenorzo` kapja (üzenettel folytatva), nem egy új. Pár soros javítást a fő session maga végez el, teszttel. A legfeljebb 2 javítókör megmarad.
5. **Nagy feladatnál lépésenként új beszélgetés**, a tervfájlból indulva. A fő session a lépés végén a tervfájlba írja, mi készült el és mi a következő.
6. **Változatlan:** egyszerre egy `fejleszto` ugyanabban a mappában; az ügynökök nem commitolnak; a mostani „Megállás és kérdés” esetek.

## B) Szkriptek

Mindkettő UTF-8 BOM-mal, PowerShell 5.1-re, és nem commitol, nem tölt fel.

### 1. `visszarontas.ps1` – tényleg elkapja-e a teszt a hibát?

A munkafa ideiglenes másolatán dolgozik (≈2,5 MB, `%TEMP%`), **a valódi fájlokhoz nem nyúl**. A másolatba csak a követett és az új, nem git-ignorált fájlok kerülnek, tehát a `CLAUDE.local.md` és az `adatok/` nem.

- **Egyszerű mód:** `.\visszarontas.ps1 -Csoport "Telefonos"` – az új tesztek a régi (HEAD szerinti) kóddal futnak. Kiírja, melyik új teszt bukik el (jó) és melyik nem (gyanús).
- **Listás mód:** `.\visszarontas.ps1 -Lista probak.json` – több célzott elrontás: név, fájl, mit, mire, melyik tesztek fussanak. Egyszerre 2 fut.
- **Biztosítékok:**
  - előbb elrontás nélkül is lefuttatja a kiválasztott teszteket; ha már az is hibás, megáll;
  - a cserélendő szövegnek pontosan egyszer kell szerepelnie a fájlban;
  - ha a tesztoldal el sem indul (pl. szintaxishiba), az „nem értékelhető”, nem pedig „a teszt elkapta”;
  - a végén csak a saját ideiglenes mappáit törli.
- **Mellékhaszon:** nem írja felül a legutóbbi teljes, sikeres futás eredményét, így a feltöltésnek nem kell újra tesztelnie.

### 2. `lepeszaras.ps1` – egy parancs a lépés végén

`.\lepeszaras.ps1` (több commitos lépésnél `-Alap origin/main`)

- Egyszerre futtatja a teljes `teszt.ps1`-et és az `ellenorzes.ps1`-et. Ha pontosan erre az állapotra már van friss, sikeres teljes futás, a tesztet nem ismétli (ugyanaz a szabály, mint a `feltoltes.ps1`-ben).
- Rövid összefoglalót ír: tesztek száma, csak a bukott tesztek, a `HIBA` és `FIGYELEM` sorok, kell-e `ellenorzo`.
- Ha futás közben változott egy fájl, szól, hogy az eredmény nem a mostani állapotra érvényes.
- **Átadócsomag** az ellenőrzőnek egy fájlban: az összefoglaló, a változás (diff) és az új fájlok. A `.git` mappába kerül, így nem juthat a tárolóba.
- Kilépési kód: 0 rendben, 1 bukott teszt vagy `HIBA`, 2 ha valamelyik rész nem futott le.

### 3. `munkaido.ps1` – mérés

A helyi Claude-naplókból kiírja egy munkamenet aktív idejét és tokenjeit ügynökönként. Csak számokat ír ki, a beszélgetés szövegét nem. Ezzel derül ki, hogy a munkarend tényleg gyorsabb-e.

## C) Lépések

| Lépés | Mit | Fájlok |
|---|---|---|
| 1 | `visszarontas.ps1`, kipróbálva | új szkript |
| 2 | `lepeszaras.ps1`, kipróbálva | új szkript |
| 3 | `munkaido.ps1`, összevetve a fenti mért adatokkal | új szkript |
| 4 | a munkarend átvezetése | `CLAUDE.md` („Orchestrator-munkamód”, „Ellenőrzés”, tesztelési szabályok, fájltérkép), `.claude/agents/*.md` |
| 5 | próba: a 🎲 kockadobó a kicsi sávban, méréssel | külön terv és jóváhagyás |

Az 1–3. lépés egymástól független, a 4. az első háromra épül. Ezt a munkát a fő session végzi, a végén egy `ellenorzo` futással.

**Hogyan ellenőrzöm a szkripteket:** a böngészős tesztek szkriptet nem futtatnak, ezért szándékos hibákkal, ahogy az `ellenorzes.ps1`-nél is történt:
- egy jó teszt elbukik a visszarontásnál, egy semmit nem néző tesztet pedig gyanúsnak jelez;
- hibás keresőszövegnél és szintaxishibánál nem jelez sikert;
- a munkafa előtte és utána bájtra azonos, ideiglenes mappa nem marad;
- a `lepeszaras.ps1` bukott tesztnél, `HIBA`-nál és rendben lévő állapotnál is a jó kilépési kódot adja;
- a végén a teljes `teszt.ps1`.

## Mit nem változtatunk

- Az app kódja, az adatformátum, a Firebase-szabályok, a `teszt.ps1` és a `feltoltes.ps1`.
- A commit és a feltöltés továbbra is csak külön jóváhagyással.

## Későbbre (a kockadobó mérése után döntünk)

- **Kódtérkép:** melyik függvény melyik fájl hányadik sorában van, hogy az ügynökök ne olvassanak be egész fájlokat.
- **Két `fejleszto` egyszerre, külön mappában**, független lépésekhez. Az összefésülés kockázata és a gép 4 processzora miatt nem az első kör része.
- ~~A `CLAUDE.md` „Állapot” részének áthelyezése külön fájlba~~ – kész 2026-12-24: `docs/elozmenyek.md`.

## Mire számítunk

| Feladat | Ágenses most | Ezután |
|---|---|---|
| kicsi (≈100 sor) | 15–25 perc | 6–12 perc |
| nagy (≈1000–1500 sor) | 1–2 óra | ≈50–95 perc |

Ezek becslések. **Siker:** a kockadobó aktív ideje legfeljebb 12 perc. Ha nem jön be, a `munkaido.ps1` bontásából nézzük meg, mi vitte el az időt.

## A felhasználó döntései (2026-12-24)

1. A három sáv és a határaik (≈150 és ≈500 sor): így indul, a mérések után igazítjuk.
2. Kicsi feladatnál is van `ellenorzo` a végén (a mért futások többnyire 1–3 percesek voltak).

**A felhasználó teendője:** nincs. Firebase-, szabálykönyv- vagy importteendő nincs.
