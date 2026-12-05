# Plattform-Roadmap (22.11.2026, 0.6.0)

Bewertet nach offiziellem SDK, dokumentiertem Installationsweg und nachgewiesener Hardware.
Marktanteile sind nicht erhoben und fließen nicht ein.

| Rang | Plattform | SDK / Doku | Installationsweg | Hardwarenachweis | Nächster Schritt |
|---|---|---|---|---|---|
| - | Android TV / Google TV | ja | ADB, Google Play | Emulator API 23 und 34 | Test auf echtem Gerät nach Freigabe, dann arm/arm64 |
| 1 | Fire OS | [ja](https://developer.amazon.com/docs/fire-tv/connecting-adb-to-device.html) | ADB | keiner | vorhandene APK anpassen und testen. Vega OS ausschließen |
| 2 | LG webOS (Prototyp seit 0.5) | [ja](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app) | Developer Mode (befristet), [Seller Lounge](https://webostv.developer.lge.com/distribute/app-ecosystem) auch für Privatpersonen | Simulator 6.0 und 26 | Installer mit ares-install, Test auf Gerät nach Freigabe |
| 3 | Samsung Tizen | [ja](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html) | Entwicklermodus (befristet), Seller Office mit Vertragsstufen | keiner | Web-Runtime paketieren, Samsung-Zertifikat |
| 4 | Titan OS | [ja](https://docs.titanos.tv/introduction) | gehostete App, Partnerportal | keiner | Hosting, Tastencodes, Partnerkonto |
| 5 | Roku | Seite nicht abrufbar | Entwicklermodus, nicht verifiziert | keiner | Doku manuell prüfen, eigene Runtime nötig |
| 6 | VIDAA | nicht öffentlich gefunden | vermutlich nur Partner | keiner | Partnerzugang anfragen |
| 7 | TiVo OS, Whale TV, weitere | nicht gefunden | offen | keiner | Quellen suchen, dann Adapterordner |
| 8 | Linux-TV, proprietär | je Hersteller | nur freigegebene Verfahren | keiner | Plattformen aus Originaldateien bestimmen |
| 9 | Legacy ohne Smart-Funktionen | keines | keiner belegt | ein Referenzgerät erkannt | Erkennung und Diagnose, kein Versprechen |

## Priorisierung 0.6 nach dokumentiertem SDK

| Kriterium | Fire OS | webOS | Tizen | Titan OS | Roku | Vega OS | VIDAA |
|---|---|---|---|---|---|---|---|
| offizielles SDK | ja | ja | ja | ja, gehostet | nicht erneut belegt | [ja](https://developer.amazon.com/docs/vega/0.24/developer-mode) | nicht gefunden |
| Bau auf diesem Windows-PC | ja, vorhandene Kette | ja, belegt | nicht erprobt | Webseite | nicht erprobt | nein, [nur Mac oder Linux](https://developer.amazon.com/docs/vega/0.21/install-vega-sdk) | nein |
| vorhandene Runtime nutzbar | ja | ja, belegt | vorbereitet | vermutlich | nein | nicht erprobt | unbekannt |
| Konto oder Vertrag nötig | für den Store | LG-Konto | Zertifikat | Partner | Konto | Amazon-Konto | Partner |
| Priorität | 1 | 2 | 3 | 4 | 5 | 6 | 7 |

- Vega OS ist kein Android. Die APK läuft dort nicht, es braucht einen eigenen Adapter.
- Samsung und Roku ließen sich in 0.6 nicht erneut abrufen, ihre Zeilen beruhen auf 0.5.

## Reihenfolge der Produktarbeit

1. Freigabeprozess für reale Android-Hardware, Releaseschlüssel, arm-Nachweis.
2. Installer für webOS.
3. Ränge 1 bis 3. Damit tragen eine native und eine Web-Runtime vier Plattformen.
4. Store-Veröffentlichung, denn nur sie erreicht Nutzer ohne PC und Entwicklermodus.

## Termine, die den Plan betreffen

- **Android-Entwickler-Verifizierung:** seit 30.09.2026 in vier Ländern, 2027 weltweit.
  [ADB-Installationen sind ausgenommen](https://developer.android.com/developer-verification/guides/faq),
  APKs vom USB-Stick voraussichtlich nicht. Die FAQ nennt für die erste Phase nur Telefone und
  Tablets, die Geltung für TV ist offen.
- **Google Play für TV:** seit 01.08.2026
  [64 Bit und 16-KB-Seiten](https://developer.android.com/training/tv/publishing/distribute).
  Die App hat keinen nativen Code. Play verlangt außerdem ein AAB, das baut 0.4.0 noch nicht.
- **AEHD-Emulatortreiber** endet am 31.12.2026. Dieses Projekt nutzt bereits WHPX.
