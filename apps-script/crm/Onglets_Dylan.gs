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
 *               lue dans le CRM toutes les 10 min.
 *   À COMMANDER (23/12/2026) : VUE SEULE. Ce qui manque, ce qui est déjà commandé, ce qui se vend.
 *  Bascule du 23/12/2026 (Clément) : ce fichier remplace l'Inventaire ; le comptage se fait dans COMPTAGE.
 *   JOURNAL   : ① sorties de stock à saisir (jeu concours, cadeau, casse…) → « ✅ Valider »
 *               → bon de dotation du CRM (enregistrerDotation, n° DOT-…), la ligne se vide ;
 *               ② journal complet : ventes tablettes, hors match, add-ons remis, sorties de stock.
 *  Les anciens onglets 1_COMMANDE, 2_BOUTIQUE et 3_JOURNAL_VENTES sont masqués (pas supprimés), sauf COMPTAGE (ex 2_BOUTIQUE), affiché depuis le 23/12.
 *  Dépendances : Stock_Boutique.gs (sb_*, enregistrerReception, enregistrerDotation),
 *                Fichier_Boutique.gs (fb_activerCRM_, fb_fichier_, fb_donnees_, jeton, FB).
 *  Installation : ▶ dy_installer (une fois). Désinstallation : ▶ dy_desinstaller.
 * ============================================================================
 */
const DY = {
  T: { CDE: 'COMMANDES', STK: 'STOCKS', JRN: 'JOURNAL', ACO: 'À COMMANDER' },
  A_MASQUER: ['1_COMMANDE', '3_JOURNAL_VENTES'],
  TAILLES: ['116', '128', '140', '152', '164', 'S', 'M', 'L', 'XL', '2XL', '3XL', 'TU'],
  ALIAS: { 'Maillot Bleu Nuit': 'Maillot Domicile Bleu Nuit', 'Maillot Blanc': 'Maillot Extérieur Blanc',
           'Maillot Bleu Ciel': 'Maillot Libéro Ciel', 'Short': 'Short Domicile Bleu Nuit' },
  LIEUX: [['B1', 'Boutique GP'], ['B2', 'Boutique VIP (partenaires)'], ['R', 'Dépôt (réserve)']],
  ORDRE_CAT: ['Maillots', 'Shorts', 'T-shirts', 'Polos', 'Sweats', 'Accessoires'],
  NUIT: '#0b1f3a', JAUNE: '#fff2cc', GRIS: '#eef1f5', BLEU: '#dcebfa', ORANGE: '#fde9d9',
  CDE_HDR: 6, CDE_LIGNES: 200,
  CDE_DEBUT: ['Commande', 'Date', 'Fournisseur', 'Produit'],
  CDE_FIN: ['Total', 'Prix HT la pièce', 'N° de facture', 'Saisi par', '✅ Reçu au dépôt', 'Statut'],
  SOR_HDR: 6, SOR_LIGNES: 10,
  SOR_COLS: ['Date', 'Pris dans', 'Produit', 'Taille', 'Qté', 'Motif', 'Bénéficiaire', 'Occasion (sauf casse)',
             'Saisi par', '✅ Valider', 'Résultat'],
  VERT: '#e6f4ea', ROSE: '#fde2e1', VIOLET: '#e9e3fb',
  NOUVEAU: '➕ Nouveau produit',
  REGUL: '🧾 Déjà en stock, il manque la facture. Remplis les cases jaunes, puis coche.',
  MATCHS_COUVERTS: 4,   // À COMMANDER : de quoi tenir 4 matchs au rythme de la saison
  CDE_AIDE: { A2: 'JE COMMANDE : une ligne par produit. Nom de la commande (exemple : Boutique #3), date, fournisseur, quantités.',
              A3: 'C\'EST LIVRÉ : prix HT, n° de facture, prénom, puis coche « ✅ Reçu au dépôt ».',
              A5: 'Il en manque ? Écris ce qui est arrivé, puis coche : le reste revient tout seul. Erreur de frappe ? Ajoute « corrigé » au nom, colonne A.' },
  JRN_AIDE: { A2: 'Une VENTE ne s\'écrit jamais ici : elle arrive toute seule de la tablette (tableau du bas).',
              A3: '① CADEAU, LOT, CASSE : une ligne par article. Remplis les cases jaunes, ton prénom, puis coche « ✅ Valider ».',
              A5: 'Le stock baisse en 1 à 2 minutes et la ligne se vide. Démarque = casse, perte ou vol : là seulement, laisse vides le bénéficiaire et l\'occasion.' },
  JRN_LARGEURS: [105, 150, 185, 100, 85, 170, 110, 110, 75, 75, 220, 330],
  CDE_LARGEURS: [115, 82, 100, 195],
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
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('DY_IMPORT_FAIT')) {   // une seule fois, onglet vide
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
  const btq = ss.getSheetByName(FB.T.BTQ); if (btq) btq.showSheet();
  fb_retirerDeclencheurs_(h => h === 'dy_maj' || h === 'dy_surModification' || h === 'dy_traiter');
  ScriptApp.newTrigger('dy_maj').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('dy_surModification').forSpreadsheet(ss.getId()).onEdit().create();
  Logger.log('Onglets COMMANDES, STOCKS, JOURNAL en place · masqués : ' + DY.A_MASQUER.join(', ')
    + ' · déclencheurs : ' + ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()).join(', '));
}

/**
 * ▶ BASCULE DU 23/12/2026 (Clément) : ce fichier remplace l'Inventaire comme outil de travail (l'Inventaire est gardé).
 * Renomme, range, colore et masque ; ne supprime rien, ne touche ni au stock ni aux lignes saisies. Relançable.
 */
function bs_basculer() {
  fb_activerCRM_();
  if (typeof cm_onglet_ === 'function') cm_onglet_(SpreadsheetApp.getActive(), CM.NOTES, CM.ENT_NOTES);   // 26c créé avant le premier envoi
  const ss = fb_fichier_();
  if (!fb_prendreJeton_()) throw new Error('Une mise à jour tourne : relancer dans une minute.');
  try {
    fb_renommerOnglets_(ss);
    const btq = ss.getSheetByName(FB.T.BTQ);
    if (btq) {
      btq.getRange('A1').setValue('COMPTAGE — compter le stock et remplir les boutiques');
      FB.BTQ_LARGEURS.forEach((w, i) => btq.setColumnWidth(i + 1, w));
      try { btq.getRowGroup(2, 1).expand(); } catch (e) { /* pas de groupe */ }   // mode d'emploi visible
    }
    const top = ss.getSheetByName(FB.T.TOP), apr = ss.getSheetByName(FB.T.APR);
    if (top) top.getRange('A1').setValue('TOP VENTES — saison 2026-2027');
    if (apr) apr.getRange('A1').setValue('CAISSE — contrôle par match');
    dy_formeCommandes_(ss.getSheetByName(DY.T.CDE));
    dy_versRegularisation_(ss.getSheetByName(DY.T.CDE));
    dy_formeJournal_(ss.getSheetByName(DY.T.JRN));
    fb_construireNotice_(ss);
    fb_construireTout_(ss, false);
  } finally { fb_rendreJeton_(); }
  dy_tourner_(false);
  const F = typeof FI !== 'undefined' ? FI.ONGLET : 'FINANCES';
  const ordre = [[FB.T.LIRE, DY.NUIT], [DY.T.CDE, FB.COULEUR.CDE], [DY.T.STK, FB.COULEUR.CDE], [DY.T.ACO, FB.COULEUR.CDE], [FB.T.BTQ, FB.COULEUR.BTQ],
                 [DY.T.JRN, FB.COULEUR.BTQ], [FB.T.TOP, FB.COULEUR.BTQ], [FB.T.APR, FB.COULEUR.FIN], [F, FB.COULEUR.FIN]];
  ordre.forEach(([n, coul], i) => {
    const sh = ss.getSheetByName(n);
    if (!sh) return;
    sh.showSheet(); sh.setTabColor(coul); ss.setActiveSheet(sh); ss.moveActiveSheet(i + 1);
  });
  const noms = ordre.map(o => o[0]);
  ss.getSheets().forEach(sh => { if (noms.indexOf(sh.getName()) === -1 && !sh.isSheetHidden()) sh.hideSheet(); });
  ss.setActiveSheet(ss.getSheetByName(FB.T.LIRE));
  Logger.log('Visibles : ' + ss.getSheets().filter(s => !s.isSheetHidden()).map(s => s.getName()).join(' | '));
  Logger.log('Masqués (gardés) : ' + ss.getSheets().filter(s => s.isSheetHidden()).map(s => s.getName()).join(' | '));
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
    const st = String(sh.getRange(r, cRecu + 1).getValue());
    if (/^(✅|⛔|🔒)/.test(st)) {   // ligne fermée : la case revient tout de suite, avec une explication
      sh.getRange(r, c).setValue(/^✅/.test(st));
      sh.getRange('A4').setValue('Ligne ' + r + (/^✅/.test(st) ? ' déjà enregistrée : rien de plus à faire.' : ' bloquée : ne coche pas, préviens Clément.')).setFontColor('#c00000').setFontWeight('bold');
      return;
    }
    if (/^🧾/.test(st)) sh.getRange('A4').setValue('⏳ Ligne ' + r + ' : facture notée, enregistrement dans 1 à 2 minutes…').setFontColor('#555555').setFontWeight('bold');
    else sh.getRange(r, cRecu + 1).setValue('⏳ Reçu noté : entrée au dépôt dans 1 à 2 minutes…');
  } else if (nom === DY.T.JRN && c === 10 && r > DY.SOR_HDR && r <= DY.SOR_HDR + DY.SOR_LIGNES) {
    if (/^🔒/.test(String(sh.getRange(r, 11).getValue()))) return;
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
    // 23/12 : un onglet abîmé n'arrête plus les autres ; il n'est jamais effacé, l'erreur s'affiche dans sa ligne 4.
    const quand = Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM HH:mm');
    const essai = (nom, fn) => {
      try { return fn(); } catch (e) {
        logDiag('Fichier boutique (' + nom + ')', 'ERROR', e.message);
        const sh = ss.getSheetByName(nom);
        if (sh) sh.getRange('A4').setValue('⛔ ' + e.message).setFontColor('#c00000').setFontWeight('bold');
        return null;
      }
    };
    const fait = [];
    const shC = essai(DY.T.CDE, () => { const sh = dy_ongletCommandes_(ss, C); const m = dy_traiterCommandes_(sh, C); dy_etat_(sh, m, quand); fait.push.apply(fait, m); return sh; });
    const shJ = essai(DY.T.JRN, () => { const sh = dy_ongletJournal_(ss, C); const m = dy_traiterSorties_(sh, C); dy_etat_(sh, m, quand); fait.push.apply(fait, m); return sh; });
    if (fait.length) { logDiag('Fichier boutique (onglets Dylan)', 'INFO', fait.join('\n')); C = dy_catalogue_(); }
    const D = fb_donnees_();
    if (shC) essai(DY.T.CDE, () => { dy_statuts_(shC); dy_totaux_(shC); });
    const cde = shC ? dy_commandes_(shC, C) : { attente: {}, total: {} };
    essai(DY.T.STK, () => dy_construireStocks_(ss, C, cde, D));
    essai(DY.T.ACO, () => dy_construireACommander_(ss, C, cde, D));
    if (shJ) essai(DY.T.JRN, () => dy_remplirJournal_(shJ, D));
  } finally { fb_rendreJeton_(); }
}

/** Ligne 4 : dernier traitement (garde l'ancien message s'il n'y a rien de neuf, efface une alerte réglée). */
function dy_etat_(sh, m, quand) {
  const a4 = sh.getRange('A4');
  if (m.length) a4.setValue('Dernier traitement (' + quand + ') : ' + m.join(' · ')).setFontColor(m.some(x => /❌|🔒/.test(x)) ? '#c00000' : '#15803d').setFontWeight('bold');
  else if (/^(⛔|Prêt|⏳|Ligne)/.test(String(a4.getValue()))) a4.setValue('').setFontColor('#555555').setFontWeight('normal');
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

function dy_construireStocks_(ss, C, cde, D) {
  const sh = ss.getSheetByName(DY.T.STK) || ss.insertSheet(DY.T.STK);
  const nbC = 2 + DY.TAILLES.length + 1, attente = (cde && cde.attente) || {};
  const vals = [], fonds = [], polices = [], gras = [], fins = [];
  const tot = { B1: 0, B2: 0, R: 0 };
  let valeur = 0, sansPrix = 0;
  const GRISE = '#9aa3af', ROUGE = '#c00000', ORANGE = '#b45309', VIDE = '#d9dde3';
  C.liste.forEach(p => {
    const totT = DY.TAILLES.map(() => 0);
    DY.LIEUX.forEach(([pt, nom]) => {
      let t = 0;
      const row = [nom, p.lib], f = ['#ffffff', '#ffffff'], c = ['#000000', '#000000'];
      DY.TAILLES.forEach((tl, i) => {
        const x = p.cols[tl];
        if (!x) { row.push(''); f.push(VIDE); c.push('#000000'); return; }
        const q = Number(x[pt]) || 0;
        t += q; totT[i] += q;
        if (x.cout > 0) valeur += q * x.cout; else sansPrix += q;
        row.push(q); f.push('#ffffff');
        c.push(q > 0 ? '#000000' : (pt === 'B1' && x.R > 0 ? ORANGE : GRISE));   // orange : vide en GP mais il y en a au dépôt
      });
      row.push(t); f.push('#ffffff'); c.push('#000000');
      tot[pt] += t;
      vals.push(row); fonds.push(f); polices.push(c); gras.push(new Array(nbC).fill('normal'));
    });
    vals.push(['Total', p.lib].concat(DY.TAILLES.map((tl, i) => (p.cols[tl] ? totT[i] : ''))).concat([totT.reduce((a, b) => a + b, 0)]));
    fonds.push(['', ''].concat(DY.TAILLES).concat(['']).map((tl, i) => (i > 1 && i < nbC - 1 && !p.cols[tl] ? VIDE : DY.BLEU)));
    polices.push(['', ''].concat(DY.TAILLES.map((tl, i) => (p.cols[tl] && totT[i] === 0 ? ROUGE : '#000000'))).concat(['#000000']).map(x => x || '#000000'));
    gras.push(new Array(nbC).fill('bold'));
    const enCde = DY.TAILLES.map(tl => (p.cols[tl] && attente[p.cols[tl].ref]) || '');
    if (enCde.some(q => q)) {
      vals.push(['Commandé, pas livré', p.lib].concat(enCde).concat([enCde.reduce((a, b) => a + (Number(b) || 0), 0)]));
      fonds.push(new Array(nbC).fill(DY.VIOLET)); polices.push(new Array(nbC).fill('#4c1d95')); gras.push(new Array(nbC).fill('normal'));
    }
    fins.push(vals.length);
  });
  sh.clear(); sh.clearConditionalFormatRules();
  sh.getRange('A1').setValue('STOCKS — ce qu\'il reste, par lieu et par taille').setFontSize(14).setFontWeight('bold').setFontColor(DY.NUIT);
  sh.getRange('A2').setValue(tot.B1 + tot.B2 + tot.R + ' pièces : boutique GP ' + tot.B1 + ' · boutique VIP ' + tot.B2 + ' · dépôt ' + tot.R
    + ' · valeur ' + fb_eur_(valeur) + ' HT').setFontWeight('bold').setFontColor(DY.NUIT);
  sh.getRange('A3').setValue('Rien à écrire ici. Rouge = plus aucune pièce. Orange = vide en GP, il en reste au dépôt. Violet = commandé, pas livré.' + (sansPrix ? ' ' + sansPrix + ' pièces sans prix d\'achat.' : '')).setFontColor('#333333');
  const ns = D ? fb_texteNonSync_(D).replace(/^ · /, '') : '';
  sh.getRange('A4').setValue(ns || 'Mis à jour tout seul toutes les 10 minutes. Dernière fois : ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy HH:mm') + '. Pour compter : onglet ' + FB.T.BTQ + '.')
    .setFontColor(ns ? ROUGE : '#777777').setFontWeight(ns ? 'bold' : 'normal');
  const H = 5;
  sh.getRange(H, 1, 1, nbC).setValues([['Lieu', 'Produit'].concat(DY.TAILLES).concat(['Total'])]).setBackground(DY.NUIT).setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center');
  if (vals.length) {
    const rg = sh.getRange(H + 1, 1, vals.length, nbC);
    rg.setValues(vals).setBackgrounds(fonds).setFontColors(polices).setFontWeights(gras);
    sh.getRange(H + 1, 3, vals.length, nbC - 2).setHorizontalAlignment('center');
    fins.forEach(n => sh.getRange(H + n, 1, 1, nbC).setBorder(null, null, true, null, null, null));
  }
  sh.setFrozenRows(H); sh.setFrozenColumns(2);
  sh.setColumnWidth(1, 165); sh.setColumnWidth(2, 205); sh.setColumnWidths(3, DY.TAILLES.length, 46); sh.setColumnWidth(nbC, 55);
  sh.setHiddenGridlines(true);
  dy_proteger_(sh, [], 'Vue lue dans le CRM — rien à saisir ici');
}

/* ================================ À COMMANDER (vue) ================================ */

/** Quantités de COMMANDES par référence : total = tout ce qui a été commandé ; attente = commandé, pas encore livré. */
function dy_commandes_(sh, C) {
  const k0 = DY.CDE_DEBUT.length, nbC = dy_colsCommande_().length, o = { attente: {}, total: {} };
  sh.getRange(DY.CDE_HDR + 1, 1, DY.CDE_LIGNES, nbC).getValues().forEach(r => {
    const cols = C.idx[String(r[3] || '').trim()];
    if (!cols) return;
    const ouverte = !/^(✅|⛔|🔒|🧾)/.test(String(r[nbC - 1] || ''));
    DY.TAILLES.forEach((t, i) => {
      const q = Number(r[k0 + i]) || 0;
      if (!q || !cols[t]) return;
      const ref = cols[t].ref;
      o.total[ref] = (o.total[ref] || 0) + q;
      if (ouverte) o.attente[ref] = (o.attente[ref] || 0) + q;
    });
  });
  return o;
}

/** Une ligne par article × taille. « Il manque » = de quoi revenir au seuil d'alerte (03_PRODUITS), commandes en cours déduites. */
function dy_lignesACommander_(C, cde, D) {
  const sorti = {};
  ((D && D.journal) || []).forEach(j => { if (j.ref) sorti[j.ref] = (sorti[j.ref] || 0) + (Number(j.q) || 0); });
  const cout = q => x => (q && Number(x.cout) > 0 ? Math.round(q * x.cout * 100) / 100 : q ? 'prix inconnu' : '');
  const L = [], nM = Math.max(1, ((D && D.matchs) || []).filter(m => m.match !== 'Hors match').length);
  C.liste.forEach(p => DY.TAILLES.forEach(t => {
    const x = p.cols[t];
    if (!x) return;
    const stock = x.R + x.B1 + x.B2, att = cde.attente[x.ref] || 0, v = sorti[x.ref] || 0, seuil = Number(x.seuil) || 0;
    // 23/12 : une taille vendue une seule fois de la saison → 1 pièce suffit (pas le seuil), pour ne pas trop acheter
    const cible = v === 1 ? 1 : Math.max(seuil, Math.ceil(v / nM * DY.MATCHS_COUVERTS), v > 0 ? 1 : 0), manque = Math.max(0, cible - stock - att);
    const prio = !manque ? 3 : (stock <= 0 && v > 0 ? 0 : (v > 0 ? 1 : 2));
    L.push({ prio: prio, v: [['🔴 Épuisé, et ça se vend', '🟠 Bientôt épuisé', '⚪ Bas, mais jamais vendu', '🟢 Assez'][prio],
      p.lib, t === 'TU' && dy_taille_(x.taille) === null ? x.taille : t, stock, att || '', v || '', prio === 2 ? '' : cible, prio === 2 ? 'non' : manque || '', prio === 2 ? '' : cout(manque)(x), cde.total[x.ref] || ''] });
  }));
  return L.sort((a, b) => a.prio - b.prio || (Number(b.v[5]) || 0) - (Number(a.v[5]) || 0));
}

function dy_construireACommander_(ss, C, cde, D) {
  const sh = ss.getSheetByName(DY.T.ACO) || ss.insertSheet(DY.T.ACO);
  const L = dy_lignesACommander_(C, cde, D), H = 5;
  const COLS = ['Urgence', 'Produit', 'Taille', 'En stock', 'Déjà commandé, pas livré', 'Vendu cette saison', 'Stock visé', 'À commander', 'Coût HT estimé', 'Commandé en tout'];
  const nb = p => L.filter(l => l.prio === p).length;
  sh.clear();
  sh.getRange('A1').setValue('À COMMANDER — ce qui manque, du plus urgent au moins urgent').setFontSize(14).setFontWeight('bold').setFontColor(DY.NUIT);
  sh.getRange('A2').setValue('🔴 ' + nb(0) + ' tailles épuisées qui se vendent   ·   🟠 ' + nb(1) + ' bientôt épuisées   ·   ⚪ ' + nb(2) + ' basses mais jamais vendues   ·   Coût estimé : ' + fb_eur_(L.reduce((s, l) => s + (typeof l.v[8] === 'number' ? l.v[8] : 0), 0)) + ' HT' + (n => n ? ', sans compter ' + n + ' ligne(s) au prix inconnu' : '')(L.filter(l => l.v[8] === 'prix inconnu').length)).setFontWeight('bold').setFontColor(DY.NUIT);
  sh.getRange('A3').setValue('Rien à écrire ici. « Stock visé » = de quoi tenir ' + DY.MATCHS_COUVERTS + ' matchs au rythme de la saison, sans descendre sous le seuil d\'alerte. Vendu une seule fois = 1 pièce. Jamais vendu = pas de conseil d\'achat.').setFontColor('#333333');
  sh.getRange('A4').setValue('Quand c\'est commandé, note-le dans l\'onglet COMMANDES. Dernière mise à jour : ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy HH:mm')).setFontColor('#777777');
  sh.getRange(H, 1, 1, COLS.length).setValues([COLS]).setBackground(DY.NUIT).setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  if (L.length) {
    const fond = [DY.ROSE, DY.ORANGE, '#ffffff', '#ffffff'];
    sh.getRange(H + 1, 1, L.length, COLS.length).setValues(L.map(l => l.v)).setBackgrounds(L.map(l => new Array(COLS.length).fill(fond[l.prio])))
      .setFontColors(L.map(l => new Array(COLS.length).fill(l.prio === 3 ? '#6b7280' : '#000000')));
    sh.getRange(H + 1, 3, L.length, COLS.length - 2).setHorizontalAlignment('center');
    sh.getRange(H + 1, 8, L.length, 1).setFontWeight('bold');
    sh.getRange(H + 1, 9, L.length, 1).setNumberFormat('#,##0.00 €');
  }
  sh.setFrozenRows(H);
  [190, 220, 65, 75, 115, 95, 80, 85, 95, 95].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setRowHeight(H, 40);
  sh.setHiddenGridlines(true);
  dy_proteger_(sh, [], 'Vue calculée — rien à saisir ici');
}

/* ================================ COMMANDES ================================ */

function dy_colsCommande_() { return DY.CDE_DEBUT.concat(DY.TAILLES).concat(DY.CDE_FIN); }

function dy_ongletCommandes_(ss, C) {
  let sh = ss.getSheetByName(DY.T.CDE);
  if (sh && String(sh.getRange(DY.CDE_HDR, 1).getValue()) !== 'Commande') throw new Error('COMMANDES : ligne 6 (en-têtes) déplacée ou modifiée. Rien n\'est traité ni effacé : annuler la modification (Ctrl+Z).');   // onglet incomplet
  const cols = dy_colsCommande_(), nbC = cols.length;
  const L0 = DY.CDE_HDR + 1, n = DY.CDE_LIGNES;
  const cT = DY.CDE_DEBUT.length + 1, cTot = cT + DY.TAILLES.length;
  if (!sh) {
    sh = ss.insertSheet(DY.T.CDE);
    sh.getRange('A1').setValue('COMMANDES — ce qui est commandé, puis reçu au dépôt').setFontSize(14).setFontWeight('bold').setFontColor(DY.NUIT);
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
    dy_formeCommandes_(sh);
    const L1 = L0 + n - 1, lettreFin = lettre(cTot - 1);
    dy_proteger_(sh, ['A' + L0 + ':' + lettreFin + L1, lettre(cTot + 1) + L0 + ':' + lettre(cTot + 4) + L1],
      'Colonnes grises remplies par le CRM — ne pas modifier');
  }
  const regle = SpreadsheetApp.newDataValidation().requireValueInList(C.liste.map(p => p.lib).concat([DY.NOUVEAU]), true).setAllowInvalid(false).build();
  sh.getRange(L0, 4, n, 1).setDataValidation(regle);
  return sh;
}

/** Consignes courtes, en-têtes et largeurs de COMMANDES (les lignes saisies ne sont pas touchées). Relançable. */
function dy_formeCommandes_(sh) {
  const cols = dy_colsCommande_(), nbC = cols.length, cT = DY.CDE_DEBUT.length + 1, cTot = cT + DY.TAILLES.length;
  Object.keys(DY.CDE_AIDE).forEach(a => sh.getRange(a).setValue(DY.CDE_AIDE[a]).setFontColor('#333333').setWrap(false));
  sh.getRange(DY.CDE_HDR, 1, 1, nbC).setValues([cols]);
  DY.CDE_LARGEURS.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setColumnWidths(cT, DY.TAILLES.length, 34);
  [45, 70, 95, 70, 62, 760].forEach((w, i) => sh.setColumnWidth(cTot + i, w));
  sh.setRowHeight(DY.CDE_HDR, 42);
  sh.setRowHeightsForced(DY.CDE_HDR + 1, DY.CDE_LIGNES, 24);
  sh.getRange(DY.CDE_HDR + 1, 1, DY.CDE_LIGNES, nbC).setVerticalAlignment('middle');
  sh.getRange(DY.CDE_HDR + 1, nbC, DY.CDE_LIGNES, 1).setWrap(false);
  sh.hideColumns(nbC + 1);
  sh.setHiddenGridlines(true);
}

/** 23/12 : lignes « Déjà en stock » et « NE PAS COCHER » → facture à saisir. « Partenaires Rebus » : ces maillots ont été reclassés en « Maillot partenaire » le 21/10. */
function dy_versRegularisation_(sh) {
  const L0 = DY.CDE_HDR + 1, nbC = dy_colsCommande_().length;
  sh.getRange(L0, 1, DY.CDE_LIGNES, nbC).getValues().forEach((r, i) => {
    if (!/^(✅ Déjà en stock|⛔ NE PAS COCHER|🧾 Déjà en stock\. Quand)/.test(String(r[nbC - 1]))) return;
    if (/rebus/i.test(String(r[0]))) {
      const p = { 'Maillot Domicile Bleu Nuit': 'Maillot partenaire Bleu Nuit', 'Maillot Extérieur Blanc': 'Maillot partenaire Blanc' }[String(r[3]).trim()];
      if (p) sh.getRange(L0 + i, 4).setValue(p);
    }
    sh.getRange(L0 + i, nbC - 1).setValue(false);
    sh.getRange(L0 + i, nbC).setValue(DY.REGUL);
  });
}

/** Statuts, mémoire et couleurs : jaune = à remplir, vert = enregistré, rose = bloqué ou facture attendue. Une ligne enregistrée ne change plus. */
function dy_statuts_(sh) {
  const L0 = DY.CDE_HDR + 1, cols = dy_colsCommande_(), nbC = cols.length, k0 = DY.CDE_DEBUT.length, nT = DY.TAILLES.length, kF = k0 + nT;
  const v = sh.getRange(L0, 1, DY.CDE_LIGNES, nbC + 1).getValues(), remis = [];
  const fonds = v.map((r, i) => {
    let st = String(r[nbC - 1] || '');
    if (/^⏳/.test(st) && r[nbC - 2] !== true) { sh.getRange(L0 + i, nbC).setValue(''); st = ''; }   // cochée puis décochée avant le traitement
    const mem = dy_memoire_(r[nbC]), tailles = r.slice(k0, kF).map(q => (q === '' || q === null ? '' : Number(q)));
    const rempli = String(r[3] || '').trim() && tailles.some(q => q > 0);
    const lib = String(r[3] || '').trim(), ouverte = !/^(✅|⛔|🔒)/.test(st), somme = a => a.reduce((x, y) => x + (Number(y) || 0), 0);
    let cde = tailles.map(q => Number(q) || 0);
    if (ouverte) {   // quantités commandées retenues par taille : un chiffre baissé = livraison partielle, jamais une commande oubliée
      const corrige = /\s*\(?corrig[ée]+\)?\s*/i.test(String(r[0]));   // « corrigé » en colonne A : les chiffres affichés deviennent la commande
      if (corrige) { r[0] = String(r[0]).replace(/\s*\(?corrig[ée]+\)?\s*/i, ' ').trim(); sh.getRange(L0 + i, 1).setValue(r[0]); }
      const base = corrige || (mem.p && mem.p !== lib) ? null : (mem.c || mem.r);
      if (base) cde = cde.map((q, k) => Math.max(q, Number(base[k]) || 0));
      const m = lib && somme(cde) ? JSON.stringify(Object.assign({ c: cde, p: lib }, mem.i ? { i: mem.i } : {}, mem.s && mem.p === lib ? { s: mem.s } : {})) : '';
      if (m !== String(r[nbC] || '')) sh.getRange(L0 + i, nbC + 1).setValue(m);
    } else if (/^✅/.test(st)) {   // ligne enregistrée : produit, quantités, prix et facture ne bougent plus
      const ici = dy_etatLigne_(r);
      let change = false;
      if (!mem.r) sh.getRange(L0 + i, nbC + 1).setValue(JSON.stringify(ici));
      else if (JSON.stringify(mem.r) !== JSON.stringify(ici.r)) { sh.getRange(L0 + i, k0 + 1, 1, nT).setValues([mem.r]); change = true; }
      if (mem.r) [['p', 4], ['x', kF + 2], ['f', kF + 3]].forEach(([k, c]) => { if (mem[k] !== undefined && String(mem[k]) !== String(ici[k])) { sh.getRange(L0 + i, c).setValue(mem[k]); change = true; } });
      if (change) remis.push(L0 + i);
    }
    if (!st || /^(📦|⚠|Commandé)/.test(st)) {
      const manque = [r[1] ? '' : 'la date', String(r[2] || '').trim() ? '' : 'le fournisseur'].filter(String), la = somme(tailles), tot = somme(cde);
      const n = lib === DY.NOUVEAU ? '⚠ Nouveau produit : écris son nom en colonne A et préviens Clément, il le crée dans le catalogue'
        : !rempli ? '' : manque.length ? '⚠ Commande à compléter : il manque ' + manque.join(' et ')
        : la < tot ? '📦 ' + la + ' sur ' + tot + ' : si c\'est ce qui est arrivé, coche (le reste, ' + (tot - la) + ', revient sur une ligne). Erreur de frappe : ajoute « corrigé » en colonne A'
        : '📦 Commandé' + (r[1] instanceof Date ? ' le ' + Utilities.formatDate(r[1], 'Europe/Paris', 'dd/MM/yyyy') : '') + ', pas encore livré';
      if (n !== st) { sh.getRange(L0 + i, nbC).setValue(n); st = n; }
    }
    const coche = /^✅/.test(st) ? true : (/^⛔/.test(st) ? false : r[nbC - 2]);
    if (coche !== r[nbC - 2]) sh.getRange(L0 + i, nbC - 1).setValue(coche);   // une ligne reçue reste cochée, une ligne bloquée ne se coche pas
    const f = /^✅/.test(st) ? DY.VERT : (/^(⛔|🔒|🧾)/.test(st) ? DY.ROSE : null);
    const aEcrire = k => k === 1 || k === 2 || (k > kF && k < nbC - 1);
    return cols.map((c, k) => (/^🧾/.test(st) && aEcrire(k) ? DY.JAUNE : f || (k === kF || k === nbC - 1 ? DY.GRIS : DY.JAUNE)));
  });
  sh.getRange(L0, 1, DY.CDE_LIGNES, nbC).setBackgrounds(fonds);
  if (remis.length) sh.getRange('A4').setValue('Ligne ' + remis.join(', ') + ' déjà enregistrée : ses chiffres ont été remis. Pour corriger un stock : onglet ' + FB.T.BTQ + '.').setFontColor('#c00000').setFontWeight('bold');
}

function dy_traiterCommandes_(sh, C) {
  const L0 = DY.CDE_HDR + 1, nbC = dy_colsCommande_().length;
  const cRecu = nbC - 2;   // index 0-based de « ✅ Reçu au dépôt » (la dernière colonne est « Statut »)
  const v = sh.getRange(L0, 1, DY.CDE_LIGNES, nbC + 1).getValues();
  const out = [];
  v.forEach((r, i) => {
    const st = String(r[nbC - 1] || '');
    if (r[cRecu] !== true || /^(✅|⛔|🔒)/.test(st)) return;
    const ligne = L0 + i, regul = /^🧾/.test(st);
    let msg;
    sh.getRange(ligne, nbC).setValue('🔒 Enregistrement en cours : ne pas recocher'); SpreadsheetApp.flush();
    if (regul) {   // numéro propre à la ligne : une reprise après panne ne note jamais deux fois une taille, même si le prix est corrigé entre-temps
      const mem = dy_memoire_(r[nbC]);
      if (!mem.i) { mem.i = 'L' + Date.now() + '-' + ligne; r[nbC] = JSON.stringify(mem); sh.getRange(ligne, nbC + 1).setValue(r[nbC]); }
    }
    try {
      // 23/12 : un reste de livraison porte un repère unique ; sa copie (ligne copiée-collée) ne peut pas entrer une 2e fois
      const sN = dy_memoire_(r[nbC]).s;
      if (sN && !regul && sh.getRange(L0, nbC + 1, DY.CDE_LIGNES, 1).getValues().some(x => dy_memoire_(x[0]).t === sN)) throw new Error('cette ligne est la copie d\'un reste déjà reçu : efface-la');
      msg = '✅ ' + (regul ? dy_regulariser_(r, C) : dy_recevoir_(r, C));
      sh.getRange(ligne, nbC + 1).setValue(JSON.stringify(Object.assign(dy_etatLigne_(r), sN ? { t: sN } : {})));
      msg += dy_reste_(sh, r, ligne, regul);
    } catch (e) {
      // facture de pièces déjà en stock : reprise sans risque (les tailles déjà notées sont sautées)
      msg = e.partiel && regul ? DY.REGUL + ' ❌ Arrêt en cours de route : recoche, seules les tailles manquantes seront notées.'
        : e.partiel ? '🔒 Arrêt pendant l\'enregistrement (' + e.message + ') : ne pas recocher, prévenir Clément'
        : regul ? DY.REGUL + ' ❌ ' + e.message + ', rien n\'a été enregistré.' : '❌ ' + e.message + ' — rien n\'a été enregistré';
      if (!e.partiel) sh.getRange(ligne, cRecu + 1).setValue(false);
    }
    sh.getRange(ligne, nbC).setValue(msg);
    out.push('ligne ' + ligne + ' ' + (regul && !/^(✅|🔒)/.test(msg) ? '❌' + msg.split('❌')[1] : msg));
  });
  return out;
}

/** Ce qui est figé une fois la ligne enregistrée. */
function dy_etatLigne_(r) {
  const k0 = DY.CDE_DEBUT.length, kF = k0 + DY.TAILLES.length;
  return { r: r.slice(k0, kF).map(q => (q === '' || q === null ? '' : Number(q))), p: String(r[3] || '').trim(), x: r[kF + 1], f: String(r[kF + 2] || '').trim() };
}

/** Contrôles communs à une livraison et à une facture de pièces déjà en stock. */
function dy_lireLigne_(r, C) {
  const k0 = DY.CDE_DEBUT.length, kF = k0 + DY.TAILLES.length, lib = String(r[3] || '').trim();
  if (!lib) throw new Error('choisis le produit (colonne D)');
  if (lib === DY.NOUVEAU) throw new Error('nouveau produit : Clément doit d\'abord le créer, puis tu le choisis dans la liste');
  const cols = C.idx[lib];
  if (!cols) throw new Error('produit « ' + lib + ' » absent du catalogue');
  const prix = Number(r[kF + 1]), fact = String(r[kF + 2] || '').trim(), qui = String(r[kF + 3] || '').trim();
  if (!qui) throw new Error('prénom obligatoire (colonne « Saisi par »)');
  if (!r[1]) throw new Error('date de la commande obligatoire (colonne B)');
  if (!String(r[2] || '').trim()) throw new Error('fournisseur obligatoire (colonne C)');
  if (!fact) throw new Error('n° de facture obligatoire');
  if (/^pf\b|pro\s?-?forma|devis/i.test(fact)) throw new Error('« ' + fact + ' » n\'est pas une facture (proforma ou devis) : demande la facture définitive');
  if (!(prix > 0)) throw new Error('prix d\'achat HT la pièce obligatoire');
  const lignes = [], manque = [];
  DY.TAILLES.forEach((t, k) => {
    const brut = r[k0 + k];
    if (brut === '' || brut === null) return;
    const q = Number(brut);
    if (!(q >= 0) || Math.round(q) !== q) throw new Error('quantité invalide en ' + t);
    if (!q) return;
    if (!cols[t]) manque.push(t); else lignes.push({ ref: cols[t].ref, q: q });
  });
  if (manque.length) throw new Error('taille(s) ' + manque.join(', ') + ' absente(s) du catalogue pour ' + lib + ' : prévenir Clément pour créer la référence');
  if (!lignes.length) throw new Error('aucune quantité saisie');
  return { lib: lib, prix: prix, fact: fact, qui: qui, lignes: lignes, total: lignes.reduce((s, l) => s + l.q, 0) };
}

function dy_recevoir_(r, C) {
  const x = dy_lireLigne_(r, C);
  dy_avecAuteur_(x.qui, () => dy_sur_(() => enregistrerReception({
    lignes: x.lignes.map(l => ({ ref: l.ref, R: l.q })), prix_achat: x.prix, reference: x.fact, fournisseur: String(r[2]).trim(),
    deuxieme: (m => !!m.s && m.p === String(r[3] || '').trim())(dy_memoire_(r[dy_colsCommande_().length])) || /2\s*e(me)?\s+livraison/i.test(String(r[0]))
  })));
  return 'Reçu le ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy HH:mm') + ' par ' + x.qui + ' : '
    + x.total + ' pièce(s) entrée(s) au dépôt (facture ' + x.fact + ')';
}

/** Facture de pièces déjà en stock : achat et prix enregistrés, quantités inchangées. */
function dy_regulariser_(r, C) {
  const x = dy_lireLigne_(r, C);
  const id = dy_memoire_(r[dy_colsCommande_().length]).i;
  const m = dy_avecAuteur_(x.qui, () => dy_sur_(() => enregistrerRegularisation({ id: id, lignes: x.lignes, prix_achat: x.prix, reference: x.fact,
    fournisseur: String(r[2]).trim(), date: r[1] instanceof Date ? r[1] : null })));
  return 'Facture ' + x.fact + ' enregistrée le ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy') + ' par ' + x.qui + ' : ' + m + ' (pièces déjà en stock, stock inchangé)';
}

/** Mémoire de la ligne (colonne masquée après Statut) : quantités commandées tant que c'est ouvert, quantités reçues ensuite. */
function dy_memoire_(txt) { try { return JSON.parse(String(txt || '')) || {}; } catch (e) { return {}; } }

/** Livraison partielle : le reste (commandé − reçu) est remis sur la première ligne libre. */
function dy_reste_(sh, r, ligne, regul) {
  const k0 = DY.CDE_DEBUT.length, nT = DY.TAILLES.length, nbC = dy_colsCommande_().length, L0 = DY.CDE_HDR + 1;
  const mem = dy_memoire_(r[nbC]), cde = mem.p && mem.p !== String(r[3] || '').trim() ? null : (mem.c || mem.r);
  if (!cde) return '';
  const reste = cde.map((q, k) => Math.max(0, (Number(q) || 0) - (Number(r[k0 + k]) || 0))), n = reste.reduce((a, b) => a + b, 0);
  if (!n) return '';
  const total = cde.reduce((a, b) => a + (Number(b) || 0), 0);
  try {
    const libre = sh.getRange(L0, 1, DY.CDE_LIGNES, nbC).getValues().findIndex(x => x.every(c => c === '' || c === null || c === false));
    if (libre < 0) return ' · ⚠ il manque ' + n + ' pièce(s) sur ' + total + ' : plus de ligne libre, note le reste';
    sh.getRange(L0 + libre, 1, 1, k0 + nT).setValues([[r[0], r[1], r[2], r[3]].concat(reste.map(q => q || ''))]);
    if (regul) sh.getRange(L0 + libre, nbC).setValue(DY.REGUL);
    else sh.getRange(L0 + libre, nbC + 1).setValue(JSON.stringify({ c: reste, p: String(r[3] || '').trim(), s: 'R' + Date.now() + '-' + (L0 + libre) }));
    return (regul ? ' · facture partielle' : ' · livraison partielle') + ' : le reste (' + n + ' sur ' + total + ') est ligne ' + (L0 + libre) + (regul ? '' : ', efface-la s\'il ne viendra pas');
  } catch (e) { return ' · ⚠ il manque ' + n + ' pièce(s) sur ' + total + ' : note le reste sur une nouvelle ligne'; }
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
  if (sh) sh.setName('COMMANDES_archive_' + Date.now());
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
  if (sh && String(sh.getRange(DY.SOR_HDR, 1).getValue()) !== 'Date') throw new Error('JOURNAL : ligne 6 (en-têtes) déplacée ou modifiée. Rien n\'est traité ni effacé : annuler la modification (Ctrl+Z).');   // onglet incomplet
  const n = DY.SOR_LIGNES, L0 = DY.SOR_HDR + 1, nbS = DY.SOR_COLS.length;
  const H = DY.SOR_HDR + DY.SOR_LIGNES + 3;
  if (!sh) {
    sh = ss.insertSheet(DY.T.JRN);
    sh.getRange('A1').setValue('JOURNAL — ventes et sorties de stock').setFontSize(14).setFontWeight('bold').setFontColor(DY.NUIT);
    sh.getRange(DY.SOR_HDR, 1, 1, nbS).setValues([DY.SOR_COLS]).setBackground(DY.NUIT).setFontColor('#ffffff')
      .setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);
    sh.getRange(L0, 1, n, nbS - 2).setBackground(DY.JAUNE);
    sh.getRange(L0, 10, n, 1).insertCheckboxes();
    sh.getRange(L0, 11, n, 1).setBackground(DY.GRIS).setWrap(true);
    sh.getRange(L0, 1, n, 1).setNumberFormat('dd/MM/yyyy');
    sh.getRange(H - 1, 1).setFontWeight('bold').setFontColor(DY.NUIT);
    sh.getRange(H, 1, 1, DY.JRN_COLS.length).setValues([DY.JRN_COLS]).setBackground(DY.NUIT).setFontColor('#ffffff')
      .setFontWeight('bold').setHorizontalAlignment('center');
    dy_formeJournal_(sh);
    dy_proteger_(sh, ['A' + L0 + ':J' + (L0 + n - 1)], 'Journal rempli par le CRM — seules les cases jaunes se saisissent');
  }
  const liste = (vals) => SpreadsheetApp.newDataValidation().requireValueInList(vals, true).setAllowInvalid(false).build();
  sh.getRange(L0, 2, n, 1).setDataValidation(liste(DY.LIEUX.map(l => l[1])));
  sh.getRange(L0, 3, n, 1).setDataValidation(liste(C.liste.map(p => p.lib)));
  sh.getRange(L0, 4, n, 1).setDataValidation(liste(DY.TAILLES));
  // bénéficiaires déjà connus proposés (même orthographe = même cumul pour le seuil de TVA), un nouveau nom reste possible
  const connus = sb_mouvementsExercice_().map(m => m.beneficiaire.trim()).filter((b, i, a) => b && a.indexOf(b) === i).sort().slice(0, 400);
  if (connus.length) sh.getRange(L0, 7, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(connus, true).setAllowInvalid(true).build());
  sh.getRange(L0, 6, n, 1).setDataValidation(liste(sb_enveloppes_().filter(e => e.actif).map(e => e.nom)));
  return sh;
}

/** Consignes courtes, en-têtes et largeurs de JOURNAL (les saisies ne sont pas touchées). Relançable. */
function dy_formeJournal_(sh) {
  sh.getRange(2, 1, 1, 11).breakApart();
  sh.setRowHeight(2, 21);
  Object.keys(DY.JRN_AIDE).forEach(a => sh.getRange(a).setValue(DY.JRN_AIDE[a]).setWrap(false).setVerticalAlignment('middle')
    .setFontWeight(a === 'A3' ? 'bold' : 'normal').setFontColor(a === 'A3' ? DY.NUIT : '#333333'));
  sh.getRange(DY.SOR_HDR, 1, 1, DY.SOR_COLS.length).setValues([DY.SOR_COLS]).setVerticalAlignment('middle');
  DY.JRN_LARGEURS.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setRowHeightsForced(DY.SOR_HDR, 1, 36);
  sh.setHiddenGridlines(true);
}

function dy_traiterSorties_(sh, C) {
  const L0 = DY.SOR_HDR + 1, nbS = DY.SOR_COLS.length;
  const v = sh.getRange(L0, 1, DY.SOR_LIGNES, nbS).getValues();
  const pts = {};
  DY.LIEUX.forEach(([pt, nom]) => { pts[nom] = pt; });
  const out = [];
  v.forEach((r, i) => {
    if (r[9] !== true || /^🔒/.test(String(r[10]))) return;
    const ligne = L0 + i;
    let msg, ok = false;
    sh.getRange(ligne, 10, 1, 2).setValues([[false, '🔒 Enregistrement en cours : ne pas recocher']]); SpreadsheetApp.flush();
    try { msg = '✅ ' + dy_sortir_(r, C, pts); ok = true; }
    catch (e) {
      msg = e.partiel ? '🔒 Arrêt pendant l\'enregistrement (' + e.message + ') : ne pas recocher, prévenir Clément'
                      : '❌ ' + e.message + ' — rien n\'a été enregistré';
    }
    if (ok) sh.getRange(ligne, 1, 1, 9).clearContent();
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
  const suite = x.cout > 0 ? '' : '\n⚠ prix d\'achat inconnu : valeur à compléter (signalé dans FINANCES)';
  return dy_avecAuteur_(qui, () => dy_sur_(() => enregistrerDotation({
    ref: x.ref, point: point, quantite: q, enveloppe: motif,
    beneficiaire: String(r[6] || '').trim(), match: String(r[7] || '').trim(), demandeur: qui,
    commentaire: 'Journal du fichier boutique' + (d ? ' · sortie du ' + d : '')
  }))) + suite;
}

function dy_remplirJournal_(sh, D) {
  const H = DY.SOR_HDR + DY.SOR_LIGNES + 3, nbC = DY.JRN_COLS.length;
  D = D || fb_donnees_();
  const nom = {};
  sb_lireProduits_().rows.forEach(x => { if (x.ref) nom[x.ref] = [dy_libelle_(x).lib, fb_taille_(x.taille)]; });
  const lignes = (D.journal || []).map(j => ({
    d: j.d instanceof Date && j.d.getTime() > 0 ? new Date(j.d.getTime()) : '',
    v: [j.match, j.boutique, j.type, j.ref, j.article, j.taille, j.q, j.pu, j.ca, j.paiement,
        [j.remise ? 'remise ' + j.remise : '', j.remarque || ''].filter(String).join(' · ')],
    k: j.demi ? 'sortie' : /add-on/i.test(String(j.type)) ? 'addon' : 'vente'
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
        v: [r[c('match')], lieu[r[c('point')]] || r[c('point')], t === 'DEMARQUE' ? 'Casse / perte' : 'Cadeau / lot', r[c('ref_boutique')], (nom[r[c('ref_boutique')]] || [r[c('produit')]])[0], (nom[r[c('ref_boutique')]] || ['', ''])[1],
            Math.abs(Number(r[c('quantite')]) || 0), '', '', r[c('type_dotation')],
            [r[c('beneficiaire')] ? '→ ' + r[c('beneficiaire')] : '', r[c('numero_bon')], (/sortie du [\d/]+/.exec(String(r[c('commentaire')])) || [''])[0],
             'valeur ' + fb_eur_(Math.abs(Number(r[c('valeur')]) || 0)) + ' HT', r[c('demandeur')] ? 'saisi par ' + r[c('demandeur')] : '']
              .filter(String).join(' · ')],
        k: 'sortie'
      });
    });
  }
  lignes.sort((a, b) => (b.d || 0) - (a.d || 0));
  const last = sh.getLastRow();
  if (last > H) sh.getRange(H + 1, 1, last - H, nbC).clearContent().setBackground(null);
  const ns = fb_texteNonSync_(D);
  sh.getRange(H - 1, 1).setValue('② TOUT CE QUI EST SORTI — ' + lignes.length + ' lignes. Blanc = vente, bleu = article payé avec le billet, orange = cadeau ou casse. Mis à jour le '
    + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM HH:mm') + ns).setFontColor(ns ? '#c00000' : DY.NUIT);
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

function dy_sur_(fn) {
  const avant = SB_ECRITURES_;
  try { return fb_sansSynthese_(fn); } catch (e) { e.partiel = SB_ECRITURES_ > avant; throw e; }
}

function dy_proteger_(sh, libres, texte) {
  sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(p => p.remove());
  const p = sh.protect().setDescription(texte).setWarningOnly(true);
  if (libres && libres.length) p.setUnprotectedRanges(libres.map(a => sh.getRange(a)));
}
