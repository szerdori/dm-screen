# Terv: a csapat közös készlete (tárgyak és pénz) a telefonos karakterlapon

**Állapot: kész (2026-12-03), a `main`-en. A felhasználó teendője: a `firestore.rules` publikálása a konzolban.**

A felhasználó kérése (2026-12-03): a partynak legyen egy közös konténere a karakterlap appban. Az ebben lévő tárgyakat minden partytag látja, de egyiknél sincsenek fizikailag (nem lehet ráhangolódni, nem lehet használni). Bármikor lehet a saját inventoryból betenni (rögtön látszik a közösben, a többieknek is), és ki is lehet venni.

## Döntések (a felhasználó, 2026-12-03)
1. **A DM Screenben nem kell nézet.** A DM bármelyik karakter lapjára belépve látja (a DM Screen beágyazott lapján is megjelenik, mert az ugyanaz a lap).
2. **Pénz is van benne.**
3. **Minden játékos egyetlen közös készletet lát, és bárki bármit kivehet**, engedélykérés nélkül.
4. **Egy napló az egész közös készlethez** (nem tárgyanként egy).

## Mit lát a játékos (Felszerelés fül)
- Alul **🎒 Közös készlet**: pénz, tárgyak (a névre koppintva a leírás), napló. Itt nincs „felszerelve”, „hangolva”, sebzésdobás.
- A saját tárgy lenyitva: **→ Közösbe**; több darabnál megadható, hány megy.
- A közös tárgynál: **Magamhoz veszem** (több darabnál: hány).
- **Pénz:** érménként (pp, gp, ep, sp, cp) beírható összeg, **Beteszem** / **Kiveszem**. Annál több nem mozdítható, mint amennyi ott van, ahonnan jön; átváltás nincs.
- **Napló** (lenyitható, legújabb elöl): „12.03. 19:40 · Karakternév betette: 2× Potion of Healing”, „… kivette: 15 gp”. Az utolsó 200 bejegyzés marad. A DM-é „(DM)” jelzést kap.
- Betéteskor a tárgyról lekerül a felszerelés, a hangolás és a tároló; a jegyzet vele megy. Az azonos tárgyak (név, ref, ritkaság, mágikus, jegyzet) összevonódnak, mindkét irányban.
- Törlés gomb a közösben nincs: elfogyott / eladott dolgot valaki kiveszi, és a saját lapján törli.
- **Internet kell hozzá.** Offline a gombok szólnak, és nem történik semmi.

## Szerződés (contract-first)
- Új dokumentum **`party/stash`**: `{items: [inventory-tételek], currency: {pp, gp, ep, sp, cp}, log: [{at, id, by, dm?, dir: 'in'|'out', what}], updatedAt}`; tisztító: `Sheet.normStash` (a `items` a `Sheet.normInventory`-n megy át, `equipped` / `attuned` mindig hamis, `container` üres, legfeljebb 500 tétel; `log` legfeljebb 200). Útvonal: `Szerzodes.UT`.
- Egyetlen dokumentum, mert minden mozgatás **tranzakció** (a lap és a készlet egyszerre változik, vagy egyik sem), így két egyidejű mozgatás nem írja felül egymást, és ugyanazt nem lehet kétszer kivenni. A tranzakció a felhőbeli friss lapból és készletből számol.
- **`firestore.rules`:** `party/stash`-t a DM és a játékosok olvashatják és írhatják, törölni csak a DM. Bizalmi határ: a szabály a tartalmat (pl. a naplót) nem védi egy szándékos átírástól.
- A szabály (mi mozdítható, összevonás, napló szövege) egy helyen, DOM nélkül, a `sheet.js`-ben.

## Mentések
- A DM Screen **napi felhős mentése és a fájlos mentés a készletet is viszi**, a visszaállítás vissza is tölti (nézet nem kell hozzá), hogy a lapok és a készlet együtt álljanak vissza. Régebbi mentés (készlet nélkül) a készlethez nem nyúl.
- **A karakterlap saját backupjának teljes visszaállítása** a régi felszerelést és pénzt hozza vissza, a készlethez nem nyúl: ami azóta a közösbe került, megduplázódik, amit onnan vett ki, elvész a lapról. A visszaállítás megerősítő kérdése erre figyelmeztet, ha a mentés óta ez a karakter mozgatott valamit (a napló alapján). A szintlépés visszavonása nem érinti (a felszerelést és a pénzt meghagyja).

## Lépések
Minden lépés után `.\teszt.ps1` (fejlesztés közben szűrve), új teszt, `ellenorzes.ps1`, `ellenorzo` ügynök; commit és feltöltés csak jóváhagyással.

1. **Szerződés és logika:** `SZERZODES.md`, `szerzodes.js` (`UT`), `sheet.js` (`normStash`, mozgatás be / ki, pénz, napló), `firestore.rules`, verzióemelés. Tesztek: tisztítás (XSS is), részleges mennyiség, összevonás, nincs elég pénz / tárgy, napló-vágás.
2. **Telefonos lap:** élő figyelés és tranzakció a `karakter.html` Firebase-moduljában, a „Közös készlet” rész (`js/lap/`), gombok. Tesztek ál-adatbázissal: be, ki, offline, eltűnt tárgy, kézi lapnál a támadás / AC frissítése, backup-visszaállítás figyelmeztetése.
3. **DM mentések:** `js/adat/tar.js`, `js/logika/mentes.js`. Tesztek: mentés–visszaállítás oda-vissza, régi mentés.
4. **Lezárás:** `docs/mukodes.md`, `CLAUDE.md` állapot, e terv „Mi lett belőle” része; összefésülés a `main`-re jóváhagyással.

## A felhasználó teendője a végén
Az új `firestore.rules` bemásolása a Firebase konzolba (kattintásonként leírva a lezáráskor), **még a feltöltés előtt vagy vele egy időben**. Szabálykönyv-újratöltés nem kell.

## Mi lett belőle (eltérések)
- Amíg egy mozgatás tart (lassú net), a felszerelés és a pénz nem írható: különben egy közben tett módosítás a régi listát írná vissza (dupla vagy elveszett tárgy).
- A DM fájlos mentése felhő mellett a készlet beolvasása után indul (egy pillanattal később).
- A backup-visszaállítás figyelmeztetése a napló megmaradt 200 bejegyzéséből dolgozik; ennél régebbi mozgatásról nem tud.
