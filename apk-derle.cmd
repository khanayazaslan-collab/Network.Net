@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (echo Node.js 22 LTS gerekli: https://nodejs.org & pause & exit /b 1)
call npx --yes pnpm@9.12.0 install --frozen-lockfile
if errorlevel 1 goto fail
echo.
echo Expo hesabinla giris yap (hesap yoksa https://expo.dev adresinde ucretsiz ac):
call npx --yes eas-cli@latest login
if errorlevel 1 goto fail
call npx --yes eas-cli@latest build -p android --profile preview
if errorlevel 1 goto fail
echo.
echo Derleme bitti. Yukaridaki indirme baglantisi APK dosyanin linkidir.
pause
exit /b 0
:fail
echo Bir adim basarisiz oldu. Yukaridaki hata mesajini kontrol edin.
pause
exit /b 1
