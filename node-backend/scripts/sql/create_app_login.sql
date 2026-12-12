/* ============================================================================================================
   EagleView - its own SQL Server login instead of "sa"

   Why: "sa" is the master login of the whole SQL Server. If the EagleView password in .env leaks, or a fault in
   EagleView is misused, "sa" can read and delete EVERY database on the server, add logins and (where enabled) run
   Windows commands. The login made here can work in the EagleView database only.

   How (in SQL Server Management Studio, logged in as an administrator):
     1. Take a backup first (BACKUP_EDI_DB.bat).
     2. Below, put your database name in place of EagleView if it is different (DB_NAME in node-backend\.env),
        and a NEW long password in place of <<PUT-A-NEW-LONG-PASSWORD-HERE>>.
     3. Run this file (F5).
     4. In node-backend\.env set   DB_USER=eagleview_app   and   DB_PASSWORD=<that password>
     5. Restart the backend (restart_edi_backend.bat) and log in to EagleView. Check node-backend\logs for
        "Login failed". The way back is step 4 with the old values.
     6. When all is well for some days: give "sa" a new password nobody uses, or disable it:
            ALTER LOGIN [sa] DISABLE;
        (only when you have another administrator login, e.g. your Windows login, else you lock yourself out)

   The login is db_owner of the EagleView database: EagleView adds tables and columns by itself and runs its own
   backup (BACKUP DATABASE), which need it. It is not a server administrator.

   Encrypted connection: after this works, set DB_ENCRYPT=true in .env and restart. SQL Server then encrypts the
   connection with its own certificate. If the backend cannot connect after that, set it back to false.
   ============================================================================================================ */

USE [master];
GO
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'eagleview_app')
    CREATE LOGIN [eagleview_app]
        WITH PASSWORD = N'<<PUT-A-NEW-LONG-PASSWORD-HERE>>',
             DEFAULT_DATABASE = [EagleView],
             CHECK_POLICY = ON,
             CHECK_EXPIRATION = OFF;   -- an expiring password would stop EagleView on that day
GO

USE [EagleView];
GO
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'eagleview_app')
    CREATE USER [eagleview_app] FOR LOGIN [eagleview_app];
GO
ALTER ROLE [db_owner] ADD MEMBER [eagleview_app];
GO

-- check: must show eagleview_app with db_owner, and is_sysadmin = 0
SELECT dp.name AS databaseUser, r.name AS databaseRole, IS_SRVROLEMEMBER('sysadmin', 'eagleview_app') AS is_sysadmin
FROM sys.database_role_members m
JOIN sys.database_principals r  ON r.principal_id  = m.role_principal_id
JOIN sys.database_principals dp ON dp.principal_id = m.member_principal_id
WHERE dp.name = N'eagleview_app';
GO
