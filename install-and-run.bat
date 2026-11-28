@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [Ошибка] Node.js не найден.
  echo Установите Node.js 18+ с https://nodejs.org/ и запустите install-and-run.bat снова.
  pause
  exit /b 1
)

echo [1/3] Установка зависимостей...
call npm.cmd install
if errorlevel 1 (
  echo [Ошибка] Не удалось выполнить npm install.
  pause
  exit /b 1
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo [1.5/3] Загрузка Electron...
  node node_modules\electron\install.js
  if errorlevel 1 (
    echo [Ошибка] Не удалось загрузить Electron.
    pause
    exit /b 1
  )
)

echo [2/3] Установка плагина Antigravity...
call npm.cmd run install-plugin
if errorlevel 1 (
  echo [Ошибка] Не удалось установить плагин.
  pause
  exit /b 1
)

echo [3/3] Запуск Antigravity Pet...
wscript.exe "%~dp0start-pet.vbs"
