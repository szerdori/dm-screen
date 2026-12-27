// Támadás a kijelölt célpontra (logika, DOM nélkül): talált-e, a támadás sebzésrészei, felülírás és alkalmazás. Csak a memóriában van, az S-be nem kerül;
// a célpont HP-ja csak az Alkalmazra változik. Rétegek: docs/dontesek/0006. Ha változik, amire más fájl támaszkodik: modul('celzas', N) és az index.html-ben a celzas.js?v=N és a VART_MODULOK.
'use strict';
modul('celzas', 3);

// {tamado, cel (cid-ek), label, kind, varazs, total, nat, talalt, eredeti, krit, reszek: [{expr, type, total, mentos}], kezi: null|szám, gombok: [{expr, type, plusz, hatas, mentos}],
// mentoAlap: a sor mentője {ab, dc, fele} vagy null, mento: az elindított mentőkör (mentodobas.js) vagy null, S} vagy null; mentos: a mentőhöz kötött sebzés;
// uj: a kézi szám után dobott rész – ez hozzáadódik a kézi számhoz, a korábbiakat a kézi szám már magában foglalja
let celzas = null;
// a nyitott célzás; megszűnik, ha a támadó vagy a célpont már nincs a harcban, vagy új az S (visszaállított mentés, importálás)
function celzasFriss() {
  if (celzas && (celzas.S !== S || !byId(celzas.tamado) || !byId(celzas.cel))) celzasVege();
  return celzas;
}
function celzasVege() { const c = celzas; celzas = null; mentoKorVege(c?.mento); }
// a beírandó sebzés: a kézi szám, különben a részek összege; még semmi: null
// (g: a célzás vagy a csoportos mentő; a mentőhöz kötött rész a célzásban a mentő szerint teljes / fele / semmi, eredmény nélkül egyelőre teljes)
const reszErtek = (g, r) => r.mentos && g.mento ? Math.floor(r.total * (mentoArany(g.mento, g.mento.celok[0]) ?? 1)) : r.total;
const sebzesOsszeg = g => g.kezi == null && !g.reszek.length ? null : g.reszek.reduce((s, r) => s + (g.kezi == null || r.uj ? reszErtek(g, r) : 0), g.kezi ?? 0);
const celzasOsszeg = () => sebzesOsszeg(celzas);
// a nyitott célzás bezárása új támadás előtt; a dobott, de nem alkalmazott sebzésre figyelmeztet
function celzasLezar() {
  if (celzasFriss()?.talalt && celzasOsszeg() > 0)
    Ertesito.naplo(`⚠ ${esc(nameOf(byId(celzas.tamado)))} → ${esc(nameOf(byId(celzas.cel)))}, ${esc(celzas.label || 'Támadás')}: ${esc(celzasOsszeg())} sebzés nem lett alkalmazva`, 'warn');
  celzasVege();
}
// új célzott támadódobás (total, nat: a rollHit eredménye); az előző helyére lép
function celzasUj({tamado, cel, label, kind, varazs, total, nat, gombok, mentoAlap = null}) {
  const t = byId(tamado), c = byId(cel);
  if (!t || !c) return;
  celzasLezar(); mentoLezar();
  const talalt = nat === 20 || (nat !== 1 && total !== '✗' && total >= c.c.ac), krit = nat === 20;
  celzas = {...sorKondik(t, label), tamado, cel, label, kind, varazs, total, nat: nat ?? null, talalt, eredeti: talalt, krit, reszek: [], kezi: null, gombok, mentoAlap, mento: null, S};
  Ertesito.naplo(`→ ${esc(nameOf(c))} (AC ${esc(c.c.ac)}): ${krit ? 'kritikus találat' : talalt ? 'talált' : 'nem talált'}`, krit ? 'crit' : '');
}
// a sebzésdobás a nyitott célzás támadásához tartozik-e (ugyanaz a támadó és sor, és nem gyógyítás / időtartam): a célzás vagy null
function celzasEgyezik(cid, label, type) {
  const c = celzasFriss();
  return c && c.tamado === cid && label && c.label === label && type !== '-' ? c : null;
}
// egy dobott rész; ugyanazt a gombot (expr + type) újra dobva cserél. A kézzel beírt számhoz az új rész hozzáadódik, cserénél újra az összeg érvényes.
function sebzesResz(g, expr, type, total) {
  const uj = {expr, type, total: Math.max(0, +total || 0), ...(sebzesMentos(g, expr, type) ? {mentos: true} : {})}, i = g.reszek.findIndex(r => r.expr === expr && r.type === type);
  if (i < 0) g.reszek.push(g.kezi == null ? uj : {...uj, uj: true});
  else if (g.kezi != null && g.reszek[i].uj && g.reszek[i].mentos) g.reszek[i] = {...uj, uj: true};
  else { g.reszek[i] = uj; g.kezi = null; }
}
// (a kézi szám után dobott, mentőhöz kötött rész cseréje és törlése a kézi számot nem bántja: pl. beírt harapás + dobott méreg)
function sebzesReszKi(g, i) { const [r] = g.reszek.splice(i, 1); if (!(r?.uj && r.mentos)) g.kezi = null; }
function sebzesKezi(g, n) { g.kezi = n; g.reszek.forEach(r => { delete r.uj; }); }
// a mentőhöz kötött kocka-e (a leírásból kattintott ugyanilyen is): ezt a krit nem duplázza, mert nem a támadás sebzése
const sebzesMentos = (g, expr, type) => !!g.gombok.find(y => y.expr === expr && y.type === type)?.mentos;
function celzasResz(expr, type, total) { if (celzasFriss()?.talalt) sebzesResz(celzas, expr, type, total); }
// a támadáshoz kötött mentő indítása (újra kattintva újraindul): az eredménye szerint jár a mentőhöz kötött rész
function celzasMentoIndul({ab, dc, fele}, mode = '') {
  if (!celzasFriss()) return;
  mentoKorVege(celzas.mento);
  celzas.mento = {ab, dc, fele, celok: [{...mentoCel(celzas.cel), libId: byId(celzas.cel).c.libId}], keres: null};
  mentoIndul(celzas.mento, mode);
}
// dobott, mentőhöz kötött sebzésnél a mentőnek is kell eredmény (amit a kézzel beírt szám már magában foglal, ahhoz nem)
const celzasMentoKell = () => celzas.reszek.some(r => r.mentos && (celzas.kezi == null || r.uj)) && !(celzas.mento && !mentoVarok(celzas.mento).length);
// mentőhöz kötött, bejelölt állapothoz is kell a mentő eredménye (ha a sornak van mentője)
const celzasVanMento = c => !!(c.mento || c.mentoAlap);
const celzasKondiMentoKell = () => kondiPipalt(celzas).some(k => k.mentohoz) && celzasVanMento(celzas) && !(celzas.mento && !mentoVarok(celzas.mento).length);
function celzasReszKi(i) { if (celzasFriss()) sebzesReszKi(celzas, i); }
// a DM felülírja: talált ↔ nem talált
function celzasAtvalt() {
  if (!celzasFriss()) return;
  celzas.talalt = !celzas.talalt;
  // mellénél nincs mentő: a még váró telefonos kérés se maradjon kint
  if (!celzas.talalt && celzas.mento && mentoVarok(celzas.mento).length) { mentoKorVege(celzas.mento); celzas.mento = null; }
  Ertesito.naplo(`→ ${esc(nameOf(byId(celzas.cel)))}: ${celzas.talalt ? 'mégis talált' : 'mégsem talált'} (a DM döntése)`);
}
function celzasKrit() { if (celzasFriss()) celzas.krit = !celzas.krit; }  // csak a későbbi dobásokra hat
function sebzesBeir(g, ertek) { if (g) sebzesKezi(g, ertek === '' ? null : Math.max(0, parseInt(ertek) || 0)); }
function celzasBeir(ertek) { sebzesBeir(celzasFriss(), ertek); }
// ½ (lefelé kerekít) és ×2 a mostani összegre
// a mentő eredménye előtt nem: a hozzá kötött rész teljes értékkel olvadna a kézi számba
function celzasSzoroz(arany) {
  if (celzasFriss() && celzasMentoKell()) { Ertesito.naplo(`⚠ ${esc(nameOf(byId(celzas.cel)))}: a ½ és a ×2 előtt a mentő kell`, 'warn'); return; }
  if (celzasFriss() && celzasOsszeg() != null) sebzesKezi(celzas, Math.floor(celzasOsszeg() * arany));
}
// a célpont ellenállása / immunitása / sebezhetősége, ha a szövege említi a sebzés valamelyik típusát: [[megnevezés, teljes szöveg]] – nem számol helyette
function celzasFigyelmeztetesek() { return celzasFriss() ? sebzesFigyelmeztetesek(celzas, celzas.cel) : []; }
function sebzesFigyelmeztetesek(g, cid) {
  const c = byId(cid).c, tipusok = [...new Set([...g.gombok, ...g.reszek].map(y => y.type.toLowerCase()).filter(Boolean))];
  return [['ellenállás', c.resist], ['immunitás', c.immune], ['sebezhetőség', c.vuln]].filter(([, tx]) => tipusok.some(t => String(tx || '').toLowerCase().includes(t)));
}
// egyetlen sebzés (egy találat = egy koncentráció-mentő), a bejelölt állapotok, a célzás bezárul; visszatér a célpont
function celzasAlkalmaz(n) {
  if (!celzasFriss()) return null;
  const c = celzas, x = byId(c.cel), m = c.mento;
  const kap = c.talalt ? kondiPipalt(c).filter(k => !k.mentohoz || !celzasVanMento(c) || m && mentoBukott(m, m.celok[0])) : [];
  celzasVege();
  if (n > 0) damage(x, n); else if (!kondiPipalt(c).length) Ertesito.naplo(`<span class="who">${esc(nameOf(x))}</span>: 0 sebzés`);
  kondikFel(c.tamado, c.label, [[x, kap]], m || c.mentoAlap);
  return x;
}
