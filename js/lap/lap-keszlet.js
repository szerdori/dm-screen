// Telefonos karakterlap (lap-keszlet, a karakter.html része): a csapat közös készlete (party/stash, TERV-kozos-keszlet.md): rajzolás a Felszerelés fülön, mozgatás
// A fájl csak deklarál; ami betöltéskor fut (figyelők, első rajzolás), az a lap-indulas.js. Ha változik, amire más fájl támaszkodik: modul('lap-keszlet', N) és a karakter.html-ben a lap-keszlet.js?v=N és a VART_MODULOK.
'use strict';
modul('lap-keszlet', 1);

// a felhőből élőben jön (KApp.setStash); null = még nem jött meg. keszletFut: egy mozgatás van folyamatban (dupla koppintás ellen)
let keszlet = null, keszletHiba = '', keszletFut = false;

const keszletIdo = at => { const d = new Date(at); return isNaN(d) ? '' : d.toLocaleString('hu-HU', {month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'}); };
// darabszám-mező, ha egynél több van (a gomb ugyanabban a sorban olvassa ki; nélküle 1)
const keszletDb = it => it.qty > 1 ? `<input type="number" class="stq" min="1" max="${esc(it.qty)}" value="1" inputmode="numeric" aria-label="Darabszám" style="width:70px"><span class="hint">/ ${esc(it.qty)}</span>` : '';
// a saját tárgy lenyitott sorában (lap-rajz.js tabFel)
const keszletBeSor = (s, it, i) => s.deleted || it.qty < 1 ? '' : `<div class="row" style="margin-top:6px">${keszletDb(it)}<button class="small" data-act="stBe" data-i="${i}" data-n="${esc(it.name)}">→ Közösbe</button></div>`;

function keszletResz(s, ed) {
  const cim = '<h3>🎒 Közös készlet</h3>';
  if (keszletHiba) return `${cim}<p class="warn">⚠ A közös készlet most nem érhető el (${esc(keszletHiba)}).</p>`;
  if (!keszlet) return `${cim}<p class="hint">Betöltés…</p>`;
  const mozgat = ed && !s.deleted;
  const penz = H.penzSzoveg(keszlet.currency);
  const penzSor = mozgat ? `<div class="row" style="margin-top:6px">${H.COINS.map(k => `<label class="hint" style="display:flex;flex-direction:column;align-items:center;flex:1">${k}<input type="number" min="0" inputmode="numeric" data-stcoin="${k}" placeholder="0" style="width:100%;text-align:center"></label>`).join('')}</div>
    <div class="row" style="margin-top:6px"><button class="small" data-act="stPenzBe">Beteszem a közösbe</button><button class="small" data-act="stPenzKi">Kiveszem magamhoz</button></div>` : '';
  const targyak = keszlet.items.map((it, i) => {
    const r = rbItem(it);
    return det('st:' + i + ':' + it.name, `<span class="nm"><b>${it.qty !== 1 ? esc(it.qty) + '× ' : ''}${esc(it.name)}</b><small>${esc([it.rarity, it.note].filter(Boolean).join(' · '))}</small></span>`,
      `${r ? `<div class="hint" style="margin-top:6px">${esc(H.itemLine(r))}</div>${r.tx ? `<div class="tx">${esc(r.tx)}</div>` : ''}` : ''}
       ${mozgat ? `<div class="row" style="margin-top:8px">${keszletDb(it)}<button class="small" data-act="stKi" data-i="${i}" data-n="${esc(it.name)}">Magamhoz veszem</button></div>` : ''}`);
  }).join('');
  const naplo = keszlet.log.map(l => `<div class="hint">${esc(keszletIdo(l.at))} · <b>${esc(l.by)}</b>${l.dm ? ' (DM)' : ''} ${l.dir === 'out' ? 'kivette' : 'betette'}: ${esc(l.what)}</div>`).join('');
  return `${cim}<p class="hint">Ezek a tárgyak egyik karakternél sincsenek: nem lehet viselni, hangolni vagy használni őket.</p>
    <div id="stPenz"><div>Pénz: <b>${penz ? esc(penz) : 'nincs'}</b></div>${penzSor}</div>
    <div class="list" id="stList" style="margin-top:8px">${targyak || '<p class="hint">Nincs benne tárgy.</p>'}</div>
    <div class="list" id="stLog" style="margin-top:8px">${det('stlog', `<span class="nm"><b>Napló</b><small>${keszlet.log.length ? esc(keszlet.log.length) + ' bejegyzés' : 'még üres'}</small></span>`, naplo)}</div>`;
}

// egy mozgatás: a lap és a készlet egy tranzakcióban, a felhő friss tartalmából (Sheet.stashMove); op: {dir, item, i, qty} vagy {dir, coins}
async function keszletMozgat(op) {
  const id = view.id, s = sheets.get(id);
  if (!s || !canEdit(s) || s.deleted || !window.KDB?.stashTx) return;
  if (keszletFut) { toast('Az előző mozgatás még tart.', true); return; }
  if (sheetStale) { alert('Az oldal egy része régi változatból töltődött be, ezért nem mentettem.\nFrissítsd az oldalt (Ctrl + F5).'); return; }
  if (navigator.onLine === false) { alert('Nincs internet: a közös készlethez kapcsolat kell. Nem változott semmi.'); return; }
  const at = new Date().toISOString(), ki = {id, by: s.name, dm: isDM && s.owner !== me, at};
  const szamol = (lapDoc, stashDoc) => {
    const regi = H.norm(lapDoc);
    if (regi.deleted) return {error: 'Ezt a karaktert közben törölték.'};
    const r = H.stashMove(regi, stashDoc, op, ki);
    if (r.error) return r;
    // kézi lapon a felszerelt tárgy elvitele a támadást / AC-t is frissíti (a motoros lapot utána a motor számolja újra)
    const lap = op.dir === 'in' && r.item?.equipped && !regi.auto ? invPatch(regi, r.lap.inventory, r.item) : r.lap;
    return {...r, lap: {...lap, updatedAt: at, updatedBy: me}, stash: {...r.stash, updatedAt: at}};
  };
  keszletFut = true;
  toast('Mozgatás…', true);
  try {
    const r = await window.KDB.stashTx(id, szamol);
    if (r.error) { alert(r.error); render(true); return; }
    keszletFut = false;  // a lap már az új: az újraszámolás írhat
    keszlet = H.normStash(r.stash);
    const most = sheets.get(id);
    if (most) {
      const next = H.norm({...most, ...r.lap});
      sheets.set(id, next);
      if (!write(id, {})) pubSheet(id, next);
    }
    // más fülön a gépelt, még nem mentett értékek megmaradnak
    render(view.tab === 'fel');
    toast(op.dir === 'in' ? `✓ ${r.mit} a közös készletbe került` : `✓ ${r.mit} átkerült hozzád`);
  } catch (e) {
    console.warn('a közös készlet mozgatása nem sikerült:', e.code || e.message);
    alert(e.code === 'permission-denied' ? 'Nem sikerült: a DM-nek frissítenie kell a jogosultsági szabályokat. Nem változott semmi.'
      : `Nem sikerült (${e.code || e.message}). Nézd meg a felszerelésedet és a közös készletet, mielőtt újra próbálod.`);
  } finally { keszletFut = false; }
}
// tárgy gombja: a lista közben változhatott, ezért a sor neve is egyezzen
function keszletTargy(el, dir, lista) {
  const i = +el.dataset.i, item = lista?.[i];
  if (!item || item.name !== el.dataset.n) { render(true); return; }
  const q = el.closest('.row').querySelector('.stq');
  keszletMozgat({dir, item, i, qty: q ? Math.floor(+q.value) : 1});
}
function keszletPenz(dir) {
  const coins = Object.fromEntries([...document.querySelectorAll('[data-stcoin]')].map(e => [e.dataset.stcoin, Math.max(0, Math.floor(+e.value || 0))]));
  keszletMozgat({dir, coins});
}
// a teljes backup-visszaállítás figyelmeztetése (lap-elozmenyek.js histFull)
const keszletFigyelmeztetes = (id, at) => keszlet && H.stashMozgatott(keszlet, id, at)
  ? '\n\n⚠ A backup óta ez a karakter mozgatott a közös készletbe vagy onnan (lásd a közös készlet naplóját). A visszaállítás a készlethez nem nyúl: ami azóta a közösbe került, megduplázódik, amit onnan vettél ki, elvész a lapról.' : '';
