// Támadás a kijelölt célpontra (logika, DOM nélkül): talált-e, a támadás sebzésrészei, felülírás és alkalmazás. Csak a memóriában van, az S-be nem kerül;
// a célpont HP-ja csak az Alkalmazra változik. Rétegek: docs/dontesek/0006. Ha változik, amire más fájl támaszkodik: modul('celzas', N) és az index.html-ben a celzas.js?v=N és a VART_MODULOK.
'use strict';
modul('celzas', 1);

// {tamado, cel (cid-ek), label, kind, varazs, total, nat, talalt, eredeti, krit, reszek: [{expr, type, total}], kezi: null|szám, gombok: [{expr, type, plusz, hatas}], S} vagy null
let celzas = null;
// a nyitott célzás; megszűnik, ha a támadó vagy a célpont már nincs a harcban, vagy új az S (visszaállított mentés, importálás)
function celzasFriss() {
  if (celzas && (celzas.S !== S || !byId(celzas.tamado) || !byId(celzas.cel))) celzas = null;
  return celzas;
}
function celzasVege() { celzas = null; }
// a beírandó sebzés: a kézi szám, különben a részek összege; még semmi: null
const celzasOsszeg = () => celzas.kezi ?? (celzas.reszek.length ? celzas.reszek.reduce((s, r) => s + r.total, 0) : null);
// a nyitott célzás bezárása új támadás előtt; a dobott, de nem alkalmazott sebzésre figyelmeztet
function celzasLezar() {
  if (celzasFriss()?.talalt && celzasOsszeg() > 0)
    Ertesito.naplo(`⚠ ${esc(nameOf(byId(celzas.tamado)))} → ${esc(nameOf(byId(celzas.cel)))}, ${esc(celzas.label || 'Támadás')}: ${esc(celzasOsszeg())} sebzés nem lett alkalmazva`, 'warn');
  celzas = null;
}
// új célzott támadódobás (total, nat: a rollHit eredménye); az előző helyére lép
function celzasUj({tamado, cel, label, kind, varazs, total, nat, gombok}) {
  const t = byId(tamado), c = byId(cel);
  if (!t || !c) return;
  celzasLezar();
  const talalt = nat === 20 || (nat !== 1 && total !== '✗' && total >= c.c.ac), krit = nat === 20;
  celzas = {tamado, cel, label, kind, varazs, total, nat: nat ?? null, talalt, eredeti: talalt, krit, reszek: [], kezi: null, gombok, S};
  Ertesito.naplo(`→ ${esc(nameOf(c))} (AC ${esc(c.c.ac)}): ${krit ? 'kritikus találat' : talalt ? 'talált' : 'nem talált'}`, krit ? 'crit' : '');
}
// a sebzésdobás a nyitott célzás támadásához tartozik-e (ugyanaz a támadó és sor, és nem gyógyítás / időtartam): a célzás vagy null
function celzasEgyezik(cid, label, type) {
  const c = celzasFriss();
  return c && c.tamado === cid && label && c.label === label && type !== '-' ? c : null;
}
// egy dobott rész; ugyanazt a gombot (expr + type) újra dobva cserél. A kézzel beírt számhoz az új rész hozzáadódik, cserénél újra az összeg érvényes.
function celzasResz(expr, type, total) {
  if (!celzasFriss()?.talalt) return;
  const uj = {expr, type, total: Math.max(0, +total || 0)}, i = celzas.reszek.findIndex(r => r.expr === expr && r.type === type);
  if (i >= 0) { celzas.reszek[i] = uj; celzas.kezi = null; }
  else { celzas.reszek.push(uj); if (celzas.kezi != null) celzas.kezi += uj.total; }
}
function celzasReszKi(i) { if (celzasFriss()) { celzas.reszek.splice(i, 1); celzas.kezi = null; } }
// a DM felülírja: talált ↔ nem talált
function celzasAtvalt() {
  if (!celzasFriss()) return;
  celzas.talalt = !celzas.talalt;
  Ertesito.naplo(`→ ${esc(nameOf(byId(celzas.cel)))}: ${celzas.talalt ? 'mégis talált' : 'mégsem talált'} (a DM döntése)`);
}
function celzasKrit() { if (celzasFriss()) celzas.krit = !celzas.krit; }  // csak a későbbi dobásokra hat
function celzasBeir(ertek) { if (celzasFriss()) celzas.kezi = ertek === '' ? null : Math.max(0, parseInt(ertek) || 0); }
// ½ (lefelé kerekít) és ×2 a mostani összegre
function celzasSzoroz(arany) { if (celzasFriss() && celzasOsszeg() != null) celzas.kezi = Math.floor(celzasOsszeg() * arany); }
// a célpont ellenállása / immunitása / sebezhetősége, ha a szövege említi a sebzés valamelyik típusát: [[megnevezés, teljes szöveg]] – nem számol helyette
function celzasFigyelmeztetesek() {
  const c = celzasFriss() && byId(celzas.cel).c;
  if (!c) return [];
  const tipusok = [...new Set([...celzas.gombok, ...celzas.reszek].map(y => y.type.toLowerCase()).filter(Boolean))];
  return [['ellenállás', c.resist], ['immunitás', c.immune], ['sebezhetőség', c.vuln]].filter(([, tx]) => tipusok.some(t => String(tx || '').toLowerCase().includes(t)));
}
// egyetlen sebzés (egy találat = egy koncentráció-mentő), a célzás bezárul; visszatér a célpont
function celzasAlkalmaz(n) {
  if (!celzasFriss()) return null;
  const x = byId(celzas.cel);
  celzas = null;
  if (n > 0) damage(x, n); else Ertesito.naplo(`<span class="who">${esc(nameOf(x))}</span>: 0 sebzés`);
  return x;
}
