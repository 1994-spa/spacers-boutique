// Sync_EnBoutique.gs + Ecarts_Elise.gs : bonnets reconnus, « // » jamais pris pour un titre, refus sans recomptage. Données inventées.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const D = path.join(__dirname, '../../apps-script/crm/');
const H = ['Caractéristique', 'Stock', 'Taille', 'Notes'], V = ['', '', '', ''];
const eb = [
  ['STICKERS', '', '', '', '', '', '', '', '', ''],
  ['🔵 BOUTIQUE GP', '', '', '', '', '', '🔴 BOUTIQUE VIP', '', '', ''],
  [...H, '', '', ...H],
  ['', 9, '//', '', '', '', '', 3, '//', ''],
  [...V, '', '', ...V],
  ['BONNETS', '', '', '', '', '', '🔴 BOUTIQUE VIP', '', '', ''],
  ['🔵 BOUTIQUE GP', '', '', '', '', '', '', '', '', ''],
  ['', '', '', '', '', '', ...H],
  [...H, '', '', '', 2, 'Bleu', ''],
  ['', 4, 'Bleu', '', '', '', '', 1, 'Blanc', ''],
  ['', 5, 'Blanc', '', '', '', ...V],
];
const prod = [['STK-SUP-TU', 8, 3], ['BON-BLE-TU', 1, 2], ['BON-BLC-TU', 5, 0]].map(([ref, B1, B2]) => ({ ref, produit: ref, B1, B2, R: 0, cout: 1 }));
const ctx = { Set, Logger: { log() {} }, Utilities: { formatDate: () => 'x' }, sb_lireProduits_: () => ({ rows: prod }),
  SpreadsheetApp: { openById: () => ({ getSheets: () => [{ getName: () => 'En boutique', getDataRange: () => ({ getValues: () => eb }) }] }) } };
vm.createContext(ctx);
vm.runInContext(['Ecarts_Elise.gs', 'Sync_EnBoutique.gs'].map(f => fs.readFileSync(D + f, 'utf8')).join('\n'), ctx);
let n = 0; const ok = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m); n++; };
const r = vm.runInContext('eb_executer_(false)', ctx);
ok(r.avert, [], 'aucun bloc non reconnu');
ok(r.ecarts, { 'STK-SUP-TU|B1': 1, 'BON-BLE-TU|B1': 3, 'BON-BLC-TU|B2': 1 }, 'écarts');
const mv = [['type', 'ref_boutique', 'point', 'quantite', 'reference'], ['VENTE_COMPTOIR', 'Z', 'B1', -9, 's0'], ['AJUSTEMENT_INVENTAIRE', 'A', 'B1', 1, 'EB-1'],
  ['VENTE_COMPTOIR', 'A', 'B1', -1, 's'], ['VENTE_COMPTOIR', 'B', 'B1', -2, 's'], ['RETRAIT_ADDON', 'C', 'B1', -1, 's'], ['VENTE_COMPTOIR', 'D', 'B2', -1, 's']];
const g = vm.runInContext('eb_ventesNonDecomptees_', ctx);
ok(g(mv, { 'A|B1': 1, 'B|B1': 2, 'C|B1': 1 }).bloquer, true, 'ventes remises en stock : refus');
ok(g(mv, {}).bloquer, false, 'recompté juste : accepté');
ok(g(mv, { 'A|B1': 1, 'D|B2': 1 }).bloquer, false, 'réassort de deux articles : accepté');
console.log(n + ' contrôles OK');
