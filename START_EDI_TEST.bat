@echo off
REM ============================================================
REM  EDI Automation on the TEST database (EagleView_Test)
REM  Same as START_EDI.bat, but the backend of this window works on the
REM  test copy. node-backend\.env is not changed: START_EDI.bat still
REM  starts on the live database. Close the normal windows first
REM  (ports 5001 / 5173 can be used by one at a time).
REM ============================================================
cd /d "%~dp0node-backend"
start "EDI Backend :5001 - TEST DATABASE" cmd /k "set PORT=5001&& set DB_NAME=EagleView_Test&& node src/server.js"

cd /d "%~dp0frontend"
start "EDI UI :5173" cmd /k "npm run dev"

timeout /t 8 >nul
start "" http://localhost:5173
