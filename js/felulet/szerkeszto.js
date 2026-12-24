// Lényszerkesztő (felület): a szerkesztő ablak, a megosztási mezők és a portré.
// Rétegek: docs/dontesek/0006 – a felület csak a logikát hívja, a Tar-t és a DB-t nem. Ha változik, amire más fájl támaszkodik: modul('szerkeszto', N) és az index.html-ben a szerkeszto.js?v=N és a VART_MODULOK.
'use strict';
modul('szerkeszto', 8);

// ---------- portré ----------
function setPortrait(v) {
  $('#edForm').elements.portrait.value = v;
  const pv = $('#portraitPv');
  pv.src = v; pv.style.visibility = v ? 'visible' : 'hidden';
}
// a szerkesztő eseményei: portré feltöltése (kicsinyítve) vagy címe, és a fajta váltása; induláskor kapcsoljuk fel
function szerkesztoEsemenyek() {
  // feltöltött kép kicsinyítése 256 px-re, hogy ne hízzon meg a mentés
  document.addEventListener('change', e => {
    if (e.target.id !== 'portraitFile' || !e.target.files[0]) return;
    const img = new Image();
    img.onload = () => {
      const s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
      const k = Math.max(s / img.width, s / img.height), w = img.width * k, h = img.height * k;
      cv.getContext('2d').drawImage(img, (s - w) / 2, (s - h) / 2, w, h);
      setPortrait(cv.toDataURL('image/jpeg', 0.85));
      $('#portraitUrl').value = ''; $('#portraitUrl').placeholder = '(feltöltött kép)';
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(e.target.files[0]);
  });
  document.addEventListener('input', e => { if (e.target.id === 'portraitUrl') setPortrait(e.target.value.trim()); });
  document.addEventListener('change', e => {
    if (e.target.name !== 'kind' || !e.target.closest('#edForm')) return;
    // új lénynél a „Játékos” típus: üres, szabálymotoros karakter jön létre (rövid űrlap)
    if ($('#edForm')._uj && e.target.value === 'pc') { const nev = $('#edForm').elements.name.value; openUjJatekos(nev === blankCreature().name ? '' : nev); return; }
    syncShareBox();
  });
}

// új játékos: rövid űrlap a teljes szerkesztő helyett (üres lap jön létre, a többit a tulajdonos állítja be a varázslóval)
const NC_MODSZER_HU = {array: 'Standard array', buy: 'Point buy', roll: 'Dobott (4d6)', manual: 'Kézi'};
function openUjJatekos(nev = '') {
  openModal(`<h2>Új játékos</h2>
    <form id="njForm" class="form" onsubmit="return false">
      <label class="w2">Név <span class="hint">– üresen is hagyhatod, a játékos beírja</span><input name="name" value="${esc(nev)}"></label>
      <label class="w2">A játékos Google-fiókja (e-mail) <span class="hint">– később is megadható</span><input type="email" name="owner" placeholder="pl. jatekos@gmail.com"></label>
      <label>Ki láthatja<select name="vis"><option value="party">az egész csapat</option><option value="dm">csak a DM</option></select></label>
      <label>Kezdőszint<input type="number" name="target" min="1" max="20" value="1"></label>
      <div class="w4"><b>Képesség-módszerek</b><br>${Object.entries(NC_MODSZER_HU).map(([k, l]) => `<label style="display:inline-flex;gap:4px;margin-right:12px"><input type="checkbox" name="m_${k}" checked>${esc(l)}</label>`).join('')}</div>
      <label class="w2">Kezdő felszerelés<select name="equip"><option value="any">a játékos dönti el: csomag vagy arany</option><option value="pack">csak a kezdő csomag (osztály + háttér)</option><option value="gold">csak arany (az osztály kezdőaranyából vásárol)</option></select></label>
      <p class="hint w4">Üres, szabálymotoros karakterlap jön létre. A gazdája a telefonján egy varázslóval állítja be: faj, osztály, képességek, háttér, választások, varázslatok. Utolsó lépésként a kezdő felszerelést választja (a PHB szerint), vagy arany helyett vásárol. 1. szint fölött utána a szintlépés-varázsló visz tovább a kezdőszintig. Ha kész karaktert szeretnél (pl. NPC-társnak vagy később csatlakozó játékosnak), a 🎲 Kész build gombbal a program tölti ki.</p>
    </form>
    <div class="toolbar" style="margin-top:12px"><button class="primary" data-act="ujJatekosMent">Létrehozás</button><button data-act="vbNyit" title="A program kitölti: faj, osztály, képességek, választások, varázslatok, felszerelés – amit megadsz, az marad">🎲 Kész build</button><button data-act="ujJatekosVissza">Másik típus</button><button data-act="edCancel">Mégse</button></div>`);
}
function readUjJatekos() {
  const fm = $('#njForm'), v = n => fm.elements[n].value;
  return {name: v('name'), owner: v('owner').trim().toLowerCase(), vis: v('vis'), target: Math.max(1, Math.min(20, Math.floor(+v('target')) || 1)), methods: Object.keys(NC_MODSZER_HU).filter(k => fm.elements['m_' + k].checked), equip: v('equip')};
}

// ---------- szerkesztő ablak ----------
let editCb = null;
// a játékos app beállításai csak könyvtárbeli lénynél (share: true) látszanak; a típustól függ, mi jelenik meg.
// NPC-nél a „Ki láthatja” és az „AC a játékosoknak” hatástalan (a telefonos app NPC-t nem listáz): rejtve maradnak, a tárolt értékük mentéskor megmarad
function shareFieldsHtml(c, note = '') {
  const sh = c.share || {vis: 'dm', hp: 'label', ac: false};
  const opt = (v, l, cur) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`;
  return `<div class="w4 form" id="shareBox" style="border:1px solid var(--line);border-radius:6px;padding:8px">
      <div class="w4"><b data-for="pc">📱 Játékos app</b><b data-for="npc">📺 Initiative tracker</b> <span class="hint" data-for="pc">– mi látszik a játékosok telefonján</span><span class="hint" data-for="npc">– mi látszik ebből az NPC-ből a játékosok felé fordított képernyőn</span></div>
      <label class="w2" data-for="pc">A játékos Google-fiókja (e-mail)<input type="email" name="owner" value="${esc(c.owner || '')}" placeholder="pl. jatekos@gmail.com"></label>
      <label data-for="pc">Ki láthatja<select name="shareVis">${opt('party', 'az egész csapat', sh.vis)}${opt('dm', 'csak a DM', sh.vis)}</select></label>
      <label data-for="npc">HP a játékosoknak<select name="shareHp">${opt('exact', 'pontos érték', sh.hp)}${opt('label', 'csak állapot (Sérült…)', sh.hp)}${opt('hidden', 'rejtve', sh.hp)}</select></label>
      <label data-for="pc">HP a többieknek<select name="shareHpPc">${opt('exact', 'pontos érték', sh.hp === 'hidden' ? 'hidden' : 'exact')}${opt('hidden', 'rejtve', sh.hp === 'hidden' ? 'hidden' : 'exact')}</select></label>
      <label hidden>AC a játékosoknak<select name="shareAc">${opt('1', 'látszik', sh.ac ? '1' : '0')}${opt('0', 'rejtve', sh.ac ? '1' : '0')}</select></label>
      <p class="hint w4" data-for="pc">A játékos a saját karakterét mindig látja (a saját HP-ját a lapján akkor is, ha rejtve van). „Csak a DM” esetén a többi játékos nem látja. A HP-beállítás az Initiative trackerre is szól.</p>
      <p class="hint w4" data-for="npc">A statok, akciók és jegyzetek sosem látszanak. A HP-beállítás az Initiative trackerre szól.</p>
      ${!c.libId && c.owner && SHEETS[c.id] ? `<p class="hint w4" data-for="npc" style="border:1px solid var(--accent);border-radius:6px;padding:6px 8px">📱 ${esc(c.owner)} telefonos lapja megmarad, de amíg NPC, a játékos nem látja és nem szerkeszti. Játékosra visszaállítva ugyanúgy látja és szerkesztheti (a szint, a választások, a varázslatok és a tárgyak megmaradnak).</p>` : ''}
      ${note ? `<p class="hint w4">${esc(note)}</p>` : ''}
    </div>`;
}
function syncShareBox() {
  const fm = $('#edForm'), box = fm && fm.querySelector('#shareBox'); if (!box) return;
  const k = fm.elements.kind.value;
  box.hidden = k === 'monster';
  box.querySelectorAll('[data-for]').forEach(el => el.hidden = el.dataset.for !== k);
}
function openEditor(creature, cb, title = 'Lény szerkesztése', opts = {}) {
  const c = normCreature(structuredClone(creature));
  editCb = cb;
  const f = (k, l, cls = '', type = 'text') => `<label class="${cls}">${l}<input type="${type}" name="${k}" value="${esc(c[k] ?? '')}"></label>`;
  openModal(`<h2>${esc(title)}</h2>
    <form id="edForm" class="form" onsubmit="return false">
      ${c.kind === 'pc' && SHEETS[c.libId || c.id] ? `<p class="hint w4" style="border:1px solid var(--accent);border-radius:6px;padding:6px 8px">📱 Ennek a karakternek telefonos karakterlapja van, az adatai onnan jönnek.
        ${c.libId ? 'Az itteni (csak erre a harcra szóló) módosítás a lap következő változásakor felülíródik; a HP-t a harc csempéjén állítsd, az visszaíródik a lapra.'
          : 'A név, AC, HP, képességértékek, felszerelés, pénz és a gazda módosítása visszaíródik a lapra; a többi (skillek, mentők, akciók, jellemzők) a lapról számolódik, azt a karakterlapon írd át.'}</p>` : ''}
      ${f('name', 'Név', 'w2')}
      <label>Típus<select name="kind">${Object.entries(KIND_HU).map(([k, l]) => `<option value="${k}" ${c.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${f('cr', 'CR / szint')}
      ${f('size', 'Méret')}${f('type', 'Fajta (type)')}${f('alignment', 'Alignment')}${f('source', 'Forrás')}
      ${f('ac', 'AC', '', 'number')}${f('acNote', 'AC megjegyzés')}
      <label>HP max<input type="number" name="hpMax" value="${esc(c.hp.max)}"></label>
      <label>HP formula<input name="hpFormula" value="${esc(c.hp.formula)}" placeholder="pl. 8d8+16"></label>
      ${f('speed', 'Speed', 'w2')}
      <label>Initiative bónusz<input name="initBonus" value="${c.initBonus ?? ''}" placeholder="üres = DEX"></label>
      ${f('legendaryCount', 'Legendás akció / kör', '', 'number')}
      <div class="w4" style="display:flex;gap:10px;align-items:center">
        <img class="pv" id="portraitPv" src="${esc(c.portrait || '')}" alt="" ${c.portrait ? '' : 'style="visibility:hidden"'}>
        <label style="flex:1">Portré – kép linkje, vagy tölts fel egy képet a gépedről
          <input id="portraitUrl" value="${c.portrait?.startsWith('data:') ? '' : esc(c.portrait || '')}" placeholder="${c.portrait?.startsWith('data:') ? '(feltöltött kép)' : 'https://…'}"></label>
        <input type="hidden" name="portrait" value="${esc(c.portrait || '')}">
        <button type="button" data-act="portraitUpload">Kép feltöltése…</button>
        <button type="button" data-act="portraitClear">Törlés</button>
        <input type="file" id="portraitFile" accept="image/*" hidden>
      </div>
      <div class="w4" style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px">${ABIL.map(a => `<label>${a.toUpperCase()}<input type="number" name="ab_${a}" value="${esc(c.abilities[a])}"></label>`).join('')}</div>
      <label class="w2">Mentők (pl. dex +5, wis +3)<input name="saves" value="${esc(ABIL.filter(a => c.saves[a] != null).map(a => a + ' ' + sgn(+c.saves[a])).join(', '))}"></label>
      ${f('skills', 'Skills', 'w2')}${f('senses', 'Senses', 'w2')}${f('languages', 'Languages', 'w2')}
      ${f('resist', 'Resistances', 'w2')}${f('immune', 'Immunities', 'w2')}${f('vuln', 'Vulnerabilities', 'w2')}${f('condImmune', 'Condition immunities', 'w2')}
      ${SECTIONS.map(k => `<label class="w4">${SECTION_HU[k]} <span class="hint">– elemenként: „Név. Szöveg”, az elemek között üres sor</span><textarea name="sec_${k}" rows="${k === 'actions' ? 7 : 3}">${esc(sectionToText(c[k]))}</textarea></label>`).join('')}
      <label class="w4">Követendő <span class="hint">– ami nem fér a statblokk szabványába: soronként egy tétel; a sor végi szám a darab (pl. „Lélekkő töltései: 3”, „Árnyugrás (2/day)”, „Gyógyító kő 1/rest”) – ezek pöttyöt kapnak a harcban; szám nélkül emlékeztető (pl. „50 HP alatt: második fázis”); csak NPC-nél és szörnynél</span><textarea name="kovetendo" rows="2">${esc(c.kovetendo || '')}</textarea></label>
      <label class="w4">Jegyzet<textarea name="notes" rows="2">${esc(c.notes)}</textarea></label>
      <label class="w4">Felszerelés <span class="hint">– soronként egy tárgy, pl. „3× Fáklya” vagy „Kötél [Backpack]”${c.importedAt ? '; D&D Beyond-os játékosnál az újraimportálás felülírja' : ''}</span><textarea name="inventory" rows="4">${esc(inventoryToText(c.inventory))}</textarea></label>
      <div class="w4" style="display:grid;grid-template-columns:repeat(5,1fr) 3fr;gap:8px">${COINS.map(k => `<label>${k}<input type="number" min="0" name="cur_${k}" value="${esc(c.currency[k])}"></label>`).join('')}
        <label>Eszköz-, hangszer-jártasságok<input name="tools" value="${esc(c.tools)}"></label></div>
      ${opts.share ? shareFieldsHtml(c, opts.shareNote) : ''}
    </form>
    <div class="toolbar" style="margin-top:12px"><button class="primary" data-act="edSave">Mentés</button><button data-act="edCancel">Mégse</button></div>`);
  $('#edForm')._base = c; $('#edForm')._uj = !!opts.uj;
  syncShareBox();
}
function readEditor() {
  const fm = $('#edForm'), c = fm._base, v = n => fm.elements[n].value;
  for (const k of ['name', 'kind', 'cr', 'size', 'type', 'alignment', 'source', 'acNote', 'speed', 'skills', 'senses', 'languages', 'resist', 'immune', 'vuln', 'condImmune', 'notes', 'kovetendo']) c[k] = v(k);
  c.ac = +v('ac') || 10;
  c.hp = {...c.hp, max: +v('hpMax') || 1, formula: v('hpFormula')};
  c.initBonus = v('initBonus').trim() === '' ? null : parseInt(v('initBonus'));
  c.legendaryCount = +v('legendaryCount') || 0;
  c.portrait = v('portrait');
  c.inventory = textToInventory(v('inventory'), c.inventory);
  c.currency = {}; COINS.forEach(k => c.currency[k] = Math.max(0, +v('cur_' + k) || 0));
  c.tools = v('tools');
  ABIL.forEach(a => c.abilities[a] = +v('ab_' + a) || 10);
  c.saves = {};
  for (const m of v('saves').matchAll(/(str|dex|con|int|wis|cha)\w*\s*([+\-−]?\s*\d+)/gi)) c.saves[m[1].toLowerCase()] = parseInt(m[2].replace(/[−\s]/g, s => s === '−' ? '-' : ''));
  SECTIONS.forEach(k => c[k] = textToSection(v('sec_' + k)));
  if (fm.elements.shareVis) {
    c.owner = v('owner');
    c.share = {vis: v('shareVis'), hp: v('kind') === 'pc' ? v('shareHpPc') : v('shareHp'), ac: v('shareAc') === '1'};
  }
  return normCreature(c);
}
