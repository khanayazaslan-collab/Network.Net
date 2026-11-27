@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
docker --version >nul 2>nul
if errorlevel 1 (
  echo Docker Desktop gerekli: https://www.docker.com/products/docker-desktop
  pause
  exit /b 1
)
docker info >nul 2>nul
if errorlevel 1 (
  echo Docker Desktop kapali. Once Docker Desktop uygulamasini ac, Engine running yazinca tekrar dene.
  pause
  exit /b 1
)
if not exist .env.localhost (
  echo Parolada ozel isaret kullanma, sadece harf ve rakam yaz.
  set /p OWNER_PW=Docka site parolasi, en az 12 karakter: 
  set DBPW=db%RANDOM%%RANDOM%%RANDOM%x
  >.env.localhost echo DB_PASSWORD=!DBPW!
  >>.env.localhost echo NETWORK_OWNER_PASSWORD=!OWNER_PW!
)
set C=docker compose --env-file .env.localhost -f docker-compose.prod.yml -f docker-compose.localhost.yml
if not exist yedekler mkdir yedekler
%C% exec -T db sh -c "mysqldump -uroot -p$MYSQL_ROOT_PASSWORD network" > "yedekler\yedek-%DATE:~-4%%DATE:~3,2%%DATE:~0,2%-%TIME:~0,2%%TIME:~3,2%.sql" 2>nul
call %C% build
if errorlevel 1 goto fail
call %C% --profile tools run --rm migrate
if errorlevel 1 goto fail
call %C% up -d db app
if errorlevel 1 goto fail
echo.
echo Hazir: http://localhost:3000   Kullanici: Docka
start http://localhost:3000
pause
exit /b 0
:fail
echo Bir adim basarisiz oldu. Yukaridaki hata mesajini kontrol edin.
pause
exit /b 1
