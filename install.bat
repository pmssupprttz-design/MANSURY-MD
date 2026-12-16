@echo off
setlocal
cd /d "%~dp0"

set "BUNDLED_NODE=%~dp0..\..\node-runtime\node-v22.14.0-win-x64\node.exe"
set "BUNDLED_NPM=%~dp0..\..\node-runtime\node-v22.14.0-win-x64\node_modules\npm\bin\npm-cli.js"
set "PROJECT_DIR=%~dp0"

where node >nul 2>nul
if errorlevel 1 goto use_bundled_npm
where npm >nul 2>nul
if errorlevel 1 goto use_bundled_npm
call npm install
if errorlevel 1 goto install_failed
goto add_startup

:use_bundled_npm
if not exist "%BUNDLED_NODE%" goto missing_node
if not exist "%BUNDLED_NPM%" goto missing_npm
"%BUNDLED_NODE%" "%BUNDLED_NPM%" install
if errorlevel 1 goto install_failed

:add_startup
powershell -NoProfile -ExecutionPolicy Bypass -Command "$startup = [Environment]::GetFolderPath('Startup'); $shell = New-Object -ComObject WScript.Shell; $shortcut = $shell.CreateShortcut((Join-Path $startup 'MANSURY-MD Server.lnk')); $shortcut.TargetPath = Join-Path $env:PROJECT_DIR 'start.bat'; $shortcut.WorkingDirectory = $env:PROJECT_DIR; $shortcut.WindowStyle = 7; $shortcut.Description = 'Start MANSURY-MD at Windows sign-in'; $shortcut.Save()"
if errorlevel 1 goto startup_failed
echo.
echo Installation complete. The server will start at your next Windows sign-in.
echo To start it now, run start.bat.
pause
exit /b 0

:missing_node
echo Node.js was not found. Install Node.js 18 or newer, then run install.bat again.
pause
exit /b 1

:missing_npm
echo The bundled npm installer was not found. Install Node.js 18 or newer, then run install.bat again.
pause
exit /b 1

:install_failed
echo Dependency installation failed. Review the error above and try again.
pause
exit /b 1

:startup_failed
echo Dependencies installed, but Windows startup registration failed.
echo You can still start the server manually with start.bat.
pause
exit /b 1
