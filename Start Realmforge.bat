@echo off
rem Double-click to run Realmforge on http://localhost:3000. Close this window to stop it.
rem Installs, fetches data and rebuilds only when needed, so later starts are quick.
setlocal
title Realmforge
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and try again.
  goto :fail
)

rem Already running? Just open it.
netstat -ano | findstr /r /c:":3000 .*LISTENING" >nul
if not errorlevel 1 (
  echo Realmforge is already running.
  start http://localhost:3000
  exit /b 0
)

if not exist "node_modules" (
  echo Installing packages ^(first run only^)...
  call npm install
  if errorlevel 1 goto :fail
)

if not exist "packages\aos-data\generated\manifest.json" (
  echo Downloading and building the game data ^(first run only^)...
  call npm run data
  if errorlevel 1 goto :fail
)

node scripts\needs-build.mjs
if errorlevel 1 (
  echo Building the app ^(only after changes; takes about a minute^)...
  call npm run build
  if errorlevel 1 goto :fail
)

echo.
echo Starting Realmforge at http://localhost:3000
echo Close this window to stop it.
echo.
start "" /min cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:3000"
call npm start
exit /b 0

:fail
echo.
echo Something went wrong; see the messages above.
pause
exit /b 1
