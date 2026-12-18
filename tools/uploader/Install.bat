@echo off
rem Minuit BiS uploader - installer (no admin rights needed)
if not exist "%~dp0Install.ps1" (
  echo Unzip the whole MinuitBisUploader folder first, then run Install.bat from it.
  echo Decompressez d'abord tout le dossier MinuitBisUploader, puis lancez Install.bat depuis ce dossier.
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install.ps1"
echo.
pause
