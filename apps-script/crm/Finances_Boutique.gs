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
  D.journal.forEach(j => {
    const k = j.match || 'Hors match';
    if (/add-on/i.test(j.type)) return;   // payé avec le billet : compté plus bas, depuis les remises
    const o = m[k] = m[k] || { match: k, d: j.d, gp: 0, vip: 0, autre: 0, caCout: 0, cout: 0, caSans: 0, cb: 0, esp: 0, div: 0, fact: 0, addons: 0 };
    if (j.d && (!o.d || j.d > o.d)) o.d = j.d;
    if (/offert/i.test(j.type)) return;
    const ca = num(j.ca);
    o[j.boutique === 'GP' ? 'gp' : (j.boutique === 'VIP' ? 'vip' : 'autre')] += ca;
    if (cout[j.ref] > 0) { o.caCout += ca / (1 + tva); o.cout += num(j.q) * cout[j.ref]; } else o.caSans += ca;
    if (/^cb|carte/i.test(j.paiement)) o.cb += ca; else if (/esp/i.test(j.paiement)) o.esp += ca; else if (/confirmer/i.test(j.paiement)) o.div += ca; else o.fact += ca;
    if (/confirmer/i.test(j.paiement)) { aConfirmer.n++; aConfirmer.ca += ca; }
  });
  const ligne = o => ({ match: o.match, d: o.d, gp: r2(o.gp), vip: r2(o.vip), autre: r2(o.autre), total: r2(o.gp + o.vip + o.autre), cout: r2(o.cout),
    marge: o.caCout - o.cout, taux: o.caCout ? (o.caCout - o.cout) / o.caCout : '', caSans: r2(o.caSans), caCout: o.caCout, cb: r2(o.cb), esp: r2(o.esp), div: r2(o.div), fact: r2(o.fact), addons: o.addons });
  // Payés avec le billet : au match du billet, même remis plus tard ; billet d'un autre match (France Avenir) : « Hors match »
  const jour = d => d ? d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate() : '', billets = D.billets || [];
  billets.forEach(b => {
    const x = (D.matchs || []).find(y => y.d && b.d && jour(y.d) === jour(b.d)), k = x && m[x.match] ? x.match : 'Hors match';
    const o = m[k] = m[k] || { match: k, d: b.d, gp: 0, vip: 0, autre: 0, caCout: 0, cout: 0, caSans: 0, cb: 0, esp: 0, div: 0, fact: 0, addons: 0 };
    o.addons += num(b.q);
  });
  const tous = Object.keys(m).map(k => ligne(m[k]));
  const matchs = tous.filter(x => x.match !== 'Hors match').sort((a, b) => (b.d || 0) - (a.d || 0));
  const hors = tous.filter(x => x.match === 'Hors match');
  const somme = (L, k) => r2(L.reduce((s, x) => s + num(x[k]), 0));

  // pièces justifiées par un achat : on compare, référence par référence, ce qui a été acheté à ce qui est en stock ou sorti
  const achete = {}, sorti = {};
  e.achats.forEach(a => { const ref = String(a.ref_boutique || '').trim(); if (ref) achete[ref] = (achete[ref] || 0) + num(a.quantite); });
  (D.mvts || []).forEach(x => {
    if (!/^(RETRAIT_ADDON|DOTATION|DEMARQUE)/.test(String(x.type || '')) || (fb_date_(x.horodatage) || FB.DEBUT_SAISON) < FB.DEBUT_SAISON) return;
    const ref = String(x.ref_boutique || '').trim(); sorti[ref] = (sorti[ref] || 0) - num(x.quantite);
  });
  // ventes : lues dans le journal, car celles notées à la main n'ont pas de mouvement de stock
  D.journal.forEach(j => { if (j.ref && !/add-on|cadeau/i.test(j.type)) sorti[j.ref] = (sorti[j.ref] || 0) + num(j.q); });
  const fam = {};
  D.produits.forEach(x => {
    const q = x.R + x.B1 + x.B2, k = String(x.categorie || 'Autres');
    const o = fam[k] = fam[k] || { famille: k, R: 0, B1: 0, B2: 0, q: 0, val: 0, sansPrix: 0, sansAchat: 0 };
    o.R += x.R; o.B1 += x.B1; o.B2 += x.B2; o.q += q;
    if (x.cout > 0) { o.val += q * x.cout; o.sansAchat += Math.min(q, Math.max(0, q + (sorti[x.ref] || 0) - (achete[x.ref] || 0))) * x.cout; } else o.sansPrix += q;
  });
  const stock = Object.keys(fam).map(k => { const o = fam[k]; o.val = r2(o.val); o.sansAchat = r2(o.sansAchat); return o; }).sort((a, b) => b.val - a.val);

  const cle = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const parRef = {}; e.achats.forEach(a => { const k = String(a.reference_pennylane || '').trim(); if (k) parRef[k] = (parRef[k] || 0) + num(a.cout_total); });
  const jumelle = ht => Object.keys(parRef).find(k => /pf-|pro\s?-?forma/i.test(k) && Math.abs(parRef[k] - ht) < 1) || '';
  const definitive = ht => e.factures.find(f => !/^PF\b|^PF-|pro\s?forma|devis/i.test(String(f['fichier'] || '')) && num(f['montant HT']) && Math.abs(num(f['montant HT']) - ht) < 1);
  const proformas = Object.keys(parRef).filter(k => /pf-|pro\s?-?forma/i.test(k) && !definitive(parRef[k]));
  const proches = ht => proformas.filter(k => ht > parRef[k] * 0.8 && ht < parRef[k] * 1.3);   // port ou remise : total un peu différent
  const factures = e.factures.filter(f => String(f['fichier'] || '').trim()).map(f => {
    const fichier = String(f['fichier']), n = String(f['n° facture'] || '').trim(), base = fichier.replace(/\.pdf$/i, '');
    const devis = /devis/i.test(fichier), pro = /^PF\b|^PF-|pro\s?forma/i.test(fichier);
    const entre = r2(e.achats.filter(a => { const c = cle(a.reference_pennylane); return c && ((n && !devis && c.indexOf(cle(n)) !== -1) || c.indexOf(cle(base)) !== -1); })
      .reduce((s, a) => s + num(a.cout_total), 0));
    const ht = f['montant HT'] === '' || f['montant HT'] === undefined ? '' : num(f['montant HT']);
    const etat = devis ? 'Devis : ce n\'est pas une facture' : pro ? (definitive(ht) ? 'Remplacée par ' + (definitive(ht)['n° facture'] || definitive(ht)['fichier']) : '⚠ Proforma : demander la facture définitive')
      : ht === '' ? '⚠ Montant à compléter' : entre ? (Math.abs(entre - ht) < 1 ? '✅ Facture et achats d\'accord' : '⚠ Montant différent des achats notés (' + fb_eur_(entre) + ')')
      : jumelle(ht) ? '✅ Facture définitive de ' + jumelle(ht) + ', achat déjà noté'
      : '⚠ Pas encore notée dans COMMANDES' + (proches(ht).length ? ' (si elle remplace ' + proches(ht).join(' ou ') + ' : ne pas l\'entrer, prévenir Clément)' : '');
    return { fournisseur: String(f['fournisseur'] || ''), n: n && !devis ? n : base, date: f['date facture'], ech: f['échéance'], ht: ht, ttc: f['montant TTC'] === '' || f['montant TTC'] === undefined ? '' : num(f['montant TTC']), entre: entre, etat: etat };
  });
  const cdeSans = e.commandes.filter(c => /^(🧾|⛔|✅ Déjà)/.test(c.statut));
  const connues = e.factures.map(f => cle(f['n° facture'])).concat(e.factures.map(f => cle(String(f['fichier'] || '').replace(/\.pdf$/i, '')))).filter(String);
  const absentes = Object.keys(parRef).filter(k => !connues.some(c => cle(k).indexOf(c) !== -1));

  const nonSorties = D.nonSorties || {};   // calculé dans fb_calculer (bloque aussi le comptage)

  const sorties = { offert: [], perdu: [] }, ajust = {}, sansValeur = [];
  (D.mvts || []).forEach(x => {
    const d = fb_date_(x.horodatage), t = String(x.type || '').trim();
    if (d && d < FB.DEBUT_SAISON) return;
    if (t === 'AJUSTEMENT_INVENTAIRE') {
      const c = String(x.commentaire || ''), k = /stock de test/i.test(c) ? 'Stock de test retiré' : /saison 2025-2026|ancienne saison/i.test(c) ? 'Stock de la saison 2025-2026 retiré'
        : /reclass/i.test(c) ? 'Maillots reclassés en « partenaire »' : /création/i.test(c) ? 'Création d\'articles au catalogue' : num(x.quantite) > 0 ? 'Pièces trouvées en plus en comptant' : 'Pièces manquantes en comptant';
      const o = ajust[k] = ajust[k] || { motif: k, q: 0, v: 0 }; o.q += num(x.quantite); o.v += num(x.valeur); return;
    }
    const o = { d: d, article: fi_nom_(x.produit), q: Math.abs(num(x.quantite)), v: Math.abs(num(x.valeur)), motif: String(x.type_dotation || (t === 'OFFERT_CAISSE' ? 'Offert en caisse' : '')), qui: String(x.beneficiaire || ''), bon: String(x.numero_bon || ''), tva: String(x.alerte_tva || ''),
      ttc: Math.abs(num(x.valeur_TTC)) || Math.abs(num(x.valeur)) * (1 + tva), compte: String(x.compte_pennylane || '').replace(/\.0$/, '') };
    if (t === 'RETRAIT_ADDON' && /demi-abonnement/i.test(o.motif)) { sorties.offert.push(o); return; }   // écharpe offerte : un cadeau, pas une vente Tickie
    if (/^(DOTATION|DEMARQUE)$/.test(t) && !o.v) sansValeur.push(o);
    if (t === 'DOTATION' || t === 'OFFERT_CAISSE') sorties.offert.push(o); else if (t === 'DEMARQUE') sorties.perdu.push(o);
  });
  let addonsCout = 0, addonsQ = 0;
  (D.mvts || []).forEach(x => { const d = fb_date_(x.horodatage); if (/^RETRAIT_ADDON/.test(String(x.type || '')) && !/demi-abonnement/i.test(String(x.type_dotation || '')) && !(d && d < FB.DEBUT_SAISON)) { addonsCout -= num(x.valeur); addonsQ -= num(x.quantite); } });
  return { addonsCout: r2(addonsCout), addonsQ: addonsQ, matchs: matchs, hors: hors, somme: somme, stock: stock, factures: factures, cdeSans: cdeSans, clotures: e.clotures, sorties: sorties,
           ajust: Object.keys(ajust).map(k => ajust[k]), sansValeur: sansValeur, absentes: absentes, nonSorties: nonSorties, aConfirmer: { n: aConfirmer.n, ca: r2(aConfirmer.ca) }, addons: billets.reduce((s, b) => s + num(b.q), 0), site: D.site || { ca: 0, q: 0 } };
}

/** Même nom d'article que dans les autres onglets (« Maillot Bleu Ciel - XL » → « Maillot Libéro Ciel - XL »). */
function fi_nom_(n) { const m = /^(.*?)(\s*-\s*[^-]+)$/.exec(String(n || '')); return m ? fb_nom_(m[1].trim()) + m[2] : fb_nom_(String(n || '')); }

/** Commandes notées dans COMMANDES (pour repérer les livraisons sans facture). */
function fi_commandes_(ss) {
  const sh = typeof DY !== 'undefined' ? ss.getSheetByName(DY.T.CDE) : null;
  if (!sh) return [];
  const k = DY.CDE_DEBUT.length + DY.TAILLES.length, nbC = dy_colsCommande_().length;
  return sh.getRange(DY.CDE_HDR + 1, 1, DY.CDE_LIGNES, nbC).getValues().filter(r => String(r[3] || '').trim() && /^(✅|⛔|🧾)/.test(String(r[nbC - 1])))
    .map(r => ({ commande: String(r[0]), produit: String(r[3]), q: Number(r[k]) || 0, facture: String(r[k + 2] || '').trim(), statut: String(r[nbC - 1]) }));
}

function fi_construire_(ss, D) {
  const crm = SpreadsheetApp.getActive(), N = FI.NB;
  const F = fi_calculer_(D, { achats: fb_lireOnglet_(crm, '02_ACHATS'), factures: fb_lireOnglet_(crm, '17_FACTURES'), clotures: fb_clotures_(D.matchs), commandes: fi_commandes_(ss) }, SB.TVA);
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
  F.clotures.filter(c => FB_A_REGLER_.test(c.etat)).forEach(c => reg((c.ecart === '' ? 'Caisse pas comptée' : 'Écart de caisse') + ' : ' + c.match.replace(/^Spacer's vs /, '').replace(/ – .*/, '') + ', ' + c.boutique + ', ' + c.type, c.ecart === '' ? c.tablette : c.ecart, eur, 'Onglet ' + FB.T.APR + ' : choisis ce match en B4, écris le total du ticket, le motif en B5, puis valide'));
  const court = m => m.replace(/^Spacer's vs /, '').replace(/ – .*/, ''), jamais = [];   // boutique par boutique, toutes les ventes : tablettes et notées à la main
  F.matchs.forEach(m => [['GP', m.gp], ['VIP', m.vip]].forEach(([b, ca]) => { if (ca > 0 && !F.clotures.some(c => c.match === m.match && c.boutique === b)) jamais.push({ nom: court(m.match) + ' ' + b, ca: ca }); }));
  if (jamais.length) reg('Caisse jamais comptée : ' + jamais.map(x => x.nom).join(', '), Math.round(jamais.reduce((s, x) => s + x.ca, 0) * 100) / 100, eur, 'Comparer aux tickets CB ou au relevé bancaire, puis onglet ' + FB.T.APR);
  Object.keys(F.nonSorties).forEach(k => reg('Ventes pas sorties du stock : ' + k.replace(/^Spacer's vs /, ''), F.nonSorties[k], ent, 'Refaire « Envoyer toutes les ventes » ; si la ligne reste, prévenir Clément'));
  if (F.aConfirmer.n) reg(F.aConfirmer.n + ' ventes dont le paiement est « À confirmer »', F.aConfirmer.ca, eur, 'Demander à Élise : CB ou espèces ? Puis corriger mode_paiement dans 01_VENTES (CRM). Déjà compris dans « jamais comptée »');
  const plus = F.ajust.find(a => /^Pièces trouvées en plus/.test(a.motif));
  F.ajust.filter(a => /^Pièces manquantes/.test(a.motif)).forEach(a => reg('Pièces manquantes en comptant : ' + Math.abs(a.q) + ' pièces (valeur HT)', Math.abs(a.v), eur, (plus ? 'À l\'inverse, ' + plus.q + ' pièces trouvées en plus (' + fb_eur_(plus.v) + '). ' : '') + 'Détail en partie 5. Vol, cadeau ou vente non notée ? À voir avec Élise'));
  if (sansPrix) reg('Pièces en stock sans prix d\'achat', sansPrix, ent, 'Prix sur la facture du fournisseur');
  if (sansAchat) reg('Valeur de stock sans achat enregistré', sansAchat, eur, 'Factures à retrouver');
  F.factures.filter(f => /^⚠/.test(f.etat)).forEach(f => reg('Facture ' + f.n, f.ht, eur, f.etat.replace(/^⚠ /, '')));
  F.absentes.forEach(k => reg('Facture ' + k + ' notée, mais absente du dossier Drive', '', eur, 'Déposer le PDF dans le dossier des factures'));
  if (F.cdeSans.length) reg('Pièces commandées dont la facture manque (' + F.cdeSans.length + ' lignes)', F.cdeSans.reduce((s, c) => s + c.q, 0), ent, 'Onglet COMMANDES, lignes 🧾 : prix, n° de facture, prénom, puis coche');
  if (F.sansValeur.length) reg('Cadeaux ou casse sans valeur', F.sansValeur.reduce((s, o) => s + o.q, 0), ent, 'Prix d\'achat inconnu : valeur à compléter avec la facture');
  const autre = S(tout, 'autre'); if (autre) reg('Ventes hors caisse', autre, eur, 'Vérifier dans Pennylane que la facture client est faite');

  titre('1. VENTES ET MARGE PAR MATCH');
  tete(['Match', 'GP', 'VIP', 'Autre', 'Total TTC', 'Total HT', 'Écart à ' + FI.OBJECTIF + ' €', 'Coût HT', 'Marge HT', 'Taux', 'Sans prix d\'achat']);
  const fm = [txt, eur, eur, eur, eur, eur, eur, eur, eur, pct, eur];
  const lm = (x, obj, o) => mets([x.match.replace(/ – .*/, ''), x.gp, x.vip, x.autre || '', x.total, x.total / (1 + SB.TVA), obj === '' ? '' : Math.round((x.total - obj) * 100) / 100, x.cout, x.marge, x.taux, x.caSans || ''], Object.assign({ f: fm }, o));
  F.matchs.forEach(x => lm(x, FI.OBJECTIF, { bg: x.total >= FI.OBJECTIF ? '#e6f4ea' : '#ffffff' }));
  const tt = (nom, A) => ({ match: nom, gp: S(A, 'gp'), vip: S(A, 'vip'), autre: S(A, 'autre'), total: S(A, 'total'), cout: S(A, 'cout'), marge: S(A, 'marge'),
    taux: A.reduce((s, x) => s + x.caCout, 0) ? S(A, 'marge') / A.reduce((s, x) => s + x.caCout, 0) : '', caSans: S(A, 'caSans') });
  lm(tt('Total des ' + nM + ' matchs', F.matchs), nM * FI.OBJECTIF, { bg: '#dcebfa', g: 'bold' });
  F.hors.forEach(x => lm(x, ''));
  lm(tt('Total saison, hors site', tout), '', { bg: '#dcebfa', g: 'bold' });
  aide('« Autre » = vente facturée, hors caisse. La marge ne compte que les articles dont le prix d\'achat est connu. ' + F.addons + ' articles payés avec le billet et remis : encaissés par Tickie, pas ici. ' + F.addonsQ + ' sont sortis du stock : coût ' + fb_eur_(F.addonsCout) + ' HT, hors marge.');
  if (F.site.ca) aide('Ventes du site internet, à part : ' + fb_eur_(F.site.ca) + ' TTC (' + F.site.q + ' articles). Elles ne passent ni par le stock ni par la caisse.');

  titre('1 bis. ENCAISSEMENTS ET TVA PAR MATCH');
  tete(['Match', 'CB', 'Espèces', 'Facture client', 'À confirmer', 'Total TTC', 'TVA collectée', 'Total HT', 'Payés avec le billet (pièces)']);
  const fe = [txt, eur, eur, eur, eur, eur, eur, eur, ent], ht = v => Math.round(v / (1 + SB.TVA) * 100) / 100;
  const le = (nom, A, o) => { const t = S(A, 'total'); mets([nom, S(A, 'cb'), S(A, 'esp'), S(A, 'fact') || '', S(A, 'div') || '', t, Math.round((t - ht(t)) * 100) / 100, ht(t), S(A, 'addons') || ''], Object.assign({ f: fe }, o)); };
  F.matchs.forEach(x => le(x.match.replace(/ – .*/, ''), [x])); F.hors.forEach(x => le('Hors match', [x]));
  le('Total saison, hors site', tout, { bg: '#dcebfa', g: 'bold' });
  aide('CB à comparer au relevé bancaire. « Payés avec le billet » : encaissés par Tickie, comptés ici au match du billet (« Hors match » : billet France Avenir). TVA à ' + Math.round(SB.TVA * 100) + ' %, arrondie match par match : le total peut différer de 1 ou 2 centimes.');

  titre('2. VALEUR DU STOCK (prix d\'achat HT)');
  tete(['Famille', 'Dépôt', 'GP', 'VIP', 'Pièces', 'Valeur HT', 'Sans prix (pièces)', 'Sans achat enregistré (HT)']);
  const fs = [txt, ent, ent, ent, ent, eur, ent, eur];
  F.stock.forEach(x => mets([x.famille, x.R, x.B1, x.B2, x.q, x.val, x.sansPrix || '', x.sansAchat || ''], { f: fs }));
  mets(['Total', S(F.stock, 'R'), S(F.stock, 'B1'), S(F.stock, 'B2'), S(F.stock, 'q'), val, sansPrix, sansAchat], { f: fs, bg: '#dcebfa', g: 'bold' });

  titre('3. FACTURES D\'ACHAT (dossier Drive)');
  tete(['Fournisseur et n°', 'Date', 'Échéance', 'HT', 'TVA', 'TTC', 'Noté en achat HT', 'État']);
  F.factures.forEach(f => mets([(f.fournisseur ? f.fournisseur + ' · ' : '') + f.n, date(f.date), date(f.ech), f.ht, f.ht === '' || f.ttc === '' ? '' : f.ttc - f.ht, f.ttc, f.entre || '', f.etat], { f: [txt, txt, txt, eur, eur, eur, eur, txt], bg: /^⚠/.test(f.etat) ? '#fff8e1' : '#ffffff' }));
  const echues = F.factures.filter(f => f.ech instanceof Date && f.ech < new Date() && !/^(Devis|Remplacée|⚠ Proforma)/.test(f.etat));
  aide('Le paiement se vérifie dans Pennylane, pas ici.' + (echues.length ? ' Échéance passée : ' + echues.map(f => f.n).join(', ') + '.' : ''));

  titre('4. CAISSE');
  tete(['Match', 'Boutique', 'Paiement', 'Tablette', 'Compté', 'Écart', 'Par', 'État']);
  const cl = F.clotures.slice().reverse();
  cl.forEach(c => mets([c.match.replace(/ – .*/, ''), c.boutique, c.type, c.tablette, c.compte, c.ecart, c.par, c.etat], { f: [txt, txt, txt, eur, eur, eur, txt, txt], bg: FB_A_REGLER_.test(c.etat) ? '#fde2e1' : '#ffffff' }));
  const sansCl = F.matchs.filter(x => !F.clotures.some(c => c.match === x.match)).map(x => x.match.replace(/^Spacer's vs /, ''));
  aide(sansCl.length ? 'Matchs sans comptage enregistré sur la tablette : ' + sansCl.join(', ') + '.' : 'Tous les matchs ont un comptage.');

  titre('5. CADEAUX, CASSE ET CORRECTIONS DE STOCK');
  tete(['Article', 'Date', 'Pièces', 'Valeur HT', 'Valeur TTC', 'Compte', 'TVA', 'Bon n°', 'Pourquoi, pour qui']);
  const so = (o, bg) => mets([o.article, date(o.d), o.q, o.v || 'à compléter', o.ttc || '', o.compte, o.tva === 'OUI' ? '⚠ à voir' : '', o.bon, o.motif + (o.qui ? ' → ' + o.qui : '')], { f: [txt, txt, ent, eur, eur, txt, txt, txt, txt], bg: bg });
  F.sorties.offert.forEach(o => so(o, '#ffffff')); F.sorties.perdu.forEach(o => so(o, '#fff8e1'));
  if (!F.sorties.offert.length && !F.sorties.perdu.length) aide('Aucun cadeau ni casse noté.');
  const cumul = {}; F.sorties.offert.forEach(o => { if (o.qui) cumul[o.qui] = (cumul[o.qui] || 0) + o.ttc; });
  const forts = Object.keys(cumul).filter(k => cumul[k] > SB.SEUIL_TVA_CADEAUX);
  aide('Cadeaux : au-delà de ' + SB.SEUIL_TVA_CADEAUX + ' € TTC par personne et par saison, la TVA est à régulariser. ' + (forts.length ? 'À voir : ' + forts.map(k => k + ' (' + fb_eur_(cumul[k]) + ')').join(', ') + '.' : 'Personne ne dépasse.'));
  if (!F.sorties.perdu.length) aide('Aucune casse notée : cela ne prouve pas qu\'il n\'y en a pas eu.');
  mets([]);
  tete(['Corrections de stock de la saison', '', 'Pièces', 'Valeur HT']);
  F.ajust.sort((a, b) => a.v - b.v).forEach(a => mets([a.motif, '', a.q, a.v], { f: [txt, txt, ent, eur], bg: /comptant/.test(a.motif) ? '#fff8e1' : '#ffffff' }));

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
