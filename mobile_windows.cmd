@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js gerekli. KURULUM_YEREL.md dosyasini okuyun.
  pause
  exit /b 1
)
if not exist "node_modules\.bin\expo.cmd" (
  call npx --yes pnpm@9.12.0 install --frozen-lockfile
  if errorlevel 1 goto fail
)
set CI=
call npm.cmd run mobile
endlocal
exit /b %errorlevel%
:fail
echo Mobil gelistirme sunucusu baslatilamadi.
pause
exit /b 1
