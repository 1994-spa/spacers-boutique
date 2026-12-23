/**
 * Sync_EnBoutique.gs (v2, 09/11/2026) — L'onglet « En boutique » (classeur Inventaire) fait foi pour le stock GP et VIP.
 *
 * Lit « En boutique » (blocs bleus = Boutique GP, rouges = Boutique VIP) et remet stock_B1 / stock_B2
 * de 03_PRODUITS à ces valeurs. NE TOUCHE JAMAIS au dépôt (stock_R).
 * Chaque changement est tracé : AJUSTEMENT_INVENTAIRE dans 11_MOUVEMENTS_STOCK (référence EB-aaaammjj-hhmm).
 * Nécessite Ecarts_Elise.gs (fonctions ec_*) dans le même projet.
 *
 *   eb_simuler()               → montre ce qui changerait, n'écrit rien
 *   eb_appliquer()             → sauvegarde 03_PRODUITS, confirmation, puis écrit (USAGE RECOMMANDÉ : à la main)
 *   eb_installerDeclencheur()  → automatique toutes les 10 min, après avertissement et confirmation
 *   eb_retirerDeclencheur()    → arrête l'automatique
 *
 * Changements v2 :
 *  - Une case VIDE dans « En boutique » est IGNORÉE (= pas compté), elle ne met plus le stock à 0.
 *  - Garde-fou : en automatique, si plus de EB_MAX_MVTS mouvements ou un écart > EB_MAX_ECART sur une ligne,
 *    rien n'est écrit et un mail part à l'utilisateur du script. Lancer eb_appliquer à la main pour valider.
 *  - Référence de mouvement horodatée (EB-aaaammjj-hhmm) : plusieurs synchros le même jour restent distinguables.
 *  - Avertissement avant installation du déclencheur.
 *
 * ATTENTION : si une tablette vend un article et que « En boutique » n'est pas décrémenté de cette vente,
 * la synchro suivante remet l'ancien stock : la vente est « effacée » du stock CRM. Ne pas laisser l'automatique
 * actif pendant un match, ni tant qu'Élise ne décrémente pas « En boutique » après chaque match.
 */

const EB_MAX_MVTS = 15;
const EB_MAX_ECART = 20;

function eb_lire_() {
  let invId = EC.INV_ID_SECOURS;
  try { if (typeof si_idInventaire_ === 'function') invId = si_idInventaire_() || invId; } catch (e) {}
  const inv = SpreadsheetApp.openById(invId);
  const sh = ec_trouveOnglet_(inv, function (n) { return n === 'en boutique'; });
  if (!sh) throw new Error('Onglet « En boutique » introuvable dans le classeur Inventaire');
  const P = sb_lireProduits_();
  const refset = new Set(P.rows.map(function (r) { return r.ref; }));
  const m = {};
  const avert = [];
  let vides = 0;
  ec_blocs_(sh).forEach(function (b) {
    let lr = -1, loc = null;
    for (let r = b.r - 1; r >= Math.max(0, b.r - 3) && lr < 0; r--) {
      for (let c = b.c; c <= b.c + 3; c++) {
        const t = ec_norm_(b.v[r][c]);
        if (/boutique/.test(t)) { lr = r; loc = /vip/.test(t) ? 'VIP' : 'GP'; break; }
      }
    }
    if (lr < 0) { avert.push('Bloc ligne ' + (b.r + 1) + ' sans étiquette BOUTIQUE GP/VIP'); return; }
    let titre = '';
    // 23/12/2026 : un « // » ou un en-tête de colonne n'est pas un titre ; à défaut de titre au-dessus, on lit la ligne
    // de l'étiquette elle-même (« BONNETS » est à gauche de « BOUTIQUE VIP », pas au-dessus)
    const ordreLignes = [];
    for (let rr = lr - 1; rr >= Math.max(0, lr - 4); rr--) ordreLignes.push(rr);
    ordreLignes.push(lr);
    for (let k = 0; k < ordreLignes.length && !titre; k++) {
      for (let c = b.c; c >= 0; c--) {
        const x = String(b.v[ordreLignes[k]][c] || '').trim(), xn = ec_norm_(x);
        if (/[a-z]/.test(xn) && !/boutique|^total|^(caracteristique|stock|taille|notes)$/.test(xn)) { titre = x; break; }
      }
    }
    const fam = ec_famille_(titre, loc);
    if (!fam || fam.nouveau) { if (!fam) avert.push('Bloc « ' + (titre || 'sans titre') + ' » (' + loc + ') non reconnu'); return; }
    b.rows.forEach(function (row) {
      const rr = ec_ref_(fam, row.taille, refset);
      if (!rr.existe) { avert.push('Référence absente du CRM : ' + rr.ref); return; }
      if (row.v1 == null || row.v1 === '') { vides++; return; } // case vide = pas compté : on ne touche pas au stock
      if (!m[rr.ref]) m[rr.ref] = { gp: null, vip: null };
      if (loc === 'VIP') m[rr.ref].vip = (m[rr.ref].vip || 0) + row.v1; else m[rr.ref].gp = (m[rr.ref].gp || 0) + row.v1;
    });
  });
  if (vides) avert.push(vides + ' case(s) vide(s) ignorée(s) (pas de changement de stock)');
  return { m: m, avert: avert };
}

function eb_executer_(ecrire) {
  const lu = eb_lire_();
  const P = sb_lireProduits_();
  const res = { articles: 0, mvts: 0, detail: [], avert: lu.avert, maxEcart: 0, ecarts: {} };
  const ref0 = 'EB-' + Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyyMMdd-HHmm');
  Object.keys(lu.m).forEach(function (ref) {
    const x = P.rows.find(function (p) { return p.ref === ref; });
    if (!x) return;
    const cibles = { B1: lu.m[ref].gp, B2: lu.m[ref].vip };
    const part = [];
    ['B1', 'B2'].forEach(function (pt) {
      const cible = cibles[pt];
      if (cible === null || cible < 0 || Math.round(cible) !== cible) return;
      const ecart = cible - x[pt];
      if (!ecart) return;
      part.push((pt === 'B1' ? 'GP ' : 'VIP ') + x[pt] + ' → ' + cible);
      res.mvts++;
      res.ecarts[ref + '|' + pt] = ecart;
      res.maxEcart = Math.max(res.maxEcart, Math.abs(ecart));
      if (ecrire) {
        sb_set_(P, x, 'stock_' + pt, cible);
        sb_mouvement_({
          type: 'AJUSTEMENT_INVENTAIRE', ref_boutique: x.ref, produit: x.produit, point: pt, quantite: ecart,
          cout_unitaire: x.cout, valeur: Math.round(ecart * x.cout * 100) / 100,
          reference: ref0, commentaire: 'Synchro « En boutique » (Élise)'
        });
      }
    });
    if (part.length) { res.articles++; res.detail.push(ref + ' (' + x.produit + ') : ' + part.join(' ; ')); }
  });
  return res;
}

/**
 * 23/12/2026 : « En boutique » pas recompté depuis les dernières ventes ? Pour chaque article sorti (vente, retrait)
 * depuis la dernière synchro EB-…, on regarde si l'écart demandé remet EXACTEMENT ces pièces en stock.
 * lignes = 11_MOUVEMENTS_STOCK (en-têtes compris) ; ecarts = { 'REF|B1': écart }. Pur, testable.
 */
function eb_ventesNonDecomptees_(lignes, ecarts) {
  const h = (lignes[0] || []).map(function (x) { return String(x).trim(); });
  const iT = h.indexOf('type'), iR = h.indexOf('ref_boutique'), iP = h.indexOf('point'), iQ = h.indexOf('quantite'), iF = h.indexOf('reference');
  if ([iT, iR, iP, iQ, iF].some(function (i) { return i < 0; })) throw new Error('11_MOUVEMENTS_STOCK : colonnes attendues introuvables');
  let debut = 1;
  for (let i = 1; i < lignes.length; i++) if (/^EB-/.test(String(lignes[i][iF]))) debut = i + 1;
  const sorties = {};
  for (let i = debut; i < lignes.length; i++) {
    if (!/^(VENTE_COMPTOIR|RETRAIT_ADDON)$/.test(String(lignes[i][iT]))) continue;
    const k = lignes[i][iR] + '|' + lignes[i][iP];
    sorties[k] = (sorties[k] || 0) - (Number(lignes[i][iQ]) || 0);
  }
  const cles = Object.keys(sorties).filter(function (k) { return sorties[k] > 0; });
  const remis = cles.filter(function (k) { return ecarts[k] === sorties[k]; });
  return { vendus: cles.length, remis: remis, bloquer: remis.length >= 3 && remis.length >= cles.length / 2 };
}

/** Refuse la synchro quand « En boutique » remettrait en stock les ventes du dernier match. */
function eb_gardeComptage_(res) {
  const sh = SpreadsheetApp.getActive().getSheetByName('11_MOUVEMENTS_STOCK');
  if (!sh) return;
  const g = eb_ventesNonDecomptees_(sh.getDataRange().getValues(), res.ecarts || {});
  if (g.bloquer) throw new Error('REFUSÉ — « En boutique » n\'a pas été recompté depuis les dernières ventes : ' + g.remis.length + ' article(s) sur ' +
    g.vendus + ' vendus reviendraient en stock (' + g.remis.slice(0, 6).join(', ') + '…). Élise recompte d\'abord, puis eb_simuler et eb_appliquer.');
}

function eb_message_(res, titre) {
  return titre + '\n\n' + res.articles + ' article(s), ' + res.mvts + ' mouvement(s) GP/VIP. Le dépôt n\'est pas touché.' +
    (res.avert.length ? '\n\nAvertissements (' + res.avert.length + ') :\n' + res.avert.slice(0, 8).join('\n') : '') +
    '\n\nDétail :\n' + res.detail.slice(0, 20).join('\n') + (res.detail.length > 20 ? '\n… +' + (res.detail.length - 20) + ' autres' : '');
}

function eb_simuler() {
  const res = eb_executer_(false);
  const msg = eb_message_(res, 'SIMULATION — rien n\'a été modifié.');
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
  return msg;
}

function eb_appliquer() {
  sb_refusInventaire_();
  // 30/11/2026 (Clément) : tant que le fichier unique n'est pas opérationnel, « En boutique » (Inventaire 2026 2027)
  // fait de nouveau foi. eb_appliquer est réactivé (à la main uniquement, après la synchro des deux tablettes).
  cm_gardeAvantEb_();   // 25/11 : refuse si une tablette n'est pas synchronisée, si un transfert attend, ou pendant un match
  const ui = SpreadsheetApp.getUi();
  const ap = eb_executer_(false);
  if (!ap.mvts) { ui.alert('Le CRM est déjà aligné sur « En boutique » (GP et VIP).'); return; }
  eb_gardeComptage_(ap);   // 23/12 : refuse si les ventes du dernier match seraient remises en stock
  const rep = ui.alert('Aligner le stock GP/VIP du CRM sur « En boutique » ?',
    eb_message_(ap, 'Une sauvegarde de 03_PRODUITS sera créée, puis le stock sera modifié.') + '\n\nConfirmer ?', ui.ButtonSet.YES_NO);
  if (rep !== ui.Button.YES) { ui.alert('Annulé : rien n\'a été modifié.'); return; }
  const res = sb_avecVerrou_(function () {
    const P = sb_lireProduits_();
    const stamp = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyyMMdd_HHmm');
    const bak = P.sh.copyTo(SpreadsheetApp.getActive()).setName('_backup_03_' + stamp);
    bak.hideSheet();
    const r = eb_executer_(true);
    if (typeof rafraichirSynthese_ === 'function') { try { rafraichirSynthese_(); } catch (e) {} }
    r.sauvegarde = bak.getName();
    return r;
  });
  ui.alert(eb_message_(res, 'TERMINÉ. Sauvegarde : ' + res.sauvegarde + ' (onglet masqué).'));
}

/** Version sans fenêtre, pour le déclencheur automatique, avec garde-fou. */
function eb_auto_() {
  sb_refusInventaire_();
  sb_avecVerrou_(function () {
    const essai = eb_executer_(false);
    if (essai.mvts > EB_MAX_MVTS || essai.maxEcart > EB_MAX_ECART) {
      try {
        MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Synchro « En boutique » bloquée (garde-fou)',
          eb_message_(essai, 'Rien n\'a été écrit : ' + essai.mvts + ' mouvement(s), écart max ' + essai.maxEcart +
            ' (seuils ' + EB_MAX_MVTS + ' / ' + EB_MAX_ECART + '). Vérifier puis lancer eb_appliquer à la main.'));
      } catch (e) {}
      return;
    }
    if (!essai.mvts) return;
    eb_gardeComptage_(essai);
    const r = eb_executer_(true);
    if (typeof rafraichirSynthese_ === 'function') { try { rafraichirSynthese_(); } catch (e) {} }
  });
}

function eb_installerDeclencheur() {
  sb_refusInventaire_();
  const ui = SpreadsheetApp.getUi();
  const rep = ui.alert('Installer la synchro automatique ?',
    'Toutes les 10 minutes, le stock GP/VIP du CRM sera remis à la valeur de « En boutique ».\n\n' +
    'Risque : pendant un match, les ventes des tablettes seraient annulées tant que « En boutique » n\'est pas décrémenté. ' +
    'À n\'activer que si Élise tient « En boutique » à jour en continu, et à retirer (eb_retirerDeclencheur) les jours de match.\n\nInstaller ?',
    ui.ButtonSet.YES_NO);
  if (rep !== ui.Button.YES) { ui.alert('Annulé : aucun déclencheur installé.'); return; }
  eb_retirerDeclencheur();
  ScriptApp.newTrigger('eb_auto_').timeBased().everyMinutes(10).create();
  ui.alert('Synchro automatique « En boutique » → CRM installée (toutes les 10 minutes).');
}

function eb_retirerDeclencheur() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'eb_auto_') ScriptApp.deleteTrigger(t); });
}