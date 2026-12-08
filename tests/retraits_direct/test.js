// Retraits add-ons (08/12/2026) : recherche en direct au scan et recharge automatique caisse fermée.
// Fonctions extraites telles quelles de index.html. Lancer : node tests/retraits_direct/test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), crypto = require('crypto');
const html = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
const prendre = re => { const m = html.match(re); assert(m, 'introuvable : ' + re); return m[0]; };
const code = [
  prendre(/async function sha256Hex\(txt\)\{[\s\S]*?\n\}\n/),
  prendre(/function retIndexer\(\)\{[\s\S]*?\n\}\n/),
  prendre(/const retraitsIci=.*\n/),
  prendre(/async function chercherRetrait\(code\)\{[\s\S]*?\n\}\n/),
  prendre(/const _retSansArticle=[\s\S]*?\nasync function chargerRetraits/).replace(/async function chargerRetraits$/, ''),
  prendre(/const AUTO_CAT_MS=[\s\S]*?\nsetInterval\(autoRecharger,60000\);/).replace(/setInterval\(autoRecharger,60000\);$/, ''),
].join('\n');
const H = c => crypto.createHash('sha256').update(String(c).trim().toLowerCase()).digest('hex');
let reponse = null, appels = 0, syncs = 0, sessions = [], ovOuverte = false;
const ctx = {
  crypto: crypto.webcrypto, TextEncoder, window: { crypto: crypto.webcrypto }, console,
  navigator: { onLine: true }, document: { hidden: false, querySelector: () => (ovOuverte ? {} : null) },
  CFG: { boutique_id: 'B1', apps_script_url: 'https://crm' }, RET: { retraits: [], tailles: {}, attente: [] }, pan: {},
  fetchJSON: async (u, o) => { appels++; assert(JSON.parse(o.body).action === 'retrait_billet'); return reponse; },
  dPut: async () => {}, rRetSyn: () => {}, dAll: async () => sessions, syncCat: async a => { assert(a === true); syncs++; },
  Date
};
vm.runInNewContext(code + '\nthis.api={chercherRetrait,chercherRetraitEnDirect,retraitsEnDirectPossible,autoRecharger,_retSansArticle};' +
  '\nthis.setT=v=>{_autoCatT=v;};', ctx);
const A = ctx.api;
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('OK  ' + m); };
(async () => {
  const R = { id: 'tx1', h: [H('abc123xyz9')], p: 'Lou', i: 'N', ev: 'Nice', items: [{ cle: 'tx1|echarpe', produit: 'Écharpe', q: 1, qr: 0, taille: false }] };
  ok(await A.chercherRetrait('abc123xyz9') === null, 'liste vide : rien en local');
  reponse = { status: 'ok', trouve: true, retrait: R, tailles: {} };
  const r = await A.chercherRetraitEnDirect('abc123xyz9');
  ok(r && r.id === 'tx1', 'trouvé en direct par le CRM');
  ok(ctx.RET.retraits.length === 1 && (await A.chercherRetrait('ABC123XYZ9 ')).id === 'tx1', 'ajouté à la liste de la tablette (scan suivant hors ligne OK)');
  await A.chercherRetraitEnDirect('abc123xyz9');
  ok(ctx.RET.retraits.length === 1, 'pas de doublon si le CRM renvoie la même commande');
  reponse = { status: 'ok', trouve: false, raison: 'aucun article payé en ligne' };
  ok(await A.chercherRetraitEnDirect('zzz999') === null && !A.retraitsEnDirectPossible('zzz999'), 'billet sans article : plus redemandé');
  reponse = { status: 'ok', trouve: false, raison: 'CRM occupé, rescannez dans un instant' };
  await A.chercherRetraitEnDirect('yyy888');
  ok(A.retraitsEnDirectPossible('yyy888'), 'CRM occupé : on pourra redemander');
  reponse = { status: 'error', message: 'Action inconnue' };
  ok(await A.chercherRetraitEnDirect('www777') === null, 'CRM pas encore à jour : pas d\'erreur, rien trouvé');
  ctx.navigator.onLine = false; ok(!A.retraitsEnDirectPossible('nouveau1'), 'hors ligne : pas de recherche en direct');
  ctx.navigator.onLine = true; ctx.CFG.boutique_id = 'B2'; ok(!A.retraitsEnDirectPossible('nouveau1'), 'tablette VIP : jamais de retrait');
  ctx.CFG.boutique_id = 'B1';

  // Recharge automatique
  ctx.setT(0); await A.autoRecharger(); ok(syncs === 1, 'caisse fermée, panier vide : catalogue rechargé');
  await A.autoRecharger(); ok(syncs === 1, 'pas plus d\'une fois toutes les 15 min');
  ctx.setT(0); sessions = [{ statut: 'ouvert' }]; await A.autoRecharger(); ok(syncs === 1, 'caisse ouverte : jamais de recharge automatique');
  sessions = []; ctx.setT(0); ctx.pan.x = { qty: 1 }; await A.autoRecharger(); ok(syncs === 1, 'vente en cours : pas de recharge');
  delete ctx.pan.x; ctx.setT(0); ovOuverte = true; await A.autoRecharger(); ok(syncs === 1, 'fenêtre ouverte (scan, paiement) : pas de recharge');
  ovOuverte = false; ctx.setT(0); ctx.navigator.onLine = false; await A.autoRecharger(); ok(syncs === 1, 'hors ligne : pas de recharge');
  ctx.navigator.onLine = true; ctx.setT(0); await A.autoRecharger(); ok(syncs === 2, 'conditions réunies : recharge');
  console.log(n + ' contrôles OK');
})().catch(e => { console.error(e); process.exit(1); });
