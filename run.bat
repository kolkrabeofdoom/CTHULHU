@echo off
chcp 65001 >nul
title C.T.H.U.L.H.U.
cd /d "%~dp0"

echo ==================================================
echo   Starte C.T.H.U.L.H.U. (Browser-Version)
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo Node.js wurde nicht gefunden. Bitte Node.js 20 oder neuer installieren:
    echo https://nodejs.org/
    goto :fehler
)

if not exist node_modules (
    echo Installiere Build-Werkzeuge ^(einmalig^)...
    call npm install || goto :fehler
)

echo Baue die Oberflaeche...
call npm run build --silent || goto :fehler

start "" "http://localhost:3000"
node server.js
if errorlevel 1 goto :fehler
exit /b 0

:fehler
echo.
echo Ein Fehler ist aufgetreten. Details stehen oberhalb dieser Zeile.
echo.
pause
exit /b 1
