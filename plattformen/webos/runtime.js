/* webOS-Anbindung, ES3. Nur dokumentierte Schnittstellen:
   Connection Manager getStatus, window.close und HTML-Medienelemente.
   Eine App-Liste gibt es hier bewusst nicht, LG dokumentiert dafuer keine Schnittstelle. */
window.TVS_PLATTFORM = (function () {
  var DIENST = 'luna://com.palm.connectionmanager/getStatus';
  var netz = { zustand: 'unbekannt', wege: [] };
  var bruecken = [];

  function frageAb(fertig) {
    if (typeof window.PalmServiceBridge !== 'function') return;
    var b = new window.PalmServiceBridge();
    bruecken.push(b);
    b.onservicecallback = function (text) {
      var r;
      try { r = JSON.parse(text); } catch (e) { return; }
      if (r.returnValue === false) return;
      var wege = [];
      if (r.wired && r.wired.state === 'connected') wege.push('kabel');
      if (r.wifi && r.wifi.state === 'connected') wege.push('funk');
      if (typeof r.isInternetConnectionAvailable === 'boolean' || r.wired || r.wifi) {
        netz.zustand = wege.length || r.isInternetConnectionAvailable ? 'verbunden' : 'getrennt';
        netz.wege = wege;
        fertig();
      }
    };
    b.call(DIENST, '{"subscribe":true}');
  }

  return {
    beobachte: frageAb,
    verbindung: function () { return netz.zustand; },

    netzwerk: function () {
      var aus = [{ id: 'status', key: netz.zustand }];
      for (var i = 0; i < netz.wege.length; i += 1) aus.push({ id: netz.wege[i], key: netz.wege[i] });
      return aus;
    },

    updates: function () {
      var m = /Chrome\/([0-9.]+)/.exec(navigator.userAgent);
      var aus = [{ id: 'version', titel: 'TV-SMARTTV ' + (window.TVS_VERSION || '') }];
      aus.push({ id: 'system', titel: 'webOS', detail: m ? 'Chromium ' + m[1] : '' });
      aus.push({ id: 'weg', key: 'installer_updates' });
      return aus;
    },

    medien: function () { return window.TVS_WEB_MEDIEN.liste(); },

    starte: function (seite, eintrag) {
      if (seite === 'medien') window.TVS_WEB_MEDIEN.starte(eintrag);
    },

    beenden: function () {
      window.TVS_OBERFLAECHE.frage('beenden_frage', function () { window.close(); });
    }
  };
}());
