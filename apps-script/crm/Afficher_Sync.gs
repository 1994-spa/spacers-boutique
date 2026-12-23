function afficherSync() {
  const props = PropertiesService.getScriptProperties().getProperties();
  const cles = Object.keys(props);
  const sensibles = cles.filter(function (k) { return /token|jeton|secret|key|cle/i.test(k); });
  let url = '';
  try { url = ScriptApp.getService().getUrl(); } catch (e) {}
  const msg = 'URL de l\'application web :\n' + (url || '(aucun déploiement web trouvé : Déployer → Nouveau déploiement → Application web)') +
    '\n\nPropriétés du script (noms) :\n' + cles.join('\n') +
    '\n\nPropriété(s) qui ressemblent à un jeton :\n' + (sensibles.length ? sensibles.join('\n') : '(aucune trouvée)') +
    '\n\nLa valeur d\'une propriété est visible dans Paramètres du projet → Propriétés du script.';
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
  return msg;
}