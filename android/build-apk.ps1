# Build TailRemote APK manually (no Gradle / Android Studio).
# Requirements (already installed under %LOCALAPPDATA%\TailRemoteBuild):
#   - JDK 17 (jdk-17.0.21.1+2)
#   - Android SDK: platforms\android-34 + build-tools\34.0.0
# Native tools (aapt2/zipalign) fail on non-ASCII paths, so everything is staged
# into an ASCII-only directory and built there.
#
# Версионирование: -Version <x.y> -VersionCode <n> — versionName/versionCode
# зашиваются в манифест сборки, итоговый файл TailRemote-<Version>.apk.
# Пример релиза 1.1:  .\build-apk.ps1 -Version 1.1 -VersionCode 2
# Подпись: debug-ключ этого компьютера (%USERPROFILE%\.android\debug.keystore, создаётся
# при первой сборке). Поверх релиза с другим ключом такая сборка не ставится.
[CmdletBinding()]
param(
    [string]$Version = '1.0',
    [int]$VersionCode = 1
)

$ErrorActionPreference = 'Stop'

$proj   = $PSScriptRoot
$tools  = "$env:LOCALAPPDATA\TailRemoteBuild"
$jdk    = "$tools\jdk-17.0.21.1+2"
$sdk    = "$tools\sdk"
$bt     = "$sdk\build-tools\34.0.0"
$aj     = "$sdk\platforms\android-34\android.jar"
$java   = "$jdk\bin\java.exe"
$env:JAVA_HOME = $jdk
$env:Path = "$jdk\bin;$env:Path"

foreach ($p in @($aj, "$bt\aapt2.exe", "$bt\zipalign.exe", "$bt\lib\d8.jar", "$bt\lib\apksigner.jar")) {
    if (!(Test-Path $p)) { throw "Missing: $p" }
}

# ---- stage project into ASCII path ----
$stage = "$tools\stage"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force -Path "$stage\build" | Out-Null
Copy-Item "$proj\res" "$stage\res" -Recurse
Copy-Item "$proj\assets" "$stage\assets" -Recurse
# scripts that both apps add to the viewer
Copy-Item "$proj\..\shared\*.js", "$proj\..\shared\*.json" "$stage\assets"
Copy-Item "$proj\src" "$stage\src" -Recurse
Copy-Item "$proj\AndroidManifest.xml" "$stage\AndroidManifest.xml"
# версия в staged-манифесте (-Version/-VersionCode заменяют значения исходного манифеста)
$manifest = [System.IO.File]::ReadAllText("$stage\AndroidManifest.xml")
$manifest = $manifest -replace 'android:versionCode="\d+"', ('android:versionCode="' + $VersionCode + '"')
$manifest = $manifest -replace 'android:versionName="[^"]*"', ('android:versionName="' + $Version + '"')
[System.IO.File]::WriteAllText("$stage\AndroidManifest.xml", $manifest, (New-Object System.Text.UTF8Encoding($false)))
if (Test-Path "$proj\tests") { Copy-Item "$proj\tests" "$stage\tests" -Recurse }
if (Test-Path "$proj\libs") { Copy-Item "$proj\libs" "$stage\libs" -Recurse }
$ks = "$stage\debug.keystore"
$debugKey = "$env:USERPROFILE\.android\debug.keystore"
if (Test-Path $debugKey) { Copy-Item $debugKey $ks }

$build = "$stage\build"
New-Item -ItemType Directory -Force -Path "$build\obj", "$build\classes", "$build\dex", "$build\gen" | Out-Null

Write-Host '[1/9] aapt2 compile (resources)...'
& "$bt\aapt2.exe" compile --dir "$stage\res" -o "$build\obj\res.zip"
if ($LASTEXITCODE -ne 0) { throw 'aapt2 compile failed' }

Write-Host '[2/9] aapt2 link (base APK + R.java)...'
& "$bt\aapt2.exe" link -o "$build\app-linked.apk" -I $aj `
    --manifest "$stage\AndroidManifest.xml" `
    -A "$stage\assets" `
    --java "$build\gen" `
    "$build\obj\res.zip"
if ($LASTEXITCODE -ne 0) { throw 'aapt2 link failed' }

Write-Host '[3/9] javac...'
$sources = @(Get-ChildItem -Recurse -Filter *.java -Path "$stage\src", "$build\gen" | ForEach-Object { $_.FullName })
$cp = $aj
if (Test-Path "$stage\libs\zxing-core.jar") { $cp = "$aj;$stage\libs\zxing-core.jar" }
$ErrorActionPreference = 'Continue'
$javacOut = & "$jdk\bin\javac.exe" -source 1.8 -target 1.8 -bootclasspath $aj -classpath $cp -encoding UTF-8 -d "$build\classes" $sources 2>&1
$javacCode = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($javacOut) { $javacOut | ForEach-Object { "$_" } }
if ($javacCode -ne 0) { throw 'javac failed' }

Write-Host '[4/9] UrlNormalizeTest...'
New-Item -ItemType Directory -Force -Path "$build\test-classes" | Out-Null
$ErrorActionPreference = 'Continue'
$tcOut = & "$jdk\bin\javac.exe" -encoding UTF-8 -cp "$build\classes;$aj" -d "$build\test-classes" "$stage\tests\UrlNormalizeTest.java" "$stage\tests\android\net\Uri.java" 2>&1
$tcCode = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($tcOut) { $tcOut | ForEach-Object { "$_" } }
if ($tcCode -ne 0) { throw 'test compile failed' }
# test-classes идёт первым — android.net.Uri берётся из JVM-шима, а не из android.jar
$ErrorActionPreference = 'Continue'
$testOut = & $java -cp "$build\test-classes;$build\classes;$aj" com.tailremote.app.UrlNormalizeTest 2>&1
$testCode = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($testOut) { $testOut | ForEach-Object { "$_" } }
if ($testCode -ne 0) { throw 'UrlNormalizeTest failed' }

Write-Host '[5/9] d8 (dex)...'
& "$jdk\bin\jar.exe" cf "$build\classes.zip" -C "$build\classes" .
$ErrorActionPreference = 'Continue'
$d8Inputs = @("$build\classes.zip")
if (Test-Path "$stage\libs\zxing-core.jar") { $d8Inputs += "$stage\libs\zxing-core.jar" }
$d8Out = & $java -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib $aj --output "$build\dex" @d8Inputs 2>&1
$d8Code = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($d8Out) { $d8Out | ForEach-Object { "$_" } }
if ($d8Code -ne 0) { throw 'd8 failed' }

Write-Host '[6/9] embed classes.dex...'
Copy-Item "$build\app-linked.apk" "$build\app-unsigned.apk" -Force
& "$jdk\bin\jar.exe" uf "$build\app-unsigned.apk" -C "$build\dex" classes.dex
if ($LASTEXITCODE -ne 0) { throw 'jar uf failed' }

Write-Host '[7/9] zipalign...'
& "$bt\zipalign.exe" -f 4 "$build\app-unsigned.apk" "$build\app-aligned.apk"
if ($LASTEXITCODE -ne 0) { throw 'zipalign failed' }

Write-Host '[8/9] signing key...'
if (!(Test-Path $ks)) {
    $ErrorActionPreference = 'Continue'
    & "$jdk\bin\keytool.exe" -genkeypair -v -keystore $ks -alias androiddebugkey `
        -storepass android -keypass android -keyalg RSA -keysize 2048 -validity 10000 `
        -dname "CN=Android Debug,O=Android,C=US" 2>&1 | Out-Null
    $ktCode = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($ktCode -ne 0) { throw 'keytool failed' }
}

Write-Host '[9/9] apksigner...'
$finalStage = "$build\TailRemote-$Version.apk"
if (Test-Path $finalStage) { Remove-Item $finalStage -Force }
$ErrorActionPreference = 'Continue'
$signOut = & $java -jar "$bt\lib\apksigner.jar" sign --ks $ks --ks-pass pass:android --ks-key-alias androiddebugkey --out $finalStage "$build\app-aligned.apk" 2>&1
$signCode = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($signOut) { $signOut | ForEach-Object { "$_" } }
if ($signCode -ne 0) { throw 'apksigner failed' }

# keep a new debug key for the next build, copy the APK back to the project
# (PowerShell handles unicode paths fine)
if (!(Test-Path $debugKey)) {
    New-Item -ItemType Directory -Force -Path (Split-Path $debugKey) | Out-Null
    Copy-Item $ks $debugKey
}
$final = Join-Path $proj "TailRemote-$Version.apk"
if (Test-Path $final) { Remove-Item $final -Force }
Copy-Item $finalStage $final -Force

$ErrorActionPreference = 'Continue'
$verifyOut = & $java -jar "$bt\lib\apksigner.jar" verify --verbose --print-certs $final 2>&1
$verifyCode = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($verifyOut) { $verifyOut | ForEach-Object { "$_" } }
if ($verifyCode -ne 0) { throw 'signature verify failed' }
Write-Host ''
Write-Host "OK: $final"
Write-Host ("Size: {0:N1} MB" -f ((Get-Item $final).Length / 1MB))