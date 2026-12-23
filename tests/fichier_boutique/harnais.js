// Maquette Apps Script : SpreadsheetApp en mémoire + vrai Stock_Boutique.gs + Fichier_Boutique.gs
const fs = require('fs');
const vm = require('vm');
const DIR = process.argv[2] || require('path').join(__dirname, '../../apps-script/crm');

function colNum(l) { let n = 0; for (const ch of l) n = n * 26 + ch.charCodeAt(0) - 64; return n; }
function parseA1(a) {
  const [p1, p2] = a.split(':');
  if (/^[A-Z]+:[A-Z]+$/.test(a)) return [2, colNum(p1), 1, colNum(p2) - colNum(p1) + 1];   // colonnes entières : seul le format compte ici
  const f = x => { const m = /^([A-Z]+)(\d+)$/.exec(x); return [Number(m[2]), colNum(m[1])]; };
  const [r1, c1] = f(p1); const [r2, c2] = p2 ? f(p2) : [r1, c1];
  return [r1, c1, r2 - r1 + 1, c2 - c1 + 1];
}

class Sheet {
  constructor(ss, name) { this.ss = ss; this.name = name; this.g = {}; this.notes = {}; this.prot = []; this.bg = {}; this.merges = []; this.hauteurs = {}; this.bords = []; this.fig = 0; }
  getName() { return this.name; }
  key(r, c) { return r + ',' + c; }
  get(r, c) { const v = this.g[this.key(r, c)]; return v === undefined ? '' : v; }
  set(r, c, v) { if (v === '' || v === null || v === undefined) delete this.g[this.key(r, c)]; else this.g[this.key(r, c)] = v; }
  getLastRow() { let m = 0; for (const k in this.g) m = Math.max(m, Number(k.split(',')[0])); return m; }
  getLastColumn() { let m = 0; for (const k in this.g) m = Math.max(m, Number(k.split(',')[1])); return m; }
  getMaxRows() { return Math.max(1000, this.getLastRow()); }
  getMaxColumns() { return Math.max(26, this.getLastColumn()); }
  insertColumnsAfter() {}
  getRange(a, b, c, d) {
    if (typeof a === 'string') { const [r, cc, nr, nc] = parseA1(a); return new Range(this, r, cc, nr, nc); }
    return new Range(this, a, b, c || 1, d || 1);
  }
  getDataRange() { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  deleteRow(n) { const g = {}; for (const k in this.g) { const [r, c] = k.split(',').map(Number); if (r !== n) g[(r > n ? r - 1 : r) + ',' + c] = this.g[k]; } this.g = g; }
  appendRow(row) { const r = this.getLastRow() + 1; row.forEach((v, i) => this.set(r, i + 1, v)); }
  setFrozenRows() {} setColumnWidths() {} hideColumns() {} setRowHeightsForced() {} hideSheet() { this.cache = true; } showSheet() { this.cache = false; } isSheetHidden() { return !!this.cache; } clearConditionalFormatRules() {} setFrozenColumns(n) { this.fig = n; } getFrozenColumns() { return this.fig; } setColumnWidth() {} setRowHeight(r, h) { this.hauteurs[r] = h; } setHiddenGridlines() {} setTabColor() {}
  getProtections() { return this.prot; }
  protect() { return new Range(this, 1, 1, 1, 1).protect(); }
  // groupes (comme Google Sheets : getRowGroup / getColumnGroup lèvent une exception si le groupe n'existe pas)
  groupe_(sens, i, prof) {
    const g = (this.groupes || []).find(x => x.sens === sens && x.prof === prof && i >= x.debut && i < x.debut + x.nb);
    if (!g) throw new Error('No ' + (sens === 'ligne' ? 'row' : 'column') + ' group at index ' + i);
    return { collapse() { g.replie = true; return this; }, expand() { g.replie = false; return this; }, isCollapsed: () => g.replie };
  }
  getRowGroup(i, p) { return this.groupe_('ligne', i, p); }
  getColumnGroup(i, p) { return this.groupe_('colonne', i, p); }
  clear() { this.g = {}; this.notes = {}; this.merges = []; }
  copyTo() { return this; } setName(n) { this.name = n; return this; }
  // utilitaire de test
  row(r, n) { return Array.from({ length: n }, (_, i) => this.get(r, i + 1)); }
  find(col, val, from) { for (let r = from || 1; r <= this.getLastRow(); r++) if (this.get(r, col) === val) return r; return -1; }
}
class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() { const o = []; for (let i = 0; i < this.nr; i++) { const l = []; for (let j = 0; j < this.nc; j++) l.push(this.sh.get(this.r + i, this.c + j)); o.push(l); } return o; }
  getValue() { return this.sh.get(this.r, this.c); }
  getDisplayValues() { return this.getValues().map(l => l.map(String)); }
  setValues(v) {
    if (v.length !== this.nr || v.some(l => l.length !== this.nc)) throw new Error('setValues dims ' + this.nr + 'x' + this.nc + ' vs ' + v.length + 'x' + (v[0] || []).length + ' @' + this.sh.name);
    v.forEach((l, i) => l.forEach((x, j) => this.sh.set(this.r + i, this.c + j, x))); return this;
  }
  setValue(x) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.sh.set(this.r + i, this.c + j, x); return this; }
  clearContent() { return this.setValue(''); }
  insertCheckboxes() { return this.setValue(false); }
  getA1Notation() { let s = '', n = this.c; while (n) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s + this.r; }
  getSheet() { return this.sh; } getNumRows() { return this.nr; } getNumColumns() { return this.nc; } getRow() { return this.r; } getColumn() { return this.c; }
  setNote(n) { this.sh.notes[this.r + ',' + this.c] = n; return this; }
  getNote() { return this.sh.notes[this.r + ',' + this.c] || ''; }
  setBackgrounds(b) { this.dims_(b); b.forEach((l, i) => { this.sh.bg[(this.r + i) + ',' + this.c] = l[0]; }); return this; }
  dims_(v) { if (v.length !== this.nr || v.some(l => l.length !== this.nc)) throw new Error('dimensions ' + this.nr + 'x' + this.nc + ' vs ' + v.length + 'x' + (v[0] || []).length + ' @' + this.sh.name); }
  setUnprotectedRanges() { return this; }
  setBackground(b) { for (let i = 0; i < this.nr; i++) this.sh.bg[(this.r + i) + ',' + this.c] = b; return this; }
  // fusions : comme Google Sheets, refus à cheval sur les colonnes figées ou sur une fusion existante
  merge() {
    const f = this.sh.fig, c2 = this.c + this.nc - 1, r2 = this.r + this.nr - 1;
    if (f > 0 && this.c <= f && c2 > f) throw new Error('You can\'t merge frozen and non-frozen columns.');
    const croise = m => !(m.c > c2 || m.c + m.nc - 1 < this.c || m.r > r2 || m.r + m.nr - 1 < this.r);
    const dedans = m => m.c >= this.c && m.c + m.nc - 1 <= c2 && m.r >= this.r && m.r + m.nr - 1 <= r2;
    if (this.sh.merges.some(m => croise(m) && !dedans(m))) throw new Error('You must select all cells in a merged range to merge or unmerge them.');
    this.sh.merges = this.sh.merges.filter(m => !dedans(m)).concat([{ r: this.r, c: this.c, nr: this.nr, nc: this.nc }]);
    return this;
  }
  breakApart() {
    const c2 = this.c + this.nc - 1, r2 = this.r + this.nr - 1;
    const croise = m => !(m.c > c2 || m.c + m.nc - 1 < this.c || m.r > r2 || m.r + m.nr - 1 < this.r);
    const dedans = m => m.c >= this.c && m.c + m.nc - 1 <= c2 && m.r >= this.r && m.r + m.nr - 1 <= r2;
    if (this.sh.merges.some(m => croise(m) && !dedans(m))) throw new Error('You must select all cells in a merged range to merge or unmerge them.');
    this.sh.merges = this.sh.merges.filter(m => !dedans(m));
    return this;
  }
  setBorder(t, l, b, rr, v, h, couleur) { this.sh.bords.push({ r: this.r, c: this.c, nr: this.nr, nc: this.nc, on: !!t, couleur: couleur || null }); return this; }
  shiftRowGroupDepth(d) { (this.sh.groupes = this.sh.groupes || []).push({ sens: 'ligne', debut: this.r, nb: this.nr, prof: d, replie: false }); return this; }
  shiftColumnGroupDepth(d) { (this.sh.groupes = this.sh.groupes || []).push({ sens: 'colonne', debut: this.c, nb: this.nc, prof: d, replie: false }); return this; }
  protect() { const p = { d: '', setDescription(d) { this.d = d; return this; }, getDescription() { return this.d; }, setWarningOnly() { return this; }, setUnprotectedRanges() { return this; }, remove() {} }; this.sh.prot.push(p); return p; }
}
['setFontSize', 'setFontWeight', 'setFontColor', 'setWrap', 'setVerticalAlignment', 'setHorizontalAlignment', 'setFontStyle',
 'setNumberFormat', 'setFontFamily', 'clearDataValidations', 'setDataValidation'].forEach(m => { Range.prototype[m] = function () { return this; }; });

['setFontColors', 'setFontWeights', 'setFontSizes', 'setNumberFormats', 'setHorizontalAlignments'].forEach(m => { Range.prototype[m] = function (v) { this.dims_(v); return this; }; });

class SS {
  constructor(name, id) { this.name = name; this.id = id; this.sheets = []; }
  getId() { return this.id; } getName() { return this.name; } getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id; }
  getSheetByName(n) { return this.sheets.find(s => s.name === n) || null; }
  getSheets() { return this.sheets; }
  insertSheet(n, idx) { const s = new Sheet(this, n); if (idx === undefined) this.sheets.push(s); else this.sheets.splice(idx, 0, s); return s; }
  deleteSheet(s) { this.sheets = this.sheets.filter(x => x !== s); }
  setActiveSheet(s) { this.active = s; } moveActiveSheet() {}
  setSpreadsheetLocale() {} setSpreadsheetTimeZone() {} getSpreadsheetLocale() { return 'fr_FR'; }
  toast() {}
}

const pad = n => String(n).padStart(2, '0');
function fmt(d, z, motif) {
  const m = { yyyy: d.getFullYear(), MM: pad(d.getMonth() + 1), dd: pad(d.getDate()), HH: pad(d.getHours()), mm: pad(d.getMinutes()), u: d.getDay() || 7, M: d.getMonth() + 1 };
  return motif.replace(/yyyy|MM|dd|HH|mm|u|M/g, k => m[k]);
}

function creerContexte() {
  const crm = new SS('SPACERS_BOUTIQUE_CRM_V2', '1mE9gSCtetFgnWEt0kA6cS2lcgJDe7oPRLDiXdGhH2EQ');
  const fichiers = { CRM: crm, '1mE9gSCtetFgnWEt0kA6cS2lcgJDe7oPRLDiXdGhH2EQ': crm };
  const props = {}, cache = {}, triggers = [], mails = [];
  let nid = 0;
  const builder = h => {
    const t = { h, getHandlerFunction: () => h };
    const b = { forSpreadsheet: () => b, onEdit: () => b, timeBased: () => b, everyMinutes: () => b, after: () => b, create: () => { triggers.push(t); return t; } };
    return b;
  };
  const ctx = {
    console, Math, Date, JSON, Number, String, Array, Object, isNaN, RegExp, Error, Set,
    SpreadsheetApp: {
      getActive: () => ctx.__actif || crm,
      setActiveSpreadsheet: x => { ctx.__actif = x; },
      openById: id => { if (!fichiers[id]) throw new Error('introuvable ' + id); return fichiers[id]; },
      create: n => { const s = new SS(n, 'F' + (++nid)); s.insertSheet('Feuille 1'); fichiers[s.id] = s; return s; },
      newDataValidation: () => { const v = { requireNumberGreaterThanOrEqualTo: () => v, requireValueInList: () => v, setAllowInvalid: () => v, setHelpText: () => v, build: () => ({}) }; return v; },
      ProtectionType: { RANGE: 'RANGE', SHEET: 'SHEET' }, flush: () => {}, BorderStyle: { SOLID: 'SOLID', SOLID_MEDIUM: 'SOLID_MEDIUM' }, getUi: () => ({})
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    ScriptApp: { getProjectTriggers: () => triggers.slice(), deleteTrigger: t => { triggers.splice(triggers.indexOf(t), 1); }, newTrigger: builder },
    LockService: { getScriptLock: () => ({ waitLock() { if (ctx.__verrouOccupe) throw new Error('Lock timeout: another process was holding the lock for too long.'); }, tryLock: () => true, releaseLock() {} }), getDocumentLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { formatDate: fmt },
    Session: { getActiveUser: () => ({ getEmail: () => 'clement@club' }), getEffectiveUser: () => ({ getEmail: () => 'clement@club' }) },
    MailApp: { sendEmail: m => mails.push(m) },
    Logger: { log: () => {} },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(DIR + '/Stock_Boutique.gs', 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(DIR + '/Fichier_Boutique.gs', 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(DIR + '/Cloture_Match.gs', 'utf8'), ctx);
  vm.runInContext('rafraichirSynthese_ = function () {};', ctx);   // synthèse hors test
  return { ctx, crm, fichiers, props, triggers, mails };
}

module.exports = { creerContexte, Sheet };
