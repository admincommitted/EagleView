@echo off
REM ============================================================
REM  Makes the test copy of the EagleView database (EagleView_Test)
REM  on the SQL Server named in node-backend\.env. The live database
REM  is only read. Result: node-backend\logs\make-test-db.json
REM ============================================================
cd /d "%~dp0node-backend"
node scripts\makeTestDatabase.js %*
echo.
pause
