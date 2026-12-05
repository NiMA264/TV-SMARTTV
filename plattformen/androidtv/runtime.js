/* Android-Anbindung, ES3: reicht an die Java-Bruecke TVS_ANDROID weiter. */
window.TVS_PLATTFORM = (function () {
  var b = window.TVS_ANDROID;

  function liste(seite) {
    return function (sprache) {
      var text = String(b.liste(seite, sprache));
      if (!text) throw new Error('Liste nicht lesbar');
      return JSON.parse(text);
    };
  }

  return {
    apps: liste('apps'),
    medien: liste('medien'),
    netzwerk: liste('netzwerk'),
    updates: liste('updates'),
    verbindung: function () { return String(b.verbindung()); },
    starte: function (seite, eintrag) {
      if (!b.starte(seite, eintrag.id)) throw new Error('Start fehlgeschlagen');
    },
    beenden: function () {
      /* Die Seite lebt im Hintergrund weiter und soll beim Wiederoeffnen vorn beginnen. */
      if (window.TVS_OBERFLAECHE) window.TVS_OBERFLAECHE.vonVorn();
      b.beende();
    },
    speicher: {
      lies: function (key) { return String(b.lies(key)); },
      schreibe: function (key, wert) { b.schreibe(key, wert); }
    }
  };
}());
