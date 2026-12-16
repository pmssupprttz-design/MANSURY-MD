@echo off
setlocal
cd /d "%~dp0"

set "BUNDLED_NODE=%~dp0..\..\node-runtime\node-v22.14.0-win-x64\node.exe"

where node >nul 2>nul
if not errorlevel 1 goto use_system_node
if not exist "%BUNDLED_NODE%" goto missing_node

"%BUNDLED_NODE%" server.js
goto finish

:use_system_node
node server.js
goto finish

:missing_node
echo Node.js was not found. Run install.bat or install Node.js 18 or newer.
pause
exit /b 1

:finish
set "EXIT_CODE=%ERRORLEVEL%"
if not "%EXIT_CODE%"=="0" pause
exit /b %EXIT_CODE%
