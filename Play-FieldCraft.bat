@echo off
title FieldCraft 3D — Local & Mobile Playtest Launcher
cd /d "%~dp0"

echo ========================================================
echo   FieldCraft 3D - Local ^& Mobile Playtest Launcher
echo ========================================================
echo.

if not exist "node_modules" (
  echo [Setup] Installing dependencies for first run...
  call npm install
  if errorlevel 1 (
    echo [Error] npm install failed. Check Node.js 22+ and try again.
    pause
    exit /b 1
  )
  echo.
)

echo FieldCraft 3D is running!
echo   - Your PC browser will open automatically.
echo   - Phone Wi-Fi playtest: open the Network URL printed below.
echo   - Close this window when done playtesting.
echo.

call npm run play
echo.
pause
