@echo off
title EagleView - database backup
REM Backup of the EagleView MS SQL database (works while the backend runs) and, when EDI_UPLOADS_BACKUP_DIR is set,
REM of the uploaded files. Settings: top of node-backend\scripts\backupDatabase.js. Used by SCHEDULE_DB_BACKUP.bat.
REM "auto" = run from the scheduled task, so no pause at the end.
cd /d "%~dp0node-backend"
node scripts/backupDatabase.js
if /i not "%~1"=="auto" pause
