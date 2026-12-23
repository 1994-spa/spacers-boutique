/**
 * ============================================================================
 *  ONGLETS DE DYLAN (30/11/2026) — fichier « Boutique Spacer's — stock et ventes 2026-2027 »
 * ----------------------------------------------------------------------------
 *  Demande de Dylan (27/11), validée par Clément (30/11) : 3 onglets pour la boutique.
 *   COMMANDES : une ligne par commande × produit, une colonne par taille.
 *               À la livraison : prix HT + n° de facture + prénom, coche « ✅ Reçu au dépôt »
 *               → entrée au DÉPÔT du CRM (enregistrerReception : stock, coût moyen, 02_ACHATS).
 *               La ligne reste en historique, marquée « ✅ Reçu le … ».
 *   STOCKS    : VUE SEULE. Lieu × produit × tailles (Boutique GP, Boutique VIP, Dépôt + total),
 *               lue dans le CRM toutes les 10 min. Le comptage reste dans « En boutique »
 *               (Inventaire 2026 2027) tant que Clément n'a pas basculé.
 *   JOURNAL   : ① sorties de stock à saisir (jeu concours, cadeau, casse…) → « ✅ Valider »
 *               → bon de dotation du CRM (enregistrerDotation, n° DOT-…), la ligne se vide ;
 *               ② journal complet : ventes tablettes, hors match, add-ons remis, sorties de stock.
 *  Les anciens onglets 1_COMMANDE, 2_BOUTIQUE et 3_JOURNAL_VENTES sont masqués (pas supprimés).
 *  Dépendances : Stock_Boutique.gs (sb_*, enregistrerReception, enregistrerDotation),
 *                Fichier_Boutique.gs (fb_activerCRM_, fb_fichier_, fb_donnees_, jeton, FB).
 *  Installation : ▶ dy_installer (une fois). Désinstallation : ▶ dy_desinstaller.
 * ============================================================================
 */
const DY = {
  T: { CDE: 'COMMANDES', STK: 'STOCKS', JRN: 'JOURNAL' },
  A_MASQUER: ['1_COMMANDE', '2_BOUTIQUE', '3_JOURNAL_VENTES'],
  TAILLES: ['116', '128', '140', '152', '164', 'S', 'M', 'L', 'XL', '2XL', '3XL', 'TU'],
  ALIAS: { 'Maillot Bleu Nuit': 'Maillot Domicile Bleu Nuit', 'Maillot Blanc': 'Maillot Extérieur Blanc',
           'Maillot Bleu Ciel': 'Maillot Libéro Ciel', 'Short': 'Short Domicile Bleu Nuit' },
  LIEUX: [['B1', 'Boutique GP'], ['B2', 'Boutique VIP (partenaires)'], ['R', 'Dépôt (réserve)']],
  ORDRE_CAT: ['Maillots', 'Shorts', 'T-shirts', 'Polos', 'Sweats', 'Accessoires'],
  NUIT: '#0b1f3a', JAUNE: '#fff2cc', GRIS: '#eef1f5', BLEU: '#dcebfa', ORANGE: '#fde9d9',
  CDE_HDR: 6, CDE_LIGNES: 200,
  CDE_DEBUT: ['Commande', 'Date de la commande', 'Fournisseur', 'Produit'],
  CDE_FIN: ['Total', 'Prix d\'achat HT (unitaire)', 'N° de facture', 'Saisi par', '✅ Reçu au dépôt', 'Statut'],
  SOR_HDR: 6, SOR_LIGNES: 10,
  SOR_COLS: ['Date', 'Pris dans', 'Produit', 'Taille', 'Qté', 'Motif', 'Bénéficiaire', 'Occasion (match, jeu, soirée…)',
             'Saisi par', '✅ Valider', 'Résultat'],
  JRN_COLS: ['Date', 'Match / occasion', 'Lieu', 'Type', 'Réf.', 'Article', 'Taille', 'Qté', 'PU TTC', 'CA TTC',
             'Paiement / motif', 'Remarque']
};

/* ================================ INSTALLATION ================================ */

function dy_installer() {
  fb_activerCRM_();
  const ss = fb_fichier_();
  const C = dy_catalogue_();
  const shC = dy_ongletCommandes_(ss, C);
  const shJ = dy_ongletJournal_(ss, C);
  dy_construireStocks_(ss, C);
  dy_remplirJournal_(shJ);
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('DY_IMPORT_FAIT') || !String(shC.getRange(DY.CDE_HDR + 1, 4).getValue())) {   // une seule fois, onglet vide
    Logger.log(dy_importerCommandesDylan_(shC));
    props.setProperty('DY_IMPORT_FAIT', new Date().toISOString());
  }
  dy_retirerTotaux_(shC);
  dy_totaux_(shC);
  [DY.T.CDE, DY.T.STK, DY.T.JRN].forEach((t, i) => {
    const sh = ss.getSheetByName(t);
    ss.setActiveSheet(sh); ss.moveActiveSheet(i + 2);
  });
  DY.A_MASQUER.forEach(t => { const sh = ss.getSheetByName(t); if (sh && !sh.isSheetHidden()) sh.hideSheet(); });
  fb_retirerDeclencheurs_(h => h === 'dy_maj' || h === 'dy_surModification' || h === 'dy_traiter');
  ScriptApp.newTrigger('dy_maj').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('dy_surModification').forSpreadsheet(ss.getId()).onEdit().create();
  Logger.log('Onglets COMMANDES, STOCKS, JOURNAL en place · masqués : ' + DY.A_MASQUER.join(', ')
    + ' · déclencheurs : ' + ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()).join(', '));
}

/** Retire les déclencheurs et ré-affiche les anciens onglets (les onglets de Dylan restent en place). */
function dy_desinstaller() {
  fb_retirerDeclencheurs_(h => h === 'dy_maj' || h === 'dy_surModification' || h === 'dy_traiter');
  const ss = fb_fichier_();
  DY.A_MASQUER.forEach(t => { const sh = ss.getSheetByName(t); if (sh) sh.showSheet(); });
}

/* ================================ DÉCLENCHEURS ================================ */

function dy_maj() { dy_tourner_(false); }

function dy_traiter() {
  fb_retirerDeclencheurs_(h => h === 'dy_traiter');
  dy_tourner_(true);
}

function dy_surModification(e) {
  if (!e || !e.range) return;
  if (e.range.getNumRows() > 1 || e.range.getNumColumns() > 1) return;
  if (e.range.getValue() !== true) return;
  const sh = e.range.getSheet(), nom = sh.getName(), c = e.range.getColumn(), r = e.range.getRow();
  const cRecu = DY.CDE_DEBUT.length + DY.TAILLES.length + 5;
  if (nom === DY.T.CDE && c === cRecu && r > DY.CDE_HDR) {
    sh.getRange(r, cRecu + 1).setValue('⏳ Reçu noté : entrée au dépôt dans 1 à 2 minutes…');
  } else if (nom === DY.T.JRN && c === 10 && r > DY.SOR_HDR && r <= DY.SOR_HDR + DY.SOR_LIGNES) {
    sh.getRange(r, 11).setValue('⏳ Validation reçue : prise en compte dans 1 à 2 minutes…');
  } else return;
  const deja = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'dy_traiter');
  if (!deja) ScriptApp.newTrigger('dy_traiter').timeBased().after(5 * 1000).create();
}

function dy_tourner_(relancer) {
  fb_activerCRM_();
  const ss = fb_fichier_();
  if (!fb_prendreJeton_()) {
    if (relancer && !ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'dy_traiter')) {
      ScriptApp.newTrigger('dy_traiter').timeBased().after(30 * 1000).create();
    }
    return;
  }
  try {
    let C = dy_catalogue_();
    const shC = dy_ongletCommandes_(ss, C), shJ = dy_ongletJournal_(ss, C);
    const mC = dy_traiterCommandes_(shC, C), mJ = dy_traiterSorties_(shJ, C);
    const quand = Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM HH:mm');
    if (mC.length) shC.getRange('A4').setValue('Dernier traitement (' + quand + ') : ' + mC.join(' · '));
    if (mJ.length) shJ.getRange('A4').setValue('Dernier traitement (' + quand + ') : ' + mJ.join(' · '));
    if (mC.length || mJ.length) {
      logDiag('Fichier boutique (onglets Dylan)', 'INFO', mC.concat(mJ).join('\n'));
      C = dy_catalogue_();
    }
    dy_totaux_(shC);
    dy_construireStocks_(ss, C);
    dy_remplirJournal_(shJ);
  } finally { fb_rendreJeton_(); }
}

/* ================================ CATALOGUE ================================ */

function dy_taille_(t) {
  let s = String(t === null || t === undefined ? '' : t).trim().toUpperCase();
  if (/^\d+(\.0+)?$/.test(s)) s = String(parseInt(s, 10));
  if (s === 'XXL') s = '2XL';
  if (s === '' || s === 'NULL' || s === 'NONE' || s === '//') s = 'TU';
  return DY.TAILLES.indexOf(s) >= 0 ? s : null;
}

function dy_libelle_(x) {
  const base = DY.ALIAS[x.modele] || x.modele || x.produit;
  const t = dy_taille_(x.taille);
  return t ? { lib: base, col: t } : { lib: base + ' ' + String(x.taille).trim(), col: 'TU' };
}

function dy_catalogue_() {
  const P = sb_lireProduits_();
  const lignes = {}, idx = {};
  P.rows.filter(x => x.ref && x.actif).forEach(x => {
    const l = dy_libelle_(x);
    if (!lignes[l.lib]) lignes[l.lib] = { lib: l.lib, cat: String(x.categorie || ''), cols: {} };
    lignes[l.lib].cols[l.col] = x;
    (idx[l.lib] = idx[l.lib] || {})[l.col] = x;
  });
  const rang = c => { const i = DY.ORDRE_CAT.indexOf(c); return i < 0 ? 99 : i; };
  const liste = Object.keys(lignes).map(k => lignes[k])
    .sort((a, b) => (rang(a.cat) - rang(b.cat)) || a.lib.localeCompare(b.lib, 'fr', { numeric: true }));
  return { P: P, liste: liste, idx: idx };
}

/* ================================ STOCKS (vue) ================================ */

function dy_construireStocks_(ss, C) {
  const sh = ss.getSheetByName(DY.T.STK) || ss.insertSheet(DY.T.STK);
  const nbC = 2 + DY.TAILLES.length + 1;
  sh.clear(); sh.clearConditionalFormatRules();
  const maj = Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy HH:mm');
  sh.getRange('A1').setValue('STOCKS — par lieu, produit et taille').setFontSize(14).setFontWeight('bold').setFontColor(DY.NUIT);
  sh.getRange('A2').setValue('Vue seule, lue dans le stock du club (CRM) le ' + maj + ' · se met à jour toute seule toutes les 10 min · rien à saisir ici. '
    + 'Le comptage se fait dans l\'onglet « En boutique » de l\'Inventaire 2026 2027. Case grise = taille qui n\'existe pas pour ce produit. '
    + 'Chiffre rouge = taille épuisée sur ce stand.').setFontStyle('italic').setFontColor('#555555').setWrap(false);
  const ent = ['Lieu', 'Produit'].concat(DY.TAILLES).concat(['Total']);
  const vals = [], fonds = [], polices = [], gras = [];
  const tot = { B1: 0, B2: 0, R: 0 };
  C.liste.forEach(p => {
    const totT = DY.TAILLES.map(() => 0);
    DY.LIEUX.forEach(([pt, nom]) => {
      let t = 0;
      const row = [nom, p.lib], f = ['#ffffff', '#ffffff'], c = ['#000000', '#000000'];
      DY.TAILLES.forEach((tl, i) => {
        const x = p.cols[tl];
        if (!x) { row.push(''); f.push(DY.GRIS); c.push('#000000'); return; }
        const q = Number(x[pt]) || 0;
        t += q; totT[i] += q;
        row.push(q); f.push('#ffffff'); c.push(q === 0 && pt !== 'R' ? '#c00000' : '#000000');
      });
      row.push(t); f.push('#ffffff'); c.push('#000000');
      tot[pt] += t;
      vals.push(row); fonds.push(f); polices.push(c); gras.push(new Array(nbC).fill('normal'));
    });
    vals.push(['Total', p.lib].concat(DY.TAILLES.map((tl, i) => (p.cols[tl] ? totT[i] : ''))).concat([totT.reduce((a, b) => a + b, 0)]));
    fonds.push(new Array(nbC).fill(DY.BLEU)); polices.push(new Array(nbC).fill('#000000')); gras.push(new Array(nbC).fill('bold'));
  });
  sh.getRange('A3').setValue('Pièces en stock : Boutique GP ' + tot.B1 + ' · Boutique VIP ' + tot.B2 + ' · Dépôt ' + tot.R
    + ' · total ' + (tot.B1 + tot.B2 + tot.R)).setFontWeight('bold').setFontColor(DY.NUIT);
  sh.getRange(4, 1, 1, nbC).setValues([ent]).setBackground(DY.NUIT).setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center');
  if (vals.length) {
    const rg = sh.getRange(5, 1, vals.length, nbC);
    rg.setValues(vals).setBackgrounds(fonds).setFontColors(polices).setFontWeights(gras);
    sh.getRange(5, 3, vals.length, nbC - 2).setHorizontalAlignment('center');
    for (let i = 0; i < vals.length; i += 4) sh.getRange(5 + i + 3, 1, 1, nbC).setBorder(null, null, true, null, null, null);
  }
  sh.setFrozenRows(4); sh.setFrozenColumns(2);
  sh.setColumnWidth(1, 190); sh.setColumnWidth(2, 230); sh.setColumnWidths(3, DY.TAILLES.length, 52); sh.setColumnWidth(nbC, 60);
  sh.setHiddenGridlines(true);
  dy_proteger_(sh, [], 'Vue lue dans le CRM — rien à saisir ici');
}

/* ================================ COMMANDES ================================ */

function dy_colsCommande_() { return DY.CDE_DEBUT.concat(DY.TAILLES).concat(DY.CDE_FIN); }

function dy_ongletCommandes_(ss, C) {
  let sh = ss.getSheetByName(DY.T.CDE);
  if (sh && String(sh.getRange(DY.CDE_HDR, 1).getValue()) !== 'Commande') { ss.deleteSheet(sh); sh = null; }   // onglet incomplet
  const cols = dy_colsCommande_(), nbC = cols.length;
  const L0 = DY.CDE_HDR + 1, n = DY.CDE_LIGNES;
  const cT = DY.CDE_DEBUT.length + 1, cTot = cT + DY.TAILLES.length;
  if (!sh) {
    sh = ss.insertSheet(DY.T.CDE);
    sh.getRange('A1').setValue('COMMANDES — ce qui est commandé, puis reçu au dépôt').setFontSize(14).setFontWeight('bold').setFontColor(DY.NUIT);
    sh.getRange('A2').setValue('📌 QUAND TU COMMANDES : une ligne par produit — nom de la commande, date, fournisseur, produit (liste), quantité par taille.').setFontColor('#333333');
    sh.getRange('A3').setValue('📦 À LA LIVRAISON : vérifie les quantités, écris le prix d\'achat HT unitaire, le n° de facture et ton prénom, puis coche « ✅ Reçu au dépôt » : tout entre au DÉPÔT en 1 à 2 min. '
      + 'Statut ✅ = enregistré, la ligne reste en historique (ne plus la modifier) · ❌ = rien enregistré : lis, corrige, recoche. Produit ou taille absent : prévenir Clément.').setFontColor('#333333');
    sh.getRange('A4').setValue('Prêt.').setFontColor('#555555');
    sh.getRange(DY.CDE_HDR, 1, 1, nbC).setValues([cols]).setBackground(DY.NUIT).setFontColor('#ffffff').setFontWeight('bold')
      .setHorizontalAlignment('center').setWrap(true);
    sh.getRange(L0, 1, n, nbC).setBackground(DY.JAUNE);
    sh.getRange(L0, cTot, n, 1).setBackground(DY.GRIS).setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(L0, nbC, n, 1).setBackground(DY.GRIS).setWrap(true);
    const lettre = k => String.fromCharCode(64 + k);
    sh.getRange(L0, 2, n, 1).setNumberFormat('dd/MM/yyyy');
    sh.getRange(L0, cT, n, DY.TAILLES.length).setHorizontalAlignment('center').setNumberFormat('0');
    sh.getRange(L0, cTot + 1, n, 1).setNumberFormat('#,##0.00 €');
    sh.getRange(L0, cTot + 4, n, 1).insertCheckboxes().setBackground('#ffffff');
    sh.setFrozenRows(DY.CDE_HDR); sh.setFrozenColumns(4);
    sh.setColumnWidth(1, 140); sh.setColumnWidth(2, 95); sh.setColumnWidth(3, 120); sh.setColumnWidth(4, 230);
    sh.setColumnWidths(cT, DY.TAILLES.length, 46); sh.setColumnWidth(cTot, 55); sh.setColumnWidth(cTot + 1, 95);
    sh.setColumnWidth(cTot + 2, 110); sh.setColumnWidth(cTot + 3, 90); sh.setColumnWidth(cTot + 4, 80); sh.setColumnWidth(nbC, 320);
    sh.setRowHeight(DY.CDE_HDR, 42);
    const L1 = L0 + n - 1, lettreFin = lettre(cTot - 1);
    dy_proteger_(sh, ['A' + L0 + ':' + lettreFin + L1, lettre(cTot + 1) + L0 + ':' + lettre(cTot + 4) + L1],
      'Colonnes grises remplies par le CRM — ne pas modifier');
  }
  const regle = SpreadsheetApp.newDataValidation().requireValueInList(C.liste.map(p => p.lib), true).setAllowInvalid(false).build();
  sh.getRange(L0, 4, n, 1).setDataValidation(regle);
  return sh;
}

function dy_traiterCommandes_(sh, C) {
  const L0 = DY.CDE_HDR + 1, nbC = dy_colsCommande_().length;
  const cRecu = nbC - 2;   // index 0-based de « ✅ Reçu au dépôt » (la dernière colonne est « Statut »)
  const v = sh.getRange(L0, 1, DY.CDE_LIGNES, nbC).getValues();
  const out = [];
  v.forEach((r, i) => {
    if (r[cRecu] !== true) return;
    if (String(r[nbC - 1] || '').indexOf('✅') === 0) return;
    const ligne = L0 + i;
    let msg;
    try { msg = '✅ ' + dy_recevoir_(r, C); }
    catch (e) { msg = '❌ ' + e.message + ' — rien n\'a été enregistré'; sh.getRange(ligne, cRecu + 1).setValue(false); }
    sh.getRange(ligne, nbC).setValue(msg);
    out.push('ligne ' + ligne + ' ' + msg);
  });
  return out;
}

function dy_recevoir_(r, C) {
  const nT = DY.TAILLES.length, k0 = DY.CDE_DEBUT.length, kF = k0 + nT;
  const lib = String(r[3] || '').trim();
  if (!lib) throw new Error('choisis le produit (colonne D)');
  const cols = C.idx[lib];
  if (!cols) throw new Error('produit « ' + lib + ' » absent du catalogue du CRM');
  const prix = Number(r[kF + 1]), fact = String(r[kF + 2] || '').trim(), qui = String(r[kF + 3] || '').trim();
  if (!qui) throw new Error('prénom obligatoire (colonne « Saisi par »)');
  if (!fact) throw new Error('n° de facture obligatoire');
  if (!(prix > 0)) throw new Error('prix d\'achat HT unitaire obligatoire');
  const lignes = [], manque = [];
  DY.TAILLES.forEach((t, k) => {
    const brut = r[k0 + k];
    if (brut === '' || brut === null) return;
    const q = Number(brut);
    if (!(q >= 0) || Math.round(q) !== q) throw new Error('quantité invalide en ' + t);
    if (!q) return;
    if (!cols[t]) manque.push(t); else lignes.push({ ref: cols[t].ref, R: q });
  });
  if (manque.length) throw new Error('taille(s) ' + manque.join(', ') + ' absente(s) du catalogue pour ' + lib + ' : prévenir Clément pour créer la référence');
  if (!lignes.length) throw new Error('aucune quantité saisie');
  const total = lignes.reduce((s, l) => s + l.R, 0);
  dy_avecAuteur_(qui, () => enregistrerReception({
    lignes: lignes, prix_achat: prix, reference: fact,
    fournisseur: String(r[2] || '').trim() || String(r[0] || '').trim()
  }));
  return 'Reçu le ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy HH:mm') + ' par ' + qui + ' : '
    + total + ' pièce(s) entrée(s) au dépôt (facture ' + fact + ')';
}

/** Reprend une fois les commandes saisies par Dylan dans « Commandes Boutique » de l'Inventaire. */
function dy_importerCommandesDylan_(sh) {
  const inv = SpreadsheetApp.openById(LI.INV_ID);
  const src = inv.getSheetByName('Commandes Boutique');
  if (!src) return 'Import : onglet « Commandes Boutique » introuvable dans l\'Inventaire.';
  const v = src.getDataRange().getValues();
  const h = v.findIndex(r => String(r[0]).trim() === 'Commande');
  if (h < 0) return 'Import : en-tête « Commande » introuvable.';
  const nbC = dy_colsCommande_().length, k0 = DY.CDE_DEBUT.length, kF = k0 + DY.TAILLES.length;
  const tailSrc = v[h].slice(3).map(x => dy_taille_(x));
  const lignes = [];
  v.slice(h + 1).forEach(r => {
    const produit = String(r[2] || '').trim();
    if (!produit || /^total/i.test(String(r[0])) || /^total/i.test(produit)) return;
    const out = new Array(nbC).fill('');
    out[0] = String(r[0] || '').trim(); out[1] = r[1] || ''; out[3] = produit;
    let q = 0;
    tailSrc.forEach((t, i) => {
      if (!t) return;
      const x = Number(r[3 + i]) || 0;
      if (x) { out[k0 + DY.TAILLES.indexOf(t)] = x; q += x; }
    });
    if (!q) return;
    const pasRecu = r.some(x => /pas encore/i.test(String(x)));
    out[kF + 4] = !pasRecu;
    out[nbC - 1] = pasRecu ? 'Commandé — pas encore livré (repris du tableau de Dylan)'
                           : '✅ Déjà en stock avant le 30/11 (repris du tableau de Dylan, rien n\'a été ré-enregistré)';
    lignes.push(out);
  });
  if (!lignes.length) return 'Import : aucune ligne.';
  const L0 = DY.CDE_HDR + 1;
  lignes.forEach((l, i) => {
    sh.getRange(L0 + i, 1, 1, kF).setValues([l.slice(0, kF)]);
    sh.getRange(L0 + i, kF + 2, 1, nbC - kF - 1).setValues([l.slice(kF + 1)]);
  });
  return 'Import : ' + lignes.length + ' ligne(s) reprise(s) du tableau de Dylan.';
}

/** Colonne « Total » calculée par le script (les formules donnent #ERROR! dans ce classeur, paramètres régionaux). */
function dy_totaux_(sh) {
  const L0 = DY.CDE_HDR + 1, k0 = DY.CDE_DEBUT.length, nT = DY.TAILLES.length;
  const v = sh.getRange(L0, k0 + 1, DY.CDE_LIGNES, nT).getValues();
  sh.getRange(L0, k0 + nT + 1, DY.CDE_LIGNES, 1).setValues(v.map(r => {
    const q = r.filter(x => x !== '' && x !== null && !isNaN(Number(x)));
    return [q.length ? q.reduce((s, x) => s + Number(x), 0) : ''];
  }));
}

/** À lancer une fois si l'onglet COMMANDES est abîmé : il est refait à neuf (les commandes de Dylan sont reprises). */
function dy_refaireCommandes() {
  fb_activerCRM_();
  const ss = fb_fichier_();
  const sh = ss.getSheetByName(DY.T.CDE);
  if (sh) ss.deleteSheet(sh);
  dy_installer();
}

/** Lignes « Total … » reprises par erreur du tableau de Dylan (import du 30/11) : effacées. */
function dy_retirerTotaux_(sh) {
  const L0 = DY.CDE_HDR + 1, nbC = dy_colsCommande_().length, kF = DY.CDE_DEBUT.length + DY.TAILLES.length;
  const v = sh.getRange(L0, 4, DY.CDE_LIGNES, 1).getValues();
  v.forEach((r, i) => {
    if (!/^total/i.test(String(r[0]))) return;
    sh.getRange(L0 + i, 1, 1, kF).clearContent();
    sh.getRange(L0 + i, kF + 2, 1, nbC - kF - 1).clearContent();
    sh.getRange(L0 + i, nbC - 1).setValue(false);
  });
}

/* ================================ JOURNAL ================================ */

function dy_ongletJournal_(ss, C) {
  let sh = ss.getSheetByName(DY.T.JRN);
  if (sh && String(sh.getRange(DY.SOR_HDR, 1).getValue()) !== 'Date') { ss.deleteSheet(sh); sh = null; }   // onglet incomplet
  const n = DY.SOR_LIGNES, L0 = DY.SOR_HDR + 1, nbS = DY.SOR_COLS.length;
  const H = DY.SOR_HDR + DY.SOR_LIGNES + 3;
  if (!sh) {
    sh = ss.insertSheet(DY.T.JRN);
    sh.getRange('A1').setValue('JOURNAL — ventes et sorties de stock').setFontSize(14).setFontWeight('bold').setFontColor(DY.NUIT);
    sh.getRange('A2').setValue('📌 ① SORTIE DE STOCK hors vente (jeu concours, cadeau partenaire, lot de tournoi, casse, perte…) : une ligne par article — '
      + 'où la pièce est prise, produit, taille, quantité, motif, bénéficiaire (sauf casse / perte), occasion, ton prénom, puis « ✅ Valider ». '
      + 'Le stock du club baisse et un bon DOT-… est créé ; la ligne se vide et la sortie apparaît dans le journal ② ci-dessous. '
      + 'Une VENTE ne se saisit jamais ici : elle passe par la tablette.').setWrap(true).setFontColor('#333333');
    sh.getRange(2, 1, 1, 11).merge(); sh.setRowHeight(2, 60);
    sh.getRange('A3').setValue('① SORTIES DE STOCK — à saisir').setFontWeight('bold').setFontColor(DY.NUIT);
    sh.getRange('A4').setValue('Prêt.').setFontColor('#555555');
    sh.getRange(DY.SOR_HDR, 1, 1, nbS).setValues([DY.SOR_COLS]).setBackground(DY.NUIT).setFontColor('#ffffff')
      .setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);
    sh.getRange(L0, 1, n, nbS - 2).setBackground(DY.JAUNE);
    sh.getRange(L0, 10, n, 1).insertCheckboxes();
    sh.getRange(L0, 11, n, 1).setBackground(DY.GRIS).setWrap(true);
    sh.getRange(L0, 1, n, 1).setNumberFormat('dd/MM/yyyy');
    sh.getRange(H - 1, 1).setFontWeight('bold').setFontColor(DY.NUIT);
    sh.getRange(H, 1, 1, DY.JRN_COLS.length).setValues([DY.JRN_COLS]).setBackground(DY.NUIT).setFontColor('#ffffff')
      .setFontWeight('bold').setHorizontalAlignment('center');
    [110, 190, 120, 200, 95, 210, 70, 50, 70, 80, 200, 330].forEach((w, i) => sh.setColumnWidth(i + 1, w));
    sh.setRowHeight(DY.SOR_HDR, 36);
    dy_proteger_(sh, ['A' + L0 + ':J' + (L0 + n - 1)], 'Journal rempli par le CRM — seules les cases jaunes se saisissent');
  }
  const liste = (vals) => SpreadsheetApp.newDataValidation().requireValueInList(vals, true).setAllowInvalid(false).build();
  sh.getRange(L0, 2, n, 1).setDataValidation(liste(DY.LIEUX.map(l => l[1])));
  sh.getRange(L0, 3, n, 1).setDataValidation(liste(C.liste.map(p => p.lib)));
  sh.getRange(L0, 4, n, 1).setDataValidation(liste(DY.TAILLES));
  sh.getRange(L0, 6, n, 1).setDataValidation(liste(sb_enveloppes_().filter(e => e.actif).map(e => e.nom)));
  return sh;
}

function dy_traiterSorties_(sh, C) {
  const L0 = DY.SOR_HDR + 1, nbS = DY.SOR_COLS.length;
  const v = sh.getRange(L0, 1, DY.SOR_LIGNES, nbS).getValues();
  const pts = {};
  DY.LIEUX.forEach(([pt, nom]) => { pts[nom] = pt; });
  const out = [];
  v.forEach((r, i) => {
    if (r[9] !== true) return;
    const ligne = L0 + i;
    let msg;
    try {
      msg = '✅ ' + dy_sortir_(r, C, pts);
      sh.getRange(ligne, 1, 1, 9).clearContent();
    } catch (e) { msg = '❌ ' + e.message + ' — rien n\'a été enregistré'; }
    sh.getRange(ligne, 10).setValue(false);
    sh.getRange(ligne, 11).setValue(msg);
    out.push('ligne ' + ligne + ' ' + msg);
  });
  return out;
}

function dy_sortir_(r, C, pts) {
  const qui = String(r[8] || '').trim();
  if (!qui) throw new Error('prénom obligatoire (colonne « Saisi par »)');
  const point = pts[String(r[1] || '').trim()];
  if (!point) throw new Error('choisis où la pièce est prise (colonne B)');
  const lib = String(r[2] || '').trim();
  const cols = C.idx[lib];
  if (!cols) throw new Error('choisis le produit (colonne C)');
  const t = dy_taille_(r[3]) || 'TU';
  const x = cols[t];
  if (!x) throw new Error('taille ' + (r[3] || 'TU') + ' absente pour ' + lib + ' (tailles : ' + Object.keys(cols).join(', ') + ')');
  const q = Number(r[4]);
  if (!(q > 0) || Math.round(q) !== q) throw new Error('quantité invalide');
  const motif = String(r[5] || '').trim();
  if (!motif) throw new Error('choisis le motif (colonne F)');
  const d = r[0] instanceof Date ? Utilities.formatDate(r[0], 'Europe/Paris', 'dd/MM/yyyy') : '';
  return dy_avecAuteur_(qui, () => enregistrerDotation({
    ref: x.ref, point: point, quantite: q, enveloppe: motif,
    beneficiaire: String(r[6] || '').trim(), match: String(r[7] || '').trim(), demandeur: qui,
    commentaire: 'Journal du fichier boutique' + (d ? ' · sortie du ' + d : '')
  }));
}

function dy_remplirJournal_(sh) {
  const H = DY.SOR_HDR + DY.SOR_LIGNES + 3, nbC = DY.JRN_COLS.length;
  const D = fb_donnees_();
  const lignes = (D.journal || []).map(j => ({
    d: j.d instanceof Date && j.d.getTime() > 0 ? new Date(j.d.getTime()) : '',
    v: [j.match, j.boutique, j.type, j.ref, j.article, j.taille, j.q, j.pu, j.ca, j.paiement,
        [j.remise ? 'remise ' + j.remise : '', j.remarque || ''].filter(String).join(' · ')],
    k: /add-on/i.test(String(j.type)) ? 'addon' : 'vente'
  }));
  const shM = SpreadsheetApp.getActive().getSheetByName('11_MOUVEMENTS_STOCK');
  if (shM && shM.getLastRow() > 1) {
    const mv = shM.getDataRange().getValues();
    const h = mv[0].map(x => String(x).trim()), c = nom => h.indexOf(nom);
    const lieu = { B1: 'GP', B2: 'VIP', R: 'Dépôt' };
    mv.slice(1).forEach(r => {
      const t = String(r[c('type')]);
      if (t !== 'DOTATION' && t !== 'DEMARQUE') return;
      const d = r[c('horodatage')];
      if (!(d instanceof Date) || d < FB.DEBUT_SAISON) return;
      lignes.push({
        d: d,
        v: [r[c('match')], lieu[r[c('point')]] || r[c('point')], 'Sortie de stock', r[c('ref_boutique')], r[c('produit')], '',
            Math.abs(Number(r[c('quantite')]) || 0), '', '', r[c('type_dotation')],
            [r[c('beneficiaire')] ? '→ ' + r[c('beneficiaire')] : '', r[c('numero_bon')], r[c('demandeur')] ? 'saisi par ' + r[c('demandeur')] : '']
              .filter(String).join(' · ')],
        k: 'sortie'
      });
    });
  }
  lignes.sort((a, b) => (b.d || 0) - (a.d || 0));
  const last = sh.getLastRow();
  if (last > H) sh.getRange(H + 1, 1, last - H, nbC).clearContent().setBackground(null);
  sh.getRange(H - 1, 1).setValue('② JOURNAL — ' + lignes.length + ' ligne(s) : ventes des tablettes, hors match, add-ons remis (bleu) et sorties de stock (orange) · lu le '
    + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy HH:mm'));
  if (!lignes.length) return;
  const vals = lignes.map(l => [l.d].concat(l.v.map(x => (x === null || x === undefined ? '' : x))));
  sh.getRange(H + 1, 1, vals.length, 1).setNumberFormat('dd/MM/yyyy HH:mm');
  sh.getRange(H + 1, 1, vals.length, nbC).setValues(vals).setFontSize(9);
  sh.getRange(H + 1, 9, vals.length, 2).setNumberFormat('#,##0.00 €');
  sh.getRange(H + 1, 1, vals.length, nbC).setBackgrounds(lignes.map(l =>
    new Array(nbC).fill(l.k === 'sortie' ? DY.ORANGE : l.k === 'addon' ? DY.BLEU : '#ffffff')));
}

/* ================================ OUTILS ================================ */

function dy_avecAuteur_(qui, fn) {
  const avant = GESTION_AUTEUR_;
  GESTION_AUTEUR_ = 'Fichier boutique · ' + qui;
  try { return fn(); } finally { GESTION_AUTEUR_ = avant; }
}

function dy_proteger_(sh, libres, texte) {
  sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(p => p.remove());
  const p = sh.protect().setDescription(texte).setWarningOnly(true);
  if (libres && libres.length) p.setUnprotectedRanges(libres.map(a => sh.getRange(a)));
}


/** Test sans effet sur le stock : une réception sans prix ni facture et une sortie sans prénom doivent être refusées. */
function dy_testRefus() {
  fb_activerCRM_();
  const ss = fb_fichier_();
  const shC = ss.getSheetByName(DY.T.CDE), shJ = ss.getSheetByName(DY.T.JRN);
  const nbC = dy_colsCommande_().length, L0 = DY.CDE_HDR + 1;
  const v = shC.getRange(L0, 1, DY.CDE_LIGNES, nbC).getValues();
  const i = v.findIndex(r => String(r[nbC - 1]).indexOf('Commandé') === 0);
  const avant = v[i][nbC - 1];
  shC.getRange(L0 + i, nbC - 1).setValue(true);
  const s = DY.SOR_HDR + 1;
  shJ.getRange(s, 1, 1, 10).setValues([[new Date(), 'Boutique GP', 'Écharpe', 'TU', 1, 'Jeu concours / réseaux sociaux', 'TEST', 'TEST', '', true]]);
  dy_tourner_(false);
  const resC = shC.getRange(L0 + i, nbC).getValue(), resJ = shJ.getRange(s, 11).getValue();
  shC.getRange(L0 + i, nbC - 1).setValue(false); shC.getRange(L0 + i, nbC).setValue(avant);
  shJ.getRange(s, 1, 1, 9).clearContent(); shJ.getRange(s, 10).setValue(false); shJ.getRange(s, 11).clearContent();
  shC.getRange('A4').setValue('Prêt.'); shJ.getRange('A4').setValue('Prêt.');
  Logger.log('COMMANDES ligne ' + (L0 + i) + ' : ' + resC);
  Logger.log('JOURNAL : ' + resJ);
}
