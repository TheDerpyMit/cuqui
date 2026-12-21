$ErrorActionPreference = 'Stop'
# Fetch the exact resolved revision while the independent toolchain installs.
$checkout = Start-Job -WorkingDirectory $PSScriptRoot -ScriptBlock {
    $env:GIT_CONFIG_COUNT = "1"
    $env:GIT_CONFIG_KEY_0 = "checkout.workers"
    $env:GIT_CONFIG_VALUE_0 = "0"
    python -u bootstrap.py --checkout-only 2>&1 | ForEach-Object { "$_" }
    if ($LASTEXITCODE -ne 0) { throw "Firefox checkout failed ($LASTEXITCODE)" }
}
try {
    Invoke-WebRequest https://ftp.mozilla.org/pub/mozilla/libraries/win32/MozillaBuildSetup-Latest.exe -OutFile mb.exe
    $installer = Start-Process -FilePath .\mb.exe -ArgumentList '/S' -Wait -PassThru
    if ($installer.ExitCode -ne 0) { throw "MozillaBuild installer exited with $($installer.ExitCode)" }
    Receive-Job -Job $checkout -Wait -ErrorAction Stop
    if ($checkout.State -ne 'Completed') { throw 'Firefox checkout failed' }
} finally {
    Remove-Job -Job $checkout -Force
}
