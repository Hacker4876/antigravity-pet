@echo off
chcp 65001 >nul
setlocal
set "SRC=%~dp0plugin\antigravity-pet"
set "DST=%USERPROFILE%\.gemini\config\plugins\antigravity-pet"

if not exist "%SRC%" (
  echo [Ошибка] Не найдена папка плагина: %SRC%
  pause
  exit /b 1
)

if not exist "%USERPROFILE%\.gemini\config\plugins" (
  mkdir "%USERPROFILE%\.gemini\config\plugins"
)

xcopy "%SRC%" "%DST%" /E /I /Y /Q >nul
if errorlevel 1 (
  echo [Ошибка] Не удалось скопировать плагин в %DST%
  pause
  exit /b 1
)

echo Плагин antigravity-pet успешно установлен в:
echo %DST%
echo.
echo Теперь отправьте любое сообщение в Antigravity, чтобы связать питомца с сессией.
pause
