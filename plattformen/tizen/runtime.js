/* Tizen-Anbindung, ES3. Nur als Browser-Vorschau, an keinem Emulator oder Geraet getestet. */
window.TVS_PLATTFORM = {
  medien: function () { return window.TVS_WEB_MEDIEN.liste(); },

  starte: function (seite, eintrag) {
    if (seite === 'medien') window.TVS_WEB_MEDIEN.starte(eintrag);
  },

  beenden: function () {
    if (window.tizen && window.tizen.application) window.tizen.application.getCurrentApplication().exit();
  }
};
