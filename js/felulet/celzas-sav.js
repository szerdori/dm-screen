// Célzás-sáv (felület): „Támadó → Célpont” a csempék fölött – eredmény, felülírás, a támadás sebzésgombjai, beírás és Alkalmaz (celzas.js).
// Rétegek: docs/dontesek/0006 – a felület csak a logikát hívja, a Tar-t és a DB-t nem. Ha változik, amire más fájl támaszkodik: modul('celzas-sav', N) és az index.html-ben a celzas-sav.js?v=N és a VART_MODULOK.
'use strict';
modul('celzas-sav', 1);

// a támadás sorának sebzésgombjai; hatas: a lap fegyverhatása csak a sor első kockájához jár (mint a '.roll' szabályban, akciok.js)
function celzasSavGombok(sor) {
  const volt = new Set(), ki = [];
  for (const r of sor?.querySelectorAll('[data-roll]') || []) {
    const type = r.dataset.type || '', kulcs = r.dataset.roll + '|' + type;
    if (type === '-' || volt.has(kulcs)) continue;
    volt.add(kulcs);
    ki.push({expr: r.dataset.roll, type, plusz: r.classList.contains('plusz'), hatas: !r.classList.contains('plusz') && !r.closest('[data-varazs]') && sor.querySelector('[data-roll]') === r});
  }
  return ki.slice(0, 5);
}
// támadódobás után: célzott, ha pontosan egy harcos van kijelölve, és nem maga a támadó
function celzasIndit(x, dobas, el) {
  const kik = kijeloltek();
  // ugyanennek a támadónak a nem célzott támadása is lezárja a régit: a sebzése ne a korábbi célpontnál gyűljön
  if (kik.length !== 1 || kik[0] === x) { if (celzasFriss()?.tamado === x.cid) { celzasLezar(); renderCelzas(); } return; }
  const sor = el.closest('[data-label]');
  celzasUj({tamado: x.cid, cel: kik[0].cid, label: sor?.dataset.label || el.dataset.label || '', kind: el.closest('[data-kind]')?.dataset.kind || '',
    varazs: !!el.closest('[data-varazs]'), total: dobas.total, nat: dobas.nat, gombok: celzasSavGombok(sor)});
  renderCelzas();
}
// a sáv a csempék fölött; a beírt érték és a fókusz újrarajzoláskor megmarad
function renderCelzas() {
  const el = $('#celzas'), c = celzasFriss(), regi = $('#celzasHp'), fokusz = !!regi && document.activeElement === regi;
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
  const gombok = c.gombok.map(g => `<span class="roll${g.plusz ? ' plusz' : ''}" data-roll="${esc(g.expr)}" data-type="${esc(g.type)}" data-hatas="${g.hatas ? 1 : 0}" title="${g.type ? esc(g.type) + ' – ' : ''}${TIP_DMG}">${g.plusz ? '＋' : ''}${esc(g.expr)}${Sheet.sebzesIkon(g.type)}</span>`).join('');
  // a burkoló adatai, mint a csempe során: így a gomb a '.roll' szabályon ugyanúgy dob
  el.innerHTML = fej + (gombok ? `<div class="row dobok" data-cid="${esc(c.tamado)}" data-label="${esc(c.label)}" data-kind="${esc(c.kind)}"${c.varazs ? ' data-varazs' : ''}><span class="hint">Sebzés:</span>${gombok}</div>` : '') +
    `<div class="row">${c.reszek.map((r, i) => `<span class="resz">${esc(r.total)}${r.type ? ' ' + esc(r.type) : ''} <button class="small" data-act="celzasReszKi" data-i="${i}" title="Rész törlése">✕</button></span>`).join('')}
      <input id="celzasHp" type="number" min="0" placeholder="sebzés" title="Enter = Alkalmaz; kézzel is beírható">
      <button class="small" data-act="celzasFele" title="Fele, lefelé kerekítve">½</button>
      <button class="small" data-act="celzasDupla">×2</button>
      <button class="dmg" data-act="celzasAlkalmaz">Alkalmaz</button></div>` +
    celzasFigyelmeztetesek().map(([nev, tx]) => `<div class="figy">⚠ ${esc(nev)}: ${esc(tx)}</div>`).join('');
  const uj = $('#celzasHp');
  uj.value = ertek; uj.dataset.osszeg = String(osszeg);
  if (fokusz) uj.focus({preventScroll: true});
}
// Alkalmaz / Enter: a célpont kijelölve marad (Multiattack), kivéve ha elesett
function celzasSavAlkalmaz() {
  const mezo = $('#celzasHp'); if (!mezo) return;
  const n = parseInt(mezo.value);
  if (Number.isNaN(n)) { mezo.focus(); return; }
  const x = celzasAlkalmaz(Math.max(0, n));
  if (!x) return;
  if (x.dead) kijelolt.delete(x.cid);
  save(); render();
}
