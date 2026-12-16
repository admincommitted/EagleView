@echo off
REM ============================================================
REM  Adds to the UQC master (Masters > UQC) the unit codes of Customs
REM  and GST that it lacks. It shows them first and adds them only
REM  after YES is typed. No row that is already there is changed,
REM  switched off or removed.
REM  Database: the one of node-backend\.env
REM  Result:   node-backend\logs\uqc-master.json
REM ============================================================
cd /d "%~dp0node-backend"
node scripts\uqcMaster.js add %*
echo.
pause
