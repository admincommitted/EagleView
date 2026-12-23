@echo off
REM ============================================================
REM  Shows what is old, missing or wrong in the customs masters:
REM  anti-dumping duty, drawback, RoDTEP, unit of each tariff line,
REM  tariff values and IGST. It only reads - nothing is changed.
REM  Database: the one of node-backend\.env
REM  Result:   node-backend\logs\masters-update-<time>.json
REM ============================================================
cd /d "%~dp0node-backend"
node scripts\mastersUpdate.js
echo.
pause
