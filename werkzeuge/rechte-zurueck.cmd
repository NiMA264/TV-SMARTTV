@echo off
rem Stellt die Rechte des Projektordners aus der Sicherung von rechte-absichern.cmd genau wieder her.
rem Ohne Sonderrechte: icacls /restore braucht SeRestorePrivilege, deshalb setzt rechte-zurueck.ps1
rem als Besitzer nur die DACL und vergleicht danach eine neue Sicherung zeichengenau mit der alten.
rem Aufruf: werkzeuge\rechte-zurueck.cmd JA
rem Probe:  TVS_RECHTE_PROBE wie bei rechte-absichern.cmd
setlocal
set "RC=0"
if not "%~1"=="JA" goto :ohne_ja
set "P=F:\Projekte\TV-SMARTTV"
set "ELTERN=F:\Projekte"
set "SD=%P%\sicherung\rechte"
if not defined TVS_RECHTE_PROBE goto :ziel_fest
set "T=%TVS_RECHTE_PROBE%"
if /I not "%T:~0,33%"=="F:\Projekte\TV-SMARTTV\sicherung\" goto :probe_falsch
if not "%T:..=%"=="%T%" goto :probe_falsch
set "P=%T%\ziel"
set "ELTERN=%T%"
set "SD=%T%\sicherung"
:ziel_fest
if not exist "%SD%\acl-voll-vorher.txt" goto :keine_sicherung
rem Zuerst Besitzer sichern, damit waehrend des Rueckwegs kein Ausschluss entsteht.
icacls "%P%" /grant "*S-1-5-21-478347278-3931212930-181683121-1001:(OI)(CI)F" >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0rechte-zurueck.ps1" -Eltern "%ELTERN%" -Sicherung "%SD%\acl-voll-vorher.txt" -Vergleich "%SD%\acl-voll-zurueck.txt"
if errorlevel 1 (set "RC=10" & goto :ende)
icacls "%P%"
goto :ende

:ohne_ja
echo Ohne das Wort JA wird nichts geaendert. Aufruf: %~nx0 JA
set "RC=2" & goto :ende
:probe_falsch
echo Probeordner muss unter F:\Projekte\TV-SMARTTV\sicherung\ liegen und darf kein .. enthalten.
set "RC=5" & goto :ende
:keine_sicherung
echo Keine Sicherung gefunden: %SD%\acl-voll-vorher.txt. Notweg: icacls "%P%" /reset /T /C /Q
set "RC=3" & goto :ende
:ende
endlocal & exit /b %RC%
