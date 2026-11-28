@echo off
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0stop-library.ps1"
if errorlevel 1 (
  echo Warhammer Workbench could not be stopped safely.
  pause
  exit /b 1
)
