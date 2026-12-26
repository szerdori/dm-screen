// Kijelölés (felület): több harcos egyszerre – közös sebzés célpontonként teljes / fele / semmi (pl. Fireball mentővel), gyógyítás, állapot. A kijelölés csak a memóriában van.
// Rétegek: docs/dontesek/0006 – a felület csak a logikát hívja, a Tar-t és a DB-t nem. Ha változik, amire más fájl támaszkodik: modul('kijeloles', N) és az index.html-ben a kijeloles.js?v=N és a VART_MODULOK.
'use strict';
modul('kijeloles', 2);

const kijelolt = new Map();  // harcos-azonosító → a sebzés aránya (ARANY_HU)
const ARANY_HU = {1: 'teljes', 0.5: 'fele', 0: 'semmi'};
const ARANY_KOV = {1: 0.5, 0.5: 0, 0: 1};
// a kijelölt, még a harcban lévő harcosok sorrendben; az eltávolított kiesik
function kijeloltek() {
  for (const cid of [...kijelolt.keys()]) if (!byId(cid)) kijelolt.delete(cid);
  return order().filter(x => kijelolt.has(x.cid));
}
function kijelolesValt(cid) { if (kijelolt.has(cid)) kijelolt.delete(cid); else kijelolt.set(cid, 1); }
// a csempék fölötti sáv; a beírt szám és a fókusz újrarajzoláskor megmarad
function renderKijeloles() {
  const el = $('#tomeg'), kik = kijeloltek(), regi = $('#tomegHp'), ertek = regi?.value || '', fokusz = !!regi && document.activeElement === regi;
  el.hidden = !kik.length;
  if (!kik.length) { el.innerHTML = ''; return; }
  const sebzes = !mentoFriss();  // nyitott mentő-sávnál ott a sebzés és a célpontonkénti rész
  el.innerHTML = `<div class="row"><b>${esc(kik.length)} kijelölve</b>
      ${sebzes ? `<input id="tomegHp" type="number" min="0" placeholder="pl. 28" title="Enter = sebzés">
      <button class="dmg" data-act="tomegSebzes" title="Mindenki a neve mellett jelzett részt kapja (teljes, fele – lefelé kerekítve –, semmi)">− Sebzés</button>
      <button class="heal" data-act="tomegGyogyit" title="Mindenki a teljes értéket kapja">+ Gyógyítás</button>` : ''}
      <button data-act="tomegAllapot">＋ Állapot</button>
      <span class="grow"></span>
      <button class="small" data-act="tomegEllenfelek" title="Minden élő ellenfél kijelölése">Összes ellenfél</button>
      <button class="small" data-act="tomegVege" title="Esc">✕ Kijelölés vége</button></div>${!sebzes ? '' : `
    <div class="row celok"><span class="hint">Mennyi sebzést kap? Kattints a névre a váltáshoz:</span>${kik.map(x => {
      const a = kijelolt.get(x.cid);
      return `<button class="small cel" data-act="tomegArany" data-cel="${esc(x.cid)}" data-arany="${esc(a)}">${esc(nameOf(x))}: <b>${ARANY_HU[a]}</b></button>`;
    }).join('')}</div>`}`;
  const uj = $('#tomegHp');
  if (!uj) return;
  uj.value = ertek; if (fokusz) uj.focus({preventScroll: true});
}
// a közös sebzés / gyógyítás alkalmazása; a mező kiürül, a kijelölés megmarad (pl. utána állapotot is kaphatnak), a legyőzöttek kiesnek
function tomegAlkalmaz(gyogyit) {
  const mezo = $('#tomegHp'), n = Math.abs(parseInt(mezo.value));
  if (!(n > 0)) { mezo.focus(); return; }
  mezo.value = '';
  const kik = kijeloltek();
  if (gyogyit) kik.forEach(x => heal(x, n));
  else tobbSebzes(kik.map(x => [x, kijelolt.get(x.cid)]), n);
  kik.forEach(x => { if (x.dead) kijelolt.delete(x.cid); });
  save(); render();
}
