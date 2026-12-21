# TailRemote PC: применение кастомной сборки (тёмная тема панели, чёткий QR,
# настройки FPS/битрейта в веб-просмотрщике).
#
# Запуск (запросит права администратора):
#   powershell -ExecutionPolicy Bypass -File pc\apply-pc.ps1
#
# Параметры: -SourceDir, -InstallDir, -BackupRoot, -RunAsUser (учётка для запуска
#   приложения в пользовательском сеансе; захватывается автоматически до elevation),
#   -Force (применить, даже если установленная сборка ниже 2.3.2).
#
# Откат: скрипт сохраняет резервную копию в
#   C:\ProgramData\TailRemote\backup-ГГГГММДД-ЧЧММСС\
# Достаточно скопировать оттуда TailRemote.exe и Web обратно в C:\Program Files\TailRemote.

[CmdletBinding()]
param(
    [string]$SourceDir = '',
    [string]$InstallDir = 'C:\Program Files\TailRemote',
    [string]$BackupRoot = 'C:\ProgramData\TailRemote',
    [string]$RunAsUser = '',
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
if (-not $SourceDir) { $SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path }
# Сеанс пользователя захватываем ДО elevation: в повышенном процессе
# $env:USERNAME может отличаться от исходного (другой токен/домен).
if (-not $RunAsUser) {
    if ($env:USERDOMAIN -and $env:USERNAME) { $RunAsUser = "$env:USERDOMAIN\$env:USERNAME" }
    else { $RunAsUser = $env:USERNAME }
}

function Test-Admin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    $p = New-Object Security.Principal.WindowsPrincipal($id)
    return $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

if (-not (Test-Admin)) {
    $argsList = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"",
        '-SourceDir', "`"$SourceDir`"", '-InstallDir', "`"$InstallDir`"", '-BackupRoot', "`"$BackupRoot`"",
        '-RunAsUser', "`"$RunAsUser`"")
    if ($Force) { $argsList += '-Force' }
    # -Wait + PassThru: внешний вызов видит код возврата повышенной части
    $proc = Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList $argsList -Wait -PassThru
    if ($null -ne $proc) { exit $proc.ExitCode }
    exit 0
}

$log = Join-Path $BackupRoot 'apply-pc.log'
New-Item -ItemType Directory -Force -Path $BackupRoot | Out-Null
function Log([string]$msg) {
    $line = "$(Get-Date -Format o) $msg"
    $line | Out-File -LiteralPath $log -Append -Encoding utf8
    Write-Host $msg
}

$bak = $null
try {
    $srcExe = Join-Path $SourceDir 'TailRemote.exe'
    $srcWeb = Join-Path $SourceDir 'Web'
    if (-not (Test-Path -LiteralPath $srcExe)) { throw "Не найден $srcExe" }
    if (-not (Test-Path -LiteralPath (Join-Path $srcWeb 'app.js'))) { throw "Не найдена папка Web в $srcWeb" }
    $instExe = Join-Path $InstallDir 'TailRemote.exe'
    $instWeb = Join-Path $InstallDir 'Web'
    if (-not (Test-Path -LiteralPath $instExe)) { throw "TailRemote не установлен в $InstallDir" }

    # Установленная сборка должна быть не ниже 2.3.2 (кастом построен поверх неё).
    # Несовпадение — предупреждение и отказ; -Force продолжает несмотря на версию.
    $minVersion = [Version]'2.3.2'
    $installed = $null
    try {
        $pv = (Get-Item -LiteralPath $instExe).VersionInfo.ProductVersion
        if ($pv) { $installed = [Version](($pv -replace '[^0-9.]', '').Trim('.')) }
    } catch { $installed = $null }
    if ($installed -and $installed -lt $minVersion) {
        if (-not $Force) {
            Log "Установленная сборка $installed ниже $minVersion — применение отклонено (повторите с -Force, если понимаете последствия)"
            throw "Установленная версия TailRemote $installed ниже минимальной $minVersion"
        }
        Log "ВНИМАНИЕ: установленная сборка $installed ниже $minVersion — продолжение из-за -Force"
    }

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
    # SHA-256 каждого скопированного файла Web (не только app.js)
    $webMismatch = @()
    Get-ChildItem -Path $srcWeb -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring((Resolve-Path -LiteralPath $srcWeb).Path.Length).TrimStart('\')
        $dstFile = Join-Path $instWeb $rel
        if (-not (Test-Path -LiteralPath $dstFile)) { $webMismatch += "$rel (отсутствует)"; return }
        $hs = (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash
        $hd = (Get-FileHash -Algorithm SHA256 -LiteralPath $dstFile).Hash
        if ($hs -ne $hd) { $webMismatch += $rel }
    }
    if ($webMismatch.Count -gt 0) { throw "Хэш Web после копирования не совпал: $($webMismatch -join ', ')" }
    Log "files copied: TailRemote.exe=$hDst web=$(@(Get-ChildItem -Path $srcWeb -Recurse -File).Count) файлов, хэши сверены"

    # 4. Запустить службу
    try { Start-Service -Name TailRemote -ErrorAction Stop; Log 'service started' } catch { Log "service start: $($_.Exception.Message)" }
    Start-Sleep -Seconds 2

    # 5. Запустить приложение в сеансе пользователя без прав администратора
    $launched = $false
    try {
        $task = 'TailRemoteCustomLaunch'
        schtasks.exe /Create /TN $task /TR "`"$instExe`"" /SC ONCE /ST 00:00 /F /RL LIMITED /IT /RU $RunAsUser 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) {
            schtasks.exe /Run /TN $task 2>&1 | Out-Null
            # запуск считается успешным только при нулевом коде возврата /Run
            if ($LASTEXITCODE -eq 0) {
                Start-Sleep -Seconds 2
                schtasks.exe /Delete /TN $task /F 2>&1 | Out-Null
                $launched = $true
            } else {
                Log "schtasks /Run: код $LASTEXITCODE — резервный запуск"
                schtasks.exe /Delete /TN $task /F 2>&1 | Out-Null
            }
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
    # Откат из резервной копии при любой ошибке после создания бэкапа
    if ($bak -and (Test-Path -LiteralPath $bak)) {
        try {
            $bakExe = Join-Path $bak 'TailRemote.exe'
            $bakWeb = Join-Path $bak 'Web'
            if (Test-Path -LiteralPath $bakExe) {
                Copy-Item -LiteralPath $bakExe -Destination (Join-Path $InstallDir 'TailRemote.exe') -Force
            }
            if (Test-Path -LiteralPath $bakWeb) {
                $instWebPath = Join-Path $InstallDir 'Web'
                if (Test-Path -LiteralPath $instWebPath) { Remove-Item -LiteralPath $instWebPath -Recurse -Force }
                Copy-Item -LiteralPath $bakWeb -Destination $instWebPath -Recurse -Force
            }
            Log "rollback: файлы восстановлены из $bak"
        } catch {
            Log "rollback НЕ УДАЛСЯ: $($_.Exception.Message) — восстановите вручную из $bak"
        }
        try { Start-Service -Name TailRemote -ErrorAction Stop } catch { Log "service start после отката: $($_.Exception.Message)" }
    }
    exit 1
}
