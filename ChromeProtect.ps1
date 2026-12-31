# ===== Profile Lock - Chrome policy protection =====
# Things an extension cannot block (DevTools, Gemini, Guest mode, new profiles)
# are turned off here with official Chrome policies (Windows registry, needs admin).
# NOTE: these policies apply to ALL Chrome profiles on this computer.

$ErrorActionPreference = 'Stop'
$Here    = Split-Path -Parent $MyInvocation.MyCommand.Path
$KeyFile = Join-Path $Here 'lock.key'                       # folder password from FolderLock (if set)
$Pol     = 'HKLM:\SOFTWARE\Policies\Google\Chrome'
$Force   = "$Pol\ExtensionInstallForcelist"
$Mine    = 'HKLM:\SOFTWARE\ProfileLock'
$Update  = 'https://clients2.google.com/service/update2/crx'
$StoreId = 'ccedpgfncbiifdledkbmpnnomjjpoekj'                 # Profile Lock on the Chrome Web Store

function Read-Pw([string]$prompt) {
    $s = Read-Host $prompt -AsSecureString
    $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
function Get-Hash([string]$pw, [string]$salt) {
    $kdf = New-Object Security.Cryptography.Rfc2898DeriveBytes($pw, [Convert]::FromBase64String($salt), 200000)
    [Convert]::ToBase64String($kdf.GetBytes(32))
}
# The password for turning the protection off: the one set with option 2, otherwise the folder password
function Get-Key {
    $k = (Get-ItemProperty -Path $Mine -Name RemoveKey -ErrorAction SilentlyContinue).RemoveKey
    if (-not $k -and (Test-Path $KeyFile)) { $k = Get-Content $KeyFile -Raw }
    return $k
}
function Set-RemovePassword {
    while ($true) {
        $p1 = Read-Pw 'New password for removing Profile Lock (min 4 chars)'
        $p2 = Read-Pw 'Repeat password'
        if ($p1.Length -lt 4) { Write-Host 'Too short.' -ForegroundColor Red; continue }
        if ($p1 -cne $p2)     { Write-Host 'Passwords do not match.' -ForegroundColor Red; continue }
        $saltBytes = New-Object byte[] 16
        [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($saltBytes)
        $salt = [Convert]::ToBase64String($saltBytes)
        New-ItemProperty -Path $Mine -Name RemoveKey -Value ("$salt`:" + (Get-Hash $p1 $salt)) -PropertyType String -Force | Out-Null
        return
    }
}
function Test-Password {
    $key = Get-Key
    if (-not $key) { return $true }                          # no password set yet
    $salt, $hash = $key.Trim().Split(':')
    for ($i = 1; $i -le 3; $i++) {
        if ((Get-Hash (Read-Pw 'Password') $salt) -ceq $hash) { return $true }
        Write-Host "Wrong password ($i/3)." -ForegroundColor Red; Start-Sleep -Seconds (2 * $i)
    }
    return $false
}
function Set-Dword($name, $value) {
    if (-not (Test-Path $Pol)) { New-Item -Path $Pol -Force | Out-Null }
    New-ItemProperty -Path $Pol -Name $name -Value $value -PropertyType DWord -Force | Out-Null
}
function Show-Status {
    Write-Host "`nCurrent Chrome policies set by this script:"
    foreach ($n in 'DeveloperToolsAvailability','GeminiSettings','BrowserGuestModeEnabled','BrowserAddPersonEnabled','IncognitoModeAvailability') {
        $v = (Get-ItemProperty -Path $Pol -Name $n -ErrorAction SilentlyContinue).$n
        Write-Host ("  {0,-28} {1}" -f $n, $(if ($null -eq $v) { '-' } else { $v }))
    }
    $id = (Get-ItemProperty -Path $Mine -Name ForceId -ErrorAction SilentlyContinue).ForceId
    Write-Host ("  {0,-28} {1}" -f 'Force-installed Profile Lock', $(if ($id) { $id } else { '-' }))
}

function Enable-Protection {
    Set-Dword 'DeveloperToolsAvailability' 2      # 2 = DevTools off everywhere
    Set-Dword 'GeminiSettings' 1                  # 1 = Gemini in Chrome off
    Set-Dword 'BrowserGuestModeEnabled' 0         # no Guest mode
    Set-Dword 'BrowserAddPersonEnabled' 0         # no new profiles from the profile menu
    if ((Read-Host 'Also turn OFF Incognito windows? (y/n)') -eq 'y') { Set-Dword 'IncognitoModeAvailability' 1 }
    Write-Host "`n[OK] Protection ON. Restart Chrome (or open chrome://policy and click 'Reload policies')." -ForegroundColor Green
    if (-not (Get-ItemProperty -Path $Mine -Name ForceId -ErrorAction SilentlyContinue).ForceId) {
        Write-Host "NOTE: Profile Lock itself can still be removed from Chrome. Only option 2 stops that." -ForegroundColor Yellow
    }
}

function Enable-ForceInstall {
    Write-Host "`nThis installs Profile Lock from the Chrome Web Store and stops anyone from removing it."
    $id = (Read-Host 'Press Enter to continue (or type another extension ID)').Trim().ToLower()
    if (-not $id) { $id = $StoreId }
    if ($id -notmatch '^[a-p]{32}$') { Write-Host 'That is not a valid extension ID.' -ForegroundColor Red; return }
    if (-not (Test-Path $Mine)) { New-Item -Path $Mine -Force | Out-Null }
    if (-not (Get-Key)) { Set-RemovePassword }
    if (-not (Test-Path $Force)) { New-Item -Path $Force -Force | Out-Null }
    $props = (Get-ItemProperty -Path $Force).PSObject.Properties | Where-Object { $_.Name -match '^\d+$' }
    if (-not ($props | Where-Object { $_.Value -like "$id;*" })) {
        $n = 1; while ($props.Name -contains "$n") { $n++ }
        New-ItemProperty -Path $Force -Name "$n" -Value "$id;$Update" -PropertyType String -Force | Out-Null
    }
    New-ItemProperty -Path $Mine -Name ForceId -Value $id -PropertyType String -Force | Out-Null
    Set-Dword 'DeveloperToolsAvailability' 0      # 0 = DevTools allowed for websites, blocked for policy-installed extensions
    Write-Host "`n[OK] Profile Lock is now force-installed: it cannot be removed or turned off from Chrome," -ForegroundColor Green
    Write-Host "     and DevTools works again on websites but not on the lock page." -ForegroundColor Green
    Write-Host "     To remove it later, run this again and choose 3. It asks for the password."
    Write-Host "     Remove the unpacked copy from chrome://extensions, then restart Chrome."
    Write-Host "     Every Chrome profile on this computer gets Profile Lock and asks for its own new password."
}

function Disable-Protection {
    if (-not (Test-Password)) { Write-Host 'Refused.' -ForegroundColor Red; return }
    foreach ($n in 'DeveloperToolsAvailability','GeminiSettings','BrowserGuestModeEnabled','BrowserAddPersonEnabled','IncognitoModeAvailability') {
        Remove-ItemProperty -Path $Pol -Name $n -ErrorAction SilentlyContinue
    }
    $id = (Get-ItemProperty -Path $Mine -Name ForceId -ErrorAction SilentlyContinue).ForceId
    if ($id -and (Test-Path $Force)) {
        (Get-ItemProperty -Path $Force).PSObject.Properties | Where-Object { $_.Name -match '^\d+$' -and $_.Value -like "$id;*" } |
            ForEach-Object { Remove-ItemProperty -Path $Force -Name $_.Name }
    }
    Remove-Item -Path $Mine -Recurse -ErrorAction SilentlyContinue
    Write-Host "`n[OK] Protection OFF. Restart Chrome." -ForegroundColor Green
}

Show-Status
Write-Host "`n  1 = Turn ON protection (DevTools, Gemini, Guest mode, new profiles OFF)"
Write-Host "  2 = Stop Profile Lock from being removed (uses the Web Store version)"
Write-Host "  3 = Turn OFF all protection (asks for the password)"
switch (Read-Host "`nChoose") {
    '1' { Enable-Protection }
    '2' { Enable-ForceInstall }
    '3' { Disable-Protection }
    default { Write-Host 'Nothing changed.' }
}
