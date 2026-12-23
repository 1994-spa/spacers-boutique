// COMMANDES, STOCKS, À COMMANDER, JOURNAL, FINANCES (Onglets_Dylan.gs, Finances_Boutique.gs) et blocages du 23/12/2026.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const DIR = path.join(__dirname, '../../apps-script/crm');
const { creerContexte } = require('../fichier_boutique/harnais');
let ok = 0; const check = (c, m) => { assert(c, m); ok++; console.log('  ✓ ' + m); };
const T = creerContexte(), { ctx, crm } = T, run = c => vm.runInContext(c, ctx);
['Onglets_Dylan', 'Finances_Boutique', 'Sync_EnBoutique', 'MAJ_Tablette_Boutique', 'Recalage_Elise'].forEach(f => vm.runInContext(fs.readFileSync(path.join(DIR, f + '.gs'), 'utf8'), ctx));
run('var GESTION_AUTEUR_ = ""; function logDiag() {}');
const P = crm.insertSheet('03_PRODUITS');
[['produit', 'categorie', 'prix_vente', 'cout', 'stock_B1', 'stock_B2', 'actif', 'ref_boutique', 'modele', 'taille', 'seuil_alerte', 'stock_R'],
 ['Maillot Bleu Nuit - M', 'Maillots', 62, 32, 2, 0, true, 'MAI-BNU-M', 'Maillot Bleu Nuit', 'M', 3, 0],
 ['Maillot Bleu Nuit - L', 'Maillots', 62, 32, 0, 0, true, 'MAI-BNU-L', 'Maillot Bleu Nuit', 'L', 3, 4],
 ['Écharpe', 'Accessoires', 15, 5, 10, 5, true, 'ECH-TU', 'Écharpe', 'TU', 3, 100],
 ['Short - M', 'Shorts', 40, '', 2, 0, true, 'SHO-M', 'Short', 'M', 3, 0]].forEach(r => P.appendRow(r));
const M = crm.insertSheet('11_MOUVEMENTS_STOCK'); M.appendRow(run('SB.ENTETES_MOUVEMENTS'));
const A = crm.insertSheet('02_ACHATS'); A.appendRow(['date', 'fournisseur', 'produit', 'categorie', 'quantite', 'cout_unitaire', 'cout_total', 'compte_pennylane', 'reference_pennylane', 'ref_boutique', 'point_reception']);
const V = crm.insertSheet('01_VENTES'); V.appendRow(['date', 'source', 'commande', 'email', 'produit', 'categorie', 'quantite', 'prix_unitaire', 'CA', 'match_associe', 'boutique_id', 'saison', 'mode_paiement', 'prix_brut', 'remise']);
V.appendRow([new Date(2026, 11, 5, 20), 'tablette', 's1', '', 'Écharpe', '', 2, 15, 30, "Spacer's vs Nice", 'B1', '2026-2027', 'CB', '', '']);
V.appendRow([new Date(2026, 11, 5, 20), 'tablette', 's2', '', 'Short - M', '', 1, 40, 40, "Spacer's vs Nice", 'B2', '2026-2027', 'CB', '', '']);
crm.insertSheet('21_LIGNES_LIVE').appendRow(['ID vente', 'Horodatage', 'ID événement Tickie', 'Boutique', 'Réf.', 'Produit', 'Catégorie', 'Qté', 'PU TTC', 'CA TTC', 'Mode']);
const CAL = crm.insertSheet('04b_CALENDRIER'); CAL.appendRow(['ID événement Tickie', 'Date', 'Heure', 'Match', "Adversaire Spacer's", 'Statut', 'Tablettes', 'Jauge']);
const CL = crm.insertSheet('26b_CLOTURES_TABLETTE'); CL.appendRow(['cle', 'cloture_le', 'match', 'date_match', 'boutique', 'session', 'saisi_par', 'type', 'terminal', 'tablette_EUR', 'compte_EUR', 'ecart_EUR']);
CL.appendRow(['a', '', "Spacer's vs Nice", new Date(2026, 11, 5), 'B1', 's', 'Elise', 'CB', '', 30, 25, -5]); CL.appendRow(['b', '', "Spacer's vs Nice", new Date(2026, 11, 5), 'B2', 's', 'Elise', 'CB', '', 40, '', '']);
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
check(!/🔴[^\n]*Maillot Domicile Bleu Nuit\|M/.test(texte('À COMMANDER')) && /Maillot Domicile Bleu Nuit\|M\|2\|5/.test(texte('À COMMANDER')), 'À COMMANDER : la commande en cours est déduite du manque');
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
ed(C, 9, 21, true); run('dy_tourner_(false)');
check(s('MAI-BNU-M') === '5/2/0' && C.get(9, 21) === false && C.get(9, N) === '⛔ NE PAS COCHER', 'ligne ⛔ : bloquée, la case se décoche');
cde(10, ligne('B4', new Date(), 'FULL ACE', 'Maillot Domicile Bleu Nuit', 1, '', 30, 'FA10', 'Dylan', true));
run('var __o = sb_mouvement_, __n = 0; sb_mouvement_ = function (m) { __o(m); throw new Error("panne Google"); }'); run('dy_tourner_(false)'); run('sb_mouvement_ = __o'); run('dy_tourner_(false)');
check(/^🔒/.test(C.get(10, N)) && s('MAI-BNU-M') === '6/2/0', 'panne pendant l\'enregistrement : ligne 🔒, jamais rejouée');
C.getRange(6, 1).setValue('oups'); run('dy_tourner_(false)');
check(F.getSheetByName('COMMANDES') === C && C.get(7, 1) === 'B3' && /^⛔/.test(C.get(4, 1)), 'en-tête abîmé : rien n\'est effacé, l\'alerte s\'affiche');
C.getRange(6, 1).setValue('Commande'); run('dy_tourner_(false)');
check(C.get(4, 1) === '', 'en-tête rétabli : l\'alerte disparaît');

console.log('3. JOURNAL');
const so = (l, v) => J.getRange(l, 1, 1, 10).setValues([v]);
so(7, [new Date(2026, 11, 20), 'Boutique GP', 'Maillot Domicile Bleu Nuit', 'M', 1, 'Jeu concours / réseaux sociaux', 'Julie', 'Jeu Instagram', 'Dylan', true]); run('dy_tourner_(false)');
check(/^✅ DOT-/.test(J.get(7, 11)) && J.get(7, 3) === '' && s('MAI-BNU-M') === '6/1/0', 'maillot pour un jeu concours : stock GP −1, bon créé, ligne vidée');
check(/Cadeau \/ lot\|MAI-BNU-M\|Maillot Domicile Bleu Nuit\|M\|1/.test(texte('JOURNAL', 12)) && /sortie du 20\/12\/2026/.test(texte('JOURNAL', 12)), 'la sortie apparaît dans le journal, même nom que STOCKS, avec sa date');
so(8, ['', 'Boutique GP', 'Short Domicile Bleu Nuit', 'M', 1, 'Jeu concours / réseaux sociaux', 'Julie', 'Jeu', 'Dylan', true]); run('dy_tourner_(false)');
check(/prix d'achat inconnu/.test(J.get(8, 11)) && s('SHO-M') === '0/2/0', 'article sans prix d\'achat : sortie refusée (valeur du cadeau inconnue)');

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

console.log('5. Inventaire : plus aucune écriture dans le stock');
['eb_appliquer', 'eb_auto_', 'majTabletteGP', 'majTabletteVIP', 'rc_appliquer'].forEach(f => assert.throws(() => run(f + '()'), /Bloqué depuis le 23\/12/, f)); ok++; console.log('  ✓ les 5 commandes sont bloquées');

console.log('6. FINANCES et CAISSE');
run('majFichierBoutique()'); run('fb_activerCRM_()'); const fi = texte('FINANCES', 11);
check(/Spacer's vs Nice\|30\|40\|\|70\|1000\|-930\|10\|15\|0.6\|40/.test(fi), 'marge : 30 € TTC = 25 € HT − 10 € de coût = 15 € ; le short sans prix d\'achat est à part');
check(/Écart de caisse : Nice, GP, CB\|-5/.test(fi) && /Caisse pas comptée : Nice, VIP, CB\|40/.test(fi), 'à régler : écart de −5 € et caisse VIP pas comptée');
const K = F.getSheetByName('CAISSE'); check(K.get(4, 2) === "Spacer's vs Nice" && K.get(15, 7) === '❌ écart à expliquer', 'CAISSE : clôture de la tablette affichée');
console.log('\n' + ok + ' contrôles OK');
