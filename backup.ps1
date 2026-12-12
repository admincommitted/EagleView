# ============================================================
#  EDI_AUTOMATION — Auto Backup Script
#  Saves: the SOURCE CODE only (frontend, node-backend\src, signer). NOT the data:
#         the database and the uploaded files are backed up by BACKUP_EDI_DB.bat
#         (node-backend\scripts\backupDatabase.js). .env is not copied (it holds passwords).
#  Location: EDI_AUTOMATION_BACKUPS\ next to the project folder
#  Keeps: Last 10 backups
# ============================================================

$ProjectRoot  = $PSScriptRoot
$BackupRoot   = Join-Path (Split-Path $PSScriptRoot -Parent) "EDI_AUTOMATION_BACKUPS"
$Timestamp    = Get-Date -Format "yyyy-MM-dd_HH-mm"
$BackupPath   = Join-Path $BackupRoot "backup_$Timestamp"
$ZipPath      = "$BackupPath.zip"
$MaxBackups   = 10

$IncludeFolders = @(
    "frontend\src",
    "frontend\public",
    "frontend\package.json",
    "frontend\package-lock.json",
    "frontend\vite.config.js",
    "frontend\index.html",
    "node-backend\src",
    "node-backend\scripts",
    "node-backend\field-app-src",
    "node-backend\package.json",
    "node-backend\package-lock.json",
    "signer_tool",
    "local_signer"
)

Write-Host "========================================"
Write-Host " EDI AUTOMATION — AUTO BACKUP"
Write-Host " Time: $(Get-Date -Format 'dd-MMM-yyyy HH:mm')"
Write-Host "========================================"

if (-not (Test-Path $BackupRoot)) { New-Item -ItemType Directory -Path $BackupRoot | Out-Null }
New-Item -ItemType Directory -Path $BackupPath | Out-Null

foreach ($item in $IncludeFolders) {
    $src = Join-Path $ProjectRoot $item
    if (-not (Test-Path $src)) { continue }
    $dst = Join-Path $BackupPath $item
    $dstParent = Split-Path $dst -Parent
    if (-not (Test-Path $dstParent)) { New-Item -ItemType Directory -Path $dstParent -Force | Out-Null }

    if (Test-Path $src -PathType Container) {
        robocopy $src $dst /E /XD node_modules dist .vite .git /XF "*.log" "*.db-shm" "*.db-wal" /NJH /NJS /NFL /NDL /NC /NS /NP | Out-Null
    } else {
        Copy-Item -Path $src -Destination $dst -Force
    }
    Write-Host "[+] $item"
}

Write-Host "[~] Compressing..."
Compress-Archive -Path "$BackupPath\*" -DestinationPath $ZipPath -CompressionLevel Optimal
Remove-Item -Path $BackupPath -Recurse -Force

$zipSize = [math]::Round((Get-Item $ZipPath).Length / 1MB, 2)
Write-Host "[+] ZIP: $ZipPath ($zipSize MB)"

# Delete old — keep last 10
$allBackups = Get-ChildItem -Path $BackupRoot -Filter "backup_*.zip" | Sort-Object LastWriteTime -Descending
if ($allBackups.Count -gt $MaxBackups) {
    $toDelete = $allBackups | Select-Object -Skip $MaxBackups
    foreach ($old in $toDelete) { Remove-Item $old.FullName -Force; Write-Host "[-] Deleted: $($old.Name)" }
}

Write-Host "========================================"
Write-Host " BACKUP COMPLETE! Total: $($allBackups.Count) backup(s)"
Write-Host "========================================"


