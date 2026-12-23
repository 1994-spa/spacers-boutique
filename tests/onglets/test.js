// COMMANDES, STOCKS, À COMMANDER, JOURNAL, FINANCES (Onglets_Dylan.gs, Finances_Boutique.gs) et blocages du 23/12/2026.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const DIR = path.join(__dirname, '../../apps-script/crm');
const { creerContexte } = require('../fichier_boutique/harnais');
let ok = 0; const check = (c, m) => { assert(c, m); ok++; console.log('  ✓ ' + m); };
const T = creerContexte(), { ctx, crm } = T, run = c => vm.runInContext(c, ctx);
['Onglets_Dylan', 'Finances_Boutique', 'Sync_EnBoutique', 'MAJ_Tablette_Boutique', 'Recalage_Elise', 'Transferts_Boutique'].forEach(f => vm.runInContext(fs.readFileSync(path.join(DIR, f + '.gs'), 'utf8'), ctx));
run('var GESTION_AUTEUR_ = ""; function logDiag() {}');
const P = crm.insertSheet('03_PRODUITS');
[['produit', 'categorie', 'prix_vente', 'cout', 'stock_B1', 'stock_B2', 'actif', 'ref_boutique', 'modele', 'taille', 'seuil_alerte', 'stock_R'],
 ['Maillot Bleu Nuit - M', 'Maillots', 62, 32, 2, 0, true, 'MAI-BNU-M', 'Maillot Bleu Nuit', 'M', 3, 0],
 ['Maillot Bleu Nuit - L', 'Maillots', 62, 32, 0, 0, true, 'MAI-BNU-L', 'Maillot Bleu Nuit', 'L', 3, 4],
 ['Écharpe', 'Accessoires', 15, 5, 10, 5, true, 'ECH-TU', 'Écharpe', 'TU', 3, 100],
 ['Short - M', 'Shorts', 40, '', 2, 0, true, 'SHO-M', 'Short', 'M', 3, 0]].forEach(r => P.appendRow(r));
const M = crm.insertSheet('11_MOUVEMENTS_STOCK'); M.appendRow(run('SB.ENTETES_MOUVEMENTS'));
[['ECH-TU', 'Écharpe', 'B1', -2], ['SHO-M', 'Short - M', 'B2', -1]].forEach(x => M.appendRow(run('SB.ENTETES_MOUVEMENTS').map(k => ({ horodatage: new Date(2026, 11, 5, 21), type: 'VENTE_COMPTOIR', ref_boutique: x[0], produit: x[1], point: x[2], quantite: x[3], match: "Spacer's vs Nice" }[k] || ''))));
const A = crm.insertSheet('02_ACHATS'); A.appendRow(['date', 'fournisseur', 'produit', 'categorie', 'quantite', 'cout_unitaire', 'cout_total', 'compte_pennylane', 'reference_pennylane', 'ref_boutique', 'point_reception']);
const V = crm.insertSheet('01_VENTES'); V.appendRow(['date', 'source', 'commande', 'email', 'produit', 'categorie', 'quantite', 'prix_unitaire', 'CA', 'match_associe', 'boutique_id', 'saison', 'mode_paiement', 'prix_brut', 'remise']);
V.appendRow([new Date(2026, 11, 5, 20), 'tablette', 's1', '', 'Écharpe', '', 2, 15, 30, "Spacer's vs Nice", 'B1', '2026-2027', 'CB', '', '']);
V.appendRow([new Date(2026, 11, 5, 20), 'tablette', 's2', '', 'Short - M', '', 1, 40, 40, "Spacer's vs Nice", 'B2', '2026-2027', 'CB', '', '']);
crm.insertSheet('21_LIGNES_LIVE').appendRow(['ID vente', 'Horodatage', 'ID événement Tickie', 'Boutique', 'Réf.', 'Produit', 'Catégorie', 'Qté', 'PU TTC', 'CA TTC', 'Mode']);
const CAL = crm.insertSheet('04b_CALENDRIER'); CAL.appendRow(['ID événement Tickie', 'Date', 'Heure', 'Match', "Adversaire Spacer's", 'Statut', 'Tablettes', 'Jauge']);
const CL = crm.insertSheet('26b_CLOTURES_TABLETTE'); CL.appendRow(['cle', 'cloture_le', 'match', 'date_match', 'boutique', 'session', 'saisi_par', 'type', 'terminal', 'tablette_EUR', 'compte_EUR', 'ecart_EUR']);
CL.appendRow(['a', new Date(2026, 11, 5, 21), "Spacer's vs Nice", new Date(2026, 11, 5), 'B1', 's', 'Elise', 'CB', '', 30, 25, -5]); CL.appendRow(['b', '', "Spacer's vs Nice", new Date(2026, 11, 5), 'B2', 's', 'Elise', 'CB', '', 40, '', '']);
run('installerFichierBoutique()'); run('fb_activerCRM_()');
const F = T.fichiers[T.props.FICHIER_BOUTIQUE_ID];
run('dy_tourner_(false)'); run('bs_basculer()');
const s = r => { const i = P.find(8, r, 2); return [P.get(i, 12), P.get(i, 5), P.get(i, 6)].join('/'); };
const C = F.getSheetByName('COMMANDES'), J = F.getSheetByName('JOURNAL'), N = 22;
const texte = (n, l) => { const sh = F.getSheetByName(n); return Array.from({ length: sh.getLastRow() }, (_, i) => sh.row(i + 1, l || 15).join('|')).join('\n'); };

console.log('1. Bascule');
check(['📖 LISEZ-MOI', 'COMMANDES', 'STOCKS', 'À COMMANDER', 'COMPTAGE', 'JOURNAL', 'TOP VENTES', 'CAISSE', 'FINANCES'].every(n => F.getSheetByName(n) && !F.getSheetByName(n).isSheetHidden()), '9 onglets visibles');
check(['1_COMMANDE', '3_JOURNAL_VENTES'].every(n => F.getSheetByName(n).isSheetHidden()) && !F.getSheetByName('2_BOUTIQUE'), 'anciens onglets masqués, gardés');

console.log('2. COMMANDES');
const cde = (l, v) => { C.getRange(l, 1, 1, 21).setValues([v]); };
const ligne = (nom, date, four, prod, M_, L_, prix, fac, qui, coche) => { const r = new Array(21).fill(''); r[0] = nom; r[1] = date; r[2] = four; r[3] = prod; r[10] = M_; r[11] = L_; r[17] = prix; r[18] = fac; r[19] = qui; r[20] = coche; return r; };
cde(7, ligne('B3', '', '', 'Maillot Domicile Bleu Nuit', 5, 3, '', '', '', false)); run('dy_tourner_(false)');
check(/il manque la date et le fournisseur/.test(C.get(7, N)) && C.get(7, 17) === 8, 'commande sans date ni fournisseur : signalée, total 8');
cde(7, ligne('B3', new Date(2026, 11, 18), 'FULL ACE', 'Maillot Domicile Bleu Nuit', 5, 3, '', '', '', false)); run('dy_tourner_(false)');
check(/^📦 Commandé le 18\/12\/2026/.test(C.get(7, N)), 'commande complète : « 📦 Commandé le … pas encore livré »');
check(/Commandé, pas livré\|Maillot Domicile Bleu Nuit\|\|\|\|\|\|\|5\|3/.test(texte('STOCKS')), 'STOCKS : ligne « Commandé, pas livré »');
check(!/🔴[^\n]*Maillot Domicile Bleu Nuit\|M\|/.test(texte('À COMMANDER')) && /Maillot Domicile Bleu Nuit\|M\|2\|5/.test(texte('À COMMANDER')), 'À COMMANDER : la commande en cours est déduite du manque');
C.getRange(7, 21).setValue(true); run('dy_tourner_(false)');
check(/^❌ prénom/.test(C.get(7, N)) && s('MAI-BNU-M') === '0/2/0' && C.get(7, 21) === false, 'livraison sans prénom : refusée, stock inchangé');
cde(7, ligne('B3', new Date(2026, 11, 18), 'FULL ACE', 'Maillot Domicile Bleu Nuit', 5, 3, 30, 'FA1', 'Dylan', true)); run('dy_tourner_(false)');
check(/^✅ Reçu/.test(C.get(7, N)) && s('MAI-BNU-M') === '5/2/0' && s('MAI-BNU-L') === '7/0/0' && A.getLastRow() === 3, 'livraison : entrée au dépôt, achats enregistrés');
const ed = (sh, l, c, v) => { sh.getRange(l, c).setValue(v); ctx.__e = { range: sh.getRange(l, c) }; run('dy_surModification(__e)'); };
ed(C, 7, 21, false); ed(C, 7, 21, true); run('dy_tourner_(false)'); run('dy_tourner_(false)');
check(s('MAI-BNU-M') === '5/2/0' && /^✅/.test(C.get(7, N)), 'décocher puis recocher : le stock n\'entre pas deux fois');
cde(8, ligne('B3', new Date(), 'FULL ACE', 'Maillot Domicile Bleu Nuit', 5, 3, 30, 'fa1', 'Dylan', true)); run('dy_tourner_(false)');
check(/déjà entrée au dépôt/.test(C.get(8, N)) && s('MAI-BNU-M') === '5/2/0', 'même facture saisie deux fois : refusée');
cde(9, ligne('B2', new Date(), 'FULL ACE', 'Maillot Domicile Bleu Nuit', 5, 3, 30, 'FA9', 'Dylan', false)); C.getRange(9, N).setValue('⛔ NE PAS COCHER');
ed(C, 9, 21, true); check(C.get(9, 21) === false && /bloquée/.test(C.get(4, 1)), 'ligne ⛔ : la case se décoche tout de suite, avec un message'); run('dy_tourner_(false)');
check(s('MAI-BNU-M') === '5/2/0' && C.get(9, 21) === false && C.get(9, N) === '⛔ NE PAS COCHER', 'ligne ⛔ : bloquée, la case se décoche');
cde(10, ligne('B4', new Date(), 'FULL ACE', 'Maillot Domicile Bleu Nuit', 1, '', 30, 'FA10', 'Dylan', true));
run('var __o = sb_mouvement_, __n = 0; sb_mouvement_ = function (m) { __o(m); throw new Error("panne Google"); }'); run('dy_tourner_(false)'); run('sb_mouvement_ = __o'); run('dy_tourner_(false)');
check(/^🔒/.test(C.get(10, N)) && s('MAI-BNU-M') === '6/2/0', 'panne pendant l\'enregistrement : ligne 🔒, jamais rejouée');
C.getRange(6, 1).setValue('oups'); run('dy_tourner_(false)');
check(F.getSheetByName('COMMANDES') === C && C.get(7, 1) === 'B3' && /^⛔/.test(C.get(4, 1)), 'en-tête abîmé : rien n\'est effacé, l\'alerte s\'affiche');
C.getRange(6, 1).setValue('Commande'); run('dy_tourner_(false)');
check(C.get(4, 1) === '', 'en-tête rétabli : l\'alerte disparaît');

// livraison partielle
cde(20, ligne('B5', new Date(2026, 11, 18), 'FULL ACE', 'Maillot Domicile Bleu Nuit', 6, 4, '', '', '', false)); run('dy_tourner_(false)');
C.getRange(20, 11).setValue(2); C.getRange(20, 12).setValue(4); C.getRange(20, 18).setValue(30); C.getRange(20, 19).setValue('FA20'); C.getRange(20, 20).setValue('Dylan'); C.getRange(20, 21).setValue(true);
const avP = s('MAI-BNU-M'); run('dy_tourner_(false)');
check(+s('MAI-BNU-M').split('/')[0] === +avP.split('/')[0] + 2 && /partielle : le reste \(4 sur 10\) est ligne 11/.test(C.get(20, N)), 'livraison partielle : 6 reçues sur 10');
check(C.get(11, 1) === 'B5' && C.get(11, 11) === 4 && C.get(11, 12) === '' && /^📦/.test(C.get(11, N)), 'le reste (4 M) est remis tout seul sur une nouvelle ligne');
C.getRange(20, 11).setValue(50); run('dy_tourner_(false)');
check(C.get(20, 11) === 2 && /déjà enregistrée/.test(C.get(4, 1)), 'quantité d\'une ligne reçue modifiée : remise à la valeur reçue');
// livraison partielle : prix saisi dès la commande, puis mise à jour automatique avant la coche
cde(22, ligne('B6', new Date(2026, 11, 18), 'FULL ACE', 'Maillot Domicile Bleu Nuit', '', 10, 30, 'FA22', 'Dylan', false)); run('dy_tourner_(false)');
C.getRange(22, 12).setValue(''); run('dy_tourner_(false)'); C.getRange(22, 12).setValue(6); run('dy_tourner_(false)'); run('dy_tourner_(false)');
check(/^📦 6 sur 10/.test(C.get(22, N)), 'chiffre baissé : « 6 sur 10 » affiché, la commande n\'est pas oubliée');
C.getRange(23, 2).setValue(new Date()); C.getRange(22, 21).setValue(true); run('dy_tourner_(false)');
const lr = +(/est ligne (\d+)/.exec(C.get(22, N)) || [])[1];
check(/partielle : le reste \(4 sur 10\)/.test(C.get(22, N)) && C.get(lr, 12) === 4 && lr !== 23, 'le reste (4 L) revient, sans écraser une ligne commencée');
C.getRange(22, 18).setValue(99); C.getRange(22, 4).setValue('Écharpe'); run('dy_tourner_(false)');
check(C.get(22, 18) === 30 && C.get(22, 4) === 'Maillot Domicile Bleu Nuit', 'ligne reçue : prix et produit figés aussi');
// reste copié-collé en entier (mémoire masquée comprise) : une seule entrée au dépôt
[[18, 30], [19, 'FA22'], [20, 'Dylan']].forEach(([c, v]) => C.getRange(lr, c).setValue(v));
for (let c = 1; c <= N + 1; c++) C.getRange(25, c).setValue(C.get(lr, c));
C.getRange(lr, 21).setValue(true); C.getRange(25, 21).setValue(true); const avReste = +s('MAI-BNU-L').split('/')[0]; run('dy_tourner_(false)');
check(+s('MAI-BNU-L').split('/')[0] === avReste + 4, 'reste reçu et sa copie cochés ensemble : 4 pièces entrées, pas 8');
check(/^✅/.test(C.get(lr, N) + '') !== /^✅/.test(C.get(25, N) + '') && /copie d'un reste déjà reçu/.test(C.get(lr, N) + C.get(25, N)), 'la copie est refusée, avec la consigne');
check(run("(m => !!m.s && m.p === 'Mug')(dy_memoire_('{\"p\":\"Écharpe\",\"s\":\"R1\"}'))") === false, 'reste dont on change le produit : plus de droit à une 2e livraison');
[25, lr, 23].forEach(l => { for (let c = 1; c <= N + 1; c++) C.getRange(l, c).setValue(c === 21 ? false : ''); });
// erreur de frappe : 60 corrigé en 6
cde(23, ligne('B8', new Date(), 'FULL ACE', 'Écharpe', '', '', '', '', '', false)); C.getRange(23, 16).setValue(60); run('dy_tourner_(false)');
C.getRange(23, 16).setValue(6); run('dy_tourner_(false)'); const avC = C.get(23, N);
C.getRange(23, 1).setValue('B8 corrigé'); run('dy_tourner_(false)');
check(/^📦 6 sur 60.*corrigé/.test(avC) && /^📦 Commandé/.test(C.get(23, N)) && C.get(23, 1) === 'B8', 'faute de frappe : « corrigé » en colonne A remet la commande à 6');
C.getRange(23, N).setValue('⏳ Reçu noté'); run('dy_tourner_(false)'); check(/^📦/.test(C.get(23, N)), 'cochée puis décochée : le « ⏳ » disparaît');
for (let c = 1; c <= N + 1; c++) C.getRange(23, c).setValue(c === 21 ? false : '');
// facture de pièces déjà en stock
const F17 = crm.insertSheet('17_FACTURES'); F17.appendRow(['fichier', 'fournisseur', 'n° facture', 'date facture', 'échéance', 'montant HT', 'TVA', 'montant TTC']); F17.appendRow(['x.pdf', 'FULL ACE', 'FA77', new Date(2026, 11, 1), '', 100, 20, 120]);
cde(12, ligne('Boutique #2', '', '', 'Short Domicile Bleu Nuit', 4, '', '', '', '', false)); C.getRange(12, N).setValue('⛔ NE PAS COCHER : x'); run('bs_basculer()');
check(/^🧾/.test(C.get(12, N)), 'ligne déjà en stock : devient « facture à saisir »');
const co = (l, d, f, p, n) => { C.getRange(l, 2).setValue(d); C.getRange(l, 3).setValue(f); C.getRange(l, 18).setValue(p); C.getRange(l, 19).setValue(n); C.getRange(l, 20).setValue('Dylan'); C.getRange(l, 21).setValue(true); run('dy_tourner_(false)'); };
co(12, new Date(), 'FULL ACE', 20, 'PF-12'); check(/^🧾.*❌.*n'est pas une facture/.test(C.get(12, N)) && C.get(12, 21) === false, 'proforma : refusée');
co(12, new Date(), 'FULL ACE', 40, 'FA77'); check(/dépasserait la facture/.test(C.get(12, N)), 'montant au-dessus de la facture : refusé');
const nA = A.getLastRow(); co(12, new Date(), 'FULL ACE', 20, 'FA77');
const pS = P.find(8, 'SHO-M', 2);
check(/^✅ Facture FA77/.test(C.get(12, N)) && s('SHO-M') === '0/2/0' && P.get(pS, 4) === 20 && A.getLastRow() === nA + 1, 'facture enregistrée : prix 20 €, achat noté, stock inchangé');
ed(C, 12, 21, true); run('dy_tourner_(false)'); check(A.getLastRow() === nA + 1, 'recocher : l\'achat n\'est pas noté deux fois');
// facture qui ne couvre qu'une partie, puis panne au milieu
F17.appendRow(['y.pdf', 'FULL ACE', 'FA88', new Date(2026, 11, 2), '', 60, 12, 72]);
cde(13, ligne('Boutique #2', '', '', 'Maillot Domicile Bleu Nuit', 4, 4, '', '', '', false)); C.getRange(13, N).setValue('⛔ NE PAS COCHER : x'); run('bs_basculer()');
const avR = [s('MAI-BNU-M'), s('MAI-BNU-L')]; C.getRange(13, 12).setValue(''); C.getRange(13, 11).setValue(3); run('dy_tourner_(false)');
co(13, new Date(), 'FULL ACE', 20, 'FA88'); run('dy_tourner_(false)');
const l2 = +(/est ligne (\d+)/.exec(C.get(13, N)) || [])[1];
check(/facture partielle : le reste \(5 sur 8\)/.test(C.get(13, N)) && C.get(13, 11) === 3 && /^🧾/.test(C.get(l2, N)) && C.get(l2, 12) === 4, 'facture partielle : 3 notées, les 5 autres restent en attente de facture');
F17.appendRow(['z.pdf', 'FULL ACE', 'FA99', new Date(2026, 11, 3), '', 100, 20, 120]);
run('__m = sb_mouvement_; __n = 0; sb_mouvement_ = function (x) { if (++__n === 2) throw new Error("panne Google"); return __m(x); }');
const n1 = A.getLastRow(); co(l2, new Date(), 'FULL ACE', 20, 'FA99'); run('sb_mouvement_ = __m');
check(/^🧾.*recoche/.test(C.get(l2, N)) && A.getLastRow() === n1 + 1, 'panne au milieu d\'une facture : une taille notée, message « recoche »');
C.getRange(l2, 18).setValue(20.2); C.getRange(l2, 21).setValue(true); run('dy_tourner_(false)');
check(/^✅/.test(C.get(l2, N)) && A.getLastRow() === n1 + 2 && avR[0] === s('MAI-BNU-M') && avR[1] === s('MAI-BNU-L'), 'reprise, même avec un prix corrigé : seule la taille manquante est ajoutée, stock inchangé');
F17.appendRow(['w.pdf', 'FULL ACE', 'FA55', new Date(2026, 11, 3), '', 100, 20, 120]);
[25, 26].forEach(l => { cde(l, ligne('Boutique #' + l, '', '', 'Maillot Domicile Bleu Nuit', 2, '', '', '', '', false)); C.getRange(l, N).setValue('⛔ NE PAS COCHER : x'); }); run('bs_basculer()');
co(25, new Date(), 'FULL ACE', 20, 'FA55'); co(26, new Date(), 'FULL ACE', 20, 'FA55');
check(/^✅/.test(C.get(25, N)) && /^✅/.test(C.get(26, N)), 'deux commandes sur la même facture : les deux sont acceptées');
cde(24, ligne('B7', new Date(), 'FULL ACE', 'Maillot Domicile Bleu Nuit', 3, '', 20, 'FA88', 'Dylan', true)); run('dy_tourner_(false)');
check(/déjà notée/.test(C.get(24, N)) && s('MAI-BNU-M') === avR[0], 'facture déjà notée puis entrée comme livraison : refusée');
for (let c = 1; c <= N + 1; c++) C.getRange(24, c).setValue(c === 21 ? false : '');
P.set(pS, 4, '');
console.log('3. JOURNAL');
const so = (l, v) => J.getRange(l, 1, 1, 10).setValues([v]);
so(7, [new Date(2026, 11, 20), 'Boutique GP', 'Maillot Domicile Bleu Nuit', 'M', 1, 'Jeu concours / réseaux sociaux', 'Julie', 'Jeu Instagram', 'Dylan', true]); run('dy_tourner_(false)');
check(/^✅ DOT-/.test(J.get(7, 11)) && J.get(7, 3) === '' && s('MAI-BNU-M') === '8/1/0', 'maillot pour un jeu concours : stock GP −1, bon créé, ligne vidée');
check(/Cadeau \/ lot\|MAI-BNU-M\|Maillot Domicile Bleu Nuit\|M\|1/.test(texte('JOURNAL', 12)) && /sortie du 20\/12\/2026/.test(texte('JOURNAL', 12)), 'la sortie apparaît dans le journal, même nom que STOCKS, avec sa date');
so(8, ['', 'Boutique GP', 'Short Domicile Bleu Nuit', 'M', 1, 'Jeu concours / réseaux sociaux', 'Julie', 'Jeu', 'Dylan', true]); run('dy_tourner_(false)');
check(/^✅ DOT-[^]*valeur à compléter/.test(J.get(8, 11)) && s('SHO-M') === '0/1/0', 'article sans prix d\'achat : sortie acceptée, valeur à compléter');

console.log('4. COMPTAGE');
const B = F.getSheetByName('COMPTAGE'), li = r => B.find(1, r, 9), val = () => { B.getRange('Q4').setValue(true); run('fb_traiterDemandes()'); run('fb_activerCRM_()'); };
B.getRange('B4').setValue('Élise'); B.getRange(li('ECH-TU'), 12).setValue(8); val();
check(s('ECH-TU') === '100/8/5', 'comptage GP 8 : le stock du club suit');
B.getRange(li('ECH-TU'), 15).setValue(5); val();
check(s('ECH-TU') === '95/13/5', '5 écharpes mises en GP : dépôt −5, GP +5');
val(); check(s('ECH-TU') === '95/13/5', 'recocher Valider : rien ne bouge');
const now = new Date(); CAL.appendRow(['x', new Date(now.getFullYear(), now.getMonth(), now.getDate()), ('0' + now.getHours()).slice(-2) + ':' + ('0' + now.getMinutes()).slice(-2), 'm', 'Chaumont', '', '', '']);
B.getRange(li('ECH-TU'), 12).setValue(1); val();
check(/match en cours/.test(B.get(5, 1)) && s('ECH-TU') === '95/13/5' && B.get(li('ECH-TU'), 12) === 1, 'comptage pendant un match : refusé, saisie gardée');

CAL.g = Object.fromEntries(Object.entries(CAL.g).filter(([k]) => +k.split(',')[0] === 1)); B.getRange(li('ECH-TU'), 12).setValue('');
B.getRange('B4').setValue('Élise'); B.getRange(li('ECH-TU'), 15).setValue(2);
run('sb_mouvement_ = function () { throw new Error("panne Google"); }'); val(); run('sb_mouvement_ = __o'); const apP = s('ECH-TU'); val();
check(/^🔒/.test(B.get(li('ECH-TU'), 17)) && s('ECH-TU') === apP && B.get(li('ECH-TU'), 15) === '', 'panne pendant un réassort : 🔒, rien n\'est rejoué');
const a7 = s('ECH-TU'); B.getRange('B4').setValue('Élise'); B.getRange(li('ECH-TU'), 15).setValue(1); val();
check(/^🔒/.test(B.get(li('ECH-TU'), 17)) && s('ECH-TU') === a7, 'ligne 🔒 : la validation suivante ne l\'efface pas et ne la rejoue pas');
B.getRange(li('ECH-TU'), 15).setValue(''); B.getRange(li('ECH-TU'), 17).setValue('');
// transfert GP ↔ VIP : panne au milieu
run('__c = tb_recevoirTransferts_; __m = sb_mouvement_; sb_mouvement_ = function () { throw new Error("panne Google"); }');
const tr = `[{ id: 'T9', ts: Date.now(), de: 'B1', vers: 'B2', ref: 'ECH-TU', nom: 'Écharpe', qte: 2 }]`; try { run('tb_recevoirTransferts_(' + tr + ')'); } catch (e) { /* panne voulue */ }
run('sb_mouvement_ = __m'); const tA = s('ECH-TU'); run('tb_recevoirTransferts_(' + tr + ')'); run('appliquerTransferts()');
check(s('ECH-TU') === tA && tA !== a7, 'transfert interrompu : jamais rejoué');
check(/interrompu/.test(run('appliquerTransferts()')) || /1 à vérifier/.test(run('appliquerTransferts()')), 'transfert interrompu : signalé à vérifier');
{ const k = run('sb_onglet_(TB.ONGLET)'); const cf = k.row(1, 20).indexOf('Appliqué 03_PRODUITS') + 1; k.set(2, cf, '✓ vérifié'); }
run('tb_recevoirTransferts_(' + tr.replace('T9', 'T10') + ')'); const tB = s('ECH-TU'); run('tb_recevoirTransferts_(' + tr.replace('T9', 'T10') + ')');
check(tB !== tA && s('ECH-TU') === tB, 'transfert envoyé deux fois : appliqué une seule fois');
// double affiche : comptage bloqué pendant le match des Spacer's
{ const cj = h => { const o = { Date: new Date(2027, 0, 16), Heure: '14:00', Match: "France Avenir vs Mariannes 92 & Spacer's vs Saint-Nazaire", "Adversaire Spacer's": 'Saint-Nazaire' };
  run('__l = cm_lire_'); ctx.__cal = o; run('cm_lire_ = function () { return { lignes: [__cal] }; }'); const r = run(`cm_matchEnCours_(null, new Date(2027, 0, 16, ${h}, 0))`); run('cm_lire_ = __l'); return r; };
  check(!cj(15) && cj(18) && cj(20) && !cj(22), 'double affiche : comptage bloqué de 16 h à 21 h, libre avant'); }
console.log('5. Inventaire : plus aucune écriture dans le stock');
['eb_appliquer', 'eb_auto_', 'majTabletteGP', 'majTabletteVIP', 'rc_appliquer'].forEach(f => assert.throws(() => run(f + '()'), /Bloqué depuis le 23\/12/, f)); ok++; console.log('  ✓ les 5 commandes sont bloquées');

console.log('6. FINANCES et CAISSE');
run('majFichierBoutique()'); run('fb_activerCRM_()'); const fi = texte('FINANCES', 11);
check(/Spacer's vs Nice\|30\|40\|\|70\|58\.3\d*\|-930\|10\|15\|0.6\|40/.test(fi), 'marge : 30 € TTC = 25 € HT − 10 € de coût = 15 € ; le short sans prix d\'achat est à part');
check(/Écart de caisse : Nice, GP, CB\|-5/.test(fi) && /Caisse pas comptée : Nice, VIP, CB\|40/.test(fi), 'à régler : écart de −5 € et caisse VIP pas comptée');
const CT = crm.insertSheet('25_CONTROLES_CAISSE'); CT.appendRow(run('FB.ENTETES_CONTROLES')); CT.appendRow([new Date(), "Spacer's vs Nice", 'Boutique VIP', 40, 40, 38, -2, 0, '', '', 0, 'Méline', 'ticket perdu', '']);
run('majFichierBoutique()'); run('fb_activerCRM_()'); const f2 = texte('FINANCES', 11);
check(!/Caisse pas comptée/.test(f2) && /ℹ expliqué : ticket perdu/.test(f2), 'contrôle saisi et justifié dans CAISSE : l\'alerte disparaît de FINANCES');
const K = F.getSheetByName('CAISSE'); check(K.get(4, 2) === "Spacer's vs Nice" && K.get(15, 7) === '❌ écart à expliquer', 'CAISSE : clôture de la tablette affichée');
CT.appendRow([new Date(), "Spacer's vs Nice", 'Boutique VIP', 40, 40, 30, -10, 0, 0, '', 0, 'Méline', 'RAS', '']);
check(run('fb_clotures_()').some(c => c.boutique === 'VIP' && c.type === 'CB' && /^❌/.test(c.etat)), '« RAS » n\'explique pas un écart');
CT.appendRow([new Date(2020, 0, 1), "Spacer's vs Nice", 'Boutique GP', 30, 30, 30, 0, 0, '', '', 0, 'Méline', '', '']);
check(run('fb_clotures_()').some(c => c.boutique === 'GP' && c.type === 'CB' && c.ecart === -5), 'un ancien contrôle ne masque pas une clôture plus récente');

console.log('7. Retours des agents du 23/12 (soir)');
V.appendRow([new Date(2026, 9, 17, 20), 'hors_match', 'RV-01-1710', '', 'Écharpe', '', 1, 15, 15, "Spacer's vs Sète", 'B2', '2026-2027', 'À confirmer', '', '']);
M.appendRow(run('SB.ENTETES_MOUVEMENTS').map(k => ({ horodatage: new Date(2026, 11, 5, 19), type: 'RETRAIT_ADDON', ref_boutique: 'ECH-TU', produit: 'Écharpe', point: 'B1', quantite: -1, valeur: -5, type_dotation: 'Demi-abonnement', match: "Spacer's vs Nice" }[k] || '')));
P.set(P.find(8, 'ECH-TU', 2), 6, 0);
const NT = crm.getSheetByName('26c_NOTES_TABLETTE'); check(NT && NT.get(1, 1) === 'cle', '26c créé dès la mise en forme, avec ses en-têtes'); NT.appendRow(['n1', new Date(), "Spacer's vs Nice", '', 'B1', 's', 'À voir', 'Relais Marie → Thomas : tiroir -5,00 €']);
run('majFichierBoutique()'); run('fb_activerCRM_()'); run('dy_tourner_(false)');
const f3 = texte('FINANCES', 11);
check(/Caisse jamais comptée : Sète VIP\|15/.test(f3), 'vente VIP notée à la main : comptée dans « Caisse jamais comptée »');
check(/Spacer's vs Nice\|70\|0\|\|\|70\|11.67\|58.33/.test(f3), 'encaissements : CB, espèces, TVA et HT par match');
check(/Écharpe\|05\/12\/2026\|1\|5\|.*Demi-abonnement/.test(f3), 'écharpe du demi-abonné : dans les cadeaux, plus dans les ventes Tickie');
check(/offert\|.*demi-abonné/.test(texte('JOURNAL', 12)), 'JOURNAL : écharpe « offerte », pas « payée en ligne »');
check(/^✏ À régler/.test(K.get(7, 1)) && /Relais Marie/.test(K.get(28, 3)), 'CAISSE : phrase « quoi faire » et notes des tablettes');
{ const B = F.getSheetByName('COMPTAGE'), i = B.find(1, 'ECH-TU', 9); check(/\+1 VIP/.test(B.get(i, 10)), 'réassort : boutique VIP vide, déjà vendu cette saison, reste au dépôt → +1'); }
V.appendRow([new Date(2026, 11, 5, 20), 'tablette', 's9', '', 'Écharpe', '', 1, 15, 15, "Spacer's vs Nice", 'B1', '2026-2027', 'CB', '', '']);
check(/pas encore sorties du stock \(Nice : 1\)/.test(run('fb_refusNonSync_(fb_donnees_())')), 'import coupé : le comptage est refusé tant que le stock n\'est pas complété');
console.log('\n' + ok + ' contrôles OK');
