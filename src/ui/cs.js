import { renderPage } from '../app/render.js';
import { plannerPush, plannerResolve } from '../core/auth.js';
import { sbDelete, sbGet, sbGetAll, sbPatch, sbPatchRet, sbPost } from '../core/api.js';
import { badge, byRankThenHero, canAccess, csPower, euZeit, fmt, powerTag, reliability, serverZeit, setCsStrength, strengthPicker, zeitLang } from '../core/helpers.js';
import { trEN, trs } from '../core/i18n.js';
import { avatarImg, isInactive } from '../core/players.js';
import { _svgToPngCanvas, copyPngToClipboard, saveJpgToPhotos } from '../core/png.js';
import { prioVerrechnen } from '../core/prio.js';
import { REG_WERTE, computeRoster, einsatzBilanzAlle, istOhnePlatzWert, ohnePlatzFuer, ohnePlatzUmschalten, regPlatzPruefen, teamOf, typenMischen } from '../core/rotation.js';
import { leistungAlle } from '../core/leistung.js';
import { APP } from '../core/state.js';
import { currentAlliance, lsKey } from '../core/tenant.js';
import { anmeldeBlock } from './anmeldung.js';
import { copyText } from './buildings.js';
import { openPlayer } from './overlay.js';
import { prioView } from './prio.js';
import { escapeHtml } from './umfragen.js';

// ========== SCHLUCHTSTURM (Canyon Storm) ==========
// 2 vs 1: Ordnungshüter (1 Allianz) gegen Morgenbringer (2 Allianzen) · je 20 Spieler.
// 30 Min Laufzeit · max. 5 Spieler pro Gebäude · Teleport-Cooldown 3 Min.
//
// Planmodell — pro Spieler {s, d}:
//   s = Startgebäude ab 0:00 (null bei Assassinen, die flexibel agieren)
//   d = Ziel bei Freischaltung (null = bleibt stehen · 'viruslab' = Assassine)
// Regel: gewechselt wird NUR von einem Startgebäude in ein neu freigeschaltetes.
// Zwischen zwei von Anfang an offenen Gebäuden wird nie gewechselt.
export const CS_DUR=1800;
export const CS_MAXCAP=5;
export const CS_BLD={
  viruslab: {label:'Hochsicherheitslabor',     short:'HS-Labor',dot:'🟣',pts:120,from:720,color:'#7c3aed',
    eff:'Wird eine Weile nach Kampfbeginn freigegeben. Laut Spiel „der Schlüssel zum Sieg" — mit Abstand die höchste Punktrate.'},
  kraftturm:{label:'Energieturm',               short:'E-Turm', dot:'🔴',pts:50, from:0,  color:'#c0392b',
    eff:'Erobern die Ordnungshüter ihn, können sie den Schutzschild der sicheren Zone im Kartenzentrum aktivieren — Basen dort sind dann unangreifbar.'},
  dc_w:     {label:'Datenzentrum I',            short:'DZ I',   dot:'🔵',pts:20, from:0,  color:'#2980b9',
    eff:'Eines von zwei Datenzentren nahe dem Ordnungshüter-Spawn. Stetige Punktquelle ab Start.'},
  dc_o:     {label:'Datenzentrum II',           short:'DZ II',  dot:'🔵',pts:20, from:0,  color:'#2980b9',
    eff:'Eines von zwei Datenzentren nahe dem Ordnungshüter-Spawn. Stetige Punktquelle ab Start.'},
  serum_nw: {label:'Serumfabrik I',             short:'Serum I',dot:'🟢',pts:20, from:300,color:'#27ae60',
    eff:'Öffnet 5:00. Gewährt dem Garnisonskommandanten in regelmäßigen Abständen Buffs — die Effekte werden vorher angezeigt.'},
  serum_so: {label:'Serumfabrik II',            short:'Serum II',dot:'🟢',pts:20,from:300,color:'#27ae60',
    eff:'Öffnet 5:00. Gewährt dem Garnisonskommandanten in regelmäßigen Abständen Buffs — die Effekte werden vorher angezeigt.'},
  def_no:   {label:'Verteidigungssystem I',     short:'Vert. I',dot:'🟠',pts:20, from:480,color:'#e67e22',
    eff:'Öffnet 8:00. Greift nach der Eroberung AUTOMATISCH alle feindlich besetzten Kerngebäude an (Labor, Serumfabrik, Verteidigungssystem, Energieturm) und schädigt deren Garnisonstruppen.'},
  def_sw:   {label:'Verteidigungssystem II',    short:'Vert. II',dot:'🟠',pts:20,from:480,color:'#e67e22',
    eff:'Öffnet 8:00. Greift nach der Eroberung AUTOMATISCH alle feindlich besetzten Kerngebäude an (Labor, Serumfabrik, Verteidigungssystem, Energieturm) und schädigt deren Garnisonstruppen.'},
  lager1:   {label:'Probenlager I',            short:'PL I',   dot:'⚪',pts:15, from:0,  color:'#7f8c8d',
    eff:'Eines von vier Probenlagern nahe dem Morgenbringer-Spawn. Ruhige Dauerpunkte.'},
  lager2:   {label:'Probenlager II',           short:'PL II',  dot:'⚪',pts:15, from:0,  color:'#7f8c8d',
    eff:'Eines von vier Probenlagern nahe dem Morgenbringer-Spawn. Ruhige Dauerpunkte.'},
  lager3:   {label:'Probenlager III',          short:'PL III', dot:'⚪',pts:15, from:0,  color:'#7f8c8d',
    eff:'Eines von vier Probenlagern nahe dem Morgenbringer-Spawn. Ruhige Dauerpunkte.'},
  lager4:   {label:'Probenlager IV',           short:'PL IV',  dot:'⚪',pts:15, from:0,  color:'#7f8c8d',
    eff:'Eines von vier Probenlagern nahe dem Morgenbringer-Spawn. Ruhige Dauerpunkte.'},
};
export const CS_START_BLD=['kraftturm','dc_w','dc_o','lager1','lager2','lager3','lager4']; // ab 0:00 offen
export const CS_LATE_BLD =['serum_nw','serum_so','def_no','def_sw'];                       // 5:00 / 8:00
export const CS_ALL_BLD  =['viruslab',...CS_START_BLD,...CS_LATE_BLD];
// Die Probenlager: mit 15/s die schwächsten Startgebäude, und die einzigen, um die
// nicht gekämpft wird. Sie stehen deshalb in der Auto-Verteilung hinten an.
export const CS_LAGER    =CS_START_BLD.filter(b=>b.startsWith('lager'));
// Der Energieturm bringt mit 50/s mehr als beide Datenzentren zusammen (je 20/s)
// und ist das am härtesten umkämpfte Startgebäude. In der Auto-Verteilung steht
// er deshalb allein auf der zweiten Stufe der Stärke-Leiter — direkt hinter den
// Assassinen und **vor** den Datenzentren.
export const CS_TURM     ='kraftturm';
export const CS_DZ       =CS_START_BLD.filter(b=>b!==CS_TURM&&!CS_LAGER.includes(b));
export const CS_TCOL={300:'#27ae60',480:'#e67e22',720:'#7c3aed'};
export function csTLabel(b){const f=CS_BLD[b].from;return f?Math.floor(f/60)+':00':'0:00';}
export function csTColor(b){return CS_TCOL[CS_BLD[b].from]||'#7f8c8d';}
export const CS_PHASES=[
  {t:'0:00', desc:'Energieturm, 2× Datenzentrum und 4× Probenlager sind offen. Assassinen sichern flexibel, wo es eng wird.'},
  {t:'5:00', desc:'Serumfabriken öffnen — die eingeteilten Spieler wechseln aus ihrem Startgebäude dorthin.'},
  {t:'8:00', desc:'Verteidigungssysteme öffnen — mit Priorität nehmen, sie greifen die gegnerischen Kerngebäude automatisch an.'},
  {t:'12:00',desc:'Hochsicherheitslabor öffnet — 5 Spieler rein (mehr passen nicht), der Rest hält den Raum drumherum frei.'},
];
export const CS_FACTIONS={
  ordnung:{label:'Ordnungshüter',color:'#c0392b',bg:'#fdedec',setup:'1 Allianz — stärker, aber allein gegen zwei',
    spawn:'Spawn im Norden',
    skills:[
      {n:'Tag des Jüngsten Gerichts (Vollstrecker)',cost:'120 s aktiv · 300 s Abklingzeit',eff:'Jeder Teleport macht 5.000 Haltbarkeitsschaden an Feindbasen im weiteren Umfeld. Pro zerstörter Basis −30 s eigener Teleport-Cooldown, +60 s beim Opfer.'},
      {n:'Seismischer Turm',cost:'500k Energie',eff:'Schaden im Umkreis · 60 Einheiten schwer verwundet alle 3s'},
      {n:'Feldlazarett',cost:'500k Energie',eff:'Heilt 150 verwundete Einheiten alle 3s'},
    ],
    tips:[
      'Energieturm ab Sekunde 1 halten — nur damit aktiviert ihr den Schutzschild der Zentrumszone.',
      'Vollstrecker-Fenster für die Freigabe des Hochsicherheitslabors aufsparen. In Ballungen springen, nie auf Einzelziele.',
      'Vollstrecker NICHT während des Kampfes umbesetzen — die Fähigkeit wird dabei zurückgesetzt.',
    ]},
  morgen:{label:'Morgenbringer',color:'#2980b9',bg:'#eaf3fb',setup:'2 Allianzen — zahlenmäßig überlegen, einzeln schwächer',
    spawn:'Spawns im Südwesten und Südosten',
    skills:[
      {n:'Artillerieturm',cost:'Fraktions-exklusiv',eff:'Zielt auf die nächstgelegene Feindbasis · 60 Einheiten schwer verwundet alle 2s'},
      {n:'Feldlazarett',cost:'500k Energie',eff:'Heilt 150 verwundete Einheiten alle 3s'},
    ],
    tips:[
      'Nie klumpen: der Vollstrecker trifft Nachbarbasen beim Teleport. Verteilt stehen halbiert den Schaden.',
      'Die vier Probenlager liegen an eurem Spawn. Je ein Mann reicht — 27.000 Punkte pro Kopf, der beste Wert im Event.',
      'Verteidigungssysteme ab 8:00 mit Priorität nehmen — sie greifen die gegnerische Labor-Garnison automatisch an.',
    ]},
};
export const CS_ENERGY='Energie sammelt ihr durch: Gegner besiegen · Einheiten heilen · Kraftwerk halten · Basis-Haltbarkeit zerstören · Versorgungskisten einsammeln · Garnisonieren.';
// Fraktionsunabhängiger Text für Chat/Mail im Spiel. Bewusst kurz — im Spiel
// gilt ein Limit von 500 Zeichen. Über die Oberfläche änderbar (APP.csMsg).
// Anrede und Unterschrift kommen aus der aktuellen Allianz und vom Angemeldeten —
// fest verdrahtet grüßte der Text sonst in XP33 die AR1S.
export const csMsgDefault=()=>`Hi ${currentAlliance()?.tag||'zusammen'},

Punkte gibt es nur für gehaltene Gebäude.
Viruslabor 120/s (ab 12:00) > Kraftturm 50/s > Rest.

Team A und B spielen gleichzeitig – der Chat ist nie eindeutig. Entscheidet selbst, schaut auf die Karte.

Zuteilung = Richtwert. Kein Gegner bei euch? Helft, wo gekämpft wird. Nie ein Gebäude leer lassen.

Stehlen nur, wenn bei euch nichts zu holen ist. Fällt eures: sofort Kisten sammeln.

Letzte 3 Min nur halten.

${APP.user?.playerName||''}`;
export const CS_MSG_MAX=500;
// Wie beim Wüstensturm: der lokale Puffer trägt die Allianz im Schlüssel.
export const CS_LS_BASE='warsync_cs_state';
export const CS_LS_KEY=()=>lsKey(CS_LS_BASE);

// ── Startzeiten ───────────────────────────────────────────────────────────────
// Der Schluchtsturm läuft zu einer von zwei europäischen Zeiten, und die beiden
// Teams können unterschiedlich einsortiert sein. Deshalb wird die Zeit je Team
// gewählt, nicht einmal fürs Event.
export const CS_ZEITEN=['16:00','03:00'];
export const CS_ZEIT_STD='16:00';
export function csZeit(t){
  const z=APP.csTime&&APP.csTime[t||APP.csTeam];
  return CS_ZEITEN.includes(z)?z:CS_ZEIT_STD;
}
export function csSetZeit(t,z){
  if(!CS_ZEITEN.includes(z))return;
  if(!APP.csTime)APP.csTime={A:CS_ZEIT_STD,B:CS_ZEIT_STD};
  if(csZeit(t)===z)return;
  APP.csTime[t]=z;
  csSaveState();renderPage();
}
// `hinweis=false` für den zweiten Umschalter, wenn beide untereinander stehen —
// derselbe Satz zweimal liest sich wie ein Fehler.
export function csZeitPicker(t,hinweis){
  const cur=csZeit(t);
  return`<div class="card" style="margin-bottom:10px">
    <div class="cb" style="padding:10px 12px">
      <div style="font-size:11px;font-weight:700;color:var(--tx3);text-transform:uppercase;letter-spacing:.04em;margin-bottom:7px">Startzeit Team ${t}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${CS_ZEITEN.map(z=>`<button class="btn btn-sm ${z===cur?'btn-sol':'btn-out'}" style="flex:1;min-width:110px;font-size:11px" onclick="csSetZeit('${t}','${z}')">
          ${euZeit(z)} EU<div style="font-size:10px;font-weight:600;opacity:.75">${serverZeit(z)} Server</div></button>`).join('')}
      </div>
      ${hinweis===false?'':`<div style="font-size:11px;color:var(--tx3);margin-top:7px">Team A und Team B können zur gleichen oder zu unterschiedlichen Zeiten spielen.</div>`}
    </div>
  </div>`;
}

// ── Registrierung + Rollen-Vergabe ──────────────────────────────────────────────
// APP.csTeamAssign[name] trägt die fünf Werte aus REG_WERTE (core/rotation.js):
// 'A'/'B' gesetzt, 'AE'/'BE' von Hand als Ersatz eingeplant, 'C' angemeldet ohne
// Platz. Gesetzt und Ersatz sind auf 20 + 10 je Team begrenzt, 'C' nicht.
//
// Die Ersatz-Markierung ist eine Ansage, kein Vorschlag: wer sie trägt, steht
// nicht in der Aufstellung und bekommt kein Gebäude. Alle anderen sind gesetzt —
// sind das mehr als die 20 Hauptplätze, entscheidet computeRoster(), wer von
// ihnen zusätzlich auf die Ersatzbank rutscht.
export const CS_MAX_GESETZT=20, CS_MAX_ERSATZ=10;
// 'AE' → 'A'. Für jede Frage nach dem Team, unabhängig von der Ersatz-Markierung.
// Bleibt als Name bestehen, weil ihn der halbe Schluchtsturm-Code benutzt.
export const csTeamOf=teamOf;
export function csIstErsatzManuell(name){const v=(APP.csTeamAssign||{})[name];return v==='AE'||v==='BE';}
export function csManuelleErsatzNamen(team){
  return Object.entries(APP.csTeamAssign||{}).filter(([,v])=>v===team+'E').map(([n])=>n);
}
// Angemeldet, aber kein Platz unter den 30 — der Wert 'C', ohne Team.
export function csOhnePlatzNamen(){
  return Object.entries(APP.csTeamAssign||{}).filter(([,v])=>istOhnePlatzWert(v)).map(([n])=>n);
}
export function csFixedCount(){
  const n=currentAlliance()?.cs_fixed_count;
  return Number.isFinite(n)?n:15;
}
// Einstellungen-Stepper (Aufstellung → Erweitert), analog changeWsFixedCount.
export async function changeCsFixedCount(d){
  const a=currentAlliance();
  if(!a)return;
  const cur=csFixedCount();
  const val=Math.max(0,Math.min(CS_MAX_GESETZT,cur+d));
  if(val===cur)return;
  a.cs_fixed_count=val;renderPage();
  try{await sbPatch('alliances','id=eq.'+a.id,{cs_fixed_count:val},{scoped:false});}
  catch(e){a.cs_fixed_count=cur;renderPage();alert('Die Fixplatz-Zahl konnte nicht gespeichert werden:\n'+(e&&e.message||e));}
}
export function csNamen(team){
  return Object.entries(APP.csTeamAssign||{}).filter(([,v])=>csTeamOf(v)===team).map(([n])=>n);
}
// Anders als beim Wüstensturm gibt es kein festes Wochendatum (der CS-Wochentag
// ist laut Memo nicht bekannt) — das zuletzt eingefrorene Event für dieses Team
// gilt als „aktuelles" Event, solange die Anmeldung seither nicht neu geöffnet
// wurde (APP.csAnmeldungClosed).
export function csAktuellesEvent(team){
  const evs=APP.data.events.filter(e=>e.team===team&&e.mode==='cs')
    .sort((a,b)=>b.event_date.localeCompare(a.event_date));
  return evs[0]||null;
}
export function csIstFixiert(team){
  if(!APP.csAnmeldungClosed)return false;
  const ev=csAktuellesEvent(team);
  return!!(ev&&ev.roster_locked_at);
}
// Die vier Rollen-Gruppen eines Teams: nach dem Einfrieren aus der DB, davor als
// Live-Vorschau aus den aktuellen Anmeldungen — computeRoster() ist in beiden
// Fällen exakt derselbe Code wie beim Wüstensturm.
export function csRosterGroups(team){
  if(APP.csAnmeldungClosed){
    const ev=csAktuellesEvent(team);
    if(ev&&ev.roster_locked_at){
      const ps=APP.data.participation.filter(p=>p.event_id===ev.id);
      return{
        fest:ps.filter(p=>p.fixed).map(p=>p.player_name),
        rotationHaupt:ps.filter(p=>!p.fixed&&!p.substitute&&!p.waitlisted).map(p=>p.player_name),
        rotationErsatz:ps.filter(p=>p.substitute&&!p.waitlisted).map(p=>p.player_name),
        warteliste:ps.filter(p=>p.waitlisted).map(p=>p.player_name),
      };
    }
  }
  const registered=csNamen(team).filter(n=>!isInactive(n));
  return computeRoster({registeredNames:registered,fixedCount:csFixedCount(),
    maxHaupt:CS_MAX_GESETZT,maxErsatz:CS_MAX_ERSATZ,mode:'cs',power:csPower,
    substituteNames:csManuelleErsatzNamen(team)});
}
export function csErsatzListe(team){return csRosterGroups(team).rotationErsatz;}
export function csWartelisteNamen(team){return csRosterGroups(team).warteliste;}

export function csTotal(b){const m=CS_BLD[b];return m?m.pts*(CS_DUR-m.from):0;}
// ── Woher die Wechsler kommen ────────────────────────────────────────────────
// Jeder, der ab 5:00/8:00 in einem späten Gebäude steht, wird aus einem
// Startgebäude gezogen. Wen es trifft, ist eine spielerische Entscheidung —
// deshalb wählbar statt fest verdrahtet. Aus keinem Gebäude wird der letzte
// Spieler gezogen; einzige Ausnahme ist 'lager', wo genau das gewollt ist.
export const CS_VERTEILUNG=[
  {k:'schonend',label:'Datenzentren schonen',
   hint:'Verteidigungssysteme mit je einem Platz — vier Wechsler statt sechs. Die Datenzentren behalten je zwei Spieler, Energieturm und Probenlager geben niemanden ab.'},
  {k:'turm',label:'Energieturm gibt ab',
   hint:'Verteidigungssysteme mit je zwei Plätzen. Der Energieturm gibt zuerst ab (bis auf einen Mann), danach die Datenzentren.'},
  {k:'lager',label:'Probenlager geben ab',
   hint:'Verteidigungssysteme mit je zwei Plätzen. Die Probenlager stellen die Wechsler zuerst — sie stehen danach leer, bringen aber mit 15/s am wenigsten ein.'},
  {k:'gleich',label:'Gleichmäßig verteilen',
   hint:'Verteidigungssysteme mit je zwei Plätzen. Abgegeben wird immer aus dem Gebäude mit den meisten verbliebenen Spielern, Energieturm eingeschlossen.'},
];
export function csVerteilung(){
  const k=APP.csVerteilung;
  return CS_VERTEILUNG.some(v=>v.k===k)?k:'schonend';
}
export function setCsVerteilung(k){
  if(!CS_VERTEILUNG.some(v=>v.k===k))return;
  APP.csVerteilung=k;
  // Die Sollstärken hängen am Modus (ein oder zwei Plätze je
  // Verteidigungssystem). csGetSlots merkt die Änderung am mitgeführten 'm' und
  // rechnet sie beim nächsten Zugriff neu — von Hand verstellte Zahlen gehen
  // dabei verloren, das ist der Preis für einen Moduswechsel.
  csSaveState();renderPage();
}

// ── Bespielte Kartenhälfte ────────────────────────────────────────────────────
// Morgenbringer sind ZWEI Allianzen und teilen sich die Karte: wer nur eine
// Hälfte übernimmt, will die andere gar nicht erst in der Aufstellung haben.
// Ordnungshüter stehen allein gegen beide und decken alles ab — dort bleibt es
// bei 'ganz'.
export const CS_SEITEN=[
  {k:'ganz',  label:'Ganze Karte',
   hint:'Alle zwölf Gebäude stehen zur Verfügung.'},
  {k:'links', label:'Nur linke Hälfte',
   hint:'Datenzentrum I, Serumfabrik I, Verteidigungssystem II, Probenlager I + II.'},
  {k:'rechts',label:'Nur rechte Hälfte',
   hint:'Datenzentrum II, Serumfabrik II, Verteidigungssystem I, Probenlager III + IV.'},
];
// Energieturm und Labor stehen beide auf x=194, also genau auf der Mittelachse.
// Ihr 'side' in CS_ANCHOR ist nur ein Tiebreak fürs SVG-Layout und taugt hier
// nicht als Aussage — sie gehören zu jeder Hälfte und fallen nie weg.
export const CS_MITTE=['kraftturm','viruslab'];
export function csSeiteVon(b){return CS_MITTE.includes(b)?'m':(CS_ANCHOR[b]||{}).side;}
export function csAufSeite(b,seite){
  if(seite!=='links'&&seite!=='rechts')return true;
  const s=csSeiteVon(b);
  return s==='m'||s===(seite==='links'?'l':'r');
}
export function csSeite(t){
  const k=APP.csSeite&&APP.csSeite[t||APP.csTeam];
  return CS_SEITEN.some(s=>s.k===k)?k:'ganz';
}
export function setCsSeite(k){
  if(!CS_SEITEN.some(s=>s.k===k))return;
  if(!APP.csSeite)APP.csSeite={A:'ganz',B:'ganz'};
  APP.csSeite[APP.csTeam]=k;
  csSaveState();renderPage();
}

// ── Gebäude an einer Spawnzone ────────────────────────────────────────────────
// Vor jeder Spawnzone stehen dauernd Spieler, die auf ihren Teleport-Cooldown
// warten. Für die Gebäude dort heißt das zweierlei, je nachdem, wessen Spawn
// gemeint ist — deshalb ist es eine Auswahl und keine feste Regel:
//   'eigen'  — die eigenen Wartenden nehmen sie nebenbei mit, es muss niemand
//              fest eingeplant werden. Die Plätze gehen an die übrigen Gebäude.
//   'gegner' — die gegnerischen Wartenden holen sie sofort zurück, das Halten
//              kostet mehr, als das Gebäude einbringt.
export const CS_SPAWN_BLD={
  ordnung:['dc_w','dc_o'],                       // Datenzentren liegen vor dem Nord-Spawn
  morgen: ['lager1','lager2','lager3','lager4'], // Probenlager liegen vor den Süd-Spawns
};
export const CS_SPAWN_REGEL=[
  {k:'aus',   label:'Alle bespielen',
   hint:'Auch die Gebäude direkt an den Spawnzonen werden fest besetzt.'},
  {k:'eigen', label:'Eigenen Spawn aussparen',
   hint:'Am eigenen Spawn wird niemand fest eingeplant — wer dort auf den Teleport-Cooldown wartet, nimmt die Gebäude ohnehin mit.'},
  {k:'gegner',label:'Gegner-Spawn aussparen',
   hint:'Am gegnerischen Spawn wird niemand eingeplant — dort warten die Gegner auf ihren Cooldown und holen die Gebäude sofort zurück.'},
];
export function csSpawn(t){
  const k=APP.csSpawn&&APP.csSpawn[t||APP.csTeam];
  return CS_SPAWN_REGEL.some(s=>s.k===k)?k:'aus';
}
export function setCsSpawn(k){
  if(!CS_SPAWN_REGEL.some(s=>s.k===k))return;
  if(!APP.csSpawn)APP.csSpawn={A:'aus',B:'aus'};
  APP.csSpawn[APP.csTeam]=k;
  csSaveState();renderPage();
}
// Welche Gebäude durch Kartenhälfte und Spawn-Regel wegfallen.
export function csGesperrt(t){
  t=t||APP.csTeam;
  const seite=csSeite(t), regel=csSpawn(t), f=csFaction(t);
  const raus=new Set(CS_ALL_BLD.filter(b=>!csAufSeite(b,seite)));
  if(regel!=='aus'){
    const wessen=regel==='eigen'?f:(f==='ordnung'?'morgen':'ordnung');
    (CS_SPAWN_BLD[wessen]||[]).forEach(b=>raus.add(b));
  }
  raus.delete('viruslab'); // Ziel der Assassinen, fällt nie weg
  return raus;
}
// Sollstärken, wie die Auto-Verteilung sie wirklich benutzt: gesperrte Gebäude
// auf 0, die frei gewordenen Plätze reihum auf die übrigen Startgebäude.
// Ohne das Auffüllen blieben bei „nur linke Hälfte" genau die Spieler ohne
// Gebäude stehen, die vorher rechts standen.
export function csEffSlots(t){
  t=t||APP.csTeam;
  const eff={...csGetSlots(t)}, raus=csGesperrt(t);
  raus.forEach(b=>{eff[b]=0;});
  const erlaubt=CS_START_BLD.filter(b=>!raus.has(b));
  if(!erlaubt.length)return eff;
  let frei=csPool(t).length-Math.min(CS_MAXCAP,eff.ass||0)
    -erlaubt.reduce((s,b)=>s+Math.min(CS_MAXCAP,eff[b]||0),0);
  for(let i=0;frei>0&&erlaubt.some(b=>(eff[b]||0)<CS_MAXCAP);i++){
    const b=erlaubt[i%erlaubt.length];
    if((eff[b]||0)<CS_MAXCAP){eff[b]=(eff[b]||0)+1;frei--;}
  }
  return eff;
}
// Reichen die freigegebenen Gebäude überhaupt für alle? Bei fünf Plätzen je
// Gebäude sind „nur linke Hälfte" und „eigenen Spawn aussparen" zusammen zu
// eng: es bleiben zwei Startgebäude, also 10 Plätze plus 5 Assassinen für 20
// Spieler. Ohne Warnung fielen fünf still in „nicht zugewiesen".
export function csKapazitaet(t){
  t=t||APP.csTeam;
  const eff=csEffSlots(t),raus=csGesperrt(t);
  const platz=Math.min(CS_MAXCAP,eff.ass||0)
    +CS_START_BLD.filter(b=>!raus.has(b)).reduce((s,b)=>s+Math.min(CS_MAXCAP,eff[b]||0),0);
  const pool=csPool(t).length;
  return{platz,pool,fehl:Math.max(0,pool-platz)};
}

// ── Einstellungsvarianten ─────────────────────────────────────────────────────
// Eine Variante hält alles, was die Auto-Verteilung steuert, und gehört zu einer
// FRAKTION — nicht zu einem Team. Welches Team welche Fraktion spielt, wechselt
// wöchentlich; der Zuschnitt dagegen hängt an der Fraktion, weil die Karte
// asymmetrisch ist: Datenzentren am Ordnungshüter-Spawn, Probenlager am
// Morgenbringer-Spawn. Eine Morgenbringer-Variante auf ein Ordnungshüter-Team zu
// laden ergibt darum keinen Sinn — geladen wird sie auf das Team, das die
// Fraktion gerade spielt.
//
// Die Aufstellung selbst speichert eine Variante nicht: die entsteht beim
// nächsten Auto-Verteilen neu.
export const CS_PRESET_MAX=12;
export function csPresets(){return Array.isArray(APP.csPresets)?APP.csPresets:[];}
// Derselbe Name darf je Fraktion einmal vorkommen. „XP33-Aufstellung alt" gibt
// es sinnvollerweise für beide — ein Namensvergleich allein träfe beim
// Überschreiben die falsche.
export function csPresetFind(name,f){
  return csPresets().findIndex(p=>String(p.name).toLowerCase()===String(name).toLowerCase()&&p.faction===f);
}
export function csPresetSave(){
  const t=APP.csTeam,f=csFaction(t),FL=CS_FACTIONS[f]?.label||f;
  const name=(prompt('Name der Einstellungsvariante (für '+FL+'):','')||'').trim();
  if(!name)return;
  const liste=csPresets().slice();
  const neu={
    id:'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),
    name, faction:f,
    slots:{...csGetSlots(t)},
    verteilung:csVerteilung(), seite:csSeite(t), spawn:csSpawn(t),
  };
  const i=csPresetFind(name,f);
  if(i>=0){
    if(!confirm('„'+name+'" gibt es für '+FL+' schon. Überschreiben?'))return;
    neu.id=liste[i].id; liste[i]=neu;
  }else{
    if(liste.length>=CS_PRESET_MAX){alert('Mehr als '+CS_PRESET_MAX+' Varianten gehen nicht. Lösch erst eine.');return;}
    liste.push(neu);
  }
  APP.csPresets=liste; APP.csPresetSel=neu.id;
  csSaveState();renderPage();
}
export function csPresetLoad(id){
  APP.csPresetSel=id||'';
  const p=csPresets().find(x=>x.id===id);
  if(!p){renderPage();return;}
  const t=APP.csTeam;
  // Fremde Fraktion ist erlaubt, aber fast immer ein Versehen: die Sollstärken
  // sind um den anderen Spawn herum gebaut. Nachfragen statt still übernehmen.
  if(p.faction!==csFaction(t)&&!confirm(
      '„'+p.name+'" ist für '+(CS_FACTIONS[p.faction]?.label||p.faction)+' gespeichert,\n'
      +'Team '+t+' spielt '+(CS_FACTIONS[csFaction(t)]?.label||'?')+'.\n\n'
      +'Die Sollstärken sind auf die andere Kartenseite zugeschnitten. Trotzdem laden?')){
    APP.csPresetSel=''; renderPage(); return;
  }
  // Der Verteilungsmodus gilt für beide Teams, Hälfte und Spawn-Regel je Team.
  if(CS_VERTEILUNG.some(v=>v.k===p.verteilung))APP.csVerteilung=p.verteilung;
  if(!APP.csSeite)APP.csSeite={A:'ganz',B:'ganz'};
  if(!APP.csSpawn)APP.csSpawn={A:'aus',B:'aus'};
  APP.csSeite[t]=CS_SEITEN.some(s=>s.k===p.seite)?p.seite:'ganz';
  APP.csSpawn[t]=CS_SPAWN_REGEL.some(s=>s.k===p.spawn)?p.spawn:'aus';
  // Die Slots zuletzt und mit der Fraktion des ZIELTEAMS gestempelt. Ohne das
  // rechnet csGetSlots sie beim nächsten Zugriff auf die Vorgaben zurück, weil
  // 'f' und 'm' noch aus der gespeicherten Variante stammen — die geladenen
  // Zahlen wären sofort wieder weg.
  if(p.slots&&p.slots.v===5){
    const s={...p.slots,f:csFaction(t),m:csVerteilung()};
    if(t==='B')APP.csSlotsB=s; else APP.csSlotsA=s;
  }
  csSaveState();renderPage();
}
export function csPresetDelete(){
  const p=csPresets().find(x=>x.id===APP.csPresetSel);
  if(!p){alert('Erst eine Variante auswählen.');return;}
  if(!confirm('Variante „'+p.name+'" ('+(CS_FACTIONS[p.faction]?.label||p.faction)+') löschen?'))return;
  APP.csPresets=csPresets().filter(x=>x.id!==p.id);
  APP.csPresetSel='';
  csSaveState();renderPage();
}

// Startgebäude = wo jemand um 0:00 steht · späte Gebäude = wie viele dorthin WECHSELN.
// Die Vorgabe hängt an der FRAKTION, weil die Karte asymmetrisch ist:
// Datenzentren liegen am Ordnungshüter-Spawn, Probenlager am Morgenbringer-Spawn.
//
// Die Verteidigungssysteme stehen auf 1 statt 2: jeder Wechsler wird aus einem
// Startgebäude gezogen, und die Datenzentren sind die einzigen, die abgeben
// können — der Energieturm ist ausgenommen, die Probenlager haben nur einen
// Mann. Bei sechs Wechslern blieb in jedem Datenzentrum genau einer übrig.
// Mit vier Wechslern behalten sie je zwei.
export function csDefaultSlots(f,modus){
  const m=modus||csVerteilung();
  const def=m==='schonend'?1:2;
  if(f==='ordnung')
    // Norden und Mitte halten. Probenlager liegen im gegnerischen Rücken → gar nicht erst hin.
    return{v:5,m,ass:5,kraftturm:5,dc_w:5,dc_o:5,lager1:0,lager2:0,lager3:0,lager4:0,
           serum_nw:1,serum_so:1,def_no:def,def_sw:def};
  // Morgenbringer: Süden sichern (je 1 Mann pro Probenlager = bester Wert pro Kopf),
  // Druck auf den Energieturm, Datenzentren streitig machen.
  return{v:5,m,ass:5,kraftturm:3,dc_w:4,dc_o:4,lager1:1,lager2:1,lager3:1,lager4:1,
         serum_nw:1,serum_so:1,def_no:def,def_sw:def};
}
// null = Standardtext verwenden. Sobald geändert, liegt der eigene Text in APP.csMsg.
export function csGetMsg(){return APP.csMsg===null||APP.csMsg===undefined?csMsgDefault():APP.csMsg;}
export function csMsgInput(el){
  APP.csMsg=el.value;
  csSaveState();
  const c=document.getElementById('cs-msg-count');
  if(c){
    const n=el.value.length;
    c.textContent=n+' / '+CS_MSG_MAX;
    c.style.color=n>CS_MSG_MAX?'var(--loss)':n>CS_MSG_MAX-40?'var(--acc)':'var(--tx3)';
    c.style.fontWeight=n>CS_MSG_MAX?'800':'600';
  }
}
export function csResetMsg(){
  if(!confirm('Text auf die Standardfassung zurücksetzen?\nDeine Änderungen gehen dabei verloren.'))return;
  APP.csMsg=null;csSaveState();renderPage();
}
export function csGetPlan(t){
  const k=(t||APP.csTeam)==='B'?'csPlanB':'csPlanA';
  if(!APP[k])APP[k]={};
  return APP[k];
}
export function csSetPlan(t,v){if(t==='B')APP.csPlanB=v;else APP.csPlanA=v;}
export function csGetSlots(t){
  t=t||APP.csTeam;
  const k=t==='B'?'csSlotsB':'csSlotsA';
  // v!==5 → altes Format · andere Fraktion oder anderer Verteilungsmodus →
  // Vorgaben neu rechnen.
  if(!APP[k]||APP[k].v!==5||APP[k].f!==csFaction(t)||APP[k].m!==csVerteilung())
    APP[k]={...csDefaultSlots(csFaction(t)),f:csFaction(t)};
  return APP[k];
}
export function csGetReady(t){return t==='B'?APP.csReadyB:APP.csReadyA;}
export function csSetReady(t,v){if(t==='B')APP.csReadyB=v;else APP.csReadyA=v;}
export function csFaction(t){return APP.csFaction[t||APP.csTeam]||'morgen';}
export function _csQ(n){return String(n).replace(/'/g,"\\'");}
// Pool für Auto-Verteilung und Gebäudezuweisung: nur wer wirklich mitspielt
// (fest gesetzt + Rotation-Haupt, max. 20). Ersatz und Warteliste bekommen keine
// Gebäudezuweisung mehr — sie stehen als Namensliste in der Aufstellung.
export function csPool(t){
  const g=csRosterGroups(t);
  return[...g.fest,...g.rotationHaupt];
}
export function csIsAss(t,n){const p=csGetPlan(t)[n];return!!(p&&!p.s&&p.d==='viruslab');}
export function csAssassinen(t){return csPool(t).filter(n=>csIsAss(t,n));}
// Wer steht ab 0:00 an diesem Startgebäude (inkl. der Spieler, die später weg wechseln)
export function csAtStart(t,b){const P=csGetPlan(t);return csPool(t).filter(n=>P[n]&&P[n].s===b);}
// Wer wechselt in dieses spät freigegebene Gebäude
export function csAtDest(t,b){const P=csGetPlan(t);return csPool(t).filter(n=>P[n]&&P[n].d===b);}
export function csMoves(t){
  const P=csGetPlan(t);
  return csPool(t).filter(n=>P[n]&&P[n].d&&P[n].d!=='viruslab'&&P[n].s)
    .map(n=>({n,from:P[n].s,to:P[n].d}));
}
export function csUnassigned(t){const P=csGetPlan(t);return csPool(t).filter(n=>!P[n]||(!P[n].s&&!P[n].d));}

// ── Auto-Verteilung ──
export function csAutoAssign(){
  // csEffSlots statt csGetSlots: Kartenhälfte und Spawn-Regel sperren Gebäude
  // und schieben deren Plätze auf die übrigen Startgebäude.
  const t=APP.csTeam, pool=csPool(t), slots=csEffSlots(t);
  if(!pool.length){alert('Für Team '+t+' ist noch niemand zugeordnet.\nErst im Tab „Anmeldung" Spieler auf Team A/B verteilen.');return;}
  const plan={};
  // Verteilt wird nach Stärke, und dafür wird ausdrücklich sortiert. Der Pool
  // selbst taugt dazu nicht: hinter den fest Gesetzten stehen die
  // Rotations-Spieler in der Reihenfolge, wer am längsten aussetzen musste. Wer
  // überhaupt mitspielt, ist eine Frage der Fairness — welche Rolle er bekommt,
  // eine der Stärke. Bei der Vorgabe (15 Fixplätze, 5 Assassinen) ändert das
  // nichts; erst wer die Fixplatz-Zahl senkt, hätte sonst einen Rotations-Spieler
  // statt des Stärksten im Hochsicherheitslabor. Welche Kennzahl gilt, entscheidet
  // der Umschalter „Verteilung nach" (csPower → T1 oder Heldenkraft).
  const nachKraft=[...pool].sort((a,b)=>(csPower(b)||0)-(csPower(a)||0));
  // 1) Stärkste werden Assassinen — kein Startgebäude, Ziel Viruslabor
  const assN=Math.min(CS_MAXCAP,slots.ass||0,pool.length);
  nachKraft.slice(0,assN).forEach(n=>plan[n]={s:null,d:'viruslab'});
  // 2) Rest auf die Startgebäude verteilen (stärkster zuerst in das wichtigste)
  const rest=nachKraft.slice(assN);
  // Reihum statt Gebäude für Gebäude: innerhalb einer Gruppe bekommt erst jedes
  // Gebäude einen Spieler, dann der Reihe nach den zweiten. Vorher lief die Liste
  // in einem Zug durch — reichten die Leute nicht bis zum Ende, blieb das letzte
  // Gebäude ganz leer, während das erste voll war.
  //
  // Gruppen gibt es drei — die Stärke-Leiter hinter den Assassinen:
  //
  //   1. Energieturm (50/s) — er wird voll besetzt, bevor ein Datenzentrum
  //      überhaupt jemanden bekommt. Er bringt mehr als beide Datenzentren
  //      zusammen (je 20/s) und wird am härtesten umkämpft; reihum über alle
  //      drei verteilt bekam er vorher nur jeden dritten Spieler und stand mit
  //      denselben Leuten da wie ein Datenzentrum.
  //   2. Datenzentren — der Rest gleichmäßig, reihum über beide.
  //   3. Probenlager — die Plätze der Schwächsten. Sie bringen mit 15/s am
  //      wenigsten ein und werden nicht umkämpft.
  //
  // Reicht der Kader nicht für alle Plätze, fehlen sie damit zuerst im
  // Probenlager statt verteilt über die ganze Karte. Genau die Lücke ist die
  // billigste; gemeldet wird sie ohnehin von csKapazitaet().
  const caps={};CS_START_BLD.forEach(b=>{caps[b]=Math.min(CS_MAXCAP,slots[b]||0);});
  const maxCap=Math.max(0,...CS_START_BLD.map(b=>caps[b]));
  const reihum=(bs)=>{
    const o=[];
    for(let r=0;r<maxCap;r++)for(const b of bs)if(caps[b]>r)o.push(b);
    return o;
  };
  // Innerhalb einer Runde wird nach T1-Typ getauscht, damit an einem Gebäude
  // nicht nur Tanks stehen (`typenMischen`, dieselbe Logik wie im Wüstensturm).
  //
  // **Jede Gruppe wird für sich gemischt.** Über die Grenze hinweg zu tauschen
  // hieße, jemanden zwischen Energieturm, Datenzentrum und Probenlager zu
  // verschieben — und genau diese Grenzen sind die Stärke-Leiter oben. Der
  // Tausch darf nur entscheiden, an welches Gebäude *derselben* Gruppe jemand
  // geht; am Energieturm steht deshalb genau die Spitze des Feldes, ohne dass
  // der Typ daran etwas ändert (eine Gruppe aus einem Gebäude hat nichts zu
  // tauschen). Gemischt wird damit dort, wo es eine Wahl gibt: zwischen den
  // beiden Datenzentren und zwischen den Probenlagern.
  const gruppeVon=b=>b===CS_TURM?0:(CS_LAGER.includes(b)?2:1);
  const seq=[...reihum([CS_TURM]),...reihum(CS_DZ),...reihum(CS_LAGER)].slice(0,rest.length);
  // **Kein vorgesehenes Gebäude bleibt leer, auch wenn die Leiter gar nicht bis
  // unten reicht.** Bei elf Angemeldeten (5 Assassinen, 6 übrig) verschlänge der
  // Energieturm mit seinen fünf Plätzen sonst fast alles und das zweite
  // Datenzentrum stünde mit 0/s da — teurer als jeder Platz, den der Turm dabei
  // abgibt. Genommen wird deshalb der **schwächste** Platz eines überversorgten
  // Gebäudes: die Spitze am Energieturm bleibt, die Lücke stopft der Rest.
  // Aufgefüllt wird in der Reihenfolge der Leiter — reicht es nicht für alle,
  // fehlt zuerst das Probenlager.
  const zahl=b=>seq.filter(x=>x===b).length;
  for(const fehlt of [CS_TURM,...CS_DZ,...CS_LAGER]){
    if(!caps[fehlt]||zahl(fehlt))continue;
    let i=-1;
    for(let k=seq.length-1;k>=0;k--)if(zahl(seq[k])>1){i=k;break;}
    if(i<0)break;
    seq[i]=fehlt;
  }
  // Stabil nach Gruppe sortieren: der eingesetzte Platz steht sonst mitten im
  // Block des Gebäudes, dem er abgenommen wurde, und ein Schwächerer bekäme das
  // wertvollere Gebäude. Die Reihum-Folge innerhalb einer Gruppe bleibt dabei.
  seq.sort((a,b)=>gruppeVon(a)-gruppeVon(b));
  const csT1Typ=n=>{const p=(APP.data.players||[]).find(x=>x.name===n);return (p&&p.t1_type)||null;};
  const zuweisung=new Map();
  for(let i=0;i<seq.length;){
    let j=i;while(j<seq.length&&gruppeVon(seq[j])===gruppeVon(seq[i]))j++;
    typenMischen(rest.slice(i,j),seq.slice(i,j),csT1Typ).forEach(([n,bk])=>zuweisung.set(n,bk));
    i=j;
  }
  // Wer über die Plätze hinaus übrig bleibt, steht ohne Startgebäude da — wie
  // vorher auch; csKapazitaet() meldet das.
  rest.forEach(n=>{plan[n]={s:zuweisung.get(n)||null,d:null};});
  // 3) Wechsler für die späten Gebäude ziehen. Entfernung spielt keine Rolle —
  // im Spiel wird geportet. Grundregel: das Gebäude mit den meisten
  // verbleibenden Spielern gibt ab (verteilt die Abgaben gleichmäßig), bei
  // Gleichstand das unwichtigere, und nie geht der letzte Spieler.
  // Welche Gebäude überhaupt in Frage kommen, entscheidet der gewählte
  // Verteilungsmodus (CS_VERTEILUNG).
  const modus=csVerteilung();
  const bleibt=b=>rest.filter(n=>plan[n].s===b&&!plan[n].d).length;
  const besetzt=lb=>rest.filter(n=>plan[n].d===lb).length;
  const rang=b=>CS_START_BLD.indexOf(b);
  // Bevorzugte Quellen des Modus zuerst, danach der Rest. Zurück kommt die
  // Liste der Gebäude, aus denen als Nächstes gezogen werden darf.
  function quellenFuer(){
    // 'lager': die Probenlager geben zuerst ab und dürfen dabei leerlaufen —
    // das ist der ausdrücklich gewählte Sinn dieses Modus.
    if(modus==='lager'){
      const voll=CS_LAGER.filter(b=>bleibt(b)>0);
      if(voll.length)return voll;
    }
    // 'turm': der Energieturm gibt zuerst ab, bis er bei einem Mann steht.
    if(modus==='turm'&&bleibt('kraftturm')>1)return['kraftturm'];
    const frei=CS_START_BLD.filter(b=>bleibt(b)>1);
    // 'gleich' behandelt den Energieturm wie jedes andere Gebäude. Sonst gibt er
    // nur ab, wenn es keine andere Quelle gibt.
    if(modus==='gleich')return frei;
    const ohneTurm=frei.filter(b=>b!=='kraftturm');
    return ohneTurm.length?ohneTurm:frei;
  }
  // Auch hier zwei Durchgänge: erst ein Spieler in jedes späte Gebäude, dann auf
  // die Sollstärke auffüllen. Sonst bekommt das erste Gebäude seine vollen zwei,
  // während für das letzte niemand mehr übrig bleibt.
  for(const durchgang of['einer','voll']){
    for(const lb of CS_LATE_BLD){
      const need=Math.min(CS_MAXCAP,slots[lb]||0);
      const soll=durchgang==='einer'?Math.min(1,need):need;
      while(besetzt(lb)<soll){
        const src=quellenFuer().sort((a,b)=>bleibt(b)-bleibt(a)||rang(b)-rang(a))[0];
        if(!src)break;
        const cand=rest.find(n=>plan[n].s===src&&!plan[n].d);  // stärkster dort
        if(!cand)break;
        plan[cand].d=lb;
      }
    }
  }
  // Innerhalb einer Zeitwelle die Ziele so tauschen, dass sich die Pfeile im Bild
  // nicht kreuzen. Spielerisch irrelevant (es wird geportet), macht das
  // Übersichtsbild aber deutlich leichter lesbar.
  const wellen={};
  CS_LATE_BLD.forEach(b=>{(wellen[CS_BLD[b].from]=wellen[CS_BLD[b].from]||[]).push(b);});
  Object.values(wellen).forEach(ziele=>{
    const mover=rest.filter(n=>plan[n].d&&ziele.includes(plan[n].d));
    if(mover.length<2)return;
    const zielSlots=mover.map(n=>plan[n].d).sort((a,b)=>CS_ANCHOR[a].x-CS_ANCHOR[b].x);
    mover.slice().sort((a,b)=>CS_ANCHOR[plan[a].s].x-CS_ANCHOR[plan[b].s].x)
      .forEach((n,i)=>{plan[n].d=zielSlots[i];});
  });
  csSetPlan(t,plan);csSetReady(t,true);
  APP.csSel=null;csSaveState();renderPage();
}
export function csResetLineup(){
  const t=APP.csTeam;
  csSetPlan(t,{});csSetReady(t,false);
  APP.csSel=null;csSaveState();renderPage();
}
// Wochen-Reset: räumt die Team-Einteilung UND beide Aufstellungen.
// Die Aufstellungen müssen mit weg — sie hängen an der Team-Einteilung, und
// ohne sie zeigt csPool() niemanden mehr an, während die Zuweisungen im
// gespeicherten Plan als unsichtbare Karteileichen weiterlaufen.
// Bewusst unberührt: Fraktion, Partnerallianz und der Allianz-Text. Die
// setzt du je Woche selbst, und der Text ist von Hand geschrieben.
export function csResetWoche(){
  const belegt=Object.values(APP.csTeamAssign).filter(Boolean).length;
  const plaene=Object.keys(APP.csPlanA||{}).length+Object.keys(APP.csPlanB||{}).length;
  if(!confirm('Schluchtsturm für die neue Woche zurücksetzen?\n\n'
    +'· Team-Einteilung ('+belegt+' Spieler) wird geleert\n'
    +'· Aufstellungen beider Teams ('+plaene+' Zuweisungen) werden verworfen\n\n'
    +'Fraktion, Startzeiten, Partnerallianz und Allianz-Text bleiben erhalten.'))return;
  APP.csTeamAssign={};
  APP.csAnmeldungClosed=false;
  APP.csPlanA={};APP.csPlanB={};
  APP.csReadyA=false;APP.csReadyB=false;
  APP.csSel=null;
  csSaveState();renderPage();
}

// ── Interaktion ──
export function csSetTeam(t){APP.csTeam=t;APP.csSel=null;renderPage();}
export function csSetView(v){APP.csView=v;APP.csSel=null;renderPage();}
export function csSetFaction(t,f){
  if(APP.csFaction[t]===f)return;
  const hatPlan=Object.keys(csGetPlan(t)).length>0;
  if(hatPlan&&!confirm(`Fraktion für Team ${t} auf ${CS_FACTIONS[f].label} umstellen?\n\nDie Aufstellung wird verworfen — die Vorgaben unterscheiden sich stark:\nOrdnungshüter halten Norden und Mitte, Morgenbringer sichern die Probenlager im Süden.\n\nDie Team-Einteilung bleibt unberührt.`))return;
  APP.csFaction[t]=f;
  csSetPlan(t,{});csSetReady(t,false);
  if(t==='B')APP.csSlotsB=null;else APP.csSlotsA=null;   // Vorgaben der neuen Fraktion ziehen
  csSaveState();renderPage();
}
export function csSelectChip(name){APP.csSel=APP.csSel===name?null:name;renderPage();}
export function csAssign(name,slot){
  const t=APP.csTeam, P=csGetPlan(t);
  if(!P[name])P[name]={s:null,d:null};
  if(slot==='ass'){P[name]={s:null,d:'viruslab'};}
  else if(CS_START_BLD.includes(slot)){P[name].s=slot;if(P[name].d==='viruslab')P[name].d=null;}
  else if(CS_LATE_BLD.includes(slot)){
    if(P[name].d==='viruslab')P[name].d=null;
    P[name].d=slot;
    // Ohne Startgebäude ergibt ein Wechsel keinen Sinn → erstes freies Startgebäude nehmen
    if(!P[name].s)P[name].s=CS_START_BLD.find(b=>csAtStart(t,b).length<CS_MAXCAP)||'kraftturm';
  }
  csSetPlan(t,P);csSetReady(t,true);
  APP.csSel=null;csSaveState();renderPage();
}
export function csClearMove(name){
  const t=APP.csTeam,P=csGetPlan(t);
  if(P[name]&&P[name].d&&P[name].d!=='viruslab')P[name].d=null;
  csSetPlan(t,P);csSaveState();renderPage();
}
export function csMoveTo(slot){if(APP.csSel)csAssign(APP.csSel,slot);}
export function csDragStart(e,name){APP.csSel=name;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',name);}
export function csDrop(e,slot){
  e.preventDefault();e.stopPropagation();
  document.querySelectorAll('.cs-bld').forEach(el=>el.classList.remove('drop-target'));
  if(APP.csSel)csAssign(APP.csSel,slot);
}
export function csChangeSlot(slot,d){
  const slots=csGetSlots(APP.csTeam);
  slots[slot]=Math.max(0,Math.min(CS_MAXCAP,(slots[slot]||0)+d));
  csSaveState();renderPage();
}
// `slot` ist einer der fünf Werte aus REG_WERTE oder null (abmelden). Ein zweiter
// Klick auf denselben Knopf meldet ab. Wer für dieses Team schon als Ersatz
// eingeplant war ('AE'), wird beim Klick auf 'A' wieder gesetzt — abgemeldet erst
// beim nächsten Klick.
//
// Gesetzt und Ersatz sind begrenzt (20 + 10 je Team); 'C' ist der unbegrenzte
// Auffangwert für alle, die keinen Platz bekommen — siehe setTeamAssign im
// Wüstensturm, dort gilt dieselbe Regel.
export function csSetTeamAssign(name,slot){
  if(slot&&!REG_WERTE.includes(slot))return;
  // Wie im Wüstensturm: die C-Knöpfe sind Schalter, beide Zeiten zugleich
  // erlaubt (siehe core/rotation.js).
  if(slot==='AC'||slot==='BC')slot=ohnePlatzUmschalten(APP.csTeamAssign[name],slot);
  else if(slot&&APP.csTeamAssign[name]===slot)slot=null;
  if(slot){
    const meldung=regPlatzPruefen(APP.csTeamAssign,name,slot,CS_MAX_GESETZT,CS_MAX_ERSATZ);
    if(meldung){alert(meldung);return;}
    APP.csTeamAssign[name]=slot;
  }
  else delete APP.csTeamAssign[name];
  csSaveState();renderPage();
}
// Die Einteilung des Wüstensturms ließ sich hier früher als Startpunkt übernehmen
// („⇄ Einteilung aus dem Wüstensturm", kopieren oder verschieben). Der Knopf ist
// raus: die beiden Events haben getrennte Kader, und ein Übernehmen überschrieb die
// Schluchtsturm-Liste in einem Rutsch. Wer beide gleich besetzen will, tut das über
// die Anmeldeliste — die ist seit dem gemeinsamen Modul in beiden Events dieselbe.

// ── Anmeldeschluss (manuell, kein fester Wochentag) ─────────────────────────────
// Anders als beim Wüstensturm (Donnerstag 04:00) ist der CS-Wochentag nicht
// bekannt — deshalb schließt hier ausschließlich ein Knopf die Anmeldung, mit
// dem heutigen Datum als Event-Datum. Sonst identischer Ablauf: computeRoster()
// entscheidet Fest/Rotation/Ersatz/Warteliste, alle vier Gruppen werden als
// Historie in ws_participation geschrieben (mode='cs').
export async function csFreezeTeam(team){
  const registered=csNamen(team).filter(n=>!isInactive(n));
  if(!registered.length)return{team,status:'leer'};
  const{fest,rotationHaupt,rotationErsatz,warteliste}=computeRoster({
    registeredNames:registered,fixedCount:csFixedCount(),
    maxHaupt:CS_MAX_GESETZT,maxErsatz:CS_MAX_ERSATZ,mode:'cs',power:csPower,
    substituteNames:csManuelleErsatzNamen(team)});
  const today=new Date();
  const dateStr=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  await sbPost('ws_events?on_conflict=alliance_id,event_date,team,mode',
    {event_date:dateStr,team,time_slot:csZeit(team),result:'pending',mode:'cs'},
    {prefer:'resolution=ignore-duplicates,return=minimal'});
  const[ev]=await sbGet('ws_events?event_date=eq.'+dateStr+'&team=eq.'+team+'&mode=eq.cs');
  if(!ev)throw new Error('Schluchtsturm-Event vom '+dateStr+' konnte nicht angelegt werden.');
  const locked=await sbPatchRet('ws_events','id=eq.'+ev.id+'&roster_locked_at=is.null',{roster_locked_at:new Date().toISOString()});
  if(!locked.length)return{team,status:'schon-fixiert'};
  const rows=[
    ...fest.map(n=>({player_name:n,fixed:true,substitute:false,waitlisted:false})),
    ...rotationHaupt.map(n=>({player_name:n,fixed:false,substitute:false,waitlisted:false})),
    ...rotationErsatz.map(n=>({player_name:n,fixed:false,substitute:true,waitlisted:false})),
    ...warteliste.map(n=>({player_name:n,fixed:false,substitute:false,waitlisted:true})),
  ].map(r=>({event_id:ev.id,registered:true,played:false,excused:false,...r}));
  try{
    await sbPost('ws_participation?on_conflict=event_id,player_name',rows,{prefer:'resolution=ignore-duplicates,return=minimal'});
  }catch(e){
    await sbPatch('ws_events','id=eq.'+ev.id,{roster_locked_at:null}).catch(()=>{});
    throw e;
  }
  return{team,status:'fixiert',count:rows.length,fest:fest.length,rotationHaupt:rotationHaupt.length,ersatz:rotationErsatz.length,warteliste:warteliste.length};
}
// Prioliste fortschreiben, nachdem der Kader steht und die Daten neu geladen
// sind — dann liefert csRosterGroups() den fixierten Kader statt der Vorschau.
// Gleiche Regel wie im Wüstensturm: +1 für jeden auf 'C', -1 für jeden mit Platz.
export async function csPrioVerrechnen(dateStr){
  const platz=new Set(['A','B'].flatMap(t=>{
    const g=csRosterGroups(t);
    return[...g.fest,...g.rotationHaupt,...g.rotationErsatz];
  }));
  const ohne=csOhnePlatzNamen().filter(n=>!platz.has(n)&&!isInactive(n));
  return prioVerrechnen({mode:'cs',eventDate:dateStr,ohnePlatz:ohne,eingeteilt:[...platz]});
}
// ── Automatischer Anmeldeschluss (Montag 04:00) ─────────────────────────────
// Die Anmeldephase öffnet Samstag und endet Montag 04:00 Ortszeit. Anders als
// beim Wüstensturm gibt es kein im Voraus bekanntes Ziel-Event-Datum — das
// eingefrorene Event bekommt beim Schließen weiterhin das heutige Datum, genau
// wie beim manuellen Knopf `csCloseAnmeldung`. `csMontagCutoff()` liefert immer
// den zuletzt vergangenen Montag 04:00, egal welcher Wochentag gerade ist.
export const CS_CUTOFF_HOUR=4; // Montag, Ortszeit
export function csMontagCutoff(){
  const jetzt=new Date();
  const seitMontag=(jetzt.getDay()+6)%7; // 0=Montag, 6=Sonntag
  const cutoff=new Date(jetzt.getFullYear(),jetzt.getMonth(),jetzt.getDate()-seitMontag,CS_CUTOFF_HOUR,0,0,0);
  if(jetzt<cutoff)cutoff.setDate(cutoff.getDate()-7);
  return cutoff;
}
export function csSchlussVorbei(){return new Date()>=csMontagCutoff();}

// Beim Laden aufgerufen, wie wsRosterCheck. Ruft csFreezeTeam() direkt statt
// über einen Wrapper wie wsFreezeRoster: csFreezeTeam legt das Event bei Bedarf
// selbst an. Idempotent über die DB-Sperre (roster_locked_at=is.null) — mehrfache
// Aufrufe pro Woche (jedes Laden nach dem Cutoff) schreiben nichts doppelt.
export async function csRosterCheck(){
  if(!canAccess('cs'))return;
  if(!csSchlussVorbei())return;
  const res=await Promise.all(['A','B'].map(t=>csFreezeTeam(t)));
  const neu=res.filter(r=>r.status==='fixiert');
  const fix=res.filter(r=>r.status==='fixiert'||r.status==='schon-fixiert');
  if(neu.length){
    const[ev,pa]=await Promise.all([sbGet('ws_events?order=event_date.desc,team.asc'),sbGetAll('ws_participation?order=rank.asc,id.asc')]);
    APP.data.events=ev;APP.data.participation=pa;
    const heute=new Date();
    const heuteStr=`${heute.getFullYear()}-${String(heute.getMonth()+1).padStart(2,'0')}-${String(heute.getDate()).padStart(2,'0')}`;
    await csPrioVerrechnen(heuteStr).catch(e=>console.warn('CS-Prioliste:',(e&&e.message)||e));
  }
  // Die Anzeige folgt der DB, nicht dem lokalen Flag: wer den Schnitt verpasst
  // hat, sieht die Anmeldung trotzdem als geschlossen.
  if(fix.length&&!APP.csAnmeldungClosed){
    APP.csAnmeldungClosed=true;
    csSaveState();
  }
  if(neu.length||fix.length)renderPage();
}

export async function csCloseAnmeldung(){
  const zahl=w=>Object.values(APP.csTeamAssign||{}).filter(v=>v===w).length;
  // Wer für beide Zeiten gemeldet ist ('ABC'), zählt bei beiden mit.
  const ohneZahl=t=>Object.values(APP.csTeamAssign||{}).filter(v=>ohnePlatzFuer(v,t)).length;
  const zeile=t=>'· Team '+t+': '+zahl(t)+' gesetzt, '+zahl(t+'E')+' Ersatz';
  if(!confirm('Schluchtsturm-Anmeldung jetzt schließen?\n\n'
    +zeile('A')+'\n'
    +zeile('B')+'\n'
    +'· Ohne Platz: '+ohneZahl('A')+' für die Zeit von Team A, '+ohneZahl('B')+' für die von Team B\n\n'
    +'Die '+csFixedCount()+' stärksten Gesetzten je Team werden automatisch fest gesetzt, der Rest rotiert. '
    +'Der Kader wird mit dem heutigen Datum in die Datenbank geschrieben und ist danach fix.\n\n'
    +'Die Prioliste wird dabei fortgeschrieben: +1 für jeden auf C, -1 für jeden mit Platz.'))return;
  APP.csAnmeldungClosed=true;
  csSaveState();renderPage();
  try{
    const res=await Promise.all([csFreezeTeam('A'),csFreezeTeam('B')]);
    const[ev,pa]=await Promise.all([sbGet('ws_events?order=event_date.desc,team.asc'),sbGetAll('ws_participation?order=rank.asc,id.asc')]);
    APP.data.events=ev;APP.data.participation=pa;
    const heute=new Date();
    const heuteStr=`${heute.getFullYear()}-${String(heute.getMonth()+1).padStart(2,'0')}-${String(heute.getDate()).padStart(2,'0')}`;
    await csPrioVerrechnen(heuteStr).catch(e=>console.warn('Prioliste:',(e&&e.message)||e));
    renderPage();
    const leer=res.filter(r=>r.status==='leer').map(r=>r.team);
    if(leer.length)alert('Hinweis: Für Team '+leer.join(' und ')+' ist niemand eingeteilt — dieser Kader wurde nicht festgeschrieben.');
  }catch(e){alert('Der Kader konnte nicht in die Datenbank geschrieben werden:\n'+(e&&e.message||e));}
}
// Wieder öffnen: Sperre lösen und den unberührten Kader entfernen — wie bei
// wsReopenAnmeldung bleiben bereits erfasste Teilnahmen/Punkte stehen.
export async function csReopenAnmeldung(){
  if(!confirm('Schluchtsturm-Anmeldung wieder öffnen?\n\nDer zuletzt festgeschriebene Kader wird entfernt.\nBereits erfasste Teilnahmen und Punkte bleiben erhalten.'))return;
  APP.csAnmeldungClosed=false;csSaveState();
  try{
    for(const team of['A','B']){
      const ev=csAktuellesEvent(team);
      if(!ev||!ev.roster_locked_at)continue;
      await sbDelete('ws_participation','event_id=eq.'+ev.id+'&played=is.false&individual_pts=is.null');
      await sbPatch('ws_events','id=eq.'+ev.id,{roster_locked_at:null});
    }
    const[e2,p2]=await Promise.all([sbGet('ws_events?order=event_date.desc,team.asc'),sbGetAll('ws_participation?order=rank.asc,id.asc')]);
    APP.data.events=e2;APP.data.participation=p2;
  }catch(e){alert('Die Fixierung konnte nicht zurückgenommen werden:\n'+(e&&e.message||e));}
  renderPage();
}

// ── Persistenz ──
// csTeamAssign ist die von Hand gepflegte Team-A/B-Einteilung. Der Schlüssel darf nicht
// umbenannt werden und wird beim Laden zusammengeführt — eine bestehende Einteilung
// überlebt damit jedes App-Update.
export function csSaveState(){
  const payload={
    savedAt:new Date().toISOString(),
    csTeamAssign:APP.csTeamAssign,
    csAnmeldungClosed:APP.csAnmeldungClosed,
    csPlanA:APP.csPlanA,csPlanB:APP.csPlanB,
    csSlotsA:APP.csSlotsA,csSlotsB:APP.csSlotsB,
    csReadyA:APP.csReadyA,csReadyB:APP.csReadyB,
    csFaction:APP.csFaction,csPartner:APP.csPartner,csInfoOpen:APP.csInfoOpen,
    csTime:APP.csTime,
    csMsg:APP.csMsg,
    csStrength:APP.csStrength,
    csVerteilung:APP.csVerteilung,
    csSeite:APP.csSeite,csSpawn:APP.csSpawn,csPresets:APP.csPresets,
  };
  try{localStorage.setItem(CS_LS_KEY(),JSON.stringify(payload));}catch(e){}
  plannerPush('cs',payload);
}
export function csLoadState(){
  try{
    const s=plannerResolve('cs',CS_LS_KEY());if(!s)return;
    if(s.csTeamAssign&&typeof s.csTeamAssign==='object')APP.csTeamAssign={...APP.csTeamAssign,...s.csTeamAssign};
    // Nur bekannte Werte übernehmen (REG_WERTE): 'A'/'B' gesetzt, 'AE'/'BE' von
    // Hand als Ersatz eingeplant, 'C' angemeldet ohne Platz. Alles andere käme aus
    // einem Stand, den es nicht mehr gibt, und fiele erst später als unsichtbar
    // fehlender Spieler auf. Die Prüfung darf nicht über csTeamOf laufen — 'C'
    // hat kein Team und würde dabei stillschweigend gelöscht.
    Object.keys(APP.csTeamAssign).forEach(n=>{
      if(!REG_WERTE.includes(APP.csTeamAssign[n]))delete APP.csTeamAssign[n];
    });
    if(s.csAnmeldungClosed!==undefined)APP.csAnmeldungClosed=s.csAnmeldungClosed;
    const okPlan=p=>p&&typeof p==='object'&&Object.values(p).every(v=>v&&typeof v==='object'&&('s'in v)&&('d'in v));
    if(okPlan(s.csPlanA))APP.csPlanA=s.csPlanA;
    if(okPlan(s.csPlanB))APP.csPlanB=s.csPlanB;
    // Nur Sollstärken im aktuellen Format übernehmen. Die Zahl muss mit der in
    // csDefaultSlots mitwachsen, sonst überlebt keine von Hand verstellte
    // Sollstärke einen Neustart.
    if(s.csSlotsA&&s.csSlotsA.v===5)APP.csSlotsA=s.csSlotsA;
    if(s.csSlotsB&&s.csSlotsB.v===5)APP.csSlotsB=s.csSlotsB;
    if(s.csReadyA!==undefined)APP.csReadyA=s.csReadyA;
    if(s.csReadyB!==undefined)APP.csReadyB=s.csReadyB;
    if(s.csFaction)APP.csFaction={...APP.csFaction,...s.csFaction};
    // Nur bekannte Zeiten übernehmen — ein alter Stand darf keine Uhrzeit
    // hinterlassen, für die es keinen Knopf mehr gibt.
    if(s.csTime&&typeof s.csTime==='object')['A','B'].forEach(t=>{if(CS_ZEITEN.includes(s.csTime[t]))APP.csTime[t]=s.csTime[t];});
    if(s.csPartner)APP.csPartner=s.csPartner;
    if(typeof s.csMsg==='string')APP.csMsg=s.csMsg;
    if(s.csInfoOpen!==undefined)APP.csInfoOpen=s.csInfoOpen;
    if(s.csStrength==='hero'||s.csStrength==='t1')APP.csStrength=s.csStrength;
    if(CS_VERTEILUNG.some(v=>v.k===s.csVerteilung))APP.csVerteilung=s.csVerteilung;
    // Wie bei csTime: nur bekannte Werte übernehmen, sonst überlebt eine
    // Einstellung, für die es keinen Knopf mehr gibt.
    ['A','B'].forEach(t=>{
      const se=s.csSeite&&s.csSeite[t]; if(CS_SEITEN.some(x=>x.k===se))APP.csSeite[t]=se;
      const sp=s.csSpawn&&s.csSpawn[t]; if(CS_SPAWN_REGEL.some(x=>x.k===sp))APP.csSpawn[t]=sp;
    });
    if(Array.isArray(s.csPresets))
      APP.csPresets=s.csPresets.filter(p=>p&&p.id&&p.name&&p.slots&&CS_FACTIONS[p.faction]).slice(0,CS_PRESET_MAX);
  }catch(e){}
}

// ── Seite ──
export function pageCS(){
  const v=APP.csView;
  return`
    <div class="stabs">
      <button class="stab${v==='prio'?' on':''}" onclick="csSetView('prio')">⭐ Prio</button>
      <button class="stab${v==='anmeldung'?' on':''}" onclick="csSetView('anmeldung')">Anmeldung</button>
      <button class="stab${v==='aufstellung'?' on':''}" onclick="csSetView('aufstellung')">Aufstellung</button>
      <button class="stab${v==='fraktion'?' on':''}" onclick="csSetView('fraktion')">Fraktion &amp; Skills</button>
      <button class="stab${v==='mail'?' on':''}" onclick="csSetView('mail')">Mail</button>
      <button class="stab" onclick="belegeOeffnen('cs')">📷 Belege</button>
    </div>
    ${v==='prio'?prioView():v==='anmeldung'?csAnmeldung():v==='fraktion'?csFraktionView():v==='mail'?csMailExport():csAufstellung()}`;
}
export function csTeamTabs(){
  return`<div class="ttabs">
    <button class="ttab${APP.csTeam==='A'?' on-a':''}" onclick="csSetTeam('A')">⚔ Team A · ${euZeit(csZeit('A'))}</button>
    <button class="ttab${APP.csTeam==='B'?' on-b':''}" onclick="csSetTeam('B')">⚔ Team B · ${euZeit(csZeit('B'))}</button>
  </div>`;
}

// ── Tab: Anmeldung ──
export function csAnmeldung(){
  const closed=APP.csAnmeldungClosed;
  const players=APP.data.players.filter(p=>!isInactive(p.name)).sort(byRankThenHero);
  const la=players.filter(p=>csTeamOf(APP.csTeamAssign[p.name])==='A');
  const lb=players.filter(p=>csTeamOf(APP.csTeamAssign[p.name])==='B');
  const lc=players.filter(p=>istOhnePlatzWert(APP.csTeamAssign[p.name]));
  const ln=players.filter(p=>!APP.csTeamAssign[p.name]);
  const ta=la.length,tb=lb.length;
  const belegt=w=>Object.values(APP.csTeamAssign||{}).filter(v=>v===w).length;
  // Angemeldet heißt nicht gesetzt: die E-Markierung nimmt jemanden aus der
  // Aufstellung, ohne ihn abzumelden. Beide Zahlen gehören deshalb nebeneinander.
  const eZahl=l=>l.filter(p=>csIstErsatzManuell(p.name)).length;
  const anmeldeZahl=(l)=>`${l.length} angemeldet`+(eZahl(l)?` · ${eZahl(l)} als Ersatz`:'');
  const groupsA=csRosterGroups('A'),groupsB=csRosterGroups('B');
  function rolleVon(name,groups){
    if(groups.fest.includes(name))return{label:'Fest',color:'var(--win)'};
    if(groups.rotationHaupt.includes(name))return{label:'Rotation',color:'var(--acc)'};
    if(groups.rotationErsatz.includes(name))return{label:'Ersatz',color:'var(--tx3)'};
    if(groups.warteliste.includes(name))return{label:'Warteliste',color:'var(--loss)'};
    return null;
  }
  // Die Zeile selbst steht in src/ui/anmeldung.js — Wüstensturm und Schluchtsturm
  // rendern dieselbe. Verschieden bleiben nur Team-Farben, Grenzen und der Handler.
  const zeilenCtx={
    wert:n=>APP.csTeamAssign[n],
    rolle:n=>{const s=csTeamOf(APP.csTeamAssign[n]);return s?rolleVon(n,s==='A'?groupsA:groupsB):null;},
    rel:n=>reliability(n,'cs'),
    bilanz:einsatzBilanzAlle(),
    leistung:leistungAlle(),
    belegt,
    handler:'csSetTeamAssign',
    farbeA:'var(--win)',farbeB:'#2980b9',
    maxGesetzt:CS_MAX_GESETZT,maxErsatz:CS_MAX_ERSATZ,
  };
  return`
    <div class="note ok"><strong>Eigene Einteilung, unabhängig vom Wüstensturm.</strong>
      Beide Events überschneiden sich, deshalb hat jedes seine eigene Team-A/B-Liste.
      Diese hier wird getrennt gespeichert — Auto-Verteilen, Reset und App-Updates fassen sie nicht an.
      Für eine neue Woche leerst du sie über „↺ Neue Woche".</div>
    <div class="note info">Team A und Team B spielen in zwei getrennten Schlachten — zur gleichen oder zu unterschiedlichen Zeiten.
      Mit A oder B meldest du jemanden gesetzt an (je ${CS_MAX_GESETZT}), mit AE oder BE als Ersatzspieler (je ${CS_MAX_ERSATZ}) — Ersatzspieler bekommen keinen Platz in der Aufstellung.
      Wer angemeldet war, aber keinen dieser ${CS_MAX_GESETZT+CS_MAX_ERSATZ} Plätze bekommt, kommt auf AC oder BC — je nachdem, für welches Team er sich gemeldet hat. Das zählt im Reiter „⭐ Prio" des Wüstensturms hoch und er wird nächste Woche vorgeschlagen.
      Die ${csFixedCount()} stärksten Gesetzten je Team sind automatisch fest dabei (Anzahl änderbar in der Aufstellung unter „⚙ Erweitert").</div>
    <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">
      <div style="flex:1;min-width:150px;background:var(--win-l);border:1.5px solid var(--win);border-radius:10px;padding:10px 12px">
        <div style="font-size:11px;font-weight:700;color:var(--win);text-transform:uppercase;letter-spacing:.04em">Team A · ${zeitLang(csZeit('A'))}</div>
        <div style="font-size:12px;color:var(--tx2);margin-top:3px">${belegt('A')}/${CS_MAX_GESETZT} gesetzt · ${belegt('AE')}/${CS_MAX_ERSATZ} Ersatz</div>
      </div>
      <div style="flex:1;min-width:150px;background:#eaf3fb;border:1.5px solid #2980b9;border-radius:10px;padding:10px 12px">
        <div style="font-size:11px;font-weight:700;color:#2980b9;text-transform:uppercase;letter-spacing:.04em">Team B · ${zeitLang(csZeit('B'))}</div>
        <div style="font-size:12px;color:var(--tx2);margin-top:3px">${belegt('B')}/${CS_MAX_GESETZT} gesetzt · ${belegt('BE')}/${CS_MAX_ERSATZ} Ersatz</div>
      </div>
      <div style="flex:1;min-width:150px;background:#f3e9f8;border:1.5px solid #8e44ad;border-radius:10px;padding:10px 12px">
        <div style="font-size:11px;font-weight:700;color:#8e44ad;text-transform:uppercase;letter-spacing:.04em">Ohne Platz · C</div>
        <div style="font-size:12px;color:var(--tx2);margin-top:3px">${lc.length} angemeldet, nicht eingeteilt</div>
      </div>
    </div>
    ${csZeitPicker('A')}
    ${csZeitPicker('B',false)}
    <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <button class="btn btn-out btn-sm" onclick="csResetWoche()" title="Team-Einteilung und Aufstellungen für die neue Woche löschen">↺ Neue Woche</button>
      ${!closed?`<button class="btn btn-ok btn-sm" onclick="csCloseAnmeldung()">Anmeldung schließen</button>`
      :`<span style="color:var(--win);font-weight:700;font-size:12px">✓ Anmeldung geschlossen</span><button class="btn btn-out btn-sm" onclick="csReopenAnmeldung()">Öffnen</button>`}
    </div>
    ${closed?(()=>{
      const kaderZahl=t=>{
        const g=t==='A'?groupsA:groupsB;
        const haupt=g.fest.length+g.rotationHaupt.length;
        return haupt+(g.rotationErsatz.length?' +'+g.rotationErsatz.length+' Ersatz':'')+(g.warteliste.length?' · '+g.warteliste.length+' Warteliste':'');
      };
      return`<div class="note ok" style="margin-bottom:12px">
        <div>🔒 <strong>Kader steht fest</strong></div>
        <div style="margin-top:3px">Team A: ${kaderZahl('A')} · Team B: ${kaderZahl('B')}</div>
        <div style="margin-top:3px">Spätere Änderungen an der Anmeldung ändern daran nichts.</div>
      </div>`;
    })():''}
    <div class="card" style="margin-bottom:12px">
      <div class="ch">👥 Spieler → Team <span class="ch-sub">${ln.length} noch ohne Team</span></div>
      ${(()=>{
        const block=(liste,txt,farbe,bg,rand)=>anmeldeBlock(liste,txt,farbe,bg,rand,zeilenCtx);
        return block(la,`Team A (${anmeldeZahl(la)})`,'var(--win)','#eafaf1','#27ae6022')
          +block(lb,`Team B (${anmeldeZahl(lb)})`,'#2980b9','#eaf3fb','#2980b922')
          +block(lc,`Angemeldet, aber kein Platz (${lc.length})`,'#8e44ad','#f3e9f8','#8e44ad22')
          +block(ln,`Noch nicht angemeldet (${ln.length})`,'var(--tx3)','var(--bg2)','var(--bd)');
      })()}
    </div>`;
}

// ── Tab: Fraktion & Skills ──
export function csFraktionView(){
  const t=APP.csTeam,f=csFaction(t),F=CS_FACTIONS[f];
  const other=f==='ordnung'?CS_FACTIONS.morgen:CS_FACTIONS.ordnung;
  return`
    ${csTeamTabs()}
    <div class="note info">Die Seite wird <strong>pro Match ausgelost</strong> und kann für Team A und Team B unterschiedlich sein.</div>
    ${['A','B'].map(tt=>{const ft=csFaction(tt);return`
    <div style="display:flex;gap:8px;align-items:stretch;margin-bottom:8px">
      <div style="flex:0 0 74px;display:flex;align-items:center;font-size:13px;font-weight:800;color:${tt===t?'var(--acc)':'var(--tx2)'}">Team ${tt}</div>
      ${Object.entries(CS_FACTIONS).map(([k,v])=>`
        <button onclick="csSetFaction('${tt}','${k}')" style="flex:1;padding:10px;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit;
          border:2px solid ${ft===k?v.color:'var(--bd)'};background:${ft===k?v.bg:'var(--card)'};color:${ft===k?v.color:'var(--tx3)'}">
          ${v.label}<div style="font-size:10px;font-weight:500;margin-top:3px">${v.setup}</div>
        </button>`).join('')}
    </div>`;}).join('')}
    <div style="height:6px"></div>
    <div class="card" style="margin-bottom:12px;border:2px solid ${F.color}44">
      <div class="ch" style="background:${F.bg}"><span style="color:${F.color}">⚡ Skills — ${F.label}</span><span class="ch-sub">${F.spawn}</span></div>
      <div class="cb">
        ${F.skills.map(s=>`<div style="padding:8px 0;border-bottom:1px solid var(--bd)">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
            <div style="font-size:13px;font-weight:700;color:${F.color}">${s.n}</div>
            <div style="font-size:11px;font-weight:700;color:var(--acc);white-space:nowrap">${s.cost}</div>
          </div>
          <div style="font-size:11px;color:var(--tx2);margin-top:3px">${s.eff}</div>
        </div>`).join('')}
        <div class="note" style="margin:10px 0 0">🔋 ${CS_ENERGY}</div>
      </div>
    </div>
    <div class="card" style="margin-bottom:12px">
      <div class="ch">🎯 Taktik-Hinweise für ${F.label}</div>
      <div class="cb">
        ${F.tips.map((x,i)=>`<div style="display:flex;gap:10px;align-items:flex-start;margin-bottom:9px">
          <div style="width:24px;height:24px;border-radius:50%;background:${F.color}22;color:${F.color};font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0">${i+1}</div>
          <div style="font-size:12px;color:var(--tx2);line-height:1.45">${x}</div>
        </div>`).join('')}
      </div>
    </div>
    ${f==='morgen'?`<div class="card" style="margin-bottom:12px">
      <div class="ch">🤝 Partnerallianz</div>
      <div class="cb">
        <div style="font-size:12px;color:var(--tx3);margin-bottom:8px">Als Morgenbringer teilt ihr euch die Karte mit einer zweiten Allianz. Name hier eintragen — er landet in der Mail.</div>
        <input type="text" value="${escapeHtml(APP.csPartner)}" placeholder="z. B. Nightfall #2091"
          oninput="APP.csPartner=this.value;csSaveState()"
          style="width:100%;padding:9px 11px;border:1.5px solid var(--bd);border-radius:8px;font-size:13px;font-family:inherit">
      </div>
    </div>`:''}
    <div class="card" style="margin-bottom:12px">
      <div class="ch">🛡 Gegnerische Skills <span class="ch-sub">${other.label} — damit rechnen</span></div>
      <div class="cb">
        ${other.skills.map(s=>`<div style="font-size:12px;color:var(--tx2);padding:5px 0;border-bottom:1px solid var(--bd)">
          <strong style="color:${other.color}">${s.n}</strong> <span style="color:var(--tx3)">(${s.cost})</span><br>
          <span style="font-size:11px">${s.eff}</span></div>`).join('')}
      </div>
    </div>`;
}

// ── Tab: Aufstellung ──
export function csAufstellung(){
  const t=APP.csTeam,f=csFaction(t),F=CS_FACTIONS[f];
  const pool=csPool(t),P=csGetPlan(t),slots=csGetSlots(t);
  // Was Kartenhälfte und Spawn-Regel sperren bzw. daraus aufgefüllt haben.
  // Angezeigt wird die eingestellte Zahl, daneben die tatsächlich benutzte.
  const gesperrt=csGesperrt(t),eff=csEffSlots(t);
  const sel=APP.csSel,unass=csUnassigned(t);
  const V=CS_BLD.viruslab;

  // Eine Zeile der Slot-Einstellung. Gesperrte Gebäude bleiben verstellbar —
  // die Zahl gilt wieder, sobald die Sperre fällt, und wäre sonst verloren.
  function slotRow(b,zusatz){
    const m=CS_BLD[b],ist=Math.min(CS_MAXCAP,slots[b]||0),soll=Math.min(CS_MAXCAP,eff[b]||0);
    const zu=gesperrt.has(b);
    return`<div class="slot-row" style="padding-left:4px${zu?';opacity:.5':''}">
      <div class="slot-label" style="color:${m.color};font-weight:600;font-size:12px${zu?';text-decoration:line-through':''}">${m.dot} ${m.label}${zusatz}</div>
      <div class="slot-btns">
        <button class="slot-btn" onclick="csChangeSlot('${b}',-1)">−</button>
        <div class="slot-num">${ist}${!zu&&soll!==ist?`<span style="color:var(--acc);font-size:10px"> →${soll}</span>`:''}</div>
        <button class="slot-btn" onclick="csChangeSlot('${b}',1)">+</button>
      </div></div>`;
  }

  function chip(name,ctx){
    const p=P[name]||{};
    let badge='';
    if(ctx==='start'&&p.d&&p.d!=='viruslab'){
      const c=csTColor(p.d);
      badge=`<button onclick="event.stopPropagation();csClearMove('${_csQ(name)}')" title="Wechsel entfernen"
        style="font-size:9px;padding:1px 5px;border-radius:4px;border:1px solid ${c}66;background:${c}18;color:${c};font-weight:800;cursor:pointer;white-space:nowrap">→ ${CS_BLD[p.d].short} ${csTLabel(p.d)}</button>`;
    }
    if(ctx==='dest'&&p.s){
      badge=`<span style="font-size:9px;padding:1px 5px;border-radius:4px;background:#7f8c8d18;color:#7f8c8d;font-weight:700;white-space:nowrap">von ${CS_BLD[p.s].short}</span>`;
    }
    return`<div class="player-chip${sel===name?' selected':''}" draggable="true"
      ondragstart="csDragStart(event,'${_csQ(name)}')"
      onclick="event.stopPropagation();csSelectChip('${_csQ(name)}')"
      style="display:inline-flex;align-items:center;gap:4px">
      ${avatarImg(name,18,'border-radius:4px;margin-right:1px','')}<span onclick="event.stopPropagation();openPlayer('${_csQ(name)}')" style="cursor:pointer">${name}</span>
      <span class="chip-t1">${powerTag(name,APP.csStrength)}</span>${badge}
    </div>`;
  }
  function box(b,ctx){
    const m=CS_BLD[b];
    const cap=Math.min(CS_MAXCAP,slots[b]||0);
    const inside=ctx==='dest'?csAtDest(t,b):csAtStart(t,b);
    const over=inside.length>CS_MAXCAP;
    const bleiben=ctx==='start'?inside.filter(n=>!(P[n]&&P[n].d&&P[n].d!=='viruslab')).length:inside.length;
    // Wechseln ALLE weg, steht das Gebäude ab dem letzten Wechsel ohne Besatzung
    // da. Das fällt in der Liste sonst niemandem auf — die Namen stehen ja noch
    // alle drin, nur mit einem Wechsel-Kärtchen daneben.
    const leerAb=ctx==='start'&&inside.length&&!bleiben
      ? inside.map(n=>CS_BLD[P[n].d].from).sort((a,b)=>b-a).map(f=>Math.floor(f/60)+':00')[0]
      : null;
    return`<div class="cs-bld" data-bld="${b}"
      ondragover="event.preventDefault();this.classList.add('drop-target')"
      ondragleave="this.classList.remove('drop-target')"
      ondrop="csDrop(event,'${b}')" onclick="csMoveTo('${b}')"
      style="padding:8px 9px;border:1.5px ${sel?'solid':'dashed'} ${m.color}66;border-radius:8px;background:${m.color}0d;cursor:${sel?'pointer':'default'};margin-bottom:6px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px;margin-bottom:5px">
        <span style="font-size:11px;font-weight:700;color:${m.color}">${m.dot} ${m.label}</span>
        <span style="font-size:10px;color:${over?'var(--loss)':'var(--tx3)'};font-weight:${over?'800':'500'};white-space:nowrap">${inside.length}/${cap}</span>
      </div>
      <div style="font-size:9px;color:var(--tx3);margin-bottom:5px">${m.pts}/s · gesamt ${fmt(csTotal(b))} Pkt${ctx==='start'&&bleiben!==inside.length?` · ab 12:00 noch ${bleiben}`:''}</div>
      ${inside.length?inside.map(n=>chip(n,ctx)).join(''):'<div style="font-size:10px;color:var(--tx3);font-style:italic;text-align:center;padding:4px 0">leer</div>'}
      ${over?`<div style="font-size:9px;color:var(--loss);font-weight:700;text-align:center;margin-top:3px">⚠ über dem Spiel-Limit von 5</div>`:''}
      ${leerAb?`<div style="font-size:9px;color:var(--loss);font-weight:700;text-align:center;margin-top:3px">⚠ ab ${leerAb} unbesetzt — alle wechseln weg</div>`:''}
    </div>`;
  }
  const ass=csAssassinen(t);
  const moves=csMoves(t);
  const placed=pool.filter(n=>P[n]&&(P[n].s||P[n].d)).length;
  const ersatz=csErsatzListe(t);
  const warteliste=csWartelisteNamen(t);

  return`
    ${csTeamTabs()}
    <div style="display:flex;gap:8px;margin-bottom:12px">
      <div style="flex:1;background:${t==='A'?'var(--win-l)':'#eaf3fb'};border:1.5px solid ${t==='A'?'var(--win)':'#2980b9'};border-radius:10px;padding:10px 12px">
        <div style="font-size:11px;font-weight:700;color:${t==='A'?'var(--win)':'#2980b9'};text-transform:uppercase;letter-spacing:.04em">Team ${t} · ${zeitLang(csZeit(t))}</div>
        <div style="font-size:12px;color:var(--tx2);margin-top:3px">${pool.length} auf der Karte${ersatz.length?' · '+ersatz.length+' Ersatz':''}${warteliste.length?' · '+warteliste.length+' Warteliste':''} · ${placed} eingeplant · ${moves.length} Wechsel</div>
      </div>
      <div style="flex:0 0 auto;background:${F.bg};border:1.5px solid ${F.color};border-radius:10px;padding:10px 12px;cursor:pointer" onclick="csSetView('fraktion')">
        <div style="font-size:10px;font-weight:700;color:${F.color};text-transform:uppercase;letter-spacing:.04em">Fraktion</div>
        <div style="font-size:13px;font-weight:800;color:${F.color};margin-top:2px">${F.label}</div>
      </div>
    </div>

    ${csZeitPicker(t)}

    <!-- AUTO-VERTEILEN + KARTE — die zwei Kernaktionen, immer sichtbar -->
    ${strengthPicker(APP.csStrength,'setCsStrength')}
    <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <button class="btn btn-sol" onclick="csAutoAssign()" style="flex:1">⚡ Auto-Verteilen Team ${t}</button>
      <button class="btn btn-out" onclick="csResetLineup()" style="flex:0;white-space:nowrap">↺ Reset</button>
    </div>
    <div style="display:flex;gap:8px;margin-bottom:14px">
      <div class="note info" style="flex:1;text-align:center;cursor:pointer;margin:0;background:#f5f0ff;color:var(--ass);border-color:var(--ass)44" onclick="showCSMap()">🗺 Übersichtsbild · PNG</div>
    </div>

    <!-- ERSATZ & WARTELISTE — automatisch per Rotation, keine Gebäudezuweisung -->
    ${(ersatz.length||warteliste.length)?`<div class="card" style="margin-bottom:12px">
      <div class="ch">🔁 Ersatz &amp; Warteliste <span class="ch-sub">von Hand eingeplant oder per Rotation, kein Platz in der Aufstellung</span></div>
      <div class="cb" style="display:flex;flex-direction:column;gap:8px">
        ${ersatz.length?`<div>
          <div style="font-size:11px;font-weight:700;color:var(--tx3);margin-bottom:4px">Ersatz (${ersatz.length}/${CS_MAX_ERSATZ})</div>
          <div style="display:flex;flex-wrap:wrap;gap:4px">${ersatz.map(n=>`<span class="badge" style="background:var(--bg2);color:var(--tx2);cursor:pointer" onclick="openPlayer('${_csQ(n)}')">${n}</span>`).join('')}</div>
        </div>`:''}
        ${warteliste.length?`<div>
          <div style="font-size:11px;font-weight:700;color:var(--tx3);margin-bottom:4px">Warteliste (${warteliste.length})</div>
          <div style="display:flex;flex-wrap:wrap;gap:4px">${warteliste.map(n=>`<span class="badge" style="background:var(--bg2);color:var(--tx3);cursor:pointer" onclick="openPlayer('${_csQ(n)}')">${n}</span>`).join('')}</div>
        </div>`:''}
      </div>
    </div>`:''}

    <!-- ERWEITERT — manuelle Feinjustierung & Einstellungen, zweitrangig, eingeklappt -->
    <div class="card" style="margin-bottom:12px">
      <div class="ch" style="cursor:pointer" onclick="APP.csAdvOpen=!APP.csAdvOpen;renderPage()">
        <span>⚙ Erweitert · manuelle Aufstellung &amp; Einstellungen</span>
        <span style="font-size:16px">${APP.csAdvOpen?'▲':'▼'}</span>
      </div>
    </div>
    ${APP.csAdvOpen?`
    <!-- EINSTELLUNGEN: FIXPLATZ-ZAHL -->
    <div class="card" style="margin-bottom:12px">
      <div class="ch">Einstellungen <span class="ch-sub">gilt für die ganze Allianz</span></div>
      <div class="cb">
        <div style="font-size:12px;font-weight:600;margin-bottom:6px">Einstellungsvariante <span style="color:var(--tx3);font-weight:400">Team ${t}</span></div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <select class="inp" style="flex:1 1 160px;font-size:12px" onchange="csPresetLoad(this.value)">
            <option value=""${APP.csPresetSel?'':' selected'}>— Variante wählen —</option>
            ${(()=>{
              // Nach Fraktion gruppiert, die des Teams zuerst. Die fremden bleiben
              // sichtbar — verstecken hieße, jemand sucht eine Variante, die da ist.
              const eigen=csFaction(t);
              const grp=(fk)=>{
                const l=csPresets().filter(p=>p.faction===fk);
                if(!l.length)return'';
                return`<optgroup label="${trs(CS_FACTIONS[fk]?.label||fk)}">`
                  +l.map(p=>`<option value="${p.id}"${APP.csPresetSel===p.id?' selected':''}>${escapeHtml(p.name)}</option>`).join('')
                  +`</optgroup>`;
              };
              return grp(eigen)+Object.keys(CS_FACTIONS).filter(k=>k!==eigen).map(grp).join('');
            })()}
          </select>
          <button class="btn btn-sm btn-out" onclick="csPresetSave()">💾 Speichern</button>
          <button class="btn btn-sm btn-out" onclick="csPresetDelete()">🗑</button>
        </div>
        <div style="font-size:11px;color:var(--tx3);margin-top:6px">Speichert Sollstärken, Kartenhälfte, Spawn-Regel und Wechsler-Modus für ${CS_FACTIONS[csFaction(t)]?.label||'?'} — die Fraktion, die Team ${t} gerade spielt. Die Aufstellung selbst entsteht erst beim nächsten Auto-Verteilen neu.</div>

        <div style="font-size:12px;font-weight:600;margin:14px 0 6px">Bespielte Kartenhälfte</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${CS_SEITEN.map(s=>`<button class="btn btn-sm ${csSeite(t)===s.k?'btn-sol':'btn-out'}" style="flex:1 1 30%" onclick="setCsSeite('${s.k}')">${s.label}</button>`).join('')}
        </div>
        <div style="font-size:11px;color:var(--tx3);margin-top:6px">${CS_SEITEN.find(s=>s.k===csSeite(t)).hint} Energieturm und Labor liegen auf der Mittelachse und bleiben immer dabei.</div>

        <div style="font-size:12px;font-weight:600;margin:14px 0 6px">Gebäude an den Spawnzonen</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${CS_SPAWN_REGEL.map(s=>`<button class="btn btn-sm ${csSpawn(t)===s.k?'btn-sol':'btn-out'}" style="flex:1 1 30%" onclick="setCsSpawn('${s.k}')">${s.label}</button>`).join('')}
        </div>
        <div style="font-size:11px;color:var(--tx3);margin-top:6px">${CS_SPAWN_REGEL.find(s=>s.k===csSpawn(t)).hint}</div>
        ${(()=>{const k=csKapazitaet(t);return k.fehl?`<div style="font-size:11px;color:var(--loss);font-weight:600;margin-top:6px">⚠ Zu eng: die freigegebenen Gebäude fassen ${k.platz} Spieler, im Kader stehen ${k.pool}. ${k.fehl} bekämen kein Gebäude. Gib eine Hälfte oder die Spawn-Regel wieder frei.</div>`:'';})()}

        <div class="slot-row" style="margin-top:14px">
          <div class="slot-label" style="font-weight:600;font-size:12px">Fest gesetzte Spieler <span style="color:var(--tx3);font-weight:400">von ${CS_MAX_GESETZT} Hauptplätzen je Team</span></div>
          <div class="slot-btns">
            <button class="slot-btn" onclick="changeCsFixedCount(-1)">−</button>
            <div class="slot-num">${csFixedCount()}</div>
            <button class="slot-btn" onclick="changeCsFixedCount(1)">+</button>
          </div>
        </div>
        <div style="font-size:11px;color:var(--tx3);margin-top:6px">Die stärksten Angemeldeten in dieser Zahl sind bei jeder Anmeldung automatisch dabei — der Rest rotiert fair.</div>

        <div style="font-size:12px;font-weight:600;margin:14px 0 6px">Wechsler für die späten Gebäude</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${CS_VERTEILUNG.map(v=>`<button class="btn btn-sm ${csVerteilung()===v.k?'btn-sol':'btn-out'}" style="flex:1 1 45%" onclick="setCsVerteilung('${v.k}')">${v.label}</button>`).join('')}
        </div>
        <div style="font-size:11px;color:var(--tx3);margin-top:6px">${CS_VERTEILUNG.find(v=>v.k===csVerteilung()).hint}</div>
        <div style="font-size:11px;color:var(--tx3);margin-top:4px">Greift beim nächsten Auto-Verteilen. Ein Wechsel setzt die Sollstärken unten auf die Vorgaben zurück.</div>
      </div>
    </div>

    <!-- SLOTS -->
    <div class="card" style="margin-bottom:12px">
      <div class="ch">Spieler-Slots <span class="ch-sub">Team ${t} · max. ${CS_MAXCAP} pro Gebäude</span></div>
      <div class="cb">
        <div class="slot-row" style="padding-left:4px">
          <div class="slot-label" style="color:var(--ass);font-weight:700;font-size:12px">⚔ Assassinen</div>
          <div class="slot-btns">
            <button class="slot-btn" onclick="csChangeSlot('ass',-1)">−</button>
            <div class="slot-num">${Math.min(CS_MAXCAP,slots.ass||0)}</div>
            <button class="slot-btn" onclick="csChangeSlot('ass',1)">+</button>
          </div>
        </div>
        <div style="font-size:10px;font-weight:800;color:var(--tx3);text-transform:uppercase;letter-spacing:.06em;margin:10px 0 4px">Startgebäude</div>
        ${CS_START_BLD.map(b=>slotRow(b,'')).join('')}
        <div style="font-size:10px;font-weight:800;color:var(--tx3);text-transform:uppercase;letter-spacing:.06em;margin:10px 0 4px">Wechsel dorthin</div>
        ${CS_LATE_BLD.map(b=>slotRow(b,` <span style="color:var(--tx3);font-weight:500">ab ${csTLabel(b)}</span>`)).join('')}
        ${gesperrt.size?`<div style="font-size:11px;color:var(--tx3);margin-top:8px">Durchgestrichene Gebäude sind durch Kartenhälfte oder Spawn-Regel gesperrt. Ihre Plätze sind auf die übrigen Startgebäude verteilt — die zweite Zahl zeigt, womit die Auto-Verteilung wirklich rechnet.</div>`:''}
      </div>
    </div>
    ${sel?`<div class="move-hint">„${sel}" ausgewählt — Gebäude antippen zum Zuweisen</div>`:''}

    ${unass.length?`<div class="card" style="margin-bottom:12px;border:2px solid var(--acc)">
      <div class="ch">🎒 Ohne Zuweisung <span class="ch-sub">${unass.length} Spieler</span></div>
      <div style="padding:8px 10px">${unass.map(n=>chip(n,'start')).join('')}</div>
    </div>`:''}

    <!-- ASSASSINEN -->
    <div class="zc ass" style="grid-column:1/-1;margin-bottom:12px;border:2px solid var(--ass)">
      <div class="zc-hd">
        <div><div class="zc-name" style="color:var(--ass)">⚔ Assassinen — kein festes Startgebäude</div>
        <div class="zc-pts">Stärkste Spieler · ab 12:00 geschlossen ins Viruslabor</div></div>
        <div class="zc-count" style="background:var(--ass)22;color:var(--ass)">${ass.length}/${Math.min(CS_MAXCAP,slots.ass||0)}</div>
      </div>
      <div class="cs-bld" data-bld="ass"
        ondragover="event.preventDefault();this.classList.add('drop-target')"
        ondragleave="this.classList.remove('drop-target')"
        ondrop="csDrop(event,'ass')" onclick="csMoveTo('ass')"
        style="padding:8px 9px;border:1.5px ${sel?'solid':'dashed'} ${V.color}66;border-radius:8px;background:${V.color}0d;cursor:${sel?'pointer':'default'}">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px;margin-bottom:5px">
          <span style="font-size:11px;font-weight:700;color:${V.color}">${V.dot} Ziel ab 12:00 · ${V.label}</span>
          <span style="font-size:10px;color:var(--tx3)">${V.pts}/s</span>
        </div>
        ${ass.length?ass.map(n=>chip(n,'ass')).join(''):'<div style="font-size:10px;color:var(--tx3);font-style:italic;text-align:center;padding:4px 0">leer</div>'}
      </div>
      <div style="margin-top:8px;font-size:11px;color:var(--tx2);line-height:1.5">
        <strong style="color:var(--ass)">Auftrag:</strong> sie stehen nirgends fest. Bis 12:00 sichern sie flexibel die
        Gebäude, die gerade unter Druck stehen — <strong>ab 12:00 alle geschlossen ins Viruslabor</strong> und bis zum Ende halten.
      </div>
    </div>

    <!-- STARTGEBÄUDE -->
    <div class="zc oil" style="grid-column:1/-1;margin-bottom:10px">
      <div class="zc-hd">
        <div><div class="zc-name">🚩 Startaufstellung · ab 0:00</div>
        <div class="zc-pts">Diese 7 Gebäude sind von Beginn an offen</div></div>
        <div class="zc-count" style="background:rgba(0,0,0,.06)">${CS_START_BLD.reduce((s,b)=>s+csAtStart(t,b).length,0)}</div>
      </div>
      ${CS_START_BLD.map(b=>box(b,'start')).join('')}
    </div>

    <!-- WECHSEL -->
    <div class="zc med" style="grid-column:1/-1;margin-bottom:10px">
      <div class="zc-hd">
        <div><div class="zc-name">🔄 Wechsel bei Freischaltung</div>
        <div class="zc-pts">Serumfabriken ab 5:00 · Verteidigungssysteme ab 8:00</div></div>
        <div class="zc-count" style="background:rgba(0,0,0,.06)">${moves.length}</div>
      </div>
      <div class="note info" style="margin:0 0 8px;font-size:11px">
        Hierhin wird <strong>nur aus einem Startgebäude</strong> gewechselt. Wer hier steht, zieht zur genannten Minute um —
        sein Startgebäude zeigt den Wechsel als Badge.
      </div>
      ${CS_LATE_BLD.map(b=>box(b,'dest')).join('')}
    </div>


    <div class="card" style="margin-bottom:12px">
      <div class="ch">⏱ Ablauf</div>
      <div class="cb">
        ${CS_PHASES.map(p=>`<div style="display:flex;gap:10px;align-items:flex-start;margin-bottom:8px">
          <div style="min-width:44px;font-size:12px;font-weight:800;color:var(--primary)">${p.t}</div>
          <div style="font-size:11px;color:var(--tx2);line-height:1.45">${p.desc}</div>
        </div>`).join('')}
      </div>
    </div>

    ${csBuildingInfoCard()}

    <div style="display:flex;gap:8px;margin-bottom:12px">
      <div class="note info" style="flex:1;text-align:center;cursor:pointer;margin:0" onclick="csSetView('mail')">✉ Mail-Export</div>
    </div>
    `:''}`;
}

export function csBuildingInfoCard(){
  const open=APP.csInfoOpen;
  const rows=CS_ALL_BLD.map(b=>{
    const m=CS_BLD[b];
    return`<tr>
      <td style="white-space:nowrap;font-weight:600;color:${m.color}">${m.dot} ${m.label}</td>
      <td style="white-space:nowrap;font-weight:700;color:var(--win)">${m.pts}/s</td>
      <td style="white-space:nowrap">${m.from?Math.floor(m.from/60)+':00':'Start'}</td>
      <td style="white-space:nowrap;font-weight:600">${fmt(csTotal(b))}</td>
      <td style="font-size:10px;color:var(--tx2)">${m.eff}</td>
    </tr>`;
  }).join('');
  const poolPts=CS_ALL_BLD.reduce((a,b)=>a+csTotal(b),0);
  return`<div class="card" style="margin-bottom:12px">
    <div class="ch" style="cursor:pointer" onclick="APP.csInfoOpen=!APP.csInfoOpen;csSaveState();renderPage()">
      <span>🏛 Gebäude-Übersicht</span><span style="font-size:16px">${open?'▲':'▼'}</span>
    </div>
    ${open?`<div class="cb">
      <div style="font-size:11px;color:var(--tx3);margin-bottom:10px">
        12 eroberbare Gebäude · Gesamtpool bei durchgehender Kontrolle: <strong style="color:var(--win)">${fmt(poolPts)} Punkte</strong> in 30 Minuten.
      </div>
      <div class="scroll-x">
        <table style="font-size:11px">
          <thead><tr><th>Gebäude</th><th>Pkt/s</th><th>Ab</th><th>Gesamt</th><th>Effekt</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`:''}
  </div>`;
}

// ── Übersichtsbild ──
// Ein Bild: Karte in der Mitte, Namen in den Seitenspalten, farbige Pfeile für jeden
// Wechsel (grün 5:00 · orange 8:00 · lila 12:00) und darunter der Wechsel-Fahrplan.
export const CS_MAP_W=388, CS_MAP_H=537, CS_S=1.30;
export const CS_ANCHOR={
  dc_w:     {x:112,y:118,side:'l'},
  kraftturm:{x:194,y:222,side:'l'},
  serum_nw: {x:72, y:240,side:'l'},
  def_sw:   {x:72, y:322,side:'l'},
  lager1:   {x:50, y:398,side:'l'},
  lager2:   {x:146,y:398,side:'l'},
  dc_o:     {x:274,y:118,side:'r'},
  def_no:   {x:317,y:240,side:'r'},
  viruslab: {x:194,y:307,side:'r'},
  serum_so: {x:317,y:322,side:'r'},
  lager3:   {x:242,y:398,side:'r'},
  lager4:   {x:338,y:398,side:'r'},
};
// Spawn-Bereiche auf dem Bild: Ordnungshüter oben, Morgenbringer unten (2 Spawns,
// einer davon gehört der Partnerallianz).
export const CS_SPAWN={
  ordnung:[{x:194,y:42}],
  morgen: [{x:76, y:494},{x:283,y:494}],
};
export function csMapSvg(t){
  const MW=Math.round(CS_MAP_W*CS_S), MH=Math.round(CS_MAP_H*CS_S);
  const GUT=176, TOP=32, mapX=GUT;
  const P=t?csGetPlan(t):{};
  const moves=t?csMoves(t):[];
  const ass=t?csAssassinen(t):[];
  // Das Bild ist bewusst durchgehend englisch — siehe trEN(). Deshalb stehen hier
  // keine deutschen Wörter, auch nicht in zusammengesetzten Texten.
  // csPool() enthält seit der Rotation nur noch fest gesetzte + Rotation-Haupt-
  // Spieler. Ersatz bekommt keine Gebäudezuweisung und steht deshalb auf keiner
  // Karte — ohne diese Zeilen fehlte er im Bild ganz, obwohl er zum Kader gehört.
  // Er steht bewusst hinter den Assassinen, also am Ende des Fahrplans.
  const ersatz=t?csErsatzListe(t):[];
  // Eine Zeile fasst rund 120 Zeichen; längere Listen laufen sonst rechts aus dem
  // Kasten. Fortsetzungszeilen bekommen keine Kapsel, nur den eingerückten Text.
  const ersatzZeilen=[];
  if(ersatz.length){
    const kopf=`${trEN('Ersatz')} (${ersatz.length}) — ${trEN('Einsatz nicht gesichert')}: `;
    // Umgebrochen wird zwischen zwei Namen, nicht hinter dem Komma: sonst hinge
    // am Zeilenende ein Trennzeichen ohne Folgenamen.
    let zeile=[],len=kopf.length;
    ersatz.forEach(n=>{
      if(zeile.length&&len+2+n.length>120){ersatzZeilen.push(zeile.join(', '));zeile=[];len=0;}
      len+=(zeile.length?2:0)+n.length;
      zeile.push(n);
    });
    if(zeile.length)ersatzZeilen.push(zeile.join(', '));
    ersatzZeilen[0]=kopf+ersatzZeilen[0];
  }
  const legendRows=[...moves.map(m=>({t:csTLabel(m.to),c:csTColor(m.to),
      txt:`${m.n}: ${trEN(CS_BLD[m.from].label)} → ${trEN(CS_BLD[m.to].label)}`})),
    ...(ass.length?[{t:'12:00',c:'#7c3aed',txt:`${trEN('Assassinen')} (${ass.join(', ')}) → ${trEN('Hochsicherheitslabor')}`}]:[]),
    ...ersatzZeilen.map((txt,i)=>({t:i?'':'SUBS',c:'#5b6879',txt}))];
  const LEG=legendRows.length?34+legendRows.length*14+10:14;
  const W=GUT*2+MW, H=TOP+MH+LEG;

  // Wer steht auf welcher Karte
  function occ(b){
    if(!t)return[];
    const mit=(n,tag,c)=>({n,tag,c});
    // Die Öffnungszeit steht schon in der Kopfzeile der Karte — csTLabel(b) ist
    // dieselbe Zahl. Am Spieler gehört sie in das Gebäude, das er VERLÄSST: dort
    // sagt sie ihm, wann er losmuss. Im Zielgebäude bleibt nur, woher er kommt.
    if(b==='viruslab')return ass.map(n=>mit(n,null,null));
    if(CS_LATE_BLD.includes(b))
      return csAtDest(t,b).map(n=>mit(n,P[n]&&P[n].s?'from '+trEN(CS_BLD[P[n].s].short):null,csTColor(b)));
    return csAtStart(t,b).map(n=>{
      const d=P[n]&&P[n].d&&P[n].d!=='viruslab'?P[n].d:null;
      return mit(n,d?'→ '+trEN(CS_BLD[d].short)+' '+csTLabel(d):null,d?csTColor(d):null);
    });
  }
  const ROW=n=>n.some(z=>z.tag)?18:13;
  // Grundlinie der ersten Namenszeile. Sie muss unter der Kopfzeile bleiben
  // (Punkte/s, rechts ggf. ASSASSINEN, Grundlinie 26) — bei engem Zeilenraster
  // liefe der erste Name sonst hinein, seit im Hochsicherheitslabor keine
  // Zeitmarke mehr an den Namen hängt und die Zeilen dichter stehen.
  const HEAD=n=>Math.max(17+ROW(n),36);
  // Wechseln ALLE weg, steht das Startgebäude ab dem letzten Wechsel ohne
  // Besatzung da. Im Bild sieht man das sonst nicht: die Namen stehen alle noch
  // in der Karte, nur mit einem Wechsel-Vermerk daneben.
  function leerAbKarte(b,ns){
    if(!t||!CS_START_BLD.includes(b)||!ns.length)return null;
    const ds=ns.map(z=>P[z.n]&&P[z.n].d);
    if(!ds.every(d=>d&&d!=='viruslab'))return null;
    return Math.floor(Math.max(...ds.map(d=>CS_BLD[d].from))/60)+':00';
  }
  function layout(side){
    const keys=CS_ALL_BLD.filter(b=>CS_ANCHOR[b].side===side).sort((a,b)=>CS_ANCHOR[a].y-CS_ANCHOR[b].y);
    const out=[];let prev=-999;
    keys.forEach(b=>{
      // +14 statt +8 wenn Badges dabei sind — sonst wird die Badge-Zeile unter dem
      // letzten Namen vom Kartenrand abgeschnitten.
      const ns=occ(b), leer=leerAbKarte(b,ns);
      const h=HEAD(ns)+(Math.max(1,ns.length)-1)*ROW(ns)+(ns.some(z=>z.tag)?15:8)+(leer?10:0);
      let y=CS_ANCHOR[b].y*CS_S-h/2;
      if(y<prev+9)y=prev+9;
      if(y<2)y=2;
      out.push({b,y,h,ns,leer});prev=y+h;
    });
    // Keine Karte darf unter den Kartenrand rutschen. Darunter liegt der
    // Wechsel-Fahrplan, und der wird nach den Karten gezeichnet — er deckt die
    // untersten Namen zu, statt selbst verdeckt zu werden. Betroffen ist immer die
    // letzte Karte einer Spalte: Probenlager I und II stehen beide auf y=398, das
    // zweite wird also grundsätzlich unter das erste geschoben.
    //
    // Geschoben wird von unten nach oben, und jede Karte gibt die Grenze für die
    // darüber vor. Der frühere Lauf war wirkungslos: er rückte zuerst die unterste
    // Karte an ihren noch unverschobenen Vorgänger heran (also um 0) und erst
    // danach den Vorgänger — der gewonnene Platz kam bei der untersten nie an.
    //
    // Passt die Spalte auch dicht gepackt nicht mehr in die Karte, bleibt es beim
    // Überstand: Karten übereinander zu schieben wäre nicht besser.
    const gesamt=out.reduce((s,o)=>s+o.h,0)+Math.max(0,out.length-1)*9;
    if(gesamt<=MH){
      let grenze=MH;
      for(let i=out.length-1;i>=0;i--){
        if(out[i].y+out[i].h>grenze)out[i].y=grenze-out[i].h;
        grenze=out[i].y-9;
      }
    }
    return out;
  }
  function card(o,side){
    const b=o.b,m=CS_BLD[b],isAss=b==='viruslab';
    const x=side==='l'?8:mapX+MW+12, w=GUT-20;
    const col=m.color, ax=mapX+CS_ANCHOR[b].x*CS_S, ay=TOP+CS_ANCHOR[b].y*CS_S;
    const cy=TOP+o.y+o.h/2, lx=side==='l'?x+w:x, rh=ROW(o.ns), hd=HEAD(o.ns);
    return`<g>
      <line x1="${lx}" y1="${cy}" x2="${ax}" y2="${ay}" stroke="${col}" stroke-width="1.2" stroke-opacity=".7" stroke-dasharray="3,2"/>
      <circle cx="${ax}" cy="${ay}" r="4" fill="${col}" stroke="#fff" stroke-width="1.4"/>
      <rect x="${x}" y="${TOP+o.y}" width="${w}" height="${o.h}" rx="6" fill="#fff" stroke="${col}" stroke-width="${isAss?2.2:1.3}"/>
      <path d="M${x+6},${TOP+o.y} h${w-12} a6,6 0 0 1 6,6 v11 h${-w} v-11 a6,6 0 0 1 6,-6 z" fill="${col}"/>
      <text x="${x+w/2}" y="${TOP+o.y+12}" font-size="9.5" font-weight="800" fill="#fff" text-anchor="middle" font-family="sans-serif">${escapeHtml(trEN(m.label))}</text>
      <text x="${x+5}" y="${TOP+o.y+26}" font-size="8" font-weight="700" fill="${col}" font-family="sans-serif">${m.pts}/s${m.from?' · from '+Math.floor(m.from/60)+':00':''}</text>
      ${isAss?`<text x="${x+w-5}" y="${TOP+o.y+26}" font-size="8" font-weight="800" fill="#7c3aed" text-anchor="end" font-family="sans-serif">${escapeHtml(trEN('Assassinen').toUpperCase())}</text>`:''}
      ${o.ns.length?o.ns.map((z,i)=>{
        const yy=TOP+o.y+hd+i*rh;
        const nm=z.n.length>19?z.n.slice(0,18)+'…':z.n;
        return`<text x="${x+w/2}" y="${yy}" font-size="9.5" font-weight="700" fill="#1d2b3a" text-anchor="middle" font-family="sans-serif">${escapeHtml(nm)}</text>`+
          (z.tag?`<text x="${x+w/2}" y="${yy+8.5}" font-size="8" font-weight="800" fill="${z.c}" text-anchor="middle" font-family="sans-serif">${escapeHtml(z.tag)}</text>`:'');
      }).join(''):`<text x="${x+w/2}" y="${TOP+o.y+hd}" font-size="8.5" font-style="italic" fill="#8892a4" text-anchor="middle" font-family="sans-serif">${escapeHtml(trEN('frei'))}</text>`}
      ${o.leer?`<text x="${x+w/2}" y="${TOP+o.y+o.h-4}" font-size="8" font-weight="800" fill="#c0392b" text-anchor="middle" font-family="sans-serif">${escapeHtml(trEN('unbesetzt ab')+' '+o.leer)}</text>`:''}
    </g>`;
  }
  function arrows(){
    let g='<defs>';
    ['#27ae60','#e67e22','#7c3aed'].forEach((c,i)=>{
      g+=`<marker id="csah${i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`;
    });
    g+='</defs>';
    const mi={'#27ae60':0,'#e67e22':1,'#7c3aed':2};
    moves.forEach(m=>{
      const a=CS_ANCHOR[m.from],b=CS_ANCHOR[m.to],c=csTColor(m.to);
      const x1=mapX+a.x*CS_S,y1=TOP+a.y*CS_S,x2=mapX+b.x*CS_S,y2=TOP+b.y*CS_S;
      const mx=(x1+x2)/2,my=(y1+y2)/2,dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1;
      const cx=mx-dy/len*26,cy=my+dx/len*26;
      g+=`<path d="M${x1},${y1} Q${cx},${cy} ${x2},${y2}" fill="none" stroke="${c}" stroke-width="2.6" stroke-opacity=".95" marker-end="url(#csah${mi[c]})"/>`;
      const lx=(x1+2*cx+x2)/4,ly=(y1+2*cy+y2)/4;
      g+=`<rect x="${lx-17}" y="${ly-8}" width="34" height="16" rx="8" fill="${c}"/>`;
      g+=`<text x="${lx}" y="${ly+3.5}" font-size="9.5" font-weight="800" fill="#fff" text-anchor="middle" font-family="sans-serif">${csTLabel(m.to)}</text>`;
    });
    if(ass.length){
      const v=CS_ANCHOR.viruslab;
      const x2=mapX+v.x*CS_S,y2=TOP+v.y*CS_S;
      const x1=mapX+194*CS_S,y1=TOP+150*CS_S;
      g+=`<path d="M${x1},${y1} L${x2},${y2-9}" fill="none" stroke="#7c3aed" stroke-width="3.4" stroke-opacity=".95" marker-end="url(#csah2)"/>`;
      g+=`<rect x="${x1-58}" y="${y1-27}" width="116" height="20" rx="10" fill="#7c3aed"/>`;
      g+=`<text x="${x1}" y="${y1-13}" font-size="10.5" font-weight="800" fill="#fff" text-anchor="middle" font-family="sans-serif">${escapeHtml(trEN('Assassinen').toUpperCase())} 12:00</text>`;
    }
    return g;
  }
  // Spawn-Bereiche beschriften. Die eigene Seite wird farbig hervorgehoben,
  // die gegnerische bleibt gedämpft.
  function spawns(){
    const eigene=t?csFaction(t):null;
    let g='';
    Object.entries(CS_SPAWN).forEach(([fk,pos])=>{
      const wir=eigene===fk;
      const col=wir?CS_FACTIONS[fk].color:'#3d4a5c';
      // Bei den Morgenbringern gehören BEIDE unteren Spawns zur eigenen Seite —
      // einer davon der Partnerallianz. Deshalb „unsere Seite" statt „wir".
      const zusatz=!t?'':wir?(pos.length>1?' · OUR SIDE':' · US'):' · ENEMY';
      const label=trEN(CS_FACTIONS[fk].label).toUpperCase()+zusatz;
      // 5.0 pro Zeichen war zu knapp: "DAWNBRINGERS · OUR SIDE" misst 118.9px und lief
      // aus der 115px-Kapsel heraus. 5.4 plus 12px Innenabstand deckt den längsten Fall.
      const w=Math.max(112,label.length*5.4+12), h=17;
      pos.forEach(p=>{
        const cx=mapX+p.x*CS_S, cy=TOP+p.y*CS_S;
        g+=`<rect x="${cx-w/2}" y="${cy-h/2}" width="${w}" height="${h}" rx="8"
             fill="${col}" fill-opacity="${wir?0.95:0.72}" stroke="#fff" stroke-width="${wir?1.8:1}"${wir?'':' stroke-dasharray="4,2"'}/>`;
        g+=`<text x="${cx}" y="${cy+4}" font-size="8.5" font-weight="800" fill="#fff" text-anchor="middle" font-family="sans-serif">${escapeHtml(label)}</text>`;
      });
    });
    return g;
  }
  const F=t?CS_FACTIONS[csFaction(t)]:null;
  const title=t?`${trEN('Schluchtsturm')} · Team ${t} · ${zeitLang(csZeit(t))}${F?' · '+trEN(F.label):''}`
             :`${trEN('Schluchtsturm')} · ${trEN('Gebäude')}`;
  const legend=legendRows.length?`
    <rect x="10" y="${TOP+MH+8}" width="${W-20}" height="${LEG-16}" rx="8" fill="#fff" stroke="#c9d2e0"/>
    <text x="20" y="${TOP+MH+25}" font-size="10.5" font-weight="800" fill="#2c3e6b" font-family="sans-serif">${escapeHtml(trEN('WECHSEL-FAHRPLAN'))}</text>
    ${legendRows.map((r,i)=>`
      ${r.t?`<rect x="20" y="${TOP+MH+33+i*14}" width="36" height="12" rx="6" fill="${r.c}"/>
      <text x="38" y="${TOP+MH+42+i*14}" font-size="8" font-weight="800" fill="#fff" text-anchor="middle" font-family="sans-serif">${escapeHtml(r.t)}</text>`:''}
      <text x="63" y="${TOP+MH+42+i*14}" font-size="9.5" fill="#1d2b3a" font-family="sans-serif">${escapeHtml(r.txt)}</text>`).join('')}`:'';
  return`<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;display:block;margin:0 auto;border-radius:10px;border:1px solid #c9d2e0" xmlns="http://www.w3.org/2000/svg">
    <rect width="${W}" height="${H}" fill="#f4f6fa"/>
    <rect width="${W}" height="26" fill="#2c3e6b"/>
    <text x="${W/2}" y="18" font-size="12.5" font-weight="800" fill="#fff" text-anchor="middle" font-family="sans-serif">${escapeHtml(title)}</text>
    <image href="assets/cs_map_bg.png" x="${mapX}" y="${TOP}" width="${MW}" height="${MH}" preserveAspectRatio="none"/>
    ${spawns()}
    ${t?arrows():''}
    ${layout('l').map(o=>card(o,'l')).join('')}
    ${layout('r').map(o=>card(o,'r')).join('')}
    ${legend}
  </svg>`;
}
export function showCSMap(){
  const t=APP.csTeam;
  const ex=document.getElementById('csmap');if(ex)ex.remove();
  const d=document.createElement('div');
  d.id='csmap';
  d.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:900;overflow:auto;padding:16px';
  d.innerHTML=`<div style="max-width:940px;margin:0 auto;background:#fff;border-radius:14px;padding:14px" onclick="event.stopPropagation()">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <div style="font-size:15px;font-weight:800">Übersichtsbild · Team ${t}</div>
      <button onclick="document.getElementById('csmap').remove()" style="border:none;background:none;font-size:22px;cursor:pointer;color:var(--tx3)">×</button>
    </div>
    <div id="csmap-body">${csMapSvg(t)}</div>
    <button class="btn btn-sol" style="width:100%;margin-top:10px" onclick="downloadCSMapPng('${t}')">⬇ Als PNG speichern</button>
    <button class="btn btn-sol" style="width:100%;margin-top:6px" onclick="shareCSMapPng('${t}',this)">📷 In Fotos speichern</button>
    <button class="btn btn-sol" style="width:100%;margin-top:6px" onclick="copyCSMapPng(this)">📋 Bild kopieren</button>
  </div>`;
  d.onclick=()=>d.remove();
  document.body.appendChild(d);
}
export async function _buildCSMapCanvas(){
  const svg=document.querySelector('#csmap-body svg');
  if(!svg)return null;
  return _svgToPngCanvas(svg,2);
}
export async function downloadCSMapPng(t){
  const c=await _buildCSMapCanvas();
  if(!c)return;
  // Wie beim Wüstensturm: der Link muss im Dokument hängen, sonst tut ein Klick
  // darauf auf dem iPhone gar nichts. `target=_blank` öffnet dort das Bild in einem
  // eigenen Tab — langer Druck darauf legt es ins Fotoalbum.
  const a=document.createElement('a');
  a.download=`schluchtsturm_team${t}.jpg`;
  a.href=c.toDataURL('image/png');
  a.target='_blank';
  document.body.appendChild(a);a.click();document.body.removeChild(a);
}
export async function shareCSMapPng(t,btn){
  await saveJpgToPhotos(_buildCSMapCanvas,`schluchtsturm_team${t}.jpg`,btn);
}
export async function copyCSMapPng(btn){
  await copyPngToClipboard(_buildCSMapCanvas,btn);
}

// ── Tab: Mail ──
export function csBuildMail(t){
  // Bewusst OHNE Spielernamen und OHNE fraktionsspezifische Anweisungen: wer wo steht,
  // zeigt die Karte. Hier stehen nur Hinweise, die für beide Teams und beide Fraktionen
  // gelten. Alle Zahlen aus dem In-Game-Regeln-Bildschirm.
  const L=[];
  const a=x=>L.push(x);
  a('\u26f0 SCHLUCHTSTURM \u2014 BRIEFING');
  a('='.repeat(52));
  a('');
  a('\u25b8 TEAM '+t+' \u2014 START '+euZeit(csZeit(t))+' EU / '+serverZeit(csZeit(t))+' SERVERZEIT');
  a('  Im Spiel wird nach Serverzeit angesagt.');
  a('');
  a('\u25b8 WORAUF ES ANKOMMT');
  a('  30 Minuten. '+CS_MAX_GESETZT+' Spieler je Allianz. Max. 5 pro Geb\u00e4ude.');
  a('  Punkte kommen NUR aus gehaltenen Geb\u00e4uden, nicht aus Kills.');
  a('  Wer am Ende mehr Punkte hat, gewinnt. Sonst nichts.');
  a('');
  a('\u25b8 DIE GEB\u00c4UDE');
  a('  Hochsicherheitslabor   120/s   ab 12:00');
  a('  Energieturm             50/s   ab Start');
  a('  Datenzentrum I + II     20/s   ab Start');
  a('  Serumfabrik I + II      20/s   ab 5:00');
  a('  Verteidigungssyst. I+II 20/s   ab 8:00');
  a('  Probenlager I bis IV    15/s   ab Start');
  a('');
  a('  Vier Probenlager zusammen sind 60/s \u2014 mehr als der');
  a('  Energieturm. Untersch\u00e4tzt sie nicht, nur weil einzeln');
  a('  wenig danebensteht.');
  a('');
  a('\u25b8 DREI GEB\u00c4UDE K\u00d6NNEN MEHR ALS PUNKTE');
  a('  Verteidigungssystem: greift nach der Eroberung AUTOMATISCH');
  a('  alle feindlich besetzten Kerngeb\u00e4ude an (Labor, Serumfabrik,');
  a('  Verteidigungssystem, Energieturm) und sch\u00e4digt deren');
  a('  Garnisonstruppen. Wer sie ab 8:00 h\u00e4lt, zerm\u00fcrbt die');
  a('  gegnerische Labor-Besatzung, bevor das Labor \u00fcberhaupt aufgeht.');
  a('');
  a('  Energieturm: h\u00e4lt ihn die Ordnungsh\u00fcter-Seite, k\u00f6nnen sie den');
  a('  Schutzschild der Zentrumszone aktivieren. Basen dort sind dann');
  a('  unangreifbar \u2014 und das Labor liegt im Zentrum.');
  a('');
  a('  Serumfabrik: gibt dem Garnisonskommandanten regelm\u00e4ssig Buffs.');
  a('  Die Effekte werden vorher angezeigt \u2014 schaut hin und plant');
  a('  euren Angriff auf den Buff.');
  a('');
  a('\u25b8 DIE F\u00c4HIGKEITEN');
  a('  Tag des J\u00fcngsten Gerichts (nur Ordnungsh\u00fcter-Seite):');
  a('  120 s aktiv, 300 s Abklingzeit. Jeder Teleport macht 5.000');
  a('  Haltbarkeitsschaden an Feindbasen im weiteren Umfeld. Pro');
  a('  zerst\u00f6rter Basis \u221230 s eigener Teleport, +60 s beim Opfer.');
  a('  \u2192 Steht als Gegner nie dicht beieinander. Verteilt anr\u00fccken.');
  a('');
  a('  Artillerieturm (nur Morgenbringer-Seite): zielt auf die');
  a('  n\u00e4chstgelegene Feindbasis.');
  a('');
  a('  Feldlazarett (beide Seiten): heilt verwundete Einheiten.');
  a('');
  a('  Energie f\u00fcr all das entsteht durch: Gegner besiegen, Einheiten');
  a('  heilen, Kraftwerk halten, Basis-Haltbarkeit zerst\u00f6ren ODER');
  a('  reparieren, Versorgungskisten sammeln, garnisonieren.');
  a('  Wer im Direktkampf chancenlos ist, tr\u00e4gt hier am meisten bei.');
  a('');
  // Der Chat-Hinweis gilt nur, wenn beide Teams tats\u00e4chlich gleichzeitig
  // antreten. Bei getrennten Zeiten ist der Allianzchat eindeutig.
  if(csZeit('A')===csZeit('B')){
    a('\u25b8 TEAM A UND TEAM B SPIELEN GLEICHZEITIG');
    a('  Im Allianzchat ist NIE eindeutig, f\u00fcr welches Match eine');
    a('  Nachricht gilt. Wartet auf keine Ansage \u2014 es kommt keine,');
    a('  die sicher f\u00fcr euch gilt.');
    a('  Schaut auf die Karte. Jeder entscheidet selbst.');
  }else{
    a('\u25b8 TEAM A UND TEAM B SPIELEN GETRENNT');
    a('  Team A um '+euZeit(csZeit('A'))+' EU ('+serverZeit(csZeit('A'))+' Serverzeit),');
    a('  Team B um '+euZeit(csZeit('B'))+' EU ('+serverZeit(csZeit('B'))+' Serverzeit).');
    a('  Der Allianzchat geh\u00f6rt also jeweils euch \u2014 nutzt ihn.');
  }
  a('');
  a('\u25b8 EURE ZUTEILUNG IST EIN RICHTWERT');
  a('  Haltet euren Posten, solange dort etwas los ist.');
  a('  Kein Gegner bei euch und woanders brennt es? Geht hin.');
  a('  Ein Geb\u00e4ude, das gerade verloren geht, kostet mehr als');
  a('  euer ruhiger Posten einbringt.');
  a('');
  a('  ABER: nie ein Geb\u00e4ude verwaisen lassen. Ein leeres Geb\u00e4ude');
  a('  ist ein geschenktes Geb\u00e4ude. Vergewissert euch vorher, dass');
  a('  noch jemand von uns dort steht.');
  a('');
  a('\u25b8 BEHALTET DIE KARTE IM BLICK');
  a('  Die \u00dcbersicht zeigt euch, wer welches Geb\u00e4ude h\u00e4lt und wie');
  a('  stark. Schaut da regelm\u00e4ssig drauf, nicht nur auf euren Posten.');
  a('');
  a('  \u2022 Ein unbewachtes oder schwach besetztes Gegner-Geb\u00e4ude ist');
  a('    geschenkt \u2014 und ihr nehmt ihm gleichzeitig seine Punkte weg.');
  a('  \u2022 Sucht die Stellen, wo der Gegner NICHT ist. Er kann nicht');
  a('    \u00fcberall sein. Genau dort holt ihr die billigsten Punkte.');
  a('  \u2022 Nach eurer \u00dcbernahme fliegen seine angesammelten Punkte');
  a('    als Kisten heraus. Sofort einsammeln.');
  a('');
  a('  Drei Bedingungen, bevor ihr losgeht:');
  a('  1. Bei euch steht gerade kein Gegner.');
  a('  2. Euer Posten bleibt besetzt \u2014 pr\u00fcft das vorher.');
  a('  3. Ihr k\u00f6nnt das neue Geb\u00e4ude auch halten. Eine Eroberung,');
  a('     die zwanzig Sekunden sp\u00e4ter wieder f\u00e4llt, war umsonst.');
  a('');
  a('  Meldet solche L\u00fccken ruhig im Chat \u2014 aber verlasst euch nicht');
  a('  darauf, dass jemand reagiert. Handelt selbst.');
  a('');
  a('\u25b8 MAX. 5 PRO GEB\u00c4UDE');
  a('  Auch ins Hochsicherheitslabor passen nur f\u00fcnf. Der Kampf');
  a('  ab 12:00 findet UM das Geb\u00e4ude herum statt, nicht darin.');
  a('  \u201eAlle ins Labor\u201c geht nicht \u2014 der Rest h\u00e4lt den Raum frei.');
  a('');
  a('\u25b8 PUNKTE STEHLEN');
  a('  Ein Geb\u00e4ude sammelt mit der Zeit Punkte an, die bei einer');
  a('  \u00dcbernahme als Kisten herumfliegen.');
  a('  1. Verlasst euren Posten nur, wenn dort noch nichts zu holen');
  a('     ist. Sonst verschenkt ihr mehr, als ihr holt.');
  a('  2. Je l\u00e4nger ihr haltet, desto wertvoller werdet ihr als Ziel.');
  a('     F\u00e4llt euer Geb\u00e4ude: SOFORT die Kisten einsammeln, bevor');
  a('     der Gegner sie hat.');
  a('  3. Am Ende lieber ein lange gehaltenes Gegner-Geb\u00e4ude nehmen');
  a('     als ein frisches.');
  a('');
  a('\u25b8 ABLAUF');
  // Phasentexte auf Spielbreite umbrechen (In-Game-Mail bricht lange Zeilen unsauber um)
  CS_PHASES.forEach(p=>{
    const worte=p.desc.split(' ');let z='';const zeilen=[];
    worte.forEach(w=>{ if((z+' '+w).trim().length>52){zeilen.push(z.trim());z=w;} else z+=' '+w; });
    if(z.trim())zeilen.push(z.trim());
    zeilen.forEach((zl,i)=>a('  '+(i===0?p.t.padEnd(7):' '.repeat(7))+zl));
  });
  a('');
  a('\u25b8 LETZTE 3 MINUTEN');
  a('  Nicht mehr rausgehen und Basen jagen. Eine Sekunde l\u00e4nger');
  a('  halten bringt mehr als jeder Angriff. In einem dokumentierten');
  a('  Match kippte der Punktestand in dieser Phase mehrfach \u2014');
  a('  gewonnen hat, wer Einheiten nachgeschoben hat.');
  a('');
  a('\u25b8 EURE BASIS');
  a('  6.000 Haltbarkeit. Ist sie leer, werdet ihr zwangsweise zum');
  a('  Startpunkt zur\u00fcckgesetzt und seid erst mal raus.');
  a('  Repariert rechtzeitig \u2014 das gibt nebenbei Energie.');
  a('');
  a('\u25b8 TELEPORT');
  a('  Die Abklingzeit ist hier sp\u00fcrbar l\u00e4nger als im W\u00fcstensturm.');
  a('  Springt nicht blind. Ein verschwendeter Teleport kostet euch');
  a('  Minuten, in denen ihr nirgends Punkte macht.');
  a('');
  a('\u25b8 DIE H\u00c4UFIGSTEN FEHLER');
  a('  \u2022 In den letzten Minuten losziehen und Basen angreifen,');
  a('    statt die Eroberung zu halten.');
  a('  \u2022 \u00dcberall ein bisschen stehen. Wenige Geb\u00e4ude richtig');
  a('    halten schl\u00e4gt viele halb.');
  a('  \u2022 Erst um 12:00 Richtung Labor aufbrechen. Wer dann noch');
  a('    anmarschiert, kommt zu sp\u00e4t.');
  a('  \u2022 Dicht zusammenstehen. Fl\u00e4chenschaden trifft sonst alle.');
  a('  \u2022 K\u00e4mpfe annehmen, die man nicht gewinnen kann. Truppen');
  a('    sind endlich \u2014 am Ende z\u00e4hlt, wer noch welche hat.');
  return L.join('\n');
}
export function csMailExport(){
  const t=APP.csTeam,txt=csBuildMail(t);
  return`
    ${csTeamTabs()}
    ${(()=>{
      const msg=csGetMsg(), n=msg.length, ueber=n>CS_MSG_MAX;
      return`<div class="card" style="margin-bottom:12px;border:2px solid var(--acc)">
        <div class="ch" style="background:var(--acc-l)">
          <span>📣 Allianz-Text</span>
          <span class="ch-sub">gilt für beide Fraktionen · max. ${CS_MSG_MAX} Zeichen</span>
        </div>
        <div class="cb">
          <div style="font-size:11px;color:var(--tx3);margin-bottom:8px">
            Der kurze Text, den ihr zusammen mit den Bildern in den Allianzchat stellt.
            Änderungen werden automatisch gespeichert.
          </div>
          <textarea id="cs-msg" oninput="csMsgInput(this)"
            style="width:100%;height:200px;font-family:ui-monospace,Menlo,monospace;font-size:12px;line-height:1.5;border:1.5px solid ${ueber?'var(--loss)':'var(--bd)'};border-radius:8px;padding:10px;resize:vertical">${escapeHtml(msg)}</textarea>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px">
            <span id="cs-msg-count" style="font-size:11px;font-weight:${ueber?'800':'600'};color:${ueber?'var(--loss)':n>CS_MSG_MAX-40?'var(--acc)':'var(--tx3)'}">${n} / ${CS_MSG_MAX}</span>
            <button class="btn btn-out btn-sm" onclick="csResetMsg()">↺ Standardtext</button>
          </div>
          ${ueber?`<div class="note" style="border-left-color:var(--loss);background:var(--loss-l);border-color:#f5b7b1;margin:8px 0 0;font-size:11px">
            <strong>${n-CS_MSG_MAX} Zeichen über dem Limit</strong> — im Spiel wird der Text sonst abgeschnitten.</div>`:''}
          <button class="btn btn-sol" style="width:100%;margin-top:10px" onclick="copyText(document.getElementById('cs-msg').value,this,'📋 Allianz-Text kopieren')">📋 Allianz-Text kopieren</button>
        </div>
      </div>`;
    })()}
    <div class="note info">Darunter das ausführliche Briefing. Bewusst <strong>ohne Spielernamen</strong> — wer wo steht, zeigt das Übersichtsbild.</div>
    <div class="card" style="margin-bottom:12px">
      <div class="ch">✉ Strategie-Briefing <span class="ch-sub">gilt für beide Teams und beide Fraktionen</span></div>
      <div class="cb">
        <textarea id="cs-mail" readonly style="width:100%;height:360px;font-family:ui-monospace,Menlo,monospace;font-size:11px;line-height:1.45;border:1.5px solid var(--bd);border-radius:8px;padding:10px;resize:vertical">${escapeHtml(txt)}</textarea>
        <button class="btn btn-sol" id="cs-copy" style="width:100%;margin-top:10px" onclick="copyText(document.getElementById('cs-mail').value,this,'📋 Text kopieren')">📋 Text kopieren</button>
      </div>
    </div>`;
}
