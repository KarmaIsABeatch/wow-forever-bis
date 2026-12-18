<#
  Minuit BiS uploader: removes the scheduled task and its folder (%LOCALAPPDATA%\MinuitBisUploader).
  The MinuitBisExport addon stays installed in WoW; remove it from Interface\AddOns if you want.
#>
$TaskName = 'Minuit BiS uploader'
$Dest = Join-Path $env:LOCALAPPDATA 'MinuitBisUploader'
$Fr = (Get-UICulture).TwoLetterISOLanguageName -eq 'fr'
function T([string]$En, [string]$FrText) { if ($Fr) { $FrText } else { $En } }

Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
if (Test-Path -LiteralPath $Dest) { Remove-Item -LiteralPath $Dest -Recurse -Force }
Write-Host (T 'The Minuit BiS uploader is removed. The website no longer updates from this PC.' `
              "L'envoi automatique Minuit BiS est retiré. Le site ne se met plus à jour depuis ce PC.") -ForegroundColor Green
Write-Host (T 'Your GitHub key still exists: delete it at https://github.com/settings/personal-access-tokens' `
              'Votre clé GitHub existe toujours : supprimez-la sur https://github.com/settings/personal-access-tokens')
