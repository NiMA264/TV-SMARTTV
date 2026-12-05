/* Bedienlogik ohne DOM und ohne Plattformwissen.
   Bewusst ES3: alte TV-Browser kennen weder let, Pfeilfunktionen noch JSON-Hilfen. */
var TVS_KERN = (function () {
  /* TEXTE:ANFANG (erzeugt aus texte.json: npm run texte) */
  var TEXTE = {
    "de": {"start":"Start","apps":"Apps","medien":"Medien","netzwerk":"Netzwerk","updates":"Updates","einstellungen":"Einstellungen","apps_info":"Installierte Apps \u00f6ffnen","medien_info":"Videos, Musik und Bilder","netzwerk_info":"Verbindung pr\u00fcfen","updates_info":"Version und Updateweg","einstellungen_info":"Sprache und Schriftgr\u00f6\u00dfe","fehlt":"Auf diesem Ger\u00e4t noch nicht verf\u00fcgbar","leer":"Keine Eintr\u00e4ge","fehler":"Das hat nicht funktioniert","sprache":"Sprache: Deutsch","gross":"Schrift: gro\u00df","normal":"Schrift: normal","verbunden":"Verbunden","getrennt":"Nicht verbunden","unbekannt":"Zustand unbekannt","kabel":"Kabel","funk":"WLAN","netz_einrichten":"Netzwerk einrichten","installer_updates":"Updates kommen \u00fcber den Installer","zugriff":"Zugriff auf Medien erlauben","quelle":"Medienadresse hinzuf\u00fcgen","entfernen":"Medienadressen l\u00f6schen","adresse":"Adresse einer Video-, Musik- oder Bilddatei","beenden_frage":"TV-SMARTTV beenden?","ja":"Beenden","nein":"Bleiben","video":"Video","musik":"Musik","bild":"Bild","eingabe_hilfe":"Tastatur mit Zur\u00fcck schlie\u00dfen, dann OK zum Speichern","systemart":"Art: App","systemart_info":"Kein Launcher, kein System","adresse_leer":"Bitte eine Adresse eingeben","adresse_protokoll":"Die Adresse muss mit http oder https beginnen","adresse_leerzeichen":"Die Adresse darf keine Leerzeichen enthalten","adresse_lang":"Die Adresse ist zu lang (h\u00f6chstens 2000 Zeichen)","adresse_endung":"Unbekannte Dateiart: bitte eine Video-, Musik- oder Bilddatei angeben","medien_voll":"Die Liste ist voll (200 Adressen). Bitte zuerst Eintr\u00e4ge l\u00f6schen","speichern_fehler":"Die Adresse konnte nicht gespeichert werden","impressum":"Impressum","datenschutz":"Datenschutz","datenschutz_info":"Keine \u00dcbertragung an Server von TV-SMARTTV. Einstellungen und Medienadressen bleiben auf diesem Ger\u00e4t.","impressum_info":"NIMAIUM \u2013 TV-SMARTTV. Impressums- und Kontaktangaben werden lokal gepflegt und sind nicht Teil des \u00f6ffentlichen Quellcodes."},
    "en": {"start":"Home","apps":"Apps","medien":"Media","netzwerk":"Network","updates":"Updates","einstellungen":"Settings","apps_info":"Open installed apps","medien_info":"Videos, music and pictures","netzwerk_info":"Check the connection","updates_info":"Version and update path","einstellungen_info":"Language and text size","fehlt":"Not available on this device yet","leer":"No entries","fehler":"That did not work","sprache":"Language: English","gross":"Text size: large","normal":"Text size: normal","verbunden":"Connected","getrennt":"Not connected","unbekannt":"State unknown","kabel":"Wired","funk":"Wi-Fi","netz_einrichten":"Set up network","installer_updates":"Updates come from the installer","zugriff":"Allow access to media","quelle":"Add media address","entfernen":"Delete media addresses","adresse":"Address of a video, music or picture file","beenden_frage":"Exit TV-SMARTTV?","ja":"Exit","nein":"Stay","video":"Video","musik":"Music","bild":"Picture","eingabe_hilfe":"Close the keyboard with Back, then press OK to save","systemart":"Type: app","systemart_info":"Not a launcher, not an OS","adresse_leer":"Please enter an address","adresse_protokoll":"The address must start with http or https","adresse_leerzeichen":"The address must not contain spaces","adresse_lang":"The address is too long (2000 characters at most)","adresse_endung":"Unknown file type: please enter a video, music or picture file","medien_voll":"The list is full (200 addresses). Please delete entries first","speichern_fehler":"The address could not be saved","impressum":"Legal notice","datenschutz":"Privacy","datenschutz_info":"No data is sent to TV-SMARTTV servers. Settings and media addresses stay on this device.","impressum_info":"NIMAIUM \u2013 TV-SMARTTV. Impressums- und Kontaktangaben werden lokal gepflegt und sind nicht Teil des \u00f6ffentlichen Quellcodes."},
    "fr": {"start":"Accueil","apps":"Applications","medien":"M\u00e9dias","netzwerk":"R\u00e9seau","updates":"Mises \u00e0 jour","einstellungen":"R\u00e9glages","apps_info":"Ouvrir les applications install\u00e9es","medien_info":"Vid\u00e9os, musique et images","netzwerk_info":"V\u00e9rifier la connexion","updates_info":"Version et mises \u00e0 jour","einstellungen_info":"Langue et taille du texte","fehlt":"Pas encore disponible sur cet appareil","leer":"Aucun \u00e9l\u00e9ment","fehler":"Cela n\u2019a pas fonctionn\u00e9","sprache":"Langue : Fran\u00e7ais","gross":"Texte : grand","normal":"Texte : normal","verbunden":"Connect\u00e9","getrennt":"Non connect\u00e9","unbekannt":"\u00c9tat inconnu","kabel":"Filaire","funk":"Wi-Fi","netz_einrichten":"Configurer le r\u00e9seau","installer_updates":"Les mises \u00e0 jour passent par l\u2019installateur","zugriff":"Autoriser l\u2019acc\u00e8s aux m\u00e9dias","quelle":"Ajouter une adresse","entfernen":"Supprimer les adresses","adresse":"Adresse d\u2019une vid\u00e9o, d\u2019un son ou d\u2019une image","beenden_frage":"Quitter TV-SMARTTV ?","ja":"Quitter","nein":"Rester","video":"Vid\u00e9o","musik":"Musique","bild":"Image","eingabe_hilfe":"Fermez le clavier avec Retour, puis OK pour enregistrer","systemart":"Type : application","systemart_info":"Ni lanceur, ni syst\u00e8me","adresse_leer":"Veuillez saisir une adresse","adresse_protokoll":"L\u2019adresse doit commencer par http ou https","adresse_leerzeichen":"L\u2019adresse ne doit pas contenir d\u2019espaces","adresse_lang":"L\u2019adresse est trop longue (2000 caract\u00e8res au maximum)","adresse_endung":"Type de fichier inconnu : indiquez une vid\u00e9o, un son ou une image","medien_voll":"La liste est pleine (200 adresses). Supprimez d\u2019abord des entr\u00e9es","speichern_fehler":"Impossible d\u2019enregistrer l\u2019adresse","impressum":"Mentions l\u00e9gales","datenschutz":"Confidentialit\u00e9","datenschutz_info":"Aucune donn\u00e9e envoy\u00e9e aux serveurs de TV-SMARTTV. R\u00e9glages et adresses restent sur cet appareil.","impressum_info":"NIMAIUM \u2013 TV-SMARTTV. Impressums- und Kontaktangaben werden lokal gepflegt und sind nicht Teil des \u00f6ffentlichen Quellcodes."},
    "es": {"start":"Inicio","apps":"Aplicaciones","medien":"Medios","netzwerk":"Red","updates":"Actualizaciones","einstellungen":"Ajustes","apps_info":"Abrir aplicaciones instaladas","medien_info":"V\u00eddeos, m\u00fasica e im\u00e1genes","netzwerk_info":"Comprobar la conexi\u00f3n","updates_info":"Versi\u00f3n y actualizaciones","einstellungen_info":"Idioma y tama\u00f1o del texto","fehlt":"A\u00fan no disponible en este dispositivo","leer":"No hay elementos","fehler":"No ha funcionado","sprache":"Idioma: Espa\u00f1ol","gross":"Texto: grande","normal":"Texto: normal","verbunden":"Conectado","getrennt":"Sin conexi\u00f3n","unbekannt":"Estado desconocido","kabel":"Cable","funk":"Wi-Fi","netz_einrichten":"Configurar la red","installer_updates":"Las actualizaciones llegan con el instalador","zugriff":"Permitir acceso a los medios","quelle":"A\u00f1adir una direcci\u00f3n","entfernen":"Borrar las direcciones","adresse":"Direcci\u00f3n de un v\u00eddeo, audio o imagen","beenden_frage":"\u00bfSalir de TV-SMARTTV?","ja":"Salir","nein":"Quedarse","video":"V\u00eddeo","musik":"M\u00fasica","bild":"Imagen","eingabe_hilfe":"Cierra el teclado con Atr\u00e1s y pulsa OK para guardar","systemart":"Tipo: aplicaci\u00f3n","systemart_info":"Ni lanzador ni sistema","adresse_leer":"Introduzca una direcci\u00f3n","adresse_protokoll":"La direcci\u00f3n debe empezar por http o https","adresse_leerzeichen":"La direcci\u00f3n no puede contener espacios","adresse_lang":"La direcci\u00f3n es demasiado larga (m\u00e1ximo 2000 caracteres)","adresse_endung":"Tipo de archivo desconocido: indique un v\u00eddeo, audio o imagen","medien_voll":"La lista est\u00e1 llena (200 direcciones). Elimine primero algunas entradas","speichern_fehler":"No se pudo guardar la direcci\u00f3n","impressum":"Aviso legal","datenschutz":"Privacidad","datenschutz_info":"No se env\u00edan datos a servidores de TV-SMARTTV. Ajustes y direcciones se quedan en este dispositivo.","impressum_info":"NIMAIUM \u2013 TV-SMARTTV. Impressums- und Kontaktangaben werden lokal gepflegt und sind nicht Teil des \u00f6ffentlichen Quellcodes."},
    "it": {"start":"Home","apps":"App","medien":"Contenuti","netzwerk":"Rete","updates":"Aggiornamenti","einstellungen":"Impostazioni","apps_info":"Apri le app installate","medien_info":"Video, musica e immagini","netzwerk_info":"Controlla la connessione","updates_info":"Versione e aggiornamenti","einstellungen_info":"Lingua e dimensione del testo","fehlt":"Non ancora disponibile su questo dispositivo","leer":"Nessun elemento","fehler":"Operazione non riuscita","sprache":"Lingua: Italiano","gross":"Testo: grande","normal":"Testo: normale","verbunden":"Connesso","getrennt":"Non connesso","unbekannt":"Stato sconosciuto","kabel":"Cavo","funk":"Wi-Fi","netz_einrichten":"Configura la rete","installer_updates":"Gli aggiornamenti arrivano dall\u2019installer","zugriff":"Consenti accesso ai contenuti","quelle":"Aggiungi un indirizzo","entfernen":"Elimina gli indirizzi","adresse":"Indirizzo di un video, audio o immagine","beenden_frage":"Uscire da TV-SMARTTV?","ja":"Esci","nein":"Resta","video":"Video","musik":"Musica","bild":"Immagine","eingabe_hilfe":"Chiudi la tastiera con Indietro, poi OK per salvare","systemart":"Tipo: app","systemart_info":"N\u00e9 launcher n\u00e9 sistema","adresse_leer":"Inserire un indirizzo","adresse_protokoll":"L\u2019indirizzo deve iniziare con http o https","adresse_leerzeichen":"L\u2019indirizzo non pu\u00f2 contenere spazi","adresse_lang":"L\u2019indirizzo \u00e8 troppo lungo (massimo 2000 caratteri)","adresse_endung":"Tipo di file sconosciuto: indicare un video, audio o immagine","medien_voll":"L\u2019elenco \u00e8 pieno (200 indirizzi). Eliminare prima alcune voci","speichern_fehler":"Impossibile salvare l\u2019indirizzo","impressum":"Note legali","datenschutz":"Privacy","datenschutz_info":"Nessun dato inviato ai server di TV-SMARTTV. Impostazioni e indirizzi restano su questo dispositivo.","impressum_info":"NIMAIUM \u2013 TV-SMARTTV. Impressums- und Kontaktangaben werden lokal gepflegt und sind nicht Teil des \u00f6ffentlichen Quellcodes."},
    "pt": {"start":"In\u00edcio","apps":"Aplicativos","medien":"M\u00eddia","netzwerk":"Rede","updates":"Atualiza\u00e7\u00f5es","einstellungen":"Configura\u00e7\u00f5es","apps_info":"Abrir aplicativos instalados","medien_info":"V\u00eddeos, m\u00fasica e imagens","netzwerk_info":"Verificar a conex\u00e3o","updates_info":"Vers\u00e3o e atualiza\u00e7\u00f5es","einstellungen_info":"Idioma e tamanho do texto","fehlt":"Ainda n\u00e3o dispon\u00edvel neste aparelho","leer":"Nenhum item","fehler":"N\u00e3o funcionou","sprache":"Idioma: Portugu\u00eas","gross":"Texto: grande","normal":"Texto: normal","verbunden":"Conectado","getrennt":"Sem conex\u00e3o","unbekannt":"Estado desconhecido","kabel":"Cabo","funk":"Wi-Fi","netz_einrichten":"Configurar a rede","installer_updates":"As atualiza\u00e7\u00f5es v\u00eam pelo instalador","zugriff":"Permitir acesso \u00e0 m\u00eddia","quelle":"Adicionar um endere\u00e7o","entfernen":"Apagar os endere\u00e7os","adresse":"Endere\u00e7o de um v\u00eddeo, \u00e1udio ou imagem","beenden_frage":"Sair do TV-SMARTTV?","ja":"Sair","nein":"Ficar","video":"V\u00eddeo","musik":"M\u00fasica","bild":"Imagem","eingabe_hilfe":"Feche o teclado com Voltar e pressione OK para salvar","systemart":"Tipo: aplicativo","systemart_info":"Nem launcher, nem sistema","adresse_leer":"Introduza um endere\u00e7o","adresse_protokoll":"O endere\u00e7o deve come\u00e7ar por http ou https","adresse_leerzeichen":"O endere\u00e7o n\u00e3o pode conter espa\u00e7os","adresse_lang":"O endere\u00e7o \u00e9 demasiado longo (m\u00e1ximo 2000 caracteres)","adresse_endung":"Tipo de ficheiro desconhecido: indique um v\u00eddeo, \u00e1udio ou imagem","medien_voll":"A lista est\u00e1 cheia (200 endere\u00e7os). Elimine primeiro algumas entradas","speichern_fehler":"N\u00e3o foi poss\u00edvel guardar o endere\u00e7o","impressum":"Aviso legal","datenschutz":"Privacidade","datenschutz_info":"Nenhum dado \u00e9 enviado a servidores do TV-SMARTTV. Configura\u00e7\u00f5es e endere\u00e7os ficam neste dispositivo.","impressum_info":"NIMAIUM \u2013 TV-SMARTTV. Impressums- und Kontaktangaben werden lokal gepflegt und sind nicht Teil des \u00f6ffentlichen Quellcodes."},
    "tr": {"start":"Ana sayfa","apps":"Uygulamalar","medien":"Medya","netzwerk":"A\u011f","updates":"G\u00fcncellemeler","einstellungen":"Ayarlar","apps_info":"Y\u00fckl\u00fc uygulamalar\u0131 a\u00e7","medien_info":"Videolar, m\u00fczik ve resimler","netzwerk_info":"Ba\u011flant\u0131y\u0131 kontrol et","updates_info":"S\u00fcr\u00fcm ve g\u00fcncellemeler","einstellungen_info":"Dil ve yaz\u0131 boyutu","fehlt":"Bu cihazda hen\u00fcz kullan\u0131lam\u0131yor","leer":"\u00d6\u011fe yok","fehler":"\u0130\u015flem ba\u015far\u0131s\u0131z oldu","sprache":"Dil: T\u00fcrk\u00e7e","gross":"Yaz\u0131: b\u00fcy\u00fck","normal":"Yaz\u0131: normal","verbunden":"Ba\u011fl\u0131","getrennt":"Ba\u011fl\u0131 de\u011fil","unbekannt":"Durum bilinmiyor","kabel":"Kablolu","funk":"Wi-Fi","netz_einrichten":"A\u011f\u0131 ayarla","installer_updates":"G\u00fcncellemeler y\u00fckleyici ile gelir","zugriff":"Medya eri\u015fimine izin ver","quelle":"Adres ekle","entfernen":"Adresleri sil","adresse":"Video, ses veya resim adresi","beenden_frage":"TV-SMARTTV kapat\u0131ls\u0131n m\u0131?","ja":"Kapat","nein":"Kal","video":"Video","musik":"M\u00fczik","bild":"Resim","eingabe_hilfe":"Klavyeyi Geri ile kapat\u0131n, kaydetmek i\u00e7in OK\u2019e bas\u0131n","systemart":"T\u00fcr: uygulama","systemart_info":"Ba\u015flat\u0131c\u0131 veya sistem de\u011fil","adresse_leer":"L\u00fctfen bir adres girin","adresse_protokoll":"Adres http veya https ile ba\u015flamal\u0131d\u0131r","adresse_leerzeichen":"Adres bo\u015fluk i\u00e7eremez","adresse_lang":"Adres \u00e7ok uzun (en fazla 2000 karakter)","adresse_endung":"Bilinmeyen dosya t\u00fcr\u00fc: l\u00fctfen video, ses veya resim girin","medien_voll":"Liste dolu (200 adres). L\u00fctfen \u00f6nce kay\u0131tlar\u0131 silin","speichern_fehler":"Adres kaydedilemedi","impressum":"K\u00fcnye","datenschutz":"Gizlilik","datenschutz_info":"TV-SMARTTV sunucular\u0131na veri g\u00f6nderilmez. Ayarlar ve medya adresleri bu cihazda kal\u0131r.","impressum_info":"NIMAIUM \u2013 TV-SMARTTV. Impressums- und Kontaktangaben werden lokal gepflegt und sind nicht Teil des \u00f6ffentlichen Quellcodes."},
    "pl": {"start":"Ekran g\u0142\u00f3wny","apps":"Aplikacje","medien":"Multimedia","netzwerk":"Sie\u0107","updates":"Aktualizacje","einstellungen":"Ustawienia","apps_info":"Otw\u00f3rz zainstalowane aplikacje","medien_info":"Filmy, muzyka i zdj\u0119cia","netzwerk_info":"Sprawd\u017a po\u0142\u0105czenie","updates_info":"Wersja i aktualizacje","einstellungen_info":"J\u0119zyk i rozmiar tekstu","fehlt":"Jeszcze niedost\u0119pne na tym urz\u0105dzeniu","leer":"Brak pozycji","fehler":"Nie uda\u0142o si\u0119","sprache":"J\u0119zyk: Polski","gross":"Tekst: du\u017cy","normal":"Tekst: normalny","verbunden":"Po\u0142\u0105czono","getrennt":"Brak po\u0142\u0105czenia","unbekannt":"Stan nieznany","kabel":"Przew\u00f3d","funk":"Wi-Fi","netz_einrichten":"Skonfiguruj sie\u0107","installer_updates":"Aktualizacje dostarcza instalator","zugriff":"Zezw\u00f3l na dost\u0119p do multimedi\u00f3w","quelle":"Dodaj adres","entfernen":"Usu\u0144 adresy","adresse":"Adres filmu, d\u017awi\u0119ku lub obrazu","beenden_frage":"Zamkn\u0105\u0107 TV-SMARTTV?","ja":"Zamknij","nein":"Zosta\u0144","video":"Film","musik":"Muzyka","bild":"Obraz","eingabe_hilfe":"Zamknij klawiatur\u0119 przyciskiem Wstecz, potem OK, aby zapisa\u0107","systemart":"Typ: aplikacja","systemart_info":"Nie launcher i nie system","adresse_leer":"Wpisz adres","adresse_protokoll":"Adres musi zaczyna\u0107 si\u0119 od http lub https","adresse_leerzeichen":"Adres nie mo\u017ce zawiera\u0107 spacji","adresse_lang":"Adres jest za d\u0142ugi (maksymalnie 2000 znak\u00f3w)","adresse_endung":"Nieznany typ pliku: podaj film, d\u017awi\u0119k lub obraz","medien_voll":"Lista jest pe\u0142na (200 adres\u00f3w). Najpierw usu\u0144 wpisy","speichern_fehler":"Nie uda\u0142o si\u0119 zapisa\u0107 adresu","impressum":"Nota prawna","datenschutz":"Prywatno\u015b\u0107","datenschutz_info":"\u017badne dane nie trafiaj\u0105 na serwery TV-SMARTTV. Ustawienia i adresy pozostaj\u0105 na tym urz\u0105dzeniu.","impressum_info":"NIMAIUM \u2013 TV-SMARTTV. Impressums- und Kontaktangaben werden lokal gepflegt und sind nicht Teil des \u00f6ffentlichen Quellcodes."}
  };
  var SPRACHEN = ["de","en","fr","es","it","pt","tr","pl"];
  /* TEXTE:ENDE */
  var BEREICHE = ['apps', 'medien', 'netzwerk', 'updates', 'einstellungen'];
  var SPALTEN = 3;

  function bekannt(sprache) {
    for (var i = 0; i < SPRACHEN.length; i += 1) {
      if (SPRACHEN[i] === sprache) return true;
    }
    return false;
  }

  function naechste(sprache) {
    for (var i = 0; i < SPRACHEN.length; i += 1) {
      if (SPRACHEN[i] === sprache) return SPRACHEN[(i + 1) % SPRACHEN.length];
    }
    return SPRACHEN[0];
  }

  function erstelle(host, sprache, gross) {
    var plattform = host || {};
    var z = { seite: 'start', fokus: 0, merker: 0, sprache: bekannt(sprache) ? sprache : 'en', gross: !!gross, eintraege: [], meldung: '' };

    function t(key) { return TEXTE[z.sprache][key]; }

    function lade() {
      var liste = [];
      var i;
      z.eintraege = [];
      z.meldung = '';
      if (z.seite === 'start') {
        for (i = 0; i < BEREICHE.length; i += 1) z.eintraege.push({ id: BEREICHE[i], titel: t(BEREICHE[i]), detail: t(BEREICHE[i] + '_info') });
      } else if (z.seite === 'einstellungen') {
        z.eintraege.push({ id: 'sprache', titel: t('sprache') }, { id: 'schrift', titel: t(z.gross ? 'gross' : 'normal') },
          { id: 'systemart', titel: t('systemart'), detail: t('systemart_info') },
          { id: 'impressum', titel: t('impressum'), detail: t('impressum_info') },
          { id: 'datenschutz', titel: t('datenschutz'), detail: t('datenschutz_info') });
      } else if (typeof plattform[z.seite] !== 'function') {
        z.meldung = t('fehlt');
      } else {
        try {
          liste = plattform[z.seite](z.sprache) || [];
          for (i = 0; i < liste.length; i += 1) {
            z.eintraege.push({
              id: String(liste[i].id),
              titel: liste[i].key ? t(liste[i].key) : String(liste[i].titel),
              detail: liste[i].detailKey ? t(liste[i].detailKey) : String(liste[i].detail || ''),
              quelle: liste[i]
            });
          }
          if (!z.eintraege.length) z.meldung = t('leer');
        } catch (e) {
          z.eintraege = [];
          z.meldung = t('fehler');
        }
      }
    }

    function oeffne(seite, fokus) {
      z.seite = seite;
      z.fokus = fokus;
      lade();
    }

    function waehle() {
      var e = z.eintraege[z.fokus];
      if (!e) return;
      if (z.seite === 'start') {
        z.merker = z.fokus;
        oeffne(e.id, 0);
      } else if (e.id === 'sprache' && z.seite === 'einstellungen') {
        z.sprache = naechste(z.sprache);
        lade();
      } else if (e.id === 'schrift' && z.seite === 'einstellungen') {
        z.gross = !z.gross;
        lade();
      } else if (z.seite === 'einstellungen') {
        return; /* systemart, impressum und datenschutz sind Auskuenfte, keine Schaltflaechen */
      } else if (typeof plattform.starte !== 'function') {
        z.meldung = t('fehlt');
      } else {
        try { plattform.starte(z.seite, e.quelle); } catch (err) { z.meldung = t('fehler'); }
      }
    }

    function zurueck() {
      if (z.seite !== 'start') {
        oeffne('start', z.merker);
      } else if (typeof plattform.beenden === 'function') {
        try { plattform.beenden(); } catch (e) { z.meldung = t('fehler'); }
      }
    }

    function bewege(taste) {
      var schritt = { links: -1, rechts: 1, hoch: -SPALTEN, runter: SPALTEN }[taste];
      if (taste === 'seite_vor' || taste === 'seite_zurueck') {
        blaettere(taste === 'seite_vor' ? 1 : -1);
        return;
      }
      if (!schritt) return;
      var n = z.eintraege.length;
      var ziel = z.fokus + schritt;
      if (ziel >= 0 && ziel < n) z.fokus = ziel;
      else if (taste === 'runter' && n && Math.floor(z.fokus / SPALTEN) < Math.floor((n - 1) / SPALTEN)) z.fokus = n - 1;
    }

    /* Programmtasten blaettern um ein Blatt, die Stelle im Blatt bleibt. */
    function blaettere(richtung) {
      var n = z.eintraege.length;
      var je = SPALTEN * SPALTEN;
      var blatt = Math.floor(z.fokus / je) + richtung;
      if (!n || blatt < 0 || blatt > Math.floor((n - 1) / je)) return;
      z.fokus = Math.min(n - 1, blatt * je + z.fokus % je);
    }

    function druecke(taste) {
      if (taste === 'ok') waehle();
      else if (taste === 'zurueck') zurueck();
      else bewege(taste);
    }

    function fokussiere(i) {
      if (i >= 0 && i < z.eintraege.length) z.fokus = i;
    }

    /* Fuer asynchrone Plattformdaten und die Rueckkehr aus einer anderen App. */
    function aktualisiere() {
      lade();
      if (z.fokus >= z.eintraege.length) z.fokus = z.eintraege.length ? z.eintraege.length - 1 : 0;
    }

    lade();
    return { zustand: z, druecke: druecke, fokussiere: fokussiere, aktualisiere: aktualisiere, text: t };
  }

  function taste(belegung, code) {
    var namen = ['links', 'rechts', 'hoch', 'runter', 'ok', 'zurueck', 'seite_vor', 'seite_zurueck'];
    for (var i = 0; i < namen.length; i += 1) {
      var codes = belegung[namen[i]] || [];
      for (var j = 0; j < codes.length; j += 1) {
        if (codes[j] === code) return namen[i];
      }
    }
    return '';
  }

  // texte, bereiche und spalten sind auch die Quelle für native Umsetzungen.
  return { erstelle: erstelle, taste: taste, texte: TEXTE, sprachen: SPRACHEN, bereiche: BEREICHE, spalten: SPALTEN };
}());
