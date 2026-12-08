// Retraits_Billets.gs (08/12/2026) : recherche en direct au scan et rythme de la mise à jour automatique.
// Apps Script simulé (feuille en mémoire, Tickie simulé). Lancer : node tests/retraits_direct/serveur.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), crypto = require('crypto');
const src = fs.readFileSync(path.join(__dirname, '../../apps-script/crm/Retraits_Billets.gs'), 'utf8');
let lignes, props, cache, appelsTickie, imports, logs;
function feuille() {
  return {
    getLastRow: () => lignes.length, getLastColumn: () => lignes[0].length,
    getRange: (r, c, nr, nc) => ({
      getValues: () => lignes.slice(r - 1, r - 1 + (nr || 1)).map(l => l.slice(c - 1, c - 1 + (nc || 1))),
      setValues: v => v.forEach((row, i) => { lignes[r - 1 + i] = lignes[r - 1 + i] || []; row.forEach((x, j) => { lignes[r - 1 + i][c - 1 + j] = x; }); }),
      setNumberFormat: () => ({})
    })
  };
}
const TX = { _id: 'tx9', status: 'COMPLETE', customerId: 'cu1', eventId: 'ev1', prename: 'Lou', lastname: 'Negrell', email: 'L@X.FR',
  createdAt: '2026-12-15T17:55:00Z', products: [{ name: 'Écharpe', amount: 1, productVariantId: 'v1' }, { name: 'Maillot Blanc – M', amount: 1 }, { name: 'Billet Flex', amount: 2 }, { name: "L'Étoile Solidaire – Secours populaire", amount: 1 }, { name: 'Boisson offerte', amount: 1 }] };
const ctx = {
  console, Date, JSON, Object, String, Number, Math, Array, RegExp, isNaN, isFinite, encodeURIComponent,
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => feuille(), insertSheet: () => feuille(), toast() {} }), flush() {}, getUi: () => ({}) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  Session: { getScriptTimeZone: () => 'Europe/Paris' },
  Utilities: { formatDate: (d, tz, f) => new Date(d.getTime() + 3600e3).toISOString().slice(0, 10) },
  slugify: s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  empreinteCode_: c => crypto.createHash('sha256').update(String(c).trim().toLowerCase()).digest('hex'),
  logDiag: (a, b, m) => logs.push(m),
  vivenuGet_: (p, q) => {
    appelsTickie++;
    if (p === '/tickets' && q.barcode) return { rows: q.barcode === 'nouveau01' || q.barcode === 'seul0002' ? [{ barcode: q.barcode, transactionId: q.barcode === 'nouveau01' ? 'tx9' : 'tx0', status: 'VALID' }] : [] };
    if (p === '/tickets' && q.customerId) return { rows: [{ barcode: 'nouveau01', transactionId: 'tx9', status: 'VALID' }, { barcode: 'autre0003', transactionId: 'tx9', status: 'VALID' }], total: 2 };
    if (p === '/transactions/tx9') return TX;
    if (p === '/transactions/tx0') return { _id: 'tx0', status: 'COMPLETE', products: [{ name: 'Billet Flex', amount: 1 }] };
    if (p === '/events/ev1') return { name: 'Spacer’s vs Tourcoing', start: '2026-12-15T18:30:00Z' };
    throw new Error('appel inattendu ' + p);
  }
};
vm.runInNewContext(src + `
  retraitsTaillesDisponibles_ = () => [{ ref: 'MAI-BLC-M', taille: 'M', stock: 3 }];
  preparerRetraitsBillets = o => { this.imports.push(o); return 'ok'; };
  this.api = { retraitBilletEnDirect_, retraitsAuto, retraitsMemoriserMatchs_, retraitsJourDeMatch_, RETRAITS_ENTETES };`, Object.assign(ctx, { imports: [] }));
const A = ctx.api;
const raz = () => { lignes = [A.RETRAITS_ENTETES.slice()]; props = {}; cache = {}; appelsTickie = 0; logs = []; ctx.imports.length = 0; };
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('OK  ' + m); };

raz();
let r = A.retraitBilletEnDirect_('nouveau01', 'B1');
ok(r.trouve && r.retrait.id === 'tx9' && r.retrait.items.length === 2, 'achat de la file d\'attente : trouvé et renvoyé à la tablette (Billet Flex, don et autre option écartés)');
ok(lignes.length === 3 && lignes[1][16] === 'À remettre' && lignes[1][12] === 'nouveau01 autre0003', '2 lignes ajoutées à 17_RETRAITS avec les codes des billets de la commande');
ok(r.retrait.h.length === 2 && r.tailles['maillot-blanc-m'], 'empreintes (pas de code en clair) et tailles du maillot');
ok(lignes[1][2] === 'Spacer’s vs Tourcoing' && lignes[1][7] === 'l@x.fr', 'événement et email repris');
const avant = appelsTickie;
r = A.retraitBilletEnDirect_('nouveau01', 'B1');
ok(r.trouve && lignes.length === 3 && appelsTickie - avant === 1, 'second scan : commande déjà connue, pas de doublon (1 seul appel Tickie)');
r = A.retraitBilletEnDirect_('seul0002', 'B1');
ok(!r.trouve && /aucun article/.test(r.raison), 'billet avec seulement un Billet Flex : rien à remettre');
const a2 = appelsTickie; A.retraitBilletEnDirect_('seul0002', 'B1');
ok(appelsTickie === a2, 'billet sans article : mis en cache, Tickie pas rappelé');
ok(!A.retraitBilletEnDirect_('inconnu99', 'B1').trouve, 'billet inconnu de Tickie');
ok(/GP/.test(A.retraitBilletEnDirect_('nouveau01', 'B2').raison), 'tablette VIP refusée');
ok(/illisible/.test(A.retraitBilletEnDirect_('a b;--', 'B1').raison), 'code illisible refusé sans appel Tickie');

// Rythme automatique
raz();
const tz = d => new Date(d.getTime() + 3600e3).toISOString().slice(0, 10);
A.retraitsMemoriserMatchs_({ e1: { date: new Date(Date.now() + 864e5) }, e2: { date: new Date(Date.now() - 30 * 864e5) } });
ok(props.RETRAITS_DATES_MATCHS === tz(new Date(Date.now() + 864e5)), 'dates de match mémorisées (passées oubliées)');
ok(A.retraitsJourDeMatch_(), 'veille de match reconnue');
props.RETRAITS_DERNIER_IMPORT = String(Date.now() - 30 * 60000); A.retraitsAuto();
ok(ctx.imports.length === 0, 'veille de match : pas de relecture 30 min après la précédente');
props.RETRAITS_DERNIER_IMPORT = String(Date.now() - 61 * 60000); A.retraitsAuto();
ok(ctx.imports.length === 1 && ctx.imports[0].auto, 'veille de match : relecture après 1 h');
props.RETRAITS_DATES_MATCHS = '2020-01-01'; props.RETRAITS_DERNIER_IMPORT = String(Date.now() - 2 * 3600e3); A.retraitsAuto();
ok(ctx.imports.length === 1, 'jour ordinaire : pas de relecture après 2 h');
props.RETRAITS_DERNIER_IMPORT = String(Date.now() - 6 * 3600e3); A.retraitsAuto();
ok(ctx.imports.length === 2, 'jour ordinaire : relecture après 6 h');
console.log(n + ' contrôles OK');
