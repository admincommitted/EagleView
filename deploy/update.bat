@echo off
REM EagleView under PM2 - run after every new version, from the project folder: .\deploy\update.bat
REM Pulls main, installs the packages, builds the frontend and restarts the server. The .env file stays as it is.
setlocal
cd /d "%~dp0.."

REM Windows reads a running .bat file line by line, so a pull that changes this file would mix the old and the new one.
REM After the pull the file is therefore started afresh and goes on below.
if not "%~1"=="pulled" (
  echo [1/4] Pulling the code from main...
  REM npm rewrites package-lock.json here, and git then refuses to pull. Nobody edits it here.
  call git checkout -- node-backend/package-lock.json frontend/package-lock.json || goto :fail
  call git pull --no-edit origin main || goto :fail
  "%~f0" pulled
)

echo.
echo [2/4] Installing the backend packages...
pushd node-backend
call npm install || (popd & goto :fail)
popd

echo.
echo [3/4] Installing the frontend packages and building...
pushd frontend
call npm install || (popd & goto :fail)
call npm run build || (popd & goto :fail)
popd

echo.
echo [4/4] Restarting EagleView...
REM A restart keeps the PM2 settings of the first start. After a change in ecosystem.config.cjs run once:
REM pm2 delete eagleview, then this file again.
call pm2 describe eagleview >nul 2>&1
if errorlevel 1 (
  call pm2 start ecosystem.config.cjs || goto :fail
) else (
  call pm2 restart eagleview || goto :fail
)
call pm2 save || goto :fail

echo.
echo Updated. Check with: pm2 list
pause
exit /b 0

:fail
echo.
echo Update stopped. Fix the message above and run this again.
pause
exit /b 1
