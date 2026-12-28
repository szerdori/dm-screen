// Események (felület): a gombok nyilvántartása (AKCIOK), kattintásszabályok, módosítás, gépelés, billentyűk és beillesztés kezelése.
// Rétegek: docs/dontesek/0006 – a felület csak a logikát hívja, a Tar-t és a DB-t nem. Ha változik, amire más fájl támaszkodik: modul('akciok', N) és az index.html-ben az akciok.js?v=N és a VART_MODULOK.
'use strict';
modul('akciok', 37);

// ---------- nyilvántartás: data-act="nev" → AKCIOK.nev(el, e) ----------
// Új gomb = új bejegyzés. A kezelő maga rajzol és ment, ha kell.
const dobasMod = e => e.shiftKey ? 'adv' : e.ctrlKey ? 'dis' : '';  // Shift = előny, Ctrl = hátrány
const harcos = el => byId(el.closest('[data-cid]')?.dataset.cid);
// a csempe HP-mezőjének értéke; kiüríti, hogy az alkalmazás utáni rajzolás ne tegye vissza
const hpMezo = el => { const i = el.closest('.tile').querySelector('.hpin'), v = i.value; i.value = ''; return v; };
const harcMod = (el, fn) => { const x = harcos(el); fn(x); koncTores(x); save(); render(); };  // a gomb harcosán változtat, aztán ment és rajzol
const konyvtari = el => { const libEl = el.closest('[data-lib]'); return libEl && S.library.find(c => c.id === libEl.dataset.lib); };
const darab = el => Math.max(1, +(el.closest('.lrow')?.querySelector('.cnt')?.value) || 1);
const fiveTalalat = async el => convert5e(await resolveCopy(structuredClone(fiveResults[+el.closest('[data-five]').dataset.five])));
// lépés a következő/előző harcosra: rajzol, és a soron következő csempe látszódjon
function lep(dir) { if (step(dir)) { render(); aktivCsempeMutat(); } }

const AKCIOK = {
  // harc
  next: () => lep(1),
  prev: () => lep(-1),
  undo: () => { if (visszavon()) render(); },
  rollInit: () => openInitMenu(),
  init: el => { rollInitiative(el.dataset.mode); closeModal(); render(); },
  rollCustom: () => { const v = $('#diceInput').value.trim(); if (v) rollDmg(v, '', v); },
  // flavour text: új mondat ugyanarra a dobásra (ugyanaz a típus, fajta, súlyosság); a naplósor végén cseréli
  flvUj: el => {
    const sor = el.closest('.le'), flv = el.closest('.flv'), i = [...$('#log').children].indexOf(sor);
    if (!flv || !logLines[i]) return;
    const [type, kind, fokozat] = flv.dataset.flv.split('|');
    const uj = leirasHtml({type, kind, fokozat}), hol = logLines[i].html.indexOf('<div class="flv"');
    if (uj && hol >= 0) { logLines[i].html = logLines[i].html.slice(0, hol) + uj; naploRajzol(); }
  },
  select: el => { selected = harcos(el).cid; render(); },
  deselect: () => { selected = null; render(); },
  dmg: el => { const n = Math.abs(parseInt(hpMezo(el))); if (n > 0) harcMod(el, x => damage(x, n)); },
  heal: el => { const n = Math.abs(parseInt(hpMezo(el))); if (n > 0) harcMod(el, x => heal(x, n)); },
  temp: el => {
    const n = parseInt(hpMezo(el));
    if (n >= 0) harcMod(el, x => { x.temp = n; log(`${esc(nameOf(x))}: ${n} temp HP`); });
  },
  toggleConc: el => harcMod(el, x => { x.conc = !x.conc; }),
  toggleDead: el => harcMod(el, x => { x.dead = !x.dead; }),
  toggleSide: el => harcMod(el, x => { x.side = sideOf(x) === 'enemy' ? 'ally' : 'enemy'; }),
  toggleHidden: el => harcMod(el, x => { x.hiddenP = !x.hiddenP; }),
  alnevValt: el => { alnevValt(harcos(el)); render(); },  // minden azonos nevű lényre (alnev.js)
  tileMenu: el => { const cid = harcos(el).cid; csempeMenuNyit(csempeMenu === cid ? null : cid); },
  csempeSorokNyit: el => { const x = harcos(el); if (x) openModal(csempeAblakHtml(x)); },
  csempeSor: el => { const x = harcos(el); if (x) { csempeValaszt(x, el.dataset.k, el.checked); render(); } },
  csempeAlap: el => { const x = harcos(el); if (x) { csempeIr(x); openModal(csempeAblakHtml(x)); render(); } },
  dup: el => { const x = harcos(el); addToEncounter({...x.c, id: x.c.libId || x.c.id}, 1); render(); },
  remove: el => {
    const x = harcos(el);
    if (confirm(`Eltávolítod: ${nameOf(x)}?`)) {
      if (S.enc.active === x.cid) lep(1);
      S.enc.list = S.enc.list.filter(y => y !== x);
      if (S.enc.active === x.cid) S.enc.active = null;
      save(); render();
    }
  },
  // oldalpanel játékosnál: 📱 Lap / 📜 Statblokk (TERV-fejlesztesek-2026-11-21.md, 3. lépés)
  oldalNezet: el => { oldalNezetAllit(el.dataset.v); render(); },
  tovabbiak: () => { tovabbiakNyitva = !tovabbiakNyitva; render(); },  // a ritkább vezérlők
  // állapot: a címke a leírást nyitja (TERV-fejlesztesek-2026-11-21.md, 1. lépés), az eltávolítás az ablak gombjával
  condInfo: el => { const x = harcos(el), h = x && condAblak(x, +el.dataset.i); if (h) openModal(h); },
  // koncentráció-mentő sebzés után
  koncDob: (el, e) => harcMod(el, x => koncMentoDob(x, dobasMod(e))),
  koncSiker: el => harcMod(el, x => koncMentoEredmeny(x, true)),
  koncBukas: el => harcMod(el, x => koncMentoEredmeny(x, false)),
  // ismételt mentő a csempén, Exhaustion szint, a sávok „Állapot:” sora (kondicio.js)
  ismDob: (el, e) => harcMod(el, x => ismeteltDob(x, el.dataset.n, dobasMod(e))),
  ismSiker: el => harcMod(el, x => ismeteltEredmeny(x, el.dataset.n, true)),
  ismBukas: el => harcMod(el, x => ismeteltEredmeny(x, el.dataset.n, false)),
  exhValt: el => { const x = harcos(el); if (!x) return; exhAllit(x, exhSzint(x) + +el.dataset.d); save(); render(); const h = exhAblak(x); if (h) openModal(h); else closeModal(); },
  kondiKi: el => kondiModosit(el, (g, k) => { if (k) k.pipa = !k.pipa; }),
  kondiKap: el => mentoModosit(el, (kor, cel) => { cel.kap = !kondiKapja(kor, cel); }),
  // több harcos egyszerre (kijeloles.js)
  kijelol: el => { kijelolesValt(harcos(el).cid); render(); },
  tomegArany: el => { const cid = el.dataset.cel; if (kijelolt.has(cid)) kijelolt.set(cid, ARANY_KOV[kijelolt.get(cid)]); renderKijeloles(); },
  tomegEllenfelek: () => { order().forEach(x => { if (sideOf(x) === 'enemy' && !x.dead && !kijelolt.has(x.cid)) kijelolt.set(x.cid, 1); }); render(); },
  tomegVege: () => { kijelolt.clear(); render(); },
  tomegSebzes: () => tomegAlkalmaz(false),
  tomegGyogyit: () => tomegAlkalmaz(true),
  // célzás-sáv (celzas-sav.js): a támadás a kijelölt célpontra
  celzasAtvalt: () => { celzasAtvalt(); renderCelzas(); },
  celzasKrit: () => { celzasKrit(); renderCelzas(); },
  celzasElvet: () => { celzasVege(); renderCelzas(); },
  celzasReszKi: el => { celzasReszKi(+el.dataset.i); renderCelzas(); },
  celzasFele: () => { celzasSzoroz(0.5); renderCelzas(); },
  celzasDupla: () => { celzasSzoroz(2); renderCelzas(); },
  celzasAlkalmaz: () => celzasSavAlkalmaz(),
  // mentő-sáv (mentodobas-sav.js): a kijelöltek közös mentője; a data-hol='c' gombok a célzás-sáv mentőjéé
  mentoDobas: (el, e) => mentoModosit(el, (kor, cel) => mentoDob(kor, cel, dobasMod(e))),
  mentoResz: el => mentoModosit(el, mentoAranyValt),
  mentoFele: el => mentoModosit(el, kor => { kor.fele = !kor.fele; }),
  mentoMind: () => { const m = mentoFriss(); if (m) mentoVarok(m).forEach(c => mentoDob(m, c)); mentoSavRajzol(); },
  mentoReszKi: el => { const m = mentoFriss(); if (m) sebzesReszKi(m, +el.dataset.i); renderMentodobas(); },
  mentoElvet: () => { mentoVege(); mentoSavRajzol(); },
  mentoAlkalmaz: () => mentoSavAlkalmaz(),
  tomegAllapot: () => { openModal(condValasztoHtml(kijeloltek().map(x => x.cid))); $('#cvKor').focus(); },
  condClose: () => closeModal(),
  condNyit: el => { openModal(condValasztoHtml([harcos(el).cid])); $('#cvKor').focus(); },
  condFel: el => {
    const name = el.dataset.n || $('#cvEgyeni').value.trim(), kor = parseInt($('#cvKor').value);
    if (!name) { $('#cvEgyeni').focus(); return; }
    const kik = allapotFel(condCelok.map(byId).filter(Boolean), name, kor > 0 ? kor : null);
    closeModal(); if (kik.length) { save(); render(); }
  },
  exhInfo: el => { const x = harcos(el), h = x && exhAblak(x); if (h) openModal(h); },
  condRmAblak: el => {
    const x = harcos(el), i = +el.dataset.i;
    closeModal();
    // közben (pl. a lap szinkronja miatt) változhatott a lista: csak az azonos nevűt veszi le
    if (x && x.cond[i]?.name === el.dataset.name) { x.cond.splice(i, 1); save(); render(); }
  },
  leg: el => { const i = +el.dataset.i; harcMod(el, x => { x.leg = x.leg === i + 1 ? i : i + 1; }); },
  // ⚡ Erőforrások (TERV-npc-kovetes.md, 3. lépés): pötty, Recharge ✓ / ✗, ↺ long rest
  npcRes: el => harcMod(el, x => npcPotty(x, el.dataset.k, +el.dataset.j)),
  npcRech: el => harcMod(el, x => { const r = npcAllas(x).find(y => y.kulcs === el.dataset.k); if (r) npcPotty(x, r.kulcs, 0); }),
  // ✨ Cast a statblokk varázslatsorából (TERV-npc-kovetes.md, 4. lépés): slotos varázslatnál előbb a választó, X/day-nél és koncentrációs at willnél rögtön
  npcCastNyit: el => { const x = harcos(el), id = x ? x.cid + '|' + el.dataset.n : ''; npcCastNyitva = npcCastNyitva === id ? '' : id; render(); },
  npcCast: el => {
    const x = harcos(el), nev = el.dataset.n, r = npcSzabalyVarazslat(nev);
    if (!x) return;
    npcCastNyitva = '';
    if (!npcCast(x, {kulcs: el.dataset.k || '', nev: r?.n || nev, szint: +el.dataset.l || 0, konc: !!r?.k || el.dataset.konc === '1'})) alert('Nincs szabad keret ehhez a varázslathoz.');
    save(); render();
  },
  npcVissza: el => { const x = harcos(el); if (x && confirm(`${nameOf(x)}: minden erőforrás (slot, X/day, Recharge, legendás akció) visszatöltődik (long rest). Mehet?`)) { npcVisszaallit(x); save(); render(); } },
  addCond: el => {
    const name = $('#condSel').value || $('#condCustom').value.trim();
    if (!name) return;
    const rounds = parseInt($('#condRounds').value);
    harcMod(el, x => { if (name.toLowerCase() === 'exhaustion' && harcLapja(x)) exhAllit(x, exhSzint(x) + 1); else x.cond.push({name, rounds: rounds > 0 ? rounds : null}); });
  },
  editCombatant: el => {
    const x = harcos(el);
    // a játékos app beállításai a karakterhez tartoznak, nem a harchoz: a könyvtári lényből jönnek, és oda azonnal vissza is íródnak
    const lib = S.library.find(l => l.id === x.c.libId);
    openEditor(lib ? {...x.c, owner: lib.owner, share: lib.share} : x.c, c => {
      const oldMax = x.c.hp.max;
      c.libId = x.c.libId; x.c = c;
      x.hp = x.hp === oldMax ? c.hp.max : Math.min(x.hp, c.hp.max);
      const l = S.library.find(l => l.id === c.libId);
      if (l && l.kind === c.kind) Object.assign(l, normCreature({...l, owner: c.owner, share: c.share}));
    }, 'Adatlap szerkesztése (csak ebben a harcban)', {share: true, shareNote: 'A játékos app beállításai a karakterhez tartoznak: a könyvtárban is azonnal érvényesek.'});
  },
  saveToLib: el => {
    const x = harcos(el), c = structuredClone(x.c);
    c.id = c.libId && S.library.some(l => l.id === c.libId) ? c.libId : uid();
    // lapos NPC: a könyvtári HP megy a lapra is, ezért egyetlen példánynál a harcbeli marad, több példánynál a könyvtári
    const lib = S.library.find(l => l.id === c.id);
    if (c.kind === 'pc') c.hp.cur = x.hp;
    else if (lib && SHEETS[c.id]) { if (harcPar(c.id)) c.hp.cur = x.hp; else c.hp = {...lib.hp}; }
    const saved = upsertLibrary(c);
    x.c.libId = saved.id;
    log(`📚 ${esc(saved.name)} elmentve a könyvtárba`); save();
  },

  // ablakok megnyitása
  openLib: () => openLib(),
  menu: () => openMenu(),
  // 'dmscreen-player' itt ablaknév (ugyanaz a lap nyílik újra), nem a CSATORNA
  openPlayer: () => { window.open('player.html','dmscreen-player', 'popup,width=1280,height=800'); },
  openCharApp: () => { window.open('karakter.html', '_blank'); },
  diffInfo: () => openDiffInfo(),
  openLoot: () => openLoot(),
  openParty: () => openParty(),

  // portré
  portraitUpload: () => $('#portraitFile').click(),
  portraitClear: () => { setPortrait(''); $('#portraitUrl').value = ''; },

  // Csapat nézet
  partySzintAd: el => { szintlepesAd(el.dataset.pc); rerenderParty(); },
  partySzintVissza: el => { szintlepesVissza(el.dataset.pc); rerenderParty(); },
  partySzintMind: () => { partyMembers().forEach(c => szintlepesAd(c.id)); rerenderParty(); },
  partyRemove: el => { setPartyMember(el.dataset.pc, false); rerenderParty(); },
  partySortReset: () => { partySort.s = {col: null, dir: 1}; rerenderParty(); },
  partyInspiration: el => {
    if (inspirationAd(el.dataset.pc) === '' && regiFajl()) alert('Az oldal egy része régi változatból töltődött be, ezért nem írtam a lapra.\nFrissítsd az oldalt (Ctrl + F5).');
    rerenderParty();
  },
  partySkillInfo: el => { partySkillLeiras = partySkillLeiras === el.dataset.sk ? null : el.dataset.sk; rerenderParty(); },
  libParty: el => { const lib = konyvtari(el); setPartyMember(lib.id, !partyMembers().some(c => c.id === lib.id)); filterLib(); },
  // dobáskérés mindenkitől (skill, próba, mentő); akinek nincs telefonos lapja, annak itt dobunk
  partyGroup: (el, e) => partyKer(partyMembers().map(c => c.id), el.dataset.tipus || 'skill', el.dataset.sk, dobasMod(e)),
  keresVissza: el => { keresVisszavon(el.dataset.id); csapatFrissit(); },
  initTelefon: () => { if (regiFajl()) { alert('Az oldal egy része régi változatból töltődött be, ezért nem küldtem el a kérést.\nFrissítsd az oldalt (Ctrl + F5).'); return; } initTelefonrol(); closeModal(); render(); },
  partyEdit: el => {
    const pcLib = S.library.find(c => c.id === el.dataset.pc);
    if (pcLib) openEditor(pcLib, c => { c.id = pcLib.id; upsertLibrary(c, false); setTimeout(openParty); }, undefined, {share: true});
  },

  // zsákmány
  lootRoll: () => rollLootUi(),
  lootCopy: async el => {
    try { await navigator.clipboard.writeText(lootText(lootResult)); el.textContent = '✓ Kimásolva'; }
    catch { el.textContent = 'A böngésző nem engedte'; }
  },
  lootLog: el => { log('🎁 ' + esc(lootText(lootResult)).replace(/\n/g, '<br>')); el.textContent = '✓ Naplóban'; },

  // lényszerkesztő
  newCreature: () => openEditor(blankCreature(), c => { upsertLibrary(c, false); log(`📚 ${esc(c.name)} létrehozva`); }, 'Új lény', {share: true, uj: true}),
  ujJatekosVissza: () => AKCIOK.newCreature(),
  // véletlen build (TERV-veletlen-build.md): a felhőben lévő szabálykönyvvel (abból számolnak a telefonok is)
  vbNyit: async () => {
    const d = readUjJatekos();
    if (d.owner && !EMAIL_RE.test(d.owner)) { alert('A játékos Google-fiókja nem érvényes e-mail-cím.'); return; }
    const rb = await felhoSzabalyok();
    if (!rb?.classes?.length) { alert('A kész buildhez a felhőben lévő szabálykönyv kell: Menü → 📖 Szabálykönyv → Feltöltés.'); return; }
    openVeletlenBuild(rb, d);
  },
  vbGeneral: () => vbGeneralas(),
  vbVissza: () => {
    const {lap, be} = readVeletlenBuild();
    openUjJatekos(lap.name);
    const fm = $('#njForm'), d = vbAblak.d || {};
    fm.elements.owner.value = lap.owner; fm.elements.vis.value = lap.vis; fm.elements.target.value = be.szint;
    if (Array.isArray(d.methods)) for (const k of Object.keys(NC_MODSZER_HU)) fm.elements['m_' + k].checked = d.methods.includes(k);
    if (d.equip) fm.elements.equip.value = d.equip;
  },
  vbLetrehoz: () => {
    const {lap, be} = readVeletlenBuild(), r = vbAblak.eredmeny;
    if (!r || JSON.stringify(be) !== vbAblak.be) { alert('A beállítások változtak a generálás óta – nyomd meg a 🎲 Újra gombot.'); return; }
    if (lap.owner && !EMAIL_RE.test(lap.owner)) { alert('A játékos Google-fiókja nem érvényes e-mail-cím.'); return; }
    const lib = ujJatekosKesz(lap, r.lap);
    closeModal(); save(); render(); log(`🎲 ${esc(lib.name)}: kész karakter létrehozva (${esc(Sheet.classLabel(SHEETS[lib.id]))})`);
    setTimeout(() => openLib('lib'));
  },
  ujJatekosMent: () => {
    const d = readUjJatekos();
    if (d.owner && !EMAIL_RE.test(d.owner)) { alert('A játékos Google-fiókja nem érvényes e-mail-cím.'); return; }
    if (!d.methods.length) { alert('Legalább egy képesség-módszert hagyj bejelölve.'); return; }
    const lib = ujJatekos(d);
    closeModal(); save(); render(); log(`✨ ${esc(lib.name)}: üres karakter létrehozva${lib.owner ? ', ' + esc(lib.owner) + ' a telefonján állíthatja be' : ''}`);
    setTimeout(() => openLib('lib'));
  },
  edSave: () => {
    const ow = $('#edForm').elements.owner?.value.trim();
    if (ow && $('#edForm').elements.kind.value === 'pc' && !EMAIL_RE.test(ow.toLowerCase())) { alert('A játékos Google-fiókja nem érvényes e-mail-cím.'); return; }
    const regiNev = $('#edForm')._base.name, c = readEditor(), cb = editCb; if (c.name !== regiNev) alnevAtnevez(regiNev, c.name); closeModal(); cb && cb(c); save(); render();
  },
  edCancel: () => closeModal(),

  // könyvtár
  libAdd: el => { const lib = konyvtari(el), n = darab(el); addToEncounter(lib, n); render(); log(`＋ ${n}× ${esc(lib.name)}`); },
  // NPC → Játékos váltás: fromNpc (a 🎁 gombhoz), a statblock felszerelése tárgyként, és kérdés a szinthez illő felszerelésről (TERV-kezdo-felszereles.md).
  // Az NPC-vé tett, majd visszaállított eredeti játékos (van lapja vagy gazdája, és nem NPC-ből lett) nem ilyen: neki semmi nem változik.
  libEdit: el => { const lib = konyvtari(el), volt = lib.kind, npcVolt = lib.fromNpc || (!SHEETS[lib.id] && !lib.owner && !lib.ddbId); openEditor(lib, c => {
    c.id = lib.id;
    const lett = volt === 'npc' && c.kind === 'pc' && npcVolt;
    if (lett) c.fromNpc = true;
    upsertLibrary(c, false);
    if (lett) setTimeout(() => npcbolJatekos(c.id)); else setTimeout(() => openLib('lib'));
  }, undefined, {share: true}); },
  libExport: el => { const lib = konyvtari(el); download(lib.name.replace(/[^\wáéíóöőúüű -]/gi, '') + '.json', SHEETS[lib.id] ? Sheet.exportLap(SHEETS[lib.id]) : lib); },
  libDel: el => {
    const lib = konyvtari(el);
    // játékos karaktert csak a „Delete” beírásával lehet véglegesen törölni
    if (lib.kind === 'pc') {
      const v = prompt(`Véglegesen törlöd: ${lib.name}?\nA karakterlapja, a mentései és a nyilvános része is törlődik. Ez nem vonható vissza, csak a napi felhős biztonsági mentésekből hozható vissza (legfeljebb 14 napig, a karakter mentései nélkül).\n\nA megerősítéshez írd be: Delete`);
      if (v === null) return;
      if (v.trim() !== 'Delete') { alert('Nem „Delete” lett beírva, ezért nem töröltem.'); return; }
    } else if (!confirm(`Törlöd a könyvtárból: ${lib.name}?`)) return;
    if (SHEETS[lib.id]) sheetOps.del.add(lib.id);
    S.library = S.library.filter(c => c !== lib); save(); filterLib();
    log(`🗑 ${esc(lib.name)} törölve`);
  },
  libVisszahoz: el => { const lib = konyvtari(el); if (lapVisszahoz(lib.id)) log(`↩ ${esc(lib.name)} visszahozva`); filterLib(); },
  libSzintAd: el => { szintlepesAd(el.dataset.pc); filterLib(); },
  libSzintVissza: el => { szintlepesVissza(el.dataset.pc); filterLib(); },
  libSheet: el => {
    const lib = konyvtari(el);
    if (SHEETS[lib.id]) window.open('karakter.html#lap/' + lib.id, '_blank');
    else if (confirm(lib.kind === 'npc'
      ? `Karakterlapot hozol létre ${lib.name} (NPC) számára a könyvtári adatokból?\nA lap gazda nélküli: a játékosok nem látják, csak te, a DM Screen oldalpanelén (📱 Lap). Az osztályt, spell slotokat érdemes a lapon ellenőrizni.`
      : `Telefonos karakterlapot hozol létre ${lib.name} számára a könyvtári adatokból?\nEzután a lap a játékosé: amit a telefonján átír, az ide is átjön. Az osztályt, spell slotokat érdemes a lapon ellenőrizni.`)) {
      lapKonyvtarbol(lib).then(auto => { if (auto == null) return; filterLib(); log(`📱 ${esc(lib.name)}: karakterlap létrehozva${auto === true ? ', szabálymotorosan (⚙ átállítva; a kézi változat backupként az Előzményekben)' : auto === 'hiba' ? ' kézi lapként (✋): az átállítás hibát dobott – a lapon az Alapadatok fülön próbálható újra' : ' kézi lapként (✋): a szabálykönyv nem ismeri minden osztályát, vagy nincs feltöltve – a lapon az Alapadatok fülön állítható át'}`); });
    }
  },

  // 🎁 szinthez illő felszerelés (NPC-ből lett játékos, TERV-kezdo-felszereles.md)
  libFelsz: el => openFelszereles(konyvtari(el).id),
  felszArany: () => felszFrissit(t => felszerelesAranyUjra(t)),
  felszUjra: el => felszFrissit(t => felszerelesUjra(t, felszI(el), felszAblak.rb)),
  felszKi: el => felszFrissit(t => ({...t, items: t.items.filter((x, i) => i !== felszI(el))})),
  felszStartKi: el => felszFrissit(t => ({...t, start: t.start.filter((x, i) => i !== felszI(el))})),
  felszMegse: () => { felszAblak = null; closeModal(); },
  felszMent: () => {
    const t = felszAblak?.terv, c = t && S.library.find(x => x.id === t.id);
    if (!c) return;
    const db = felszerelesHozzaad(t, felszAblak.rb);
    felszAblak = null; closeModal(); render(); log(`🎁 ${esc(c.name)}: ${esc(felszerelesSzoveg(t, db))}`);
  },

  // szabálykönyv
  rulebook: () => openRulebook(),
  rbUpdate: async el => { el.disabled = true; await rulebookUpdate(); el.disabled = false; },
  itemAdd: el => {
    const it = itemResults[+el.closest('[data-item]').dataset.item], to = $('#itemTo')?.value, n = darab(el);
    const c = it && to && addItemTo(to, it, n);
    if (c) { el.textContent = '✓ ' + c.name; log(`🗡 ${n}× ${esc(it.n)} → ${esc(c.name)}`); }
  },

  // importálás, sablonok
  downloadSheetTemplate: () => download('karakterlap-sablon.json', Sheet.TEMPLATE),
  showSheetTemplate: () => { $('#jsonIn').value = JSON.stringify(Sheet.TEMPLATE, null, 2); },
  addAllPcs: () => {
    const pcs = S.library.filter(c => c.kind === 'pc' && !lapTorolt(c.id) && lapAllapot(c.id) !== 'keszul' && !S.enc.list.some(x => x.c.libId === c.id));
    pcs.forEach(c => addToEncounter(c, 1)); render();
    log(`＋ ${pcs.length} játékos hozzáadva`); closeModal();
  },
  fiveSearch: () => fiveSearch(),
  fiveAdd: async el => { const c = await fiveTalalat(el), n = darab(el), p = harcPillanat(); addToEncounter(c, n); lepesMent(p, `＋ ${n}× ${c.name}`); render(); log(`＋ ${n}× ${esc(c.name)}`); },
  fiveSave: async el => { upsertLibrary(await fiveTalalat(el)); el.textContent = '✓ Mentve'; },
  ddbPasteImport: () => ddbImportText($('#ddbPaste').value),
  ddbClipboard: async () => {
    try { ddbImportText(await navigator.clipboard.readText()); }
    catch { $('#ddbMsg').innerHTML = '<p class="muted">A böngésző nem engedte olvasni a vágólapot – kattints a mezőbe, és nyomj Ctrl+V-t.</p>'; }
  },
  jsonImport: async () => {
    try {
      const res = await importAny(JSON.parse($('#jsonIn').value));
      $('#jsonMsg').textContent = `✓ ${res.length} lény importálva: ${res.map(c => c.name).join(', ')}`;
    } catch (err) { $('#jsonMsg').textContent = '⚠ ' + err.message; }
  },
  showTemplate: () => { $('#jsonIn').value = JSON.stringify(TEMPLATE, null, 2); },
  downloadTemplate: () => download('dmscreen-sablon.json', TEMPLATE),
  importFile: () => { fileMode = 'creatures'; $('#fileIn').click(); },

  // belépés
  signIn: () => window.DMAuth?.signIn(),
  signOut: () => { closeModal(); window.DMAuth?.signOut(); },
  reload: () => location.reload(),

  // mentett encounterek
  encSave: () => {
    if (!encounterMentese($('#encName').value.trim())) { alert('Üres az encounter, nincs mit menteni.'); return; }
    renderLib();
  },
  encLoad: el => {
    const enc = S.saved[+el.closest('[data-enc]').dataset.enc];
    encounterBetoltese(enc); render();
    log(`⚔ ${esc(enc.name)} betöltve`); closeModal();
  },
  encDel: el => { if (confirm('Törlöd ezt a mentett encountert?')) { S.saved.splice(+el.closest('[data-enc]').dataset.enc, 1); save(); renderLib(); } },

  // menü
  newFight: () => {
    if (S.enc.list.some(x => x.c.kind !== 'pc') && !confirm('Új harc? Az ellenfelek és NPC-k lekerülnek, a játékosok maradnak. (A ↩ Visszavonás visszahozza.)')) return;
    if (!ujHarcKerdes()) { ujHarc(false); closeModal(); render(); return; }
    openModal(`<h2>Új harc</h2><p>Valamelyik játékoson varázshatás vagy koncentráció van. Mi legyen vele?</p>
      <div class="rows">
        <div class="lrow"><span class="nm">Csak az állapotok (pl. Prone, Poisoned) kerülnek le; a varázslatok hatása és a koncentráció marad</span><button class="primary" data-act="ujHarcMarad">Varázshatások maradnak</button></div>
        <div class="lrow"><span class="nm">Minden állapot, varázshatás és koncentráció lekerül</span><button data-act="ujHarcTorol">Minden törlése</button></div>
      </div>
      <div class="toolbar"><button data-act="edCancel">Mégse</button></div>`);
  },
  ujHarcMarad: () => { ujHarc(true); closeModal(); render(); },
  ujHarcTorol: () => { ujHarc(false); closeModal(); render(); },
  clearAll: () => {
    if (confirm('Mindenkit eltávolítasz az encounterből?')) { S.enc = {list: [], round: 1, active: null}; selected = null; closeModal(); save(); render(); }
  },
  exportAll: () => {
    S.settings.lastExport = localDate();
    // a közös készlet a felhőből jön (felhő nélkül nincs, ilyenkor a letöltés azonnali)
    const ment = stash => download(`dmscreen-mentes-${localDate()}.json`, {...S, sheets: sheetList(), ...(stash ? {stash} : {})});
    if (felhoben()) keszletMentesbe().then(ment); else ment();
    save(); render();
    if ($('#backupNag')) openMenu();  // az emlékeztető a nyitott Menüből is eltűnik
  },
  importAll: () => { fileMode = 'all'; $('#fileIn').click(); },

  // biztonsági mentések
  openBackups: () => openBackups(),
  backupNow: async () => {
    try { if (await addBackup(timeStamp() + '-kezi', 'kézi mentés')) log('💾 Biztonsági mentés elkészült a felhőben'); }
    catch (err) { backupWarn = 'Nem sikerült a mentés (' + (err.code || err.message) + ').'; }
    openBackups();
  },
  backupRestore: async el => {
    const id = el.closest('[data-backup]').dataset.backup;
    if (!confirm('Visszaállítod ezt a mentést? A mostani állapotról előbb automatikusan mentés készül.')) return;
    try { await restoreBackup(id); render(); closeModal(); log('↺ Biztonsági mentés visszaállítva'); }
    catch (err) { alert('A visszaállítás nem sikerült: ' + (err.code || err.message)); }
  },
};

// ---------- kattintásszabályok: a dobások és fülek, nem gombok ----------
// A data-act gombok előtt, ebben a sorrendben nézzük; az első illeszkedő dönt (egy gomb belsejében lévő dobás is csak dob).
const KATTINTASOK = [
  // Csapat nézet: dobáskérés egy játékostól (skill-cella, próba / mentő); akinek nincs telefonos lapja, annak itt dobunk
  ['td.sk, .kr', (sk, e) => { partyKer([sk.dataset.pc], sk.dataset.tipus || 'skill', sk.dataset.sk, dobasMod(e)); }],
  ['th.sortable', th => { setPartySort(th.dataset.sort, /^\d+$/.test(th.dataset.col) ? +th.dataset.col : th.dataset.col); rerenderParty(); }],
  // dobások
  ['.roll', (r, e) => {
    const cidEl = r.closest('[data-cid]');
    const x = cidEl ? byId(cidEl.dataset.cid) : null;
    const who = x ? nameOf(x) : '';
    const label = r.closest('[data-label]')?.dataset.label || r.dataset.label || '';
    if (r.dataset.hit) {
      const d20 = r.dataset.d20 || 'atk', dobas = rollHit(r.dataset.hit, who, label || 'Támadás', dobasMod(e), harcFx(x, d20));
      if (x && d20 === 'atk') celzasIndit(x, dobas, r);
    } else if (r.dataset.mento) {
      if (!x || !mentoIndit(x, r, dobasMod(e))) return;  // célpont nélkül a Recharge sem fogy el
    } else if (r.dataset.roll) {
      // a lap fegyverhatásai (Rage, Hunter's Mark…) csak a támadás első sebzéskockájához járnak, mint a telefon egyetlen sebzésgombjánál (a célzás-sávban: data-hatas)
      const elso = r.dataset.hatas != null ? r.dataset.hatas === '1'
        : !r.classList.contains('plusz') && !r.closest('[data-varazs]') && r.closest('[data-label]')?.querySelector('[data-roll]') === r;
      const cel = celzasEgyezik(x?.cid, label, r.dataset.type), m = mentoEgyezik(x?.cid, label, r.dataset.roll, r.dataset.type);
      const dobas = rollDmg(r.dataset.roll, who, label || 'Dobás', e.shiftKey || !!(cel?.talalt && cel.krit && !sebzesMentos(cel, r.dataset.roll, r.dataset.type || '')), r.dataset.type === '-' ? null : {type: r.dataset.type || '', kind: r.closest('[data-kind]')?.dataset.kind || ''},
        elso ? harcSebzes(x, label) : null);
      if (cel?.talalt) { celzasResz(r.dataset.roll, r.dataset.type || '', dobas.total); renderCelzas(); }
      else if (m) { sebzesResz(m, r.dataset.roll, r.dataset.type || '', dobas.total); renderMentodobas(); }
    } else if (r.dataset.rech) {
      const d = rnd(6), ok = d >= +r.dataset.rech;
      log(`<span class="who">${esc(who)}</span> ${esc(label || 'Recharge')}: d6 = <b>${d}</b> — ${ok ? 'feltöltődött ✓' : 'nem töltődött'}`, ok ? 'crit' : '');
      if (ok && x && r.dataset.k && x.used?.[r.dataset.k]) { npcPotty(x, r.dataset.k, 0); save(); render(); }  // a követett Recharge kész (TERV-npc-kovetes.md)
    }
    // a Recharge-es akció támadása / sebzése: elhasználtra vált (TERV-npc-kovetes.md, 3. lépés)
    if (x && (r.dataset.hit || r.dataset.roll || r.dataset.mento) && x.c.kind !== 'pc' && npcRechHasznalat(x, label)) { save(); render(); }
  }],
  ['[data-check],[data-save]', (chk, e) => {
    const x = byId(chk.closest('[data-cid]')?.dataset.cid); if (!x) return;
    const sv = e.target.closest('[data-save]');
    if (sv) rollHit(sgn(+x.c.saves[sv.dataset.save]), nameOf(x), ABIL_FULL[sv.dataset.save] + ' mentő', dobasMod(e), harcFx(x, 'save:' + sv.dataset.save));
    else { const a = chk.dataset.check; rollHit(sgn(harcProba(x, a)), nameOf(x), ABIL_FULL[a] + ' próba', dobasMod(e), harcFx(x, 'check:' + a)); }
  }],
  ['[data-die]', d => { rollDmg(d.dataset.die, '', d.dataset.die.replace('1', '')); }],
  ['[data-tab]', f => { libTab = f.dataset.tab; renderLib(); }],
];

// ---------- események ----------
// a gombok és mezők eseményei (document szinten, data-act / data-* alapján); induláskor kapcsoljuk fel.
function akciokEsemenyek() {
  // a statblokk csíkjai (harcter.js, csik): a csík gombja / dobása nem nyitja-csukja a csíkot; a nyitott csík a rajzolás után is nyitva marad
  document.addEventListener('toggle', csikNyitasValt, true);
  document.addEventListener('click', kattintas);
  document.addEventListener('change', e => visszavonhato(e, mezoValtozott));
  document.addEventListener('input', gepeles);
  document.addEventListener('keydown', e => !e.key || e.key.length === 1 && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) ? billentyu(e) : visszavonhato(e, billentyu));
  document.addEventListener('paste', ddbBeillesztes);
}
// a kezelő előtti és utáni harcállást összeveti: ha változott, a lépés visszavonható (visszavonas.js), és a gomb frissül
function visszavonhato(e, fn, cimke = e.target.title || '') {
  const elotte = harcPillanat(), n = visszaLepesek().length, r = fn(e);
  if (visszaLepesek().length >= n) lepesMent(elotte, cimke.split(/[–(]/)[0].trim());  // a visszavonás maga nem lépés
  renderVissza();
  return r;
}
function csikNyitasValt(e) {
  const d = e.target; if (!d.matches?.('details[data-nyit]')) return;
  if (d.open) csikNyitva.add(d.dataset.nyit); else csikNyitva.delete(d.dataset.nyit);
}
async function kattintas(e) {
  const t = e.target;
  const sum = t.closest('summary');
  if (sum && t !== sum && t.closest('button, .roll, .pip, .rechallas, input, select') && sum.contains(t.closest('button, .roll, .pip, .rechallas, input, select'))) e.preventDefault();
  if (csempeMenu && !t.closest('[data-act="tileMenu"]')) csempeMenuNyit(null);
  for (const [valaszto, fn] of KATTINTASOK) {
    const el = t.closest(valaszto);
    if (el) { visszavonhato(e, () => fn(el, e)); return; }
  }
  const el = t.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act;
  if (Object.hasOwn(AKCIOK, act)) await visszavonhato(e, () => AKCIOK[act](el, e), el.title || el.textContent);
}
function mezoValtozott(e) {
  const t = e.target;
  if (t.dataset.setting) { S.settings[t.dataset.setting] = t.type === 'checkbox' ? t.checked : t.value; save(); return; }
  if (t.id === 'felszMagia') { if (felszAblak && MAGIA.includes(t.value)) { felszAblak.terv = felszerelesTerv(felszAblak.terv.id, felszAblak.rb, t.value); renderFelszereles(); } return; }
  if (t.dataset.src) {
    const s = new Set(S.settings.sources);
    t.checked ? s.add(t.dataset.src) : s.delete(t.dataset.src);
    S.settings.sources = [...s]; save(); return;
  }
  if (t.id === 'libKind') { filterLib(); return; }
  if (t.matches('.kondiIdo, .kondiKonc, .kondiMento, .kondiUj')) { kondiMezo(t); return; }
  if (t.id === 'partyAddSel') { if (t.value) { setPartyMember(t.value, true); rerenderParty(); } return; }
  const x = byId(t.closest('[data-cid]')?.dataset.cid);
  if (!x) return;
  if (t.classList.contains('init')) { x.init = t.value === '' ? null : +t.value; save(); render(); return; }
  const f = t.dataset.f;
  if (!f || f === 'notes') return;
  if (f === 'alnev') { alnevIr(x, t.value); render(); return; }
  if (f === 'conc') x.conc = t.checked;
  else if (f === 'init') x.init = t.value === '' ? null : +t.value;
  else if (f === 'hp') { x.hp = Math.max(0, +t.value || 0); x.dead = x.hp === 0 && x.c.kind !== 'pc'; }
  else if (f === 'max') { x.c.hp.max = Math.max(1, +t.value || 1); harcMezoLapra(x, 'max'); }
  else if (f === 'temp') x.temp = Math.max(0, +t.value || 0);
  else if (f === 'ac') { x.c.ac = +t.value || 0; harcMezoLapra(x, 'ac'); }
  else if (f === 'side') x.side = t.value;
  else if (f === 'hiddenP') x.hiddenP = t.checked;
  if (f === 'hp' || f === 'conc') koncTores(x);
  save(); render();
}
function gepeles(e) {
  const t = e.target;
  if (t.id === 'libSearch') filterLib();
  if (t.id === 'itemQ') filterItems();
  if (t.id === 'partySearch') filterPartyItems(t.value);
  if (t.id === 'celzasHp') { celzasBeir(t.value); if (celzas) t.dataset.osszeg = String(celzasOsszeg()); }
  if (t.matches('.mentoTotal, .mentoDc')) mentoGepel(t);
  if (t.id === 'mentoHp') { sebzesBeir(mentoFriss(), t.value); if (mentodobas) t.dataset.osszeg = String(sebzesOsszeg(mentodobas)); }
  if (t.dataset.f === 'notes') { const x = byId(t.closest('[data-cid]')?.dataset.cid); if (x) { x.notes = t.value; save(); } }
}
function billentyu(e) {
  const t = e.target;
  if (e.key === 'Escape') { if (csempeMenu) csempeMenuNyit(null); else if (!$('#modal').hidden) closeModal(); else if (celzasFriss()) { celzasVege(); renderCelzas(); } else if (mentoFriss()) { mentoVege(); mentoSavRajzol(); } else if (kijelolt.size) { kijelolt.clear(); render(); } else if (selected) { selected = null; render(); } return; }
  if (t.classList?.contains('hpin') && e.key === 'Enter') {
    const x = byId(t.closest('[data-cid]').dataset.cid), n = parseInt(t.value);
    t.value = '';
    if (n > 0) damage(x, n); else if (n < 0) { heal(x, -n); koncTores(x); }
    if (n) { save(); render(); }
    return;
  }
  if (t.id === 'tomegHp' && e.key === 'Enter') { tomegAlkalmaz(false); return; }
  if (t.id === 'celzasHp' && e.key === 'Enter') { celzasSavAlkalmaz(); return; }
  if (t.id === 'mentoHp' && e.key === 'Enter') { mentoSavAlkalmaz(); return; }
  if (t.id === 'cvEgyeni' && e.key === 'Enter') { AKCIOK.condFel($('#modalBox [data-act="condFel"][data-n=""]')); return; }
  if (t.id === 'diceInput' && e.key === 'Enter') { const v = t.value.trim(); if (v) rollDmg(v, '', v); return; }
  if (t.id === 'fiveQ' && e.key === 'Enter') { fiveSearch(); return; }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || !$('#modal').hidden) return;
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); AKCIOK.undo(); return; }
  if (e.key === 'n' || e.key === 'N' || e.key === ' ') { e.preventDefault(); lep(1); }
  else if (e.key === 'p' || e.key === 'P') { e.preventDefault(); lep(-1); }
}
// beillesztéskor magától importál
function ddbBeillesztes(e) {
  if (e.target.id !== 'ddbPaste') return;
  const t = e.clipboardData?.getData('text');
  if (t && t.trim().startsWith('{')) { e.preventDefault(); ddbImportText(t); }
}

// Előnézet (mentes.js): amíg a friss adat meg nem jön, a képernyő csak nézhető. A window elfogó szakaszában, minden más figyelő előtt fut; görgetni és frissíteni (F5) lehet.
function elonezetZar(e) {
  if (!elonezet) return;
  e.stopImmediatePropagation();
  // a Tab is tiltott: mezőbe se lehessen lépni, a beírt érték átkerülne a friss csempére
  if (e.type !== 'keydown' || ['Tab', 'Enter', 'Backspace', 'Delete'].includes(e.key) || (e.key?.length === 1 && !e.ctrlKey && !e.metaKey)) e.preventDefault();
}
function elonezetEsemenyek() {
  for (const t of ['click', 'mousedown', 'keydown', 'input', 'change', 'paste', 'drop']) window.addEventListener(t, elonezetZar, true);
}
