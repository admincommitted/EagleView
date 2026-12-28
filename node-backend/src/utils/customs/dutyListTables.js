// CREATE statements of the Customs Duty Lists master tables, kept in one place: the Duty Lists screen makes them on
// first use, and the duty-list loader script makes them before loading when the backend has not restarted yet.
// Use `import * as dutyListTables` to get them as one { cvd, cess, tariffvalue, agencycth, notifcountry } object.
// MS SQL has no CREATE TABLE IF NOT EXISTS: each ddl checks OBJECT_ID first, so it can run every time. The columns that
// get an index (idx) are sized, as MS SQL cannot index NVARCHAR(MAX).
export const cvd = {
  table: 'CvdDutyRates',
  idx: ['cth', 'notifNo'],
  ddl: `IF OBJECT_ID(N'CvdDutyRates', 'U') IS NULL CREATE TABLE CvdDutyRates (id INT IDENTITY(1,1) PRIMARY KEY, notifNo NVARCHAR(20) NOT NULL, serialNo NVARCHAR(10), itemSlNo NVARCHAR(10), suppSlNo NVARCHAR(10), cth NVARCHAR(8) NOT NULL,
      originCountry NVARCHAR(2), exportCountry NVARCHAR(2), rate DECIMAL(10,4), calcMethod NVARCHAR(40), description NVARCHAR(MAX), exporter NVARCHAR(MAX), producer NVARCHAR(MAX), source NVARCHAR(20), srcKey NVARCHAR(64),
      isActive TINYINT NOT NULL DEFAULT 1, createdAt NVARCHAR(40) NOT NULL, updatedAt NVARCHAR(40) NOT NULL)`,
};

export const cess = {
  table: 'ExportCessRates',
  idx: ['ritc'],
  ddl: `IF OBJECT_ID(N'ExportCessRates', 'U') IS NULL CREATE TABLE ExportCessRates (id INT IDENTITY(1,1) PRIMARY KEY, ritc NVARCHAR(8), serialNo NVARCHAR(10), tariffValue DECIMAL(14,2), tariffUnit NVARCHAR(10), ratePercent DECIMAL(10,4),
      rateRs DECIMAL(14,2), unit NVARCHAR(10), description NVARCHAR(MAX), source NVARCHAR(20), srcKey NVARCHAR(64), isActive TINYINT NOT NULL DEFAULT 1, createdAt NVARCHAR(40) NOT NULL, updatedAt NVARCHAR(40) NOT NULL)`,
};

export const tariffvalue = {
  table: 'TariffValueRates',
  idx: ['cth'],
  ddl: `IF OBJECT_ID(N'TariffValueRates', 'U') IS NULL CREATE TABLE TariffValueRates (id INT IDENTITY(1,1) PRIMARY KEY, notifNo NVARCHAR(20) NOT NULL, serialNo NVARCHAR(10), cth NVARCHAR(8) NOT NULL, description NVARCHAR(MAX), tariffValue DECIMAL(14,2),
      currency NVARCHAR(3), uqc NVARCHAR(6), effectiveDate NVARCHAR(40), source NVARCHAR(20), srcKey NVARCHAR(64), isActive TINYINT NOT NULL DEFAULT 1, createdAt NVARCHAR(40) NOT NULL, updatedAt NVARCHAR(40) NOT NULL)`,
};

// Two look-up lists of the Import item screen that iCAFFE keeps as masters of their own (Agencywise CTH, Notification
// Country). They were read from files of _tariff_load only; as tables a line can be added or switched off from the
// Duty Lists screen. The first use fills each table from its file.
export const agencycth = {
  table: 'AgencyCthRows',
  idx: ['cth'],
  ddl: `IF OBJECT_ID(N'AgencyCthRows', 'U') IS NULL CREATE TABLE AgencyCthRows (id INT IDENTITY(1,1) PRIMARY KEY, agency NVARCHAR(10) NOT NULL, cth NVARCHAR(8) NOT NULL,
      source NVARCHAR(20), srcKey NVARCHAR(64), isActive TINYINT NOT NULL DEFAULT 1, createdAt NVARCHAR(40) NOT NULL, updatedAt NVARCHAR(40) NOT NULL)`,
};

export const notifcountry = {
  table: 'NotifCountryRows',
  idx: ['notifNo'],
  ddl: `IF OBJECT_ID(N'NotifCountryRows', 'U') IS NULL CREATE TABLE NotifCountryRows (id INT IDENTITY(1,1) PRIMARY KEY, notifNo NVARCHAR(20) NOT NULL, countryCode NVARCHAR(2) NOT NULL,
      countryName NVARCHAR(60), subtype NVARCHAR(20), source NVARCHAR(20), srcKey NVARCHAR(64), isActive TINYINT NOT NULL DEFAULT 1, createdAt NVARCHAR(40) NOT NULL, updatedAt NVARCHAR(40) NOT NULL)`,
};
