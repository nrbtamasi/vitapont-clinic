@echo off
rem Elinditja a backendet (NestJS, :3000) es a frontendet (Angular, :4200) ket kulon ablakban,
rem majd megnyitja az alkalmazast a bongeszoben. A szkript a sajat mappajahoz kepest dolgozik,
rem igy barhonnan (dupla kattintassal is) indithato.
rem (Szandekosan ekezet nelkul: a cmd.exe az ekezetes betuket hibasan olvassa be.)

set "ROOT=%~dp0"

rem Ha meg nincs telepitve a node_modules, elobb telepitjuk a fuggosegeket
if not exist "%ROOT%clinic-backend\node_modules" (
  echo Backend fuggosegek telepitese...
  pushd "%ROOT%clinic-backend" && call npm install && popd
)
if not exist "%ROOT%clinic-frontend\node_modules" (
  echo Frontend fuggosegek telepitese...
  pushd "%ROOT%clinic-frontend" && call npm install && popd
)

echo Backend inditasa (http://localhost:3000) ...
start "Clinic Backend" /D "%ROOT%clinic-backend" cmd /k npm run start:dev

echo Frontend inditasa (http://localhost:4200) ...
start "Clinic Frontend" /D "%ROOT%clinic-frontend" cmd /k npm start

rem Megvarjuk, amig mindket port (3000 es 4200) figyel (max. kb. 2 perc), aztan megnyitjuk a bongeszot
echo Varakozas a szerverekre...
powershell -NoProfile -Command "function Up($p){ try { (New-Object Net.Sockets.TcpClient('localhost',$p)).Close(); $true } catch { $false } }; for($i=0;$i -lt 60;$i++){ if((Up 3000) -and (Up 4200)){ exit 0 }; Start-Sleep 2 }; exit 1"
if %errorlevel%==0 (
  start "" http://localhost:4200
  echo Kesz! Az alkalmazas megnyilt a bongeszoben.
) else (
  echo A szerverek nem indultak el 2 percen belul - nezd meg a "Clinic Backend" / "Clinic Frontend" ablakot.
)

echo A szerverek leallitasahoz zard be a "Clinic Backend" es "Clinic Frontend" ablakokat.
timeout /t 5 >nul
