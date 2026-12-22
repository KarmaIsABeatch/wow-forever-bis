<#
  Minuit BiS uploader / Envoi automatique de l'export Minuit BiS

  Sends the in-game export (World of Warcraft\_forever_\WTF\Account\<account>\SavedVariables\MinuitBisExport.lua)
  to the website's GitHub repository when its content changes. Install.ps1 schedules it every 15 minutes and
  at logon, with no window. Its folder (%LOCALAPPDATA%\MinuitBisUploader) holds:
    config.json  repository, branch and WoW folder
    token.dat    the GitHub key, encrypted by Windows so that only this Windows user can read it
    state.json   fingerprint of the last export sent
    log.txt      what happened (a line only when something changes)
  Only the export file is sent, and only if: it comes from addon version 2 or later, its scan finished,
  it is complete, and it holds no text formatting codes (which other addons use for names and icons).

  Run it by hand:  powershell -ExecutionPolicy Bypass -File MinuitBisUploader.ps1 -Interactive
#>
param([switch]$Interactive)

$ErrorActionPreference = 'Stop'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogFile = Join-Path $Here 'log.txt'
$StateFile = Join-Path $Here 'state.json'
$Fr = (Get-UICulture).TwoLetterISOLanguageName -eq 'fr'
function T([string]$En, [string]$FrText) { if ($Fr) { $FrText } else { $En } }

$State = [ordered]@{ fingerprint = ''; sentAt = ''; checkedAt = ''; lastNote = '' }
if (Test-Path -LiteralPath $StateFile) {
    try {
        $saved = Get-Content -LiteralPath $StateFile -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($k in @($State.Keys)) { if ($saved.$k) { $State[$k] = [string]$saved.$k } }
    } catch { }
}
function Save-State {
    $State.checkedAt = (Get-Date).ToString('s')
    $State | ConvertTo-Json | Set-Content -LiteralPath $StateFile -Encoding UTF8
}
# Shows the message when run by hand; writes it to the log only when it differs from the last one
function Note([string]$Message) {
    if ($Interactive) { Write-Host $Message }
    if ($State.lastNote -ne $Message) {
        Add-Content -LiteralPath $LogFile -Value ('{0:yyyy-MM-dd HH:mm}  {1}' -f (Get-Date), $Message) -Encoding UTF8
        $State.lastNote = $Message
    }
}
function Get-HttpStatus($ErrorRecord) {
    $response = $ErrorRecord.Exception.Response
    if ($response -and $response.StatusCode) { return [int]$response.StatusCode }
    return 0
}

if ((Test-Path -LiteralPath $LogFile) -and (Get-Item -LiteralPath $LogFile).Length -gt 200KB) {
    $tail = Get-Content -LiteralPath $LogFile -Encoding UTF8 | Select-Object -Last 500
    Set-Content -LiteralPath $LogFile -Value $tail -Encoding UTF8
}

try {
    $Cfg = Get-Content -LiteralPath (Join-Path $Here 'config.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $Api = if ($Cfg.apiBase) { $Cfg.apiBase } else { 'https://api.github.com' }

    # 1. The newest export among the game's accounts
    $accounts = Join-Path $Cfg.wowFolder 'WTF\Account'
    $file = $null
    if (Test-Path -LiteralPath $accounts) {
        $file = Get-ChildItem -LiteralPath $accounts -Directory -ErrorAction SilentlyContinue |
            ForEach-Object { Join-Path $_.FullName 'SavedVariables\MinuitBisExport.lua' } |
            Where-Object { Test-Path -LiteralPath $_ } |
            ForEach-Object { Get-Item -LiteralPath $_ } |
            Sort-Object LastWriteTime -Descending | Select-Object -First 1
    }
    if (-not $file) {
        Note (T 'No export yet: log in to WoW with the MinuitBisExport addon, wait for its message in chat, then log out.' `
                "Pas encore d'export : connectez-vous à WoW avec l'addon MinuitBisExport, attendez son message dans le chat, puis déconnectez-vous.")
        Save-State
        exit 0
    }
    # Let the game finish writing it
    if ($file.LastWriteTime -gt (Get-Date).AddSeconds(-20)) { Start-Sleep -Seconds 20 }

    $bytes = [IO.File]::ReadAllBytes($file.FullName)
    $text = [Text.Encoding]::UTF8.GetString($bytes)

    # 2. Only a complete export from addon v2+, with no formatting codes, goes online
    if ($text -notmatch '^\s*MinuitBisExportDB\s*=\s*\{' -or $text -notmatch '\n\}\s*$') {
        Note (T 'The export file looks incomplete. Waiting for the next one.' "Le fichier d'export semble incomplet. En attente du prochain.")
        Save-State
        exit 0
    }
    $version = 0
    if ($text -match '\["version"\]\s*=\s*(\d+)') { $version = [int]$Matches[1] }
    if ($version -lt 2) {
        Note (T 'The export comes from the old addon (version 1). Install the new MinuitBisExport, log in once, then log out.' `
                "L'export vient de l'ancien addon (version 1). Installez le nouveau MinuitBisExport, connectez-vous une fois, puis déconnectez-vous.")
        Save-State
        exit 0
    }
    if ($text -match '\["scanning"\]\s*=\s*true') {
        Note (T 'The last in-game scan did not finish (logged out too early?). Waiting for the next one.' `
                "Le dernier scan en jeu n'a pas fini (déconnexion trop rapide ?). En attente du prochain.")
        Save-State
        exit 0
    }
    if ($text -match '\|[A-Za-z]') {
        Note (T "The export holds text formatting codes (another addon's text?), so it was not sent. Install the latest MinuitBisExport." `
                "L'export contient des codes de mise en forme (texte d'un autre addon ?), il n'a pas été envoyé. Installez le dernier MinuitBisExport.")
        Save-State
        exit 0
    }

    # 3. Same data as last time? The game saves tables in any order: compare sorted lines, without the scan times
    $lines = [string[]]($text -split '\r?\n' | Where-Object { $_ -notmatch '\["(startedAt|finishedAt)"\]' } | ForEach-Object { $_.Trim() })
    [Array]::Sort($lines, [StringComparer]::Ordinal)
    $sha256 = [Security.Cryptography.SHA256]::Create()
    $fingerprint = [BitConverter]::ToString($sha256.ComputeHash([Text.Encoding]::UTF8.GetBytes(($lines -join "`n")))).Replace('-', '')
    if ($fingerprint -eq $State.fingerprint) {
        Note (T 'Nothing new since the last upload.' 'Rien de nouveau depuis le dernier envoi.')
        Save-State
        exit 0
    }

    # 4. Send it
    $secure = (Get-Content -LiteralPath (Join-Path $Here 'token.dat') -Raw).Trim() | ConvertTo-SecureString
    $token = (New-Object System.Net.NetworkCredential('', $secure)).Password
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $headers = @{ Authorization = "Bearer $token"; Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28' }
    $url = '{0}/repos/{1}/contents/{2}' -f $Api, $Cfg.repo, $Cfg.path

    # git's id for this content: if the repository already has it, there is nothing to send
    $blobHeader = [Text.Encoding]::ASCII.GetBytes("blob $($bytes.Length)`0")
    $sha1 = [Security.Cryptography.SHA1]::Create()
    $null = $sha1.TransformBlock($blobHeader, 0, $blobHeader.Length, $null, 0)
    $null = $sha1.TransformFinalBlock($bytes, 0, $bytes.Length)
    $blobId = [BitConverter]::ToString($sha1.Hash).Replace('-', '').ToLowerInvariant()

    for ($attempt = 1; $attempt -le 2; $attempt++) {
        $current = $null
        try {
            $current = Invoke-RestMethod -Uri ($url + '?ref=' + $Cfg.branch) -Headers $headers -UserAgent 'MinuitBisUploader' -TimeoutSec 60
        } catch {
            if ((Get-HttpStatus $_) -ne 404) { throw }
        }
        if ($current -and $current.sha -eq $blobId) {
            Note (T 'The website already has this export.' 'Le site a déjà cet export.')
            $State.fingerprint = $fingerprint
            Save-State
            exit 0
        }
        $body = [ordered]@{
            message   = 'In-game export update (automatic)'
            content   = [Convert]::ToBase64String($bytes)
            branch    = $Cfg.branch
            committer = [ordered]@{ name = $Cfg.authorName; email = $Cfg.authorEmail }
            author    = [ordered]@{ name = $Cfg.authorName; email = $Cfg.authorEmail }
        }
        if ($current) { $body['sha'] = $current.sha }
        try {
            $json = $body | ConvertTo-Json -Depth 3
            $null = Invoke-RestMethod -Method Put -Uri $url -Headers $headers -UserAgent 'MinuitBisUploader' -TimeoutSec 120 `
                -Body ([Text.Encoding]::UTF8.GetBytes($json)) -ContentType 'application/json; charset=utf-8'
            break
        } catch {
            # 409: the file changed on GitHub meanwhile; read it again and retry once
            if ((Get-HttpStatus $_) -ne 409 -or $attempt -eq 2) { throw }
        }
    }
    $State.fingerprint = $fingerprint
    $State.sentAt = (Get-Date).ToString('s')
    Note ((T 'Export sent ({0} KB). The website updates within a few minutes.' "Export envoyé ({0} Ko). Le site se met à jour d'ici quelques minutes.") -f [math]::Round($bytes.Length / 1KB))
    Save-State
    exit 0
} catch {
    $err = $_
    $code = Get-HttpStatus $err
    if ($code -eq 401) {
        $msg = T 'GitHub refused the key (expired or deleted). Make a new key and run Install.bat again.' `
                 'GitHub refuse la clé (expirée ou supprimée). Créez une nouvelle clé et relancez Install.bat.'
    } elseif ($code -eq 403 -or $code -eq 404) {
        $msg = T "GitHub says this key can't write to the website's repository. Make a key for wow-forever-bis with Contents: Read and write, then run Install.bat again." `
                 "GitHub indique que cette clé ne peut pas écrire dans le dépôt du site. Créez une clé pour wow-forever-bis avec Contents : Read and write, puis relancez Install.bat."
    } elseif ($code -gt 0) {
        $msg = ((T 'GitHub error {0}, will try again later: ' 'Erreur GitHub {0}, nouvel essai plus tard : ') -f $code) + $err.Exception.Message
    } elseif ($err.Exception.GetType().Name -in 'WebException', 'HttpRequestException') {
        $msg = (T "Couldn't reach GitHub (no internet?), will try again later: " "Impossible de joindre GitHub (pas d'internet ?), nouvel essai plus tard : ") + $err.Exception.Message
    } else {
        $msg = (T 'Error: ' 'Erreur : ') + $err.Exception.Message
    }
    Note $msg
    try { Save-State } catch { }
    exit 1
}
