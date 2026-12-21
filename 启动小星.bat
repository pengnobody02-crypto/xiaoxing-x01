@echo off
setlocal
set "ELECTRON_RUN_AS_NODE="
cd /d "%~dp0"
if not exist "runtime\electron.exe" goto missing
if not exist "app\desktop.cjs" goto missing
start "" "%~dp0runtime\electron.exe" "%~dp0app"
exit /b 0
:missing
echo X-01: Please keep the app and runtime directories beside this launcher.
pause
exit /b 1
