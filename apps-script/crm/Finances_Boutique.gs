/**
 * ============================================================================
 *  FINANCES (23/12/2026) — onglet du fichier « Boutique Spacer's — stock et ventes 2026-2027 »
 * ----------------------------------------------------------------------------
 *  VUE SEULE pour la personne qui suit les finances, refaite toutes les 10 min depuis le CRM (majFichierBoutique).
 *  Sources : 01_VENTES et 11_MOUVEMENTS_STOCK (par fb_donnees_), 03_PRODUITS, 02_ACHATS, 17_FACTURES,
 *            26b_CLOTURES_TABLETTE (par fb_clotures_), onglet COMMANDES.
 *  Règles : ventes en TTC, coûts en HT (CA / 1,20 avant toute marge) ; un article sans prix d'achat sort de la marge
 *           et s'affiche à part, jamais compté 0 ; les ventes du site et les add-ons ne sont pas dans le CA du stand ;
 *           les écarts de caisse ne se compensent pas ; une caisse non comptée n'est pas une caisse juste.
 *  Aucune écriture dans le CRM.
 * ============================================================================
 */
const FI = {
  ONGLET: 'FINANCES', OBJECTIF: 1000, NB: 11,
  LARGEURS: [345, 92, 88, 92, 98, 92, 98, 98, 98, 70, 120]
};

/** Calculs purs (testables). e = { achats, factures, clotures, commandes: [{ commande, produit, q, statut, facture }] } */
function fi_calculer_(D, e, tva) {
  const r2 = v => Math.round((Number(v) || 0) * 100) / 100, num = v => Number(v) || 0;
  const cout = {}; D.produits.forEach(x => { cout[x.ref] = x.cout; });
  const m = {}, aConfirmer = { n: 0, ca: 0 };
  let addons = 0;
  D.journal.forEach(j => {
    if (/add-on/i.test(j.type)) { addons += num(j.q); return; }
    const k = j.match || 'Hors match';
    const o = m[k] = m[k] || { match: k, d: j.d, gp: 0, vip: 0, autre: 0, caCout: 0, cout: 0, caSans: 0 };
    if (j.d && (!o.d || j.d > o.d)) o.d = j.d;
    if (/offert/i.test(j.type)) return;
    const ca = num(j.ca);
    o[j.boutique === 'GP' ? 'gp' : (j.boutique === 'VIP' ? 'vip' : 'autre')] += ca;
    if (cout[j.ref] > 0) { o.caCout += ca / (1 + tva); o.cout += num(j.q) * cout[j.ref]; } else o.caSans += ca;
    if (/confirmer/i.test(j.paiement)) { aConfirmer.n++; aConfirmer.ca += ca; }
  });
  const ligne = o => ({ match: o.match, d: o.d, gp: r2(o.gp), vip: r2(o.vip), autre: r2(o.autre), total: r2(o.gp + o.vip + o.autre), cout: r2(o.cout),
    marge: o.caCout - o.cout, taux: o.caCout ? (o.caCout - o.cout) / o.caCout : '', caSans: r2(o.caSans), caCout: o.caCout });
  const tous = Object.keys(m).map(k => ligne(m[k]));
  const matchs = tous.filter(x => x.match !== 'Hors match').sort((a, b) => (b.d || 0) - (a.d || 0));
  const hors = tous.filter(x => x.match === 'Hors match');
  const somme = (L, k) => r2(L.reduce((s, x) => s + num(x[k]), 0));

  const avecAchat = {}; e.achats.forEach(a => { const ref = String(a.ref_boutique || '').trim(); if (ref) avecAchat[ref] = true; });
  const fam = {};
  D.produits.forEach(x => {
    const q = x.R + x.B1 + x.B2, k = String(x.categorie || 'Autres');
    const o = fam[k] = fam[k] || { famille: k, R: 0, B1: 0, B2: 0, q: 0, val: 0, sansPrix: 0, sansAchat: 0 };
    o.R += x.R; o.B1 += x.B1; o.B2 += x.B2; o.q += q;
    if (x.cout > 0) { o.val += q * x.cout; if (!avecAchat[x.ref]) o.sansAchat += q * x.cout; } else o.sansPrix += q;
  });
  const stock = Object.keys(fam).map(k => { const o = fam[k]; o.val = r2(o.val); o.sansAchat = r2(o.sansAchat); return o; }).sort((a, b) => b.val - a.val);

  const cle = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const factures = e.factures.filter(f => String(f['fichier'] || '').trim()).map(f => {
    const fichier = String(f['fichier']), n = String(f['n° facture'] || '').trim(), base = fichier.replace(/\.pdf$/i, '');
    const devis = /devis/i.test(fichier), pro = /^PF\b|^PF-|pro\s?forma/i.test(fichier);
    const entre = r2(e.achats.filter(a => { const c = cle(a.reference_pennylane); return c && ((n && !devis && c.indexOf(cle(n)) !== -1) || c.indexOf(cle(base)) !== -1); })
      .reduce((s, a) => s + num(a.cout_total), 0));
    const ht = f['montant HT'] === '' || f['montant HT'] === undefined ? '' : num(f['montant HT']);
    const etat = devis ? 'Devis : ce n\'est pas une facture' : pro ? '⚠ Proforma : demander la facture définitive'
      : ht === '' ? '⚠ Montant à compléter' : entre ? (Math.abs(entre - ht) < 1 ? '✅ Facture et stock d\'accord' : '⚠ Montant différent du stock entré') : '⚠ Pas encore entrée en stock';
    return { fournisseur: String(f['fournisseur'] || ''), n: n && !devis ? n : base, date: f['date facture'], ht: ht, ttc: f['montant TTC'] === '' || f['montant TTC'] === undefined ? '' : num(f['montant TTC']), entre: entre, etat: etat };
  });
  const cdeSans = e.commandes.filter(c => !c.facture);

  const sorties = { offert: [], perdu: [] }, ajust = { q: 0, v: 0 };
  (D.mvts || []).forEach(x => {
    const d = fb_date_(x.horodatage), t = String(x.type || '').trim();
    if (d && d < FB.DEBUT_SAISON) return;
    if (t === 'AJUSTEMENT_INVENTAIRE') { ajust.q += num(x.quantite); ajust.v += num(x.valeur); return; }
    const o = { d: d, article: String(x.produit || ''), q: Math.abs(num(x.quantite)), v: Math.abs(num(x.valeur)), motif: String(x.type_dotation || (t === 'OFFERT_CAISSE' ? 'Offert en caisse' : '')), qui: String(x.beneficiaire || ''), bon: String(x.numero_bon || ''), tva: String(x.alerte_tva || '') };
    if (t === 'DOTATION' || t === 'OFFERT_CAISSE') sorties.offert.push(o); else if (t === 'DEMARQUE') sorties.perdu.push(o);
  });
  return { matchs: matchs, hors: hors, somme: somme, stock: stock, factures: factures, cdeSans: cdeSans, clotures: e.clotures, sorties: sorties,
           ajust: { q: ajust.q, v: r2(ajust.v) }, aConfirmer: { n: aConfirmer.n, ca: r2(aConfirmer.ca) }, addons: addons };
}

/** Commandes notées dans COMMANDES (pour repérer les livraisons sans facture). */
function fi_commandes_(ss) {
  const sh = typeof DY !== 'undefined' ? ss.getSheetByName(DY.T.CDE) : null;
  if (!sh) return [];
  const k = DY.CDE_DEBUT.length + DY.TAILLES.length, nbC = dy_colsCommande_().length;
  return sh.getRange(DY.CDE_HDR + 1, 1, DY.CDE_LIGNES, nbC).getValues().filter(r => String(r[3] || '').trim() && /^(✅|⛔)/.test(String(r[nbC - 1])))
    .map(r => ({ commande: String(r[0]), produit: String(r[3]), q: Number(r[k]) || 0, facture: String(r[k + 2] || '').trim(), statut: String(r[nbC - 1]) }));
}

function fi_construire_(ss, D) {
  const crm = SpreadsheetApp.getActive(), N = FI.NB;
  const F = fi_calculer_(D, { achats: fb_lireOnglet_(crm, '02_ACHATS'), factures: fb_lireOnglet_(crm, '17_FACTURES'), clotures: fb_clotures_(), commandes: fi_commandes_(ss) }, SB.TVA);
  const S = F.somme, L = [], NUIT = FB.NUIT, eur = '#,##0.00 €', ent = '0', pct = '0 %', txt = '@';
  const mets = (v, o) => { o = o || {}; const a = v.slice(0, N); while (a.length < N) a.push(''); L.push({ v: a, bg: o.bg || '#ffffff', fc: o.fc || '#111111', g: o.g || 'normal', f: o.f || null, ta: o.ta || 10, m: o.m || null }); };
  const titre = t => { mets([]); mets([t], { bg: FB.COULEUR.FIN, fc: '#ffffff', g: 'bold', ta: 12 }); };
  const tete = v => mets(v, { bg: NUIT, fc: '#ffffff', g: 'bold' });
  const aide = t => mets([t], { fc: '#555555' });
  const date = d => (d instanceof Date ? sb_fmt_(d, 'dd/MM/yyyy') : '');
  const nM = F.matchs.length, caM = S(F.matchs, 'total'), tout = F.matchs.concat(F.hors);
  const caCout = tout.reduce((s, x) => s + x.caCout, 0), marge = S(tout, 'marge');
  const val = S(F.stock, 'val'), sansAchat = S(F.stock, 'sansAchat'), sansPrix = F.stock.reduce((s, x) => s + x.sansPrix, 0);

  mets(['FINANCES DE LA BOUTIQUE — saison 2026-2027'], { g: 'bold', fc: NUIT, ta: 14 });
  mets(['Rien à écrire ici. Ventes en TTC, achats et marge en HT. Mis à jour le ' + sb_fmt_(new Date(), 'dd/MM/yyyy HH:mm') + ', toutes les 10 minutes.'], { fc: '#555555' });
  const ns = fb_texteNonSync_(D).replace(/^ · /, '');
  mets([ns], { fc: FB.ROUGE, g: 'bold' });
  tete(['L\'essentiel']);
  const cle = (a, b, f) => mets([a, b], { m: { 1: f }, g: 'bold' });
  cle('Ventes de la saison, hors site (TTC)', S(tout, 'total'), eur);
  cle('Moyenne par match (TTC), objectif ' + FI.OBJECTIF + ' €', nM ? Math.round(caM / nM * 100) / 100 : 0, eur);
  cle('Marge (HT), provisoire : factures manquantes', marge, eur);
  cle('Taux de marge', caCout ? marge / caCout : '', pct);
  cle('Valeur du stock au prix d\'achat (HT)', val, eur);

  titre('À RÉGLER');
  tete(['Quoi', 'Combien', 'Où']);
  const reg = (a, b, f, c) => mets([a, b, c], { bg: '#fde2e1', m: { 1: f } });
  F.clotures.filter(c => c.etat !== '✅ juste').forEach(c => reg((c.ecart === '' ? 'Caisse pas comptée' : 'Écart de caisse') + ' : ' + c.match.replace(/^Spacer's vs /, '').replace(/ – .*/, '') + ', ' + c.boutique + ', ' + c.type, c.ecart === '' ? c.tablette : c.ecart, eur, 'Ticket de fin du terminal, puis onglet ' + FB.T.APR));
  if (F.aConfirmer.n) reg(F.aConfirmer.n + ' ventes dont le paiement est « À confirmer »', F.aConfirmer.ca, eur, 'Demander à Élise le mode de paiement réel');
  if (sansPrix) reg('Pièces en stock sans prix d\'achat', sansPrix, ent, 'Prix sur la facture du fournisseur');
  if (sansAchat) reg('Valeur de stock sans achat enregistré', sansAchat, eur, 'Factures à retrouver');
  F.factures.filter(f => /^⚠/.test(f.etat)).forEach(f => reg('Facture ' + f.n, f.ht, eur, f.etat.replace(/^⚠ /, '')));
  if (F.cdeSans.length) reg('Pièces livrées sans n° de facture (' + F.cdeSans.length + ' lignes)', F.cdeSans.reduce((s, c) => s + c.q, 0), ent, 'Onglet COMMANDES');

  titre('1. VENTES ET MARGE PAR MATCH');
  tete(['Match', 'GP', 'VIP', 'Autre', 'Total TTC', 'Objectif', 'Écart', 'Coût HT', 'Marge HT', 'Taux', 'Sans prix d\'achat']);
  const fm = [txt, eur, eur, eur, eur, eur, eur, eur, eur, pct, eur];
  const lm = (x, obj, o) => mets([x.match.replace(/ – .*/, ''), x.gp, x.vip, x.autre || '', x.total, obj, obj === '' ? '' : Math.round((x.total - obj) * 100) / 100, x.cout, x.marge, x.taux, x.caSans || ''], Object.assign({ f: fm }, o));
  F.matchs.forEach(x => lm(x, FI.OBJECTIF, { bg: x.total >= FI.OBJECTIF ? '#e6f4ea' : '#ffffff' }));
  const tt = (nom, A) => ({ match: nom, gp: S(A, 'gp'), vip: S(A, 'vip'), autre: S(A, 'autre'), total: S(A, 'total'), cout: S(A, 'cout'), marge: S(A, 'marge'),
    taux: A.reduce((s, x) => s + x.caCout, 0) ? S(A, 'marge') / A.reduce((s, x) => s + x.caCout, 0) : '', caSans: S(A, 'caSans') });
  lm(tt('Total des ' + nM + ' matchs', F.matchs), nM * FI.OBJECTIF, { bg: '#dcebfa', g: 'bold' });
  F.hors.forEach(x => lm(x, ''));
  lm(tt('Total saison, hors site', tout), '', { bg: '#dcebfa', g: 'bold' });
  aide('« Autre » = vente facturée, hors caisse. La marge ne compte que les articles dont le prix d\'achat est connu. ' + F.addons + ' articles payés avec le billet : encaissés par Tickie, pas ici.');

  titre('2. VALEUR DU STOCK (prix d\'achat HT)');
  tete(['Famille', 'Dépôt', 'GP', 'VIP', 'Pièces', 'Valeur HT', 'Sans prix (pièces)', 'Sans achat enregistré (HT)']);
  const fs = [txt, ent, ent, ent, ent, eur, ent, eur];
  F.stock.forEach(x => mets([x.famille, x.R, x.B1, x.B2, x.q, x.val, x.sansPrix || '', x.sansAchat || ''], { f: fs }));
  mets(['Total', S(F.stock, 'R'), S(F.stock, 'B1'), S(F.stock, 'B2'), S(F.stock, 'q'), val, sansPrix, sansAchat], { f: fs, bg: '#dcebfa', g: 'bold' });

  titre('3. FACTURES D\'ACHAT (dossier Drive)');
  tete(['Fournisseur et n°', 'Date', 'HT', 'TTC', 'Entré en stock HT', 'État']);
  F.factures.forEach(f => mets([(f.fournisseur ? f.fournisseur + ' · ' : '') + f.n, date(f.date), f.ht, f.ttc, f.entre || '', f.etat], { f: [txt, txt, eur, eur, eur, txt], bg: /^⚠/.test(f.etat) ? '#fff8e1' : '#ffffff' }));
  aide('Le paiement des factures se vérifie dans Pennylane, pas ici.');

  titre('4. CAISSE');
  tete(['Match', 'Boutique', 'Paiement', 'Tablette', 'Compté', 'Écart', 'Par', 'État']);
  const cl = F.clotures.slice().reverse();
  cl.forEach(c => mets([c.match.replace(/ – .*/, ''), c.boutique, c.type, c.tablette, c.compte, c.ecart, c.par, c.etat], { f: [txt, txt, txt, eur, eur, eur, txt, txt], bg: c.etat === '✅ juste' ? '#ffffff' : '#fde2e1' }));
  const sansCl = F.matchs.filter(x => !F.clotures.some(c => c.match === x.match)).map(x => x.match.replace(/^Spacer's vs /, ''));
  aide(sansCl.length ? 'Matchs sans comptage enregistré sur la tablette : ' + sansCl.join(', ') + '.' : 'Tous les matchs ont un comptage.');

  titre('5. CADEAUX, CASSE ET CORRECTIONS DE STOCK');
  tete(['Article', 'Date', 'Pièces', 'Valeur HT', 'Bon n°', 'Pourquoi', '', 'Pour qui', '', 'TVA']);
  const so = (o, bg) => mets([o.article, date(o.d), o.q, o.v, o.bon, o.motif, '', o.qui, '', o.tva === 'OUI' ? '⚠ à voir' : ''], { f: [txt, txt, ent, eur, txt, txt, txt, txt, txt, txt], bg: bg });
  F.sorties.offert.forEach(o => so(o, '#ffffff')); F.sorties.perdu.forEach(o => so(o, '#fff8e1'));
  if (!F.sorties.offert.length && !F.sorties.perdu.length) aide('Aucun cadeau ni casse noté.');
  mets(['Corrections de comptage (solde de la saison)', '', F.ajust.q, F.ajust.v], { f: [txt, txt, ent, eur], g: 'bold' });
  aide((F.sorties.perdu.length ? '' : 'Aucune casse notée : cela ne prouve pas qu\'il n\'y en a pas eu. ') + 'Les corrections mêlent stock de test, ancienne saison et vrais écarts.');

  const sh = ss.getSheetByName(FI.ONGLET) || ss.insertSheet(FI.ONGLET), n = L.length;
  sh.clear();
  const rg = sh.getRange(1, 1, n, N);
  rg.setNumberFormats(L.map(l => l.v.map((x, i) => (l.m && l.m[i]) || (l.f && l.f[i]) || txt)));
  rg.setValues(L.map(l => l.v));
  rg.setFontFamily('Arial').setBackgrounds(L.map(l => new Array(N).fill(l.bg))).setFontColors(L.map(l => new Array(N).fill(l.fc)))
    .setFontWeights(L.map(l => new Array(N).fill(l.g))).setFontSizes(L.map(l => new Array(N).fill(l.ta)))
    .setHorizontalAlignments(L.map(l => l.v.map((x, i) => (i && typeof x === 'number' ? 'right' : 'left'))));
  FI.LARGEURS.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setHiddenGridlines(true); sh.setFrozenRows(1);
  fb_protegerAvertissement_(sh, 'fi_vue', rg);
  return F;
}
