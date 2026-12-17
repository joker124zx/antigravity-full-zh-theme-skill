param(
    [switch]$CheckNetwork,
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$PassThruArgs
)

$AntigravityExe = "$env:LOCALAPPDATA\Programs\antigravity\Antigravity.exe"
$DaemonVbs = "$env:USERPROFILE\.gemini\antigravity\theme-patch\AntigravityThemeDaemon.vbs"
$WatchdogVbs = "$env:USERPROFILE\.gemini\antigravity\scripts\AntigravityThemeWatchdog.vbs"
$ProxyUrl = if ($env:ANTIGRAVITY_PROXY_URL) { $env:ANTIGRAVITY_PROXY_URL } else { 'http://127.0.0.1:7890' }
$Bypass = 'localhost,127.0.0.1,::1,.local'

if ($CheckNetwork) {
    if ($ProxyUrl) {
        & curl.exe --proxy $ProxyUrl --connect-timeout 6 --max-time 15 -sS -o NUL -w "HTTP=%{http_code} EXIT=%{exitcode}`n" https://oauth2.googleapis.com/token
    } else {
        & curl.exe --noproxy '*' --connect-timeout 6 --max-time 15 -sS -o NUL -w "HTTP=%{http_code} EXIT=%{exitcode}`n" https://oauth2.googleapis.com/token
    }
    exit $LASTEXITCODE
}

# Ensure theme & i18n daemon + WMI watchdog are alive outside any Job Object
foreach ($vbs in @($DaemonVbs, $WatchdogVbs)) {
    if (Test-Path $vbs) {
        try {
            $null = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
                CommandLine = "wscript.exe //B //NoLogo `"$vbs`""
            }
        } catch {}
    }
}

# Auto-detect whether local proxy (default 127.0.0.1:7890) is listening; fall back to Windows system proxy if set
$EffectiveProxy = ''
try {
    $uri = [System.Uri]$ProxyUrl
    $tcp = New-Object System.Net.Sockets.TcpClient
    $ar = $tcp.BeginConnect($uri.Host, $uri.Port, $null, $null)
    if ($ar.AsyncWaitHandle.WaitOne(300, $false) -and $tcp.Connected) {
        $EffectiveProxy = $ProxyUrl
    }
    $tcp.Close()
} catch {}

if (-not $EffectiveProxy) {
    try {
        $inet = Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings" -ErrorAction SilentlyContinue
        if ($inet -and $inet.ProxyEnable -eq 1 -and $inet.ProxyServer) {
            $rawSrv = [string]$inet.ProxyServer
            if ($rawSrv -notmatch '://') { $rawSrv = "http://$rawSrv" }
            $EffectiveProxy = $rawSrv
        }
    } catch {}
}

$CleanExtraArgs = @()
if ($PassThruArgs) {
    foreach ($a in $PassThruArgs) {
        if ($a -and $a -notmatch '^--updated$' -and $a -notmatch '^--remote-debugging-port' -and $a -notmatch '^--proxy-server' -and $a -notmatch '^--proxy-bypass-list') {
            $CleanExtraArgs += $a
        }
    }
}

$LaunchArgs = @('--remote-debugging-port=0')
if ($EffectiveProxy) {
    $env:HTTP_PROXY = $EffectiveProxy
    $env:HTTPS_PROXY = $EffectiveProxy
    $env:ALL_PROXY = $EffectiveProxy
    $env:http_proxy = $EffectiveProxy
    $env:https_proxy = $EffectiveProxy
    $env:all_proxy = $EffectiveProxy
    $env:NO_PROXY = $Bypass
    $env:no_proxy = $Bypass
    $LaunchArgs += "--proxy-server=$EffectiveProxy"
    $LaunchArgs += '--proxy-bypass-list=localhost;127.0.0.1;[::1];*.local'
}
$LaunchArgs += $CleanExtraArgs

$QuotedArgs = ($LaunchArgs | ForEach-Object {
    if ($_ -match '\s') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ }
}) -join ' '

# Detach completely from any console handle so Windows Terminal never attaches to Electron stdout/stderr
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $AntigravityExe
$psi.Arguments = $QuotedArgs
$psi.WorkingDirectory = $env:USERPROFILE
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true
[void][System.Diagnostics.Process]::Start($psi)
