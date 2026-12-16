@echo off
REM EagleView under PM2 - run after every new version: pulls the code, installs packages,
REM builds the frontend and restarts the backend. The .env file stays as it is.
setlocal
cd /d "%~dp0.."

call git pull || goto :fail

pushd node-backend
call npm install || (popd & goto :fail)
popd

pushd frontend
call npm install || (popd & goto :fail)
call npm run build || (popd & goto :fail)
popd

call pm2 startOrReload ecosystem.config.cjs || goto :fail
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
