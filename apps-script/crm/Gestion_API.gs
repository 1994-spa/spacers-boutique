/**
 * ============================================================================
 *  GESTION STOCK — API de l'espace « Gestion » (gestion.html)
 *  Spacer's Toulouse Volley — Saison 2026-2027
 * ----------------------------------------------------------------------------
 *  La personne qui gère le stock ne travaille plus dans les onglets : elle utilise
 *  https://spacers-boutique.spacersytb.workers.dev/gestion.html (ordinateur).
 *  Ce fichier expose les fonctions de Stock_Boutique.gs à cette page, protégées
 *  par un code PIN :
 *    GET  ?action=gestion_etat&pin=XXXX[&match=…]   → stock, matchs, bilan, historique
 *    POST { action:'gestion', pin, op, par, data }    → reception | repartition |
 *         transfert | inventaire | dotation | vente_hors_match
 *  Règle : tout article et tout stock passent par le CRM ; le classeur
 *  « Inventaire 2026 2027 » n'en est qu'une copie (aucune saisie de stock dedans).
 *  Chaque écriture passe par les fonctions existantes (verrou, 03_PRODUITS,
 *  11_MOUVEMENTS_STOCK, 02_ACHATS, synthèse) : le Sheet « Inventaire 2026 2027 »
 *  est mis à jour par Inventaire_Boutique.gs comme aujourd'hui.
 *
 *  INSTALLATION (une fois)
 *   1. Projet Apps Script du classeur CRM Boutique : ➕ Fichier › Script,
 *      nom « Gestion_API », coller ce fichier.
 *   2. Remplacer CRM_Boutique_V3.gs et Stock_Boutique.gs par les versions du dépôt
 *      (2 lignes ajoutées dans doGet/doPost, 1 dans sb_mouvement_).
 *   3. Paramètres du projet › Propriétés du script : GESTION_PIN = un code à 4–6 chiffres.
 *   4. Déployer › Gérer les déploiements › ✏️ › Nouvelle version (URL inchangée).
 * ============================================================================
 */

var GESTION_AUTEUR_ = '';   // nom saisi dans la page, repris dans 11_MOUVEMENTS_STOCK (colonne auteur)

const GA = {
  OPS: {
    reception:   p => enregistrerReception(p),
    repartition: p => enregistrerRepartition(p),
    transfert:   p => enregistrerTransfert(p),
    inventaire:  p => { const m = fb_refusNonSync_(fb_donnees_()); if (m) throw new Error(m); cm_gardeComptage_(); return enregistrerInventaire(p); },
    dotation:    p => enregistrerDotation(p),
    vente_hors_match: p => ga_venteHorsMatch_(p),
    match_tablettes: p => ga_matchTablettes_(p),
    controle_caisse: p => ga_controleCaisse_(p),
    produit_creer: p => ga_produitCreer_(p),
    produit_modifier: p => ga_produitModifier_(p),
    cloture: p => ga_cloture_(p)
  },
  CAL: '04b_CALENDRIER',
  CONTROLES: '25_CONTROLES_CAISSE',
  ENTETES_CONTROLES: ['horodatage', 'match', 'boutique', 'CA_tablette_TTC', 'CB_tablette', 'CB_TPE', 'ecart_CB',
                      'especes_tablette', 'especes_comptees', 'ecart_especes', 'offerts_articles', 'controle_par', 'commentaire'],
  TYPES_SORTIE_MATCH: ['VENTE_COMPTOIR', 'OFFERT_CAISSE']
};

/** Contrôle du PIN (propriété GESTION_PIN). Sans propriété : refus. */
function ga_verifierPin_(pin) {
  const attendu = PropertiesService.getScriptProperties().getProperty('GESTION_PIN');
  if (!attendu) throw new Error('Code PIN non configuré (propriété GESTION_PIN du script).');
  if (String(pin || '').trim() !== String(attendu).trim()) throw new Error('Code PIN incorrect.');
}

/** Appelé par doGet. */
function ga_doGet_(e) {
  ga_verifierPin_(e.parameter.pin);
  return ga_etat_(e.parameter.match || '');
}

/** Appelé par doPost AVANT le verrou global (les fonctions Stock_Boutique prennent le leur). */
function ga_doPost_(payload) {
  ga_verifierPin_(payload.pin);
  const op = GA.OPS[payload.op];
  if (!op) throw new Error('Opération inconnue : ' + payload.op);
  const par = String(payload.par || '').trim();
  if (!par) throw new Error('Indiquez votre prénom.');
  GESTION_AUTEUR_ = par + ' (gestion)';
  const data = payload.data || {};
  if (payload.op === 'inventaire' && !data.commentaire) data.commentaire = 'Inventaire — ' + par;
  if (payload.op === 'dotation' && !data.demandeur) data.demandeur = par;
  data._par = par;
  const message = op(data);
  return { message: message, etat: ga_etat_(payload.match || '') };
}

/* ================================ ÉTAT ====================================== */

function ga_etat_(matchDemande) {
  const P = sb_lireProduits_();
  let reserves = {};
  try { if (typeof tv_reserves_ === 'function') reserves = tv_reserves_(); } catch (e) { reserves = {}; }
  const produits = P.rows.filter(x => x.actif && x.ref).map(x => ({
    ref: x.ref, produit: x.produit, modele: x.modele, taille: x.taille, categorie: String(x.categorie || ''),
    prix: x.prix_vente, cout: x.cout, R: x.R, B1: x.B1, B2: x.B2, seuil: x.seuil, web: reserves[x.ref] || 0
  }));
  const matchs = ga_matchsVentes_();
  const match = matchDemande || (matchs[0] && matchs[0].label) || '';
  return {
    maj: sb_fmt_(new Date()),
    points: SB.POINTS,
    produits: produits,
    matchs: matchs,
    match: match,
    bilan: match ? ga_bilanMatch_(match, P) : null,
    historique: ga_historique_(40),
    enveloppes: sb_enveloppes_().filter(e => e.actif).map(e => ({ nom: e.nom, demarque: e.demarque, tva73: e.tva73 })),
    retraits: sb_retraitsEnAttente_().length,
    calendrier: ga_calendrier_(),
    catalogue: ga_catalogue_(P),
    categories: P.rows.map(x => String(x.categorie || '')).filter((v, i, a) => v && a.indexOf(v) === i).sort(),
    email_comptable: PropertiesService.getScriptProperties().getProperty('EMAIL_COMPTABLE') || '',
    controle: match ? ga_dernierControle_(match) : null
  };
}

/** Matchs présents dans 01_VENTES (ventes tablette), du plus récent au plus ancien. */
function ga_matchsVentes_() {
  const sh = getSheet(SHEET.VENTES);
  if (sh.getLastRow() < 2) return [];
  const data = sh.getRange(2, 1, sh.getLastRow() - 1, COL_VENTE.MODE_PAIEMENT + 1).getValues();
  const m = {};
  data.forEach(r => {
    const label = String(r[COL_VENTE.MATCH_ASSOCIE] || '').trim();
    if (!label || String(r[COL_VENTE.SOURCE]) !== 'tablette') return;
    const d = r[COL_VENTE.DATE] instanceof Date ? r[COL_VENTE.DATE] : null;
    if (!m[label]) m[label] = { label: label, date: d, ca: 0 };
    if (d && (!m[label].date || d < m[label].date)) m[label].date = d;
    if (!/offert/i.test(String(r[COL_VENTE.MODE_PAIEMENT]))) m[label].ca += Number(r[COL_VENTE.CA]) || 0;
  });
  return Object.keys(m).map(k => m[k])
    .sort((a, b) => (b.date ? b.date.getTime() : 0) - (a.date ? a.date.getTime() : 0))
    .map(x => ({ label: x.label, date: x.date ? sb_fmt_(x.date, 'dd/MM/yyyy') : '', ca: Math.round(x.ca * 100) / 100 }));
}

/**
 * Bilan d'un match : ventes par boutique (01_VENTES) rapprochées des sorties de stock
 * (11_MOUVEMENTS_STOCK, VENTE_COMPTOIR / OFFERT_CAISSE). Écart = vendu en caisse ≠ sorti du stock.
 */
function ga_bilanMatch_(match, P) {
  const parSlug = {};
  P.rows.forEach(x => { parSlug[slugify(x.produit)] = x; });

  const lignes = {};
  const cle = (pt, nom) => pt + '|' + slugify(nom);
  const ligne = (pt, nom) => {
    const k = cle(pt, nom);
    if (!lignes[k]) {
      const x = parSlug[slugify(nom)];
      lignes[k] = { point: pt, produit: nom, ref: x ? x.ref : '', vendu: 0, offert: 0, sorti: 0, ca: 0,
                    stock: x ? x[pt] || 0 : null, reserve: x ? x.R : 0 };
    }
    return lignes[k];
  };
  const paiements = {}, ca = { B1: 0, B2: 0 }, nbVentes = { B1: 0, B2: 0 };
  const caisse = { B1: { CB: 0, ESPECES: 0, AUTRE: 0, offerts: 0 }, B2: { CB: 0, ESPECES: 0, AUTRE: 0, offerts: 0 } };

  const shV = getSheet(SHEET.VENTES);
  if (shV.getLastRow() > 1) {
    shV.getRange(2, 1, shV.getLastRow() - 1, COL_VENTE.MODE_PAIEMENT + 1).getValues().forEach(r => {
      if (String(r[COL_VENTE.MATCH_ASSOCIE] || '').trim() !== match || String(r[COL_VENTE.SOURCE]) !== 'tablette') return;
      const pt = String(r[COL_VENTE.BOUTIQUE_ID] || 'B1') === 'B2' ? 'B2' : 'B1';
      const q = Number(r[COL_VENTE.QUANTITE]) || 0;
      const mode = String(r[COL_VENTE.MODE_PAIEMENT] || '—');
      const l = ligne(pt, String(r[COL_VENTE.PRODUIT] || ''));
      if (/offert/i.test(mode)) { l.offert += q; caisse[pt].offerts += q; return; }
      const montant = Number(r[COL_VENTE.CA]) || 0;
      const nm = sb_norm_(mode);
      caisse[pt][nm.indexOf('esp') !== -1 ? 'ESPECES' : (nm === 'cb' || nm.indexOf('carte') !== -1 ? 'CB' : 'AUTRE')] += montant;
      l.vendu += q; l.ca += montant; ca[pt] += montant; nbVentes[pt]++;
      paiements[mode] = (paiements[mode] || 0) + montant;
    });
  }

  const shM = SpreadsheetApp.getActive().getSheetByName(SB.ONGLET_MOUVEMENTS);
  if (shM && shM.getLastRow() > 1) {
    const c = sb_cols_(shM);
    const g = (r, k) => (c[k] ? r[c[k] - 1] : '');
    shM.getRange(2, 1, shM.getLastRow() - 1, shM.getLastColumn()).getValues().forEach(r => {
      if (String(g(r, 'match')).trim() !== match || GA.TYPES_SORTIE_MATCH.indexOf(String(g(r, 'type'))) === -1) return;
      const pt = String(g(r, 'point')) === 'B2' ? 'B2' : 'B1';
      ligne(pt, String(g(r, 'produit'))).sorti += -sb_num_(g(r, 'quantite'));
    });
  }

  const arr = Object.keys(lignes).map(k => lignes[k]);
  arr.forEach(l => {
    l.ca = Math.round(l.ca * 100) / 100;
    l.ecart = l.sorti - (l.vendu + l.offert);
  });
  arr.sort((a, b) => a.point.localeCompare(b.point) || (b.vendu + b.offert) - (a.vendu + a.offert));
  const r2 = v => Math.round(v * 100) / 100;
  Object.keys(paiements).forEach(k => { paiements[k] = r2(paiements[k]); });
  return {
    match: match,
    lignes: arr,
    ca: { B1: r2(ca.B1), B2: r2(ca.B2), total: r2(ca.B1 + ca.B2) },
    ventes: nbVentes,
    paiements: paiements,
    caisse: { B1: ga_r2Obj_(caisse.B1), B2: ga_r2Obj_(caisse.B2) },
    articles: arr.reduce((s, l) => s + l.vendu, 0),
    offerts: arr.reduce((s, l) => s + l.offert, 0),
    ecarts: arr.filter(l => l.ecart !== 0).length
  };
}

/** Derniers mouvements de stock, lisibles. */
function ga_historique_(n) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SB.ONGLET_MOUVEMENTS);
  if (!sh || sh.getLastRow() < 2) return [];
  const c = sb_cols_(sh);
  const debut = Math.max(2, sh.getLastRow() - n * 2 + 1);
  const g = (r, k) => (c[k] ? r[c[k] - 1] : '');
  return sh.getRange(debut, 1, sh.getLastRow() - debut + 1, sh.getLastColumn()).getValues().reverse()
    .slice(0, n).map(r => ({
      date: sb_fmt_(g(r, 'horodatage')), type: String(g(r, 'type')), produit: String(g(r, 'produit')),
      point: String(g(r, 'point')), qte: sb_num_(g(r, 'quantite')), match: String(g(r, 'match') || ''),
      commentaire: String(g(r, 'commentaire') || g(r, 'type_dotation') || ''), auteur: String(g(r, 'auteur') || '')
    }));
}

/* ========================= VENTE HORS MATCH ================================ */

/**
 * Vente en dehors d'un match (bureau, événement, commande d'un partenaire) :
 * ligne dans 01_VENTES (source « hors_match »), sortie du stock du lieu choisi, mouvement tracé.
 * Remplace la saisie manuelle dans « Journal ventes » du classeur Inventaire.
 */
function ga_venteHorsMatch_(p) {
  return sb_avecVerrou_(() => {
    const q = Math.round(sb_num_(p.quantite));
    if (!(q > 0)) throw new Error('Quantité invalide.');
    if (!SB.POINTS[p.point]) throw new Error('Choisissez le lieu d\'où sort l\'article.');
    const mode = String(p.mode || '').trim();
    if (!mode) throw new Error('Indiquez le moyen de paiement.');
    const P = sb_lireProduits_();
    const x = sb_trouverRef_(P, p.ref);
    if (x[p.point] < q) throw new Error('Stock insuffisant (' + SB.POINTS[p.point] + ' : ' + x[p.point] + ' disponible).');
    const pu = p.prix === '' || p.prix === null || p.prix === undefined ? x.prix_vente : sb_num_(p.prix);
    if (!(pu >= 0)) throw new Error('Prix invalide.');
    const occasion = String(p.occasion || '').trim() || 'Hors match';
    const now = new Date();
    const cle = 'HM-' + Utilities.formatDate(now, 'Europe/Paris', 'yyyyMMdd-HHmmss') + '-' + x.ref;

    const shV = getSheet(SHEET.VENTES);
    const ligne = new Array(Math.max(shV.getLastColumn(), COL_VENTE.MODE_PAIEMENT + 1)).fill('');
    ligne[COL_VENTE.DATE] = now; ligne[COL_VENTE.SOURCE] = 'hors_match'; ligne[COL_VENTE.COMMANDE] = cle;
    ligne[COL_VENTE.EMAIL] = String(p.email || ''); ligne[COL_VENTE.PRODUIT] = x.produit;
    ligne[COL_VENTE.CATEGORIE] = String(x.categorie || ''); ligne[COL_VENTE.QUANTITE] = q;
    ligne[COL_VENTE.PRIX_UNITAIRE] = pu; ligne[COL_VENTE.CA] = /offert/i.test(mode) ? 0 : Math.round(pu * q * 100) / 100;
    ligne[COL_VENTE.MATCH_ASSOCIE] = occasion; ligne[COL_VENTE.BOUTIQUE_ID] = p.point;
    ligne[COL_VENTE.SAISON] = saisonDepuisDate_(now); ligne[COL_VENTE.MODE_PAIEMENT] = mode;
    shV.appendRow(ligne);

    sb_set_(P, x, 'stock_' + p.point, x[p.point] - q);
    sb_mouvement_({ type: 'VENTE_HORS_MATCH', ref_boutique: x.ref, produit: x.produit, point: p.point, quantite: -q,
      cout_unitaire: x.cout, valeur: -q * x.cout, match: occasion, reference: cle,
      beneficiaire: String(p.client || ''), commentaire: mode + (p.client ? ' · ' + p.client : '') });
    try { reconstruireSaisons(); } catch (e) { logDiag('gestion', 'WARN', 'saisons: ' + e.message); }
    rafraichirSynthese_();
    return q + ' × ' + x.produit + ' vendu(s) hors match (' + mode + ', ' + (pu * q).toFixed(2) + ' €) · sorti(s) de ' + SB.POINTS[p.point] + '.';
  });
}

/* ================== MAILLOTS PARTENAIRES (une seule fois) =================== */

/**
 * ▶ migrerMaillotsPartenaires — à lancer UNE fois depuis l'éditeur Apps Script.
 * Les maillots vendus uniquement aux partenaires sont un article à part. Jusqu'ici le CRM n'en avait
 * pas : le comptage du 17/10 les a rangés dans le stock VIP des maillots grand public.
 * Ce script crée les références « Maillot partenaire … » (MAP-…) et y déplace ces quantités
 * (stock VIP compté le 17/10 : Bleu foncé M 11 · L 1 · XL 1 ; Bleu clair L 1 ; Blanc M 1).
 * Relançable sans risque : une référence déjà créée n'est ni recréée ni re-déplacée.
 */
const GA_PARTENAIRES = [
  // [code couleur, libellé, taille, quantité en boutique VIP à reclasser]
  ['BNU', 'Bleu Nuit', 'M', 11], ['BNU', 'Bleu Nuit', 'L', 1], ['BNU', 'Bleu Nuit', 'XL', 1],
  ['BCI', 'Bleu Ciel', 'L', 1],
  ['BLC', 'Blanc', 'M', 1], ['BLC', 'Blanc', 'L', 0]
];
const GA_PRIX_PARTENAIRE = 55;

function migrerMaillotsPartenaires() {
  const rapport = sb_avecVerrou_(() => {
    GESTION_AUTEUR_ = 'migration maillots partenaires';
    const P = sb_lireProduits_();
    const sh = P.sh;
    sb_assurerColonnes_(sh, ['ref_boutique', 'modele', 'taille', 'seuil_alerte', 'stock_R', 'prix_partenaire']);
    const c = sb_cols_(sh);
    const lignes = [];
    GA_PARTENAIRES.forEach(t => {
      const ref = 'MAP-' + t[0] + '-' + t[2];
      if (P.rows.some(r => r.ref === ref)) { lignes.push(ref + ' existe déjà : inchangé'); return; }
      const grandPublic = P.rows.find(r => r.ref === 'MAI-' + t[0] + '-' + t[2]);
      const aDeplacer = grandPublic ? Math.min(t[3], Math.max(0, grandPublic.B2)) : 0;
      const nom = 'Maillot partenaire ' + t[1] + ' - ' + t[2];
      const row = new Array(sh.getLastColumn()).fill('');
      const set = (k, v) => { if (c[k]) row[c[k] - 1] = v; };
      set('produit', nom); set('categorie', 'Maillots'); set('prix_vente', GA_PRIX_PARTENAIRE);
      set('prix_partenaire', GA_PRIX_PARTENAIRE); set('cout', grandPublic ? grandPublic.cout : 0);
      set('stock_B1', 0); set('stock_B2', aDeplacer); set('stock_R', 0); set('actif', true);
      set('ref_boutique', ref); set('modele', 'Maillot partenaire ' + t[1]); set('taille', t[2]); set('seuil_alerte', 0);
      sh.appendRow(row);
      if (aDeplacer) {
        sb_set_(P, grandPublic, 'stock_B2', grandPublic.B2 - aDeplacer);
        const cout = grandPublic.cout || 0;
        sb_mouvement_({ type: 'AJUSTEMENT_INVENTAIRE', ref_boutique: grandPublic.ref, produit: grandPublic.produit, point: 'B2',
          quantite: -aDeplacer, cout_unitaire: cout, valeur: -aDeplacer * cout, commentaire: 'reclassé en ' + nom + ' (comptage 17/10)' });
        sb_mouvement_({ type: 'AJUSTEMENT_INVENTAIRE', ref_boutique: ref, produit: nom, point: 'B2',
          quantite: aDeplacer, cout_unitaire: cout, valeur: aDeplacer * cout, commentaire: 'reclassé depuis ' + grandPublic.produit + ' (comptage 17/10)' });
      }
      lignes.push(ref + ' créé · ' + aDeplacer + ' en boutique VIP' + (grandPublic && t[3] > aDeplacer ? ' (⚠ ' + t[3] + ' attendus, ' + grandPublic.B2 + ' trouvés)' : ''));
    });
    rafraichirSynthese_();
    return lignes.join('\n');
  });
  Logger.log(rapport);
  try { SpreadsheetApp.getUi().alert('Maillots partenaires', rapport + '\n\nPense à recharger le catalogue de la tablette VIP.', SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return rapport;
}

/* ===================== MATCH PRÉPARÉ POUR LES TABLETTES ===================== */

function ga_r2Obj_(o) { const r = {}; Object.keys(o).forEach(k => { r[k] = Math.round(o[k] * 100) / 100; }); return r; }

/** Matchs à venir de 04b_CALENDRIER (écrit par le pilotage depuis Tickie) ; « tablettes » = celui que les tablettes chargeront. */
function ga_calendrier_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(GA.CAL);
  if (!sh || sh.getLastRow() < 2) return [];
  const c = sb_cols_(sh);
  if (!c['ID événement Tickie'] || !c['Date'] || !c['Match']) return [];
  const auj = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd');
  return sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues()
    .map((r, i) => ({ r: r, ligne: i + 2 }))
    .filter(o => o.r[c['ID événement Tickie'] - 1])
    .map(o => {
      const r = o.r, d = r[c['Date'] - 1] instanceof Date ? r[c['Date'] - 1] : new Date(r[c['Date'] - 1]);
      const h = c['Heure'] ? r[c['Heure'] - 1] : '';
      return { id: String(r[c['ID événement Tickie'] - 1]), nom: String(r[c['Match'] - 1]).trim(),
        jour: Utilities.formatDate(d, 'Europe/Paris', 'yyyy-MM-dd'), date: Utilities.formatDate(d, 'Europe/Paris', 'dd/MM'),
        heure: h instanceof Date ? Utilities.formatDate(h, 'Europe/Paris', 'HH:mm') : String(h || ''),
        tablettes: c['Tablettes'] ? String(r[c['Tablettes'] - 1]).indexOf('✅') === 0 : false };
    })
    .filter(m => m.jour >= auj)
    .sort((a, b) => a.jour.localeCompare(b.jour));
}

/** Choisit le match que les tablettes chargeront (« 🎫 Charger le match »). */
function ga_matchTablettes_(p) {
  return sb_avecVerrou_(() => {
    const sh = SpreadsheetApp.getActive().getSheetByName(GA.CAL);
    if (!sh) throw new Error('Calendrier des matchs absent (04b_CALENDRIER, rempli par le pilotage).');
    const c = sb_cols_(sh);
    if (!c['Tablettes'] || !c['ID événement Tickie']) throw new Error('Colonnes du calendrier introuvables.');
    const ids = sh.getRange(2, c['ID événement Tickie'], sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]));
    const i = ids.indexOf(String(p.id));
    if (i === -1) throw new Error('Match introuvable dans le calendrier.');
    sh.getRange(2, c['Tablettes'], ids.length, 1).setValues(ids.map((x, k) => [k === i ? '✅ tablettes' : '']));
    const nom = String(sh.getRange(i + 2, c['Match']).getValue());
    return 'Match préparé : ' + nom + '. Sur chaque tablette, en wifi : Synchronisation → « 🎫 Charger le match ».';
  });
}

/* ============================ CONTRÔLE DE CAISSE ============================ */

function ga_dernierControle_(match) {
  const sh = SpreadsheetApp.getActive().getSheetByName(GA.CONTROLES);
  if (!sh || sh.getLastRow() < 2) return null;
  const c = sb_cols_(sh);
  const g = (r, k) => (c[k] ? r[c[k] - 1] : '');
  const L = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues().filter(r => String(g(r, 'match')) === match);
  if (!L.length) return null;
  const der = L[L.length - 1];
  return { date: sb_fmt_(g(der, 'horodatage')), par: String(g(der, 'controle_par')),
    lignes: L.slice(-2).map(r => ({ boutique: String(g(r, 'boutique')), ecart_CB: g(r, 'ecart_CB'), ecart_especes: g(r, 'ecart_especes') })) };
}

/**
 * Contrôle de caisse d'un match : relevé TPE et espèces comptées (sans le fond de caisse) par boutique,
 * comparés aux totaux des tablettes → 25_CONTROLES_CAISSE + rapport par mail. Une seule personne valide.
 */
function ga_controleCaisse_(p) {
  const match = String(p.match || '').trim();
  if (!match) throw new Error('Choisissez le match.');
  const b = ga_bilanMatch_(match, sb_lireProduits_());
  const sh = sb_ongletOuCree_(GA.CONTROLES, GA.ENTETES_CONTROLES);
  const c = sb_assurerColonnes_(sh, GA.ENTETES_CONTROLES);
  const r2 = v => Math.round(v * 100) / 100;
  const lignes = [];
  ['B1', 'B2'].forEach(pt => {
    const s = p[pt] || {};
    const k = b.caisse[pt];
    if ((s.cb === '' || s.cb === undefined) && (s.especes === '' || s.especes === undefined) && !b.ca[pt]) return;
    const cb = s.cb === '' || s.cb === undefined ? '' : sb_num_(s.cb);
    const esp = s.especes === '' || s.especes === undefined ? '' : sb_num_(s.especes);
    const v = { horodatage: new Date(), match: match, boutique: SB.POINTS[pt], CA_tablette_TTC: b.ca[pt],
      CB_tablette: k.CB, CB_TPE: cb, ecart_CB: cb === '' ? '' : r2(cb - k.CB),
      especes_tablette: k.ESPECES, especes_comptees: esp, ecart_especes: esp === '' ? '' : r2(esp - k.ESPECES),
      offerts_articles: k.offerts, controle_par: p._par || '', commentaire: String(p.commentaire || '') };
    const row = new Array(sh.getLastColumn()).fill('');
    Object.keys(v).forEach(n => { if (c[n]) row[c[n] - 1] = v[n]; });
    sh.appendRow(row);
    lignes.push(v);
  });
  if (!lignes.length) throw new Error('Rien à contrôler pour ce match.');

  const eur = v => (v === '' ? '—' : (Number(v) || 0).toFixed(2).replace('.', ',') + ' €');
  const td = 'style="border:1px solid #ddd;padding:4px 8px"', th = 'style="border:1px solid #ddd;padding:4px 8px;background:#001E2D;color:#fff"';
  let h = '<h2 style="color:#001E2D">Boutique — contrôle de caisse ' + match + '</h2><p>Par <b>' + (p._par || '') + '</b>, le ' + sb_fmt_(new Date()) + '.</p>' +
    '<table style="border-collapse:collapse;font-family:Arial;font-size:13px"><tr><th ' + th + '>Boutique</th><th ' + th + '>CA tablette</th><th ' + th + '>CB tablette</th><th ' + th +
    '>CB TPE</th><th ' + th + '>Écart CB</th><th ' + th + '>Espèces tablette</th><th ' + th + '>Espèces comptées</th><th ' + th + '>Écart espèces</th></tr>';
  lignes.forEach(v => { h += '<tr><td ' + td + '>' + v.boutique + '</td><td ' + td + '>' + eur(v.CA_tablette_TTC) + '</td><td ' + td + '>' + eur(v.CB_tablette) + '</td><td ' + td + '>' +
    eur(v.CB_TPE) + '</td><td ' + td + '>' + eur(v.ecart_CB) + '</td><td ' + td + '>' + eur(v.especes_tablette) + '</td><td ' + td + '>' + eur(v.especes_comptees) + '</td><td ' + td + '>' + eur(v.ecart_especes) + '</td></tr>'; });
  h += '</table><p>Stock : ' + (b.ecarts ? b.ecarts + ' écart(s) ventes / sorties à vérifier (page Gestion › Bilan du match).' : 'ventes et sorties de stock concordent.') + '</p>';
  if (p.commentaire) h += '<p><b>Commentaire :</b> ' + String(p.commentaire).replace(/</g, '&lt;') + '</p>';
  const dest = [Session.getEffectiveUser().getEmail()];
  if (/@/.test(String(p.copie || ''))) dest.push(String(p.copie).trim());
  let mail = 'rapport envoyé par mail';
  try { MailApp.sendEmail({ to: dest.join(','), subject: '🏁 Boutique — contrôle ' + match + ' (' + (p._par || '') + ')', htmlBody: h }); }
  catch (e) { mail = 'mail non envoyé (' + e.message + ')'; }
  const ec = lignes.filter(v => (v.ecart_CB !== '' && v.ecart_CB !== 0) || (v.ecart_especes !== '' && v.ecart_especes !== 0));
  return 'Contrôle enregistré · ' + (ec.length ? ec.length + ' boutique(s) avec un écart de caisse' : 'caisse juste 🎯') + ' · ' + mail + '.';
}

/* ================= UN SEUL OUTIL : retrait des onglets de saisie ================ */

/**
 * ▶ retirerSaisieClasseur — une fois, quand la page Gestion est adoptée.
 * Le classeur Inventaire devient une simple copie du CRM, en lecture : arrêt des déclencheurs
 * de Saisie_Inventaire.gs, onglets « 📦 PRÉPARATION STOCK » et « 🏁 APRÈS MATCH » masqués (rien n'est effacé),
 * nouveau mode d'emploi qui renvoie vers la page Gestion. Les onglets 🔄 LIVE continuent (Lien_Inventaire.gs).
 */
function retirerSaisieClasseur() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (['si_surModification', 'majSaisieInventaire', 'si_traiterDemandes'].indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  const id = PropertiesService.getScriptProperties().getProperty('INVENTAIRE_ID') || '1b33hMr4zkgKcwByCRNKket3LpRClclxTssxs25M6xY8';
  const inv = SpreadsheetApp.openById(id);
  ['📦 PRÉPARATION STOCK', '🏁 APRÈS MATCH'].forEach(n => { const sh = inv.getSheetByName(n); if (sh && !sh.isSheetHidden()) sh.hideSheet(); });
  const NOM = '📖 MODE D\'EMPLOI';
  let sh = inv.getSheetByName(NOM);
  if (sh) sh.clear(); else sh = inv.insertSheet(NOM, 0);
  const L = [
    ['📖 MODE D\'EMPLOI — Boutique', 'T'],
    ['Tout se fait sur la page Gestion : https://spacers-boutique.spacersytb.workers.dev/gestion.html (prénom + code PIN).', 'A'],
    ['Ce classeur est une COPIE du CRM, mise à jour toute seule. On n\'y saisit plus rien.', 'I'],
    ['', 'V'],
    ['AVANT LE MATCH — page Gestion', 'S'],
    ['1. Accueil : vérifier le « Match préparé pour les tablettes ».', 'E'],
    ['2. Livraison arrivée ? « Réception au dépôt ».', 'E'],
    ['3. « Remplir les boutiques » : ✨ Proposer le réassort, ajuster, Valider.', 'E'],
    ['4. Sur chaque tablette, en wifi : Synchronisation → « 🎫 Charger le match ».', 'E'],
    ['', 'V'],
    ['APRÈS LE MATCH', 'S'],
    ['1. Tablette : clôturer la caisse puis « Envoyer toutes les ventes ».', 'E'],
    ['2. Page Gestion › « Bilan du match » : vérifier les ventes et les écarts, saisir le relevé TPE et les espèces (sans le fond de caisse de 30 €), Valider le contrôle.', 'E'],
    ['3. Un écart de stock ? Compter et corriger dans « Inventaire ».', 'E'],
    ['4. « Préparer le réassort » pour le match suivant.', 'E'],
    ['', 'V'],
    ['À TOUT MOMENT — page Gestion', 'S'],
    ['Vente en dehors d\'un match : « Vente hors match ». Cadeau, don, casse : « Sortie / don ». Rien ne sort sans bon.', 'E'],
    ['', 'V'],
    ['DANS CE CLASSEUR', 'S'],
    ['🔄 STOCK LIVE = le stock à jour (Dépôt · GP · VIP). 🔄 VENTES LIVE = les ventes. 🔄 MOUVEMENTS LIVE = tout ce qui entre et sort.', 'I'],
    ['Les anciens tableaux et les onglets Préparation / Après match sont archivés (masqués, rien n\'est effacé).', 'I'],
    ['Les onglets du matériel club (panneautique, gilets, chasubles, gobelets…) restent à tenir ici comme avant.', 'I']
  ];
  sh.getRange(1, 1, L.length, 1).setValues(L.map(l => [l[0]]));
  sh.setColumnWidth(1, 980);
  sh.getRange(1, 1, L.length, 1).setWrap(true).setVerticalAlignment('middle').setFontSize(11).setFontFamily('Arial');
  const st = { T: ['#001E2D', '#ffffff', 16, true], S: ['#001E2D', '#ffffff', 12, true], E: ['#ffffff', '#111111', 11, false],
               I: ['#eef1f5', '#333333', 11, false], A: ['#e1eef9', '#001E2D', 12, true], V: ['#ffffff', '#111111', 6, false] };
  L.forEach((l, i) => { const s = st[l[1]]; sh.getRange(i + 1, 1).setBackground(s[0]).setFontColor(s[1]).setFontSize(s[2]).setFontWeight(s[3] ? 'bold' : 'normal');
    if (l[1] === 'V') sh.setRowHeight(i + 1, 8); });
  sh.getRange('A1').setNote('notice-gestion-v1');
  sh.setHiddenGridlines(true);
  inv.setActiveSheet(sh);
  const msg = 'Classeur Inventaire en lecture seule : Préparation et Après match masqués, mode d\'emploi mis à jour. Tout se fait sur la page Gestion.';
  Logger.log(msg);
  return msg;
}

/* ================================ CATALOGUE ================================= */

/** Tous les articles (actifs et désactivés) avec prix, prix partenaire, coût, seuil et stock. */
function ga_catalogue_(P) {
  const cPP = P.c.prix_partenaire;
  const brut = cPP && P.rows.length ? P.sh.getRange(2, cPP, P.sh.getLastRow() - 1, 1).getValues() : [];
  return P.rows.filter(x => x.ref || x.actif).map(x => ({
    ref: x.ref, produit: x.produit, modele: x.modele, taille: x.taille, categorie: String(x.categorie || ''),
    prix: x.prix_vente, prix_partenaire: cPP ? (brut[x.ligne - 2] ? brut[x.ligne - 2][0] : '') : '', cout: x.cout,
    seuil: x.seuil, actif: x.actif, R: x.R, B1: x.B1, B2: x.B2
  }));
}

function ga_code_(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * Création d'un article : un modèle, une ou plusieurs tailles → une ligne par taille dans 03_PRODUITS
 * (réf. CODE-TAILLE), stock à 0 partout. Le stock entre ensuite par « Réception au dépôt ».
 */
function ga_produitCreer_(p) {
  return sb_avecVerrou_(() => {
    const modele = String(p.modele || '').trim().replace(/\s+/g, ' ');
    if (modele.length < 3) throw new Error('Indiquez le nom de l\'article.');
    const categorie = String(p.categorie || '').trim();
    if (!categorie) throw new Error('Choisissez une catégorie.');
    const prix = sb_num_(p.prix);
    if (!(prix > 0)) throw new Error('Indiquez le prix de vente TTC.');
    const pp = p.prix_partenaire === '' || p.prix_partenaire === undefined ? '' : sb_num_(p.prix_partenaire);
    const cout = p.cout === '' || p.cout === undefined ? 0 : sb_num_(p.cout);
    const tailles = (p.tailles || []).map(t => String(t).trim()).filter(Boolean);
    const liste = tailles.length ? tailles : [''];
    const code = ga_code_(p.code || modele.split(' ').map(w => w.slice(0, 3)).join('-')).slice(0, 14);
    if (!code) throw new Error('Code article invalide.');

    const P = sb_lireProduits_();
    const sh = P.sh;
    sb_assurerColonnes_(sh, ['ref_boutique', 'modele', 'taille', 'seuil_alerte', 'stock_R', 'prix_partenaire']);
    const c = sb_cols_(sh);
    const noms = {}, refs = {};
    P.rows.forEach(x => { noms[slugify(x.produit)] = 1; if (x.ref) refs[x.ref] = 1; });
    const lignes = liste.map(t => {
      const ref = code + '-' + (t ? ga_code_(t) : 'TU');
      const nom = modele + (t ? ' - ' + t : '');
      if (refs[ref]) throw new Error('La référence ' + ref + ' existe déjà : changez le code article.');
      if (noms[slugify(nom)]) throw new Error('« ' + nom + ' » existe déjà dans le catalogue.');
      const row = new Array(sh.getLastColumn()).fill('');
      const set = (k, v) => { if (c[k]) row[c[k] - 1] = v; };
      set('produit', nom); set('categorie', categorie); set('prix_vente', prix); set('cout', cout);
      set('stock_B1', 0); set('stock_B2', 0); set('stock_R', 0); set('actif', true); set('ref_boutique', ref);
      set('modele', modele); set('taille', t || 'TU'); set('seuil_alerte', p.seuil === '' || p.seuil === undefined ? SB.SEUIL_ALERTE_DEFAUT : sb_num_(p.seuil));
      set('prix_partenaire', pp);
      return row;
    });
    sh.getRange(sh.getLastRow() + 1, 1, lignes.length, lignes[0].length).setValues(lignes);
    logDiag('gestion', 'INFO', 'Article créé par ' + (p._par || '?') + ' : ' + modele + ' (' + lignes.length + ' réf.)');
    rafraichirSynthese_();
    return '« ' + modele + ' » créé (' + lignes.length + ' réf. ' + code + '-…). Prochaine étape : « Réception au dépôt » pour entrer le stock, puis recharger le catalogue des tablettes.';
  });
}

/**
 * Modification d'articles (toutes les tailles d'un modèle, ou une liste de réf.) :
 * prix de vente TTC, prix partenaire, seuil d'alerte, actif. Chaque changement est tracé dans 99_DIAGNOSTIC.
 */
function ga_produitModifier_(p) {
  return sb_avecVerrou_(() => {
    const P = sb_lireProduits_();
    sb_assurerColonnes_(P.sh, ['prix_partenaire', 'seuil_alerte']);
    const c = sb_cols_(P.sh);
    const cibles = P.rows.filter(x => (p.refs || []).indexOf(x.ref) !== -1 || (p.modele && x.modele === p.modele));
    if (!cibles.length) throw new Error('Article introuvable.');
    const ch = p.champs || {};
    const faits = [];
    if (ch.prix !== undefined && ch.prix !== '') {
      const v = sb_num_(ch.prix); if (!(v > 0)) throw new Error('Prix de vente invalide.');
      cibles.forEach(x => P.sh.getRange(x.ligne, c.prix_vente).setValue(v)); faits.push('prix ' + v + ' €');
    }
    if (ch.prix_partenaire !== undefined) {
      const v = ch.prix_partenaire === '' ? '' : sb_num_(ch.prix_partenaire);
      if (v !== '' && !(v > 0)) throw new Error('Prix partenaire invalide.');
      cibles.forEach(x => P.sh.getRange(x.ligne, c.prix_partenaire).setValue(v)); faits.push('prix partenaire ' + (v === '' ? 'retiré' : v + ' €'));
    }
    if (ch.seuil !== undefined && ch.seuil !== '') {
      const v = Math.max(0, Math.round(sb_num_(ch.seuil)));
      cibles.forEach(x => P.sh.getRange(x.ligne, c.seuil_alerte).setValue(v)); faits.push('seuil ' + v);
    }
    if (ch.actif !== undefined) {
      cibles.forEach(x => P.sh.getRange(x.ligne, c.actif).setValue(!!ch.actif)); faits.push(ch.actif ? 'réactivé' : 'désactivé');
    }
    if (!faits.length) throw new Error('Aucune modification.');
    const nom = p.modele || cibles.map(x => x.produit).join(', ');
    logDiag('gestion', 'INFO', 'Catalogue modifié par ' + (p._par || '?') + ' : ' + nom + ' → ' + faits.join(', '));
    rafraichirSynthese_();
    return nom + ' : ' + faits.join(', ') + '. Les tablettes le verront au prochain chargement du catalogue.';
  });
}

/* ========================= CLÔTURE DE SAISON (30/06) ======================== */

/**
 * Photo du stock valorisé (coût moyen pondéré HT) → onglet 15_INVENTAIRE_AAAAMMJJ,
 * bilan des sorties hors vente de l'exercice (par enveloppe / compte) et bénéficiaires au-delà de 73 € TTC,
 * envoyés par mail à l'expert-comptable (adresse mémorisée). À faire APRÈS le comptage des 3 lieux.
 */
function ga_cloture_(p) {
  const email = String(p.email || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Indiquez l\'adresse mail de l\'expert-comptable.');
  PropertiesService.getScriptProperties().setProperty('EMAIL_COMPTABLE', email);
  const ss = SpreadsheetApp.getActive();
  const P = sb_lireProduits_();
  const jour = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyyMMdd');
  const nom = '15_INVENTAIRE_' + jour;
  const ancien = ss.getSheetByName(nom);
  if (ancien) ss.deleteSheet(ancien);
  const sh = ss.insertSheet(nom);
  const H = ['Réf', 'Produit', 'Actif', 'Dépôt', 'Grand Public', 'VIP', 'Quantité totale', 'Coût moyen HT (€)', 'Valeur HT (€)'];
  const rows = P.rows.filter(x => x.R + x.B1 + x.B2 !== 0 || x.actif).map(x => {
    const t = x.R + x.B1 + x.B2;
    return [x.ref || '—', x.produit, x.actif ? 'oui' : 'non', x.R, x.B1, x.B2, t, x.cout, Math.round(t * x.cout * 100) / 100];
  });
  const total = Math.round(rows.reduce((s, r) => s + r[8], 0) * 100) / 100;
  const qte = rows.reduce((s, r) => s + r[6], 0);
  const sansCout = rows.filter(r => r[6] > 0 && !(r[7] > 0)).map(r => r[1]);
  const negatifs = P.rows.filter(x => x.R < 0 || x.B1 < 0 || x.B2 < 0).map(x => x.produit);
  sh.getRange(1, 1).setValue('INVENTAIRE DE CLÔTURE — ' + sb_fmt_(new Date()) + ' · valorisation au coût moyen pondéré HT · établi par ' + (p._par || ''))
    .setFontWeight('bold').setFontSize(13);
  sh.getRange(3, 1, 1, H.length).setValues([H]).setFontWeight('bold').setBackground('#001E2D').setFontColor('#ffffff');
  if (rows.length) { sh.getRange(4, 1, rows.length, H.length).setValues(rows); sh.getRange(4, 8, rows.length, 2).setNumberFormat('#,##0.00 "€"'); }
  sh.getRange(5 + rows.length, 8, 1, 2).setValues([['TOTAL', total]]).setFontWeight('bold');
  sh.getRange(5 + rows.length, 9).setNumberFormat('#,##0.00 "€"');
  sh.setFrozenRows(3);

  // Sorties hors vente de l'exercice
  const hist = sb_mouvementsExercice_();
  const parEnv = {};
  hist.filter(m => m.type === 'DOTATION' || m.type === 'DEMARQUE').forEach(m => {
    const k = m.enveloppe || m.type;
    parEnv[k] = parEnv[k] || { u: 0, v: 0 };
    parEnv[k].u += m.quantite; parEnv[k].v += m.valeurHT;
  });
  const comptes = {};
  sb_enveloppes_().forEach(e => { comptes[e.nom] = e.compte; });
  const envs73 = sb_enveloppes_().filter(e => e.tva73).map(e => e.nom);
  const parBenef = {};
  hist.filter(m => m.type === 'DOTATION' && m.beneficiaire && envs73.indexOf(m.enveloppe) !== -1).forEach(m => {
    const k = sb_norm_(m.beneficiaire);
    parBenef[k] = parBenef[k] || { nom: m.beneficiaire, v: 0 };
    parBenef[k].v += m.valeurTTC;
  });
  const au73 = Object.keys(parBenef).map(k => parBenef[k]).filter(b => b.v > SB.SEUIL_TVA_CADEAUX).sort((a, b) => b.v - a.v);
  let lig = 8 + rows.length;
  sh.getRange(lig, 1).setValue('SORTIES HORS VENTE DE L\'EXERCICE (dons, cadeaux, démarque)').setFontWeight('bold'); lig++;
  const dons = Object.keys(parEnv).map(k => [k, comptes[k] || '', parEnv[k].u, Math.round(parEnv[k].v * 100) / 100]);
  sh.getRange(lig, 1, 1, 4).setValues([['Enveloppe', 'Compte', 'Quantité', 'Valeur HT (€)']]).setFontWeight('bold'); lig++;
  if (dons.length) { sh.getRange(lig, 1, dons.length, 4).setValues(dons); lig += dons.length; }
  lig++;
  sh.getRange(lig, 1).setValue('BÉNÉFICIAIRES AU-DELÀ DE ' + SB.SEUIL_TVA_CADEAUX + ' € TTC (TVA à régulariser)').setFontWeight('bold'); lig++;
  if (au73.length) sh.getRange(lig, 1, au73.length, 2).setValues(au73.map(b => [b.nom, Math.round(b.v * 100) / 100]));
  else sh.getRange(lig, 1).setValue('Aucun.');

  const eur = v => (Number(v) || 0).toFixed(2).replace('.', ',') + ' €';
  let h = '<h2 style="color:#001E2D">Boutique Spacer\'s — inventaire de clôture</h2>' +
    '<p>Établi le ' + sb_fmt_(new Date()) + ' par ' + (p._par || '') + ', après comptage physique du dépôt et des deux boutiques.</p>' +
    '<p><b>Valeur du stock final : ' + eur(total) + ' HT</b> (' + qte + ' articles, coût moyen pondéré HT).</p>' +
    '<p>Détail par article : onglet « ' + nom + ' » du classeur <a href="' + ss.getUrl() + '">' + ss.getName() + '</a>.</p>' +
    '<h3>Sorties hors vente de l\'exercice</h3>' + (dons.length ? '<ul>' + dons.map(d => '<li>' + d[0] + (d[1] ? ' (compte ' + d[1] + ')' : '') + ' : ' + d[2] + ' article(s), ' + eur(d[3]) + ' HT</li>').join('') + '</ul>' : '<p>Aucune.</p>') +
    '<h3>Bénéficiaires au-delà de ' + SB.SEUIL_TVA_CADEAUX + ' € TTC</h3>' + (au73.length ? '<ul>' + au73.map(b => '<li>' + b.nom + ' : ' + eur(b.v) + ' TTC</li>').join('') + '</ul>' : '<p>Aucun.</p>') +
    (sansCout.length ? '<p style="color:#A35400">⚠ Articles en stock sans coût d\'achat (valorisés à 0) : ' + sansCout.join(', ') + '.</p>' : '') +
    (negatifs.length ? '<p style="color:#C0262D">⚠ Stocks négatifs : ' + negatifs.join(', ') + '.</p>' : '');
  const dest = [email, Session.getEffectiveUser().getEmail()].filter((v, i, a) => v && a.indexOf(v) === i);
  let mail = 'envoyé à ' + email;
  try { MailApp.sendEmail({ to: dest.join(','), subject: 'Boutique Spacer\'s — inventaire de clôture ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy'), htmlBody: h }); }
  catch (e) { mail = 'mail NON envoyé (' + e.message + ')'; }
  logDiag('gestion', 'INFO', 'Clôture par ' + (p._par || '?') + ' : ' + total + ' € HT, ' + mail);
  return 'Clôture faite : stock final ' + eur(total) + ' HT (' + qte + ' articles), ' + dons.length + ' enveloppe(s) de sorties, ' + au73.length +
    ' bénéficiaire(s) au-delà de 73 € · ' + mail + '.' + (sansCout.length ? '\n⚠ ' + sansCout.length + ' article(s) sans coût d\'achat.' : '') + (negatifs.length ? '\n⚠ ' + negatifs.length + ' stock(s) négatif(s).' : '');
}
