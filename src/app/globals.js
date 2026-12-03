// Inline-Handler im erzeugten HTML (onclick="nav('home')") laufen ueber den
// globalen Namensraum. Nach dem Bundeln gibt es den nicht mehr — hier stehen
// deshalb genau die Namen, die aus HTML-Attributen heraus aufgerufen werden.
// Erzeugt von scripts/split_modules.py; nicht von Hand pflegen.

import { nav, renderPage, setTeam, setWSView } from './render.js';
import { doLogin, loginWaehleAllianz } from '../core/auth.js';
import { switchAlliance } from '../core/alliance.js';
import { abmeldungUmschalten } from '../core/abmeldung.js';
import { aussetzenAufheben } from '../core/aussetzen.js';
import { i18nMissing, setLang } from '../core/i18n.js';
import { downloadWSCardsPng, downloadWSCombinedPng, downloadWSMapPng, shareWSCombinedPng } from '../core/png.js';
import { APP } from '../core/state.js';
import { adminRefreshPresence, admAnalyzeMembers, admApplyMemberChanges, admMemPreview, admToggleAlliance, adminCheckVision, adminCopyPlayer, adminCreateAlliance, adminCreatePlayer, adminMergePlayers, adminPromptSetPassword, adminSetAccess, adminToggleAllianceAdmin, adminSetPassword, adminSetPerm, adminSetVisionUrl, exportPlayersExcel } from '../ui/admin.js';
import { allianzToggleProf, allianzToggleRole, apdRename, apdSaveManual, apdSetActive, apdSetGender, apdSetInactive, apdSetRank, apd_setProfession, applyParsedTruppen, deleteHistoryEntry, parseTruppenText, requestAllianz } from '../ui/allianz.js';
import { autoAssign, changeBldSlot, copyText, cycleBldAssign, efAutoResult, efPtsInput, efRegChange, efShowPreviews, exportAufstellung, exportHinweise, handleSSUp, moveBldPrio, resetBldStrategie, setWsStrategie, resetLineup, resetWSAnmeldung, saveResult2, saveWSState, setResult, setTeamAssign, wsCloseAnmeldung, wsReopenAnmeldung } from '../ui/buildings.js';
import { csLoadState, csRosterGroups, _csQ, changeCsFixedCount, csAutoAssign, csChangeSlot, csClearMove, csCloseAnmeldung, csDragStart, csDrop, csMoveTo, csMsgInput, csReopenAnmeldung, csResetLineup, csResetMsg, csResetWoche, csSaveState, csSelectChip, csSetFaction, csSetTeam, csSetTeamAssign, csSetView, csSetZeit, setCsVerteilung, setCsSeite, setCsSpawn, csPresetSave, csPresetLoad, csPresetDelete, copyCSMapPng, downloadCSMapPng, shareCSMapPng, showCSMap } from '../ui/cs.js';
import { belegeFilter, belegeGross, belegeNeuLaden, belegeOeffnen, belegeSeite } from '../ui/belege.js';
import { bsLeeren, bsServerSetzen, bsServerZuruecksetzen, bsSuche } from '../ui/basen.js';
import { lwAllianzZeigen, lwSort, lwSuche } from '../ui/lwatlas.js';
import { showHive } from '../ui/hive.js';
import { showWSAufstellungKarte } from '../ui/karte.js';
import { anmBelegOeffnen, closeBelegOverlay } from '../ui/anmeldehistorie.js';
import { logout } from '../ui/login.js';
import { closeOverlay, openPlayer } from '../ui/overlay.js';
import { prioAdjust } from '../ui/prio.js';
import { sternUmschalten } from '../ui/anmeldung.js';
import { zuteilungBerechnen, zuteilungNeuBerechnen, zuteilungUebernehmen, zuteilungVerwerfen, zutAbmeldung, zutFixChange, zutWunschUmschalten } from '../ui/zuteilung.js';
import { handleStrengthImageApd, handleStrengthImageProf, saveHelden, saveProfilePassword, saveStrength } from '../ui/profil.js';
import { rkSetTab, rkTogglePlayer } from '../ui/rankings.js';
import { createPoll, deletePoll, navUmfragen, restorePoll, togglePollVote } from '../ui/umfragen.js';
import { dragEnd, dragEnterZone, dragLeaveZone, dragStart, dropToBld, dropToZone, handleDrop, handleDropBld, selectChip, setTeamSide, vsAnalyze, vsApplyFix, vsGegnerFestlegen, vsGegnerZurueck, vsSave, vsSetAllianz, vsSetServer, vsShowPreviews } from '../ui/vs.js';
import { vsTagView, vsTagWocheSetzen, vsTagZeitraum } from '../ui/vstage.js';
import { changeWsFixedCount, ddAddPlayer, ddAnalyze, ddAutoRes, ddMapChange, ddPtsChange, ddRemovePlayer, ddSave, ddSetRes, ddShowPreviews, ddToggleEdit, setWsZeit } from '../ui/ws.js';
import { showWSMap, wsmTab } from '../ui/wsmap.js';
import { zugAcceptAll, zugDownloadPng, zugSetField, zugSharePng } from '../ui/zugfahrt.js';
import { setCsStrength, setWsStrength } from '../core/helpers.js';

Object.assign(window, {
  APP, belegeFilter, belegeGross, belegeNeuLaden, belegeOeffnen, belegeSeite, setWsStrategie, _csQ, i18nMissing, abmeldungUmschalten, anmBelegOeffnen, aussetzenAufheben, bsSuche, bsLeeren, bsServerSetzen, bsServerZuruecksetzen, lwSuche, lwSort, lwAllianzZeigen, adminRefreshPresence, admAnalyzeMembers, admApplyMemberChanges, admMemPreview, admToggleAlliance, adminCheckVision, adminCopyPlayer, adminCreateAlliance, adminCreatePlayer, adminMergePlayers, adminPromptSetPassword, adminSetAccess, adminSetPassword, adminSetPerm, adminToggleAllianceAdmin, adminSetVisionUrl, allianzToggleProf, allianzToggleRole, apdRename, apdSaveManual, apdSetActive, apdSetGender, apdSetInactive, apdSetRank, apd_setProfession, applyParsedTruppen, autoAssign, changeBldSlot, changeCsFixedCount, changeWsFixedCount, closeBelegOverlay, closeOverlay, copyCSMapPng, copyText, createPoll, csAutoAssign, csChangeSlot, csClearMove, csCloseAnmeldung, csDragStart, csDrop, csMoveTo, csMsgInput, csReopenAnmeldung, csResetLineup, csResetMsg, csResetWoche, csSaveState, csSelectChip, csSetFaction, csSetTeam, csSetTeamAssign, csSetView, csSetZeit, setCsVerteilung, setCsSeite, setCsSpawn, csPresetSave, csPresetLoad, csPresetDelete, cycleBldAssign, ddAddPlayer, ddAnalyze, ddAutoRes, ddMapChange, ddPtsChange, ddRemovePlayer, ddSave, ddSetRes, ddShowPreviews, ddToggleEdit, deleteHistoryEntry, deletePoll, doLogin, downloadCSMapPng, downloadWSCardsPng, downloadWSCombinedPng, downloadWSMapPng, dragEnd, dragEnterZone, dragLeaveZone, dragStart, dropToBld, dropToZone, efAutoResult, efPtsInput, efRegChange, efShowPreviews, exportAufstellung, exportHinweise, exportPlayersExcel, handleDrop, handleDropBld, handleSSUp, handleStrengthImageApd, handleStrengthImageProf, logout, loginWaehleAllianz, moveBldPrio, nav, navUmfragen, openPlayer, parseTruppenText, prioAdjust, renderPage, sternUmschalten, requestAllianz, resetBldStrategie, resetLineup, resetWSAnmeldung, restorePoll, rkSetTab, rkTogglePlayer, saveHelden, saveProfilePassword, saveResult2, saveStrength, saveWSState, selectChip, setCsStrength, setLang, setResult, setTeam, setTeamAssign, setTeamSide, setWSView, setWsStrength, setWsZeit, switchAlliance, shareCSMapPng, shareWSCombinedPng, showCSMap, showHive, showWSAufstellungKarte, showWSMap, togglePollVote, vsAnalyze, vsApplyFix, vsGegnerFestlegen, vsGegnerZurueck, vsSave, vsSetAllianz, vsSetServer, vsShowPreviews, vsTagView, vsTagWocheSetzen, vsTagZeitraum, wsCloseAnmeldung, wsReopenAnmeldung, wsmTab, zugAcceptAll, zugDownloadPng, zugSetField, zugSharePng, zuteilungBerechnen, zuteilungNeuBerechnen, zuteilungUebernehmen, zuteilungVerwerfen, zutAbmeldung, zutFixChange, zutWunschUmschalten
});

// Kein Inline-Handler, sondern fuer `scripts/cs_plan.mjs`: der Gesamtablauf
// rechnet die Schluchtsturm-Aufstellung headless mit der Logik des Werkzeugs
// (wie `zuteilungBerechnen` beim Wuestensturm) und braucht dafuer diese zwei.
window.__headless = { csLoadState, csRosterGroups };
