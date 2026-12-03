// Adattár (docs/dontesek/0006): az egyetlen, ami a felhős adatbázist (a DB „portot”) hívja és az útvonalakat ismeri.
// A port a Firebase-modulból jön (index.html alja), a tesztekben a makeFakeDb(); Tar.kapcsol(db) állítja be, null = nincs felhő.
// Az írások a port ígéretét (Promise) adják vissza, hogy a hívó összegyűjthesse (doSave: Promise.all).
// Az adatok formája: szerzodes.js (SZERZODES.md). Ha változik: modul('tar', N) és az index.html-ben a tar.js?v=N és a VART_MODULOK.
'use strict';
window.Tar = (() => {
  const {UT} = Szerzodes;
  let db = null;
  // egy gyűjtemény dokumentumai azonosító szerint
  const gyujtemeny = col => ({
    lista: () => db.list(col),
    ir: (id, d) => db.set(col + '/' + id, d),
    torol: id => db.del(col + '/' + id),
  });

  // a karakter nyilvános része (characters/{id}) a könyvtári lényből; formája: Szerzodes.normPublicChar
  // Játékos karakter: a gazdája mindig látja; „csapat” láthatóságnál a többi játékos is.
  // NPC: csak „csapat” láthatóságnál jelenik meg, a HP pontosan, csak állapotként vagy sehogy (Szerzodes.hpLathato; játékosnál pontos vagy rejtve), az AC ki-be kapcsolható.
  // A titkos rész (statok, jegyzetek, akciók) a dmscreen_library-ben marad, azt csak a DM olvashatja.
  function nyilvanosResz(library) {
    return library.filter(c => c.kind === 'pc' ? c.owner || c.share.vis === 'party' : c.kind === 'npc' && c.share.vis === 'party').map(c => {
      const pc = c.kind === 'pc', cur = c.hp.cur ?? c.hp.max, mod = Szerzodes.hpLathato(c);  // 'hidden': se HP, se állapot
      return {id: c.id, kind: c.kind, owner: pc ? c.owner || '' : '', visibility: c.share.vis, name: c.name, portrait: c.portrait || '',
        level: pc ? c.cr : '', ac: pc || c.share.ac ? c.ac : null,
        hp: mod === 'exact' ? {cur, max: c.hp.max} : null, status: mod === 'label' ? Sheet.hpStatus(cur, c.hp.max) : null};
    });
  }

  if (typeof modul === 'function') modul('tar', 6);
  return {
    kapcsol: port => { db = port || null; },
    kapcsolva: () => !!db,
    // dmscreen/state: {enc, settings}
    allapot: {olvas: () => db.get(UT.allapot), ir: d => db.set(UT.allapot, d)},
    konyvtar: gyujtemeny(UT.konyvtar),
    mentett: gyujtemeny(UT.mentett),
    karakterek: {...gyujtemeny(UT.karakterek), nyilvanosResz},
    jatekosok: {olvas: () => db.get(UT.jatekosok), ir: emails => db.set(UT.jatekosok, {emails})},
    // telefonos karakterlapok: írás mezőnként (mezok, pl. {'hp.cur': 5}) vagy egészben (ir, csak létrehozáskor)
    lapok: {
      lista: () => db.list(UT.lapok),
      ir: (id, lap) => db.set(UT.lap(id), lap),
      mezok: (id, patch) => db.update(UT.lap(id), patch),
      torol: id => db.del(UT.lap(id)),
      figyel: (cb, hiba) => db.watch?.(UT.lapok, cb, hiba) || null,
      // egy lap előzményei (sheets/{id}/hist): a telefon írja, a DM Screen takarít, és a 📱-vel átállítva létrehozott lap kézi változatát menti
      elozmenyek: id => db.list(UT.elozmenyek(id)),
      elozmenyIr: (id, h, doc) => db.set(UT.elozmeny(id, h), doc),
      elozmenyTorol: (id, h) => db.del(UT.elozmeny(id, h)),
    },
    // a csapat közös készlete (party/stash, Sheet.normStash): a telefon írja; a DM Screen csak a mentéshez olvassa, visszaállításkor írja
    keszlet: {olvas: () => db.get(UT.keszlet), ir: d => db.set(UT.keszlet, d)},
    // napi felhős mentések: tartalomjegyzék (dmscreen/backups) + pillanatképek (dmscreen_backup/{nap})
    mentesek: {
      tartalom: () => db.get(UT.mentesek),
      tartalomIr: items => db.set(UT.mentesek, {items}),
      olvas: id => db.get(UT.mentes(id)),
      ir: (id, data) => db.set(UT.mentes(id), {data}),
      torol: id => db.del(UT.mentes(id)),
    },
    // szabálykönyv a játékos appnak (rules/meta + rules/{darab}); a meta íródik utoljára
    szabalyok: {
      meta: () => db.get(UT.szabalyMeta),
      metaIr: meta => db.set(UT.szabalyMeta, meta),
      darabIr: (id, data) => db.set(UT.szabalyDarab(id), {data}),
      darabTorol: id => db.del(UT.szabalyDarab(id)),
      betolt: () => Sheet.loadRulebook(db),
    },
  };
})();
