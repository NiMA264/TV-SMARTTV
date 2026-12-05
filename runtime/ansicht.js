/* Gemeinsame Darstellung aller Web-Runtimes, ES3.
   Performance: feste Anzahl Knoten je Seite, beim Fokuswechsel aendern sich nur zwei Klassen,
   keine Animationen, keine Schatten. Fremde Titel landen nur als Text im DOM. */
(function () {
  var JE_SEITE = 9;
  var SPALTEN = TVS_KERN.spalten;
  /* Symbole ohne Namensraum: der HTML-Parser ergaenzt ihn. */
  var SYMBOLE = {
    apps: '<rect x="6" y="6" width="15" height="15" rx="3"/><rect x="27" y="6" width="15" height="15" rx="3"/><rect x="6" y="27" width="15" height="15" rx="3"/><rect x="27" y="27" width="15" height="15" rx="3"/>',
    medien: '<path d="M14 7 L40 24 L14 41 Z"/>',
    netzwerk: '<path d="M4 18 Q24 0 44 18 L39 23 Q24 10 9 23 Z"/><path d="M13 27 Q24 17 35 27 L30 32 Q24 27 18 32 Z"/><circle cx="24" cy="39" r="5"/>',
    updates: '<path d="M24 4 L41 22 H30 V35 H18 V22 H7 Z"/><rect x="7" y="39" width="34" height="5" rx="2"/>',
    einstellungen: '<rect x="5" y="10" width="38" height="5" rx="2"/><circle cx="17" cy="12.5" r="7"/><rect x="5" y="32" width="38" height="5" rx="2"/><circle cx="31" cy="34.5" r="7"/>'
  };

  function ignoriere(tu) {
    try { return tu(); } catch (e) { return undefined; }
  }

  function zahl2(n) { return (n < 10 ? '0' : '') + n; }

  function element(id) { return document.getElementById(id); }

  function leere(knoten) {
    while (knoten.firstChild) knoten.removeChild(knoten.firstChild);
  }

  function schreibe(knoten, text) {
    if (knoten.tvsText === text) return;
    var erster = knoten.firstChild;
    /* Textknoten behalten: neue Knoten je Tastendruck loesen auf schwachen Geraeten Speicherbereinigung aus. */
    if (erster && erster.nodeType === 3 && !erster.nextSibling) {
      erster.data = text;
    } else {
      leere(knoten);
      knoten.appendChild(document.createTextNode(text));
    }
    knoten.tvsText = text;
  }

  var host = window.TVS_PLATTFORM || {};
  var speicher = host.speicher || {
    lies: function (key) { return ignoriere(function () { return window.localStorage.getItem('tvs.' + key); }); },
    schreibe: function (key, wert) { ignoriere(function () { window.localStorage.setItem('tvs.' + key, wert); }); }
  };
  var gespeichert = ignoriere(function () { return speicher.lies('sprache'); });
  var sprache = gespeichert || String(navigator.language || '').slice(0, 2);
  var gross = ignoriere(function () { return speicher.lies('gross'); }) === '1';

  /* Darstellungsstufe (B3): 0 flach, 1 Glas, 2 Milchglas, 3 raeumlich. Begonnen wird mit der hoechsten
     Stufe, die die Engine laut Funktionspruefung kann (ohne requestAnimationFrame: 0, weil nicht
     messbar). Gemessen wird bei echten Tastendruecken die Zeit von Taste bis Bild (zwei Frames). Liegt
     p95 aus 20 Proben bei 100 ms oder mehr, faellt die Stufe um eins und das Ergebnis wird je Engine
     gemerkt. Aufwaerts geht es nie von selbst. 'stufe_fest' (0-3) legt die Stufe fest, ohne Messung. */
  var STUFE_KLASSEN = ['', ' glas1', ' glas1 glas2', ' glas1 glas2 raum'];
  var GRENZE_MS = 100;
  var PROBEN = 20;
  function kannStufe() {
    if (!window.requestAnimationFrame) return 0;
    var css = window.CSS;
    if (!css || !css.supports) return 1;
    var unschaerfe = ignoriere(function () {
      return css.supports('backdrop-filter', 'blur(2px)') || css.supports('-webkit-backdrop-filter', 'blur(2px)');
    });
    if (!unschaerfe) return 1;
    return ignoriere(function () { return css.supports('transform', 'translateY(1px)'); }) ? 3 : 2;
  }
  var hoechsteStufe = kannStufe();
  var engine = String(navigator.userAgent || '');
  var fest = ignoriere(function () { return speicher.lies('stufe_fest'); });
  var stufeFest = /^[0-3]$/.test(fest || '');
  var stufe = hoechsteStufe;
  if (stufeFest) {
    stufe = Math.min(Number(fest), hoechsteStufe);
  } else {
    var gemerkt = String(ignoriere(function () { return speicher.lies('stufe'); }) || '');
    var trenn = gemerkt.indexOf('|');
    if (trenn === 1 && gemerkt.slice(2) === engine) stufe = Math.min(Number(gemerkt.charAt(0)), hoechsteStufe);
  }
  var proben = [];
  var letzterRueckfall = null;

  function jetztMs() {
    return window.performance && window.performance.now ? window.performance.now() : new Date().getTime();
  }

  function koerperKlasse() {
    document.body.className = 'seite-' + z.seite + (z.gross ? ' gross' : '') + STUFE_KLASSEN[stufe];
  }

  function nimmProbe(ms) {
    if (stufeFest || stufe === 0) return;
    proben.push(ms);
    if (proben.length > PROBEN) proben.shift();
    if (proben.length < PROBEN) return;
    var sortiert = proben.slice(0).sort(function (a, b) { return a - b; });
    var p95 = sortiert[Math.ceil(0.95 * sortiert.length) - 1];
    if (p95 < GRENZE_MS) return;
    letzterRueckfall = Math.round(p95);
    stufe -= 1;
    proben = [];
    koerperKlasse();
    ignoriere(function () { speicher.schreibe('stufe', stufe + '|' + engine); });
  }

  /* Taste bis Bild wie in den Abnahmen: naechster Frame, danach setTimeout 0. Immer nur eine Messung
     zugleich (sonst misst eine dichte Tastenfolge den eigenen Stau), nicht bei verdeckter Seite. */
  var messungLaeuft = false;
  function messeBild(beginn) {
    if (stufeFest || stufe === 0 || messungLaeuft || document.hidden) return;
    messungLaeuft = true;
    window.requestAnimationFrame(function () {
      window.setTimeout(function () {
        messungLaeuft = false;
        if (!document.hidden) nimmProbe(jetztMs() - beginn);
      }, 0);
    });
  }

  var app = TVS_KERN.erstelle(host, sprache, gross);
  var z = app.zustand;
  var liste = element('liste');
  var titel = element('titel');
  var info = element('info');
  var meldung = element('meldung');
  var blatt = element('blatt');
  var netz = element('netz');
  var uhr = element('uhr');
  var ebene = element('ebene');
  var kacheln = [];
  var stand = { seite: '', blatt: -1, sprache: '', gross: null, liste: null, fokus: -1 };
  var modal = null;
  /* Gehaltene Taste: Ein Eingabefeld bekommt den Fokus erst, wenn sie losgelassen ist. Sonst oeffnet
     das Fernsehsystem die Bildschirmtastatur noch waehrend des OK-Drucks, der Rest des Drucks landet
     dort und tippt die markierte Taste als fremdes Zeichen vor die Eingabe (nachgewiesen 0.8.0, B1). */
  var gehalten = false;
  var gehaltenCode = -1;
  var nachLoslassen = null;
  /* Gehaltene Pfeiltasten: hoechstens eine Wiederholung je 100 ms (gemessen an der Erzeugungszeit
     des Ereignisses). Sonst stauen sich auf langsamen Geraeten Wiederholungen und die Markierung
     laeuft nach dem Loslassen weiter. Einzelne Tastendruecke werden nie verworfen. */
  var WIEDERHOLUNG_MS = 100;
  var letzteWiederholung = -1;

  function fokussiereFeld(feld) {
    if (gehalten) nachLoslassen = function () { if (modal && modal.eingabe) feld.focus(); };
    else feld.focus();
  }

  function klick(platz) {
    return function () {
      app.fokussiere(stand.blatt * JE_SEITE + platz);
      druecke('ok');
    };
  }

  function netzzustand() {
    var wert = host.verbindung && ignoriere(function () { return host.verbindung(); });
    if (wert !== 'verbunden' && wert !== 'getrennt') wert = 'unbekannt';
    netz.className = 'chip ' + wert;
    schreibe(netz, app.text(wert));
  }

  function zeit() {
    var d = new Date();
    schreibe(uhr, zahl2(d.getHours()) + ':' + zahl2(d.getMinutes()));
  }

  /* Die neun Kacheln gibt es genau einmal. Beim Blaettern wechseln nur ihre Texte. */
  var plaetze = [];
  var reihen = [];
  (function () {
    for (var i = 0; i < JE_SEITE; i += 1) {
      if (i % SPALTEN === 0) {
        var reihe = document.createElement('div');
        reihe.className = 'reihe';
        reihe.setAttribute('role', 'presentation');
        reihen.push(reihe);
      }
      var k = document.createElement('div');
      k.className = 'kachel';
      k.setAttribute('role', 'option');
      k.setAttribute('tabindex', '-1');
      var p = { k: k, zeichen: document.createElement('div'), name: document.createElement('div'), detail: document.createElement('div') };
      p.zeichen.className = 'zeichen';
      p.zeichen.setAttribute('aria-hidden', 'true');
      p.name.className = 'name';
      p.detail.className = 'detail';
      k.appendChild(p.zeichen);
      k.appendChild(p.name);
      k.appendChild(p.detail);
      k.onclick = klick(i);
      plaetze.push(p);
    }
  }());

  function fuelle(nr, eintrag) {
    var p = plaetze[nr];
    if (p.titel !== eintrag.titel) {
      p.titel = eintrag.titel;
      p.k.setAttribute('aria-label', eintrag.titel);
      schreibe(p.name, eintrag.titel);
    }
    var symbol = z.seite === 'start' && SYMBOLE[eintrag.id] ? eintrag.id : '';
    if (symbol) {
      if (p.symbol !== symbol) {
        p.zeichen.innerHTML = '<svg viewBox="0 0 48 48" focusable="false">' + SYMBOLE[symbol] + '</svg>';
        p.zeichen.tvsText = null;
      }
    } else {
      schreibe(p.zeichen, eintrag.titel.charAt(0).toUpperCase());
    }
    p.symbol = symbol;
    schreibe(p.detail, eintrag.detail || '');
    if (!p.k.parentNode) reihen[Math.floor(nr / SPALTEN)].appendChild(p.k);
    return p.k;
  }

  function markiere() {
    var ab = stand.blatt * JE_SEITE;
    var alt = kacheln[stand.fokus - ab];
    if (alt) {
      alt.className = 'kachel';
      alt.setAttribute('aria-selected', 'false');
    }
    var neu = kacheln[z.fokus - ab];
    if (neu) {
      neu.className = 'kachel fokus';
      neu.setAttribute('aria-selected', 'true');
      if (!modal && neu.focus) neu.focus();
    }
    stand.fokus = z.fokus;
    var e = z.eintraege[z.fokus];
    schreibe(info, e ? (e.detail || e.titel) : '');
  }

  function zeichne() {
    var nr = Math.floor(z.fokus / JE_SEITE);
    var neu = stand.seite !== z.seite || stand.blatt !== nr || stand.sprache !== z.sprache ||
      stand.gross !== z.gross || stand.liste !== z.eintraege;
    if (neu) {
      var andereAnsicht = stand.seite !== z.seite || stand.sprache !== z.sprache || stand.gross !== z.gross;
      if (kacheln.length && stand.fokus >= 0) {
        var markiert = kacheln[stand.fokus - stand.blatt * JE_SEITE];
        if (markiert) {
          markiert.className = 'kachel';
          markiert.setAttribute('aria-selected', 'false');
        }
      }
      stand.seite = z.seite;
      stand.blatt = nr;
      stand.sprache = z.sprache;
      stand.gross = z.gross;
      stand.liste = z.eintraege;
      stand.fokus = -1;
      if (andereAnsicht) {
        koerperKlasse();
        document.documentElement.lang = z.sprache;
        schreibe(titel, app.text(z.seite));
        netzzustand();
      }
      var ab = nr * JE_SEITE;
      var bis = Math.min(z.eintraege.length, ab + JE_SEITE);
      kacheln.length = 0;
      for (var i = 0; i < JE_SEITE; i += 1) {
        if (ab + i < bis) kacheln.push(fuelle(i, z.eintraege[ab + i]));
        else if (plaetze[i].k.parentNode) plaetze[i].k.parentNode.removeChild(plaetze[i].k);
      }
      /* Leere Reihen gehoeren nicht ins DOM: der Barrierefreiheitsbaum des WebView
         uebersieht Kacheln, die in eine leer vorhandene Reihe nachgetragen werden. */
      for (var r = 0; r < reihen.length; r += 1) {
        var drin = reihen[r].parentNode === liste;
        if (reihen[r].firstChild && !drin) liste.appendChild(reihen[r]);
        else if (!reihen[r].firstChild && drin) liste.removeChild(reihen[r]);
      }
      var blaetter = Math.ceil(z.eintraege.length / JE_SEITE);
      schreibe(blatt, blaetter > 1 ? (nr + 1) + ' / ' + blaetter : '');
    }
    schreibe(meldung, z.meldung);
    markiere();
  }

  function druecke(taste) {
    if (modal) {
      modal.druecke(taste);
      return;
    }
    var vorher = z.sprache;
    var schrift = z.gross;
    app.druecke(taste);
    if (vorher !== z.sprache) ignoriere(function () { speicher.schreibe('sprache', z.sprache); });
    if (schrift !== z.gross) ignoriere(function () { speicher.schreibe('gross', z.gross ? '1' : '0'); });
    zeichne();
  }

  function schliesse() {
    if (modal && modal.ende) ignoriere(modal.ende);
    modal = null;
    leere(ebene);
    ebene.className = '';
    document.body.focus();
    markiere();
  }

  function oeffne(art, steuerung) {
    modal = steuerung;
    leere(ebene);
    ebene.className = 'offen ' + art;
  }

  /* Dialoge, die Plattformmodule benutzen duerfen. */
  window.TVS_OBERFLAECHE = {
    vonVorn: function () { app.fokussiere(0); },

    /* Diagnose fuer Abnahmen: gewaehlte und hoechstmoegliche Stufe, Proben seit dem letzten Wechsel. */
    stufe: function () {
      return { stufe: stufe, hoechste: hoechsteStufe, fest: stufeFest, proben: proben.length, rueckfallP95: letzterRueckfall };
    },

    aktualisiere: function () {
      app.aktualisiere();
      netzzustand();
      zeichne();
    },

    frage: function (key, ja) {
      var wahl = 1;
      var knoepfe = [];
      function zeige() {
        for (var i = 0; i < knoepfe.length; i += 1) {
          knoepfe[i].className = i === wahl ? 'knopf fokus' : 'knopf';
          knoepfe[i].setAttribute('aria-selected', i === wahl ? 'true' : 'false');
        }
        knoepfe[wahl].focus();
      }
      function bestaetige() {
        var weiter = wahl === 0;
        schliesse();
        if (weiter) ja();
      }
      oeffne('dialog', {
        druecke: function (taste) {
          if (taste === 'links') { wahl = 0; zeige(); }
          if (taste === 'rechts') { wahl = 1; zeige(); }
          if (taste === 'ok') bestaetige();
          if (taste === 'zurueck') schliesse();
        }
      });
      var text = document.createElement('p');
      schreibe(text, app.text(key));
      ebene.appendChild(text);
      var namen = ['ja', 'nein'];
      for (var i = 0; i < namen.length; i += 1) {
        var k = document.createElement('div');
        k.setAttribute('role', 'option');
        k.setAttribute('tabindex', '-1');
        schreibe(k, app.text(namen[i]));
        k.onclick = (function (n) {
          return function () { wahl = n; bestaetige(); };
        }(i));
        ebene.appendChild(k);
        knoepfe.push(k);
      }
      zeige();
    },

    /* fertig(wert) prueft und speichert. Gibt es einen Textschluessel zurueck, bleibt der Dialog
       offen und zeigt den Grund; so geht keine Eingabe lautlos verloren. */
    eingabe: function (key, fertig) {
      var feld = document.createElement('input');
      var fehler = document.createElement('div');
      oeffne('dialog', {
        eingabe: true,
        druecke: function (taste) {
          if (taste === 'ok') {
            var grund = fertig(feld.value);
            if (grund) {
              schreibe(fehler, app.text(grund));
              fehler.className = 'sichtbar';
              fokussiereFeld(feld);
              return;
            }
            schliesse();
          }
          if (taste === 'zurueck') schliesse();
        },
        ende: function () { feld.blur(); }
      });
      var text = document.createElement('p');
      schreibe(text, app.text(key));
      ebene.appendChild(text);
      feld.type = 'text';
      feld.id = 'eingabe';
      ebene.appendChild(feld);
      var hilfe = document.createElement('div');
      hilfe.id = 'eingabe_hilfe';
      schreibe(hilfe, app.text('eingabe_hilfe'));
      ebene.appendChild(hilfe);
      fehler.id = 'eingabe_fehler';
      fehler.setAttribute('role', 'alert');
      ebene.appendChild(fehler);
      fokussiereFeld(feld);
    },

    spiele: function (art, adresse) {
      var tag = art === 'bild' ? 'img' : (art === 'musik' ? 'audio' : 'video');
      var m = document.createElement(tag);
      oeffne('spieler', {
        druecke: function (taste) {
          if (taste === 'zurueck') schliesse();
          if (taste === 'ok' && m.play) {
            if (m.paused) m.play(); else m.pause();
          }
        },
        ende: function () {
          if (m.pause) m.pause();
          m.removeAttribute('src');
          if (m.load) m.load();
        }
      });
      m.onerror = function () {
        schliesse();
        z.meldung = app.text('fehler');
        schreibe(meldung, z.meldung);
      };
      m.id = 'medium';
      if (tag !== 'img') m.controls = true;
      m.src = adresse;
      ebene.appendChild(m);
      if (m.play) {
        var start = m.play();
        if (start && start.then) start.then(null, function () { if (modal) m.onerror(); });
      }
    }
  };

  /* Einstieg fuer native Huellen, die Tasten selbst abfangen. */
  window.TVS_DRUECKE = function (taste) {
    var beginn = jetztMs();
    druecke(taste);
    messeBild(beginn);
  };

  document.onkeydown = function (ereignis) {
    var e = ereignis || window.event;
    /* Nur Engines ohne e.repeat: keydown ohne keyup dazwischen gilt als Wiederholung. Wer e.repeat
       kennt, wird nur danach beurteilt, damit ein verlorenes keyup keinen echten Druck verschluckt. */
    var wiederholt = e.repeat === undefined ? (gehalten && e.keyCode === gehaltenCode) : !!e.repeat;
    gehalten = true;
    gehaltenCode = e.keyCode;
    var taste = TVS_KERN.taste(window.TVS_TASTEN, e.keyCode);
    if (!taste) return true;
    /* Im Eingabefeld bewegen Pfeile den Cursor, Ruecktaste loescht. */
    if (modal && modal.eingabe && ((taste !== 'ok' && taste !== 'zurueck') || e.keyCode === 8)) return true;
    if (e.preventDefault) e.preventDefault();
    if (wiederholt) {
      if (taste === 'ok' || taste === 'zurueck') return false;
      var jetzt = e.timeStamp || new Date().getTime();
      if (letzteWiederholung >= 0 && jetzt >= letzteWiederholung && jetzt - letzteWiederholung < WIEDERHOLUNG_MS) return false;
      letzteWiederholung = jetzt;
    } else {
      letzteWiederholung = -1;
    }
    var beginn = jetztMs();
    druecke(taste);
    messeBild(beginn);
    return false;
  };

  document.onkeyup = function () {
    gehalten = false;
    gehaltenCode = -1;
    var weiter = nachLoslassen;
    nachLoslassen = null;
    if (weiter) weiter();
    return true;
  };

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) window.TVS_OBERFLAECHE.aktualisiere();
  }, false);

  if (host.beobachte) {
    ignoriere(function () {
      host.beobachte(function () { window.TVS_OBERFLAECHE.aktualisiere(); });
    });
  }

  zeit();
  window.setInterval(zeit, 30000);
  zeichne();
}());
