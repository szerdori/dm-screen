// Mentő-sáv (felület): „Támadó · Fireball: DEX mentő” a csempék fölött – célpontonként az eredmény és a rész, a sebzés és az Alkalmaz (mentodobas.js); a célzás-sáv mentősora is innen jön.
// Rétegek: docs/dontesek/0006 – a felület csak a logikát hívja, a Tar-t és a DB-t nem. Ha változik, amire más fájl támaszkodik: modul('mentodobas-sav', N) és az index.html-ben a mentodobas-sav.js?v=N és a VART_MODULOK.
'use strict';
modul('mentodobas-sav', 1);

const TIP_MENTO = 'Mentő a ☐-val kijelölt célpontoknak – az ellenfelek és NPC-k rögtön dobnak, a játékos a telefonján · Shift+kattintás: előny · Ctrl+kattintás: hátrány';
// a mentő gombja a csempén, a statblokkban és a célzás-sávban (a '.roll' szabály kezeli, akciok.js)
const mentoGomb = (m, cls = '') => m && ABIL.includes(m.ab) && m.dc > 0 ? `<span class="roll mento ${cls}" data-mento="${esc(m.ab)}" data-dc="${esc(m.dc)}" data-fele="${m.fele ? 1 : 0}" title="${TIP_MENTO}">${esc(m.ab.toUpperCase())} ${esc(m.dc)}</span>` : '';
// kattintás a mentő gombjára: talált támadásnál a célzás része (kivéve, ha a DM közben másokat is kijelölt, pl. robbanó varázslat), különben a kijelöltek közös mentője. Igaz, ha elindult.
function mentoIndit(x, el, mode) {
  const sor = el.closest('[data-label]'), label = sor?.dataset.label || '', kor = {ab: el.dataset.mento, dc: +el.dataset.dc, fele: el.dataset.fele === '1'};
  const cel = celzasEgyezik(x.cid, label, ''), masok = !el.closest('#celzas') && kijeloltek().some(y => y.cid !== cel?.cel && (!y.dead || y.c.kind === 'pc'));
  if (cel?.talalt && !masok) { celzasMentoIndul(kor, mode); renderCelzas(); return true; }
  // a legyőzött ellenfél nem dob; a 0 HP-s játékos igen
  const kik = kijeloltek().filter(y => !y.dead || y.c.kind === 'pc');
  if (!kik.length) { log(`🛡 <b>${esc(label)}</b>: ${esc(ABIL_FULL[kor.ab])} mentő, DC ${esc(kor.dc)} – előbb jelöld ki a célpontokat a csempéjükön (☐)`, 'warn'); return false; }
  const gombok = celzasSavGombok(sor), mentos = gombok.filter(g => g.mentos);
  mentoUj({tamado: x.cid, celok: kik, label, kind: el.closest('[data-kind]')?.dataset.kind || '', varazs: !!el.closest('[data-varazs]'), ...kor, gombok: mentos.length ? mentos : gombok}, mode);
  mentoSavRajzol();
  return true;
}
function mentoSavRajzol() { renderKijeloles(); renderMentodobas(); renderCelzas(); }
// a sáv, amelyikben az elem van: 'c' = célzás, 'm' = csoportos mentő
const mentoKorE = hol => hol === 'c' ? celzasFriss()?.mento : mentoFriss();
const MENTO_FORRAS = {dm: '🎲', telefon: '📱', kezi: '✎'};
// egy célpont: név, eredmény (átírható), 🎲, és mekkora részt kap
function mentoCelHtml(kor, cel, hol) {
  const x = byId(cel.cid), siker = mentoSiker(kor, cel), a = mentoArany(kor, cel), tel = mentoTelefon(kor, cel), adat = `data-hol="${hol}" data-cel="${esc(cel.cid)}"`;
  const allas = siker == null ? (tel === 'var' ? '<span class="hint">📱 a telefonján dob…</span>' : tel === 'kihagyta' ? '<span class="hint">📱 kihagyta</span>' : cel.arany == null ? '<span class="hint">még nincs mentője</span>' : '')
    : `<b class="${siker ? 'sikerult' : 'elbukta'}">${siker ? 'sikerült' : 'elbukta'}</b>`;
  return `<span class="mcel" ${adat}><b>${esc(nameOf(x))}</b> ${cel.forras ? `<span title="${{dm: 'A DM képernyő dobta', telefon: 'A játékos dobta a telefonján', kezi: 'Beírva'}[cel.forras]}">${MENTO_FORRAS[cel.forras]}</span>` : ''}
      <input class="mentoTotal" ${adat} type="text" inputmode="numeric" value="${esc(cel.total ?? '')}" placeholder="–" title="A mentő eredménye; átírható, vagy ide írd az asztalnál dobottat">${allas}
      <button class="small" data-act="mentoDobas" ${adat} title="A DM képernyő dob helyette · Shift+kattintás: előny · Ctrl+kattintás: hátrány">🎲</button>
      <button class="small cel" data-act="mentoResz" ${adat} data-arany="${esc(a ?? '')}" title="Mennyi sebzést kap? Kattintásra vált">${a == null ? '?' : ARANY_HU[a]}</button></span>`;
}
const mentoFejHtml = (kor, hol) => `<label class="mentodc">${esc(ABIL_FULL[kor.ab])} mentő, DC <input class="mentoDc" data-hol="${hol}" type="text" inputmode="numeric" value="${esc(kor.dc)}"></label>
      <button class="small" data-act="mentoFele" data-hol="${hol}" title="Mennyi jár sikeres mentőnél? Kattintásra vált">Sikernél: <b>${kor.fele ? 'fele' : 'semmi'}</b></button>`;
const mentoFigyHtml = kor => kor.celok.flatMap(c => mentoFigyelmeztetesek(kor, c).map(s => `<div class="figy">⚠ ${esc(nameOf(byId(c.cid)))} – ${esc(s)}</div>`)).join('');
// a beírás alatt álló mező újrarajzoláskor megmarad, a kurzorral együtt (gépelés közben, minden leütésre rajzol: így a mezőből rögtön egy gombra kattintva a gomb is megkapja a kattintást)
// Ha közben más írta át (🎲, telefon), az új érték látszik.
let mentoIrja = false;  // épp a mező gépelése rajzol
function mentoMezoOriz(el, rajzol) {
  const a = document.activeElement, sajat = el.contains(a) && (a.matches('.mentoTotal') ? `.mentoTotal[data-cel="${CSS.escape(a.dataset.cel)}"]` : a.matches('.mentoDc') ? '.mentoDc' : '');
  const [ertek, tol, ig] = sajat ? [a.value, a.selectionStart, a.selectionEnd] : [];
  rajzol();
  const uj = sajat && el.querySelector(sajat);
  if (!uj) return;
  uj.focus({preventScroll: true});
  if (mentoIrja || uj.defaultValue === a.defaultValue) { uj.value = ertek; uj.setSelectionRange(tol, ig); }
}
// a mentő eredményének vagy a DC-nek a gépelése (akciok.js, gepeles)
function mentoGepel(t) {
  mentoIrja = true;
  if (t.classList.contains('mentoTotal')) mentoModosit(t, (kor, cel) => mentoBeir(kor, cel, t.value));
  else mentoModosit(t, kor => mentoDcIr(kor, t.value));
  mentoIrja = false;
}
function renderMentodobas() { const el = $('#mentodobas'); mentoMezoOriz(el, () => mentoSavHtml(el)); }
function mentoSavHtml(el) {
  const m = mentoFriss(), regi = $('#mentoHp'), fokusz = !!regi && document.activeElement === regi;
  el.hidden = !m;
  if (!m) { el.innerHTML = ''; return; }
  const osszeg = sebzesOsszeg(m), ertek = fokusz && regi.dataset.osszeg === String(osszeg) ? regi.value : osszeg ?? '', varok = mentoVarok(m);
  el.innerHTML = `<div class="row"><span>🛡 <b>${esc(nameOf(byId(m.tamado)))}</b> · ${esc(m.label || 'Mentő')}:</span>${mentoFejHtml(m, 'm')}
      <span class="grow"></span>
      ${varok.length > 1 ? `<button class="small" data-act="mentoMind" title="Akinek még nincs eredménye, helyette a DM képernyő dob">🎲 A többit én dobom (${esc(varok.length)})</button>` : ''}
      <button class="small" data-act="mentoElvet" title="Esc">✕ Elvetés</button></div>
    <div class="row celok">${m.celok.map(c => mentoCelHtml(m, c, 'm')).join('')}</div>
    ${savDobokHtml(m)}
    <div class="row">${savReszekHtml(m, 'data-act="mentoReszKi"')}
      <input id="mentoHp" type="number" min="0" placeholder="sebzés" title="A teljes sebzés; Enter = Alkalmaz; kézzel is beírható">
      <button class="dmg" data-act="mentoAlkalmaz" title="${varok.length ? 'Előbb mindenkinek kell mentő' : 'Mindenki a neve mellett jelzett részt kapja (a fele lefelé kerekítve)'}">Alkalmaz</button>
      ${osszeg != null && !varok.length ? `<span class="hint">teljes: ${esc(osszeg)} · fele: ${esc(Math.floor(osszeg / 2))}</span>` : ''}</div>` +
    mentoFigyHtml(m) + m.celok.flatMap(c => sebzesFigyelmeztetesek(m, c.cid).map(([nev, tx]) => `<div class="figy">⚠ ${esc(nameOf(byId(c.cid)))} – ${esc(nev)}: ${esc(tx)}</div>`)).join('');
  const uj = $('#mentoHp');
  uj.value = ertek; uj.dataset.osszeg = String(osszeg);
  if (fokusz) uj.focus({preventScroll: true});
}
// Alkalmaz / Enter: a célpontok kijelölve maradnak (pl. utána állapotot kapnak), az elesettek kiesnek
function mentoSavAlkalmaz() {
  const mezo = $('#mentoHp'); if (!mezo) return;
  const n = parseInt(mezo.value);
  if (Number.isNaN(n)) { mezo.focus(); return; }
  const kik = mentoAlkalmaz(Math.max(0, n));
  if (!kik) return;
  kik.forEach(x => { if (x.dead) kijelolt.delete(x.cid); });
  save(); render();
}
// a két sáv közös gombjai és mezői
function mentoModosit(el, fn) {
  const hol = el.dataset.hol, kor = mentoKorE(hol), cel = kor?.celok.find(c => c.cid === el.dataset.cel);
  if (!kor || (el.dataset.cel && !cel)) return;
  fn(kor, cel);
  mentoSavRajzol();
}
