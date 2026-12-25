@echo off
REM EagleView under PM2 - run after every new version: pulls the code, installs packages,
REM builds the frontend and restarts the backend. The .env file stays as it is.
REM
REM The office server's folder stays on main. New work is pushed to the branch named in WORK_BRANCH until it is
REM merged into main on GitHub, so both are pulled. Once that branch is gone, put main here.
REM --no-edit: git takes its own merge message instead of opening an editor and waiting for one.
setlocal
cd /d "%~dp0.."
set WORK_BRANCH=awb-airline-messages

call git pull --no-edit || goto :fail
call git pull --no-edit origin %WORK_BRANCH% || goto :fail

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
