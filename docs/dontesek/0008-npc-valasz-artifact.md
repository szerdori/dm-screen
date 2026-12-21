# 0008 – Az NPC válasz külön Claude artifact, nem a DM Screen része

*Állapot: elfogadva 2026-12-20 (a felhasználó döntése).*

## Háttér
Játék közben a játékosok olyan NPC-t kérdeznek, aki többet tud, mint a DM. Ehhez AI-válaszjavaslat kell az NPC profiljából, a jegyzetekből és a netről (`TERV-npc-valasz.md`). A DM Screen webapp a Firebase-re és egy nyilvános tárolóra épül; AI-híváshoz API-kulcs és külön számla kellene, a kulcsot pedig nem lehet biztonságosan egy kliensoldali appba tenni.

## Döntés
- **Külön Claude desktop artifact** (`npc-valasz/`), nem a DM Screen új oldala. A válaszokat a platform `sample` képessége adja a felhasználó előfizetéséből: nincs API-kulcs, nincs külön számla. A felhasználó mindig ugyanarról a laptopról mesél, ezért elég az asztali app (`desktop`, `full-access` nélkül).
- **Az adat az artifact saját adattárában (`db`) van, nem a Firebase-ben:** NPC-profilok, napló, profiljavaslatok, beállítások; csak a tulajdonos olvassa és írja. A DM Screen adatformátuma, a `firestore.rules` és a szabálykönyv nem változik. A felhasználó tudomásul vette, hogy az adat és a kiválasztott jegyzetrészletek a Claude-platformon mennek és tárolódnak.
- **A webes keresésbe nem kerül kampányadat.** A webes hívás csak a DM által látott és átírható, általános témát kapja (`webSearch: true`); a profil, a napló és a jegyzetek a külön, webkeresés nélküli válaszhívásba mennek. Az app figyelmeztet, ha a témában ismert név van.
- **A jegyzetek tartalma nem kerül az adattárba**, csak a fájlnevek; a szöveg csak memóriában van, a kiválasztott részletek mennek a kérésbe, a DM látja és kiveheti őket.
- **Jegyzetelérés mappaválasztással** (`webkitdirectory`, munkamenetenként újra), nem a desktop app teljes fájlhozzáférésével (`full-access`): azzal a platformon a webkeresés nem működik, és programfuttatási jogot is ad.
- A kampány nevei és a mappák útvonala nem kerülhetnek a tárolóba: az útvonal és a mappanevek a beállításokban vannak, a kód és a tesztek kitalált adattal dolgoznak.

## Következmények
- Az artifactot nem a GitHub Pages szolgálja: a fő session közzéteszi a platformon (`publish_files`, `index.html` + `logika.js` + `felulet.js`); a tárolóban lévő mappa a forrás és a teszt alapja. Frissítéshez újra közzé kell tenni.
- A tárolóban a mappa teszttel és ellenőrzéssel lefedett (`tests/csoportok/12-npc-valasz.js`, ál-`Kapu`-val, valódi hívás nélkül); nem tölt be közös DM Screen modult, nincs `localStorage`, ezért a verzióőr nem vonatkozik rá.
- A platform leírása szerint a `quick` modellszint párbeszédre nem való, ezért az alap a `default`, a „⚡ Gyors” kapcsoló a Haiku. **Kiegészítés (2026-12-21, a felhasználó döntése):** a ⚡ Gyors / Haiku megszűnt, minden válasz `default`; a netes keresés mindig választható (`TERV-npc-valasz.md` 7. és 13. döntés).
- A válaszok és a webes lore a felhasználó előfizetési keretéből mennek; a kontextus-korlátok (2026-12-21-ig a ⚡ Gyors is) tartják kordában.
- Ha a platform adattára vagy a mappaválasztás megváltozik, ez a döntés újraértékelendő.
