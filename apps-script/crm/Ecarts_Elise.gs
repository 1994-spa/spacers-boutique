/**
 * Ecarts_Elise.gs — Comparatif CRM ↔ chiffres d'Élise (LECTURE SEULE)
 *
 * Lit dans le classeur « Inventaire 2026 2027 » :
 *   • « Commandés VS stock 4/11 »  → TOTAL par article/taille (colonne « 4/11 »)
 *   • « En boutique »              → stock Boutique GP et Boutique VIP (blocs bleu / rouge)
 * Déduit : DÉPÔT = TOTAL − GP − VIP
 * Compare avec 03_PRODUITS (stock_R = dépôt, stock_B1 = GP, stock_B2 = VIP)
 * et écrit le résultat dans l'onglet « 🔍 Écarts CRM ↔ Élise » du classeur CRM.
 *
 * NE MODIFIE PAS le stock. Aucun mouvement, aucun envoi.
 *
 * Utilisation : Apps Script → choisir ec_comparer → Exécuter.
 * Noms des tableaux « Commandés VS stock » : activer une fois le service avancé
 * « Google Sheets API » (Services + → Google Sheets API → Ajouter). Sinon, Élise peut écrire
 * le nom de l'article dans la cellule juste AU-DESSUS de « Caractéristique » de chaque bloc.
 */

const EC = {
  ONGLET: '🔍 Écarts CRM ↔ Élise',
  CRM_ID_SECOURS: '1mE9gSCtetFgnWEt0kA6cS2lcgJDe7oPRLDiXdGhH2EQ',
  INV_ID_SECOURS: '1b33hMr4zkgKcwByCRNKket3LpRClclxTssxs25M6xY8'
};

function ec_norm_(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[_\-]/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Texte (titre d'article) → famille CRM. loc = 'GP' | 'VIP' | null */
function ec_famille_(txt, loc) {
  const t = ec_norm_(txt);
  if (!t) return null;
  if (/maillot|sohei/.test(t)) {
    const c = /fonce/.test(t) ? 'BNU' : /clair/.test(t) ? 'BCI' : /blanc/.test(t) ? 'BLC' : null;
    if (!c) return null;
    const vip = loc ? loc === 'VIP' : /sohei|\bvip\b/.test(t);
    return { nom: 'Maillot ' + c + (vip ? ' Sohei VIP' : ' GP'), pre: (vip ? 'MAP-' : 'MAI-') + c + '-' };
  }
  // 23/12/2026 : bonnets au catalogue depuis le 25/11 (la « taille » du tableau d'Élise est la couleur)
  if (/bonnet/.test(t)) return { nom: 'Bonnet', tailles: { BLEU: 'BON-BLE-TU', BLANC: 'BON-BLC-TU' } };
  if (/chaussette/.test(t)) return { nom: 'Chaussettes', pre: 'CHA-BLC-' };
  if (/casquette/.test(t)) return { nom: 'Casquette', fixe: 'CAS-BNV-TU' };
  if (/echarpe/.test(t)) return { nom: 'Écharpe', fixe: 'ECH-TU' };
  if (/gourde/.test(t)) return { nom: 'Gourde', fixe: 'GRD-TU' };
  if (/\bsacs?\b/.test(t)) return { nom: 'Sac', fixe: 'SAC-TEAM' };
  if (/\bmugs?\b/.test(t)) return { nom: 'Mug', fixe: 'MUG-BLC-TU' };
  if (/porte/.test(t)) return { nom: 'Porte-clés', fixe: 'PCL-NAV-TU' };
  if (/sticker/.test(t)) return { nom: 'Stickers supporters', fixe: 'STK-SUP-TU' };
  if (/polo/.test(t) && /women|femme/.test(t)) return { nom: 'Polo femme', pre: 'POL-W-' };
  if (/polo/.test(t) && /\bmen\b|homme/.test(t)) return { nom: 'Polo homme', pre: 'POL-M-' };
  if (/sportif/.test(t) && /blanc/.test(t)) return { nom: 'T-shirt sportif blanc', pre: 'TSH-BLC-' };
  if (/sportif/.test(t) && /bleu/.test(t)) return { nom: 'T-shirt sportif bleu', pre: 'TSH-NAV-' };
  if (/hoodie|sweat/.test(t)) return { nom: 'Sweat zippé', pre: 'SWT-NAV-' };
  if (/free/.test(t)) return { nom: 'T-shirt Free time', pre: 'TSH-FRT-' };
  if (/nara/.test(t)) return { nom: 'T-shirt Nara', pre: 'TSH-NAR-', alt: 'TSH-NARJ-' };
  if (/\bshorts?\b/.test(t)) return { nom: 'Short', pre: 'SHO-' };
  return null;
}

function ec_taille_(t) {
  let s = String(t == null ? '' : t).toUpperCase().replace(/SIZE/g, '').replace(/\s+/g, '').replace(/\//g, '-');
  if (/^-*$/.test(s)) return '';
  return s;
}

/** famille + taille → { ref, existe } */
function ec_ref_(fam, taille, refset) {
  if (fam.fixe) return { ref: fam.fixe, existe: refset.has(fam.fixe) };
  if (fam.tailles) {
    const rt = fam.tailles[ec_norm_(taille).toUpperCase()];
    return { ref: rt || (fam.nom + ' ' + taille), existe: !!rt && refset.has(rt) };
  }
  const s = ec_taille_(taille);
  const nd = s.replace(/-/g, '');
  const sansY = nd.replace(/Y$/, '');
  const avecY = /^\d+$/.test(nd) ? nd + 'Y' : nd;
  const alt2 = nd === '2XL' ? 'XXL' : nd === 'XXL' ? '2XL' : '';
  const pres = [fam.pre].concat(fam.alt ? [fam.alt] : []);
  const cands = [];
  pres.forEach(function (p) { [nd, alt2, sansY, avecY].forEach(function (x) { if (x) cands.push(p + x); }); });
  for (let i = 0; i < cands.length; i++) if (refset.has(cands[i])) return { ref: cands[i], existe: true };
  return { ref: cands[0] || (fam.pre + s), existe: false };
}

/** Détecte les blocs « Caractéristique | Stock/Commandé | [4/11] | Taille | Notes » */
function ec_blocs_(sh) {
  const v = sh.getDataRange().getValues();
  const blocs = [];
  for (let r = 0; r < v.length; r++) {
    for (let c = 0; c < v[r].length; c++) {
      if (String(v[r][c]).trim() !== 'Caractéristique') continue;
      const h1 = ec_norm_(v[r][c + 1]), h2 = ec_norm_(v[r][c + 2]), h3 = ec_norm_(v[r][c + 3]);
      let lay = null;
      if (/^(stock|commande)/.test(h1)) { if (h2 === 'taille') lay = 'A'; else if (h3 === 'taille') lay = 'B'; }
      if (!lay) continue;
      const tc = lay === 'A' ? c + 2 : c + 3;
      const rows = [];
      for (let rr = r + 1; rr < v.length; rr++) {
        const tl = String(v[rr][tc] == null ? '' : v[rr][tc]).trim();
        const a = v[rr][c + 1], b = lay === 'B' ? v[rr][c + 2] : '';
        if (tl === '' && a === '' && b === '') break;
        if (tl === '') continue;
        const num = function (x) { return (x === '' || x == null || isNaN(Number(x))) ? null : Number(x); };
        rows.push({ taille: tl, v1: num(a), v2: num(b) });
      }
      blocs.push({ r: r, c: c, lay: lay, rows: rows, v: v });
    }
  }
  return blocs;
}

/** Noms des tableaux Google Sheets (nécessite le service avancé Sheets). */
function ec_tables_(ss, sh, avert) {
  try {
    if (typeof Sheets === 'undefined') throw new Error('service avancé « Google Sheets API » non activé');
    const res = Sheets.Spreadsheets.get(ss.getId(), { fields: 'sheets(properties(sheetId),tables(name,range))' });
    const out = [];
    (res.sheets || []).forEach(function (s) {
      if (s.properties.sheetId !== sh.getSheetId()) return;
      (s.tables || []).forEach(function (t) {
        const g = t.range || {};
        out.push({ name: t.name, r0: g.startRowIndex || 0, r1: g.endRowIndex || 0, c0: g.startColumnIndex || 0, c1: g.endColumnIndex || 0 });
      });
    });
    return out;
  } catch (e) {
    avert.push('Noms de tableaux illisibles (' + e.message + ') — active le service Sheets ou écris le nom de l\'article au-dessus de chaque bloc.');
    return [];
  }
}

function ec_trouveOnglet_(ss, pred) {
  const l = ss.getSheets();
  for (let i = 0; i < l.length; i++) if (pred(ec_norm_(l[i].getName()), l[i])) return l[i];
  return null;
}

function ec_lireCrm_(ss) {
  const sh = ec_trouveOnglet_(ss, function (n, s) { return /^03/.test(s.getName()); });
  if (!sh) throw new Error('Onglet 03_PRODUITS introuvable dans le classeur CRM');
  const v = sh.getDataRange().getValues();
  const h = v[0].map(function (x) { return String(x).trim().toLowerCase(); });
  const ix = function (n) { return h.indexOf(n); };
  const iRef = ix('ref_boutique'), iP = ix('produit'), iT = ix('taille');
  const iB1 = ix('stock_b1'), iB2 = ix('stock_b2'), iR = ix('stock_r');
  if (iRef < 0 || iB1 < 0 || iB2 < 0 || iR < 0) throw new Error('Colonnes ref_boutique / stock_B1 / stock_B2 / stock_R introuvables');
  const m = {};
  for (let r = 1; r < v.length; r++) {
    const ref = String(v[r][iRef] || '').trim();
    if (!ref) continue;
    const n = function (x) { return Number(x) || 0; };
    m[ref] = { produit: v[r][iP], taille: v[r][iT], gp: n(v[r][iB1]), vip: n(v[r][iB2]), dep: n(v[r][iR]) };
  }
  return m;
}

function ec_comparer() {
  const avert = [];
  let crmSS = SpreadsheetApp.getActiveSpreadsheet();
  if (!crmSS || !ec_trouveOnglet_(crmSS, function (n, s) { return /^03/.test(s.getName()); })) {
    crmSS = SpreadsheetApp.openById(EC.CRM_ID_SECOURS);
  }
  let invId = EC.INV_ID_SECOURS;
  try { if (typeof si_idInventaire_ === 'function') invId = si_idInventaire_() || invId; } catch (e) {}
  const inv = SpreadsheetApp.openById(invId);

  const crm = ec_lireCrm_(crmSS);
  const refset = new Set(Object.keys(crm));
  const el = {};      // ref → {total, gp, vip, vide, art, taille}
  const nonMap = [];  // blocs/lignes non reconnus
  const nouveaux = []; // articles absents du catalogue CRM
  const lus = [];
  const get = function (ref, fam, taille) {
    if (!el[ref]) el[ref] = { total: null, gp: 0, vip: 0, vide: false, aGP: false, aVIP: false, art: fam.nom, taille: taille };
    return el[ref];
  };

  // 1) TOTAL — « Commandés VS stock 4/11 »
  const shCmd = ec_trouveOnglet_(inv, function (n) { return n.indexOf('commandes vs stock') === 0; });
  if (!shCmd) throw new Error('Onglet « Commandés VS stock 4/11 » introuvable');
  const tabs = ec_tables_(inv, shCmd, avert);
  ec_blocs_(shCmd).forEach(function (b) {
    let titre = '';
    if (b.r > 0) {
      const above = String(b.v[b.r - 1][b.c] || '').trim();
      if (above && !/total/i.test(above) && above !== 'Caractéristique' && isNaN(Number(above))) titre = above;
    }
    if (!titre) {
      const ex = tabs.filter(function (x) { return x.r0 === b.r && x.c0 === b.c; })[0];
      const t = ex || tabs.filter(function (x) { return b.r >= x.r0 && b.r < x.r1 && b.c >= x.c0 && b.c < x.c1; })
        .sort(function (a, z) { return ((a.r1 - a.r0) * (a.c1 - a.c0)) - ((z.r1 - z.r0) * (z.c1 - z.c0)); })[0];
      if (t) titre = t.name;
    }
    const fam = ec_famille_(titre, null);
    lus.push(['Commandés', 'L' + (b.r + 1) + 'C' + (b.c + 1), titre || '(sans nom)', fam ? fam.nom : 'NON RECONNU', b.rows.length]);
    if (!fam) { nonMap.push('Commandés : bloc « ' + (titre || 'sans nom') + ' » (ligne ' + (b.r + 1) + ', col ' + (b.c + 1) + ') non reconnu'); return; }
    b.rows.forEach(function (row) {
      if (fam.nouveau) { nouveaux.push({ art: fam.nom, taille: row.taille, qte: row.v2 != null ? row.v2 : row.v1 }); return; }
      const rr = ec_ref_(fam, row.taille, refset);
      const e = get(rr.ref, fam, row.taille);
      if (!rr.existe) e.absentCrm = true;
      if (row.v2 == null) { e.vide = true; return; }
      e.total = (e.total || 0) + row.v2;
    });
  });

  // 2) GP / VIP — « En boutique »
  const shEb = ec_trouveOnglet_(inv, function (n) { return n === 'en boutique'; });
  if (!shEb) throw new Error('Onglet « En boutique » introuvable');
  ec_blocs_(shEb).forEach(function (b) {
    let lr = -1, loc = null;
    for (let r = b.r - 1; r >= Math.max(0, b.r - 3) && lr < 0; r--) {
      for (let c = b.c; c <= b.c + 3; c++) {
        const t = ec_norm_(b.v[r][c]);
        if (/boutique/.test(t)) { lr = r; loc = /vip/.test(t) ? 'VIP' : 'GP'; break; }
      }
    }
    if (lr < 0) { nonMap.push('En boutique : bloc ligne ' + (b.r + 1) + ' sans étiquette « BOUTIQUE GP/VIP »'); return; }
    let titre = '';
    for (let rr = lr - 1; rr >= Math.max(0, lr - 4) && !titre; rr--) {
      for (let c = b.c; c >= 0; c--) {
        const x = String(b.v[rr][c] || '').trim();
        if (x && !/boutique/.test(ec_norm_(x)) && !/^total/.test(ec_norm_(x)) && isNaN(Number(x))) { titre = x; break; }
      }
    }
    const fam = ec_famille_(titre, loc);
    lus.push(['En boutique ' + loc, 'L' + (b.r + 1) + 'C' + (b.c + 1), titre || '(sans titre)', fam ? fam.nom : 'NON RECONNU', b.rows.length]);
    if (!fam) { nonMap.push('En boutique : bloc « ' + (titre || 'sans titre') + ' » (' + loc + ', ligne ' + (b.r + 1) + ') non reconnu'); return; }
    b.rows.forEach(function (row) {
      if (fam.nouveau) return;
      const rr = ec_ref_(fam, row.taille, refset);
      const e = get(rr.ref, fam, row.taille);
      if (!rr.existe) e.absentCrm = true;
      const q = row.v1 || 0;
      if (loc === 'VIP') { e.vip += q; e.aVIP = true; } else { e.gp += q; e.aGP = true; }
    });
  });

  // 3) Comparaison
  const lignes = [];
  Object.keys(el).forEach(function (ref) {
    const e = el[ref], c = crm[ref];
    let statut, action = '';
    let dep = null;
    if (e.total == null) {
      statut = 'À vérifier'; action = e.vide ? 'Colonne « 4/11 » vide chez Élise : compter ou renseigner le total.' : 'Aucun total dans « Commandés VS stock ».';
    } else {
      dep = e.total - e.gp - e.vip;
      if (dep < 0) { statut = 'À vérifier'; action = 'GP + VIP (' + (e.gp + e.vip) + ') dépasse le total (' + e.total + ') : revoir le comptage.'; dep = null; }
    }
    if (!c) {
      statut = statut || 'À créer';
      action = (action ? action + ' ' : '') + 'Référence absente du catalogue CRM : à créer.';
      if (!statut) statut = 'À créer';
    } else if (!statut) {
      const dD = dep - c.dep, dG = e.gp - c.gp, dV = e.vip - c.vip;
      if (!dD && !dG && !dV) { statut = 'OK'; }
      else {
        statut = 'À corriger';
        const p = [];
        if (dG) p.push('GP ' + c.gp + ' → ' + e.gp);
        if (dV) p.push('VIP ' + c.vip + ' → ' + e.vip);
        if (dD) p.push('Dépôt ' + c.dep + ' → ' + dep);
        const net = (e.total) - (c.gp + c.vip + c.dep);
        action = p.join(' ; ') + (net > 0 ? '  [+' + net + ' au total : réception probable non saisie]' : net < 0 ? '  [' + net + ' au total : écart d\'inventaire / ventes]' : '  [total identique : répartition à corriger]');
      }
    }
    lignes.push({
      ref: ref, art: c ? c.produit : e.art, taille: c ? c.taille : e.taille, statut: statut,
      eTot: e.total, eGP: e.gp, eVIP: e.vip, eDep: dep,
      cDep: c ? c.dep : '', cGP: c ? c.gp : '', cVIP: c ? c.vip : '', cTot: c ? c.dep + c.gp + c.vip : '',
      action: action
    });
  });
  Object.keys(crm).forEach(function (ref) {
    if (el[ref]) return;
    const c = crm[ref], tot = c.dep + c.gp + c.vip;
    if (tot <= 0) return;
    lignes.push({ ref: ref, art: c.produit, taille: c.taille, statut: 'Absent chez Élise', eTot: '', eGP: '', eVIP: '', eDep: '',
      cDep: c.dep, cGP: c.gp, cVIP: c.vip, cTot: tot, action: 'Stock CRM non retrouvé dans les tableaux d\'Élise.' });
  });
  nouveaux.forEach(function (n) {
    lignes.push({ ref: '(à créer)', art: n.art, taille: n.taille, statut: 'À créer', eTot: n.qte, eGP: '', eVIP: '', eDep: '',
      cDep: '', cGP: '', cVIP: '', cTot: '', action: 'Nouveau produit : créer au catalogue, puis saisir la réception.' });
  });
  const ordre = { 'À vérifier': 0, 'À corriger': 1, 'À créer': 2, 'Absent chez Élise': 3, 'OK': 4 };
  lignes.sort(function (a, b) { return (ordre[a.statut] - ordre[b.statut]) || String(a.ref).localeCompare(String(b.ref)); });

  // 4) Écriture
  let out = crmSS.getSheetByName(EC.ONGLET);
  // Mémorise les « NON » déjà saisis (par référence) pour qu'ils survivent à un nouveau comparatif
  const non = {};
  if (out && out.getLastRow() > 5) {
    out.getRange(6, 1, out.getLastRow() - 5, 14).getValues().forEach(function (r) {
      const k = String(r[0]).trim();
      if (k && String(r[13]).trim().toUpperCase() === 'NON') non[k] = true;
    });
  }
  if (!out) out = crmSS.insertSheet(EC.ONGLET); else out.clear();
  const cnt = {};
  lignes.forEach(function (l) { cnt[l.statut] = (cnt[l.statut] || 0) + 1; });
  const head = ['Réf.', 'Article', 'Taille', 'Statut', 'Total Élise (4/11)', 'GP Élise', 'VIP Élise', 'Dépôt déduit', 'CRM Dépôt', 'CRM GP', 'CRM VIP', 'CRM Total', 'Action proposée', 'Appliquer ? (NON pour exclure)'];
  const data = lignes.map(function (l) { return [l.ref, l.art, l.taille, l.statut, l.eTot, l.eGP, l.eVIP, l.eDep, l.cDep, l.cGP, l.cVIP, l.cTot, l.action, non[l.ref] ? 'NON' : '']; });
  out.getRange(1, 1).setValue('Écarts CRM ↔ Élise — LECTURE SEULE, rien n\'est modifié').setFontWeight('bold').setFontSize(13);
  out.getRange(2, 1).setValue('Calculé le ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy HH:mm') +
    '  •  Dépôt déduit = Total 4/11 − GP − VIP (GP/VIP lus dans « En boutique », donc à l\'instant T ; le total est celui du 04/11).  •  ' +
    Object.keys(ordre).map(function (k) { return k + ' : ' + (cnt[k] || 0); }).join('  |  '));
  const notes = avert.concat(nonMap);
  if (notes.length) out.getRange(3, 1).setValue('⚠ ' + notes.join(' ‖ ')).setFontColor('#B45F06');
  out.getRange(5, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#1F3A5F').setFontColor('#FFFFFF');
  if (data.length) {
    out.getRange(6, 1, data.length, head.length).setValues(data);
    const col = { 'À vérifier': '#F4CCCC', 'À corriger': '#FCE5CD', 'À créer': '#D9EAD3', 'Absent chez Élise': '#EFEFEF', 'OK': '#FFFFFF' };
    out.getRange(6, 1, data.length, head.length).setBackgrounds(lignes.map(function (l) { return new Array(head.length).fill(col[l.statut]); }));
  }
  const base = 6 + data.length + 2;
  out.getRange(base, 1).setValue('Blocs lus (contrôle) : source | position | titre/nom lu | article reconnu | nb lignes').setFontWeight('bold');
  if (lus.length) out.getRange(base + 1, 1, lus.length, 5).setValues(lus).setFontColor('#666666');
  out.setFrozenRows(5);
  out.autoResizeColumns(1, head.length - 1);
  out.setColumnWidth(13, 520);
  out.setColumnWidth(14, 170);
  PropertiesService.getScriptProperties().setProperty('EC_DERNIERE', String(Date.now()));
  crmSS.setActiveSheet(out);
  SpreadsheetApp.flush();
  const msg = 'Comparatif terminé : ' + Object.keys(ordre).map(function (k) { return k + ' ' + (cnt[k] || 0); }).join(' · ') +
    (notes.length ? '\n\n⚠ ' + notes.length + ' avertissement(s) : voir la ligne 3 de l\'onglet.' : '') +
    '\n\nRien n\'a été modifié dans le stock.';
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
  return msg;
}