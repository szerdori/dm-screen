// Célzás-sáv (felület): „Támadó → Célpont” a csempék fölött – eredmény, felülírás, a támadás sebzésgombjai, beírás és Alkalmaz (celzas.js).
// Rétegek: docs/dontesek/0006 – a felület csak a logikát hívja, a Tar-t és a DB-t nem. Ha változik, amire más fájl támaszkodik: modul('celzas-sav', N) és az index.html-ben a celzas-sav.js?v=N és a VART_MODULOK.
'use strict';
modul('celzas-sav', 3);

// a támadás sorának sebzésgombjai; hatas: a lap fegyverhatása csak a sor első kockájához jár (mint a '.roll' szabályban, akciok.js)
function celzasSavGombok(sor) {
  const volt = new Set(), ki = [];
  for (const r of sor?.querySelectorAll('[data-roll]') || []) {
    const type = r.dataset.type || '', kulcs = r.dataset.roll + '|' + type;
    if (type === '-' || volt.has(kulcs)) continue;
    volt.add(kulcs);
    ki.push({expr: r.dataset.roll, type, plusz: r.classList.contains('plusz'), hatas: !r.classList.contains('plusz') && !r.closest('[data-varazs]') && sor.querySelector('[data-roll]') === r, mentos: r.dataset.mentos === '1'});
  }
  return ki.slice(0, 5);
}
// támadódobás után: célzott, ha pontosan egy harcos van kijelölve, és nem maga a támadó
function celzasIndit(x, dobas, el) {
  const kik = kijeloltek();
  // ugyanennek a támadónak a nem célzott támadása is lezárja a régit: a sebzése ne a korábbi célpontnál gyűljön
  if (kik.length !== 1 || kik[0] === x) {
    if (celzasFriss()?.tamado === x.cid) celzasLezar();
    if (mentoFriss()?.tamado === x.cid) mentoLezar();
    mentoSavRajzol(); return;
  }
  const sor = el.closest('[data-label]'), m = sor?.querySelector('[data-mento]')?.dataset;
  celzasUj({tamado: x.cid, cel: kik[0].cid, label: sor?.dataset.label || el.dataset.label || '', kind: el.closest('[data-kind]')?.dataset.kind || '',
    varazs: !!el.closest('[data-varazs]'), total: dobas.total, nat: dobas.nat, gombok: celzasSavGombok(sor), mentoAlap: m ? {ab: m.mento, dc: +m.dc, fele: m.fele === '1'} : null});
  mentoSavRajzol();
}
// a sebzésgombok sora; a burkoló adatai, mint a csempe során: így a gomb a '.roll' szabályon ugyanúgy dob (g: a célzás vagy a csoportos mentő)
function savDobokHtml(g, elobb = '') {
  const gombok = g.gombok.map(y => `<span class="roll${y.plusz ? ' plusz' : ''}" data-roll="${esc(y.expr)}" data-type="${esc(y.type)}" data-hatas="${y.hatas ? 1 : 0}" title="${y.type ? esc(y.type) + ' – ' : ''}${y.mentos ? 'a mentőhöz kötött sebzés – ' : ''}${TIP_DMG}">${y.plusz ? '＋' : ''}${esc(y.expr)}${Sheet.sebzesIkon(y.type)}${y.mentos ? ' 🛡' : ''}</span>`).join('');
  return gombok || elobb ? `<div class="row dobok" data-cid="${esc(g.tamado)}" data-label="${esc(g.label)}" data-kind="${esc(g.kind)}"${g.varazs ? ' data-varazs' : ''}>${gombok ? `<span class="hint">Sebzés:</span>${gombok}` : ''}${elobb}</div>` : '';
}
const savReszekHtml = (g, akcio) => g.reszek.map((r, i) => `<span class="resz">${esc(reszErtek(g, r))}${reszErtek(g, r) !== r.total ? ` <small>(${esc(r.total)} helyett)</small>` : ''}${r.type ? ' ' + esc(r.type) : ''} <button class="small" ${akcio} data-i="${i}" title="Rész törlése">✕</button></span>`).join('');
// a sáv a csempék fölött; a beírt érték és a fókusz újrarajzoláskor megmarad
function renderCelzas() { const el = $('#celzas'); mentoMezoOriz(el, () => celzasSavHtml(el)); }
function celzasSavHtml(el) {
  const c = celzasFriss(), regi = $('#celzasHp'), fokusz = !!regi && document.activeElement === regi;
  el.hidden = !c;
  if (!c) { el.innerHTML = ''; return; }
  const osszeg = celzasOsszeg(), krit = c.talalt && c.krit;
  // az üresre törölt mező is marad, amíg az összeg nem változik
  const ertek = fokusz && regi.dataset.osszeg === String(osszeg) ? regi.value : osszeg ?? '';
  const fej = `<div class="row"><span>⚔ <b>${esc(nameOf(byId(c.tamado)))}</b> → <b>${esc(nameOf(byId(c.cel)))}</b> · ${esc(c.label || 'Támadás')}: <b>${esc(c.total)}</b> az AC ${esc(byId(c.cel).c.ac)} ellen · <b class="eredmeny ${c.talalt ? 'igen' : 'nem'}">${krit ? 'KRITIKUS TALÁLAT' : c.talalt ? 'TALÁLT' : 'NEM TALÁLT'}</b>${c.talalt !== c.eredeti ? ' <small>(felülírva)</small>' : ''}</span>
      <span class="grow"></span>
      <button class="small" data-act="celzasAtvalt">${c.talalt ? 'Mégsem talált' : 'Mégis talált'}</button>
      ${c.talalt ? `<button class="small ${c.krit ? 'on' : ''}" data-act="celzasKrit" aria-pressed="${c.krit}" title="Kritikus: a további sebzésdobások dupla kockával">Krit</button>` : ''}
      <button class="small" data-act="celzasElvet" title="Esc">✕ Elvetés</button></div>`;
  if (!c.talalt) { el.innerHTML = fej; return; }
  // a sor mentője (pl. harapás mérge): a kattintásig gomb, utána a célpont eredménye
  const mentoSor = c.mento ? `<div class="row celok">${mentoFejHtml(c.mento, 'c')}${mentoCelHtml(c.mento, c.mento.celok[0], 'c')}</div>` : '';
  el.innerHTML = fej + savDobokHtml(c, c.mentoAlap && !c.mento ? `<span class="hint">Mentő:</span>${mentoGomb(c.mentoAlap)}` : '') + mentoSor + kondiSorHtml(c, 'c') +
    `<div class="row">${savReszekHtml(c, 'data-act="celzasReszKi"')}
      <input id="celzasHp" type="number" min="0" placeholder="sebzés" title="Enter = Alkalmaz; kézzel is beírható">
      ${c.kezi != null ? '<span class="hint" title="A beírt szám nem változik a mentő szerint; a később dobott rész hozzáadódik. Üresre törölve ismét a részek összege érvényes.">kézi szám</span>' : ''}
      <button class="small" data-act="celzasFele" title="Fele, lefelé kerekítve">½</button>
      <button class="small" data-act="celzasDupla">×2</button>
      <button class="dmg" data-act="celzasAlkalmaz">Alkalmaz</button></div>` + (c.mento ? mentoFigyHtml(c.mento) : '') + kondiImmunisHtml(kondiPipalt(c), [c.cel]) +
    celzasFigyelmeztetesek().map(([nev, tx]) => `<div class="figy">⚠ ${esc(nev)}: ${esc(tx)}</div>`).join('');
  const uj = $('#celzasHp');
  uj.value = ertek; uj.dataset.osszeg = String(osszeg);
  if (fokusz) uj.focus({preventScroll: true});
}
// Alkalmaz / Enter: a célpont kijelölve marad (Multiattack), kivéve ha elesett
function celzasSavAlkalmaz() {
  const mezo = $('#celzasHp'); if (!mezo) return;
  const n = mezo.value === '' && kondiPipalt(celzasFriss()).length ? 0 : parseInt(mezo.value);
  if (Number.isNaN(n)) { mezo.focus(); return; }
  if (celzasFriss() && celzasMentoKell()) { log(`⚠ ${esc(nameOf(byId(celzas.cel)))}: előbb a mentő kell a hozzá kötött sebzéshez (vagy írd be kézzel a sebzést)`, 'warn'); return; }
  if (celzasFriss() && celzasKondiMentoKell()) { log(`⚠ ${esc(nameOf(byId(celzas.cel)))}: előbb a mentő kell az állapothoz (vagy kapcsold ki az állapotot)`, 'warn'); return; }
  const x = celzasAlkalmaz(Math.max(0, n));
  if (!x) return;
  if (x.dead) kijelolt.delete(x.cid);
  save(); render();
}
