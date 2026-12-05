@echo off
chcp 65001 >nul
title Monarch Codex - Creer le programme
cd /d "%~dp0"
echo.
echo  ==== Monarch Codex : fabrication du .exe ====
echo.
where node >/dev/null 2>nul
if errorlevel 1 (
  echo  Node.js nest pas installe sur ce PC.
  echo  La page de telechargement va souvrir : prends la version LTS, installe-la,
  echo  puis relance ce fichier.
  start "" https://nodejs.org/fr/download
  pause
  exit /b 1
)
echo  [1/2] Installation des outils (la premiere fois : quelques minutes)...
call npm install --no-audit --no-fund
if errorlevel 1 goto err
echo.
echo  [2/2] Fabrication du programme...
call npm run dist
if errorlevel 1 goto err
echo.
echo  Termine ! Le programme est dans le dossier dist.
start "" "%~dp0dist"
pause
exit /b 0
:err
echo.
echo  Une erreur est survenue. Fais une capture de cette fenetre et envoie-la a Claude.
pause
exit /b 1
