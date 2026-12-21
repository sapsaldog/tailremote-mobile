# TailRemote PC: применение кастомной сборки (тёмная тема панели, чёткий QR,
# настройки FPS/битрейта в веб-просмотрщике).
#
# Запуск (запросит права администратора):
#   powershell -ExecutionPolicy Bypass -File pc\apply-pc.ps1
#
# Откат: скрипт сохраняет резервную копию в
#   C:\ProgramData\TailRemote\backup-ГГГГММДД-ЧЧММСС\
# Достаточно скопировать оттуда TailRemote.exe и Web обратно в C:\Program Files\TailRemote.

[CmdletBinding()]
param(
    [string]$SourceDir = '',
    [string]$InstallDir = 'C:\Program Files\TailRemote',
    [string]$BackupRoot = 'C:\ProgramData\TailRemote'
)

$ErrorActionPreference = 'Stop'
if (-not $SourceDir) { $SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path }

function Test-Admin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    $p = New-Object Security.Principal.WindowsPrincipal($id)
    return $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

if (-not (Test-Admin)) {
    $argsList = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"", '-SourceDir', "`"$SourceDir`"", '-InstallDir', "`"$InstallDir`"", '-BackupRoot', "`"$BackupRoot`"")
    Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList $argsList
    exit 0
}

$log = Join-Path $BackupRoot 'apply-pc.log'
New-Item -ItemType Directory -Force -Path $BackupRoot | Out-Null
function Log([string]$msg) {
    $line = "$(Get-Date -Format o) $msg"
    $line | Out-File -LiteralPath $log -Append -Encoding utf8
    Write-Host $msg
}

try {
    $srcExe = Join-Path $SourceDir 'TailRemote.exe'
    $srcWeb = Join-Path $SourceDir 'Web'
    if (-not (Test-Path -LiteralPath $srcExe)) { throw "Не найден $srcExe" }
    if (-not (Test-Path -LiteralPath (Join-Path $srcWeb 'app.js'))) { throw "Не найдена папка Web в $srcWeb" }
    $instExe = Join-Path $InstallDir 'TailRemote.exe'
    $instWeb = Join-Path $InstallDir 'Web'
    if (-not (Test-Path -LiteralPath $instExe)) { throw "TailRemote не установлен в $InstallDir" }

    Log "=== apply-pc start: source=$SourceDir install=$InstallDir ==="

    # 1. Резервная копия текущих файлов
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $bak = Join-Path $BackupRoot "backup-$stamp"
    New-Item -ItemType Directory -Force -Path $bak | Out-Null
    Copy-Item -LiteralPath $instExe -Destination (Join-Path $bak 'TailRemote.exe') -Force
    if (Test-Path -LiteralPath $instWeb) {
        Copy-Item -LiteralPath $instWeb -Destination (Join-Path $bak 'Web') -Recurse -Force
    }
    Log "backup: $bak"

    # 2. Остановить службу и все процессы TailRemote
    try { Stop-Service -Name TailRemote -Force -ErrorAction Stop; Log 'service stopped' } catch { Log "service stop: $($_.Exception.Message)" }
    Get-Process -Name TailRemote -ErrorAction SilentlyContinue | ForEach-Object {
        try { Stop-Process -Id $_.Id -Force -ErrorAction Stop } catch {}
    }
    Start-Sleep -Seconds 2
    $left = @(Get-Process -Name TailRemote -ErrorAction SilentlyContinue)
    if ($left.Count -gt 0) {
        $left | ForEach-Object { try { Stop-Process -Id $_.Id -Force -ErrorAction Stop } catch {} }
        Start-Sleep -Seconds 2
    }

    # 3. Заменить exe и веб-файлы
    Copy-Item -LiteralPath $srcExe -Destination $instExe -Force
    New-Item -ItemType Directory -Force -Path $instWeb | Out-Null
    Copy-Item -Path (Join-Path $srcWeb '*') -Destination $instWeb -Recurse -Force

    $hSrc = (Get-FileHash -Algorithm SHA256 -LiteralPath $srcExe).Hash
    $hDst = (Get-FileHash -Algorithm SHA256 -LiteralPath $instExe).Hash
    if ($hSrc -ne $hDst) { throw "Хэш TailRemote.exe после копирования не совпал" }
    $wSrc = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $srcWeb 'app.js')).Hash
    $wDst = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $instWeb 'app.js')).Hash
    if ($wSrc -ne $wDst) { throw "Хэш Web\app.js после копирования не совпал" }
    Log "files copied: TailRemote.exe=$hDst app.js=$wDst"

    # 4. Запустить службу
    try { Start-Service -Name TailRemote -ErrorAction Stop; Log 'service started' } catch { Log "service start: $($_.Exception.Message)" }
    Start-Sleep -Seconds 2

    # 5. Запустить приложение в сеансе пользователя без прав администратора
    $launched = $false
    try {
        $user = "$env:USERDOMAIN\$env:USERNAME"
        $task = 'TailRemoteCustomLaunch'
        schtasks.exe /Create /TN $task /TR "`"$instExe`"" /SC ONCE /ST 00:00 /F /RL LIMITED /IT /RU $user 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) {
            schtasks.exe /Run /TN $task 2>&1 | Out-Null
            Start-Sleep -Seconds 2
            schtasks.exe /Delete /TN $task /F 2>&1 | Out-Null
            $launched = $true
        }
    } catch {}
    if (-not $launched) {
        Start-Process -FilePath $instExe
    }
    Start-Sleep -Seconds 3

    $procs = @(Get-Process -Name TailRemote -ErrorAction SilentlyContinue)
    $svc = Get-Service -Name TailRemote -ErrorAction SilentlyContinue
    Log "service=$($svc.Status) processes=$($procs.Count)"
    Log "=== apply-pc done OK ==="
}
catch {
    Log "=== apply-pc FAILED: $($_.Exception.Message) ==="
    exit 1
}
