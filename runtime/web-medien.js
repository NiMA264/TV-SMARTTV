/* Medienbibliothek fuer Web-Plattformen ohne Zugriff auf lokale Dateien: gespeicherte Adressen. ES3. */
var TVS_WEB_MEDIEN = (function () {
  var KEY = 'tvs.medien';
  var GRENZE = 200;
  var ARTEN = [
    ['bild', /\.(jpe?g|png|gif|bmp|webp)$/i],
    ['musik', /\.(mp3|m4a|aac|wav|ogg|oga|flac)$/i],
    ['video', /\.(mp4|m4v|webm|mkv|mov|ts|m3u8)$/i]
  ];

  function adressen() {
    try {
      var roh = window.localStorage.getItem(KEY);
      return roh ? roh.split('\n') : [];
    } catch (e) {
      return [];
    }
  }

  function art(adresse) {
    var pfad = adresse.split(/[?#]/)[0];
    for (var i = 0; i < ARTEN.length; i += 1) {
      if (ARTEN[i][1].test(pfad)) return ARTEN[i][0];
    }
    return '';
  }

  function name(adresse) {
    var teil = adresse.split(/[?#]/)[0].split('/').pop();
    try { return decodeURIComponent(teil); } catch (e) { return teil; }
  }

  /* Liefert den Textschluessel des ersten Fehlers oder '' fuer eine gueltige Adresse. */
  function pruefe(adresse) {
    if (!adresse) return 'adresse_leer';
    var doppelpunkt = adresse.indexOf(':');
    var protokoll = doppelpunkt > 0 ? adresse.slice(0, doppelpunkt).toLowerCase() : '';
    if (protokoll !== 'http' && protokoll !== 'https') return 'adresse_protokoll';
    if (/\s/.test(adresse)) return 'adresse_leerzeichen';
    if (adresse.length > 2000) return 'adresse_lang';
    if (art(adresse) === '') return 'adresse_endung';
    return '';
  }

  function erlaubt(adresse) {
    return pruefe(adresse) === '';
  }

  function liste() {
    var gespeichert = adressen();
    var aus = [];
    for (var i = 0; i < gespeichert.length; i += 1) {
      var a = gespeichert[i];
      if (erlaubt(a)) aus.push({ id: 'm' + i, titel: name(a), detailKey: art(a), adresse: a, art: art(a) });
    }
    aus.push({ id: 'quelle', key: 'quelle' });
    if (gespeichert.length) aus.push({ id: 'entfernen', key: 'entfernen' });
    return aus;
  }

  function starte(e) {
    var ui = window.TVS_OBERFLAECHE;
    if (e.id === 'quelle') {
      /* Rueckgabe: '' = gespeichert, sonst Textschluessel des Grundes; der Dialog bleibt dann offen. */
      ui.eingabe('adresse', function (wert) {
        var a = String(wert).replace(/^\s+|\s+$/g, '');
        var grund = pruefe(a);
        if (grund) return grund;
        var alle = adressen();
        if (alle.length >= GRENZE) return 'medien_voll';
        alle.push(a);
        try {
          window.localStorage.setItem(KEY, alle.join('\n'));
        } catch (e) {
          return 'speichern_fehler';
        }
        ui.aktualisiere();
        return '';
      });
    } else if (e.id === 'entfernen') {
      window.localStorage.removeItem(KEY);
      ui.aktualisiere();
    } else if (e.adresse) {
      ui.spiele(e.art, e.adresse);
    }
  }

  return { liste: liste, starte: starte, erlaubt: erlaubt, pruefe: pruefe, art: art, GRENZE: GRENZE };
}());
