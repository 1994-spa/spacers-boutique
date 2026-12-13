// Happy hour boutique (décision de Clément du 13/12/2026) : −15 % de 18 h à 19 h sur scan du billet.
// Fonctions extraites telles quelles de index.html. Lancer : node tests/happy_hour/test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
const prendre = re => { const m = html.match(re); assert(m, 'introuvable : ' + re); return m[0]; };
const code = [
  prendre(/const r2=n=>.*\n/),
  prendre(/function tauxRemise\(b\)\{[\s\S]*?\n\}\n/),
  prendre(/const typeRemise=.*\n/),
  prendre(/const libRemise=.*\n/),
  prendre(/\/\/ \[happy-hour\][\s\S]*?\/\/ \[\/happy-hour\]/),
  prendre(/function estComposant\(l,motif\)\{[\s\S]*?\n\}\n/),
  prendre(/function totaux\(items,b,opt\)\{[\s\S]*?\n\}\n/),
].join('\n');
const ctx = { ABO: { remise: 0.10 }, REG: { remise_billet: 0.05, packs: [] }, CFG: { boutique_id: 'B1' }, refOf: l => l.ref || '' };
vm.runInNewContext(code + '\nthis.api={tauxRemise,typeRemise,libRemise,tauxHappyHour,totaux};', ctx);
const A = ctx.api;
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('OK  ' + m); };
const t = (h, mi) => new Date(2026, 11, 15, h, mi);
ok(A.tauxHappyHour(t(17, 59)) === 0, '17 h 59 : pas de happy hour');
ok(A.tauxHappyHour(t(18, 0)) === 0.15, '18 h 00 : happy hour');
ok(A.tauxHappyHour(t(18, 59)) === 0.15, '18 h 59 : happy hour');
ok(A.tauxHappyHour(t(19, 0)) === 0, '19 h 00 : terminé');
ok(A.tauxHappyHour(new Date(2026, 11, 17, 18, 30)) === 0, 'Poitiers (17/12) : pas prévu');
const billet = { valide: true, hh: 0.15 };
ok(A.tauxRemise(billet) === 0.15 && A.typeRemise(billet) === 'happy_hour', 'billet scanné pendant le créneau : −15 %, type happy_hour');
ok(A.tauxRemise({ valide: true, hh: 0 }) === 0.05 && A.typeRemise({ valide: true, hh: 0 }) === 'billet', 'hors créneau : −5 % billet');
ok(A.tauxRemise({ valide: true, abo: true, hh: 0.15 }) === 0.15, 'abonné pendant le créneau : −15 % (pas de cumul avec −10 %)');
ok(A.tauxRemise({ valide: true, abo: true, hh: 0 }) === 0.10, 'abonné hors créneau : −10 %');
ok(A.tauxRemise({ valide: true, nonVerifie: true, hh: 0.15 }) === 0, 'billet non vérifié : aucune remise');
ok(A.tauxRemise({ valide: true, ben: true, taux: 0.2 }) === 0.2, 'bénévole : son taux, pas concerné');
const T = A.totaux([{ id: 'e', nom: 'Écharpe', prix_vente: 15, qty: 2 }, { id: 'p', nom: 'Maillot partenaire', prix_vente: 55, qty: 1, tarif: 'partenaire' }], billet);
ok(T.remTaux === 4.5 && T.typ === 'happy_hour', 'commande 2 écharpes : −4,50 € ; maillot au tarif partenaire exclu');
ok(A.libRemise('happy_hour') === '🎉 Happy hour', 'libellé sur le ticket');
console.log(n + ' contrôles OK');
