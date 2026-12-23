/**
 * Recalage_Elise.gs — Recale le stock du CRM sur les chiffres d'Élise (04/11)
 *
 * Source : l'onglet « 🔍 Écarts CRM ↔ Élise » produit par ec_comparer() (Ecarts_Elise.gs).
 * Ne traite que les lignes au statut « À corriger ». Pour exclure une ligne, écrire NON dans
 * la colonne N « Appliquer ? » de cette ligne. Les lignes « À vérifier » et « À créer » ne sont jamais touchées.
 *
 * Étapes :
 *   1. ec_comparer()      → met à jour l'onglet des écarts (lecture seule)
 *   2. rc_simuler()       → affiche ce qui serait fait, sans rien écrire
 *   3. rc_appliquer()     → sauvegarde 03_PRODUITS, demande confirmation, puis écrit
 *
 * Pour chaque écart : stock_R / stock_B1 / stock_B2 remis à la valeur d'Élise, avec une ligne
 * AJUSTEMENT_INVENTAIRE dans 11_MOUVEMENTS_STOCK (commentaire « Recalage sur comptage Élise du 04/11 »),
 * valorisée au coût actuel de l'article. Relancer la fonction ne fait rien (écart nul la 2e fois).
 * Sécurités : comparatif de moins de 3 h ; si le stock CRM d'une ligne a bougé depuis le comparatif,
 * la ligne est ignorée (relancer ec_comparer).
 */

const RC = {
  AGE_MAX_MIN: 180,
  COMMENTAIRE: 'Recalage sur comptage Élise du 04/11',
  COL_APPLIQUER: 14
};

function rc_lignes_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(EC.ONGLET);
  if (!sh) throw new Error('Lancer d\'abord ec_comparer() : onglet « ' + EC.ONGLET + ' » absent.');
  const t = Number(PropertiesService.getScriptProperties().getProperty('EC_DERNIERE') || 0);
  if (!t || (Date.now() - t) > RC.AGE_MAX_MIN * 60000) throw new Error('Comparatif trop ancien (plus de 3 h) : relancer ec_comparer() avant de continuer.');
  const n = sh.getLastRow() - 5;
  if (n < 1) return [];
  const v = sh.getRange(6, 1, n, RC.COL_APPLIQUER).getValues();
  const out = [];
  for (let i = 0; i < v.length; i++) {
    const r = v[i];
    if (String(r[0]).trim() === '') break;               // fin du tableau (avant « Blocs lus »)
    if (r[3] !== 'À corriger') continue;
    if (String(r[RC.COL_APPLIQUER - 1]).trim().toUpperCase() === 'NON') continue;
    out.push({ ref: String(r[0]).trim(), gp: Number(r[5]), vip: Number(r[6]), dep: Number(r[7]),
               cR: Number(r[8]), cGP: Number(r[9]), cVIP: Number(r[10]) });
  }
  return out;
}

function rc_executer_(ecrire) {
  const lignes = rc_lignes_();
  const P = sb_lireProduits_();
  const res = { lignes: 0, mvts: 0, ignorees: [], detail: [] };
  const NOM = { R: 'Dépôt', B1: 'GP', B2: 'VIP' };
  lignes.forEach(function (l) {
    const x = P.rows.find(function (p) { return p.ref === l.ref; });
    if (!x) { res.ignorees.push(l.ref + ' : référence inconnue du CRM'); return; }
    const cible = { R: l.dep, B1: l.gp, B2: l.vip };
    if (['R', 'B1', 'B2'].some(function (k) { return !isFinite(cible[k]) || cible[k] < 0 || Math.round(cible[k]) !== cible[k]; })) {
      res.ignorees.push(l.ref + ' : valeurs cibles invalides'); return;
    }
    if (x.R !== l.cR || x.B1 !== l.cGP || x.B2 !== l.cVIP) {
      res.ignorees.push(l.ref + ' : le stock CRM a changé depuis le comparatif (relancer ec_comparer)'); return;
    }
    const part = [];
    ['R', 'B1', 'B2'].forEach(function (pt) {
      const ecart = cible[pt] - x[pt];
      if (!ecart) return;
      part.push(NOM[pt] + ' ' + x[pt] + ' → ' + cible[pt]);
      res.mvts++;
      if (ecrire) {
        sb_set_(P, x, 'stock_' + pt, cible[pt]);
        sb_mouvement_({
          type: 'AJUSTEMENT_INVENTAIRE', ref_boutique: x.ref, produit: x.produit, point: pt, quantite: ecart,
          cout_unitaire: x.cout, valeur: Math.round(ecart * x.cout * 100) / 100,
          reference: 'RC-0411', commentaire: RC.COMMENTAIRE
        });
      }
    });
    if (part.length) { res.lignes++; res.detail.push(l.ref + ' (' + x.produit + ') : ' + part.join(' ; ')); }
  });
  return res;
}

function rc_message_(res, titre) {
  return titre + '\n\n' + res.lignes + ' article(s) concerné(s), ' + res.mvts + ' mouvement(s) d\'ajustement.' +
    (res.ignorees.length ? '\n\nIgnorées (' + res.ignorees.length + ') :\n' + res.ignorees.slice(0, 15).join('\n') : '') +
    '\n\nDétail (début) :\n' + res.detail.slice(0, 12).join('\n') + (res.detail.length > 12 ? '\n… +' + (res.detail.length - 12) + ' autres' : '');
}

/** Simulation : n'écrit rien. */
function rc_simuler() {
  const res = rc_executer_(false);
  const msg = rc_message_(res, 'SIMULATION — rien n\'a été modifié.');
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
  return msg;
}

/** Application réelle, après sauvegarde et confirmation. */
function rc_appliquer() {
  sb_refusInventaire_();
  const ui = SpreadsheetApp.getUi();
  const apercu = rc_executer_(false);
  if (!apercu.mvts) { ui.alert('Rien à recaler.' + (apercu.ignorees.length ? '\n\nIgnorées :\n' + apercu.ignorees.join('\n') : '')); return; }
  const rep = ui.alert('Recaler le stock du CRM ?',
    rc_message_(apercu, 'Une sauvegarde de 03_PRODUITS sera créée, puis le stock sera modifié.') + '\n\nConfirmer ?', ui.ButtonSet.YES_NO);
  if (rep !== ui.Button.YES) { ui.alert('Annulé : rien n\'a été modifié.'); return; }
  const res = sb_avecVerrou_(function () {
    const P = sb_lireProduits_();
    const stamp = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyyMMdd_HHmm');
    const bak = P.sh.copyTo(SpreadsheetApp.getActive()).setName('_backup_03_' + stamp);
    bak.hideSheet();
    const r = rc_executer_(true);
    if (typeof rafraichirSynthese_ === 'function') { try { rafraichirSynthese_(); } catch (e) {} }
    r.sauvegarde = bak.getName();
    return r;
  });
  ui.alert(rc_message_(res, 'TERMINÉ. Sauvegarde : ' + res.sauvegarde + ' (onglet masqué).'));
}