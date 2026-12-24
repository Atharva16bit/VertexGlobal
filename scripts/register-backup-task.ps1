# Run from an ordinary Windows PowerShell session as the intended backup operator.
# Requires an independently protected external backup location and ignored .env.backup.
# No credentials are copied into Task Scheduler.
param([ValidatePattern('^\d{2}:\d{2}$')][string]$Time = '09:00')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$envFile = Join-Path $root '.env.backup'
if (-not (Test-Path -LiteralPath $envFile -PathType Leaf)) { throw 'Create and protect .env.backup first. See docs/OPERATIONS.md.' }
$node = (Get-Command node.exe -ErrorAction Stop).Source
if ((& $node --version) -notmatch '^v24\.') { throw 'Node 24 is required.' }
$taskName = 'VertexGlobal-EncryptedBackup'
if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) { throw 'Backup task already exists. Review it before replacing it.' }
# Prove the job succeeds before registering any recurring action.
Push-Location $root
try {
    & $node '--env-file=.env.backup' 'scripts/scheduled-backup.mjs'
    if ($LASTEXITCODE -ne 0) { throw 'Initial encrypted backup failed; scheduled task not created.' }
} finally { Pop-Location }
$action = New-ScheduledTaskAction -Execute $node -Argument '--env-file=.env.backup scripts/scheduled-backup.mjs' -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Daily -At ([datetime]::ParseExact($Time,'HH:mm',[Globalization.CultureInfo]::InvariantCulture))
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'Vertex Global encrypted off-host backup; review result daily.' | Out-Null
Write-Output "Backup verified and scheduled daily at $Time when you are signed in. Review last run result and offsite copies."
