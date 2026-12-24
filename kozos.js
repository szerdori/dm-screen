// Közös alapok mindhárom oldalnak (index.html, karakter.html, player.html); a sheet.js előtt töltődik.
// Ha változik, a modul('kozos', N) számát és az oldalakon a kozos.js?v=N-t és a VART_MODULOK-ot is emeld (egy teszt figyeli, hogy egyezzenek).
'use strict';
const $ = s => document.querySelector(s);
// minden kiírt szöveg ezen megy át (a bejövő adatot más is írhatja: játékos, importált fájl)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// kriptográfiai véletlenszám (Windows rendszer-generátora), elutasításos mintavétellel, hogy minden oldal pontosan egyforma eséllyel jöjjön
function rnd(d) {
  const a = new Uint32Array(1), lim = Math.floor(0x100000000 / d) * d;
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return 1 + (a[0] % d);
}

// ---------- verzióőr (docs/dontesek/0005) ----------
// Minden közös fájl bejelenti a változatát (a <script src="név.js?v=N"> N-je); az oldal a VART_MODULOK-kal veti össze.
// Eltérés = a böngésző egy régi, gyorsítótárazott példányt adott: ilyenkor az oldal nem ír a felhőbe, és frissítést kér.
const MODULOK = {};
function modul(nev, v) { MODULOK[nev] = v; }
// a várttól eltérő (vagy be sem jelentett) modulok neve; üres lista = minden rendben
function elteroModulok(vart) { return Object.keys(vart).filter(n => MODULOK[n] !== vart[n]); }
// rövid véletlen azonosító (lények, encounterek, mentések)
const uid = () => Math.random().toString(36).slice(2, 10);
// kívülről jövő azonosító (lény, lap, dokumentum): csak betű, szám, _ és -, legfeljebb 64 jel
function ervenyesAzonosito(id) { return /^[A-Za-z0-9_-]{1,64}$/.test(id); }
// kockakifejezés („2d6+3”, „1d8+3 slashing”) kidobása: a DM Screen (roll) és a telefonos lap (rollExpr) közös dobója → {total, detail}.
// crit: a kockák száma duplázódik. Egy tagban legfeljebb 200 kocka; ami nem kocka vagy szám, kimarad. A kockát az rnd dobja (a tesztek ezt cserélik).
function kockaDobas(expr, crit = false) {
  let total = 0; const parts = [];
  for (const m of String(expr).replace(/[−–]/g, '-').replace(/\s+/g, '').matchAll(/([+-]?)(?:(\d*)d(\d+)|(\d+))/gi)) {
    const sign = m[1] === '-' ? -1 : 1;
    if (m[3]) {
      const n = Math.min(200, (m[2] ? +m[2] : 1) * (crit ? 2 : 1)), d = Math.max(1, +m[3]), r = [];
      for (let i = 0; i < n; i++) r.push(rnd(d));
      total += sign * r.reduce((a, b) => a + b, 0); parts.push((sign < 0 ? '−' : '') + '[' + r.join(',') + ']');
    } else { total += sign * +m[4]; parts.push((sign < 0 ? '−' : '+') + m[4]); }
  }
  return {total, detail: parts.join(' ')};
}
// ---------- böngésző-tároló (localStorage) egy helyen: hibatűrő – privát ablakban, tiltott vagy megtelt tárolónál sem dob ----------
// A kulcsok: Szerzodes.HELYI (szerzodes.js). Csak ezen át nyúlj a tárolóhoz (a rétegteszt figyeli).
const Bongeszotar = {
  olvas(k) { try { return localStorage.getItem(k); } catch { return null; } },
  ir(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  torol(k) { try { localStorage.removeItem(k); return true; } catch { return false; } },
};
modul('kozos', 5);
