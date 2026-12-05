@echo off
rem Sichert die Rechte des Projektordners ab. Plan und Begruendung: docs\RECHTE-VORSCHLAG-0.7.md
rem NUR vom Besitzer (Marko) in einer normalen, nicht erhoehten Eingabeaufforderung ausfuehren,
rem wenn keine Abnahme, kein Emulator, kein Simulator und kein Bau aus diesem Projekt laeuft.
rem Aufruf:  werkzeuge\rechte-absichern.cmd JA
rem Rueckweg: werkzeuge\rechte-zurueck.cmd JA
rem Probe:   TVS_RECHTE_PROBE=<Ordner unter sicherung\> lenkt Ziel und Sicherung dorthin um
rem          (Ziel = <Ordner>\ziel, Sicherung = <Ordner>\sicherung). Nur fuer den Probelauf.
rem Fehler werden ueber Sprungmarken gemeldet: exit /b in Klammerbloecken liefert unter cmd /c 0.
setlocal
set "RC=0"
if not "%~1"=="JA" goto :ohne_ja
set "P=F:\Projekte\TV-SMARTTV"
set "S=%P%\sicherung\rechte"
if not defined TVS_RECHTE_PROBE goto :ziel_fest
set "T=%TVS_RECHTE_PROBE%"
if /I not "%T:~0,33%"=="F:\Projekte\TV-SMARTTV\sicherung\" goto :probe_falsch
if not "%T:..=%"=="%T%" goto :probe_falsch
set "P=%T%\ziel"
set "S=%T%\sicherung"
:ziel_fest
set "BESITZER=*S-1-5-21-478347278-3931212930-181683121-1001"
whoami /user | findstr /C:"S-1-5-21-478347278-3931212930-181683121-1001" >nul
if errorlevel 1 goto :konto_falsch
if not exist "%P%" goto :ziel_fehlt

if not exist "%S%" mkdir "%S%"
if exist "%S%\acl-voll-vorher.txt" goto :sicherung_da
echo 0. Sicherung ...
icacls "%P%" /save "%S%\acl-voll-vorher.txt" /T /C /Q
if errorlevel 1 (set "RC=10" & goto :fehler)
icacls "%P%" > "%S%\acl-wurzel-vorher.txt"
for %%A in ("%S%\acl-voll-vorher.txt") do if %%~zA LSS 1000 (set "RC=11" & goto :fehler)

echo 1. Besitzer ausdruecklich Vollzugriff
icacls "%P%" /grant "%BESITZER%:(OI)(CI)F"
if errorlevel 1 (set "RC=12" & goto :fehler)
echo 2. Vererbung trennen, Eintraege uebernehmen
icacls "%P%" /inheritance:d
if errorlevel 1 (set "RC=13" & goto :fehler)
echo 3. Authentifizierte Benutzer und Benutzer entfernen
icacls "%P%" /remove:g *S-1-5-11 *S-1-5-32-545
if errorlevel 1 (set "RC=14" & goto :fehler)
echo 4. Dateien mit eigener Kopie der entfernten Eintraege auf Vererbung
for %%Z in ("%P%\.toolchain\webos\downloads\webOS_TV_26_Simulator_1.5.0_win.zip" "%P%\.toolchain\webos\downloads\webOS_TV_6.0_Simulator_1.4.1_win.zip" "%P%\eigene-kopie.zip") do if exist %%Z icacls %%Z /reset
echo 5. Ergebnis
icacls "%P%" > "%S%\acl-wurzel-nachher.txt"
type "%S%\acl-wurzel-nachher.txt"
echo Weiter mit der Pruefliste in docs\RECHTE-VORSCHLAG-0.7.md (npm run rechte, git status, npm test).
goto :ende

:ohne_ja
echo Ohne das Wort JA wird nichts geaendert. Aufruf: %~nx0 JA
set "RC=2" & goto :ende
:konto_falsch
echo Falsches Konto, abgebrochen.
set "RC=3" & goto :ende
:sicherung_da
echo Sicherung existiert schon, wird nicht ueberschrieben: %S%\acl-voll-vorher.txt
set "RC=4" & goto :ende
:probe_falsch
echo Probeordner muss unter F:\Projekte\TV-SMARTTV\sicherung\ liegen und darf kein .. enthalten.
set "RC=5" & goto :ende
:ziel_fehlt
echo Ziel fehlt: %P%
set "RC=6" & goto :ende
:fehler
echo Abgebrochen mit Code %RC%. Rueckweg: werkzeuge\rechte-zurueck.cmd JA
:ende
endlocal & exit /b %RC%
