@echo off
title EagleView - database steps
REM One window for the database steps that EagleView never does by itself.
REM Nothing here changes the database until you choose an APPLY step and type YES.
REM Run it on the SERVER (the PC where the office's EagleView backend runs), not on a development laptop:
REM every step works on the database of node-backend\.env, and a laptop's .env may point at the live database.
REM The backend may keep running, but do the APPLY steps when nobody is saving jobs (lunch time / evening).
cd /d "%~dp0node-backend"

:menu
echo.
echo ======================================================================
echo   EagleView - database steps            (folder: %cd%)
echo ======================================================================
echo   1  Take a database backup now                     (do this first)
echo.
echo   2  Job No / User ID unique check                  (only checks)
echo   3  Job No / User ID unique indexes  - APPLY
echo   4  Job No / User ID unique indexes  - REMOVE      (the way back)
echo.
echo   5  Passwords in the database: how many are sealed (only checks)
echo   6  Passwords in the database        - SEAL        (needs SECRETS_KEY in .env)
echo   7  Passwords in the database        - OPEN again  (the way back)
echo.
echo   8  Money / quantity columns report                (only reads)
echo   9  Open the SQL file for the new database login   (to run in SSMS)
echo.
echo   0  Close
echo ======================================================================
echo   These steps work on the database named in node-backend\.env.
echo   Steps 3, 4, 6 and 7 change it: run them on the server only.
set "pick="
set /p pick=Type a number and press Enter:

if "%pick%"=="1" goto backup
if "%pick%"=="2" goto indexcheck
if "%pick%"=="3" goto indexapply
if "%pick%"=="4" goto indexremove
if "%pick%"=="5" goto secretcheck
if "%pick%"=="6" goto secretseal
if "%pick%"=="7" goto secretopen
if "%pick%"=="8" goto money
if "%pick%"=="9" goto loginfile
if "%pick%"=="0" goto end
echo Not a number of the list.
goto menu

:backup
echo.
echo --- Database backup ---
node scripts/backupDatabase.js
goto done

:indexcheck
echo.
echo --- Unique check: nothing is changed ---
node scripts/uniqueIndexes.js
goto done

:indexapply
echo.
echo --- Unique indexes: first the check ---
node scripts/uniqueIndexes.js
echo.
echo APPLY adds a unique index for every line above that says "ready".
echo A line with repeated values is left alone. Take a backup first (1).
set "sure="
set /p sure=Type YES to add the indexes, anything else to go back:
if /i not "%sure%"=="YES" goto menu
node scripts/uniqueIndexes.js --apply
goto done

:indexremove
echo.
echo REMOVE drops the unique indexes this window added. Job numbers and users stay as they are.
set "sure="
set /p sure=Type YES to remove the indexes, anything else to go back:
if /i not "%sure%"=="YES" goto menu
node scripts/uniqueIndexes.js --remove
goto done

:secretcheck
echo.
echo --- Passwords / API keys: nothing is changed ---
node scripts/sealSecrets.js
goto done

:secretseal
echo.
echo --- Passwords / API keys: first the count ---
node scripts/sealSecrets.js
echo.
echo SEAL stores the plain ones sealed. They can then be read only with the SECRETS_KEY of .env.
echo Keep a copy of that key outside this PC. If the key is lost, the passwords of ICEGATE, mail,
echo SFTP and WhatsApp have to be typed again in Settings. Take a backup first (1).
echo.
echo DO THIS ONLY WHEN every EagleView backend that uses this database - the server and any
echo development PC - already runs the new code AND has the same SECRETS_KEY in its .env.
echo A backend without them cannot read the sealed passwords: ICEGATE filing and mail stop there.
set "sure="
set /p sure=Type YES to seal them, anything else to go back:
if /i not "%sure%"=="YES" goto menu
node scripts/sealSecrets.js --apply
echo.
echo Now restart the backend (restart_edi_backend.bat) and check one ICEGATE profile and a test mail.
goto done

:secretopen
echo.
echo OPEN stores every sealed password in plain text again (do it BEFORE removing or changing SECRETS_KEY).
set "sure="
set /p sure=Type YES to open them, anything else to go back:
if /i not "%sure%"=="YES" goto menu
node scripts/sealSecrets.js --open
goto done

:money
echo.
echo --- Money / quantity columns: only reads, the report goes to logs\money_columns_report.txt ---
node scripts/moneyColumnsReport.js
goto done

:loginfile
echo.
echo The file opens in Notepad. Read the steps at its top, put a new password in it,
echo then run it in SQL Server Management Studio. This window does not run it.
start "" notepad "%cd%\scripts\sql\create_app_login.sql"
goto done

:done
echo.
pause
goto menu

:end
