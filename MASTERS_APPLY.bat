@echo off
REM ============================================================
REM  Brings the customs masters up to date. It shows the changes
REM  first and makes them only after YES is typed. Nothing is
REM  deleted: lines that have ended are marked not active.
REM  Run BACKUP_EDI_DB.bat before this.
REM  Database: the one of node-backend\.env
REM  Result:   node-backend\logs\masters-update-<time>.json
REM            (it keeps the old value of every changed row)
REM ============================================================
cd /d "%~dp0node-backend"
node scripts\mastersUpdate.js --apply
echo.
pause
