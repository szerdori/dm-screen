// Harctér (felület): a fő képernyő rajzolása – csempék, részletes adatlap, napló és dobáslinkek, nehézség, mentésjelző, belépő-ablak.
// Rétegek: docs/dontesek/0006 – a felület csak a logikát hívja, a Tar-t és a DB-t nem. Ha változik, amire más fájl támaszkodik: modul('harcter', N) és az index.html-ben a harcter.js?v=N és a VART_MODULOK.
'use strict';
modul('harcter', 34);

// ---------- fejléc: mentésjelző, emlékeztető a fájlba mentésre, belépő-ablak ----------
const setSaveState = t => $('#saveState').textContent = t;
function renderNag() {
  const nag = mentesEmlekezteto(), b = $('#menuBtn');
  b.classList.toggle('nag', !!nag);
  b.textContent = nag ? '⋯ Menü 💾' : '⋯ Menü';
  b.title = nag ? `${nag} – a Menü tetején letöltheted` : '';
}
// az emlékeztető szövege a fájlba mentésre ('' = nem kell); a Menü gomb színe és a Menü első sora mutatja
function mentesEmlekezteto() {
  const last = S.settings.lastExport;
  const days = last ? Math.floor((new Date(localDate()) - new Date(last)) / 86400000) : null;
  const show = hasData() && (days === null || days >= EXPORT_DAYS);
  return show ? `💾 Mentés fájlba (${days === null ? 'még sosem volt' : days + ' napja'})` : '';
}
// frissit: induláskor, az előnézet fölött csak egy kis felirat; különben az egész képernyőt takarja
function renderGate(html, frissit = false) {
  const g = $('#gate');
  g.classList.toggle('frissit', frissit);
  g.hidden = !html;
  if (html) g.innerHTML = `<div>${html}</div>`;
}
// ---------- dobások a naplóban és a szövegben (megjelenítés) ----------
const TIP_HIT = 'Támadódobás – kattintás: normál · Shift+kattintás: előny · Ctrl+kattintás: hátrány';
const TIP_DMG = 'Sebzésdobás – kattintás: normál · Shift+kattintás: kritikus (dupla kocka)';
const TIP_RECH = 'Recharge – d6 dobás, ennyi vagy több kell, hogy újra használható legyen';
function log(html, cls = '') {
  logLines.unshift({html, cls});
  logLines = logLines.slice(0, 150);
  naploRajzol();
}
function naploRajzol() { $('#log').innerHTML = logLines.map(l => `<div class="le ${l.cls}">${l.html}</div>`).join(''); }

// szövegben lévő dobások kattinthatóvá tétele; a sebzéskocka mögötti „… fire damage” a data-type (a flavour texthez), '-' = nem sebzés (hit points, időtartam)
const LINK_RE = /(\d+d\d+(?:\s*[+\-−]\s*\d+(?!\s*d))?)|([+\-]\d+)(?= to hit)|(?<=Attack(?: Roll)?:\s?)([+\-]\d+)|(\(Recharge (\d)(?:[–-]6)?\))/g;
const kockaTipus = (szoveg, hol) => { const utana = szoveg.slice(hol, hol + 30); return nemSebzes(utana) ? '-' : Sheet.dmgType((utana.match(/^\)?\s*[A-Za-z]+\s+damage/i) || [''])[0]); };
function linkify(s) {
  return esc(s).replace(LINK_RE, (m, dice, hit, hit2, rech, rn, hol, egesz) => {
    if (dice) { const tip = kockaTipus(egesz, hol + m.length); return `<span class="roll" data-roll="${dice.replace(/\s/g, '')}"${tip ? ` data-type="${tip}"` : ''} title="${TIP_DMG}">${dice}</span>`; }
    if (hit || hit2) return `<span class="roll hit" data-hit="${hit || hit2}" title="${TIP_HIT}">${hit || hit2}</span>`;
    if (rech) return `<span class="roll" data-rech="${rn || 6}" title="${TIP_RECH}">${rech}</span>`;
    return m;
  }).replace(/\n/g, '<br>');
}

// ---------- megjelenítés ----------
function render() {
  if (document.activeElement) regiMezok.add(document.activeElement);  // ha a rajzolás lecseréli, a kikerülése nem számít kilépésnek
  $('#roundNo').textContent = S.enc.round || 1;
  renderSorrend(); renderKijeloles(); renderCelzas(); renderMentodobas(); renderTiles(); renderDetail(); renderDiff(); renderNag(); renderVissza(); broadcast();
  if (tamadashozSzabalyKell()) szabalykonyvKell(rajzolGepelesKozben);  // a lapos harcosok fegyvereinek leírása és plusz sebzése
}
// ↩ Visszavonás gomb: szürke, ha nincs mit; fölé állva látszik, mit von vissza
function renderVissza() {
  const b = $('#undoBtn'), van = visszaLepesek().length > 0;
  b.disabled = !van;
  b.title = van ? `Visszavonás (Ctrl+Z): ${szovegge(visszaCimke()) || 'az utolsó lépés'}` : 'Nincs mit visszavonni (Ctrl+Z)';
}
// escape-elt szöveg vissza sima szöveggé (title tulajdonsághoz, nem HTML-be)
const szovegge = h => new DOMParser().parseFromString(h, 'text/html').body.textContent;
// „Most / Következik” sáv a csempék fölött (harc előtt nincs); a névre kattintva az adatlapja
function renderSorrend() {
  const el = $('#sorrend'), most = byId(S.enc.active);
  el.hidden = !most;
  if (!most) { el.innerHTML = ''; return; }
  const gomb = (x, cls = '') => `<span data-cid="${esc(x.cid)}"><button class="${cls}" data-act="select" title="Adatlap az oldalpanelen">${esc(nameOf(x))}${x.hiddenP ? ' 🙈' : ''}</button></span>`;
  const jon = kovetkezok(2);
  el.innerHTML = `<span>Most:</span>${gomb(most, 'most')}${jon.length ? `<span>Következik:</span>${jon.map(({x, kor}) => gomb(x) + (kor > S.enc.round ? `<small>(${esc(kor)}. kör)</small>` : '')).join('<span>›</span>')}` : ''}`;
}
// a soron következő csempe látszódjon (lep)
// (a fölötte lévő ragadós sáv ne takarja el)
function aktivCsempeMutat() {
  const el = document.querySelector('.tile.active'); if (!el) return;
  el.style.scrollMarginTop = $('#felso').offsetHeight + 'px';
  el.scrollIntoView({block: 'nearest', behavior: 'smooth'});
}
// ---------- nehézség (megjelenítés) ----------
const DIFF_HU = {trivial: 'Triviális', easy: 'Könnyű', medium: 'Közepes', hard: 'Nehéz', deadly: 'Halálos'};
function renderDiff() {
  // a fejlécben a mostani (aktuális HP-s) nehézség; harc előtt (mindenki teljes HP-n) ez ugyanaz, mint a tervezett
  const d = difficulty(), m = d.most, el = $('#diff');
  el.className = m.rating ? 'd-' + m.rating : '';
  el.textContent = m.rating ? `${DIFF_HU[m.rating]} · ${m.adj} XP` : 'Nehézség: –';
  el.title = d.rating && (d.rating !== m.rating || d.adj !== m.adj) ? `Most (aktuális HP-val). Tervezve, teljes HP-val: ${DIFF_HU[d.rating]} · ${d.adj} XP` : '';
  if (d.noLevel.length || d.noCr.length) el.textContent += ' ⚠';
}
function openDiffInfo() {
  const d = difficulty(), m = d.most;
  const lvlNames = ['Könnyű', 'Közepes', 'Nehéz', 'Halálos'];
  const szazalek = x => Math.round(hpArany(x) * 100) + '%';
  const warn = [
    !d.members.length ? 'Nincs csapattárs (játékos vagy NPC) – a nehézséghez a csapat kell.' : '',
    !d.enemies.length ? 'Nincs ellenfél az encounterben.' : '',
    d.noLevel.length ? `Ismeretlen szint / CR (nem számolva): ${d.noLevel.join(', ')} – játékosnál a „CR / szint” mezőbe a szintet, NPC-nél a CR-t írd be.` : '',
    d.noCr.length ? `Ismeretlen CR (nem számolva): ${d.noCr.join(', ')} – az adatlapon add meg a CR-t.` : ''
  ].filter(Boolean);
  const eredmeny = (cim, e) => `${cim}: ${e.rating ? `<b class="d-${e.rating}" style="padding:2px 8px;border-radius:6px">${DIFF_HU[e.rating]}</b> <span class="muted">${e.adj} korrigált XP</span>` : '<span class="muted">–</span>'}`;
  const tagSor = x => { const l = tagSzint(x), pc = x.c.kind === 'pc';
    return `<tr><td>${esc(nameOf(x))}${pc ? '' : ` <span class="muted">(${esc(x.c.kind === 'npc' ? 'NPC' : 'szörny')}, CR ${esc(x.c.cr || '?')})</span>`}</td><td class="n">${l ?? '?'}</td><td class="n">${szazalek(x)}</td>${[0, 1, 2, 3].map(i => `<td class="n">${l ? XP_THRESH[l][i] : '–'}</td>`).join('')}</tr>`; };
  openModal(`<h2>Encounter nehézsége</h2>
    <p style="font-size:18px">${eredmeny('Most (aktuális HP)', m)}</p>
    <p>${eredmeny('Tervezve (teljes HP)', d)}</p>
    ${warn.map(w => `<p style="color:var(--orange)">⚠ ${esc(w)}</p>`).join('')}
    <h3>Csapat (${d.members.length} fő${d.allies.length ? `, ebből ${d.allies.length} csapattárs NPC / szörny` : ''}) – küszöbök</h3>
    <table class="dt"><tr><th>Név</th><th class="n">Szint</th><th class="n">HP</th>${lvlNames.map(l => `<th class="n">${l}</th>`).join('')}</tr>
      ${d.members.map(tagSor).join('')}
      <tr class="hl"><td>Összesen, teljes HP-val</td><td></td><td></td>${d.thresh.map(v => `<td class="n">${v}</td>`).join('')}</tr>
      <tr class="hl"><td>Összesen, aktuális HP-val</td><td></td><td></td>${m.thresh.map(v => `<td class="n">${v}</td>`).join('')}</tr></table>
    <h3>Ellenfelek (${d.enemies.length})</h3>
    <table class="dt"><tr><th>Ellenfél</th><th class="n">CR</th><th class="n">HP</th><th class="n">XP</th><th class="n">Most</th></tr>
      ${d.enemies.map(x => { const xp = crXp(x.c.cr); return `<tr><td>${esc(nameOf(x))}${x.dead ? ' <span class="muted">(halott)</span>' : ''}</td><td class="n">${esc(x.c.cr || '?')}</td><td class="n">${szazalek(x)}</td><td class="n">${xp ?? '–'}</td><td class="n">${xp == null ? '–' : Math.round(xp * hpArany(x))}</td></tr>`; }).join('')}
      <tr><td>Alap XP</td><td></td><td></td><td class="n">${d.xp}</td><td class="n">${m.xp}</td></tr>
      <tr><td>Szorzó (teljes HP: ${d.counted} ellenfél, ${d.pSize} fős csapat · most: ${m.counted} ellenfél, ${m.pSize} fő)</td><td></td><td></td><td class="n">×${d.mult}</td><td class="n">×${m.mult}</td></tr>
      <tr class="hl"><td>Korrigált XP (ez számít a nehézséghez)</td><td></td><td></td><td class="n">${d.adj}</td><td class="n">${m.adj}</td></tr></table>
    <p class="hint">A Dungeon Master's Guide (2014) 5. fejezete szerint, két kiegészítéssel (a DMG ezekről nem szól). <b>Csapattárs NPC / szörny:</b> úgy számít, mint egy játékos, akinek a szintje a CR-je (CR 1 alatt 1., 20 fölött 20. szint) – nő a csapat küszöbe és a létszáma. <b>Aktuális HP:</b> mindenki a HP-ja arányában számít (a temp HP hozzáadódik, legfeljebb a maximumig): a fél HP-s ellenfél az XP-je felével, a fél HP-s csapattag a küszöbei felével; a halott ellenfél és a 0 HP-s csapattag sehogy, a szorzóba sem. A korrigált XP-t a csapat küszöbeivel hasonlítja össze; a szorzó az ellenfelek számától függ, és 3 főnél kisebb csapatnál egy fokkal nő, 6 főnél nagyobbnál egy fokkal csökken. Az ellenfél / csapattárs oldalt a csempe bal alsó gombjával váltod.
    Jutalom: ${d.base} XP a legyőzött ellenfelekért (teljes érték), ${d.party.length ? `fejenként ${Math.floor(d.base / d.party.length)} XP a ${d.party.length} játékosnak` : 'nincs játékos'}.</p>
    <div class="toolbar"><button data-act="edCancel">Bezárás</button></div>`);
}
function crLabel(c) {
  if (!c.cr) return '';
  return /^[\d\/.]+$/.test(String(c.cr)) ? 'CR ' + c.cr : c.cr;
}
function renderTiles() {
  const o = order();
  if (!o.length) {
    $('#tiles').innerHTML = `<div class="empty">Még nincs senki az encounterben.<br><button class="primary" data-act="openLib">＋ Lények és játékosok hozzáadása</button></div>`;
    return;
  }
  const beirt = beirtHp(), gorgetes = new Map([...document.querySelectorAll('#tiles .atks')].map(e => [e.closest('[data-cid]').dataset.cid, e.scrollTop]));
  $('#tiles').innerHTML = o.filter(x => !elesett(x)).map(tileHtml).join('') + halottakHtml(o.filter(elesett));
  beirt.forEach((v, cid) => { const el = document.querySelector(`#tiles [data-cid="${CSS.escape(cid)}"] .hpin`); if (el) el.value = v; });
  // a sorok görgetése lényenként megmarad az újrarajzolásnál
  gorgetes.forEach((v, cid) => { const el = v && document.querySelector(`#tiles [data-cid="${CSS.escape(cid)}"] .atks`); if (el) el.scrollTop = v; });
}
// a legyőzött szörny / NPC nem csempe, hanem egy név a lista alján (kivéve, amíg épp ő van soron); a játékosé mindig csempe marad
const elesett = x => x.dead && x.c.kind !== 'pc' && x.cid !== S.enc.active;
const halottakHtml = l => !l.length ? '' : `<div class="halottak">💀 Elesettek (${esc(l.length)}): ${l.map(x =>
  `<span class="halott" data-cid="${esc(x.cid)}"><button data-act="select" title="Adatlap az oldalpanelen">${esc(nameOf(x))}</button><button data-act="toggleDead" title="Újra él (visszakerül a csempék közé)">↩</button></span>`).join('')}</div>`;
// a csempék HP-mezőibe már beírt, de még nem alkalmazott szám: újrarajzoláskor megmarad (az alkalmazó kezelő előbb kiüríti)
const beirtHp = () => new Map([...document.querySelectorAll('#tiles .hpin')].filter(i => i.value !== '').map(i => [i.closest('[data-cid]').dataset.cid, i.value]));
// Rajzolás, ami nem a DM kattintására történik (változás a telefonokról): a mező, amiben épp ír, a beírt értékkel és a kurzorral együtt megmarad.
const regiMezok = new WeakSet();  // újrarajzoláskor lecserélt mezők: a kikerülésük (blur) nem alkalmazás
function rajzolGepelesKozben() {
  const a = document.activeElement, hol = a?.closest?.('#tiles, #detail'), cid = a?.closest?.('[data-cid]')?.dataset.cid;
  const mezo = hol && cid && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) ? (a.id ? '#' + a.id : a.dataset.f ? `[data-f="${a.dataset.f}"]` : a.classList.contains('hpin') ? '.hpin' : a.classList.contains('init') ? '.init' : '') : '';
  // csak az átírt, de még nem alkalmazott érték marad; ha csak belekattintott, a friss érték látszik
  const ertek = a?.value, atirt = !!mezo && a.type !== 'checkbox' && a.tagName !== 'SELECT' && ertek !== a.defaultValue;
  let tol = null, ig = null;
  if (mezo) try { tol = a.selectionStart; ig = a.selectionEnd; } catch { /* a számmezőnek nincs kurzorpozíciója */ }
  render();
  const uj = mezo && document.querySelector(`#${hol.id} [data-cid="${CSS.escape(cid)}"] ${mezo}`);
  if (!uj) return;
  uj.focus({preventScroll: true});
  regiMezok.delete(uj);
  if (!atirt) return;
  uj.value = ertek;
  // a kódból visszatett értékre a böngésző kilépéskor nem küld change-et: itt pótoljuk, hogy a beírt szám ne vesszen el
  uj.addEventListener('blur', () => { if (!regiMezok.has(uj) && uj.isConnected && uj.value !== uj.defaultValue) uj.dispatchEvent(new Event('change', {bubbles: true})); }, {once: true});
  if (tol != null) try { uj.setSelectionRange(tol, ig); } catch { /* számmező */ }
}
// a csempe támadássorában a Recharge: ⟳5 és az állapota (✓ kész / ✗ elhasználva; TERV-npc-kovetes.md); a ⟳ dob, a ✓ / ✗ átállít
const rechJel = (r, min) => `<span class="roll" data-rech="${esc(min)}"${r ? ` data-k="${esc(r.kulcs)}"` : ''} title="${TIP_RECH}">⟳${esc(min)}</span>` +
  (r ? `<span class="rechallas ${r.used ? 'ki' : 'be'}" data-act="npcRech" data-k="${esc(r.kulcs)}" title="${r.used ? 'Elhasználva – a köre elején dob; kattints az átállításhoz' : 'Kész – kattints, ha elhasználta'}">${r.used ? '✗' : '✓'}</span>` : '');
// a lap fegyverének opcionális sebzései (pl. Flame Tongue „＋2d6 🔥”), mint a telefonos Harc fülön; a súgóban a mondat, ahonnan jön
const pluszGombok = (l, osztaly = '') => (l || []).map(p => ` <span class="roll plusz ${osztaly}" data-roll="${esc(p.kocka)}" data-type="${esc(p.dt)}" title="${esc(['Plusz sebzés' + (p.dt ? ' (' + p.dt + ')' : ''), p.szoveg].join(': '))}">＋${esc(p.kocka)}${Sheet.sebzesIkon(p.dt)}</span>`).join('');
// a csempe egy sora (csempeSorok, harc.js): támadás dobógombokkal; kitett varázslat; a nem dobható elemnek csak a neve, a szövege a súgóban
function csempeSorHtml(x, j, allas) {
  const tag = {bonusActions: 'B', reactions: 'R'}[j.szakasz], jel = tag ? `<span class="tag">${tag}</span>` : '';
  if (j.varazs) return csempeVarazsHtml(j.varazs);
  const a = j.a, inf = j.inf;
  if (!j.dobhato) return `<div class="atk">${jel}<span class="an csak" title="${esc(a.text || a.name)}">${esc(a.name)}</span></div>`;
  const rech = (a.name.match(/Recharge (\d)/) || [])[1];
  return `<div class="atk" data-label="${esc(a.name)}" data-kind="${esc(tamadasFajta(a.name, a.text))}">${jel}<span class="an" title="${esc(a.text)}">${esc(a.name.replace(/\s*\(Recharge[^)]*\)/, ''))}</span>` +
    (rech ? rechJel(allas.find(r => r.fajta === 'rech' && r.forras === a.name), rech) : '') +
    (inf.hit ? `<span class="roll hit" data-hit="${inf.hit}" title="${TIP_HIT}">${inf.hit}</span>` : '') +
    inf.dice.slice(0, 3).map(d => { const t = d.nem ? '' : Sheet.dmgType(d.type);  // az ismert típus ikonnal, a neve a súgóban
      return `<span class="roll" data-roll="${d.expr}" data-type="${d.nem ? '-' : esc(t)}"${d.mentos ? ' data-mentos="1"' : ''} title="${t ? esc(t) + ' – ' : ''}${TIP_DMG}">${d.expr}${Sheet.sebzesIkon(t)}</span>${d.type && !t ? `<small class="muted">${esc(d.type)}</small>` : ''}`; }).join(' ') + mentoGomb(inf.mento) + pluszGombok(harcTamadas(x, a.name)?.pluszok) + '</div>';
}
// kitett varázslat: név, spell attack, sebzés / gyógyítás kocka az ikonnal, mentő + DC; a data-varazs miatt a fegyverhatások (Rage…) nem járnak hozzá
function csempeVarazsHtml(v) {
  const d = v.dobas, nev = esc(v.nev);
  if (!d) return `<div class="atk"><span class="an csak" title="${nev}">${nev}</span></div>`;
  return `<div class="atk" data-varazs data-label="${nev}" data-kind="${esc(v.fajta)}"><span class="an" title="${nev}">${nev}${d.darab > 1 ? ` (×${esc(d.darab)})` : ''}</span>` +
    (d.atk ? `<span class="roll hit" data-hit="${esc(sgn(d.cast.atk))}" title="${TIP_HIT}">${esc(sgn(d.cast.atk))}</span>` : '') +
    (d.kocka ? `<span class="roll" data-roll="${esc(d.kocka)}" data-type="${d.gyogy ? '-' : esc(d.dt)}"${d.mento && !d.atk ? ' data-mentos="1"' : ''} title="${esc(d.gyogy ? 'gyógyítás – ' : d.tip.length ? d.tip.join(' / ') + ' – ' : '')}${TIP_DMG}">${esc(d.kocka)}${Sheet.sebzesIkon(...d.tip)}</span>` : '') +
    (d.mento ? mentoGomb({ab: d.mento, dc: d.cast.dc, fele: v.fele}) : '') + '</div>';
}
// a „☰ Csempe sorai” ablak: minden lehetséges sor szakaszonként, pipával
function csempeAblakHtml(x) {
  const l = csempeJeloltek(x), lat = new Set(csempeSorok(x).map(j => j.kulcs));
  const cimek = {actions: harcLapja(x) ? 'Támadások' : SECTION_HU.actions, bonusActions: SECTION_HU.bonusActions, reactions: SECTION_HU.reactions, spells: 'Varázslatok'};
  const resz = ([k, cim]) => { const sorok = l.filter(j => j.szakasz === k);
    return sorok.length ? `<h3>${esc(cim)}</h3><div class="rows">${sorok.map(j => `<label class="lrow"><input type="checkbox" data-act="csempeSor" data-k="${esc(j.kulcs)}" ${lat.has(j.kulcs) ? 'checked' : ''}><span class="nm">${esc(j.nev)}</span></label>`).join('')}</div>` : ''; };
  return `<div data-cid="${esc(x.cid)}"><h2>Csempe sorai – ${esc(nameOf(x))}</h2>
    <p class="hint">Ami be van pipálva, az látszik a csempén; ha nem fér ki, a csempén belül görgethető. A választás megmarad.</p>
    ${Object.entries(cimek).map(resz).join('') || '<p class="muted">Ennek a lénynek nincs felsorolható sora.</p>'}
    <div class="toolbar" style="margin-top:12px"><button data-act="csempeAlap">Alaphelyzet (az első ${CSEMPE_ALAP})</button><button data-act="edCancel">Bezárás</button></div></div>`;
}
// a csempe „⋯” menüje (ritka, felirattal ellátott gombok): egyszerre egy csempéé van nyitva; máshová kattintva bezárul (akciok.js)
let csempeMenu = null;
function csempeMenuHtml(x) {
  const ellenfel = sideOf(x) === 'enemy';
  return `<div class="tmenu" ${csempeMenu === x.cid ? '' : 'hidden'}>
      <button data-act="toggleSide">⇄ Legyen ${ellenfel ? 'csapattárs' : 'ellenfél'}</button>
      <button data-act="toggleDead">${x.dead ? '❤ Újra él' : '💀 Halott'}</button>
      <button data-act="dup">⎘ Még egy ilyen</button>
      <button data-act="csempeSorokNyit" title="Mely támadások és varázslatok látszanak a csempén">☰ Csempe sorai</button>
      <button class="torles" data-act="remove">✕ Eltávolítás</button>
    </div>`;
}
function csempeMenuNyit(cid) {
  csempeMenu = cid;
  document.querySelectorAll('#tiles .tmenu').forEach(m => { m.hidden = m.closest('[data-cid]').dataset.cid !== cid; });
}
// sebzés után, ha koncentrál: a mentő gombbal (🎲 itt dob; ✓ / ✗ az asztalnál dobott eredmény)
function koncMentoHtml(x) {
  const dc = koncMentoi(x);
  if (!dc.length) return '';
  return `<div class="koncm"><button data-act="koncDob" title="CON mentő a koncentrációért – kattintás: normál · Shift+kattintás: előny · Ctrl+kattintás: hátrány">🎲 CON mentő · DC ${esc(dc[0])}${dc.length > 1 ? ` (+${esc(dc.length - 1)})` : ''}</button>
      <button data-act="koncSiker" title="Az asztalnál dobta: sikerült">✓</button><button data-act="koncBukas" title="Az asztalnál dobta: nem sikerült, a koncentráció megszakad">✗</button></div>`;
}
// a hordozó köre végén ismételt mentő esedékes (kondicio.js): mint a koncentráció-mentő gombjai
const ismeteltHtml = x => x.cond.filter(k => k.mento?.var).map(k => `<div class="koncm ismm"><button data-act="ismDob" data-n="${esc(k.name)}" title="${esc(k.name)}: ${esc(ABIL_FULL[k.mento.ab])} mentő – kattintás: normál · Shift+kattintás: előny · Ctrl+kattintás: hátrány">🎲 ${esc(k.name)} · ${esc(k.mento.ab.toUpperCase())} DC ${esc(k.mento.dc)}</button>
      <button data-act="ismSiker" data-n="${esc(k.name)}" title="Az asztalnál dobta: sikerült, az állapot lekerül">✓</button><button data-act="ismBukas" data-n="${esc(k.name)}" title="Az asztalnál dobta: nem sikerült, az állapot marad">✗</button></div>`).join('');
// a koncentráció címkéje: ha a lapról ismert, a varázslat nevével („🌀 Bless”)
const koncCimke = x => koncNev(x) ? '🌀 ' + koncNev(x) : 'Koncentráció';
const koncChip = x => `<span class="chip conc" data-act="toggleConc" title="Koncentráció${koncNev(x) ? ': ' + esc(koncNev(x)) : ''} – kattints a megszüntetéshez">${esc(koncCimke(x))}</span>`;
// 0 HP-s játékosnál a halálmentők állása a lapjáról (csak kijelzés: a játékos dobja és jelöli)
function halalChip(x) {
  const d = halalMentoi(x);
  if (!d) return '';
  const veg = d.fail >= 3 ? ' Meghalt' : d.ok >= 3 ? ' Stabil' : '';
  return `<span class="chip halalm" title="Halálmentők a karakterlapról: ${esc(d.ok)} siker, ${esc(d.fail)} kudarc">☠ ✔ ${esc(d.ok)} ✖ ${esc(d.fail)}${veg}</span>`;
}
// a csempe címkéi egy sorban: legfeljebb három, több esetén kettő és „+N” (fölé állva a többi neve, kattintásra az adatlap)
function csempeCimkek(x) {
  const l = [...(halalChip(x) ? [['Halálmentők', halalChip(x)]] : []), ...(x.conc ? [[koncCimke(x), koncChip(x)]] : []),
    ...x.cond.map((k, i) => [condNev(x, k), condChip(x, k, i)]), ...(exhChip(x) ? [['Exhaustion', exhChip(x)]] : [])];
  if (!l.length) return '';
  const ki = l.length > 3 ? l.slice(0, 2) : l, tobbi = l.slice(ki.length);
  return `<div class="conds">${ki.map(c => c[1]).join('')}${tobbi.length ? `<span class="chip tobb" data-act="select" title="${esc(tobbi.map(c => c[0]).join(', '))} – kattints az adatlaphoz">+${tobbi.length}</span>` : ''}</div>`;
}
// a csempe törzse: minden csempén ugyanakkora; a koncentráció-mentő és az állapotok mindig látszanak, alattuk a sorok görgethetők
function csempeTorzs(x) {
  const allas = x.c.kind !== 'pc' ? npcAllas(x) : [];
  return `<div class="t-body">${koncMentoHtml(x)}${ismeteltHtml(x)}${csempeCimkek(x)}<div class="atks">${csempeSorok(x).map(j => csempeSorHtml(x, j, allas)).join('')}</div></div>`;
}
function tileHtml(x) {
  const c = x.c, max = c.hp.max || 1;
  const pct = Math.max(0, Math.min(100, x.hp / max * 100));
  const cls = ['tile', 'k-' + c.kind, sideOf(x)];
  if (x.cid === S.enc.active) cls.push('active');
  if (x.cid === selected) cls.push('selected');
  if (kijelolt.has(x.cid)) cls.push('kijelolt');
  if (x.dead) cls.push('dead');
  if (x.hiddenP) cls.push('hiddenp');
  const hpCls = pct <= 25 ? 'low' : pct <= 50 ? 'mid' : '';
  const tmpPct = x.temp ? Math.min(100, x.temp / max * 100) : 0;
  const legN = c.legendary.length ? (c.legendaryCount || 3) : 0;
  const pips = legN ? `<span class="pips" title="Legendás akciók">LA ${Array.from({length: legN}, (_, i) => `<span class="pip ${i < x.leg ? 'used' : 'free'}" data-act="leg" data-i="${i}"></span>`).join('')}</span>` : '';
  return `<div class="${esc(cls.join(' '))}" data-cid="${esc(x.cid)}">
    <div class="t-head">
      <input class="init" type="number" value="${esc(x.init ?? '')}" placeholder="${sgn(initBonusOf(c))}" title="Initiative (bónusz: ${sgn(initBonusOf(c))})">
      ${c.portrait ? `<img class="av" src="${esc(c.portrait)}" alt="" data-act="select" onerror="this.style.display='none'">` : ''}
      <div class="t-name" data-act="select" title="${esc(nameOf(x))} – részletek"><span class="nev">${esc(c.name)}</span>${x.num ? ` <b class="sorszam">${esc(x.num)}</b>` : ''} <small>${esc(crLabel(c))}</small></div>
      <div class="ac" title="AC${c.acNote ? ' – ' + esc(c.acNote) : ''}">🛡 ${esc(c.ac)}</div>
    </div>
    ${c.kind === 'pc' ? '' : alnevSor(x)}
    <div class="hpbar ${hpCls}"><div class="fill" style="width:${pct}%"></div>${tmpPct ? `<div class="tmp" style="width:${tmpPct}%"></div>` : ''}<span>${esc(x.hp)} / ${esc(max)}${x.temp ? ' +' + esc(x.temp) : ''}</span></div>
    <div class="hp-ctl">
      <button class="kij ${kijelolt.has(x.cid) ? 'on' : ''}" data-act="kijelol" title="Kijelölés: több lénynek egyszerre sebzés, gyógyítás, állapot (pl. Fireball)" aria-pressed="${kijelolt.has(x.cid)}">${kijelolt.has(x.cid) ? '☑' : '☐'}</button>
      <input class="hpin" type="number" placeholder="±HP" title="Pozitív szám = sebzés, negatív (pl. -10) = gyógyítás, Enter-rel alkalmazod">
      <button class="dmg" data-act="dmg" title="Sebzés">−</button>
      <button class="heal" data-act="heal" title="Gyógyítás">+</button>
      <button data-act="temp" title="Temp HP beállítása">T</button>
    </div>
    ${csempeTorzs(x)}
    <div class="t-foot">${pips}<span class="grow"></span>
      <button class="small" data-act="condNyit" title="Állapot hozzáadása (pl. Prone, Poisoned)">＋ Állapot</button>
      <button class="small ${x.conc ? 'on' : ''}" data-act="toggleConc" title="Koncentráció">C</button>
      <button class="small ${x.hiddenP ? 'on' : ''}" data-act="toggleHidden" title="Elrejtés az Initiative trackerről (pl. lesben álló ellenfél)">🙈</button>
      <button class="small" data-act="tileMenu" title="Oldal váltása, halott / él, másolat, eltávolítás">⋯</button>
    </div>
    ${csempeMenuHtml(x)}
  </div>`;
}
// amit a játékosok látnak a név helyén (alnev.js): 🎭 ki-be, mellette átírható; minden azonos nevű lényre együtt
function alnevSor(x) {
  const be = alnevBe(x);
  return `<div class="t-alnev"><button class="small ${be ? 'on' : ''}" data-act="alnevValt" aria-pressed="${be}" title="${be ? 'Álnéven látják a játékosok – kattints, ha felismerték' : 'A valódi nevét látják a játékosok – kattints az álnévhez'} (minden ilyen lényre)">🎭</button>${be
    ? `<input data-f="alnev" maxlength="80" value="${esc(alnevSzoveg(x.c))}" title="Ezt látják a játékosok. Átírva minden ilyen lényre érvényes; üresen visszajön az automatikus álnév"><b title="Ez a jel áll az álnév mögött az Initiative trackeren">${esc(alnevJel(x))}</b>`
    : '<span class="muted">valódi néven</span>'}</div>`;
}
// állapot-választó ablak a csempéről (és több kijelölt lénynek): egy kattintás felteszi; előbb a körszám, ha kell
let condCelok = [];
function condValasztoHtml(cidek) {
  condCelok = cidek;
  const nevek = cidek.map(byId).filter(Boolean).map(nameOf);
  return `<h2>Állapot hozzáadása</h2><p class="muted">${esc(nevek.join(', '))}</p>
    <div class="toolbar"><label>Hány körig? <input id="cvKor" type="number" min="1" placeholder="–" title="Üres = amíg le nem veszed"></label><span class="hint">Üresen hagyva addig tart, amíg le nem veszed.</span></div>
    <div class="condracs">${CONDITIONS.map(k => `<button data-act="condFel" data-n="${esc(k)}" title="${esc(Sheet.condLeiras(k).hu)}">${esc(k)}</button>`).join('')}</div>
    <div class="toolbar"><input id="cvEgyeni" placeholder="Saját állapot (pl. Hex, megjelölve)" style="flex:1"><button data-act="condFel" data-n="">＋ Saját</button><button data-act="condClose">Mégse</button></div>`;
}
// állapot leírása a csempéről és az oldalpanelről (TERV-fejlesztesek-2026-11-21.md, 1. lépés): név, hátralévő körök, saját magyar összefoglaló,
// a gépi hatás, a PHB angol szövege (ha a szabálykönyv be van töltve); az eltávolítás innen, az Eltávolítás gombbal
function condAblak(x, i) {
  const k = x.cond[i];
  if (!k) return '';
  const nev = condNev(x, k), lejarat = k.rounds != null || k.konc ? lejaratSzoveg(x, k) : '', l = Sheet.condLeiras(nev, betoltottSzabalykonyv());
  const tx = [l.hu, ...l.szintek.map(y => `${y.l}. szint: ${y.t}`), l.fx ? '✨ Hatás (a telefonos lapon): ' + l.fx : ''].filter(Boolean).join('\n');
  return `<div data-cid="${esc(x.cid)}"><h2>${esc(nev)}</h2>
    <p class="muted">${esc(nameOf(x))}${lejarat ? ` · ${esc(lejarat)}` : ''}${k.forras ? ` · forrás: ${esc(k.forras)}` : ''}${k.mento ? ` · ismételt mentő: ${esc(ABIL_FULL[k.mento.ab])} DC ${esc(k.mento.dc)}` : ''}</p>
    ${k.name === 'Exhaustion' ? exhGombok(x) : ''}
    <p class="condtx">${esc(tx || 'Saját állapot, nincs leírás.')}</p>
    ${l.en ? `<p class="muted">PHB (angolul):</p><p class="condtx">${esc(l.en)}</p>` : ''}
    <div class="row" style="justify-content:flex-end;gap:8px"><button data-act="condClose">Bezár</button><button data-act="condRmAblak" data-i="${esc(i)}" data-name="${esc(k.name)}">Eltávolítás</button></div></div>`;
}
// a lap Exhaustion szintje (lapszinkron.js): ha a harcoson kézzel felvett „Exhaustion” is van, az kapja a szintet, nincs második címke
const exhGombok = x => harcLapja(x) ? `<div class="row" style="gap:8px;align-items:center"><button data-act="exhValt" data-d="-1" title="Egy szinttel kevesebb">−</button><b>${esc(exhSzint(x))}. szint</b><button data-act="exhValt" data-d="1" title="Egy szinttel több">＋</button></div>` : '';
const condNev = (x, k) => k.name === 'Exhaustion' && exhSzint(x) ? 'Exhaustion ' + exhSzint(x) : k.name;
const condChip = (x, k, i) => `<span class="chip" data-act="condInfo" data-i="${i}" title="${esc(condNev(x, k))} – kattints a leírásért (onnan veheted le)">${k.konc ? '🌀 ' : ''}${esc(condNev(x, k))}${k.rounds != null ? ' (' + k.rounds + ')' : ''}</span>`;
const exhLeiras = x => Sheet.condLeiras('Exhaustion ' + exhSzint(x), betoltottSzabalykonyv());
function exhChip(x) {
  if (!exhSzint(x) || x.cond.some(k => /^exhaustion/i.test(k.name))) return '';
  return `<span class="chip" data-act="exhInfo" title="${esc(exhLeiras(x).szintek.map(y => `${y.l}. szint: ${y.t}`).join('\n'))}">Exhaustion ${esc(exhSzint(x))}</span>`;
}
function exhAblak(x) {
  if (!exhSzint(x)) return '';
  const l = exhLeiras(x);
  return `<div data-cid="${esc(x.cid)}"><h2>Exhaustion ${esc(exhSzint(x))}</h2>
    <p class="muted">${esc(nameOf(x))} · a szint a karakterlapra is átmegy</p>
    ${exhGombok(x)}
    <p class="condtx">${esc([l.hu, ...l.szintek.map(y => `${y.l}. szint: ${y.t}`)].filter(Boolean).join('\n'))}</p>
    ${l.en ? `<p class="muted">PHB (angolul):</p><p class="condtx">${esc(l.en)}</p>` : ''}
    <div class="row" style="justify-content:flex-end;gap:8px"><button data-act="condClose">Bezár</button></div></div>`;
}
// ⚡ Erőforrások (TERV-npc-kovetes.md, 3. lépés): a statblokk fogyó dolgai pöttyökkel, a harcos állásával (x.used, a legendás akció x.leg); harcos nélkül (könyvtár) nincs
const NPC_PER_HU = {day: '/nap', rest: '/pihenő', week: '/hét'};
function eroforrasBlokk(x) {
  const lista = x && x.c.kind !== 'pc' ? npcAllas(x) : [];
  if (!lista.length) return '';
  const potty = r => Array.from({length: r.max}, (_, j) => r.fajta === 'la'
    ? `<span class="pip ${j < r.used ? 'used' : 'free'}" data-act="leg" data-i="${j}" title="Legendás akció ${j + 1}"></span>`
    : `<span class="pip ${j < r.used ? 'used' : 'free'}" data-act="npcRes" data-k="${esc(r.kulcs)}" data-j="${j}" title="${esc(r.nev)} ${j + 1}"></span>`).join('');
  const sor = r => {
    if (r.fajta === 'jegyzet') return `<div class="eli jegyzet">📌 ${esc(r.szoveg)}</div>`;
    if (r.fajta === 'rech') return `<div class="eli" data-label="${esc(r.forras)}"><span class="nm"><b>${esc(r.nev)}</b><small>${r.min == null ? 'pihenővel töltődik' : `Recharge ${esc(r.min)}–6, a köre elején dob`}</small></span>
      <button class="small ${r.used ? '' : 'on'}" data-act="npcRech" data-k="${esc(r.kulcs)}" title="Kattints az átállításhoz">${r.used ? '✗ elhasználva' : '✓ kész'}</button>${r.used && r.min != null ? `<span class="roll" data-rech="${esc(r.min)}" data-k="${esc(r.kulcs)}" title="${TIP_RECH}">⟳</span>` : ''}</div>`;
    const info = r.fajta === 'slot' ? 'spell slot' : r.fajta === 'la' ? 'körönként, a köre elején visszajön' : NPC_PER_HU[r.per] || '';
    return `<div class="eli"><span class="nm"><b>${esc(r.nev)}${r.becsult ? ' <span title="Kikövetkeztetett slot (osztály és szint, ennek híján a CR)">⚙</span>' : ''}</b><small>${esc(r.max - r.used)} / ${esc(r.max)}${info ? ' · ' + esc(info) : ''}</small></span><span class="pips">${potty(r)}</span></div>`;
  };
  return `<div class="eroforras"><h3>⚡ Erőforrások <button class="small" data-act="npcVissza" title="Long rest: minden pötty és Recharge vissza">↺ Visszaállítás</button></h3>${lista.map(sor).join('')}</div>`;
}
// ---------- a statblokk elemei csíkként, mint a telefonos lapon (TERV-npc-kovetes.md, 7. lépés): a név és a gombok egy sorban, a leírás csak kattintásra nyílik ----------
// A nyitott csíkok rajzolás után is nyitva maradnak (harcos + szekció + név; amíg az oldal nyitva van; a details „toggle” eseménye írja, akciok.js).
let npcCastNyitva = '';  // a nyitott slotválasztó: harcos-azonosító + '|' + a varázslat neve
const csikNyitva = new Set();
const csikKulcs = (x, mi) => (x ? x.cid : 'konyvtar') + '|' + mi;
// egy csík: details, az összefoglalóban a név (+ kis szöveg) és a gombok; a törzsben a leírás
function csik(x, mi, {label = '', kind = '', nev, kicsi = '', gombok = '', tx = ''}) {
  const k = csikKulcs(x, mi);
  return `<details class="csik" data-nyit="${esc(k)}" data-label="${esc(label)}" data-kind="${esc(kind)}" ${csikNyitva.has(k) ? 'open' : ''}><summary><span class="nm"><b>${nev}</b>${kicsi ? `<small>${kicsi}</small>` : ''}</span>${gombok}</summary>${tx ? `<div class="tx">${tx}</div>` : ''}</details>`;
}
const csikHit = b => `<span class="roll hit rb" data-hit="${esc(b)}" title="${TIP_HIT}">${esc(b)}</span>`;
// a sebzés típusa ikonnal (Sheet.sebzesIkon, mint a telefonos lapon), a neve a súgóban; tipusok: ha a típus kétféle lehet (pl. radiant / necrotic), mindkettő
const csikDmg = (expr, type, tipusok = [type], mentos = false) => { const l = tipusok.filter(t => Sheet.DMG_IKON[t]); return `<span class="roll rb" data-roll="${esc(expr)}" data-type="${esc(type)}"${mentos ? ' data-mentos="1"' : ''} title="${l.length ? esc(l.join(' / ')) + ' – ' : ''}${TIP_DMG}">${esc(expr)}${Sheet.sebzesIkon(...l)}</span>`; };
// a nyitott slotválasztó a csík alatt: a lény slotjai a varázslat szintjén és fölötte
// forras: csak ennek a varázslásnak a slotjai (nélküle mindé); konc: data-konc a gombokon (null = nincs ilyen attribútum); up: a magasabb slot erősebb
function castValasztoHtml(x, nev, {szint, forras, konc = null, up}) {
  const valaszt = npcCastValasztas(x, Math.max(1, szint), forras);
  return `<div class="row castpick">${valaszt.map(o => `<button class="small" data-act="npcCast" data-k="${esc(o.kulcs)}" data-n="${esc(nev)}"${konc == null ? '' : ` data-konc="${konc}"`} data-l="${esc(o.szint)}">${esc(o.szint)}. szint (${esc(o.szabad)} szabad)${o.szint > szint ? (up ? ' ⬆ erősebb' : ' ⬆') : ''}</button>`).join('')
    || '<span class="hint">Nincs szabad slot ehhez a szinthez.</span>'}<button class="small" data-act="npcCastNyit" data-n="${esc(nev)}">Mégse</button></div>`;
}
// a statblokk egy (nem varázslás) eleme: támadásnál támadó- és sebzésgomb; a „(Recharge 5–6)”, „(3/Day)” a kis szövegbe (a pöttyük az ⚡ Erőforrások blokkban)
function elemCsik(c, x, e, k, i) {
  const tx = lenySablon(c, e), inf = atkInfo(e.name + ' ' + tx), zarojel = (e.name.match(/\(([^)]*)\)/g) || []).map(z => z.slice(1, -1));
  const kocka = inf.dice.filter(d => !d.nem).slice(0, 3), tipusok = [...new Set(kocka.map(d => d.type).filter(Boolean))];
  // játékosnál nincs ⚡ Erőforrások blokk: ott a Recharge kézi ⟳ dobása a csíkban marad
  const rech = c.kind === 'pc' ? (e.name.match(/\(Recharge\s+(\d)/i) || [])[1] : '';
  const gombok = (rech ? `<span class="roll rb" data-rech="${esc(rech)}" title="${TIP_RECH}">⟳${esc(rech)}</span>` : '') + (inf.hit ? csikHit(inf.hit) : '') + kocka.map(d => csikDmg(d.expr, Sheet.dmgType(d.type), undefined, d.mentos)).join('') + mentoGomb(inf.mento, 'rb');
  const nev = e.name.replace(/\s*\([^)]*\)/g, '').trim() || e.name || String(tx).slice(0, 40) + (String(tx).length > 40 ? '…' : '');  // név nélküli elemnél a szöveg eleje
  // varázslat a szekcióban (a neve szerint: „Web (2. szint)”, „Fire Bolt (cantrip)”; 2026-11-28): „lvl N” a név után, és ✨ Cast a lény slotjaiból, mint a Varázslatok alatt
  const sp = x && c.kind !== 'pc' ? npcElemVarazslat(e) : null;
  if (sp) {
    const r = npcSzabalyVarazslat(sp.nev), id = x.cid + '|' + sp.nev, nyitva = npcCastNyitva === id;
    const up = /at higher levels|higher[- ]level/i.test(r?.tx || '');
    const cast = sp.szint ? `<button class="small cast ${nyitva ? 'on' : ''}" data-act="npcCastNyit" data-n="${esc(sp.nev)}">✨ Cast</button>` : '';
    const pick = nyitva ? castValasztoHtml(x, sp.nev, {szint: sp.szint, konc: r?.k || /\bconcentration\b/i.test(tx) ? 1 : '', up}) : '';
    const tobbi = zarojel.filter(z => !/^\s*(?:\d\.?\s*(?:szint\w*|lvl|level)|(?:lvl|level)\s*\d|cantrip)\s*$/i.test(z));
    return csik(x, k + ':' + i, {label: e.name, kind: tamadasFajta(e.name, tx), nev: esc(sp.nev || nev) + ` <span class="lvl">${sp.szint ? 'lvl ' + esc(sp.szint) : 'cantrip'}</span>`,
      kicsi: esc([...tobbi, tipusok.join(', ')].filter(Boolean).join(' · ')), gombok: gombok + (r?.k || /\bconcentration\b/i.test(tx) ? '<span class="hint" title="koncentráció">🌀</span>' : '') + cast, tx: linkify(tx)}) + pick;
  }
  // lapos harcosnál a fegyver opcionális sebzése és leírása is, mint a telefonos Harc fülön
  const lt = x && k === 'actions' ? harcTamadas(x, e.name) : null, l = lt?.leiras;
  const leiras = l ? [l.sor ? `<span class="hint">${esc(l.sor)}</span>` : '', l.tx ? linkify(l.tx) : '', l.jegyzet ? 'Jegyzet: ' + linkify(l.jegyzet) : ''].filter(Boolean).join('<br>') : '';
  return csik(x, k + ':' + i, {label: e.name, kind: tamadasFajta(e.name, tx), nev: esc(nev),
    kicsi: esc([...zarojel, tipusok.join(', ')].filter(Boolean).join(' · ')), gombok: gombok + pluszGombok(lt?.pluszok, 'rb'), tx: linkify(tx) + (leiras ? '<br>' + leiras : '')});
}
// a leírás helyén, ha nincs meg: betölt / nem elérhető / tényleg nincs a szabálykönyvben
const NINCS_LEIRAS = {kesz: 'Nincs leírás a szabálykönyvben (a PHB, XGE és TCE varázslatai vannak benne).', tolt: 'Leírás betöltése…',
  nincsFelho: 'A leíráshoz be kell lépni (a szabálykönyv a felhőben van).', hiba: 'A szabálykönyvet nem sikerült betölteni. Ellenőrizd az internetet, és fél perc múlva nyisd meg újra a lényt (Menü → Szabálykönyv: fel van-e töltve).'};
// egy varázslat csíkja: név (×N), információ, spell attack, kocka, 🌀, ✨ Cast; a törzsben a szabálykönyv leírása
function npcSpellSor(x, v, s, nev, allas) {
  const r = npcSzabalyVarazslat(nev), tx = r?.tx || '';
  const mento = tx && v.dc ? Sheet.spellSave(tx) : '', gyogy = Sheet.spellGyogyit(tx), atk = v.atk != null && (r?.atk || /\bspell attack\b/i.test(tx));
  let kocka = (atkInfo(tx).dice.find(d => !d.nem) || {}).expr || '';
  const szint = r?.l ?? s.szint ?? 0;
  if (kocka && !szint) { const k = Sheet.cantripKocka(tx, v.szint); if (k) kocka = kocka.replace(/^\d*d\d+/i, k); }
  const darab = kocka && !szint ? Sheet.cantripDarab(tx, v.szint) : 1, tip = Sheet.spellSebzesTipus(tx);
  // a szint nem itt, hanem a név után („lvl 2”, halványan, mint a telefonos lapon); itt az iskola, idő, távolság…
  const info = [r ? Sheet.spellLine(r).replace(/^(?:\d+\w* level|Cantrip)(?: · )?/, '') : '', gyogy ? 'gyógyítás' : ''].filter(Boolean).join(' · ');
  // a keret: slotos sor → választó; X/day → a saját (vagy a közös) kulcs; at will / cantrip → nem fogy (Cast csak koncentrációnál)
  const napKulcs = s.fajta === 'nap' ? s.kulcsok?.[nev] || '' : '', nevKi = r?.n || nev, up = /at higher levels|higher[- ]level/i.test(tx);
  const nap = napKulcs && allas.find(a => a.kulcs === napKulcs), id = x.cid + '|' + nev, nyitva = npcCastNyitva === id;
  const cast = s.fajta === 'slot' ? `<button class="small cast ${nyitva ? 'on' : ''}" data-act="npcCastNyit" data-n="${esc(nev)}">✨ Cast</button>`
    : nap ? `<button class="small cast" data-act="npcCast" data-k="${esc(nap.kulcs)}" data-n="${esc(nev)}" ${nap.used >= nap.max ? 'disabled title="Elfogyott"' : ''}>✨ Cast${s.each ? ` <small>${esc(nap.max - nap.used)}/${esc(nap.max)}</small>` : ''}</button>`
    : r?.k ? `<button class="small cast" data-act="npcCast" data-k="" data-n="${esc(nev)}">✨ Cast</button>` : '';
  const pick = nyitva ? castValasztoHtml(x, nev, {szint, forras: v.forras, up}) : '';
  const gombok = (atk ? csikHit(sgn(v.atk)) : '') + (kocka ? csikDmg(kocka, gyogy ? '-' : tip.length === 1 ? tip[0] : Sheet.dmgType(tx), gyogy ? [] : tip, !!mento && !atk) : '') + (mento ? mentoGomb({ab: mento, dc: v.dc, fele: mentoFeles(tx)}, 'rb') : '') + (r?.k ? '<span class="hint" title="koncentráció">🌀</span>' : '') + cast;
  return csik(x, 'sp:' + v.forras + ':' + nev, {label: nevKi, kind: tamadasFajta(nev, tx), nev: esc(nevKi) + (szint || r || s.fajta === 'cantrip' ? ` <span class="lvl">${szint ? 'lvl ' + esc(szint) : 'cantrip'}</span>` : '') + (darab > 1 ?` <span class="hint">(×${esc(darab)})</span>` : ''), kicsi: esc(info), gombok,
    tx: r ? esc(r.tx).replace(/\n/g, '<br>') : `<span class="hint">${esc(NINCS_LEIRAS[szabalyAllapot()])}</span>`}) + pick;
}
function npcVarazslasHtml(c, x, e, k, i) {
  // a logika adja a végleges kulcsokat (azonos szintű slot két varázslásban: slot:1 és slot:1#2) és a fel nem ismert sorokat (fej)
  const vk = []; npcEroforrasok(c, vk);
  const v = vk.find(y => y.szakasz === k && y.idx === i) || npcVarazslasElem(c, e, k), allas = npcAllas(x), fej = v.fej || '';
  const cim = s => {
    if (s.fajta === 'cantrip') return 'Cantrips (at will)';
    if (s.fajta === 'will') return s.szint ? `${s.szint}. szint` : 'At will';
    if (s.fajta === 'slot') { const a = allas.find(y => y.kulcs === s.kulcs); return `${s.tol ? s.tol + '–' : ''}${s.szint}. szint${a ? ` · ${a.max - a.used} / ${a.max} slot` : ''}${s.becsult ? ' ⚙' : ''}`; }
    return `${s.max}${NPC_PER_HU[s.per] || ''}${s.each && s.varazslatok.length > 1 ? ' mindegyik' : ''}`;
  };
  const osszeg = [v.dc ? 'DC ' + v.dc : '', v.atk != null ? sgn(v.atk) + ' támadás' : '', v.kepesseg ? v.kepesseg.toUpperCase() : ''].filter(Boolean).join(' · ');
  return `<div class="npcvar" data-label="${esc(e.name)}">${csik(x, k + ':' + i, {label: e.name, nev: esc(e.name), kicsi: esc(osszeg), tx: linkify(fej)})}
    ${v.sorok.map(s => `<div class="vcim">${esc(cim(s))}</div>${s.varazslatok.map(n => npcSpellSor(x, v, s, n, allas)).join('')}`).join('')}</div>`;
}
function statblock(c, x = null) {
  const line = (k, v) => v ? `<p class="line"><b>${k}</b> ${linkify(v)}</p>` : '';
  const saves = ABIL.filter(a => c.saves[a] != null).map(a => `${cap(a)} ${sgn(+c.saves[a])}`).join(', ');
  const elem = (e, k, i) => x && c.kind !== 'pc' && npcVarazslasE(e) ? npcVarazslasHtml(c, x, e, k, i) : elemCsik(c, x, e, k, i);
  // sorrend (a felhasználó döntése, 2026-11-28): Actions, Bonus actions, Varázslatok (a Spellcasting bárhonnan), Reactions, Legendary, végül Traits
  const varazs = e => x && c.kind !== 'pc' && npcVarazslasE(e);
  const varElemek = SECTIONS.flatMap(k => c[k].map((e, i) => ({e, k, i})).filter(y => varazs(y.e)));
  const varSec = varElemek.length ? `<h3>Varázslatok</h3><div class="csiklista">${varElemek.map(y => elem(y.e, y.k, y.i)).join('')}</div>` : '';
  const sec = k => c[k].some(e => !varazs(e)) ? `<h3>${SECTION_HU[k]}${k === 'legendary' && c.legendaryCount ? ` (${c.legendaryCount}/kör)` : ''}</h3>` +
    `<div class="csiklista">${c[k].map((e, i) => varazs(e) ? '' : elem(e, k, i)).join('')}</div>` : '';
  return `<div class="sb">
    ${c.portrait ? `<img class="portrait" src="${esc(c.portrait)}" alt="" onerror="this.style.display='none'">` : ''}
    <h2>${esc(c.name)}</h2>
    <div class="sub">${esc([[c.size, c.type].filter(Boolean).join(' '), c.alignment].filter(Boolean).join(', '))}${c.source ? ' · ' + esc(c.source) : ''}</div>
    <p class="line"><b>AC</b> ${esc(c.ac)}${c.acNote ? ' (' + esc(c.acNote) + ')' : ''} &nbsp; <b>HP</b> ${esc(c.hp.max)}${c.hp.formula ? ' (' + linkify(c.hp.formula) + ')' : ''} &nbsp;
      <b>Init</b> <span class="roll hit" data-hit="${sgn(initBonusOf(c))}" data-label="Initiative" data-d20="init" title="${TIP_HIT}">${sgn(initBonusOf(c))}</span></p>
    ${line('Speed', c.speed)}
    <div class="abil">${ABIL.map(a => `<div data-check="${a}" title="Kattints: ${ABIL_FULL[a]} próba${c.saves[a] != null ? '' : ' / mentő'}"><small>${a.toUpperCase()}</small>${esc(c.abilities[a])} (${sgn(mod(c.abilities[a]))})${c.saves[a] != null ? `<div class="sv" data-save="${a}">mentő ${sgn(+c.saves[a])}</div>` : ''}</div>`).join('')}</div>
    ${line('Saving Throws', saves)}${line('Skills', c.skills)}${line('Damage Vulnerabilities', c.vuln)}${line('Damage Resistances', c.resist)}
    ${line('Damage Immunities', c.immune)}${line('Condition Immunities', c.condImmune)}${line('Senses', c.senses)}${line('Languages', c.languages)}
    ${c.cr ? `<p class="line"><b>${c.kind === 'pc' ? 'Szint' : 'CR'}</b> ${esc(String(c.cr).replace(/^Szint /, ''))}</p>` : ''}
    ${eroforrasBlokk(x)}
    ${x && c.kind !== 'pc' ? sec('actions') + sec('bonusActions') + varSec + sec('reactions') + sec('legendary') + sec('traits') : SECTIONS.map(sec).join('')}
    ${c.notes ? `<h3>Jegyzet</h3><p>${linkify(c.notes)}</p>` : ''}
  </div>`;
}
// ---------- oldalpanel játékosnál: a telefonos lap beágyazva (TERV-fejlesztesek-2026-11-21.md, 3. lépés) ----------
// karakter.html?beagyazva=1#lap/{id}: ugyanaz a lap, mint a telefonon (fülek, dobógombok); egy iframe marad, másik játékosnál csak a # utáni rész változik (nincs újratöltés).
// A 📱 Lap / 📜 Statblokk választás eszközönként megmarad (böngésző-tároló; ha nem írható, a memóriában, amíg az oldal nyitva van).
let oldalNezetTartalek = null;
const oldalNezet = () => oldalNezetTartalek ?? (Bongeszotar.olvas(window.Szerzodes.HELYI.oldalpanel) === 'statblokk' ? 'statblokk' : 'lap');
function oldalNezetAllit(v) {
  const k = window.Szerzodes.HELYI.oldalpanel, ok = v === 'statblokk' ? Bongeszotar.ir(k, v) : Bongeszotar.torol(k);
  oldalNezetTartalek = ok ? null : v === 'statblokk' ? 'statblokk' : 'lap';
}
// a harcosnak van-e (nem törölt) telefonos lapja: játékosnál és lappal rendelkező NPC-nél; szörnynél nincs
const lapjaOf = x => { const id = x?.c.libId; return id && SHEETS[id] && !SHEETS[id].deleted ? id : ''; };
function lapNezetFrissit(id) {
  const el = $('#lapNezet');
  $('#side').classList.toggle('lapmod', !!id); el.hidden = !id;
  if (!id) return;
  const src = `karakter.html?beagyazva=1${new URLSearchParams(location.search).has('test') ? '&test=1' : ''}#lap/${encodeURIComponent(id)}`;
  let f = el.querySelector('iframe');
  if (!f) { f = document.createElement('iframe'); f.title = 'Telefonos karakterlap'; el.appendChild(f); }
  if (f.getAttribute('src') !== src) f.setAttribute('src', src);  // csak a # változik: a lap nem töltődik újra
  else {  // a beágyazott lap közben magától másik lapra léphetett (pl. dobáskérés): vissza a választotthoz
    try { const w = f.contentWindow, h = '#lap/' + encodeURIComponent(id); if (w && w.location.href !== 'about:blank' && w.location.hash !== h) w.location.hash = h; } catch { /* még töltődik */ }
  }
}
function renderDetail() {
  const x = byId(selected) || byId(S.enc.active), lapId = lapjaOf(x), lapMod = !!lapId && oldalNezet() === 'lap';
  lapNezetFrissit(lapMod && !elonezet ? lapId : '');  // előnézetben a beágyazott lap még nem töltődik
  if (!x) { $('#detail').innerHTML = `<div class="pad muted">Kattints egy csempe nevére a részletes adatlaphoz.<br><br>
    Gyorsbillentyűk: <span class="kbd">N</span> / <span class="kbd">Szóköz</span> következő, <span class="kbd">P</span> előző, <span class="kbd">Ctrl+Z</span> visszavonás, <span class="kbd">Esc</span> ablak bezárása.<br>
    Dobások: kattints a <span class="roll">1d6+2</span> / <span class="roll hit">+4</span> értékekre. Shift = előny / kritikus, Ctrl = hátrány.</div>`; return; }
  const c = x.c;
  // felül egy sor (név, Init, HP, AC) és a címkék, alatta rögtön a statblokk vagy a lap; a ritkább vezérlők a ▾ Továbbiak alatt
  const fejSor = `<div class="row"><b style="flex:1">${esc(nameOf(x))}</b><span class="muted">${KIND_HU[c.kind] || ''}</span>
        <select data-f="side">${Object.entries(SIDE_HU).map(([k, l]) => `<option value="${k}" ${sideOf(x) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
  const kapcsolo = lapId ? `<span class="nezetvalto"><button class="small ${lapMod ? 'on' : ''}" data-act="oldalNezet" data-v="lap" title="A telefonos lap (fülek, dobógombok, varázslatok)">📱 Lap</button><button class="small ${lapMod ? '' : 'on'}" data-act="oldalNezet" data-v="statblokk" title="A régi, szörny-stílusú statblokk">📜 Statblokk</button></span>` : '';
  $('#detail').innerHTML = `<div data-cid="${esc(x.cid)}">
    <div class="ctl kompakt">
      <div class="row"><b class="knev" title="${esc(nameOf(x))}${KIND_HU[c.kind] ? ` (${esc(KIND_HU[c.kind])})` : ''}">${esc(nameOf(x))}</b>
        <label>Init</label><input type="number" data-f="init" value="${esc(x.init ?? '')}" style="width:46px">
        <label>HP</label><input type="number" data-f="hp" value="${esc(x.hp)}" style="width:52px"><span class="muted">/ ${esc(c.hp.max)}${x.temp ? ' +' + esc(x.temp) : ''}</span>
        <label>AC</label><input type="number" data-f="ac" value="${esc(c.ac)}" style="width:46px">
        <span class="grow"></span>${selected && selected !== S.enc.active ? '<button class="small" data-act="deselect" title="Vissza az aktuális harcoshoz">↩ aktuális</button>' : ''}${kapcsolo}<button class="small ${tovabbiakNyitva ? 'on' : ''}" data-act="tovabbiak" title="Oldal, max HP, temp, állapot hozzáadása, nyilvános név, jegyzet, szerkesztés">${tovabbiakNyitva ? '▴' : '▾'} Továbbiak</button></div>
      ${condChips(x)}
      ${lapMod && c.kind === 'npc' ? lapStatSor(SHEETS[lapId]) : ''}
      ${x.notes && !tovabbiakNyitva ? `<div class="knote" data-act="tovabbiak" title="Jegyzet – kattints a szerkesztéshez">📌 ${esc(x.notes)}</div>` : ''}
      ${tovabbiakNyitva ? `${fejSor}<div class="row"><label>Max HP</label><input type="number" data-f="max" value="${esc(c.hp.max)}" style="width:60px"><label>Temp</label><input type="number" data-f="temp" value="${esc(x.temp)}" style="width:52px"></div>
      ${condSor(x)}${nyilvanosSor(x)}` : ''}
    </div>
    ${lapMod ? '' : statblock(c, x)}
  </div>`;
  if ($('#detail .sb .lvl, #detail .sb .npcvar')) szabalykonyvKell(statblokkFrissit);  // van varázslata: kell a szabálykönyv
}
// csak a statblokk rajzolódik újra (a szabálykönyv betöltése után): a fölötte lévő mezőkbe közben beírt érték megmarad
function statblokkFrissit() {
  const x = byId(selected) || byId(S.enc.active), sb = $('#detail .sb');
  if (x && sb && sb.closest('[data-cid]')?.dataset.cid === x.cid) sb.outerHTML = statblock(x.c, x);
}
// lap módban NPC-nél a hat képesség és a mentők a lapból (TERV-npc-kovetes.md, 5. lépés: a játékostól a DM megkérdezi, az NPC-nél kell); kattintásra próba / mentő
function lapStatSor(s) {
  if (!s) return '';
  const proba = a => typeof Sheet.abilityCheck === 'function' ? Sheet.abilityCheck(s, a) : mod(s.abilities[a]);
  return `<div class="abil lapstat">${ABIL.map(a => `<div><span class="roll hit" data-hit="${esc(sgn(proba(a)))}" data-d20="check:${a}" data-label="${ABIL_FULL[a]} próba" title="${ABIL_FULL[a]} próba"><small>${a.toUpperCase()}</small>${esc(s.abilities[a])} (${esc(sgn(mod(s.abilities[a])))})</span>
    <span class="sv roll hit" data-hit="${esc(sgn(Sheet.saveBonus(s, a)))}" data-d20="save:${a}" data-label="${ABIL_FULL[a]} mentő" title="${ABIL_FULL[a]} mentő">mentő ${esc(sgn(Sheet.saveBonus(s, a)))}${s.saveProf.includes(a) ? ' ●' : ''}</span></div>`).join('')}</div>`;
}
// az oldalpanel részei (a renderDetail rakja össze)
let tovabbiakNyitva = false;  // a ▾ Továbbiak nyitva (amíg az oldal nyitva van)
function condSor(x) {
  return `<div class="row">
        <select id="condSel">${CONDITIONS.map(k => `<option title="${esc(Sheet.condLeiras(k).hu)}">${k}</option>`).join('')}<option value="">egyéni…</option></select>
        <input id="condCustom" placeholder="egyéni" style="width:90px">
        <input id="condRounds" type="number" min="1" placeholder="kör" title="Hány körig tart (üres = amíg le nem veszed)" style="width:52px">
        <button class="small" data-act="addCond">Állapot +</button>
        <label><input type="checkbox" data-f="conc" ${x.conc ? 'checked' : ''}> Koncentráció</label>
      </div>`;
}
const condChips = x => x.cond.length || x.conc || exhSzint(x) || halalMentoi(x) ? `<div class="conds">${halalChip(x)}${x.conc ? koncChip(x) : ''}${x.cond.map((k, i) => condChip(x, k, i)).join('')}${exhChip(x)}</div>` : '';
function nyilvanosSor(x) {
  return `<div class="row">
        <label>Játékosok ezt látják:</label>${alnevSor(x)}
        <label><input type="checkbox" data-f="hiddenP" ${x.hiddenP ? 'checked' : ''}> rejtett</label>
      </div>
      <textarea data-f="notes" rows="2" placeholder="Jegyzet ehhez a harchoz (pl. kinek a célpontja, mit tervez)…">${esc(x.notes)}</textarea>
      <div class="row"><button class="small" data-act="editCombatant">✎ Adatlap szerkesztése</button><button class="small" data-act="saveToLib">📚 Mentés a könyvtárba</button></div>`;
}
