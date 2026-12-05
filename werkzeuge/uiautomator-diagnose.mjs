// Einordnung einer Antwort von `uiautomator dump`. Alles außer "baum" ist ein fehlendes Ergebnis
// und darf in keiner Prüfung als bestanden zählen.
export function ordneDumpEin(meldung, xml) {
  if (xml.includes('<hierarchy')) return 'baum';
  if (/null root node/i.test(meldung)) return 'kein-wurzelknoten';
  if (/could not get idle state/i.test(meldung)) return 'nie-ruhig';
  if (/Killed|Segmentation|Exception|Error/i.test(meldung)) return 'abbruch';
  if (/No such file/i.test(xml) || !xml.trim()) return 'keine-datei';
  return 'unbekannt';
}
