# ===== Profile Lock - Folder protection (password + admin) =====
# LOCK  : owner -> Administrators, inheritance removed, normal users get READ only,
#         Everyone is denied delete/rename/write. Chrome can still read the extension.
# UNLOCK: needs Administrator rights (UAC) AND the folder password.

$ErrorActionPreference = 'Stop'
$Target  = Split-Path -Parent $MyInvocation.MyCommand.Path
$KeyFile = Join-Path $Target 'lock.key'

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
function Set-Password {
    while ($true) {
        $p1 = Read-Pw 'New folder password (min 4 chars)'
        $p2 = Read-Pw 'Repeat password'
        if ($p1.Length -lt 4) { Write-Host 'Too short.' -ForegroundColor Red; continue }
        if ($p1 -ne $p2)      { Write-Host 'Passwords do not match.' -ForegroundColor Red; continue }
        $saltBytes = New-Object byte[] 16
        [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($saltBytes)
        $salt = [Convert]::ToBase64String($saltBytes)
        Set-Content -Path $KeyFile -Value ("$salt`:" + (Get-Hash $p1 $salt)) -Encoding ASCII
        Write-Host 'Password saved.' -ForegroundColor Green
        return
    }
}
function Test-Password {
    $salt, $hash = (Get-Content $KeyFile -Raw).Trim().Split(':')
    for ($i = 1; $i -le 3; $i++) {
        if ((Get-Hash (Read-Pw 'Folder password') $salt) -eq $hash) { return $true }
        Write-Host "Wrong password ($i/3)." -ForegroundColor Red
        Start-Sleep -Seconds (2 * $i)
    }
    return $false
}
function Test-Locked {
    $deny = (Get-Acl -LiteralPath $Target).Access | Where-Object { $_.AccessControlType -eq 'Deny' }
    return [bool]$deny
}

function Lock-Folder {
    if (-not (Test-Path $KeyFile)) { Write-Host 'First time: set a password for unlocking.'; Set-Password }
    attrib +h +s "$Target"
    icacls "$Target" /setowner '*S-1-5-32-544' /T /C /Q | Out-Null           # owner = Administrators
    icacls "$Target" /reset /T /C /Q | Out-Null                                # children: inherit only
    icacls "$Target" /inheritance:r /grant:r `
        '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-545:(OI)(CI)RX' /C /Q | Out-Null
    icacls "$Target" /deny '*S-1-1-0:(OI)(CI)(DE,DC,WD,AD,WA,WEA)' /C /Q | Out-Null
    Write-Host "`n[OK] Folder LOCKED. Unlocking now needs admin rights + password." -ForegroundColor Green
}

function Unlock-Folder {
    if (-not (Test-Password)) { Write-Host 'Unlock refused.' -ForegroundColor Red; return }
    icacls "$Target" /remove:d '*S-1-1-0' /C /Q | Out-Null
    icacls "$Target" /reset /T /C /Q | Out-Null        # back to normal Windows permissions
    attrib -h -s "$Target"
    Write-Host "`n[OK] Folder UNLOCKED. You can now edit or delete it." -ForegroundColor Green
}

if (-not (Test-Path (Join-Path $Target 'extension\manifest.json'))) {
    Write-Host '"extension" folder not found next to this script.' -ForegroundColor Red; return
}

$locked = Test-Locked
Write-Host "`nFolder : $Target"
Write-Host ("Status : " + $(if ($locked) { 'LOCKED' } else { 'UNLOCKED' }))
if ($locked) {
    Write-Host "`n  1 = Unlock"
    if ((Read-Host 'Choose') -eq '1') { Unlock-Folder }
} else {
    Write-Host "`n  1 = Lock`n  2 = Change folder password"
    switch (Read-Host 'Choose') {
        '1' { Lock-Folder }
        '2' { if (-not (Test-Path $KeyFile) -or (Test-Password)) { Set-Password } }
    }
}
