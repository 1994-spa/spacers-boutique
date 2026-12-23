/**
 * ============================================================================
 *  Journal_Ventes_Inventaire.gs — 02/12/2026
 * ----------------------------------------------------------------------------
 *  Recopie dans l'onglet « Journal ventes » du classeur « Inventaire 2026 2027 »
 *  (tableau « Général », colonnes V à AE) :
 *    • les ventes caisse des tablettes (21_LIGNES_LIVE) ;
 *    • les remises d'add-ons payés en ligne (17b_REMISES), sans prix.
 *  et met à jour « Suivi ventes par match » (colonne AH) depuis 01_VENTES.
 *
 *  NE DÉCOMPTE PAS « En boutique » ni « Stock Total » : le stock des boutiques
 *  est recalé par le comptage d'Élise puis eb_simuler / eb_appliquer (24/11).
 *  Colonne « Stock MAJ » = JV.MARQUE : majInventaire ne relit jamais ces lignes
 *  (Info commence par 🔄 et la marque n'est pas « — non décompté »).
 *
 *  Anti-doublon : clés notées dans l'onglet masqué « 🔄 MAJ auto (CRM) », mêmes
 *  clés que majInventaire (une vente déjà tracée n'est jamais réécrite).
 *
 *  Utilise les fonctions de Inventaire (fichier INVENTAIRE BOUTIQUE) :
 *  invSS_, invMeta_, invMouvements_, invFamille_, invTailleAffichee_,
 *  invCreerJournal_, invNorm_, INV, INV_JOURNAL_COLS.
 *
 *  ▶ jvSimuler()   : liste ce qui serait écrit, n'écrit rien.
 *  ▶ jvAppliquer() : écrit (aussi lancé toutes les 15 min par jvInstaller).
 *  ▶ jvInstaller() : pose le déclencheur toutes les 15 min.
 * ============================================================================
 */

const JV = {
  TABLE: 'Général',
  COL0: 22,                         // V
  NB: 10,                           // V..AE
  COL_SUIVI: 34,                    // AH
  DEPUIS: new Date(2026, 10, 26),   // 26/11/2026 : majInventaire n'a plus rien tracé après le 25/11
  SUIVI_DEPUIS: new Date(2026, 10, 8),  // Suivi tenu à la main par Élise jusqu'au Plessis (07/11)
  MARQUE: '↺ Journal seul — stock recalé par le comptage d\'Élise',
  STATUT_TRACE: 'Journal seul (non décompté)',
  SOURCES_HORS_STAND: ['site', 'tickie', 'web', 'en ligne'],
};

function jvSimuler() { const r = jv_(true); Logger.log(r); return r; }
function jvAppliquer() { const r = jv_(false); Logger.log(r); return r; }

function jvInstaller() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'jvAppliquer') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('jvAppliquer').timeBased().everyMinutes(15).create();
  return 'Déclencheur jvAppliquer posé (toutes les 15 min).';
}

function jv_(simuler) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return 'Journal : mise à jour déjà en cours.';
  try {
    const ss = invSS_();
    const sh = ss.getSheetByName(INV.JOURNAL_VENTES);
    if (!sh) return 'Journal : onglet « ' + INV.JOURNAL_VENTES + ' » introuvable.';
    const log = ss.getSheetByName(INV.JOURNAL) || (simuler ? null : invCreerJournal_(ss));

    // 1. Ventes à recopier (non tracées, depuis JV.DEPUIS, sans les transferts)
    const deja = {};
    if (log && log.getLastRow() > 1) {
      log.getRange(2, 1, log.getLastRow() - 1, 1).getValues().forEach(function (r) { deja[String(r[0])] = 1; });
    }
    const items = invMouvements_().filter(function (m) {
      return !m.transfert && !deja[m.cle] && m.ts && m.ts >= JV.DEPUIS;
    }).sort(function (a, b) { return a.ts - b.ts; });

    // 2. Place dans le tableau « Général »
    const meta = invMeta_(ss);
    const feuille = (meta.sheets || []).filter(function (x) { return x.properties.title === INV.JOURNAL_VENTES; })[0];
    const table = ((feuille && feuille.tables) || []).filter(function (t) { return t.name === JV.TABLE; })[0];
    if (!table) return 'Journal : tableau « ' + JV.TABLE + ' » introuvable dans « ' + INV.JOURNAL_VENTES + ' ».';
    const debut = (table.range.startRowIndex || 0) + 2;          // 1re ligne de données
    let fin = table.range.endRowIndex;                            // dernière ligne du tableau (1-based)
    const articles = sh.getRange(debut, JV.COL0 + 1, fin - debut + 1, 1).getValues();
    let derniere = debut - 1;
    articles.forEach(function (r, i) { if (String(r[0]).trim()) derniere = debut + i; });
    const libres = fin - derniere;

    const lignes = items.map(function (m) {
      const fam = invFamille_(m.produit + ' ' + (m.ref || ''));
      const partenaire = /partenaire/i.test(m.produit);
      const article = partenaire ? 'Maillot partenaire' : (fam ? fam.nom : String(m.produit).replace(/\s+-\s+[^-]+$/, ''));
      let couleur = /bonnet/i.test(m.produit) ? (String(m.produit).split(' - ')[1] || '') : '';
      if (partenaire) couleur = /blanc/i.test(m.produit) ? 'Blanc' : (/ciel|clair/i.test(m.produit) ? 'Bleu clair' : 'Bleu foncé');
      let taille = /bonnet/i.test(m.produit) ? '' : invTailleAffichee_(m.taille);
      if (/^\d{4}$/.test(String(taille))) taille = String(taille).slice(0, 2) + '-' + String(taille).slice(2);   // 3942 → 39-42
      const web = m.origine === 'Retrait web';
      return [
        Utilities.formatDate(m.ts, 'Europe/Paris', 'dd/MM/yy'),
        article,
        couleur,
        taille,
        '',
        m.qte,
        web ? '' : m.prix,
        m.stand || 'GP',
        JV.MARQUE,
        INV.PREFIXE_AUTO + ' ' + (web ? 'Retrait add-on payé en ligne' :
          'Caisse ' + Utilities.formatDate(m.ts, 'Europe/Paris', 'HH:mm') + (m.mode ? ' · ' + m.mode : '')),
      ];
    });

    // 3. Suivi ventes par match (AH), depuis 01_VENTES
    const suivi = jvSuivi_(sh);

    const total = lignes.reduce(function (s, l) { return s + (typeof l[6] === 'number' ? l[6] : 0); }, 0);
    const resume = 'Journal : ' + lignes.length + ' ligne(s) à ajouter (' + jvEur_(total) + ') à partir de la ligne ' +
      (derniere + 1) + ' (' + libres + ' ligne(s) libre(s) dans « ' + JV.TABLE + ' »)' +
      (suivi.ajouts.length ? ' ; Suivi : ' + suivi.ajouts.join(' | ') : ' ; Suivi : à jour') + '.';

    if (simuler) {
      return resume + '\n' + lignes.map(function (l) { return l.join(' ; '); }).join('\n');
    }
    if (!lignes.length && !suivi.ajouts.length) return 'Journal : rien de nouveau.';

    if (lignes.length) {
      if (lignes.length > libres) {
        sh.insertRowsBefore(fin, lignes.length - libres);       // à l'intérieur du tableau : il s'agrandit
        fin += lignes.length - libres;
      }
      sh.getRange(derniere + 1, JV.COL0, lignes.length, JV.NB).setValues(lignes);
      sh.getRange(derniere + 1, JV.COL0 + 6, lignes.length, 1).setNumberFormat('#,##0.00 "€"');
      const maintenant = new Date();
      const traces = items.map(function (m) {
        return [m.cle, maintenant, m.ts, m.origine, m.match || '', m.stand || '', m.produit, m.taille || 'TU', m.qte,
          '', '', '', '', JV.STATUT_TRACE];
      });
      log.getRange(log.getLastRow() + 1, 1, traces.length, INV_JOURNAL_COLS.length).setValues(traces);
    }
    if (suivi.ajouts.length) {
      sh.getRange(suivi.ligne, JV.COL_SUIVI, suivi.ajouts.length, 1).setValues(suivi.ajouts.map(function (a) { return [a]; }));
    }
    return resume.replace('à ajouter', 'ajoutée(s)');
  } finally {
    lock.releaseLock();
  }
}

// « Match 28/11 Toulouse Paris : 385,65€ » pour chaque match de 01_VENTES pas encore listé en AH.
function jvSuivi_(sh) {
  const crm = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById('1mE9gSCtetFgnWEt0kA6cS2lcgJDe7oPRLDiXdGhH2EQ');
  const v = crm.getSheetByName('01_VENTES').getDataRange().getValues();
  const h = {};
  v[0].forEach(function (x, i) { h[invNorm_(x)] = i; });
  const parMatch = {};
  v.slice(1).forEach(function (r) {
    const match = String(r[h['match_associe']] || '');
    const src = invNorm_(r[h['source']]);
    const d = r[h['date']];
    if (!/ vs /i.test(match) || !(d instanceof Date) || d < JV.SUIVI_DEPUIS) return;
    if (JV.SOURCES_HORS_STAND.indexOf(src) >= 0) return;
    const m = parMatch[match] || (parMatch[match] = { date: d, ca: 0 });
    if (d < m.date) m.date = d;
    m.ca += Number(r[h['ca']]) || 0;
  });
  const col = sh.getRange(1, JV.COL_SUIVI, sh.getMaxRows(), 1).getValues().map(function (r) { return String(r[0]); });
  let derniere = 0;
  col.forEach(function (x, i) { if (x.trim()) derniere = i + 1; });
  const ajouts = [];
  Object.keys(parMatch).sort(function (a, b) { return parMatch[a].date - parMatch[b].date; }).forEach(function (match) {
    const m = parMatch[match];
    const jj = Utilities.formatDate(m.date, 'Europe/Paris', 'dd/MM');
    if (col.some(function (x) { return x.indexOf(jj) >= 0; })) return;
    const adv = match.replace(/^.*\bvs\s+/i, '').trim();
    ajouts.push('Match ' + jj + ' Toulouse ' + adv + ' : ' + jvEur_(m.ca).replace(' €', '€'));
  });
  return { ligne: derniere + 1, ajouts: ajouts };
}

function jvEur_(n) {
  return (Math.round(n * 100) / 100).toFixed(2).replace('.', ',') + ' €';
}
