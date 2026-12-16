@echo off
REM EagleView under PM2 - run ONCE on a PC (double-click, or from cmd).
REM Installs packages, builds the frontend into node-backend\public, starts the backend under PM2,
REM and makes PM2 start it again every time this Windows user logs in.
setlocal
cd /d "%~dp0.."

where node >nul 2>nul || (echo Node.js is not installed. Install Node 24 LTS first. & goto :fail)

if not exist "node-backend\.env" (
  echo node-backend\.env is missing. Copy your .env there first ^(node-backend\.env.example lists the keys^).
  goto :fail
)

where pm2 >nul 2>nul || (
  echo Installing PM2...
  call npm install -g pm2 || goto :fail
)

echo Installing backend packages...
pushd node-backend
call npm install || (popd & goto :fail)
popd

echo Installing frontend packages and building...
pushd frontend
call npm install || (popd & goto :fail)
call npm run build || (popd & goto :fail)
popd

if not exist logs mkdir logs
REM the old PM2 name of this backend, if it was ever started with ecosystem.config.json
call pm2 delete edi-automation-backend >nul 2>nul
call pm2 delete eagleview >nul 2>nul
call pm2 start ecosystem.config.cjs || goto :fail
call pm2 save || goto :fail

call "%~dp0autostart.bat" || goto :fail

set "APIPORT=5001"
for /f "tokens=1,* delims==" %%a in ('findstr /b /c:"PORT=" "node-backend\.env" 2^>nul') do set "APIPORT=%%b"
echo.
echo Done. EagleView: http://localhost:%APIPORT%   (check with: pm2 list)
pause
exit /b 0

:fail
echo.
echo Setup stopped. Fix the message above and run this again.
pause
exit /b 1
