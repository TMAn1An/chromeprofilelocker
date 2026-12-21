@echo off
REM Runs ChromeProtect.ps1 as Administrator (UAC prompt).
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ChromeProtect.ps1"
echo.
pause
