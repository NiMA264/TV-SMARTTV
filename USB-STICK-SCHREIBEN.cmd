@echo off
chcp 65001 <nul >nul
where node <nul >nul 2>nul
if errorlevel 1 (echo Node.js 22 oder neuer wird benoetigt. & pause & exit /b 1)
echo TV-SMARTTV USB-Schreibassistent
echo.
if "%~1"=="" (
  echo Aufruf:
  echo   USB-STICK-SCHREIBEN.cmd --abbild ABBILD.img                Wechseldatentraeger auflisten
  echo   USB-STICK-SCHREIBEN.cmd --abbild ABBILD.img --ziel N       auf Datentraeger N schreiben ^(Adminrechte^)
  echo.
  echo Siehe TESTANLEITUNG.md im Lieferordner.
  pause
  exit /b 0
)
node "%~dp0werkzeuge\usb-schreiben.mjs" %*
pause
