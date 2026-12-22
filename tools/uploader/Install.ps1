<#
  Minuit BiS uploader: installer (no admin rights needed). Double-click Install.bat to run it.
    1. finds World of Warcraft\_forever_ (or asks for it);
    2. installs or updates the MinuitBisExport addon from this folder;
    3. asks for a GitHub key that can only write to the website's repository, checks it,
       and saves it encrypted by Windows for this Windows user;
    4. schedules the uploader every 15 minutes and at logon, with no window, then runs it once.
  Run it again any time to change the key or the WoW folder. Uninstall.bat removes everything.
#>
$ErrorActionPreference = 'Stop'
$Repo = 'KarmaIsABeatch/wow-forever-bis'
$Branch = 'main'
$RepoPath = 'imports/MinuitBisExport.lua'
$TaskName = 'Minuit BiS uploader'
$Src = Split-Path -Parent $MyInvocation.MyCommand.Path
$Dest = Join-Path $env:LOCALAPPDATA 'MinuitBisUploader'
$Fr = (Get-UICulture).TwoLetterISOLanguageName -eq 'fr'
function T([string]$En, [string]$FrText) { if ($Fr) { $FrText } else { $En } }
function Step([string]$Text) { Write-Host ''; Write-Host $Text -ForegroundColor Yellow }
function Stop-Install([string]$Text) { Write-Host ''; Write-Host $Text -ForegroundColor Red; exit 1 }
function Test-Forever([string]$Path) {
    if (-not $Path) { return $false }
    return (Test-Path -LiteralPath (Join-Path $Path 'WTF')) -or (Test-Path -LiteralPath (Join-Path $Path 'Interface'))
}
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

Write-Host 'Minuit BiS uploader' -ForegroundColor Cyan
Write-Host (T 'Sends your in-game export to the website by itself after you log out of WoW.' `
              'Envoie tout seul votre export en jeu au site après votre déconnexion de WoW.')

# 1. World of Warcraft\_forever_
Step (T '1/4  Looking for World of Warcraft...' '1/4  Recherche de World of Warcraft...')
$OldCfg = $null
if (Test-Path -LiteralPath (Join-Path $Dest 'config.json')) {
    try { $OldCfg = Get-Content -LiteralPath (Join-Path $Dest 'config.json') -Raw -Encoding UTF8 | ConvertFrom-Json } catch { }
}
$Wow = $null
if ($OldCfg -and (Test-Forever $OldCfg.wowFolder)) {
    $Wow = $OldCfg.wowFolder
} else {
    $roots = New-Object System.Collections.Generic.List[string]
    # Where Battle.net says WoW is (InstallPath points to a game folder such as _retail_)
    $keys = @{
        'HKLM:\SOFTWARE\WOW6432Node\Blizzard Entertainment\World of Warcraft'                = 'InstallPath'
        'HKLM:\SOFTWARE\Blizzard Entertainment\World of Warcraft'                             = 'InstallPath'
        'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\World of Warcraft' = 'InstallLocation'
    }
    foreach ($key in $keys.Keys) {
        try {
            $p = [string](Get-ItemProperty -LiteralPath $key -ErrorAction Stop).($keys[$key])
            if ($p) { $p = $p.TrimEnd('\'); $roots.Add($p); $roots.Add((Split-Path -Parent $p)) }
        } catch { }
    }
    foreach ($drive in [IO.DriveInfo]::GetDrives()) {
        if ($drive.DriveType -ne 'Fixed' -or -not $drive.IsReady) { continue }
        foreach ($sub in 'Program Files (x86)\World of Warcraft', 'Program Files\World of Warcraft', 'World of Warcraft',
                         'Games\World of Warcraft', 'Jeux\World of Warcraft', 'Battle.net\World of Warcraft', 'Blizzard\World of Warcraft') {
            $roots.Add((Join-Path $drive.RootDirectory.FullName $sub))
        }
    }
    foreach ($root in $roots) {
        if (-not $root) { continue }
        try {
            if ((Split-Path -Leaf $root) -eq '_forever_' -and (Test-Forever $root)) { $Wow = $root; break }
            if (Test-Forever (Join-Path $root '_forever_')) { $Wow = Join-Path $root '_forever_'; break }
        } catch { }
    }
}
if (-not $Wow) {
    Write-Host (T "I couldn't find it by myself. Pick the _forever_ folder inside your World of Warcraft folder." `
                  "Je ne l'ai pas trouvé tout seul. Choisissez le dossier _forever_ dans votre dossier World of Warcraft.")
    $picked = $null
    try {
        Add-Type -AssemblyName System.Windows.Forms
        $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
        $dialog.Description = T 'Select the _forever_ folder (inside World of Warcraft)' 'Sélectionnez le dossier _forever_ (dans World of Warcraft)'
        $owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }
        if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { $picked = $dialog.SelectedPath }
        $owner.Dispose()
    } catch {
        $picked = ([string](Read-Host (T 'Type or paste the path of the _forever_ folder' 'Tapez ou collez le chemin du dossier _forever_'))).Trim('" ')
    }
    if ($picked) {
        if (Test-Forever (Join-Path $picked '_forever_')) { $picked = Join-Path $picked '_forever_' }
        if (Test-Forever $picked) { $Wow = $picked }
    }
}
if (-not $Wow) {
    Stop-Install (T 'World of Warcraft (the _forever_ folder) was not found. Run Install.bat again and pick the folder.' `
                    'World of Warcraft (le dossier _forever_) est introuvable. Relancez Install.bat et choisissez le dossier.')
}
Write-Host ((T 'Found: ' 'Trouvé : ') + $Wow)

# 2. The addon
Step (T '2/4  Installing the MinuitBisExport addon...' "2/4  Installation de l'addon MinuitBisExport...")
$addonSrc = Join-Path $Src 'MinuitBisExport'
$addons = Join-Path $Wow 'Interface\AddOns'
if (Test-Path -LiteralPath (Join-Path $addonSrc 'MinuitBisExport.toc')) {
    try {
        $addonDest = Join-Path $addons 'MinuitBisExport'
        New-Item -ItemType Directory -Force -Path $addonDest | Out-Null
        Copy-Item -Path (Join-Path $addonSrc '*') -Destination $addonDest -Recurse -Force
        Write-Host (T 'Done. If WoW is open, type /reload to load it.' 'Fait. Si WoW est ouvert, tapez /reload pour le charger.')
    } catch {
        Write-Host ((T "Couldn't copy the addon ({0}). Copy the MinuitBisExport folder into {1} yourself." `
                       "Impossible de copier l'addon ({0}). Copiez vous-même le dossier MinuitBisExport dans {1}.") -f $_.Exception.Message, $addons) -ForegroundColor Red
    }
} else {
    Write-Host (T 'No addon in this folder: skipped.' "Pas d'addon dans ce dossier : étape sautée.")
}
if (-not (Test-Path -LiteralPath (Join-Path $addons 'AtlasLoot_Forever_Edition'))) {
    Write-Host (T 'Tip: install AtlasLoot Forever Edition (CurseForge) so new raid loot reaches the site by itself.' `
                  'Conseil : installez AtlasLoot Forever Edition (CurseForge) pour que le nouveau butin de raid arrive tout seul sur le site.') -ForegroundColor DarkYellow
}

# 3. The GitHub key
Step (T '3/4  GitHub key' '3/4  Clé GitHub')
$helpEn = @"
Your browser opens GitHub's "new token" page, already filled in. On that page:
  - under "Repository access", choose "Only select repositories", then pick wow-forever-bis;
  - check that "Contents" says "Read and write" (Permissions section);
  - click "Generate token", then copy the key (it starts with github_pat_).
"@
$helpFr = @"
Votre navigateur ouvre la page GitHub "new token", déjà remplie. Sur cette page :
  - dans "Repository access", choisissez "Only select repositories", puis wow-forever-bis ;
  - vérifiez que "Contents" indique "Read and write" (section Permissions) ;
  - cliquez sur "Generate token", puis copiez la clé (elle commence par github_pat_).
"@
Write-Host (T $helpEn $helpFr)
$tokenPage = 'https://github.com/settings/personal-access-tokens/new?name=Minuit+BiS+uploader&description=Sends+the+in-game+export+to+wow-forever-bis&expires_in=366&contents=write'
Write-Host ((T "If the page doesn't open: " "Si la page ne s'ouvre pas : ") + $tokenPage) -ForegroundColor DarkGray
try { Start-Process $tokenPage } catch { }

$login = $null
for ($try = 1; $try -le 3 -and -not $login; $try++) {
    Write-Host ''
    $secure = Read-Host -AsSecureString (T 'Paste the key here (Ctrl+V or right-click, it stays hidden), then press Enter' `
                                            'Collez la clé ici (Ctrl+V ou clic droit, elle reste cachée), puis appuyez sur Entrée')
    $plain = (New-Object System.Net.NetworkCredential('', $secure)).Password.Trim()
    if (-not $plain) { continue }
    $headers = @{ Authorization = "Bearer $plain"; Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28' }
    try {
        $me = Invoke-RestMethod -Uri 'https://api.github.com/user' -Headers $headers -UserAgent 'MinuitBisUploader' -TimeoutSec 60
        # Write test that changes nothing visible: stores a tiny unreferenced object in the repository (no commit)
        $probe = @{ content = 'Minuit BiS uploader key check'; encoding = 'utf-8' } | ConvertTo-Json
        $null = Invoke-RestMethod -Method Post -Uri "https://api.github.com/repos/$Repo/git/blobs" -Headers $headers `
            -UserAgent 'MinuitBisUploader' -TimeoutSec 60 -Body $probe -ContentType 'application/json'
        $login = $me.login
        $userId = $me.id
    } catch {
        $err = $_
        $code = 0
        try { $code = [int]$err.Exception.Response.StatusCode } catch { }
        if ($code -eq 401) {
            Write-Host (T 'GitHub refused this key. Copy the whole key again and paste it.' 'GitHub refuse cette clé. Recopiez la clé entière et collez-la.') -ForegroundColor Red
        } elseif ($code -eq 403 -or $code -eq 404) {
            Write-Host (T "This key can't write to wow-forever-bis. On GitHub, edit the key: Repository access = wow-forever-bis, Contents = Read and write. Then paste it again." `
                          "Cette clé ne peut pas écrire dans wow-forever-bis. Sur GitHub, modifiez la clé : Repository access = wow-forever-bis, Contents = Read and write. Puis collez-la à nouveau.") -ForegroundColor Red
        } else {
            Write-Host ((T 'Could not check the key: ' 'Impossible de vérifier la clé : ') + $err.Exception.Message) -ForegroundColor Red
        }
    }
}
if (-not $login) { Stop-Install (T 'No working key, nothing was installed. Run Install.bat again when ready.' "Pas de clé valide, rien n'a été installé. Relancez Install.bat quand vous êtes prêt.") }
Write-Host (T 'Key OK.' 'Clé OK.') -ForegroundColor Green

New-Item -ItemType Directory -Force -Path $Dest | Out-Null
foreach ($f in 'MinuitBisUploader.ps1', 'Uninstall.ps1', 'Uninstall.bat') {
    Copy-Item -LiteralPath (Join-Path $Src $f) -Destination $Dest -Force
}
Get-ChildItem -LiteralPath $Dest -File | Unblock-File
# Encrypted with Windows DPAPI: only this Windows user, on this PC, can read it back
ConvertFrom-SecureString (ConvertTo-SecureString $plain -AsPlainText -Force) | Set-Content -LiteralPath (Join-Path $Dest 'token.dat') -Encoding ASCII
$plain = $null
[ordered]@{
    repo        = $Repo
    branch      = $Branch
    path        = $RepoPath
    wowFolder   = $Wow
    # GitHub's private address for your account, so commits never show your real e-mail
    authorName  = 'Minuit BiS uploader'
    authorEmail = "$userId+$login@users.noreply.github.com"
} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Dest 'config.json') -Encoding UTF8
# A new key or folder means a fresh start
Remove-Item -LiteralPath (Join-Path $Dest 'state.json') -ErrorAction SilentlyContinue

# 4. The schedule
Step (T '4/4  Scheduling the automatic upload...' "4/4  Programmation de l'envoi automatique...")
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$powershell = Join-Path $PSHOME 'powershell.exe'
$conhost = Join-Path $env:SystemRoot 'System32\conhost.exe'
$uploaderScript = Join-Path $Dest 'MinuitBisUploader.ps1'
# conhost --headless runs PowerShell with no window at all (PowerShell's own hidden mode still flashes one on Windows 11)
$action = New-ScheduledTaskAction -Execute $conhost -WorkingDirectory $Dest `
    -Argument ('--headless "{0}" -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "{1}"' -f $powershell, $uploaderScript)
try {
    $every = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 15)
} catch {
    $every = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 15) -RepetitionDuration (New-TimeSpan -Days 3650)
}
$atLogon = New-ScheduledTaskTrigger -AtLogOn -User $user
$atLogon.Delay = 'PT2M'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 10) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$null = Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $every, $atLogon -Settings $settings -Principal $principal -Force `
    -Description 'Sends the Minuit BiS in-game export to the website when it changes (every 15 minutes, no window). Remove it with Uninstall.bat.'

Write-Host ''
Write-Host (T 'First check:' 'Première vérification :')
& $uploaderScript -Interactive

# Check that the scheduled, windowless run works too
$stateFile = Join-Path $Dest 'state.json'
$before = (Get-Item -LiteralPath $stateFile).LastWriteTimeUtc
Start-Sleep -Seconds 1
Start-ScheduledTask -TaskName $TaskName
$ok = $false
for ($i = 0; $i -lt 60 -and -not $ok; $i++) {
    Start-Sleep -Seconds 1
    $ok = (Get-Item -LiteralPath $stateFile).LastWriteTimeUtc -gt $before
}
Write-Host ''
if ($ok) {
    Write-Host (T 'All set! The website now updates by itself a few minutes after you log out of WoW.' `
                  "C'est prêt ! Le site se met maintenant à jour tout seul quelques minutes après votre déconnexion de WoW.") -ForegroundColor Green
} else {
    Write-Host (T 'Installed, but the automatic run did not answer within a minute. Open the log below; if it stays empty, tell Claude "the uploader task did not run".' `
                  "Installé, mais l'envoi automatique n'a pas répondu en une minute. Ouvrez le journal ci-dessous ; s'il reste vide, dites à Claude « la tâche d'envoi ne s'est pas lancée ».") -ForegroundColor DarkYellow
}
Write-Host ((T 'Log: ' 'Journal : ') + (Join-Path $Dest 'log.txt'))
Write-Host (T 'To remove it: Uninstall.bat (here or in that folder).' 'Pour le retirer : Uninstall.bat (ici ou dans ce dossier).')
