@echo off
REM ============================================================
REM  Shows what the UQC master (Masters > UQC) has, and which unit
REM  codes of Customs and GST it lacks. It only reads - nothing in
REM  the database is changed.
REM  Database: the one of node-backend\.env
REM  Result:   node-backend\logs\uqc-master.json
REM ============================================================
cd /d "%~dp0node-backend"
node scripts\uqcMaster.js %*
echo.
pause
