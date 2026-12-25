// Indulás (az utolsó betöltött fájl): a Firebase-modul kapuja (DMApp), az eseményfigyelők felkapcsolása és az első rajzolás.
// Csak ez a fájl futtat kódot betöltéskor (a többi csak deklarál; docs/dontesek/0001, 0006). Ha változik: modul('indulas', N) és az index.html-ben az indulas.js?v=N és a VART_MODULOK.
'use strict';
modul('indulas', 8);

// a Firebase-modul (index.html alja) hívja, amikor kiderül, be vagy-e lépve
window.DMApp = {
  async setAuth(a) {
    authInfo = a;
    elonezetKi();  // ha egy korábbi belépés előnézete még nyitva van
    if (hianyosFajl()) { Tar.kapcsol(null); renderGate('Az oldal egy része régi változatból töltődött be.<br>Frissítsd az oldalt: <b>Ctrl + F5</b>. Az adataid megvannak.'); return; }
    if (a.status === 'signedIn') {
      Tar.kapcsol(a.db);
      // a legutóbbi állás a böngészőből rögtön látszik (csak nézhető), amíg a friss megjön
      renderGate('Adatok betöltése…');
      try { if (elonezetBe(a.email)) { render(); renderGate('⏳ Frissítés a felhőből… Addig csak nézhető.', true); } }
      catch { elonezetKi(); }  // ki nem rajzolható másolat: marad a várakozó képernyő
      try {
        await loadFromDb(); adatKesz = true; renderGate(null); helyiMasolat(a.email); dailyBackup();
        sheetUnsub?.(); sheetUnsub = sheetsWarn ? null : Tar.lapok.figyel(onSheets, () => {});
      }
      catch (e) {
        elonezetKi(); Tar.kapcsol(null);
        renderGate(e.code === 'permission-denied'
          ? `Ez a Google-fiók (${esc(a.email)}) nem fér hozzá az adatokhoz.<br><button data-act="signOut">Másik fiókkal</button>`
          : `Nem sikerült betölteni az adatokat (${esc(e.code || e.message)}).<br><button data-act="reload">Újra</button>`);
        return;
      }
    } else if (a.status === 'unconfigured') { Tar.kapcsol(null); loadLocal(); adatKesz = true; renderGate(null); }
    else if (a.status === 'signedOut') {
      Tar.kapcsol(null); sheetUnsub?.(); sheetUnsub = null;
      renderGate(`<b style="font-size:40px;color:var(--accent)">⚔</b><br>Lépj be a Google-fiókoddal, hogy elérd a DM Screen adataidat.<br>
        <button class="primary" data-act="signIn">Belépés Google-fiókkal</button>${a.error ? `<p style="color:var(--red)">${esc(a.error)}</p>` : ''}`);
    }
    render();
  }
};

// a figyelők a régi sorrendben (a régi index.html-szkript sorrendje szerint)
function indulas() {
  Ertesito.naplo = log;
  Ertesito.mentesAllapot = setSaveState;
  Ertesito.lapokValtoztak = () => { rajzolGepelesKozben(); konyvtarFrissit(); csapatFrissit(); };
  window.addEventListener('beforeunload', e => {
    if (hianyosFajl() || elonezet || !adatKesz) return;  // betöltés előtt vagy sikertelen betöltésnél az üres állapot ne írja felül a másolatot
    try { Bongeszotar.ir(HELYI.allapot, JSON.stringify(S)); } catch {}  // régi kozos.js mellett se akadjon el a mentés
    if (saveTimer) { doSave(); e.preventDefault(); }
  });
  if (chan) chan.onmessage = e => { if (e.data?.type === 'hello') broadcast(); };
  elonezetEsemenyek();  // elsőként: előnézetben a többi figyelőt megelőzi
  szerkesztoEsemenyek();
  veletlenAblakEsemenyek();
  $('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });
  fajlBetoltesEsemenyek();
  akciokEsemenyek();
  render();
}
indulas();
