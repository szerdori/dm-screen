// Mentődobásos sebzés (logika, DOM nélkül): a kijelölt célpontok mentője egy DC ellen, célpontonként teljes / fele / semmi; a DM vagy a játékos telefonja dob,
// az első eredmény számít. A támadáshoz kötött mentő (pl. harapás mérge) a célzásé (celzas.js), ugyanezekkel a függvényekkel. Csak a memóriában van, az S-be nem kerül;
// a HP csak az Alkalmazra változik. Rétegek: docs/dontesek/0006. Ha változik, amire más fájl támaszkodik: modul('mentodobas', N) és az index.html-ben a mentodobas.js?v=N és a VART_MODULOK.
'use strict';
modul('mentodobas', 2);

// ---------- a mentő a leírásból ----------
const MENTO_AB = '(Str(?:ength)?|Dex(?:terity)?|Con(?:stitution)?|Int(?:elligence)?|Wis(?:dom)?|Cha(?:risma)?)';
const MENTO_RE = new RegExp(`\\bDC[\\s:]*(\\d+)\\s+${MENTO_AB}[\\s-]+(?:sav(?:e|ing throw)(?!s)|ment)`, 'i');
const MENTO_RE2 = new RegExp(`\\b${MENTO_AB}[\\s-]+(?:sav(?:e|ing throw)(?!s)|ment[őo])[^.\\d]{0,12}\\bDC[\\s:]*(\\d+)`, 'i');
// „DC 11 Constitution saving throw”, „Constitution Saving Throw: DC 11”, „DC 11 CON mentő” → {ab, dc, hol: a szövegbeli hely}; nincs benne: null
function mentoSzovegbol(tx) {
  const t = String(tx || ''), a = MENTO_RE.exec(t), b = MENTO_RE2.exec(t), m = a && b ? (a.index <= b.index ? a : b) : a || b;
  if (!m) return null;
  const [ab, dc] = m === a ? [m[2], m[1]] : [m[1], m[2]];
  return {ab: ab.slice(0, 3).toLowerCase(), dc: +dc, hol: m.index};
}
// sikeres mentőnél fele sebzés jár-e a leírás szerint
const FELE_RE = /half as much|\bhalf (?:of )?(?:the |that |this )?(?:\w+ )?damage|(?:\bsav(?:e|ing throw)|success\w*)[^.]{0,25}\bhalf\b(?! speed)|\bhalf\b[^.]{0,20}\b(?:save|success)|(?:^|[^\p{L}])(?:fele(?:annyi)?|felét)(?!\p{L})/iu;
const mentoFeles = tx => FELE_RE.test(String(tx || ''));

// ---------- egy mentőkör: {ab, dc, fele, celok: [{cid, total, forras, arany}], keres} ----------
// total: null = még nincs, szám, vagy '✗' (automatikus kudarc); forras: 'dm' | 'telefon' | 'kezi'; arany: a DM kézi döntése (1 / 0.5 / 0) vagy null; keres: a telefonos kérés azonosítója
const mentoCel = cid => ({cid, total: null, forras: '', arany: null});
const mentoSiker = (kor, cel) => cel.total == null ? null : cel.total !== '✗' && cel.total >= kor.dc;
// mekkora részt kap; null = még nem dőlt el
function mentoArany(kor, cel) {
  const s = mentoSiker(kor, cel);
  return cel.arany ?? (s == null ? null : !s ? 1 : kor.fele ? 0.5 : 0);
}
const mentoVarok = kor => kor.celok.filter(c => mentoArany(kor, c) == null && byId(c.cid));
// a DM Screen dob helyette (a lapja hatásaival); a még váró telefonos kérése visszavonódik
function mentoDob(kor, cel, mode = '') {
  const x = byId(cel.cid);
  if (!x) return;
  const r = rollHit(sgn(mentoBonusz(x.c, kor.ab)), nameOf(x), `${ABIL_FULL[kor.ab]} mentő (DC ${kor.dc})`, mode, harcFx(x, 'save:' + kor.ab));
  mentoKeresVissza(kor, cel);
  cel.total = r.total; cel.forras = 'dm'; cel.arany = cel.kap = null;
}
// az asztalnál dobott (vagy átírt) eredmény; üres = még nincs
function mentoBeir(kor, cel, ertek) {
  const n = parseInt(ertek);
  if (Number.isFinite(n)) mentoKeresVissza(kor, cel);
  cel.total = Number.isFinite(n) ? n : null; cel.forras = Number.isFinite(n) ? 'kezi' : ''; cel.arany = cel.kap = null;
}
// a DM döntése: teljes → fele → semmi → teljes
function mentoAranyValt(kor, cel) {
  const a = mentoArany(kor, cel);
  mentoKeresVissza(kor, cel);
  cel.arany = a == null ? 1 : {1: 0.5, 0.5: 0, 0: 1}[a];
}
function mentoDcIr(kor, ertek) {
  const n = parseInt(ertek);
  if (!(n > 0)) return;
  kor.dc = n;
  const k = kor.keres && keresek.find(y => y.id === kor.keres);
  if (k) k.dc = n;  // a később érkező telefonos dobás ✔ / ✖ jele is ehhez mérődik
}
// a kör indítása: az NPC-k és szörnyek rögtön dobnak, a telefonos lappal rendelkező játékosok dobáskérést kapnak, a többi játékosra vár (🎲 vagy beírás)
function mentoIndul(kor, mode = '') {
  const kikerul = [];
  for (const cel of kor.celok) {
    const x = byId(cel.cid);
    if (x.c.kind !== 'pc') mentoDob(kor, cel, mode); else if (kerheto(x.c.libId)) kikerul.push(x.c.libId);
  }
  if (kikerul.length) kor.keres = dobastKer([...new Set(kikerul)], 'save:' + kor.ab, mode, kor.dc)?.keres?.id || null;
}
// egy célpont még váró telefonos kérésének visszavonása (már van eredménye, vagy kikerült a körből)
function mentoKeresVissza(kor, cel) {
  if (!kor.keres || cel.total != null || cel.lap === false || !cel.libId) return;
  cel.lap = false; keresVisszavon(kor.keres, cel.libId);
}
function mentoKorVege(kor) { kor?.celok.forEach(c => mentoKeresVissza(kor, c)); }
// hol tart a telefonos kérés: 'var' | 'kihagyta' | '' (nem kért, lejárt, vagy már nem él)
function mentoTelefon(kor, cel) {
  const id = byId(cel.cid)?.c.libId, k = kor.keres && cel.lap !== false && keresek.find(y => y.id === kor.keres);
  if (!k || !k.ids.includes(id) || cel.total != null) return '';
  const a = keresAllas(k);
  return a.var.some(y => y.id === id) ? 'var' : a.kihagyta.some(y => y.id === id) ? 'kihagyta' : '';
}
// telefonos dobás érkezett (dobaskeres.js, keresValasz): beíródik, ha annak a célpontnak még nincs eredménye. Igaz, ha egy nyitott mentőköré volt, de elkésett.
function mentoValasz(libId, keresId, total) {
  let keson = false;
  for (const kor of [mentoFriss(), celzasFriss()?.mento]) {
    if (!kor || kor.keres !== keresId) continue;
    for (const cel of kor.celok) {
      if (byId(cel.cid)?.c.libId !== libId) continue;
      if (mentoArany(kor, cel) != null) { keson = true; continue; }
      const n = parseInt(total);
      cel.total = Number.isFinite(n) ? n : '✗'; cel.forras = 'telefon';
    }
  }
  return keson;
}
// amire a DM-nek figyelnie kell a célpont mentőjénél; nem számol helyette
function mentoFigyelmeztetesek(kor, cel) {
  const x = byId(cel.cid), ki = [], van = re => ['traits', 'actions', 'reactions'].some(k => x.c[k].some(t => re.test(t.name)));
  if (van(/\bmagic resistance\b/i)) ki.push('Magic Resistance: varázslat ellen előny');
  if (kor.ab === 'dex' && van(/\bevasion\b/i)) ki.push('Evasion: sikernél semmi, bukásnál fele');
  // lapos harcosnál a lap hatásai között van, ott a dobás már számol vele (PHB 290–292. o.)
  const allapot = !harcLapja(x) && ['str', 'dex'].includes(kor.ab) && x.cond.find(k => ['Paralyzed', 'Petrified', 'Stunned', 'Unconscious'].includes(k.name));
  if (allapot) ki.push(`${allapot.name}: a STR és DEX mentő automatikusan bukik`);
  return ki;
}

// ---------- a csoportos mentő: a mentőkör + {tamado, label, kind, varazs, reszek, kezi, gombok, S} vagy null ----------
let mentodobas = null;
// a nyitott mentő; a harcból kikerült célpont kiesik, támadó vagy célpont nélkül (és új S-nél) megszűnik
function mentoFriss() {
  const m = mentodobas;
  if (!m) return null;
  if (m.S !== S || !byId(m.tamado)) { mentoVege(); return null; }
  const kiesett = m.celok.filter(c => !byId(c.cid));
  if (kiesett.length) { kiesett.forEach(c => mentoKeresVissza(m, c)); m.celok = m.celok.filter(c => byId(c.cid)); }
  if (!m.celok.length) mentoVege();
  return mentodobas;
}
function mentoVege() { const m = mentodobas; mentodobas = null; mentoKorVege(m); }
// bezárás új támadás vagy mentő előtt; a dobott, de nem alkalmazott sebzésre figyelmeztet
function mentoLezar() {
  if (mentoFriss() && sebzesOsszeg(mentodobas) > 0)
    Ertesito.naplo(`⚠ ${esc(nameOf(byId(mentodobas.tamado)))}, ${esc(mentodobas.label || 'Mentő')}: ${esc(sebzesOsszeg(mentodobas))} sebzés nem lett alkalmazva`, 'warn');
  mentoVege();
}
function mentoUj({tamado, celok, label, kind, varazs, ab, dc, fele, gombok}, mode = '') {
  mentoLezar(); celzasLezar();
  mentodobas = {...sorKondik(byId(tamado), label), tamado, label, kind, varazs, ab, dc, fele, celok: celok.map(x => ({...mentoCel(x.cid), libId: x.c.libId})), keres: null, reszek: [], kezi: null, gombok, S};
  mentoIndul(mentodobas, mode);
}
// a sebzésdobás a nyitott mentőé-e: ugyanaz a támadó és sor, és a mentőhöz tartozó kocka
function mentoEgyezik(cid, label, expr, type) {
  const m = mentoFriss();
  return m && m.tamado === cid && label && m.label === label && type !== '-' && m.gombok.some(g => g.expr === expr) ? m : null;
}
// mindenki a maga részét kapja, egy lépésként; visszatér a célpontokkal, vagy null, ha valakinek még nincs mentője
function mentoAlkalmaz(n) {
  const m = mentoFriss();
  if (!m) return null;
  const varok = mentoVarok(m);
  if (varok.length) { Ertesito.naplo(`⚠ Még nincs mentője: ${varok.map(c => esc(nameOf(byId(c.cid)))).join(', ')}`, 'warn'); return null; }
  const kik = m.celok.map(c => [byId(c.cid), mentoArany(m, c)]), semmi = kik.filter(([, a]) => !Math.floor(n * a)).map(([x]) => x);
  const pipalt = kondiPipalt(m), kap = m.celok.map(c => [byId(c.cid), kondiKapja(m, c) ? pipalt : []]);
  mentodobas = null;
  tobbSebzes(kik, n);
  if (semmi.length && (n > 0 || !pipalt.length)) Ertesito.naplo(`${semmi.map(x => `<span class="who">${esc(nameOf(x))}</span>`).join(', ')}: 0 sebzés`);
  kondikFel(m.tamado, m.label, kap, m);
  return kik.map(([x]) => x);
}
