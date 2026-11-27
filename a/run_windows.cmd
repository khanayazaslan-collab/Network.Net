@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22 LTS gerekli. KURULUM_YEREL.md dosyasini okuyun.
  pause
  exit /b 1
)
if not exist ".env" (
  echo .env dosyasi yok. .env.example dosyasini .env olarak kopyalayip doldurun, sonra tekrar calistirin.
  pause
  exit /b 1
)
set CI=
call npx --yes pnpm@9.12.0 install --frozen-lockfile
if errorlevel 1 goto fail
call npx --yes pnpm@9.12.0 exec drizzle-kit migrate
if errorlevel 1 goto fail
call npx --yes pnpm@9.12.0 build
if errorlevel 1 goto fail
echo.
echo Hazir: http://localhost:3000   (kapatmak icin bu pencerede Ctrl+C)
call npx --yes pnpm@9.12.0 start
endlocal
exit /b 0
:fail
echo Bir adim basarisiz oldu. Yukaridaki hata mesajini kontrol edin.
pause
exit /b 1
