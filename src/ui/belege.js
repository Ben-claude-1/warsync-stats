import { nav, renderPage } from '../app/render.js';
import { sbGetAll } from '../core/api.js';
import { anmBelegBild } from '../core/anmeldehistorie.js';
import { LOC } from '../core/i18n.js';
import { APP } from '../core/state.js';

// ── Seite „📷 Belege" ──────────────────────────────────────────────────────────
// Alle Anmeldescreenshots auf einen Blick, filterbar nach Event (Wüstensturm /
// Schluchtsturm), Datum und Spieler. Die Frage „zeig mir den Screen von X" kam
// bisher jede Woche neu — die Bilder lagen schon in ws_anmeldebeleg, nur
// erreichbar ausschließlich über das 📷 der Historie (und nur für den Wüstensturm).
//
// **Eigene Abfrage statt APP.data.anmeldebeleg.** Das Sammel-Laden in
// core/auth.js holt die Liste mit einem einzigen `sbGet` und PostgREST deckelt
// jede Antwort bei 1000 Zeilen (PGRST_DB_MAX_ROWS) — bei 3 700+ Belegen stünden
// hier still nur die neuesten. `sbGetAll` holt in Blöcken.
//
// **Bilder kommen erst beim Ansehen.** Ein Beleg ist 70–150 KB als Base64; die
// Metadaten sind klein, die Bilder nicht. Je Karte lädt ein IntersectionObserver
// das Bild, sobald sie ins Sichtfeld rückt, und `anmBelegBild` cacht es.

const SEITE_GROESSE = 20;
const EVENTS = { ws: 'Wüstensturm', cs: 'Schluchtsturm' };
const QUELLE = { suchlauf: 'Suchlauf', scroll: 'Scroll-Scan' };

let _alle = null;       // Metadaten aller Belege der Allianz, neueste zuerst
let _laedt = false;
let _fehler = '';
let _allianz = null;    // wofür _alle geladen wurde — ein Allianzwechsel verwirft es
const _f = { mode: '', datum: '', spieler: '', seite: 0 };
let _von = 'ws';        // von welcher Seite aus geöffnet — dorthin führt „Zurück"

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function datumKurz(d) {
  const [j, m, t] = d.split('-');
  return `${t}.${m}.${j}`;
}

// Der Aufnahmetag in deutscher Zeit (YYYY-MM-DD). Gefiltert wird danach, nicht nach
// `event_date`: dort steht der Event-Tag, auf den ein Beleg zielt — der Suchlauf vom
// Montag 30.11.2026 trägt 04.12., den Freitag danach. „Am Montag" fände man damit nie.
function aufnahmeTag(iso) {
  return new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
}

function tagLabel(d) {
  const wt = new Date(d + 'T12:00:00').toLocaleDateString(LOC(), { weekday: 'short' });
  return `${wt} ${datumKurz(d)}`;
}

function zeit(iso) {
  return new Date(iso).toLocaleString(LOC(), { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

async function _laden() {
  if (_laedt) return;
  _laedt = true;
  _fehler = '';
  try {
    _alle = (await sbGetAll('ws_anmeldebeleg?select=id,player_name,mode,event_date,quelle,wert,erkannt_um&order=erkannt_um.desc,id.desc'))
      .map(r => ({ ...r, tag: aufnahmeTag(r.erkannt_um) }));
    _allianz = APP.allianceId ?? null;
  } catch (e) {
    _fehler = (e && e.message) || String(e);
    _alle = null;
  }
  _laedt = false;
  if (APP.page === 'belege') renderPage();
}

function _passend({ ohneDatum = false, ohneSpieler = false } = {}) {
  const q = _f.spieler.trim().toLowerCase();
  return (_alle || []).filter(r =>
    (!_f.mode || r.mode === _f.mode)
    && (ohneDatum || !_f.datum || r.tag === _f.datum)
    && (ohneSpieler || !q || r.player_name.toLowerCase().includes(q)));
}

// ── Seite ──────────────────────────────────────────────────────────────────────
export function pageBelege() {
  const aid = APP.allianceId ?? null;
  if (_alle && _allianz !== aid) { _alle = null; _f.mode = _f.datum = _f.spieler = ''; _f.seite = 0; }
  if (!_alle) {
    if (!_laedt && !_fehler) _laden();
    if (_fehler) {
      return `<div class="card"><div class="cb" style="text-align:center;color:var(--loss);font-size:13px;padding:22px">Belege konnten nicht geladen werden: ${esc(_fehler)}
        <div style="margin-top:10px"><button class="btn" onclick="belegeNeuLaden()">Erneut versuchen</button></div></div></div>`;
    }
    return `<div class="loader"><span class="spin"></span>Lade Belege…</div>`;
  }

  // Datum-Auswahl: nur Tage, die es im gewählten Event gibt (und, wenn schon
  // nach Spieler gefiltert wird, nur die, an denen dieser Spieler einen Beleg hat).
  const tage = [...new Set(_passend({ ohneDatum: true }).map(r => r.tag))].sort().reverse();
  if (_f.datum && !tage.includes(_f.datum)) _f.datum = '';
  const namen = [...new Set(_passend({ ohneSpieler: true }).map(r => r.player_name))].sort((a, b) => a.localeCompare(b));

  return `<div class="card">
    <div class="ch">📷 Anmeldebelege <button class="btn" style="margin-left:auto" onclick="nav('${_von}')">← Zurück zum Event</button></div>
    <div class="cb">
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end">
        <label style="display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--tx3)">Event
          <select class="fi" onchange="belegeFilter('mode',this.value)">
            <option value="">Alle Events</option>
            ${Object.entries(EVENTS).map(([k, v]) => `<option value="${k}"${_f.mode === k ? ' selected' : ''}>${v}</option>`).join('')}
          </select></label>
        <label style="display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--tx3)">Aufnahmetag
          <select class="fi" onchange="belegeFilter('datum',this.value)">
            <option value="">Alle Daten</option>
            ${tage.map(d => `<option value="${d}"${_f.datum === d ? ' selected' : ''}>${tagLabel(d)}</option>`).join('')}
          </select></label>
        <label style="display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--tx3);flex:1 1 160px">Spieler
          <input class="fi" type="search" list="belege-namen" value="${esc(_f.spieler)}" placeholder="Spieler suchen …" oninput="belegeFilter('spieler',this.value)" autocomplete="off">
          <datalist id="belege-namen">${namen.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
        <button class="btn" onclick="belegeFilter('reset')" title="Filter zurücksetzen">Zurücksetzen</button>
      </div>
    </div>
  </div>
  <div id="belege-liste">${listeHtml()}</div>`;
}

function listeHtml() {
  const treffer = _passend();
  const seiten = Math.max(1, Math.ceil(treffer.length / SEITE_GROESSE));
  if (_f.seite >= seiten) _f.seite = seiten - 1;
  const teil = treffer.slice(_f.seite * SEITE_GROESSE, (_f.seite + 1) * SEITE_GROESSE);
  if (!treffer.length) {
    return `<div class="card"><div class="cb" style="text-align:center;color:var(--tx3);font-size:13px;padding:22px">Keine Belege für diese Auswahl.</div></div>`;
  }
  const karten = teil.map(r => `<div class="card" style="margin:0">
      <div class="cb" style="padding:10px 12px">
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <strong>${esc(r.player_name)}</strong>
          <span style="font-weight:700;color:${r.wert ? 'var(--win)' : 'var(--tx3)'}">${r.wert ? esc(r.wert) : 'nicht angemeldet'}</span>
        </div>
        <div style="font-size:11px;color:var(--tx3);margin:2px 0 8px">${EVENTS[r.mode] || r.mode} · für Event ${datumKurz(r.event_date)} · ${QUELLE[r.quelle] || r.quelle} · ${zeit(r.erkannt_um)} Uhr</div>
        <div class="beleg-img" data-id="${r.id}" onclick="belegeGross(${r.id})" style="cursor:zoom-in;min-height:90px;background:var(--bg2);border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--tx3);font-size:12px">Lädt …</div>
      </div>
    </div>`).join('');
  const blaettern = seiten > 1 ? `<div style="display:flex;align-items:center;justify-content:center;gap:12px;margin:14px 0">
      <button class="btn" onclick="belegeSeite(-1)"${_f.seite === 0 ? ' disabled' : ''}>← Zurück</button>
      <span style="font-size:12px;color:var(--tx3)">Seite ${_f.seite + 1} von ${seiten}</span>
      <button class="btn" onclick="belegeSeite(1)"${_f.seite >= seiten - 1 ? ' disabled' : ''}>Weiter →</button>
    </div>` : '';
  return `<div style="font-size:12px;color:var(--tx3);margin:8px 2px">${treffer.length} Belege</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr));gap:12px">${karten}</div>${blaettern}`;
}

// Nach dem Zeichnen: Bilder nachladen, sobald die Karte sichtbar wird. Ohne
// IntersectionObserver (sehr alte Browser) wird einfach alles der Seite geladen.
function bilderAnbinden() {
  const felder = document.querySelectorAll('#belege-liste .beleg-img[data-id]');
  const laden = async el => {
    const id = Number(el.dataset.id);
    const bild = await anmBelegBild(id).catch(() => null);
    if (!el.isConnected) return;
    if (bild) {
      el.style.display = 'block';
      el.innerHTML = `<img src="data:image/png;base64,${bild}" style="width:100%;display:block;border-radius:8px;border:1px solid var(--bd)" alt="">`;
    } else {
      el.style.color = 'var(--loss)';
      el.textContent = 'Bild konnte nicht geladen werden.';
    }
  };
  if (!('IntersectionObserver' in window)) { felder.forEach(laden); return; }
  const beobachter = new IntersectionObserver(eintraege => {
    for (const e of eintraege) {
      if (!e.isIntersecting) continue;
      beobachter.unobserve(e.target);
      laden(e.target);
    }
  }, { rootMargin: '400px 0px' });
  felder.forEach(f => beobachter.observe(f));
}

function listeNeuZeichnen() {
  const el = document.getElementById('belege-liste');
  if (!el) return;
  el.innerHTML = listeHtml();
  bilderAnbinden();
}

// Nach jedem renderPage() von außen anbinden — pageBelege liefert nur HTML.
export function belegeNachRender() {
  if (!_alle) return;
  bilderAnbinden();
}

// ── Handler (aus dem HTML heraus, siehe app/globals.js) ───────────────────────
// Einstieg über den Reiter „📷 Belege" im Wüstensturm bzw. Schluchtsturm: das
// Event ist dort schon vorgewählt, lässt sich aber im Filter wieder aufheben.
// Ein Punkt mehr in der unteren Leiste ließe sie am Handy auf drei Reihen
// anwachsen (tests/nav.spec.js) — deshalb ein Reiter, keine Leiste.
export function belegeOeffnen(mode) {
  _von = mode === 'cs' ? 'cs' : 'ws';
  _f.mode = _von; _f.datum = ''; _f.spieler = ''; _f.seite = 0;
  nav('belege');
}

export function belegeFilter(was, wert) {
  if (was === 'reset') { _f.mode = _f.datum = _f.spieler = ''; _f.seite = 0; renderPage(); return; }
  _f[was] = wert;
  _f.seite = 0;
  // Tippen im Suchfeld darf das Feld nicht neu zeichnen — der Cursor ginge verloren.
  if (was === 'spieler') { listeNeuZeichnen(); return; }
  if (was === 'mode') _f.datum = '';
  renderPage();
}

export function belegeSeite(d) {
  _f.seite = Math.max(0, _f.seite + d);
  listeNeuZeichnen();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function belegeNeuLaden() {
  _alle = null;
  _fehler = '';
  renderPage();
}

// Großansicht: dasselbe Overlay-Element wie in der Historie (closeBelegOverlay).
export async function belegeGross(id) {
  const r = (_alle || []).find(x => x.id === id);
  let el = document.getElementById('beleg-overlay');
  if (!el) { el = document.createElement('div'); el.id = 'beleg-overlay'; document.body.appendChild(el); }
  el.style.cssText = 'position:fixed;inset:0;z-index:999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);padding:12px';
  el.innerHTML = `<div style="background:#fff;border-radius:14px;width:100%;max-width:900px;max-height:94vh;overflow:auto;padding:14px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <div style="font-size:13px;font-weight:700">${r ? esc(r.player_name) + ' · ' + zeit(r.erkannt_um) + ' Uhr' : ''}</div>
        <button onclick="closeBelegOverlay()" style="background:none;border:none;cursor:pointer;font-size:22px;color:var(--tx3);line-height:1">✕</button>
      </div>
      <div id="beleg-gross" style="color:var(--tx3);font-size:12px;text-align:center;padding:30px">Lädt …</div>
    </div>`;
  el.onclick = e => { if (e.target === el) el.remove(); };
  const bild = await anmBelegBild(id).catch(() => null);
  const ziel = document.getElementById('beleg-gross');
  if (!ziel) return;
  ziel.outerHTML = bild
    ? `<img src="data:image/png;base64,${bild}" style="width:100%;display:block;border-radius:8px;border:1px solid var(--bd)" alt="">`
    : `<div style="color:var(--loss);font-size:12px;padding:10px;text-align:center">Bild konnte nicht geladen werden.</div>`;
}
