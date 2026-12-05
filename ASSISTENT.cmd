@echo off
chcp 65001 <nul >nul
where node <nul >nul 2>nul
if errorlevel 1 echo Node.js 22 oder neuer wird benoetigt.
if not errorlevel 1 node "%~dp0src\cli.js" assistent --oeffnen
pause
