# Erweitern ohne Änderung am Programmcode

Nach jeder Änderung `node src/cli.js validieren` ausführen. Fehlerhafte Einträge werden
ausgeschlossen und gemeldet.

| Was | Wo |
|---|---|
| Hersteller, Schreibweisen, EDID-Kennung | `data/hersteller/<id>.json` |
| Modellfamilie (nur Hinweis) | `data/familien/<id>.json` |
| Hardwareplattform, SoC | `data/hardware/<id>.json` |
| Gerätevariante | `data/geraete/<id>.json` |
| Transportweg | `data/transporte.json` |
| Board- und Chipmuster, Dateiformate | `data/kennungen.json` |
| Plattform | `plattformen/<id>/adapter.json` |
| Firmwareformat | `formate/<id>.js` |
| Merkmale und Klassen des Analysators | `data/firmware-merkmale.json`, `data/firmware-klassen.json` |
| Folgen je Installationsmodus | `data/folgen.json` |
| Übersetzung | `runtime/texte.json`, dann `npm run texte` |

Unbekannte Hersteller funktionieren auch ohne Eintrag.

## Hersteller

```json
{ "id": "beispiel", "name": "Beispiel", "aliase": ["Beispiel Electronics"], "edid": ["BSP"] }
```

## Familie und Hardware

```json
{ "id": "serie-x", "hersteller": "Beispiel", "name": "Serie X", "modell_praefixe": ["55X"],
  "plattform": "androidtv", "quelle": "d",
  "quellen": { "d": { "art": "datenblatt", "fundstelle": "https://..." } } }
```

```json
{ "id": "board-x", "name": "Board X", "soc": "SoC-Name", "kennungen": ["BRD-X"], "quelle": "h",
  "quellen": { "h": { "art": "handbuch", "fundstelle": "https://..." } } }
```

## Gerätevariante

Ein Eintrag je Marke, Modell, Mainboard und Firmware. Vorlage:
`data/geraete/orion-clb32b700.json`. Optionale Felder:

```json
{
  "board": "BRD-X", "firmware": "1.10",
  "hardware": {
    "plattform": { "wert": "board-x", "quelle": "h" },
    "soc": { "wert": "SoC-Name", "quelle": "h" },
    "ram_mb": { "wert": 1024, "quelle": "h" },
    "flash_mb": { "wert": 8192, "quelle": "h" },
    "netzwerk": { "wert": true, "quelle": "h" }
  },
  "installationstests": [
    { "plattform": "androidtv", "methode": "adb-app", "transport": "lan", "status": "bestanden", "belege": ["test1"] }
  ]
}
```

Belastbare Quellenarten: `datenblatt`, `handbuch`, `herstellerdoku`, `herstellerfreigabe`, `foto`,
`export`, `geraetetest`. Nicht belastbar sind zum Beispiel `suchauszug` und `edid`.
Was eine Quelle nicht erwähnt, ist `unbekannt`, nicht `fehlt`.

## Plattformadapter

Der Ordnername entspricht der `id`. Vorlage: `plattformen/webos/adapter.json`.

- `erkennung`: `ssdp_suche`, `ssdp`, `mdns`, `dateien`. `allgemein: true` heißt: spezielle
  Plattformen gehen in der Erkennung vor.
- `methoden`: Modus, Transportwege, Beleggrad, Wirkung auf den Startbildschirm, Quellen. Bei
  Gleichstand schlägt die Engine die zuerst genannte Methode vor.
- `beleg: "dokumentiert"` verlangt eine Quelle der Art `herstellerdoku` oder `herstellerfreigabe`.
- `runtime.art: "web"` verlangt Tastencodes und eine `runtime.js` in ES3. Diese kann `apps`,
  `medien`, `netzwerk`, `updates`, `starte` und `beenden` bereitstellen. Was fehlt, zeigt die
  Oberfläche als nicht verfügbar.
- Ein Installer wird mit `"installer": "installation.js"` an der Methode angemeldet. Die
  Schnittstelle steht am Anfang von `src/installation/engine.js` und `testinstallation.js`,
  Vorlage ist `plattformen/androidtv/installation.js`.
- `usb` beschreibt `datentraeger`, `update` und `installation`, jeweils mit Beleggrad.
  `paketendung` nennt das Paketformat für die Datenträgervorbereitung.
- `erprobung` nennt, wo der Adapter getestet wurde. Das ersetzt keinen Test am Gerät.
- Geräteklassen: `data/geraeteklassen.json`. Fähigkeiten und Diagnose: `data/diagnose.json`.

**Installer, `runtime.js` und reguläre Ausdrücke sind vertrauenswürdiger Projektinhalt.**
Adapterordner aus fremder Hand vor der Aufnahme prüfen.
