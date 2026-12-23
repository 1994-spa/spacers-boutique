// doPost « import_session » de bout en bout (CRM_Boutique_V3.gs + Stock_Boutique.gs + Cloture_Match.gs) :
// idempotence au rejeu, stock décompté une fois, article retrouvé par sa référence après un renommage,
// DIVERS sans mouvement de stock, terminal CB enregistré à côté de 01_VENTES (format inchangé).
// Lancer : node tests/import_session/test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { creerContexte } = require('../fichier_boutique/harnais');
const DIR = path.join(__dirname, '../../apps-script/crm');
const T = creerContexte(), { ctx, crm } = T;
Object.assign(ctx, {
  ContentService: { createTextOutput: t => ({ t, setMimeType() { return JSON.parse(this.t); } }), MimeType: { JSON: 'json' } },
});
ctx.Session.getScriptTimeZone = () => 'Europe/Paris';
ctx.SpreadsheetApp.getActiveSpreadsheet = ctx.SpreadsheetApp.getActive;
vm.runInContext(fs.readFileSync(DIR + '/CRM_Boutique_V3.gs', 'utf8'), ctx);
['reconstruireSaisons', 'analyserProduits', 'mettreAJourDashboard', 'rafraichirSynthese_'].forEach(f => { ctx[f] = () => {}; });
let ok = 0; const check = (c, m) => { assert(c, m); ok++; console.log('  ✓ ' + m); };

const P = crm.insertSheet('03_PRODUITS');
P.appendRow(['produit', 'categorie', 'prix_vente', 'cout', 'stock_B1', 'stock_B2', 'actif', 'ref_boutique', 'modele', 'taille', 'seuil_alerte', 'stock_R']);
P.appendRow(['Écharpe', 'Accessoires', 15, 7, 16, 6, true, 'ECH-TU', 'Écharpe', 'TU', 3, 119]);
P.appendRow(['Maillot Blanc - M', 'Maillots', 62, 30, 4, 0, true, 'MAI-BLC-M', 'Maillot Blanc', 'M', 3, 5]);
const MV = crm.insertSheet('11_MOUVEMENTS_STOCK'); MV.appendRow(vm.runInContext('SB.ENTETES_MOUVEMENTS', ctx));
const V = crm.insertSheet('01_VENTES');
const ENT_V = ['date', 'source', 'commande', 'email', 'produit', 'categorie', 'quantite', 'prix_unitaire', 'CA', 'match_associe', 'boutique_id', 'saison', 'mode_paiement'];
V.appendRow(ENT_V);
crm.insertSheet('04_MATCHS').appendRow(['date', 'competition', 'adversaire', 'x', 'y', 'z', 'commentaire']);
crm.insertSheet('99_DIAGNOSTIC').appendRow(['horodatage', 'source', 'niveau', 'message']);

const ts = '2026-11-28T17:00:00.000Z';
const payload = { action: 'import_session',
  session: { id: 'sGP', boutique_id: 'B1', match_label: "Spacer's vs Paris", date: '2026-11-28', saison: '2026-2027', benevole: 'Lucie' },
  ventes: [
    { id: 'a', produit_id: 'echarpe', produit_ref: 'ECH-TU', produit_nom: 'Écharpe', quantite: 2, prix_unitaire: 14.25, ca_ligne: 28.5, prix_brut: 15, remise: 1.5, mode_paiement: 'CB', tpe: '2668544-001', timestamp: ts },
    // catalogue chargé AVANT un renommage « Maillot Blanc - M » → « Maillot Blanc – M » : le nom ne correspond plus, la réf. si
    { id: 'b', produit_id: 'maillot-blanc-m', produit_ref: 'MAI-BLC-M', produit_nom: 'Maillot Blanc (ancien nom) - M', quantite: 1, prix_unitaire: 55.8, ca_ligne: 55.8, prix_brut: 62, remise: 6.2, mode_paiement: 'Espèces', timestamp: ts },
    { id: 'c', produit_id: 'DIVERS-x', produit_ref: 'DIVERS', produit_nom: 'Divers – Bonnet bleu', quantite: 1, prix_unitaire: 19, ca_ligne: 19, prix_brut: 20, remise: 1, mode_paiement: 'CB', tpe: '2668544-001', timestamp: ts },
  ] };
const post = p => vm.runInContext('doPost', ctx)({ postData: { contents: JSON.stringify(p) } });
const stock = r => ({ B1: P.get(r, 5), B2: P.get(r, 6), R: P.get(r, 12) });

const r1 = post(payload);
check(r1.status === 'ok' && r1.ventes_ajoutees === 3, 'import : 3 lignes dans 01_VENTES');
check(stock(2).B1 === 14 && stock(3).B1 === 3 && stock(2).R === 119, 'stock GP : écharpe 16 → 14, maillot (retrouvé par sa réf. malgré l\'ancien nom) 4 → 3, dépôt intact');
check(MV.getLastRow() === 3, '2 mouvements VENTE_COMPTOIR (rien pour l\'article hors catalogue)');
const diag = crm.getSheetByName('99_DIAGNOSTIC');
const msgs = []; for (let r = 2; r <= diag.getLastRow(); r++) msgs.push(String(diag.get(r, 4)));
check(msgs.some(m => /Produits inconnus.*Divers – Bonnet bleu/.test(m)) && !msgs.some(m => /inconnus.*ancien nom/.test(m)), '99_DIAGNOSTIC : seul le DIVERS est « inconnu » (à régulariser), plus le maillot renommé');
check(V.row(1, 13).join() === ENT_V.join(), '01_VENTES : 13 premières colonnes inchangées (format Pennylane / Ratio)');
const TP = crm.getSheetByName('26_VENTES_TPE');
check(TP && TP.getLastRow() === 4 && TP.get(2, 11) === '2668544-001' && r1.cloture && r1.cloture.tpe === 3, 'terminal CB enregistré dans 26_VENTES_TPE (3 lignes)');
const r2 = post(payload);
check(r2.status === 'ok' && r2.ventes_ajoutees === 0 && stock(2).B1 === 14 && stock(3).B1 === 3 && MV.getLastRow() === 3 && TP.getLastRow() === 4,
  'rejeu de la même session (réseau coupé avant la réponse) : 0 ligne, stock et mouvements inchangés');
check(vm.runInContext('SB_VERROU_PROFONDEUR_', ctx) === 0, 'compteur du verrou revenu à 0 après le doPost');

// 23/12/2026 : envoi coupé entre les ventes et le stock, puis renvoyé
const s2 = JSON.parse(JSON.stringify(payload)); s2.session.id = 'sGP2'; s2.session.date = '2027-01-12'; s2.session.match_label = "Spacer's vs Chaumont";
s2.session.erreurs = ['Tiroir recompté : 25,00 € puis 30,00 €']; s2.session.note_transmission = '=2+2 plus de M';
s2.session.releves = [{ de: 'Marie', vers: 'Thomas', ecart_esp: -5, esp_comptees: 25, esp_attendues: 30 }, { de: 'Thomas', vers: 'Léa', ecart_esp: null }];
s2.session.controle = { ts, esp_tablette: 0, esp_comptees_tiroir: 30, fond: 30, tpe: [] };
s2.ventes.forEach(v => { v.timestamp = '2027-01-12T19:00:00.000Z'; });
const vrai = ctx.sb_mouvement_, avant = [stock(2).B1, stock(3).B1, V.getLastRow()];
const cols = ctx.colsParNom_; let casse = true;
ctx.colsParNom_ = sh => { if (casse && sh.getName() === '03_PRODUITS') throw new Error('panne simulée'); return cols(sh); };
const k1 = post(s2); casse = false;
check(k1.status !== 'ok' && V.getLastRow() === avant[2] + 3 && stock(2).B1 === avant[0], 'panne : ventes notées, stock pas encore baissé, la tablette reçoit une erreur');
const k2 = post(s2);
check(k2.status === 'ok' && k2.ventes_ajoutees === 0 && stock(2).B1 === avant[0] - 2 && stock(3).B1 === avant[1] - 1, 'renvoi : aucune vente en double, stock complété');
const N = crm.getSheetByName('26c_NOTES_TABLETTE'), nN = N.getLastRow();
check(nN === 5 && /25,00/.test(N.get(3, 8) + N.get(2, 8)) && /non compté/.test(N.get(4, 8)) && String(N.get(5, 8)).charAt(0) === "'", '26c : recomptage, 2 relais et mot du bénévole (jamais lu comme une formule)');
const k3 = post(s2);
check(k3.status === 'ok' && stock(2).B1 === avant[0] - 2 && N.getLastRow() === nN, '3e envoi : rien ne bouge');
const vieux = JSON.parse(JSON.stringify(payload)); vieux.session.id = 'ancien'; vieux.ventes.forEach(v => { V.appendRow([new Date(ts), 'tablette', 'ancien_' + v.id, '', v.produit_nom]); });
const b0 = stock(2).B1; post(vieux); check(stock(2).B1 === b0, 'ancien match sans mouvement : signalé, jamais retiré en double');
const vraiCl = ctx.cm_apresImport_; ctx.cm_apresImport_ = () => { throw new Error('26b protégé'); };
s2.session.id = 'sGP3'; const k4 = post(s2); ctx.cm_apresImport_ = vraiCl; const b1 = stock(2).B1; const k5 = post(s2);
check(k4.status === 'error' && /comptage/.test(k4.message) && k5.status === 'ok' && stock(2).B1 === b1, 'comptage non noté : erreur visible, le renvoi le note sans toucher au stock');

// Coupure à CHAQUE écriture possible, puis renvoi : le stock doit toujours tomber juste, sans vente en double
{ // une écriture Google (appendRow, setValue, setValues, deleteRow) est indivisible : on coupe entre deux écritures
  const Sh = Object.getPrototypeOf(P), Ra = Object.getPrototypeOf(P.getRange(1, 1)), garde = {}; let reste = Infinity, casses = 0, dedans = 0;
  const entoure = (o, f, feuille) => { const v = garde[f] = o[f]; o[f] = function (...x) { const sh = feuille(this); if (dedans || !sh || sh.ss !== crm || sh.name === '99_DIAGNOSTIC') return v.apply(this, x);
    if (reste-- <= 0) throw new Error('coupure'); dedans = 1; try { return v.apply(this, x); } finally { dedans = 0; } }; return () => { o[f] = v; }; };
  const defaire = [entoure(Sh, 'appendRow', t => t), entoure(Sh, 'deleteRow', t => t), entoure(Ra, 'setValue', t => t.sh || t.sheet), entoure(Ra, 'setValues', t => t.sh || t.sheet)];
  const etat = () => [stock(2).B1, stock(3).B1, V.getLastRow(), MV.getLastRow(), crm.getSheetByName('26_VENTES_TPE').getLastRow()].join('/');
  const copie = id => { const x = JSON.parse(JSON.stringify(s2)); x.session.id = id; delete x.session.reouvertures; return x; };
  reste = Infinity; const e0 = etat().split('/').map(Number); post(copie('ref')); const e1 = etat().split('/').map(Number), delta = e1.map((x, i) => x - e0[i]);
  let n = 0, faux = [];
  for (; n < 400; n++) {
    const a0 = etat().split('/').map(Number), x = copie('c' + n);
    reste = n; const r = post(x); const coupe = reste < 0; reste = Infinity;
    if (!coupe) break; casses++;
    const r3 = post(x); const a1 = etat().split('/').map(Number);
    if (r3.status !== 'ok' || a1[0] - a0[0] !== delta[0] || a1[1] - a0[1] !== delta[1] || a1[2] - a0[2] < delta[2]) faux.push(n + ':' + r.status + ':' + a1.map((v, i) => v - a0[i]));
  }
  defaire.forEach(f => f());
  check(casses > 8 && !faux.length, casses + ' coupures simulées, une à chaque écriture : stock juste après renvoi ' + faux.slice(0, 5).join(' '));
  const cles = {}; for (let r = 2; r <= V.getLastRow(); r++) { const k = V.get(r, 3); if (k) cles[k] = (cles[k] || 0) + 1; } check(Object.keys(cles).every(k => cles[k] === 1), 'aucune vente en double');
}
// Match rouvert : une vente retirée, une ajoutée, caisse refaite
{ const x = JSON.parse(JSON.stringify(s2)); x.session.id = 'rouv'; x.session.controle = { ts: '2027-01-12T21:00:00.000Z', esp_tablette: 50, esp_comptees_tiroir: 75, fond: 30, tpe: [{ tpe: 'A', cb_tablette: 15, tpe_saisi: 15 }] };
  const LV = crm.insertSheet('21_LIGNES_LIVE'); LV.appendRow(['ID vente', 'Horodatage', 'ID événement Tickie', 'Boutique', 'Réf.', 'Produit', 'Catégorie', 'Qté', 'PU TTC', 'CA TTC', 'Mode']);
  x.ventes.forEach(v => LV.appendRow(['g', new Date(v.timestamp), '', 'B1', v.produit_ref, v.produit_nom, '', v.quantite, 0, 0, v.mode_paiement]));
  const a = [stock(2).B1, stock(3).B1]; post(x); const lv = V.getLastRow();
  x.session.reouvertures = ['2027-01-12T21:10:00.000Z']; x.ventes = [x.ventes[1], x.ventes[2], Object.assign({}, x.ventes[0], { id: 'z', quantite: 1, produit_ref: '' })];
  x.session.controle = { ts: '2027-01-12T21:30:00.000Z', esp_tablette: 50, esp_comptees_tiroir: 80, fond: 30, tpe: [{ tpe: 'B', cb_tablette: 15, tpe_saisi: 15 }] };
  const r = post(x), C26 = crm.getSheetByName('26b_CLOTURES_TABLETTE'), L = []; for (let i = 2; i <= C26.getLastRow(); i++) if (C26.get(i, 6) === 'rouv') L.push([C26.get(i, 9), C26.get(i, 12)].join(':'));
  check(r.status === 'ok' && stock(2).B1 === a[0] - 1 && stock(3).B1 === a[1] - 1 && V.getLastRow() === lv, 'match rouvert : 2 écharpes retirées, 1 ajoutée → stock −1 seulement');
  check(L.sort().join() === ':0,B:0', 'clôture refaite : remplace l\'ancienne (terminal compris) ' + L);
  const t = []; const NN = crm.getSheetByName('26c_NOTES_TABLETTE'); for (let i = 2; i <= NN.getLastRow(); i++) if (NN.get(i, 6) === 'rouv') t.push(NN.get(i, 8)); check(t.some(z => /Clôture précédente.*-5,00/.test(z)), 'ancien écart gardé en note');
  check(LV.getLastRow() === 3, 'vente retirée aussi du direct : le comptage n\'est pas bloqué'); const b = etat2(); post(x); check(etat2() === b, 'renvoi : rien ne bouge');
  function etat2() { return [stock(2).B1, stock(3).B1, V.getLastRow(), MV.getLastRow(), C26.getLastRow()].join(); } }
console.log(ok + ' contrôles OK');
